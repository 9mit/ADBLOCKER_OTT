import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

export async function readPinned(path, hash) {
  const bytes = await readFile(path);
  if (createHash("sha256").update(bytes).digest("hex") !== hash)
    throw Error("Source checksum mismatch: " + path);
  return JSON.parse(bytes);
}

const MAX_REGEX_RULES_PER_RULESET = 1000;

const baseTypes = [
  "script",
  "image",
  "stylesheet",
  "sub_frame",
  "ping",
  "object",
  "websocket",
  "font",
  "other",
];
const allTypes = [...baseTypes, "media"];
const redirectAllowedTypes = new Set([
  "script",
  "image",
  "stylesheet",
  "sub_frame",
  "media",
  "object",
  "font",
  "other",
  "xmlhttprequest",
]);

const WAR_FILES = new Set([
  "noop.js",
  "noop.txt",
  "noop.json",
  "1x1.gif",
  "vast-empty.xml",
  "noop-1s.mp4",
  "google-analytics_analytics.js",
  "chartbeat.js",
  "fingerprint2.js",
  "google-ima3.js",
  "ad_status.js",
  "adsbygoogle.js",
  "gpt.js",
  "apstag.js",
  "google-pal.js",
]);

const adHosts = new Set([
  "adnxs.com",
  "adform.net",
  "amazon-adsystem.com",
  "bidder.criteo.com",
  "criteo.com",
  "bidswitch.net",
  "casalemedia.com",
  "openx.net",
  "pagead2.googlesyndication.com",
  "googlesyndication.com",
  "googleadservices.com",
  "adservice.google.com",
  "doubleclick.net",
  "pubads.g.doubleclick.net",
  "g.doubleclick.net",
  "googleads.g.doubleclick.net",
  "adclick.g.doubleclick.net",
  "2mdn.net",
  "imasdk.googleapis.com",
  "dai.google.com",
  "fwmrm.net",
  "v.fwmrm.net",
  "innovid.com",
  "springserve.com",
  "spotxchange.com",
  "teads.tv",
  "moatads.com",
  "doubleverify.com",
  "adsafeprotected.com",
  "scorecardresearch.com",
  "imrworldwide.com",
  "quantserve.com",
  "outbrain.com",
  "taboola.com",
  "mgid.com",
  "revcontent.com",
  "adsrvr.org",
  "demdex.net",
  "omtrdc.net",
  "pubmatic.com",
  "rubiconproject.com",
  "smartadserver.com",
  "yieldmo.com",
  "indexexchange.com",
  "triplelift.com",
  "33across.com",
  "sharethrough.com",
  "gumgum.com",
  "popads.net",
  "popcash.net",
  "propellerads.com",
  "adsterra.com",
  "exoclick.com",
]);

const ABR_EXCLUDED_DOMAINS = [
  "2mdn.net",
  "doubleclick.net",
  "pubads.g.doubleclick.net",
  "g.doubleclick.net",
  "googleads.g.doubleclick.net",
  "googlesyndication.com",
  "imasdk.googleapis.com",
  "dai.google.com",
  "innovid.com",
  "springserve.com",
  "spotxchange.com",
  "fwmrm.net",
  "amazon-adsystem.com",
  "aucdn.net",
  "cfgr3.com",
  "jioads.akamaized.net",
  "jioads.voot.com",
  "mercury.jiocinema.com",
  "ads-v-darwin.hulustream.com",
  "ads-e-darwin.hulustream.com",
  "ads-api.zee5.com",
  "ads.mxplayer.in",
];

const mediaAdHosts = new Set([
  "2mdn.net",
  "doubleclick.net",
  "pubads.g.doubleclick.net",
  "g.doubleclick.net",
  "googleads.g.doubleclick.net",
  "adclick.g.doubleclick.net",
  "googlesyndication.com",
  "pagead2.googlesyndication.com",
  "imasdk.googleapis.com",
  "dai.google.com",
  "fwmrm.net",
  "v.fwmrm.net",
  "innovid.com",
  "springserve.com",
  "spotxchange.com",
  "teads.tv",
  "jioads.akamaized.net",
  "jioads.voot.com",
  "ads-v-darwin.hulustream.com",
  "ads-e-darwin.hulustream.com",
]);

function isAdHost(host) {
  for (const domain of adHosts) {
    if (host === domain || host.endsWith("." + domain)) return true;
  }
  return false;
}

function isMediaAdHost(host) {
  for (const domain of mediaAdHosts) {
    if (host === domain || host.endsWith("." + domain)) return true;
  }
  return false;
}

function isMediaAdEndpoint(filter = "") {
  return /^\|\|[\w.-]+\/[^*?^|]*\/(?:vast|vmap|preroll|midroll|postroll|gampad\/(?:ads|vast|live\/ads)|xhr\/vast)(?:\/|\?|$|\^)/i.test(
    filter,
  );
}

function urlHost(filter = "") {
  const m = /^\|\|([a-z0-9.-]+)(?:[/?^|]|$)/i.exec(filter);
  return m ? m[1].toLowerCase() : "";
}

function adEndpoint(filter = "") {
  if (filter === "/openrtb2/auction^" || filter === "/vast.php?idzone=")
    return true;
  if (
    /^\|\|[\w.-]+\/[^*?^|]*\b(?:api\/(?:v\d+\/)?(?:ads?|adserver)|xhr\/vast|gampad\/(?:ads|vast|live\/ads)|ad_break|prebid|openrtb2\/auction)(?:\/|\?|$|\^)/i.test(
      filter,
    )
  )
    return true;
  return /^\|\|[\w.-]+\/[^*?^|]*\/(?:vast|vmap|preroll|midroll|postroll|hb)(?:\/|\?|$|\^)/i.test(
    filter,
  );
}

function mapWarPath(extPath) {
  if (typeof extPath !== "string")
    throw Error("Missing redirect extensionPath");
  const base = extPath.split("/").pop();
  if (!base || !WAR_FILES.has(base))
    throw Error("Unknown redirect resource target: " + extPath);
  return "/war/" + base;
}

function targetsExtensionScheme(rule) {
  const raw = JSON.stringify(rule);
  if (/chrome-extension:\/\/|edge-extension:\/\/|moz-extension:\/\//i.test(raw))
    return true;
  if (
    rule.action?.type === "block" &&
    (rule.condition?.initiatorDomains?.includes("chrome-extension-scheme") ||
      rule.condition?.requestDomains?.includes("chrome-extension-scheme"))
  )
    return true;
  return false;
}

function isVettedModifyHeaders(rule) {
  const a = rule.action;
  const c = rule.condition;
  if (a.requestHeaders?.length || !Array.isArray(a.responseHeaders) || !a.responseHeaders.length)
    return false;
  if (!c.initiatorDomains?.length && !c.requestDomains?.length) return false;
  if (
    !c.resourceTypes?.length ||
    c.resourceTypes.some((t) => t !== "main_frame" && t !== "sub_frame")
  )
    return false;
  for (const h of a.responseHeaders) {
    if (
      h.header?.toLowerCase() !== "content-security-policy" ||
      h.operation !== "append" ||
      typeof h.value !== "string" ||
      !h.value.trim()
    )
      return false;
    if (/(?:set-cookie|cookie|authorization|access-control-|widevine|playready|fairplay)/i.test(h.value))
      return false;
  }
  return true;
}

// Chrome DNR enforces a strict 2 KiB compiled RE2 memory budget per regex.
function isRe2BudgetSafe(pattern) {
  if (typeof pattern !== "string" || !pattern || /[^\x00-\x7F]/.test(pattern))
    return false;
  if (pattern.length > 135) return false;
  try {
    new RegExp(pattern);
  } catch {
    return false;
  }
  // Check both lower and upper quantifier bounds on character classes/wildcards.
  const qRe = /(\[[^\]]+\]|\.|\\[wWdDsS])\{(\d+)(?:,(\d*))?\}/g;
  let match;
  let totalRepStates = 0;
  while ((match = qRe.exec(pattern)) !== null) {
    const atom = match[1];
    const min = Number(match[2]);
    const hasComma = match[3] !== undefined;
    const max = match[3] ? Number(match[3]) : min;
    const bound = Math.max(min, max);
    const heavyAtom =
      atom === "." || atom === "\\w" || atom === "\\W" || atom.length > 10;
    if (bound >= (heavyAtom || hasComma ? 21 : 36)) return false;
    if (
      bound >= 15 &&
      (atom === "." || atom.length > 10 || /\|[^)]*\|/.test(pattern))
    )
      return false;
    totalRepStates += bound;
  }
  if (totalRepStates >= 36) return false;
  // Long TLD alternation inside .* patterns also exceeds 2 KiB unless split.
  const tldGroup = /\(([^()]+)\)/.exec(pattern);
  if (tldGroup && tldGroup[1].split("|").length > 16 && pattern.includes(".*"))
    return false;
  return true;
}

function expandRe2Candidates(pattern) {
  if (isRe2BudgetSafe(pattern)) return [pattern];
  const m = /^(.*)\(([^()]+)\)(.*)$/.exec(pattern);
  if (!m) return [];
  const alts = m[2].split("|");
  if (alts.length <= 16) return [];
  const mid = Math.ceil(alts.length / 2);
  const parts = [
    m[1] + "(" + alts.slice(0, mid).join("|") + ")" + m[3],
    m[1] + "(" + alts.slice(mid).join("|") + ")" + m[3],
  ];
  return parts.every(isRe2BudgetSafe) ? parts : [];
}

const keys = new Set([
  "requestDomains",
  "domainType",
  "excludedResourceTypes",
  "initiatorDomains",
  "urlFilter",
  "regexFilter",
  "resourceTypes",
  "excludedInitiatorDomains",
  "excludedRequestDomains",
  "requestMethods",
  "isUrlFilterCaseSensitive",
]);

export function loadStreamingHosts() {
  const hosts = JSON.parse(
    readFileSync(
      new URL("../filters/streaming-hosts.json", import.meta.url),
      "utf8",
    ),
  );
  if (!Array.isArray(hosts) || !hosts.length || !hosts.every((h) => typeof h === "string" && h.includes("."))) {
    throw Error("Invalid filters/streaming-hosts.json.");
  }
  return [...new Set(hosts.map((h) => h.toLowerCase()))].sort();
}

function hostMatchesList(host, list) {
  return list.some((d) => host === d || host.endsWith("." + d));
}

function scopeConditionToHosts(condition, allowedHosts) {
  if (!allowedHosts?.length) return condition;
  const next = { ...condition };
  const existingInit = Array.isArray(next.initiatorDomains)
    ? next.initiatorDomains
    : null;
  const existingExcl = Array.isArray(next.excludedInitiatorDomains)
    ? next.excludedInitiatorDomains
    : null;

  if (existingInit && existingInit.length) {
    const kept = existingInit.filter((d) => hostMatchesList(d, allowedHosts));
    if (!kept.length) return null;
    if (existingExcl && existingExcl.length) {
      const filteredKept = kept.filter((d) => !hostMatchesList(d, existingExcl));
      if (!filteredKept.length) return null;
      next.initiatorDomains = [...new Set(filteredKept)].sort();
      const relevantExcl = existingExcl.filter((ex) =>
        next.initiatorDomains.some((inc) => ex.endsWith("." + inc)),
      );
      if (relevantExcl.length) {
        next.excludedInitiatorDomains = [...new Set(relevantExcl)].sort();
      } else {
        delete next.excludedInitiatorDomains;
      }
    } else {
      next.initiatorDomains = [...new Set(kept)].sort();
    }
    return next;
  }

  if (existingExcl && existingExcl.length) {
    const filteredAllowed = allowedHosts.filter(
      (d) => !hostMatchesList(d, existingExcl),
    );
    if (!filteredAllowed.length) return null;
    next.initiatorDomains = [...new Set(filteredAllowed)].sort();
    const relevantExcl = existingExcl.filter((ex) =>
      next.initiatorDomains.some((inc) => ex.endsWith("." + inc)),
    );
    if (relevantExcl.length) {
      next.excludedInitiatorDomains = [...new Set(relevantExcl)].sort();
    } else {
      delete next.excludedInitiatorDomains;
    }
  } else {
    next.initiatorDomains = [...new Set(allowedHosts)].sort();
  }
  return next;
}

export function project(main, regex, group = "easylist", allowedHosts = loadStreamingHosts()) {
  const rules = [],
    seen = new Set(),
    report = {
      regexIncluded: 0,
      regexSkipped: 0,
      outsideResourceScope: 0,
      outsideHostScope: 0,
      redirectsMapped: 0,
      headersIncluded: 0,
      headersSkipped: 0,
      duplicates: 0,
      xhrBlocks: 0,
    };
  // The pinned regex sets contain only blocks. A new exception requires review.
  if (regex.some((r) => r.action.type !== "block"))
    throw Error("Review new regex exceptions.");

  const expandedRegex = [];
  for (const r of regex) {
    const priority = r.priority ?? 1;
    if (!Number.isInteger(priority) || priority < 1 || priority >= 50)
      throw Error("Review upstream regex rule priority on " + r.id);
    if (Object.keys(r.condition).some((k) => !keys.has(k)))
      throw Error("Review new regex condition on " + r.id);
    const pats = expandRe2Candidates(r.condition.regexFilter);
    if (!pats.length) {
      report.regexSkipped++;
      continue;
    }
    for (const p of pats) {
      expandedRegex.push({
        ...r,
        condition: { ...r.condition, regexFilter: p },
      });
    }
  }

  for (const r of [...main, ...expandedRegex]) {
    if (targetsExtensionScheme(r)) {
      report.outsideResourceScope++;
      continue;
    }
    const priority = r.priority ?? 1;
    if (!Number.isInteger(priority) || priority < 1 || priority >= 50)
      throw Error("Review upstream rule priority on " + r.id);
    if (Object.keys(r.condition).some((k) => !keys.has(k)))
      throw Error("Review new condition on " + r.id);
    const c = { ...r.condition },
      original = r.action.type;
    if (!["block", "allow", "redirect", "modifyHeaders"].includes(original))
      throw Error("Review new action on " + r.id);

    if (original === "modifyHeaders") {
      if (!isVettedModifyHeaders(r)) {
        report.headersSkipped++;
        continue;
      }
      const scopedHeaderCond = scopeConditionToHosts(c, allowedHosts);
      if (!scopedHeaderCond) {
        report.outsideHostScope++;
        continue;
      }
      const rule = {
        priority: Math.min(r.priority ?? 10, 41),
        action: {
          type: "modifyHeaders",
          responseHeaders: r.action.responseHeaders,
        },
        condition: scopedHeaderCond,
      };
      const identity = JSON.stringify(rule);
      if (seen.has(identity)) {
        report.duplicates++;
        continue;
      }
      seen.add(identity);
      rules.push({ ...rule, id: rules.length + 1 });
      report.headersIncluded++;
      continue;
    }

    const isRegexRule = typeof c.regexFilter === "string";
    const filterHost = urlHost(c.urlFilter);
    const hasTargetedMedia =
      Boolean(c.requestDomains?.some(isMediaAdHost)) ||
      (Boolean(filterHost) && isMediaAdHost(filterHost)) ||
      isMediaAdEndpoint(c.urlFilter);

    const effectivePool =
      original !== "block"
        ? allTypes
        : c.resourceTypes
          ? allTypes
          : hasTargetedMedia
            ? allTypes
            : baseTypes;

    const resourceTypes = effectivePool.filter(
      (t) =>
        (!c.resourceTypes || c.resourceTypes.includes(t)) &&
        !c.excludedResourceTypes?.includes(t),
    );
    if (original === "allow" && c.resourceTypes?.includes("main_frame")) {
      resourceTypes.push("main_frame");
    }

    const permitsXHR =
      (!c.resourceTypes || c.resourceTypes.includes("xmlhttprequest")) &&
      !c.excludedResourceTypes?.includes("xmlhttprequest");
    const conditions = [];

    if (
      permitsXHR &&
      (original !== "block" ||
        ((group === "easylist" || isAdHost(filterHost)) &&
          adEndpoint(c.urlFilter)) ||
        (Boolean(c.resourceTypes) && c.resourceTypes.includes("xmlhttprequest")))
    ) {
      resourceTypes.push("xmlhttprequest");
    } else if (
      permitsXHR &&
      original === "block" &&
      c.domainType !== "firstParty"
    ) {
      const domains = c.requestDomains?.filter(isAdHost);
      if (domains?.length) {
        conditions.push({
          ...c,
          resourceTypes: ["xmlhttprequest"],
          requestDomains: domains,
          domainType: "thirdParty",
        });
      } else if (!c.requestDomains && filterHost && isAdHost(filterHost)) {
        conditions.push({
          ...c,
          resourceTypes: ["xmlhttprequest"],
          domainType: "thirdParty",
        });
      }
    }

    if (original === "redirect") {
      const rTypes = resourceTypes.filter((t) => redirectAllowedTypes.has(t));
      if (rTypes.length) conditions.push({ ...c, resourceTypes: rTypes });
    } else if (resourceTypes.length) {
      conditions.push({ ...c, resourceTypes });
    }

    if (!conditions.length) report.outsideResourceScope++;

    let action;
    if (original === "redirect") {
      action = {
        type: "redirect",
        redirect: { extensionPath: mapWarPath(r.action.redirect?.extensionPath) },
      };
      if (conditions.length) report.redirectsMapped++;
    } else {
      action = { type: original === "block" ? "block" : "allow" };
    }

    for (const condition of conditions) {
      delete condition.excludedResourceTypes;
      const scopedCondition = scopeConditionToHosts(condition, allowedHosts);
      if (!scopedCondition) {
        report.outsideHostScope++;
        continue;
      }
      const rule = {
        priority,
        action,
        condition: scopedCondition,
      };
      const identity = JSON.stringify(rule);
      if (seen.has(identity)) {
        report.duplicates++;
        continue;
      }
      seen.add(identity);
      rules.push({ ...rule, id: rules.length + 1 });
      if (isRegexRule) report.regexIncluded++;
      if (
        original === "block" &&
        scopedCondition.resourceTypes.includes("xmlhttprequest")
      )
        report.xhrBlocks++;
    }
  }

  if (!rules.length) throw Error("Empty projected ruleset.");

  if (group === "easylist") {
    // Protect ABR manifests, segments, audio and captions at priority 80.
    // Split into compact patterns so every regex stays well under Chrome's 2 KiB RE2 limit.
    const abrPatterns = [
      "^[^?#]*\\.(m3u8|mpd|ism[va]?|ism/Manifest)(\\?|\\(|$)",
      "^[^?#]*\\.(m4[svaif]|cmf[va]?|m2?ts|fmp4|mp4|webm)(\\?|$)",
      "^[^?#]*\\.(mp3|aac|opus|flac)(\\?|$)",
      "^[^?#]*\\.(webvtt|vtt|ttml|dfxp|srt|ass|ssa)(\\?|$)",
    ];
    for (const regexFilter of abrPatterns) {
      if (!isRe2BudgetSafe(regexFilter)) {
        throw Error("ABR regex exceeds RE2 budget safety guard: " + regexFilter);
      }
      rules.push({
        id: rules.length + 1,
        priority: 80,
        action: { type: "allow" },
        condition: scopeConditionToHosts(
          {
            resourceTypes: ["xmlhttprequest", "media", "other"],
            excludedRequestDomains: ABR_EXCLUDED_DOMAINS,
            regexFilter,
          },
          allowedHosts,
        ),
      });
    }
  }

  const regexCount = rules.filter(
    (r) => typeof r.condition.regexFilter === "string",
  ).length;
  if (regexCount > MAX_REGEX_RULES_PER_RULESET)
    throw Error(
      `Regex rule limit exceeded (${regexCount} > ${MAX_REGEX_RULES_PER_RULESET})`,
    );
  report.regexCount = regexCount;

  return { rules, report };
}

const OTT_ALLOWED_KEYS = new Set([
  "urlFilter",
  "regexFilter",
  "resourceTypes",
  "excludedResourceTypes",
  "initiatorDomains",
  "excludedInitiatorDomains",
  "requestDomains",
  "excludedRequestDomains",
  "domainType",
  "requestMethods",
  "isUrlFilterCaseSensitive",
]);

export function buildOttRuleset(source, allowedHosts = loadStreamingHosts()) {
  const raw =
    source ??
    JSON.parse(
      readFileSync(
        new URL("../filters/ott-rules.json", import.meta.url),
        "utf8",
      ),
    );
  if (!Array.isArray(raw)) throw Error("Invalid OTT ruleset source.");
  const rules = [];
  const seen = new Set();
  const report = {
    total: 0,
    block: 0,
    allow: 0,
    redirect: 0,
    regexCount: 0,
    duplicates: 0,
    outsideHostScope: 0,
  };

  for (const entry of raw) {
    if (targetsExtensionScheme(entry))
      throw Error("OTT rule cannot target extension schemes.");
    const priority = entry.priority ?? 42;
    if (!Number.isInteger(priority) || priority < 1 || priority >= 100)
      throw Error("Invalid OTT rule priority: " + priority);
    if (!entry.condition || typeof entry.condition !== "object")
      throw Error("Missing OTT rule condition.");
    for (const k of Object.keys(entry.condition)) {
      if (!OTT_ALLOWED_KEYS.has(k))
        throw Error("Unsupported OTT condition key: " + k);
    }
    if (
      typeof entry.condition.regexFilter === "string" &&
      !isRe2BudgetSafe(entry.condition.regexFilter)
    ) {
      throw Error("Unsafe or oversized RE2 regex in OTT rules: " + entry.condition.regexFilter);
    }

    const type = entry.action?.type;
    if (!["block", "allow", "redirect"].includes(type))
      throw Error("Unsupported OTT action type: " + type);

    let action;
    if (type === "redirect") {
      const extPath = entry.action.redirect?.extensionPath;
      if (typeof extPath !== "string" || !extPath.startsWith("/war/"))
        throw Error("Invalid OTT redirect path: " + extPath);
      const base = extPath.slice("/war/".length);
      if (!WAR_FILES.has(base))
        throw Error("Missing WAR stub for OTT redirect: " + extPath);
      action = { type: "redirect", redirect: { extensionPath: extPath } };
    } else {
      action = { type };
    }

    const scopedCondition = scopeConditionToHosts(entry.condition, allowedHosts);
    if (!scopedCondition) {
      report.outsideHostScope++;
      continue;
    }

    const rule = {
      priority,
      action,
      condition: scopedCondition,
    };
    const identity = JSON.stringify(rule);
    if (seen.has(identity)) {
      report.duplicates++;
      continue;
    }
    seen.add(identity);
    rules.push({ ...rule, id: rules.length + 1 });
    report[type]++;
    if (typeof rule.condition.regexFilter === "string") report.regexCount++;
  }

  if (report.regexCount > MAX_REGEX_RULES_PER_RULESET)
    throw Error(
      `OTT regex rule limit exceeded (${report.regexCount} > ${MAX_REGEX_RULES_PER_RULESET})`,
    );
  report.total = rules.length;
  return { rules, report };
}
