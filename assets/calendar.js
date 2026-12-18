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
    var m = movieByCode[e.movie];
    if (m && m.runtimeMin) return +m.runtimeMin;
    if (e.runtime) return +e.runtime;
    return 120;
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
        runtime: (movieByCode[c.movie] || {}).runtimeMin || 120,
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
    lines.push("러닝타임: " + runtimeOf(e) + "분");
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
  function saveFile(filename, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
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
  function saveICS(filename, text) { saveFile(filename, text, "text/calendar;charset=utf-8"); }

  /* ------------------------------------------------------------------ */
  /* Google 로그인 회원 전용 잠금                                        */
  /* 비회원(ibk_auth_mode !== "member")에게는 위젯 · 다이나믹 아일랜드 모달과 */
  /* .ics · 캘린더 내보내기를 열어 주지 않고 잠금 안내 시트만 띄운다.      */
  /* ------------------------------------------------------------------ */
  function isMember() {
    if (window.IBKAuth && typeof window.IBKAuth.isMember === "function") return window.IBKAuth.isMember();
    try { return localStorage.getItem("ibk_auth_mode") === "member"; } catch (e) { return false; }
  }
  function openAuthLock(source) {
    if (window.IBKAuth && typeof window.IBKAuth.openLockSheet === "function") { window.IBKAuth.openLockSheet(source || ""); return; }
    var lm = document.getElementById("calLockModal");
    if (lm) { lm.hidden = false; document.body.classList.add("cal-lock"); }
  }
  function requireMember(source) {
    if (isMember()) return true;
    openAuthLock(source || "");
    return false;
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
    toastEl.innerHTML = esc(msg) + (withLink ? ' <a href="' + ROOT + 'calendar/">내 캘린더 열기</a>' : "");
    toastEl.hidden = false;
    toastEl.classList.add("is-on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-on");
      setTimeout(function () { toastEl.hidden = true; }, 220);
    }, 3800);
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
    var cnt = countdownHTML(e);
    if (cnt) h += '<p class="cal-item-live">' + cnt + "</p>";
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
      if (!evs.length) sub.textContent = "아직 담긴 일정이 없어요.";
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
        '<span class="cal-up-side"><span class="cal-up-dday">' + dday(e.date) + "</span>" + countdownHTML(e) + "</span></button>";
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
    updateLiveStrip();
    renderDynBar();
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
    var list = THEATERS.filter(function (t) { return !region || t.regionSlug === region; });
    var html = '<option value="">극장 선택 안 함</option>';
    list.forEach(function (t) {
      html += '<option value="' + esc(t.code) + '">' + esc(t.name) + " · " + esc(t.district) + "</option>";
    });
    html += '<option value="__custom">＋ 직접 입력</option>';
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
    FORMATS.forEach(function (f) { if (list.indexOf(f) < 0) list.push(f); });
    var cur = current || (els.format.value && els.format.value !== "__" ? els.format.value : "2D");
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
    if (els.time) els.time.value = entry ? (entry.time || "") : (status === "seen" ? "" : "19:30");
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
      runtime: movie && movieByCode[movie] && movieByCode[movie].runtimeMin ? movieByCode[movie].runtimeMin : 120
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
    if (els.doneGoogle) {
      els.doneGoogle.href = gcalUrl(saved);
      els.doneGoogle.onclick = function (ev) {
        if (!requireMember("export")) { if (ev) ev.preventDefault(); return false; }
        return true;
      };
    }
    if (els.doneICS) {
      els.doneICS.onclick = function () {
        if (!requireMember("export")) return;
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
  /* 실시간 남은 시간 카운트다운 (1분마다 갱신)                          */
  /* ------------------------------------------------------------------ */
  function entryStartMs(e) {
    if (!e || !e.time) return NaN;
    var o = parseDate(e.date); if (!o) return NaN;
    var tm = /^(\d{1,2}):(\d{2})$/.exec(e.time); if (!tm) return NaN;
    return new Date(o.y, o.m - 1, o.d, +tm[1], +tm[2], 0, 0).getTime();
  }
  function fmtDur(ms) {
    var mins = Math.max(1, Math.ceil(ms / 60000));
    if (mins >= 1440) {
      var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60);
      return d + "일 " + h + "시간";
    }
    if (mins >= 60) {
      var hh = Math.floor(mins / 60), mm = mins % 60;
      return hh + "시간 " + mm + "분";
    }
    return mins + "분";
  }
  function countState(e, nowMs) {
    var s = entryStartMs(e);
    if (isNaN(s)) return null;
    var en = s + runtimeOf(e) * 60000;
    if (nowMs < s) return { state: "before", text: "시작까지 " + fmtDur(s - nowMs), start: s, end: en, pct: 0 };
    if (nowMs < en) {
      var pct = Math.max(0, Math.min(100, Math.round(((nowMs - s) / (en - s)) * 100)));
      return { state: "playing", text: "상영 중 · 종료까지 " + fmtDur(en - nowMs), start: s, end: en, pct: pct };
    }
    return { state: "done", text: "상영 종료", start: s, end: en, pct: 100 };
  }
  function countdownHTML(e) {
    if (!e || e.status !== "plan" || !e.time) return "";
    var c = countState(e, Date.now());
    if (!c) return "";
    return '<span class="cal-count cal-count-' + c.state + '" data-cal-count data-start="' + c.start +
      '" data-end="' + c.end + '" data-pct="' + c.pct + '">' + esc(c.text) + "</span>";
  }
  function refreshCountdowns(nowMs) {
    nowMs = nowMs || Date.now();
    var nodes = document.querySelectorAll("[data-cal-count]");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var s = +n.getAttribute("data-start"), en = +n.getAttribute("data-end");
      if (!(s > 0) || !(en > s)) continue;
      var state, text;
      if (nowMs < s) { state = "before"; text = "시작까지 " + fmtDur(s - nowMs); }
      else if (nowMs < en) {
        state = "playing";
        text = "상영 중 · 종료까지 " + fmtDur(en - nowMs);
        n.setAttribute("data-pct", String(Math.max(0, Math.min(100, Math.round(((nowMs - s) / (en - s)) * 100)))));
      } else { state = "done"; text = "상영 종료"; }
      if (n.textContent !== text) n.textContent = text;
      var cls = "cal-count cal-count-" + state;
      if (n.className !== cls) n.className = cls;
    }
    updateLiveStrip(nowMs);
  }
  function liveTarget(nowMs) {
    var list = allEntries().filter(function (e) { return e.status === "plan" && e.time; });
    var playing = null, next = null;
    list.forEach(function (e) {
      var c = countState(e, nowMs);
      if (!c) return;
      if (c.state === "playing") {
        if (!playing || c.end < playing.c.end) playing = { e: e, c: c };
      } else if (c.state === "before") {
        if (!next || c.start < next.c.start) next = { e: e, c: c };
      }
    });
    return playing || next;
  }
  function updateLiveStrip(nowMs) {
    var box = document.getElementById("calLive");
    if (!box) return;
    nowMs = nowMs || Date.now();
    var hit = liveTarget(nowMs);
    if (!hit) { box.hidden = true; box.innerHTML = ""; return; }
    var e = hit.e, c = hit.c;
    var meta = [];
    if (e.theaterName) meta.push(e.theaterName);
    if (e.format) meta.push(e.format);
    meta.push(e.time + " 시작");
    var bar = c.state === "playing"
      ? '<span class="cal-live-bar" aria-hidden="true"><span style="width:' + c.pct + '%"></span></span>'
      : "";
    box.innerHTML = '<div class="cal-live-card cal-live-' + c.state + '">' +
      '<span class="cal-live-dot" aria-hidden="true"></span>' +
      '<span class="cal-live-body">' +
      '<span class="cal-live-kicker">' + (c.state === "playing" ? "지금 상영 중" : "다음 영화") + "</span>" +
      '<b class="cal-live-title">' + esc(titleOf(e)) + "</b>" +
      '<span class="cal-live-meta">' + esc(meta.join(" · ")) + "</span>" +
      "</span>" +
      '<span class="cal-live-right">' +
      '<span class="cal-count cal-count-' + c.state + '" data-cal-count data-start="' + c.start +
      '" data-end="' + c.end + '" data-pct="' + c.pct + '">' + esc(c.text) + "</span>" + bar +
      "</span></div>";
    box.hidden = false;
  }
  var lastCountMin = -1;
  function tickCountdowns() {
    var now = Date.now(), min = Math.floor(now / 60000);
    if (min === lastCountMin) return;
    lastCountMin = min;
    refreshCountdowns(now);
  }
  setInterval(tickCountdowns, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) tickCountdowns(); });

  /* ------------------------------------------------------------------ */
  /* 위젯 · 다이나믹 아일랜드 모달                                       */
  /* ------------------------------------------------------------------ */
  var wModal = document.getElementById("calWidgetModal");
  var wLastFocus = null;

  function sampleEntry() {
    return {
      id: "sample-avengers-20250808",
      movie: "20250808",
      title: "어벤져스: 둠스데이",
      date: "2026-12-19",
      time: "11:35",
      region: "chungnam",
      theaterCode: "005064",
      theaterName: "CGV 천안터미널",
      format: "ScreenX",
      status: "plan",
      note: "",
      runtime: 149,
      source: "calendar"
    };
  }
  function planEntriesWithTime() {
    return allEntries().filter(function (e) {
      return e.status === "plan" && e.time && parseDate(e.date) && e.date >= TODAY;
    }).sort(byDateTime);
  }
  function renderEmailBadge() {
    var badge = document.getElementById("cwEmailBadge");
    if (!badge) return;
    if (isMember()) {
      badge.textContent = "Google 메일 읽기(OAuth) 백엔드 연결 준비 중이에요. 연결이 끝나면 예매 메일이 자동으로 다이나믹 아일랜드에 떠요.";
      badge.hidden = false;
    } else {
      badge.hidden = true;
      badge.textContent = "";
    }
  }
  function renderWidgetModal() {
    if (!wModal) return;
    var fromCal = planEntriesWithTime();
    var icsNote = document.getElementById("cwIcsNote");
    if (icsNote) {
      if (fromCal.length) icsNote.textContent = "내 캘린더의 볼 영화 " + fromCal.length + "개(러닝타임 반영)가 캘린더 파일에 들어갑니다.";
      else icsNote.textContent = "담긴 일정이 없으면 예시 일정(어벤져스: 둠스데이 · 149분)으로 캘린더 파일을 만들어요.";
    }
    renderEmailBadge();
  }
  function maybeAutoOpenWidget() {
    if (!wModal) return;
    var flag = "";
    try { flag = sessionStorage.getItem("ibk_open_widget") || ""; } catch (e) { flag = ""; }
    var query = "";
    try { query = new URLSearchParams(location.search).get("open") || ""; } catch (e) { query = ""; }
    if (flag || query === "widget") {
      try { sessionStorage.removeItem("ibk_open_widget"); } catch (e) {}
      setTimeout(function () { openWidgetModal(); }, 60);
    }
  }
  function openWidgetModal() {
    if (!wModal) return;
    // 비회원 · 미로그인: 위젯 모달 본문을 절대 열지 않고 잠금 안내 시트만 띄운다.
    if (!requireMember("widget")) return;
    wLastFocus = document.activeElement;
    renderWidgetModal();
    wModal.hidden = false;
    document.body.classList.add("cal-lock");
    var sheet = wModal.querySelector(".cal-sheet");
    if (sheet) sheet.scrollTop = 0;
    var titleEl = document.getElementById("calWidgetTitle");
    if (titleEl) {
      titleEl.setAttribute("tabindex", "-1");
      setTimeout(function () { titleEl.focus({ preventScroll: true }); }, 30);
    }
  }
  function closeWidgetModal() {
    if (!wModal || wModal.hidden) return;
    wModal.hidden = true;
    document.body.classList.remove("cal-lock");
    if (wLastFocus && wLastFocus.focus) wLastFocus.focus();
  }

  /* 다른 스크립트(onboarding.js)가 쓰는 진입점 — 잠금 검사는 openWidgetModal 안에서 한다 */
  window.ibkOpenWidgetModal = function () { openWidgetModal(); };
  window.ibkToast = toast;

  // 로그인 상태가 바뀌면(로그아웃 등) 열려 있던 위젯 모달을 즉시 닫고 배지를 다시 그린다.
  document.addEventListener("ibk:auth", function (ev) {
    var member = !!(ev && ev.detail && ev.detail.mode === "member");
    if (!wModal) return;
    if (!member && !wModal.hidden) closeWidgetModal();
    if (!wModal.hidden) renderWidgetModal();
  });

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
    if (ev.key !== "Escape") return;
    if (wModal && !wModal.hidden) { closeWidgetModal(); return; }
    if (modal && !modal.hidden) closeModal();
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
        if (node.getAttribute("data-cal-widget-open") !== null) {
          ev.preventDefault();
          openWidgetModal();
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
            if (!requireMember("export")) return;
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
    renderMonth();
  }
  if (prevBtn) prevBtn.addEventListener("click", function () { shiftMonth(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { shiftMonth(1); });
  if (todayBtn) todayBtn.addEventListener("click", function () {
    var o = parseDate(TODAY);
    state.view = { y: o.y, m: o.m };
    state.sel = TODAY;
    renderAll();
  });

  if (wModal) {
    wModal.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t && t.getAttribute && t.getAttribute("data-cal-wclose") !== null) closeWidgetModal();
    });
    wModal.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { closeWidgetModal(); return; }
      if (ev.key === "Tab") {
        var f = wModal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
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

  var cwIcsBtn = document.getElementById("cwIcsBtn");
  if (cwIcsBtn) cwIcsBtn.addEventListener("click", function () {
    if (!requireMember("export")) return;
    var list = planEntriesWithTime();
    var usedSample = false;
    if (!list.length) { list = [sampleEntry()]; usedSample = true; }
    var name = list.length === 1 ? "thisweek-theater-" + list[0].date + ".ics" : "thisweek-theater-calendar.ics";
    saveICS(name, icsCalendar(list, "이번주극장 내 영화 일정"));
    toast(usedSample
      ? "기본 예시 일정으로 캘린더 파일을 만들었습니다. 열어서 아이폰 캘린더에 추가하세요."
      : "내 일정 " + list.length + "개(러닝타임 반영)를 캘린더 파일로 만들었습니다.");
  });

  var exportAll = document.getElementById("calExportAll");
  if (exportAll) {
    exportAll.addEventListener("click", function () {
      if (!requireMember("export")) return;
      var list = allEntries().sort(byDateTime);
      if (!list.length) { toast("내보낼 일정이 아직 없습니다. 영화를 먼저 담아 보세요.", true); return; }
      saveICS("thisweek-theater-calendar.ics", icsCalendar(list, "이번주극장 내 영화 일정"));
      toast("내 일정 " + list.length + "개를 캘린더 파일로 만들었습니다.");
    });
  }

  /* ------------------------------------------------------------------ */
  /* 상단 «실시간 남은 영화 시간 바» (웹 다이나믹 바)                       */
  /* 회원 · 상영 중이거나 가장 가까운 예정 영화의 남은 시간을 1초마다 갱신.   */
  /* 표시: 영화 제목(짧게) + X일 XX시간 XX분 XX초 남음 — 부가 UI 없음.       */
  /* ------------------------------------------------------------------ */
  var dynBar = document.getElementById("dynBar");
  var dynHead = document.getElementById("dynBarHead");
  var dynTitle = document.getElementById("dynBarTitle");
  var dynTime = document.getElementById("dynBarTime");
  var dynDetail = document.getElementById("dynBarDetail");
  var dynState = document.getElementById("dynBarState");
  var dynTimes = document.getElementById("dynBarTimes");
  var dynEdit = document.getElementById("dynBarEdit");
  var dynSample = document.getElementById("dynBarSample");
  var dynLogin = document.getElementById("dynBarLogin");
  var dynExpanded = false;
  var dynHit = null;
  var dynTimer = null;

  function fmtDHMS(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(total / 86400);
    var h = Math.floor((total % 86400) / 3600);
    var mi = Math.floor((total % 3600) / 60);
    var sec = total % 60;
    return d + "일 " + pad2(h) + "시간 " + pad2(mi) + "분 " + pad2(sec) + "초";
  }
  function dynClock(ms) {
    var dt = new Date(ms);
    var now = new Date();
    var hm = pad2(dt.getHours()) + ":" + pad2(dt.getMinutes());
    if (dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth() && dt.getDate() === now.getDate()) return hm;
    return (dt.getMonth() + 1) + "월 " + dt.getDate() + "일 " + hm;
  }
  function dynSetExpanded(open) {
    if (!dynBar) return;
    open = !!open && !!dynHit;
    dynExpanded = open;
    dynBar.setAttribute("data-expanded", open ? "1" : "0");
    if (dynHead) dynHead.setAttribute("aria-expanded", open ? "true" : "false");
    if (dynDetail) dynDetail.setAttribute("aria-hidden", open ? "false" : "true");
  }
  function renderDynBar(nowMs) {
    if (!dynBar) return;
    nowMs = nowMs || Date.now();
    if (!isMember()) {
      // 비회원 · 미로그인: 남은 시간을 절대 보여 주지 않고 잠금 안내만 띄운다.
      dynHit = null;
      dynSetExpanded(false);
      if (dynBar.getAttribute("data-state") !== "locked") dynBar.setAttribute("data-state", "locked");
      return;
    }
    var hit = liveTarget(nowMs);
    dynHit = hit;
    if (!hit) {
      dynSetExpanded(false);
      if (dynBar.getAttribute("data-state") !== "empty") dynBar.setAttribute("data-state", "empty");
      return;
    }
    var e = hit.e, c = hit.c;
    var remaining = c.state === "playing" ? (c.end - nowMs) : (c.start - nowMs);
    var state = c.state === "playing" ? "playing" : "upcoming";
    if (dynBar.getAttribute("data-state") !== state) dynBar.setAttribute("data-state", state);
    var title = titleOf(e);
    if (dynTitle) {
      if (dynTitle.textContent !== title) dynTitle.textContent = title;
      dynTitle.setAttribute("title", title);
    }
    var text = fmtDHMS(remaining);
    if (dynTime && dynTime.textContent !== text) dynTime.textContent = text;
    if (dynState) dynState.textContent = c.state === "playing" ? "지금 상영 중" : "상영 전";
    if (dynTimes) dynTimes.textContent = "시작 " + dynClock(c.start) + " · 종료 " + dynClock(c.end);
    dynBar.setAttribute("data-entry", e.id || "");
  }
  function tickDynBar() { renderDynBar(Date.now()); }
  function addDynSample() {
    var now = Date.now();
    var startMs = now - 20 * 60000; // 20분 전 시작 → 지금 상영 중
    var sd = new Date(startMs);
    var code = movieByCode["20250808"] ? "20250808" : ((MOVIES[0] && MOVIES[0].code) || "");
    var mv = movieByCode[code];
    var entry = {
      id: "sample-dynbar",
      movie: code,
      title: mv ? mv.title : "예시 영화",
      date: sd.getFullYear() + "-" + pad2(sd.getMonth() + 1) + "-" + pad2(sd.getDate()),
      time: pad2(sd.getHours()) + ":" + pad2(sd.getMinutes()),
      region: "",
      theaterCode: "",
      theaterName: "",
      format: "2D",
      status: "plan",
      note: "다이나믹 바 예시 일정",
      runtime: mv && mv.runtimeMin ? +mv.runtimeMin : 149
    };
    var list = loadCal().filter(function (x) { return x.id !== entry.id; });
    list.unshift(entry);
    saveCal(list);
    renderAll();
    renderDynBar();
    toast("예시 영화를 담았어요. 위쪽 다이나믹 바에서 남은 시간이 1초마다 줄어들어요.");
  }

  if (dynBar) {
    if (dynHead) dynHead.addEventListener("click", function () {
      if (!isMember() || !dynHit) return;
      dynSetExpanded(!dynExpanded);
    });
    if (dynEdit) dynEdit.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (!dynHit) return;
      var ent = findEntry(dynHit.e.id);
      if (ent) { dynSetExpanded(false); openModal({ entry: ent }); }
    });
    if (dynSample) dynSample.addEventListener("click", function () {
      if (!isMember()) { openAuthLock("export"); return; }
      addDynSample();
    });
    if (dynLogin) dynLogin.addEventListener("click", function () {
      if (window.IBKAuth && typeof window.IBKAuth.setMode === "function") window.IBKAuth.setMode("member");
      toast("Google 이메일로 로그인했어요. 실시간 남은 영화 시간이 표시돼요.");
      renderDynBar();
    });
    document.addEventListener("ibk:auth", function () { renderDynBar(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) tickDynBar(); });
    renderDynBar();
    dynTimer = setInterval(tickDynBar, 1000);
  }

  renderAll();
  lastCountMin = Math.floor(Date.now() / 60000);
  maybeAutoOpenWidget();
})();
