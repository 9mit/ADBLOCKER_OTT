"use strict";
// Classic isolated-world script. Native CSS handles subsequent DOM and SPA changes.
(() => {
    const isolated = globalThis;
    if (isolated.adblockerDocument === document)
        return;
    isolated.adblockerDocument = document;
    let sheet, generation = 0;
    const suspended = new Set();
    let selectors = [];
    let checks = 0;
    let timer;
    const mediaEvents = [
        "loadedmetadata",
        "playing",
        "waiting",
        "stalled",
        "error",
        "resize",
    ];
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
    const youtubeSkipSelectors = "button.ytp-skip-ad-button,button.ytp-ad-skip-button-modern,button.ytp-ad-skip-button,.ytp-ad-skip-button-container button";
    const ottSkipSelectors = [
        youtubeSkipSelectors,
        ".atvwebplayersdk-skipad-button",
        'button[class*="skip-ad" i]',
        'button[class*="skipAd" i]',
        '[data-testid="skip-ad-button"]',
        '[data-testid="skip-ad"]',
        'button[aria-label*="Skip Ad" i]',
        '[role="button"][aria-label*="Skip Ad" i]',
        ...(location.hostname === "tv.apple.com"
            ? [".skip-button", '[data-testid="skip-button"]']
            : []),
    ].join(",");
    function isClickable(button) {
        if (button.matches(':disabled,[inert],[aria-hidden="true"],[aria-disabled="true"]') ||
            button.closest('[inert],[aria-hidden="true"],[aria-disabled="true"]'))
            return false;
        if (!button.checkVisibility({
            opacityProperty: true,
            visibilityProperty: true,
        }))
            return false;
        const box = button.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0)
            return false;
        const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return button.contains(center);
    }
    function tryClickSkip(scope, query) {
        const buttons = scope.querySelectorAll(query);
        const available = Array.from(buttons).find(isClickable);
        if (!available || offeredButton === available) {
            offeredButton = available;
            return;
        }
        offeredButton = available;
        available.click();
    }
    function sweepSkipButtons() {
        if (document.hidden || !skipEnabled)
            return;
        const player = document.querySelector("#movie_player");
        if (player) {
            if (!player.classList.contains("ad-showing") &&
                !player.classList.contains("ad-interrupting")) {
                offeredButton = undefined;
                return;
            }
            tryClickSkip(player, youtubeSkipSelectors);
        }
        else if (document.querySelector("video")) {
            tryClickSkip(document, ottSkipSelectors);
        }
    }
    function onVideoProgress(event) {
        if (!event.isTrusted ||
            document.hidden ||
            !(event.target instanceof HTMLVideoElement))
            return;
        const player = event.target.closest("#movie_player");
        if (player &&
            !player.classList.contains("ad-showing") &&
            !player.classList.contains("ad-interrupting")) {
            offeredButton = undefined;
            return;
        }
        tryClickSkip(player ?? document, player ? youtubeSkipSelectors : ottSkipSelectors);
    }
    function attachSkipObserver() {
        if (!skipEnabled || skipObserver || !document.body)
            return;
        skipObserver = new MutationObserver(() => {
            if (document.hidden || !skipEnabled || skipTimer !== undefined)
                return;
            skipTimer = setTimeout(() => {
                skipTimer = undefined;
                sweepSkipButtons();
            }, 150);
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
        }
    }
    function detach() {
        if (sheet)
            document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    }
    function suspendProtectedSelectors() {
        const uiProtected = Array.from(document.querySelectorAll(protectedQuery));
        const metaProtected = Array.from(document.querySelectorAll(protectedMetaQuery));
        if (!uiProtected.length && !metaProtected.length)
            return;
        for (const selector of selectors) {
            if (suspended.has(selector))
                continue;
            try {
                if (uiProtected.some((el) => !!el.closest(selector)) ||
                    metaProtected.some((el) => el.matches(selector))) {
                    suspended.add(selector);
                }
            }
            catch {
                // Ignore invalid selector.
            }
        }
    }
    function applySheet() {
        suspendProtectedSelectors();
        const enabled = selectors.filter((selector) => !suspended.has(selector));
        if (!enabled.length) {
            sheet = undefined;
            return;
        }
        const nextSheet = new CSSStyleSheet();
        const valid = enabled.filter((s) => {
            try {
                return typeof CSS !== "undefined" && typeof CSS.supports === "function"
                    ? CSS.supports(`selector(${s})`)
                    : true;
            }
            catch {
                return false;
            }
        });
        if (valid.length) {
            try {
                nextSheet.replaceSync(valid.join(",\n") + "{display:none!important}");
            }
            catch {
                for (const s of valid) {
                    try {
                        nextSheet.insertRule(`${s}{display:none!important}`);
                    }
                    catch {
                        // Skip invalid selector without poisoning remaining rules.
                    }
                }
            }
        }
        if (!nextSheet.cssRules.length) {
            sheet = undefined;
            return;
        }
        sheet = nextSheet;
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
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
        const rect = video.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2)
            return true;
        const style = getComputedStyle(video);
        if (style.display === "none" ||
            style.visibility === "hidden" ||
            style.opacity === "0")
            return true;
        return (typeof video.checkVisibility === "function" &&
            !video.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
            }));
    }
    function check() {
        if (document.hidden || !observing)
            return;
        const prevSuspendedCount = suspended.size;
        suspendProtectedSelectors();
        if (suspended.size > prevSuspendedCount && sheet) {
            detach();
            applySheet();
        }
        const videos = Array.from(document.querySelectorAll("video")).filter(isActiveVideo);
        if (!videos.length)
            return;
        const hiddenVideos = videos.filter(isHidden);
        if (!hiddenVideos.length)
            return;
        if (!sheet || !document.adoptedStyleSheets.includes(sheet))
            return;
        const previousSheet = sheet;
        detach();
        const restored = [];
        for (const video of hiddenVideos) {
            if (!isHidden(video))
                restored.push(video);
        }
        if (restored.length) {
            for (const selector of selectors) {
                if (suspended.has(selector))
                    continue;
                try {
                    if (restored.some((video) => !!video.closest(selector) ||
                        Array.from(document.querySelectorAll(selector)).some((el) => el.contains(video)))) {
                        suspended.add(selector);
                    }
                }
                catch {
                    // Ignore invalid selector.
                }
            }
            applySheet();
        }
        else {
            document.adoptedStyleSheets = [
                ...document.adoptedStyleSheets,
                previousSheet,
            ];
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
        if (event.type === "loadedmetadata" ||
            event.type === "playing" ||
            event.type === "resize")
            checks = Math.min(checks, 23);
        schedule();
    }
    function onNavigateOrResize() {
        if (!observing)
            return;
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
        const id = ++generation;
        try {
            const reply = await chrome.runtime.sendMessage({ type: "frame" });
            if (id !== generation)
                return;
            detach();
            sheet = undefined;
            selectors = [];
            suspended.clear();
            checks = 0;
            const active = reply?.ok === true && Array.isArray(reply.value?.selectors);
            observe(active);
            enableSkip(active && reply.value.skipOfferedAds === true);
            if (!active || !reply.value.selectors.length)
                return;
            selectors = reply.value.selectors;
            applySheet();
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
                detach();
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
