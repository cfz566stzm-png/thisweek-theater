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
  function typeOf(e) { return e.source === "card" ? "card" : (e.status === "plan" ? "plan" : "seen"); }
  function passesFilter(e) { return !!state.filters[typeOf(e)]; }
  function entriesByDate() {
    var map = {};
    allEntries().filter(passesFilter).forEach(function (e) {
      (map[e.date] = map[e.date] || []).push(e);
    });
    Object.keys(map).forEach(function (k) { map[k].sort(byTime); });
    return map;
  }

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  var start = parseDate(TODAY) || { y: 2026, m: 12, d: 18 };
  var state = { sel: TODAY, view: { y: start.y, m: start.m }, viewMode: "month", filters: { plan: true, seen: true, card: true }, tlSel: null };
  var VIEW_KEY = "ibk_cal_view_v1";
  var FILTER_KEY = "ibk_cal_filters_v1";
  var HOURS = DATA.hours || { start: 8, end: 24, slot: 15 };
  var H_START = HOURS.start || 8, H_END = HOURS.end || 24, SLOT = HOURS.slot || 15;
  try {
    var sv = localStorage.getItem(VIEW_KEY);
    if (sv === "month" || sv === "week" || sv === "list") state.viewMode = sv;
    var sf = JSON.parse(localStorage.getItem(FILTER_KEY) || "null");
    if (sf && typeof sf === "object") state.filters = { plan: sf.plan !== false, seen: sf.seen !== false, card: sf.card !== false };
  } catch (e2) {}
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
    /* 필터 칩 숫자: 관람 카드는 카드 출처를 따로 센다 */
    var fp = 0, fs = 0, fc = 0;
    list.forEach(function (e) { var t = typeOf(e); if (t === "plan") fp++; else if (t === "card") fc++; else fs++; });
    var e1 = document.getElementById("calFilterPlan"), e2 = document.getElementById("calFilterSeen"), e3 = document.getElementById("calFilterCard");
    if (e1) e1.textContent = String(fp);
    if (e2) e2.textContent = String(fs);
    if (e3) e3.textContent = String(fc);
  }

  function renderMonth() {
    var grid = document.getElementById("calGrid");
    if (!grid) return;
    var y = state.view.y, m = state.view.m;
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
      var bandsHere = (DATA.bands || []).filter(function (b) { return b.start <= date && date <= b.end; });
      if (bandsHere.length) {
        cell += '<span class="cal-cell-bands">';
        bandsHere.forEach(function (b) {
          var bcls = "cal-band t-" + (b.tone || "accent") + (b.start === date ? " is-start" : "") + (b.end === date ? " is-end" : "");
          cell += '<span class="' + bcls + '" title="' + esc(b.label) + '"></span>';
        });
        cell += "</span>";
      }
      if (evs.length) {
        cell += '<span class="cal-evs">';
        for (var k = 0; k < Math.min(3, evs.length); k++) {
          var e = evs[k];
          cell += '<span class="cal-ev cal-ev-' + e.status + (e.source === "card" ? " cal-ev-card" : "") + '" title="' + esc((e.time ? e.time + " " : "") + e.title) + '">' +
            '<span class="cal-dot" aria-hidden="true"></span>' +
            '<span class="cal-ev-t">' + esc(e.title) + "</span></span>";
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
      list.innerHTML = '<div class="cal-empty">일정이 없습니다.</div>';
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
      box.innerHTML = '<div class="cal-empty">담아 둔 볼 영화가 없습니다. ' +
        '<button class="link-arrow" type="button" data-cal-open>＋ 영화 담기 →</button></div>';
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
        '</div><div class="cal-week-grid">' + cells + "</div>";
    });
  }

  /* 일정이 없으면 .ics 내보내기 버튼을 잠근다 */
  function updateExportButtons() {
    var n = allEntries().length;
    var btns = document.querySelectorAll("#calExportAll");
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = n === 0;
      btns[i].setAttribute("aria-disabled", n === 0 ? "true" : "false");
      btns[i].title = n === 0 ? "담은 일정이 없습니다" : "";
    }
    var hints = document.querySelectorAll("#calExportHint, .cal-export-hint");
    for (var k = 0; k < hints.length; k++) {
      hints[k].textContent = n === 0 ? "일정을 담으면 .ics로 내보낼 수 있습니다." : "일정은 이 브라우저에만 저장됩니다.";
    }
  }


  /* ------------------------------------------------------------------ */
  /* 월 보기 보조 — 미니 달력 · 필터 · 종일 띠                            */
  /* ------------------------------------------------------------------ */
  function renderMini() {
    var grid = document.getElementById("calMiniGrid");
    if (!grid) return;
    var y = state.view.y, m = state.view.m;
    var title = document.getElementById("calMiniTitle");
    if (title) title.textContent = monthTitle(y, m);
    var map = entriesByDate();
    var firstDow = new Date(y, m - 1, 1).getDay();
    var days = new Date(y, m, 0).getDate();
    var html = "";
    for (var i = 0; i < firstDow; i++) html += '<span class="cm-cell is-empty" aria-hidden="true"></span>';
    for (var d = 1; d <= days; d++) {
      var date = ymd({ y: y, m: m, d: d });
      var evs = map[date] || [];
      var cls = "cm-cell";
      if (date === TODAY) cls += " is-today";
      if (date === selectedDate()) cls += " is-selected";
      var w = dow(date);
      if (w === 0) cls += " is-sun";
      if (w === 6) cls += " is-sat";
      html += '<button class="' + cls + '" type="button" data-mini-date="' + date + '" aria-label="' + esc(dayTitle(date)) + ' 일정 ' + evs.length + '개">' +
        '<span>' + d + "</span>" + (evs.length ? '<i class="cm-dot"></i>' : "") + "</button>";
    }
    grid.innerHTML = html;
  }

  function renderBands() {
    var box = document.getElementById("calBands");
    if (!box) return;
    var bands = DATA.bands || [];
    if (!bands.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = bands.map(function (b) {
      var s = parseDate(b.start), e = parseDate(b.end);
      var range = (s ? shortDate(b.start) : "") + (e && b.end !== b.start ? "–" + shortDate(b.end) : "");
      return '<span class="cal-band-chip t-' + esc(b.tone || "accent") + '"><i></i><span>' + esc(range) + "</span><span>" + esc(b.label) + "</span></span>";
    }).join("");
  }

  function renderFilterUi() {
    var btns = document.querySelectorAll("[data-cal-filter]");
    for (var i = 0; i < btns.length; i++) {
      var k = btns[i].getAttribute("data-cal-filter");
      var on = !!state.filters[k];
      btns[i].classList.toggle("is-on", on);
      btns[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  /* ------------------------------------------------------------------ */
  /* 주 보기 — 시간축 타임라인 · 현재 시각 선 · 겹친 일정 · 드래그 이동      */
  /* ------------------------------------------------------------------ */
  function pad2n(n) { return (n < 10 ? "0" : "") + n; }
  function nowStr() {
    var n = new Date();
    return n.getFullYear() + "-" + pad2n(n.getMonth() + 1) + "-" + pad2n(n.getDate());
  }
  function weekDatesOf(dateStr) {
    var d = parseDate(dateStr) ? dateStr : TODAY;
    var off = (dow(d) + 6) % 7;   /* 월요일 시작 (데이터 주간 12.14–12.20과 같다) */
    var start = addDays(d, -off);
    var arr = [];
    for (var i = 0; i < 7; i++) arr.push(addDays(start, i));
    return arr;
  }
  function minToTime(mins) { return pad2n(Math.floor(mins / 60)) + ":" + pad2n(mins % 60); }
  function timeToMin(t) {
    var tm = /^(\d{1,2}):(\d{2})$/.exec(timeLabel(t) || "");
    return tm ? (+tm[1]) * 60 + (+tm[2]) : null;
  }
  function layoutTimed(evs) {
    var lo = H_START * 60, hi = H_END * 60;
    var items = evs.map(function (e) {
      var st = timeToMin(e.time);
      if (st == null) st = 19 * 60 + 30;
      st = Math.max(lo, Math.min(hi - 15, st));
      var en = Math.min(hi, st + Math.max(30, runtimeOf(e)));
      if (en <= st) en = Math.min(hi, st + 30);
      return { e: e, start: st, end: en, col: 0, cols: 1 };
    }).sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    var i = 0;
    while (i < items.length) {
      var j = i, clusterEnd = items[i].end;
      while (j + 1 < items.length && items[j + 1].start < clusterEnd) { j++; clusterEnd = Math.max(clusterEnd, items[j].end); }
      var cluster = items.slice(i, j + 1);
      var colEnds = [];
      cluster.forEach(function (it) {
        var placed = false;
        for (var c = 0; c < colEnds.length; c++) {
          if (it.start >= colEnds[c]) { it.col = c; colEnds[c] = it.end; placed = true; break; }
        }
        if (!placed) { it.col = colEnds.length; colEnds.push(it.end); }
      });
      var n = colEnds.length;
      cluster.forEach(function (it) { it.cols = n; });
      i = j + 1;
    }
    return items;
  }
  function tlBlock(e, untimed, it, total) {
    var tp = typeOf(e);
    var style = "";
    if (!untimed && it) {
      var top = ((it.start - H_START * 60) / total) * 100;
      var hh = ((it.end - it.start) / total) * 100;
      var wp = 100 / it.cols;
      style = ' style="top:' + top.toFixed(3) + "%;height:" + hh.toFixed(3) + "%;left:calc(" + (it.col * wp).toFixed(2) + "% + 2px);width:calc(" + wp.toFixed(2) + '% - 4px)"';
    }
    var drag = e.source !== "card";
    return '<div class="tl-ev tl-ev-' + tp + (state.tlSel === e.id ? " is-sel" : "") + (untimed ? " is-untimed" : "") + (it && it.cols > 1 ? " is-overlap" : "") + '"' +
      ' data-tl-id="' + esc(e.id) + '"' + style + (drag ? ' data-tl-drag="1"' : "") +
      ' tabindex="0" role="button" aria-label="' + esc(titleOf(e) + " " + (e.time || "시간 미정") + (e.theaterName ? " " + e.theaterName : "")) + '">' +
      "<b>" + esc(e.time || "시간 미정") + "</b><span>" + esc(titleOf(e)) + "</span>" +
      (e.theaterName ? "<i>" + esc(e.theaterName) + (e.format ? " · " + esc(e.format) : "") + "</i>" : "") + "</div>";
  }
  function nowLineHtml(date) {
    if (date !== nowStr()) return "";
    var now = new Date();
    var mins = now.getHours() * 60 + now.getMinutes();
    if (mins < H_START * 60 || mins > H_END * 60) return "";
    var pct = ((mins - H_START * 60) / ((H_END - H_START) * 60) * 100).toFixed(3);
    return '<div class="tl-now" style="top:' + pct + '%" aria-label="현재 시각 ' + minToTime(mins) + '"><span>' + minToTime(mins) + "</span></div>";
  }
  function renderWeek() {
    var box = document.getElementById("calWeek");
    if (!box) return;
    var days = weekDatesOf(selectedDate());
    var sel = selectedDate();
    var narrow = window.matchMedia && window.matchMedia("(max-width: 700px)").matches;
    var map = entriesByDate();
    var total = (H_END - H_START) * 60;
    var dayHead = function (d) {
      var o = parseDate(d);
      return '<button type="button" class="tl-dayhead' + (d === TODAY ? " is-today" : "") + (d === sel ? " is-sel" : "") +
        '" data-tl-date="' + d + '"><span>' + DAY_KO[dow(d)] + "</span><b>" + o.d + "</b></button>";
    };
    var head = narrow
      ? '<div class="tl-head is-m">' + days.map(dayHead).join("") + "</div>"
      : '<div class="tl-head"><div class="tl-corner">' + shortDate(days[0]) + "–" + shortDate(days[6]) + "</div>" + days.map(dayHead).join("") + "</div>";
    var shown = narrow ? [sel] : days;
    var adCols = shown.map(function (d) {
      var evs = (map[d] || []).filter(function (e) { return !timeLabel(e.time); });
      return '<div class="tl-ad-col" data-tl-col="' + d + '">' + evs.map(function (e) { return tlBlock(e, true, null, total); }).join("") + "</div>";
    }).join("");
    var allday = narrow
      ? '<div class="tl-allday is-m">' + adCols + "</div>"
      : '<div class="tl-allday"><div class="tl-axis-k">시간 미정</div>' + adCols + "</div>";
    var hours = [];
    for (var h = H_START; h <= H_END; h++) hours.push(h);
    var axis = '<div class="tl-axis">' + hours.map(function (h) {
      return '<span style="top:' + (((h - H_START) * 60 / total) * 100).toFixed(3) + '%">' + pad2n(h) + ":00</span>";
    }).join("") + "</div>";
    var cols = shown.map(function (d) {
      var evs = (map[d] || []).filter(function (e) { return !!timeLabel(e.time); });
      var placed = layoutTimed(evs);
      var inner = placed.map(function (it) { return tlBlock(it.e, false, it, total); }).join("");
      return '<div class="tl-col' + (d === TODAY ? " is-today" : "") + '" data-tl-col="' + d + '">' + inner + nowLineHtml(d) + "</div>";
    }).join("");
    box.innerHTML = '<div class="tl-scroll">' + head + allday +
      '<div class="tl-main' + (narrow ? " is-m" : "") + '">' + axis + '<div class="tl-cols' + (narrow ? " is-m" : "") + '">' + cols + "</div></div></div>";
    renderMoveBar();
  }

  function renderMoveBar() {
    var bar = document.getElementById("tlMoveBar");
    if (!bar) return;
    var e = state.tlSel ? findEntry(state.tlSel) : null;
    if (!e) { bar.hidden = true; bar.innerHTML = ""; return; }
    var editable = e.source !== "card";
    bar.hidden = false;
    bar.innerHTML = '<span class="tl-move-title"><b>' + esc(titleOf(e)) + "</b> " + esc(shortDate(e.date)) + " " + esc(e.time || "시간 미정") + "</span>" +
      (editable
        ? '<span class="tl-move-btns">' +
            '<button type="button" data-tl-move="-1d">← 하루</button>' +
            '<button type="button" data-tl-move="-30">−30분</button>' +
            '<button type="button" data-tl-move="30">+30분</button>' +
            '<button type="button" data-tl-move="1d">하루 →</button>' +
            '<button type="button" data-tl-edit>수정</button>' +
          "</span>"
        : '<span class="tl-move-note">관람 카드 일정은 카드 페이지에서 고칩니다.</span>') +
      '<button type="button" class="tl-move-x" data-tl-unsel aria-label="선택 해제">✕</button>';
  }

  /* 일정 옮기기 — 날짜·시간을 바꿔 저장한다 */
  function applyMove(id, date, time) {
    var list = loadCal();
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    if (idx < 0) return false;
    if (list[idx].date === date && (list[idx].time || "") === (time || "")) return false;
    list[idx].date = date;
    list[idx].time = time || "";
    saveCal(list);
    state.sel = date;
    var o = parseDate(date);
    if (o) state.view = { y: o.y, m: o.m };
    renderAll();
    toast("일정을 옮겼습니다 · " + shortDate(date) + " " + (time || "시간 미정"));
    return true;
  }
  function moveSelected(code) {
    var e = state.tlSel ? findEntry(state.tlSel) : null;
    if (!e || e.source === "card") return;
    if (code === "-1d" || code === "1d") {
      applyMove(e.id, addDays(e.date, code === "-1d" ? -1 : 1), e.time || "");
    } else {
      var st = timeToMin(e.time);
      if (st == null) st = 19 * 60 + 30;
      var next = st + (parseInt(code, 10) || 0);
      next = Math.max(H_START * 60, Math.min(H_END * 60 - SLOT, next));
      applyMove(e.id, e.date, minToTime(next));
    }
  }

  /* ------------------------------------------------------------------ */
  /* 목록 보기 — 다가오는 일정 · 지난 기록                                 */
  /* ------------------------------------------------------------------ */
  function listGroup(entries) {
    var html = "";
    var cur = "";
    entries.forEach(function (e) {
      if (e.date !== cur) {
        cur = e.date;
        html += '<div class="cl-date"><b>' + esc(dayTitle(e.date)) + "</b>" +
          (e.date === TODAY ? '<span class="cl-today">오늘</span>' : "") + "</div>";
      }
      html += itemHTML(e);
    });
    return html;
  }
  function renderList() {
    var box = document.getElementById("calList");
    if (!box) return;
    var list = allEntries().filter(passesFilter);
    var up = list.filter(function (e) { return e.date >= TODAY; }).sort(byDateTime);
    var past = list.filter(function (e) { return e.date < TODAY; }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return byTime(a, b);
    });
    var html = "";
    html += '<section class="cl-sec"><h3>다가오는 일정 <span>' + up.length + "</span></h3>" +
      (up.length ? '<div class="cl-list">' + listGroup(up) + "</div>" : '<div class="cal-empty">다가오는 일정이 없습니다.</div>') + "</section>";
    html += '<section class="cl-sec"><h3>지난 기록 <span>' + past.length + "</span></h3>" +
      (past.length ? '<div class="cl-list">' + listGroup(past) + "</div>" : '<div class="cal-empty">지난 기록이 없습니다.</div>') + "</section>";
    box.innerHTML = html;
  }

  function updateViewChrome() {
    var appEl = document.querySelector("[data-calendar]");
    if (appEl) appEl.setAttribute("data-view", state.viewMode);
    var panes = document.querySelectorAll("[data-cal-view-pane]");
    for (var i = 0; i < panes.length; i++) panes[i].hidden = panes[i].getAttribute("data-cal-view-pane") !== state.viewMode;
    var tabs = document.querySelectorAll("[data-cal-view]");
    for (var t = 0; t < tabs.length; t++) {
      var on = tabs[t].getAttribute("data-cal-view") === state.viewMode;
      tabs[t].classList.toggle("is-on", on);
      tabs[t].setAttribute("aria-selected", on ? "true" : "false");
    }
    var title = document.getElementById("calMonthTitle");
    if (title) {
      if (state.viewMode === "week") {
        var wd = weekDatesOf(selectedDate());
        title.textContent = shortDate(wd[0]) + " – " + shortDate(wd[6]);
      } else if (state.viewMode === "list") {
        title.textContent = "전체 일정";
      } else {
        title.textContent = monthTitle(state.view.y, state.view.m);
      }
    }
    var legend = document.querySelector(".cal-legend");
    if (legend) legend.hidden = state.viewMode === "list";
  }

  function renderAll() {
    updateViewChrome();
    renderStats();
    renderFilterUi();
    renderMini();
    renderBands();
    renderMonth();
    renderWeek();
    renderList();
    renderDay();
    renderUpcoming();
    renderWeekStrip();
    updateExportButtons();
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
      movieFull: document.getElementById("calMovieFull"),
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
    if (els.timeHint) els.timeHint.textContent = "비워 두면 ‘시간 미정’으로 저장됩니다.";
  }

  /* 선택한 영화의 전체 정보 — <select>가 좁아 잘려도 아래 줄에서 온전히 보인다 */
  function updateMovieFull() {
    if (!els.movieFull) return;
    if (!els.movie || els.movie.value === "__custom") {
      els.movieFull.textContent = "직접 입력한 영화 제목으로 저장합니다.";
      return;
    }
    var mv = movieByCode[els.movie.value];
    if (!mv) { els.movieFull.textContent = ""; return; }
    var bits = [mv.title + (mv.year ? " (" + mv.year + ")" : "")];
    if (mv.genre) bits.push(mv.genre);
    if (mv.runtimeText) bits.push(mv.runtimeText);
    if (mv.ratingText) bits.push(mv.ratingText);
    if (mv.formats && mv.formats.length) bits.push(mv.formats.join(" · "));
    els.movieFull.textContent = bits.join(" · ");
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
      updateMovieFull();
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
    /* 2026-12-18j — 시간을 비우면 19:30을 강제로 넣지 않고 ‘시간 미정’(빈 값)으로 저장한다 */
    if (!e.time) {
      e.time = "";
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
    toast(added ? "관람 완료. 관람 카드 덱에도 담았습니다." : "관람 완료로 바꿨습니다.", true);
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
      updateMovieFull();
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
        if (node.getAttribute("data-cal-view") !== null) {
          ev.preventDefault();
          state.viewMode = node.getAttribute("data-cal-view") || "month";
          try { localStorage.setItem(VIEW_KEY, state.viewMode); } catch (e3) {}
          renderAll();
          return;
        }
        if (node.getAttribute("data-mini-date") !== null) {
          ev.preventDefault();
          var md = node.getAttribute("data-mini-date");
          if (parseDate(md)) {
            state.sel = md;
            var mo = parseDate(md);
            if (state.viewMode === "month") state.view = { y: mo.y, m: mo.m };
            renderAll();
          }
          return;
        }
        if (node.getAttribute("data-mini-prev") !== null || node.getAttribute("data-mini-next") !== null) {
          ev.preventDefault();
          var stepM = node.getAttribute("data-mini-prev") !== null ? -1 : 1;
          var mm = state.view.m + stepM, yy = state.view.y;
          if (mm < 1) { mm = 12; yy--; } else if (mm > 12) { mm = 1; yy++; }
          state.view = { y: yy, m: mm };
          if (state.viewMode === "month") {
            var t0 = parseDate(TODAY);
            state.sel = (t0 && t0.y === yy && t0.m === mm) ? TODAY : (yy + "-" + pad2(mm) + "-01");
          }
          renderAll();
          return;
        }
        if (node.getAttribute("data-cal-filter") !== null) {
          ev.preventDefault();
          var fk = node.getAttribute("data-cal-filter");
          state.filters[fk] = !state.filters[fk];
          try { localStorage.setItem(FILTER_KEY, JSON.stringify(state.filters)); } catch (e4) {}
          renderAll();
          return;
        }
        if (node.getAttribute("data-tl-date") !== null) {
          ev.preventDefault();
          var td = node.getAttribute("data-tl-date");
          if (parseDate(td)) { state.sel = td; renderAll(); }
          return;
        }
        if (node.getAttribute("data-tl-move") !== null) {
          ev.preventDefault();
          moveSelected(node.getAttribute("data-tl-move"));
          return;
        }
        if (node.getAttribute("data-tl-edit") !== null) {
          ev.preventDefault();
          var te = state.tlSel ? findEntry(state.tlSel) : null;
          if (te) openModal({ entry: te });
          return;
        }
        if (node.getAttribute("data-tl-unsel") !== null) {
          ev.preventDefault();
          state.tlSel = null;
          renderWeek();
          return;
        }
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
            renderMini();   /* 2026-12-18l — 미니 달력의 선택 표시도 함께 동기화 */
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
    renderAll();
  }
  function stepPeriod(n) {
    if (state.viewMode === "week") {
      var next = addDays(selectedDate(), 7 * n);
      state.sel = next;
      var o = parseDate(next);
      if (o) state.view = { y: o.y, m: o.m };
      renderAll();
      return;
    }
    if (state.viewMode === "list") return;
    shiftMonth(n);
  }
  if (prevBtn) prevBtn.addEventListener("click", function () { stepPeriod(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { stepPeriod(1); });
  if (todayBtn) todayBtn.addEventListener("click", function () {
    var o = parseDate(TODAY);
    state.view = { y: o.y, m: o.m };
    state.sel = TODAY;
    state.tlSel = null;
    renderAll();
  });

  /* ---------- 주 보기: 일정 블록 드래그(마우스·터치)로 날짜·시간 옮기기 ---------- */
  var calWeekEl = document.getElementById("calWeek");
  var dragState = null;
  function dragCleanup() {
    if (dragState && dragState.blk) {
      dragState.blk.style.transform = "";
      dragState.blk.classList.remove("is-dragging");
    }
    dragState = null;
  }
  function tlDown(ev) {
    var blk = ev.target.closest ? ev.target.closest(".tl-ev") : null;
    if (!blk) return;
    var id = blk.getAttribute("data-tl-id");
    var e = findEntry(id);
    if (!e) return;
    if (blk.getAttribute("data-tl-drag") !== "1") {
      /* 관람 카드 일정: 끌지 않고 선택만 */
      state.tlSel = (state.tlSel === id) ? null : id;
      renderWeek();
      return;
    }
    if (ev.button !== undefined && ev.button !== 0) return;
    var days = weekDatesOf(selectedDate());
    var origIdx = days.indexOf(e.date);
    var st = timeToMin(e.time);
    var untimed = st == null;
    if (untimed) st = 19 * 60;   /* 시간 미정 블록을 끌면 19:30으로 안착 */
    dragState = {
      id: id, blk: blk, pointerId: ev.pointerId, e: e,
      x0: ev.clientX, y0: ev.clientY, moved: false, untimed: untimed,
      startMin: st, origIdx: origIdx < 0 ? 0 : origIdx,
      targetDate: e.date, targetMin: null
    };
    try { blk.setPointerCapture(ev.pointerId); } catch (err) {}
  }
  function tlMove(ev) {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    var dx = ev.clientX - dragState.x0, dy = ev.clientY - dragState.y0;
    if (!dragState.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 8) return;
      dragState.moved = true;
      dragState.blk.classList.add("is-dragging");
    }
    ev.preventDefault();
    var colsEl = calWeekEl.querySelector(".tl-cols");
    if (!colsEl) return;
    var cols = colsEl.querySelectorAll(".tl-col");
    if (!cols.length) return;
    var r0 = cols[0].getBoundingClientRect();
    var colW = r0.width || 1;
    var idx = Math.max(0, Math.min(cols.length - 1, Math.floor((ev.clientX - r0.left) / colW)));
    var colR = cols[idx].getBoundingClientRect();
    var total = (H_END - H_START) * 60;
    var mins = H_START * 60 + ((ev.clientY - colR.top) / (colR.height || 1)) * total;
    mins = Math.round(mins / SLOT) * SLOT;
    mins = Math.max(H_START * 60, Math.min(H_END * 60 - SLOT, mins));
    dragState.targetDate = cols[idx].getAttribute("data-tl-col");
    dragState.targetMin = mins;
    var dy2 = ((mins - dragState.startMin) / total) * colR.height;
    var dx2 = (idx - dragState.origIdx) * colW;
    dragState.blk.style.transform = "translate(" + dx2 + "px," + dy2 + "px)";
    dragState.blk.setAttribute("data-drag-tip", shortDate(dragState.targetDate) + " " + minToTime(mins));
  }
  function tlUp(ev) {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    var d = dragState;
    if (d.moved && d.targetMin != null) {
      dragState = null;
      applyMove(d.id, d.targetDate, minToTime(d.targetMin));
    } else {
      state.tlSel = (state.tlSel === d.id) ? null : d.id;
      dragCleanup();
      renderWeek();
    }
  }
  var mqWeek = window.matchMedia ? window.matchMedia("(max-width: 700px)") : null;
  if (mqWeek) {
    var onMq = function () { if (state.viewMode === "week") renderWeek(); };
    if (mqWeek.addEventListener) mqWeek.addEventListener("change", onMq);
    else if (mqWeek.addListener) mqWeek.addListener(onMq);
  }
  if (calWeekEl) {
    calWeekEl.addEventListener("pointerdown", tlDown);
    calWeekEl.addEventListener("pointermove", tlMove);
    calWeekEl.addEventListener("pointerup", tlUp);
    calWeekEl.addEventListener("pointercancel", dragCleanup);
  }

  var exportAll = document.getElementById("calExportAll");
  if (exportAll) {
    exportAll.addEventListener("click", function () {
      var list = allEntries().sort(byDateTime);
      if (!list.length) { toast("내보낼 일정이 없습니다.", true); return; }
      saveICS("thisweek-theater-calendar.ics", icsCalendar(list, "이번주극장 내 영화 일정"));
      toast("일정 " + list.length + "개를 캘린더 파일로 만들었습니다.");
    });
  }

  renderAll();
})();
