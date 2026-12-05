(() => {
  "use strict";
  const g = (window.google = window.google || {});
  if (g.ima && g.ima.__stillframeStub) return;

  const noop = () => {};
  const VERSION = "3.600.0";

  class Emitter {
    constructor() {
      this._listeners = new Map();
    }
    addEventListener(type, fn, _useCapture, context) {
      if (typeof fn !== "function") return;
      let list = this._listeners.get(type);
      if (!list) {
        list = [];
        this._listeners.set(type, list);
      }
      if (!list.some((e) => e.fn === fn && e.context === context)) {
        list.push({ fn, context });
      }
    }
    removeEventListener(type, fn, _useCapture, context) {
      const list = this._listeners.get(type);
      if (!list) return;
      this._listeners.set(
        type,
        list.filter((e) => e.fn !== fn || (context !== undefined && e.context !== context)),
      );
    }
    _emit(type, evt) {
      const list = this._listeners.get(type);
      if (!list || !list.length) return;
      for (const { fn, context } of [...list]) {
        try {
          fn.call(context, evt);
        } catch {}
      }
    }
  }

  class ImaSdkSettings {
    constructor() {
      this._vpaidMode = 1;
      this._locale = "en";
      this._autoPlayAdBreaks = true;
      this._cookiesEnabled = true;
      this._ppid = "";
      this._sessionId = "";
      this._playerType = "";
      this._playerVersion = "";
      this._numRedirects = 4;
      this._disableCustomPlayback = false;
      this._featureFlags = {};
    }
    setVpaidMode(m) { this._vpaidMode = m; }
    getVpaidMode() { return this._vpaidMode; }
    setLocale(l) { this._locale = String(l || "en"); }
    getLocale() { return this._locale; }
    setAutoPlayAdBreaks(b) { this._autoPlayAdBreaks = Boolean(b); }
    getAutoPlayAdBreaks() { return this._autoPlayAdBreaks; }
    setCookiesEnabled(b) { this._cookiesEnabled = Boolean(b); }
    setDisableCustomPlaybackForIOS10Plus(b) { this._disableCustomPlayback = Boolean(b); }
    getDisableCustomPlaybackForIOS10Plus() { return this._disableCustomPlayback; }
    setDisableFlashAds() {}
    setFeatureFlags(f) { this._featureFlags = f || {}; }
    getFeatureFlags() { return this._featureFlags; }
    setNumRedirects(n) { this._numRedirects = Number(n) || 4; }
    getNumRedirects() { return this._numRedirects; }
    setPageCorrelator() {}
    setPlayerType(t) { this._playerType = String(t || ""); }
    getPlayerType() { return this._playerType; }
    setPlayerVersion(v) { this._playerVersion = String(v || ""); }
    getPlayerVersion() { return this._playerVersion; }
    setPpid(p) { this._ppid = String(p || ""); }
    getPpid() { return this._ppid; }
    setSessionId(s) { this._sessionId = String(s || ""); }
    getSessionId() { return this._sessionId; }
    setCompanionBackfill() {}
    getCompanionBackfill() { return ImaSdkSettings.CompanionBackfillMode.ALWAYS; }
  }
  ImaSdkSettings.CompanionBackfillMode = {
    ALWAYS: "always",
    ON_MASTER_PLAYER: "on_master_player",
  };
  ImaSdkSettings.VpaidMode = {
    DISABLED: 0,
    ENABLED: 1,
    INSECURE: 2,
  };

  const sharedSettings = new ImaSdkSettings();

  class AdPodInfo {
    getAdPosition() { return 1; }
    getIsBumper() { return false; }
    getMaxDuration() { return 0; }
    getPodIndex() { return 0; }
    getTimeOffset() { return 0; }
    getTotalAds() { return 0; }
  }

  class Ad {
    constructor() {
      this._podInfo = new AdPodInfo();
    }
    getAdId() { return ""; }
    getAdPodInfo() { return this._podInfo; }
    getAdSystem() { return ""; }
    getAdWrapperCreativeIds() { return []; }
    getAdWrapperIds() { return []; }
    getAdWrapperSystems() { return []; }
    getAdvertiserName() { return ""; }
    getApiFramework() { return null; }
    getCompanionAds() { return []; }
    getContentType() { return ""; }
    getCreativeAdId() { return ""; }
    getCreativeId() { return ""; }
    getDealId() { return ""; }
    getDescription() { return ""; }
    getDuration() { return 0; }
    getHeight() { return 0; }
    getMediaUrl() { return null; }
    getMinSuggestedDuration() { return 0; }
    getSkipTimeOffset() { return -1; }
    getSurveyUrl() { return null; }
    getTitle() { return ""; }
    getTraffickingParameters() { return ""; }
    getTraffickingParametersString() { return ""; }
    getUiElements() { return []; }
    getUniversalAdIdRegistry() { return "unknown"; }
    getUniversalAdIds() { return []; }
    getUniversalAdIdValue() { return "unknown"; }
    getVastMediaBitrate() { return 0; }
    getVastMediaHeight() { return 0; }
    getVastMediaWidth() { return 0; }
    getWidth() { return 0; }
    isLinear() { return true; }
    isSkippable() { return true; }
  }

  class AdError {
    constructor(type, code, vastCode, message, innerError) {
      this._type = type || AdError.Type.AD_LOAD;
      this._code = code || 0;
      this._vastCode = vastCode || 0;
      this._message = message || "";
      this._innerError = innerError || null;
    }
    getErrorCode() { return this._code; }
    getInnerError() { return this._innerError; }
    getMessage() { return this._message; }
    getType() { return this._type; }
    getVastErrorCode() { return this._vastCode; }
    toString() { return "AdError " + this._code + ": " + this._message; }
  }
  AdError.Type = {
    AD_LOAD: "adLoadError",
    AD_PLAY: "adPlayError",
  };
  AdError.ErrorCode = {
    VAST_MALFORMED_RESPONSE: 100,
    VAST_EMPTY_RESPONSE: 1009,
    UNKNOWN_ERROR: 900,
    FAILED_TO_REQUEST_ADS: 1005,
    ADS_REQUEST_NETWORK_ERROR: 1012,
  };

  class AdErrorEvent {
    constructor(error, userRequestContext) {
      this.type = AdErrorEvent.Type.AD_ERROR;
      this._error = error instanceof AdError ? error : new AdError();
      this._ctx = userRequestContext;
    }
    getError() { return this._error; }
    getUserRequestContext() { return this._ctx; }
  }
  AdErrorEvent.Type = {
    AD_ERROR: "adError",
  };

  class AdEvent {
    constructor(type, ad, data) {
      this.type = type;
      this._ad = ad || new Ad();
      this._data = data || {};
    }
    getAd() { return this._ad; }
    getAdData() { return this._data; }
  }
  AdEvent.Type = {
    AD_BREAK_READY: "adBreakReady",
    AD_BUFFERING: "adBuffering",
    AD_CAN_PLAY: "adCanPlay",
    AD_METADATA: "adMetadata",
    AD_PROGRESS: "adProgress",
    ALL_ADS_COMPLETED: "allAdsCompleted",
    CLICK: "click",
    COMPLETE: "complete",
    CONTENT_PAUSE_REQUESTED: "contentPauseRequested",
    CONTENT_RESUME_REQUESTED: "contentResumeRequested",
    DURATION_CHANGE: "durationChange",
    EXPANDED_CHANGED: "expandedChanged",
    FIRST_QUARTILE: "firstQuartile",
    IMPRESSION: "impression",
    INTERACTION: "interaction",
    LINEAR_CHANGED: "linearChanged",
    LOADED: "loaded",
    LOG: "log",
    MIDPOINT: "midpoint",
    PAUSED: "paused",
    RESUMED: "resumed",
    SKIPPABLE_STATE_CHANGED: "skippableStateChanged",
    SKIPPED: "skipped",
    STARTED: "started",
    THIRD_QUARTILE: "thirdQuartile",
    USER_CLOSE: "userClose",
    VIDEO_CLICKED: "videoClicked",
    VIDEO_ICON_CLICKED: "videoIconClicked",
    VOLUME_CHANGED: "volumeChanged",
    VOLUME_MUTED: "volumeMuted",
  };

  class AdsManager extends Emitter {
    constructor() {
      super();
      this._volume = 1;
      this._destroyed = false;
      this._started = false;
      this._ad = new Ad();
    }
    init(_w, _h, _viewMode, _video) {
      if (this._destroyed) return;
      if (!sharedSettings.getAutoPlayAdBreaks()) {
        queueMicrotask(() => {
          if (!this._destroyed) {
            this._emit(AdEvent.Type.AD_BREAK_READY, new AdEvent(AdEvent.Type.AD_BREAK_READY, this._ad));
          }
        });
      }
    }
    resize() {}
    setVolume(v) {
      const n = Number(v);
      if (Number.isFinite(n)) this._volume = Math.max(0, Math.min(1, n));
    }
    getVolume() { return this._volume; }
    start() {
      if (this._destroyed || this._started) return;
      this._started = true;
      queueMicrotask(() => {
        if (this._destroyed) return;
        this._emit(AdEvent.Type.LOADED, new AdEvent(AdEvent.Type.LOADED, this._ad));
        this._emit(
          AdEvent.Type.CONTENT_RESUME_REQUESTED,
          new AdEvent(AdEvent.Type.CONTENT_RESUME_REQUESTED, this._ad),
        );
        this._emit(
          AdEvent.Type.ALL_ADS_COMPLETED,
          new AdEvent(AdEvent.Type.ALL_ADS_COMPLETED, this._ad),
        );
      });
    }
    skip() {
      if (this._destroyed) return;
      this._emit(AdEvent.Type.SKIPPED, new AdEvent(AdEvent.Type.SKIPPED, this._ad));
      this._emit(
        AdEvent.Type.CONTENT_RESUME_REQUESTED,
        new AdEvent(AdEvent.Type.CONTENT_RESUME_REQUESTED, this._ad),
      );
      this._emit(
        AdEvent.Type.ALL_ADS_COMPLETED,
        new AdEvent(AdEvent.Type.ALL_ADS_COMPLETED, this._ad),
      );
    }
    stop() {
      if (this._destroyed) return;
      this._emit(
        AdEvent.Type.CONTENT_RESUME_REQUESTED,
        new AdEvent(AdEvent.Type.CONTENT_RESUME_REQUESTED, this._ad),
      );
      this._emit(
        AdEvent.Type.ALL_ADS_COMPLETED,
        new AdEvent(AdEvent.Type.ALL_ADS_COMPLETED, this._ad),
      );
    }
    pause() {}
    resume() {}
    collapse() {}
    discardAdBreak() {}
    focus() {}
    updateAdsRenderingSettings() {}
    getRemainingTime() { return 0; }
    getCuePoints() { return []; }
    getCurrentAd() { return this._ad; }
    getAdSkippableState() { return false; }
    isCustomClickTrackingUsed() { return false; }
    isCustomPlaybackUsed() { return false; }
    configureAdsManager() {}
    destroy() {
      this._destroyed = true;
      this._listeners.clear();
    }
  }

  class AdsManagerLoadedEvent {
    constructor(adsManager, userRequestContext) {
      this.type = AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED;
      this._adsManager = adsManager;
      this._ctx = userRequestContext;
    }
    getAdsManager(_contentPlayback, _adsRenderingSettings) {
      return this._adsManager;
    }
    getUserRequestContext() { return this._ctx; }
  }
  AdsManagerLoadedEvent.Type = {
    ADS_MANAGER_LOADED: "adsManagerLoaded",
  };

  class AdsLoader extends Emitter {
    constructor() {
      super();
      this._destroyed = false;
    }
    contentComplete() {}
    destroy() {
      this._destroyed = true;
      this._listeners.clear();
    }
    getSettings() { return sharedSettings; }
    getVersion() { return VERSION; }
    requestAds(_adsRequest, userRequestContext) {
      if (this._destroyed) return;
      const manager = new AdsManager();
      queueMicrotask(() => {
        if (this._destroyed) return;
        this._emit(
          AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,
          new AdsManagerLoadedEvent(manager, userRequestContext),
        );
      });
    }
  }

  class AdDisplayContainer {
    initialize() {}
    destroy() {}
  }

  class AdsRenderingSettings {
    constructor() {
      this.restoreCustomPlaybackStateOnAdBreakComplete = true;
      this.enablePreloading = false;
      this.bitrate = -1;
      this.mimeTypes = null;
      this.uiElements = [];
      this.loadVideoTimeout = -1;
      this.playAdsAfterTime = -1;
      this.useStyledLinearAds = false;
      this.useStyledNonLinearAds = false;
      this.autoAlign = true;
      this.disableUi = false;
    }
  }

  class AdsRequest {
    constructor() {
      this.adTagUrl = "";
      this.adsResponse = "";
      this.adWillAutoPlay = false;
      this.adWillPlayMuted = false;
      this.continuousPlayback = false;
      this.linearAdSlotWidth = 0;
      this.linearAdSlotHeight = 0;
      this.nonLinearAdSlotWidth = 0;
      this.nonLinearAdSlotHeight = 0;
      this.contentDuration = 0;
      this.contentKeywords = null;
      this.contentTitle = "";
      this.liveStreamPrefetchSeconds = 0;
      this.vastLoadTimeout = 5000;
      this.omidAccessModeRules = {};
    }
    setAdWillAutoPlay(b) { this.adWillAutoPlay = Boolean(b); }
    setAdWillPlayMuted(b) { this.adWillPlayMuted = Boolean(b); }
    setContinuousPlayback(b) { this.continuousPlayback = Boolean(b); }
    forceNonLinearFullSlot() {}
  }

  class CompanionAdSelectionSettings {
    constructor() {
      this.creativeType = "all";
      this.resourceType = "all";
      this.sizeCriteria = "ignore";
    }
  }

  class StreamEvent {
    constructor(type, streamData, ad, adData) {
      this.type = type;
      this._streamData = streamData || { url: "", subtitles: [] };
      this._ad = ad || new Ad();
      this._adData = adData || {};
    }
    getStreamData() { return this._streamData; }
    getAd() { return this._ad; }
    getAdData() { return this._adData; }
  }
  StreamEvent.Type = {
    AD_BREAK_ENDED: "adBreakEnded",
    AD_BREAK_STARTED: "adBreakStarted",
    AD_PERIOD_ENDED: "adPeriodEnded",
    AD_PERIOD_STARTED: "adPeriodStarted",
    AD_PROGRESS: "adProgress",
    CLICK: "click",
    CUEPOINTS_CHANGED: "cuepointsChanged",
    ERROR: "error",
    FIRST_QUARTILE: "firstQuartile",
    LOADED: "loaded",
    MIDPOINT: "midpoint",
    PAUSED: "paused",
    RESUMED: "resumed",
    SKIPPABLE_STATE_CHANGED: "skippableStateChanged",
    SKIPPED: "skipped",
    STARTED: "started",
    STREAM_INITIALIZED: "streamInitialized",
    THIRD_QUARTILE: "thirdQuartile",
    VIDEO_CLICKED: "videoClicked",
    VIDEO_ICON_CLICKED: "videoIconClicked",
  };

  class StreamManager extends Emitter {
    constructor() {
      super();
      this._destroyed = false;
    }
    requestStream(streamRequest) {
      if (this._destroyed) return;
      queueMicrotask(() => {
        if (this._destroyed) return;
        const url = streamRequest?.url || streamRequest?.manifestUrl || "";
        if (url) {
          this._emit(
            StreamEvent.Type.STREAM_INITIALIZED,
            new StreamEvent(StreamEvent.Type.STREAM_INITIALIZED, { url, subtitles: [] }),
          );
          this._emit(
            StreamEvent.Type.LOADED,
            new StreamEvent(StreamEvent.Type.LOADED, { url, subtitles: [] }),
          );
        } else {
          this._emit(
            StreamEvent.Type.ERROR,
            new StreamEvent(StreamEvent.Type.ERROR, {
              errorMessage: "Stream request blocked",
              errorCode: AdError.ErrorCode.FAILED_TO_REQUEST_ADS,
            }),
          );
        }
      });
    }
    contentTimeForStreamTime(t) { return Number(t) || 0; }
    streamTimeForContentTime(t) { return Number(t) || 0; }
    previousCuePointForStreamTime() { return null; }
    replaceAdTagParameters() {}
    processMetadata() {}
    onTimedMetadata() {}
    focus() {}
    reset() {}
    destroy() {
      this._destroyed = true;
      this._listeners.clear();
    }
  }

  class StreamRequest {
    constructor() {
      this.adTagParameters = {};
      this.apiKey = "";
      this.authToken = "";
      this.streamActivityMonitorId = "";
      this.format = "hls";
    }
  }
  class LiveStreamRequest extends StreamRequest {}
  class VODStreamRequest extends StreamRequest {}
  class PodStreamRequest extends StreamRequest {}
  class PodVodStreamRequest extends StreamRequest {}
  class VideoStitcherLiveStreamRequest extends StreamRequest {}
  class VideoStitcherVodStreamRequest extends StreamRequest {}
  class VideoStitcherPodStreamRequest extends StreamRequest {}
  class UiSettings {
    setLocale() {}
  }
  class CuePoint {
    constructor() {
      this.start = 0;
      this.end = 0;
      this.played = false;
    }
  }

  g.ima = {
    __stillframeStub: true,
    VERSION,
    settings: sharedSettings,
    ImaSdkSettings,
    AdDisplayContainer,
    AdsRenderingSettings,
    AdsRequest,
    AdsLoader,
    AdsManager,
    AdsManagerLoadedEvent,
    AdEvent,
    AdError,
    AdErrorEvent,
    AdPodInfo,
    Ad,
    CompanionAdSelectionSettings,
    ViewMode: { NORMAL: "normal", FULLSCREEN: "fullscreen" },
    OmidAccessMode: { FULL: "full", DOMAIN: "domain", LIMITED: "limited" },
    OmidVerificationVendor: {
      OTHER: 0,
      MOAT: 1,
      DOUBLEVERIFY: 2,
      INTEGRAL_AD_SCIENCE: 3,
      PIXELATE: 4,
      NIELSEN: 5,
      COMSCORE: 6,
      MEETRICS: 7,
      GOOGLE: 8,
    },
    UiElements: { AD_ATTRIBUTION: "adAttribution", COUNTDOWN: "countdown" },
    dai: {
      StreamEvent,
      StreamManager,
      StreamRequest,
      LiveStreamRequest,
      VODStreamRequest,
      PodStreamRequest,
      PodVodStreamRequest,
      VideoStitcherLiveStreamRequest,
      VideoStitcherVodStreamRequest,
      VideoStitcherPodStreamRequest,
      UiSettings,
      CuePoint,
      api: {
        StreamEvent,
        StreamManager,
        StreamRequest,
        LiveStreamRequest,
        VODStreamRequest,
        PodStreamRequest,
        PodVodStreamRequest,
        VideoStitcherLiveStreamRequest,
        VideoStitcherVodStreamRequest,
        VideoStitcherPodStreamRequest,
        UiSettings,
        CuePoint,
      },
    },
  };
  noop();
})();
