export const defaults = {
    version: 3,
    ads: true,
    ott: true,
    privacy: true,
    mode: "complete",
    rules: "",
    exceptions: [],
};
export const origins = ["http://*/*", "https://*/*"];
export const STREAMING_HOSTS = [
    "youtube.com",
    "youtube-nocookie.com",
    "youtubekids.com",
    "youtube.googleapis.com",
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
    "netflix.com",
    "hotstar.com",
    "hotstarext.com",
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
    "theplatform.com",
    "crunchyroll.com",
    "tubitv.com",
    "tubi.io",
    "pluto.tv",
    "plex.tv",
    "dailymotion.com",
    "twitch.tv",
];
export function streamingMatchPatterns() {
    const out = [];
    for (const h of STREAMING_HOSTS) {
        out.push(`https://${h}/*`, `https://*.${h}/*`, `http://${h}/*`, `http://*.${h}/*`);
    }
    return [...new Set(out)].sort();
}
export function isStreamingHost(name) {
    return Boolean(name) && includesSite(STREAMING_HOSTS, name.toLowerCase());
}
export const resourceNames = {
    script: "script",
    image: "image",
    subdocument: "sub_frame",
    ping: "ping",
    stylesheet: "stylesheet",
    media: "media",
    xmlhttprequest: "xmlhttprequest",
    websocket: "websocket",
    object: "object",
    other: "other",
};
export const resources = Object.values(resourceNames);
export function isMode(x) {
    return x === "basic" || x === "optimal" || x === "complete";
}
export function record(x) {
    return typeof x === "object" && x !== null && !Array.isArray(x);
}
export function host(x) {
    return (typeof x === "string" &&
        x.length <= 253 &&
        x.includes(".") &&
        x.split(".").every((s) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)));
}
export function hostname(url) {
    try {
        const u = new URL(url ?? "");
        return ["https:", "http:"].includes(u.protocol) && host(u.hostname)
            ? u.hostname
            : "";
    }
    catch {
        return "";
    }
}
export function includesSite(sites, current) {
    return sites.some((s) => current === s || current.endsWith("." + s));
}
function sites(x) {
    if (!Array.isArray(x) || x.length > 500 || !x.every(host))
        throw Error("Expected up to 500 valid site names.");
    return [...new Set(x)].sort();
}
export function settings(input) {
    if (!record(input))
        throw Error("Invalid settings file.");
    if (input.version === 1)
        return settings({
            ...defaults,
            ads: typeof input.enabled === "boolean" ? input.enabled : true,
            exceptions: input.exceptions ?? [],
        });
    if (input.version === 2)
        return settings({
            ...defaults,
            ads: input.ads,
            privacy: input.privacy,
            rules: input.rules,
            exceptions: input.exceptions ?? [],
        });
    if (input.version !== 3 ||
        typeof input.ads !== "boolean" ||
        typeof input.ott !== "boolean" ||
        typeof input.privacy !== "boolean" ||
        !isMode(input.mode) ||
        typeof input.rules !== "string")
        throw Error("Invalid settings format or version.");
    compile(input.rules);
    compileCosmetic(input.rules);
    return {
        version: 3,
        ads: input.ads,
        ott: input.ott,
        privacy: input.privacy,
        mode: input.mode,
        rules: input.rules,
        exceptions: sites(input.exceptions),
    };
}
function isSafeCustomSelector(selector) {
    const s = selector.trim();
    if (!s || /[{};]/.test(s))
        return false;
    if (/^(?:\*|html|body|video|head)$/i.test(s))
        return false;
    if (/sponsorblock|efyt|ryd-bar|darkreader|lln-|teleparty|bitwarden|1password|chrome-extension:|edge-extension:/i.test(s) ||
        /\+js\(|:-abp-|:style\(|:upward\(|:remove(?:-attr|-class)?\(|:has-text\(|:matches-(?:css|attr|prop)|:xpath\(|:min-text-length\(|:watch-attr\(/i.test(s))
        return false;
    let quote = "";
    let paren = 0;
    let bracket = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === "\\" && i + 1 < s.length) {
            i++;
            continue;
        }
        if (quote) {
            if (ch === quote)
                quote = "";
            continue;
        }
        if (ch === '"' || ch === "'")
            quote = ch;
        else if (ch === "(")
            paren++;
        else if (ch === ")") {
            if (--paren < 0)
                return false;
        }
        else if (ch === "[")
            bracket++;
        else if (ch === "]") {
            if (--bracket < 0)
                return false;
        }
    }
    return !quote && paren === 0 && bracket === 0;
}
export function compileCosmetic(source) {
    if (source.length > 65536)
        throw Error("Custom rules exceed 64 KiB.");
    const byHost = Object.create(null);
    for (const [index, raw] of source.split("\n").entries()) {
        const line = raw.trim();
        if (!line || line.startsWith("!"))
            continue;
        const sep = line.indexOf("##");
        if (sep === -1)
            continue;
        const domainPart = line.slice(0, sep).trim();
        const selector = line.slice(sep + 2).trim();
        if (!isSafeCustomSelector(selector)) {
            throw Error("Line " +
                (index + 1) +
                ": unsupported or unsafe custom cosmetic selector.");
        }
        const domains = domainPart
            ? domainPart.split(",").map((d) => d.trim().toLowerCase())
            : ["*"];
        for (const d of domains) {
            if (d !== "*" && !host(d)) {
                throw Error("Line " + (index + 1) + ": invalid domain in cosmetic rule.");
            }
            (byHost[d] ??= []).push(selector);
        }
    }
    return byHost;
}
export function compile(source) {
    if (source.length > 65536)
        throw Error("Custom rules exceed 64 KiB.");
    const rules = [], seen = new Set();
    for (const [index, raw] of source.split("\n").entries()) {
        const line = raw.trim();
        if (!line || line.startsWith("!"))
            continue;
        if (line.includes("##")) {
            // Validated by compileCosmetic().
            continue;
        }
        const fail = () => {
            throw Error("Line " +
                (index + 1) +
                ": unsupported or invalid filter. See the syntax guide.");
        };
        const match = /^(@@)?\|\|([a-z0-9.-]+)\^(?:\$([^\s$]+))?$/i.exec(line);
        const domainHost = match?.[2]?.toLowerCase() ?? "";
        if (!match || !host(domainHost))
            throw Error("Line " +
                (index + 1) +
                ": expected ||host.example^ or domain##selector.");
        const condition = { urlFilter: "||" + domainHost + "^" };
        const types = [];
        for (const option of match[3]?.split(",") ?? []) {
            if (Object.hasOwn(resourceNames, option))
                types.push(resourceNames[option]);
            else if (option === "third-party")
                condition.domainType = "thirdParty";
            else if (option.startsWith("domain=") &&
                !condition.initiatorDomains &&
                !condition.excludedInitiatorDomains) {
                for (const value of option.slice(7).split("|")) {
                    const neg = value.startsWith("~"), name = (neg ? value.slice(1) : value).toLowerCase();
                    if (!host(name))
                        fail();
                    const key = neg ? "excludedInitiatorDomains" : "initiatorDomains";
                    (condition[key] ??= []).push(name);
                }
            }
            else
                fail();
        }
        condition.resourceTypes = [
            ...new Set(types.length ? types : resources),
        ].sort();
        for (const key of ["initiatorDomains", "excludedInitiatorDomains"])
            if (condition[key])
                condition[key] = [...new Set(condition[key])].sort();
        const rule = {
            id: rules.length + 1,
            priority: match[1] ? 200 : 100,
            action: { type: match[1] ? "allow" : "block" },
            condition,
        };
        const identity = JSON.stringify([
            rule.action,
            condition.urlFilter,
            condition.resourceTypes,
            condition.domainType,
            condition.initiatorDomains,
            condition.excludedInitiatorDomains,
        ]);
        if (!seen.has(identity)) {
            seen.add(identity);
            rules.push(rule);
        }
        if (rules.length > 500)
            throw Error("The custom editor accepts 500 unique rules.");
    }
    return rules;
}
function scopeCustomRuleToStreaming(rule) {
    const c = { ...rule.condition };
    const existingInit = c.initiatorDomains;
    const existingExcl = c.excludedInitiatorDomains;
    if (existingInit?.length) {
        const kept = existingInit.filter((d) => isStreamingHost(d));
        if (!kept.length)
            return null;
        if (existingExcl?.length) {
            const filtered = kept.filter((d) => !includesSite(existingExcl, d));
            if (!filtered.length)
                return null;
            c.initiatorDomains = [...new Set(filtered)].sort();
            const relExcl = existingExcl.filter((ex) => c.initiatorDomains.some((inc) => ex.endsWith("." + inc)));
            if (relExcl.length)
                c.excludedInitiatorDomains = [...new Set(relExcl)].sort();
            else
                delete c.excludedInitiatorDomains;
        }
        else {
            c.initiatorDomains = [...new Set(kept)].sort();
        }
        return { ...rule, condition: c };
    }
    if (existingExcl?.length) {
        const filtered = STREAMING_HOSTS.filter((d) => !includesSite(existingExcl, d));
        if (!filtered.length)
            return null;
        c.initiatorDomains = [...new Set(filtered)].sort();
        const relExcl = existingExcl.filter((ex) => c.initiatorDomains.some((inc) => ex.endsWith("." + inc)));
        if (relExcl.length)
            c.excludedInitiatorDomains = [...new Set(relExcl)].sort();
        else
            delete c.excludedInitiatorDomains;
        return { ...rule, condition: c };
    }
    c.initiatorDomains = [...STREAMING_HOSTS].sort();
    return { ...rule, condition: c };
}
export function dynamic(s) {
    const rules = [];
    if (s.ads) {
        for (const r of compile(s.rules)) {
            const scoped = scopeCustomRuleToStreaming(r);
            if (scoped)
                rules.push(scoped);
        }
    }
    // Use initiatorDomains (Chrome 84+) instead of topDomains (Chrome 145+ only)
    // so trusted-site exceptions never fail enforce() on Chrome 128-144.
    const initiatorDomains = [...new Set(s.exceptions)];
    if (initiatorDomains.length)
        rules.push({
            id: 1000,
            priority: 1000,
            action: { type: "allow" },
            condition: { initiatorDomains },
        });
    return rules;
}
export function state(s, name) {
    const exception = s.exceptions.find((k) => includesSite([k], name)) ?? "";
    return { exception };
}
