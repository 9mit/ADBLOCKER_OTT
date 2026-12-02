(() => {
  "use strict";
  const noop = () => {};
  const asyncCall = (fn, arg) => {
    if (typeof fn !== "function") return;
    queueMicrotask(() => {
      try {
        fn(arg);
      } catch {}
    });
  };
  const tracker = {
    get: (k) => (k === "clientId" ? "0.0" : k === "trackingId" ? "" : undefined),
    set: noop,
    send: noop,
  };
  const gaName =
    typeof window.GoogleAnalyticsObject === "string" &&
    window.GoogleAnalyticsObject
      ? window.GoogleAnalyticsObject
      : "ga";
  const prevQ =
    typeof window[gaName] === "function" && Array.isArray(window[gaName].q)
      ? window[gaName].q
      : [];
  const ga = function (...args) {
    if (typeof args[0] === "function") {
      asyncCall(args[0], tracker);
      return;
    }
    const last = args[args.length - 1];
    if (last && typeof last === "object" && typeof last.hitCallback === "function")
      asyncCall(last.hitCallback);
  };
  ga.l = Date.now();
  ga.q = [];
  ga.create = () => tracker;
  ga.getAll = () => [tracker];
  ga.getByName = () => tracker;
  ga.remove = noop;
  ga.loaded = true;
  if (!window.GoogleAnalyticsObject) window.GoogleAnalyticsObject = gaName;
  window[gaName] = ga;
  for (const item of prevQ) {
    try {
      if (Array.isArray(item) || (item && typeof item.length === "number"))
        ga(...item);
    } catch {}
  }

  const runDataLayerItem = (item) => {
    if (typeof item === "function") {
      asyncCall(item);
      return;
    }
    if (item && typeof item === "object") {
      if (typeof item.eventCallback === "function")
        asyncCall(item.eventCallback);
      const args = item;
      if (
        args[0] === "event" &&
        args[2] &&
        typeof args[2] === "object" &&
        typeof args[2].event_callback === "function"
      )
        asyncCall(args[2].event_callback);
    }
  };
  if (!Array.isArray(window.dataLayer)) window.dataLayer = [];
  for (const item of window.dataLayer) runDataLayerItem(item);
  const origPush = window.dataLayer.push.bind(window.dataLayer);
  window.dataLayer.push = function (...items) {
    for (const item of items) runDataLayerItem(item);
    return origPush(...items);
  };

  if (typeof window.gtag !== "function") {
    window.gtag = function (...args) {
      window.dataLayer.push(args);
    };
  }
  if (!window._gaq || typeof window._gaq.push !== "function") {
    window._gaq = {
      push: (...items) => {
        for (const item of items) {
          if (typeof item === "function") asyncCall(item);
        }
        return 0;
      },
    };
  }
  window.gaGlobal = window.gaGlobal || {};
  window.gaplugins = window.gaplugins || {};
})();
