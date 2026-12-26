"use strict";
// Classic isolated-world script. Native USER-origin CSS handles cosmetic hiding.
// Skip interaction is strictly scoped to verified ad-skip controls inside active
// watch players and locked out during SPA navigation settle windows.
(() => {
    const STREAMING_HOSTS = [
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
    const currentHost = (globalThis.location?.hostname ?? "").toLowerCase();
    if (!currentHost ||
        !STREAMING_HOSTS.some((h) => currentHost === h || currentHost.endsWith("." + h))) {
        return;
    }
    const isolated = globalThis;
    if (isolated.adblockerDocument === document)
        return;
    isolated.adblockerDocument = document;
    let appliedCss = [];
    let generation = 0;
    const suspended = new Set();
    let selectors = [];
    let joinedActiveSelectors = "";
    let checks = 0;
    let verifiedVisibleVideo = false;
    let timer;
    let lastNavigationAt = performance.now();
    const mediaEvents = ["loadedmetadata", "playing", "error", "resize"];
    const protectedQuery = [
        '[id^="sponsorblock"]',
        ".sponsorSkipNotice",
        "#previewbar",
        '[class*="ytp-sb-"]',
        '[class*="efyt"]',
        "#enhancer-for-youtube",
        "#ryd-bar",
        "ytd-sentiment-bar-renderer",
        '[class*="lln-"]',
        '[id*="lln-"]',
        ".lr-subtitle",
        '[id*="teleparty"]',
        ".tp-chat",
        "bitwarden-notification",
        "[data-bwautofill]",
        "com-1password-button",
        "onepassword-extension",
        'iframe[src^="chrome-extension://"]',
        'iframe[src^="edge-extension://"]',
        ".ytp-chrome-bottom",
        ".ytp-settings-menu",
        ".ytp-caption-window-container",
        ".vjs-control-bar",
        ".vjs-text-track-display",
        '[data-a-target="player-settings-button"]',
    ].join(",");
    const protectedMetaQuery = '.darkreader,meta[name="darkreader"]';
    let observing = false;
    let skipEnabled = false;
    let skipObserver;
    let skipTimer;
    let skipDomListener;
    let offeredButton;
    let lastOttSkipPoll = 0;
    // Strict ad-skip selectors ONLY (removed broad .skip-button / generic skip-ad wildcards
    // that accidentally clicked Next Episode / Up Next / Skip Intro controls during SPA swaps).
    const youtubeSkipSelectors = "button.ytp-skip-ad-button,button.ytp-ad-skip-button-modern,button.ytp-ad-skip-button";
    const ottSkipSelectors = [
        ".atvwebplayersdk-skipad-button",
        '[data-testid="skip-ad-button"]',
        'button[aria-label="Skip Ad" i]',
        'button[aria-label="Skip Ads" i]',
    ].join(",");
    function markNavigation() {
        lastNavigationAt = performance.now();
        offeredButton = undefined;
    }
    document.addEventListener("pointerdown", (ev) => {
        if (!ev.isTrusted)
            return;
        const target = ev.target;
        if (target instanceof Element && target.closest("a[href]")) {
            markNavigation();
        }
    }, true);
    window.addEventListener("popstate", markNavigation);
    document.addEventListener("yt-navigate-start", markNavigation);
    document.addEventListener("yt-navigate-finish", markNavigation);
    function isClickableAdSkip(button) {
        if (performance.now() - lastNavigationAt < 900)
            return false;
        if (button.matches(':disabled,[inert],[aria-hidden="true"],[aria-disabled="true"]') ||
            button.closest('[inert],[aria-hidden="true"],[aria-disabled="true"]')) {
            return false;
        }
        const label = (button.getAttribute("aria-label") ||
            button.textContent ||
            "").toLowerCase();
        // Never click Next Video / Skip Intro / Skip Recap buttons.
        if (/next|episode|intro|recap|credit|preview/.test(label))
            return false;
        if (typeof button.checkVisibility === "function" &&
            !button.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
            })) {
            return false;
        }
        const box = button.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0)
            return false;
        const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return button.contains(center);
    }
    function tryClickSkip(scope, query) {
        const buttons = scope.querySelectorAll(query);
        const available = Array.from(buttons).find(isClickableAdSkip);
        if (!available || offeredButton === available) {
            offeredButton = available;
            return;
        }
        offeredButton = available;
        available.click();
    }
    function getActiveYouTubePlayer() {
        return (document.querySelector("ytd-watch-flexy #movie_player") ||
            document.querySelector("ytd-shorts #shorts-player") ||
            document.getElementById("movie_player"));
    }
    function sweepSkipButtons() {
        if (document.hidden || !skipEnabled)
            return;
        if (performance.now() - lastNavigationAt < 900)
            return;
        const player = getActiveYouTubePlayer();
        if (player) {
            if (!player.classList.contains("ad-showing") &&
                !player.classList.contains("ad-interrupting")) {
                offeredButton = undefined;
                return;
            }
            tryClickSkip(player, youtubeSkipSelectors);
        }
        else if (document.querySelector("video")) {
            const now = Date.now();
            if (now - lastOttSkipPoll < 600)
                return;
            lastOttSkipPoll = now;
            tryClickSkip(document, ottSkipSelectors);
        }
    }
    function onVideoProgress(event) {
        if (!event.isTrusted ||
            document.hidden ||
            !(event.target instanceof HTMLVideoElement)) {
            return;
        }
        const primary = getActiveYouTubePlayer();
        if (primary) {
            if (!primary.contains(event.target))
                return;
            if (!primary.classList.contains("ad-showing") &&
                !primary.classList.contains("ad-interrupting")) {
                offeredButton = undefined;
                return;
            }
            tryClickSkip(primary, youtubeSkipSelectors);
            return;
        }
        const now = Date.now();
        if (now - lastOttSkipPoll < 600)
            return;
        lastOttSkipPoll = now;
        tryClickSkip(document, ottSkipSelectors);
    }
    function attachSkipObserver() {
        if (!skipEnabled || skipObserver || !document.body)
            return;
        skipObserver = new MutationObserver(() => {
            if (document.hidden || !skipEnabled || skipTimer !== undefined)
                return;
            const delay = getActiveYouTubePlayer() ? 250 : 600;
            skipTimer = setTimeout(() => {
                skipTimer = undefined;
                sweepSkipButtons();
            }, delay);
        });
        skipObserver.observe(document.body, { childList: true, subtree: true });
    }
    function enableSkip(enabled) {
        if (skipEnabled === enabled)
            return;
        skipEnabled = enabled;
        if (enabled) {
            document.addEventListener("timeupdate", onVideoProgress, true);
            if (document.body) {
                attachSkipObserver();
            }
            else {
                skipDomListener = () => {
                    skipDomListener = undefined;
                    attachSkipObserver();
                };
                document.addEventListener("DOMContentLoaded", skipDomListener, {
                    once: true,
                });
            }
        }
        else {
            document.removeEventListener("timeupdate", onVideoProgress, true);
            if (skipDomListener) {
                document.removeEventListener("DOMContentLoaded", skipDomListener);
                skipDomListener = undefined;
            }
            clearTimeout(skipTimer);
            skipTimer = undefined;
            skipObserver?.disconnect();
            skipObserver = undefined;
            offeredButton = undefined;
            lastOttSkipPoll = 0;
        }
    }
    function rebuildJoinedSelectors() {
        const active = [];
        for (let i = 0; i < selectors.length; i++) {
            const s = selectors[i];
            if (s && !suspended.has(s))
                active.push(s);
        }
        joinedActiveSelectors = active.join(",");
    }
    function anyElementMatchesActive(elements) {
        if (!joinedActiveSelectors)
            return true;
        try {
            for (let i = 0; i < elements.length; i++) {
                if (elements[i]?.closest(joinedActiveSelectors))
                    return true;
            }
            return false;
        }
        catch {
            return true;
        }
    }
    function anyElementMatchesMeta(elements) {
        if (!joinedActiveSelectors)
            return true;
        try {
            for (let i = 0; i < elements.length; i++) {
                if (elements[i]?.matches(joinedActiveSelectors))
                    return true;
            }
            return false;
        }
        catch {
            return true;
        }
    }
    async function clearAppliedCss() {
        if (!appliedCss.length || !chrome.runtime?.id)
            return;
        const prev = appliedCss;
        appliedCss = [];
        try {
            await chrome.runtime.sendMessage({
                type: "frameCss",
                prevCss: prev,
                selectors: [],
            });
        }
        catch {
            // Ignore invalidated context.
        }
    }
    function suspendProtectedSelectors() {
        if (!selectors.length)
            return false;
        const uiProtected = Array.from(document.querySelectorAll(protectedQuery));
        const metaProtected = Array.from(document.querySelectorAll(protectedMetaQuery));
        if (!uiProtected.length && !metaProtected.length)
            return false;
        const mayHitUi = uiProtected.length > 0 && anyElementMatchesActive(uiProtected);
        const mayHitMeta = metaProtected.length > 0 && anyElementMatchesMeta(metaProtected);
        if (!mayHitUi && !mayHitMeta)
            return false;
        const before = suspended.size;
        for (const selector of selectors) {
            if (suspended.has(selector))
                continue;
            try {
                if ((mayHitUi && uiProtected.some((el) => !!el.closest(selector))) ||
                    (mayHitMeta && metaProtected.some((el) => el.matches(selector)))) {
                    suspended.add(selector);
                }
            }
            catch {
                // Ignore invalid selector.
            }
        }
        if (suspended.size > before) {
            rebuildJoinedSelectors();
            return true;
        }
        return false;
    }
    async function updateCss(expectedGen) {
        if (!chrome.runtime?.id)
            return;
        const enabled = selectors.filter((selector) => !suspended.has(selector));
        const prev = appliedCss;
        if (!prev.length && !enabled.length)
            return;
        try {
            const reply = await chrome.runtime.sendMessage({
                type: "frameCss",
                prevCss: prev,
                selectors: enabled,
            });
            if (expectedGen !== generation)
                return;
            if (reply?.ok && Array.isArray(reply.value?.appliedCss)) {
                appliedCss = reply.value.appliedCss;
            }
        }
        catch {
            // Ignore transient messaging error.
        }
    }
    const adVideoContainerQuery = 'ytd-ad-slot-renderer,#masthead-ad,#player-ads,ins.adsbygoogle,[id^="div-gpt-ad"],[id^="google_ads_iframe_"]';
    function isActiveVideo(video) {
        if (!video.isConnected || video.closest(adVideoContainerQuery))
            return false;
        return (video.controls ||
            !!video.closest("#movie_player") ||
            video.readyState >= 1 ||
            Boolean(video.currentSrc) ||
            (!video.muted && video.currentTime > 0));
    }
    function isHidden(video) {
        if (video.closest("[data-gfmba-veil]"))
            return false;
        const rect = video.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2)
            return true;
        const style = getComputedStyle(video);
        if (style.display === "none" ||
            style.visibility === "hidden" ||
            style.opacity === "0") {
            return true;
        }
        return (typeof video.checkVisibility === "function" &&
            !video.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
            }));
    }
    function check() {
        if (document.hidden || !observing)
            return;
        if (!selectors.length && !appliedCss.length)
            return;
        const id = generation;
        let changed = suspendProtectedSelectors();
        if (appliedCss.length) {
            const videos = Array.from(document.querySelectorAll("video")).filter(isActiveVideo);
            if (videos.length) {
                const hiddenVideos = videos.filter(isHidden);
                if (hiddenVideos.length) {
                    verifiedVisibleVideo = false;
                    if (anyElementMatchesActive(hiddenVideos)) {
                        for (const selector of selectors) {
                            if (suspended.has(selector))
                                continue;
                            try {
                                if (hiddenVideos.some((video) => !!video.closest(selector))) {
                                    suspended.add(selector);
                                    changed = true;
                                }
                            }
                            catch {
                                // Ignore invalid selector.
                            }
                        }
                        if (changed)
                            rebuildJoinedSelectors();
                    }
                }
                else {
                    verifiedVisibleVideo = true;
                }
            }
        }
        if (changed) {
            verifiedVisibleVideo = false;
            void updateCss(id);
        }
    }
    function schedule() {
        if (timer === undefined && checks < 24) {
            checks++;
            timer = setTimeout(() => {
                timer = undefined;
                check();
            }, 350);
        }
    }
    function health(event) {
        if (!event.isTrusted || !(event.target instanceof HTMLVideoElement))
            return;
        if (event.type === "playing" && verifiedVisibleVideo)
            return;
        if (event.type === "loadedmetadata" ||
            event.type === "playing" ||
            event.type === "resize") {
            checks = Math.min(checks, 23);
        }
        schedule();
    }
    function onNavigateOrResize() {
        if (!observing)
            return;
        verifiedVisibleVideo = false;
        checks = Math.min(checks, 23);
        schedule();
    }
    function observe(enabled) {
        if (observing === enabled)
            return;
        observing = enabled;
        for (const event of mediaEvents) {
            if (enabled)
                document.addEventListener(event, health, true);
            else
                document.removeEventListener(event, health, true);
        }
        if (enabled) {
            document.addEventListener("yt-navigate-finish", onNavigateOrResize);
            window.addEventListener("popstate", onNavigateOrResize);
            window.addEventListener("resize", onNavigateOrResize);
        }
        else {
            document.removeEventListener("yt-navigate-finish", onNavigateOrResize);
            window.removeEventListener("popstate", onNavigateOrResize);
            window.removeEventListener("resize", onNavigateOrResize);
            clearTimeout(timer);
            timer = undefined;
        }
    }
    async function sync() {
        if (!chrome.runtime?.id)
            return;
        const id = ++generation;
        const prevCss = appliedCss;
        appliedCss = [];
        try {
            const reply = await chrome.runtime.sendMessage({
                type: "frame",
                prevCss,
            });
            if (id !== generation)
                return;
            selectors = [];
            joinedActiveSelectors = "";
            suspended.clear();
            checks = 0;
            verifiedVisibleVideo = false;
            const active = reply?.ok === true && Array.isArray(reply.value?.selectors);
            if (active && reply.value.mainActive === true) {
                isolated.adblockerMainDocument = document;
            }
            observe(active);
            enableSkip(active && reply.value.skipOfferedAds === true);
            if (!active || !reply.value.selectors.length) {
                if (prevCss.length)
                    void clearAppliedCss();
                return;
            }
            selectors = reply.value.selectors;
            rebuildJoinedSelectors();
            appliedCss = Array.isArray(reply.value.appliedCss)
                ? reply.value.appliedCss
                : [];
            if (suspendProtectedSelectors()) {
                void updateCss(id);
            }
            if (document.querySelector("video")) {
                schedule();
            }
            else if (document.readyState === "loading") {
                document.addEventListener("DOMContentLoaded", () => {
                    if (id === generation)
                        check();
                }, { once: true });
            }
        }
        catch {
            if (id === generation) {
                void clearAppliedCss();
                observe(false);
                enableSkip(false);
            }
        }
    }
    chrome.runtime.onMessage.addListener((message, sender) => {
        if (sender.id !== chrome.runtime.id)
            return;
        if (message?.type === "refresh")
            void sync();
    });
    window.addEventListener("pageshow", (e) => {
        if (e.persisted)
            void sync();
    });
    void sync();
})();
