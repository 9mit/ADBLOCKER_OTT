import { compile, compileCosmetic, defaults, dynamic, host, hostname, includesSite, isMode, isStreamingHost, origins, record, settings, state, streamingMatchPatterns, } from "./model.js";
import { commit } from "./transaction.js";
import { placementsFor, } from "./placements.js";
const dnr = chrome.declarativeNetRequest;
let current = structuredClone(defaults);
let placements = {};
let slots = {
    selectors: [],
    exceptions: {},
    disabled: new Set(),
};
let customCosmetic = Object.create(null);
const STREAMING_MATCHES = streamingMatchPatterns();
function suffixes(h) {
    const labels = h.split(".");
    return labels.map((_, i) => labels.slice(i).join("."));
}
function customSelectorsFor(frame, top) {
    const out = new Set(customCosmetic["*"] ?? []);
    for (const h of new Set([...suffixes(frame), ...suffixes(top)])) {
        const list = customCosmetic[h];
        if (list)
            for (const s of list)
                out.add(s);
    }
    return [...out];
}
async function enforce(s) {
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
            const catalog = (await (await fetch("catalog.json")).json());
            const counts = catalog.counts ?? {};
            const count = (ids) => ids.reduce((n, id) => n + (counts[id] ?? 0), 0);
            if (count(enableRulesetIds) > remaining + count(disableRulesetIds)) {
                throw Error("Insufficient static rule capacity in this browser.");
            }
        }
        catch (e) {
            if (e instanceof Error && e.message.includes("Insufficient"))
                throw e;
        }
    }
    const canonicalize = (v) => {
        if (Array.isArray(v)) {
            const items = v.map(canonicalize);
            return items.every((x) => typeof x === "string")
                ? [...items].sort()
                : items;
        }
        if (v && typeof v === "object") {
            const out = {};
            for (const k of Object.keys(v).sort()) {
                const val = v[k];
                if (val !== undefined)
                    out[k] = canonicalize(val);
            }
            return out;
        }
        return v;
    };
    const normalizeRules = (list) => JSON.stringify([...list].sort((a, b) => a.id - b.id).map((r) => canonicalize(r)));
    if (next.length || old.length) {
        const sameRules = next.length === old.length &&
            normalizeRules(next) === normalizeRules(old);
        if (!sameRules) {
            await dnr.updateDynamicRules({
                removeRuleIds: old.map((r) => r.id),
                addRules: next,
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
function excludePatterns(hosts) {
    const patterns = [];
    for (const h of hosts) {
        patterns.push("*://" + h + "/*");
        patterns.push("*://*." + h + "/*");
    }
    return [...new Set(patterns)].sort();
}
let regQueue = Promise.resolve();
function registration() {
    const task = regQueue.then(runRegistration);
    regQueue = task.catch(() => { });
    return task;
}
async function ensureScriptRegistered(script, exists) {
    if (exists) {
        try {
            await chrome.scripting.updateContentScripts([script]);
            return false;
        }
        catch {
            try {
                await chrome.scripting.unregisterContentScripts({ ids: [script.id] });
            }
            catch {
                // Ignore if Chrome already dropped it.
            }
            await chrome.scripting.registerContentScripts([script]);
            return true;
        }
    }
    try {
        await chrome.scripting.registerContentScripts([script]);
        return true;
    }
    catch (e) {
        const msg = String(e instanceof Error ? e.message : e);
        if (/duplicate script id/i.test(msg)) {
            // Handle Chrome reload/hydration race where ID exists despite getRegisteredContentScripts().
            try {
                await chrome.scripting.updateContentScripts([script]);
                return false;
            }
            catch {
                try {
                    await chrome.scripting.unregisterContentScripts({ ids: [script.id] });
                }
                catch {
                    // Ignore.
                }
                await chrome.scripting.registerContentScripts([script]);
                return false;
            }
        }
        throw e;
    }
}
async function runRegistration() {
    const access = await contentAccess();
    const wantIsolated = access &&
        current.ads &&
        (current.mode === "optimal" || current.mode === "complete");
    const wantMain = access && current.ads && current.ott && current.mode === "complete";
    // Remove any legacy or unexpected script registrations (including stale <all_urls> entries).
    const targetIds = ["adblocker-main", "adblocker-isolated"];
    const allRegistered = await chrome.scripting.getRegisteredContentScripts();
    const staleIds = allRegistered
        .map((s) => s.id)
        .filter((id) => !targetIds.includes(id));
    if (staleIds.length) {
        try {
            await chrome.scripting.unregisterContentScripts({ ids: staleIds });
        }
        catch {
            // Ignore already-removed scripts.
        }
    }
    const registeredById = new Map(allRegistered.filter((r) => targetIds.includes(r.id)).map((r) => [r.id, r]));
    const excludeMatches = excludePatterns(current.exceptions);
    // Both MAIN and ISOLATED scripts are scoped strictly to OTT & YouTube hosts —
    // zero injection surface on job portals (e.g. Workday), banking, auth, or general sites.
    const mainScript = {
        id: "adblocker-main",
        js: ["main-world.js"],
        matches: STREAMING_MATCHES,
        allFrames: true,
        matchOriginAsFallback: false,
        runAt: "document_start",
        world: "MAIN",
        excludeMatches,
    };
    const isolatedScript = {
        id: "adblocker-isolated",
        js: ["content.js"],
        matches: STREAMING_MATCHES,
        allFrames: true,
        matchOriginAsFallback: false,
        runAt: "document_start",
        world: "ISOLATED",
        excludeMatches,
    };
    // Sort copies because Chrome returns matches/excludeMatches in lexicographical order.
    const eqArr = (a, b) => {
        const aa = [...(a ?? [])].sort();
        const bb = [...(b ?? [])].sort();
        return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
    };
    const sameScriptConfig = (existing, desired) => {
        if (!existing)
            return false;
        return (Boolean(existing.allFrames) === Boolean(desired.allFrames) &&
            Boolean(existing.matchOriginAsFallback) === Boolean(desired.matchOriginAsFallback) &&
            existing.runAt === desired.runAt &&
            existing.world === desired.world &&
            eqArr(existing.js, desired.js) &&
            eqArr(existing.matches, desired.matches) &&
            eqArr(existing.excludeMatches, desired.excludeMatches));
    };
    let newlyRegisteredMain = false;
    let newlyRegisteredIsolated = false;
    try {
        const toUnregister = [];
        if (!wantMain && registeredById.has("adblocker-main")) {
            toUnregister.push("adblocker-main");
        }
        if (!wantIsolated && registeredById.has("adblocker-isolated")) {
            toUnregister.push("adblocker-isolated");
        }
        if (toUnregister.length) {
            await chrome.scripting.unregisterContentScripts({ ids: toUnregister }).catch(() => { });
        }
        if (wantMain) {
            const existing = registeredById.get("adblocker-main");
            if (!sameScriptConfig(existing, mainScript)) {
                newlyRegisteredMain = await ensureScriptRegistered(mainScript, Boolean(existing));
            }
        }
        if (wantIsolated) {
            const existing = registeredById.get("adblocker-isolated");
            if (!sameScriptConfig(existing, isolatedScript)) {
                newlyRegisteredIsolated = await ensureScriptRegistered(isolatedScript, Boolean(existing));
            }
        }
    }
    catch (e) {
        if (!(await contentAccess())) {
            return { newlyRegisteredMain: false, newlyRegisteredIsolated: false };
        }
        throw e;
    }
    return { newlyRegisteredMain, newlyRegisteredIsolated };
}
async function insertValidChunks(target, selectors) {
    if (!selectors.length)
        return [];
    const css = selectors.join(",\n") + "{display:none!important}";
    try {
        await chrome.scripting.insertCSS({ target, css, origin: "USER" });
        return [css];
    }
    catch {
        if (selectors.length === 1)
            return [];
        const mid = Math.ceil(selectors.length / 2);
        const [left, right] = await Promise.all([
            insertValidChunks(target, selectors.slice(0, mid)),
            insertValidChunks(target, selectors.slice(mid)),
        ]);
        return [...left, ...right];
    }
}
async function applyFrameCss(tabId, frameId, prevCss, selectors) {
    const bulk = selectors.length
        ? selectors.join(",\n") + "{display:none!important}"
        : "";
    if (prevCss.length === (bulk ? 1 : 0) && (!bulk || prevCss[0] === bulk)) {
        return prevCss;
    }
    const target = { tabId, frameIds: [frameId] };
    if (prevCss.length) {
        await Promise.all(prevCss
            .filter(Boolean)
            .map((css) => chrome.scripting.removeCSS({ target, css, origin: "USER" }).catch(() => { })));
    }
    if (!bulk)
        return [];
    return insertValidChunks(target, selectors);
}
async function backfillTabs(opts) {
    if ((!opts.main && !opts.isolated) ||
        !current.ads ||
        current.mode === "basic" ||
        !(await contentAccess())) {
        return;
    }
    const wantMain = opts.main && current.ott && current.mode === "complete";
    const tabs = await chrome.tabs.query({
        url: STREAMING_MATCHES,
        discarded: false,
    });
    await Promise.allSettled(tabs.map(async (tab) => {
        if (tab.id === undefined || !tab.url)
            return;
        const name = hostname(tab.url);
        if (!name || !isStreamingHost(name) || state(current, name).exception)
            return;
        if (opts.onlyHosts?.length && !includesSite(opts.onlyHosts, name))
            return;
        const tabId = tab.id;
        try {
            const tasks = [];
            if (wantMain) {
                tasks.push(chrome.scripting
                    .executeScript({
                    target: { tabId, allFrames: true },
                    files: ["main-world.js"],
                    world: "MAIN",
                    injectImmediately: true,
                })
                    .catch(() => { }));
            }
            if (opts.isolated) {
                tasks.push(chrome.scripting
                    .executeScript({
                    target: { tabId, allFrames: true },
                    files: ["content.js"],
                    injectImmediately: true,
                })
                    .catch(() => { }));
            }
            if (tasks.length)
                await Promise.all(tasks);
        }
        catch {
            // Ignore restricted/closed tab.
        }
    }));
}
async function refresh() {
    for (const tab of await chrome.tabs.query({})) {
        if (tab.id !== undefined) {
            void chrome.tabs.sendMessage(tab.id, { type: "refresh" }).catch(() => { });
        }
    }
}
async function change(input) {
    const prev = current;
    const next = settings(input);
    await commit(current, next, enforce, (s) => chrome.storage.local.set({ settings: s }));
    current = next;
    customCosmetic = compileCosmetic(current.rules);
    const reg = await registration();
    const removedExceptions = prev.exceptions.filter((h) => !next.exceptions.includes(h));
    const turnedOn = !prev.ads && next.ads;
    const upgradedToIsolated = prev.mode === "basic" && next.mode !== "basic";
    const upgradedToMain = (prev.mode !== "complete" && next.mode === "complete") ||
        (!prev.ott && next.ott);
    const needMain = next.ads &&
        next.ott &&
        next.mode === "complete" &&
        (reg.newlyRegisteredMain ||
            turnedOn ||
            upgradedToMain ||
            removedExceptions.length > 0);
    const needIsolated = next.ads &&
        next.mode !== "basic" &&
        (reg.newlyRegisteredIsolated ||
            turnedOn ||
            upgradedToIsolated ||
            removedExceptions.length > 0);
    if (needMain || needIsolated) {
        const scopeHosts = !turnedOn &&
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
        .catch(() => { });
    let saved;
    try {
        saved = (await chrome.storage.local.get("settings")).settings;
        current = settings(saved === undefined ? defaults : saved);
    }
    catch {
        current = structuredClone(defaults);
    }
    customCosmetic = compileCosmetic(current.rules);
    const data = await (await fetch("placements.json")).json();
    placements = data.specific;
    slots = {
        ...data.generic,
        disabled: new Set(data.generic.disabled),
    };
    // Always reconcile content script registrations BEFORE DNR enforcement so a DNR error
    // (e.g. browser rule budget or legacy rule) can never strand stale <all_urls> scripts.
    const reg = await registration();
    try {
        await enforce(current);
    }
    finally {
        if (JSON.stringify(saved) !== JSON.stringify(current)) {
            await chrome.storage.local.set({ settings: current }).catch(() => { });
        }
    }
    if (autoBackfill && (reg.newlyRegisteredMain || reg.newlyRegisteredIsolated)) {
        await backfillTabs({
            main: reg.newlyRegisteredMain,
            isolated: reg.newlyRegisteredIsolated,
        });
    }
}
let queue = Promise.resolve();
let initPromise = null;
let initialized = false;
async function ensureInitialized(autoBackfill = true) {
    if (initialized)
        return;
    if (!initPromise) {
        initPromise = (async () => {
            try {
                await initialize(autoBackfill);
                initialized = true;
            }
            catch (e) {
                initialized = false;
                throw e;
            }
            finally {
                initPromise = null;
            }
        })();
    }
    return initPromise;
}
function serial(fn, autoBackfill = true) {
    const task = queue.then(async () => {
        await ensureInitialized(autoBackfill);
        return fn();
    });
    queue = task.catch(() => { });
    return task;
}
const sync = () => {
    void serial(async () => { }).catch(console.error);
};
chrome.runtime.onStartup.addListener(sync);
chrome.runtime.onInstalled.addListener((details) => {
    void serial(async () => {
        await backfillTabs({
            main: details.reason === "install" || details.reason === "update",
            isolated: true,
        });
        await refresh();
    }, false).catch(console.error);
});
// Reconcile immediately on worker wake-up (covers toggling extension off/on without onInstalled).
sync();
const permissionsChanged = (granted) => {
    void serial(async () => {
        const reg = await registration();
        if (granted &&
            (reg.newlyRegisteredMain || reg.newlyRegisteredIsolated) &&
            (await contentAccess())) {
            await backfillTabs({
                main: reg.newlyRegisteredMain,
                isolated: reg.newlyRegisteredIsolated,
            });
        }
        await refresh();
    }, false).catch(console.error);
};
chrome.permissions.onAdded.addListener(() => permissionsChanged(true));
chrome.permissions.onRemoved.addListener(() => permissionsChanged(false));
async function handle(msg, sender) {
    if (!record(msg) || sender.id !== chrome.runtime.id) {
        throw Error("Invalid sender or message.");
    }
    if (msg.type === "frame") {
        const tabId = sender.tab?.id;
        const frameId = sender.frameId;
        const prevCss = Array.isArray(msg.prevCss)
            ? msg.prevCss.filter((s) => typeof s === "string")
            : [];
        const top = hostname(sender.tab?.url);
        const frame = hostname(sender.url) || hostname(sender.origin);
        if (tabId === undefined ||
            frameId === undefined ||
            !top ||
            !frame ||
            (!isStreamingHost(top) && !isStreamingHost(frame)) ||
            !current.ads ||
            current.mode === "basic" ||
            !(await contentAccess()) ||
            state(current, top).exception) {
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
        if (tabId === undefined || frameId === undefined)
            return { appliedCss: [] };
        const prevCss = Array.isArray(msg.prevCss)
            ? msg.prevCss.filter((s) => typeof s === "string")
            : [];
        const nextSelectors = top &&
            (isStreamingHost(top) || (frame && isStreamingHost(frame))) &&
            current.ads &&
            current.mode !== "basic" &&
            !state(current, top).exception &&
            Array.isArray(msg.selectors)
            ? msg.selectors.filter((s) => typeof s === "string")
            : [];
        const appliedCss = await applyFrameCss(tabId, frameId, prevCss, nextSelectors);
        return { appliedCss };
    }
    if (!["options.html", "popup.html"].some((path) => sender.url === chrome.runtime.getURL(path))) {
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
    if (msg.type === "toggle" &&
        (msg.key === "ads" || msg.key === "ott" || msg.key === "privacy") &&
        typeof msg.value === "boolean") {
        await change({ ...current, [msg.key]: msg.value });
        return;
    }
    if (msg.type === "site" && host(msg.host)) {
        const site = msg.host;
        const s = structuredClone(current);
        const mode = state(s, site);
        if (msg.action === "except") {
            if (!mode.exception)
                s.exceptions.push(site);
        }
        else if (msg.action === "include") {
            s.exceptions = s.exceptions.filter((k) => !includesSite([k], site));
        }
        else {
            throw Error("Unknown site action.");
        }
        await change(s);
        return;
    }
    throw Error("Unknown command.");
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    const isReadOnly = record(msg) &&
        (msg.type === "frame" || msg.type === "frameCss" || msg.type === "read");
    const run = isReadOnly
        ? ensureInitialized().then(() => handle(msg, sender))
        : serial(() => handle(msg, sender));
    void run.then((value) => respond({ ok: true, value }), (e) => respond({ ok: false, error: String(e instanceof Error ? e.message : e) }));
    return true;
});
