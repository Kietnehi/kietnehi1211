/* enhance-bottom.js — behaviour for projects → footer on the main page */
(function () {
  "use strict";

  // Footer year
  var yearEl = document.getElementById("footer-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Projects: keep each tag row to ONE line; overflow folds into a trailing "+N" chip
  var chipRows = Array.prototype.slice.call(document.querySelectorAll("#projects .project-card .pc-tags"));
  chipRows.forEach(function (row) {
    var more = document.createElement("span");
    more.className = "t-chip ui-chip-more ui-chip-hidden";
    row.appendChild(more);
  });
  function fitChips(row) {
    if (!row.offsetWidth) return; // card hidden by pagination: refit when shown
    var more = row.querySelector(".ui-chip-more");
    var chips = Array.prototype.filter.call(row.children, function (el) { return el !== more; });
    chips.forEach(function (c) { c.classList.remove("ui-chip-hidden"); });
    more.classList.add("ui-chip-hidden");
    if (row.scrollWidth <= row.clientWidth + 1) return;
    more.classList.remove("ui-chip-hidden");
    var shown = chips.length;
    while (shown > 1 && row.scrollWidth > row.clientWidth + 1) {
      shown--;
      chips[shown].classList.add("ui-chip-hidden");
      more.textContent = "+" + (chips.length - shown);
    }
    var names = chips.slice(shown).map(function (c) { return c.textContent.trim(); }).join(", ");
    more.title = names;
    more.setAttribute("aria-label", (chips.length - shown) + " more: " + names);
  }
  function fitAllChips() { chipRows.forEach(fitChips); }
  var fitQueued = false;
  function queueFit() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(function () { fitQueued = false; fitAllChips(); });
  }
  fitAllChips();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
  window.addEventListener("load", queueFit);
  window.addEventListener("resize", queueFit);
  // script.js rebuilds #pageNumbers on every page change → refit the newly shown cards
  var pageNumbers = document.getElementById("pageNumbers");
  if (pageNumbers) new MutationObserver(queueFit).observe(pageNumbers, { childList: true });

  // Dark mode: flag thumbnails with a mostly-white canvas so CSS can tone them down (no glare)
  function flagBright(img) {
    try {
      var c = document.createElement("canvas");
      c.width = c.height = 16;
      var g = c.getContext("2d");
      g.drawImage(img, 0, 0, 16, 16);
      var px = g.getImageData(0, 0, 16, 16).data, sum = 0;
      for (var i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      if (sum / (px.length / 4) > 165) img.classList.add("ui-img-bright");
    } catch (e) { /* cross-origin image: leave as is */ }
  }
  document.querySelectorAll("#projects .pc-media img").forEach(function (img) {
    if (img.complete && img.naturalWidth) flagBright(img);
    else img.addEventListener("load", function () { flagBright(img); }, { once: true });
  });

  // Contact: copy email
  document.querySelectorAll(".ui-copy-btn[data-copy]").forEach(function (btn) {
    var icon = btn.querySelector("i");
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy");
      var done = function () {
        btn.classList.add("is-copied");
        if (icon) icon.className = "fas fa-check";
        btn.setAttribute("aria-label", "Email copied");
        setTimeout(function () {
          btn.classList.remove("is-copied");
          if (icon) icon.className = "far fa-copy";
          btn.setAttribute("aria-label", "Copy email address");
        }, 1800);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* no-op */ }
        document.body.removeChild(ta);
      }
    });
  });
})();

// Phones: keep the chat button out of the first screen, where it sat on the hero CTAs.
// Progressive: the CSS only hides it after this script has added .fab-gate.
;(function chatGate() {
  var root = document.documentElement, ticking = false;
  root.classList.add("fab-gate");
  function update() { ticking = false; root.classList.toggle("is-past-hero", window.scrollY > 160); }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
})();
