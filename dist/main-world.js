"use strict";
// Classic MAIN-world ad-interception script (compiled standalone, zero imports/exports).
// Runs at document_start with O(1) host/URL fast paths and native-cloaked Proxy wrapping.
(() => {
    const g = globalThis;
    // Native-cloaked Proxy wrapper + Function.prototype.toString shield (zero own properties or symbols).
    const origFnToString = Function.prototype.toString;
    const cloakedStrings = new WeakMap();
    function nativeSignature(fn) {
        try {
            return Reflect.apply(origFnToString, fn, []);
        }
        catch {
            return `function ${fn.name || ""}() { [native code] }`;
        }
    }
    function cloakProxy(orig, handler) {
        const sig = nativeSignature(orig);
        const proxy = new Proxy(orig, handler);
        cloakedStrings.set(proxy, sig);
        return proxy;
    }
    if (typeof origFnToString === "function") {
        const cloakedToString = cloakProxy(origFnToString, {
            apply(target, thisArg, args) {
                if (typeof thisArg === "function") {
                    const sig = cloakedStrings.get(thisArg);
                    if (sig !== undefined)
                        return sig;
                }
                return Reflect.apply(target, thisArg, args);
            },
        });
        try {
            Object.defineProperty(Function.prototype, "toString", {
                value: cloakedToString,
                configurable: true,
                writable: true,
                enumerable: false,
            });
        }
        catch {
            // Ignore if Function.prototype.toString is locked.
        }
    }
    const HOST = (() => {
        try {
            return (globalThis.location?.hostname ?? "").toLowerCase();
        }
        catch {
            return "";
        }
    })();
    function hostMatches(host, domain) {
        return host === domain || host.endsWith("." + domain);
    }
    function isAmazonHost(host) {
        return (hostMatches(host, "primevideo.com") ||
            /(?:^|\.)amazon\.[a-z.]{2,}$/.test(host));
    }
    const isYouTube = hostMatches(HOST, "youtube.com") ||
        hostMatches(HOST, "youtube-nocookie.com");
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
    const isOttJsonHost = isYouTube ||
        isPrimeVideo ||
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
        isDailymotion;
    const isHlsHost = isTwitch ||
        isTubi ||
        isPluto ||
        isParamount ||
        isHotstar ||
        isJioCinema ||
        isPrimeVideo ||
        isSonyLiv ||
        isZee5 ||
        isMxPlayer ||
        isHulu ||
        isMax ||
        isPeacock ||
        isCrunchyroll;
    // Natural enumerable bait variable when external /ads.js bait scripts are blocked.
    try {
        if (Object.getOwnPropertyDescriptor(g, "canRunAds") === undefined) {
            Object.defineProperty(g, "canRunAds", {
                value: true,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
    }
    catch {
        // Ignore locked global.
    }
    // --- O(1) URL Guards ---
    function isIgnoredScheme(url) {
        return (url.startsWith("chrome-extension://") ||
            url.startsWith("edge-extension://") ||
            url.startsWith("moz-extension://") ||
            url.startsWith("safari-extension://") ||
            url.startsWith("safari-web-extension://") ||
            url.startsWith("data:") ||
            url.startsWith("blob:"));
    }
    function stripQueryHash(url) {
        const q = url.indexOf("?");
        const h = url.indexOf("#");
        const cut = q === -1 ? h : h === -1 ? q : q < h ? q : h;
        return cut === -1 ? url : url.slice(0, cut);
    }
    const BINARY_MEDIA_EXTS = [
        ".m4s",
        ".m4i",
        ".ts",
        ".m2ts",
        ".mp4",
        ".m4v",
        ".m4a",
        ".webm",
        ".aac",
        ".mp3",
        ".opus",
        ".flac",
        ".cmf",
        ".cmfv",
        ".cmfa",
        ".fmp4",
        ".vtt",
        ".webvtt",
        ".ttml",
        ".dfxp",
        ".srt",
        ".ass",
        ".ssa",
        ".ismv",
        ".isma",
        ".dash",
        ".m4b",
        ".key",
        ".wasm",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".gif",
        ".svg",
        ".ico",
        ".woff",
        ".woff2",
        ".ttf",
        ".otf",
        ".css",
        ".js",
        ".html",
    ];
    function isMediaOrDrmUrl(rawUrl) {
        if (!rawUrl)
            return false;
        const lower = rawUrl.toLowerCase();
        if (lower.includes("googlevideo.com/videoplayback") ||
            lower.includes("googlevideo.com/initplayback") ||
            lower.includes("/get_drm_license") ||
            lower.includes("/getlicense") ||
            lower.includes("licenseserver") ||
            lower.includes("/drm/license") ||
            lower.includes("/widevine") ||
            lower.includes("/playready") ||
            lower.includes("/fairplay") ||
            lower.includes("/acquirelicense") ||
            lower.includes("/v1/segment/") ||
            lower.includes("drmtoday.com") ||
            lower.includes("ezdrm.com") ||
            lower.includes("axinom.com") ||
            lower.includes("buydrm.com") ||
            lower.includes("irdeto.com") ||
            lower.includes("intertrust.com") ||
            lower.includes("castlabs.com") ||
            lower.includes("vudrm.tech") ||
            lower.includes("expressplay.com") ||
            lower.includes("widevine.com") ||
            lower.includes("play.itunes.apple.com") ||
            lower.includes("uts-api.itunes.apple.com") ||
            lower.includes("hls.itunes.apple.com") ||
            lower.includes("fairplay.itunes.apple.com") ||
            lower.includes("logs.netflix.com") ||
            lower.includes("ichnaea") ||
            lower.includes("nflxvideo.net")) {
            return true;
        }
        const clean = stripQueryHash(lower);
        for (let i = 0; i < BINARY_MEDIA_EXTS.length; i++) {
            const ext = BINARY_MEDIA_EXTS[i];
            if (ext && clean.endsWith(ext))
                return true;
        }
        return false;
    }
    function toAbsUrl(raw) {
        if (!raw)
            return "";
        if (raw.startsWith("http://") ||
            raw.startsWith("https://") ||
            isIgnoredScheme(raw)) {
            return raw;
        }
        try {
            return new URL(raw, globalThis.location.href).href;
        }
        catch {
            return raw;
        }
    }
    function isUniversalVastUrl(lowerUrl) {
        return ((lowerUrl.includes("doubleclick.net/gampad/") &&
            !lowerUrl.includes("dai.google.com/linear")) ||
            lowerUrl.includes("fwmrm.net/ad/") ||
            lowerUrl.includes("springserve.com/vast") ||
            lowerUrl.includes("spotxchange.com/vast") ||
            lowerUrl.includes("innovid.com/vast"));
    }
    function isShortCircuitAdEndpoint(lowerUrl) {
        if (isYouTube) {
            if (lowerUrl.includes("/youtubei/v1/player/ad_break"))
                return "json";
            if (lowerUrl.includes("/api/stats/ads") ||
                lowerUrl.includes("/pcs/activeview") ||
                lowerUrl.includes("/ptracking")) {
                return "json";
            }
        }
        if (isHotstar) {
            if (lowerUrl.includes("bifrost-api.hotstar.com/v1/events") ||
                lowerUrl.includes("bifrost-api.hotstar.com/v2/events") ||
                lowerUrl.includes("bifrost-api.hotstar.com/v1/track") ||
                lowerUrl.includes("bifrost-api.hotstar.com/v1/ad") ||
                lowerUrl.includes("bifrost-api.hotstar.com/v2/ad") ||
                lowerUrl.includes("hotstar.com/v1/events") ||
                lowerUrl.includes("hotstar.com/v1/track") ||
                lowerUrl.includes("disneyplus.com/v1/ad")) {
                return /\/(?:vast|vmap)(?:[/?#]|$)/.test(lowerUrl) ? "vast" : "json";
            }
            if (!shouldInspectPlaylistUrl(lowerUrl) &&
                /hotstar(?:ext)?\.com\/[^?#]*(?:\/preroll|\/midroll|\/postroll|\/ad_break|\/adserver|\/vast|\/vmap)(?:[/?#]|$)/.test(lowerUrl)) {
                return /\/(?:vast|vmap)(?:[/?#]|$)/.test(lowerUrl) ? "vast" : "json";
            }
        }
        if (isPlex && lowerUrl.includes("clients.plex.tv/api/v2/ads")) {
            return "plex";
        }
        if (isUniversalVastUrl(lowerUrl)) {
            return "vast";
        }
        return "";
    }
    function isStealthBeaconUrl(lowerUrl) {
        if (isShortCircuitAdEndpoint(lowerUrl))
            return true;
        if (lowerUrl.includes("doubleclick.net") ||
            lowerUrl.includes("googlesyndication.com") ||
            lowerUrl.includes("googleadservices.com") ||
            lowerUrl.includes("scorecardresearch.com")) {
            return true;
        }
        return false;
    }
    function shouldInspectPlaylistUrl(lowerUrl) {
        if (!isHlsHost)
            return false;
        const clean = stripQueryHash(lowerUrl);
        const isHls = clean.endsWith(".m3u8");
        const isDash = clean.endsWith(".mpd");
        if (!isHls && !isDash)
            return false;
        if (isTwitch) {
            return (lowerUrl.includes("ttvnw.net") ||
                lowerUrl.includes("twitch.tv") ||
                isHls);
        }
        return true;
    }
    function shouldInspectJsonUrl(rawUrl) {
        if (!rawUrl || isIgnoredScheme(rawUrl) || isMediaOrDrmUrl(rawUrl)) {
            return false;
        }
        const lower = rawUrl.toLowerCase();
        const clean = stripQueryHash(lower);
        if (isYouTube) {
            return (clean.endsWith("/youtubei/v1/player") ||
                lower.includes("/youtubei/v1/next") ||
                lower.includes("/youtubei/v1/browse") ||
                lower.includes("/youtubei/v1/search") ||
                lower.includes("/youtubei/v1/reel/reel_watch_sequence") ||
                lower.includes("/youtubei/v1/guide") ||
                lower.includes("/get_video_info"));
        }
        if (isPrimeVideo) {
            return lower.includes("getplaybackresources");
        }
        if (isNetflix) {
            if (lower.includes("license") && !lower.includes("licensedmanifest")) {
                return false;
            }
            return (lower.includes("netflix.com") &&
                (lower.includes("manifest") ||
                    lower.includes("shakti") ||
                    lower.includes("graphql") ||
                    lower.includes("playback")));
        }
        if (isHotstar) {
            return (lower.includes("/play") ||
                lower.includes("/watch") ||
                lower.includes("bff") ||
                lower.includes("bifrost") ||
                lower.includes("/dai") ||
                lower.includes("/ssai") ||
                /\/(?:ad|ads|adbreak|ad_break|adserver|preroll|midroll|postroll|vast|vmap)(?:[/?#]|$)/.test(lower));
        }
        if (isJioCinema) {
            return (lower.includes("jiocinema.com") &&
                (lower.includes("playback") ||
                    lower.includes("vast") ||
                    lower.includes("/ad")));
        }
        if (isSonyLiv) {
            return ((lower.includes("sonyliv.com") || lower.includes("apiv2.sonyliv")) &&
                (lower.includes("playback") ||
                    lower.includes("play") ||
                    lower.includes("video") ||
                    lower.includes("vast") ||
                    lower.includes("/ad") ||
                    lower.includes("detail")));
        }
        if (isZee5) {
            return (lower.includes("gwapi.zee5.com") || lower.includes("spapi.zee5.com"));
        }
        if (isMxPlayer) {
            return ((lower.includes("mxplayer.in") || lower.includes("mxplay.com")) &&
                (lower.includes("api") ||
                    lower.includes("playback") ||
                    lower.includes("video") ||
                    lower.includes("player") ||
                    lower.includes("/ad")));
        }
        if (isHulu) {
            return lower.includes("play.hulu.com") || lower.includes("/playlist");
        }
        if (isMax) {
            return lower.includes("playback-orchestrator");
        }
        if (isPeacock) {
            return lower.includes("peacocktv.com") && lower.includes("play");
        }
        if (isParamount) {
            return (lower.includes("apps-api") ||
                lower.includes("theplatform.com") ||
                (lower.includes("paramountplus.com") &&
                    (lower.includes("play") ||
                        lower.includes("video") ||
                        lower.includes("api") ||
                        lower.includes("/ad"))));
        }
        if (isCrunchyroll) {
            return (lower.includes("crunchyroll.com") &&
                (lower.includes("playback") ||
                    lower.includes("streams") ||
                    lower.includes("cms") ||
                    lower.includes("/ad")));
        }
        if (isTubi) {
            return (lower.includes("/oz/videos/") ||
                (lower.includes("tubi") &&
                    (lower.includes("playback") ||
                        lower.includes("video") ||
                        lower.includes("content") ||
                        lower.includes("/ad"))));
        }
        if (isPluto) {
            return lower.includes("boot") || lower.includes("stitcher");
        }
        if (isPlex) {
            return lower.includes("clients.plex.tv/api/v2/ads");
        }
        if (isDailymotion) {
            return lower.includes("/player/metadata/video/");
        }
        return false;
    }
    function shouldInspectTextUrl(rawUrl) {
        if (!rawUrl || isIgnoredScheme(rawUrl) || isMediaOrDrmUrl(rawUrl)) {
            return false;
        }
        const lower = rawUrl.toLowerCase();
        return (shouldInspectPlaylistUrl(lower) ||
            shouldInspectJsonUrl(rawUrl) ||
            isUniversalVastUrl(lower));
    }
    // --- Shared Safe JSON Pruner ---
    const PROTECTED_KEYS = new Set([
        "streamingData",
        "formats",
        "adaptiveFormats",
        "videoDetails",
        "captions",
        "playerCaptionsTracklistRenderer",
        "qualities",
        "subtitles",
        "widevine2LicenseUrl",
        "playReadyLicenseUrl",
        "drm",
        "widevine",
        "fairplay",
        "playready",
        "timedTextUrls",
        "playbackUrls",
        "playBackSets",
        "playbackSets",
        "playbackContext",
        "licenseUrl",
        "certificateUrl",
        "laUrl",
        "mediaAssets",
        "video_tracks",
        "audio_tracks",
        "timedtexttracks",
        "stream_url",
        "wv_server",
        "videos",
        "manifests",
        "endscreen",
        "cards",
        "storyboards",
        "heartbeatParams",
    ]);
    const YT_DELETE_KEYS = new Set([
        "adPlacements",
        "playerAds",
        "adSlots",
        "adBreakHeartbeatParams",
        "enforcementMessageViewModel",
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
    function isRecord(v) {
        return typeof v === "object" && v !== null && !Array.isArray(v);
    }
    function isYouTubeAdElement(item) {
        if (!isRecord(item))
            return false;
        if (item.isAd === true || "adSlotMetadata" in item)
            return true;
        for (const key of Object.keys(item)) {
            if (YT_AD_RENDERERS.has(key))
                return true;
        }
        const rich = item.richItemRenderer;
        if (isRecord(rich) && isYouTubeAdElement(rich.content))
            return true;
        const ep = item.reelWatchEndpoint;
        if (isRecord(ep) && (ep.isAd === true || "adSlotMetadata" in ep)) {
            return true;
        }
        const cmd = item.command;
        if (isRecord(cmd)) {
            const cmdEp = cmd.reelWatchEndpoint;
            if (isRecord(cmdEp) &&
                (cmdEp.isAd === true || "adSlotMetadata" in cmdEp)) {
                return true;
            }
            if ("adSlotMetadata" in cmd || cmd.isAd === true)
                return true;
        }
        const overlay = item.reelPlayerOverlayRenderer;
        if (isRecord(overlay) && "adSlotMetadata" in overlay)
            return true;
        return false;
    }
    function pruneTree(root, cfg) {
        if (typeof root !== "object" || root === null)
            return false;
        const seen = new WeakSet();
        let mutated = false;
        function walk(node, depth) {
            if (depth > 28 || typeof node !== "object" || node === null)
                return;
            if (seen.has(node))
                return;
            seen.add(node);
            if (Array.isArray(node)) {
                if (cfg.dropArrayItem) {
                    let write = 0;
                    for (let read = 0; read < node.length; read++) {
                        const el = node[read];
                        if (cfg.dropArrayItem(el)) {
                            mutated = true;
                            continue;
                        }
                        node[write++] = el;
                    }
                    if (write !== node.length)
                        node.length = write;
                }
                for (let i = 0; i < node.length; i++) {
                    walk(node[i], depth + 1);
                }
                return;
            }
            const obj = node;
            // Never mutate device/playback capability objects (e.g. Hotstar client_capabilities.ads = ["non_ssai"]).
            if ("video_codec" in obj ||
                "audio_channel" in obj ||
                "drm_parameters" in obj ||
                ("encryption" in obj && "container" in obj)) {
                return;
            }
            if (cfg.youtubeEnforcement &&
                "playabilityStatus" in obj &&
                isRecord(obj.playabilityStatus)) {
                const ps = obj.playabilityStatus;
                if (isRecord(ps.errorScreen)) {
                    const es = ps.errorScreen;
                    if ("enforcementMessageViewModel" in es) {
                        delete es.enforcementMessageViewModel;
                        mutated = true;
                        if (Object.keys(es).length === 0)
                            delete ps.errorScreen;
                        if (ps.status === "ERROR") {
                            ps.status = "OK";
                            delete ps.reason;
                        }
                    }
                }
            }
            const keys = Object.keys(obj);
            for (let i = 0; i < keys.length; i++) {
                const k = keys[i];
                if (!k || PROTECTED_KEYS.has(k))
                    continue;
                if (cfg.emptyArrayKeys?.has(k)) {
                    const val = obj[k];
                    if (Array.isArray(val)) {
                        if (val.length > 0 &&
                            !(k === "ads" &&
                                val.every((item) => typeof item === "string" && !item.startsWith("http")))) {
                            obj[k] = [];
                            mutated = true;
                        }
                        continue;
                    }
                    if (cfg.deleteKeys.has(k) && val !== false && val !== null && val !== "") {
                        delete obj[k];
                        mutated = true;
                        continue;
                    }
                }
                if (cfg.deleteKeys.has(k)) {
                    delete obj[k];
                    mutated = true;
                    continue;
                }
                if (cfg.emptyObjKeys?.has(k)) {
                    const val = obj[k];
                    if (!isRecord(val) || Object.keys(val).length > 0) {
                        obj[k] = {};
                        mutated = true;
                    }
                    continue;
                }
                walk(obj[k], depth + 1);
            }
        }
        walk(root, 0);
        return mutated;
    }
    const YT_PRUNE_CFG = {
        deleteKeys: YT_DELETE_KEYS,
        dropArrayItem: isYouTubeAdElement,
        youtubeEnforcement: true,
    };
    const PRIME_PRUNE_CFG = {
        deleteKeys: new Set([
            "auxiliaryContent",
            "preroll",
            "midroll",
            "postroll",
            "adInsertionMode",
        ]),
        emptyArrayKeys: new Set(["adBreaks", "cuePoints"]),
    };
    const NETFLIX_PRUNE_CFG = {
        deleteKeys: new Set([
            "playbackAdContext",
            "adBreakLocation",
            "advertsById",
        ]),
        emptyArrayKeys: new Set(["adBreaks", "adverts"]),
    };
    function isHotstarAdItem(item) {
        if (!isRecord(item))
            return false;
        if (item.isAd === true)
            return true;
        const t = typeof item.type === "string" ? item.type.toUpperCase() : "";
        if (t === "AD_BREAK" || t === "PREROLL" || t === "MIDROLL" || t === "POSTROLL") {
            return true;
        }
        return (t === "AD" &&
            (typeof item.vastUrl === "string" ||
                typeof item.adBreakId === "string" ||
                "adBreakDuration" in item));
    }
    const HOTSTAR_PRUNE_CFG = {
        deleteKeys: new Set([
            "vastUrl",
            "vmapUrl",
            "vast",
            "vmap",
            "preRoll",
            "midRoll",
            "postRoll",
            "preroll",
            "midroll",
            "postroll",
        ]),
        emptyArrayKeys: new Set([
            "adBreaks",
            "ad_breaks",
            "adBreaksV2",
            "adSlots",
            "adMarkers",
            "cuePoints",
            "ads",
            "bifrostAds",
        ]),
        dropArrayItem: isHotstarAdItem,
    };
    const JIOCINEMA_PRUNE_CFG = {
        deleteKeys: new Set(["vastUrl", "vmapUrl"]),
        emptyArrayKeys: new Set(["adBreaks", "ads"]),
    };
    const SONYLIV_PRUNE_CFG = {
        deleteKeys: new Set(["adTagUrl", "vastUrl"]),
        emptyArrayKeys: new Set(["adBreaks", "ads"]),
    };
    const ZEE5_PRUNE_CFG = {
        deleteKeys: new Set(["vastTag", "dai_url"]),
        emptyArrayKeys: new Set(["ad_markers", "adBreaks"]),
    };
    const MX_PRUNE_CFG = {
        deleteKeys: new Set(["vastUrl", "preroll", "midroll"]),
        emptyArrayKeys: new Set(["adBreaks"]),
    };
    const HULU_PRUNE_CFG = {
        deleteKeys: new Set(),
        emptyArrayKeys: new Set(["ad_breaks", "adBreaks", "ads"]),
    };
    const MAX_PRUNE_CFG = {
        deleteKeys: new Set(["freewheel"]),
        emptyArrayKeys: new Set(["adBreaks", "ads"]),
    };
    const PEACOCK_PRUNE_CFG = {
        deleteKeys: new Set(["freewheel"]),
        emptyArrayKeys: new Set(["adBreaks", "ads"]),
    };
    const PARAMOUNT_PRUNE_CFG = {
        deleteKeys: new Set(["vast"]),
        emptyArrayKeys: new Set(["adBreaks"]),
    };
    const CRUNCHYROLL_PRUNE_CFG = {
        deleteKeys: new Set(),
        emptyArrayKeys: new Set(["adBreaks", "adSlots", "ads"]),
    };
    const TUBI_PRUNE_CFG = {
        deleteKeys: new Set(),
        emptyArrayKeys: new Set(["ad_breaks", "adBreaks"]),
    };
    const PLUTO_PRUNE_CFG = {
        deleteKeys: new Set(),
        emptyArrayKeys: new Set(["adBreaks"]),
    };
    const DAILYMOTION_PRUNE_CFG = {
        deleteKeys: new Set(["ad_url", "ima", "adBreaks"]),
        emptyObjKeys: new Set(["advertising"]),
    };
    function getActivePruneConfig() {
        if (isYouTube)
            return YT_PRUNE_CFG;
        if (isPrimeVideo)
            return PRIME_PRUNE_CFG;
        if (isNetflix)
            return NETFLIX_PRUNE_CFG;
        if (isHotstar)
            return HOTSTAR_PRUNE_CFG;
        if (isJioCinema)
            return JIOCINEMA_PRUNE_CFG;
        if (isSonyLiv)
            return SONYLIV_PRUNE_CFG;
        if (isZee5)
            return ZEE5_PRUNE_CFG;
        if (isMxPlayer)
            return MX_PRUNE_CFG;
        if (isHulu)
            return HULU_PRUNE_CFG;
        if (isMax)
            return MAX_PRUNE_CFG;
        if (isPeacock)
            return PEACOCK_PRUNE_CFG;
        if (isParamount)
            return PARAMOUNT_PRUNE_CFG;
        if (isCrunchyroll)
            return CRUNCHYROLL_PRUNE_CFG;
        if (isTubi)
            return TUBI_PRUNE_CFG;
        if (isPluto)
            return PLUTO_PRUNE_CFG;
        if (isDailymotion)
            return DAILYMOTION_PRUNE_CFG;
        return undefined;
    }
    const ACTIVE_PRUNE_CFG = getActivePruneConfig();
    function prunePlatformJson(data, url = "") {
        if (isPlex && url.toLowerCase().includes("clients.plex.tv/api/v2/ads")) {
            if (isRecord(data)) {
                data.MediaContainer = { size: 0, Metadata: [] };
                data.ads = [];
                return true;
            }
            return false;
        }
        if (!ACTIVE_PRUNE_CFG)
            return false;
        return pruneTree(data, ACTIVE_PRUNE_CFG);
    }
    // Capture live native primitives early before any chained wrapping.
    const origJsonParse = JSON.parse;
    const origFetch = globalThis.fetch;
    const origRespJson = Response.prototype.json;
    const origRespText = Response.prototype.text;
    // --- Twitch Quality-Matched Ad-Cue Swap & VOD/Live HLS/DASH Stripper ---
    const TWITCH_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
    let twitchClientId = TWITCH_CLIENT_ID;
    let twitchChannel = "";
    let twitchVodId = "";
    const twitchVariantInfo = new Map();
    const twitchBackupInFlight = new Map();
    const twitchBackupCooldown = new Map();
    let twitchMasterCache = null;
    let twitchBackupCache = null;
    const twitchAdSegMap = new Map();
    function timeoutSignal(ms) {
        try {
            return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
                ? AbortSignal.timeout(ms)
                : undefined;
        }
        catch {
            return undefined;
        }
    }
    function hasTwitchAdCue(m3u8) {
        const upper = m3u8.toUpperCase();
        return (upper.includes("TWITCH-STITCHED-AD") ||
            upper.includes("STITCHED-AD") ||
            upper.includes("SCTE35-OUT"));
    }
    function extractTwitchChannelFromUrl(url) {
        const ch = /\/api\/channel\/hls\/([a-z0-9_]+)\.m3u8/i.exec(url);
        if (ch?.[1]) {
            if (twitchChannel !== ch[1]) {
                twitchChannel = ch[1];
                twitchVodId = "";
                twitchMasterCache = null;
                twitchBackupCache = null;
                twitchBackupCooldown.clear();
                twitchAdSegMap.clear();
            }
            return;
        }
        const vod = /\/api\/vod\/([0-9]+)\.m3u8/i.exec(url);
        if (vod?.[1]) {
            if (twitchVodId !== vod[1]) {
                twitchVodId = vod[1];
                twitchChannel = "";
                twitchMasterCache = null;
                twitchBackupCache = null;
                twitchBackupCooldown.clear();
                twitchAdSegMap.clear();
            }
        }
    }
    function currentTwitchTarget() {
        if (twitchChannel || twitchVodId) {
            return { channel: twitchChannel, vodId: twitchVodId };
        }
        try {
            const path = globalThis.location.pathname;
            const vodMatch = /^\/videos\/([0-9]+)/.exec(path);
            if (vodMatch?.[1])
                return { channel: "", vodId: vodMatch[1] };
            const chMatch = /^\/([a-z0-9_]{2,32})(?:\/|$)/i.exec(path);
            if (chMatch?.[1] &&
                !["directory", "videos", "downloads", "jobs", "turbo", "settings"].includes(chMatch[1].toLowerCase())) {
                return { channel: chMatch[1].toLowerCase(), vodId: "" };
            }
        }
        catch {
            // Ignore URL parse issues.
        }
        return { channel: "", vodId: "" };
    }
    function parseTwitchVariants(masterM3u8) {
        const lines = masterM3u8.split(/\r?\n/);
        const variants = [];
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i]?.trim() ?? "";
            if (!line.startsWith("#EXT-X-STREAM-INF:"))
                continue;
            let bandwidth = 0;
            let height = 0;
            const bwMatch = /BANDWIDTH=(\d+)/i.exec(line);
            if (bwMatch?.[1])
                bandwidth = Number(bwMatch[1]);
            const resMatch = /RESOLUTION=(\d+)x(\d+)/i.exec(line);
            if (resMatch?.[2])
                height = Number(resMatch[2]);
            const next = lines[i + 1]?.trim() ?? "";
            if (next && !next.startsWith("#") && next.startsWith("http")) {
                variants.push({ url: next, height, bandwidth });
            }
        }
        return variants;
    }
    function recordTwitchPrimaryMaster(masterM3u8) {
        if (!masterM3u8.includes("#EXT-X-STREAM-INF:"))
            return;
        const variants = parseTwitchVariants(masterM3u8);
        if (!variants.length)
            return;
        if (twitchVariantInfo.size > 128)
            twitchVariantInfo.clear();
        for (const v of variants) {
            const info = { height: v.height, bandwidth: v.bandwidth };
            twitchVariantInfo.set(v.url, info);
            twitchVariantInfo.set(stripQueryHash(v.url), info);
        }
    }
    function pickMatchedVariant(variants, targetHeight, targetBandwidth) {
        if (!variants.length)
            return null;
        if (targetHeight <= 0 && targetBandwidth <= 0) {
            let best = variants[0];
            for (const v of variants) {
                if (v.height > (best?.height ?? 0) ||
                    (v.height === (best?.height ?? 0) && v.bandwidth > (best?.bandwidth ?? 0))) {
                    best = v;
                }
            }
            return best?.url ?? null;
        }
        let best = variants[0];
        let bestScore = Infinity;
        for (const v of variants) {
            const hDiff = targetHeight > 0 && v.height > 0
                ? Math.abs(v.height - targetHeight) * 10000 +
                    (v.height > targetHeight ? 500 : 0)
                : 0;
            const bwDiff = targetBandwidth > 0
                ? Math.abs(v.bandwidth - targetBandwidth) / 1000
                : -v.bandwidth / 1e6;
            const score = hDiff + bwDiff;
            if (score < bestScore) {
                bestScore = score;
                best = v;
            }
        }
        return best?.url ?? null;
    }
    async function fetchCleanMediaFromVariants(rawFetch, variants, targetHeight, targetBandwidth, fullCacheKey) {
        const variantUrl = pickMatchedVariant(variants, targetHeight, targetBandwidth);
        if (!variantUrl)
            return null;
        const signal = timeoutSignal(1200);
        const mediaRes = await Reflect.apply(rawFetch, globalThis, [
            variantUrl,
            signal ? { signal } : undefined,
        ]);
        if (!mediaRes.ok)
            return null;
        const mediaText = await Reflect.apply(origRespText, mediaRes, []);
        if (!hasTwitchAdCue(mediaText) && mediaText.includes("#EXTINF:")) {
            twitchBackupCache = {
                key: fullCacheKey,
                text: mediaText,
                ts: Date.now(),
            };
            return mediaText;
        }
        return null;
    }
    async function fetchTwitchBackupPlaylist(rawFetch, primaryUrl = "") {
        const target = currentTwitchTarget();
        const cacheKey = target.channel
            ? "ch:" + target.channel
            : target.vodId
                ? "vod:" + target.vodId
                : "";
        if (!cacheKey)
            return null;
        const quality = (primaryUrl &&
            (twitchVariantInfo.get(primaryUrl) ??
                twitchVariantInfo.get(stripQueryHash(primaryUrl)))) ||
            undefined;
        const targetHeight = quality?.height ?? 0;
        const targetBandwidth = quality?.bandwidth ?? 0;
        const fullCacheKey = `${cacheKey}|${targetHeight}`;
        const now = Date.now();
        if (twitchBackupCache &&
            twitchBackupCache.key === fullCacheKey &&
            now - twitchBackupCache.ts < 3500) {
            return twitchBackupCache.text;
        }
        const cooldownUntil = twitchBackupCooldown.get(fullCacheKey) ?? 0;
        if (now < cooldownUntil) {
            return null;
        }
        const existing = twitchBackupInFlight.get(fullCacheKey);
        if (existing)
            return existing;
        const job = (async () => {
            try {
                if (twitchMasterCache &&
                    twitchMasterCache.key === cacheKey &&
                    now - twitchMasterCache.ts < 300_000) {
                    const fast = await fetchCleanMediaFromVariants(rawFetch, twitchMasterCache.variants, targetHeight, targetBandwidth, fullCacheKey);
                    if (fast)
                        return fast;
                    twitchMasterCache = null;
                }
                const isVod = Boolean(target.vodId);
                const query = isVod
                    ? `query PlaybackAccessToken_Template($id: ID!, $playerType: String!) { videoPlaybackAccessToken(id: $id, params: {platform: "web", playerBackend: "mediaplayer", playerType: $playerType}) { value signature } }`
                    : `query PlaybackAccessToken_Template($login: String!, $playerType: String!) { streamPlaybackAccessToken(channelName: $login, params: {platform: "web", playerBackend: "mediaplayer", playerType: $playerType}) { value signature } }`;
                for (const playerType of ["embed", "popout", "autoplay"]) {
                    const gqlSignal = timeoutSignal(1200);
                    const gqlRes = await Reflect.apply(rawFetch, globalThis, [
                        "https://gql.twitch.tv/gql",
                        {
                            method: "POST",
                            ...(gqlSignal ? { signal: gqlSignal } : {}),
                            headers: {
                                "Client-Id": twitchClientId,
                                "Content-Type": "application/json",
                            },
                            body: JSON.stringify({
                                query,
                                variables: isVod
                                    ? { id: target.vodId, playerType }
                                    : { login: target.channel, playerType },
                            }),
                        },
                    ]);
                    if (!gqlRes.ok)
                        continue;
                    const gqlJson = (await Reflect.apply(origRespJson, gqlRes, []));
                    const data = isRecord(gqlJson.data) ? gqlJson.data : null;
                    const tokObj = isVod
                        ? data?.videoPlaybackAccessToken
                        : data?.streamPlaybackAccessToken;
                    if (!isRecord(tokObj) ||
                        typeof tokObj.value !== "string" ||
                        typeof tokObj.signature !== "string") {
                        continue;
                    }
                    const base = isVod
                        ? `https://usher.ttvnw.net/vod/${encodeURIComponent(target.vodId)}.m3u8`
                        : `https://usher.ttvnw.net/api/channel/hls/${encodeURIComponent(target.channel)}.m3u8`;
                    const params = new URLSearchParams({
                        allow_source: "true",
                        allow_audio_only: "true",
                        fast_bread: "true",
                        player_backend: "mediaplayer",
                        sig: tokObj.signature,
                        token: tokObj.value,
                    });
                    const masterSignal = timeoutSignal(1200);
                    const masterRes = await Reflect.apply(rawFetch, globalThis, [
                        `${base}?${params.toString()}`,
                        masterSignal ? { signal: masterSignal } : undefined,
                    ]);
                    if (!masterRes.ok)
                        continue;
                    const masterText = await Reflect.apply(origRespText, masterRes, []);
                    const variants = parseTwitchVariants(masterText);
                    if (!variants.length)
                        continue;
                    const clean = await fetchCleanMediaFromVariants(rawFetch, variants, targetHeight, targetBandwidth, fullCacheKey);
                    if (clean) {
                        twitchBackupCooldown.delete(fullCacheKey);
                        twitchMasterCache = {
                            key: cacheKey,
                            variants,
                            ts: Date.now(),
                        };
                        return clean;
                    }
                }
                twitchBackupCooldown.set(fullCacheKey, Date.now() + 15_000);
            }
            catch {
                twitchBackupCooldown.set(fullCacheKey, Date.now() + 8000);
            }
            finally {
                twitchBackupInFlight.delete(fullCacheKey);
            }
            return null;
        })();
        twitchBackupInFlight.set(fullCacheKey, job);
        return job;
    }
    function extractHlsSegments(m3u8) {
        const lines = m3u8.split(/\r?\n/);
        const segs = [];
        let meta = [];
        let pdtMs = NaN;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const trimmed = line.trim();
            if (!trimmed)
                continue;
            if (trimmed.startsWith("#")) {
                if (trimmed.startsWith("#EXTINF:") ||
                    trimmed.startsWith("#EXT-X-PROGRAM-DATE-TIME:") ||
                    trimmed.startsWith("#EXT-X-BYTERANGE:") ||
                    trimmed.startsWith("#EXT-X-KEY:") ||
                    trimmed.startsWith("#EXT-X-MAP:")) {
                    if (trimmed.startsWith("#EXT-X-PROGRAM-DATE-TIME:")) {
                        const parsed = Date.parse(trimmed.slice("#EXT-X-PROGRAM-DATE-TIME:".length));
                        if (Number.isFinite(parsed))
                            pdtMs = parsed;
                    }
                    meta.push(line);
                }
                continue;
            }
            segs.push({ meta, uri: line, pdtMs });
            meta = [];
            pdtMs = NaN;
        }
        return segs;
    }
    function countUncachedTwitchAdSegments(lines) {
        let inAd = false;
        let currentPdt = "";
        let uncached = 0;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const upper = line.toUpperCase();
            if (upper.startsWith("#EXT-X-DATERANGE:")) {
                inAd =
                    upper.includes("TWITCH-STITCHED-AD") ||
                        upper.includes("STITCHED-AD") ||
                        upper.includes("SCTE35-OUT");
                continue;
            }
            if (upper.startsWith("#EXT-X-CUE-OUT")) {
                inAd = true;
                continue;
            }
            if (upper.startsWith("#EXT-X-CUE-IN")) {
                inAd = false;
                continue;
            }
            if (upper.startsWith("#EXT-X-DISCONTINUITY")) {
                if (upper.includes("AD"))
                    inAd = true;
                continue;
            }
            if (line.startsWith("#")) {
                if (upper.startsWith("#EXT-X-PROGRAM-DATE-TIME:")) {
                    currentPdt = line.slice("#EXT-X-PROGRAM-DATE-TIME:".length).trim();
                }
                continue;
            }
            if (!line.trim())
                continue;
            if (inAd) {
                const segKey = currentPdt || line.trim();
                if (!twitchAdSegMap.has(segKey))
                    uncached++;
            }
            currentPdt = "";
        }
        return uncached;
    }
    function pickStickyBackupSegment(segKey, adPdtMs, backupSegs, usedUris, cursor) {
        const cached = twitchAdSegMap.get(segKey);
        if (cached &&
            (!Number.isFinite(cached.pdtMs) || cached.pdtMs >= cursor.lastPdtMs)) {
            usedUris.add(cached.uri);
            if (Number.isFinite(cached.pdtMs))
                cursor.lastPdtMs = cached.pdtMs;
            return { ...cached };
        }
        const remaining = Math.max(1, cursor.remainingUncached);
        cursor.remainingUncached = Math.max(0, cursor.remainingUncached - 1);
        const maxStartIdx = Math.max(cursor.idx, backupSegs.length - remaining);
        let chosenIdx = -1;
        if (Number.isFinite(adPdtMs)) {
            let bestDiff = Infinity;
            for (let i = cursor.idx; i <= Math.min(maxStartIdx, backupSegs.length - 1); i++) {
                const cand = backupSegs[i];
                if (!cand ||
                    !Number.isFinite(cand.pdtMs) ||
                    usedUris.has(cand.uri) ||
                    cand.pdtMs < cursor.lastPdtMs) {
                    continue;
                }
                const diff = Math.abs(cand.pdtMs - adPdtMs);
                if (diff <= 4000 && diff < bestDiff) {
                    bestDiff = diff;
                    chosenIdx = i;
                }
            }
        }
        if (chosenIdx === -1) {
            for (let i = Math.min(maxStartIdx, backupSegs.length - 1); i < backupSegs.length; i++) {
                const cand = backupSegs[i];
                if (cand &&
                    !usedUris.has(cand.uri) &&
                    (!Number.isFinite(cand.pdtMs) || cand.pdtMs >= cursor.lastPdtMs)) {
                    chosenIdx = i;
                    break;
                }
            }
        }
        if (chosenIdx === -1) {
            for (let i = cursor.idx; i < backupSegs.length; i++) {
                const cand = backupSegs[i];
                if (cand && !usedUris.has(cand.uri)) {
                    chosenIdx = i;
                    break;
                }
            }
        }
        if (chosenIdx === -1) {
            chosenIdx = cursor.idx % backupSegs.length;
        }
        const chosen = backupSegs[chosenIdx];
        if (chosen) {
            cursor.idx = Math.min(backupSegs.length, chosenIdx + 1);
            if (Number.isFinite(chosen.pdtMs))
                cursor.lastPdtMs = chosen.pdtMs;
            usedUris.add(chosen.uri);
            if (twitchAdSegMap.size > 300) {
                const firstKey = twitchAdSegMap.keys().next().value;
                if (firstKey !== undefined)
                    twitchAdSegMap.delete(firstKey);
            }
            twitchAdSegMap.set(segKey, {
                meta: chosen.meta,
                uri: chosen.uri,
                pdtMs: chosen.pdtMs,
            });
        }
        return chosen;
    }
    function swapTwitchAdSegments(primaryM3u8, backupM3u8) {
        const backupSegs = extractHlsSegments(backupM3u8);
        if (!backupSegs.length)
            return primaryM3u8;
        const lines = primaryM3u8.split(/\r?\n/);
        const out = [];
        const usedUris = new Set();
        const cursor = {
            idx: 0,
            lastPdtMs: -Infinity,
            remainingUncached: countUncachedTwitchAdSegments(lines),
        };
        let inAd = false;
        let wasInAd = false;
        let currentPdt = "";
        let currentPdtMs = NaN;
        let lastWasDisc = false;
        const pushLine = (line) => {
            out.push(line);
            lastWasDisc = line.toUpperCase().startsWith("#EXT-X-DISCONTINUITY");
        };
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const upper = line.toUpperCase();
            if (upper.startsWith("#EXT-X-DATERANGE:")) {
                if (upper.includes("TWITCH-STITCHED-AD") ||
                    upper.includes("STITCHED-AD") ||
                    upper.includes("SCTE35-OUT")) {
                    inAd = true;
                    continue;
                }
                inAd = false;
                pushLine(line);
                continue;
            }
            if (upper.startsWith("#EXT-X-CUE-OUT")) {
                inAd = true;
                continue;
            }
            if (upper.startsWith("#EXT-X-CUE-IN")) {
                inAd = false;
                continue;
            }
            if (upper.startsWith("#EXT-X-DISCONTINUITY")) {
                if (upper.includes("AD"))
                    inAd = true;
                else if (!inAd)
                    pushLine(line);
                continue;
            }
            if (line.startsWith("#")) {
                if (upper.startsWith("#EXT-X-PROGRAM-DATE-TIME:")) {
                    currentPdt = line.slice("#EXT-X-PROGRAM-DATE-TIME:".length).trim();
                    currentPdtMs = Date.parse(currentPdt);
                }
                if (inAd &&
                    (upper.startsWith("#EXTINF:") ||
                        upper.startsWith("#EXT-X-PROGRAM-DATE-TIME:") ||
                        upper.startsWith("#EXT-X-TWITCH-PREFETCH:"))) {
                    continue;
                }
                pushLine(line);
                continue;
            }
            if (!line.trim())
                continue;
            if (inAd) {
                if (!wasInAd && out.length > 0 && !lastWasDisc) {
                    pushLine("#EXT-X-DISCONTINUITY");
                }
                wasInAd = true;
                const segKey = currentPdt || line.trim();
                const replacement = pickStickyBackupSegment(segKey, currentPdtMs, backupSegs, usedUris, cursor);
                if (replacement) {
                    for (const m of replacement.meta)
                        pushLine(m);
                    pushLine(replacement.uri);
                }
                currentPdt = "";
                currentPdtMs = NaN;
            }
            else {
                if (wasInAd && !lastWasDisc) {
                    pushLine("#EXT-X-DISCONTINUITY");
                }
                wasInAd = false;
                currentPdt = "";
                currentPdtMs = NaN;
                pushLine(line);
            }
        }
        return out.join("\n");
    }
    function isAdCreativeSegmentUrl(url) {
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
        return /\/(?:ads|adserver|preroll|midroll|postroll|adbreak|ad_break)(?:\/|[._-]|$)/.test(clean);
    }
    function parseIsoDuration(raw) {
        const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(raw.trim());
        if (!m)
            return NaN;
        const days = Number(m[1] ?? 0);
        const hours = Number(m[2] ?? 0);
        const mins = Number(m[3] ?? 0);
        const secs = Number(m[4] ?? 0);
        if (![days, hours, mins, secs].every(Number.isFinite))
            return NaN;
        return days * 86400 + hours * 3600 + mins * 60 + secs;
    }
    function formatIsoDuration(sec) {
        return `PT${Number(Math.max(0, sec).toFixed(3))}S`;
    }
    function extractPeriodMediaUrls(xml) {
        const urls = [];
        const baseRe = /<BaseURL\b[^>]*>([^<]+)<\/BaseURL>/gi;
        let m;
        while ((m = baseRe.exec(xml)) !== null) {
            if (m[1])
                urls.push(m[1].trim());
        }
        const attrRe = /\b(?:media|initialization)\s*=\s*["']([^"']+)["']/gi;
        while ((m = attrRe.exec(xml)) !== null) {
            if (m[1])
                urls.push(m[1].trim());
        }
        return urls;
    }
    function shiftPeriodStartAttr(xml, newStart) {
        return xml.replace(/^(<Period\b[^>]*\bstart\s*=\s*)(["'])[^"']*\2/i, `$1$2${formatIsoDuration(newStart)}$2`);
    }
    function stripDashAdPeriods(mpd) {
        if (!mpd || !mpd.includes("<Period"))
            return mpd;
        const isDynamic = /\btype\s*=\s*["']dynamic["']/i.test(mpd);
        if (isDynamic)
            return mpd;
        const periodRe = /<Period\b[^>]*>[\s\S]*?<\/Period>|<Period\b[^>]*\/>/gi;
        const matches = [];
        let m;
        while ((m = periodRe.exec(mpd)) !== null) {
            const xml = m[0];
            const openTag = /^<Period\b[^>]*>/i.exec(xml)?.[0] ?? "";
            const idAttr = /\bid\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const startAttr = /\bstart\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const durAttr = /\bduration\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? "";
            const isAdId = /(?:^|[-_])(ad|ads|adbreak|preroll|midroll|postroll|dai|ssai|bumper|promo)(?:[-_\d]|$)/i.test(idAttr);
            const hasAdUrl = extractPeriodMediaUrls(xml).some(isAdCreativeSegmentUrl);
            matches.push({
                start: m.index,
                end: m.index + xml.length,
                xml,
                isAd: hasAdUrl || (!isDynamic && isAdId),
                startSec: startAttr ? parseIsoDuration(startAttr) : NaN,
                durSec: durAttr ? parseIsoDuration(durAttr) : NaN,
            });
        }
        if (!matches.length)
            return mpd;
        for (let i = 0; i < matches.length; i++) {
            const cur = matches[i];
            const nxt = matches[i + 1];
            if (cur &&
                nxt &&
                !Number.isFinite(cur.durSec) &&
                Number.isFinite(cur.startSec) &&
                Number.isFinite(nxt.startSec) &&
                nxt.startSec >= cur.startSec) {
                cur.durSec = nxt.startSec - cur.startSec;
            }
        }
        const contentPeriods = matches.filter((p) => !p.isAd);
        // Preserve original MPD if no content Period would remain.
        if (!contentPeriods.length || contentPeriods.length === matches.length) {
            return mpd;
        }
        let out = "";
        let cursor = 0;
        let removedSec = 0;
        for (const p of matches) {
            out += mpd.slice(cursor, p.start);
            if (p.isAd) {
                if (Number.isFinite(p.durSec))
                    removedSec += p.durSec;
            }
            else if (!isDynamic && removedSec > 0 && Number.isFinite(p.startSec)) {
                out += shiftPeriodStartAttr(p.xml, p.startSec - removedSec);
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
    function isHlsHeaderTag(u) {
        return (u.startsWith("#EXTM3U") ||
            u.startsWith("#EXT-X-VERSION") ||
            u.startsWith("#EXT-X-TARGETDURATION") ||
            u.startsWith("#EXT-X-MEDIA-SEQUENCE") ||
            u.startsWith("#EXT-X-DISCONTINUITY-SEQUENCE") ||
            u.startsWith("#EXT-X-PLAYLIST-TYPE") ||
            u.startsWith("#EXT-X-INDEPENDENT-SEGMENTS") ||
            u.startsWith("#EXT-X-START") ||
            u.startsWith("#EXT-X-SERVER-CONTROL") ||
            u.startsWith("#EXT-X-PART-INF") ||
            u.startsWith("#EXT-X-ALLOW-CACHE") ||
            u.startsWith("#EXT-X-I-FRAMES-ONLY") ||
            u.startsWith("#EXT-X-SESSION-KEY") ||
            u.startsWith("#EXT-X-SESSION-DATA") ||
            u.startsWith("#EXT-X-DEFINE") ||
            u.startsWith("#EXT-X-CONTENT-STEERING"));
    }
    function isAdDateRangeTag(u) {
        if (!u.startsWith("#EXT-X-DATERANGE"))
            return false;
        return (u.includes("SCTE35-OUT") ||
            u.includes("SCTE35-IN") ||
            u.includes("STITCHED-AD") ||
            u.includes('CLASS="AD"') ||
            u.includes("X-ASSET-URI") ||
            u.includes("X-ASSET-LIST"));
    }
    function stripHlsAdCues(m3u8) {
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
        // Never strip segments or SCTE-35 cues from live SSAI playlists (breaks live buffer & MEDIA-SEQUENCE).
        if (!isVod)
            return m3u8;
        const lines = m3u8.split(/\r?\n/);
        const header = [];
        const blocks = [];
        let current = null;
        let inCue = false;
        const newBlock = (isDiscontinuity, initialLines) => ({
            isDiscontinuity,
            lines: initialLines,
            hasAdCue: false,
            hasAdSeg: false,
            segCount: 0,
            ownExitMap: "",
            ownExitKey: "",
        });
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            const u = line.toUpperCase();
            if (!current && !inCue && isHlsHeaderTag(u)) {
                header.push(line);
                continue;
            }
            if (isAdDateRangeTag(u)) {
                continue;
            }
            if (u.startsWith("#EXT-X-DISCONTINUITY")) {
                if (current)
                    blocks.push(current);
                current = newBlock(true, [line]);
                if (inCue)
                    current.hasAdCue = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-OUT") && !u.startsWith("#EXT-X-CUE-OUT-CONT")) {
                if (current && current.segCount > 0) {
                    blocks.push(current);
                    current = newBlock(false, []);
                }
                else if (!current) {
                    current = newBlock(false, []);
                }
                inCue = true;
                current.hasAdCue = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-OUT-CONT")) {
                if (!current)
                    current = newBlock(false, []);
                inCue = true;
                current.hasAdCue = true;
                continue;
            }
            if (u.startsWith("#EXT-X-CUE-IN")) {
                inCue = false;
                if (current) {
                    blocks.push(current);
                    current = null;
                }
                continue;
            }
            if (u.startsWith("#EXT-X-ENDLIST")) {
                continue;
            }
            if (!current) {
                current = newBlock(false, []);
            }
            if (inCue) {
                current.hasAdCue = true;
                current.lines.push(line);
                if (!line.startsWith("#") && line.trim()) {
                    current.segCount++;
                    if (isAdCreativeSegmentUrl(line))
                        current.hasAdSeg = true;
                }
                continue;
            }
            if (u.startsWith("#EXT-X-MAP:")) {
                current.ownExitMap = line;
            }
            else if (u.startsWith("#EXT-X-KEY:")) {
                current.ownExitKey = line;
            }
            current.lines.push(line);
            if (!line.startsWith("#") && line.trim()) {
                current.segCount++;
                if (isAdCreativeSegmentUrl(line))
                    current.hasAdSeg = true;
            }
        }
        if (current)
            blocks.push(current);
        const shouldDropBlock = (b, index, seenKept) => {
            if (b.hasAdSeg)
                return true;
            if (!b.hasAdCue)
                return false;
            if (isVod)
                return true;
            // On live playlists, only strip leading prerolls so mid-window MEDIA-SEQUENCE never shifts.
            return !seenKept && index === 0;
        };
        const kept = [];
        let seenKept = false;
        let droppedAfterKept = false;
        let removedLeadingSegs = 0;
        let removedLeadingDiscs = 0;
        let activeMap = "";
        let activeKey = "";
        let lastKeptExitMap = "";
        let lastKeptExitKey = "";
        for (let i = 0; i < blocks.length; i++) {
            const b = blocks[i];
            if (!b)
                continue;
            if (shouldDropBlock(b, i, seenKept)) {
                if (!seenKept) {
                    removedLeadingSegs += b.segCount;
                    if (b.isDiscontinuity)
                        removedLeadingDiscs++;
                }
                else {
                    droppedAfterKept = true;
                }
                continue;
            }
            if (b.segCount === 0 && !b.lines.some((l) => l.trim().startsWith("#EXT-X-MAP:") || l.trim().startsWith("#EXT-X-KEY:"))) {
                continue;
            }
            const entryMap = activeMap;
            const entryKey = activeKey;
            const exitMap = b.ownExitMap || entryMap;
            const exitKey = b.ownExitKey || entryKey;
            activeMap = exitMap;
            activeKey = exitKey;
            kept.push({
                block: b,
                needDisc: seenKept && droppedAfterKept,
                entryMap,
                entryKey,
                prevExitMap: lastKeptExitMap,
                prevExitKey: lastKeptExitKey,
            });
            seenKept = true;
            droppedAfterKept = false;
            lastKeptExitMap = exitMap;
            lastKeptExitKey = exitKey;
        }
        const totalSegs = kept.reduce((acc, k) => acc + k.block.segCount, 0);
        if (totalSegs === 0)
            return m3u8;
        let droppedFirstDisc = false;
        const firstBlock = kept[0]?.block;
        if (firstBlock && firstBlock.isDiscontinuity) {
            droppedFirstDisc = true;
            removedLeadingDiscs++;
        }
        const rebuilt = header.map((h) => {
            const u = h.toUpperCase();
            if (!isVod && removedLeadingSegs > 0 && u.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
                const cur = Number(h.slice("#EXT-X-MEDIA-SEQUENCE:".length).trim());
                if (Number.isFinite(cur))
                    return `#EXT-X-MEDIA-SEQUENCE:${cur + removedLeadingSegs}`;
            }
            if (!isVod && removedLeadingDiscs > 0 && u.startsWith("#EXT-X-DISCONTINUITY-SEQUENCE:")) {
                const cur = Number(h.slice("#EXT-X-DISCONTINUITY-SEQUENCE:".length).trim());
                if (Number.isFinite(cur)) {
                    return `#EXT-X-DISCONTINUITY-SEQUENCE:${cur + removedLeadingDiscs}`;
                }
            }
            return h;
        });
        for (let i = 0; i < kept.length; i++) {
            const entry = kept[i];
            if (!entry)
                continue;
            const b = entry.block;
            const startsWithDisc = b.lines.some((l) => l.toUpperCase().startsWith("#EXT-X-DISCONTINUITY"));
            if (entry.needDisc && !startsWithDisc) {
                rebuilt.push("#EXT-X-DISCONTINUITY");
            }
            let hasOwnMapBeforeSeg = false;
            let hasOwnKeyBeforeSeg = false;
            for (const l of b.lines) {
                const lu = l.toUpperCase();
                if (lu.startsWith("#EXT-X-MAP:"))
                    hasOwnMapBeforeSeg = true;
                else if (lu.startsWith("#EXT-X-KEY:"))
                    hasOwnKeyBeforeSeg = true;
                else if (!l.startsWith("#") && l.trim())
                    break;
            }
            let insertedCarryState = false;
            const emitCarryState = () => {
                if (insertedCarryState)
                    return;
                insertedCarryState = true;
                if (!hasOwnMapBeforeSeg && entry.entryMap && entry.entryMap !== entry.prevExitMap) {
                    rebuilt.push(entry.entryMap);
                }
                if (!hasOwnKeyBeforeSeg && entry.entryKey && entry.entryKey !== entry.prevExitKey) {
                    rebuilt.push(entry.entryKey);
                }
            };
            for (const l of b.lines) {
                const lu = l.toUpperCase();
                if (i === 0 && droppedFirstDisc && lu.startsWith("#EXT-X-DISCONTINUITY")) {
                    emitCarryState();
                    continue;
                }
                if (!l.startsWith("#") && l.trim()) {
                    emitCarryState();
                }
                rebuilt.push(l);
            }
        }
        if (isVod)
            rebuilt.push("#EXT-X-ENDLIST");
        return rebuilt.join("\n");
    }
    function stripManifestAdCues(url, text) {
        if (text.includes("<Period") && (url.includes(".mpd") || text.includes("<MPD"))) {
            return stripDashAdPeriods(text);
        }
        if (text.includes("#EXTM3U") || url.includes(".m3u8")) {
            return stripHlsAdCues(text);
        }
        return text;
    }
    // --- Shared Text / Response Transformer ---
    const EMPTY_VAST = '<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"/>';
    const EMPTY_PLEX_ADS = '{"MediaContainer":{"size":0,"Metadata":[]},"ads":[]}';
    function transformTextSync(url, text) {
        if (!text)
            return text;
        const lowerUrl = url.toLowerCase();
        if (isPlex && lowerUrl.includes("clients.plex.tv/api/v2/ads")) {
            return EMPTY_PLEX_ADS;
        }
        if (isUniversalVastUrl(lowerUrl)) {
            return EMPTY_VAST;
        }
        if (isHlsHost && shouldInspectPlaylistUrl(lowerUrl)) {
            return stripManifestAdCues(lowerUrl, text);
        }
        if (shouldInspectJsonUrl(url)) {
            const trimmed = text.trimStart();
            if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                try {
                    const parsed = origJsonParse(trimmed);
                    if (prunePlatformJson(parsed, url)) {
                        return JSON.stringify(parsed);
                    }
                }
                catch {
                    return text;
                }
            }
        }
        return text;
    }
    // --- Chained API Wrappers ---
    const checkedResponses = new WeakSet();
    // Fast O(1) string pre-check so JSON.parse does zero tree walking on clean payloads.
    const YT_PARSE_HINT = /adPlacements|playerAds|adSlots|adBreakHeartbeatParams|enforcementMessageViewModel|adSlotRenderer|promotedSparkles|displayAdRenderer|bannerPromoRenderer|statementBannerRenderer|mealbarPromoRenderer|inFeedAdLayoutRenderer|searchPyvRenderer|promotedVideoRenderer|compactPromotedVideoRenderer|carouselAdRenderer|brandVideoSingletonRenderer|actionCompanionAdRenderer|companionAdRenderer|instreamVideoAdRenderer|linearAdSequenceRenderer|mastheadAdRenderer|adSlotMetadata|"isAd"/;
    const OTT_PARSE_HINT = /adBreaks|ad_breaks|adBreaksV2|adSlots|adSlot|adConfig|adInfo|adMetadata|adTagUrl|ad_markers|adBreak|adBreakLocation|advertsById|ad_url|adInsertionMode|adServe|adUnit|adResponse|adManager|bifrostAds|auxiliaryContent|cuePoints|preroll|midroll|postroll|preRoll|midRoll|postRoll|daiConfig|dai_url|vastUrl|vastTag|vmapUrl|ssai|freewheel|adverts|playbackAdContext|"advertising"|"ads"|"adBreakId"|"ima"/;
    if (isOttJsonHost && typeof origJsonParse === "function") {
        const hintRe = isYouTube ? YT_PARSE_HINT : OTT_PARSE_HINT;
        const wrappedParse = cloakProxy(origJsonParse, {
            apply(target, thisArg, args) {
                const result = Reflect.apply(target, thisArg, args);
                try {
                    const raw = args[0];
                    if (typeof result === "object" &&
                        result !== null &&
                        typeof raw === "string" &&
                        raw.length > 32 &&
                        hintRe.test(raw)) {
                        prunePlatformJson(result);
                    }
                }
                catch {
                    // Never fail caller JSON.parse.
                }
                return result;
            },
        });
        try {
            Object.defineProperty(JSON, "parse", {
                value: wrappedParse,
                configurable: true,
                writable: true,
                enumerable: false,
            });
        }
        catch {
            // Ignore if JSON.parse is locked.
        }
    }
    function buildPatchedResponse(orig, bodyText, contentTypeFallback) {
        const headers = new Headers(orig.headers);
        headers.delete("content-length");
        headers.delete("content-encoding");
        if (contentTypeFallback && !headers.has("content-type")) {
            headers.set("content-type", contentTypeFallback);
        }
        const patched = new Response(bodyText, {
            status: orig.status,
            statusText: orig.statusText,
            headers,
        });
        for (const prop of ["url", "type", "redirected"]) {
            try {
                Object.defineProperty(patched, prop, {
                    value: orig[prop],
                    configurable: true,
                    enumerable: true,
                });
            }
            catch {
                // Ignore non-configurable property.
            }
        }
        checkedResponses.add(patched);
        return patched;
    }
    function buildSyntheticResponse(url, bodyText, contentType) {
        const res = new Response(bodyText, {
            status: 200,
            statusText: "OK",
            headers: { "content-type": contentType },
        });
        try {
            Object.defineProperty(res, "url", {
                value: url,
                configurable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
        checkedResponses.add(res);
        return res;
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
    if ((isOttJsonHost || isHlsHost) && typeof origFetch === "function") {
        const wrappedFetch = cloakProxy(origFetch, {
            apply(target, _thisArg, args) {
                const input = args[0];
                const init = args[1];
                const rawUrl = extractFetchUrl(input);
                if (!rawUrl || isIgnoredScheme(rawUrl) || isMediaOrDrmUrl(rawUrl)) {
                    return Reflect.apply(target, globalThis, args);
                }
                const absUrl = toAbsUrl(rawUrl);
                const lowerUrl = absUrl.toLowerCase();
                if (isTwitch) {
                    if (lowerUrl.includes("usher.ttvnw.net")) {
                        extractTwitchChannelFromUrl(absUrl);
                    }
                    else if (lowerUrl.includes("gql.twitch.tv/gql")) {
                        try {
                            const hdrs = init?.headers;
                            if (hdrs instanceof Headers) {
                                const cid = hdrs.get("Client-Id") ?? hdrs.get("client-id");
                                if (cid)
                                    twitchClientId = cid;
                            }
                            else if (isRecord(hdrs)) {
                                const cid = hdrs["Client-Id"] ?? hdrs["client-id"];
                                if (typeof cid === "string" && cid)
                                    twitchClientId = cid;
                            }
                            if (typeof init?.body === "string") {
                                const m = /"login"\s*:\s*"([a-z0-9_]+)"/i.exec(init.body);
                                if (m?.[1])
                                    twitchChannel = m[1].toLowerCase();
                            }
                        }
                        catch {
                            // Ignore sniff error.
                        }
                    }
                }
                const shortKind = isShortCircuitAdEndpoint(lowerUrl);
                if (shortKind === "json") {
                    return Promise.resolve(buildSyntheticResponse(absUrl, "{}", "application/json"));
                }
                if (shortKind === "plex") {
                    return Promise.resolve(buildSyntheticResponse(absUrl, EMPTY_PLEX_ADS, "application/json"));
                }
                if (shortKind === "vast") {
                    return Promise.resolve(buildSyntheticResponse(absUrl, EMPTY_VAST, "application/xml"));
                }
                const isTwitchMaster = isTwitch && lowerUrl.includes("usher.ttvnw.net");
                const inspectPlaylist = shouldInspectPlaylistUrl(lowerUrl);
                if (!inspectPlaylist && !isTwitchMaster) {
                    return Reflect.apply(target, globalThis, args);
                }
                const promise = Reflect.apply(target, globalThis, args);
                return promise.then(async (origRes) => {
                    try {
                        if (!origRes ||
                            origRes.bodyUsed ||
                            origRes.type === "opaque" ||
                            origRes.status < 200 ||
                            origRes.status >= 300 ||
                            origRes.status === 204 ||
                            origRes.status === 205 ||
                            origRes.status === 304) {
                            return origRes;
                        }
                        const ct = (origRes.headers.get("content-type") ?? "").toLowerCase();
                        if (ct.startsWith("video/") ||
                            ct.startsWith("audio/") ||
                            ct.startsWith("image/") ||
                            ct.startsWith("font/")) {
                            return origRes;
                        }
                        const resUrl = origRes.url || absUrl;
                        const clone = origRes.clone();
                        // Bypass wrapped Response.prototype.text so wrappedFetch sees raw unpruned payload.
                        const text = await Reflect.apply(origRespText, clone, []);
                        if (isTwitchMaster) {
                            recordTwitchPrimaryMaster(text);
                        }
                        if (inspectPlaylist) {
                            if (isTwitch && hasTwitchAdCue(text)) {
                                const backup = await fetchTwitchBackupPlaylist(origFetch, resUrl);
                                if (backup) {
                                    const swapped = swapTwitchAdSegments(text, backup);
                                    if (swapped !== text) {
                                        return buildPatchedResponse(origRes, swapped);
                                    }
                                }
                            }
                            else {
                                const stripped = stripManifestAdCues(lowerUrl, text);
                                if (stripped !== text) {
                                    return buildPatchedResponse(origRes, stripped);
                                }
                            }
                        }
                        checkedResponses.add(origRes);
                        return origRes;
                    }
                    catch {
                        return origRes;
                    }
                });
            },
        });
        try {
            Object.defineProperty(globalThis, "fetch", {
                value: wrappedFetch,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore if non-configurable.
        }
    }
    // --- Response.prototype.{json,text} ---
    if ((isOttJsonHost || isHlsHost) && typeof origRespJson === "function") {
        const wrappedJson = cloakProxy(origRespJson, {
            apply(target, thisArg, args) {
                const p = Reflect.apply(target, thisArg, args);
                try {
                    const resUrl = thisArg?.url ?? "";
                    if (!thisArg ||
                        checkedResponses.has(thisArg) ||
                        !shouldInspectJsonUrl(resUrl)) {
                        return p;
                    }
                    return p.then((data) => {
                        try {
                            if (resUrl.toLowerCase().includes("clients.plex.tv/api/v2/ads")) {
                                return { MediaContainer: { size: 0, Metadata: [] }, ads: [] };
                            }
                            prunePlatformJson(data, resUrl);
                        }
                        catch {
                            // Preserve original parsed JSON.
                        }
                        return data;
                    });
                }
                catch {
                    return p;
                }
            },
        });
        try {
            Object.defineProperty(Response.prototype, "json", {
                value: wrappedJson,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
    }
    if ((isOttJsonHost || isHlsHost) && typeof origRespText === "function") {
        const wrappedText = cloakProxy(origRespText, {
            apply(target, thisArg, args) {
                const p = Reflect.apply(target, thisArg, args);
                try {
                    const resUrl = thisArg?.url ?? "";
                    if (!thisArg ||
                        checkedResponses.has(thisArg) ||
                        !shouldInspectTextUrl(resUrl)) {
                        return p;
                    }
                    return p.then(async (txt) => {
                        try {
                            if (isTwitch) {
                                if (txt.includes("#EXT-X-STREAM-INF:"))
                                    recordTwitchPrimaryMaster(txt);
                                if (hasTwitchAdCue(txt)) {
                                    const backup = await fetchTwitchBackupPlaylist(origFetch, resUrl);
                                    if (backup)
                                        return swapTwitchAdSegments(txt, backup);
                                }
                            }
                            return transformTextSync(resUrl, txt);
                        }
                        catch {
                            return txt;
                        }
                    });
                }
                catch {
                    return p;
                }
            },
        });
        try {
            Object.defineProperty(Response.prototype, "text", {
                value: wrappedText,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
    }
    // --- Navigator.prototype.sendBeacon stealth drop ---
    const origSendBeacon = typeof Navigator !== "undefined" ? Navigator.prototype.sendBeacon : undefined;
    if ((isOttJsonHost || isHlsHost) && typeof origSendBeacon === "function") {
        const wrappedSendBeacon = cloakProxy(origSendBeacon, {
            apply(target, thisArg, args) {
                try {
                    const rawUrl = String(args[0] ?? "");
                    if (rawUrl && !isIgnoredScheme(rawUrl)) {
                        const lowerUrl = toAbsUrl(rawUrl).toLowerCase();
                        if (isStealthBeaconUrl(lowerUrl))
                            return true;
                    }
                }
                catch {
                    // Fall through on invalid URL.
                }
                return Reflect.apply(target, thisArg, args);
            },
        });
        try {
            Object.defineProperty(Navigator.prototype, "sendBeacon", {
                value: wrappedSendBeacon,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
    }
    // --- XMLHttpRequest.prototype (prototype-level only, zero instance own-properties) ---
    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSend = XMLHttpRequest.prototype.send;
    const origXhrAbort = XMLHttpRequest.prototype.abort;
    const origXhrGetHeader = XMLHttpRequest.prototype.getResponseHeader;
    const origXhrGetAllHeaders = XMLHttpRequest.prototype.getAllResponseHeaders;
    const origXhrTextDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "responseText");
    const origXhrRespDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "response");
    const origXhrReadyDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "readyState");
    const origXhrStatusDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "status");
    const origXhrStatusTextDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "statusText");
    const origXhrResponseUrlDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "responseURL");
    const xhrMeta = new WeakMap();
    const xhrCache = new WeakMap();
    const syntheticXhr = new WeakMap();
    if ((isOttJsonHost || isHlsHost) &&
        typeof origXhrOpen === "function" &&
        typeof origXhrSend === "function") {
        const wrappedOpen = cloakProxy(origXhrOpen, {
            apply(target, thisArg, args) {
                try {
                    xhrCache.delete(thisArg);
                    syntheticXhr.delete(thisArg);
                    const method = String(args[0] ?? "GET").toUpperCase();
                    const rawUrl = String(args[1] ?? "");
                    const asyncFlag = args[2] !== false;
                    const absUrl = isIgnoredScheme(rawUrl) ? rawUrl : toAbsUrl(rawUrl);
                    if (!isIgnoredScheme(absUrl) && !isMediaOrDrmUrl(absUrl)) {
                        const lowerUrl = absUrl.toLowerCase();
                        if (shouldInspectTextUrl(absUrl) || isShortCircuitAdEndpoint(lowerUrl)) {
                            xhrMeta.set(thisArg, { method, url: absUrl, async: asyncFlag });
                        }
                        else {
                            xhrMeta.delete(thisArg);
                        }
                    }
                    else {
                        xhrMeta.delete(thisArg);
                    }
                }
                catch {
                    // Ignore.
                }
                Reflect.apply(target, thisArg, args);
            },
        });
        try {
            Object.defineProperty(XMLHttpRequest.prototype, "open", {
                value: wrappedOpen,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
        const wrappedSend = cloakProxy(origXhrSend, {
            apply(target, thisArg, args) {
                const meta = xhrMeta.get(thisArg);
                if (meta) {
                    const shortKind = isShortCircuitAdEndpoint(meta.url.toLowerCase());
                    if (shortKind) {
                        const body = shortKind === "plex"
                            ? EMPTY_PLEX_ADS
                            : shortKind === "vast"
                                ? EMPTY_VAST
                                : "{}";
                        const contentType = shortKind === "vast" ? "application/xml" : "application/json";
                        const syn = {
                            url: meta.url,
                            readyState: meta.async ? 1 : 4,
                            status: meta.async ? 0 : 200,
                            statusText: meta.async ? "" : "OK",
                            body,
                            contentType,
                            aborted: false,
                        };
                        syntheticXhr.set(thisArg, syn);
                        const complete = () => {
                            if (syn.aborted || syntheticXhr.get(thisArg) !== syn)
                                return;
                            syn.readyState = 4;
                            syn.status = 200;
                            syn.statusText = "OK";
                            try {
                                thisArg.dispatchEvent(new Event("readystatechange"));
                                thisArg.dispatchEvent(new ProgressEvent("load", {
                                    lengthComputable: true,
                                    loaded: body.length,
                                    total: body.length,
                                }));
                                thisArg.dispatchEvent(new ProgressEvent("loadend", {
                                    lengthComputable: true,
                                    loaded: body.length,
                                    total: body.length,
                                }));
                            }
                            catch {
                                // Ignore listener error.
                            }
                        };
                        if (meta.async) {
                            queueMicrotask(complete);
                        }
                        else {
                            complete();
                        }
                        return;
                    }
                }
                Reflect.apply(target, thisArg, args);
            },
        });
        try {
            Object.defineProperty(XMLHttpRequest.prototype, "send", {
                value: wrappedSend,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
        if (typeof origXhrAbort === "function") {
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "abort", {
                    value: cloakProxy(origXhrAbort, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn) {
                                syn.aborted = true;
                                syntheticXhr.delete(thisArg);
                            }
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                    configurable: true,
                    writable: true,
                    enumerable: true,
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrReadyDesc?.get) {
            const origGet = origXhrReadyDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "readyState", {
                    ...origXhrReadyDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn)
                                return syn.readyState;
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrStatusDesc?.get) {
            const origGet = origXhrStatusDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "status", {
                    ...origXhrStatusDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn)
                                return syn.status;
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrStatusTextDesc?.get) {
            const origGet = origXhrStatusTextDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "statusText", {
                    ...origXhrStatusTextDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn)
                                return syn.statusText;
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrResponseUrlDesc?.get) {
            const origGet = origXhrResponseUrlDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "responseURL", {
                    ...origXhrResponseUrlDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn)
                                return syn.url;
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
        if (typeof origXhrGetHeader === "function") {
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "getResponseHeader", {
                    value: cloakProxy(origXhrGetHeader, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn) {
                                const name = String(args[0] ?? "").toLowerCase();
                                if (name === "content-type")
                                    return syn.contentType;
                                if (name === "content-length")
                                    return String(syn.body.length);
                                return null;
                            }
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                    configurable: true,
                    writable: true,
                    enumerable: true,
                });
            }
            catch {
                // Ignore.
            }
        }
        if (typeof origXhrGetAllHeaders === "function") {
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "getAllResponseHeaders", {
                    value: cloakProxy(origXhrGetAllHeaders, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn) {
                                return `content-type: ${syn.contentType}\r\ncontent-length: ${syn.body.length}\r\n`;
                            }
                            return Reflect.apply(target, thisArg, args);
                        },
                    }),
                    configurable: true,
                    writable: true,
                    enumerable: true,
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrTextDesc?.get) {
            const origGet = origXhrTextDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "responseText", {
                    ...origXhrTextDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn)
                                return syn.readyState === 4 ? syn.body : "";
                            const url = xhrMeta.get(thisArg)?.url;
                            if (!url)
                                return Reflect.apply(target, thisArg, args);
                            const raw = String(Reflect.apply(target, thisArg, args) ?? "");
                            if (thisArg.readyState !== 4)
                                return raw;
                            const cached = xhrCache.get(thisArg);
                            if (cached && cached.rawRef === raw && cached.patchedText !== undefined) {
                                return cached.patchedText;
                            }
                            if (thisArg.status < 200 || thisArg.status >= 300) {
                                if (url.toLowerCase().includes("clients.plex.tv/api/v2/ads")) {
                                    return EMPTY_PLEX_ADS;
                                }
                                return raw;
                            }
                            const patched = transformTextSync(url, raw);
                            xhrCache.set(thisArg, { rawRef: raw, patchedText: patched });
                            return patched;
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
        if (origXhrRespDesc?.get) {
            const origGet = origXhrRespDesc.get;
            try {
                Object.defineProperty(XMLHttpRequest.prototype, "response", {
                    ...origXhrRespDesc,
                    get: cloakProxy(origGet, {
                        apply(target, thisArg, args) {
                            const syn = syntheticXhr.get(thisArg);
                            if (syn) {
                                if (syn.readyState !== 4)
                                    return thisArg.responseType === "" || thisArg.responseType === "text" ? "" : null;
                                if (thisArg.responseType === "json") {
                                    try {
                                        return origJsonParse(syn.body);
                                    }
                                    catch {
                                        return null;
                                    }
                                }
                                return syn.body;
                            }
                            const url = xhrMeta.get(thisArg)?.url;
                            if (!url)
                                return Reflect.apply(target, thisArg, args);
                            const raw = Reflect.apply(target, thisArg, args);
                            if (thisArg.readyState !== 4)
                                return raw;
                            const rType = thisArg.responseType;
                            if (rType === "" || rType === "text") {
                                if (typeof raw !== "string")
                                    return raw;
                                const cached = xhrCache.get(thisArg);
                                if (cached && cached.rawRef === raw && cached.patchedText !== undefined) {
                                    return cached.patchedText;
                                }
                                if (thisArg.status < 200 || thisArg.status >= 300) {
                                    if (url.toLowerCase().includes("clients.plex.tv/api/v2/ads")) {
                                        return EMPTY_PLEX_ADS;
                                    }
                                    return raw;
                                }
                                const patched = transformTextSync(url, raw);
                                xhrCache.set(thisArg, { rawRef: raw, patchedText: patched });
                                return patched;
                            }
                            if (rType === "json") {
                                if (raw === null || typeof raw !== "object")
                                    return raw;
                                const cached = xhrCache.get(thisArg);
                                if (cached && cached.rawRef === raw && cached.patchedObj !== undefined) {
                                    return cached.patchedObj;
                                }
                                try {
                                    prunePlatformJson(raw, url);
                                }
                                catch {
                                    // Ignore.
                                }
                                xhrCache.set(thisArg, { rawRef: raw, patchedObj: raw });
                                return raw;
                            }
                            return raw;
                        },
                    }),
                });
            }
            catch {
                // Ignore.
            }
        }
    }
    // --- YouTube ytInitialPlayerResponse & ytInitialData Chained Accessors ---
    const wrappedYtAccessors = new WeakSet();
    function wrapYouTubeGlobal(key) {
        try {
            const desc = Object.getOwnPropertyDescriptor(globalThis, key);
            if (desc && desc.configurable === false)
                return;
            if (desc?.get && wrappedYtAccessors.has(desc.get)) {
                return;
            }
            const prevGet = desc?.get;
            const prevSet = desc?.set;
            if (desc && "value" in desc && desc.writable === false && !prevGet) {
                return;
            }
            let stored = desc && "value" in desc ? desc.value : undefined;
            if (stored !== undefined) {
                try {
                    pruneTree(stored, YT_PRUNE_CFG);
                }
                catch {
                    // Ignore.
                }
            }
            const getter = function () {
                const val = prevGet ? Reflect.apply(prevGet, this, []) : stored;
                if (typeof val === "object" && val !== null) {
                    try {
                        pruneTree(val, YT_PRUNE_CFG);
                    }
                    catch {
                        // Ignore.
                    }
                }
                return val;
            };
            const setter = function (nextVal) {
                if (typeof nextVal === "object" && nextVal !== null) {
                    try {
                        pruneTree(nextVal, YT_PRUNE_CFG);
                    }
                    catch {
                        // Ignore.
                    }
                }
                if (prevSet) {
                    Reflect.apply(prevSet, this, [nextVal]);
                }
                else {
                    stored = nextVal;
                }
            };
            wrappedYtAccessors.add(getter);
            wrappedYtAccessors.add(setter);
            Object.defineProperty(globalThis, key, {
                configurable: true,
                enumerable: true,
                get: getter,
                set: setter,
            });
        }
        catch {
            // Never throw on restricted window properties.
        }
    }
    if (isYouTube) {
        wrapYouTubeGlobal("ytInitialPlayerResponse");
        wrapYouTubeGlobal("ytInitialData");
    }
    // --- Streaming Worker Hook (Twitch + HLS/DASH OTT hosts, TrustedScriptURL-safe) ---
    const OrigWorker = globalThis.Worker;
    if (isHlsHost && typeof OrigWorker === "function") {
        function patchManifestString(val) {
            if (isTwitch && val.includes("#EXTM3U")) {
                if (val.includes("#EXT-X-STREAM-INF:")) {
                    recordTwitchPrimaryMaster(val);
                }
                if (hasTwitchAdCue(val)) {
                    if (twitchBackupCache && Date.now() - twitchBackupCache.ts < 8000) {
                        return swapTwitchAdSegments(val, twitchBackupCache.text);
                    }
                    void fetchTwitchBackupPlaylist(origFetch);
                    return val;
                }
            }
            if (val.includes("#EXTM3U"))
                return stripHlsAdCues(val);
            if (val.includes("<Period") && val.includes("<MPD")) {
                return stripDashAdPeriods(val);
            }
            return val;
        }
        function inspectWorkerPlaylistMessage(data) {
            if (typeof data === "string") {
                return patchManifestString(data);
            }
            if (isRecord(data)) {
                for (const k of ["playlist", "m3u8", "mpd", "manifest", "body", "text", "data"]) {
                    const val = data[k];
                    if (typeof val === "string") {
                        const patched = patchManifestString(val);
                        if (patched !== val)
                            data[k] = patched;
                    }
                }
            }
            return data;
        }
        const WrappedWorker = cloakProxy(OrigWorker, {
            construct(target, rawArgs, newTarget) {
                const scriptURL = rawArgs[0];
                const options = rawArgs[1];
                const args = options !== undefined ? [scriptURL, options] : [scriptURL];
                const effectiveTarget = newTarget === WrappedWorker ? target : newTarget;
                let urlStr = "";
                try {
                    urlStr = String(scriptURL);
                }
                catch {
                    // Ignore stringify error on exotic objects.
                }
                if (isIgnoredScheme(urlStr) && !urlStr.startsWith("blob:")) {
                    return Reflect.construct(target, args, effectiveTarget);
                }
                let worker;
                try {
                    worker = Reflect.construct(target, args, effectiveTarget);
                }
                catch {
                    return options !== undefined
                        ? new target(scriptURL, options)
                        : new target(scriptURL);
                }
                if (urlStr.startsWith("blob:")) {
                    try {
                        const origPost = worker.postMessage.bind(worker);
                        Object.defineProperty(worker, "postMessage", {
                            configurable: true,
                            enumerable: true,
                            writable: true,
                            value: (message, transfer) => {
                                let payload = message;
                                try {
                                    payload = inspectWorkerPlaylistMessage(message);
                                }
                                catch {
                                    // Keep original message on frozen/non-writable objects.
                                }
                                return transfer !== undefined
                                    ? origPost(payload, transfer)
                                    : origPost(payload);
                            },
                        });
                        const origAdd = worker.addEventListener.bind(worker);
                        const origRemove = worker.removeEventListener.bind(worker);
                        const listenerMap = new WeakMap();
                        const makeWrappedListener = (listener) => {
                            const existing = listenerMap.get(listener);
                            if (existing)
                                return existing;
                            const wrapped = (ev) => {
                                const me = ev;
                                let forwardEv = ev;
                                try {
                                    const patched = inspectWorkerPlaylistMessage(me.data);
                                    if (patched !== me.data) {
                                        forwardEv = new MessageEvent("message", {
                                            data: patched,
                                            origin: me.origin,
                                            lastEventId: me.lastEventId,
                                            source: me.source,
                                            ports: [...me.ports],
                                        });
                                    }
                                }
                                catch {
                                    // Ignore.
                                }
                                if (typeof listener === "function") {
                                    listener.call(worker, forwardEv);
                                }
                                else if (typeof listener.handleEvent === "function") {
                                    listener.handleEvent(forwardEv);
                                }
                            };
                            listenerMap.set(listener, wrapped);
                            return wrapped;
                        };
                        Object.defineProperty(worker, "addEventListener", {
                            configurable: true,
                            enumerable: true,
                            writable: true,
                            value: (type, listener, opts) => {
                                if (!listener)
                                    return;
                                if (type === "message") {
                                    return origAdd(type, makeWrappedListener(listener), opts);
                                }
                                return origAdd(type, listener, opts);
                            },
                        });
                        Object.defineProperty(worker, "removeEventListener", {
                            configurable: true,
                            enumerable: true,
                            writable: true,
                            value: (type, listener, opts) => {
                                if (!listener)
                                    return;
                                if (type === "message") {
                                    return origRemove(type, listenerMap.get(listener) ?? listener, opts);
                                }
                                return origRemove(type, listener, opts);
                            },
                        });
                        let onMessageHandler = null;
                        let wrappedOnMessage = null;
                        Object.defineProperty(worker, "onmessage", {
                            configurable: true,
                            enumerable: true,
                            get: () => onMessageHandler,
                            set: (fn) => {
                                if (wrappedOnMessage) {
                                    origRemove("message", wrappedOnMessage);
                                    wrappedOnMessage = null;
                                }
                                onMessageHandler = typeof fn === "function" ? fn : null;
                                if (onMessageHandler) {
                                    wrappedOnMessage = makeWrappedListener(onMessageHandler);
                                    origAdd("message", wrappedOnMessage);
                                }
                            },
                        });
                    }
                    catch {
                        // Ignore if worker instance cannot be augmented.
                    }
                }
                return worker;
            },
        });
        try {
            Object.defineProperty(globalThis, "Worker", {
                value: WrappedWorker,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
    }
    // --- Universal Popunder Guard on window.open ---
    const AUTH_PAYMENT_DOMAINS = [
        "google.com",
        "accounts.youtube.com",
        "apple.com",
        "microsoft.com",
        "microsoftonline.com",
        "live.com",
        "github.com",
        "auth0.com",
        "okta.com",
        "clerk.com",
        "paypal.com",
        "stripe.com",
        "razorpay.com",
        "paytm.com",
        "paytm.in",
        "cashfree.com",
        "phonepe.com",
        "billdesk.com",
        "ccavenue.com",
        "adyen.com",
        "braintreegateway.com",
        "squareup.com",
        "square.com",
    ];
    const POPUNDER_AD_DOMAINS = [
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "adsterra.com",
        "exoclick.com",
        "juicyads.com",
        "trafficjunky.com",
        "onclickalgo.com",
        "doubleclick.net",
        "googlesyndication.com",
        "taboola.com",
        "outbrain.com",
        "adnxs.com",
        "mgid.com",
        "revcontent.com",
        "hilltopads.net",
        "clickadu.com",
        "pushground.com",
        "monetag.com",
    ];
    function matchesDomainList(host, list) {
        for (let i = 0; i < list.length; i++) {
            const d = list[i];
            if (d && hostMatches(host, d))
                return true;
        }
        return false;
    }
    function hasPopunderFeatures(features) {
        if (!features)
            return false;
        const lower = features.toLowerCase();
        const w = /(?:^|[,\s])width\s*=\s*(\d+)/.exec(lower);
        const h = /(?:^|[,\s])height\s*=\s*(\d+)/.exec(lower);
        if (w?.[1] && Number(w[1]) < 100)
            return true;
        if (h?.[1] && Number(h[1]) < 100)
            return true;
        const left = /(?:^|[,\s])left\s*=\s*(\d+)/.exec(lower);
        const top = /(?:^|[,\s])top\s*=\s*(\d+)/.exec(lower);
        if (left?.[1] && Number(left[1]) > 3500)
            return true;
        if (top?.[1] && Number(top[1]) > 3500)
            return true;
        return false;
    }
    const origWindowOpen = globalThis.open;
    if (typeof origWindowOpen === "function") {
        const wrappedOpen = cloakProxy(origWindowOpen, {
            apply(targetFn, thisArg, args) {
                const [url, target, features] = args;
                try {
                    const raw = url !== undefined ? String(url) : "";
                    if (raw.startsWith("chrome-extension://") ||
                        raw.startsWith("edge-extension://") ||
                        raw.startsWith("moz-extension://")) {
                        return Reflect.apply(targetFn, thisArg ?? globalThis, args);
                    }
                    const active = Boolean(navigator.userActivation?.isActive);
                    if (!raw || raw === "about:blank") {
                        if (!active || hasPopunderFeatures(features))
                            return null;
                        return Reflect.apply(targetFn, thisArg ?? globalThis, args);
                    }
                    const parsed = new URL(raw, globalThis.location.href);
                    const destHost = parsed.hostname.toLowerCase();
                    if (matchesDomainList(destHost, AUTH_PAYMENT_DOMAINS)) {
                        return Reflect.apply(targetFn, thisArg ?? globalThis, args);
                    }
                    if (matchesDomainList(destHost, POPUNDER_AD_DOMAINS)) {
                        return null;
                    }
                    const sameSite = destHost === HOST ||
                        destHost.endsWith("." + HOST) ||
                        HOST.endsWith("." + destHost) ||
                        (HOST.split(".").length >= 2 &&
                            destHost.split(".").slice(-2).join(".") ===
                                HOST.split(".").slice(-2).join("."));
                    if (!sameSite && (!active || hasPopunderFeatures(features))) {
                        return null;
                    }
                }
                catch {
                    // Fall through to native open on unparseable/benign edge cases.
                }
                return Reflect.apply(targetFn, thisArg ?? globalThis, args);
            },
        });
        try {
            Object.defineProperty(globalThis, "open", {
                value: wrappedOpen,
                configurable: true,
                writable: true,
                enumerable: true,
            });
        }
        catch {
            // Ignore.
        }
    }
    // --- Platform Runtime Video Fallback Controllers (DOM skip buttons owned by ISOLATED content.ts) ---
    // YouTube player ad-showing fallback + enforcement dismissal.
    if (isYouTube) {
        const savedVideoStates = new WeakMap();
        const observedPlayers = new WeakSet();
        let lastEnforcementSweep = 0;
        function restoreVideoState(video) {
            const saved = savedVideoStates.get(video);
            if (!saved)
                return;
            savedVideoStates.delete(video);
            try {
                video.muted = saved.muted;
                video.playbackRate = saved.playbackRate;
            }
            catch {
                // Ignore read-only media state edge cases.
            }
        }
        function handleYouTubePlayer(player) {
            const video = player.querySelector("video");
            if (!(video instanceof HTMLVideoElement))
                return;
            const inAd = player.classList.contains("ad-showing") ||
                player.classList.contains("ad-interrupting");
            if (!inAd) {
                restoreVideoState(video);
                return;
            }
            // Only fast-forward/seek short loaded ad videos so SSAI main videos and ABR stay intact.
            if (!video.srcObject &&
                Number.isFinite(video.duration) &&
                video.duration > 0 &&
                video.duration <= 240) {
                let saved = savedVideoStates.get(video);
                if (!saved) {
                    saved = {
                        muted: video.muted,
                        playbackRate: video.playbackRate > 0 && video.playbackRate < 4
                            ? video.playbackRate
                            : 1,
                        seekedKey: "",
                    };
                    savedVideoStates.set(video, saved);
                }
                try {
                    if (!video.muted)
                        video.muted = true;
                    if (video.playbackRate !== 4)
                        video.playbackRate = 4;
                    const key = `${video.currentSrc}|${video.duration.toFixed(2)}`;
                    if (saved.seekedKey !== key &&
                        video.readyState >= 2 &&
                        video.duration > 0.5 &&
                        video.seekable.length > 0 &&
                        video.currentTime < video.duration - 0.3) {
                        const seekEnd = video.seekable.end(video.seekable.length - 1);
                        if (seekEnd >= video.duration - 0.5 && video.duration - 0.1 > video.currentTime + 0.15) {
                            saved.seekedKey = key;
                            video.currentTime = video.duration - 0.1;
                        }
                    }
                }
                catch {
                    // Ignore playbackRate/seek restrictions.
                }
            }
        }
        function watchPlayer(player) {
            if (observedPlayers.has(player))
                return;
            observedPlayers.add(player);
            const mo = new MutationObserver(() => {
                handleYouTubePlayer(player);
            });
            mo.observe(player, { attributes: true, attributeFilter: ["class"] });
        }
        function dismissYouTubeEnforcement() {
            const now = Date.now();
            if (now - lastEnforcementSweep < 250)
                return;
            lastEnforcementSweep = now;
            const enforcement = document.querySelector("ytd-enforcement-message-view-model");
            if (!enforcement)
                return;
            const dialog = enforcement.closest("tp-yt-paper-dialog");
            if (dialog)
                dialog.remove();
            else
                enforcement.remove();
            const backdrop = document.querySelector("tp-yt-iron-overlay-backdrop");
            if (backdrop)
                backdrop.remove();
            const video = document.querySelector("#movie_player video");
            if (video instanceof HTMLVideoElement && video.paused) {
                void video.play().catch(() => { });
            }
        }
        const onYouTubeVideoEvent = (ev) => {
            if (!(ev.target instanceof HTMLVideoElement))
                return;
            const player = ev.target.closest("#movie_player");
            if (!player)
                return;
            watchPlayer(player);
            handleYouTubePlayer(player);
            if (!document.hidden)
                dismissYouTubeEnforcement();
        };
        document.addEventListener("timeupdate", onYouTubeVideoEvent, true);
        document.addEventListener("loadeddata", onYouTubeVideoEvent, true);
        document.addEventListener("playing", onYouTubeVideoEvent, true);
        document.addEventListener("visibilitychange", () => {
            if (document.hidden)
                return;
            const player = document.querySelector("#movie_player");
            if (player)
                handleYouTubePlayer(player);
        });
        let enfRaf = 0;
        const scheduleEnforcementCheck = () => {
            if (document.hidden || enfRaf)
                return;
            enfRaf = requestAnimationFrame(() => {
                enfRaf = 0;
                dismissYouTubeEnforcement();
                const player = document.querySelector("#movie_player");
                if (player) {
                    watchPlayer(player);
                    handleYouTubePlayer(player);
                }
            });
        };
        const attachPopupObserver = () => {
            const popupRoot = document.querySelector("ytd-popup-container") ?? document.body;
            if (!popupRoot)
                return;
            const mo = new MutationObserver(scheduleEnforcementCheck);
            mo.observe(popupRoot, { childList: true, subtree: false });
            scheduleEnforcementCheck();
        };
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", attachPopupObserver, {
                once: true,
            });
        }
        else {
            attachPopupObserver();
        }
        globalThis.addEventListener("yt-navigate-finish", scheduleEnforcementCheck);
    }
    else if (isPrimeVideo ||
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
        isTubi ||
        isPluto ||
        isAppleTv) {
        const ottSavedState = new WeakMap();
        const ottAdOverlaySelector = isNetflix
            ? '[data-uia="ads-info-container"],[data-uia="ad-countdown"],[data-uia="ads-timer"],[data-uia="ads-label"],.watch-video--ads'
            : isHotstar
                ? '[data-testid="ad-media"],[data-testid="ad-overlay"],[data-testid*="ad-countdown" i],[data-testid*="ad-badge" i],[class*="shifu-ad" i],.shifu-ad-container,.ad-countdown,[aria-label*="Advertisement" i]'
                : isPrimeVideo
                    ? '.atvwebplayersdk-ad-timer-remaining-time,.atvwebplayersdk-ad-countdown-timer,[data-testid="ad-countdown"]'
                    : isJioCinema
                        ? '.jio-ad-overlay,[data-testid*="ad-countdown" i]'
                        : isPeacock
                            ? '[data-testid="ad-countdown"]'
                            : '[data-testid="ad-countdown"],.ad-countdown,[data-testid="ad-overlay"]';
        function isVisibleAdOverlay(el) {
            if (!(el instanceof HTMLElement))
                return false;
            if (typeof el.checkVisibility === "function" &&
                !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
                return false;
            }
            const box = el.getBoundingClientRect();
            return box.width >= 2 && box.height >= 2;
        }
        function hasVisibleAdOverlay() {
            const nodes = document.querySelectorAll(ottAdOverlaySelector);
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                if (node && isVisibleAdOverlay(node))
                    return true;
            }
            return false;
        }
        function restoreOttVideo(video) {
            const saved = ottSavedState.get(video);
            if (!saved)
                return;
            ottSavedState.delete(video);
            try {
                video.muted = saved.muted;
                video.playbackRate = saved.playbackRate;
            }
            catch {
                // Ignore read-only playback state.
            }
        }
        function accelerateOttVideo(video, standaloneAd) {
            const isFiniteShortAd = !video.srcObject &&
                Number.isFinite(video.duration) &&
                video.duration > 0.25 &&
                video.duration <= 300;
            if (!standaloneAd && !isFiniteShortAd)
                return;
            if (!ottSavedState.has(video)) {
                ottSavedState.set(video, {
                    muted: video.muted,
                    playbackRate: video.playbackRate > 0 && video.playbackRate < 4
                        ? video.playbackRate
                        : 1,
                });
            }
            try {
                if (!video.muted)
                    video.muted = true;
                // Only seek/speed-up standalone ad <video> elements so live/MSE DVR players never stall.
                if (standaloneAd &&
                    isFiniteShortAd &&
                    video.readyState >= 2 &&
                    video.seekable.length > 0 &&
                    video.currentTime < video.duration - 0.3) {
                    const seekEnd = video.seekable.end(video.seekable.length - 1);
                    if (seekEnd >= video.duration - 0.5 && video.duration - 0.1 > video.currentTime + 0.15) {
                        video.currentTime = video.duration - 0.1;
                    }
                }
                if (standaloneAd && !isAppleTv && !video.srcObject && isFiniteShortAd) {
                    try {
                        if (video.playbackRate < 8)
                            video.playbackRate = 8;
                    }
                    catch {
                        try {
                            if (video.playbackRate < 4)
                                video.playbackRate = 4;
                        }
                        catch {
                            // Ignore clamped playbackRate.
                        }
                    }
                }
            }
            catch {
                // Ignore player media restrictions.
            }
        }
        let lastOverlaySweep = 0;
        function sweepOttVideo(video, fromTimeUpdate = false) {
            const standaloneAd = Boolean(video.closest(ottAdOverlaySelector)) ||
                isAdCreativeSegmentUrl(video.currentSrc || video.src || "");
            if (!standaloneAd && document.hidden)
                return;
            if (fromTimeUpdate && !standaloneAd && !ottSavedState.has(video)) {
                const now = Date.now();
                if (now - lastOverlaySweep < 500)
                    return;
                lastOverlaySweep = now;
            }
            const adUiActive = standaloneAd || hasVisibleAdOverlay();
            if (adUiActive) {
                accelerateOttVideo(video, standaloneAd);
            }
            else if (ottSavedState.has(video)) {
                restoreOttVideo(video);
            }
        }
        const onOttVideoEvent = (ev) => {
            if (!(ev.target instanceof HTMLVideoElement))
                return;
            sweepOttVideo(ev.target, ev.type === "timeupdate");
        };
        document.addEventListener("timeupdate", onOttVideoEvent, true);
        document.addEventListener("loadeddata", onOttVideoEvent, true);
        document.addEventListener("playing", onOttVideoEvent, true);
        // Throttled observer restores rate/mute immediately when ad UI clears without rAF thrashing.
        let ottTimer;
        const attachOttObserver = () => {
            if (!document.body)
                return;
            const mo = new MutationObserver(() => {
                if (document.hidden || ottTimer !== undefined)
                    return;
                ottTimer = setTimeout(() => {
                    ottTimer = undefined;
                    const videos = document.querySelectorAll("video");
                    for (let i = 0; i < videos.length; i++) {
                        const v = videos[i];
                        if (v instanceof HTMLVideoElement)
                            sweepOttVideo(v);
                    }
                }, 200);
            });
            mo.observe(document.body, { childList: true, subtree: true });
        };
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", attachOttObserver, { once: true });
        }
        else {
            attachOttObserver();
        }
        document.addEventListener("visibilitychange", () => {
            if (document.hidden)
                return;
            const videos = document.querySelectorAll("video");
            for (let i = 0; i < videos.length; i++) {
                const v = videos[i];
                if (v instanceof HTMLVideoElement)
                    sweepOttVideo(v);
            }
        });
    }
})();
