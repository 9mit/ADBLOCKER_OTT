(() => {
  "use strict";
  const goog = (window.goog = window.goog || {});
  if (goog.pal) return;

  const noop = () => {};
  class ConsentSettings {
    constructor() {
      this.allowStorage = false;
    }
  }
  class NonceRequest {
    constructor() {
      this.adWillAutoPlay = false;
      this.adWillPlayMuted = false;
      this.continuousPlayback = false;
      this.descriptionUrl = "";
      this.iconsSupported = true;
      this.playerType = "";
      this.playerVersion = "";
      this.ppid = "";
      this.sessionId = "";
      this.supportedApiFrameworks = "";
      this.url = "";
      this.videoHeight = 0;
      this.videoWidth = 0;
    }
  }
  class NonceManager {
    getNonce() { return ""; }
    sendAdClick() {}
    sendAdImpression() {}
    sendAdTouch() {}
    sendPlaybackEnd() {}
    sendPlaybackStart() {}
  }
  class NonceLoader {
    constructor() {}
    loadNonceManager() {
      return Promise.resolve(new NonceManager());
    }
    release() {}
  }

  goog.pal = {
    ConsentSettings,
    NonceRequest,
    NonceManager,
    NonceLoader,
  };
})();
