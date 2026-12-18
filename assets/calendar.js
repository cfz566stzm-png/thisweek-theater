/* 이번주극장 — 내 영화 캘린더
   이 기기 브라우저에 일정 저장 · 월간 달력 · .ics / Google 캘린더 내보내기 */
(function () {
  "use strict";

  var dataEl = document.getElementById("calData");
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (err) { return; }
  if (!DATA) return;

  var ROOT = DATA.root || "";
  var TODAY = DATA.today || "2026-12-18";
  var MOVIES = DATA.movies || [];
  var THEATERS = DATA.theaters || [];
  var REGIONS = DATA.regions || [];
  var FORMATS = DATA.formats || ["2D", "IMAX", "4DX", "ScreenX", "Dolby Cinema", "리클라이너", "3D", "기타"];

  var movieByCode = {}, theaterByCode = {}, regionBySlug = {};
  MOVIES.forEach(function (m) { movieByCode[m.code] = m; });
  THEATERS.forEach(function (t) { theaterByCode[t.code] = t; });
  REGIONS.forEach(function (r) { regionBySlug[r.slug] = r; });

  var CAL_KEY = "ibk_cal_v1";
  var DECK_KEY = "ibk_deck_v2";
  var DAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

  /* ------------------------------------------------------------------ */
  /* small helpers                                                       */
  /* ------------------------------------------------------------------ */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, m: mo, d: d };
  }
  function ymd(o) { return o.y + "-" + pad2(o.m) + "-" + pad2(o.d); }
  function addDays(str, n) {
    var o = parseDate(str);
    if (!o) return str;
    var dt = new Date(o.y, o.m - 1, o.d + n);
    return ymd({ y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() });
  }
  function dow(str) {
    var o = parseDate(str);
    return o ? new Date(o.y, o.m - 1, o.d).getDay() : 0;
  }
  function monthTitle(y, m) { return y + "년 " + m + "월"; }
  function dayTitle(str) {
    var o = parseDate(str);
    return o ? o.m + "월 " + o.d + "일 " + DAY_KO[dow(str)] + "요일" : "";
  }
  function shortDate(str) {
    var o = parseDate(str);
    return o ? o.m + "." + o.d : "";
  }
  function timeLabel(t) { return /^\d{1,2}:\d{2}$/.test(t || "") ? t : ""; }
  function regionLabel(slug) { return (regionBySlug[slug] || {}).label || ""; }
  function uid() { return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (Math.abs(h) % 1000000).toString(36);
  }
  function hasClass(node, cls) { return (" " + (node.className || "") + " ").indexOf(" " + cls + " ") >= 0; }

  function readJSON(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ */
  /* entries                                                             */
  /* ------------------------------------------------------------------ */
  function loadCal() {
    var a = readJSON(CAL_KEY, []);
    if (!Array.isArray(a)) a = [];
    return a.filter(function (x) { return x && x.date && parseDate(x.date); });
  }
  function saveCal(a) { writeJSON(CAL_KEY, a.slice(0, 400)); }
  function loadDeck() {
    var a = readJSON(DECK_KEY, []);
    return Array.isArray(a) ? a.filter(function (x) { return x && x.movie && x.date; }) : [];
  }

  function titleOf(e) {
    if (e.title) return e.title;
    var m = movieByCode[e.movie];
    return m ? m.title : "영화";
  }
  function runtimeOf(e) {
    if (e.runtime) return +e.runtime;
    var m = movieByCode[e.movie];
    return m && m.runtimeMin ? m.runtimeMin : 150;
  }
  function norm(e) {
    return {
      id: e.id || uid(),
      movie: e.movie || "",
      title: titleOf(e),
      date: e.date,
      time: timeLabel(e.time),
      region: e.region || "",
      theaterCode: e.theaterCode || "",
      theaterName: e.theaterName || (theaterByCode[e.theaterCode] ? theaterByCode[e.theaterCode].name : ""),
      format: e.format || "2D",
      status: e.status === "seen" ? "seen" : "plan",
      note: e.note || "",
      runtime: runtimeOf(e),
      source: e.source === "card" ? "card" : "calendar"
    };
  }

  function deckEntries() {
    return loadDeck().map(function (c) {
      var t = theaterByCode[c.theater];
      return {
        id: "card-" + hashStr([c.movie, c.date, c.theater, c.format, c.note || ""].join("|")),
        movie: c.movie,
        title: (movieByCode[c.movie] || {}).title || "영화",
        date: String(c.date).slice(0, 10),
        time: "",
        region: t ? t.regionSlug : "",
        theaterCode: c.theater || "",
        theaterName: t ? t.name : "",
        format: c.format || "2D",
        status: "seen",
        note: c.note || "",
        runtime: (movieByCode[c.movie] || {}).runtimeMin || 150,
        source: "card"
      };
    }).filter(function (e) { return parseDate(e.date); });
  }

  function allEntries() {
    var cal = loadCal().map(norm);
    var slots = {};
    cal.forEach(function (e) { slots[e.movie + "|" + e.date + "|" + e.theaterCode] = 1; });
    var deck = deckEntries().filter(function (e) {
      return !slots[e.movie + "|" + e.date + "|" + e.theaterCode];
    });
    var seen = {}, out = [];
    cal.concat(deck).forEach(function (e) {
      if (seen[e.id]) return;
      seen[e.id] = 1;
      out.push(e);
    });
    return out;
  }

  function byTime(a, b) {
    var at = a.time || "99:99", bt = b.time || "99:99";
    if (at !== bt) return at < bt ? -1 : 1;
    var x = titleOf(a), y = titleOf(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  function byDateTime(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return byTime(a, b);
  }
  function entriesByDate() {
    var map = {};
    allEntries().forEach(function (e) {
      (map[e.date] = map[e.date] || []).push(e);
    });
    Object.keys(map).forEach(function (k) { map[k].sort(byTime); });
    return map;
  }

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  var start = parseDate(TODAY) || { y: 2026, m: 12, d: 18 };
  var state = { sel: TODAY, view: { y: start.y, m: start.m } };
  (function readParam() {
    try {
      var q = new URLSearchParams(location.search);
      var d = q.get("d");
      if (parseDate(d)) {
        state.sel = d;
        var o = parseDate(d);
        state.view = { y: o.y, m: o.m };
      }
    } catch (e) {}
  })();

  function selectedDate() { return state.sel || TODAY; }

  /* ------------------------------------------------------------------ */
  /* .ics / Google Calendar                                              */
  /* ------------------------------------------------------------------ */
  function icsEscape(v) {
    return String(v == null ? "" : v)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
      .replace(/\r\n|\r|\n/g, "\\n");
  }
  function kstMs(dateStr, timeStr) {
    var o = parseDate(dateStr);
    if (!o) return NaN;
    var tm = /^(\d{1,2}):(\d{2})$/.exec(timeStr || "");
    var hh = tm ? +tm[1] : 0, mi = tm ? +tm[2] : 0;
    return Date.UTC(o.y, o.m - 1, o.d, hh, mi) - 9 * 3600 * 1000;
  }
  function stampFromMs(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" +
      pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + "00Z";
  }
  function nowStamp() { return stampFromMs(Date.now()); }
  function compactDate(str) {
    var o = parseDate(str);
    return o ? o.y + pad2(o.m) + pad2(o.d) : "";
  }
  function utf8Len(ch) {
    var c = ch.charCodeAt(0);
    if (c < 0x80) return 1;
    if (c < 0x800) return 2;
    if (c >= 0xd800 && c <= 0xdbff) return 2;
    return 3;
  }
  function fold(line) {
    var out = [], cur = "", bytes = 0, limit = 73;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i), b = utf8Len(ch);
      if (bytes + b > limit) { out.push(cur); cur = ""; bytes = 0; }
      cur += ch;
      bytes += b;
    }
    out.push(cur);
    return out.join("\r\n ");
  }
  function locationOf(e) {
    var parts = [];
    if (regionLabel(e.region)) parts.push(regionLabel(e.region));
    if (e.theaterName) parts.push(e.theaterName);
    return parts.join(" · ");
  }
  function descOf(e) {
    var lines = [];
    if (e.format) lines.push("포맷: " + e.format);
    lines.push("구분: " + (e.status === "plan" ? "볼 영화" : "본 영화"));
    if (e.note) lines.push("메모: " + e.note);
    lines.push("이번주극장 내 영화 캘린더에서 담은 일정");
    return lines.join("\n");
  }
  function eventLines(e) {
    var mins = Math.max(30, runtimeOf(e));
    var lines = ["BEGIN:VEVENT"];
    lines.push(fold("UID:" + e.id + "@thisweek-theater"));
    lines.push("DTSTAMP:" + nowStamp());
    if (e.time) {
      var ms = kstMs(e.date, e.time);
      lines.push("DTSTART:" + stampFromMs(ms));
      lines.push("DTEND:" + stampFromMs(ms + mins * 60000));
    } else {
      lines.push("DTSTART;VALUE=DATE:" + compactDate(e.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(addDays(e.date, 1)));
    }
    lines.push(fold("SUMMARY:" + icsEscape("[영화] " + titleOf(e))));
    var loc = locationOf(e);
    if (loc) lines.push(fold("LOCATION:" + icsEscape(loc)));
    lines.push(fold("DESCRIPTION:" + icsEscape(descOf(e))));
    lines.push("CATEGORIES:영화");
    lines.push("TRANSP:TRANSPARENT");
    lines.push("STATUS:" + (e.status === "plan" ? "TENTATIVE" : "CONFIRMED"));
    lines.push("END:VEVENT");
    return lines;
  }
  function icsCalendar(entries, name) {
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//이번주극장//내 영화 캘린더//KO",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + fold(icsEscape(name || "이번주극장 내 영화 일정")),
      "X-WR-TIMEZONE:Asia/Seoul"
    ];
    entries.forEach(function (e) { lines = lines.concat(eventLines(e)); });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }
  function saveICS(filename, text) {
    var blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
    if (navigator.msSaveBlob) { navigator.msSaveBlob(blob, filename); return; }
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 8000);
  }
  function gcalUrl(e) {
    var text = "[영화] " + titleOf(e);
    var dates;
    if (e.time) {
      var ms = kstMs(e.date, e.time);
      dates = stampFromMs(ms) + "/" + stampFromMs(ms + Math.max(30, runtimeOf(e)) * 60000);
    } else {
      dates = compactDate(e.date) + "/" + compactDate(addDays(e.date, 1));
    }
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(text) +
      "&dates=" + dates +
      "&details=" + encodeURIComponent(descOf(e)) +
      "&location=" + encodeURIComponent(locationOf(e)) +
      "&ctz=Asia/Seoul";
  }
  function cardUrl() { return ROOT + "cards/"; }

  /* ------------------------------------------------------------------ */
  /* toast                                                               */
  /* ------------------------------------------------------------------ */
  var toastEl = document.getElementById("calToast");
  var toastTimer = null;
  function toast(msg, withLink) {
    if (!toastEl) return;
    /* 이미 내 캘린더에 있으면 ‘내 캘린더 열기’ 자기 링크는 넣지 않는다 */
    var onCalendar = /\/calendar\/?$/.test(location.pathname);
    var link = withLink && !onCalendar ? ' <a href="' + ROOT + 'calendar/">내 캘린더 열기</a>' : "";
    toastEl.innerHTML = '<span class="toast-msg">' + esc(msg) + "</span>" + link +
      '<button class="toast-close" type="button" aria-label="알림 닫기">✕</button>';
    toastEl.hidden = false;
    toastEl.classList.add("is-on");
    var x = toastEl.querySelector(".toast-close");
    if (x) x.addEventListener("click", hideToast);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
  }
  function hideToast() {
    if (!toastEl) return;
    toastEl.classList.remove("is-on");
    setTimeout(function () { toastEl.hidden = true; }, 220);
  }

  /* ------------------------------------------------------------------ */
  /* month / day rendering                                               */
  /* ------------------------------------------------------------------ */
  function renderStats() {
    var list = allEntries();
    var plan = 0, seen = 0, cards = 0;
    list.forEach(function (e) {
      if (e.status === "plan") plan++;
      else seen++;
      if (e.source === "card") cards++;
    });
    var a = document.getElementById("calStatPlan");
    var b = document.getElementById("calStatSeen");
    var c = document.getElementById("calStatCard");
    if (a) a.textContent = String(plan);
    if (b) b.textContent = String(seen);
    if (c) c.textContent = String(cards);
  }

  function renderMonth() {
    var grid = document.getElementById("calGrid");
    if (!grid) return;
    var y = state.view.y, m = state.view.m;
    var title = document.getElementById("calMonthTitle");
    if (title) title.textContent = monthTitle(y, m);
    var map = entriesByDate();
    var firstDow = new Date(y, m - 1, 1).getDay();
    var days = new Date(y, m, 0).getDate();
    var html = "";
    for (var i = 0; i < firstDow; i++) html += '<span class="cal-cell is-empty" aria-hidden="true"></span>';
    for (var d = 1; d <= days; d++) {
      var date = ymd({ y: y, m: m, d: d });
      var evs = map[date] || [];
      var cls = "cal-cell";
      if (date === TODAY) cls += " is-today";
      if (date === selectedDate()) cls += " is-selected";
      var w = dow(date);
      if (w === 0) cls += " is-sun";
      if (w === 6) cls += " is-sat";
      var cell = '<button class="' + cls + '" type="button" data-cal-date="' + date + '"' +
        ' aria-label="' + esc(dayTitle(date)) + " 일정 " + evs.length + '개"' +
        (date === selectedDate() ? ' aria-current="date"' : "") + '>';
      cell += '<span class="cal-num">' + d + "</span>";
      if (evs.length) {
        cell += '<span class="cal-evs">';
        for (var k = 0; k < Math.min(3, evs.length); k++) {
          var e = evs[k];
          cell += '<span class="cal-ev cal-ev-' + e.status + (e.source === "card" ? " cal-ev-card" : "") + '">' +
            '<span class="cal-dot" aria-hidden="true"></span>' +
            '<span class="cal-ev-t">' + (e.time ? esc(e.time) + " " : "") + esc(e.title) + "</span></span>";
        }
        cell += "</span>";
        if (evs.length > 3) cell += '<span class="cal-more">+' + (evs.length - 3) + "</span>";
      }
      html += cell + "</button>";
    }
    grid.innerHTML = html;
  }

  function itemHTML(e) {
    var meta = [];
    if (regionLabel(e.region)) meta.push(regionLabel(e.region));
    if (e.theaterName) meta.push(e.theaterName);
    if (e.format) meta.push(e.format);
    var h = '<article class="cal-item cal-item-' + e.status + (e.source === "card" ? " cal-item-card" : "") + '">';
    h += '<div class="cal-item-top"><span class="cal-time">' + esc(e.time || "시간 미정") + "</span>" +
      '<span class="cal-badge cal-badge-' + e.status + (e.source === "card" ? " cal-badge-card" : "") + '">' +
      (e.status === "plan" ? "볼 영화" : (e.source === "card" ? "관람 카드" : "본 영화")) + "</span></div>";
    h += '<h3 class="cal-item-title">' + esc(titleOf(e)) + "</h3>";
    if (meta.length) h += '<p class="cal-item-meta">' + esc(meta.join(" · ")) + "</p>";
    if (e.note) h += '<p class="cal-item-note">' + esc(e.note) + "</p>";
    h += '<div class="cal-item-actions">';
    h += '<button type="button" class="cal-mini-btn" data-cal-act="ics" data-id="' + esc(e.id) + '">캘린더 앱 (.ics)</button>';
    h += '<a class="cal-mini-btn" href="' + esc(gcalUrl(e)) + '" target="_blank" rel="noopener">Google 캘린더</a>';
    if (e.source === "card") {
      h += '<a class="cal-mini-btn" href="' + esc(cardUrl(e)) + '">관람 카드 덱에서 보기</a>';
    } else {
      if (e.status === "plan") {
        h += '<button type="button" class="cal-mini-btn is-strong" data-cal-act="done" data-id="' + esc(e.id) + '">관람 완료</button>';
      }
      h += '<button type="button" class="cal-mini-btn" data-cal-act="edit" data-id="' + esc(e.id) + '">수정</button>';
      h += '<button type="button" class="cal-mini-btn" data-cal-act="del" data-id="' + esc(e.id) + '">삭제</button>';
    }
    h += "</div></article>";
    return h;
  }

  function renderDay() {
    var list = document.getElementById("calDayList");
    if (!list) return;
    var date = selectedDate();
    var t = document.getElementById("calDayTitle");
    var sub = document.getElementById("calDaySub");
    if (t) t.textContent = dayTitle(date);
    var evs = allEntries().filter(function (e) { return e.date === date; }).sort(byTime);
    if (sub) {
      if (!evs.length) sub.textContent = "";   /* 빈 안내는 아래 목록에서 한 번만 */
      else {
        var p = evs.filter(function (e) { return e.status === "plan"; }).length;
        sub.textContent = "일정 " + evs.length + "개 · 볼 영화 " + p + " · 본 영화 " + (evs.length - p);
      }
    }
    if (!evs.length) {
      list.innerHTML = '<div class="cal-empty">이 날은 비어 있어요. 아래에서 볼 영화나 본 영화를 바로 담아 보세요.</div>';
    } else {
      list.innerHTML = evs.map(itemHTML).join("");
    }
  }

  function dday(date) {
    var a = parseDate(TODAY), b = parseDate(date);
    if (!a || !b) return "";
    var diff = Math.round((new Date(b.y, b.m - 1, b.d) - new Date(a.y, a.m - 1, a.d)) / 86400000);
    if (diff === 0) return "오늘";
    if (diff === 1) return "내일";
    if (diff > 1) return "D-" + diff;
    return "지난 일정";
  }

  function renderUpcoming() {
    var box = document.getElementById("calUpcoming");
    if (!box) return;
    var list = allEntries().filter(function (e) { return e.status === "plan" && e.date >= TODAY; }).sort(byDateTime).slice(0, 6);
    if (!list.length) {
      box.innerHTML = '<div class="cal-empty">아직 담아 둔 볼 영화가 없어요. 영화를 고르고 ‘캘린더에 담기’를 눌러 보세요. ' +
        '<a class="link-arrow" href="' + ROOT + 'movies/">영화 42편 보기 →</a></div>';
      return;
    }
    box.innerHTML = '<div class="cal-up-list">' + list.map(function (e) {
      var d = parseDate(e.date);
      var meta = [e.time || "시간 미정"];
      if (regionLabel(e.region)) meta.push(regionLabel(e.region));
      if (e.theaterName) meta.push(e.theaterName);
      if (e.format) meta.push(e.format);
      return '<button type="button" class="cal-up-row" data-cal-goto="' + e.date + '">' +
        '<span class="cal-up-date"><b>' + d.d + "</b><span>" + d.m + "월</span></span>" +
        '<span class="cal-up-body"><span class="cal-up-title">' + esc(titleOf(e)) + "</span>" +
        '<span class="cal-up-meta">' + esc(meta.join(" · ")) + "</span></span>" +
        '<span class="cal-up-dday">' + dday(e.date) + "</span></button>";
    }).join("") + "</div>";
  }

  function renderWeekStrip() {
    var boxes = document.querySelectorAll("[data-cal-week]");
    if (!boxes.length) return;
    var startDate = DATA.weekStart || TODAY;
    var map = entriesByDate();
    var plan = 0, seen = 0;
    var cells = "";
    for (var i = 0; i < 7; i++) {
      var date = addDays(startDate, i);
      var evs = map[date] || [];
      evs.forEach(function (e) { if (e.status === "plan") plan++; else seen++; });
      var dots = "";
      for (var k = 0; k < Math.min(4, evs.length); k++) {
        dots += '<span class="cal-dot cal-dot-' + evs[k].status + '"></span>';
      }
      cells += '<a class="cal-week-day' + (date === TODAY ? " is-today" : "") + '" href="' + ROOT + "calendar/?d=" + date + '">' +
        '<span class="cal-week-wd">' + DAY_KO[dow(date)] + "</span>" +
        '<span class="cal-week-dn">' + parseDate(date).d + "</span>" +
        '<span class="cal-week-dots">' + (dots || '<span class="cal-dot is-none"></span>') + "</span>" +
        '<span class="cal-week-n">' + (evs.length ? evs.length + "개" : "—") + "</span></a>";
    }
    boxes.forEach(function (box) {
      box.innerHTML = '<div class="cal-week-sum">이번 주(' + (DATA.weekLabel || "12.14–12.20") + ') 볼 영화 <b>' + plan + "</b>편 · 본 영화 <b>" + seen + "</b>편" +
        '</div><div class="cal-week-grid">' + cells + "</div>" +
        '<p class="tiny muted" style="margin:10px 0 0;">날짜를 누르면 내 캘린더에서 그날 일정을 바로 엽니다. 아직 저장된 일정이 없다면 영화 카드의 ‘캘린더에 담기’부터 눌러 보세요.</p>';
    });
  }

  function renderAll() {
    renderStats();
    renderMonth();
    renderDay();
    renderUpcoming();
    renderWeekStrip();
  }

  /* ------------------------------------------------------------------ */
  /* modal                                                               */
  /* ------------------------------------------------------------------ */
  var modal = document.getElementById("calModal");
  var form = document.getElementById("calForm");
  var done = document.getElementById("calDone");
  var els = {};
  if (modal) {
    els = {
      id: document.getElementById("calId"),
      movie: document.getElementById("calMovie"),
      movieCustomWrap: document.getElementById("calMovieCustomWrap"),
      movieCustom: document.getElementById("calMovieCustom"),
      date: document.getElementById("calDate"),
      time: document.getElementById("calTime"),
      timeHint: document.getElementById("calTimeHint"),
      region: document.getElementById("calRegion"),
      theater: document.getElementById("calTheater"),
      theaterCustomWrap: document.getElementById("calTheaterCustomWrap"),
      theaterCustom: document.getElementById("calTheaterCustom"),
      format: document.getElementById("calFormat"),
      note: document.getElementById("calNote"),
      err: document.getElementById("calErr"),
      submit: document.getElementById("calSubmit"),
      del: document.getElementById("calDelete"),
      doneTitle: document.getElementById("calDoneTitle"),
      doneSub: document.getElementById("calDoneSub"),
      doneICS: document.getElementById("calDoneICS"),
      doneGoogle: document.getElementById("calDoneGoogle")

    };
  }
  var modalStatus = "plan";
  var lastSaved = null;
  var lastFocus = null;

  function setStatus(v) {
    modalStatus = v === "seen" ? "seen" : "plan";
    var btns = modal ? modal.querySelectorAll("[data-cal-status]") : [];
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-cal-status") === modalStatus;
      btns[i].classList.toggle("is-on", on);
      btns[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (els.timeHint) els.timeHint.textContent = modalStatus === "seen" ? "본 영화는 비워도 됩니다." : "볼 영화는 보통 상영 시작 시간을 적어요.";
  }

  function toggleMovieCustom() {
    if (!els.movie || !els.movieCustomWrap) return;
    var custom = els.movie.value === "__custom";
    els.movieCustomWrap.hidden = !custom;
  }
  function toggleTheaterCustom() {
    if (!els.theater || !els.theaterCustomWrap) return;
    var custom = els.theater.value === "__custom";
    els.theaterCustomWrap.hidden = !custom;
  }

  function populateTheaters(region, selected, customName) {
    if (!els.theater) return;
    /* 60곳을 한꺼번에 늘어놓지 않는다 — 지역을 고르면 그 지역 극장만 보여 준다 */
    var list = region ? THEATERS.filter(function (t) { return t.regionSlug === region; }) : [];
    var html = region
      ? '<option value="">극장 선택 안 함</option>'
      : '<option value="">지역을 먼저 선택하세요</option>';
    list.forEach(function (t) {
      html += '<option value="' + esc(t.code) + '">' + esc(t.name) + " · " + esc(t.district) + "</option>";
    });
    if (region) html += '<option value="__custom">＋ 직접 입력</option>';
    els.theater.innerHTML = html;
    if (customName) {
      els.theater.value = "__custom";
      if (els.theaterCustom) els.theaterCustom.value = customName;
    } else if (selected && theaterByCode[selected]) {
      els.theater.value = selected;
    } else {
      els.theater.value = "";
    }
    toggleTheaterCustom();
  }

  function setFormatOptions(movieCode, current) {
    if (!els.format) return;
    var list = [];
    var mv = movieByCode[movieCode];
    if (mv && mv.formats && mv.formats.length) {
      mv.formats.forEach(function (f) { if (list.indexOf(f) < 0) list.push(f); });
    }
    if (!list.length) list = ["2D"];
    if (current && list.indexOf(current) < 0) list.push(current);
    var cur = current || (els.format.value && els.format.value !== "__" ? els.format.value : list[0]);
    if (list.indexOf(cur) < 0) cur = list[0];
    els.format.innerHTML = list.map(function (f) {
      return '<option value="' + esc(f) + '"' + (f === cur ? " selected" : "") + ">" + esc(f) + "</option>";
    }).join("");
  }

  function showErr(msg) {
    if (!els.err) return;
    els.err.textContent = msg;
    els.err.hidden = false;
  }
  function clearErr() { if (els.err) { els.err.hidden = true; els.err.textContent = ""; } }

  function openModal(opts) {
    if (!modal) return;
    opts = opts || {};
    lastFocus = document.activeElement;
    var entry = opts.entry ? norm(opts.entry) : null;
    var movie = opts.movie || (entry ? entry.movie : "");
    var customTitle = entry && !entry.movie ? entry.title : "";
    var date = opts.date || (entry ? entry.date : selectedDate()) || TODAY;
    var status = opts.status || (entry ? entry.status : "plan");

    if (form) form.hidden = false;
    if (done) done.hidden = true;
    clearErr();

    if (els.id) els.id.value = entry ? entry.id : "";
    if (els.date) els.date.value = date;
    if (els.time) els.time.value = entry ? (entry.time || "") : "";
    if (els.note) els.note.value = entry ? entry.note : "";
    setStatus(status);

    if (els.movie) {
      if (customTitle) {
        els.movie.value = "__custom";
        if (els.movieCustom) els.movieCustom.value = customTitle;
      } else if (movie && movieByCode[movie]) {
        els.movie.value = movie;
        if (els.movieCustom) els.movieCustom.value = "";
      } else {
        els.movie.value = MOVIES.length ? MOVIES[0].code : "__custom";
        if (els.movieCustom) els.movieCustom.value = "";
      }
      toggleMovieCustom();
    }

    var region = entry ? entry.region : "";
    var theaterCode = entry ? entry.theaterCode : "";
    var customTheater = entry && !entry.theaterCode ? entry.theaterName : "";
    if (els.region) els.region.value = region || "";
    populateTheaters(region, theaterCode, customTheater);
    setFormatOptions(els.movie ? els.movie.value : "", entry ? entry.format : "2D");

    var title = document.getElementById("calModalTitle");
    if (title) title.textContent = entry ? "일정 수정" : "캘린더에 담기";
    var sheet = modal.querySelector(".cal-sheet");
    if (sheet) sheet.scrollTop = 0;
    if (els.submit) els.submit.textContent = entry ? "수정 저장" : "캘린더에 저장";
    if (els.del) els.del.hidden = !entry;
    if (els.timeHint) els.timeHint.hidden = false;

    modal.hidden = false;
    document.body.classList.add("cal-lock");
    setTimeout(function () {
      var focusEl = entry ? els.date : (opts.movie ? els.date : els.movie);
      if (focusEl && focusEl.focus) focusEl.focus();
    }, 30);
  }

  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("cal-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function currentFormEntry() {
    var id = els.id ? els.id.value : "";
    var movie = "", title = "";
    if (els.movie && els.movie.value === "__custom") {
      title = (els.movieCustom ? els.movieCustom.value : "").trim();
    } else if (els.movie) {
      movie = els.movie.value;
      title = (movieByCode[movie] || {}).title || "";
    }
    var date = els.date ? els.date.value : "";
    var time = els.time ? els.time.value : "";
    var region = els.region ? els.region.value : "";
    var theaterCode = "", theaterName = "";
    if (els.theater && els.theater.value === "__custom") {
      theaterName = (els.theaterCustom ? els.theaterCustom.value : "").trim();
    } else if (els.theater && els.theater.value && theaterByCode[els.theater.value]) {
      theaterCode = els.theater.value;
      theaterName = theaterByCode[theaterCode].name;
      if (!region) region = theaterByCode[theaterCode].regionSlug;
    }
    return {
      id: id || uid(),
      movie: movie,
      title: title,
      date: date,
      time: time,
      region: region,
      theaterCode: theaterCode,
      theaterName: theaterName,
      format: els.format ? els.format.value : "2D",
      status: modalStatus,
      note: (els.note ? els.note.value : "").trim().slice(0, 60),
      runtime: movie && movieByCode[movie] && movieByCode[movie].runtimeMin ? movieByCode[movie].runtimeMin : 150
    };
  }

  function onSubmit(ev) {
    if (ev) ev.preventDefault();
    if (!modal || modal.hidden) return;
    var e = currentFormEntry();
    if (!e.title) {
      showErr(els.movie && els.movie.value === "__custom" ? "영화 제목을 적어 주세요." : "영화를 골라 주세요.");
      if (els.movieCustom && els.movie.value === "__custom") els.movieCustom.focus();
      return;
    }
    if (!parseDate(e.date)) {
      showErr("날짜를 골라 주세요.");
      if (els.date) els.date.focus();
      return;
    }
    if (e.status === "seen" && !e.time) {
      e.time = "";
    }
    if (e.status === "plan" && !e.time) {
      e.time = "19:30";
      if (els.time) els.time.value = "19:30";
    }
    clearErr();

    var list = loadCal();
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === e.id) { list[i] = e; found = true; break; }
    }
    if (!found) list.unshift(e);
    saveCal(list);
    lastSaved = norm(e);
    state.sel = e.date;
    var o = parseDate(e.date);
    state.view = { y: o.y, m: o.m };
    renderAll();
    showDone(e, found);
  }

  function showDone(e, isEdit) {
    if (!form || !done) return;
    form.hidden = true;
    done.hidden = false;
    if (els.doneTitle) els.doneTitle.textContent = isEdit ? "일정을 고쳤습니다." : "캘린더에 담았습니다.";
    if (els.doneSub) {
      var meta = [shortDate(e.date) + (e.time ? " " + e.time : " · 시간 미정")];
      if (e.theaterName) meta.push(e.theaterName);
      if (e.format) meta.push(e.format);
      els.doneSub.textContent = titleOf(e) + " · " + meta.filter(Boolean).join(" · ");
    }
    var saved = norm(e);
    if (els.doneGoogle) els.doneGoogle.href = gcalUrl(saved);
    if (els.doneICS) {
      els.doneICS.onclick = function () {
        saveICS("thisweek-theater-" + saved.date + ".ics", icsCalendar([saved], "[영화] " + titleOf(saved)));
        toast("캘린더 파일을 만들었습니다. 내려받은 파일을 열면 캘린더에 추가됩니다.");
      };
    }
  }

  function findEntry(id) {
    var list = allEntries();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function markDone(id) {
    var list = loadCal(), idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    list[idx].status = "seen";
    saveCal(list);
    var added = addDeckCard(norm(list[idx]));
    renderAll();
    toast(added ? "관람 완료로 바꿨습니다. 관람 카드 덱에도 담았어요." : "관람 완료로 바꿨습니다.", true);
  }

  function addDeckCard(e) {
    if (!e.movie || !e.theaterCode) return false;
    var deck = loadDeck();
    var dup = deck.some(function (c) {
      return c.movie === e.movie && String(c.date).slice(0, 10) === e.date && c.theater === e.theaterCode;
    });
    if (dup) return false;
    deck.unshift({ movie: e.movie, date: e.date, theater: e.theaterCode, format: e.format, note: e.note || "", user: "" });
    return writeJSON(DECK_KEY, deck.slice(0, 60));
  }

  function deleteEntry(id) {
    var list = loadCal();
    var entry = null;
    var next = list.filter(function (x) {
      if (x.id === id) { entry = x; return false; }
      return true;
    });
    if (!entry) return false;
    saveCal(next);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */
  if (modal) {
    modal.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t && t.getAttribute && t.getAttribute("data-cal-close") !== null) { closeModal(); return; }
    });
    modal.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { closeModal(); return; }
      if (ev.key === "Tab") {
        var f = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        var vis = [];
        for (var i = 0; i < f.length; i++) {
          if (f[i].offsetParent !== null || f[i] === document.activeElement) vis.push(f[i]);
        }
        if (!vis.length) return;
        var first = vis[0], last = vis[vis.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
  }
  if (form) form.addEventListener("submit", onSubmit);

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && modal && !modal.hidden) closeModal();
  });

  if (modal) {
    var statusBtns = modal.querySelectorAll("[data-cal-status]");
    for (var si = 0; si < statusBtns.length; si++) {
      statusBtns[si].addEventListener("click", function (ev) {
        setStatus(ev.currentTarget.getAttribute("data-cal-status"));
      });
    }
  }

  if (els.movie) {
    els.movie.addEventListener("change", function () {
      toggleMovieCustom();
      var code = els.movie.value;
      if (code !== "__custom") setFormatOptions(code, "");
      if (code === "__custom" && els.movieCustom) els.movieCustom.focus();
    });
  }
  if (els.region) {
    els.region.addEventListener("change", function () {
      populateTheaters(els.region.value, "", "");
    });
  }
  if (els.theater) {
    els.theater.addEventListener("change", function () {
      toggleTheaterCustom();
      if (els.theater.value === "__custom" && els.theaterCustom) els.theaterCustom.focus();
      if (els.theater.value && theaterByCode[els.theater.value] && els.region && !els.region.value) {
        els.region.value = theaterByCode[els.theater.value].regionSlug;
      }
    });
  }

  document.addEventListener("click", function (ev) {
    var node = ev.target;
    while (node && node !== document) {
      if (node.getAttribute) {
        if (node.getAttribute("data-cal-movie") !== null) {
          ev.preventDefault();
          openModal({ movie: node.getAttribute("data-cal-movie") || "" });
          return;
        }
        if (node.getAttribute("data-cal-open") !== null) {
          ev.preventDefault();
          openModal({});
          return;
        }
        if (node.getAttribute("data-cal-date") !== null) {
          var d = node.getAttribute("data-cal-date");
          if (parseDate(d)) {
            state.sel = d;
            renderMonth();
            renderDay();
            var side = document.querySelector(".cal-side");
            if (side && window.matchMedia && window.matchMedia("(max-width: 900px)").matches && side.scrollIntoView) {
              side.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }
          return;
        }
        if (node.getAttribute("data-cal-goto") !== null) {
          var g = node.getAttribute("data-cal-goto");
          if (parseDate(g)) {
            state.sel = g;
            var go = parseDate(g);
            state.view = { y: go.y, m: go.m };
            renderAll();
            var board = document.querySelector(".cal-board") || document.querySelector("[data-calendar]");
            if (board && board.scrollIntoView) board.scrollIntoView({ behavior: "smooth", block: "start" });
          }
          return;
        }
        if (node.getAttribute("data-cal-add") !== null) {
          openModal({ date: selectedDate(), status: node.getAttribute("data-cal-add") || "plan" });
          return;
        }
        if (node.getAttribute("data-cal-act") !== null) {
          var act = node.getAttribute("data-cal-act");
          var id = node.getAttribute("data-id");
          if (act === "ics") {
            var e1 = findEntry(id);
            if (e1) {
              saveICS("thisweek-theater-" + e1.date + ".ics", icsCalendar([e1], "[영화] " + titleOf(e1)));
              toast("캘린더 파일을 만들었습니다. 내려받은 파일을 열면 캘린더에 추가됩니다.");
            }
          } else if (act === "done") {
            markDone(id);
          } else if (act === "edit") {
            var e2 = findEntry(id);
            if (e2) openModal({ entry: e2 });
          } else if (act === "del") {
            var e3 = findEntry(id);
            if (e3 && window.confirm("‘" + titleOf(e3) + "’ 일정을 삭제할까요?")) {
              if (deleteEntry(id)) { renderAll(); toast("일정을 삭제했습니다."); }
            }
          }
          return;
        }
      }
      node = node.parentNode;
    }
  });

  if (els.del) {
    els.del.addEventListener("click", function () {
      var id = els.id ? els.id.value : "";
      if (!id) return;
      var e = findEntry(id);
      if (e && window.confirm("‘" + titleOf(e) + "’ 일정을 삭제할까요?")) {
        if (deleteEntry(id)) { closeModal(); renderAll(); toast("일정을 삭제했습니다."); }
      }
    });
  }

  var prevBtn = document.querySelector("[data-cal-prev]");
  var nextBtn = document.querySelector("[data-cal-next]");
  var todayBtn = document.querySelector("[data-cal-today]");
  function shiftMonth(n) {
    var m = state.view.m + n, y = state.view.y;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    state.view = { y: y, m: m };
    /* 달을 넘기면 그 달로 선택 날짜도 함께 옮긴다 — 아래 상세가 지난달 날짜로 남지 않게 */
    var o = parseDate(TODAY);
    state.sel = (o && o.y === y && o.m === m) ? TODAY : (y + "-" + pad2(m) + "-01");
    renderMonth();
    renderDay();
  }
  if (prevBtn) prevBtn.addEventListener("click", function () { shiftMonth(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { shiftMonth(1); });
  if (todayBtn) todayBtn.addEventListener("click", function () {
    var o = parseDate(TODAY);
    state.view = { y: o.y, m: o.m };
    state.sel = TODAY;
    renderAll();
  });

  var exportAll = document.getElementById("calExportAll");
  if (exportAll) {
    exportAll.addEventListener("click", function () {
      var list = allEntries().sort(byDateTime);
      if (!list.length) { toast("내보낼 일정이 아직 없습니다. 영화를 먼저 담아 보세요.", true); return; }
      saveICS("thisweek-theater-calendar.ics", icsCalendar(list, "이번주극장 내 영화 일정"));
      toast("내 일정 " + list.length + "개를 캘린더 파일로 만들었습니다.");
    });
  }

  renderAll();
})();
