import { host, hostname, isStreamingHost, origins, state } from "./model.js";
const el = (id) => document.getElementById(id);
const popup = !!el("site");
let site = "", tabId, conf;
const status = (text) => {
    el("status").textContent = text;
};
async function call(message) {
    const reply = await chrome.runtime.sendMessage(message);
    if (!reply?.ok)
        throw Error(reply?.error ?? "Service worker unavailable.");
    return reply.value;
}
function on(id, fn, event = "click") {
    el(id)?.addEventListener(event, () => {
        void fn().catch(async (e) => {
            status(String(e instanceof Error ? e.message : e));
            await render(false).catch(() => { });
        });
    });
}
let catalog;
const modeDescriptions = {
    basic: "Network rules only",
    optimal: "Network + cosmetic hiding",
    complete: "Full OTT, YouTube & network shield",
};
const rulesetLabels = {
    easylist: "Core Ads (EasyList)",
    "ott-video": "OTT & Video Ad Shield",
    easyprivacy: "Privacy & Trackers (EasyPrivacy)",
};
function renderModes(active) {
    for (const m of ["basic", "optimal", "complete"]) {
        const btn = el(`mode-${m}`);
        if (!btn)
            continue;
        const isCurrent = m === active;
        btn.classList.toggle("active", isCurrent);
        btn.setAttribute("aria-checked", String(isCurrent));
    }
    const desc = el("mode-desc");
    if (desc)
        desc.textContent = modeDescriptions[active];
}
async function render(resetEditor) {
    const { settings, access } = await call({ type: "read" });
    conf = settings;
    el("ads").checked = conf.ads;
    el("privacy").checked = conf.privacy;
    if (!popup)
        el("ott").checked = conf.ott;
    renderModes(conf.mode);
    if (popup) {
        const mode = state(conf, site);
        const inScope = !!site && isStreamingHost(site);
        el("site").textContent = site || "Browser page";
        const off = !inScope || !!mode.exception || !(conf.ads || conf.privacy);
        el("state").classList.toggle("off", off);
        el("state").textContent = !site
            ? "Browser internal page"
            : !inScope
                ? "Inactive (OTT & YouTube only)"
                : mode.exception
                    ? "Trusted site (protection off)"
                    : off
                        ? "Protection off"
                        : `Protecting (${conf.mode})`;
        el("actions").hidden = !inScope;
        const pwr = el("power");
        const isProtected = !mode.exception && conf.ads;
        pwr.classList.toggle("on", isProtected);
        pwr.classList.toggle("off", !isProtected);
        pwr.setAttribute("aria-pressed", String(isProtected));
        el("power-label").textContent = isProtected
            ? "Protection ON"
            : "Protection OFF";
        el("grant").hidden = access;
    }
    else {
        if (resetEditor)
            el("rules").value = conf.rules;
        catalog ??= await (await fetch("catalog.json")).json();
        el("lists").replaceChildren();
        for (const [key, count] of Object.entries(catalog.counts)) {
            const label = rulesetLabels[key] ?? key;
            const isOn = key === "easylist"
                ? conf.ads
                : key === "ott-video"
                    ? conf.ads && conf.ott
                    : key === "easyprivacy"
                        ? conf.privacy
                        : false;
            const row = document.createElement("div");
            row.className = "row";
            row.textContent = `${label} · ${count.toLocaleString()} rules · ${isOn ? "On" : "Off"}`;
            el("lists").append(row);
        }
        el("sites").replaceChildren();
        for (const hostName of conf.exceptions) {
            const row = document.createElement("div");
            const btn = document.createElement("button");
            row.className = "row";
            row.textContent = hostName;
            btn.textContent = "Remove";
            btn.setAttribute("aria-label", `Remove ${hostName}`);
            btn.onclick = () => {
                void siteAction(hostName, "include").catch((e) => status(String(e instanceof Error ? e.message : e)));
            };
            row.append(btn);
            el("sites").append(row);
        }
        if (!el("sites").childElementCount) {
            el("sites").textContent = "No trusted sites.";
        }
    }
}
async function siteAction(targetHost, action) {
    await call({ type: "site", host: targetHost, action });
    await render(false);
    if (popup && el("reload"))
        el("reload").hidden = false;
    status("Updated site protection.");
}
async function init() {
    for (const m of ["basic", "optimal", "complete"]) {
        on(`mode-${m}`, async () => {
            await call({ type: "mode", mode: m });
            await render(false);
            if (popup && el("reload"))
                el("reload").hidden = false;
            status(`Mode set to ${m}.`);
        });
    }
    for (const key of ["ads", "privacy", ...(popup ? [] : ["ott"])]) {
        on(key, async () => {
            await call({
                type: "toggle",
                key,
                value: el(key).checked,
            });
            await render(false);
            if (popup && el("reload"))
                el("reload").hidden = false;
            status("Preference updated.");
        }, "change");
    }
    if (popup) {
        const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true,
        });
        site = hostname(tab?.url);
        tabId = tab?.id;
        on("options", () => chrome.runtime.openOptionsPage());
        on("reload", async () => {
            if (tabId !== undefined)
                await chrome.tabs.reload(tabId);
            el("reload").hidden = true;
        });
        on("grant", async () => {
            const granted = await chrome.permissions.request({ origins });
            await render(false);
            status(granted ? "Site access restored." : "Site access declined.");
        });
        on("power", async () => {
            const mode = state(conf, site);
            if (mode.exception) {
                await siteAction(site, "include");
            }
            else if (!conf.ads) {
                await call({ type: "toggle", key: "ads", value: true });
                await render(false);
                if (popup && el("reload"))
                    el("reload").hidden = false;
                status("Protection enabled.");
            }
            else {
                await siteAction(site, "except");
            }
        });
    }
    else {
        on("trust-add", async () => {
            const input = el("trust-input");
            const val = input.value.trim().toLowerCase();
            if (!host(val))
                throw Error("Enter a valid domain like example.com.");
            await siteAction(val, "except");
            input.value = "";
        });
        on("save", async () => {
            await call({
                type: "rules",
                text: el("rules").value,
            });
            status("Custom filters saved.");
        });
        on("export", async () => {
            const fresh = await call({ type: "read" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([JSON.stringify(fresh.settings, null, 2)], {
                type: "application/json",
            }));
            a.download = "adblocker-settings.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        });
        on("import", async () => {
            const input = el("import"), file = input.files?.[0];
            input.value = "";
            if (!file)
                return;
            if (file.size > 300000)
                throw Error("Backup exceeds 300 KB.");
            await call({ type: "import", settings: JSON.parse(await file.text()) });
            await render(true);
            status("Settings imported.");
        }, "change");
    }
    await render(true);
}
void init().catch((e) => status(String(e instanceof Error ? e.message : e)));
