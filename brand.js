/* brand.js: small SVG motion details shared by every page (no dependencies). */
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("kn-js");
  try { sessionStorage.setItem("kn-intro", "1"); } catch (e) { /* storage off: intro may replay */ }
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var reduce = mq("(prefers-reduced-motion: reduce)");

  // Project cards: detection brackets (desktop pointers only). Plain SVG, user units = CSS px.
  if (mq("(hover: hover) and (pointer: fine)")) {
    var corner = function (cls, x, y, d) {
      return '<g class="' + cls + '"><svg x="' + x + '" y="' + y + '" overflow="visible"><path pathLength="1" d="' + d + '"/></svg></g>';
    };
    var det = '<svg class="kn-det" aria-hidden="true" focusable="false">' +
      corner("tl", "0", "0", "M10 30V10h20") + corner("tr", "100%", "0", "M-30 10h20v20") +
      corner("br", "100%", "100%", "M-10 -30v20h-20") + corner("bl", "0", "100%", "M30 -10h-20v-20") + "</svg>";
    document.querySelectorAll(".pc-media").forEach(function (m) {
      if (!m.querySelector(".kn-det")) m.insertAdjacentHTML("beforeend", det);
    });
  }

  // Contact heading: the comet dot slides in once the heading is on screen.
  var titles = document.querySelectorAll(".ct-title-2");
  if (!titles.length) return;
  var host = function (t) { return t.closest("section") || t.parentElement.parentElement; };
  if (reduce || !("IntersectionObserver" in window)) {
    titles.forEach(function (t) { host(t).classList.add("kn-in"); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { (e.target.closest("section") || e.target.parentElement).classList.add("kn-in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.6 });
  // watch the heading itself: its inner spans are re-created by the title reveal
  titles.forEach(function (t) { io.observe(t.closest("h1, h2, h3") || t); });
})();
