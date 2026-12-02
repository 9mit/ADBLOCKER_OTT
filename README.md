# ADBLOCKER_OTT

A Manifest V3 content and streaming ad blocker for Chromium 145+ (Chrome, Edge, Brave). Built in strict TypeScript using `declarativeNetRequest`, local inert redirect stubs, and non-destructive `MAIN` / `ISOLATED` world scripts.

## Why this exists

Most MV3 blockers either rely solely on EasyList (which misses OTT ad-break APIs, stitched HLS/DASH cues, and YouTube player payloads) or break high-bitrate streams and other installed extensions by blindly blocking CDNs and overwriting `window.fetch` or `JSON.parse`.

`ADBLOCKER_OTT` separates network blocking, surrogate redirects, manifest/JSON pruning, and DOM hiding behind strict DNR priorities and reversible prototype chains:

- **Zero playback quality drop**: ABR manifests, segments, subtitles, `googlevideo.com/videoplayback`, Twitch UHD (`ttvnw.net`), and Widevine/PlayReady/FairPlay DRM license endpoints are explicitly protected above generic rules.
- **Extension coexistence**: `MAIN` world wrappers chain existing functions via `Reflect.apply`, keep descriptors `configurable: true`, skip `chrome-extension://` / `edge-extension://` schemes, and never hide UI from SponsorBlock, Return YouTube Dislike, Enhancer for YouTube, Dark Reader, Language Reactor, Teleparty, Bitwarden, or 1Password.
- **Trusted Types & strict CSP safe**: No `eval`, `new Function`, `innerHTML`, or inline script injection.

## Filtering modes

| Mode | Network DNR + `/war/*` Stubs | Cosmetic CSS + Skip Clicker | `MAIN`-World OTT & YouTube Engine |
| :--- | :--- | :--- | :--- |
| **Basic** | Yes | - | - |
| **Optimal** | Yes | Yes | - |
| **Complete** *(default)* | Yes | Yes | Yes |

Click the toolbar icon to toggle protection for the current site, switch filtering modes, or toggle **Ads & OTT Shield** and **Privacy & Trackers**. Open **Settings** to manage trusted domains, toggle `EasyList` / `OTT Shield` / `EasyPrivacy`, write custom network (`||host^`, `@@||host^`) and cosmetic (`domain##selector`, `##selector`) rules, or export/import JSON settings.

## Architecture

### DNR rule priority stack

Chrome evaluates matching declarative rules strictly by priority. Every tier has a fixed range so protections, overrides, and user allowlists never fight each other:

```text
1000   Trusted sites (topDomains allow — bypasses all lower rules)
 200   Custom user allow rules (@@||host^)
 100   Custom user block rules (||host^)
  90   Core stream & DRM allowlists (googlevideo playback, ttvnw.net, Widevine/FairPlay/PlayReady, Netflix/Apple/Prime core)
  85   Explicit OTT & video ad blocks + /war/* redirects (IMA SDK, VAST/VMAP, Hotstar, JioAds, Hulu, Pluto, YouTube ad endpoints)
  80   Generic ABR media/caption protection (.m3u8, .mpd, .m4s, .ts, .vtt excluding ad servers)
<=41   Projected EasyList & EasyPrivacy rules (main + RE2 regexes + /war/* redirects + vetted CSP headers)
```

Putting explicit OTT ad endpoints and `/war/*` redirects at priority `85` prevents the generic priority-`80` ABR rule from accidentally force-allowing ad manifests and segments.

### Dual-world runtime

1. **Service worker (`src/worker.ts`)**: Serializes settings transactions (`src/transaction.ts`), reconciles `easylist`, `ott-video`, `easyprivacy`, and dynamic custom rules, enables native DNR action badge counts, and registers `adblocker-main` (`MAIN`, `document_start`) and `adblocker-isolated` (`ISOLATED`, `document_start`) with `matchOriginAsFallback: true` and `excludeMatches` for trusted sites.
2. **MAIN world (`src/main-world.ts`)**: Self-contained IIFE compiled with zero imports/exports. Uses `Symbol.for` idempotent guards and O(1) hostname/URL fast paths so binary segments and non-OTT traffic pay near-zero overhead:
   - **YouTube**: Prunes `adPlacements`, `playerAds`, `adSlots`, enforcement modals, and feed/Shorts ad renderers across `ytInitialPlayerResponse`, `ytInitialData`, `JSON.parse`, `fetch`, and `XHR`; mutes and accelerates `#movie_player.ad-showing` while restoring user `muted` and `playbackRate` afterward.
   - **OTT streaming**: Strips MPEG-DASH `.mpd` ad `<Period>` blocks, Live/VOD HLS `.m3u8` cue/discontinuity segments, and platform JSON ad payloads across Hotstar/Disney+, Netflix, Prime Video, Twitch (UHD-preserving stitched-ad segment swap via `fetch` and `Worker`), JioCinema, SonyLIV, Zee5, MX Player, Hulu, Max, Peacock, Paramount+, Crunchyroll, Tubi, Pluto TV, Plex, Apple TV+, and Dailymotion.
   - **Popunder & bait guard**: Neutralizes common adblock-detection bait globals and blocks unrequested popunder `window.open` targets while exempting OAuth and payment providers.
3. **ISOLATED world (`src/content.ts`, `src/placements.ts`)**: Injects site-scoped CSS4 cosmetic rules via a single `CSSStyleSheet` (`document.adoptedStyleSheets`), monitors active `<video>` elements to auto-suspend any selector that hides a player, and clicks visible/hit-testable skip buttons.

## Repository structure

```text
.
├── dist/                   # Clean unpacked production extension (33 files, built by npm run build)
├── filters/
│   ├── ott-rules.json      # Curated OTT/YouTube DNR blocks, /war/* redirects, and CDN/DRM allowlists
│   └── placements.txt      # Curated site-scoped CSS4 selectors (YouTube, OTT, news)
├── public/
│   ├── icons/              # Extension icons (16, 32, 48, 128 px)
│   ├── war/                # Local inert redirect stubs (google-ima3.js, vast-empty.xml, noop-1s.mp4, 1x1.gif, etc.)
│   ├── manifest.json       # MV3 manifest (minimum_chrome_version: 145, use_dynamic_url: true for war/*)
│   ├── popup.html          # Toolbar popup UI
│   ├── options.html        # Settings & custom filter editor UI
│   └── ui.css              # Shared light/dark UI stylesheet
├── scripts/
│   ├── build.mjs           # Ephemeral TS staging, rule generation, strict dist/ allowlist validator
│   ├── filter-build.mjs    # EasyList/EasyPrivacy DNR projector + RE2 2 KiB budget checker + OTT ruleset builder
│   └── placements.mjs      # Cosmetic selector validator & companion-extension/control safety filter
├── src/
│   ├── main-world.ts       # Standalone MAIN-world YouTube/OTT/scriptlet engine
│   ├── worker.ts           # MV3 background service worker (DNR + script registration)
│   ├── content.ts          # ISOLATED-world CSS sheet manager, video visibility guard, skip clicker
│   ├── placements.ts       # Runtime selector resolution and protection filter
│   ├── model.ts            # Versioned settings validation & custom network/cosmetic compiler
│   ├── transaction.ts      # Atomic apply/save rollback helper
│   └── ui.ts               # Popup & options controller
├── vendor/                 # SHA-256 pinned upstream EasyList/EasyPrivacy JSON snapshots & COPYING
├── package.json
├── tsconfig.json
└── THIRD-PARTY.md
```

## Install (unpacked)

1. Open `chrome://extensions` or `edge://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` directory.

## Build from source

Requires Node.js `>= 22.16`. On Windows PowerShell, use `npm.cmd` if `npm.ps1` execution is restricted.

```sh
npm install
npm run build
```

`npm run build` compiles `src/*.ts` into a temporary staging folder, verifies all `vendor/` SHA-256 digests against `vendor/sources.json`, builds `rules/{easylist,ott-video,easyprivacy}.json` and `placements.json`, validates every file in `dist/` against a strict production allowlist, and removes temporary build directories. Run `npm run clean` to remove `dist/` and build leftovers.

## Licensing & third-party notices

Original source code and local `public/war/*` redirect stubs are licensed under **GPL-3.0-or-later**. Packaged EasyList and EasyPrivacy outputs are derived from pinned `uBOL-home` / EasyList snapshots under `vendor/`. See [THIRD-PARTY.md](THIRD-PARTY.md) and `vendor/COPYING` for full attribution and license terms.
