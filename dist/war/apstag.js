(() => {
  "use strict";
  const noop = () => {};
  const prev = window.apstag;
  const apstag = {
    init: noop,
    fetchBids(_cfg, callback) {
      if (typeof callback === "function") {
        queueMicrotask(() => {
          try {
            callback([]);
          } catch {}
        });
      }
    },
    setDisplayBids: noop,
    targetingKeys: () => [],
    rpa: noop,
    upa: noop,
    dpa: noop,
    debug: noop,
  };
  if (prev && Array.isArray(prev._Q)) {
    for (const item of prev._Q) {
      try {
        if (Array.isArray(item) && typeof apstag[item[0]] === "function") {
          apstag[item[0]](...(item[1] || []));
        }
      } catch {}
    }
  }
  window.apstag = apstag;
})();
