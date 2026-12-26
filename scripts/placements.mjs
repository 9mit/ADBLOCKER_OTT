// Extract validated, site-scoped CSS4 placement selectors from uBOL's signed selector indices.
// Negative entries are bitwise complements of the corresponding selector index.

const PROCEDURAL_RE =
  /##\+js|#@#|\+js\(|:-abp-|:style\(|:upward\(|:remove(?:-attr|-class)?\(|:has-text\(|:matches-(?:css|attr|prop)|:xpath\(|:min-text-length\(|:watch-attr\(|:others\(|\^script:/i;

const BANNED_STANDALONE_RE =
  /^(?:[.#](?:overlay|popup|modal|banner|promo|sponsor|sponsored|dialog)|div\[data-testid=["']?bbtype-video["']?\]|\[(?:class|id)\s*[*^$~|]?=\s*["']?(?:sponsor|popup|modal|overlay|banner|promo|dialog)["']?(?:\s+[is])?\]|\[role\s*=\s*["']?dialog["']?\]|\[aria-modal\s*=\s*["']?true["']?\]|\[id\^=["']?promo["']?\])$/i;

const BANNED_SUBSTRING_ATTR_RE =
  /\[(?:class|id)\s*\*=\s*["']?(?:sponsor|popup|modal|overlay|banner|promo|dialog)/i;

const EXTENSION_UI_RE =
  /sponsorblock|sponsorSkipNotice|#previewbar|\.ytp-sb-|efyt|enhancer-for-youtube|ryd-bar|ytd-sentiment-bar-renderer|darkreader|lln-|lr-subtitle|teleparty|tp-chat|bitwarden|bwautofill|1password|onepassword|chrome-extension:|edge-extension:|moz-extension:/i;

const PLAYER_CONTROL_RE =
  /(?:^|[\s>+~,(])(?:video(?:\[[^\]]*\])*|#movie_player|\.html5-video-player|\.video-js|\.video|\.video-player(?:-(?:wrapper|container|placeholder))?|\.video-wrap|\.video-container|#video|\.controls-right|\.ytp-chrome-bottom|\.ytp-settings-menu|\.ytp-panel|\.ytp-menuitem|\.ytp-skip-ad-button|\.ytp-ad-skip-button(?:-modern|-container)?|\.ytp-ad-module|\.ytp-ad-player-overlay(?:-layout)?|\.vjs-control-bar|\[data-a-target=["']?player-settings-button["']?\]|\.captions|\.subtitles)(?:$|[\s>+~),])/i;

export function isValidCssSelector(selector) {
  if (typeof selector !== "string") return false;
  const s = selector.trim();
  if (!s || s.startsWith("{") || s.startsWith("!")) return false;
  if (PROCEDURAL_RE.test(s)) return false;

  let quote = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && i + 1 < s.length) {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "{" || ch === "}" || ch === ";") {
      return false;
    } else if (ch === "(") {
      parenDepth++;
    } else if (ch === ")") {
      if (--parenDepth < 0) return false;
    } else if (ch === "[") {
      bracketDepth++;
    } else if (ch === "]") {
      if (--bracketDepth < 0) return false;
    }
  }
  if (quote || parenDepth !== 0 || bracketDepth !== 0) return false;
  if (/^[>+~,]/.test(s) || /[>+~,]$/.test(s)) return false;
  return true;
}

export function isSafeSelector(selector) {
  const s = selector.trim();
  if (BANNED_STANDALONE_RE.test(s)) return false;
  if (BANNED_SUBSTRING_ATTR_RE.test(s)) return false;
  if (EXTENSION_UI_RE.test(s)) return false;
  if (PLAYER_CONTROL_RE.test(s)) return false;
  return true;
}

export function indexPlacements(data, curated) {
  if (
    data.rulesetId !== "easylist" ||
    data.regexes.length ||
    data.hostnames.length !== data.selectorListRefs.length
  )
    throw Error("Unknown upstream placement index format");

  const byHost = new Map(),
    omitted = new Set();
  const curatedSelectors = new Set(Object.values(curated).flat());

  function add(host, kind, selector) {
    if (!byHost.has(host))
      byHost.set(host, { hide: new Set(), except: new Set() });
    byHost.get(host)[kind].add(selector);
  }

  for (const [index, host] of data.hostnames.entries()) {
    const row = data.selectorLists[data.selectorListRefs[index]];
    if (typeof row !== "string" || !/^-?\d+(?:,-?\d+)*$/.test(row))
      throw Error("Invalid selector list for " + host);
    for (const ref of row.split(",").map(Number)) {
      const selector = data.selectors[ref < 0 ? ~ref : ref];
      if (typeof selector !== "string")
        throw Error("Invalid selector reference for " + host);
      if (
        !curatedSelectors.has(selector) &&
        (!isValidCssSelector(selector) || !isSafeSelector(selector))
      )
        continue;
      if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/.test(host)) {
        if (ref < 0) omitted.add(selector);
        continue;
      }
      if (ref < 0 || !curatedSelectors.has(selector))
        add(host, ref < 0 ? "except" : "hide", selector);
    }
  }

  for (const [host, selectors] of Object.entries(curated)) {
    for (const selector of selectors) {
      if (!isValidCssSelector(selector) || !isSafeSelector(selector))
        throw Error("Unsafe or invalid curated placement selector: " + selector);
      add(host, "hide", selector);
    }
  }

  const index = Object.create(null);
  let sites = 0,
    placements = 0;
  for (const [host, entry] of byHost) {
    const hide = [...entry.hide].filter(
      (s) => !omitted.has(s) && !entry.except.has(s),
    );
    const except = [...entry.except].filter((s) => !omitted.has(s));
    if (hide.length || except.length) index[host] = { hide, except };
    if (hide.length) {
      sites++;
      placements += hide.length;
    }
  }
  return { index, sites, placements };
}
