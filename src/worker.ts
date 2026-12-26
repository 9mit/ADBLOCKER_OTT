import {
  compile,
  compileCosmetic,
  defaults,
  dynamic,
  host,
  hostname,
  includesSite,
  isMode,
  isStreamingHost,
  origins,
  record,
  settings,
  state,
  streamingMatchPatterns,
  type Settings,
} from "./model.js";
import { commit } from "./transaction.js";
import {
  placementsFor,
  type PlacementIndex,
  type GenericSlots,
} from "./placements.js";

const dnr = chrome.declarativeNetRequest;
let current: Settings = structuredClone(defaults);
let placements: PlacementIndex = {};
let slots: GenericSlots = {
  selectors: [],
  exceptions: {},
  disabled: new Set(),
};
let customCosmetic: Record<string, string[]> = Object.create(null);

const STREAMING_MATCHES = streamingMatchPatterns();

function suffixes(h: string): string[] {
  const labels = h.split(".");
  return labels.map((_, i) => labels.slice(i).join("."));
}

function customSelectorsFor(frame: string, top: string): string[] {
  const out = new Set<string>(customCosmetic["*"] ?? []);
  for (const h of new Set([...suffixes(frame), ...suffixes(top)])) {
    const list = customCosmetic[h];
    if (list) for (const s of list) out.add(s);
  }
  return [...out];
}

async function enforce(s: Settings) {
  const next = dynamic(s);
  if (next.length > dnr.MAX_NUMBER_OF_DYNAMIC_RULES) {
    throw Error("Browser dynamic rule budget exceeded.");
  }
  const [old, enabled, remaining] = await Promise.all([
    dnr.getDynamicRules(),
    dnr.getEnabledRulesets(),
    dnr.getAvailableStaticRuleCount(),
  ]);
  const desired = [
    ...(s.ads ? ["easylist"] : []),
    ...(s.ads && s.ott ? ["ott-video"] : []),
    ...(s.privacy ? ["easyprivacy"] : []),
  ];
  const enableRulesetIds = desired.filter((x) => !enabled.includes(x));
  const disableRulesetIds = enabled.filter((x) => !desired.includes(x));

  if (enableRulesetIds.length) {
    try {
      const catalog = (await (await fetch("catalog.json")).json()) as {
        counts?: Record<string, number>;
      };
      const counts = catalog.counts ?? {};
      const count = (ids: string[]) =>
        ids.reduce((n, id) => n + (counts[id] ?? 0), 0);
      if (count(enableRulesetIds) > remaining + count(disableRulesetIds)) {
        throw Error("Insufficient static rule capacity in this browser.");
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes("Insufficient")) throw e;
    }
  }

  const canonicalize = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const items = v.map(canonicalize);
      return items.every((x) => typeof x === "string")
        ? [...(items as string[])].sort()
        : items;
    }
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        const val = (v as Record<string, unknown>)[k];
        if (val !== undefined) out[k] = canonicalize(val);
      }
      return out;
    }
    return v;
  };
  const normalizeRules = (list: readonly { id: number }[]) =>
    JSON.stringify(
      [...list].sort((a, b) => a.id - b.id).map((r) => canonicalize(r)),
    );

  if (next.length || old.length) {
    const sameRules =
      next.length === old.length &&
      normalizeRules(next) === normalizeRules(old);
    if (!sameRules) {
      await dnr.updateDynamicRules({
        removeRuleIds: old.map((r) => r.id),
        addRules: next as chrome.declarativeNetRequest.Rule[],
      });
    }
  }
  if (enableRulesetIds.length || disableRulesetIds.length) {
    await dnr.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
  }
}

async function contentAccess() {
  return chrome.permissions.contains({ origins });
}

function excludePatterns(hosts: string[]): string[] {
  const patterns: string[] = [];
  for (const h of hosts) {
    patterns.push("*://" + h + "/*");
    patterns.push("*://*." + h + "/*");
  }
  return patterns;
}

async function registration() {
  const access = await contentAccess();
  const wantIsolated =
    access &&
    current.ads &&
    (current.mode === "optimal" || current.mode === "complete");
  const wantMain = access && current.ads && current.ott && current.mode === "complete";

  const legacyIds = ["placements", "stillframe-main", "stillframe-isolated"];
  try {
    const legacy = await chrome.scripting.getRegisteredContentScripts({
      ids: legacyIds,
    });
    if (legacy.length) {
      await chrome.scripting.unregisterContentScripts({
        ids: legacy.map((s) => s.id),
      });
    }
  } catch {
    // Ignore absent legacy scripts.
  }

  const targetIds = ["adblocker-main", "adblocker-isolated"];
  const registered = await chrome.scripting.getRegisteredContentScripts({
    ids: targetIds,
  });
  const registeredById = new Map(registered.map((r) => [r.id, r]));
  const excludeMatches = excludePatterns(current.exceptions);

  // Both MAIN and ISOLATED scripts are scoped strictly to OTT & YouTube hosts —
  // zero injection surface on job portals (e.g. Workday), banking, auth, or general sites.
  const mainScript: chrome.scripting.RegisteredContentScript = {
    id: "adblocker-main",
    js: ["main-world.js"],
    matches: STREAMING_MATCHES,
    allFrames: true,
    matchOriginAsFallback: false,
    runAt: "document_start",
    world: "MAIN",
    excludeMatches,
  };

  const isolatedScript: chrome.scripting.RegisteredContentScript = {
    id: "adblocker-isolated",
    js: ["content.js"],
    matches: STREAMING_MATCHES,
    allFrames: true,
    matchOriginAsFallback: false,
    runAt: "document_start",
    world: "ISOLATED",
    excludeMatches,
  };

  const eqArr = (a?: string[], b?: string[]) => {
    const aa = a ?? [];
    const bb = b ?? [];
    return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
  };
  const sameScriptConfig = (
    existing: chrome.scripting.RegisteredContentScript | undefined,
    desired: chrome.scripting.RegisteredContentScript,
  ): boolean => {
    if (!existing) return false;
    return (
      existing.allFrames === desired.allFrames &&
      existing.matchOriginAsFallback === desired.matchOriginAsFallback &&
      existing.runAt === desired.runAt &&
      existing.world === desired.world &&
      eqArr(existing.js, desired.js) &&
      eqArr(existing.matches, desired.matches) &&
      eqArr(existing.excludeMatches, desired.excludeMatches)
    );
  };

  let newlyRegisteredMain = false;
  let newlyRegisteredIsolated = false;

  try {
    const toUpdate: chrome.scripting.RegisteredContentScript[] = [];
    const toRegister: chrome.scripting.RegisteredContentScript[] = [];
    const toUnregister: string[] = [];

    if (wantMain) {
      if (registeredById.has("adblocker-main")) {
        if (!sameScriptConfig(registeredById.get("adblocker-main"), mainScript)) {
          toUpdate.push(mainScript);
        }
      } else {
        toRegister.push(mainScript);
        newlyRegisteredMain = true;
      }
    } else if (registeredById.has("adblocker-main")) {
      toUnregister.push("adblocker-main");
    }

    if (wantIsolated) {
      if (registeredById.has("adblocker-isolated")) {
        if (!sameScriptConfig(registeredById.get("adblocker-isolated"), isolatedScript)) {
          toUpdate.push(isolatedScript);
        }
      } else {
        toRegister.push(isolatedScript);
        newlyRegisteredIsolated = true;
      }
    } else if (registeredById.has("adblocker-isolated")) {
      toUnregister.push("adblocker-isolated");
    }

    if (toUnregister.length) {
      await chrome.scripting.unregisterContentScripts({ ids: toUnregister });
    }
    if (toUpdate.length) await chrome.scripting.updateContentScripts(toUpdate);
    if (toRegister.length) await chrome.scripting.registerContentScripts(toRegister);
  } catch (e) {
    if (!(await contentAccess())) {
      return { newlyRegisteredMain: false, newlyRegisteredIsolated: false };
    }
    throw e;
  }
  return { newlyRegisteredMain, newlyRegisteredIsolated };
}

async function insertValidChunks(
  target: chrome.scripting.InjectionTarget,
  selectors: string[],
): Promise<string[]> {
  if (!selectors.length) return [];
  const css = selectors.join(",\n") + "{display:none!important}";
  try {
    await chrome.scripting.insertCSS({ target, css, origin: "USER" });
    return [css];
  } catch {
    if (selectors.length === 1) return [];
    const mid = Math.ceil(selectors.length / 2);
    const [left, right] = await Promise.all([
      insertValidChunks(target, selectors.slice(0, mid)),
      insertValidChunks(target, selectors.slice(mid)),
    ]);
    return [...left, ...right];
  }
}

async function applyFrameCss(
  tabId: number,
  frameId: number,
  prevCss: string[],
  selectors: string[],
): Promise<string[]> {
  const bulk = selectors.length
    ? selectors.join(",\n") + "{display:none!important}"
    : "";
  if (prevCss.length === (bulk ? 1 : 0) && (!bulk || prevCss[0] === bulk)) {
    return prevCss;
  }
  const target: chrome.scripting.InjectionTarget = { tabId, frameIds: [frameId] };
  if (prevCss.length) {
    await Promise.all(
      prevCss
        .filter(Boolean)
        .map((css) =>
          chrome.scripting.removeCSS({ target, css, origin: "USER" }).catch(() => {}),
        ),
    );
  }
  if (!bulk) return [];
  return insertValidChunks(target, selectors);
}

async function backfillTabs(opts: {
  main: boolean;
  isolated: boolean;
  onlyHosts?: string[] | undefined;
}) {
  if (
    (!opts.main && !opts.isolated) ||
    !current.ads ||
    current.mode === "basic" ||
    !(await contentAccess())
  ) {
    return;
  }
  const wantMain = opts.main && current.ott && current.mode === "complete";
  const tabs = await chrome.tabs.query({
    url: STREAMING_MATCHES,
    discarded: false,
  });
  await Promise.allSettled(
    tabs.map(async (tab) => {
      if (tab.id === undefined || !tab.url) return;
      const name = hostname(tab.url);
      if (!name || !isStreamingHost(name) || state(current, name).exception) return;
      if (opts.onlyHosts?.length && !includesSite(opts.onlyHosts, name)) return;
      const tabId = tab.id;
      try {
        const tasks: Promise<unknown>[] = [];
        if (wantMain) {
          tasks.push(
            chrome.scripting
              .executeScript({
                target: { tabId, allFrames: true },
                files: ["main-world.js"],
                world: "MAIN",
                injectImmediately: true,
              })
              .catch(() => {}),
          );
        }
        if (opts.isolated) {
          tasks.push(
            chrome.scripting
              .executeScript({
                target: { tabId, allFrames: true },
                files: ["content.js"],
                injectImmediately: true,
              })
              .catch(() => {}),
          );
        }
        if (tasks.length) await Promise.all(tasks);
      } catch {
        // Ignore restricted/closed tab.
      }
    }),
  );
}

async function refresh() {
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id !== undefined) {
      void chrome.tabs.sendMessage(tab.id, { type: "refresh" }).catch(() => {});
    }
  }
}

async function change(input: unknown) {
  const prev = current;
  const next = settings(input);
  await commit(current, next, enforce, (s) =>
    chrome.storage.local.set({ settings: s }),
  );
  current = next;
  customCosmetic = compileCosmetic(current.rules);
  const reg = await registration();
  const removedExceptions = prev.exceptions.filter(
    (h) => !next.exceptions.includes(h),
  );
  const turnedOn = !prev.ads && next.ads;
  const upgradedToIsolated = prev.mode === "basic" && next.mode !== "basic";
  const upgradedToMain =
    (prev.mode !== "complete" && next.mode === "complete") ||
    (!prev.ott && next.ott);
  const needMain =
    next.ads &&
    next.ott &&
    next.mode === "complete" &&
    (reg.newlyRegisteredMain ||
      turnedOn ||
      upgradedToMain ||
      removedExceptions.length > 0);
  const needIsolated =
    next.ads &&
    next.mode !== "basic" &&
    (reg.newlyRegisteredIsolated ||
      turnedOn ||
      upgradedToIsolated ||
      removedExceptions.length > 0);
  if (needMain || needIsolated) {
    const scopeHosts =
      !turnedOn &&
      !upgradedToMain &&
      !upgradedToIsolated &&
      !reg.newlyRegisteredMain &&
      !reg.newlyRegisteredIsolated &&
      removedExceptions.length > 0
        ? removedExceptions
        : undefined;
    await backfillTabs({
      main: needMain,
      isolated: needIsolated,
      onlyHosts: scopeHosts,
    });
  }
  await refresh();
}

async function initialize(autoBackfill = true) {
  await chrome.storage.local.setAccessLevel({
    accessLevel: "TRUSTED_CONTEXTS",
  });
  void dnr
    .setExtensionActionOptions({ displayActionCountAsBadgeText: true })
    .catch(() => {});
  const saved = (await chrome.storage.local.get("settings")).settings;
  current = settings(saved === undefined ? defaults : saved);
  customCosmetic = compileCosmetic(current.rules);
  const data = await (await fetch("placements.json")).json();
  placements = data.specific;
  slots = {
    ...data.generic,
    disabled: new Set(data.generic.disabled as string[]),
  };
  await enforce(current);
  if (JSON.stringify(saved) !== JSON.stringify(current)) {
    await chrome.storage.local.set({ settings: current });
  }
  const reg = await registration();
  if (autoBackfill && (reg.newlyRegisteredMain || reg.newlyRegisteredIsolated)) {
    await backfillTabs({
      main: reg.newlyRegisteredMain,
      isolated: reg.newlyRegisteredIsolated,
    });
  }
}

let queue: Promise<unknown> = Promise.resolve();
let initPromise: Promise<void> | null = null;
let initialized = false;

async function ensureInitialized(autoBackfill = true): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await initialize(autoBackfill);
        initialized = true;
      } catch (e) {
        initialized = false;
        throw e;
      } finally {
        initPromise = null;
      }
    })();
  }
  return initPromise;
}

function serial<T>(fn: () => Promise<T>, autoBackfill = true): Promise<T> {
  const task = queue.then(async () => {
    await ensureInitialized(autoBackfill);
    return fn();
  });
  queue = task.catch(() => {});
  return task;
}

const sync = () => {
  void serial(async () => {}).catch(console.error);
};
chrome.runtime.onStartup.addListener(sync);
chrome.runtime.onInstalled.addListener((details) => {
  void serial(
    async () => {
      await backfillTabs({
        main: details.reason === "install" || details.reason === "update",
        isolated: true,
      });
    },
    false,
  ).catch(console.error);
});

const permissionsChanged = (granted: boolean) => {
  void serial(
    async () => {
      const reg = await registration();
      if (
        granted &&
        (reg.newlyRegisteredMain || reg.newlyRegisteredIsolated) &&
        (await contentAccess())
      ) {
        await backfillTabs({
          main: reg.newlyRegisteredMain,
          isolated: reg.newlyRegisteredIsolated,
        });
      }
      await refresh();
    },
    false,
  ).catch(console.error);
};
chrome.permissions.onAdded.addListener(() => permissionsChanged(true));
chrome.permissions.onRemoved.addListener(() => permissionsChanged(false));

async function handle(msg: unknown, sender: chrome.runtime.MessageSender) {
  if (!record(msg) || sender.id !== chrome.runtime.id) {
    throw Error("Invalid sender or message.");
  }
  if (msg.type === "frame") {
    const tabId = sender.tab?.id;
    const frameId = sender.frameId;
    const prevCss = Array.isArray(msg.prevCss)
      ? msg.prevCss.filter((s): s is string => typeof s === "string")
      : [];
    const top = hostname(sender.tab?.url);
    const frame = hostname(sender.url) || hostname(sender.origin);
    if (
      tabId === undefined ||
      frameId === undefined ||
      !top ||
      !frame ||
      (!isStreamingHost(top) && !isStreamingHost(frame)) ||
      !current.ads ||
      current.mode === "basic" ||
      !(await contentAccess()) ||
      state(current, top).exception
    ) {
      if (tabId !== undefined && frameId !== undefined && prevCss.length) {
        await applyFrameCss(tabId, frameId, prevCss, []);
      }
      return null;
    }
    const selectors = [
      ...new Set([
        ...placementsFor(placements, frame, top, slots),
        ...customSelectorsFor(frame, top),
      ]),
    ];
    const appliedCss = await applyFrameCss(tabId, frameId, prevCss, selectors);
    return {
      selectors,
      appliedCss,
      mainActive: current.mode === "complete" && current.ott && isStreamingHost(frame),
      skipOfferedAds: isStreamingHost(frame),
    };
  }
  if (msg.type === "frameCss") {
    const tabId = sender.tab?.id;
    const frameId = sender.frameId;
    const top = hostname(sender.tab?.url);
    const frame = hostname(sender.url) || hostname(sender.origin);
    if (tabId === undefined || frameId === undefined) return { appliedCss: [] };
    const prevCss = Array.isArray(msg.prevCss)
      ? msg.prevCss.filter((s): s is string => typeof s === "string")
      : [];
    const nextSelectors =
      top &&
      (isStreamingHost(top) || (frame && isStreamingHost(frame))) &&
      current.ads &&
      current.mode !== "basic" &&
      !state(current, top).exception &&
      Array.isArray(msg.selectors)
        ? msg.selectors.filter((s): s is string => typeof s === "string")
        : [];
    const appliedCss = await applyFrameCss(tabId, frameId, prevCss, nextSelectors);
    return { appliedCss };
  }
  if (
    !["options.html", "popup.html"].some(
      (path) => sender.url === chrome.runtime.getURL(path),
    )
  ) {
    throw Error("Open the extension controls to make changes.");
  }
  if (msg.type === "read") {
    return { settings: current, access: await contentAccess() };
  }
  if (msg.type === "import") {
    await change(msg.settings);
    return;
  }
  if (msg.type === "rules" && typeof msg.text === "string") {
    compile(msg.text);
    compileCosmetic(msg.text);
    await change({ ...current, rules: msg.text });
    return;
  }
  if (msg.type === "mode" && isMode(msg.mode)) {
    await change({ ...current, mode: msg.mode });
    return;
  }
  if (
    msg.type === "toggle" &&
    (msg.key === "ads" || msg.key === "ott" || msg.key === "privacy") &&
    typeof msg.value === "boolean"
  ) {
    await change({ ...current, [msg.key]: msg.value });
    return;
  }
  if (msg.type === "site" && host(msg.host)) {
    const site = msg.host;
    const s = structuredClone(current);
    const mode = state(s, site);
    if (msg.action === "except") {
      if (!mode.exception) s.exceptions.push(site);
    } else if (msg.action === "include") {
      s.exceptions = s.exceptions.filter((k) => !includesSite([k], site));
    } else {
      throw Error("Unknown site action.");
    }
    await change(s);
    return;
  }
  throw Error("Unknown command.");
}

chrome.runtime.onMessage.addListener((msg: unknown, sender, respond) => {
  const isReadOnly =
    record(msg) &&
    (msg.type === "frame" || msg.type === "frameCss" || msg.type === "read");
  const run = isReadOnly
    ? ensureInitialized().then(() => handle(msg, sender))
    : serial(() => handle(msg, sender));
  void run.then(
    (value) => respond({ ok: true, value }),
    (e) =>
      respond({ ok: false, error: String(e instanceof Error ? e.message : e) }),
  );
  return true;
});
