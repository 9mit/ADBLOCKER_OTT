(() => {
  "use strict";
  if (window.adsbygoogle && window.adsbygoogle.loaded) return;
  const markIns = () => {
    try {
      const nodes = document.querySelectorAll("ins.adsbygoogle:not([data-adsbygoogle-status])");
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].setAttribute("data-adsbygoogle-status", "done");
        nodes[i].setAttribute("data-ad-status", "unfilled");
      }
    } catch {}
  };
  const queue = Array.isArray(window.adsbygoogle) ? window.adsbygoogle : [];
  const adsbygoogle = {
    loaded: true,
    push(arg) {
      markIns();
      if (arg && typeof arg.onload === "function") {
        queueMicrotask(() => {
          try {
            arg.onload();
          } catch {}
        });
      }
      return 0;
    },
  };
  window.adsbygoogle = adsbygoogle;
  for (let i = 0; i < queue.length; i++) {
    try {
      adsbygoogle.push(queue[i]);
    } catch {}
  }
  markIns();
})();
