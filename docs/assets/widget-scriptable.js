// ===========================================================================
// 이번주극장 — 예매 문자·메일 자동 파싱 위젯 (iPhone Scriptable)
// ---------------------------------------------------------------------------
// [처음 한 번만]
// 1. App Store에서 무료 앱 "Scriptable" 설치
// 2. Scriptable에서 + 를 눌러 새 스크립트를 만들고 이름을 "이번주극장"으로 저장한 뒤
//    아래 코드를 모두 붙여넣기
// 3. 홈 화면·잠금화면을 길게 눌러 위젯 추가 → Scriptable 선택 → 이 스크립트 지정
//    · 홈 화면: 소형(Small) · 중형(Medium)
//    · 잠금화면: 사각(Rectangular) · 한 줄(Inline) · 원형(Circular)
//
// [사용법]
// · 누구나 그대로 쓸 수 있는 공용 버전이에요. 개인 일정·계정은 들어 있지 않아요.
// · CGV·롯데시네마·메가박스 예매 완료 문자 / 메일 본문 / 앱 내역을 복사
// · Scriptable 앱에서 이 스크립트를 실행 → "📋 클립보드 예매 내역으로 바로 등록"
//   → 영화명·극장·상영관·좌석·시작~종료 시각을 자동으로 읽어 JSON 파일에 저장
// · 저장된 예매는 위젯에 "#00A862" 초록 카드로 떠요
//   - 상영 전: "시작까지 ○시간 ○분 남음"
//   - 상영 중: "종료까지 ○분 남음" + 진행률 바
//
// [자동화]
// · 아이폰 단축어 자동화(메시지 수신 → 즉시 실행)에서 이 스크립트를 실행하고
//   메시지 내용을 입력으로 넘기면, 알림창 없이 조용히 파싱·저장합니다.
//   (args.shortcutParameter · args.plainTexts · args.urls 모두 지원)
// · FEED_URL(또는 위젯 Parameter)에 JSON 주소를 넣으면 새로고침 때마다 자동 동기화.
// ===========================================================================

const USE_APPLE_CALENDAR = false; // true: 아이폰 캘린더의 [영화] 일정도 함께 읽기
const CALENDAR_DAYS = 21;
const GREEN = "#00A862";
const SITE_URL = "https://cfz566stzm-png.github.io/thisweek-theater/";
const STORE_FILE = "thisweek_bookings.json";
const FEED_SYNC_FILE = "thisweek_feed_sync.json";

// 원격 예매 JSON 피드 (선택)
// · 지메일 예매 메일을 파싱해 올려 둔 JSON 주소를 넣으면 위젯이 새로고침될 때마다
//   자동으로 받아와 저장된 예매에 반영합니다.
// · 코드를 고치지 않고 위젯 편집의 "Parameter" 칸에 https://... 주소를 넣어도 동작합니다.
const FEED_URL = "";
const FEED_MIN_INTERVAL_MS = 2 * 60 * 1000;

// ---------------------------------------------------------------------------
// 1. 예매 내역 파서 (CGV · 롯데시네마 · 메가박스 · 일반 텍스트)
// ---------------------------------------------------------------------------

function normalizeText(s) {
  return String(s == null ? "" : s)
    .replace(/\u00A0/g, " ")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function collapseSpaces(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

function trimPunct(s) {
  return String(s == null ? "" : s).replace(/^[\s·\-|:,/]+|[\s·\-|:,/]+$/g, "").trim();
}

function dedupeRepeated(s) {
  var t = String(s == null ? "" : s).trim();
  var chars = Array.from(t);
  var max = Math.floor(chars.length / 2);
  for (var k = 1; k <= max; k++) {
    var a = chars.slice(0, k).join("").trim();
    var b = chars.slice(k).join("").trim();
    if (a && a === b) return a;
  }
  return t;
}

function detectBrand(text) {
  var t = String(text == null ? "" : text);
  if (/CGV/i.test(t)) return "CGV";
  if (/롯데시네마|LOTTE/i.test(t)) return "롯데시네마";
  if (/메가박스|MEGABOX/i.test(t)) return "메가박스";
  return "";
}

function stripNoiseDates(text) {
  var t = text;
  // 판매일시·결제일시·예매일시·판매번호는 상영 일시가 아니므로 먼저 지운다.
  t = t.replace(/(?:판매|결제|예매|발권|주문)\s*일시\s*[:：]?\s*\d{4}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}\s*(?:\([^)]*\))?\s*(?:오전|오후)?\s*\d{1,2}:\d{2}(?::\d{2})?/g, " ");
  t = t.replace(/판매번호\s*[:：]?\s*\d+/g, " ");
  return normalizeText(t);
}

function kstMs(y, mo, d, hh, mm) {
  // 한국 표준시(UTC+9, 서머타임 없음) 기준 시각을 epoch ms로 변환
  return Date.UTC(y, mo - 1, d, hh - 9, mm, 0, 0);
}

function kstYMD(ms) {
  var d = new Date(ms + 9 * 3600 * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

function hour24(h, ampm) {
  var hh = h;
  if (ampm === "오후" && hh < 12) hh += 12;
  if (ampm === "오전" && hh === 12) hh = 0;
  return hh;
}

function timeRegexes() {
  return [
    // 1) 2026.12.13(일) 17:05 ~ 19:00
    { kind: 1, re: /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*(?:\([^)]*\))?\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:~|∼|-|–|—|부터)\s*(오전|오후)?\s*(\d{1,2}):(\d{2})/ },
    // 2) 2026-12-19 11:35
    { kind: 2, re: /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*(?:\([^)]*\))?\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/ },
    // 3) 12.19(토) 11:35 ~ 14:04
    { kind: 3, re: /(?:^|\s)(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*(?:\([^)]*\))?\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:~|∼|-|–|—|부터)\s*(오전|오후)?\s*(\d{1,2}):(\d{2})/ },
    // 4) 12.19 11:35
    { kind: 4, re: /(?:^|\s)(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*(?:\([^)]*\))?\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/ },
    // 5) 오늘/내일/모레 11:35
    { kind: 5, re: /(오늘|내일|모레)\s*(?:\([^)]*\))?\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/ }
  ];
}

function findShowTime(text, nowMs) {
  var regexes = timeRegexes();
  for (var t = 0; t < regexes.length; t++) {
    var item = regexes[t];
    var m = item.re.exec(text);
    if (!m) continue;
    var y, mo, d, startH, startM, endH = null, endM = null;
    var nowY = kstYMD(nowMs).y;
    if (item.kind === 1) {
      y = parseInt(m[1], 10); mo = parseInt(m[2], 10); d = parseInt(m[3], 10);
      startH = hour24(parseInt(m[5], 10), m[4]); startM = parseInt(m[6], 10);
      endH = hour24(parseInt(m[8], 10), m[7]); endM = parseInt(m[9], 10);
    } else if (item.kind === 2) {
      y = parseInt(m[1], 10); mo = parseInt(m[2], 10); d = parseInt(m[3], 10);
      startH = hour24(parseInt(m[5], 10), m[4]); startM = parseInt(m[6], 10);
    } else if (item.kind === 3) {
      y = nowY; mo = parseInt(m[1], 10); d = parseInt(m[2], 10);
      startH = hour24(parseInt(m[4], 10), m[3]); startM = parseInt(m[5], 10);
      endH = hour24(parseInt(m[7], 10), m[6]); endM = parseInt(m[8], 10);
    } else if (item.kind === 4) {
      y = nowY; mo = parseInt(m[1], 10); d = parseInt(m[2], 10);
      startH = hour24(parseInt(m[4], 10), m[3]); startM = parseInt(m[5], 10);
    } else {
      var base = kstYMD(nowMs);
      var off = m[1] === "내일" ? 1 : (m[1] === "모레" ? 2 : 0);
      var bd = new Date(Date.UTC(base.y, base.m - 1, base.d + off));
      y = bd.getUTCFullYear(); mo = bd.getUTCMonth() + 1; d = bd.getUTCDate();
      startH = hour24(parseInt(m[3], 10), m[2]); startM = parseInt(m[4], 10);
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || startH > 23 || startM > 59) continue;
    var finalY = y;
    var startMs = kstMs(finalY, mo, d, startH, startM);
    if ((item.kind === 3 || item.kind === 4) && startMs < nowMs - 30 * 86400000) {
      finalY = y + 1;
      startMs = kstMs(finalY, mo, d, startH, startM);
    }
    var endMs = null;
    if (endH !== null) {
      if (endH > 23 || endM > 59) continue;
      endMs = kstMs(finalY, mo, d, endH, endM);
      if (endMs <= startMs) endMs += 86400000;
    }
    return { startMs: startMs, endMs: endMs, index: m.index, length: m[0].length };
  }
  return null;
}

function findRuntime(text) {
  var m = String(text || "").match(/(?:러닝타임|상영\s*시간|러닝)\s*[:：]?\s*(\d{2,3})\s*분/);
  if (!m) m = String(text || "").match(/(\d{2,3})\s*분/);
  return m ? parseInt(m[1], 10) : 0;
}

var LABEL_ALTERNATION = "영화명|상영작|영화|제목|이용극장|상영극장|극장|지점|상영일시|관람일시|상영일|관람일|일시|상영관|좌석";

function extractLabeledFields(text) {
  var prepared = String(text || "").replace(
    new RegExp("\\s*(" + LABEL_ALTERNATION + ")\\s*[:：]\\s*", "g"),
    "\n$1: "
  );
  var lines = prepared.split(/\n+/);
  var map = {};
  for (var i = 0; i < lines.length; i++) {
    var mm = lines[i].match(new RegExp("^\\s*(" + LABEL_ALTERNATION + ")\\s*[:：]\\s*(.+)$"));
    if (!mm) continue;
    var k = mm[1];
    var v = mm[2].trim();
    if (!map[k] && v) map[k] = v;
  }
  return map;
}

var FORMAT_TOKENS = [
  ["4DX WITH SCREENX", "4DX ScreenX"],
  ["4DX & SCREENX", "4DX ScreenX"],
  ["SCREENX", "SCREENX"],
  ["IMAX", "IMAX"],
  ["4DX", "4DX"],
  ["DOLBY CINEMA", "돌비시네마"],
  ["DOLBY ATMOS", "돌비시네마"],
  ["SUPERPLEX", "수퍼플렉스"],
  ["SUPER PLEX", "수퍼플렉스"],
  ["수퍼플렉스", "수퍼플렉스"],
  ["돌비시네마", "돌비시네마"],
  ["GOLD CLASS", "골드클래스"],
  ["골드클래스", "골드클래스"],
  ["씨네드쉐프", "씨네드쉐프"],
  ["리클라이너", "리클라이너"],
  ["컴포트", "컴포트"],
  ["프리미엄", "프리미엄"],
  ["2D", "2D"],
  ["3D", "3D"],
  ["자막", "자막"],
  ["더빙", "더빙"]
];

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findFormat(text) {
  for (var i = 0; i < FORMAT_TOKENS.length; i++) {
    var token = FORMAT_TOKENS[i][0];
    var label = FORMAT_TOKENS[i][1];
    var re = new RegExp(escapeRegExp(token), "i");
    var m = re.exec(text);
    if (!m) continue;
    var end = m.index + m[0].length;
    if (text.charAt(end) === "관") end += 1; // IMAX관 → IMAX + 관
    return { label: label, start: m.index, end: end };
  }
  return null;
}

function normalizeSeats(s) {
  var t = collapseSpaces(s);
  t = t.replace(/([A-Z]{1,2}\d{1,3})\s+(?=[A-Z]{1,2}\d{1,3})/g, "$1·");
  t = t.replace(/\s*[,，\/]\s*/g, "·");
  t = t.replace(/\s+/g, "");
  t = t.replace(/·+/g, "·").replace(/^·+|·+$/g, "");
  return t;
}

function cleanSeatsValue(s) {
  var m = String(s || "").match(/[A-Z]{1,2}\s?\d{1,3}(?:\s*[,·\/]\s*[A-Z]{1,2}\s?\d{1,3})*/);
  return m ? normalizeSeats(m[0]) : normalizeSeats(s);
}

function stripBrandPrefix(theater, brand) {
  var t = collapseSpaces(theater);
  if (brand && t.toUpperCase().indexOf(String(brand).toUpperCase()) === 0) {
    t = t.slice(String(brand).length).trim();
  }
  return t;
}

function parseBookingText(rawInput, nowMs) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var raw = String(rawInput == null ? "" : rawInput).trim();
  if (!raw) return null;

  var working = stripNoiseDates(normalizeText(raw));
  var brand = detectBrand(working);
  var show = findShowTime(working, now);
  if (!show) return null;

  var before = working.slice(0, show.index);
  var after = working.slice(show.index + show.length);
  var labeled = extractLabeledFields(working);

  var title = "";
  var theater = "";
  var hall = "";
  var seats = "";
  var format = "";
  var runtimeFromText = 0;

  var isCGVEmail = /이용장소/.test(working) && /예매내역/.test(working);

  if (isCGVEmail) {
    // CGV 예매완료 메일: 이용장소 천안펜타포트 예매내역 <영화명×2> <일시> <관> <인원|좌석> 결제 정보 ...
    if (!brand) brand = "CGV";
    var tm = working.match(/이용장소\s*[:：]?\s*([\s\S]+?)\s*예매내역/);
    if (tm) theater = collapseSpaces(tm[1]);
    var keyIdx = working.indexOf("예매내역");
    if (keyIdx >= 0) {
      var seg = working.slice(keyIdx + "예매내역".length, show.index);
      seg = trimPunct(collapseSpaces(seg));
      title = trimPunct(dedupeRepeated(seg));
    }
    var core = after;
    var cutMatch = core.match(/결제\s*정보|결제\s*금액|결제금액|할인금액|예매\s*취소|취소\s*안내/);
    if (cutMatch) core = core.slice(0, cutMatch.index);
    var hm = core.match(/(?:^|\s)(\d{1,2}\s*관|[A-Za-z0-9]{2,}\s*관)/);
    if (hm) {
      hall = hm[1].replace(/\s+/g, "");
      core = core.replace(hm[0], " ");
    }
    var sm = core.match(/[A-Z]{1,2}\s?\d{1,3}(?:\s*[,·\/]\s*[A-Z]{1,2}\s?\d{1,3})*/);
    if (sm) seats = normalizeSeats(sm[0]);
    runtimeFromText = findRuntime(before + " " + after);
  } else {
    // 라벨형 문자/메일: "영화: ...", "극장: ...", "상영일시: ...", "상영관: ...", "좌석: ..."
    title = labeled["영화명"] || labeled["상영작"] || labeled["영화"] || labeled["제목"] || "";
    theater = labeled["이용극장"] || labeled["상영극장"] || labeled["극장"] || labeled["지점"] || "";
    if (labeled["상영관"]) {
      var hallLabel = labeled["상영관"];
      var hlm = hallLabel.match(/(\d{1,2}\s*관|[A-Za-z0-9]{2,}\s*관)/);
      hall = hlm ? hlm[1].replace(/\s+/g, "") : collapseSpaces(hallLabel);
    }
    if (labeled["좌석"]) seats = cleanSeatsValue(labeled["좌석"]);

    var rem = after.replace(/^[\s·\-|:,/]+/, " ");
    var rm = rem.match(/(\d{2,3})\s*분/);
    if (rm) {
      runtimeFromText = parseInt(rm[1], 10);
      rem = rem.replace(rm[0], " ");
    }
    var bm = rem.match(/(CGV|롯데시네마|메가박스)\s*([가-힣A-Za-z0-9]+)/i);
    if (bm) {
      var b = detectBrand(bm[1]) || bm[1];
      if (!brand) brand = b;
      if (!theater) theater = bm[2];
      rem = rem.replace(bm[0], " ");
    }
    if (!format) {
      var fm = findFormat(rem);
      if (fm) {
        format = fm.label;
        rem = rem.slice(0, fm.start) + " " + rem.slice(fm.end);
      }
    }
    if (!hall) {
      var h2 = rem.match(/(?:^|\s)(\d{1,2}\s*관)/);
      if (h2) {
        hall = h2[1].replace(/\s+/g, "");
        rem = rem.replace(h2[0], " ");
      }
    }
    if (!seats) {
      var s2 = rem.match(/[A-Z]{1,2}\s?\d{1,3}(?:\s*[,·\/]\s*[A-Z]{1,2}\s?\d{1,3})*/);
      if (s2) {
        seats = normalizeSeats(s2[0]);
        rem = rem.replace(s2[0], " ");
      }
    }
    if (!title) {
      var leftover = trimPunct(collapseSpaces(rem));
      if (leftover) title = leftover;
      else {
        var beforeClean = trimPunct(collapseSpaces(before));
        if (beforeClean) title = beforeClean;
      }
    }
  }

  title = trimPunct(collapseSpaces(title));
  if (!title) return null;
  theater = stripBrandPrefix(theater, brand);
  hall = collapseSpaces(hall);
  seats = normalizeSeats(seats);
  format = collapseSpaces(format);

  var startMs = show.startMs;
  var endMs = show.endMs;
  var runtimeMin = 0;
  if (endMs) {
    runtimeMin = Math.max(1, Math.round((endMs - startMs) / 60000));
  } else {
    runtimeMin = runtimeFromText > 0 ? runtimeFromText : 120;
    endMs = startMs + runtimeMin * 60000;
  }

  // 시작 시각이 이미 한참 지났고 종료 시각까지 지났다면(지난 예매)에도 그대로 반환한다.
  return {
    title: title,
    brand: brand,
    theater: theater,
    hall: hall,
    seats: seats,
    format: format,
    startMs: startMs,
    endMs: endMs,
    runtimeMin: runtimeMin,
    sourceText: raw
  };
}

function bookingFromParsed(p, nowMs, source) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  return {
    id: String(now) + "-" + Math.random().toString(36).slice(2, 8),
    title: p.title,
    brand: p.brand || "",
    theater: p.theater || "",
    hall: p.hall || "",
    seats: p.seats || "",
    format: p.format || "",
    startMs: p.startMs,
    endMs: p.endMs,
    runtimeMin: p.runtimeMin,
    sourceText: p.sourceText || "",
    source: source || "",
    createdAt: now
  };
}

// 테스트용 샘플 1건 (개인 일정이 아니라 빈 화면 체험용 고정 샘플)
function sampleBooking(nowMs) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var startMs = now + 30 * 60 * 1000;
  var runtimeMin = 120;
  return {
    id: "sample-" + now,
    title: "샘플 영화",
    brand: "CGV",
    theater: "샘플관",
    hall: "2관",
    seats: "F7·F8",
    format: "2D",
    startMs: startMs,
    endMs: startMs + runtimeMin * 60000,
    runtimeMin: runtimeMin,
    sourceText: "sample",
    source: "sample",
    createdAt: now
  };
}

async function actionAddSample() {
  var now = Date.now();
  var sample = sampleBooking(now);
  var saved = readBookings().filter(function (b) { return b.source !== "sample"; });
  saved.push(sample);
  writeBookings(saved);
  await showMessage("테스트용 샘플을 등록했어요", summaryText(sample) + "\n\n30분 뒤 상영 시작으로 잡혀 있어서 위젯에서 '시작까지' 카운트다운을 바로 볼 수 있어요.");
  return true;
}

// ---------------------------------------------------------------------------
// 2. 저장소 (로컬 JSON + iCloud 백업)
// ---------------------------------------------------------------------------

function storePath(fm) {
  return fm.joinPath(fm.documentsDirectory(), STORE_FILE);
}

function parseStoredJson(raw) {
  if (!raw) return [];
  try {
    var data = JSON.parse(raw);
    var list = Object.prototype.toString.call(data) === "[object Array]" ? data : (data && data.bookings ? data.bookings : []);
    if (!list || !list.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!b || !b.title || typeof b.startMs !== "number" || typeof b.endMs !== "number") continue;
      out.push({
        id: b.id || String(b.startMs) + "-" + i,
        title: String(b.title),
        brand: String(b.brand || ""),
        theater: String(b.theater || ""),
        hall: String(b.hall || ""),
        seats: String(b.seats || ""),
        format: String(b.format || ""),
        startMs: b.startMs,
        endMs: b.endMs,
        runtimeMin: b.runtimeMin > 0 ? b.runtimeMin : Math.max(1, Math.round((b.endMs - b.startMs) / 60000)),
        sourceText: String(b.sourceText || ""),
        source: String(b.source || ""),
        createdAt: b.createdAt || b.startMs
      });
    }
    return out;
  } catch (e) {
    return [];
  }
}

function readBookings() {
  // 1순위: 로컬 Documents (앱·위젯 모두 접근 가능)
  try {
    var local = FileManager.local();
    var lp = storePath(local);
    if (local.fileExists(lp)) {
      var list = parseStoredJson(local.readString(lp));
      if (list.length) return list;
    }
  } catch (e) {}
  // 2순위: iCloud Drive 백업
  try {
    var ic = FileManager.iCloud();
    var ip = storePath(ic);
    if (ic.fileExists(ip)) {
      if (ic.isFileDownloaded && !ic.isFileDownloaded(ip)) {
        try { ic.downloadFileFromiCloud(ip); } catch (e2) {}
      }
      var list2 = parseStoredJson(ic.readString(ip));
      if (list2.length) return list2;
    }
  } catch (e) {}
  return [];
}

function writeBookings(list) {
  var sorted = list.slice().sort(function (a, b) { return a.startMs - b.startMs; });
  var payload = JSON.stringify({ version: 1, updatedAt: Date.now(), bookings: sorted }, null, 2);
  try {
    var local = FileManager.local();
    local.writeString(storePath(local), payload);
  } catch (e) {}
  try {
    var ic = FileManager.iCloud();
    ic.writeString(storePath(ic), payload);
  } catch (e2) {}
  return sorted;
}

// ---------------------------------------------------------------------------
// 3. 아이폰 캘린더의 [영화] 일정 (선택)
// ---------------------------------------------------------------------------

async function fromAppleCalendar(nowMs) {
  if (typeof CalendarEvent === "undefined") return [];
  var now = nowMs || Date.now();
  var from = new Date(now - 6 * 3600 * 1000);
  var to = new Date(now + CALENDAR_DAYS * 24 * 3600 * 1000);
  var events = [];
  try {
    events = await CalendarEvent.between(from, to);
  } catch (e) {
    return [];
  }
  var out = [];
  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    if (!ev || ev.isAllDay) continue;
    var title = String(ev.title || "");
    var notes = String(ev.notes || "");
    var calTitle = ev.calendar && ev.calendar.title ? String(ev.calendar.title) : "";
    var isMovie = title.indexOf("[영화]") >= 0 || notes.indexOf("이번주극장") >= 0 || calTitle.indexOf("이번주극장") >= 0;
    if (!isMovie) continue;
    var st = ev.startDate instanceof Date ? ev.startDate : new Date(ev.startDate);
    var en = ev.endDate instanceof Date ? ev.endDate : new Date(ev.endDate);
    if (isNaN(st.getTime())) continue;
    var runtimeMin = Math.round((en.getTime() - st.getTime()) / 60000);
    if (!(runtimeMin > 0)) runtimeMin = 149;
    var cleanTitle = title.replace("[영화]", "").trim() || "영화";
    var locParts = String(ev.location || "").split("·").map(function (x) { return x.trim(); }).filter(Boolean);
    var theater = locParts.length ? locParts[locParts.length - 1] : "";
    var fmtMatch = notes.match(/포맷:\s*([^\n]+)/);
    out.push({
      id: "cal-" + st.getTime() + "-" + i,
      title: cleanTitle,
      brand: detectBrand(theater),
      theater: stripBrandPrefix(theater, detectBrand(theater)),
      hall: "",
      seats: "",
      format: fmtMatch ? fmtMatch[1].trim() : "",
      startMs: st.getTime(),
      endMs: st.getTime() + runtimeMin * 60000,
      runtimeMin: runtimeMin,
      sourceText: "Apple Calendar",
      source: "calendar",
      createdAt: Date.now()
    });
  }
  return out;
}

async function loadAllBookingsForDisplay(nowMs) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var list = readBookings();
  if (USE_APPLE_CALENDAR) {
    try {
      var cal = await fromAppleCalendar(now);
      list = list.concat(cal);
    } catch (e) {}
  }
  return list;
}

// ---------------------------------------------------------------------------
// 4. 가장 가까운 영화 고르기 (상영 중 우선 → 다음 상영)
// ---------------------------------------------------------------------------

function pickTarget(list, nowMs) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var playing = null;
  var next = null;
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    if (!(b.endMs > b.startMs)) continue;
    if (now >= b.startMs && now < b.endMs) {
      if (!playing || b.endMs < playing.endMs) playing = b;
    } else if (b.startMs > now) {
      if (!next || b.startMs < next.startMs) next = b;
    }
  }
  var t = playing || next;
  if (!t) return null;
  var state = "before";
  if (now >= t.endMs) state = "done";
  else if (now >= t.startMs) state = "playing";
  var pct = state === "playing" ? Math.max(0, Math.min(100, Math.round(((now - t.startMs) / (t.endMs - t.startMs)) * 100))) : 0;
  return {
    id: t.id,
    title: t.title,
    brand: t.brand || "",
    theater: t.theater || "",
    hall: t.hall || "",
    seats: t.seats || "",
    format: t.format || "",
    startMs: t.startMs,
    endMs: t.endMs,
    runtimeMin: t.runtimeMin,
    state: state,
    pct: pct
  };
}

// ---------------------------------------------------------------------------
// 5. 표시용 포맷 helpers
// ---------------------------------------------------------------------------

function fmtDur(ms) {
  var mins = Math.max(1, Math.ceil(ms / 60000));
  if (mins >= 1440) {
    var d = Math.floor(mins / 1440);
    var h = Math.floor((mins % 1440) / 60);
    return d + "일 " + h + "시간";
  }
  if (mins >= 60) {
    var hh = Math.floor(mins / 60);
    var m = mins % 60;
    return hh + "시간 " + m + "분";
  }
  return mins + "분";
}

function shortDur(ms) {
  var mins = Math.max(1, Math.ceil(ms / 60000));
  if (mins >= 1440) return Math.floor(mins / 1440) + "일";
  if (mins >= 60) return Math.floor(mins / 60) + "시간";
  return mins + "분";
}

function progressBar(pct) {
  var slots = 6;
  var filled = Math.max(0, Math.min(slots, Math.round((pct / 100) * slots)));
  var bar = "";
  for (var i = 0; i < slots; i++) bar += i < filled ? "█" : "░";
  return bar + " " + pct + "%";
}

function kstDateParts(ms) {
  var d = new Date(ms + 9 * 3600 * 1000);
  var wd = ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
  var hh = d.getUTCHours();
  var mm = d.getUTCMinutes();
  return {
    label: (d.getUTCMonth() + 1) + "." + d.getUTCDate() + " (" + wd + ") " + (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm
  };
}

function startLabel(t) {
  return kstDateParts(t.startMs).label;
}

function endLabel(t) {
  return kstDateParts(t.endMs).label;
}

function theaterText(t) {
  var b = String(t.brand || "").trim();
  var th = String(t.theater || "").trim();
  if (b && th) return th.indexOf(b) === 0 ? th : b + " " + th;
  return th || b;
}

function placeLine(t) {
  var parts = [];
  var p = theaterText(t);
  if (p) parts.push(p);
  if (t.hall) parts.push(t.hall);
  if (t.format) parts.push(t.format);
  return parts.join(" · ");
}

function seatText(t) {
  return t.seats ? "좌석 " + t.seats : "";
}

function stateKicker(t) {
  if (t.state === "playing") return "상영 중 · 종료까지";
  if (t.state === "done") return "상영 종료";
  return "시작까지";
}

function stateValue(t, nowMs) {
  if (t.state === "playing") return fmtDur(t.endMs - nowMs) + " 남음";
  if (t.state === "done") return "상영이 끝났어요";
  return fmtDur(t.startMs - nowMs) + " 남음";
}

function stateLine(t, nowMs) {
  if (t.state === "playing") return "상영 중 · 종료까지 " + fmtDur(t.endMs - nowMs) + " 남음";
  if (t.state === "done") return "상영 종료";
  return "시작까지 " + fmtDur(t.startMs - nowMs) + " 남음";
}

function refreshDate(t, nowMs) {
  if (!t) return new Date(nowMs + 15 * 60 * 1000);
  var nextChange = t.state === "playing" ? t.endMs : t.startMs;
  var at = Math.min(nextChange, nowMs + 60 * 1000);
  if (!(at > nowMs)) at = nowMs + 60 * 1000;
  return new Date(at + 1000);
}

function summaryText(p) {
  var lines = [];
  lines.push("🎬 " + p.title);
  var place = [];
  if (p.brand) place.push(p.brand);
  if (p.theater && p.theater !== p.brand) place.push(p.theater);
  if (p.hall) place.push(p.hall);
  if (p.format) place.push(p.format);
  if (place.length) lines.push("📍 " + place.join(" · "));
  lines.push("🕒 " + kstDateParts(p.startMs).label + " ~ " + kstDateParts(p.endMs).label + " (" + p.runtimeMin + "분)");
  if (p.seats) lines.push("💺 좌석 " + p.seats);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// 6. 위젯 그리기 — 소형 · 중형 · 잠금화면 (초록 #00A862 카드)
// ---------------------------------------------------------------------------

function buildEmpty(family) {
  var w = new ListWidget();
  if (family === "accessoryInline") {
    var it = w.addText("이번주극장 · 예매 내역 대기 중");
    it.lineLimit = 1;
    return w;
  }
  if (family === "accessoryRectangular" || family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    if (family === "accessoryCircular") {
      var c = w.addText("대기 중");
      c.font = Font.semiboldSystemFont(11);
      c.minimumScaleFactor = 0.6;
      return w;
    }
    var t = w.addText("예매 내역 대기 중");
    t.font = Font.boldSystemFont(13);
    t.minimumScaleFactor = 0.65;
    t.lineLimit = 1;
    var sub = w.addText("예매 문자가 오면 자동으로 떠요");
    sub.font = Font.mediumSystemFont(10);
    sub.minimumScaleFactor = 0.65;
    sub.lineLimit = 1;
    return w;
  }
  w.backgroundColor = new Color(GREEN);
  w.setPadding(14, 14, 14, 14);
  var k = w.addText("이번주극장");
  k.font = Font.semiboldSystemFont(10);
  k.textColor = new Color("#FFFFFF", 0.8);
  w.addSpacer(6);
  var m = w.addText("예매 내역 대기 중");
  m.font = Font.boldSystemFont(family === "medium" ? 17 : 15);
  m.textColor = new Color("#FFFFFF");
  m.minimumScaleFactor = 0.7;
  w.addSpacer(4);
  var h = w.addText("예매 문자가 오면 자동으로 떠요");
  h.font = Font.regularSystemFont(10);
  h.textColor = new Color("#FFFFFF", 0.82);
  h.lineLimit = 2;
  h.minimumScaleFactor = 0.8;
  if (family === "medium") {
    w.addSpacer(3);
    var tip = w.addText("스크립트를 실행해 '테스트용 샘플 1건 체험하기'를 눌러 볼 수 있어요");
    tip.font = Font.mediumSystemFont(10);
    tip.textColor = new Color("#FFFFFF", 0.75);
    tip.lineLimit = 2;
    tip.minimumScaleFactor = 0.75;
  }
  w.addSpacer();
  return w;
}

function buildSmall(t, nowMs) {
  var w = new ListWidget();
  w.backgroundColor = new Color(GREEN);
  w.setPadding(14, 14, 14, 14);
  if (SITE_URL) w.url = SITE_URL;

  var kick = w.addText(t.state === "playing" ? "상영 중" : "이번주극장");
  kick.font = Font.semiboldSystemFont(10);
  kick.textColor = new Color("#FFFFFF", 0.82);
  kick.lineLimit = 1;

  w.addSpacer(4);
  var title = w.addText(t.title);
  title.font = Font.boldSystemFont(16);
  title.textColor = new Color("#FFFFFF");
  title.lineLimit = 2;
  title.minimumScaleFactor = 0.65;

  w.addSpacer(2);
  var place = w.addText(placeLine(t) || startLabel(t));
  place.font = Font.mediumSystemFont(10);
  place.textColor = new Color("#FFFFFF", 0.82);
  place.lineLimit = 1;
  place.minimumScaleFactor = 0.65;

  w.addSpacer();

  var k = w.addText(stateKicker(t));
  k.font = Font.semiboldSystemFont(10);
  k.textColor = new Color("#FFFFFF", 0.82);
  k.lineLimit = 1;

  var v = w.addText(stateValue(t, nowMs));
  v.font = Font.boldSystemFont(20);
  v.textColor = new Color("#FFFFFF");
  v.lineLimit = 1;
  v.minimumScaleFactor = 0.5;

  if (t.state === "playing") {
    w.addSpacer(2);
    var bar = w.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(9);
    bar.textColor = new Color("#FFFFFF", 0.92);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
  } else {
    w.addSpacer(2);
    var whenText = startLabel(t) + " 시작" + (t.seats ? " · " + t.seats : "");
    var when = w.addText(whenText);
    when.font = Font.mediumSystemFont(9);
    when.textColor = new Color("#FFFFFF", 0.78);
    when.lineLimit = 1;
    when.minimumScaleFactor = 0.65;
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildMedium(t, nowMs) {
  var w = new ListWidget();
  w.backgroundColor = new Color(GREEN);
  w.setPadding(16, 16, 16, 16);
  if (SITE_URL) w.url = SITE_URL;

  var row = w.addStack();
  row.layoutHorizontally();

  var left = row.addStack();
  left.layoutVertically();
  var mixed = left.addText("이번주극장");
  mixed.font = Font.semiboldSystemFont(10);
  mixed.textColor = new Color("#FFFFFF", 0.82);
  left.addSpacer(4);
  var title = left.addText(t.title);
  title.font = Font.boldSystemFont(17);
  title.textColor = new Color("#FFFFFF");
  title.lineLimit = 2;
  title.minimumScaleFactor = 0.6;
  left.addSpacer(4);
  var place = left.addText(placeLine(t));
  place.font = Font.mediumSystemFont(11);
  place.textColor = new Color("#FFFFFF", 0.85);
  place.lineLimit = 1;
  place.minimumScaleFactor = 0.65;
  var when = left.addText(startLabel(t) + " 시작" + (t.seats ? " · " + t.seats : ""));
  when.font = Font.mediumSystemFont(11);
  when.textColor = new Color("#FFFFFF", 0.85);
  when.lineLimit = 1;
  when.minimumScaleFactor = 0.65;

  row.addSpacer();

  var right = row.addStack();
  right.layoutVertically();
  var rk = right.addText(stateKicker(t));
  rk.font = Font.semiboldSystemFont(10);
  rk.textColor = new Color("#FFFFFF", 0.82);
  rk.lineLimit = 1;
  rk.rightAlignText();
  right.addSpacer(2);
  var rv = right.addText(stateValue(t, nowMs));
  rv.font = Font.boldSystemFont(24);
  rv.textColor = new Color("#FFFFFF");
  rv.lineLimit = 1;
  rv.minimumScaleFactor = 0.5;
  rv.rightAlignText();
  if (t.state === "playing") {
    right.addSpacer(3);
    var bar = right.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(11);
    bar.textColor = new Color("#FFFFFF", 0.92);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
    bar.rightAlignText();
  } else {
    right.addSpacer(3);
    var end = right.addText(endLabel(t) + " 종료");
    end.font = Font.mediumSystemFont(10);
    end.textColor = new Color("#FFFFFF", 0.78);
    end.lineLimit = 1;
    end.minimumScaleFactor = 0.65;
    end.rightAlignText();
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryRectangular(t, nowMs) {
  var w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  if (SITE_URL) w.url = SITE_URL;

  var k = w.addText("이번주극장 · " + (t.state === "playing" ? "상영 중" : "시작까지"));
  k.font = Font.semiboldSystemFont(11);
  k.lineLimit = 1;
  k.minimumScaleFactor = 0.7;

  var title = w.addText(t.title);
  title.font = Font.boldSystemFont(15);
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.6;

  var line = w.addText(t.state === "playing"
    ? "종료까지 " + fmtDur(t.endMs - nowMs) + " 남음"
    : "시작까지 " + fmtDur(t.startMs - nowMs) + " 남음");
  line.font = Font.semiboldSystemFont(13);
  line.lineLimit = 1;
  line.minimumScaleFactor = 0.65;

  if (t.state === "playing") {
    var bar = w.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(10);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
  } else {
    var placeText = placeLine(t) + (t.seats ? " · " + t.seats : "");
    var place = w.addText(placeText);
    place.font = Font.mediumSystemFont(10);
    place.lineLimit = 1;
    place.minimumScaleFactor = 0.65;
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryInline(t, nowMs) {
  var w = new ListWidget();
  if (SITE_URL) w.url = SITE_URL;
  var text = w.addText(t.state === "playing"
    ? "🎬 " + t.title + " · 종료까지 " + fmtDur(t.endMs - nowMs)
    : "🎬 " + t.title + " · 시작까지 " + fmtDur(t.startMs - nowMs));
  text.lineLimit = 1;
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryCircular(t, nowMs) {
  var w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  if (SITE_URL) w.url = SITE_URL;
  var a = w.addText("🎬");
  a.font = Font.regularSystemFont(13);
  a.centerAlignText();
  var b = w.addText(t.state === "playing"
    ? Math.max(1, Math.ceil((t.endMs - nowMs) / 60000)) + "분"
    : shortDur(t.startMs - nowMs));
  b.font = Font.boldSystemFont(16);
  b.centerAlignText();
  b.lineLimit = 1;
  b.minimumScaleFactor = 0.5;
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildWidget(family, t, nowMs) {
  if (!t) return buildEmpty(family);
  if (family === "small") return buildSmall(t, nowMs);
  if (family === "medium") return buildMedium(t, nowMs);
  if (family === "accessoryRectangular") return buildAccessoryRectangular(t, nowMs);
  if (family === "accessoryInline") return buildAccessoryInline(t, nowMs);
  if (family === "accessoryCircular") return buildAccessoryCircular(t, nowMs);
  return buildMedium(t, nowMs);
}

// ---------------------------------------------------------------------------
// 7. Scriptable 앱 메뉴 동작
// ---------------------------------------------------------------------------

async function showMessage(title, message) {
  var a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("확인");
  await a.presentAlert();
}

function todayKstString(nowMs) {
  var p = kstYMD(nowMs);
  return p.y + "-" + (p.m < 10 ? "0" : "") + p.m + "-" + (p.d < 10 ? "0" : "") + p.d;
}

async function actionAddFromClipboard() {
  var clip = "";
  try { clip = Pasteboard.pasteString() || ""; } catch (e) { clip = ""; }
  clip = String(clip).trim();
  if (!clip) {
    await showMessage("클립보드가 비어 있어요", "CGV·롯데시네마·메가박스 예매 완료 문자나 메일 본문을 복사한 뒤 다시 실행해 주세요.");
    return false;
  }
  var parsed = parseBookingText(clip, Date.now());
  if (!parsed) {
    await showMessage("예매 내역을 읽지 못했어요", "영화 날짜와 시간이 들어간 예매 완료 문자·메일 본문을 복사해 주세요.\n\n복사된 내용:\n" + clip.slice(0, 160));
    return false;
  }
  var booking = bookingFromParsed(parsed, Date.now());
  var confirm = new Alert();
  confirm.title = "이 예매를 등록할까요?";
  confirm.message = summaryText(booking);
  confirm.addAction("등록");
  confirm.addCancelAction("취소");
  var idx = await confirm.presentAlert();
  if (idx !== 0) return false;
  var saved = readBookings();
  saved.push(booking);
  writeBookings(saved);
  await showMessage("등록했어요 ✓", summaryText(booking) + "\n\n홈 화면·잠금화면에 이번주극장 위젯을 추가해 두면 바로 떠요.");
  return true;
}

function parseManualDateTime(dateStr, timeStr) {
  var dm = String(dateStr || "").trim().match(/^(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})$/);
  var tm = String(timeStr || "").trim().match(/^(오전|오후)?\s*(\d{1,2}):(\d{2})$/);
  if (!dm) return null;
  var y = parseInt(dm[1], 10), mo = parseInt(dm[2], 10), d = parseInt(dm[3], 10);
  var hh = 0, mm = 0;
  if (tm) {
    hh = hour24(parseInt(tm[2], 10), tm[1]);
    mm = parseInt(tm[3], 10);
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  return { startMs: kstMs(y, mo, d, hh, mm) };
}

async function actionAddManual() {
  var now = Date.now();
  var a = new Alert();
  a.title = "직접 영화 시간 입력";
  a.message = "① 영화 제목·날짜·시작 시간·러닝타임";
  a.addTextField("영화 제목 (예: 영화 제목)", "");
  a.addTextField("날짜 (YYYY-MM-DD)", todayKstString(now));
  a.addTextField("시작 시간 (HH:MM, 24시 기준)", "19:00");
  a.addTextField("러닝타임(분)", "120");
  a.addAction("다음");
  a.addCancelAction("취소");
  var idx = await a.presentAlert();
  if (idx !== 0) return false;

  var title = String(a.textFieldValue(0) || "").trim();
  var dateStr = String(a.textFieldValue(1) || "").trim();
  var timeStr = String(a.textFieldValue(2) || "").trim();
  var runtimeStr = String(a.textFieldValue(3) || "").trim();
  if (!title) {
    await showMessage("영화 제목이 비어 있어요", "영화 제목을 입력해 주세요.");
    return false;
  }
  var dt = parseManualDateTime(dateStr, timeStr);
  if (!dt) {
    await showMessage("날짜·시간 형식을 확인해 주세요", "날짜는 2026-01-01, 시간은 19:30처럼 입력해 주세요.");
    return false;
  }
  var runtimeMin = parseInt(runtimeStr, 10);
  if (!(runtimeMin > 0)) runtimeMin = 120;

  var b2 = new Alert();
  b2.title = "② 극장·상영관·좌석 (선택)";
  b2.message = title + " · " + kstDateParts(dt.startMs).label;
  b2.addTextField("극장 (예: CGV 강남)", "");
  b2.addTextField("상영관 (예: 2관)", "");
  b2.addTextField("좌석 (예: A1·A2)", "");
  b2.addAction("등록");
  b2.addCancelAction("취소");
  var idx2 = await b2.presentAlert();
  if (idx2 !== 0) return false;

  var theaterInput = String(b2.textFieldValue(0) || "").trim();
  var brand = detectBrand(theaterInput);
  var booking = {
    id: String(now) + "-" + Math.random().toString(36).slice(2, 8),
    title: title,
    brand: brand,
    theater: stripBrandPrefix(theaterInput, brand),
    hall: String(b2.textFieldValue(1) || "").trim(),
    seats: normalizeSeats(String(b2.textFieldValue(2) || "").trim()),
    format: "",
    startMs: dt.startMs,
    endMs: dt.startMs + runtimeMin * 60000,
    runtimeMin: runtimeMin,
    sourceText: "manual",
    source: "manual",
    createdAt: now
  };
  var saved = readBookings();
  saved.push(booking);
  writeBookings(saved);
  await showMessage("등록했어요 ✓", summaryText(booking) + "\n\n홈 화면·잠금화면에 이번주극장 위젯을 추가해 두면 바로 떠요.");
  return true;
}

async function actionDeleteBooking() {
  var list = readBookings();
  if (!list.length) {
    await showMessage("저장된 예매가 없어요", "먼저 예매 내역을 등록해 주세요.");
    return false;
  }
  var a = new Alert();
  a.title = "삭제할 예매를 선택하세요";
  a.message = "총 " + list.length + "개의 예매가 저장되어 있어요";
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    a.addAction(startLabel(b) + " · " + b.title);
  }
  a.addCancelAction("취소");
  var idx = await a.presentSheet();
  if (idx < 0 || idx >= list.length) return false;
  var target = list[idx];
  var next = list.filter(function (_, k) { return k !== idx; });
  writeBookings(next);
  await showMessage("삭제했어요", startLabel(target) + " · " + target.title);
  return true;
}

async function actionPreview() {
  var list = await loadAllBookingsForDisplay(Date.now());
  var nowMs = Date.now();
  var target = pickTarget(list, nowMs);
  var alert = new Alert();
  alert.title = "이번주극장 위젯 미리보기";
  alert.message = target ? target.title + " · " + stateLine(target, nowMs) : "예매 내역 대기 중 — 예매 문자가 오면 자동으로 떠요";
  alert.addAction("소형 (Small)");
  alert.addAction("중형 (Medium)");
  alert.addAction("잠금화면 사각 (Rectangular)");
  alert.addAction("잠금화면 한 줄 (Inline)");
  alert.addAction("잠금화면 원형 (Circular)");
  alert.addCancelAction("닫기");
  var idx = await alert.presentSheet();
  if (idx === 0) await buildWidget("small", target, nowMs).presentSmall();
  else if (idx === 1) await buildWidget("medium", target, nowMs).presentMedium();
  else if (idx === 2) await buildWidget("accessoryRectangular", target, nowMs).presentAccessoryRectangular();
  else if (idx === 3) await buildWidget("accessoryInline", target, nowMs).presentAccessoryInline();
  else if (idx === 4) await buildWidget("accessoryCircular", target, nowMs).presentAccessoryCircular();
}

// ---------------------------------------------------------------------------
// 7-B. 원격 JSON 피드 자동 동기화
// ---------------------------------------------------------------------------

function feedUrl() {
  try {
    if (typeof args !== "undefined" && args && args.widgetParameter) {
      var p = String(args.widgetParameter).trim();
      if (/^https?:\/\//i.test(p)) return p;
    }
  } catch (e) {}
  var u = String(FEED_URL || "").trim();
  return /^https?:\/\//i.test(u) ? u : "";
}

function feedSyncStatePath(fm) {
  return fm.joinPath(fm.documentsDirectory(), FEED_SYNC_FILE);
}

function readFeedSyncState() {
  try {
    var fm = FileManager.local();
    var p = feedSyncStatePath(fm);
    if (fm.fileExists(p)) {
      var s = JSON.parse(fm.readString(p) || "{}");
      return s && typeof s === "object" ? s : {};
    }
  } catch (e) {}
  return {};
}

function writeFeedSyncState(state) {
  try {
    var fm = FileManager.local();
    fm.writeString(feedSyncStatePath(fm), JSON.stringify(state));
  } catch (e) {}
}

function coerceFeedMs(v) {
  if (v == null) return null;
  if (typeof v === "number" && isFinite(v)) return v < 1e12 ? Math.round(v * 1000) : Math.round(v);
  if (typeof v === "string") {
    var s = v.trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) {
      var n = Number(s);
      return n < 1e12 ? n * 1000 : n;
    }
    var t = Date.parse(s);
    if (!isNaN(t)) return t;
    var m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\s*(?:오전|오후)?\s*(\d{1,2}):(\d{2})$/);
    if (m) {
      return kstMs(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), parseInt(m[4], 10), parseInt(m[5], 10));
    }
  }
  return null;
}

function stableFeedId(seed) {
  var h1 = 5381;
  var h2 = 52711;
  for (var i = 0; i < seed.length; i++) {
    var c = seed.charCodeAt(i);
    h1 = ((h1 * 33) ^ c) >>> 0;
    h2 = ((h2 * 31) + c) >>> 0;
  }
  return "feed-" + h1.toString(36) + "-" + h2.toString(36);
}

function pickFeedField(item, keys) {
  for (var i = 0; i < keys.length; i++) {
    if (item[keys[i]] != null && item[keys[i]] !== "") return item[keys[i]];
  }
  return null;
}

function seatsFromFeed(v) {
  if (v == null) return "";
  if (Object.prototype.toString.call(v) === "[object Array]") return normalizeSeats(v.join(","));
  return normalizeSeats(String(v));
}

function bookingFromFeedItem(item, nowMs) {
  if (typeof item === "string") {
    var p0 = parseBookingText(item, nowMs);
    if (!p0) return null;
    var b0 = bookingFromParsed(p0, nowMs, "feed");
    b0.id = stableFeedId(b0.title + "|" + b0.startMs + "|" + b0.theater + "|" + b0.seats);
    return b0;
  }
  if (!item || typeof item !== "object") return null;

  var text = pickFeedField(item, ["text", "raw", "body", "message"]);
  if (text && !item.title) {
    var p1 = parseBookingText(String(text), nowMs);
    if (!p1) return null;
    var b1 = bookingFromParsed(p1, nowMs, "feed");
    b1.id = item.id ? String(item.id) : stableFeedId(b1.title + "|" + b1.startMs + "|" + b1.theater + "|" + b1.seats);
    return b1;
  }

  var title = String(pickFeedField(item, ["title", "movie", "movieName", "영화", "영화명"]) || "").trim();
  var startMs = coerceFeedMs(pickFeedField(item, ["startMs", "startDate", "start", "startAt", "startTime", "startsAt"]));
  if (!title || startMs == null) return null;
  var endMs = coerceFeedMs(pickFeedField(item, ["endMs", "endDate", "end", "endAt", "endTime", "endsAt"]));
  var runtimeRaw = pickFeedField(item, ["runtimeMinutes", "runtimeMin", "runtime", "minutes"]);
  var runtimeMin = parseInt(runtimeRaw, 10);
  if (!(runtimeMin > 0)) runtimeMin = endMs ? Math.max(1, Math.round((endMs - startMs) / 60000)) : 120;
  if (endMs == null) endMs = startMs + runtimeMin * 60000;

  var brand = String(pickFeedField(item, ["brand", "chain", "cinema"]) || "").trim();
  var theater = String(pickFeedField(item, ["theater", "branch", "cinemaName", "극장"]) || "").trim();
  if (!brand) brand = detectBrand(theater);
  theater = stripBrandPrefix(theater, brand);
  var format = String(pickFeedField(item, ["format", "관람포맷"]) || "").trim();
  var hall = String(pickFeedField(item, ["hall", "screen", "auditorium", "상영관"]) || "").trim();
  var seats = seatsFromFeed(pickFeedField(item, ["seats", "seat", "좌석"]));

  var id = item.id ? String(item.id) : stableFeedId(title + "|" + startMs + "|" + theater + "|" + seats);
  return {
    id: id,
    title: title,
    brand: brand,
    theater: theater,
    hall: hall,
    seats: seats,
    format: format,
    startMs: startMs,
    endMs: endMs,
    runtimeMin: runtimeMin,
    sourceText: "feed",
    source: "feed",
    createdAt: nowMs
  };
}

// 반환: 배열 = 피드로 인정, null = 형식을 알아볼 수 없음
function parseFeedPayload(data, nowMs) {
  var items = null;
  if (Object.prototype.toString.call(data) === "[object Array]") items = data;
  else if (data && typeof data === "object" && Object.prototype.toString.call(data.bookings) === "[object Array]") items = data.bookings;
  else if (data && typeof data === "object" && Object.prototype.toString.call(data.texts) === "[object Array]") items = data.texts;
  else if (data && typeof data === "object" && (data.title || data.text)) items = [data];
  if (!items) return null;
  var out = [];
  for (var i = 0; i < items.length; i++) {
    var b = bookingFromFeedItem(items[i], nowMs);
    if (b) out.push(b);
  }
  return out;
}

async function syncFeedIfConfigured(nowMs, force) {
  var url = feedUrl();
  if (!url) return false;
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var state = readFeedSyncState();
  if (!force && state.lastSyncMs && now - state.lastSyncMs >= 0 && now - state.lastSyncMs < FEED_MIN_INTERVAL_MS) {
    return false;
  }
  try {
    var req = new Request(url);
    req.timeoutInterval = 15;
    var data;
    try {
      data = await req.loadJSON();
    } catch (e1) {
      var raw = await req.loadString();
      data = JSON.parse(raw);
    }
    var remote = parseFeedPayload(data, now);
    if (remote === null) throw new Error("알아볼 수 없는 피드 형식");
    var current = readBookings();
    var locals = current.filter(function (b) { return b.source !== "feed"; });
    writeBookings(locals.concat(remote));
    writeFeedSyncState({ lastSyncMs: Date.now(), ok: true, count: remote.length });
    return true;
  } catch (e) {
    writeFeedSyncState({ lastSyncMs: Date.now(), ok: false, error: String(e && e.message ? e.message : e) });
    return false;
  }
}

// ---------------------------------------------------------------------------
// 7-C. 단축어 자동화(메시지 수신 → 즉시 실행) 입력 처리
// ---------------------------------------------------------------------------

function extractTextFromShortcutUrl(u) {
  if (u == null) return "";
  var s = typeof u === "string" ? u : (u.absoluteString ? String(u.absoluteString) : String(u));
  var m = s.match(/[?&](?:text|body|msg|message)=([^&#]+)/i);
  if (m) {
    try {
      return decodeURIComponent(m[1].replace(/\+/g, " "));
    } catch (e) {
      return m[1];
    }
  }
  return "";
}

function collectShortcutInput(v, out) {
  if (v == null) return;
  if (typeof v === "string") {
    var s = v.trim();
    if (!s) return;
    var fromUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? extractTextFromShortcutUrl(s) : "";
    out.push(fromUrl || s);
    return;
  }
  if (Object.prototype.toString.call(v) === "[object Array]") {
    for (var i = 0; i < v.length; i++) collectShortcutInput(v[i], out);
    return;
  }
  if (typeof v === "object") {
    var keys = ["text", "body", "content", "message"];
    for (var k = 0; k < keys.length; k++) {
      if (typeof v[keys[k]] === "string" && v[keys[k]].trim()) {
        out.push(v[keys[k]]);
        return;
      }
    }
    if (typeof v.url === "string") {
      var t = extractTextFromShortcutUrl(v.url);
      if (t) out.push(t);
      return;
    }
    if (typeof v.absoluteString === "string") {
      var t2 = extractTextFromShortcutUrl(v.absoluteString);
      if (t2) out.push(t2);
    }
  }
}

function normalizeShortcutInputs() {
  var out = [];
  try {
    if (typeof args === "undefined" || !args) return out;
    if (args.shortcutParameter != null) collectShortcutInput(args.shortcutParameter, out);
    if (Object.prototype.toString.call(args.plainTexts) === "[object Array]") {
      for (var i = 0; i < args.plainTexts.length; i++) collectShortcutInput(args.plainTexts[i], out);
    }
    if (Object.prototype.toString.call(args.urls) === "[object Array]") {
      for (var j = 0; j < args.urls.length; j++) collectShortcutInput(args.urls[j], out);
    }
  } catch (e) {}
  return out;
}

// 알림 없이 조용히 파싱 → 저장. 같은 예매(제목+시작시각)는 중복 저장하지 않고 갱신한다.
async function autoImportFromShortcut(nowMs) {
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  var texts = normalizeShortcutInputs();
  var added = 0;
  var last = null;
  for (var i = 0; i < texts.length; i++) {
    var parsed = parseBookingText(texts[i], now);
    if (!parsed) continue;
    var booking = bookingFromParsed(parsed, now, "shortcut");
    var saved = readBookings();
    var dup = -1;
    for (var k = 0; k < saved.length; k++) {
      if (saved[k].title === booking.title && saved[k].startMs === booking.startMs) { dup = k; break; }
    }
    if (dup >= 0) {
      booking.id = saved[dup].id || booking.id;
      saved[dup] = booking;
    } else {
      saved.push(booking);
    }
    writeBookings(saved);
    added++;
    last = booking;
  }
  return { added: added, booking: last };
}

// ---------------------------------------------------------------------------
// 8. 실행
// ---------------------------------------------------------------------------

async function main() {
  var nowMs = Date.now();

  if (config.runsInWidget) {
    await syncFeedIfConfigured(nowMs, false);
    var list = await loadAllBookingsForDisplay(nowMs);
    var target = pickTarget(list, nowMs);
    var family = config.widgetFamily || "medium";
    Script.setWidget(buildWidget(family, target, nowMs));
    Script.complete();
    return;
  }

  // 단축어 자동화(메시지 수신 → 즉시 실행)에서 텍스트·URL 을 넘겨 실행한 경우: 알림 없이 조용히 등록
  var shortcutTexts = normalizeShortcutInputs();
  if (shortcutTexts.length > 0) {
    var imported = await autoImportFromShortcut(nowMs);
    if (imported.added === 0) {
      try {
        console.log("이번주극장: 단축어 입력에서 예매 내역을 찾지 못했어요. " + String(shortcutTexts[0]).slice(0, 80));
      } catch (e) {}
    }
    Script.complete();
    return;
  }

  // Scriptable 앱에서 직접 실행한 경우: 피드가 설정돼 있으면 먼저 동기화
  if (feedUrl()) {
    await syncFeedIfConfigured(nowMs, false);
  }

  var alert = new Alert();
  alert.title = "이번주극장";
  alert.addAction("📋 클립보드 예매 내역으로 바로 등록");
  alert.addAction("✏️ 직접 영화 시간 입력");
  alert.addAction("🧪 테스트용 샘플 1건 체험하기");
  alert.addAction("🗑️ 저장된 예매 삭제");
  alert.addAction("👀 위젯 미리보기");
  alert.addCancelAction("닫기");
  var idx = await alert.presentSheet();
  if (idx === 0) await actionAddFromClipboard();
  else if (idx === 1) await actionAddManual();
  else if (idx === 2) await actionAddSample();
  else if (idx === 3) await actionDeleteBooking();
  else if (idx === 4) await actionPreview();
  Script.complete();
}

// Node/테스트 환경(module.exports 있음)에서는 main()을 자동 실행하지 않는다.
// Scriptable 앱에서는 module이 없으므로 바로 main()이 실행된다.
if (typeof module !== "undefined" && module && module.exports) {
  module.exports = {
    parseBookingText: parseBookingText,
    bookingFromParsed: bookingFromParsed,
    pickTarget: pickTarget,
    buildWidget: buildWidget,
    buildEmpty: buildEmpty,
    readBookings: readBookings,
    writeBookings: writeBookings,
    sampleBooking: sampleBooking,
    actionAddSample: actionAddSample,
    loadAllBookingsForDisplay: loadAllBookingsForDisplay,
    actionAddFromClipboard: actionAddFromClipboard,
    actionAddManual: actionAddManual,
    actionDeleteBooking: actionDeleteBooking,
    main: main,
    fmtDur: fmtDur,
    shortDur: shortDur,
    progressBar: progressBar,
    summaryText: summaryText,
    feedUrl: feedUrl,
    parseFeedPayload: parseFeedPayload,
    syncFeedIfConfigured: syncFeedIfConfigured,
    normalizeShortcutInputs: normalizeShortcutInputs,
    autoImportFromShortcut: autoImportFromShortcut,
    STORE_FILE: STORE_FILE,
    GREEN: GREEN
  };
} else {
  main();
}
