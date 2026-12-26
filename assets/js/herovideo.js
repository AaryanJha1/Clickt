/* Clickt — product pages: the hero device plays the part's own guide recording on a loop,
   muted, with no controls (markup: tools/pages/product.mjs). It plays while it is on screen
   and the tab is in front. Reduced motion, lite mode and slow networks keep the still
   (the poster), and the recording is not downloaded. Without JavaScript: the still. */
(function () {
  'use strict';
  var C = window.Clickt;
  var perf = window.ClicktPerf;
  var reduced = !!(C ? C.reduced : (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  var stillOnly = function () { return reduced || !!(perf && (perf.lite || perf.slowNet)); };

  Array.prototype.forEach.call(document.querySelectorAll('[data-hero-video]'), function (v) {
    if (!v.play) return;
    var onScreen = true;
    var update = function () {
      if (stillOnly() || !onScreen || document.hidden) { if (!v.paused) v.pause(); return; }
      v.preload = 'auto';
      var pr = v.play();
      if (pr && pr.catch) pr.catch(function () {}); // the browser said no: the still stays
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; update(); }, { threshold: 0.15 }).observe(v);
    } else update();
    document.addEventListener('visibilitychange', update);
    document.addEventListener('clickt:lite', update);
  });
})();
