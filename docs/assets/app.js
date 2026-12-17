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
  var FORMATS = ["2D", "IMAX", "4DX", "ScreenX", "Dolby Cinema", "리클라이너", "3D", "기타"];

  var el = {
    card: document.getElementById("viewingCard"),
    holo: document.getElementById("vHolo"),
    edition: document.getElementById("vEdition"),
    serial: document.getElementById("vSerial"),
    title: document.getElementById("vTitle"),
    en: document.getElementById("vEn"),
    kicker: document.getElementById("vKicker"),
    art: document.getElementById("vArt"),
    date: document.getElementById("vDate"),
    theater: document.getElementById("vTheater"),
    format: document.getElementById("vFormat"),
    note: document.getElementById("vNote"),
    backTitle: document.getElementById("bTitle"),
    backNote: document.getElementById("bNote"),
    backMeta: document.getElementById("bMeta"),
    backNo: document.getElementById("bNo"),
    movieSel: document.getElementById("fMovie"),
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
    received: document.getElementById("receivedBanner"),
    receivedText: document.getElementById("receivedText"),
    receivedSave: document.getElementById("btnReceiveSave"),
    movieFormats: document.getElementById("movieFormats"),
    live: document.getElementById("cardLive")
  };

  var state = {
    movie: movieByCode["20250808"] ? "20250808" : (movies.length ? movies[0].code : ""),
    date: "2026-12-18",
    theater: theaterByCode["005064"] ? "005064" : (theaters.length ? theaters[0].code : ""),
    format: "2D",
    note: "",
    user: ""
  };
  var flipped = false;

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  var THEMES = {
    action:  ["#0f2c44", "#1d4a63", "#08131f"],
    drama:   ["#3a1d22", "#5a2a2e", "#1a0c10"],
    anim:    ["#123a2b", "#2c5a36", "#0a1c15"],
    romance: ["#4a1d3a", "#6a2c4e", "#1c0a17"],
    doc:     ["#243026", "#3d4a34", "#10160f"],
    mystery: ["#232353", "#3c3a7a", "#0e0e24"],
    show:    ["#3b2c12", "#5e481c", "#1a1307"],
    comedy:  ["#4a2a12", "#6e401c", "#1a0f07"],
    sf:      ["#102a4a", "#1d4b73", "#071325"],
    default: ["#1b2a4a", "#3a2b5c", "#0f1626"]
  };
  function themeFor(m) {
    var g = (m && m.genre) || "";
    if (/애니/.test(g)) return THEMES.anim;
    if (/멜로|로맨스/.test(g)) return THEMES.romance;
    if (/다큐/.test(g)) return THEMES.doc;
    if (/미스터리/.test(g)) return THEMES.mystery;
    if (/공연/.test(g)) return THEMES.show;
    if (/코미디/.test(g)) return THEMES.comedy;
    if (/SF/.test(g)) return THEMES.sf;
    if (/드라마|사극/.test(g)) return THEMES.drama;
    if (/액션|스릴러|범죄|어드벤처/.test(g)) return THEMES.action;
    return THEMES.default;
  }
  function editionFor(m) {
    if (!m) return "VIEWING CARD";
    if (m.tag === "재개봉·기념상영") return "HOLOGRAPHIC EDITION";
    if (m.tag === "이번 주 개봉") return "FIRST EDITION";
    if (m.tag === "개봉 예정") return "PREVIEW EDITION";
    if (m.tag === "최근 개봉") return "NEW RELEASE EDITION";
    return "SCREENING EDITION";
  }
  function artSvg(m, theme) {
    var g = (m && m.genre) || "";
    var a = theme[1], b = theme[0];
    if (/애니/.test(g)) {
      return '<svg viewBox="0 0 260 90" fill="none" aria-hidden="true"><circle cx="70" cy="45" r="26" stroke="rgba(255,255,255,.72)" stroke-width="2"/><circle cx="70" cy="45" r="12" fill="rgba(255,255,255,.22)"/><path d="M118 66 Q150 12 182 66" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-linecap="round"/><rect x="196" y="26" width="38" height="38" rx="8" stroke="rgba(255,255,255,.5)" stroke-width="2"/></svg>';
    }
    if (/액션|스릴러|SF|어드벤처/.test(g)) {
      return '<svg viewBox="0 0 260 90" fill="none" aria-hidden="true"><path d="M18 62 Q130 8 242 62" stroke="rgba(255,255,255,.6)" stroke-width="2"/><path d="M40 62 Q130 24 220 62" stroke="rgba(255,255,255,.32)" stroke-width="2"/><circle cx="130" cy="45" r="4" fill="rgba(255,255,255,.85)"/><path d="M130 45 L66 20 M130 45 L194 20" stroke="rgba(255,255,255,.28)" stroke-dasharray="4 5"/></svg>';
    }
    if (/멜로|로맨스|드라마|사극/.test(g)) {
      return '<svg viewBox="0 0 260 90" fill="none" aria-hidden="true"><circle cx="100" cy="44" r="26" stroke="rgba(255,255,255,.55)" stroke-width="2"/><circle cx="132" cy="44" r="26" stroke="rgba(255,255,255,.55)" stroke-width="2"/><path d="M20 74 H240" stroke="rgba(255,255,255,.22)"/></svg>';
    }
    if (/다큐|코미디|미스터리|공연/.test(g)) {
      return '<svg viewBox="0 0 260 90" fill="none" aria-hidden="true"><rect x="26" y="16" width="208" height="52" rx="8" stroke="rgba(255,255,255,.55)" stroke-width="2"/><path d="M26 34 H234 M26 52 H234 M78 16 V68 M130 16 V68 M182 16 V68" stroke="rgba(255,255,255,.28)"/><circle cx="130" cy="42" r="6" fill="rgba(255,255,255,.78)"/></svg>';
    }
    return '<svg viewBox="0 0 260 90" fill="none" aria-hidden="true"><rect x="24" y="14" width="212" height="54" rx="6" stroke="rgba(255,255,255,.55)" stroke-width="2"/><path d="M24 62 Q130 26 236 62" stroke="rgba(255,255,255,.3)"/></svg>';
  }
  function cleanText(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function cut(s, n) { s = cleanText(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  function currentMovie() { return movieByCode[state.movie] || movies[0] || null; }
  function currentTheater() { return theaterByCode[state.theater] || theaters[0] || null; }

  function render() {
    var m = currentMovie();
    var t = currentTheater();
    if (!m) return;
    var theme = themeFor(m);
    el.card.style.setProperty("--g1", theme[0]);
    el.card.style.setProperty("--g2", theme[1]);
    el.card.style.setProperty("--g3", theme[2]);
    el.edition.textContent = editionFor(m);
    var serial = 1000 + (hashStr(m.code + state.date + state.theater) % 9000);
    el.serial.textContent = "NO. " + serial + " / " + (state.date || "2026").slice(0, 4);
    el.title.textContent = m.title;
    el.en.textContent = m.titleEn || "";
    el.kicker.textContent = (m.genre || "영화") + (m.rating ? " · " + m.rating : "");
    el.art.innerHTML = artSvg(m, theme) + '<span class="cap">' + cut((m.formats && m.formats.length ? m.formats.join(" / ") : "2D"), 44) + "</span>";
    el.date.textContent = state.date || "-";
    el.theater.textContent = t ? t.name : "-";
    el.format.textContent = state.format || "2D";
    el.note.textContent = state.note ? "“" + cut(state.note, 60) + "”" : "한 줄 기록을 남겨 보세요.";
    el.backTitle.textContent = m.title;
    el.backNote.textContent = state.note || "(아직 한 줄 기록이 없습니다)";
    el.backMeta.textContent = (state.date || "-") + " · " + (t ? t.name : "-") + " · " + (state.format || "2D") + (state.user ? " · by " + state.user : "");
    el.backNo.textContent = "NO. " + serial;

    if (el.movieFormats) {
      var fmts = (m.formats && m.formats.length) ? m.formats.join(", ") : "KOBIS 상영타입 정보 없음";
      el.movieFormats.textContent = "KOBIS 등록 상영타입: " + fmts;
    }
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
    if (el.holo) { el.holo.style.setProperty("--mx", px); el.holo.style.setProperty("--my", py); }
  }
  el.card.addEventListener("pointermove", onPointer);
  el.card.addEventListener("pointerdown", onPointer);
  el.card.addEventListener("pointerleave", resetTilt);
  el.card.addEventListener("pointercancel", resetTilt);
  el.card.addEventListener("pointerup", function (e) {
    // pointerup after a drag: gently settle; a tap will still fire click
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

  /* Form bindings */
  if (el.movieSel) el.movieSel.addEventListener("change", function () { state.movie = el.movieSel.value; syncFormatOptions(); render(); });
  if (el.dateIn) el.dateIn.addEventListener("input", function () { state.date = el.dateIn.value || "2026-12-18"; render(); });
  if (el.theaterSel) el.theaterSel.addEventListener("change", function () { state.theater = el.theaterSel.value; render(); });
  if (el.formatSel) el.formatSel.addEventListener("change", function () { state.format = el.formatSel.value; render(); });
  if (el.noteIn) el.noteIn.addEventListener("input", function () { state.note = el.noteIn.value.slice(0, 60); render(); });
  if (el.userIn) el.userIn.addEventListener("input", function () { state.user = el.userIn.value.slice(0, 20); render(); });

  function syncFormatOptions() {
    if (!el.formatSel) return;
    var m = currentMovie();
    if (m && m.formats && m.formats.indexOf("IMAX") >= 0 && FORMATS.indexOf("IMAX") < 0) FORMATS.push("IMAX");
    // keep current selection valid
    if (FORMATS.indexOf(state.format) < 0) state.format = FORMATS[0];
  }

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
  function cardKey(c) { return [c.movie, c.date, c.theater, c.format, c.note || ""].join("|"); }

  function renderDeck() {
    var deck = loadDeck();
    if (el.deckCount) el.deckCount.textContent = String(deck.length);
    if (!el.deckGrid) return;
    el.deckGrid.innerHTML = "";
    if (!deck.length) {
      var empty = document.createElement("div");
      empty.className = "empty-deck";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = "아직 담긴 카드가 없습니다. 위에서 영화·날짜·극장을 고르고 ‘내 덱에 담기’를 눌러 보세요.";
      el.deckGrid.appendChild(empty);
      return;
    }
    deck.forEach(function (c, idx) {
      var m = movieByCode[c.movie] || { title: c.title || "관람 카드", genre: "" };
      var t = theaterByCode[c.theater];
      var theme = themeFor(m);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-mini";
      btn.style.setProperty("--g1", theme[0]);
      btn.style.setProperty("--g2", theme[1]);
      btn.style.setProperty("--g3", theme[2]);
      btn.setAttribute("aria-label", (m.title || "카드") + " " + (c.date || "") + " 불러오기. 오른쪽 위 ×로 삭제");

      var ed = document.createElement("span"); ed.className = "ed"; ed.textContent = editionFor(m);
      var tt = document.createElement("span"); tt.className = "tt"; tt.textContent = m.title || "관람 카드";
      var mm = document.createElement("span"); mm.className = "mm";
      mm.textContent = (c.date || "") + " · " + (t ? t.name : "극장 미지정") + " · " + (c.format || "2D");
      var rm = document.createElement("button");
      rm.type = "button"; rm.className = "rm"; rm.textContent = "×"; rm.setAttribute("aria-label", "이 카드 삭제");
      rm.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var next = loadDeck(); next.splice(idx, 1); saveDeck(next); renderDeck();
      });
      btn.appendChild(ed); btn.appendChild(tt); btn.appendChild(mm); btn.appendChild(rm);
      btn.addEventListener("click", function () {
        state.movie = c.movie; state.date = c.date; state.theater = c.theater; state.format = c.format; state.note = c.note || ""; state.user = c.user || "";
        setFlipped(false); resetTilt(); render();
        if (el.card.scrollIntoView) el.card.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      el.deckGrid.appendChild(btn);
    });
  }

  if (el.saveBtn) el.saveBtn.addEventListener("click", function () {
    var deck = loadDeck();
    var item = { movie: state.movie, date: state.date, theater: state.theater, format: state.format, note: state.note, user: state.user };
    var key = cardKey(item);
    var exists = deck.some(function (c) { return cardKey(c) === key; });
    if (!exists) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    if (el.copyStatus) el.copyStatus.textContent = exists ? "이미 내 덱에 있는 카드입니다." : "내 덱에 담았습니다. (이 브라우저에만 저장)";
  });

  function buildShareUrl() {
    var q = new URLSearchParams();
    q.set("movie", state.movie);
    q.set("d", state.date || "");
    q.set("t", state.theater || "");
    q.set("f", state.format || "2D");
    if (state.note) q.set("n", state.note);
    if (state.user) q.set("u", state.user);
    q.set("s", "1");
    return location.origin + location.pathname + "?" + q.toString();
  }
  if (el.shareIn) {
    el.shareIn.value = buildShareUrl();
    el.shareIn.addEventListener("focus", function () { el.shareIn.select(); });
  }
  function refreshShare() { if (el.shareIn) el.shareIn.value = buildShareUrl(); }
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
    if (!q.has("movie") && !q.has("d") && !q.has("t") && !q.has("n")) return false;
    if (q.get("movie") && movieByCode[q.get("movie")]) state.movie = q.get("movie");
    if (q.get("d")) state.date = q.get("d").slice(0, 10);
    if (q.get("t") && theaterByCode[q.get("t")]) state.theater = q.get("t");
    if (q.get("f")) state.format = q.get("f").slice(0, 20);
    if (q.get("n")) state.note = q.get("n").slice(0, 60);
    if (q.get("u")) state.user = q.get("u").slice(0, 20);
    if (el.received) {
      el.received.hidden = false;
      if (el.receivedText) {
        var from = q.get("u") ? q.get("u") + "님이 보낸 " : "친구가 보낸 ";
        el.receivedText.textContent = from + "관람 카드입니다. 아래 ‘이 카드를 내 덱에 담기’로 받아 두세요.";
      }
    }
    return true;
  }
  if (el.receivedSave) el.receivedSave.addEventListener("click", function () {
    var deck = loadDeck();
    var item = { movie: state.movie, date: state.date, theater: state.theater, format: state.format, note: state.note, user: state.user };
    if (!deck.some(function (c) { return cardKey(c) === cardKey(item); })) { deck.unshift(item); saveDeck(deck.slice(0, 60)); }
    renderDeck();
    if (el.received) el.received.hidden = true;
    if (el.copyStatus) el.copyStatus.textContent = "받은 카드를 내 덱에 담았습니다.";
  });

  var hadParams = readParams();
  render();
  setFlipped(false);
  resetTilt();
  renderDeck();
  if (el.shareIn) el.shareIn.value = buildShareUrl();
  if (hadParams && el.card && el.card.scrollIntoView) {
    // leave the page at the top: the banner already explains the received card
  }
})();
