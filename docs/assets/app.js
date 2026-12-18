/* 이번주극장 — progressive enhancement only (no external requests) */
(function () {
  "use strict";

  /* ---------- Theme: follow system unless user chose ---------- */
  var THEME_KEY = "ibk_theme_v1";
  var root = document.documentElement;
  function applyTheme(mode) {
    if (mode === "light" || mode === "dark") root.setAttribute("data-theme", mode);
    else root.removeAttribute("data-theme");
    var btn = document.getElementById("themeToggle");
    if (btn) {
      var isDark = mode === "dark" || (!mode && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      btn.setAttribute("aria-label", isDark ? "라이트 모드로 전환" : "다크 모드로 전환");
      btn.setAttribute("title", isDark ? "라이트 모드로 전환" : "다크 모드로 전환");
      btn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5a8.6 8.6 0 1 0 10.9 10.9Z"/></svg>';
    }
  }
  var savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) {}
  applyTheme(savedTheme);
  var themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = root.getAttribute("data-theme");
      var sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      var isDark = cur === "dark" || (!cur && sysDark);
      var next = isDark ? "light" : "dark";
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      applyTheme(next);
    });
  }

  /* ---------- Viewing card deck (cards page only) ---------- */
  var app = document.getElementById("cardApp");
  var dataEl = document.getElementById("cardData");
  if (!app || !dataEl) return;

  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var movies = data.movies || [];
  var theaters = data.theaters || [];
  var movieByCode = {};
  movies.forEach(function (m) { movieByCode[m.code] = m; });
  var theaterByCode = {};
  theaters.forEach(function (t) { theaterByCode[t.code] = t; });

  var DECK_KEY = "ibk_deck_v2";
  var GRADES = (data.grades && data.grades.length) ? data.grades : [
    { key: "C", name: "일반", p: 55, desc: "홀로그램 없는 매트 카드" },
    { key: "R", name: "레어", p: 28, desc: "은은한 메탈릭 보더" },
    { key: "SR", name: "슈퍼레어", p: 13, desc: "프리즘 포일 홀로그램" },
    { key: "SSR", name: "울트라레어", p: 4, desc: "골드·무지개 홀로그램" }
  ];
  var GRADE_BY_KEY = {};
  GRADES.forEach(function (g) { GRADE_BY_KEY[g.key] = g; });
  var TAG_ORDER = ["이번 주 개봉", "재개봉·기념상영", "최근 개봉", "상영 중", "개봉 예정"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function cleanText(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function cut(s, n) { s = cleanText(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }

  var el = {
    card: document.getElementById("viewingCard"),
    holo: document.getElementById("vHolo"),
    edition: document.getElementById("vEdition"),
    serial: document.getElementById("vSerial"),
    grade: document.getElementById("vGrade"),
    title: document.getElementById("vTitle"),
    en: document.getElementById("vEn"),
    kicker: document.getElementById("vKicker"),
    rating: document.getElementById("vRating"),
    emblem: document.getElementById("vEmblem"),
    formats: document.getElementById("vFormats"),
    facts: document.getElementById("vFacts"),
    director: document.getElementById("vDirector"),
    date: document.getElementById("vDate"),
    theater: document.getElementById("vTheater"),
    format: document.getElementById("vFormat"),
    note: document.getElementById("vNote"),
    backTitle: document.getElementById("bTitle"),
    backNote: document.getElementById("bNote"),
    backMeta: document.getElementById("bMeta"),
    backMovie: document.getElementById("bMovie"),
    backGrade: document.getElementById("bGrade"),
    backNo: document.getElementById("bNo"),
    movieSel: document.getElementById("fMovie"),
    movieCount: document.getElementById("movieCount"),
    dateIn: document.getElementById("fDate"),
    theaterSel: document.getElementById("fTheater"),
    formatSel: document.getElementById("fFormat"),
    noteIn: document.getElementById("fNote"),
    userIn: document.getElementById("fUser"),
    saveBtn: document.getElementById("btnSave"),
    flipBtn: document.getElementById("btnFlip"),
    shareBtn: document.getElementById("btnShare"),
    shareIn: document.getElementById("shareUrl"),
    copyStatus: document.getElementById("copyStatus"),
    deckGrid: document.getElementById("deckGrid"),
    deckCount: document.getElementById("deckCount"),
    deckNote: document.getElementById("deckNote"),
    received: document.getElementById("receivedBanner"),
    receivedText: document.getElementById("receivedText"),
    receivedSave: document.getElementById("btnReceiveSave"),
    movieFormats: document.getElementById("movieFormats"),
    live: document.getElementById("cardLive"),
    drawBtn: document.getElementById("btnDraw"),
    drawResult: document.getElementById("drawResult"),
    gradeOdds: document.getElementById("gradeOdds"),
    pickerRow: document.getElementById("pickerRow"),
    pickerCount: document.getElementById("pickerCount"),
    pickerFilterLabel: document.getElementById("pickerFilterLabel"),
    formatChips: document.getElementById("cardFormatChips")
  };

  var state = {
    movie: movieByCode["20250808"] ? "20250808" : (movies.length ? movies[0].code : ""),
    date: "2026-12-18",
    theater: theaterByCode["005064"] ? "005064" : (theaters.length ? theaters[0].code : ""),
    format: "2D",
    note: "",
    user: "",
    grade: null,
    filter: "ALL"
  };
  var flipped = false;

  /* ---------- 영화 특징 → 카드 테마 · 아이콘 ---------- */
  var ICON = {
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.4 2 4.6 13.2c-.4.5 0 1.3.7 1.3h5.1l-1.4 7.2c-.1.7.8 1.1 1.3.6l8.9-11.3c.4-.5 0-1.3-.7-1.3h-5.2l1.4-7.1c.1-.7-.8-1.1-1.3-.6Z"/></svg>',
    orbit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-24 12 12)"/><circle cx="20.1" cy="7.4" r="1.5" fill="currentColor" stroke="none"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.8c.7 5.6 3 8.4 8.6 10.2-5.6 1.8-7.9 4.6-8.6 10.2-.7-5.6-3-8.4-8.6-10.2C9 10.2 11.3 7.4 12 1.8Z"/><path d="M19.2 15.6c.3 2.1 1.1 3 3.1 3.6-2 .6-2.8 1.5-3.1 3.6-.3-2.1-1.1-3-3.1-3.6 2-.6 2.8-1.5 3.1-3.6Z" opacity=".7"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.6S3.3 15.2 3.3 9.1A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.7 2.4c0 6.1-8.7 11.5-8.7 11.5Z"/></svg>',
    lens: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 3.4 15.6 8M20.6 12h-5.8M16.6 18.2l-3-5M7.4 18.2l3-5M3.4 12h5.8M8.4 8 12 3.4"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12 20 3M16 7l3 3M13.5 9.5l2.5 2.5"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 18.2a2.8 2.8 0 1 1-1.8-2.6V5.2c0-.5.3-.9.8-1l8.2-1.7c.6-.1 1.2.4 1.2 1v11.8a2.8 2.8 0 1 1-1.8-2.6V5.1L9 6.5v11.7Z"/></svg>',
    smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.8"/><path d="M8.2 13.8c1 1.8 2.3 2.7 3.8 2.7s2.8-.9 3.8-2.7"/><circle cx="9" cy="9.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.6" r="1.1" fill="currentColor" stroke="none"/></svg>',
    mask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.2c2.5 1 5.2 1.4 8 1.4s5.5-.4 8-1.4v6.2c0 4.6-3.6 8.4-8 9.8-4.4-1.4-8-5.2-8-9.8V5.2Z"/><path d="M8.5 11.2c.7-.6 1.6-.6 2.3 0M13.2 11.2c.7-.6 1.6-.6 2.3 0M9 15.4c1 .8 2 1.2 3 1.2s2-.4 3-1.2"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7.4 7.6 11 12 4l4.4 7L21 7.4l-1.7 11.2H4.7L3 7.4Zm4 13h10v1.7H7v-1.7Z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 9.5h8M8 14.5h5"/></svg>'
  };
  var THEME_DEFAULT = { colors: ["#1b2a4a", "#3a2b5c", "#0f1626"], accent: "#a5b4fc", icon: "film" };
  var GENRE_THEMES = [
    { re: /액션|어드벤처/, colors: ["#0f2c44", "#1d4a63", "#08131f"], accent: "#7dd3fc", icon: "bolt" },
    { re: /SF/, colors: ["#102a4a", "#1d4b73", "#071325"], accent: "#67e8f9", icon: "orbit" },
    { re: /애니/, colors: ["#123a2b", "#2c5a36", "#0a1c15"], accent: "#86efac", icon: "spark" },
    { re: /멜로|로맨스/, colors: ["#4a1d3a", "#6a2c4e", "#1c0a17"], accent: "#f9a8d4", icon: "heart" },
    { re: /다큐/, colors: ["#243026", "#3d4a34", "#10160f"], accent: "#bef264", icon: "lens" },
    { re: /미스터리/, colors: ["#232353", "#3c3a7a", "#0e0e24"], accent: "#a5b4fc", icon: "key" },
    { re: /공연|뮤지컬/, colors: ["#3b2c12", "#5e481c", "#1a1307"], accent: "#fcd34d", icon: "note" },
    { re: /코미디/, colors: ["#4a2a12", "#6e401c", "#1a0f07"], accent: "#fdba74", icon: "smile" },
    { re: /판타지/, colors: ["#2a1b4d", "#4a2a7a", "#120a24"], accent: "#d8b4fe", icon: "spark" },
    { re: /사극/, colors: ["#2b2233", "#4b3a2e", "#140f1a"], accent: "#e7c07a", icon: "crown" },
    { re: /스릴러/, colors: ["#2a1620", "#4a2433", "#12080f"], accent: "#fb7185", icon: "eye" },
    { re: /범죄/, colors: ["#24211a", "#3f392b", "#11100c"], accent: "#fbbf24", icon: "key" },
    { re: /드라마/, colors: ["#3a1d22", "#5a2a2e", "#1a0c10"], accent: "#fca5a5", icon: "mask" }
  ];
  function themeFor(m) {
    var g = (m && m.genre) || "";
    var tokens = g.split(/[,/·]/).map(function (s) { return s.trim(); }).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      for (var j = 0; j < GENRE_THEMES.length; j++) {
        if (GENRE_THEMES[j].re.test(tokens[i])) return GENRE_THEMES[j];
      }
    }
    return THEME_DEFAULT;
  }
  function ratingMeta(r) {
    var s = r || "";
    if (/청소년/.test(s)) return { short: "청불", key: "19" };
    if (/18/.test(s)) return { short: "18세", key: "18" };
    if (/15/.test(s)) return { short: "15세", key: "15" };
    if (/12/.test(s)) return { short: "12세", key: "12" };
    if (/전체/.test(s)) return { short: "전체", key: "all" };
    return { short: s || "등급 정보 없음", key: "none" };
  }
  function fmtAud(n) {
    if (n == null) return "";
    n = Number(n);
    if (n >= 1000000) return Math.round(n / 10000) + "만";
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "만";
    return n.toLocaleString("ko-KR") + "명";
  }
  function factsFor(m) {
    var out = [];
    if (m.dailyRank) {
      out.push('<span class="hot">★ 12.17 박스오피스 ' + esc(m.dailyRank) + "위</span>");
      if (m.dailyCumAudience != null) out.push("<span>누적 " + esc(fmtAud(m.dailyCumAudience)) + "</span>");
    } else if (m.weeklyRank && m.weeklyRank <= 20) {
      out.push('<span class="hot">50주차 주간 ' + esc(m.weeklyRank) + "위</span>");
    }
    if (m.runtime) out.push("<span>러닝타임 " + esc(m.runtime) + "</span>");
    if (m.year) out.push("<span>" + esc(m.year) + "</span>");
    return out.join("");
  }
  function editionFor(m) {
    if (!m) return "VIEWING CARD";
    if (m.tag === "재개봉·기념상영") return "HOLOGRAPHIC EDITION";
    if (m.tag === "이번 주 개봉") return "FIRST EDITION";
    if (m.tag === "개봉 예정") return "PREVIEW EDITION";
    if (m.tag === "최근 개봉") return "NEW RELEASE EDITION";
    return "SCREENING EDITION";
  }

  function currentMovie() { return movieByCode[state.movie] || movies[0] || null; }
  function currentTheater() { return theaterByCode[state.theater] || theaters[0] || null; }
  function filteredMovies() {
    if (state.filter === "ALL") return movies;
    return movies.filter(function (m) { return (m.formats || []).indexOf(state.filter) >= 0; });
  }

  function syncDrawUi() {
    var g = state.grade && GRADE_BY_KEY[state.grade] ? state.grade : null;
    if (el.drawResult) {
      if (g) {
        el.drawResult.textContent = g + " · " + GRADE_BY_KEY[g].name + " (" + GRADE_BY_KEY[g].p + "%)";
        el.drawResult.setAttribute("data-grade", g);
      } else {
        el.drawResult.textContent = "아직 뽑지 않았어요";
        el.drawResult.setAttribute("data-grade", "none");
      }
    }
    if (el.drawBtn) el.drawBtn.textContent = g ? "다시 뽑기" : "카드 뽑기";
    if (el.gradeOdds) {
      Array.prototype.forEach.call(el.gradeOdds.querySelectorAll("li"), function (li) {
        li.classList.toggle("is-hit", !!g && li.getAttribute("data-grade") === g);
      });
    }
    if (el.backGrade) {
      el.backGrade.textContent = g ? g + " · " + GRADE_BY_KEY[g].name + " (" + GRADE_BY_KEY[g].p + "%)" : "아직 뽑지 않았어요";
    }
  }

  function render() {
    var m = currentMovie();
    var t = currentTheater();
    if (!m) return;
    var th = themeFor(m);
    var angle = 128 + (hashStr(m.code) % 48);
    el.card.style.setProperty("--g1", th.colors[0]);
    el.card.style.setProperty("--g2", th.colors[1]);
    el.card.style.setProperty("--g3", th.colors[2]);
    el.card.style.setProperty("--acc", th.accent);
    el.card.style.setProperty("--g-angle", angle + "deg");

    el.edition.textContent = editionFor(m);
    var serial = 1000 + (hashStr(m.code + state.date + state.theater) % 9000);
    el.serial.textContent = "NO. " + serial + " / " + (state.date || "2026").slice(0, 4);
    el.title.textContent = m.title;
    el.en.textContent = m.titleEn || "";
    el.kicker.textContent = m.genre || "영화";
    var rm = ratingMeta(m.rating);
    if (el.rating) { el.rating.textContent = rm.short; el.rating.setAttribute("data-rating", rm.key); }
    if (el.emblem) el.emblem.innerHTML = ICON[th.icon] || ICON.film;
    if (el.formats) {
      var fmts = (m.formats && m.formats.length) ? m.formats : ["2D"];
      el.formats.innerHTML = fmts.map(function (f) {
        return '<span class="fmt-chip' + (f === state.format ? " is-current" : "") + '">' + esc(f) + "</span>";
      }).join("");
    }
    if (el.facts) el.facts.innerHTML = factsFor(m);
    if (el.director) el.director.textContent = "감독 " + (m.director || "정보 없음");

    var g = state.grade && GRADE_BY_KEY[state.grade] ? state.grade : "none";
    el.card.setAttribute("data-grade", g);
    if (el.grade) {
      el.grade.textContent = g === "none" ? "?" : g;
      el.grade.setAttribute("data-grade", g);
      el.grade.setAttribute("aria-label", g === "none" ? "등급 미정" : ("등급 " + g + " " + GRADE_BY_KEY[g].name));
      el.grade.title = g === "none" ? "아직 뽑지 않았어요" : (GRADE_BY_KEY[g].name + " · " + GRADE_BY_KEY[g].p + "%");
    }

    el.date.textContent = state.date || "-";
    el.theater.textContent = t ? t.name : "-";
    el.format.textContent = state.format || "2D";
    el.note.textContent = state.note ? "“" + cut(state.note, 60) + "”" : "한 줄 기록을 남겨 보세요.";
    el.backTitle.textContent = m.title;
    el.backNote.textContent = state.note || "(아직 한 줄 기록이 없습니다)";
    el.backMeta.textContent = (state.date || "-") + " · " + (t ? t.name : "-") + " · " + (state.format || "2D") + (state.user ? " · by " + state.user : "");
    if (el.backNo) el.backNo.textContent = "NO. " + serial;
    if (el.backMovie) {
      el.backMovie.textContent = [m.genre, m.runtime, rm.short, (m.formats || []).join(", "), m.director ? "감독 " + m.director : ""].filter(Boolean).join(" · ");
    }
    if (el.movieFormats) {
      var fmtsTxt = (m.formats && m.formats.length) ? m.formats.join(", ") : "등록된 상영 포맷 정보 없음";
      el.movieFormats.textContent = (state.filter === "ALL" ? "" : "[" + state.filter + " 필터] ") + "상영 포맷: " + fmtsTxt;
    }
    syncDrawUi();
    // sync form values without clobbering typing
    if (el.movieSel && el.movieSel.value !== state.movie) el.movieSel.value = state.movie;
    if (el.dateIn && el.dateIn.value !== state.date) el.dateIn.value = state.date;
    if (el.theaterSel && el.theaterSel.value !== state.theater) el.theaterSel.value = state.theater;
    if (el.formatSel && el.formatSel.value !== state.format) el.formatSel.value = state.format;
    if (el.noteIn && el.noteIn.value !== state.note) el.noteIn.value = state.note;
    if (el.userIn && el.userIn.value !== state.user) el.userIn.value = state.user;
  }

  function setFlipped(v) {
    flipped = v;
    el.card.classList.toggle("is-flipped", flipped);
    if (el.flipBtn) el.flipBtn.textContent = flipped ? "앞면 보기" : "카드 뒤집기";
    if (el.live) el.live.textContent = flipped ? "카드 뒷면을 보고 있습니다." : "카드 앞면을 보고 있습니다.";
  }

  /* Tilt + holographic foil (pointer events cover mouse + touch) */
  var tilt = { rx: 0, ry: 0, active: false };
  function applyTilt(rx, ry) {
    el.card.style.transition = "transform 0.05s linear";
    el.card.style.transform = "rotateX(" + rx + "deg) rotateY(" + (ry + (flipped ? 180 : 0)) + "deg)";
  }
  function resetTilt() {
    tilt.active = false;
    el.card.style.transition = "";
    el.card.style.transform = "rotateX(0deg) rotateY(" + (flipped ? 180 : 0) + "deg)";
    el.card.style.setProperty("--mx", "50%");
    el.card.style.setProperty("--my", "32%");
    el.card.style.setProperty("--tx", "0");
    el.card.style.setProperty("--ty", "0");
    if (el.holo) { el.holo.style.setProperty("--mx", "50%"); el.holo.style.setProperty("--my", "32%"); }
  }
  function onPointer(e) {
    if (e.pointerType === "mouse" && e.buttons === 0 && e.type !== "pointermove") return;
    var r = el.card.getBoundingClientRect();
    var x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    var y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) {
      var ry = (x - 0.5) * 18;
      var rx = (0.5 - y) * 16;
      applyTilt(rx, ry);
    }
    var px = (x * 100).toFixed(1) + "%";
    var py = (y * 100).toFixed(1) + "%";
    el.card.style.setProperty("--mx", px);
    el.card.style.setProperty("--my", py);
    el.card.style.setProperty("--tx", ((x - 0.5) * 2).toFixed(3));
    el.card.style.setProperty("--ty", ((y - 0.5) * 2).toFixed(3));
    if (el.holo) { el.holo.style.setProperty("--mx", px); el.holo.style.setProperty("--my", py); }
  }
  el.card.addEventListener("pointermove", onPointer);
  el.card.addEventListener("pointerdown", onPointer);
  el.card.addEventListener("pointerleave", resetTilt);
  el.card.addEventListener("pointercancel", resetTilt);
  el.card.addEventListener("pointerup", function (e) {
    if (e.pointerType === "touch") resetTilt();
  });

  var downX = null, downY = null;
  el.card.addEventListener("pointerdown", function (e) { downX = e.clientX; downY = e.clientY; });
  el.card.addEventListener("click", function (e) {
    if (downX != null) {
      var moved = Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY);
      downX = null; downY = null;
      if (moved > 12) return; // dragged to tilt, not a tap
    }
    setFlipped(!flipped);
    resetTilt();
  });
  el.card.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFlipped(!flipped); resetTilt(); }
  });

  if (el.flipBtn) el.flipBtn.addEventListener("click", function () { setFlipped(!flipped); resetTilt(); });

  /* ---------- 포맷 필터 · 영화 카드 목록 · 폼 ---------- */
  var lastFormatMovie = null;
  var pickerTiles = {};

  function updateFilterUi() {
    if (el.formatChips) {
      Array.prototype.forEach.call(el.formatChips.querySelectorAll(".fchip"), function (c) {
        var on = (c.getAttribute("data-format") || "ALL") === state.filter;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    if (el.pickerFilterLabel) el.pickerFilterLabel.textContent = state.filter === "ALL" ? "전체" : state.filter;
  }

  function rebuildMovieOptions() {
    if (!el.movieSel) return;
    var list = filteredMovies();
    el.movieSel.innerHTML = "";
    var added = 0;
    TAG_ORDER.forEach(function (tag) {
      var ms = list.filter(function (m) { return m.tag === tag; });
      if (!ms.length) return;
      var og = document.createElement("optgroup");
      og.label = tag;
      ms.forEach(function (m) {
        var o = document.createElement("option");
        o.value = m.code;
        o.textContent = m.title + " (" + m.year + ") · " + m.genre;
        og.appendChild(o);
        added += 1;
      });
      el.movieSel.appendChild(og);
    });
    if (!added) {
      var none = document.createElement("option");
      none.value = ""; none.textContent = "이 포맷을 지원하는 영화가 없습니다";
      el.movieSel.appendChild(none);
    }
    el.movieSel.value = state.movie;
    if (el.movieCount) el.movieCount.textContent = added + "편";
  }

  function syncFormatOptions(force) {
    if (!el.formatSel) return;
    var m = currentMovie();
    if (!m) return;
    if (!force && lastFormatMovie === m.code) { el.formatSel.value = state.format; return; }
    lastFormatMovie = m.code;
    var fmts = (m.formats && m.formats.length) ? m.formats.slice() : ["2D"];
    if (state.format && fmts.indexOf(state.format) < 0) fmts.push(state.format);
    el.formatSel.innerHTML = "";
    fmts.forEach(function (f) {
      var o = document.createElement("option");
      o.value = f; o.textContent = f;
      el.formatSel.appendChild(o);
    });
    el.formatSel.value = state.format;
  }

  function updatePickerSelection() {
    Object.keys(pickerTiles).forEach(function (code) {
      var b = pickerTiles[code];
      var on = code === state.movie;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function renderPicker() {
    if (!el.pickerRow) return;
    var list = filteredMovies();
    if (el.pickerCount) el.pickerCount.textContent = (state.filter === "ALL" ? "전체 " : state.filter + " 지원 ") + list.length + "편";
    el.pickerRow.innerHTML = "";
    pickerTiles = {};
    list.forEach(function (m) {
      var th = themeFor(m);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick-card" + (m.code === state.movie ? " is-on" : "");
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", m.code === state.movie ? "true" : "false");
      b.setAttribute("data-code", m.code);
      b.style.setProperty("--g1", th.colors[0]);
      b.style.setProperty("--g2", th.colors[1]);
      b.style.setProperty("--g3", th.colors[2]);
      b.style.setProperty("--acc", th.accent);
      var em = document.createElement("span"); em.className = "pc-emblem"; em.innerHTML = ICON[th.icon] || ICON.film; b.appendChild(em);
      if (m.dailyRank) {
        var rk = document.createElement("span"); rk.className = "pc-rank"; rk.textContent = "★ " + m.dailyRank + "위"; b.appendChild(rk);
      }
      var tt = document.createElement("span"); tt.className = "pc-title"; tt.textContent = m.title; b.appendChild(tt);
      var mt = document.createElement("span"); mt.className = "pc-meta"; mt.textContent = (m.formats || ["2D"]).join(" · "); b.appendChild(mt);
      b.addEventListener("click", function () { selectMovie(m.code); });
      el.pickerRow.appendChild(b);
      pickerTiles[m.code] = b;
    });
    if (!list.length) {
      var p = document.createElement("p"); p.className = "tiny muted"; p.textContent = "이 포맷을 지원하는 영화가 없습니다.";
      el.pickerRow.appendChild(p);
    }
  }

  function setFilter(fmt) {
    state.filter = fmt || "ALL";
    updateFilterUi();
    var list = filteredMovies();
    var m = currentMovie();
    if (!m || list.indexOf(m) < 0) {
      if (list.length) { state.movie = list[0].code; state.grade = null; }
    }
    m = currentMovie();
    if (m) {
      if (state.filter !== "ALL" && (m.formats || []).indexOf(state.filter) >= 0) state.format = state.filter;
      else if ((m.formats || []).indexOf(state.format) < 0) state.format = (m.formats && m.formats[0]) || "2D";
    }
    rebuildMovieOptions();
    syncFormatOptions(true);
    renderPicker();
    renderDeck();
    render();
    refreshShare();
  }

  function selectMovie(code) {
    if (!movieByCode[code]) return;
    var changed = state.movie !== code;
    state.movie = code;
    if (changed) state.grade = null;
    var m = currentMovie();
    if (state.filter !== "ALL" && (m.formats || []).indexOf(state.filter) >= 0) state.format = state.filter;
    else if ((m.formats || []).indexOf(state.format) < 0) state.format = (m.formats && m.formats[0]) || "2D";
    if (el.movieSel && el.movieSel.value !== code) el.movieSel.value = code;
    syncFormatOptions(true);
    updatePickerSelection();
    render();
    refreshShare();
  }

  if (el.movieSel) el.movieSel.addEventListener("change", function () { selectMovie(el.movieSel.value); });
  if (el.dateIn) el.dateIn.addEventListener("input", function () { state.date = el.dateIn.value || "2026-12-18"; render(); });
  if (el.theaterSel) el.theaterSel.addEventListener("change", function () { state.theater = el.theaterSel.value; render(); });
  if (el.formatSel) el.formatSel.addEventListener("change", function () { state.format = el.formatSel.value; render(); refreshShare(); });
  if (el.noteIn) el.noteIn.addEventListener("input", function () { state.note = el.noteIn.value.slice(0, 60); render(); });
  if (el.userIn) el.userIn.addEventListener("input", function () { state.user = el.userIn.value.slice(0, 20); render(); });

  if (el.formatChips) {
    Array.prototype.forEach.call(el.formatChips.querySelectorAll(".fchip"), function (btn) {
      btn.addEventListener("click", function () { setFilter(btn.getAttribute("data-format") || "ALL"); });
    });
  }

  /* ---------- 카드 뽑기: 등급 확률 (C 55 · R 28 · SR 13 · SSR 4 = 100%) ---------- */
  function randomUnit() {
    try {
      var arr = new Uint32Array(1);
      (window.crypto || window.msCrypto).getRandomValues(arr);
      return arr[0] / 4294967296;
    } catch (e) { return Math.random(); }
  }
  function drawGrade() {
    var r = randomUnit() * 100, acc = 0;
    for (var i = 0; i < GRADES.length; i++) {
      acc += GRADES[i].p;
      if (r < acc) return GRADES[i].key;
    }
    return GRADES[GRADES.length - 1].key;
  }
  function doDraw() {
    var m = currentMovie();
    if (!m) return null;
    var g = drawGrade();
    state.grade = g;
    setFlipped(false);
    resetTilt();
    render();
    if (el.card) {
      el.card.classList.remove("is-drawing");
      void el.card.offsetWidth;
      el.card.classList.add("is-drawing");
      window.setTimeout(function () { el.card.classList.remove("is-drawing"); }, 700);
    }
    if (el.live) {
      var info = GRADE_BY_KEY[g];
      el.live.textContent = g + " 등급을 뽑았습니다. " + info.name + ", 확률 " + info.p + "%.";
    }
    refreshShare();
    return g;
  }
  if (el.drawBtn) el.drawBtn.addEventListener("click", function () { doDraw(); });

  /* Deck storage */
  function loadDeck() {
    try {
      var raw = localStorage.getItem(DECK_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (x) { return x && typeof x === "object"; }) : [];
    } catch (e) { return []; }
  }
  function saveDeck(arr) {
    try { localStorage.setItem(DECK_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function cardKey(c) { return [c.movie, c.date, c.theater, c.format, c.note || "", c.grade || ""].join("|"); }
  function deckItemFromState() {
    return { movie: state.movie, date: state.date, theater: state.theater, format: state.format, note: state.note, user: state.user, grade: state.grade || null };
  }

  function renderDeck() {
    var deck = loadDeck();
    var visible = state.filter === "ALL" ? deck : deck.filter(function (c) {
      var m = movieByCode[c.movie];
      if (m && m.formats && m.formats.indexOf(state.filter) >= 0) return true;
      return c.format === state.filter;
    });
    if (el.deckCount) el.deckCount.textContent = String(visible.length);
    if (el.deckNote) {
      if (state.filter !== "ALL" && deck.length) {
        el.deckNote.hidden = false;
        el.deckNote.textContent = state.filter + " 필터 적용 중 — 전체 " + deck.length + "장 중 " + visible.length + "장만 표시합니다.";
      } else {
        el.deckNote.hidden = true;
        el.deckNote.textContent = "";
      }
    }
    if (!el.deckGrid) return;
    el.deckGrid.innerHTML = "";
    if (!deck.length) {
      var empty = document.createElement("div");
      empty.className = "empty-deck";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = "아직 담긴 카드가 없습니다. 위에서 영화를 고르고 ‘카드 뽑기’ → ‘내 덱에 담기’를 눌러 보세요.";
      el.deckGrid.appendChild(empty);
      return;
    }
    if (!visible.length) {
      var none = document.createElement("div");
      none.className = "empty-deck";
      none.style.gridColumn = "1 / -1";
      none.textContent = "이 포맷 필터에 맞는 카드가 내 덱에 없습니다. 다른 포맷을 고르거나 새 카드를 담아 보세요.";
      el.deckGrid.appendChild(none);
      return;
    }
    visible.forEach(function (c) {
      var m = movieByCode[c.movie] || { title: c.title || "관람 카드", genre: "", formats: [] };
      var t = theaterByCode[c.theater];
      var th = themeFor(m);
      var g = (c.grade && GRADE_BY_KEY[c.grade]) ? c.grade : "none";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-mini";
      btn.setAttribute("data-grade", g);
      btn.setAttribute("data-code", c.movie || "");
      btn.style.setProperty("--g1", th.colors[0]);
      btn.style.setProperty("--g2", th.colors[1]);
      btn.style.setProperty("--g3", th.colors[2]);
      btn.style.setProperty("--acc", th.accent);
      btn.setAttribute("aria-label", (m.title || "카드") + (g !== "none" ? " " + g + " 등급" : "") + " " + (c.date || "") + " 불러오기. 오른쪽 위 ×로 삭제");

      var ed = document.createElement("span"); ed.className = "ed"; ed.textContent = editionFor(m);
      var tt = document.createElement("span"); tt.className = "tt"; tt.textContent = m.title || "관람 카드";
      var mm = document.createElement("span"); mm.className = "mm";
      mm.textContent = (c.date || "") + " · " + (t ? t.name : "극장 미지정") + " · " + (c.format || "2D");
      btn.appendChild(ed); btn.appendChild(tt); btn.appendChild(mm);
      if (g !== "none") {
        var dg = document.createElement("span"); dg.className = "dg"; dg.setAttribute("data-grade", g); dg.textContent = g; btn.appendChild(dg);
      }
      var rm = document.createElement("button");
      rm.type = "button"; rm.className = "rm"; rm.textContent = "×"; rm.setAttribute("aria-label", "이 카드 삭제");
      rm.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var next = loadDeck();
        var k = cardKey(c), idx = -1;
        for (var i = 0; i < next.length; i++) { if (cardKey(next[i]) === k) { idx = i; break; } }
        if (idx >= 0) next.splice(idx, 1);
        saveDeck(next); renderDeck();
      });
      btn.appendChild(rm);
      btn.addEventListener("click", function () {
        state.movie = c.movie; state.date = c.date; state.theater = c.theater; state.format = c.format; state.note = c.note || ""; state.user = c.user || "";
        state.grade = (c.grade && GRADE_BY_KEY[c.grade]) ? c.grade : null;
        var cm = movieByCode[state.movie];
        if (state.filter !== "ALL" && (!cm || (cm.formats || []).indexOf(state.filter) < 0)) state.filter = "ALL";
        updateFilterUi();
        rebuildMovieOptions();
        syncFormatOptions(true);
        renderPicker();
        updatePickerSelection();
        renderDeck();
        render();
        setFlipped(false); resetTilt();
        if (el.card.scrollIntoView) el.card.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      el.deckGrid.appendChild(btn);
    });
  }

  if (el.saveBtn) el.saveBtn.addEventListener("click", function () {
    var firstDraw = false;
    if (!state.grade) { doDraw(); firstDraw = true; }
    var deck = loadDeck();
    var item = deckItemFromState();
    var key = cardKey(item);
    var exists = deck.some(function (c) { return cardKey(c) === key; });
    if (!exists) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    if (el.copyStatus) {
      var info = state.grade ? GRADE_BY_KEY[state.grade] : null;
      el.copyStatus.textContent = exists
        ? "이미 내 덱에 있는 카드입니다."
        : (firstDraw ? "카드를 뽑아 " : "") + (info ? state.grade + " (" + info.name + ") 등급 카드를 " : "카드를 ") + "내 덱에 담았습니다. (이 브라우저에만 저장)";
    }
  });

  function buildShareUrl() {
    var q = new URLSearchParams();
    q.set("movie", state.movie);
    q.set("d", state.date || "");
    q.set("t", state.theater || "");
    q.set("f", state.format || "2D");
    if (state.note) q.set("n", state.note);
    if (state.user) q.set("u", state.user);
    if (state.grade) q.set("g", state.grade);
    q.set("s", "1");
    return location.origin + location.pathname + "?" + q.toString();
  }
  function refreshShare() {
    if (!el.shareIn) return;
    var url = buildShareUrl();
    if (el.shareIn.value !== url) el.shareIn.value = url;
  }
  if (el.shareIn) {
    el.shareIn.value = buildShareUrl();
    el.shareIn.addEventListener("focus", function () { el.shareIn.select(); });
  }
  ["change", "input"].forEach(function (ev) {
    [el.movieSel, el.dateIn, el.theaterSel, el.formatSel, el.noteIn, el.userIn].forEach(function (node) {
      if (node) node.addEventListener(ev, refreshShare);
    });
  });
  if (el.shareBtn) el.shareBtn.addEventListener("click", function () {
    refreshShare();
    var url = el.shareIn.value;
    function ok() { if (el.copyStatus) el.copyStatus.textContent = "공유 링크를 복사했습니다. 친구에게 보내면 같은 카드가 열립니다."; }
    function fail() { if (el.shareIn) { el.shareIn.focus(); el.shareIn.select(); } if (el.copyStatus) el.copyStatus.textContent = "링크를 직접 선택해 복사해 주세요."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, fail);
    } else fail();
  });

  /* URL params → received / shared card */
  function readParams() {
    var q = new URLSearchParams(location.search);
    if (!q.has("movie") && !q.has("d") && !q.has("t") && !q.has("n") && !q.has("g")) return false;
    if (q.get("movie") && movieByCode[q.get("movie")]) state.movie = q.get("movie");
    if (q.get("d")) state.date = q.get("d").slice(0, 10);
    if (q.get("t") && theaterByCode[q.get("t")]) state.theater = q.get("t");
    if (q.get("f")) state.format = q.get("f").slice(0, 20);
    if (q.get("n")) state.note = q.get("n").slice(0, 60);
    if (q.get("u")) state.user = q.get("u").slice(0, 20);
    if (q.get("g") && GRADE_BY_KEY[q.get("g")]) state.grade = q.get("g");
    if (el.received) {
      el.received.hidden = false;
      if (el.receivedText) {
        var from = q.get("u") ? q.get("u") + "님이 보낸 " : "친구가 보낸 ";
        var gtxt = (q.get("g") && GRADE_BY_KEY[q.get("g")]) ? " (" + q.get("g") + " 등급)" : "";
        el.receivedText.textContent = from + "관람 카드" + gtxt + "입니다. 아래 ‘이 카드를 내 덱에 담기’로 받아 두세요.";
      }
    }
    return true;
  }
  if (el.receivedSave) el.receivedSave.addEventListener("click", function () {
    var deck = loadDeck();
    var item = deckItemFromState();
    if (!deck.some(function (c) { return cardKey(c) === cardKey(item); })) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    if (el.received) el.received.hidden = true;
    if (el.copyStatus) el.copyStatus.textContent = "받은 카드를 내 덱에 담았습니다.";
  });

  var hadParams = readParams();
  var startM = currentMovie();
  if (startM && (startM.formats || []).indexOf(state.format) < 0) state.format = (startM.formats && startM.formats[0]) || "2D";
  updateFilterUi();
  rebuildMovieOptions();
  syncFormatOptions(true);
  renderPicker();
  render();
  setFlipped(false);
  resetTilt();
  renderDeck();
  if (el.shareIn) el.shareIn.value = buildShareUrl();
  if (hadParams && el.card && el.card.scrollIntoView) {
    // leave the page at the top: the banner already explains the received card
  }
})();
