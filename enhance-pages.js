/* enhance-pages.js — shared behaviour for the sub-pages (blog.html, certificates.html, blog-*.html).
   Owned by agent Y. Loaded at the end of <body>, after each page's own script.
   - language: same localStorage key as index (script.js): 'language' = 'en' | 'vi'
   - theme: same key as index: 'theme' = 'light' | 'dark' (the desktop #theme-toggle is bound by the page script)
*/
(function () {
  "use strict";
  var html = document.documentElement;
  var LANG_KEY = "language";

  /* ---------- language ---------- */
  function getLang() {
    var v = localStorage.getItem(LANG_KEY) || localStorage.getItem("lang");
    return v === "vi" ? "vi" : "en";
  }
  function applyChrome(lang) {
    html.setAttribute("lang", lang);
    document.querySelectorAll("[data-en]").forEach(function (el) {
      var text = lang === "vi" ? el.getAttribute("data-vi") : el.getAttribute("data-en");
      if (text == null) return;
      // never wipe nested markup: only text-only elements are translated
      if (el.children.length === 0) el.textContent = text;
    });
    document.querySelectorAll("[data-en-placeholder]").forEach(function (el) {
      el.setAttribute("placeholder", lang === "vi" ? el.getAttribute("data-vi-placeholder") : el.getAttribute("data-en-placeholder"));
    });
    document.querySelectorAll("[data-en-label]").forEach(function (el) {
      el.setAttribute("aria-label", lang === "vi" ? el.getAttribute("data-vi-label") : el.getAttribute("data-en-label"));
    });
    // the toggle shows the language you can switch to, like index
    document.querySelectorAll("[data-pg-lang] .pg-lang-text").forEach(function (el) {
      el.textContent = lang === "en" ? "VI" : "EN";
    });
    document.dispatchEvent(new CustomEvent("pg:lang", { detail: { lang: lang } }));
  }
  function setLang(lang) {
    localStorage.setItem(LANG_KEY, lang);
    // posts keep their own EN/VI article switch; call it if present
    if (typeof window.switchLang === "function") {
      try { window.switchLang(lang); } catch (e) { /* keep the chrome usable */ }
    }
    applyChrome(lang);
  }
  window.pgSetLang = setLang;
  window.pgGetLang = getLang;
  document.querySelectorAll("[data-pg-lang]").forEach(function (btn) {
    btn.addEventListener("click", function () { setLang(getLang() === "en" ? "vi" : "en"); });
  });
  applyChrome(getLang());

  /* ---------- theme (mobile button; desktop #theme-toggle is bound by the page) ---------- */
  var themeMobile = document.getElementById("theme-toggle-mobile");
  if (themeMobile) {
    themeMobile.addEventListener("click", function () {
      html.classList.toggle("dark");
      localStorage.setItem("theme", html.classList.contains("dark") ? "dark" : "light");
    });
  }

  /* ---------- mobile menu ---------- */
  var menuBtn = document.getElementById("mobile-menu-btn");
  var menu = document.getElementById("mobile-menu");
  function closeMenu() {
    if (!menu || menu.classList.contains("hidden")) return;
    menu.classList.add("hidden");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.innerHTML = '<i class="fas fa-bars text-base"></i>';
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = menu.classList.toggle("hidden") === false;
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.innerHTML = open ? '<i class="fas fa-xmark text-base"></i>' : '<i class="fas fa-bars text-base"></i>';
    });
    menu.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", closeMenu); });
    document.addEventListener("click", function (e) { if (!menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
  }

  /* ---------- nav shadow + back to top ---------- */
  var nav = document.getElementById("navbar");
  var toTop = document.getElementById("toTop");
  // back-to-top appears after 1.5 viewports, only while scrolling up (so it never sits on the text being read)
  var lastY = window.scrollY;
  function onScroll() {
    var y = window.scrollY;
    if (nav) nav.classList.toggle("is-scrolled", y > 8);
    if (toTop) {
      var far = y > window.innerHeight * 1.5;
      var nearEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 4;
      if (!far) toTop.classList.remove("show");
      else if (y < lastY - 4 || nearEnd) toTop.classList.add("show");
      else if (y > lastY + 4) toTop.classList.remove("show");
    }
    lastY = y;
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  if (toTop && !toTop.dataset.bound) {
    toTop.dataset.bound = "1";
    toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  }

  /* ---------- footer year ---------- */
  document.querySelectorAll(".pg-year").forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------- copy buttons (contact card) ---------- */
  document.querySelectorAll(".ui-copy-btn[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var done = function () {
        btn.classList.add("is-copied");
        btn.innerHTML = '<i class="fas fa-check"></i>';
        setTimeout(function () { btn.classList.remove("is-copied"); btn.innerHTML = '<i class="far fa-copy"></i>'; }, 1600);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(btn.dataset.copy).then(done, function () {});
    });
  });

  /* ---------- reveal (blog contact card) ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (reveals.length && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-visible"); io.unobserve(en.target); } });
    }, { threshold: 0, rootMargin: "0px 0px -5% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }

  /* ---------- articles: code blocks + inline code ---------- */
  var article = document.getElementById("pg-article");
  if (!article) return;

  var LANG_NAMES = { dockerfile: "Dockerfile", bash: "Shell", sh: "Shell", yaml: "YAML", yml: "YAML", javascript: "JavaScript", js: "JavaScript", json: "JSON", promql: "PromQL", python: "Python", html: "HTML", css: "CSS", typescript: "TypeScript" };
  var t = {
    en: { copy: "Copy", copied: "Copied" },
    vi: { copy: "Sao chép", copied: "Đã chép" }
  };

  function escapeHtml(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  article.querySelectorAll("pre").forEach(function (pre) {
    if (pre.parentElement.classList.contains("pg-code")) return;
    var code = pre.querySelector("code");
    var m = code && /language-([\w-]+)/.exec(code.className);
    var lang = m ? m[1].toLowerCase() : "";
    // highlight.js has no PromQL grammar: tint comment lines so the block is not one flat colour
    if (code && lang === "promql" && !code.dataset.pgTinted) {
      code.dataset.pgTinted = "1";
      code.innerHTML = code.textContent.split("\n").map(function (line) {
        return /^\s*#/.test(line) ? '<span class="pg-cmt">' + escapeHtml(line) + "</span>" : escapeHtml(line);
      }).join("\n");
    }
    var wrap = document.createElement("div");
    wrap.className = "pg-code";
    var head = document.createElement("div");
    head.className = "pg-code-head";
    head.innerHTML = '<span class="pg-code-lang">' + (LANG_NAMES[lang] || lang || "Code") + "</span>" +
      '<button type="button" class="pg-code-copy" aria-label="Copy code"><i class="far fa-copy"></i><span class="pg-code-copy-text"></span></button>';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(head);
    wrap.appendChild(pre);
    var btn = head.querySelector(".pg-code-copy");
    var label = head.querySelector(".pg-code-copy-text");
    label.textContent = t[getLang()].copy;
    btn.addEventListener("click", function () {
      var text = (code || pre).innerText;
      var done = function () {
        btn.classList.add("is-copied");
        label.textContent = t[getLang()].copied;
        setTimeout(function () { btn.classList.remove("is-copied"); label.textContent = t[getLang()].copy; }, 1600);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {});
    });
    function edge() {
      var scrollable = pre.scrollWidth > pre.clientWidth + 2;
      wrap.classList.toggle("is-scrollable", scrollable);
      wrap.classList.toggle("is-end", scrollable && pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2);
    }
    pre.addEventListener("scroll", edge, { passive: true });
    window.addEventListener("resize", edge);
    document.addEventListener("pg:lang", function () { setTimeout(edge, 0); });
    setTimeout(edge, 0);
  });
  document.addEventListener("pg:lang", function (e) {
    article.querySelectorAll(".pg-code-copy-text").forEach(function (el) { el.textContent = t[e.detail.lang].copy; });
  });

  // long inline code tokens may wrap; short ones stay on one line
  article.querySelectorAll(":not(pre) > code").forEach(function (c) {
    if (c.textContent.length > 26) c.classList.add("pg-code-long");
  });

  // show the domain under each reference card
  article.querySelectorAll("a.pg-ref").forEach(function (a) {
    if (a.querySelector(".pg-ref-host")) return;
    try {
      var host = new URL(a.href).hostname.replace(/^www\./, "");
      var s = document.createElement("span");
      s.className = "pg-ref-host";
      s.textContent = host;
      a.appendChild(s);
    } catch (e) { /* ignore */ }
  });

  // stand-alone images in figures open the existing lightbox where the page has one
  if (typeof window.openLightboxFromSrc === "function") {
    article.querySelectorAll(".pg-figure img:not([onclick]):not(.lightbox-diagram)").forEach(function (img) {
      if (img.closest(".pg-carousel, a, button")) return;
      img.addEventListener("click", function () { window.openLightboxFromSrc(img.currentSrc || img.src, img.alt); });
    });
  }
})();
