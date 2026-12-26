(() => {
  "use strict";
  const noop = () => {};
  window._sf_endpt = window._sf_endpt || Date.now();
  window.pSUPERFLY = window.pSUPERFLY || {
    virtualPage: noop,
    activity: noop,
    init: noop,
    ping: noop,
    registerGMetrics: noop,
    updateContext: noop,
  };
  window.CHARTBEAT = window.CHARTBEAT || {
    init: noop,
    virtualPage: noop,
    activity: noop,
  };
})();
