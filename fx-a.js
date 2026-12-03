// fx-a.js — round 6, Agent A (ES module)
// 1. Hero "vision mode" on the portrait: RGB · Edges (client-side Canny) · Detect (annotated overlay)
// 2. 3D contribution skyline in #github-stats (three.js, lazy, paused off-screen) with a 2D grid toggle
// 3. Interactive terminal in #terminal (takes over after the scripted intro in script.js)
// three.js is imported dynamically, so this module never blocks on the CDN. No scroll-reveal here:
// section/card entrances belong to Agent B's motion system.

const root = document.documentElement;
const reduceMQ = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
const reduced = () => reduceMQ.matches;
const lang = () => (root.lang === "vi" || localStorage.getItem("language") === "vi" ? "vi" : "en");
const tr = (en, vi) => (lang() === "vi" ? vi : en);
const isDark = () => root.classList.contains("dark");
const debug = (window.__fxa = window.__fxa || {});
// The page runs the Tailwind Play CDN, whose MutationObserver rebuilds its whole stylesheet
// (100 ms+) whenever a class it has not seen appears in the DOM. Register every class this module
// adds later in one go, at load, so building the skyline / terminal later never triggers a rebuild.
(function preregisterClasses() {
  const n = document.createElement("div");
  n.setAttribute("aria-hidden", "true");
  n.style.cssText = "display:none!important";
  n.className = "cv cv-play cv-layer cv-edges cv-det cv-box cv-ticks cv-mesh cv-kpt cv-label cv-label-cls cv-label-p cv-scan cv-bar cv-readout " +
    "fxa-seg fxa-seg-btn fxa-sky-head fxa-sky-toggle sky sky-host sky-labels sky-canvas sky-month sky-tip sky-hint sky-sum sky-src sky-loading is-ready " +
    "term-line visible term-out term-link term-run term-prompt term-cmd term-typed term-cursor term-input term-input-line term-chips term-chip " +
    "term-chips-label term-index-btn term-index-tip term-comment term-dim term-hi term-err term-ok is-live is-focus gh-card-sub t-meta " +
    // late classes from the rest of the page (found by diffing the DOM's class set while scrolling)
    "fas fa-circle-check fa-clock-rotate-left is-scrolled show ui-img-bright xp-globe-labels xp-globe-label " +
    // motion (SplitText) + command palette (fx-b.js)
    "fx-line fx-mask-line-mask is-open cmdk-group cmdk-item cmdk-label cmdk-lock cmdk-meta " +
    "fa-briefcase fa-certificate fa-chart-simple fa-folder fa-folder-open fa-language fa-layer-group fa-pen-nib fa-terminal fa-trophy fa-user";
  document.body.appendChild(n);
  // Tailwind's observer has cached the names once it has run; drop the node so no selector ever
  // matches it (removing nodes adds no new classes, so this does not trigger a rebuild).
  setTimeout(() => n.remove(), 1500);
})();
// Each feature is isolated: one failing never takes the others down
function guard(name, fn) {
  try { fn(); } catch (e) { console.warn("[fx-a] " + name + " disabled:", e); }
}

function el(tag, cls, attrs) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (attrs) for (const k in attrs) {
    if (k === "text") n.textContent = attrs[k];
    else n.setAttribute(k, attrs[k]);
  }
  return n;
}
// Element that follows the site's data-en / data-vi pattern (script.js swaps textContent on toggle)
function i18n(tag, cls, en, vi) {
  const n = el(tag, cls);
  n.dataset.en = en;
  n.dataset.vi = vi;
  n.textContent = tr(en, vi);
  return n;
}
const langWatchers = [];
new MutationObserver(() => langWatchers.forEach((f) => f())).observe(root, { attributes: true, attributeFilter: ["lang"] });
const themeWatchers = [];
let lastDark = isDark();
new MutationObserver(() => {
  const d = isDark();
  if (d === lastDark) return;
  lastDark = d;
  themeWatchers.forEach((f) => f(d));
}).observe(root, { attributes: true, attributeFilter: ["class"] });

// Resolve any CSS colour expression (incl. var(--t-…)) to "rgb(…)" via a hidden probe.
const probe = el("span", "", { "aria-hidden": "true" });
probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
document.body.appendChild(probe);
function cssColor(expr, scope) {
  if (scope && probe.parentNode !== scope) scope.appendChild(probe);
  probe.style.color = "";
  probe.style.color = expr;
  return getComputedStyle(probe).color;
}
function rgbTriplet(str) {
  const m = str.match(/[\d.]+/g) || [0, 0, 0];
  return [+m[0], +m[1], +m[2]];
}

// Small segmented control (radiogroup with roving tabindex, arrow keys)
function segmented(options, label, onPick) {
  const g = el("div", "fxa-seg", { role: "radiogroup" });
  const setLabel = () => g.setAttribute("aria-label", tr(label[0], label[1]));
  setLabel();
  langWatchers.push(setLabel);
  const btns = options.map((o) => {
    const b = i18n("button", "fxa-seg-btn", o.en, o.vi);
    b.type = "button";
    b.dataset.value = o.value;
    b.setAttribute("role", "radio");
    b.addEventListener("click", () => onPick(o.value, true));
    g.appendChild(b);
    return b;
  });
  g.addEventListener("keydown", (e) => {
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    let j = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % btns.length;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + btns.length) % btns.length;
    if (e.key === "Home") j = 0;
    if (e.key === "End") j = btns.length - 1;
    if (j < 0) return;
    e.preventDefault();
    btns[j].focus();
    onPick(btns[j].dataset.value, true);
  });
  g.set = (value) => btns.forEach((b) => {
    const on = b.dataset.value === value;
    b.setAttribute("aria-checked", on ? "true" : "false");
    b.tabIndex = on ? 0 : -1;
  });
  return g;
}

/* ==========================================================================
 * 1. Hero vision mode
 * ========================================================================== */
guard("vision", function vision() {
  const fig = document.querySelector("#about .hero-portrait");
  const frame = fig && fig.querySelector(".hero-portrait-frame");
  const img = frame && frame.querySelector("img");
  if (!img) return;

  // Annotations authored on the 765×1024 source (checked against the photo): face box and the
  // usual 5-point landmarks (eye centres, nose tip, mouth corners), in natural pixels.
  const SRC_W = 765, SRC_H = 1024;
  const FACE = { x0: 203, y0: 222, x1: 577, y1: 634 };
  const KPTS = [[318, 382], [472, 382], [395, 467], [344, 540], [443, 540]];

  frame.classList.add("cv");
  const layer = el("div", "cv-layer", { "aria-hidden": "true" });
  const canvas = el("canvas", "cv-edges");
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "cv-det");
  svg.setAttribute("viewBox", `0 0 ${SRC_W} ${SRC_H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const sv = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const { x0, y0, x1, y1 } = FACE;
  const bw = x1 - x0, bh = y1 - y0, tk = Math.round(Math.min(bw, bh) * 0.12);
  svg.appendChild(sv("rect", { class: "cv-box", x: x0, y: y0, width: bw, height: bh, "vector-effect": "non-scaling-stroke" }));
  svg.appendChild(sv("path", {
    class: "cv-ticks", "vector-effect": "non-scaling-stroke",
    d: `M${x0} ${y0 + tk}V${y0}H${x0 + tk} M${x1 - tk} ${y0}H${x1}V${y0 + tk} M${x1} ${y1 - tk}V${y1}H${x1 - tk} M${x0 + tk} ${y1}H${x0}V${y1 - tk}`,
  }));
  const [le, re, no, ml, mr] = KPTS;
  svg.appendChild(sv("path", {
    class: "cv-mesh", "vector-effect": "non-scaling-stroke",
    d: `M${le[0]} ${le[1]}L${re[0]} ${re[1]}L${no[0]} ${no[1]}Z M${ml[0]} ${ml[1]}L${no[0]} ${no[1]}L${mr[0]} ${mr[1]}Z`,
  }));
  const dots = KPTS.map(([x, y], i) => {
    const c = sv("circle", { class: "cv-kpt", cx: x, cy: y, r: 5, "vector-effect": "non-scaling-stroke" });
    c.style.setProperty("--i", i);
    svg.appendChild(c);
    return c;
  });
  const label = el("span", "cv-label");
  label.innerHTML = '<span class="cv-label-cls">face</span><span class="cv-label-p">0.97</span>'; // box + 5 landmarks = a face detector's output
  label.style.left = (x0 / SRC_W) * 100 + "%";
  label.style.top = (y0 / SRC_H) * 100 + "%";
  layer.append(canvas, svg, label);
  const scan = el("span", "cv-scan", { "aria-hidden": "true" });
  frame.append(layer, scan);

  // Caption: segmented control + live readout (replaces the static name/handle caption)
  let cap = fig.querySelector("figcaption");
  if (!cap) { cap = el("figcaption"); fig.appendChild(cap); }
  cap.className = "cv-bar";
  cap.textContent = "";
  const seg = segmented(
    [{ value: "rgb", en: "RGB", vi: "RGB" }, { value: "edges", en: "Edges", vi: "Biên" }, { value: "detect", en: "Detect", vi: "Nhận diện" }],
    ["Portrait view mode", "Chế độ xem ảnh chân dung"],
    (v, user) => setMode(v, user)
  );
  const readout = el("span", "cv-readout t-meta", { "aria-live": "polite" });
  cap.append(seg, readout);

  // Keep the overlay glued to the rendered (object-fit: cover) image content box
  let scale = 1;
  function place() {
    const W = frame.clientWidth, H = frame.clientHeight;
    if (!W || !H) return;
    const nw = img.naturalWidth || SRC_W, nh = img.naturalHeight || SRC_H;
    scale = Math.max(W / nw, H / nh);
    const dw = nw * scale, dh = nh * scale;
    const pos = (getComputedStyle(img).objectPosition || "50% 0%").split(/\s+/);
    const frac = (v, free) => (v.endsWith("%") ? parseFloat(v) / 100 : free ? parseFloat(v) / free : 0.5);
    const left = (W - dw) * frac(pos[0] || "50%", W - dw);
    const top = (H - dh) * frac(pos[1] || "50%", H - dh);
    Object.assign(layer.style, { left: left + "px", top: top + "px", width: dw + "px", height: dh + "px" });
    const s = (dw / SRC_W) || 1; // viewBox units per CSS px
    dots.forEach((c) => c.setAttribute("r", (W < 300 ? 2.25 : 3) / s));
    if (mode === "edges" && edgeState && Math.abs(edgeState.w - targetEdgeW()) > 24) scheduleEdges(true);
  }
  if ("ResizeObserver" in window) new ResizeObserver(place).observe(frame);
  else window.addEventListener("resize", place);

  // ---------- Edges: Gaussian → Sobel → non-max suppression → hysteresis (Canny) ----------
  const SIGMA = 1.2;
  let edgeState = null, edgeErr = false, edgeJob = 0;
  const targetEdgeW = () => Math.min(1400, Math.round(parseFloat(layer.style.width || "400") * Math.min(window.devicePixelRatio || 1, 2)));

  function canny(gray, w, h) {
    const r = Math.ceil(SIGMA * 2.5), k = [];
    let ks = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * SIGMA * SIGMA)); k.push(v); ks += v; }
    for (let i = 0; i < k.length; i++) k[i] /= ks;
    const tmp = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += gray[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r];
      tmp[y * w + x] = s;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r];
      b[y * w + x] = s;
    }
    const mag = new Float32Array(w * h), dir = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const tl = b[i - w - 1], tc = b[i - w], tr_ = b[i - w + 1], ml = b[i - 1], mr = b[i + 1], bl = b[i + w - 1], bc = b[i + w], br = b[i + w + 1];
      const gx = tr_ + 2 * mr + br - tl - 2 * ml - bl;
      const gy = bl + 2 * bc + br - tl - 2 * tc - tr_;
      mag[i] = Math.hypot(gx, gy);
      const ax = Math.abs(gx), ay = Math.abs(gy);
      dir[i] = ay <= ax * 0.4142 ? 0 : ay >= ax * 2.4142 ? 2 : gx * gy > 0 ? 1 : 3;
    }
    const nms = new Float32Array(w * h);
    const hist = new Uint32Array(256);
    let maxM = 0;
    for (let i = 0; i < mag.length; i++) if (mag[i] > maxM) maxM = mag[i];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, m = mag[i];
      if (m === 0) continue;
      const d = dir[i];
      const o = d === 0 ? 1 : d === 2 ? w : d === 1 ? w + 1 : w - 1;
      if (m >= mag[i - o] && m > mag[i + o]) {
        nms[i] = m;
        hist[Math.min(255, Math.floor((m / maxM) * 255))]++;
      }
    }
    // Adaptive thresholds: keep roughly the strongest 18 % of ridge pixels as seeds
    let total = 0;
    for (let i = 0; i < 256; i++) total += hist[i];
    let acc = 0, hiBin = 255;
    for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= total * 0.18) { hiBin = i; break; } }
    const hi = Math.max(1, (hiBin / 255) * maxM), lo = hi * 0.42;
    const out = new Uint8Array(w * h), stack = [];
    for (let i = 0; i < nms.length; i++) if (nms[i] >= hi) { out[i] = 1; stack.push(i); }
    while (stack.length) {
      const i = stack.pop();
      for (const o of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) {
        const j = i + o;
        if (j > 0 && j < out.length && !out[j] && nms[j] >= lo) { out[j] = 1; stack.push(j); }
      }
    }
    const strength = new Uint8Array(w * h);
    for (let i = 0; i < out.length; i++) if (out[i]) strength[i] = Math.min(255, 70 + Math.round((nms[i] / hi) * 150));
    return strength;
  }

  function computeEdges() {
    const w = targetEdgeW();
    const h = Math.round(w * ((img.naturalHeight || SRC_H) / (img.naturalWidth || SRC_W)));
    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const cx = off.getContext("2d", { willReadFrequently: true });
    cx.drawImage(img, 0, 0, w, h);
    const t0 = performance.now();
    const px = cx.getImageData(0, 0, w, h).data; // throws on file:// (tainted canvas)
    const gray = new Float32Array(w * h);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const strength = canny(gray, w, h);
    return { w, h, strength, ms: Math.round(performance.now() - t0) };
  }

  function paintEdges() {
    if (!edgeState) return;
    const { w, h, strength } = edgeState;
    canvas.width = w; canvas.height = h;
    const cx = canvas.getContext("2d");
    const bg = rgbTriplet(cssColor(isDark() ? "var(--t-bg)" : "var(--t-surface)"));
    const ink = rgbTriplet(cssColor(isDark() ? "var(--t-text-2)" : "var(--t-text)"));
    const id = cx.createImageData(w, h), d = id.data;
    for (let i = 0, j = 0; j < strength.length; i += 4, j++) {
      const a = strength[j] / 255;
      d[i] = bg[0] + (ink[0] - bg[0]) * a;
      d[i + 1] = bg[1] + (ink[1] - bg[1]) * a;
      d[i + 2] = bg[2] + (ink[2] - bg[2]) * a;
      d[i + 3] = 255;
    }
    cx.putImageData(id, 0, 0);
  }

  function scheduleEdges(force) {
    if (edgeErr || (edgeState && !force)) return Promise.resolve(edgeState);
    const job = ++edgeJob;
    return new Promise((res) => {
      const run = () => {
        if (job !== edgeJob) return res(edgeState);
        try {
          edgeState = computeEdges();
          paintEdges();
          debug.edgesMs = edgeState.ms;
        } catch (e) {
          edgeErr = true; // e.g. opened from file:// — the Edges option is withdrawn
          seg.querySelector('[data-value="edges"]').hidden = true;
          if (mode === "edges") setMode("rgb");
        }
        if (mode === "edges") updateReadout();
        res(edgeState);
      };
      const go = () => (img.complete && img.naturalWidth ? run() : img.addEventListener("load", run, { once: true }));
      if (force || mode === "edges" || !window.requestIdleCallback) setTimeout(go, 0);
      else requestIdleCallback(go, { timeout: 2500 });
    });
  }
  themeWatchers.push(paintEdges);

  // ---------- Modes ----------
  let mode = "rgb";
  function updateReadout() {
    const nw = img.naturalWidth || SRC_W, nh = img.naturalHeight || SRC_H;
    if (mode === "rgb") readout.textContent = `rgb · ${nw}×${nh}`;
    else if (mode === "edges") readout.textContent = edgeState ? `canny σ${SIGMA} · ${edgeState.ms} ms` : "canny · …";
    else readout.textContent = `1 face · ${KPTS.length} kpts`;
  }
  function play() {
    frame.classList.remove("cv-play");
    void frame.offsetWidth; // restart the one-shot CSS sequence
    if (!reduced()) frame.classList.add("cv-play");
  }
  function setMode(v, user) {
    if (v === "edges" && edgeErr) v = "rgb";
    const changed = v !== mode;
    mode = v;
    frame.dataset.cv = v;
    seg.set(v);
    updateReadout();
    if (v === "edges") scheduleEdges();
    if (v === "detect" && (changed || !user)) play();
    debug.visionMode = v;
  }
  debug.setVisionMode = setMode;
  frame.addEventListener("animationend", (e) => { if (e.animationName === "cv-scan") frame.classList.remove("cv-play"); });

  setMode("rgb");
  place();
  img.addEventListener("load", () => { place(); updateReadout(); });
  // First view: the detector runs once over the photo, then the annotation stays.
  const start = () => {
    setMode("detect");
    scheduleEdges(); // idle pre-compute so switching to Edges is instant
  };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const delay = root.classList.contains("no-loader") ? 350 : 750; // let the preloader clear first
      const go = () => setTimeout(start, delay);
      if (img.complete) go(); else img.addEventListener("load", go, { once: true });
    }, { threshold: 0.35 });
    io.observe(frame);
  } else start();
});

/* ==========================================================================
 * 2. Contribution skyline (three.js) with 2D grid toggle
 * ========================================================================== */
guard("skyline", function skyline() {
  const card = document.querySelector("#github-stats .gh-card--chart");
  const wrap = card && card.querySelector(".gh-chart-wrap");
  if (!wrap) return;
  const API = "https://github-contributions-api.jogruber.de/v4/Kietnehi?y=last";
  const SNAPSHOT = "data/contributions.json";
  const CACHE_KEY = "fxa-contrib-v1";
  const TTL = 6 * 60 * 60 * 1000;
  const state = (debug.sky = { frames: 0, view: "grid", status: "idle", source: null });

  const hasWebGL = (() => {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  })();

  // ---------- data ----------
  const valid = (d) => d && Array.isArray(d.contributions) && d.contributions.length > 300 &&
    d.contributions.every((c) => typeof c.date === "string" && typeof c.count === "number");
  async function fetchJSON(url, ms) {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = ctl && setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, ctl ? { signal: ctl.signal } : {});
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function loadData() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (e) { /* ignore */ }
    if (cached && valid(cached.data) && Date.now() - cached.at < TTL) return { data: cached.data, source: "live", at: cached.at };
    try {
      const d = await fetchJSON(API, 7000);
      if (!valid(d)) throw new Error("bad payload");
      const data = { total: d.total, contributions: d.contributions };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch (e) { /* quota */ }
      return { data, source: "live", at: Date.now() };
    } catch (e) { /* fall through */ }
    if (cached && valid(cached.data)) return { data: cached.data, source: "cache", at: cached.at };
    const s = await fetchJSON(SNAPSHOT, 5000);
    if (!valid(s)) throw new Error("no contribution data");
    return { data: s, source: "snapshot", at: Date.parse(s.snapshot) || 0 };
  }
  // Week columns (Sunday-first, like GitHub) × weekday rows
  function shape(data) {
    const days = data.contributions.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    const first = new Date(days[0].date + "T00:00:00Z").getUTCDay();
    let max = 0, best = days[0], total = 0;
    const cells = days.map((d, i) => {
      max = Math.max(max, d.count);
      total += d.count;
      if (d.count > best.count) best = d;
      const k = i + first;
      return { date: d.date, count: d.count, level: d.level | 0, week: Math.floor(k / 7), dow: k % 7 };
    });
    const weeks = cells[cells.length - 1].week + 1;
    const lastYear = data.total && typeof data.total.lastYear === "number" ? data.total.lastYear : total;
    return { cells, weeks, max: Math.max(1, max), best, total: lastYear };
  }
  // Cached Intl formatters: toLocaleDateString builds a new one per call (~1 ms each)
  const fmtCache = new Map();
  const fmtDate = (iso, opts) => {
    const loc = lang() === "vi" ? "vi-VN" : "en-GB", key = loc + JSON.stringify(opts);
    let f = fmtCache.get(key);
    if (!f) fmtCache.set(key, (f = new Intl.DateTimeFormat(loc, Object.assign({ timeZone: "UTC" }, opts))));
    return f.format(new Date(iso + "T00:00:00Z"));
  };

  // ---------- chrome: toggle, stage, foot summary ----------
  const head = card.querySelector(".gh-card-head");
  head.classList.add("fxa-sky-head");
  const toggle = segmented(
    [{ value: "3d", en: "3D", vi: "3D" }, { value: "grid", en: "Grid", vi: "Lưới" }],
    ["Contribution chart view", "Kiểu hiển thị biểu đồ đóng góp"],
    (v) => setView(v)
  );
  toggle.classList.add("fxa-sky-toggle");
  head.appendChild(toggle);

  const stage = el("div", "sky");
  const host = el("div", "sky-host");
  const labels = el("div", "sky-labels", { "aria-hidden": "true" });
  const tip = el("div", "sky-tip", { "aria-hidden": "true", role: "presentation" });
  const tipB = document.createTextNode(""), tipD = document.createTextNode("");
  tip.append(el("b"), el("span"));
  tip.firstChild.appendChild(tipB);
  tip.lastChild.appendChild(tipD);
  const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const hint = coarse
    ? i18n("p", "sky-hint t-meta", "Swipe to orbit · tap a day", "Vuốt ngang để xoay · chạm một ngày")
    : i18n("p", "sky-hint t-meta", "Drag to orbit · hover a day", "Kéo để xoay · rê chuột vào một ngày");
  stage.append(host, labels, tip);
  wrap.insertBefore(stage, wrap.firstChild);
  // Interaction hint sits with the card's subtitle (3D view only), not floating over the chart
  hint.className = "gh-card-sub sky-hint";
  head.insertBefore(hint, toggle);

  const foot = card.querySelector(".gh-card-foot");
  const summary = el("p", "sky-sum t-meta", { "aria-live": "polite" });
  if (foot) foot.insertBefore(summary, foot.firstChild);

  let view = "grid", armed = false, scene = null, sceneLoading = null;
  function setView(v) {
    view = v;
    state.view = v;
    card.dataset.view = v;
    toggle.set(v);
    if (v === "3d" && armed) ensureScene();
    if (scene) scene.kick();
  }
  if (!hasWebGL) {
    toggle.hidden = true;
    setView("grid");
  } else {
    // Reduced motion, weak hardware, data saver or a phone-sized screen → start on the 2D grid
    // (three.js is then never downloaded); the 3D view stays one tap away.
    const lowEnd = (() => {
      try {
        const n = navigator, c = n.connection || {};
        return (n.hardwareConcurrency || 8) <= 4 || (n.deviceMemory || 8) <= 4 || !!c.saveData ||
          /2g$/.test(c.effectiveType || "") || matchMedia("(max-width: 639.98px)").matches;
      } catch (e) { return false; }
    })();
    state.lowEnd = lowEnd;
    setView(reduced() || lowEnd ? "grid" : "3d");
  }

  let shaped = null, source = null;
  function renderSummary() {
    if (!shaped) return;
    const n = shaped.total.toLocaleString("en-US");
    const b = shaped.best;
    const when = fmtDate(b.date, { day: "numeric", month: "short" }); // the window is one year: no year needed
    const src = source.source === "live" ? tr("live", "trực tiếp")
      : tr("snapshot ", "bản lưu ") + (source.at ? fmtDate(new Date(source.at).toISOString().slice(0, 10), { day: "numeric", month: "short", year: "numeric" }) : "");
    summary.innerHTML = "";
    const strong = el("b", "", { text: n });
    // "in the last year" keeps this distinct from the all-time total in the streak card
    summary.append(strong, document.createTextNode(tr(" contributions in the last year · peak " + b.count + " on ", " lượt đóng góp trong năm qua · cao nhất " + b.count + " vào ") + when));
    const s = el("span", "sky-src", { text: src });
    s.dataset.state = source.source;
    summary.append(s);
    if (scene) scene.describe();
  }
  langWatchers.push(renderSummary);

  let dataPromise = null;
  function data() {
    if (!dataPromise) dataPromise = loadData().then((r) => {
      source = r;
      state.source = r.source;
      shaped = shape(r.data);
      renderSummary();
      return shaped;
    });
    return dataPromise;
  }

  // ---------- scene ----------
  function ensureScene() {
    if (scene || sceneLoading || !hasWebGL) return sceneLoading;
    card.classList.add("sky-loading");
    state.status = "loading";
    sceneLoading = Promise.all([
      import("three"),
      import("three/addons/controls/OrbitControls.js"),
      data(),
    ]).then(([THREE, oc, d]) => buildScene(THREE, oc.OrbitControls, d)).then((built) => {
      scene = built;
      card.classList.remove("sky-loading");
      state.status = "ready";
      return scene;
    }).catch((err) => {
      // CDN or data unavailable → the 2D grid is the experience
      console.warn("[fx-a] skyline unavailable:", err && err.message);
      card.classList.remove("sky-loading");
      state.status = "failed";
      toggle.hidden = true;
      setView("grid");
    });
    return sceneLoading;
  }

  // Yield to the browser between the heavy steps (context creation ~35 ms, fit + first layout
  // ~30 ms, program creation ~20 ms) so arriving at the section is a few short tasks, not one stall.
  const yieldTask = () => new Promise((r) => (window.scheduler && scheduler.yield ? scheduler.yield().then(r) : setTimeout(r, 0)));
  async function buildScene(THREE, OrbitControls, D) {
    const { cells, weeks, max } = D;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    // Shader logs are only read on failure; checking them forces a synchronous compile wait
    renderer.debug.checkShaderErrors = false;
    await yieldTask();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.className = "sky-canvas";
    canvas.setAttribute("role", "img");
    canvas.tabIndex = -1;
    host.appendChild(canvas);

    const sc = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
    // Physically based light units (r155+): ×π so a lit top face shows its CSS colour ≈ 1:1
    const ambient = new THREE.AmbientLight(0xffffff, 0.55 * Math.PI);
    const sun = new THREE.DirectionalLight(0xffffff, 0.6 * Math.PI);
    sun.position.set(-18, 40, 26);
    sc.add(ambient, sun);

    // Geometry: ~371 bars as ONE InstancedMesh on a thin base plate
    const GAP = 1, BAR = 0.74, PAD = 0.7, MAXH = 7.5;
    const plateW = weeks * GAP + PAD, plateD = 7 * GAP + PAD;
    const xOf = (w) => (w - (weeks - 1) / 2) * GAP;
    const zOf = (d) => (d - 3) * GAP;
    const hOf = (c) => (c.count === 0 ? 0.06 : 0.28 + MAXH * Math.sqrt(c.count / max));

    const plateMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(plateW, 0.36, plateD), plateMat);
    plate.position.y = -0.18;
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x999999 });
    const plateEdges = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), edgeMat);
    plateEdges.position.copy(plate.position);
    // month ticks on the front edge of the plate
    const tickPts = [];
    const months = [];
    cells.forEach((c, i) => {
      if (c.date.slice(8) === "01" || i === 0) {
        if (c.date.slice(8) === "01") {
          const x = xOf(c.week) - GAP / 2;
          tickPts.push(x, 0.001, plateD / 2, x, 0.001, plateD / 2 + 0.9);
        }
        if (c.date.slice(8) === "01") months.push({ week: c.week, date: c.date });
      }
    });
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(tickPts, 3));
    const ticks = new THREE.LineSegments(tickGeo, edgeMat);
    ticks.position.y = -0.36;
    sc.add(plate, plateEdges, ticks);

    const barGeo = new THREE.BoxGeometry(BAR, 1, BAR);
    barGeo.translate(0, 0.5, 0);
    const barMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const bars = new THREE.InstancedMesh(barGeo, barMat, cells.length);
    bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sc.add(bars);
    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(1, 1, 1);
    const heights = cells.map(hOf);
    function setHeights(p) { // p: 0..1 intro progress (left → right wave)
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const local = Math.min(1, Math.max(0, (p * 1.6 - (c.week / weeks) * 0.6)));
        const e = 1 - Math.pow(1 - local, 3);
        pos.set(xOf(c.week), 0, zOf(c.dow));
        scl.set(1, Math.max(0.001, heights[i] * e), 1);
        m4.compose(pos, quat, scl);
        bars.setMatrixAt(i, m4);
      }
      bars.instanceMatrix.needsUpdate = true;
    }

    // Colours from CSS variables (theme-aware, live)
    let palette = null;
    const col = new THREE.Color();
    function readPalette() {
      const v = (name) => new THREE.Color().setStyle(cssColor(`var(${name})`, card));
      palette = {
        lv: [0, 1, 2, 3, 4].map((i) => v(`--fxa-sky-${i}`)),
        plate: v("--fxa-sky-plate"),
        edge: v("--fxa-sky-edge"),
        hover: v("--fxa-sky-hover"),
      };
      plateMat.color.copy(palette.plate);
      edgeMat.color.copy(palette.edge);
      for (let i = 0; i < cells.length; i++) bars.setColorAt(i, i === hovered ? palette.hover : palette.lv[Math.min(4, cells[i].level)]);
      bars.instanceColor.needsUpdate = true;
      ambient.intensity = (isDark() ? 0.5 : 0.55) * Math.PI;
      sun.intensity = (isDark() ? 0.75 : 0.6) * Math.PI;
    }
    let hovered = -1;
    readPalette();
    setHeights(reduced() ? 1 : 0);

    // Camera + controls (orbit only: no zoom, no pan)
    const target = new THREE.Vector3(0, 1.2, 0);
    // The hero angle depends on the stage: wide stages get a gentle three-quarter view, narrow
    // (phone) stages a steeper, more rotated one so the 53-week plate reads as a block, not a sliver.
    let BASE_AZ = -0.42, POLAR = 1.0, SWAY = 0.2;
    const controls = new OrbitControls(cam, canvas);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.6;
    controls.target.copy(target);
    function setLimits() {
      controls.minPolarAngle = Math.max(0.5, POLAR - 0.35);
      controls.maxPolarAngle = Math.min(1.3, POLAR + 0.25);
      controls.minAzimuthAngle = BASE_AZ - 0.5;
      controls.maxAzimuthAngle = BASE_AZ + 0.5;
    }
    const R = 80;
    const placeCam = (az, polar) => {
      cam.position.set(
        target.x + R * Math.sin(polar) * Math.sin(az),
        target.y + R * Math.cos(polar),
        target.z + R * Math.sin(polar) * Math.cos(az)
      );
      cam.lookAt(target);
      cam.updateMatrixWorld();
    };
    // Vertical drags scroll the page on touch screens; horizontal drags orbit
    canvas.style.touchAction = "pan-y";

    // Fit: silhouette points = plate corners, month-label anchors and the top corners of every
    // bar that matters. The frustum is fitted to their projected bounds over the whole idle sway,
    // so the chart fills the stage without ever clipping while it sways.
    const pts = [];
    for (const x of [-plateW / 2, plateW / 2]) for (const y of [-0.36, 0]) for (const z of [-plateD / 2, plateD / 2 + 1.6]) pts.push(new THREE.Vector3(x, y, z));
    cells.forEach((c, i) => {
      if (heights[i] < 0.5) return;
      for (const dx of [-BAR / 2, BAR / 2]) for (const dz of [-BAR / 2, BAR / 2]) pts.push(new THREE.Vector3(xOf(c.week) + dx, heights[i], zOf(c.dow) + dz));
    });
    const tv = new THREE.Vector3();
    function bounds(az, polar, sway) {
      const bb = [Infinity, -Infinity, Infinity, -Infinity];
      for (const a of [az - sway, az - sway / 2, az, az + sway / 2, az + sway]) {
        placeCam(a, polar);
        for (const p of pts) {
          tv.copy(p).applyMatrix4(cam.matrixWorldInverse);
          if (tv.x < bb[0]) bb[0] = tv.x;
          if (tv.x > bb[1]) bb[1] = tv.x;
          if (tv.y < bb[2]) bb[2] = tv.y;
          if (tv.y > bb[3]) bb[3] = tv.y;
        }
      }
      return bb;
    }
    // Stage pixel padding: month labels hang ~14px below their anchor
    const PAD_X = 10, PAD_T = 8, PAD_B = 18;
    const scaleFor = (bb, w, h) => Math.min((w - 2 * PAD_X) / (bb[1] - bb[0]), (h - PAD_T - PAD_B) / (bb[3] - bb[2]));
    const autoHeight = () => window.matchMedia && matchMedia("(max-width: 1023.98px)").matches;
    let W = 0, H = 0, lastW = 0, fitted = null, baseBB = null;
    function applyFrustum(bb) {
      const s = scaleFor(bb, W, H);
      const cx = (bb[0] + bb[1]) / 2;
      const top = bb[3] + (PAD_T + ((H - PAD_T - PAD_B) - (bb[3] - bb[2]) * s) / 2) / s;
      cam.left = cx - W / 2 / s; cam.right = cx + W / 2 / s;
      cam.top = top; cam.bottom = top - H / s;
      cam.zoom = 1;
      cam.updateProjectionMatrix();
    }
    // While the user orbits away from the hero angle, widen the frame just enough to keep the
    // whole plate in view (union with the resting fit, so the idle sway never "breathes").
    const curBB = [0, 0, 0, 0];
    function frameCurrent() {
      if (!baseBB) return;
      cam.updateMatrixWorld();
      curBB[0] = baseBB[0]; curBB[1] = baseBB[1]; curBB[2] = baseBB[2]; curBB[3] = baseBB[3];
      let grew = false;
      for (const p of pts) {
        tv.copy(p).applyMatrix4(cam.matrixWorldInverse);
        if (tv.x < curBB[0]) { curBB[0] = tv.x; grew = true; }
        if (tv.x > curBB[1]) { curBB[1] = tv.x; grew = true; }
        if (tv.y < curBB[2]) { curBB[2] = tv.y; grew = true; }
        if (tv.y > curBB[3]) { curBB[3] = tv.y; grew = true; }
      }
      if (grew || framedWide) applyFrustum(curBB);
      framedWide = grew;
    }
    let framedWide = false;
    function resize() {
      W = host.clientWidth;
      if (!W) return;
      let bb;
      if (autoHeight()) {
        // Card spans the full row: the stage height follows the chart, no empty band
        if (W < 560) { BASE_AZ = -0.66; POLAR = 0.9; SWAY = 0.12; }
        else { BASE_AZ = -0.46; POLAR = 0.98; SWAY = 0.18; }
        bb = bounds(BASE_AZ, POLAR, SWAY);
        const s = (W - 2 * PAD_X) / (bb[1] - bb[0]);
        const want = Math.round(Math.min(380, Math.max(180, (bb[3] - bb[2]) * s + PAD_T + PAD_B)));
        if (Math.abs(stage.offsetHeight - want) > 1) stage.style.height = want + "px";
      } else {
        // Card is stretched by the grid row: pick the azimuth that fills the stage best
        stage.style.height = "";
        POLAR = 1.0; SWAY = 0.18;
        const h0 = host.clientHeight;
        let best = -1;
        for (let a = -0.3; a >= -0.72; a -= 0.06) {
          const cand = bounds(a, POLAR, SWAY);
          const s = scaleFor(cand, W, h0);
          if (s > best + 1e-6) { best = s; BASE_AZ = a; bb = cand; }
        }
      }
      H = host.clientHeight;
      if (!H) return;
      renderer.setSize(W, H, false);
      baseBB = bb;
      applyFrustum(bb);
      setLimits();
      const changed = !fitted || fitted.az !== BASE_AZ || fitted.polar !== POLAR || W !== lastW;
      fitted = { az: BASE_AZ, polar: POLAR };
      lastW = W;
      if (changed && !dragging) placeCam(BASE_AZ, POLAR);
      controls.update();
      needsRender = true;
      kick();
    }
    placeCam(BASE_AZ, POLAR);
    setLimits();
    controls.update();

    // Month labels projected from the plate's front edge (HTML, crisp Geist Mono)
    const monthEls = months.map((m) => {
      const s = el("span", "sky-month");
      s.style.opacity = "0"; // hidden until the first frame has positioned it
      labels.appendChild(s);
      return { el: s, v: new THREE.Vector3(xOf(m.week) - GAP / 2 + 0.15, -0.36, plateD / 2 + 1.6), date: m.date };
    });
    // en-GB gives "Sept"; keep every label three letters so the rhythm stays even
    // Vietnamese: compact "T1"…"T12" (the usual short form; "Tháng 12" would collide)
    function nameMonths() {
      monthEls.forEach((m) => {
        m.el.textContent = lang() === "vi" ? "T" + (+m.date.slice(5, 7)) : fmtDate(m.date, { month: "short" }).slice(0, 3);
        m.w = 0; // re-measured on next placement
      });
    }
    nameMonths();
    const pv = new THREE.Vector3();
    function placeLabels() {
      let lastX = -1e9;
      // Narrow stages: every other month (regular rhythm), then a collision check
      const step = W < 560 ? 2 : 1, minGap = 28;
      const off = (monthEls.length - 1) % step; // keep the most recent month labelled
      monthEls.forEach((m, i) => {
        pv.copy(m.v).project(cam);
        const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H;
        if (!m.w) m.w = m.el.offsetWidth || 24;
        const show = (i - off) % step === 0 && x - lastX > minGap && x > 4 && x + m.w < W - 4 && y < H - 10;
        m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        m.el.style.opacity = show ? "" : "0";
        if (show) lastX = x;
      });
    }

    // Hover / tap → tooltip
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let pointer = null, dragging = false, downAt = null;
    function pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      const hit = ray.intersectObject(bars, false)[0];
      return hit ? hit.instanceId : -1;
    }
    function setHover(i, clientX, clientY) {
      if (i !== hovered) {
        const prev = hovered;
        hovered = i;
        if (prev >= 0) bars.setColorAt(prev, palette.lv[Math.min(4, cells[prev].level)]);
        if (i >= 0) bars.setColorAt(i, palette.hover);
        bars.instanceColor.needsUpdate = true;
        needsRender = true;
        kick();
      }
      if (i < 0) { delete tip.dataset.on; canvas.style.cursor = "grab"; return; }
      canvas.style.cursor = "pointer";
      // Text-node updates only (characterData): no childList/class mutations per pointer move,
      // which the Tailwind CDN observer would answer with a full-document class scan.
      const c = cells[i], n = c.count;
      const key = i + lang();
      if (tip.dataset.key !== key) {
        tip.dataset.key = key;
        tipB.data = n === 0 ? tr("No contributions", "Không có đóng góp") : n + " " + tr(n === 1 ? "contribution" : "contributions", "lượt đóng góp");
        tipD.data = fmtDate(c.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      }
      const r = stage.getBoundingClientRect();
      let x = clientX - r.left, y = clientY - r.top;
      tip.dataset.on = "";
      const tw = tip.offsetWidth;
      x = Math.min(Math.max(x - tw / 2, 4), r.width - tw - 4);
      tip.style.transform = `translate(${x}px, ${Math.max(4, y - tip.offsetHeight - 14)}px)`;
    }
    canvas.addEventListener("pointermove", (e) => {
      pointer = e;
      if (dragging || e.buttons) return;
      setHover(pick(e.clientX, e.clientY), e.clientX, e.clientY);
    });
    canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", (e) => {
      // tap (no drag) on touch → show that day's tooltip
      if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) setHover(pick(e.clientX, e.clientY), e.clientX, e.clientY);
      downAt = null;
    });
    canvas.addEventListener("pointerleave", () => { if (!dragging) setHover(-1); });

    // Idle motion: a slow ping-pong sway (3°/s) around the hero angle; pauses while the user orbits.
    let idleTimer = 0, swayDir = 1;
    const motion = () => !reduced();
    controls.autoRotate = motion();
    controls.autoRotateSpeed = 0.5;
    controls.addEventListener("start", () => {
      dragging = true;
      controls.autoRotate = false;
      clearTimeout(idleTimer);
      delete tip.dataset.on;
      canvas.style.cursor = "grabbing";
      kick();
    });
    controls.addEventListener("end", () => {
      dragging = false;
      canvas.style.cursor = "grab";
      clearTimeout(idleTimer);
      if (motion()) idleTimer = setTimeout(() => { controls.autoRotate = true; kick(); }, 3000);
    });
    controls.addEventListener("change", () => { needsRender = true; kick(); });

    // Render loop: only while visible + tab shown + 3D view; ~30 fps when only idling; stops when static
    let raf = 0, last = 0, lastDraw = 0, visible = false, needsRender = true;
    let introStart = reduced() ? -1 : null;
    // Shaders compile in parallel (KHR_parallel_shader_compile) before the first frame, so
    // arriving at the section never costs a 100 ms+ main-thread stall.
    let compiled = !renderer.compileAsync;
    function running() { return compiled && visible && !document.hidden && view === "3d"; }
    function draw(now) {
      frameCurrent();
      renderer.render(sc, cam);
      placeLabels();
      state.frames++;
      lastDraw = now;
      needsRender = false;
    }
    function loop(now) {
      raf = 0;
      if (!running()) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      let busy = false;
      if (introStart === null) introStart = now;
      if (introStart >= 0) {
        const p = Math.min(1, (now - introStart) / 1100);
        setHeights(p);
        busy = true;
        if (p >= 1) introStart = -1;
      }
      if (controls.autoRotate) {
        const az = controls.getAzimuthalAngle();
        if (az > BASE_AZ + SWAY) swayDir = -1;
        else if (az < BASE_AZ - SWAY) swayDir = 1;
        controls.autoRotateSpeed = -0.5 * swayDir; // OrbitControls: positive speed decreases the azimuth
      }
      const moved = controls.update(dt);
      const idleOnly = !busy && !dragging && controls.autoRotate;
      // controls.update() fires "change" → kick(), which may already have queued the next frame.
      // Always go through schedule() so there is never more than one pending rAF (no runaway loop).
      if (busy || dragging || moved || needsRender) {
        if (!(idleOnly && now - lastDraw < 30)) draw(now);
        schedule();
      } else if (controls.autoRotate) {
        schedule();
      } else {
        last = 0; // fully static: no frames until something changes
      }
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(loop); }
    function kick() {
      if (!raf && running()) { last = 0; raf = requestAnimationFrame(loop); }
    }
    state.running = () => !!raf;

    const io = new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting);
      if (visible) kick();
    }, { threshold: 0 });
    io.observe(stage);
    document.addEventListener("visibilitychange", kick);
    const ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(host); else window.addEventListener("resize", resize);
    resize();

    themeWatchers.push(() => { readPalette(); needsRender = true; kick(); });
    const onReduce = () => { controls.autoRotate = motion(); kick(); };
    if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", onReduce);

    function describe() {
      const b = D.best;
      canvas.setAttribute("aria-label", tr(
        `3D chart of ${D.total.toLocaleString("en-US")} GitHub contributions over the last year, one bar per day; busiest day ${fmtDate(b.date, { day: "numeric", month: "long", year: "numeric" })} with ${b.count}.`,
        `Biểu đồ 3D gồm ${D.total.toLocaleString("en-US")} lượt đóng góp GitHub trong năm qua, mỗi cột là một ngày; ngày cao nhất ${fmtDate(b.date, { day: "numeric", month: "long", year: "numeric" })} với ${b.count}.`
      ));
      nameMonths();
      needsRender = true;
      kick();
    }
    describe();

    function dispose() {
      cancelAnimationFrame(raf); raf = 0;
      io.disconnect(); if (ro) ro.disconnect();
      controls.dispose();
      [barGeo, plate.geometry, plateEdges.geometry, tickGeo].forEach((g) => g.dispose());
      [barMat, plateMat, edgeMat].forEach((m) => m.dispose());
      bars.dispose();
      renderer.dispose();
      canvas.remove();
      labels.textContent = "";
    }
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      dispose();
      scene = null;
      toggle.hidden = true;
      setView("grid");
    });
    window.addEventListener("pagehide", (e) => { if (!e.persisted) dispose(); });

    if (!compiled) {
      yieldTask().then(() => renderer.compileAsync(sc, cam)).catch(() => {}).then(() => {
        compiled = true;
        kick();
      });
    }
    stage.classList.add("is-ready");
    return { kick, describe, dispose };
  }

  // Lazy: nothing (no three.js download, no data fetch) until the card approaches the viewport.
  // Two stages: ~1.5 screens away, fetch + evaluate three.js and the data while the visitor is
  // still reading the terminal (module evaluation is the biggest single task); 400px away, build.
  if ("IntersectionObserver" in window) {
    const pre = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      pre.disconnect();
      if (!hasWebGL || view !== "3d") return;
      const go = () => { import("three").then(() => import("three/addons/controls/OrbitControls.js")).catch(() => {}); data().catch(() => {}); };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 800 }); else setTimeout(go, 0);
    }, { rootMargin: "1400px 0px" });
    pre.observe(card);
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      armed = true;
      data().catch(() => {});
      if (view === "3d") ensureScene();
    }, { rootMargin: "400px 0px" });
    io.observe(card);
  } else { armed = true; if (view === "3d") ensureScene(); }
});

/* ==========================================================================
 * 3. Interactive terminal
 * ========================================================================== */
guard("terminal", function terminal() {
  const term = document.getElementById("mac-terminal");
  const body = document.getElementById("terminal-body");
  if (!term || !body) return;
  const PROMPT = "kietnehi@macbook ~ % ";
  const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const EMAIL = "truongquockiet1211@gmail.com";
  const links = {
    github: "https://github.com/Kietnehi",
    linkedin: "https://www.linkedin.com/in/kiet-truong-63b302306/",
    instagram: "https://www.instagram.com/kitnehi_18/",
  };
  const cvUrl = () => (document.getElementById("cv-btn") || {}).href || "https://drive.google.com/file/d/13rMXqdTaWGxyvgZjSiBm9p6eP9Vc_yzO/view?usp=drive_link";
  const txt = (s) => (s || "").replace(/\s+/g, " ").trim();

  // ---------- output helpers ----------
  let inputLine = null;
  function line(parts, cls) {
    const div = el("div", "term-line visible" + (cls ? " " + cls : ""));
    (Array.isArray(parts) ? parts : [parts]).forEach((p) => {
      if (p == null) return;
      if (typeof p === "string") p = { t: p };
      if (p.href) {
        const a = el("a", "term-out term-link" + (p.c ? " " + p.c : ""), { href: p.href, text: p.t });
        if (/^https?:/.test(p.href)) { a.target = "_blank"; a.rel = "noopener"; }
        div.appendChild(a);
      } else if (p.run) {
        const b = el("button", "term-out term-run", { type: "button", text: p.t });
        b.addEventListener("click", (e) => { e.stopPropagation(); runTyped(p.run); });
        div.appendChild(b);
      } else {
        div.appendChild(el("span", p.c ? "term-out " + p.c : "term-out", { text: p.t }));
      }
    });
    if (!div.childNodes.length) div.innerHTML = "&nbsp;";
    body.insertBefore(div, inputLine);
    return div;
  }
  const blank = () => line([]);
  const pad = (s, n) => (s.length >= n ? s + " " : s + " ".repeat(n - s.length));
  const narrow = () => body.clientWidth < 420;
  function echo(cmd) {
    line([{ t: PROMPT, c: "term-prompt" }, { t: cmd, c: "term-cmd" }]);
  }

  // ---------- content (read from the page so it never drifts) ----------
  function projectsList() {
    return Array.from(document.querySelectorAll("#projects .project-card")).map((c) => {
      const a = c.querySelector(".pc-foot a[href], a[href]");
      return { title: txt((c.querySelector("h3") || {}).textContent), url: a ? a.href : links.github };
    }).filter((p) => p.title);
  }
  function skillsList() {
    return Array.from(document.querySelectorAll("#skills .sk-row")).map((r) => ({
      cat: txt((r.querySelector("h3") || {}).textContent),
      items: Array.from(r.querySelectorAll(".sk-item")).map((i) => txt(i.textContent)),
    })).filter((r) => r.cat);
  }
  function experienceList() {
    const rows = Array.from(document.querySelectorAll("#experiences .xp-row"));
    const list = rows.map((r) => ({
      company: txt((r.querySelector(".xp-title h3, h3") || {}).textContent),
      role: txt((r.querySelector(".xp-title p") || {}).textContent),
      when: txt((r.querySelector(".xp-status") || {}).textContent),
      desc: txt((r.querySelector(".xp-desc") || {}).textContent),
      offices: Array.from(r.querySelectorAll(".xp-offices li")).map((li) => txt(li.textContent)),
    })).filter((x) => x.company);
    return list.length ? list : [{ company: "IGS Group VietNam", role: "FullStack Software Developer", when: "22/06/2026 - Present", desc: "", offices: [] }];
  }

  const HELP = [
    ["help", "list commands", "danh sách lệnh"],
    ["whoami", "who is this", "tôi là ai"],
    ["about", "short bio", "giới thiệu ngắn"],
    ["skills", "tech stack by category", "công nghệ theo nhóm"],
    ["projects [n]", "list projects · open #n", "danh sách dự án · mở #n"],
    ["experience", "where I work", "nơi tôi làm việc"],
    ["contact", "how to reach me", "cách liên hệ"],
    ["socials", "GitHub, LinkedIn, Instagram", "GitHub, LinkedIn, Instagram"],
    ["cv", "open my CV", "mở CV"],
    ["theme [dark|light]", "switch theme", "đổi giao diện"],
    ["lang [en|vi]", "switch language", "đổi ngôn ngữ"],
    ["history", "previous commands", "lệnh đã nhập"],
    ["clear", "clear the screen", "xoá màn hình"],
  ];

  const cmds = {
    help() {
      line({ t: coarse ? tr("Available commands (tap one to run it):", "Các lệnh có sẵn (chạm để chạy):")
        : tr("Available commands (Tab completes, ↑/↓ for history):", "Các lệnh có sẵn (Tab để gợi ý, ↑/↓ xem lịch sử):"), c: "term-comment" });
      const w = narrow() ? 13 : 20;
      HELP.forEach(([c, en, vi]) => {
        const name = narrow() ? c.split(" ")[0] : c;
        line([{ t: "  " }, { t: name, run: c.split(" ")[0] }, { t: " ".repeat(Math.max(1, w - name.length)) }, { t: tr(en, vi), c: "term-dim" }]);
      });
      line({ t: tr("  …and a few hidden ones.", "  …và vài lệnh ẩn."), c: "term-comment" });
    },
    whoami() {
      line([{ t: "Truong Phu Kiet", c: "term-hi" }, { t: tr("  —  AI / ML Engineer & Computer Vision Enthusiast", "  —  Kỹ sư AI / ML & đam mê Thị giác máy tính"), c: "term-comment" }]);
    },
    about() {
      const bio = txt((document.getElementById("hero-desc") || {}).textContent);
      const parts = bio.split(/(?<=\.)\s+/);
      parts.forEach((s) => line([{ t: "- ", c: "term-dim" }, { t: s }]));
      line([{ t: "- ", c: "term-dim" }, { t: tr("Based in Ho Chi Minh City · open to collaboration", "Sống tại TP. Hồ Chí Minh · sẵn sàng hợp tác") }]);
    },
    skills() {
      const s = skillsList();
      if (!s.length) return line(tr("skills/: empty", "skills/: trống"));
      s.forEach((r) => {
        line({ t: r.cat, c: "term-hi" });
        line([{ t: "  " }, { t: r.items.join(" · "), c: "term-dim" }]);
      });
    },
    projects(args) {
      const list = projectsList();
      const n = parseInt(args[0], 10);
      if (args[0] && !isNaN(n)) {
        const p = list[n - 1];
        if (!p) return line({ t: tr(`projects: no project #${n} (1–${list.length})`, `projects: không có dự án #${n} (1–${list.length})`), c: "term-err" });
        line([{ t: tr("opening ", "đang mở "), c: "term-dim" }, { t: p.title, c: "term-hi" }, { t: " → ", c: "term-dim" }, { t: p.url.replace(/^https?:\/\//, ""), href: p.url }]);
        window.open(p.url, "_blank", "noopener");
        return;
      }
      if (args[0]) { // fuzzy: projects yolo
        const q = args.join(" ").toLowerCase();
        const i = list.findIndex((p) => p.title.toLowerCase().includes(q));
        if (i >= 0) return cmds.projects([String(i + 1)]);
        return line({ t: tr(`projects: nothing matches "${q}"`, `projects: không tìm thấy "${q}"`), c: "term-err" });
      }
      line({ t: tr(`${list.length} projects · type "projects <n>" or click a title to open`, `${list.length} dự án · gõ "projects <n>" hoặc bấm tên để mở`), c: "term-comment" });
      list.forEach((p, i) => line([{ t: String(i + 1).padStart(3, " ") + "  ", c: "term-dim" }, { t: p.title, href: p.url }]));
    },
    experience() {
      experienceList().forEach((x) => {
        line([{ t: x.company, c: "term-hi" }, { t: "  " + x.role, c: "term-out" }]);
        if (x.when) line([{ t: "  " }, { t: "● ", c: "term-ok" }, { t: x.when, c: "term-dim" }]);
        if (x.desc) line([{ t: "  " }, { t: x.desc }]);
        if (x.offices.length) line([{ t: "  " }, { t: tr("offices: ", "văn phòng: ") + x.offices.join(", "), c: "term-comment" }]);
      });
    },
    contact() {
      line([{ t: pad("email", 10), c: "term-dim" }, { t: EMAIL, href: "mailto:" + EMAIL }]);
      line([{ t: pad("linkedin", 10), c: "term-dim" }, { t: "in/kiet-truong", href: links.linkedin }]);
      line([{ t: pad("page", 10), c: "term-dim" }, { t: "#contact", href: "#contact" }]);
    },
    socials() {
      line([{ t: pad("github", 11), c: "term-dim" }, { t: "github.com/Kietnehi", href: links.github }]);
      line([{ t: pad("linkedin", 11), c: "term-dim" }, { t: "in/kiet-truong-63b302306", href: links.linkedin }]);
      line([{ t: pad("instagram", 11), c: "term-dim" }, { t: "@kitnehi_18", href: links.instagram }]);
    },
    cv() {
      line([{ t: tr("opening CV → ", "đang mở CV → "), c: "term-dim" }, { t: "drive.google.com/…", href: cvUrl() }]);
      window.open(cvUrl(), "_blank", "noopener");
    },
    theme(args) {
      const want = args[0];
      if (want && want !== "dark" && want !== "light") return line({ t: "usage: theme [dark|light]", c: "term-err" });
      const target = want || (isDark() ? "light" : "dark");
      if ((target === "dark") !== isDark()) document.getElementById("theme-toggle").click();
      line([{ t: "theme → ", c: "term-dim" }, { t: target, c: "term-hi" }]);
    },
    lang(args) {
      const want = args[0];
      if (want && want !== "en" && want !== "vi") return line({ t: "usage: lang [en|vi]", c: "term-err" });
      const target = want || (lang() === "vi" ? "en" : "vi");
      if (target !== lang()) document.getElementById("lang-toggle").click();
      line([{ t: "lang → ", c: "term-dim" }, { t: target === "vi" ? "Tiếng Việt" : "English", c: "term-hi" }]);
    },
    history() {
      if (!hist.length) return line({ t: tr("(empty)", "(trống)"), c: "term-comment" });
      hist.forEach((h, i) => line([{ t: String(i + 1).padStart(4, " ") + "  ", c: "term-dim" }, { t: h }]));
    },
    clear() {
      Array.from(body.children).forEach((c) => { if (c !== inputLine) c.remove(); });
    },
    ls(args) {
      if (/^skills\/?$/.test(args[0] || "")) return cmds.skills();
      if (/^projects\/?$/.test(args[0] || "")) return cmds.projects([]);
      line([{ t: "about.txt   ", c: "" }, { t: "skills/   projects/   ", c: "term-hi" }, { t: "cv.pdf   run_passion.sh" }]);
    },
    cat(args) {
      const f = args[0] || "";
      if (f === "about.txt") return cmds.about();
      if (f === "cv.pdf") return cmds.cv();
      line({ t: `cat: ${f || "(missing file)"}: No such file or directory`, c: "term-err" });
    },
    pwd() { line("/Users/kietnehi"); },
    date() { line(new Date().toString().replace(/ \(.*\)$/, "")); },
    echo(args) { line(args.join(" ")); },
    git(args) {
      if (args[0] !== "log") return line({ t: `git: '${args[0] || ""}' is not supported here — try "git log"`, c: "term-err" });
      (window.__termLines || []).filter((l, i, a) => l.type === "out" && i > a.findIndex((x) => x.cmd && x.cmd.startsWith("git log")) && i < a.findIndex((x) => x.cmd === "./run_passion.sh"))
        .forEach((l) => line(l.parts.map((p) => ({ t: p.text, c: p.cls }))));
    },
    "./run_passion.sh"() {
      line({ t: "# Initializing...", c: "term-comment" });
      line([{ t: "██████████ ", c: "term-hi" }, { t: "100%  ", c: "term-dim" }, { t: "Ready." }]);
      line({ t: '"Turning data into intelligence, one model at a time."', c: "term-hi" });
    },
    open(args) { return cmds.projects(args); },
    sudo(args) {
      if (args.join(" ") !== "hire-me") {
        return line({ t: tr("kietnehi is not in the sudoers file. This incident will be reported.", "kietnehi không có trong sudoers. Sự việc này sẽ được báo cáo."), c: "term-err" });
      }
      return new Promise((done) => {
        const pw = line([{ t: "[sudo] password for recruiter: ", c: "term-dim" }, { t: "", c: "term-hi" }]);
        const star = pw.lastChild;
        let i = 0;
        const step = () => {
          star.textContent = "•".repeat(++i);
          scrollDown();
          if (i < 8) return setTimeout(step, reduced() ? 0 : 55);
          setTimeout(() => {
            line([{ t: "✓ ", c: "term-ok" }, { t: tr("access granted", "đã cấp quyền"), c: "term-hi" }]);
            blank();
            line([{ t: pad(tr("candidate", "ứng viên"), 12), c: "term-dim" }, { t: "Truong Phu Kiet", c: "term-hi" }]);
            line([{ t: pad(tr("role", "vai trò"), 12), c: "term-dim" }, { t: "ML · Computer Vision · Full-stack" }]);
            line([{ t: pad(tr("status", "trạng thái"), 12), c: "term-dim" }, { t: "● ", c: "term-ok" }, { t: tr("open to collaboration", "sẵn sàng hợp tác") }]);
            line([{ t: pad(tr("next step", "bước tiếp"), 12), c: "term-dim" }, { t: tr("say hello → ", "gửi lời chào → ") }, { t: EMAIL, href: "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Let's work together") }]);
            done();
          }, reduced() ? 0 : 260);
        };
        step();
      });
    },
    exit() { line({ t: tr("logout… just kidding. The page stays — try 'help'.", "đăng xuất… đùa thôi. Thử gõ 'help'."), c: "term-comment" }); },
    rm() { line({ t: tr("nice try.", "đừng mà."), c: "term-err" }); },
  };
  const aliases = { "?": "help", man: "help", bio: "about", work: "experience", experiences: "experience", social: "socials", resume: "cv", project: "projects", hire: "sudo" };
  const visible = ["help", "whoami", "about", "skills", "projects", "experience", "contact", "socials", "cv", "theme", "lang", "history", "clear", "ls", "cat", "pwd", "date", "echo", "git", "sudo", "./run_passion.sh"];
  const argHints = { theme: ["dark", "light"], lang: ["en", "vi"], cat: ["about.txt", "cv.pdf"], ls: ["skills/", "projects/"], sudo: ["hire-me"], git: ["log"] };

  // ---------- input line ----------
  const hist = [];
  let hIdx = 0, draft = "", busy = false, live = false;
  const input = el("input", "term-input", {
    type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false",
    enterkeyhint: "go", "aria-label": "Terminal command",
  });
  const typed = el("span", "term-cmd term-typed");
  const caret = el("span", "term-cursor");
  const after = el("span", "term-cmd term-typed");
  // Persistent text nodes: keystrokes change .data (characterData), never the child list
  const tTyped = typed.appendChild(document.createTextNode(""));
  const tCaret = caret.appendChild(document.createTextNode(""));
  const tAfter = after.appendChild(document.createTextNode(""));
  function syncInput() {
    const v = input.value, p = input.selectionStart == null ? v.length : input.selectionStart;
    const a = v.slice(0, p), b = v.slice(p, p + 1), c = v.slice(p + 1);
    if (tTyped.data !== a) tTyped.data = a;
    if (tCaret.data !== b) tCaret.data = b;
    if (tAfter.data !== c) tAfter.data = c;
  }
  ["input", "keyup", "click", "select"].forEach((ev) => input.addEventListener(ev, syncInput));
  input.addEventListener("focus", () => term.classList.add("is-focus"));
  input.addEventListener("blur", () => term.classList.remove("is-focus"));
  const setLabel = () => input.setAttribute("aria-label", tr("Terminal command — type help", "Lệnh terminal — gõ help"));
  langWatchers.push(setLabel);

  function scrollDown() { body.scrollTop = body.scrollHeight; }

  function complete() {
    const v = input.value;
    const parts = v.split(/\s+/);
    let pool, stem, prefix;
    if (parts.length <= 1) { pool = visible; stem = parts[0]; prefix = ""; }
    else { pool = argHints[parts[0]] || (parts[0] === "projects" || parts[0] === "open" ? projectsList().map((_, i) => String(i + 1)) : []); stem = parts[parts.length - 1]; prefix = parts.slice(0, -1).join(" ") + " "; }
    const m = pool.filter((c) => c.startsWith(stem));
    if (m.length === 1) {
      input.value = prefix + m[0] + (parts.length <= 1 && argHints[m[0]] ? " " : "");
    } else if (m.length > 1) {
      let common = m[0];
      m.forEach((c) => { while (!c.startsWith(common)) common = common.slice(0, -1); });
      if (common.length > stem.length) input.value = prefix + common;
      else { echo(v); line({ t: m.join("   "), c: "term-dim" }); scrollDown(); }
    }
    input.setSelectionRange(input.value.length, input.value.length);
    syncInput();
  }

  async function run(raw) {
    const cmdline = raw.trim();
    echo(raw);
    if (cmdline) {
      if (hist[hist.length - 1] !== cmdline) hist.push(cmdline);
      if (hist.length > 50) hist.shift();
    }
    hIdx = hist.length;
    if (!cmdline) return scrollDown();
    let [name, ...args] = cmdline.split(/\s+/);
    name = name.toLowerCase();
    if (aliases[name]) {
      if (name === "hire") args = ["hire-me"];
      name = aliases[name];
    }
    const fn = Object.prototype.hasOwnProperty.call(cmds, name) ? cmds[name] : null;
    busy = true;
    try {
      if (fn) await fn(args);
      else line([{ t: `zsh: command not found: ${name}`, c: "term-err" }, { t: tr("  · try ", "  · thử "), c: "term-comment" }, { t: "help", run: "help" }]);
    } catch (e) {
      line({ t: "error: " + e.message, c: "term-err" });
    }
    busy = false;
    if (name !== "clear") blank();
    scrollDown();
    debug.termLast = cmdline;
  }

  // Chips / clickable commands type the command (fast) and run it, without opening a mobile keyboard
  function runTyped(cmd) {
    if (!live || busy) return;
    busy = true;
    input.value = "";
    let i = 0;
    const tick = () => {
      input.value = cmd.slice(0, ++i);
      input.setSelectionRange(i, i);
      syncInput();
      if (i < cmd.length && !reduced()) return setTimeout(tick, 22);
      setTimeout(() => {
        input.value = "";
        syncInput();
        busy = false;
        run(cmd);
      }, reduced() ? 0 : 90);
    };
    tick();
  }
  debug.termRun = (c) => { if (live) run(c); };

  input.addEventListener("keydown", (e) => {
    if (busy && e.key !== "Tab") { e.preventDefault(); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      const v = input.value;
      input.value = "";
      syncInput();
      run(v);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (hIdx === hist.length) draft = input.value;
      if (hIdx > 0) hIdx--;
      input.value = hist[hIdx] != null ? hist[hIdx] : draft;
      requestAnimationFrame(() => { input.setSelectionRange(input.value.length, input.value.length); syncInput(); });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hIdx < hist.length) hIdx++;
      input.value = hIdx === hist.length ? draft : hist[hIdx];
      requestAnimationFrame(() => { input.setSelectionRange(input.value.length, input.value.length); syncInput(); });
    } else if (e.key === "Tab" && input.value.trim()) {
      // Tab only completes when there is something to complete; an empty line keeps normal focus order
      e.preventDefault();
      complete();
    } else if (e.key === "Escape") {
      input.blur();
    } else if (e.ctrlKey && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      cmds.clear();
    } else if (e.ctrlKey && (e.key === "c" || e.key === "C") && input.selectionStart === input.selectionEnd) {
      e.preventDefault();
      echo(input.value + "^C");
      input.value = "";
      syncInput();
      scrollDown();
    }
  });

  const CHIP_CMDS = ["help", "whoami", "projects", "skills", "experience", "contact", "sudo hire-me"];
  // Suggested commands (chips) — primary on touch screens, also handy on desktop
  const chips = el("div", "term-chips");
  const chipLabel = i18n("span", "term-chips-label", "try", "thử");
  chips.appendChild(chipLabel);
  CHIP_CMDS.forEach((c) => {
    const b = el("button", "term-chip", { type: "button", text: c });
    b.addEventListener("click", () => runTyped(c));
    chips.appendChild(b);
  });

  // Left-column index (desktop): make the listed commands runnable too
  function upgradeIndex() {
    const idx = document.querySelector("#terminal .term-index");
    if (!idx) return;
    idx.removeAttribute("aria-hidden");
    const cmdsShown = CHIP_CMDS; // same set as the touch chips
    idx.textContent = "";
    cmdsShown.forEach((c) => {
      const li = el("li");
      const b = el("button", "term-index-btn", { type: "button" });
      b.innerHTML = "<span>$</span> ";
      b.appendChild(document.createTextNode(c));
      b.addEventListener("click", () => runTyped(c));
      li.appendChild(b);
      idx.appendChild(li);
    });
    const tip_ = i18n("li", "term-index-tip", "or click the terminal and type", "hoặc bấm vào terminal và gõ lệnh");
    idx.appendChild(tip_);
  }

  function goLive() {
    if (live) return;
    live = true;
    const cur = document.getElementById("term-cursor-line");
    if (cur) cur.remove();
    // Fixed height = the height reserved for the intro (enhance-top.js sets min-height), snapped up
    // to a whole number of text lines so that, scrolled to the bottom, the top line is never cut
    // in half under the motd. Only writes when the value changes (the observer sees our own writes).
    const lock = () => {
      const minH = parseFloat(body.style.minHeight);
      if (!minH) return;
      const cs = getComputedStyle(body);
      // Live body: padding-top becomes margin-top (CSS), so the clip edge is the first line's top
      const lh = (inputLine && inputLine.getBoundingClientRect().height) || parseFloat(cs.lineHeight) || 22;
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), mt = parseFloat(cs.marginTop) || 0;
      const h = (pad + Math.ceil((minH - mt - pad) / lh - 0.15) * lh).toFixed(2) + "px";
      if (body.style.height !== h) body.style.height = h;
      if (body.style.maxHeight !== h) body.style.maxHeight = h;
    };
    body.classList.add("is-live");
    body.setAttribute("aria-live", "polite");
    inputLine = el("div", "term-line visible term-input-line");
    inputLine.append(el("span", "term-prompt", { text: PROMPT }), typed, caret, after, input);
    body.appendChild(inputLine);
    lock();
    new MutationObserver(lock).observe(body, { attributes: true, attributeFilter: ["style"] });
    syncInput();
    const status = term.querySelector(".term-status");
    term.insertBefore(chips, status);
    upgradeIndex();
    term.classList.add("is-live");
    scrollDown();
    debug.termLive = true;
  }

  // Click/tap anywhere in the terminal focuses the input (unless the user is selecting text or hit a link)
  term.addEventListener("click", (e) => {
    if (!live || e.target.closest("a, button, input")) return;
    const sel = window.getSelection && String(window.getSelection());
    if (sel) return;
    input.focus({ preventScroll: true });
  });

  if (window.__termIntroDone) goLive();
  else document.addEventListener("terminal:intro-done", goLive, { once: true });
});
