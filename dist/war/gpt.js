(() => {
  "use strict";
  const gt = (window.googletag = window.googletag || {});
  if (gt.apiReady && gt.pubadsReady) return;

  const noop = () => {};
  const listeners = new Map();

  const emit = (type, evt) => {
    const list = listeners.get(type);
    if (!list || !list.length) return;
    for (const fn of [...list]) {
      queueMicrotask(() => {
        try {
          fn(evt);
        } catch {}
      });
    }
  };

  class Slot {
    constructor(adUnitPath, size, optDiv) {
      this._path = adUnitPath || "";
      this._size = size || [];
      this._div = optDiv || "";
      this._targeting = new Map();
    }
    addService() { return this; }
    clearTargeting(key) {
      if (key === undefined) this._targeting.clear();
      else this._targeting.delete(key);
      return this;
    }
    defineSizeMapping() { return this; }
    get() { return null; }
    getAdUnitPath() { return this._path; }
    getAttributeKeys() { return []; }
    getCategoryExclusions() { return []; }
    getClickUrl() { return ""; }
    getCollapseEmptyDiv() { return null; }
    getDivStartsCollapsed() { return null; }
    getOutOfPage() { return false; }
    getResponseInformation() { return null; }
    getServices() { return [pubadsService]; }
    getSizes() { return []; }
    getSlotElementId() { return this._div; }
    getTargeting(key) { return this._targeting.get(key) || []; }
    getTargetingKeys() { return [...this._targeting.keys()]; }
    set() { return this; }
    setCategoryExclusion() { return this; }
    setClickUrl() { return this; }
    setCollapseEmptyDiv() { return this; }
    setForceSafeFrame() { return this; }
    setSafeFrameConfig() { return this; }
    setTargeting(k, v) {
      this._targeting.set(k, Array.isArray(v) ? v : [v]);
      return this;
    }
    updateTargetingFromMap(m) {
      if (m && typeof m === "object") {
        for (const [k, v] of Object.entries(m)) this.setTargeting(k, v);
      }
      return this;
    }
  }

  const slots = [];
  const pubadsService = {
    addEventListener(type, fn) {
      if (typeof fn !== "function") return this;
      let list = listeners.get(type);
      if (!list) {
        list = [];
        listeners.set(type, list);
      }
      if (!list.includes(fn)) list.push(fn);
      return this;
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (list) {
        listeners.set(type, list.filter((f) => f !== fn));
      }
      return this;
    },
    clear() { return true; },
    clearCategoryExclusions() { return this; },
    clearTagForChildDirectedTreatment() { return this; },
    clearTargeting() { return this; },
    collapseEmptyDivs() { return true; },
    defineOutOfPagePassback() { return { display: noop, setTargeting: () => this }; },
    definePassback() { return { display: noop, setTargeting: () => this }; },
    disableInitialLoad: noop,
    display(path, size, div) {
      const slot = slots.find((s) => s.getSlotElementId() === div) || new Slot(path, size, div);
      emit("slotRequested", { slot, serviceName: "publisher_ads" });
      emit("slotResponseReceived", { slot, serviceName: "publisher_ads" });
      emit("slotRenderEnded", {
        slot,
        serviceName: "publisher_ads",
        isEmpty: true,
        size: null,
        advertiserId: null,
        campaignId: null,
        creativeId: null,
        lineItemId: null,
        sourceAgnosticCreativeId: null,
        sourceAgnosticLineItemId: null,
      });
      emit("slotOnload", { slot, serviceName: "publisher_ads" });
    },
    enableAsyncRendering() { return true; },
    enableLazyLoad: noop,
    enableSingleRequest() { return true; },
    enableSyncRendering() { return false; },
    enableVideoAds: noop,
    get() { return null; },
    getAttributeKeys() { return []; },
    getName() { return "publisher_ads"; },
    getSlots() { return [...slots]; },
    getTargeting() { return []; },
    getTargetingKeys() { return []; },
    isInitialLoadDisabled() { return false; },
    refresh(targetSlots) {
      const list = Array.isArray(targetSlots) ? targetSlots : slots;
      for (const slot of list) {
        emit("slotRenderEnded", { slot, serviceName: "publisher_ads", isEmpty: true, size: null });
      }
    },
    set() { return this; },
    setCategoryExclusion() { return this; },
    setCentering: noop,
    setCookieOptions() { return this; },
    setForceSafeFrame() { return this; },
    setLocation() { return this; },
    setPrivacySettings() { return this; },
    setPublisherProvidedId() { return this; },
    setRequestNonPersonalizedAds() { return this; },
    setSafeFrameConfig() { return this; },
    setTagForChildDirectedTreatment() { return this; },
    setTagForUnderAgeOfConsent() { return this; },
    setTargeting() { return this; },
    setVideoContent: noop,
    updateCorrelator() { return this; },
  };

  const companionService = {
    addEventListener: () => companionService,
    enableSyncLoading: noop,
    getName: () => "companion_ads",
    setRefreshUnfilledSlots: noop,
  };

  const sizeMappingBuilder = () => ({
    addSize() { return this; },
    build() { return []; },
  });

  gt.apiReady = true;
  gt.pubadsReady = true;
  gt.getVersion = () => "20260101";
  gt.pubads = () => pubadsService;
  gt.companionAds = () => companionService;
  gt.content = () => ({ addEventListener: noop, getName: () => "content", setContent: noop });
  gt.sizeMapping = sizeMappingBuilder;
  gt.defineSlot = (path, size, div) => {
    const slot = new Slot(path, size, div);
    slots.push(slot);
    return slot;
  };
  gt.defineOutOfPageSlot = (path, div) => {
    const slot = new Slot(path, [], div);
    slots.push(slot);
    return slot;
  };
  gt.defineUnit = gt.defineSlot;
  gt.destroySlots = (target) => {
    if (!target) slots.length = 0;
    return true;
  };
  gt.enableServices = noop;
  gt.display = (div) => {
    const slot = slots.find((s) => s.getSlotElementId() === div) || new Slot("", [], div);
    pubadsService.display(slot.getAdUnitPath(), slot.getSizes(), div);
  };
  gt.setAdIframeTitle = noop;
  gt.openConsole = noop;
  gt.disablePublisherConsole = noop;

  const prevCmd = Array.isArray(gt.cmd) ? gt.cmd : [];
  gt.cmd = {
    push(...fns) {
      for (const fn of fns) {
        if (typeof fn === "function") {
          try {
            fn();
          } catch {}
        }
      }
      return 0;
    },
  };
  for (const fn of prevCmd) {
    gt.cmd.push(fn);
  }
})();
