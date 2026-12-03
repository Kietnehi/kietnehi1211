/* enhance-top.js — behaviour for nav, terminal and GitHub stats (main page) */
(function () {
  "use strict";

  var lang = function () { return localStorage.getItem("language") === "vi" ? "vi" : "en"; };
  // Create an element whose text follows the site's data-en / data-vi i18n pattern.
  function i18nEl(tag, cls, en, vi) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    el.dataset.en = en;
    el.dataset.vi = vi;
    el.textContent = lang() === "vi" ? vi : en;
    return el;
  }

  /* ------------------------------------------------------------------
   * 1. Mobile menu: icon swap, aria state, close on Escape / outside tap.
   *    script.js toggles the .hidden class; we only mirror that state.
   * ------------------------------------------------------------------ */
  (function mobileMenu() {
    var btn = document.getElementById("mobile-menu-btn");
    var menu = document.getElementById("mobile-menu");
    if (!btn || !menu) return;
    var icon = btn.querySelector("i");
    function sync() {
      var open = !menu.classList.contains("hidden");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      if (icon) {
        icon.classList.toggle("fa-bars", !open);
        icon.classList.toggle("fa-xmark", open);
      }
    }
    new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.classList.contains("hidden")) menu.classList.add("hidden");
    });
    document.addEventListener("click", function (e) {
      if (menu.classList.contains("hidden")) return;
      if (menu.contains(e.target) || btn.contains(e.target)) return;
      menu.classList.add("hidden");
    });
    sync();
  })();

  /* ------------------------------------------------------------------
   * 2. Terminal: reserve the final height up-front so the window does not
   *    grow line by line (no layout shift, no half-empty box).
   * ------------------------------------------------------------------ */
  (function terminalHeight() {
    var body = document.getElementById("terminal-body");
    var lines = window.__termLines;
    if (!body || !Array.isArray(lines)) return;
    function measure() {
      var ghost = body.cloneNode(false);
      ghost.removeAttribute("id");
      ghost.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;min-height:0;height:auto;width:" + body.clientWidth + "px";
      lines.forEach(function (entry) {
        var div = document.createElement("div");
        div.className = "term-line visible";
        if (entry.type === "blank") div.innerHTML = "&nbsp;";
        else if (entry.type === "cmd") div.innerHTML = '<span class="term-prompt">kietnehi@macbook ~ % </span><span class="term-cmd"></span>';
        else (entry.parts || []).forEach(function (p) {
          var s = document.createElement("span");
          s.className = "term-out " + (p.cls || "");
          s.textContent = p.text;
          div.appendChild(s);
        });
        if (entry.type === "cmd") div.lastChild.textContent = entry.cmd;
        ghost.appendChild(div);
      });
      // trailing cursor line
      var cur = document.createElement("div");
      cur.className = "term-line visible";
      cur.innerHTML = '<span class="term-prompt">kietnehi@macbook ~ % </span>';
      ghost.appendChild(cur);
      body.parentNode.appendChild(ghost);
      var h = ghost.offsetHeight;
      ghost.remove();
      if (h > 0) body.style.minHeight = h + "px";
    }
    measure();
    var t;
    window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(measure, 150); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  })();

  /* ------------------------------------------------------------------
   * 3. GitHub stats: live numbers from the public REST API, cached in
   *    localStorage for 6h, with a static snapshot as fallback.
   * ------------------------------------------------------------------ */
  (function githubStats() {
    var root = document.getElementById("github-stats");
    if (!root) return;
    var USER = "Kietnehi";
    var CACHE_KEY = "ui-gh-stats-v1";
    var TTL = 6 * 60 * 60 * 1000;

    // Language colours are neutral on purpose: the top language gets the accent, the rest step down
    // a stone scale (see .gh-seg-N / .gh-dot-N in enhance-top.css). No per-language rainbow.
    var segClass = function (i) { return "gh-seg-" + Math.min(i, 6); };

    // Snapshot taken Dec 2026 — used when the API is rate-limited or offline.
    var FALLBACK = {
      repos: 83, followers: 32, stars: 78, since: 2023,
      langs: [["Jupyter Notebook", 16], ["Python", 7], ["PHP", 5], ["JavaScript", 3], ["TypeScript", 3], ["Shell", 2], ["HTML", 2], ["CSS", 1], ["Java", 1], ["Smalltalk", 1]],
      top: [
        { name: "AI-FOR-EDUCATION", description: "AI Agent Education is an end-to-end AI learning platform for teachers and students, offering personalized learning, content generation, and automated assessment.", language: "TypeScript", stars: 13, forks: 1, url: "https://github.com/Kietnehi/AI-FOR-EDUCATION" },
        { name: "RAG", description: "Full-stack solution for VQA, image captioning, and RAG, supporting open-source LLMs with Gemini real-time search, ChromaDB and Docker.", language: "Jupyter Notebook", stars: 4, forks: 1, url: "https://github.com/Kietnehi/RAG" },
        { name: "WebScrapingAndMakePredict", description: "Scrapes data from websites and uses it to make predictions, combining web scraping with machine learning to automate data collection and modeling.", language: "Jupyter Notebook", stars: 4, forks: 0, url: "https://github.com/Kietnehi/WebScrapingAndMakePredict" }
      ],
      fetchedAt: 0
    };

    function summarise(user, repos) {
      var own = repos.filter(function (r) { return !r.fork; });
      var counts = {};
      own.forEach(function (r) { if (r.language) counts[r.language] = (counts[r.language] || 0) + 1; });
      var langs = Object.keys(counts).map(function (k) { return [k, counts[k]]; })
        .sort(function (a, b) { return b[1] - a[1]; });
      var top = own.filter(function (r) { return r.name.toLowerCase() !== USER.toLowerCase(); })
        .sort(function (a, b) {
          return (b.stargazers_count - a.stargazers_count) || (new Date(b.pushed_at) - new Date(a.pushed_at));
        })
        .slice(0, 3)
        .map(function (r) {
          return { name: r.name, description: r.description || "", language: r.language, stars: r.stargazers_count, forks: r.forks_count, url: r.html_url };
        });
      return {
        repos: user.public_repos,
        followers: user.followers,
        stars: own.reduce(function (s, r) { return s + (r.stargazers_count || 0); }, 0),
        since: new Date(user.created_at).getFullYear(),
        langs: langs,
        top: top,
        fetchedAt: Date.now()
      };
    }

    function readCache() {
      try {
        var c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
        if (c && c.data && typeof c.data.repos === "number") return c;
      } catch (e) { /* ignore */ }
      return null;
    }

    function fetchLive() {
      var opts = { headers: { Accept: "application/vnd.github+json" } };
      if (window.AbortController) { // do not leave the footnote on "Syncing…" if the API hangs
        var ctl = new AbortController();
        setTimeout(function () { ctl.abort(); }, 8000);
        opts.signal = ctl.signal;
      }
      return Promise.all([
        fetch("https://api.github.com/users/" + USER, opts),
        fetch("https://api.github.com/users/" + USER + "/repos?per_page=100&type=owner", opts)
      ]).then(function (res) {
        if (!res[0].ok || !res[1].ok) throw new Error("GitHub API " + res[0].status + "/" + res[1].status);
        return Promise.all([res[0].json(), res[1].json()]);
      }).then(function (j) {
        if (!Array.isArray(j[1])) throw new Error("bad repos payload");
        return summarise(j[0], j[1]);
      });
    }

    var fmt = function (n) { return Number(n).toLocaleString("en-US"); };

    function countUp(el, to) {
      var from = parseInt((el.textContent || "0").replace(/\D/g, ""), 10) || 0;
      if (el.dataset.gh === "since" || from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.textContent = el.dataset.gh === "since" ? String(to) : fmt(to);
        return;
      }
      var start = null, dur = 900;
      function step(ts) {
        if (start === null) start = ts;
        var p = Math.min(1, (ts - start) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(Math.round(from + (to - from) * eased));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    function renderKpis(d, animate) {
      root.querySelectorAll("[data-gh]").forEach(function (el) {
        var v = d[el.dataset.gh];
        if (typeof v !== "number") return;
        if (animate) countUp(el, v);
        else el.textContent = el.dataset.gh === "since" ? String(v) : fmt(v);
      });
    }

    function renderLangs(d) {
      var bar = document.getElementById("gh-langbar");
      var list = document.getElementById("gh-langlist");
      if (!bar || !list || !d.langs || !d.langs.length) return;
      var total = d.langs.reduce(function (s, l) { return s + l[1]; }, 0);
      var shown = d.langs.slice(0, 6);
      var rest = d.langs.slice(6).reduce(function (s, l) { return s + l[1]; }, 0);
      if (rest > 0) shown.push(["Other", rest]);
      bar.innerHTML = "";
      list.innerHTML = "";
      shown.forEach(function (l, i) {
        var pct = (l[1] / total) * 100;
        var tone = l[0] === "Other" ? "gh-seg-6" : segClass(i);
        var seg = document.createElement("span");
        seg.className = tone;
        seg.style.width = pct + "%";
        seg.title = l[0] + " " + pct.toFixed(1) + "%";
        bar.appendChild(seg);

        var li = document.createElement("li");
        var dot = document.createElement("span");
        dot.className = "ui-gh-langdot " + tone;
        var name = l[0] === "Other"
          ? i18nEl("span", "ui-gh-langname", "Other", "Khác")
          : Object.assign(document.createElement("span"), { className: "ui-gh-langname", textContent: l[0] });
        var val = document.createElement("span");
        val.className = "ui-gh-langpct";
        val.textContent = pct.toFixed(1) + "%";
        li.append(dot, name, val);
        list.appendChild(li);
      });
      bar.setAttribute("aria-label", shown.map(function (l) { return l[0] + " " + ((l[1] / total) * 100).toFixed(0) + "%"; }).join(", "));
    }

    function renderRepos(d) {
      var wrap = document.getElementById("gh-repos");
      if (!wrap || !d.top || !d.top.length) return;
      wrap.innerHTML = "";
      d.top.forEach(function (r) {
        var a = document.createElement("a");
        a.className = "ui-gh-repo";
        a.href = r.url;
        a.target = "_blank";
        a.rel = "noopener";

        var head = document.createElement("span");
        head.className = "ui-gh-repo-name";
        head.innerHTML = '<i class="fas fa-book-bookmark" aria-hidden="true"></i>';
        var nm = document.createElement("span");
        nm.textContent = r.name;
        head.appendChild(nm);
        var arrow = document.createElement("i");
        arrow.className = "fas fa-arrow-up-right-from-square ui-gh-repo-ext";
        arrow.setAttribute("aria-hidden", "true");
        head.appendChild(arrow);

        var desc = document.createElement("span");
        desc.className = "ui-gh-repo-desc";
        desc.textContent = r.description || "—";

        var meta = document.createElement("span");
        meta.className = "ui-gh-repo-meta";
        if (r.language) {
          var lg = document.createElement("span");
          var dot = document.createElement("span");
          dot.className = "ui-gh-langdot";
          lg.append(dot, document.createTextNode(r.language));
          meta.appendChild(lg);
        }
        var st = document.createElement("span");
        st.innerHTML = '<i class="far fa-star" aria-hidden="true"></i> ';
        st.appendChild(document.createTextNode(fmt(r.stars)));
        st.title = "Stars";
        meta.appendChild(st);
        var fk = document.createElement("span");
        fk.innerHTML = '<i class="fas fa-code-fork" aria-hidden="true"></i> ';
        fk.appendChild(document.createTextNode(fmt(r.forks)));
        fk.title = "Forks";
        meta.appendChild(fk);

        a.append(head, desc, meta);
        wrap.appendChild(a);
      });
    }

    function renderUpdated(d, live) {
      var el = document.getElementById("gh-updated");
      if (!el) return;
      el.innerHTML = "";
      var icon = document.createElement("i");
      icon.className = live ? "fas fa-circle-check" : "fas fa-clock-rotate-left";
      icon.setAttribute("aria-hidden", "true");
      el.appendChild(icon);
      el.dataset.state = live === null ? "loading" : live ? "live" : "cached";
      if (live === null) {
        icon.className = "fas fa-arrows-rotate";
        el.appendChild(i18nEl("span", "", "Syncing with GitHub…", "Đang đồng bộ với GitHub…"));
      } else if (live) {
        var when = new Date(d.fetchedAt);
        var stamp = when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
        var stampVi = when.toLocaleDateString("vi-VN", { day: "numeric", month: "numeric", year: "numeric" });
        el.appendChild(i18nEl("span", "", "Synced with GitHub · " + stamp, "Đồng bộ với GitHub · " + stampVi));
      } else {
        el.appendChild(i18nEl("span", "", "Showing cached snapshot · Dec 2026", "Đang hiển thị dữ liệu lưu · 12/2026"));
      }
    }

    function render(d, live, animate) {
      renderKpis(d, animate);
      renderLangs(d);
      renderRepos(d);
      renderUpdated(d, live);
    }

    var cached = readCache();
    var initial = cached ? cached.data : FALLBACK;
    render(initial, cached ? true : null, false);

    if (cached && Date.now() - cached.data.fetchedAt < TTL) return;
    if (!window.fetch) return;
    // back off for 30 min after a failure (e.g. the 60 req/h unauthenticated limit)
    var FAIL_KEY = "ui-gh-stats-fail";
    var lastFail = +localStorage.getItem(FAIL_KEY) || 0;
    if (Date.now() - lastFail < 30 * 60 * 1000) { if (!cached) renderUpdated(FALLBACK, false); return; }

    // Only call the API once the section is close to the viewport.
    var started = false;
    function go() {
      if (started) return;
      started = true;
      fetchLive().then(function (d) {
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: d })); } catch (e) { /* quota */ }
        render(d, true, true);
      }).catch(function () {
        // keep cached/fallback numbers; only the footnote changes
        try { localStorage.setItem(FAIL_KEY, String(Date.now())); } catch (e) { /* ignore */ }
        if (!cached) renderUpdated(FALLBACK, false);
      });
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); }
      }, { rootMargin: "600px 0px" });
      io.observe(root);
    } else {
      go();
    }
  })();

  /* ------------------------------------------------------------------
   * 4. Contribution chart: on narrow screens the chart scrolls
   *    horizontally; start at the most recent weeks (right edge).
   * ------------------------------------------------------------------ */
  (function chartScroll() {
    var sc = document.querySelector("#github-stats .ui-gh-chart-scroll");
    var img = sc && sc.querySelector("img");
    if (!sc || !img) return;
    function toEnd() { sc.scrollLeft = sc.scrollWidth; }
    if (img.complete) toEnd(); else img.addEventListener("load", toEnd);
    window.addEventListener("resize", toEnd);
  })();
})();
