"use strict";
// Standalone MAIN-world streaming engine v3.1.0 (zero imports/exports, streaming hosts only).
// Architecture: Ghost-Fulfillment & Media-Boundary Architecture (GF-MBA) v3.1
// Guarantees:
//   1. Zero Function.prototype.toString or Proxy cloaking (passes cross-realm checks).
//   2. Schema-preserving YouTube ad-slot neutralization (empties ad arrays to [] without
//      breaking player response structure or touching DRM/streamingData).
//   3. Zero video.playbackRate acceleration (permanently eliminates speed bug & QoE flags).
//   4. Deterministic VideoSessionGuard (navigationEpoch + canonical media ID) prevents
//      wrong-video / autoplay switches.
(() => {
    const GUARD = Symbol("gfmba.main.v3.1");
    const g = globalThis;
    if (g[GUARD])
        return;
    g[GUARD] = true;
    const HOST = (() => {
        try {
            return (globalThis.location?.hostname ?? "").toLowerCase();
        }
        catch {
            return "";
        }
    })();
    if (!HOST)
        return;
    function hostMatches(host, domain) {
        return host === domain || host.endsWith("." + domain);
    }
    function isAmazonHost(host) {
        return (hostMatches(host, "primevideo.com") ||
            /(?:^|\.)amazon\.[a-z.]{2,}$/.test(host));
    }
    const isYouTube = hostMatches(HOST, "youtube.com") ||
        hostMatches(HOST, "youtube-nocookie.com") ||
        hostMatches(HOST, "youtubekids.com");
    const isTwitch = hostMatches(HOST, "twitch.tv");
    const isPrimeVideo = isAmazonHost(HOST);
    const isNetflix = hostMatches(HOST, "netflix.com");
    const isHotstar = hostMatches(HOST, "hotstar.com") ||
        hostMatches(HOST, "hotstarext.com") ||
        hostMatches(HOST, "disneyplus.com");
    const isJioCinema = hostMatches(HOST, "jiocinema.com");
    const isSonyLiv = hostMatches(HOST, "sonyliv.com");
    const isZee5 = hostMatches(HOST, "zee5.com");
    const isMxPlayer = hostMatches(HOST, "mxplayer.in") || hostMatches(HOST, "mxplay.com");
    const isHulu = hostMatches(HOST, "hulu.com");
    const isMax = hostMatches(HOST, "max.com");
    const isPeacock = hostMatches(HOST, "peacocktv.com");
    const isParamount = hostMatches(HOST, "paramountplus.com") ||
        hostMatches(HOST, "theplatform.com");
    const isCrunchyroll = hostMatches(HOST, "crunchyroll.com");
    const isTubi = hostMatches(HOST, "tubitv.com") || hostMatches(HOST, "tubi.io");
    const isPluto = hostMatches(HOST, "pluto.tv");
    const isPlex = hostMatches(HOST, "plex.tv");
    const isAppleTv = hostMatches(HOST, "tv.apple.com");
    const isDailymotion = hostMatches(HOST, "dailymotion.com");
    const isOttHost = isPrimeVideo ||
        isNetflix ||
        isHotstar ||
        isJioCinema ||
        isSonyLiv ||
        isZee5 ||
        isMxPlayer ||
        isHulu ||
        isMax ||
        isPeacock ||
        isParamount ||
        isCrunchyroll ||
        isTubi ||
        isPluto ||
        isPlex ||
        isAppleTv ||
        isDailymotion ||
        isTwitch;
    if (!isYouTube && !isOttHost)
        return;
    function extractCanonicalMediaId(href) {
        try {
            const u = new URL(href);
            if (isYouTube) {
                const v = u.searchParams.get("v");
                if (v)
                    return `yt:${v}`;
                const shorts = /^\/shorts\/([^/?#]+)/.exec(u.pathname);
                if (shorts?.[1])
                    return `yt:s:${shorts[1]}`;
                const live = /^\/live\/([^/?#]+)/.exec(u.pathname);
                if (live?.[1])
                    return `yt:l:${live[1]}`;
                return `yt:p:${u.pathname}`;
            }
            return `${u.hostname}${u.pathname}`;
        }
        catch {
            return href;
        }
    }
    const session = {
        epoch: 1,
        mediaId: extractCanonicalMediaId(globalThis.location.href),
        settledAt: performance.now(),
        userRate: 1,
        userRateLocked: false,
    };
    function advanceSession(nextHref) {
        const nextId = extractCanonicalMediaId(nextHref ?? globalThis.location.href);
        if (nextId !== session.mediaId) {
            session.epoch++;
            session.mediaId = nextId;
            session.settledAt = performance.now();
        }
    }
    function isWithinNavigationSettleWindow(ms = 450) {
        return performance.now() - session.settledAt < ms;
    }
    document.addEventListener("pointerdown", (ev) => {
        if (!ev.isTrusted)
            return;
        const target = ev.target;
        if (!(target instanceof Element))
            return;
        const anchor = target.closest("a[href]");
        if (!(anchor instanceof HTMLAnchorElement))
            return;
        const href = anchor.href;
        if (href && (href.includes("/watch") || href.includes("/shorts/") || href.includes("/play"))) {
            advanceSession(href);
        }
    }, true);
    globalThis.addEventListener("popstate", () => advanceSession());
    globalThis.addEventListener("yt-navigate-start", () => {
        session.epoch++;
        session.settledAt = performance.now();
    });
    globalThis.addEventListener("yt-navigate-finish", () => advanceSession());
    const trackedVideos = new WeakSet();
    const lastTrustedGestureAt = { t: 0 };
    for (const evt of ["pointerdown", "keydown"]) {
        document.addEventListener(evt, (ev) => {
            if (ev.isTrusted)
                lastTrustedGestureAt.t = performance.now();
        }, true);
    }
    function attachRateIntegrityGuard(video) {
        if (trackedVideos.has(video))
            return;
        trackedVideos.add(video);
        video.addEventListener("ratechange", () => {
            const rate = video.playbackRate;
            if (!Number.isFinite(rate) || rate <= 0)
                return;
            const userInitiated = performance.now() - lastTrustedGestureAt.t < 1500;
            if (userInitiated && rate <= 2.5) {
                session.userRate = rate;
                session.userRateLocked = true;
                return;
            }
            if (!userInitiated && rate > 2.0) {
                try {
                    video.playbackRate = session.userRateLocked ? session.userRate : 1;
                }
                catch {
                    // Ignore.
                }
            }
        });
    }
    const origFetch = globalThis.fetch;
    const origRespJson = Response.prototype.json;
    const origRespText = Response.prototype.text;
    const origJsonParse = JSON.parse;
    function isRecord(v) {
        return typeof v === "object" && v !== null && !Array.isArray(v);
    }
    function extractFetchUrl(input) {
        if (typeof input === "string")
            return input;
        if (input instanceof URL)
            return input.href;
        if (input instanceof Request)
            return input.url;
        return String(input ?? "");
    }
    // =========================================================================
    // 2. YouTube Complete Ad Neutralization
    //    Layer A: Schema-preserving payload sanitizer (empties ad arrays to [])
    //             on ytInitialPlayerResponse, ytInitialData, /youtubei/v1/player,
    //             /next, /browse, /search, /reel_watch_sequence.
    //    Layer B: Instant Ad-Pod Termination fallback (if SSAI/cached ad appears)
    //             — NEVER touches playbackRate; guarded by epoch + ad overlay check.
    // =========================================================================
    if (isYouTube) {
        const YT_EMPTY_ARRAY_KEYS = new Set([
            "adPlacements",
            "playerAds",
            "adSlots",
        ]);
        const YT_AD_RENDERERS = new Set([
            "adSlotRenderer",
            "promotedSparklesWebRenderer",
            "promotedSparklesTextSearchRenderer",
            "displayAdRenderer",
            "bannerPromoRenderer",
            "statementBannerRenderer",
            "mealbarPromoRenderer",
            "inFeedAdLayoutRenderer",
            "searchPyvRenderer",
            "promotedVideoRenderer",
            "compactPromotedVideoRenderer",
            "carouselAdRenderer",
            "brandVideoSingletonRenderer",
            "actionCompanionAdRenderer",
            "companionAdRenderer",
            "instreamVideoAdRenderer",
            "linearAdSequenceRenderer",
            "mastheadAdRenderer",
            "adSlotMetadata",
        ]);
        const YT_PROTECTED_KEYS = new Set([
            "streamingData",
            "formats",
            "adaptiveFormats",
            "videoDetails",
            "captions",
            "playerCaptionsTracklistRenderer",
            "storyboards",
            "endscreen",
            "cards",
            "heartbeatParams",
            "playbackTracking",
            "attestation",
        ]);
        function isYouTubeAdItem(item) {
            if (!isRecord(item))
                return false;
            if (item.isAd === true || "adSlotMetadata" in item || "adSlotRenderer" in item) {
                return true;
            }
            const keys = Object.keys(item);
            if (keys.length <= 12) {
                for (let i = 0; i < keys.length; i++) {
                    const k = keys[i];
                    if (k && YT_AD_RENDERERS.has(k))
                        return true;
                }
            }
            if (isRecord(item.richItemRenderer) && isYouTubeAdItem(item.richItemRenderer.content)) {
                return true;
            }
            if (isRecord(item.reelWatchEndpoint) && (item.reelWatchEndpoint.isAd === true || "adSlotMetadata" in item.reelWatchEndpoint)) {
                return true;
            }
            return false;
        }
        function sanitizeYouTubePayload(root) {
            if (typeof root !== "object" || root === null)
                return false;
            const seen = new WeakSet();
            let mutated = false;
            function walk(node, depth) {
                if (depth > 22 || typeof node !== "object" || node === null)
                    return;
                if (seen.has(node))
                    return;
                seen.add(node);
                if (Array.isArray(node)) {
                    let write = 0;
                    for (let read = 0; read < node.length; read++) {
                        const el = node[read];
                        if (isYouTubeAdItem(el)) {
                            mutated = true;
                            continue;
                        }
                        node[write++] = el;
                    }
                    if (write !== node.length)
                        node.length = write;
                    for (let i = 0; i < node.length; i++) {
                        walk(node[i], depth + 1);
                    }
                    return;
                }
                const obj = node;
                // Clear anti-adblock enforcement screen if streamingData is intact.
                if ("playabilityStatus" in obj && isRecord(obj.playabilityStatus)) {
                    const ps = obj.playabilityStatus;
                    if (isRecord(ps.errorScreen)) {
                        const es = ps.errorScreen;
                        let cleared = false;
                        if ("enforcementMessageViewModel" in es) {
                            delete es.enforcementMessageViewModel;
                            cleared = true;
                        }
                        if ("bkaEnforcementMessageViewModel" in es) {
                            delete es.bkaEnforcementMessageViewModel;
                            cleared = true;
                        }
                        if (cleared) {
                            mutated = true;
                            if (Object.keys(es).length === 0)
                                delete ps.errorScreen;
                            if (isRecord(obj.streamingData) && (ps.status === "ERROR" || ps.status === "UNPLAYABLE")) {
                                ps.status = "OK";
                                delete ps.reason;
                            }
                        }
                    }
                }
                const keys = Object.keys(obj);
                for (let i = 0; i < keys.length; i++) {
                    const k = keys[i];
                    if (!k || YT_PROTECTED_KEYS.has(k))
                        continue;
                    // Schema-preserving neutralization: empty ad arrays to [] instead of deleting keys.
                    if (YT_EMPTY_ARRAY_KEYS.has(k)) {
                        if (Array.isArray(obj[k]) && obj[k].length > 0) {
                            obj[k] = [];
                            mutated = true;
                        }
                        continue;
                    }
                    if (YT_AD_RENDERERS.has(k)) {
                        delete obj[k];
                        mutated = true;
                        continue;
                    }
                    walk(obj[k], depth + 1);
                }
            }
            walk(root, 0);
            return mutated;
        }
        // 2A. Self-cleaning property interceptors for ytInitialPlayerResponse & ytInitialData
        function installSelfCleaningGlobal(key) {
            try {
                const desc = Object.getOwnPropertyDescriptor(globalThis, key);
                if (desc && desc.configurable === false)
                    return;
                if (desc && "value" in desc) {
                    if (desc.value && typeof desc.value === "object") {
                        sanitizeYouTubePayload(desc.value);
                    }
                    return;
                }
                let stored = undefined;
                Object.defineProperty(globalThis, key, {
                    configurable: true,
                    enumerable: true,
                    get() {
                        return stored;
                    },
                    set(nextVal) {
                        if (nextVal && typeof nextVal === "object") {
                            try {
                                sanitizeYouTubePayload(nextVal);
                            }
                            catch {
                                // Never break page assignment.
                            }
                        }
                        stored = nextVal;
                        // Immediately restore plain native data property so descriptor checks see a normal global.
                        try {
                            Object.defineProperty(globalThis, key, {
                                value: nextVal,
                                writable: true,
                                enumerable: true,
                                configurable: true,
                            });
                        }
                        catch {
                            // Ignore.
                        }
                    },
                });
            }
            catch {
                // Ignore.
            }
        }
        installSelfCleaningGlobal("ytInitialPlayerResponse");
        installSelfCleaningGlobal("ytInitialData");
        // 2B. Clean Response.prototype.json hook for YouTube player/browse SPA requests
        function isYouTubeApiUrl(url) {
            const lower = url.toLowerCase();
            return (lower.includes("/youtubei/v1/player") ||
                lower.includes("/youtubei/v1/next") ||
                lower.includes("/youtubei/v1/browse") ||
                lower.includes("/youtubei/v1/search") ||
                lower.includes("/youtubei/v1/reel/reel_watch_sequence"));
        }
        if (typeof origRespJson === "function") {
            Response.prototype.json = function json() {
                const p = Reflect.apply(origRespJson, this, []);
                const url = this?.url ?? "";
                if (!url || !isYouTubeApiUrl(url))
                    return p;
                return p.then((data) => {
                    try {
                        sanitizeYouTubePayload(data);
                    }
                    catch {
                        // Preserve original payload on error.
                    }
                    return data;
                });
            };
        }
        // 2C. Lightweight JSON.parse hook for inline/XHR YouTube player responses
        const YT_HINT_RE = /"adPlacements"|"playerAds"|"adSlots"|"enforcementMessageViewModel"|"adSlotRenderer"/;
        if (typeof origJsonParse === "function") {
            JSON.parse = function parse(text, reviver) {
                const result = Reflect.apply(origJsonParse, JSON, [text, reviver]);
                try {
                    if (typeof text === "string" &&
                        text.length > 64 &&
                        YT_HINT_RE.test(text) &&
                        typeof result === "object" &&
                        result !== null) {
                        sanitizeYouTubePayload(result);
                    }
                }
                catch {
                    // Never fail JSON.parse.
                }
                return result;
            };
        }
        // 2D. Instant Ad-Pod Termination Fallback (zero playbackRate mutation, zero wrong-video switch)
        const adMutedState = new WeakMap();
        const observedPlayers = new WeakSet();
        const VEIL_ATTR = "data-gfmba-veil";
        const YT_SKIP_SELECTOR = "button.ytp-skip-ad-button,button.ytp-ad-skip-button-modern,button.ytp-ad-skip-button,.ytp-ad-skip-button-container button";
        const YT_AD_OVERLAY_SELECTOR = ".ytp-ad-player-overlay,.ytp-ad-player-overlay-layout,.ytp-ad-text,.ytp-ad-preview-container,.ytp-ad-skip-button-slot";
        function getPrimaryWatchPlayer() {
            const watchFlexy = document.querySelector("ytd-watch-flexy #movie_player");
            if (watchFlexy)
                return watchFlexy;
            const shortsPlayer = document.querySelector("ytd-shorts #shorts-player");
            if (shortsPlayer)
                return shortsPlayer;
            return document.getElementById("movie_player");
        }
        function clickYouTubeSkipIfPresent(player) {
            const btns = player.querySelectorAll(YT_SKIP_SELECTOR);
            for (let i = 0; i < btns.length; i++) {
                const btn = btns[i];
                if (!btn || btn.hasAttribute("disabled"))
                    continue;
                const box = btn.getBoundingClientRect();
                if (box.width > 0 && box.height > 0) {
                    btn.click();
                    return;
                }
            }
        }
        function handleYouTubeAdState(player, video, inAd) {
            if (!inAd) {
                const saved = adMutedState.get(video);
                if (saved) {
                    adMutedState.delete(video);
                    try {
                        video.muted = saved.prevMuted;
                        if (video.playbackRate > 2.0) {
                            video.playbackRate = session.userRateLocked ? session.userRate : 1;
                        }
                    }
                    catch {
                        // Ignore.
                    }
                }
                if (player instanceof HTMLElement && player.hasAttribute(VEIL_ATTR)) {
                    player.removeAttribute(VEIL_ATTR);
                    video.style.opacity = "";
                }
                return;
            }
            // Ad is active: mute + veil visually. NEVER increase playbackRate.
            let saved = adMutedState.get(video);
            if (!saved) {
                saved = { prevMuted: video.muted, seekedKey: "" };
                adMutedState.set(video, saved);
            }
            if (!video.muted) {
                try {
                    video.muted = true;
                }
                catch {
                    // Ignore.
                }
            }
            if (player instanceof HTMLElement && !player.hasAttribute(VEIL_ATTR)) {
                player.setAttribute(VEIL_ATTR, "1");
                video.style.opacity = "0";
            }
            // Confirm genuine ad UI overlay before attempting instant ad-end seek.
            const hasAdOverlay = Boolean(player.querySelector(YT_AD_OVERLAY_SELECTOR));
            if (hasAdOverlay &&
                !isWithinNavigationSettleWindow(350) &&
                !video.srcObject &&
                Number.isFinite(video.duration) &&
                video.duration > 0.5 &&
                video.duration <= 300 &&
                video.readyState >= 1) {
                const adKey = `${session.epoch}:${video.currentSrc}:${video.duration.toFixed(2)}`;
                if (saved.seekedKey !== adKey && video.currentTime < video.duration - 0.15) {
                    saved.seekedKey = adKey;
                    try {
                        video.currentTime = video.duration;
                    }
                    catch {
                        // Ignore.
                    }
                }
            }
            clickYouTubeSkipIfPresent(player);
        }
        function reconcileYouTubePlayer(player) {
            const video = player.querySelector("video");
            if (!(video instanceof HTMLVideoElement))
                return;
            attachRateIntegrityGuard(video);
            if (isWithinNavigationSettleWindow(250)) {
                handleYouTubeAdState(player, video, false);
                return;
            }
            const inAd = player.classList.contains("ad-showing") ||
                player.classList.contains("ad-interrupting");
            handleYouTubeAdState(player, video, inAd);
        }
        function watchPlayer(player) {
            if (observedPlayers.has(player))
                return;
            observedPlayers.add(player);
            const mo = new MutationObserver(() => reconcileYouTubePlayer(player));
            mo.observe(player, { attributes: true, attributeFilter: ["class"] });
        }
        function dismissEnforcementQuietly() {
            const enforcement = document.querySelector("ytd-enforcement-message-view-model");
            if (!enforcement)
                return;
            const dialog = enforcement.closest("tp-yt-paper-dialog");
            if (dialog && dialog.style.display !== "none") {
                dialog.style.display = "none";
                dialog.removeAttribute("opened");
            }
            const backdrops = document.querySelectorAll("tp-yt-iron-overlay-backdrop[opened]");
            for (let i = 0; i < backdrops.length; i++) {
                const bd = backdrops[i];
                if (bd) {
                    bd.style.display = "none";
                    bd.removeAttribute("opened");
                }
            }
        }
        const onMediaEvent = (ev) => {
            if (!(ev.target instanceof HTMLVideoElement))
                return;
            const primary = getPrimaryWatchPlayer();
            if (!primary || !primary.contains(ev.target))
                return;
            watchPlayer(primary);
            reconcileYouTubePlayer(primary);
            if (!document.hidden)
                dismissEnforcementQuietly();
        };
        for (const evt of ["loadedmetadata", "loadeddata", "playing", "timeupdate", "emptied"]) {
            document.addEventListener(evt, onMediaEvent, true);
        }
        let rafId = 0;
        const scheduleReconcile = () => {
            if (document.hidden || rafId)
                return;
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                advanceSession();
                const primary = getPrimaryWatchPlayer();
                if (primary) {
                    watchPlayer(primary);
                    reconcileYouTubePlayer(primary);
                }
                dismissEnforcementQuietly();
            });
        };
        const mountObservers = () => {
            const popupRoot = document.querySelector("ytd-popup-container");
            if (popupRoot) {
                const mo = new MutationObserver(scheduleReconcile);
                mo.observe(popupRoot, { childList: true, subtree: false });
            }
            scheduleReconcile();
        };
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", mountObservers, { once: true });
        }
        else {
            mountObservers();
        }
        globalThis.addEventListener("yt-navigate-finish", scheduleReconcile);
        return;
    }
    // =========================================================================
    // 3. OTT Streaming Architecture: Live & VOD Manifest Splicing + Clean Fetch
    // =========================================================================
    function stripQueryHash(url) {
        const q = url.indexOf("?");
        const h = url.indexOf("#");
        const cut = q === -1 ? h : h === -1 ? q : Math.min(q, h);
        return cut === -1 ? url : url.slice(0, cut);
    }
    function isBinaryOrDrmUrl(rawUrl) {
        const lower = rawUrl.toLowerCase();
        if (lower.includes("/license") ||
            lower.includes("widevine") ||
            lower.includes("playready") ||
            lower.includes("fairplay") ||
            lower.includes("drmtoday.com") ||
            lower.includes("nflxvideo.net") ||
            lower.includes("itunes.apple.com")) {
            return true;
        }
        const clean = stripQueryHash(lower);
        return /\.(?:m4s|m4i|m4f|m4v|m4a|ts|m2ts|mp4|webm|aac|mp3|opus|cmf[va]?|vtt|ttml|srt|key|wasm|png|jpe?g|webp|gif|svg|woff2?|css|js)$/.test(clean);
    }
    function isManifestUrl(lowerUrl) {
        const clean = stripQueryHash(lowerUrl);
        return clean.endsWith(".m3u8") || clean.endsWith(".mpd");
    }
    function isAdSegmentUrl(url) {
        const lower = url.toLowerCase();
        if (lower.includes("dai.google.com") ||
            lower.includes("doubleclick.net") ||
            lower.includes("googlesyndication.com") ||
            lower.includes("innovid.com") ||
            lower.includes("springserve.com") ||
            lower.includes("spotxchange.com") ||
            lower.includes("fwmrm.net") ||
            lower.includes("jioads") ||
            lower.includes("bifrost-api.hotstar.com") ||
            lower.includes("stitched-ad")) {
            return true;
        }
        const clean = stripQueryHash(lower);
        return /\/(?:ads(?:\/|$)|(?:adserver|preroll|midroll|postroll|adbreak|ad_break)(?:\/|[._-]|$))/.test(clean);
    }
    function spliceHlsManifest(m3u8) {
        const upper = m3u8.toUpperCase();
        if (!upper.includes("#EXT-X-CUE-OUT") &&
            !upper.includes("#EXT-X-DISCONTINUITY") &&
            !upper.includes("#EXT-X-DATERANGE") &&
            !upper.includes("STITCHED-AD") &&
            !upper.includes("SCTE35")) {
            return m3u8;
        }
        const isVod = upper.includes("#EXT-X-ENDLIST") ||
            upper.includes("#EXT-X-PLAYLIST-TYPE:VOD");
        const lines = m3u8.split(/\r?\n/);
        const out = [];
        let inCue = false;
        let droppedLeadingSegs = 0;
        let seenContentSeg = false;
        let needDiscontinuity = false;
        let lastMap = "";
        let lastKey = "";
        let emittedMap = "";
        let emittedKey = "";
        let modified = false;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const u = line.trim().toUpperCase();
            if (u.startsWith("#EXT-X-DATERANGE") &&
                (u.includes("SCTE35") ||
                    u.includes("STITCHED-AD") ||
                    u.includes('CLASS="AD"') ||
                    u.includes("X-ASSET-"))) {
                modified = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-OUT") && !u.startsWith("#EXT-X-CUE-OUT-CONT")) {
                inCue = true;
                modified = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-OUT-CONT")) {
                inCue = true;
                modified = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-IN")) {
                inCue = false;
                if (seenContentSeg)
                    needDiscontinuity = true;
                modified = true;
                continue;
            }
            if (u.startsWith("#EXT-X-MAP:")) {
                lastMap = line;
                if (!inCue) {
                    emittedMap = line;
                    out.push(line);
                }
                continue;
            }
            if (u.startsWith("#EXT-X-KEY:")) {
                lastKey = line;
                if (!inCue) {
                    emittedKey = line;
                    out.push(line);
                }
                continue;
            }
            if (inCue) {
                if (!u.startsWith("#") && u.length > 0 && !seenContentSeg) {
                    droppedLeadingSegs++;
                }
                continue;
            }
            if (u.startsWith("#EXTINF:")) {
                const nextLine = lines[i + 1] ?? "";
                if (nextLine && !nextLine.startsWith("#") && isAdSegmentUrl(nextLine)) {
                    modified = true;
                    if (!seenContentSeg)
                        droppedLeadingSegs++;
                    else
                        needDiscontinuity = true;
                    i++;
                    continue;
                }
            }
            if (!u.startsWith("#") && u.length > 0) {
                if (needDiscontinuity) {
                    out.push("#EXT-X-DISCONTINUITY");
                    if (lastMap && lastMap !== emittedMap) {
                        out.push(lastMap);
                        emittedMap = lastMap;
                    }
                    if (lastKey && lastKey !== emittedKey) {
                        out.push(lastKey);
                        emittedKey = lastKey;
                    }
                    needDiscontinuity = false;
                }
                seenContentSeg = true;
            }
            out.push(line);
        }
        if (!modified || !seenContentSeg)
            return m3u8;
        if (!isVod && droppedLeadingSegs > 0) {
            for (let i = 0; i < out.length; i++) {
                const l = out[i] ?? "";
                if (l.toUpperCase().startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
                    const cur = Number(l.slice("#EXT-X-MEDIA-SEQUENCE:".length).trim());
                    if (Number.isFinite(cur)) {
                        out[i] = `#EXT-X-MEDIA-SEQUENCE:${cur + droppedLeadingSegs}`;
                    }
                    break;
                }
            }
        }
        return out.join("\n");
    }
    function parseIsoDuration(raw) {
        const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(raw.trim());
        if (!m)
            return NaN;
        return (Number(m[1] ?? 0) * 86400 +
            Number(m[2] ?? 0) * 3600 +
            Number(m[3] ?? 0) * 60 +
            Number(m[4] ?? 0));
    }
    function formatIsoDuration(sec) {
        return `PT${Number(Math.max(0, sec).toFixed(3))}S`;
    }
    function spliceDashManifest(mpd) {
        if (!mpd.includes("<Period"))
            return mpd;
        const isDynamic = /\btype\s*=\s*["']dynamic["']/i.test(mpd);
        const periodRe = /<Period\b[^>]*>[\s\S]*?<\/Period>|<Period\b[^>]*\/>/gi;
        const periods = [];
        let m;
        while ((m = periodRe.exec(mpd)) !== null) {
            const xml = m[0];
            const openTag = /^<Period\b[^>]*>/i.exec(xml)?.[0] ?? "";
            const idAttr = /\bid\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const startAttr = /\bstart\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const durAttr = /\bduration\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const isAdId = /(?:^|[-_])(ad|ads|adbreak|ad_break|preroll|midroll|postroll)(?:[-_\d]|$)/i.test(idAttr);
            const hasAdBase = /<(?:BaseURL|SegmentURL)\b[^>]*>([^<]+)/i.test(xml) && isAdSegmentUrl(xml);
            periods.push({
                start: m.index,
                end: m.index + xml.length,
                xml,
                isAd: hasAdBase || isAdId,
                startSec: startAttr ? parseIsoDuration(startAttr) : NaN,
                durSec: durAttr ? parseIsoDuration(durAttr) : NaN,
            });
        }
        const content = periods.filter((p) => !p.isAd);
        if (!content.length || content.length === periods.length)
            return mpd;
        for (let i = 0; i < periods.length - 1; i++) {
            const cur = periods[i];
            const nxt = periods[i + 1];
            if (cur &&
                nxt &&
                !Number.isFinite(cur.durSec) &&
                Number.isFinite(cur.startSec) &&
                Number.isFinite(nxt.startSec) &&
                nxt.startSec >= cur.startSec) {
                cur.durSec = nxt.startSec - cur.startSec;
            }
        }
        let out = "";
        let cursor = 0;
        let removedSec = 0;
        for (const p of periods) {
            out += mpd.slice(cursor, p.start);
            if (p.isAd) {
                if (Number.isFinite(p.durSec))
                    removedSec += p.durSec;
            }
            else if (!isDynamic && removedSec > 0 && Number.isFinite(p.startSec)) {
                out += p.xml.replace(/^(<Period\b[^>]*\bstart\s*=\s*)(["'])[^"']*\2/i, `$1$2${formatIsoDuration(Math.max(0, p.startSec - removedSec))}$2`);
            }
            else {
                out += p.xml;
            }
            cursor = p.end;
        }
        out += mpd.slice(cursor);
        if (!isDynamic && removedSec > 0) {
            out = out.replace(/(<MPD\b[^>]*\bmediaPresentationDuration\s*=\s*)(["'])([^"']*)\2/i, (full, prefix, q, durVal) => {
                const total = parseIsoDuration(durVal);
                if (!Number.isFinite(total))
                    return full;
                return `${prefix}${q}${formatIsoDuration(total - removedSec)}${q}`;
            });
        }
        return out;
    }
    const PROTECTED_KEYS = new Set([
        "streamingData", "formats", "adaptiveFormats", "videoDetails", "captions",
        "qualities", "subtitles", "drm", "widevine", "fairplay", "playready",
        "playbackUrls", "playbackSets", "playbackContext", "licenseUrl",
        "certificateUrl", "laUrl", "mediaAssets", "video_tracks", "audio_tracks",
        "manifests", "heartbeatParams",
    ]);
    const OTT_EMPTY_ARRAYS = new Set([
        "adBreaks", "ad_breaks", "adBreaksV2", "adSlots", "adMarkers",
        "bifrostAds", "adverts",
    ]);
    const OTT_DELETE_KEYS = new Set([
        "vastUrl", "vmapUrl", "adTagUrl", "vastTag", "dai_url",
        "playbackAdContext", "adBreakLocation", "advertsById", "freewheel",
        "auxiliaryContent",
    ]);
    function pruneOttJson(root) {
        if (typeof root !== "object" || root === null)
            return false;
        const seen = new WeakSet();
        let mutated = false;
        function walk(node, depth) {
            if (depth > 24 || typeof node !== "object" || node === null)
                return;
            if (seen.has(node))
                return;
            seen.add(node);
            if (Array.isArray(node)) {
                for (let i = 0; i < node.length; i++)
                    walk(node[i], depth + 1);
                return;
            }
            const obj = node;
            if ("video_codec" in obj || "drm_parameters" in obj)
                return;
            const keys = Object.keys(obj);
            for (let i = 0; i < keys.length; i++) {
                const k = keys[i];
                if (!k || PROTECTED_KEYS.has(k))
                    continue;
                if (OTT_EMPTY_ARRAYS.has(k) && Array.isArray(obj[k]) && obj[k].length > 0) {
                    obj[k] = [];
                    mutated = true;
                    continue;
                }
                if (OTT_DELETE_KEYS.has(k)) {
                    delete obj[k];
                    mutated = true;
                    continue;
                }
                walk(obj[k], depth + 1);
            }
        }
        walk(root, 0);
        return mutated;
    }
    function isOttJsonEndpoint(lowerUrl) {
        if (isPrimeVideo)
            return lowerUrl.includes("getplaybackresources");
        if (isNetflix)
            return lowerUrl.includes("netflix.com") && (lowerUrl.includes("manifest") || lowerUrl.includes("playback"));
        if (isHotstar)
            return lowerUrl.includes("/play") || lowerUrl.includes("/watch") || lowerUrl.includes("bff");
        if (isJioCinema)
            return lowerUrl.includes("jiocinema.com") && lowerUrl.includes("playback");
        if (isSonyLiv)
            return lowerUrl.includes("sonyliv") && (lowerUrl.includes("playback") || lowerUrl.includes("video"));
        if (isZee5)
            return lowerUrl.includes("gwapi.zee5.com") || lowerUrl.includes("spapi.zee5.com");
        if (isMxPlayer)
            return (lowerUrl.includes("mxplayer.in") || lowerUrl.includes("mxplay.com")) && lowerUrl.includes("video");
        if (isHulu)
            return lowerUrl.includes("play.hulu.com");
        if (isMax)
            return lowerUrl.includes("playback-orchestrator");
        if (isPeacock)
            return lowerUrl.includes("peacocktv.com") && lowerUrl.includes("play");
        if (isParamount)
            return lowerUrl.includes("apps-api") || lowerUrl.includes("theplatform.com");
        if (isCrunchyroll)
            return lowerUrl.includes("crunchyroll.com") && (lowerUrl.includes("playback") || lowerUrl.includes("streams"));
        if (isTubi)
            return lowerUrl.includes("/oz/videos/");
        if (isPluto)
            return lowerUrl.includes("boot") || lowerUrl.includes("stitcher");
        if (isDailymotion)
            return lowerUrl.includes("/player/metadata/video/");
        return false;
    }
    if (typeof origFetch === "function") {
        globalThis.fetch = function fetch(input, init) {
            const rawUrl = extractFetchUrl(input);
            if (!rawUrl || isBinaryOrDrmUrl(rawUrl)) {
                return Reflect.apply(origFetch, globalThis, [input, init]);
            }
            const lowerUrl = rawUrl.toLowerCase();
            const wantManifest = isManifestUrl(lowerUrl);
            const wantJson = !wantManifest && isOttJsonEndpoint(lowerUrl);
            if (!wantManifest && !wantJson) {
                return Reflect.apply(origFetch, globalThis, [input, init]);
            }
            const p = Reflect.apply(origFetch, globalThis, [input, init]);
            return p.then(async (origRes) => {
                try {
                    if (!origRes ||
                        origRes.bodyUsed ||
                        !origRes.body ||
                        origRes.type === "opaque" ||
                        origRes.status < 200 ||
                        origRes.status >= 300) {
                        return origRes;
                    }
                    const clone = origRes.clone();
                    const text = await Reflect.apply(origRespText, clone, []);
                    let patched = text;
                    if (wantManifest) {
                        if (text.includes("<Period") && (lowerUrl.includes(".mpd") || text.includes("<MPD"))) {
                            patched = spliceDashManifest(text);
                        }
                        else if (text.includes("#EXTM3U") || lowerUrl.includes(".m3u8")) {
                            patched = spliceHlsManifest(text);
                        }
                    }
                    else if (wantJson) {
                        const trimmed = text.trimStart();
                        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                            const parsed = origJsonParse(trimmed);
                            if (pruneOttJson(parsed)) {
                                patched = JSON.stringify(parsed);
                            }
                        }
                    }
                    if (patched === text)
                        return origRes;
                    const headers = new Headers(origRes.headers);
                    headers.delete("content-length");
                    headers.delete("content-encoding");
                    void origRes.body.cancel().catch(() => { });
                    return new Response(patched, {
                        status: origRes.status,
                        statusText: origRes.statusText,
                        headers,
                    });
                }
                catch {
                    return origRes;
                }
            });
        };
    }
    const ottAdMuted = new WeakMap();
    const ottAdOverlaySelector = isNetflix
        ? '[data-uia="ads-info-container"],[data-uia="ad-countdown"],[data-uia="ads-timer"]'
        : isHotstar
            ? '[data-testid="ad-overlay"],[data-testid*="ad-countdown" i],[class*="shifu-ad" i]'
            : isPrimeVideo
                ? '.atvwebplayersdk-ad-timer-remaining-time,.atvwebplayersdk-ad-countdown-timer'
                : '[data-testid="ad-countdown"],.ad-countdown';
    function hasVisibleOttAdUi() {
        const nodes = document.querySelectorAll(ottAdOverlaySelector);
        for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            if (!(el instanceof HTMLElement))
                continue;
            if (typeof el.checkVisibility === "function" &&
                !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
                continue;
            }
            const box = el.getBoundingClientRect();
            if (box.width >= 2 && box.height >= 2)
                return true;
        }
        return false;
    }
    function reconcileOttVideo(video) {
        attachRateIntegrityGuard(video);
        if (isWithinNavigationSettleWindow(400))
            return;
        const adActive = hasVisibleOttAdUi();
        if (adActive) {
            if (!ottAdMuted.has(video))
                ottAdMuted.set(video, video.muted);
            if (!video.muted) {
                try {
                    video.muted = true;
                }
                catch {
                    // Ignore.
                }
            }
        }
        else if (ottAdMuted.has(video)) {
            const prevMuted = ottAdMuted.get(video) ?? false;
            ottAdMuted.delete(video);
            try {
                video.muted = prevMuted;
            }
            catch {
                // Ignore.
            }
        }
    }
    const onOttMedia = (ev) => {
        if (ev.target instanceof HTMLVideoElement)
            reconcileOttVideo(ev.target);
    };
    for (const evt of ["loadeddata", "playing", "timeupdate"]) {
        document.addEventListener(evt, onOttMedia, true);
    }
})();
