import { compile, compileCosmetic, defaults, dynamic, host, hostname, includesSite, isMode, origins, record, settings, state, } from "./model.js";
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
const skipDomains = [
    "youtube.com",
    "youtube-nocookie.com",
    "primevideo.com",
    "amazon.com",
    "amazon.in",
    "amazon.co.uk",
    "amazon.de",
    "amazon.co.jp",
    "amazon.ca",
    "amazon.fr",
    "amazon.es",
    "amazon.it",
    "amazon.com.au",
    "tv.apple.com",
    "hotstar.com",
    "disneyplus.com",
    "jiocinema.com",
    "sonyliv.com",
    "zee5.com",
    "mxplayer.in",
    "mxplay.com",
    "hulu.com",
    "max.com",
    "peacocktv.com",
    "paramountplus.com",
    "crunchyroll.com",
    "tubitv.com",
    "pluto.tv",
    "plex.tv",
    "dailymotion.com",
    "twitch.tv",
];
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
    if (next.length > dnr.MAX_NUMBER_OF_DYNAMIC_RULES)
        throw Error("Browser dynamic rule budget exceeded.");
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
    const enableRulesetIds = desired.filter((x) => !enabled.includes(x)), disableRulesetIds = enabled.filter((x) => !desired.includes(x));
    if (enableRulesetIds.length) {
        try {
            const catalog = (await (await fetch("catalog.json")).json());
            const counts = catalog.counts ?? {};
            const count = (ids) => ids.reduce((n, id) => n + (counts[id] ?? 0), 0);
            if (count(enableRulesetIds) > remaining + count(disableRulesetIds))
                throw Error("Insufficient static rule capacity in this browser.");
        }
        catch (e) {
            if (e instanceof Error && e.message.includes("Insufficient"))
                throw e;
        }
    }
    if (next.length || old.length)
        await dnr.updateDynamicRules({
            removeRuleIds: old.map((r) => r.id),
            addRules: next,
        });
    if (enableRulesetIds.length || disableRulesetIds.length)
        await dnr.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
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
    return patterns;
}
async function registration() {
    const access = await contentAccess();
    const wantIsolated = access && current.ads && (current.mode === "optimal" || current.mode === "complete");
    const wantMain = access && current.ads && current.mode === "complete";
    // Remove any legacy script IDs from earlier versions.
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
    }
    catch {
        // Ignore absent legacy registrations.
    }
    const targetIds = ["adblocker-main", "adblocker-isolated"];
    const registered = await chrome.scripting.getRegisteredContentScripts({
        ids: targetIds,
    });
    const registeredIds = new Set(registered.map((r) => r.id));
    const excludeMatches = excludePatterns(current.exceptions);
    const mainScript = {
        id: "adblocker-main",
        js: ["main-world.js"],
        matches: origins,
        allFrames: true,
        matchOriginAsFallback: true,
        runAt: "document_start",
        world: "MAIN",
        excludeMatches,
    };
    const isolatedScript = {
        id: "adblocker-isolated",
        js: ["content.js"],
        matches: origins,
        allFrames: true,
        matchOriginAsFallback: true,
        runAt: "document_start",
        world: "ISOLATED",
        excludeMatches,
    };
    try {
        const toUpdate = [];
        const toRegister = [];
        const toUnregister = [];
        if (wantMain) {
            if (registeredIds.has("adblocker-main"))
                toUpdate.push(mainScript);
            else
                toRegister.push(mainScript);
        }
        else if (registeredIds.has("adblocker-main")) {
            toUnregister.push("adblocker-main");
        }
        if (wantIsolated) {
            if (registeredIds.has("adblocker-isolated"))
                toUpdate.push(isolatedScript);
            else
                toRegister.push(isolatedScript);
        }
        else if (registeredIds.has("adblocker-isolated")) {
            toUnregister.push("adblocker-isolated");
        }
        if (toUnregister.length)
            await chrome.scripting.unregisterContentScripts({ ids: toUnregister });
        if (toUpdate.length)
            await chrome.scripting.updateContentScripts(toUpdate);
        if (toRegister.length)
            await chrome.scripting.registerContentScripts(toRegister);
    }
    catch (e) {
        if (!(await contentAccess()))
            return;
        throw e;
    }
}
async function backfillTabs() {
    if (!current.ads || current.mode === "basic" || !(await contentAccess()))
        return;
    const tabs = await chrome.tabs.query({ url: origins, discarded: false });
    for (const tab of tabs) {
        if (tab.id === undefined || !tab.url)
            continue;
        const name = hostname(tab.url);
        if (!name || state(current, name).exception)
            continue;
        if (current.mode === "complete") {
            void chrome.scripting
                .executeScript({
                target: { tabId: tab.id, allFrames: true },
                files: ["main-world.js"],
                world: "MAIN",
                injectImmediately: true,
            })
                .catch(() => { });
        }
        void chrome.scripting
            .executeScript({
            target: { tabId: tab.id, allFrames: true },
            files: ["content.js"],
            injectImmediately: true,
        })
            .catch(() => { });
    }
}
async function refresh() {
    for (const tab of await chrome.tabs.query({}))
        if (tab.id !== undefined)
            void chrome.tabs.sendMessage(tab.id, { type: "refresh" }).catch(() => { });
}
async function change(input) {
    const prev = current;
    const next = settings(input);
    await commit(current, next, enforce, (s) => chrome.storage.local.set({ settings: s }));
    current = next;
    customCosmetic = compileCosmetic(current.rules);
    await registration();
    const upgraded = (!prev.ads && next.ads) ||
        prev.mode !== next.mode ||
        prev.exceptions.some((h) => !next.exceptions.includes(h));
    if (upgraded)
        await backfillTabs();
    await refresh();
}
async function initialize() {
    await chrome.storage.local.setAccessLevel({
        accessLevel: "TRUSTED_CONTEXTS",
    });
    void dnr
        .setExtensionActionOptions({ displayActionCountAsBadgeText: true })
        .catch(() => { });
    const saved = (await chrome.storage.local.get("settings")).settings;
    current = settings(saved === undefined ? defaults : saved);
    customCosmetic = compileCosmetic(current.rules);
    const data = await (await fetch("placements.json")).json();
    placements = data.specific;
    slots = {
        ...data.generic,
        disabled: new Set(data.generic.disabled),
    };
    await enforce(current);
    if (JSON.stringify(saved) !== JSON.stringify(current))
        await chrome.storage.local.set({ settings: current });
    await registration();
    await backfillTabs();
}
let queue = Promise.resolve();
let initialized = false;
function serial(fn) {
    const task = queue.then(async () => {
        let freshInit = false;
        if (!initialized) {
            try {
                await initialize();
                initialized = true;
                freshInit = true;
            }
            catch (e) {
                initialized = false;
                throw e;
            }
        }
        return fn(freshInit);
    });
    queue = task.catch(() => { });
    return task;
}
const sync = () => {
    void serial(async () => { }).catch(console.error);
};
chrome.runtime.onStartup.addListener(sync);
chrome.runtime.onInstalled.addListener(() => {
    void serial(async (freshInit) => {
        if (!freshInit)
            await backfillTabs();
    }).catch(console.error);
});
const permissionsChanged = (granted) => {
    void serial(async (freshInit) => {
        await registration();
        if (!freshInit && granted && (await contentAccess())) {
            await backfillTabs();
        }
        await refresh();
    }).catch(console.error);
};
chrome.permissions.onAdded.addListener(() => permissionsChanged(true));
chrome.permissions.onRemoved.addListener(() => permissionsChanged(false));
async function handle(msg, sender) {
    if (!record(msg) || sender.id !== chrome.runtime.id)
        throw Error("Invalid sender or message.");
    if (msg.type === "frame") {
        const top = hostname(sender.tab?.url), frame = hostname(sender.url) || hostname(sender.origin);
        if (!top ||
            !frame ||
            !current.ads ||
            current.mode === "basic" ||
            !(await contentAccess()))
            return null;
        if (state(current, top).exception)
            return null;
        const selectors = [
            ...new Set([
                ...placementsFor(placements, frame, top, slots),
                ...customSelectorsFor(frame, top),
            ]),
        ];
        return {
            selectors,
            skipOfferedAds: includesSite(skipDomains, frame),
        };
    }
    if (!["options.html", "popup.html"].some((path) => sender.url === chrome.runtime.getURL(path)))
        throw Error("Open the extension controls to make changes.");
    if (msg.type === "read")
        return { settings: current, access: await contentAccess() };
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
        const site = msg.host, s = structuredClone(current), mode = state(s, site);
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
    void serial(() => handle(msg, sender)).then((value) => respond({ ok: true, value }), (e) => respond({ ok: false, error: String(e instanceof Error ? e.message : e) }));
    return true;
});
