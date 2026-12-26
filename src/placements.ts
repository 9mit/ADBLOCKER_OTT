export interface PlacementIndex {
  [hostname: string]: { hide: string[]; except: string[] } | undefined;
}
export interface GenericSlots {
  selectors: string[];
  exceptions: Record<string, string[] | undefined>;
  disabled: Set<string>;
}

/** Companion extensions, player controls, and overly broad selectors we never hide. */
const protectedPatterns = [
  /sponsorblock/i,
  /sponsorSkipNotice/,
  /previewbar/,
  /ytp-sb-/,
  /efyt/i,
  /enhancer-for-youtube/i,
  /ryd-bar/,
  /sentiment-bar/,
  /darkreader/i,
  /\blln-/,
  /lr-subtitle/,
  /teleparty/i,
  /tp-chat/,
  /bitwarden/i,
  /bwautofill/,
  /1password/i,
  /onepassword/i,
  /chrome-extension:\/\//i,
  /edge-extension:\/\//i,
  /ytp-chrome-bottom/,
  /ytp-settings-menu/,
  /ytp-caption-window-container/,
  /ytp-(?:skip-ad|ad-skip)-button/,
  /atvwebplayersdk-skipad-button/,
  /^\.ytp-ad-(?:module|player-overlay(?:-layout)?)$/,
  /vjs-control-bar/,
  /vjs-text-track-display/,
  /player-settings-button/,
  /^\.(?:overlay|popup|modal|banner|promo)$/,
  /^div\[data-testid=["']?bbtype-video["']?\]$/i,
  /\[(?:class|id)\*=["']?(?:sponsor|popup|modal|overlay|banner|promo|dialog)["']?\]/i,
];

function isProtectedSelector(selector: string): boolean {
  return protectedPatterns.some((pattern) => pattern.test(selector));
}

function suffixes(host: string) {
  const labels = host.split(".");
  return labels.map((_, i) => labels.slice(i).join("."));
}

export function placementsFor(
  index: PlacementIndex,
  hostname: string,
  top: string,
  slots: GenericSlots,
) {
  const selectors = new Set<string>(),
    exceptions = new Set<string>();
  const frameSites = suffixes(hostname);
  const allSites =
    top === hostname ? frameSites : [...frameSites, ...suffixes(top)];
  if (!allSites.some((site) => slots.disabled.has(site))) {
    const excluded = new Set(
      allSites.flatMap((site) => slots.exceptions[site] ?? []),
    );
    for (const s of slots.selectors) if (!excluded.has(s)) selectors.add(s);
  }
  for (const site of frameSites) {
    const entry = index[site];
    if (!Object.hasOwn(index, site) || !entry) continue;
    for (const selector of entry.hide) selectors.add(selector);
    for (const selector of entry.except) exceptions.add(selector);
  }
  for (const selector of exceptions) selectors.delete(selector);
  const safe: string[] = [];
  for (const s of selectors) {
    if (!isProtectedSelector(s)) safe.push(s);
  }
  return safe;
}
