// fx-b-globe.js — round 6, Agent B: "Company footprint" globe in #experiences.
// Dotted land globe (stone dots), accent office markers, thin great-circle arcs from
// Ho Chi Minh City. three.js (WebGL) when available, otherwise a static canvas-2D
// orthographic render of the same data. Loaded lazily by fx-b.js (dynamic import).
import { W as MW, H as MH, RLE } from "./fx-b-land.js";

const D2R = Math.PI / 180;
const VIEW_LAT = 24; // default tilt: looking slightly down on Asia
const GLOBE_R = 0.43; // globe radius as a fraction of the (square) stage, both renderers
export const CITIES = [
  { id: "kul", en: "Kuala Lumpur", vi: "Kuala Lumpur", code: "KUL", lat: 3.139, lon: 101.687 },
  { id: "sin", en: "Singapore", vi: "Singapore", code: "SIN", lat: 1.352, lon: 103.82 },
  { id: "mfm", en: "Macau", vi: "Ma Cao", code: "MFM", lat: 22.199, lon: 113.544 },
  { id: "tpe", en: "Taipei", vi: "Đài Bắc", code: "TPE", lat: 25.033, lon: 121.565 },
  { id: "sgn", en: "Ho Chi Minh City", vi: "TP. Hồ Chí Minh", code: "SGN", lat: 10.823, lon: 106.63, origin: true },
  { id: "hkg", en: "Hong Kong", vi: "Hồng Kông", code: "HKG", lat: 22.32, lon: 114.169 },
  { id: "syd", en: "Sydney", vi: "Sydney", code: "SYD", lat: -33.869, lon: 151.209 },
  { id: "lon", en: "London", vi: "London", code: "LON", lat: 51.507, lon: -0.128 },
  { id: "pek", en: "Beijing", vi: "Bắc Kinh", code: "PEK", lat: 39.904, lon: 116.407 },
];
const ORIGIN = CITIES.find((c) => c.origin);

/* ---------------- data ---------------- */
function decodeMask() {
  const m = new Uint8Array(MW * MH);
  RLE.split(";").forEach((row, r) => {
    if (!row) return;
    let x = 0, land = false;
    for (const tok of row.split(",")) {
      const n = parseInt(tok, 36);
      if (land) m.fill(1, r * MW + x, r * MW + x + n);
      x += n; land = !land;
    }
  });
  return m;
}
// unit vector; lon 0 faces +z, north = +y
function vec(lat, lon, r = 1) {
  const p = lat * D2R, t = lon * D2R;
  return [r * Math.cos(p) * Math.sin(t), r * Math.sin(p), r * Math.cos(p) * Math.cos(t)];
}
// Evenly spaced dots: a Fibonacci (golden-angle) lattice over the whole sphere, kept where
// the mask says land. Unlike lat/lon rings this has no rows, seams or pole crowding.
function landDots(n) {
  const mask = decodeMask(), out = [];
  const isLand = (lat, lon) => {
    const r = Math.min(MH - 1, Math.max(0, Math.floor((90 - lat) / (180 / MH))));
    const c = (Math.floor((lon + 180) / (360 / MW)) % MW + MW) % MW;
    return mask[r * MW + c] === 1;
  };
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const lat = Math.asin(y) / D2R;
    if (lat < -60) continue; // no Antarctica: it only ever shows as a smear on the lower limb
    const lon = ((((i * GA) / D2R) % 360) + 360) % 360 - 180;
    if (isLand(lat, lon)) out.push(vec(lat, lon));
  }
  return out;
}
// view centre that frames an arc: the great-circle midpoint of origin → city
function midpoint(a, b) {
  const va = vec(a.lat, a.lon), vb = vec(b.lat, b.lon);
  const m = [va[0] + vb[0], va[1] + vb[1], va[2] + vb[2]], l = Math.hypot(...m) || 1;
  return { lat: Math.asin(m[1] / l) / D2R, lon: Math.atan2(m[0], m[2]) / D2R };
}
function slerpArc(a, b, segs) {
  const va = vec(a.lat, a.lon), vb = vec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const ang = Math.acos(dot), s = Math.sin(ang) || 1;
  const lift = Math.min(0.17, 0.03 + ang * 0.1); // long routes arc higher so they read as curves, not spokes
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, k1 = Math.sin((1 - t) * ang) / s, k2 = Math.sin(t * ang) / s;
    const r = 1.004 + Math.sin(Math.PI * t) * lift;
    pts.push([(va[0] * k1 + vb[0] * k2) * r, (va[1] * k1 + vb[1] * k2) * r, (va[2] * k1 + vb[2] * k2) * r]);
  }
  return pts;
}
export function kmBetween(a, b) {
  const va = vec(a.lat, a.lon), vb = vec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  return Math.round(Math.acos(dot) * 6371);
}
// rotate a model-space point into view space (same as three: Ry(-lon) then Rx(lat))
function rot(p, cLat, cLon) {
  const ty = -cLon * D2R, tx = cLat * D2R;
  const cy = Math.cos(ty), sy = Math.sin(ty), cx = Math.cos(tx), sx = Math.sin(tx);
  const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
  return [x1, p[1] * cx - z1 * sx, p[1] * sx + z1 * cx];
}

/* ---------------- theme ---------------- */
function parseColor(s) {
  s = (s || "").trim();
  let m = s.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/rgba?\(([^)]+)\)/);
  if (m) return m[1].split(/[ ,/]+/).slice(0, 3).map(Number);
  return [128, 128, 128];
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
function readTheme() {
  const cs = getComputedStyle(document.documentElement), v = (n) => parseColor(cs.getPropertyValue(n));
  const dark = document.documentElement.classList.contains("dark");
  const surface = v("--t-surface"), muted = v("--t-muted");
  return {
    dark, surface,
    dot: mix(muted, surface, dark ? 0.18 : 0.12),
    limb: v("--t-border-strong"),
    accent: v("--t-accent"),
    text: v("--t-text"),
  };
}

/* ---------------- shared controller ---------------- */
export function mountGlobe(opts) {
  const { stage, chips, reduce, lang, onActive, onView } = opts;
  const S = {
    lat: VIEW_LAT, lon: 98, // view centre north-west of SGN, so routes read as curves, not spokes
    vLon: 0, vLat: 0, // inertia (deg/frame at 60 fps)
    active: null, pinned: null, hover: null, gHover: null,
    arcT: reduce ? 1 : 0, arcStart: 0, fadeT: reduce ? 1 : 0,
    tween: null, dragging: false, visible: false, idleUntil: 0, auto: !reduce,
  };
  const AUTO_DEG_S = -3.2; // features drift west → east, ~2 min per turn
  const dots = landDots(15000);
  const arcs = CITIES.filter((c) => !c.origin).map((c) => ({ city: c, pts: slerpArc(ORIGIN, c, 72) }));
  const cityPos = CITIES.map((c) => vec(c.lat, c.lon, 1.006));

  // overlay: one label next to the active marker (name + IATA code, nothing else)
  const labels = document.createElement("div"); labels.className = "xp-globe-labels"; labels.setAttribute("aria-hidden", "true");
  const label = document.createElement("div"); label.className = "xp-globe-label";
  labels.appendChild(label);
  stage.append(labels);

  let R; // renderer (webgl or 2d)
  const size = () => { const r = stage.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height) }; };

  function placeLabel() {
    const c = S.active && CITIES.find((x) => x.id === S.active);
    if (!c || !R) { label.classList.remove("is-on"); return; }
    const p = R.project(cityPos[CITIES.indexOf(c)]);
    if (!p || p.z <= 0.12) { label.classList.remove("is-on"); return; }
    const { w, h } = size();
    const html = `${lang() === "vi" ? c.vi : c.en}<span>${c.code}</span>`;
    if (label.dataset.html !== html) { label.innerHTML = html; label.dataset.html = html; }
    const lw = label.offsetWidth, lh = label.offsetHeight;
    let x = p.x + 16, y = p.y - lh / 2;
    if (x + lw > w - 8) x = p.x - lw - 16;
    y = Math.max(8, Math.min(h - lh - 8, y));
    label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    label.classList.add("is-on");
  }

  /* ---- rotation helpers ---- */
  const wrap = (d) => ((d % 360) + 540) % 360 - 180;
  function goTo(city) {
    // frame the whole route: centre on the arc midpoint (the origin itself for SGN)
    const m = city.origin ? city : midpoint(ORIGIN, city);
    const tLon = m.lon, tLat = Math.max(-30, Math.min(42, m.lat));
    if (reduce) { S.lon = tLon; S.lat = tLat; S.tween = null; kick(); return; }
    const dLon = wrap(tLon - S.lon);
    S.tween = { t0: performance.now(), dur: 900, fLon: S.lon, fLat: S.lat, dLon, dLat: tLat - S.lat };
    S.vLon = S.vLat = 0;
    kick();
  }
  function setActive(id, source) {
    if (S.active === id) return;
    S.active = id;
    chips.forEach((b) => b.classList.toggle("is-active", b.dataset.city === id));
    const c = id && CITIES.find((x) => x.id === id);
    if (c && source !== "globe") goTo(c);
    if (R) R.setActive(id);
    onActive && onActive(c || null);
    kick();
  }
  function release() {
    S.idleUntil = performance.now() + 1600;
    setActive(S.pinned, "release");
  }

  /* ---- loop ---- */
  let raf = 0, last = 0;
  const frames = { count: 0 };
  window.__fxGlobe = { frames, get running() { return !!raf; }, state: S, kick: () => kick(),
    where: (id) => R && R.project(cityPos[CITIES.findIndex((c) => c.id === id)]) }; // test hook
  function needsFrames() {
    return S.visible && !document.hidden && (S.dragging || S.tween || Math.abs(S.vLon) > 0.01 || Math.abs(S.vLat) > 0.01 ||
      S.arcT < 1 || S.fadeT < 1 || (S.auto && !S.active && !S.hover));
  }
  function kick() { if (!raf && S.visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (S.tween) {
      const k = Math.min(1, (now - S.tween.t0) / S.tween.dur), e = 1 - Math.pow(1 - k, 3);
      S.lon = S.tween.fLon + S.tween.dLon * e; S.lat = S.tween.fLat + S.tween.dLat * e;
      if (k >= 1) S.tween = null;
    } else if (!S.dragging) {
      if (Math.abs(S.vLon) > 0.01 || Math.abs(S.vLat) > 0.01) {
        S.lon += S.vLon * dt * 60; S.lat = clampLat(S.lat + S.vLat * dt * 60);
        S.vLon *= Math.pow(0.92, dt * 60); S.vLat *= Math.pow(0.92, dt * 60);
      } else if (S.auto && !S.active && !S.hover && now > S.idleUntil) {
        S.lon += AUTO_DEG_S * dt;
        S.lat += (VIEW_LAT - S.lat) * Math.min(1, dt * 0.8); // ease tilt back to the default
      }
    }
    if (S.arcT < 1 && S.arcStart) S.arcT = Math.min(1, (now - S.arcStart) / 1100);
    if (S.fadeT < 1) S.fadeT = Math.min(1, S.fadeT + dt / 0.5);
    draw();
    frames.count++;
    if (needsFrames() && !raf) raf = requestAnimationFrame(tick); // never queue two frames
  }
  const clampLat = (v) => Math.max(-35, Math.min(55, v));
  function draw() {
    if (!R) return;
    R.render(S);
    placeLabel();
    onView && onView(S);
  }

  /* ---- visibility (lazy, pause off-screen / hidden tab) ---- */
  const io = new IntersectionObserver((es) => {
    const v = es.some((e) => e.isIntersecting);
    if (v && !S.visible && !S.arcStart) S.arcStart = performance.now() + 150;
    S.visible = v;
    if (v) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.05 });
  io.observe(stage);
  const onVis = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else kick(); };
  document.addEventListener("visibilitychange", onVis);

  /* ---- pointer: drag to rotate, hover / tap markers ---- */
  let down = null;
  function pick(px, py, radius) {
    if (!R) return null;
    let best = null, bd = radius * radius;
    CITIES.forEach((c, i) => {
      const p = R.project(cityPos[i]);
      if (!p || p.z <= 0.05) return;
      const d = (p.x - px) ** 2 + (p.y - py) ** 2;
      if (d < bd) { bd = d; best = c.id; }
    });
    return best;
  }
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const [x, y] = local(e);
    down = { x, y, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId, t: performance.now() };
    S.tween = null; S.vLon = S.vLat = 0;
  });
  stage.addEventListener("pointermove", (e) => {
    const [x, y] = local(e);
    if (down && e.pointerId === down.id) {
      const dx = e.clientX - down.sx, dy = e.clientY - down.sy;
      if (!down.moved && Math.hypot(dx, dy) > 4) {
        down.moved = true; S.dragging = true; stage.classList.add("is-dragging");
        try { stage.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      if (down.moved) {
        const rpx = Math.min(size().w, size().h) * GLOBE_R; // globe radius in px
        const k = 57.3 / rpx;
        const dLon = -dx * k, dLat = dy * k;
        S.lon += dLon; S.lat = clampLat(S.lat + dLat);
        S.vLon = dLon; S.vLat = dLat;
        down.sx = e.clientX; down.sy = e.clientY;
        kick();
      }
      return;
    }
    if (e.pointerType === "mouse") {
      const id = pick(x, y, 14);
      if (id !== S.gHover) {
        S.gHover = id; S.hover = id;
        stage.style.cursor = id ? "pointer" : "";
        if (id) setActive(id, "globe"); else if (!S.pinned) release(); else setActive(S.pinned, "globe");
      }
    }
  });
  const end = (e) => {
    if (!down || (e && e.pointerId !== down.id)) return;
    const wasDrag = down.moved;
    if (!wasDrag && e && e.type === "pointerup") {
      const [x, y] = local(e);
      const id = pick(x, y, e.pointerType === "mouse" ? 14 : 24);
      S.pinned = id && S.pinned !== id ? id : null;
      chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === S.pinned)));
      if (S.pinned) setActive(S.pinned, "globe"); else release();
    }
    down = null; S.dragging = false; stage.classList.remove("is-dragging");
    if (reduce) { S.vLon = S.vLat = 0; }
    S.idleUntil = performance.now() + 2000;
    kick();
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("pointerleave", () => { if (S.gHover) { S.gHover = null; S.hover = null; stage.style.cursor = ""; if (!S.pinned) release(); } });

  // chips ↔ markers
  chips.forEach((b) => {
    const id = b.dataset.city;
    b.addEventListener("mouseenter", () => { S.hover = id; setActive(id, "chip"); });
    b.addEventListener("mouseleave", () => { S.hover = null; if (S.pinned !== id) release(); });
    b.addEventListener("focus", () => setActive(id, "chip"));
    b.addEventListener("blur", () => { if (S.pinned !== id) release(); });
    b.addEventListener("click", () => {
      S.pinned = S.pinned === id ? null : id;
      chips.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.city === S.pinned)));
      if (S.pinned) { S.active = null; setActive(id, "chip"); } else release();
    });
  });

  /* ---- theme + language ---- */
  const mo = new MutationObserver(() => { label.dataset.html = ""; if (R) { R.setTheme(readTheme()); draw(); } });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "lang"] });

  /* ---- resize ---- */
  const ro = new ResizeObserver(() => { if (R) { R.resize(size()); draw(); } });
  ro.observe(stage);

  function destroy() {
    io.disconnect(); mo.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    if (raf) cancelAnimationFrame(raf);
    if (R) R.dispose();
  }
  window.addEventListener("pagehide", (e) => { if (!e.persisted) destroy(); });

  function useRenderer(r, mode) {
    if (R) R.dispose();
    R = r; stage.dataset.mode = mode;
    R.resize(size()); R.setTheme(readTheme()); R.setActive(S.active);
    draw(); kick();
  }
  const data = { dots, arcs, cityPos };
  const fallback = () => useRenderer(make2D(stage, data), "static");

  if (opts.webgl) {
    import("three").then((THREE) => {
      try {
        const r = makeGL(THREE, stage, data, () => fallback());
        useRenderer(r, "webgl");
      } catch (err) { console.warn("[fx-b] globe: WebGL failed, using 2D", err); fallback(); }
    }).catch((err) => { console.warn("[fx-b] globe: three.js unavailable, using 2D", err); fallback(); });
  } else fallback();
  return { setActive, destroy, state: S };
}

/* ---------------- WebGL renderer (three.js) ---------------- */
function makeGL(THREE, stage, data, onLost) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.debug.checkShaderErrors = false; // no synchronous GPU round-trips while compiling
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  stage.prepend(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onLost(); }, { once: true });

  const scene = new THREE.Scene();
  // orthographic: the full hemisphere is visible and the limb is an exact circle
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.set(0, 0, 5);
  const globe = new THREE.Group();
  scene.add(globe);

  // depth-only sphere hides the far hemisphere (no fill colour: the page surface shows through)
  const occGeo = new THREE.SphereGeometry(0.995, 48, 32);
  const occMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const occ = new THREE.Mesh(occGeo, occMat); occ.renderOrder = -1; globe.add(occ);

  const pr = renderer.getPixelRatio();
  // vFace = view-space normal z: 1 facing the camera, 0 on the limb. Dots shrink and fade
  // towards the limb so the edge reads as a curved surface instead of a dense rim.
  const dotVS = `uniform float uSize; uniform float uShrink; varying float vFace; attribute float aSize;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
      vFace = (normalMatrix * normalize(position)).z;
      gl_PointSize = uSize * aSize * mix(1.0, 0.3 + 0.7 * sqrt(max(vFace, 0.0)), uShrink);
      gl_Position = projectionMatrix * mv; }`;
  const dotFS = `uniform vec3 uColor; uniform float uAlpha; uniform float uLimb; varying float vFace;
    void main(){ if (vFace < 0.0) discard; vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
      float edge = 1.0 - smoothstep(0.3, 0.5, d); float limb = smoothstep(0.0, 0.6, vFace);
      gl_FragColor = vec4(uColor, uAlpha * edge * mix(1.0, 0.12 + 0.88 * limb, uLimb)); }`;

  // land dots
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute("position", new THREE.Float32BufferAttribute(data.dots.flat(), 3));
  dGeo.setAttribute("aSize", new THREE.Float32BufferAttribute(new Array(data.dots.length).fill(1), 1));
  const dMat = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: 2.3 * pr }, uShrink: { value: 1 }, uLimb: { value: 1 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 1 } },
    vertexShader: dotVS, fragmentShader: dotFS, transparent: true, depthWrite: false,
  });
  globe.add(new THREE.Points(dGeo, dMat));

  // arcs
  // arcs fade out towards the horizon so they never "escape" the silhouette abruptly
  // and never leave the silhouette (vRad = distance from the globe axis in view space, 1 = limb)
  const arcVS = `varying float vFace; varying float vRad;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
      vFace = (normalMatrix * normalize(position)).z; vRad = length(mv.xy);
      gl_Position = projectionMatrix * mv; }`;
  const arcFS = `uniform vec3 uColor; uniform float uAlpha; varying float vFace; varying float vRad;
    void main(){ gl_FragColor = vec4(uColor, uAlpha * smoothstep(0.04, 0.4, vFace) * (1.0 - smoothstep(0.9, 0.99, vRad))); }`;
  const mkArcMat = (a) => new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() }, uAlpha: { value: a } }, vertexShader: arcVS, fragmentShader: arcFS, transparent: true, depthWrite: false });
  const arcMat = mkArcMat(0.7), arcHi = mkArcMat(1);
  const arcLines = data.arcs.map((a) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(a.pts.flat(), 3));
    const l = new THREE.Line(g, arcMat);
    l.userData = { id: a.city.id, n: a.pts.length };
    globe.add(l);
    return l;
  });

  // markers: accent dots + tangent rings
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute("position", new THREE.Float32BufferAttribute(data.cityPos.flat(), 3));
  const mSizes = new THREE.Float32BufferAttribute(CITIES.map((c) => (c.origin ? 3.0 : 2.4)), 1);
  mGeo.setAttribute("aSize", mSizes);
  const mMat = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: 2.3 * pr }, uShrink: { value: 0.4 }, uLimb: { value: 0.5 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 1 } },
    vertexShader: dotVS, fragmentShader: dotFS, transparent: true, depthWrite: false,
  });
  const markers = new THREE.Points(mGeo, mMat); markers.renderOrder = 2; globe.add(markers);

  const ringPts = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; ringPts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0)); }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const rings = CITIES.map((c, i) => {
    const m = new THREE.LineBasicMaterial({ transparent: true, opacity: c.origin ? 0.9 : 0, depthWrite: false });
    const r = new THREE.Line(ringGeo, m);
    const p = new THREE.Vector3(...data.cityPos[i]);
    r.position.copy(p); r.lookAt(p.clone().multiplyScalar(2));
    r.userData = { base: c.origin ? 0.032 : 0.026, cur: c.origin ? 0.032 : 0.026, target: c.origin ? 0.032 : 0.026, op: c.origin ? 0.9 : 0, opT: c.origin ? 0.9 : 0, origin: !!c.origin };
    r.scale.setScalar(r.userData.cur);
    globe.add(r);
    return r;
  });

  // silhouette ring (screen-aligned, exactly on the sphere's visible limb)
  const limbGeo = new THREE.BufferGeometry().setFromPoints(ringPts.map((p) => new THREE.Vector3(p.x, p.y, 0)));
  const limbMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 1, depthTest: false });
  scene.add(new THREE.Line(limbGeo, limbMat));

  let W = 1, H = 1, active = null;
  const tmp = new THREE.Vector3();
  const api = {
    resize({ w, h }) {
      W = w; H = h; renderer.setSize(w, h, false);
      const k = 1 / (GLOBE_R * Math.min(w, h)); // world units per css px
      camera.left = (-w / 2) * k; camera.right = (w / 2) * k; camera.top = (h / 2) * k; camera.bottom = (-h / 2) * k;
      camera.updateProjectionMatrix();
    },
    setTheme(t) {
      // ShaderMaterial writes gl_FragColor directly → raw sRGB values; built-in materials expect sRGB → linear
      const raw = (c, v) => c.setRGB(v[0] / 255, v[1] / 255, v[2] / 255);
      const srgb = (c, v) => c.setRGB(v[0] / 255, v[1] / 255, v[2] / 255, THREE.SRGBColorSpace);
      raw(dMat.uniforms.uColor.value, t.dot);
      raw(mMat.uniforms.uColor.value, t.accent);
      raw(arcMat.uniforms.uColor.value, t.accent); raw(arcHi.uniforms.uColor.value, t.accent); srgb(limbMat.color, t.limb);
      rings.forEach((r) => srgb(r.material.color, t.accent));
    },
    setActive(id) {
      active = id;
      rings.forEach((r, i) => {
        const on = CITIES[i].id === id;
        r.userData.target = on ? 0.05 : r.userData.base;
        r.userData.opT = on ? 1 : r.userData.origin ? 0.9 : 0;
      });
      arcLines.forEach((l) => { l.material = l.userData.id === id ? arcHi : arcMat; });
    },
    render(S) {
      globe.rotation.set(S.lat * D2R, -S.lon * D2R, 0);
      dMat.uniforms.uAlpha.value = S.fadeT;
      const anyActive = !!active;
      arcLines.forEach((l, i) => {
        const k = Math.max(0, Math.min(1, S.arcT * 1.35 - i * 0.045));
        l.geometry.setDrawRange(0, Math.max(0, Math.round(l.userData.n * k)));
        l.visible = k > 0;
      });
      arcMat.uniforms.uAlpha.value = (anyActive ? 0.25 : 0.7) * S.fadeT;
      arcHi.uniforms.uAlpha.value = S.fadeT;
      rings.forEach((r) => {
        const u = r.userData;
        u.cur += (u.target - u.cur) * 0.25; u.op += (u.opT - u.op) * 0.25;
        r.scale.setScalar(u.cur); r.material.opacity = u.op * S.fadeT; r.visible = u.op > 0.01;
      });
      renderer.render(scene, camera);
    },
    project(p) {
      tmp.set(p[0], p[1], p[2]);
      globe.updateMatrixWorld();
      tmp.applyMatrix4(globe.matrixWorld);
      const facing = tmp.z / (tmp.length() || 1);
      tmp.project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H, z: facing };
    },
    dispose() {
      [occGeo, dGeo, mGeo, ringGeo, limbGeo, ...arcLines.map((l) => l.geometry)].forEach((g) => g.dispose());
      [occMat, dMat, mMat, arcMat, arcHi, limbMat, ...rings.map((r) => r.material)].forEach((m) => m.dispose());
      renderer.dispose(); canvas.remove();
    },
  };
  return api;
}

/* ---------------- canvas-2D renderer (no WebGL / three.js failed) ---------------- */
function make2D(stage, data) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);
  const g = canvas.getContext("2d");
  let W = 1, H = 1, dpr = 1, theme = null, active = null;
  const geo = () => ({ cx: W / 2, cy: H / 2, r: Math.min(W, H) * GLOBE_R });
  const api = {
    resize({ w, h }) { W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); },
    setTheme(t) { theme = t; },
    setActive(id) { active = id; },
    render(S) {
      if (!theme) return;
      const { cx, cy, r } = geo();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = css(theme.dot);
      for (const p of data.dots) {
        const q = rot(p, S.lat, S.lon);
        if (q[2] <= 0) continue;
        const f = Math.min(1, q[2] / 0.5), d = 0.9 * (0.45 + 0.55 * Math.sqrt(q[2]));
        g.globalAlpha = 0.2 + 0.8 * f;
        g.fillRect(cx + q[0] * r - d, cy - q[1] * r - d, 2 * d, 2 * d);
      }
      g.globalAlpha = 1;
      g.strokeStyle = css(theme.limb); g.lineWidth = 1;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = css(theme.accent);
      for (const a of data.arcs) {
        g.globalAlpha = active ? (a.city.id === active ? 1 : 0.28) : 0.7;
        g.beginPath(); let pen = false;
        for (const p of a.pts) {
          const q = rot(p, S.lat, S.lon);
          if (q[2] <= 0.04 || Math.hypot(q[0], q[1]) > 0.97) { pen = false; continue; }
          const x = cx + q[0] * r, y = cy - q[1] * r;
          if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; }
        }
        g.stroke();
      }
      g.globalAlpha = 1; g.fillStyle = css(theme.accent);
      CITIES.forEach((c, i) => {
        const q = rot(data.cityPos[i], S.lat, S.lon);
        if (q[2] <= 0) return;
        const x = cx + q[0] * r, y = cy - q[1] * r;
        g.beginPath(); g.arc(x, y, c.origin ? 3 : 2.5, 0, Math.PI * 2); g.fill();
        if (c.origin || c.id === active) { g.beginPath(); g.arc(x, y, c.id === active ? 8 : 6, 0, Math.PI * 2); g.stroke(); }
      });
    },
    project(p) {
      const { cx, cy, r } = geo();
      const S = window.__fxGlobe && window.__fxGlobe.state;
      const q = rot(p, S.lat, S.lon);
      return { x: cx + q[0] * r, y: cy - q[1] * r, z: q[2] };
    },
    dispose() { canvas.remove(); },
  };
  return api;
}
