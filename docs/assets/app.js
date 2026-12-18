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
  var STATE_KEY = "ibk_card_state_v1";   /* 통합 뷰 ↔ /cards/ 사이에 뽑은 카드 상태를 공유한다 */
  var GRADES = (data.grades && data.grades.length) ? data.grades : [
    { key: "C", name: "일반", desc: "홀로그램 없는 매트 카드" },
    { key: "R", name: "레어", desc: "은은한 메탈릭 보더" },
    { key: "SR", name: "슈퍼레어", desc: "프리즘 포일 홀로그램" },
    { key: "SSR", name: "울트라레어", desc: "골드·무지개 홀로그램" }
  ];
  /* 추첨 가중치 — 화면에는 숫자를 보여 주지 않고, 뽑기 계산에만 쓴다 */
  var GRADE_WEIGHT = { C: 55, R: 28, SR: 13, SSR: 4 };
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
    motif: document.getElementById("vMotif"),
    scene: document.getElementById("vScene"),
    hook: document.getElementById("vHook"),
    keys: document.getElementById("vKeys"),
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
    shareParams: document.getElementById("shareParams"),
    copyStatus: document.getElementById("copyStatus"),
    deckGrid: document.getElementById("deckGrid"),
    deckCount: document.getElementById("deckCount"),
    deckNote: document.getElementById("deckNote"),
    received: document.getElementById("receivedBanner"),
    receivedText: document.getElementById("receivedText"),
    receivedSave: document.getElementById("btnReceiveSave"),
    movieFormats: document.getElementById("movieFormats"),
    movieFull: document.getElementById("fMovieFull"),
    live: document.getElementById("cardLive"),
    drawBtn: document.getElementById("btnDraw"),
    drawResult: document.getElementById("drawResult"),
    guide: document.getElementById("gradeGuide"),
    nextBtn: document.getElementById("btnNextMovie"),
    pickerRow: document.getElementById("pickerRow"),
    pickerCount: document.getElementById("pickerCount"),
    pickerFilterLabel: document.getElementById("pickerFilterLabel"),
    formatChips: document.getElementById("cardFormatChips")
  };

  /* 최근에 고른 극장·영화를 기억한다 — 특정 지점을 기본값으로 박아 두지 않는다 */
  var LAST_KEY = "ibk_card_last_v1";
  var lastPick = {};
  try { lastPick = JSON.parse(localStorage.getItem(LAST_KEY) || "{}") || {}; } catch (e) { lastPick = {}; }
  function remembered(key, map) {
    var c = lastPick && lastPick[key];
    return c && map[c] ? c : "";
  }
  function remember(key, code) {
    try { lastPick[key] = code; localStorage.setItem(LAST_KEY, JSON.stringify(lastPick)); } catch (e) {}
  }
  var hintEl = document.getElementById("theaterHint");
  if (hintEl) hintEl.textContent = "";
  var state = {
    movie: movieByCode["20250808"] ? "20250808" : (movies.length ? movies[0].code : ""),
    date: "2026-12-18",
    theater: remembered("theater", theaterByCode) || "",
    format: "2D",
    note: "",
    user: "",
    grade: null,
    filter: "ALL"
  };
  var savedState = null;
  try { savedState = JSON.parse(localStorage.getItem(STATE_KEY) || "null"); } catch (e) { savedState = null; }
  if (savedState && typeof savedState === "object") {
    if (savedState.movie && movieByCode[savedState.movie]) state.movie = savedState.movie;
    if (savedState.date) state.date = String(savedState.date).slice(0, 10);
    if (savedState.theater && theaterByCode[savedState.theater]) state.theater = savedState.theater;
    if (savedState.format) state.format = String(savedState.format).slice(0, 20);
    if (savedState.note) state.note = String(savedState.note).slice(0, 60);
    if (savedState.user) state.user = String(savedState.user).slice(0, 20);
    if (savedState.grade && GRADE_BY_KEY[savedState.grade]) state.grade = savedState.grade;
    if (savedState.filter) state.filter = String(savedState.filter);
  }
  function persistState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        movie: state.movie, date: state.date, theater: state.theater, format: state.format,
        note: state.note, user: state.user, grade: state.grade || null, filter: state.filter
      }));
    } catch (e) {}
  }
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
  var ART_DEFAULT = {
    pattern: "stage", palette: ["#1b2a4a", "#3a2b5c", "#0f1626"], accent: "#a5b4fc",
    motif: "영화", hook: "", keys: []
  };
  function artOf(m) {
    var a = m && m.art;
    return (a && a.palette && a.palette.length === 3) ? a : ART_DEFAULT;
  }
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
  function iconFor(m) {
    return themeFor(m).icon || "film";
  }

  /* ------------------------------------------------------------------
     장면(SCENE) — 영화의 분위기·모티프를 코드로 그린다. 포스터·스틸 없음.
     모든 도형은 카드의 팔레트(--acc)와 검정/흰색 반투명만 쓴다.
     ------------------------------------------------------------------ */
  function sc(inner) {
    return '<svg class="scene-svg" viewBox="0 0 340 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var A = "var(--acc)";
  function stars(n, seed) {
    var out = "";
    for (var i = 0; i < n; i++) {
      var x = ((seed * (i + 7) * 37) % 330) + 5;
      var y = ((seed * (i + 3) * 53) % 130) + 6;
      var r = (i % 4 === 0) ? 1.7 : 1.1;
      out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff" opacity="' + (i % 3 ? ".5" : ".85") + '"/>';
    }
    return out;
  }
  var SCENES = {
    /* 멀티버스 포털 — 동심원 게이트 + 파편 + 도시 실루엣 */
    portal: function () {
      return sc(
        stars(9, 3) +
        '<circle cx="170" cy="92" r="56" fill="none" stroke="' + A + '" stroke-opacity=".28" stroke-width="1.4"/>' +
        '<circle cx="170" cy="92" r="38" fill="none" stroke="' + A + '" stroke-opacity=".5" stroke-width="1.6"/>' +
        '<circle cx="170" cy="92" r="19" fill="' + A + '" opacity=".22"/>' +
        '<circle cx="170" cy="92" r="7" fill="' + A + '" opacity=".6"/>' +
        '<path d="M0 92h108M232 92h108" stroke="' + A + '" stroke-opacity=".45" stroke-width="1.2"/>' +
        '<path d="M247 40l16 12-13 15z" fill="' + A + '" opacity=".4"/>' +
        '<path d="M86 122l13 9-11 12z" fill="' + A + '" opacity=".3"/>' +
        '<path d="M0 200V152l26-13 21 11 17-16 24 12 15-8 22 12 19-15 23 14 18-9 25 13 22-11 24 12 20-8 25 12 20-9v53z" fill="rgba(3,7,14,.62)"/>'
      );
    },
    /* 사막 · 스파이스 — 모래 언덕 + 태양 + 입자 */
    dune: function () {
      return sc(
        '<circle cx="252" cy="54" r="42" fill="' + A + '" opacity=".1"/>' +
        '<circle cx="252" cy="54" r="24" fill="' + A + '" opacity=".55"/>' +
        '<path d="M0 132c52-30 86 4 138-14 46-16 74 8 118-8 30-11 58-2 84 8v82H0z" fill="rgba(10,6,1,.38)"/>' +
        '<path d="M0 156c48-24 92 6 142-10 52-17 82 10 128-4 26-8 50-1 70 6v52H0z" fill="rgba(8,5,1,.6)"/>' +
        '<path d="M0 178c56-18 96 8 150-4 54-12 82 8 126-2 22-5 44 0 64 4v24H0z" fill="rgba(5,3,0,.8)"/>' +
        '<circle cx="74" cy="120" r="1.6" fill="' + A + '" opacity=".7"/>' +
        '<circle cx="132" cy="108" r="1.2" fill="' + A + '" opacity=".5"/>' +
        '<circle cx="196" cy="126" r="1.8" fill="' + A + '" opacity=".6"/>' +
        '<circle cx="286" cy="116" r="1.3" fill="' + A + '" opacity=".45"/>'
      );
    },
    /* 도시의 밤 — 스카이라인 + 창문 불빛 */
    skyline: function () {
      return sc(
        '<circle cx="260" cy="52" r="30" fill="' + A + '" opacity=".16"/>' +
        stars(6, 5) +
        '<path d="M0 200V144h18v-22h20v34h16v-46h22v40h16v-26h24v30h18v-52h24v52h18v-30h22v26h18v-40h26v40h20v-22h20v30h18v34z" fill="rgba(6,8,13,.78)"/>' +
        '<g fill="' + A + '" opacity=".55">' +
        '<rect x="26" y="150" width="4" height="6"/><rect x="36" y="162" width="4" height="6"/>' +
        '<rect x="78" y="140" width="4" height="6"/><rect x="92" y="156" width="4" height="6"/>' +
        '<rect x="146" y="128" width="4" height="6"/><rect x="158" y="146" width="4" height="6"/>' +
        '<rect x="204" y="150" width="4" height="6"/><rect x="240" y="172" width="4" height="6"/>' +
        '<rect x="286" y="160" width="4" height="6"/></g>'
      );
    },
    /* 궤도 · 별 — 행성과 궤도 */
    orbit: function () {
      return sc(
        stars(14, 7) +
        '<ellipse cx="170" cy="104" rx="136" ry="58" transform="rotate(-13 170 104)" fill="none" stroke="' + A + '" stroke-opacity=".28" stroke-width="1" stroke-dasharray="2 7"/>' +
        '<circle cx="84" cy="148" r="38" fill="rgba(255,255,255,.1)" stroke="' + A + '" stroke-opacity=".45"/>' +
        '<ellipse cx="84" cy="148" rx="66" ry="17" transform="rotate(-16 84 148)" fill="none" stroke="' + A + '" stroke-opacity=".6" stroke-width="1.4"/>' +
        '<circle cx="272" cy="62" r="13" fill="' + A + '" opacity=".75"/>' +
        '<circle cx="272" cy="62" r="24" fill="' + A + '" opacity=".12"/>'
      );
    },
    /* 야간 작전 — 네온 간판 + 젖은 거리 */
    neon: function () {
      return sc(
        '<path d="M0 200l120-74h100l120 74z" fill="rgba(0,0,0,.42)"/>' +
        '<path d="M140 200l30-74M200 200l-30-74" stroke="' + A + '" stroke-opacity=".28" stroke-width="1.4"/>' +
        '<rect x="34" y="44" width="66" height="7" rx="3.5" fill="' + A + '" opacity=".85"/>' +
        '<rect x="34" y="60" width="40" height="5" rx="2.5" fill="' + A + '" opacity=".42"/>' +
        '<rect x="236" y="36" width="8" height="58" rx="4" fill="' + A + '" opacity=".7"/>' +
        '<rect x="254" y="52" width="46" height="6" rx="3" fill="' + A + '" opacity=".34"/>' +
        '<g stroke="#fff" stroke-opacity=".16"><path d="M20 20l-8 26M64 6l-10 32M300 14l-12 34M180 8l-8 24"/></g>' +
        '<ellipse cx="170" cy="196" rx="120" ry="10" fill="' + A + '" opacity=".16"/>'
      );
    },
    /* 섬 — 바다 + 섬 + 새 */
    island: function () {
      return sc(
        '<circle cx="256" cy="50" r="22" fill="' + A + '" opacity=".5"/>' +
        '<path d="M226 50a30 30 0 0 0 60 0" fill="none" stroke="' + A + '" stroke-opacity=".25"/>' +
        '<path d="M96 150c14-26 34-40 62-38 26 2 40 18 50 38z" fill="rgba(3,20,26,.62)"/>' +
        '<path d="M0 158c30-10 54 6 84-2s52 8 82 0 52 6 88-2 56 4 86-4v52H0z" fill="rgba(2,16,22,.5)"/>' +
        '<path d="M0 176c34-8 58 8 90 0s56 6 88 0 54 8 88 0 50 4 74-2v28H0z" fill="rgba(1,12,18,.7)"/>' +
        '<g stroke="' + A + '" stroke-opacity=".6" fill="none" stroke-width="1.3"><path d="M40 54q8-8 16 0"/><path d="M60 44q7-7 14 0"/></g>'
      );
    },
    /* 안개 · 숲 */
    mist: function () {
      return sc(
        '<circle cx="238" cy="58" r="26" fill="' + A + '" opacity=".22"/>' +
        '<path d="M0 200V120l16-2 10 12 8-16 12 4v82z" fill="rgba(4,10,6,.6)"/>' +
        '<path d="M300 200V110l14 4 10-14 12 8 4 10v82z" fill="rgba(4,10,6,.55)"/>' +
        '<path d="M120 200v-34l8-4 8 6v32z" fill="rgba(4,10,6,.5)"/>' +
        '<path d="M196 200v-24l7-3 7 5v22z" fill="rgba(4,10,6,.45)"/>' +
        '<rect x="0" y="92" width="340" height="14" fill="#fff" opacity=".07"/>' +
        '<rect x="0" y="118" width="340" height="18" fill="#fff" opacity=".06"/>' +
        '<rect x="0" y="150" width="340" height="24" fill="#fff" opacity=".05"/>'
      );
    },
    /* 물결 — 잔물결과 달 */
    waves: function () {
      return sc(
        '<circle cx="264" cy="48" r="18" fill="#fff" opacity=".22"/>' +
        '<circle cx="264" cy="48" r="30" fill="#fff" opacity=".06"/>' +
        '<path d="M0 120c30-12 58 12 90 0s58 12 90 0 58 12 90 0 46 10 70 0" fill="none" stroke="' + A + '" stroke-opacity=".45" stroke-width="1.6"/>' +
        '<path d="M0 146c34-12 62 12 96 0s62 12 96 0 56 12 88 0 42 8 60 0" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.3"/>' +
        '<path d="M0 200v-38c38-10 66 10 102 0s62 10 96 0 58 10 90 0 42 6 52 2v36z" fill="rgba(3,12,18,.55)"/>' +
        '<path d="M0 200v-20c40-8 70 8 108 0s64 8 100 0 60 8 88 0 32 4 44 2v18z" fill="rgba(2,8,12,.75)"/>'
      );
    },
    /* 항해 · 별 — 배 + 바다 + 별 */
    voyage: function () {
      return sc(
        stars(16, 11) +
        '<circle cx="70" cy="46" r="16" fill="#fff" opacity=".25"/>' +
        '<path d="M0 138c34-10 60 10 96 0s64 10 100 0 62 10 96 0 36 4 48 2v60H0z" fill="rgba(2,10,18,.6)"/>' +
        '<g fill="rgba(4,12,20,.9)"><path d="M150 138h56l-8-12h-40z"/><path d="M178 126V78"/><path d="M180 80l26 34h-26z" fill="#fff" opacity=".82"/><path d="M176 86l-18 28h18z" fill="#fff" opacity=".55"/></g>' +
        '<path d="M0 166c36-8 62 8 98 0s64 8 102 0 60 8 94 0 30 4 46 2v32H0z" fill="rgba(2,8,14,.85)"/>'
      );
    },
    /* 궁 · 달빛 — 전통 지붕 + 등불 */
    palace: function () {
      return sc(
        '<circle cx="252" cy="44" r="20" fill="' + A + '" opacity=".35"/>' +
        '<path d="M54 150h232l-26-16H80z" fill="rgba(6,4,10,.7)"/>' +
        '<path d="M70 134h200l-22-14H92z" fill="rgba(6,4,10,.66)"/>' +
        '<path d="M88 120h164l-18-12H106z" fill="rgba(6,4,10,.62)"/>' +
        '<path d="M128 108c14-16 70-16 84 0z" fill="rgba(6,4,10,.58)"/>' +
        '<path d="M104 150v50M236 150v50" stroke="rgba(6,4,10,.8)" stroke-width="7"/>' +
        '<path d="M0 200v-18h340v18z" fill="rgba(4,3,7,.9)"/>' +
        '<g fill="' + A + '"><circle cx="78" cy="150" r="4" opacity=".85"/><circle cx="170" cy="156" r="4" opacity=".7"/><circle cx="262" cy="150" r="4" opacity=".85"/></g>' +
        '<g fill="' + A + '" opacity=".18"><circle cx="78" cy="150" r="11"/><circle cx="262" cy="150" r="11"/></g>'
      );
    },
    /* 장난감 — 블록·구슬 */
    toy: function () {
      return sc(
        '<rect x="30" y="112" width="58" height="58" rx="10" fill="' + A + '" opacity=".7"/>' +
        '<rect x="96" y="132" width="42" height="38" rx="8" fill="#fff" opacity=".24"/>' +
        '<circle cx="196" cy="140" r="27" fill="' + A + '" opacity=".35"/>' +
        '<circle cx="196" cy="140" r="27" fill="none" stroke="#fff" stroke-opacity=".35"/>' +
        '<rect x="236" y="108" width="34" height="34" rx="9" transform="rotate(16 253 125)" fill="#fff" opacity=".2"/>' +
        '<path d="M148 96l12 22h-24z" fill="' + A + '" opacity=".55"/>' +
        '<g fill="#fff" opacity=".4"><circle cx="60" cy="82" r="3"/><circle cx="288" cy="70" r="4"/><circle cx="124" cy="60" r="2.5"/><circle cx="222" cy="64" r="2.5"/></g>' +
        '<path d="M0 200v-22h340v22z" fill="rgba(0,0,0,.42)"/>'
      );
    },
    /* 재즈 · 네온 — 스포트라이트 + 피아노 건반 + 달 */
    jazz: function () {
      return sc(
        '<path d="M60 200L150 24h40L130 200z" fill="' + A + '" opacity=".12"/>' +
        '<path d="M280 200L190 24h-30l60 176z" fill="#fff" opacity=".06"/>' +
        '<circle cx="170" cy="66" r="30" fill="' + A + '" opacity=".2"/>' +
        '<circle cx="170" cy="66" r="30" fill="none" stroke="' + A + '" stroke-opacity=".45"/>' +
        '<path d="M0 200v-34h340v34z" fill="rgba(4,2,10,.82)"/>' +
        '<g stroke="#fff" stroke-opacity=".22" stroke-width="1">' +
        '<path d="M12 166v34M40 166v34M68 166v34M96 166v34M124 166v34M152 166v34M180 166v34M208 166v34M236 166v34M264 166v34M292 166v34M320 166v34"/></g>' +
        '<g fill="' + A + '" opacity=".75"><circle cx="102" cy="150" r="3"/><circle cx="170" cy="144" r="3"/><circle cx="238" cy="150" r="3"/></g>'
      );
    },
    /* 크리스마스 — 눈 + 전나무 + 별 */
    festive: function () {
      return sc(
        '<g fill="#fff" opacity=".65"><circle cx="40" cy="40" r="2.2"/><circle cx="96" cy="24" r="1.6"/><circle cx="160" cy="44" r="2"/><circle cx="220" cy="26" r="1.6"/><circle cx="286" cy="46" r="2.2"/><circle cx="64" cy="92" r="1.5"/><circle cx="252" cy="92" r="1.8"/><circle cx="304" cy="110" r="1.5"/><circle cx="120" cy="76" r="1.4"/><circle cx="196" cy="104" r="1.6"/></g>' +
        '<path d="M170 40l22 38h-44z" fill="rgba(4,16,10,.72)"/>' +
        '<path d="M170 74l32 52h-64z" fill="rgba(4,16,10,.8)"/>' +
        '<path d="M170 112l40 62h-80z" fill="rgba(3,12,7,.9)"/>' +
        '<path d="M170 144v56" stroke="rgba(3,12,7,.95)" stroke-width="7"/>' +
        '<g fill="' + A + '"><circle cx="170" cy="36" r="5"/><circle cx="146" cy="96" r="3.4" opacity=".9"/><circle cx="194" cy="120" r="3.4" opacity=".9"/><circle cx="152" cy="150" r="3" opacity=".75"/></g>' +
        '<path d="M0 200v-16h340v16z" fill="rgba(2,8,5,.9)"/>'
      );
    },
    /* 천사 — 빛줄기 + 날개 */
    angel: function () {
      return sc(
        '<path d="M120 0h100l60 200H60z" fill="#fff" opacity=".07"/>' +
        '<path d="M170 22c-26 22-40 52-40 84 0 22 14 34 40 34s40-12 40-34c0-32-14-62-40-84z" fill="#fff" opacity=".14"/>' +
        '<path d="M132 96c-30-16-52-8-64 18 26 4 48 0 64-18z" fill="#fff" opacity=".2"/>' +
        '<path d="M208 96c30-16 52-8 64 18-26 4-48 0-64-18z" fill="#fff" opacity=".2"/>' +
        '<path d="M0 200v-62h18v-18h22v30h18v-24h20v46h16v-30h24v30h18v-42h22v42h18v-26h24v26h18v-38h22v38h20v-22h20v22h22v-30h20v30z" fill="rgba(5,8,12,.8)"/>' +
        '<circle cx="170" cy="60" r="6" fill="' + A + '" opacity=".8"/>'
      );
    },
    /* 꽃잎 — 로맨스 */
    blossom: function () {
      return sc(
        '<circle cx="84" cy="52" r="34" fill="#fff" opacity=".06"/>' +
        '<circle cx="240" cy="120" r="44" fill="#fff" opacity=".05"/>' +
        '<path d="M0 62c60 14 96-16 160-4s120-10 180 6" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3"/>' +
        '<g fill="' + A + '" opacity=".65">' +
        '<ellipse cx="72" cy="78" rx="7" ry="4" transform="rotate(-24 72 78)"/>' +
        '<ellipse cx="126" cy="52" rx="6" ry="3.6" transform="rotate(18 126 52)"/>' +
        '<ellipse cx="188" cy="86" rx="8" ry="4.4" transform="rotate(-12 188 86)"/>' +
        '<ellipse cx="246" cy="58" rx="6" ry="3.6" transform="rotate(26 246 58)"/>' +
        '<ellipse cx="296" cy="96" rx="7" ry="4" transform="rotate(-30 296 96)"/>' +
        '<ellipse cx="40" cy="124" rx="6" ry="3.4" transform="rotate(12 40 124)"/>' +
        '<ellipse cx="160" cy="128" rx="5" ry="3" transform="rotate(-20 160 128)"/>' +
        '</g>' +
        '<path d="M0 200v-24c48-8 90 8 140 0s108 6 200-4v28z" fill="rgba(10,4,10,.5)"/>'
      );
    },
    /* 무대 — 커튼 + 조명 */
    stage: function () {
      return sc(
        '<path d="M0 0h340v200H0z" fill="none"/>' +
        '<path d="M0 0h48c-10 44-6 96 6 200H0z" fill="rgba(0,0,0,.55)"/>' +
        '<path d="M340 0h-48c10 44 6 96-6 200h54z" fill="rgba(0,0,0,.55)"/>' +
        '<path d="M170 8l-70 150h26l60-128 60 128h26z" fill="' + A + '" opacity=".13"/>' +
        '<ellipse cx="170" cy="172" rx="86" ry="16" fill="' + A + '" opacity=".18"/>' +
        '<path d="M0 172h340" stroke="rgba(0,0,0,.5)" stroke-width="2"/>' +
        '<path d="M170 172V96" stroke="rgba(255,255,255,.5)" stroke-width="2"/>' +
        '<circle cx="170" cy="92" r="5" fill="#fff" opacity=".75"/>' +
        '<circle cx="170" cy="140" r="12" fill="' + A + '" opacity=".16"/>'
      );
    },
    /* 등불 · 요괴 — 매달린 등불 + 소용돌이 */
    lantern: function () {
      return sc(
        '<path d="M0 26c60 16 100-8 160 4s120 0 180 10" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="2"/>' +
        '<g stroke="rgba(0,0,0,.5)" stroke-width="1.4"><path d="M62 30v16M150 34v14M238 32v18M300 38v14"/></g>' +
        '<g fill="' + A + '"><rect x="52" y="46" width="20" height="26" rx="9" opacity=".85"/><rect x="140" y="48" width="20" height="26" rx="9" opacity=".7"/><rect x="228" y="50" width="20" height="26" rx="9" opacity=".85"/><rect x="290" y="52" width="18" height="24" rx="8" opacity=".6"/></g>' +
        '<g fill="' + A + '" opacity=".16"><circle cx="62" cy="60" r="24"/><circle cx="238" cy="64" r="24"/></g>' +
        '<path d="M40 150c50-34 104 28 152-4s88-30 114 4" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>' +
        '<path d="M0 200v-30c56-10 96 10 148 2s110 10 192-2v30z" fill="rgba(6,3,12,.72)"/>'
      );
    },
    /* 열기 — 불꽃 + 불티 */
    fire: function () {
      return sc(
        '<path d="M0 0h340v200H0z" fill="rgba(20,4,2,.16)"/>' +
        '<path d="M170 176c-40 0-66-26-66-58 0-26 18-44 30-70 4 18 12 26 22 32 2-22 10-40 24-56 4 26 14 40 26 56 14 18 30 34 30 58 0 26-26 38-66 38z" fill="' + A + '" opacity=".45"/>' +
        '<path d="M170 168c-24 0-40-16-40-36 0-16 12-26 20-42 3 12 8 18 14 22 2-14 7-24 15-34 3 16 9 26 17 36 8 10 14 20 14 32 0 14-16 22-40 22z" fill="#fff" opacity=".3"/>' +
        '<g fill="' + A + '"><circle cx="88" cy="70" r="2.4" opacity=".8"/><circle cx="120" cy="44" r="1.8" opacity=".6"/><circle cx="246" cy="60" r="2.2" opacity=".8"/><circle cx="276" cy="96" r="1.6" opacity=".55"/><circle cx="58" cy="112" r="1.6" opacity=".5"/></g>' +
        '<path d="M0 200v-26h340v26z" fill="rgba(0,0,0,.55)"/>'
      );
    },
    /* 바닷속 — 거품 + 산호 */
    bubble: function () {
      return sc(
        '<g fill="none" stroke="#fff" stroke-opacity=".3"><circle cx="74" cy="70" r="16"/><circle cx="108" cy="44" r="8"/><circle cx="252" cy="60" r="22"/><circle cx="292" cy="100" r="9"/><circle cx="196" cy="34" r="6"/><circle cx="40" cy="118" r="6"/><circle cx="150" cy="82" r="10"/></g>' +
        '<circle cx="252" cy="60" r="22" fill="' + A + '" opacity=".16"/>' +
        '<path d="M0 164c30-12 56 8 88 0s56 10 90 0 54 8 84 0 48 6 78-2v40H0z" fill="rgba(1,14,22,.6)"/>' +
        '<path d="M46 200v-26c0-8 10-8 10 0v-8c0-8 10-8 10 0v34z" fill="' + A + '" opacity=".45"/>' +
        '<path d="M268 200v-34c0-8 10-8 10 0v-6c0-8 10-8 10 0v40z" fill="' + A + '" opacity=".35"/>' +
        '<path d="M0 186c40-8 70 8 104 0s60 8 96 0 56 6 140-4v18H0z" fill="rgba(1,10,16,.8)"/>'
      );
    },
    /* 관찰 — 지평선 + 렌즈 격자 */
    horizon: function () {
      return sc(
        '<circle cx="170" cy="126" r="46" fill="' + A + '" opacity=".16"/>' +
        '<path d="M0 126h340" stroke="' + A + '" stroke-opacity=".55" stroke-width="1.5"/>' +
        '<path d="M0 148c40-10 74 6 112-2s70 8 108 0 76 8 120-2v56H0z" fill="rgba(4,10,8,.55)"/>' +
        '<g stroke="#fff" stroke-opacity=".18" stroke-width="1"><path d="M60 0v126M120 0v126M180 0v126M240 0v126M300 0v126M0 40h340M0 80h340"/></g>' +
        '<circle cx="170" cy="126" r="6" fill="#fff" opacity=".7"/>' +
        '<path d="M0 200v-24h340v24z" fill="rgba(2,6,5,.85)"/>'
      );
    },
    /* 눈보라 — 설산 + 눈 + 램프 */
    snow: function () {
      return sc(
        '<path d="M0 200V120l58-56 44 46 40-40 46 52 52-44 60 62 40-30v90z" fill="rgba(6,14,22,.6)"/>' +
        '<path d="M0 200v-44l70-40 58 44 60-30 66 40 46-24 40 30v24z" fill="rgba(4,10,16,.85)"/>' +
        '<g fill="#fff" opacity=".78"><circle cx="36" cy="38" r="2"/><circle cx="86" cy="22" r="1.6"/><circle cx="130" cy="52" r="2.2"/><circle cx="176" cy="28" r="1.5"/><circle cx="222" cy="56" r="2"/><circle cx="268" cy="30" r="1.7"/><circle cx="310" cy="64" r="2.1"/><circle cx="58" cy="86" r="1.6"/><circle cx="204" cy="92" r="1.5"/><circle cx="288" cy="104" r="1.6"/><circle cx="110" cy="80" r="1.4"/></g>' +
        '<path d="M246 66v46" stroke="rgba(8,16,22,.9)" stroke-width="3"/>' +
        '<circle cx="246" cy="64" r="5" fill="' + A + '"/>' +
        '<circle cx="246" cy="64" r="16" fill="' + A + '" opacity=".22"/>'
      );
    },
    /* 스타디움 — 무대 조명 + 응원봉 */
    concert: function () {
      return sc(
        '<path d="M170 0L60 120h20L170 34l90 86h20z" fill="' + A + '" opacity=".14"/>' +
        '<path d="M170 0L96 120h14L170 40l60 80h14z" fill="#fff" opacity=".07"/>' +
        '<path d="M0 200v-52c40-16 78 8 118-2s80 8 118-4 70 6 104-2v60z" fill="rgba(3,2,0,.78)"/>' +
        '<g stroke="' + A + '" stroke-width="2" opacity=".85"><path d="M46 118v54M82 104v66M118 120v48M154 96v72M196 100v68M232 118v50M268 106v62M304 120v46"/></g>' +
        '<g fill="' + A + '" opacity=".3"><circle cx="46" cy="116" r="7"/><circle cx="154" cy="94" r="8"/><circle cx="232" cy="116" r="7"/><circle cx="304" cy="118" r="7"/></g>' +
        '<ellipse cx="170" cy="150" rx="96" ry="18" fill="' + A + '" opacity=".12"/>'
      );
    },
    /* 누아르 — 가로등 + 비 */
    noir: function () {
      return sc(
        '<g stroke="#fff" stroke-opacity=".14" stroke-width="1"><path d="M14 8l-10 40M58 0l-14 52M104 14l-12 46M150 2l-12 50M206 12l-14 48M262 0l-12 52M310 16l-10 40M34 60l-10 40M96 70l-10 40M170 64l-10 40M240 72l-10 40M300 66l-10 40"/></g>' +
        '<path d="M74 96v96" stroke="rgba(2,3,5,.85)" stroke-width="4"/>' +
        '<path d="M58 96h32" stroke="rgba(2,3,5,.85)" stroke-width="4"/>' +
        '<circle cx="74" cy="100" r="5" fill="' + A + '"/>' +
        '<path d="M74 100l42 96H30z" fill="' + A + '" opacity=".12"/>' +
        '<circle cx="74" cy="100" r="15" fill="' + A + '" opacity=".18"/>' +
        '<path d="M0 200v-22c46-8 84 6 128-2s98 8 212-4v28z" fill="rgba(2,3,5,.85)"/>'
      );
    }
  };
  function sceneFor(m) {
    var a = artOf(m);
    var fn = SCENES[a.pattern] || SCENES.stage;
    return fn();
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
    if (m.tag === "개봉 예정") {
      out.push("<span>개봉 예정</span>");
      if (m.runtime) out.push("<span>" + esc(m.runtime) + "</span>");
      return out.join("");
    }
    if (m.dailyRank) {
      out.push('<span class="hot">★ 12.17 ' + esc(m.dailyRank) + "위</span>");
      if (m.dailyCumAudience != null) out.push("<span>누적 " + esc(fmtAud(m.dailyCumAudience)) + "</span>");
    } else if (m.weeklyRank && m.weeklyRank <= 20) {
      out.push('<span class="hot">50주차 ' + esc(m.weeklyRank) + "위</span>");
    } else if (m.tag === "개봉 예정") {
      out.push("<span>개봉 예정</span>");
    }
    if (m.runtime) out.push("<span>" + esc(m.runtime) + "</span>");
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
  function currentTheater() { return state.theater ? (theaterByCode[state.theater] || null) : null; }
  function filteredMovies() {
    if (state.filter === "ALL") return movies;
    return movies.filter(function (m) { return (m.formats || []).indexOf(state.filter) >= 0; });
  }

  function syncDrawUi() {
    var g = state.grade && GRADE_BY_KEY[state.grade] ? state.grade : null;
    if (el.drawResult) {
      if (g) {
        el.drawResult.textContent = g + " · " + GRADE_BY_KEY[g].name;
        el.drawResult.setAttribute("data-grade", g);
      } else {
        el.drawResult.textContent = "아직 뽑지 않았어요";
        el.drawResult.setAttribute("data-grade", "none");
      }
    }
    if (el.drawBtn) el.drawBtn.textContent = g ? "다시 뽑기" : "카드 뽑기";
    if (el.guide) {
      Array.prototype.forEach.call(el.guide.querySelectorAll("li"), function (li) {
        li.classList.toggle("is-hit", !!g && li.getAttribute("data-grade") === g);
      });
    }
    if (el.backGrade) {
      el.backGrade.textContent = g ? g + " · " + GRADE_BY_KEY[g].name : "아직 뽑지 않았어요";
    }
  }

  function render() {
    var m = currentMovie();
    var t = currentTheater();
    if (!m) return;
    var art = artOf(m);
    var angle = 128 + (hashStr(m.code) % 48);
    el.card.style.setProperty("--g1", art.palette[0]);
    el.card.style.setProperty("--g2", art.palette[1]);
    el.card.style.setProperty("--g3", art.palette[2]);
    el.card.style.setProperty("--acc", art.accent);
    el.card.style.setProperty("--g-angle", angle + "deg");
    el.card.setAttribute("data-motif", art.pattern);

    el.edition.textContent = editionFor(m);
    var serial = 1000 + (hashStr(m.code + state.date + state.theater) % 9000);
    el.serial.textContent = "NO. " + serial + " · " + (state.date || "2026").slice(0, 4);
    el.title.textContent = m.title;
    el.title.classList.toggle("is-long", (m.title || "").length > 15);
    el.en.textContent = m.titleEn || "";
    el.kicker.textContent = m.genre || "영화";
    if (el.motif) el.motif.textContent = art.motif || "영화";
    if (el.scene) el.scene.innerHTML = sceneFor(m);
    if (el.hook) el.hook.textContent = art.hook || "";
    if (el.keys) {
      el.keys.innerHTML = (art.keys || []).map(function (k) {
        return '<span>' + esc(k) + '</span>';
      }).join("");
    }
    var rm = ratingMeta(m.rating);
    if (el.rating) { el.rating.textContent = rm.short; el.rating.setAttribute("data-rating", rm.key); }
    if (el.emblem) el.emblem.innerHTML = ICON[iconFor(m)] || ICON.film;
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
      el.grade.title = g === "none" ? "아직 뽑지 않았어요" : GRADE_BY_KEY[g].name;
    }

    el.date.textContent = state.date || "-";
    el.theater.textContent = t ? t.name : "극장 미선택";
    el.format.textContent = state.format || "2D";
    el.note.textContent = state.note ? "“" + cut(state.note, 60) + "”" : "한 줄 기록 없음";
    el.backTitle.textContent = m.title;
    el.backNote.textContent = state.note || "기록 없음";
    el.backMeta.textContent = (state.date || "-") + " · " + (t ? t.name : "극장 미선택") + " · " + (state.format || "2D") + (state.user ? " · by " + state.user : "");
    if (el.backNo) el.backNo.textContent = "NO. " + serial;
    if (el.backMovie) {
      el.backMovie.textContent = [m.genre, m.runtime, rm.short, (m.formats || []).join(" · "), m.director ? "감독 " + m.director : ""].filter(Boolean).join(" · ");
    }
    if (el.movieFormats) {
      var fmtsTxt = (m.formats && m.formats.length) ? m.formats.join(", ") : "등록된 상영 포맷 정보 없음";
      el.movieFormats.textContent = (state.filter === "ALL" ? "" : "[" + state.filter + " 필터] ") + "상영 포맷: " + fmtsTxt;
    }
    /* 2026-12-18j — 좁은 선택칸에서 잘려도 선택한 영화의 전체 정보를 아래 줄에 온전히 보여 준다 */
    if (el.movieFull) {
      el.movieFull.textContent = [
        m.title + (m.year ? " (" + m.year + ")" : ""), m.genre, m.runtime, (m.ratingText || rm.short), (m.formats || []).join(" · ")
      ].filter(Boolean).join(" · ");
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
        o.textContent = m.title + " (" + m.year + ")";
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
      var art = artOf(m);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pick-card" + (m.code === state.movie ? " is-on" : "");
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", m.code === state.movie ? "true" : "false");
      b.setAttribute("data-code", m.code);
      b.style.setProperty("--g1", art.palette[0]);
      b.style.setProperty("--g2", art.palette[1]);
      b.style.setProperty("--g3", art.palette[2]);
      b.style.setProperty("--acc", art.accent);
      var em = document.createElement("span"); em.className = "pc-emblem"; em.innerHTML = ICON[iconFor(m)] || ICON.film; b.appendChild(em);
      if (m.dailyRank) {
        var rk = document.createElement("span"); rk.className = "pc-rank"; rk.textContent = "★ " + m.dailyRank + "위"; b.appendChild(rk);
      }
      var tt = document.createElement("span"); tt.className = "pc-title"; tt.textContent = m.title; b.appendChild(tt);
      var mo = document.createElement("span"); mo.className = "pc-motif"; mo.textContent = art.motif || ""; b.appendChild(mo);
      var fmts = (m.formats && m.formats.length) ? m.formats : ["2D"];
      var mt = document.createElement("span"); mt.className = "pc-meta";
      /* 2026-12-18j — ‘외 1’ 같은 축약 없이 모든 포맷을 그대로 보여 준다 */
      mt.textContent = fmts.join(" · ");
      mt.title = fmts.join(" · ");
      b.appendChild(mt);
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
    remember("movie", code);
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
    persistState();
  }

  if (el.movieSel) el.movieSel.addEventListener("change", function () { selectMovie(el.movieSel.value); });
  if (el.dateIn) el.dateIn.addEventListener("input", function () { state.date = el.dateIn.value || "2026-12-18"; render(); refreshShare(); persistState(); });
  if (el.theaterSel) el.theaterSel.addEventListener("change", function () {
    state.theater = el.theaterSel.value;
    if (state.theater) remember("theater", state.theater);
    render();
    refreshShare();
    persistState();
  });
  if (el.formatSel) el.formatSel.addEventListener("change", function () { state.format = el.formatSel.value; render(); refreshShare(); persistState(); });
  if (el.noteIn) el.noteIn.addEventListener("input", function () { state.note = el.noteIn.value.slice(0, 60); render(); refreshShare(); persistState(); });
  if (el.userIn) el.userIn.addEventListener("input", function () { state.user = el.userIn.value.slice(0, 20); render(); refreshShare(); persistState(); });

  if (el.formatChips) {
    Array.prototype.forEach.call(el.formatChips.querySelectorAll(".fchip"), function (btn) {
      btn.addEventListener("click", function () { setFilter(btn.getAttribute("data-format") || "ALL"); });
    });
  }

  /* ---------- 카드 뽑기: 등급 결정 (가중치 추첨, 화면에 확률을 표시하지 않는다) ---------- */
  function randomUnit() {
    try {
      var arr = new Uint32Array(1);
      (window.crypto || window.msCrypto).getRandomValues(arr);
      return arr[0] / 4294967296;
    } catch (e) { return Math.random(); }
  }
  function drawGrade() {
    var total = 0, i;
    for (i = 0; i < GRADES.length; i++) total += (GRADE_WEIGHT[GRADES[i].key] || 0);
    if (total <= 0) return GRADES[0].key;
    var r = randomUnit() * total, acc = 0;
    for (i = 0; i < GRADES.length; i++) {
      acc += (GRADE_WEIGHT[GRADES[i].key] || 0);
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
      el.live.textContent = g + " 등급을 뽑았습니다. " + info.name + " 카드.";
    }
    refreshShare();
    persistState();
    return g;
  }
  if (el.drawBtn) el.drawBtn.addEventListener("click", function () { doDraw(); });
  /* 다음 영화 카드 — 지금 필터에서 다음 영화로 넘기며 카드를 새로 그린다 */
  if (el.nextBtn) el.nextBtn.addEventListener("click", function () {
    var list = filteredMovies();
    if (!list.length) return;
    var idx = -1;
    for (var i = 0; i < list.length; i++) { if (list[i].code === state.movie) { idx = i; break; } }
    var next = list[(idx + 1) % list.length];
    selectMovie(next.code);
    setFlipped(false);
    resetTilt();
  });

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
        el.deckNote.textContent = state.filter + " 필터 · 전체 " + deck.length + "장 중 " + visible.length + "장";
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
      empty.textContent = "내 덱에 담은 카드가 없습니다.";
      el.deckGrid.appendChild(empty);
      return;
    }
    if (!visible.length) {
      var none = document.createElement("div");
      none.className = "empty-deck";
      none.style.gridColumn = "1 / -1";
      none.textContent = "이 포맷의 카드가 내 덱에 없습니다.";
      el.deckGrid.appendChild(none);
      return;
    }
    visible.forEach(function (c) {
      var m = movieByCode[c.movie] || { title: c.title || "관람 카드", genre: "", formats: [] };
      var t = theaterByCode[c.theater];
      var art = artOf(m);
      var g = (c.grade && GRADE_BY_KEY[c.grade]) ? c.grade : "none";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-mini";
      btn.setAttribute("data-grade", g);
      btn.setAttribute("data-code", c.movie || "");
      btn.style.setProperty("--g1", art.palette[0]);
      btn.style.setProperty("--g2", art.palette[1]);
      btn.style.setProperty("--g3", art.palette[2]);
      btn.style.setProperty("--acc", art.accent);
      btn.setAttribute("data-motif", art.pattern);
      btn.setAttribute("aria-label", (m.title || "카드") + (g !== "none" ? " " + g + " 등급" : "") + " " + (c.date || "") + " 불러오기. 오른쪽 위 ×로 삭제");

      var ed = document.createElement("span"); ed.className = "ed"; ed.textContent = editionFor(m);
      var tt = document.createElement("span"); tt.className = "tt"; tt.textContent = m.title || "관람 카드";
      var mo = document.createElement("span"); mo.className = "mo"; mo.textContent = art.motif || "";
      var mm = document.createElement("span"); mm.className = "mm";
      mm.textContent = (c.date || "") + " · " + (t ? t.name : "극장 미지정") + " · " + (c.format || "2D");
      btn.appendChild(ed); btn.appendChild(tt); btn.appendChild(mo); btn.appendChild(mm);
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
        refreshShare();
        persistState();
        setFlipped(false); resetTilt();
        if (el.card.scrollIntoView) el.card.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      el.deckGrid.appendChild(btn);
    });
  }

  if (el.saveBtn) el.saveBtn.addEventListener("click", function () {
    if (!state.theater) {
      if (el.copyStatus) el.copyStatus.textContent = "극장을 먼저 선택해 주세요.";
      if (el.theaterSel) el.theaterSel.focus();
      return;
    }
    var firstDraw = false;
    if (!state.grade) { doDraw(); firstDraw = true; }
    var deck = loadDeck();
    var item = deckItemFromState();
    var key = cardKey(item);
    var exists = deck.some(function (c) { return cardKey(c) === key; });
    if (!exists) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    refreshShare();
    persistState();
    if (el.copyStatus) {
      var info = state.grade ? GRADE_BY_KEY[state.grade] : null;
      el.copyStatus.textContent = exists
        ? "이미 내 덱에 있는 카드입니다."
        : (info ? state.grade + " 등급 카드를 " : "카드를 ") + "내 덱에 담았습니다.";
    }
  });

  function buildShareUrl() {
    var q = new URLSearchParams();
    q.set("movie", state.movie);
    q.set("d", state.date || "");
    q.set("t", state.theater || "");
    q.set("format", state.format || "2D");
    if (state.note) q.set("note", state.note);
    if (state.user) q.set("user", state.user);
    if (state.grade) q.set("tier", state.grade);
    q.set("s", "1");
    return location.origin + location.pathname + "?" + q.toString();
  }
  function refreshShare() {
    if (!el.shareIn) return;
    var url = buildShareUrl();
    if (el.shareIn.value !== url) el.shareIn.value = url;
    el.shareIn.title = url;
    var hasGrade = !!(state.grade && GRADE_BY_KEY[state.grade]);
    /* 2026-12-18l — 등급을 뽑기 전에는 복사 버튼을 잠그고 안내를 붙인다 */
    if (el.shareBtn) {
      el.shareBtn.disabled = !hasGrade;
      el.shareBtn.setAttribute("aria-disabled", hasGrade ? "false" : "true");
      el.shareBtn.title = hasGrade ? "공유 링크 복사" : "먼저 카드를 뽑아 주세요";
    }
    if (el.shareParams) {
      var fmtTxt = state.format || "2D";
      var tierTxt = hasGrade ? state.grade : "미정";
      el.shareParams.innerHTML =
        '<span class="sp-item">format <b>' + esc(fmtTxt) + '</b></span>' +
        '<span class="sp-item' + (hasGrade ? '' : ' is-off') + '">tier <b>' + esc(tierTxt) + '</b></span>' +
        (hasGrade ? '' : '<span class="sp-hint">먼저 카드를 뽑아 주세요</span>');
    }
  }
  if (el.shareIn) {
    el.shareIn.addEventListener("focus", function () { el.shareIn.select(); });
  }
  ["change", "input"].forEach(function (ev) {
    [el.movieSel, el.dateIn, el.theaterSel, el.formatSel, el.noteIn, el.userIn].forEach(function (node) {
      if (node) node.addEventListener(ev, refreshShare);
    });
  });
  if (el.shareBtn) el.shareBtn.addEventListener("click", function () {
    if (!(state.grade && GRADE_BY_KEY[state.grade])) {
      if (el.copyStatus) el.copyStatus.textContent = "먼저 카드를 뽑아 주세요.";
      return;
    }
    refreshShare();
    var url = el.shareIn.value;
    function ok() { if (el.copyStatus) el.copyStatus.textContent = "공유 링크를 복사했습니다."; }
    function fail() { if (el.shareIn) { el.shareIn.focus(); el.shareIn.select(); } if (el.copyStatus) el.copyStatus.textContent = "링크를 직접 선택해 복사하세요."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, fail);
    } else fail();
  });

  /* URL params → received / shared card (format·tier, 예전 f·g 링크도 읽는다) */
  function readParams() {
    var q = new URLSearchParams(location.search);
    if (!q.has("movie") && !q.has("d") && !q.has("t") && !q.has("n") && !q.has("g") && !q.has("tier") && !q.has("format")) return false;
    if (q.get("movie") && movieByCode[q.get("movie")]) state.movie = q.get("movie");
    if (q.get("d")) state.date = q.get("d").slice(0, 10);
    if (q.get("t") && theaterByCode[q.get("t")]) state.theater = q.get("t");
    var fm = q.get("format") || q.get("f");
    if (fm) state.format = fm.slice(0, 20);
    var nt = q.get("note") || q.get("n");
    if (nt) state.note = nt.slice(0, 60);
    var us = q.get("user") || q.get("u");
    if (us) state.user = us.slice(0, 20);
    var tr = q.get("tier") || q.get("g");
    if (tr && GRADE_BY_KEY[tr]) state.grade = tr;
    if (el.received) {
      el.received.hidden = false;
      if (el.receivedText) {
        var from = us ? us + "님이 보낸 " : "공유된 ";
        var gtxt = (tr && GRADE_BY_KEY[tr]) ? " (" + tr + " 등급)" : "";
        el.receivedText.textContent = from + "관람 카드" + gtxt + "입니다.";
      }
    }
    return true;
  }
  if (el.receivedSave) el.receivedSave.addEventListener("click", function () {
    var deck = loadDeck();
    var item = deckItemFromState();
    if (!deck.some(function (c) { return cardKey(c) === cardKey(item); })) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    persistState();
    if (el.received) el.received.hidden = true;
    if (el.copyStatus) el.copyStatus.textContent = "받은 카드를 내 덱에 담았습니다.";
  });

  var hadParams = readParams();
  var startM = currentMovie();
  if (startM && (startM.formats || []).indexOf(state.format) < 0) state.format = (startM.formats && startM.formats[0]) || "2D";
  if (hadParams) persistState();
  updateFilterUi();
  rebuildMovieOptions();
  syncFormatOptions(true);
  renderPicker();
  render();
  setFlipped(false);
  resetTilt();
  renderDeck();
  refreshShare();
  if (hadParams && el.card && el.card.scrollIntoView) {
    // leave the page at the top: the banner already explains the received card
  }
})();
