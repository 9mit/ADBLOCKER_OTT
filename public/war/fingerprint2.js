(() => {
  "use strict";
  const EMPTY_ID = "00000000000000000000000000000000";
  const deliver = (optsOrCb, maybeCb, isStatic) => {
    const cb = typeof optsOrCb === "function" ? optsOrCb : maybeCb;
    if (typeof cb !== "function") return;
    queueMicrotask(() => {
      try {
        if (isStatic) cb([]);
        else cb(EMPTY_ID, []);
      } catch {}
    });
  };
  class Fingerprint2 {
    constructor(options) {
      this.options = options || {};
    }
    get(optsOrCb, maybeCb) {
      deliver(optsOrCb, maybeCb, false);
    }
    static get(optsOrCb, maybeCb) {
      deliver(optsOrCb, maybeCb, true);
    }
    static getPromise() {
      return Promise.resolve([]);
    }
    static x64hash128() {
      return EMPTY_ID;
    }
  }
  Fingerprint2.VERSION = "2.1.4";
  window.Fingerprint2 = Fingerprint2;
  window.Fingerprint = window.Fingerprint || Fingerprint2;
  window.FingerprintJS = window.FingerprintJS || {
    load: () =>
      Promise.resolve({
        get: () => Promise.resolve({ visitorId: EMPTY_ID, components: {} }),
      }),
  };
})();
