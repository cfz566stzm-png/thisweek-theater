/* 이번주극장 — 영화 검색엔진 (영시미식)
   제목·영문명·감독·장르·키워드 + 한글 초성(ㅇㅂㅈㅅ → 어벤져스) 즉시 검색.
   · 통합 뷰의 히어로·영화 섹션 검색창: 입력하는 동안 카드 목록을 그대로 걸러 준다.
   · 모든 페이지의 헤더 돋보기: 같은 엔진을 시트(overlay)로 띄운다.
   선택하면 영화 상세·공식 예고편·캘린더 담기로 바로 이어진다. 외부 요청 없음. */
(function () {
  "use strict";
  var dataEl = document.getElementById("searchData");
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var MOVIES = (DATA && DATA.movies) || [];
  if (!MOVIES.length) return;

  var ROOT = (document.body.getAttribute("data-root") || "") + "";
  /* 문서 깊이에 맞춰 상대 경로를 계산한다 (모든 페이지 공통 스크립트) */
  (function () {
    var scripts = document.getElementsByTagName("script");
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute("src") || "";
      var m = src.match(/^(.*)assets\/search\.js$/);
      if (m) { ROOT = m[1]; break; }
    }
  })();

  /* ---------- 초성 ---------- */
  var CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
  function toChoseong(s) {
    return String(s || "").replace(/[\uAC00-\uD7A3]/g, function (ch) {
      return CHO[Math.floor((ch.charCodeAt(0) - 0xAC00) / 588)];
    });
  }
  function isJamo(q) { return /[\u3131-\u314E]/.test(q); }
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[\s·・,.\-–—:!?'"()\[\]]/g, "");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtAud(n) {
    if (n == null) return "";
    n = Number(n);
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "만";
    return n.toLocaleString("ko-KR") + "명";
  }

  /* 검색용 색인 — 페이지를 열 때 한 번만 만든다 */
  var INDEX = MOVIES.map(function (m) {
    var t = m.t || "", en = m.e || "", g = m.g || "", d = m.d || "";
    var kw = (m.kw || []).join(" ");
    return {
      m: m,
      tNorm: norm(t), enNorm: norm(en), gNorm: norm(g), dNorm: norm(d), kNorm: norm(kw + " " + (m.mo || "")),
      titleCho: toChoseong(norm(t)),
      allCho: toChoseong(norm([t, d, g, kw, m.mo].join(" ")))
    };
  });

  /* 점수 — 0 제목 일치 · 1 제목 시작 · 2 제목 포함 · 3 초성 시작 · 4 초성 포함(3자↑)
     5 영문명 · 6 감독 · 7 장르·키워드 · -1 불일치 */
  function scoreRow(row, q) {
    var nq = norm(q);
    if (!nq) return -1;
    var jamo = isJamo(q);
    if (row.tNorm === nq) return 0;
    if (row.tNorm.indexOf(nq) === 0) return 1;
    if (row.tNorm.indexOf(nq) >= 0) return 2;
    if (jamo) {
      var qj = q.replace(/\s+/g, "");
      if (row.titleCho.indexOf(qj) === 0) return 3;
      if (qj.length >= 2 && row.titleCho.indexOf(qj) >= 0) return 4;
      if (qj.length >= 3 && row.allCho.indexOf(qj) >= 0) return 6;
      return -1;
    }
    if (row.enNorm.indexOf(nq) >= 0) return 5;
    /* 한 글자 검색은 제목·영문명에서만 — 감독·장르까지 보면 결과가 너무 넓어진다 */
    if (nq.length < 2) return -1;
    if (row.dNorm.indexOf(nq) >= 0) return 6;
    if (row.gNorm.indexOf(nq) >= 0 || row.kNorm.indexOf(nq) >= 0) return 7;
    return -1;
  }

  function search(q) {
    q = (q || "").trim();
    if (!q) return [];
    var out = [];
    for (var i = 0; i < INDEX.length; i++) {
      var s = scoreRow(INDEX[i], q);
      if (s >= 0) out.push({ row: INDEX[i], s: s, i: i });
    }
    out.sort(function (a, b) {
      if (a.s !== b.s) return a.s - b.s;
      var ra = (a.row.m.rk || 999), rb = (b.row.m.rk || 999);
      if (ra !== rb) return ra - rb;
      return a.i - b.i;
    });
    return out.map(function (x) { return x.row.m; });
  }

  /* ---------- 결과 한 줄 ---------- */
  function resultHtml(m, idx, active) {
    var sub = [m.g, m.d ? "감독 " + m.d : "", m.rt, m.r].filter(Boolean).join(" · ");
    var fact = m.rk ? "12.17 박스오피스 " + m.rk + "위" : (m.tg || "");
    var trailer = m.v
      ? '<button class="sr-act trailer-btn" type="button" data-trailer="' + esc(m.v) + '" data-trailer-movie="' + esc(m.t) +
        '" data-trailer-video="' + esc(m.vd) + '" data-trailer-channel="' + esc(m.vc) + '" data-trailer-channel-url="' + esc(m.cu) +
        '" aria-label="' + esc(m.t) + ' 공식 예고편 재생">▶ 예고편</button>'
      : "";
    return '<div class="sr-item' + (active ? " is-active" : "") + '" role="option" aria-selected="' + (active ? "true" : "false") + '" data-sr-idx="' + idx + '">' +
      '<a class="sr-main" href="' + ROOT + 'movies/' + esc(m.s) + '/">' +
        '<span class="sr-thumb" style="--p:' + esc(m.p) + ';--a:' + esc(m.a) + '">' + esc(m.mo || "") + '</span>' +
        '<span class="sr-text"><b>' + esc(m.t) + '</b><span class="sr-sub">' + esc(sub) + '</span>' +
        '<span class="sr-fact">' + esc(fact) + '</span></span>' +
      '</a>' +
      '<span class="sr-acts">' + trailer +
        '<button class="sr-act" type="button" data-sr-cal data-cal-movie="' + esc(m.c) + '">＋ 캘린더</button>' +
      '</span>' +
    '</div>';
  }

  function emptyHtml(q) {
    return '<div class="sr-empty"><b>‘' + esc(q) + '’에 맞는 영화가 없습니다.</b>' +
      '<span>다른 검색어나 초성(예: ㅇㅂㅈㅅ)으로 찾으세요.</span>' +
      suggestChips(true) + '</div>';
  }

  /* 검색 시트를 열었을 때의 출발점 — 인기 영화와 예시 검색어 */
  function popularMovies(n) {
    return MOVIES.slice().sort(function (a, b) {
      return (a.rk || 999) - (b.rk || 999);
    }).slice(0, n || 4);
  }
  function suggestChips(compact) {
    var pop = popularMovies(compact ? 3 : 4);
    var keys = ["ㅇㅂㅈㅅ", "재개봉", "IMAX", "가족"];
    var movies = '<div class="so-suggest">';
    pop.forEach(function (m) {
      movies += '<a href="' + ROOT + 'movies/' + esc(m.s) + '/">' + esc(m.t) + (m.rk ? " " + m.rk + "위" : "") + '</a>';
    });
    movies += '</div>';
    var words = '<div class="so-suggest">';
    keys.forEach(function (k) {
      words += '<button type="button" data-sg-q="' + esc(k) + '">' + esc(k) + '</button>';
    });
    words += '</div>';
    if (compact) return movies + words;
    return '<div class="so-sg-group"><span class="sg-k">많이 보는 영화</span>' + movies + "</div>" +
      '<div class="so-sg-group"><span class="sg-k">추천 검색어</span>' + words + "</div>";
  }
  function startHtml() {
    /* 묶음 이름(많이 보는 영화 · 추천 검색어)은 suggestChips가 한 번만 그린다 */
    return '<div class="so-empty-start">' + suggestChips(false) + '</div>';
  }

  /* ---------- 검색창 한 개를 붙이는 함수 ---------- */
  function bindBox(box, opts) {
    if (!box) return null;
    var isolated = !!(opts && opts.isolated);   /* 검색 시트는 통합 뷰 필터와 상태를 공유하지 않는다 */
    var input = box.querySelector(".ms-input");
    var list = box.querySelector("[data-ms-list]");
    var clear = box.querySelector("[data-ms-clear]");
    var noDrop = box.getAttribute("data-ms-nodrop") === "1";
    if (!input) return null;
    var api = { box: box, input: input, results: [], active: -1, isolated: isolated };

    function paint() {
      var q = input.value.trim();
      if (clear) clear.hidden = !input.value;
      api.results = search(q);
      if (noDrop || !list) return;
      if (!q) {
        /* 빈 상태에서도 출발점을 준다 — 인기 영화·예시 검색어 칩 */
        list.innerHTML = startHtml();
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        api.active = -1;
        return;
      }
      api.active = api.results.length ? 0 : -1;
      var shown = api.results.slice(0, 7);
      var zeroCls = api.results.length ? "" : ' class="is-zero"';
      list.innerHTML = '<div class="sr-head"><b' + zeroCls + '>' + api.results.length + '</b>편 찾음' +
        '<span class="sr-keys">↑↓ 이동 · Enter 열기</span></div>' +
        (shown.length ? shown.map(function (m, i) { return resultHtml(m, i, i === api.active); }).join("")
                      : emptyHtml(q)) +
        (api.results.length > shown.length
          ? '<button class="sr-more" type="button" data-sr-all>' + api.results.length + '편 모두 보기 →</button>' : "");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    function setActive(i) {
      if (!list || list.hidden) return;
      var items = list.querySelectorAll(".sr-item");
      if (!items.length) return;
      api.active = (i + items.length) % items.length;
      for (var k = 0; k < items.length; k++) {
        var on = k === api.active;
        items[k].classList.toggle("is-active", on);
        items[k].setAttribute("aria-selected", on ? "true" : "false");
      }
      var cur = items[api.active];
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
    }

    function go(i) {
      var m = api.results[i];
      if (!m) return;
      window.location.href = ROOT + "movies/" + m.s + "/";
    }

    function pushQuery(force) {
      if (!isolated) emitQuery(input.value, api, force);
    }
    input.addEventListener("input", function () {
      paint();
      pushQuery();
    });
    input.addEventListener("compositionend", function () {
      paint();
      pushQuery();
    });
    input.addEventListener("focus", function () {
      if (input.value.trim()) paint();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(api.active + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(api.active - 1); }
      else if (e.key === "Enter") {
        if (api.active >= 0) { e.preventDefault(); go(api.active); }
        else if (input.value.trim()) { e.preventDefault(); pushQuery(true); }
      } else if (e.key === "Escape") {
        if (list && !list.hidden) { list.hidden = true; input.setAttribute("aria-expanded", "false"); }
        else { input.blur(); closeOverlay(); }
      }
    });
    if (clear) clear.addEventListener("click", function () {
      input.value = "";
      paint();
      pushQuery();
      input.focus();
    });
    box.addEventListener("click", function (ev) {
      /* 칩을 누르면 paint()가 목록을 다시 그리며 눌린 칩이 DOM에서 빠진다.
         바깥 클릭으로 오인해 목록을 닫지 않도록 이 클릭을 표시해 둔다. */
      box.__insideClick = ev;
      var sg = ev.target.closest("[data-sg-q]");
      if (sg) {
        ev.preventDefault();
        input.value = sg.getAttribute("data-sg-q") || "";
        paint();
        pushQuery();
        input.focus();
        return;
      }
      var act = ev.target.closest("[data-sr-act], [data-sr-cal], [data-sr-trailer], [data-sr-all]");
      if (!act) return;
      if (act.hasAttribute("data-sr-all")) {
        ev.preventDefault();
        pushQuery(true);
        closeOverlay();
      }
      /* 예고편·캘린더 버튼은 각각 site.js·calendar.js가 처리하고, 여기서는 시트만 닫는다 */
      if (act.hasAttribute("data-sr-trailer") || act.hasAttribute("data-sr-cal")) closeOverlay();
    });
    document.addEventListener("click", function (ev) {
      if (!list || list.hidden) return;
      if (box.__insideClick === ev) return;
      if (box.contains(ev.target)) return;
      /* 시트를 연 돋보기 버튼 클릭으로 방금 연 목록은 닫지 않는다 */
      if (ev.target.closest && ev.target.closest("[data-search-open]")) return;
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("compositionend", function (ev) {
      if (ev.target === input) { paint(); pushQuery(); }
    }, true);
    api.paint = paint;
    return api;
  }

  /* ---------- 통합 뷰: 검색어가 영화 카드 목록을 거른다 ---------- */
  var grid = document.getElementById("hubMovieGrid");
  var countEl = document.getElementById("hubMovieCount");
  var noteEl = document.getElementById("hubMovieNote");
  var emptyEl = document.getElementById("hubMovieEmpty");
  var movieMoreBtn = document.getElementById("hubMovieMore");
  var theaterMoreBtn = document.getElementById("hubTheaterMore");
  /* 2026-12-18j — 홈 통합 뷰는 처음에 12개만 보여 주고 ‘전체 펼치기’로 펼친다. 검색·필터 중에는 전부 보여 준다 */
  var HUB_MOVIE_LIMIT = 12;
  var HUB_THEATER_LIMIT = 12;
  var hubExpanded = { movies: false, theaters: false };
  var state = { q: "", tag: "ALL", format: "ALL" };
  var boxes = [];

  /* 필터 칩의 숫자를 지금 조건에 맞춰 다시 센다 — 전체 42편 숫자만 박혀 있던 문제 */
  function updateChipCounts() {
    if (!grid) return;
    var items = Array.prototype.slice.call(grid.querySelectorAll("[data-hub-item]"));
    function matches(it, except) {
      var fmt = (it.getAttribute("data-formats") || "").split("|");
      if (except !== "tag" && state.tag !== "ALL" && it.getAttribute("data-tag") !== state.tag) return false;
      if (except !== "format" && state.format !== "ALL" && fmt.indexOf(state.format) < 0) return false;
      return true;
    }
    var tagBox = document.getElementById("hubTagChips");
    if (tagBox) {
      Array.prototype.forEach.call(tagBox.querySelectorAll("[data-hub-tag]"), function (c) {
        var v = c.getAttribute("data-hub-tag");
        var n = items.filter(function (it) {
          if (v !== "ALL" && it.getAttribute("data-tag") !== v) return false;
          var fmt = (it.getAttribute("data-formats") || "").split("|");
          return state.format === "ALL" || fmt.indexOf(state.format) >= 0;
        }).length;
        var b = c.querySelector("b");
        if (b) b.textContent = String(n);
        c.disabled = n === 0 && v !== "ALL";
      });
    }
    var fmtBox = document.getElementById("hubFormatChips");
    if (fmtBox) {
      Array.prototype.forEach.call(fmtBox.querySelectorAll("[data-format]"), function (c) {
        var v = c.getAttribute("data-format");
        var n = items.filter(function (it) {
          if (!matches(it, "format")) return false;
          var fmt = (it.getAttribute("data-formats") || "").split("|");
          return v === "ALL" || fmt.indexOf(v) >= 0;
        }).length;
        var b = c.querySelector("b");
        if (b) b.textContent = String(n);
        c.disabled = n === 0 && v !== "ALL";
      });
    }
  }

  function hubFilter() {
    if (!grid) return;
    var items = grid.querySelectorAll("[data-hub-item]");
    var q = state.q.trim();
    var filtering = !!(q || state.tag !== "ALL" || state.format !== "ALL");
    var limit = (!filtering && !hubExpanded.movies) ? HUB_MOVIE_LIMIT : Infinity;
    var found = {};
    search(q).forEach(function (m) { found[m.c] = true; });
    var shown = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var code = it.getAttribute("data-code");
      var fmt = (it.getAttribute("data-formats") || "").split("|");
      var ok = true;
      if (state.tag !== "ALL" && it.getAttribute("data-tag") !== state.tag) ok = false;
      if (ok && state.format !== "ALL" && fmt.indexOf(state.format) < 0) ok = false;
      if (ok && q) ok = !!found[code];
      if (ok) shown += 1;
      it.hidden = !ok || shown > limit;
      if (ok) {
        if (!it.dataset.shown) {
          it.dataset.shown = "1";
          it.classList.add("is-in");
          window.setTimeout(function (node) {
            return function () { node.removeAttribute("data-shown"); };
          }(it), 420);
        }
      }
    }
    if (countEl) { countEl.textContent = String(shown); countEl.classList.toggle("is-zero", shown === 0); }
    updateChipCounts();
    if (movieMoreBtn) {
      movieMoreBtn.hidden = filtering || shown <= HUB_MOVIE_LIMIT;
      movieMoreBtn.setAttribute("aria-expanded", hubExpanded.movies ? "true" : "false");
      movieMoreBtn.innerHTML = hubExpanded.movies ? "접기" : "전체 펼치기 <b>" + shown + "</b>편";
    }
    if (noteEl) {
      var bits = [];
      if (q) bits.push("‘" + q + "’ 검색");
      if (state.tag !== "ALL") bits.push(state.tag);
      if (state.format !== "ALL") bits.push(state.format);
      if (!bits.length) bits.push(hubExpanded.movies || shown <= HUB_MOVIE_LIMIT ? shown + "편 전체" : "먼저 " + HUB_MOVIE_LIMIT + "편 표시");
      noteEl.textContent = bits.join(" · ");
    }
    if (emptyEl) emptyEl.hidden = shown !== 0;
  }

  if (movieMoreBtn) movieMoreBtn.addEventListener("click", function () {
    hubExpanded.movies = !hubExpanded.movies;
    hubFilter();
    if (!hubExpanded.movies) {
      var sec = document.getElementById("movies");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  function emitQuery(value, fromBox, force) {
    state.q = value || "";
    boxes.forEach(function (api) {
      if (api && api.input && api !== fromBox && api.input.value !== state.q) api.input.value = state.q;
    });
    hubFilter();
    if (force && grid) {
      var sec = document.getElementById("movies");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      if (location.hash !== "#movies") {
        try { history.replaceState(null, "", "#movies"); } catch (e) {}
      }
    }
  }

  /* ---------- 통합 뷰 필터 칩 ---------- */
  var HUB_STATE_KEY = "ibk_hub_filter_v1";
  function saveHubState() {
    if (!grid) return;
    try { sessionStorage.setItem(HUB_STATE_KEY, JSON.stringify({ tag: state.tag, format: state.format })); } catch (e) {}
  }
  function bindChips(boxId, attr, key) {
    var box = document.getElementById(boxId);
    if (!box) return;
    box.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[" + attr + "]");
      if (!chip) return;
      var val = chip.getAttribute(attr) || "ALL";
      state[key] = val;
      saveHubState();
      Array.prototype.forEach.call(box.querySelectorAll("[" + attr + "]"), function (c) {
        var on = c === chip;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      hubFilter();
    });
  }
  bindChips("hubTagChips", "data-hub-tag", "tag");
  bindChips("hubFormatChips", "data-format", "format");
  /* 영화 상세를 보고 돌아와도 고른 태그·포맷이 유지된다 */
  if (grid) {
    var savedHub = null;
    try { savedHub = JSON.parse(sessionStorage.getItem(HUB_STATE_KEY) || "null"); } catch (e) {}
    if (savedHub && (savedHub.tag !== "ALL" || savedHub.format !== "ALL")) {
      state.tag = savedHub.tag || "ALL";
      state.format = savedHub.format || "ALL";
      [["hubTagChips", "data-hub-tag", state.tag], ["hubFormatChips", "data-format", state.format]].forEach(function (cfg) {
        var box = document.getElementById(cfg[0]);
        if (!box) return;
        Array.prototype.forEach.call(box.querySelectorAll("[" + cfg[1] + "]"), function (c) {
          var on = (c.getAttribute(cfg[1]) || "ALL") === cfg[2];
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
      });
      hubFilter();
    }
  }

  var resetBtn = document.querySelector("[data-hub-reset]");
  if (resetBtn) resetBtn.addEventListener("click", function () {
    state.q = ""; state.tag = "ALL"; state.format = "ALL";
    boxes.forEach(function (api) { if (api && api.input) api.input.value = ""; if (api && api.paint) api.paint(); });
    ["hubTagChips", "hubFormatChips"].forEach(function (id) {
      var b = document.getElementById(id);
      if (!b) return;
      Array.prototype.forEach.call(b.querySelectorAll(".fchip"), function (c) {
        var on = (c.getAttribute("data-hub-tag") || c.getAttribute("data-format")) === "ALL";
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
    hubFilter();
  });

  /* ---------- 극장 지역 칩 ---------- */
  var thGrid = document.getElementById("hubTheaterGrid");
  if (thGrid) {
    var chipBox = document.getElementById("hubRegionChips");
    var thRegion = "ALL";
    var theaterFilter = function () {
      var val = thRegion;
      var filtering = val !== "ALL";
      var limit = (!filtering && !hubExpanded.theaters) ? HUB_THEATER_LIMIT : Infinity;
      var shown = 0;
      Array.prototype.forEach.call(thGrid.querySelectorAll("[data-hub-theater]"), function (t) {
        var ok = val === "ALL" || t.getAttribute("data-region") === val;
        if (ok) shown += 1;
        t.hidden = !ok || shown > limit;
      });
      var cnt = document.getElementById("hubTheaterCount");
      var note = document.getElementById("hubTheaterNote");
      if (cnt) cnt.textContent = String(shown);
      if (note) {
        if (val === "ALL") note.textContent = hubExpanded.theaters || shown <= HUB_THEATER_LIMIT ? "서울·경기·충남·대전·부산 전체" : "먼저 " + HUB_THEATER_LIMIT + "곳 표시";
        else {
          var chip = chipBox.querySelector('[data-hub-region="' + val + '"]');
          var label = chip ? chip.textContent.replace(/\s*\d+\s*$/, "").replace(/\s+/g, " ").trim() : val;
          note.textContent = label + " 지역만 보는 중";
        }
      }
      if (theaterMoreBtn) {
        theaterMoreBtn.hidden = filtering || shown <= HUB_THEATER_LIMIT;
        theaterMoreBtn.setAttribute("aria-expanded", hubExpanded.theaters ? "true" : "false");
        theaterMoreBtn.innerHTML = hubExpanded.theaters ? "접기" : "전체 펼치기 <b>" + shown + "</b>곳";
      }
    };
    if (theaterMoreBtn) theaterMoreBtn.addEventListener("click", function () {
      hubExpanded.theaters = !hubExpanded.theaters;
      theaterFilter();
      if (!hubExpanded.theaters) {
        var sec = document.getElementById("theaters");
        if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    if (chipBox) chipBox.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-hub-region]");
      if (!chip) return;
      thRegion = chip.getAttribute("data-hub-region");
      Array.prototype.forEach.call(chipBox.querySelectorAll("[data-hub-region]"), function (c) {
        var on = c === chip;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      theaterFilter();
    });
    theaterFilter();
  }
  if (grid) hubFilter();

  /* ---------- 시트(overlay) — 모든 페이지의 헤더 돋보기 ---------- */
  var overlay = document.getElementById("searchOverlay");
  var overlayInput = document.getElementById("searchOverlayInput");
  var overlayApi = null;
  var lastFocus = null;

  function openOverlay() {
    if (!overlay) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add("cal-lock");
    if (!overlayApi) overlayApi = bindBox(overlay.querySelector("[data-msearch]"), { isolated: true });
    if (overlayInput) {
      overlayInput.value = "";
      window.setTimeout(function () { try { overlayInput.focus(); } catch (e) {} }, 30);
      try { overlayApi.paint(); } catch (e) {}
    }
    document.addEventListener("keydown", overlayEsc);
  }
  function overlayEsc(e) { if (e.key === "Escape") closeOverlay(); }
  function closeOverlay() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
    document.removeEventListener("keydown", overlayEsc);
    /* 예고편·캘린더 모달이 위에 떠 있으면 배경 스크롤 잠금은 그쪽이 이어받는다 */
    var tmodal = document.getElementById("trailerModal");
    var cmodal = document.getElementById("calModal");
    var otherOpen = (tmodal && !tmodal.hidden) || (cmodal && !cmodal.hidden);
    if (!otherOpen) document.body.classList.remove("cal-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (overlay) {
    overlay.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-search-close]")) closeOverlay();
    });
  }
  document.addEventListener("click", function (ev) {
    var trigger = ev.target.closest("[data-search-open]");
    if (!trigger) return;
    ev.preventDefault();
    var hero = document.getElementById("hubSearch");
    if (hero && grid) {
      /* 통합 뷰에서는 시트 대신 히어로 검색창으로 바로 이동 */
      if (hero.scrollIntoView) hero.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(function () { try { hero.focus(); } catch (e) {} }, 260);
      return;
    }
    openOverlay();
  });

  /* ---------- 붙이기 ---------- */
  ["hubSearch", "moviesSearch"].forEach(function (id) {
    var box = document.querySelector('[data-ms-uid="' + id + '"]');
    if (box) { var api = bindBox(box); if (api) boxes.push(api); }
  });
  if (overlay) overlayApi = bindBox(overlay.querySelector("[data-msearch]"), { isolated: true });


  /* 검색 결과의 예고편·캘린더 버튼: 각각 site.js·calendar.js가 처리하므로 여기서는 시트만 닫는다 */
  document.addEventListener("click", function (ev) {
    var act = ev.target.closest(".sr-acts .sr-act");
    if (!act) return;
    window.setTimeout(closeOverlay, 0);
  });

  /* ---------- 푸터/통합 뷰 앵커: 부드럽게 이동 ---------- */
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute("href").slice(1);
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    ev.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (history.replaceState) { try { history.replaceState(null, "", "#" + id); } catch (e) {} }
  });
})();
