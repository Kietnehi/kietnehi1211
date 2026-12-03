// fx-b.js — round 6, Agent B (ES module, runs after script.js / enhance-*.js and the deferred GSAP scripts).
//  1. Motion system (GSAP + ScrollTrigger + SplitText): section headers by line, cards, images, numbers.
//  2. "Company footprint" globe in #experiences (lazy: fx-b-globe.js + three.js on demand).
//  3. Command palette (Ctrl/⌘ K, "/" or the navbar button).
//  4. Calm hover polish for projects and competitions; sliding nav indicator.
// Every feature is optional: if GSAP or three.js fail to load the page keeps working and stays visible.

const root = document.documentElement;
root.classList.add("fx-b");
const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lang = () => (localStorage.getItem("language") === "vi" ? "vi" : "en");
const tr = (en, vi) => (lang() === "vi" ? vi : en);
const langListeners = [];
const onLang = (fn) => langListeners.push(fn);
new MutationObserver(() => langListeners.forEach((fn) => fn(lang()))).observe(root, { attributes: true, attributeFilter: ["lang"] });

function safe(name, fn) {
  try { return fn(); } catch (err) { console.warn(`[fx-b] ${name} disabled:`, err); return undefined; }
}

// aria-labels that follow the language (data-en-label / data-vi-label)
function syncLabels() {
  document.querySelectorAll("[data-en-label]").forEach((el) => {
    const v = el.getAttribute(`data-${lang()}-label`);
    if (v) el.setAttribute("aria-label", v);
  });
}
syncLabels();
onLang(syncLabels);

/* ======================================================================
   1. Motion system
   ====================================================================== */
const Motion = { ready: false };
safe("motion", () => {
  const gsap = window.gsap, ST = window.ScrollTrigger, Split = window.SplitText;
  if (REDUCE || !gsap || !ST) return;
  gsap.registerPlugin(ST);
  if (Split) gsap.registerPlugin(Split);
  ST.config({ ignoreMobileResize: true });
  root.classList.add("js-motion");
  Motion.ready = true;

  const EASE = "expo.out";
  const START = "top bottom"; // first visible pixel: nothing ever sits invisible inside the viewport
  const isPast = (el) => el.getBoundingClientRect().bottom < 0;
  const isShown = (el) => el.offsetParent !== null || getComputedStyle(el).position === "fixed";
  const CLEAR = "opacity,visibility,transform,clipPath";

  // After SplitText.revert() restore the current language (revert brings back the HTML
  // captured at split time, which is stale if the language was switched mid-animation).
  function fixLang(el) {
    const L = lang();
    [el, ...el.querySelectorAll("[data-en]")].forEach((n) => {
      const v = n.dataset && n.dataset[L];
      if (v && !n.children.length && n.textContent !== v) n.textContent = v;
    });
  }
  function revealLines(title, opts = {}) {
    gsap.set(title, { opacity: 1 });
    if (!Split) return gsap.fromTo(title, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.6, ease: EASE, clearProps: CLEAR });
    const split = new Split(title, { type: "lines", mask: "lines", linesClass: "fx-line" });
    return gsap.from(split.lines, {
      yPercent: 110, duration: opts.duration || 0.65, stagger: 0.07, ease: EASE,
      onComplete() { split.revert(); fixLang(title); },
    });
  }

  /* --- section headers: kicker → title lines → lead → extras --- */
  const heads = [...document.querySelectorAll("main section .sec-head, #contact .ct-main")];
  heads.forEach((head) => {
    if (isPast(head)) return;
    const kicker = head.querySelector(".t-kicker");
    const title = head.querySelector(".t-title, .ct-title");
    const leads = [...head.querySelectorAll(".t-lead, .ct-desc")];
    const parts = new Set([kicker, title, ...leads].filter(Boolean));
    const rest = [...head.children].flatMap((ch) =>
      parts.has(ch) ? [] : [...parts].some((p) => ch.contains(p)) ? [...ch.children].filter((c) => !parts.has(c)) : [ch]);
    const fades = [kicker, ...leads, ...rest].filter(Boolean);
    gsap.set(fades, { opacity: 0, y: 8 });
    if (title) gsap.set(title, { opacity: 0 });
    ST.create({
      trigger: head, start: START, end: "max", once: true,
      onEnter() {
        const tl = gsap.timeline({ defaults: { ease: EASE }, onComplete: () => gsap.set(fades, { clearProps: CLEAR }) });
        if (kicker) tl.to(kicker, { opacity: 1, y: 0, duration: 0.5 }, 0);
        if (title) tl.add(revealLines(title), 0.04);
        if (leads.length) tl.to(leads, { opacity: 1, y: 0, duration: 0.5 }, 0.1);
        if (rest.length) tl.to(rest, { opacity: 1, y: 0, duration: 0.45, stagger: 0.04 }, 0.14);
      },
    });
  });

  /* --- cards / rows: batched stagger; media get a quiet aperture / scale reveal --- */
  const CARD_SEL = [
    "#terminal .term", "#gh-kpis > *", "#github-stats .gh-grid > *", "#skills .sk-row",
    "#experiences .xp-row", "#projects .pc-grid > .pc", "#projects .pager", "#competitions .cx-row", "#contact .ct-side",
  ].join(",");
  const cards = [...document.querySelectorAll(CARD_SEL)].filter((el) => isShown(el) && !isPast(el));
  gsap.set(cards, { opacity: 0, y: 12 });
  function mediaIn(card) {
    const img = card.querySelector(".pc-media img");
    if (img) gsap.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 0.8, ease: EASE, clearProps: "transform" });
    const cx = card.querySelector(".cx-media");
    if (cx) gsap.fromTo(cx, { clipPath: "inset(7% 7% 7% 7% round 10px)" }, { clipPath: "inset(0% 0% 0% 0% round 10px)", duration: 0.7, ease: EASE, clearProps: "clipPath" });
  }
  function cardsIn(batch, delay = 0) {
    batch.forEach((el) => { el.dataset.fxBusy = "1"; mediaIn(el); });
    gsap.to(batch, {
      opacity: 1, y: 0, duration: 0.55, ease: EASE, stagger: 0.06, delay, overwrite: true,
      onComplete() { gsap.set(batch, { clearProps: CLEAR }); batch.forEach((el) => delete el.dataset.fxBusy); },
    });
  }
  if (cards.length) ST.batch(cards, { start: START, end: "max", once: true, interval: 0.06, batchMax: 4, onEnter: (b) => cardsIn(b) });

  // pagination: cards that become visible on a page change enter with a short stagger
  const pageNumbers = document.getElementById("pageNumbers");
  if (pageNumbers) {
    new MutationObserver(() => {
      const shown = [...document.querySelectorAll("#projects .pc-grid > .pc")].filter((c) => c.style.display !== "none");
      gsap.set(shown, { opacity: 0, y: 10 });
      cardsIn(shown, 0.05);
      ST.refresh();
    }).observe(pageNumbers, { childList: true });
  }

  /* --- numbers count up (KPI tiles and any [data-fx-count]) --- */
  // If another script rewrites the number mid-count (e.g. live GitHub data), the tween yields.
  document.querySelectorAll('[data-fx-count], #gh-kpis [data-gh]:not([data-gh="since"])').forEach((el) => {
    if (isPast(el)) return;
    ST.create({
      trigger: el, start: START, end: "max", once: true,
      onEnter() {
        const raw = el.textContent.trim();
        if (!/^\d+$/.test(raw) || +raw < 5) return;
        const target = +raw, o = { v: 0 };
        let mine = (el.textContent = "0");
        gsap.to(o, {
          v: target, duration: 0.9, ease: "power2.out",
          onUpdate() {
            if (el.textContent !== mine) { this.kill(); return; }
            el.textContent = mine = String(Math.round(o.v));
          },
        });
      },
    });
  });

  /* --- hero: plays once, only while the first-visit preloader still covers the page --- */
  const pl = document.getElementById("preloader");
  if (pl && !root.classList.contains("no-loader") && getComputedStyle(pl).visibility !== "hidden") {
    const delay = Math.max(0.05, 0.69 - performance.now() / 1000); // preloader fades from 0.62 s
    const q = (s) => document.querySelector(`#about ${s}`);
    const fades = [q(".hero-kicker"), q(".hero-role"), q(".hero-desc"), q(".hero-actions"), q(".hero-facts")].filter(Boolean);
    const title = q(".hero-title");
    gsap.set(fades, { opacity: 0, y: 8 });
    if (title) gsap.set(title, { opacity: 0 });
    const go = () => {
      const tl = gsap.timeline({ delay, defaults: { ease: EASE }, onComplete: () => gsap.set(fades, { clearProps: CLEAR }) });
      if (fades[0]) tl.to(fades[0], { opacity: 1, y: 0, duration: 0.5 }, 0);
      if (title) tl.add(revealLines(title, { duration: 0.8 }), 0.05);
      tl.to(fades.slice(1), { opacity: 1, y: 0, duration: 0.55, stagger: 0.06 }, 0.2);
    };
    // line breaks must be measured with the real font
    const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 400))]) : Promise.resolve();
    fontsReady.then(go, go);
  }

  // keep trigger positions honest when content above changes height (GitHub data, images, A's widgets)
  let rt = 0, lastH = document.body.scrollHeight;
  new ResizeObserver(() => {
    const h = document.body.scrollHeight;
    if (Math.abs(h - lastH) < 2) return;
    lastH = h; clearTimeout(rt); rt = setTimeout(() => ST.refresh(), 180);
  }).observe(document.body);
  window.addEventListener("load", () => ST.refresh());
});

/* ======================================================================
   Sliding nav indicator (CSS transition; works without GSAP)
   ====================================================================== */
safe("nav", () => {
  const wrap = document.querySelector("#navbar .nav-links");
  if (!wrap) return;
  const links = [...wrap.querySelectorAll(".nav-link")];
  const ind = document.createElement("span");
  ind.className = "nav-ind";
  ind.setAttribute("aria-hidden", "true");
  wrap.appendChild(ind);
  root.classList.add("fx-nav");
  let first = true;
  function place() {
    const a = links.find((l) => l.classList.contains("nav-link-active"));
    if (!a || !wrap.offsetParent) { ind.classList.remove("is-on"); return; }
    const cs = getComputedStyle(a), pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight);
    if (first) ind.style.transition = "none";
    ind.style.width = `${a.offsetWidth - pl - pr}px`;
    ind.style.transform = `translateX(${a.offsetLeft + pl}px)`;
    ind.classList.add("is-on");
    if (first) { void ind.offsetWidth; ind.style.transition = ""; first = false; }
  }
  const mo = new MutationObserver(place);
  links.forEach((l) => mo.observe(l, { attributes: true, attributeFilter: ["class"] }));
  window.addEventListener("resize", place);
  onLang(() => requestAnimationFrame(place));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  place();
});

/* ======================================================================
   2. Globe (lazy)
   ====================================================================== */
safe("globe", () => {
  const fig = document.getElementById("xp-globe");
  const stage = fig && fig.querySelector(".xp-globe-stage");
  if (!stage) return;
  const chips = [...document.querySelectorAll("#experiences .xp-city")];
  const read = fig.querySelector(".xp-globe-read");
  const hint = fig.querySelector(".xp-globe-hint");
  if (hint) stage.appendChild(hint); // quiet corner note inside the plate, caption stays one line
  const idle = read.firstElementChild;
  const live = document.createElement("span");
  live.hidden = true;
  read.appendChild(live);
  let current = null;
  function caption(c) {
    current = c;
    idle.hidden = !!c; live.hidden = !c;
    if (!c) return;
    const name = lang() === "vi" ? c.vi : c.en;
    if (c.origin) live.textContent = tr(`${name} · my base, where every arc starts`, `${name} · nơi tôi làm việc, điểm xuất phát của các cung`);
    else live.textContent = tr(`${name} · ${c.km.toLocaleString("en-US")} km from Ho Chi Minh City`, `${name} · cách TP. Hồ Chí Minh ${c.km.toLocaleString("vi-VN")} km`);
  }
  onLang(() => caption(current));

  const hasGL = (() => {
    try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (_) { return false; }
  })();

  let started = false;
  const boot = () => {
    if (started) return;
    started = true;
    import("./fx-b-globe.js").then((m) => {
      m.mountGlobe({
        stage, chips, reduce: REDUCE, lang, webgl: hasGL,
        onActive: (c) => caption(c ? { ...c, km: m.kmBetween(m.CITIES.find((x) => x.origin), c) } : null),
      });
    }).catch((err) => {
      console.warn("[fx-b] globe unavailable:", err);
      fig.hidden = true; // chips stay as the plain list
    });
  };
  if ("IntersectionObserver" in window) {
    // Start ~1.5 screens early and build during idle time, so init never lands mid-scroll.
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200));
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); idle(boot); } }, { rootMargin: "1200px 0px" });
    io.observe(stage);
  } else boot();
});

/* ======================================================================
   3. Command palette
   ====================================================================== */
safe("palette", () => {
  const triggers = [document.getElementById("cmdk-open"), document.getElementById("cmdk-open-mobile")].filter(Boolean);
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  triggers.forEach((b) => {
    const k = b.querySelector(".cmdk-kbd");
    if (k && isMac) k.textContent = "⌘K";
    if (isMac) b.title = "Search (⌘K)";
  });

  const SECTIONS = [
    ["#about", "About", "Giới thiệu", "00", "fas fa-user"],
    ["#terminal", "Terminal", "Terminal", "01", "fas fa-terminal"],
    ["#github-stats", "GitHub statistics", "Thống kê GitHub", "02", "fas fa-chart-simple"],
    ["#skills", "Tech stack", "Công nghệ", "03", "fas fa-layer-group"],
    ["#experiences", "Experience", "Kinh nghiệm", "04", "fas fa-briefcase"],
    ["#projects", "Projects", "Dự án", "05", "fas fa-folder-open"],
    ["#competitions", "Competitions & hackathons", "Cuộc thi & Hackathon", "06", "fas fa-trophy"],
    ["#contact", "Contact", "Liên hệ", "07", "fas fa-envelope"],
  ];
  const POSTS = [
    ["blog-smartgov.html", "SmartGov Copilot: multimodal AI for public services", "SmartGov Copilot: trợ lý dịch vụ công với Multimodal AI", "hackathon govvoice ocr voice"],
    ["blog-foodfast.html", "FoodFast drone delivery: DevOps & orchestration", "FoodFast giao hàng bằng drone: DevOps & điều phối", "kubernetes docker ci cd"],
    ["blog-testing.html", "Software testing suite for a MERN e-commerce platform", "Bộ kiểm thử phần mềm cho nền tảng thương mại điện tử MERN", "qa jest cypress ci"],
    ["blog-scholarship.html", "From a slow first year to six straight scholarships", "Hành trình lội ngược dòng: 6 lần học bổng liên tiếp", "hoc bong scholarship story"],
  ];
  const EMAIL = "truongquockiet1211@gmail.com";
  const cvHref = (document.getElementById("cv-btn") || {}).href || "https://drive.google.com/file/d/13rMXqdTaWGxyvgZjSiBm9p6eP9Vc_yzO/view?usp=drive_link";
  const go = (sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "start" });
  };
  const open = (url) => window.open(url, "_blank", "noopener");
  const flash = (el) => {
    el.classList.remove("fx-flash-out");
    el.classList.add("fx-flash");
    setTimeout(() => { el.classList.add("fx-flash-out"); el.classList.remove("fx-flash"); }, 900);
    setTimeout(() => el.classList.remove("fx-flash-out"), 2000);
  };

  function buildItems() {
    const items = [];
    const add = (o) => items.push(o);
    SECTIONS.forEach(([sel, en, vi, n, icon]) => {
      if (document.querySelector(sel)) add({ group: "sections", icon, en, vi, meta: n, kw: sel.slice(1), run: () => go(sel) });
    });
    const dark = root.classList.contains("dark");
    add({ group: "actions", icon: dark ? "fas fa-sun" : "fas fa-moon", en: dark ? "Switch to light theme" : "Switch to dark theme", vi: dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối", kw: "theme dark light mode giao dien", run: () => document.getElementById("theme-toggle").click() });
    add({ group: "actions", icon: "fas fa-language", en: lang() === "vi" ? "Switch to English" : "Đổi sang Tiếng Việt", vi: lang() === "vi" ? "Chuyển sang Tiếng Anh" : "Chuyển sang Tiếng Việt", kw: "language lang english vietnamese ngon ngu", run: () => document.getElementById("lang-toggle").click() });
    add({ group: "actions", icon: "far fa-copy", en: "Copy email address", vi: "Sao chép địa chỉ email", meta: EMAIL, kw: "email mail copy", keep: true, run: copyEmail });
    add({ group: "actions", icon: "fas fa-arrow-down", en: "Open CV", vi: "Mở CV", meta: "PDF ↗", kw: "cv resume download", run: () => open(cvHref) });
    add({ group: "actions", icon: "fas fa-envelope", en: "Send an email", vi: "Gửi email", kw: "mail contact", run: () => { location.href = `mailto:${EMAIL}`; } });
    add({ group: "actions", icon: "fab fa-github", en: "GitHub profile", vi: "Trang GitHub", meta: "@Kietnehi ↗", kw: "github code repos", run: () => open("https://github.com/Kietnehi") });
    add({ group: "actions", icon: "fab fa-linkedin-in", en: "LinkedIn profile", vi: "Trang LinkedIn", meta: "↗", kw: "linkedin connect", run: () => open("https://www.linkedin.com/in/kiet-truong-63b302306/") });
    add({ group: "actions", icon: "fas fa-arrow-up", en: "Back to top", vi: "Lên đầu trang", kw: "top home", run: () => window.scrollTo({ top: 0, behavior: REDUCE ? "auto" : "smooth" }) });
    document.querySelectorAll("#projects .project-card").forEach((card) => {
      const h = card.querySelector("h3");
      if (!h) return;
      const name = h.textContent.trim();
      const page = card.dataset.page || "1";
      const tags = [...card.querySelectorAll(".pc-tags .t-chip")].map((c) => c.textContent).join(" ");
      add({
        group: "projects", icon: "far fa-folder", en: name, vi: name, meta: { en: `Page ${page}`, vi: `Trang ${page}` }, kw: tags,
        run: () => {
          if (card.style.display === "none") {
            const btn = [...document.querySelectorAll("#pageNumbers button")].find((b) => b.textContent.trim() === page);
            if (btn) btn.click();
          }
          requestAnimationFrame(() => {
            card.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "center" });
            setTimeout(() => flash(card), REDUCE ? 0 : 450);
          });
        },
      });
    });
    document.querySelectorAll("#competitions .cx-row").forEach((row) => {
      const h = row.querySelector(".cx-title");
      if (!h) return;
      const name = h.firstChild ? h.firstChild.textContent.trim() : h.textContent.trim();
      const ev = (row.querySelector(".cx-event") || {}).textContent || "";
      add({ group: "competitions", icon: "fas fa-trophy", en: name, vi: name, meta: ev.split("·")[0].trim(), kw: ev + " " + h.textContent, run: () => { row.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "center" }); setTimeout(() => flash(row), REDUCE ? 0 : 450); } });
    });
    POSTS.forEach(([href, en, vi, kw]) => add({ group: "writing", icon: "far fa-file-lines", en, vi, meta: { en: "Post", vi: "Bài viết" }, kw: kw + " blog", run: () => { location.href = href; } }));
    add({ group: "writing", icon: "fas fa-pen-nib", en: "All blog posts", vi: "Tất cả bài viết", meta: "blog.html", kw: "blog writing posts", run: () => { location.href = "blog.html"; } });
    add({ group: "writing", icon: "fas fa-certificate", en: "Certificates", vi: "Chứng chỉ", meta: "certificates.html", kw: "certificates chung chi awards courses", run: () => { location.href = "certificates.html"; } });
    return items;
  }
  const GROUPS = {
    sections: ["Sections", "Mục"], actions: ["Actions", "Thao tác"], projects: ["Projects", "Dự án"],
    competitions: ["Competitions", "Cuộc thi"], writing: ["Writing & pages", "Bài viết & trang"],
  };
  const ORDER = ["sections", "actions", "projects", "competitions", "writing"];

  // accent-insensitive matching (one output char per input char, so match indexes map back)
  const norm = (s) => [...s].map((ch) => (ch === "đ" || ch === "Đ" ? "d" : ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().charAt(0) || ch)).join("");
  function score(item, q) {
    const label = norm(item.label), kw = norm(`${item.kw || ""} ${item.altLabel || ""} ${typeof item.meta === "string" ? item.meta : ""}`);
    const i = label.indexOf(q);
    if (i === 0) return { s: 100 - label.length * 0.1, i };
    if (i > 0) return { s: (/[\s\-:&(]/.test(label[i - 1]) ? 80 : 60) - i * 0.2, i };
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every((w) => label.includes(w) || kw.includes(w))) return { s: 45, i: -1 };
    if (kw.includes(q)) return { s: 35, i: -1 };
    let k = 0;
    for (const ch of label) if (ch === q[k]) k++;
    if (k === q.length && q.length > 1) return { s: 10, i: -1 };
    return null;
  }

  /* --- DOM --- */
  const el = document.createElement("div");
  el.className = "cmdk";
  el.id = "cmdk";
  el.innerHTML = `
    <div class="cmdk-backdrop" data-close></div>
    <div class="cmdk-panel" role="dialog" aria-modal="true" aria-labelledby="cmdk-title">
      <h2 id="cmdk-title" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></h2>
      <div class="cmdk-head">
        <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
        <input class="cmdk-input" type="text" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" />
        <button type="button" class="cmdk-esc cmdk-kbd" data-close>Esc</button>
      </div>
      <div class="cmdk-list" id="cmdk-list" role="listbox"></div>
      <div class="cmdk-foot" aria-hidden="true">
        <span class="cmdk-hint--nav"><kbd class="cmdk-kbd">↑</kbd><kbd class="cmdk-kbd">↓</kbd><span class="h-nav"></span></span>
        <span><kbd class="cmdk-kbd">↵</kbd><span class="h-open"></span></span>
        <span class="cmdk-status" role="status"></span>
      </div>
    </div>`;
  document.body.appendChild(el);
  const input = el.querySelector(".cmdk-input");
  const list = el.querySelector(".cmdk-list");
  const status = el.querySelector(".cmdk-status");
  const escBtn = el.querySelector(".cmdk-esc");
  // the status lives outside the aria-hidden footer for screen readers
  const foot = el.querySelector(".cmdk-foot");
  foot.removeAttribute("aria-hidden");
  foot.querySelectorAll("kbd, .h-nav, .h-open").forEach((n) => n.setAttribute("aria-hidden", "true"));

  let items = [], view = [], sel = 0, opener = null, isOpen = false;
  function texts() {
    el.querySelector("#cmdk-title").textContent = tr("Search and commands", "Tìm kiếm và lệnh");
    input.placeholder = tr("Search sections, projects, posts or actions…", "Tìm mục, dự án, bài viết hoặc thao tác…");
    input.setAttribute("aria-label", tr("Search", "Tìm kiếm"));
    escBtn.setAttribute("aria-label", tr("Close", "Đóng"));
    el.querySelector(".h-nav").textContent = tr(" navigate", " di chuyển");
    el.querySelector(".h-open").textContent = tr(" open", " mở");
  }
  function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function render() {
    const L = lang();
    const q = norm(input.value.trim());
    items.forEach((it) => { it.label = it[L]; it.altLabel = it[L === "en" ? "vi" : "en"]; });
    let res;
    if (!q) res = items.map((it) => ({ it, s: 0, i: -1 }));
    else res = items.map((it) => { const r = score(it, q); return r && { it, s: r.s, i: r.i }; }).filter(Boolean);
    const groups = ORDER.map((g) => ({ g, rows: res.filter((r) => r.it.group === g).sort((a, b) => b.s - a.s) })).filter((x) => x.rows.length);
    if (q) groups.sort((a, b) => b.rows[0].s - a.rows[0].s);
    view = groups.flatMap((x) => x.rows.map((r) => r.it));
    sel = Math.min(sel, Math.max(0, view.length - 1));
    let html = "", n = 0;
    groups.forEach(({ g, rows }) => {
      html += `<div role="group" aria-labelledby="cmdk-g-${g}"><div class="cmdk-group" id="cmdk-g-${g}" role="presentation">${GROUPS[g][L === "vi" ? 1 : 0]}</div>`;
      rows.forEach(({ it, i }) => {
        const label = it.label;
        const lab = i >= 0 ? `${esc(label.slice(0, i))}<mark>${esc(label.slice(i, i + q.length))}</mark>${esc(label.slice(i + q.length))}` : esc(label);
        const meta = it.meta ? (typeof it.meta === "string" ? it.meta : it.meta[L]) : "";
        html += `<div class="cmdk-item" role="option" id="cmdk-opt-${n}" data-i="${n}" aria-selected="${n === sel}"><i class="${it.icon}" aria-hidden="true"></i><span class="cmdk-label">${lab}</span>${meta ? `<span class="cmdk-meta">${esc(meta)}</span>` : ""}</div>`;
        n++;
      });
      html += "</div>";
    });
    if (!view.length) html = `<p class="cmdk-empty">${esc(tr(`No results for “${input.value.trim()}”`, `Không có kết quả cho “${input.value.trim()}”`))}</p>`;
    list.innerHTML = html;
    syncSel(false);
  }
  function syncSel(scroll = true) {
    list.querySelectorAll(".cmdk-item").forEach((o) => o.setAttribute("aria-selected", String(+o.dataset.i === sel)));
    const cur = list.querySelector(`#cmdk-opt-${sel}`);
    if (cur) { input.setAttribute("aria-activedescendant", cur.id); if (scroll) cur.scrollIntoView({ block: "nearest" }); }
    else input.removeAttribute("aria-activedescendant");
  }
  function show() {
    if (isOpen) return;
    isOpen = true;
    opener = document.activeElement;
    items = buildItems();
    texts();
    input.value = ""; sel = 0; status.textContent = ""; status.classList.remove("is-ok");
    render();
    root.classList.add("cmdk-lock");
    el.classList.add("is-open");
    triggers.forEach((b) => b.setAttribute("aria-expanded", "true"));
    input.focus();
  }
  function hide(restore = true) {
    if (!isOpen) return;
    isOpen = false;
    el.classList.remove("is-open");
    root.classList.remove("cmdk-lock");
    triggers.forEach((b) => b.setAttribute("aria-expanded", "false"));
    if (restore && opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
  }
  function run(i) {
    const it = view[i];
    if (!it) return;
    if (it.keep) { it.run(); return; }
    hide(false);
    if (opener && opener.blur) opener.blur();
    setTimeout(() => it.run(), 0);
  }
  function copyEmail() {
    const done = () => {
      status.textContent = tr("Email copied", "Đã sao chép email");
      status.classList.add("is-ok");
      setTimeout(() => hide(), 900);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(EMAIL).then(done, () => { status.textContent = EMAIL; });
    else {
      const ta = document.createElement("textarea");
      ta.value = EMAIL; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
      el.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (_) { status.textContent = EMAIL; }
      ta.remove(); input.focus();
    }
  }

  // hold the page while open without toggling overflow (avoids a bare scrollbar gutter and layout shift)
  const hold = (e) => { if (isOpen && !(e.target.closest && e.target.closest(".cmdk-list"))) e.preventDefault(); };
  el.addEventListener("wheel", hold, { passive: false });
  el.addEventListener("touchmove", hold, { passive: false });
  input.addEventListener("input", () => { sel = 0; render(); });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); hide(); return; }
    if (e.key === "Tab") { // focus trap: input ↔ Esc button
      e.preventDefault();
      (document.activeElement === input ? escBtn : input).focus();
      return;
    }
    if (!view.length) return;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
    if (step) { e.preventDefault(); sel = (sel + step + view.length) % view.length; if (Math.abs(step) > 1) sel = Math.max(0, Math.min(view.length - 1, sel)); syncSel(); }
    else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); sel = 0; syncSel(); }
    else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); sel = view.length - 1; syncSel(); }
    else if (e.key === "Enter" && document.activeElement === input) { e.preventDefault(); run(sel); }
  });
  list.addEventListener("mousemove", (e) => {
    const o = e.target.closest(".cmdk-item");
    if (o && +o.dataset.i !== sel) { sel = +o.dataset.i; syncSel(false); }
  });
  list.addEventListener("click", (e) => { const o = e.target.closest(".cmdk-item"); if (o) run(+o.dataset.i); });
  el.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) hide(); });
  triggers.forEach((b) => b.addEventListener("click", () => { const mm = document.getElementById("mobile-menu"); if (mm) mm.classList.add("hidden"); show(); }));
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      isOpen ? hide() : show();
      return;
    }
    if (e.key === "/" && !isOpen && !e.metaKey && !e.ctrlKey) {
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      show();
    }
  });
  onLang(() => { if (isOpen) { items = buildItems(); texts(); render(); } });
  new MutationObserver(() => { if (isOpen) { items = buildItems(); render(); } }).observe(root, { attributes: true, attributeFilter: ["class"] });
  window.__fxPalette = { open: show, close: hide };
});

/* ======================================================================
   4. Projects / competitions: ≤3° pointer tilt (desktop, fine pointer only)
   ====================================================================== */
safe("hover", () => {
  if (REDUCE || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.querySelectorAll("#projects .pc, #competitions .cx-media").forEach((el) => {
    const MAX = el.classList.contains("pc") ? 2 : 1.5; // degrees at the card corner: felt, not seen
    let raf = 0, px = 0, py = 0;
    el.addEventListener("pointerenter", () => el.classList.add("fx-tilt"));
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width - 0.5;
      py = (e.clientY - r.top) / r.height - 0.5;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (el.dataset.fxBusy) return;
        el.style.transform = `perspective(1000px) rotateX(${(-py * 2 * MAX).toFixed(2)}deg) rotateY(${(px * 2 * MAX).toFixed(2)}deg)`;
      });
    });
    el.addEventListener("pointerleave", () => { if (raf) cancelAnimationFrame(raf); raf = 0; el.style.transform = ""; });
  });
});
