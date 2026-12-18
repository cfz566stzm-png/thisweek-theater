#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
이번주극장 — 1 Service = 1 Page 정적 사이트 빌더
사용법: python3 build.py
출력: ./docs (GitHub Pages /docs 루트)
"""
import os, json, html, re, shutil, datetime
from urllib.parse import quote, urlencode

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
ASSETS = os.path.join(ROOT, "assets")
OUT = os.path.join(ROOT, "docs")

BASE = "https://cfz566stzm-png.github.io/thisweek-theater/"
SITE = "이번주극장"
SITE_SUB = "THIS WEEK'S THEATER"
TODAY = "2026-12-18"
WEEK_SLUG = "2026-w51"
WEEK_RANGE = "2026.12.14 – 12.20"
LAST_MOD = "2026-12-18"
ASSET_V = "20261218c"   # 자산 URL 버전 — 서비스 워커·브라우저 캐시를 확실히 갱신한다
REPO_URL = "https://github.com/cfz566stzm-png/thisweek-theater"

REGIONS = [
    {"slug": "seoul", "label": "서울", "full": "서울특별시", "title": "서울 영화관",
     "blurb": "용산·코엑스·월드타워·영등포 등 서울 16곳의 스크린·좌석·주소와 공식 예매 링크를 정리했습니다."},
    {"slug": "gyeonggi", "label": "경기", "full": "경기도", "title": "경기 영화관",
     "blurb": "하남스타필드·소풍·의정부·평촌·오리·일산 등 경기 10곳. 수도권 외곽과 신도시 극장을 함께 담았습니다."},
    {"slug": "chungnam", "label": "충남·천안", "full": "충청남도", "title": "천안·충남 영화관",
     "blurb": "천안 7곳(터미널·펜타포트·청당·불당 등)과 아산·논산·공주·서산·당진까지 충남 14곳입니다."},
    {"slug": "daejeon", "label": "대전", "full": "대전광역시", "title": "대전 영화관",
     "blurb": "대전터미널·대전신세계 아트앤사이언스·대전(백화점)·가오·탄방·센트럴·유성노은과 독립영화관 씨네인디U·아트시네마까지 12곳."},
    {"slug": "busan", "label": "부산", "full": "부산광역시", "title": "부산 영화관",
     "blurb": "서면·부산본점·광복·센텀시티·동래·아시아드·대연·부산극장까지 부산 8곳."},
]

# ---------------------------------------------------------------------------
# Load data
# ---------------------------------------------------------------------------
with open(os.path.join(DATA, "movies.json"), encoding="utf-8") as f:
    MOVIES = json.load(f)
# 장르 표기에서 UI에 노출되는 구분자 '/'를 '·'로 바꾼다 (예: 멜로/로맨스 → 멜로·로맨스)
for _m in MOVIES.values():
    if _m.get("genre"):
        _m["genre"] = _m["genre"].replace("/", "·")
with open(os.path.join(DATA, "theaters.json"), encoding="utf-8") as f:
    THEATERS = json.load(f)
with open(os.path.join(DATA, "boxoffice.json"), encoding="utf-8") as f:
    BO = json.load(f)
with open(os.path.join(DATA, "specials.json"), encoding="utf-8") as f:
    SPECIALS = json.load(f)
with open(os.path.join(DATA, "trailers.json"), encoding="utf-8") as f:
    TRAILERS = json.load(f)
with open(os.path.join(DATA, "card_motifs.json"), encoding="utf-8") as f:
    MOTIFS = json.load(f)

MANIFEST_NAME = "이번주극장"

SW_JS = r"""/* 이번주극장 service worker — 앱처럼 오프라인에서도 열립니다 */
const CACHE = "ibk-shell-v5";
const CORE = [
  "./index.html",
  "./assets/style.css",
  "./assets/app.js",
  "./assets/site.js",
  "./assets/search.js",
  "./assets/motion.js",
  "./assets/calendar.js",
  "./assets/logo.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(CORE.map((url) => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 페이지 문서: 네트워크 우선(새 콘텐츠 즉시 반영), 실패 시 캐시·홈으로
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
    );
    return;
  }
  // 정적 자산: 캐시 우선
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
"""

# 공식 모바일 웹 진입 주소 (2026-12-18 실제 접속 확인)
# CGV: m.cgv.co.kr → https://cgv.co.kr/ 로 리다이렉트되는 모바일 우선 사이트
# 롯데시네마·메가박스: m.* 도메인 없이 www 반응형 사이트를 그대로 사용(별도 주소 없음)
MOBILE_BOOKING = {"CGV": "https://cgv.co.kr/"}

KICKER_KO = {
    "NEW THIS WEEK": "이번 주 개봉",
    "RE-RELEASE": "재개봉",
    "CHRISTMAS WEEK": "크리스마스 주간",
    "MARATHON": "이어 보기",
    "FAMILY": "가족 영화",
    "LOCAL · INDIE": "독립·예술영화관",
    "GUIDE": "관람 팁",
}


def e(s):
    return html.escape(str(s if s is not None else ""), quote=True)


TH_BY_CODE = {t["code"]: t for t in THEATERS}
MV_BY_CODE = MOVIES

# title lookup for box office rows
def _norm_title(s):
    return re.sub(r"\s+", "", (s or "").replace("│", "ㅣ"))


TITLE_TO_CODE = {_norm_title(m["title"]): c for c, m in MOVIES.items()}
TITLE_TO_CODE["임영웅ㅣ아임히어로더스타디움2"] = "20268264"

# Daily box office lookup for movies
DAILY_BY_TITLE = {}
for r in BO["dailyTop40"]:
    DAILY_BY_TITLE[_norm_title(r["title"])] = r

# Week featured picks (editorial, grounded in 12.17 KOBIS daily data)
HOME_PICKS = [
    ("20250808", "일별 1위 · 37만 5,506명", "12.16 개봉 · 149분 · IMAX·4D"),
    ("20262701", "일별 2위 · 7만 3,536명", "12.16 개봉 · 150분 · IMAX 포함"),
    ("20050082", "재개봉\u00a0클래식 · 337명", "미셸 공드리 · 107분 · 15세"),
]

# Ordered movie list: by daily rank, then upcoming/release date
def movie_sort_key(m):
    return (
        0 if m["dailyRank"] else 1,
        m["dailyRank"] or 999,
        m["releaseDate"] or "9999-99-99",
        m["title"],
    )

MOVIES_ORDERED = sorted(MOVIES.values(), key=movie_sort_key)

# 데이터에 실제로 존재하는 상영 포맷과 편수 (포맷 필터 공용)
FORMAT_COUNTS = {}
for _m in MOVIES.values():
    for _f in (_m.get("formats") or []):
        FORMAT_COUNTS[_f] = FORMAT_COUNTS.get(_f, 0) + 1
FORMAT_FILTERS = (["2D"] if "2D" in FORMAT_COUNTS else []) + sorted(
    [f for f in FORMAT_COUNTS if f != "2D"], key=lambda f: (-FORMAT_COUNTS[f], f)
)


def format_filter_html(chips_id):
    chips = [f'<button class="fchip is-on" type="button" data-format="ALL" aria-pressed="true">전체 <b>{len(MOVIES)}</b></button>']
    for f in FORMAT_FILTERS:
        chips.append(
            f'<button class="fchip" type="button" data-format="{e(f)}" aria-pressed="false">{e(f)} <b>{FORMAT_COUNTS[f]}</b></button>'
        )
    return f'<div class="format-chips" id="{chips_id}" role="group" aria-label="상영 포맷 필터">{"".join(chips)}</div>'
THIS_WEEK_RELEASES = [MOVIES[c] for c in ["20250808", "20262701", "20265201", "20268911", "20269386"]]
UPCOMING = [MOVIES[c] for c in ["20249832", "20268588", "20264944"]]
CLASSICS = [MOVIES[c] for c in ["20050082", "20050314", "20167904", "20080071", "20030404", "20070670", "20133585", "20218904", "20156759"]]
LATER_DEC_RELEASES = [
    ("12.23 (수)", "지우러 가는 길", "드라마 · 한국"),
    ("12.23 (수)", "미망교실", "미스터리 · 한국"),
    ("12.23 (수)", "파더랜드", "드라마 · 영국"),
    ("12.24 (목)", "앵그리버드 3: 버드 아일랜드를 지켜라!", "애니메이션 · 미국"),
    ("12.30 (수)", "겨울날들", "드라마 · 한국"),
    ("12.30 (수)", "그래도, 사랑해.", "드라마 · 한국"),
    ("12.30 (수)", "글로리아!", "드라마 · 이탈리아"),
    ("12.30 (수)", "미스터리 택배", "다큐멘터리 · 노르웨이"),
    ("12.30 (수)", "신병 더 무비: 군병원에 귀신이 산다", "공포(호러) · 한국"),
    ("12.30 (수)", "실연당한 사람들을 위한 일곱 시 조찬모임", "드라마 · 한국"),
    ("12.30 (수)", "천사의 알", "애니메이션 · 일본"),
    ("12.31 (목)", "다시 시작", "드라마 · 한국"),
]

# ---------------------------------------------------------------------------
# Paths / small helpers
# ---------------------------------------------------------------------------
def movie_url(root, m_or_code):
    code = m_or_code if isinstance(m_or_code, str) else m_or_code["code"]
    return f"{root}movies/{MOVIES[code]['slug']}/"


def theater_url(root, t_or_code):
    code = t_or_code if isinstance(t_or_code, str) else t_or_code["code"]
    return f"{root}theaters/{code}/"


def region_url(root, slug):
    return f"{root}regions/{slug}/"


def special_url(root, slug):
    return f"{root}specials/{slug}/"


def week_url(root):
    return f"{root}week/{WEEK_SLUG}/"


def calendar_url(root):
    return f"{root}calendar/"


def cards_url(root, query=""):
    return f"{root}cards/{query}"


def movies_index_url(root):
    return f"{root}movies/"


def theaters_index_url(root):
    return f"{root}theaters/"


def about_url(root):
    return f"{root}about/"


def json_ld(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def tag_pill(tag, small=False):
    cls = "pill"
    if tag == "이번 주 개봉":
        cls += " pill-accent"
    elif tag == "재개봉·기념상영":
        cls += " pill-green"
    elif tag == "개봉 예정":
        cls += " pill-dark"
    return f'<span class="{cls}">{e(tag)}</span>'


def fmt_num(n):
    try:
        return f"{int(n):,}"
    except Exception:
        return str(n)


RATING_KO = {
    "전체관람가": "전체 관람가",
    "12세이상관람가": "12세 관람가",
    "15세이상관람가": "15세 관람가",
    "18세이상관람가": "18세 관람가",
    "청소년관람불가": "청소년 관람 불가",
}


def rating_display(r):
    s = (r or "").strip()
    if not s:
        return "등급 정보 없음"
    return RATING_KO.get(s, s)


def runtime_display(rt):
    mt = re.search(r"(\d+)\s*분", rt or "")
    if mt:
        return f"{int(mt.group(1))}분"
    return (rt or "—").strip() or "—"


def tidy_ko(s):
    """공공데이터 줄글 정리: 붙어 버린 문장·단어 경계에 공백을 넣는다."""
    if not s:
        return s
    # 마침표·쉼표 뒤에 바로 붙은 글자
    s = re.sub(r"(?<=[.!?])(?=[^\s\d.!?\u2026\u201d\u2019\u300d\u300f\u300b\u3009\u203a)\uff09\uff0e])", " ", s)
    s = re.sub(r"(?<=,)(?=[^\s\d])", " ", s)
    # 닫는 따옴표 뒤에 바로 이어지는 숫자
    s = re.sub(r"(?<=[\u201d\u2019\u300d\u300f])(?=\d)", " ", s)
    # 줄바꿈이 사라지며 붙여진 접속 부사
    glue = r"(마침내|그러나|그러자|그런데|그리고|어느 날)"
    for _ in range(3):
        s2 = re.sub(r"(?<=[가-힣])" + glue, r" \1", s)
        if s2 == s:
            break
        s = s2
    s = re.sub(r"\s{2,}", " ", s)
    return s.strip()


def fill_tile(kicker, title, desc, href, label="열기", sd=1, st=1, hide_t=False):
    """그리드 마지막 줄의 빈칸을 채우는 안내 타일."""
    cls = "card fill-tile" + (" hide-t" if hide_t else "")
    return (
        f'<a class="{cls}" href="{href}" style="--sd:{sd};--st:{st}">'
        f'<span class="ft-k">{e(kicker)}</span>'
        f'<span class="ft-t">{e(title)}</span>'
        f'<span class="ft-d">{e(desc)}</span>'
        f'<span class="link-arrow">{e(label)} →</span></a>'
    )


def grid_fill(items, cols, tile_fn):
    """items: list of html strings. 마지막 줄이 비면 tile_fn(hole_desktop, hole_tablet) 타일을 채운다."""
    n = len(items)
    r = n % cols
    if r == 0:
        return "".join(items)
    hole = cols - r
    tcols = 2 if cols in (3, 4) else cols
    r2 = n % tcols
    hole_t = 0 if r2 == 0 else tcols - r2
    return "".join(items) + tile_fn(hole, hole_t)


def format_youtube(query):
    return "https://www.youtube.com/results?search_query=" + quote(query)


# ---------------------------------------------------------------------------
# Official trailers (권리자·공식 채널이 업로드하고 임베드를 허용한 영상만)
# ---------------------------------------------------------------------------
def trailer_of(m_or_code):
    code = m_or_code["code"] if isinstance(m_or_code, dict) else m_or_code
    return TRAILERS.get(code)


def youtube_watch(vid):
    return "https://www.youtube.com/watch?v=" + vid


def trailer_play_button(m, extra_class=""):
    """Small ▶ 예고편 button used under movie cards."""
    t = trailer_of(m)
    if not t:
        return ""
    cls = ("trailer-btn " + extra_class).strip()
    return (
        f'<button class="{cls}" type="button" data-trailer="{e(t["videoId"])}"'
        f' data-trailer-movie="{e(m["title"])}" data-trailer-video="{e(t["title"])}"'
        f' data-trailer-channel="{e(t["channel"])}" data-trailer-channel-url="{e(t["channelUrl"])}"'
        f' aria-label="{e(m["title"])} 공식 예고편 재생"><span aria-hidden="true">▶</span> 예고편</button>'
    )


def trailer_player_html(m, root):
    """Click-to-load player for the movie detail page (no third-party request until pressed)."""
    t = trailer_of(m)
    search = format_youtube(f"{m['title']} 공식 예고편")
    if not t:
        return f"""
  <div class="trailer-empty">
    <div class="te-in">
      <span class="te-kicker">공식 예고편</span>
      <h3>{e(m['title'])} 예고편</h3>
      <p class="small muted" style="margin:8px 0 0;">공식 배급사 채널에서 임베드가 허용된 예고편을 확인하지 못했습니다. 아래에서 YouTube 공식 검색으로 바로 이동할 수 있어요.</p>
      <div class="btn-row" style="margin-top:14px;">
        <a class="btn btn-ghost btn-small" href="{e(search)}" target="_blank" rel="noopener">YouTube에서 ‘{e(m['title'])} 공식 예고편’ 검색 ↗</a>
      </div>
    </div>
  </div>"""
    return f"""
  <div class="trailer-player" data-trailer-player data-trailer="{e(t['videoId'])}" data-trailer-movie="{e(m['title'])}" data-trailer-video="{e(t['title'])}" data-trailer-channel="{e(t['channel'])}" data-trailer-channel-url="{e(t['channelUrl'])}">
    <button class="trailer-poster" type="button" aria-label="{e(m['title'])} 공식 예고편 재생">
      <span class="tp-badge">공식 예고편</span>
      <span class="tp-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.4v13.2c0 .8.9 1.3 1.6.9l10.2-6.6c.6-.4.6-1.4 0-1.8L9.6 4.5c-.7-.4-1.6.1-1.6.9Z"/></svg></span>
      <span class="tp-foot"><b>{e(t['channel'])}</b><span>{e(t['title'])}</span></span>
    </button>
    <div class="trailer-frame" data-trailer-frame hidden></div>
  </div>
  <p class="trailer-credit"><span class="tc-line"><a href="{e(t['channelUrl'])}" target="_blank" rel="noopener" title="{e(t['channel'])}">{e(t['channel'])}</a> 공식 채널 · <a href="{e(youtube_watch(t['videoId']))}" target="_blank" rel="noopener">YouTube에서 보기 ↗</a></span><span class="tc-sub">누르면 youtube-nocookie.com에서 재생 · 포스터 저장 안 함</span></p>"""


# ---------------------------------------------------------------------------
# Movie search index (영시미식 검색: 제목·영문명·감독·장르·초성 — 모든 페이지에 주입)
# ---------------------------------------------------------------------------
def art_of(code):
    return MOTIFS.get(code) or {
        "pattern": "stage", "palette": ["#1b2a4a", "#3a2b5c", "#0f1626"],
        "accent": "#a5b4fc", "motif": "영화", "hook": "", "keys": [],
    }


def search_data_json():
    rows = []
    for m in MOVIES_ORDERED:
        art = art_of(m["code"])
        t = TRAILERS.get(m["code"]) or {}
        rows.append({
            "c": m["code"], "s": m["slug"], "t": m["title"], "e": m["titleEn"],
            "g": m["genre"], "d": re.sub(r"\s*,\s*", ", ", (m.get("director") or "").strip()),
            "r": rating_display(m["rating"]), "rt": runtime_display(m["runtime"]),
            "f": (m.get("formats") or [])[:5], "tg": m["tag"],
            "rk": m.get("dailyRank"), "yr": m["year"],
            "mo": art["motif"], "hk": art["hook"], "kw": art["keys"],
            "p": art["palette"][0], "a": art["accent"],
            "v": t.get("videoId", ""), "vd": t.get("title", ""), "vc": t.get("channel", ""),
            "cu": t.get("channelUrl", ""),
        })
    return json.dumps({"movies": rows}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def search_overlay_html(root):
    return f"""
<div class="search-overlay" id="searchOverlay" hidden>
  <div class="so-bg" data-search-close></div>
  <div class="so-sheet" role="dialog" aria-modal="true" aria-labelledby="soTitle">
    <div class="so-search" data-msearch data-ms-uid="overlaySearch">
      <div class="so-bar">
        <span class="so-ico" aria-hidden="true">{SEARCH_ICON}</span>
        <input id="searchOverlayInput" class="so-input ms-input" type="search" inputmode="search" autocomplete="off" placeholder="영화 제목·감독·장르·초성 (예: 어벤져스, ㅇㅂㅈㅅ, 듄)" aria-label="영화 검색" aria-controls="searchOverlayList" aria-expanded="false" aria-autocomplete="list"/>
        <button class="so-close" type="button" data-search-close aria-label="검색 닫기">✕</button>
      </div>
      <div class="so-meta">
        <h2 class="sr-only" id="soTitle">영화 검색</h2>
        <p class="so-hint" id="searchOverlayHint">영화 {len(MOVIES)}편 — 제목·영문명·감독·장르·초성으로 바로 찾습니다.</p>
        <p class="so-keys"><kbd>↑</kbd><kbd>↓</kbd> 이동 <kbd>Enter</kbd> 열기 <kbd>Esc</kbd> 닫기</p>
      </div>
      <div class="so-list ms-list" id="searchOverlayList" data-ms-list role="listbox" aria-label="검색 결과" hidden></div>
    </div>
    <p class="so-foot tiny muted">선택하면 영화 상세·공식 예고편·캘린더 담기로 바로 이어집니다. 검색은 이 기기에서만 돌아가고 아무것도 전송하지 않습니다.</p>
  </div>
</div>"""


# ---------------------------------------------------------------------------
# Shared layout
# ---------------------------------------------------------------------------
NAV = [
    ("week", "이번 주 캘린더"),
    ("calendar", "내 캘린더"),
    ("movies", "영화"),
    ("theaters", "극장"),
    ("cards", "관람 카드"),
    ("about", "소개"),
]

# 섹션별 실제 페이지 (통합 뷰에서 ‘이 영역만 크게 보기’로 이어짐)
SECTION_PAGE = {
    "week": lambda root: week_url(root),
    "calendar": lambda root: calendar_url(root),
    "movies": lambda root: movies_index_url(root),
    "theaters": lambda root: theaters_index_url(root),
    "cards": lambda root: cards_url(root),
    "about": lambda root: about_url(root),
}

SEARCH_ICON = (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
    'stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/></svg>'
)

LOGO_SVG = (
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    '<rect x="2.6" y="4.6" width="18.8" height="14.8" rx="3.6" stroke="currentColor" stroke-width="2"/>'
    '<path d="M6.6 10h10.8M8.8 14h6.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    "</svg>"
)


def header_html(root, active, hub=False):
    links = []
    for key, label in NAV:
        cur = ' aria-current="page"' if key == active else ""
        links.append(
            f'<a class="nav-link" href="{root}#{key}" data-nav="{key}"{cur}>{e(label)}</a>'
        )
    ink = '<span class="nav-ink" aria-hidden="true" hidden></span>' if hub else ""
    return f"""
<header class="site-header" id="siteHeader" data-hub="{'1' if hub else '0'}">
  <div class="wrap header-in">
    <a class="brand" href="{root}index.html" aria-label="{SITE} 홈">
      <span class="brand-mark">{LOGO_SVG}</span>
      <span class="brand-name">{SITE}</span>
    </a>
    <nav class="nav" aria-label="주 메뉴" id="siteNav">{ink}{''.join(links)}</nav>
    <button class="icon-btn search-open" type="button" data-search-open aria-label="영화 검색 열기" title="영화 검색 (제목·감독·장르·초성)">
      {SEARCH_ICON}
    </button>
    <button class="theme-btn" id="themeToggle" type="button" aria-label="다크 모드로 전환" title="다크 모드로 전환">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5a8.6 8.6 0 1 0 10.9 10.9Z"/></svg>
    </button>
  </div>
</header>"""


def footer_html(root):
    return f"""
<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div>
        <div class="footer-brand">{SITE}</div>
        <p class="small muted" style="margin:0 0 10px;max-width:40ch;">이번 주 극장에서 뭐 볼지 한눈에 정리한 주간 영화 캘린더. 본 영화는 관람 카드로 남겨 친구와 나눠 보세요.</p>
        <p class="tiny muted" style="margin:0;">예매·결제를 대행하지 않는 독립 서비스입니다.<br/>포스터와 극장 로고는 사용하지 않습니다.</p>
      </div>
      <div>
        <h4>둘러보기</h4>
        <a href="{root}index.html">홈</a>
        <a href="{week_url(root)}">이번 주 극장 캘린더</a>
        <a href="{calendar_url(root)}">내 영화 캘린더</a>
        <a href="{cards_url(root)}">관람 카드 덱</a>
        <a href="{movies_index_url(root)}">영화 42편</a>
        <a href="{theaters_index_url(root)}">극장 60곳</a>
      </div>
      <div>
        <h4>지역 · 안내</h4>
        {''.join(f'<a href="{region_url(root, r["slug"])}">{e(r["title"])}</a>' for r in REGIONS)}
        <a href="{about_url(root)}">소개 · 데이터 출처</a>
        <a href="{REPO_URL}/issues" rel="noopener">의견·제보 보내기</a>
      </div>
    </div>
    <div class="footer-note">
      <p><strong>데이터 출처</strong> — 영화 정보·박스오피스·개봉 일정: 영화진흥위원회 KOBIS · 극장 정보: KOFIC 영화상영관정보·행정안전부 공공데이터 (2026-12-18 기준).</p>
      <p>이번주극장은 특정 극장사와 무관한 독립 서비스입니다. 상영시간표·회차·좌석·예매는 각 극장 공식 페이지를 이용해 주세요. 영화명·극장명은 각 권리자의 상표입니다.</p>
      <p>© 2026 {SITE} · 의견·정정 제보는 <a href="{REPO_URL}/issues" rel="noopener" style="text-decoration:underline">GitHub 이슈</a>로 받습니다.</p>
    </div>
  </div>
</footer>"""


def page_shell(*, path, title, desc, body, root, active, jsonld=None, body_class="", og_type="website", head_extra="", cal=False, hub=False):
    canonical = BASE + path
    full_title = title if SITE in title else f"{title} — {SITE}"
    ld = ""
    if jsonld is not None:
        arr = jsonld if isinstance(jsonld, list) else [jsonld]
        for obj in arr:
            ld += f'<script type="application/ld+json">{json_ld(obj)}</script>\n'
    cal_html = (calendar_modal_html(root) + calendar_widget_modal_html(root) + calendar_data_html(root)) if cal else ""
    cal_script = f'\n<script src="{root}assets/calendar.js?v={ASSET_V}" defer></script>' if cal else ""
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
<title>{e(full_title)}</title>
<meta name="description" content="{e(desc)}"/>
<link rel="canonical" href="{e(canonical)}"/>
<meta name="theme-color" content="#f2f4f6" media="(prefers-color-scheme: light)"/>
<meta name="theme-color" content="#101012" media="(prefers-color-scheme: dark)"/>
<meta property="og:site_name" content="{e(SITE)}"/>
<meta property="og:locale" content="ko_KR"/>
<meta property="og:type" content="{e(og_type)}"/>
<meta property="og:title" content="{e(full_title)}"/>
<meta property="og:description" content="{e(desc)}"/>
<meta property="og:url" content="{e(canonical)}"/>
<meta name="twitter:card" content="summary"/>
<meta name="twitter:title" content="{e(full_title)}"/>
<meta name="twitter:description" content="{e(desc)}"/>
<link rel="icon" type="image/svg+xml" href="{root}assets/logo.svg"/>
<link rel="icon" type="image/png" sizes="32x32" href="{root}assets/icons/favicon-32.png"/>
<link rel="apple-touch-icon" href="{root}assets/icons/apple-touch-icon.png"/>
<link rel="manifest" href="{root}manifest.webmanifest"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="default"/>
<meta name="apple-mobile-web-app-title" content="{e(MANIFEST_NAME)}"/>
<meta name="application-name" content="{e(MANIFEST_NAME)}"/>
<meta name="format-detection" content="telephone=no"/>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin/>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" crossorigin/>
<link rel="stylesheet" href="{root}assets/style.css?v={ASSET_V}"/>
{head_extra}{ld}<script type="application/json" id="searchData">{search_data_json()}</script></head>
<body{(' class="' + body_class + '"') if body_class else ''}{' data-hub="1"' if hub else ''}>
<a class="skip-link" href="#main">본문으로 건너뛰기</a>
{header_html(root, active, hub=hub)}
<main id="main">
{body}
</main>
{footer_html(root)}
{cal_html}
{trailer_modal_html()}
{search_overlay_html(root)}
{install_bar_html()}
<script src="{root}assets/app.js?v={ASSET_V}" defer></script>
<script src="{root}assets/site.js?v={ASSET_V}" defer></script>
<script src="{root}assets/search.js?v={ASSET_V}" defer></script>
<script src="{root}assets/motion.js?v={ASSET_V}" defer></script>{cal_script}
</body>
</html>"""


def crumbs(root, items):
    """items: list of (label, href or None)"""
    out = []
    for i, (label, href) in enumerate(items):
        if href:
            out.append(f'<a href="{href}">{e(label)}</a>')
        else:
            out.append(f'<span aria-current="page">{e(label)}</span>')
    return f'<nav class="crumbs wrap" aria-label="현재 위치">{"".join(out)}</nav>'


# ---------------------------------------------------------------------------
# Reusable cards
# ---------------------------------------------------------------------------
def trailer_modal_html():
    return """
<div class="trailer-modal" id="trailerModal" hidden>
  <div class="trailer-modal-bg" data-trailer-close></div>
  <div class="trailer-sheet" role="dialog" aria-modal="true" aria-labelledby="trailerModalTitle">
    <div class="trailer-sheet-head">
      <div style="min-width:0;">
        <h2 id="trailerModalTitle">공식 예고편</h2>
        <p class="tiny muted" id="trailerModalMeta" style="margin:4px 0 0;"></p>
      </div>
      <button class="cal-icon-btn" type="button" data-trailer-close aria-label="닫기">✕</button>
    </div>
    <div class="trailer-frame" id="trailerModalFrame"></div>
    <p class="tiny muted" id="trailerModalFoot" style="margin:10px 0 0;"></p>
  </div>
</div>"""


def install_bar_html():
    return """
<div class="install-bar" id="installBar" hidden>
  <div class="ib-text"><b>이번주극장을 홈 화면에</b><span id="installBarText">앱처럼 전체 화면으로 열어요.</span></div>
  <div class="ib-actions">
    <button class="ib-btn" type="button" id="installBarGo" hidden>설치</button>
    <button class="ib-close" type="button" id="installBarClose" aria-label="설치 안내 닫기">✕</button>
  </div>
</div>"""


def movie_card(m, root, show_syn=False, with_cal=True):
    aud = ""
    if m.get("dailyRank"):
        aud = f'<span>12.17 {m["dailyRank"]}위 · {fmt_num(m["dailyAudience"])}명</span>'
    elif m.get("tag") == "개봉 예정":
        aud = f'<span>{e(m["releaseDate"][5:])} 개봉 예정</span>'
    else:
        aud = f'<span>{e(rating_display(m["rating"]))}</span>'
    syn = f'<p class="syn">{e(tidy_ko(m["synopsis"])[:120])}…</p>' if (show_syn and m.get("synopsis")) else ""
    fmt_attr = f' data-formats="{e("|".join(m.get("formats") or []))}" data-code="{e(m["code"])}"'
    card = f"""<a class="card movie-card card-interactive" href="{movie_url(root, m)}"{fmt_attr}>
  <div class="top">{tag_pill(m["tag"])}<span class="genre">{e(m["genre"] or "영화")}</span></div>
  <h3>{e(m["title"])}</h3>
  <div class="en">{e(m["titleEn"])}</div>
  <div class="meta"><span>{e(m["releaseDate"] or "개봉일 미정")}</span><span>{e(runtime_display(m["runtime"]))}</span><span>{e(rating_display(m["rating"]))}</span></div>
  {syn}
  <div class="foot">{aud}<span class="link-arrow" aria-hidden="true">보기 →</span></div>
</a>"""
    if not with_cal:
        return card
    tbtn = trailer_play_button(m)
    return f"""<div class="movie-item"{fmt_attr}>{card}
  <div class="card-actions">{tbtn}<button class="cal-add-btn" type="button" data-cal-movie="{e(m["code"])}" aria-label="{e(m["title"])} 캘린더에 담기"><span aria-hidden="true">＋</span> 캘린더에 담기</button></div>
</div>"""


def movie_card_mini(m, root):
    fmt_attr = f' data-formats="{e("|".join(m.get("formats") or []))}" data-code="{e(m["code"])}"'
    return f"""<a class="card movie-card card-interactive" href="{movie_url(root, m)}"{fmt_attr}>
  <div class="top">{tag_pill(m["tag"])}<span class="genre">{e(m["genre"] or "영화")}</span></div>
  <h3>{e(m["title"])}</h3>
  <div class="meta"><span>{e(m["releaseDate"] or "—")}</span><span>{e(runtime_display(m["runtime"]))}</span></div>
  <div class="foot"><span>{e(m["director"])}</span><span class="link-arrow" aria-hidden="true">→</span></div>
</a>"""


def rank_list(rows, root, limit=10, show_share=False):
    rows = rows[:limit]
    out = ['<ol class="rank-list">']
    for r in rows:
        n = _norm_title(r["title"])
        code = TITLE_TO_CODE.get(n)
        inner = f"""<span class="rk">{r["rank"]:02d}</span>
    <span><span class="ti">{e(r["title"])}</span><br/><span class="su">{e(r["releaseDate"] or "개봉일 미기재")}{(" · " + e(r["change"])) if r.get("change") and r["change"] not in ("동일",) else ""}</span></span>
    <span class="aud"><b>{fmt_num(r["audience"])}명</b><span>누적 {fmt_num(r["cumAudience"])}{(" · " + e(r["share"])) if show_share else ""}</span></span>"""
        if code:
            out.append(f'<li><a class="rank-row {"top" if r["rank"]<=3 else ""}" href="{movie_url(root, code)}">{inner}</a></li>')
        else:
            out.append(f'<li><div class="rank-row {"top" if r["rank"]<=3 else ""}">{inner}</div></li>')
    out.append("</ol>")
    return "".join(out)


def theater_card(t, root):
    return f"""<a class="card theater-card card-interactive" href="{theater_url(root, t)}">
  <div class="row1"><h3>{e(t["name"])}</h3><span class="pill">{e(t["district"])}</span></div>
  <div class="addr">{e(t["address"])}</div>
  <div class="nums"><span class="chip">{t["screens"]}관</span><span class="chip">{fmt_num(t["seats"])}석</span><span class="chip">{e(t["chain"])}</span></div>
  <div class="foot"><span class="muted">{e(t["region"])}</span><span class="link-arrow" aria-hidden="true">극장 정보 →</span></div>
</a>"""


def region_card(r, root):
    ts = [t for t in THEATERS if t["regionSlug"] == r["slug"]]
    screens = sum(t["screens"] for t in ts)
    seats = sum(t["seats"] for t in ts)
    return f"""<a class="card region-card card-interactive" href="{region_url(root, r["slug"])}">
  <span class="sub">{e(r["full"])} · {len(ts)}곳</span>
  <span class="name">{e(r["label"])}</span>
  <span class="stat"><span>스크린 <b>{screens}</b></span><span>좌석 <b>{fmt_num(seats)}</b></span><span class="link-arrow" aria-hidden="true">→</span></span>
</a>"""


def special_card(s, root):
    b = s.get("band", ["#1b2a4a", "#0f1626"])
    cnt = len(s.get("movieCodes", []))
    foot = f"{cnt}편 큐레이션" if cnt else f'가이드 {len(s.get("sections", []))}개'
    return f"""<a class="card special-card card-interactive" href="{special_url(root, s["slug"])}">
  <div class="special-band" style="background:linear-gradient(135deg,{b[0]},{b[1]})"></div>
  <div class="body">
    <span class="kick">{e(KICKER_KO.get(s["kicker"], s["kicker"]))}</span>
    <h3>{e(s["title"])}</h3>
    <p>{e(s["short"])}</p>
    <div class="foot"><span>{e(foot)}</span><span class="link-arrow" aria-hidden="true">읽기 →</span></div>
  </div>
</a>"""


# ---------------------------------------------------------------------------
# MY MOVIE CALENDAR — data, modal, widget
# ---------------------------------------------------------------------------
CAL_FORMATS = ["2D", "IMAX", "4DX", "ScreenX", "Dolby Cinema", "리클라이너", "3D", "기타"]

# Scriptable 위젯 원본 코드 — __SCHEDULES__ 자리에 내 캘린더 일정 JSON이 들어간다
WIDGET_JS_TEMPLATE = r"""// ===========================================================================
// 이번주극장 — 남은 영화 시간 위젯 (iPhone Scriptable)
// ---------------------------------------------------------------------------
// 1. App Store에서 무료 앱 "Scriptable" 설치
// 2. Scriptable에서 + 를 눌러 새 스크립트를 만들고, 아래 코드를 모두 붙여넣기
// 3. 홈 화면·잠금화면을 길게 눌러 위젯 추가 → Scriptable 선택 → 이 스크립트 지정
//    · 홈 화면: 소형(Small) · 중형(Medium)
//    · 잠금화면: 사각(Rectangular) · 한 줄(Inline) · 원형(Circular)
//
// SCHEDULES에는 «이번주극장» 내 캘린더에서 내보낸 영화 일정이 들어 있어요.
// 아이폰 기본 캘린더에 추가한 "[영화] …" 일정을 자동으로 읽게 하려면 아래
// USE_APPLE_CALENDAR를 true로 바꾸세요. (Scriptable의 CalendarEvent.between 사용)
// ===========================================================================

const USE_APPLE_CALENDAR = false; // true: 아이폰 캘린더의 [영화] 일정 자동 읽기
const CALENDAR_DAYS = 21;         // 캘린더에서 며칠 앞까지 찾을지
const GREEN = "#00A862";
const SITE_URL = "https://cfz566stzm-png.github.io/thisweek-theater/calendar/";

// «이번주극장» 내 캘린더 일정 (start는 한국 시간 ISO)
const SCHEDULES = __SCHEDULES__;

// ---------------------------------------------------------------------------
// 1. 일정 불러오기
// ---------------------------------------------------------------------------
function fromSchedules() {
  const out = [];
  for (const s of SCHEDULES) {
    const startMs = new Date(s.start).getTime();
    if (isNaN(startMs)) continue;
    out.push({
      title: s.title || "영화",
      startMs: startMs,
      runtimeMin: s.runtimeMin > 0 ? s.runtimeMin : 120,
      theater: s.theater || "",
      format: s.format || "",
    });
  }
  return out;
}

async function fromAppleCalendar() {
  if (typeof CalendarEvent === "undefined") return [];
  const now = Date.now();
  const from = new Date(now - 6 * 3600 * 1000);
  const to = new Date(now + CALENDAR_DAYS * 24 * 3600 * 1000);
  let events = [];
  try {
    events = await CalendarEvent.between(from, to);
  } catch (e) {
    return [];
  }
  const out = [];
  for (const ev of events) {
    if (!ev || ev.isAllDay) continue;
    const title = String(ev.title || "");
    const notes = String(ev.notes || "");
    const calTitle = ev.calendar && ev.calendar.title ? String(ev.calendar.title) : "";
    const isMovie = title.indexOf("[영화]") >= 0 || notes.indexOf("이번주극장") >= 0 || calTitle.indexOf("이번주극장") >= 0;
    if (!isMovie) continue;
    const st = ev.startDate instanceof Date ? ev.startDate : new Date(ev.startDate);
    const en = ev.endDate instanceof Date ? ev.endDate : new Date(ev.endDate);
    if (isNaN(st.getTime())) continue;
    let runtimeMin = Math.round((en.getTime() - st.getTime()) / 60000);
    if (!(runtimeMin > 0)) runtimeMin = 149;
    const cleanTitle = title.replace("[영화]", "").trim() || "영화";
    const locParts = String(ev.location || "").split("·").map(function (x) { return x.trim(); }).filter(Boolean);
    const theater = locParts.length ? locParts[locParts.length - 1] : "";
    const fmtMatch = notes.match(/포맷:\s*([^\n]+)/);
    const format = fmtMatch ? fmtMatch[1].trim() : "";
    out.push({ title: cleanTitle, startMs: st.getTime(), runtimeMin: runtimeMin, theater: theater, format: format });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. 가장 가까운 영화 고르기 (상영 중 우선 → 다음 상영)
// ---------------------------------------------------------------------------
function pickTarget(list, nowMs) {
  let playing = null;
  let next = null;
  for (const s of list) {
    const endMs = s.startMs + s.runtimeMin * 60000;
    if (nowMs >= s.startMs && nowMs < endMs) {
      if (!playing || endMs < playing.startMs + playing.runtimeMin * 60000) playing = s;
    } else if (s.startMs > nowMs) {
      if (!next || s.startMs < next.startMs) next = s;
    }
  }
  const t = playing || next;
  if (!t) return null;
  const startMs = t.startMs;
  const endMs = startMs + t.runtimeMin * 60000;
  let state = "before";
  if (nowMs >= endMs) state = "done";
  else if (nowMs >= startMs) state = "playing";
  const pct = state === "playing" ? Math.max(0, Math.min(100, Math.round(((nowMs - startMs) / (endMs - startMs)) * 100))) : 0;
  return {
    title: t.title,
    startMs: startMs,
    endMs: endMs,
    runtimeMin: t.runtimeMin,
    theater: t.theater,
    format: t.format,
    state: state,
    pct: pct,
  };
}

function fmtDur(ms) {
  const mins = Math.max(1, Math.ceil(ms / 60000));
  if (mins >= 1440) {
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    return d + "일 " + h + "시간";
  }
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h + "시간 " + m + "분";
  }
  return mins + "분";
}

function shortDur(ms) {
  const mins = Math.max(1, Math.ceil(ms / 60000));
  if (mins >= 1440) return Math.floor(mins / 1440) + "일";
  if (mins >= 60) return Math.floor(mins / 60) + "시간";
  return mins + "분";
}

function progressBar(pct) {
  const slots = 6;
  const filled = Math.max(0, Math.min(slots, Math.round((pct / 100) * slots)));
  let bar = "";
  for (let i = 0; i < slots; i++) bar += i < filled ? "█" : "░";
  return bar + " " + pct + "%";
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

function startLabel(t) {
  const d = new Date(t.startMs);
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  const hh = d.getHours();
  const mm = d.getMinutes();
  return (d.getMonth() + 1) + "." + d.getDate() + " (" + wd + ") " + (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
}

function placeLine(t) {
  const parts = [];
  if (t.theater) parts.push(t.theater);
  if (t.format) parts.push(t.format);
  return parts.join(" · ");
}

function refreshDate(t, nowMs) {
  const nextChange = t.state === "playing" ? t.endMs : t.startMs;
  const at = Math.min(nextChange, nowMs + 60 * 1000);
  return new Date(at + 1000);
}

// ---------------------------------------------------------------------------
// 3. 위젯 그리기 — 소형 · 중형 · 잠금화면
// ---------------------------------------------------------------------------
function buildEmpty(family) {
  const w = new ListWidget();
  if (family === "accessoryInline") {
    w.addText("이번주극장 · 예정된 영화 없음");
    return w;
  }
  if (family === "accessoryRectangular" || family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const t = w.addText("예정된 영화가 없어요");
    t.font = Font.semiboldSystemFont(family === "accessoryCircular" ? 11 : 13);
    t.minimumScaleFactor = 0.6;
    return w;
  }
  w.backgroundColor = new Color(GREEN);
  w.setPadding(14, 14, 14, 14);
  const k = w.addText("이번주극장");
  k.font = Font.semiboldSystemFont(10);
  k.textColor = new Color("#FFFFFF", 0.8);
  w.addSpacer(6);
  const m = w.addText("예정된 영화가 없어요");
  m.font = Font.boldSystemFont(family === "medium" ? 17 : 15);
  m.textColor = new Color("#FFFFFF");
  m.minimumScaleFactor = 0.7;
  w.addSpacer(4);
  const h = w.addText("«이번주극장» 내 캘린더에 영화를 담아 보세요");
  h.font = Font.regularSystemFont(10);
  h.textColor = new Color("#FFFFFF", 0.8);
  w.addSpacer();
  return w;
}

function buildSmall(t, nowMs) {
  const w = new ListWidget();
  w.backgroundColor = new Color(GREEN);
  w.setPadding(14, 14, 14, 14);
  w.url = SITE_URL;

  const kick = w.addText(t.state === "playing" ? "상영 중" : "이번주극장");
  kick.font = Font.semiboldSystemFont(10);
  kick.textColor = new Color("#FFFFFF", 0.82);
  kick.lineLimit = 1;

  w.addSpacer(4);
  const title = w.addText(t.title);
  title.font = Font.boldSystemFont(16);
  title.textColor = new Color("#FFFFFF");
  title.lineLimit = 2;
  title.minimumScaleFactor = 0.65;

  w.addSpacer(2);
  const place = w.addText(placeLine(t) || startLabel(t));
  place.font = Font.mediumSystemFont(10);
  place.textColor = new Color("#FFFFFF", 0.82);
  place.lineLimit = 1;
  place.minimumScaleFactor = 0.65;

  w.addSpacer();

  const k = w.addText(stateKicker(t));
  k.font = Font.semiboldSystemFont(10);
  k.textColor = new Color("#FFFFFF", 0.82);
  k.lineLimit = 1;

  const v = w.addText(stateValue(t, nowMs));
  v.font = Font.boldSystemFont(20);
  v.textColor = new Color("#FFFFFF");
  v.lineLimit = 1;
  v.minimumScaleFactor = 0.5;

  if (t.state === "playing") {
    w.addSpacer(2);
    const bar = w.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(9);
    bar.textColor = new Color("#FFFFFF", 0.92);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
  } else {
    w.addSpacer(2);
    const when = w.addText(startLabel(t) + " 시작");
    when.font = Font.mediumSystemFont(9);
    when.textColor = new Color("#FFFFFF", 0.78);
    when.lineLimit = 1;
    when.minimumScaleFactor = 0.65;
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildMedium(t, nowMs) {
  const w = new ListWidget();
  w.backgroundColor = new Color(GREEN);
  w.setPadding(16, 16, 16, 16);
  w.url = SITE_URL;

  const row = w.addStack();
  row.layoutHorizontally();

  const left = row.addStack();
  left.layoutVertically();
  const mixed = left.addText("이번주극장");
  mixed.font = Font.semiboldSystemFont(10);
  mixed.textColor = new Color("#FFFFFF", 0.82);
  left.addSpacer(4);
  const title = left.addText(t.title);
  title.font = Font.boldSystemFont(17);
  title.textColor = new Color("#FFFFFF");
  title.lineLimit = 2;
  title.minimumScaleFactor = 0.6;
  left.addSpacer(4);
  const place = left.addText(placeLine(t));
  place.font = Font.mediumSystemFont(11);
  place.textColor = new Color("#FFFFFF", 0.85);
  place.lineLimit = 1;
  place.minimumScaleFactor = 0.65;
  const when = left.addText(startLabel(t) + " 시작");
  when.font = Font.mediumSystemFont(11);
  when.textColor = new Color("#FFFFFF", 0.85);
  when.lineLimit = 1;

  row.addSpacer();

  const right = row.addStack();
  right.layoutVertically();
  const rk = right.addText(stateKicker(t));
  rk.font = Font.semiboldSystemFont(10);
  rk.textColor = new Color("#FFFFFF", 0.82);
  rk.lineLimit = 1;
  rk.rightAlignText();
  right.addSpacer(2);
  const rv = right.addText(stateValue(t, nowMs));
  rv.font = Font.boldSystemFont(24);
  rv.textColor = new Color("#FFFFFF");
  rv.lineLimit = 1;
  rv.minimumScaleFactor = 0.5;
  rv.rightAlignText();
  if (t.state === "playing") {
    right.addSpacer(3);
    const bar = right.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(11);
    bar.textColor = new Color("#FFFFFF", 0.92);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
    bar.rightAlignText();
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryRectangular(t, nowMs) {
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  w.url = SITE_URL;

  const k = w.addText("이번주극장 · " + (t.state === "playing" ? "상영 중" : "시작까지"));
  k.font = Font.semiboldSystemFont(11);
  k.lineLimit = 1;
  k.minimumScaleFactor = 0.7;

  const title = w.addText(t.title);
  title.font = Font.boldSystemFont(15);
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.6;

  const line = w.addText(t.state === "playing"
    ? "종료까지 " + fmtDur(t.endMs - nowMs) + " 남음"
    : "시작까지 " + fmtDur(t.startMs - nowMs) + " 남음");
  line.font = Font.semiboldSystemFont(13);
  line.lineLimit = 1;
  line.minimumScaleFactor = 0.65;

  if (t.state === "playing") {
    const bar = w.addText(progressBar(t.pct));
    bar.font = Font.regularMonospacedSystemFont(10);
    bar.lineLimit = 1;
    bar.minimumScaleFactor = 0.65;
  } else {
    const place = w.addText(placeLine(t) || startLabel(t));
    place.font = Font.mediumSystemFont(10);
    place.lineLimit = 1;
    place.minimumScaleFactor = 0.65;
  }
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryInline(t, nowMs) {
  const w = new ListWidget();
  w.url = SITE_URL;
  const text = w.addText(t.state === "playing"
    ? "🎬 " + t.title + " · 종료까지 " + fmtDur(t.endMs - nowMs)
    : "🎬 " + t.title + " · 시작까지 " + fmtDur(t.startMs - nowMs));
  text.lineLimit = 1;
  w.refreshAfterDate = refreshDate(t, nowMs);
  return w;
}

function buildAccessoryCircular(t, nowMs) {
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  w.url = SITE_URL;
  const a = w.addText("🎬");
  a.font = Font.regularSystemFont(13);
  a.centerAlignText();
  const b = w.addText(t.state === "playing"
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
// 4. 실행
// ---------------------------------------------------------------------------
async function main() {
  const nowMs = Date.now();
  let list = [];
  if (USE_APPLE_CALENDAR) {
    list = await fromAppleCalendar();
  }
  if (!list.length) list = fromSchedules();
  const target = pickTarget(list, nowMs);

  if (config.runsInWidget) {
    const family = config.widgetFamily || "medium";
    Script.setWidget(buildWidget(family, target, nowMs));
  } else {
    const alert = new Alert();
    alert.title = "이번주극장 위젯";
    alert.message = target ? target.title + " · " + stateLine(target, nowMs) : "예정된 영화가 없어요";
    alert.addAction("소형 (Small)");
    alert.addAction("중형 (Medium)");
    alert.addAction("잠금화면 사각 (Rectangular)");
    alert.addAction("잠금화면 한 줄 (Inline)");
    alert.addAction("잠금화면 원형 (Circular)");
    alert.addCancelAction("닫기");
    const idx = await alert.presentSheet();
    if (idx === 0) await buildWidget("small", target, nowMs).presentSmall();
    else if (idx === 1) await buildWidget("medium", target, nowMs).presentMedium();
    else if (idx === 2) await buildWidget("accessoryRectangular", target, nowMs).presentAccessoryRectangular();
    else if (idx === 3) await buildWidget("accessoryInline", target, nowMs).presentAccessoryInline();
    else if (idx === 4) await buildWidget("accessoryCircular", target, nowMs).presentAccessoryCircular();
  }
  Script.complete();
}

main();
"""


def runtime_minutes(m_or_code):
    m = m_or_code if isinstance(m_or_code, dict) else MOVIES.get(m_or_code, {})
    mt = re.search(r"(\d+)\s*분", (m.get("runtime") or ""))
    return int(mt.group(1)) if mt else 120


def cal_movie_options(selected=""):
    out = ['<option value="__custom">＋ 영화 직접 입력</option>']
    for tag in TAG_ORDER:
        ms = [x for x in MOVIES_ORDERED if x["tag"] == tag]
        if not ms:
            continue
        opts = "".join(
            f'<option value="{e(x["code"])}"{" selected" if x["code"] == selected else ""}>{e(x["title"])} ({e(x["year"])})</option>'
            for x in ms
        )
        out.append(f'<optgroup label="{e(tag)}">{opts}</optgroup>')
    return "".join(out)


def calendar_data_html(root):
    payload = {
        "root": root,
        "today": TODAY,
        "weekStart": "2026-12-14",
        "weekEnd": "2026-12-20",
        "weekLabel": "12.14–12.20",
        "formats": CAL_FORMATS,
        "regions": [{"slug": r["slug"], "label": r["label"], "full": r["full"]} for r in REGIONS],
        "movies": [
            {"code": m["code"], "title": m["title"], "year": m["year"], "genre": m["genre"],
             "rating": m["rating"], "runtimeMin": runtime_minutes(m), "formats": m.get("formats") or [],
             "tag": m["tag"], "slug": m["slug"]}
            for m in MOVIES_ORDERED
        ],
        "theaters": [
            {"code": t["code"], "name": t["name"], "regionSlug": t["regionSlug"],
             "regionLabel": next((r["label"] for r in REGIONS if r["slug"] == t["regionSlug"]), t["region"]),
             "district": t["district"], "chain": t["chain"]}
            for t in THEATERS
        ],
    }
    txt = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'\n<script type="application/json" id="calData">{txt}</script>'


def calendar_modal_html(root):
    region_opts = "".join(f'<option value="{e(r["slug"])}">{e(r["label"])}</option>' for r in REGIONS)
    fmt_opts = "".join(f'<option value="{e(f)}"{" selected" if f == "2D" else ""}>{e(f)}</option>' for f in CAL_FORMATS)
    return f"""
<div class="cal-modal" id="calModal" hidden>
  <div class="cal-modal-bg" data-cal-close></div>
  <div class="cal-sheet" role="dialog" aria-modal="true" aria-labelledby="calModalTitle">
    <div class="cal-sheet-head">
      <h2 id="calModalTitle">캘린더에 담기</h2>
      <button class="cal-icon-btn" type="button" data-cal-close aria-label="닫기">✕</button>
    </div>
    <form class="cal-form" id="calForm" novalidate>
      <input type="hidden" id="calId"/>
      <div class="field">
        <label for="calMovie">영화</label>
        <select id="calMovie">{cal_movie_options()}</select>
      </div>
      <div class="field cal-custom" id="calMovieCustomWrap" hidden>
        <label for="calMovieCustom">영화 제목 직접 입력</label>
        <input type="text" id="calMovieCustom" maxlength="40" placeholder="예: 지우러 가는 길" autocomplete="off"/>
      </div>
      <div class="field-row two">
        <div class="field">
          <label for="calDate">날짜</label>
          <input type="date" id="calDate" value="{TODAY}" min="2020-01-01" max="2030-12-31"/>
        </div>
        <div class="field">
          <label for="calTime">시간</label>
          <input type="time" id="calTime" value="19:30"/>
          <p class="cal-hint" id="calTimeHint">본 영화는 비워도 됩니다.</p>
        </div>
      </div>
      <div class="field">
        <span class="cal-label">구분</span>
        <div class="seg" role="group" aria-label="구분">
          <button class="seg-btn is-on" type="button" data-cal-status="plan" aria-pressed="true">볼 영화</button>
          <button class="seg-btn" type="button" data-cal-status="seen" aria-pressed="false">본 영화</button>
        </div>
      </div>
      <div class="field-row two">
        <div class="field">
          <label for="calRegion">지역</label>
          <select id="calRegion"><option value="">지역 선택 안 함</option>{region_opts}</select>
        </div>
        <div class="field">
          <label for="calTheater">극장</label>
          <select id="calTheater"></select>
        </div>
      </div>
      <div class="field cal-custom" id="calTheaterCustomWrap" hidden>
        <label for="calTheaterCustom">극장 이름 직접 입력</label>
        <input type="text" id="calTheaterCustom" maxlength="40" placeholder="예: CGV 천안터미널" autocomplete="off"/>
      </div>
      <div class="field">
        <label for="calFormat">포맷</label>
        <select id="calFormat">{fmt_opts}</select>
      </div>
      <div class="field">
        <label for="calNote">한 줄 메모 (선택, 최대 60자)</label>
        <input type="text" id="calNote" maxlength="60" placeholder="예: 4자리 연석, 가운데 블록" autocomplete="off"/>
      </div>
      <p class="cal-err" id="calErr" role="alert" hidden></p>
      <div class="cal-form-actions">
        <button class="btn btn-primary" type="submit" id="calSubmit">캘린더에 저장</button>
        <button class="btn btn-ghost" type="button" data-cal-close>취소</button>
        <button class="cal-text-btn" type="button" id="calDelete" hidden>이 일정 삭제</button>
      </div>
      <p class="tiny muted" style="margin:2px 0 0;">저장한 일정은 이 기기의 브라우저에만 남습니다. 서버로 보내지 않아요.</p>
    </form>
    <div class="cal-done" id="calDone" hidden>
      <p class="cal-done-title" id="calDoneTitle">캘린더에 담았습니다.</p>
      <p class="cal-done-sub" id="calDoneSub"></p>
      <div class="cal-done-actions">
        <button class="btn btn-primary" type="button" id="calDoneICS">캘린더 앱에 추가 (.ics)</button>
        <a class="btn btn-ghost" id="calDoneGoogle" href="#" target="_blank" rel="noopener">Google 캘린더에 추가</a>
        <a class="btn btn-ghost" href="{calendar_url(root)}">내 캘린더에서 보기</a>
        <button class="btn btn-ghost" type="button" data-cal-close>닫기</button>
      </div>
      <p class="tiny muted" style="margin:4px 0 0;">.ics 파일을 열면 아이폰 기본 캘린더·맥 캘린더·아웃룩에 그대로 등록됩니다.</p>
    </div>
  </div>
</div>
<div class="cal-toast" id="calToast" role="status" aria-live="polite" hidden></div>"""


def calendar_widget_modal_html(root):
    return f"""
<div class="cal-modal" id="calWidgetModal" hidden>
  <div class="cal-modal-bg" data-cal-wclose></div>
  <div class="cal-sheet cal-widget-sheet" role="dialog" aria-modal="true" aria-labelledby="calWidgetTitle">
    <div class="cal-sheet-head">
      <h2 id="calWidgetTitle">위젯 · 다이나믹 아일랜드</h2>
      <button class="cal-icon-btn" type="button" data-cal-wclose aria-label="닫기">✕</button>
    </div>
    <p class="cal-w-intro tiny muted">아이폰 홈 화면·잠금화면·다이나믹 아일랜드에서 «이번주극장» 영화의 남은 시간을 보는 두 가지 방법이에요. 웹사이트는 그대로 두고 무료 앱만 더하면 돼요.</p>

    <section class="cal-w-method" aria-labelledby="calWMethodA">
      <span class="cal-w-kicker">방법 A</span>
      <h3 id="calWMethodA">다이나믹 아일랜드</h3>
      <p class="cal-w-sub">캘린더 .ics + DuePal · NextCal</p>
      <p class="cal-w-desc">상영 시작과 종료(러닝타임 반영)가 들어간 캘린더 파일을 아이폰 기본 캘린더에 넣으면, DuePal이나 NextCal이 그 일정을 읽어 다이나믹 아일랜드에 실시간 카운트다운을 띄워 줘요. (iOS 제한으로 최대 8시간까지 표시돼요.)</p>
      <ol class="cal-w-steps">
        <li><b>캘린더에 추가</b><span>아래 버튼으로 .ics 파일을 내려받아 열고, 아이폰 기본 캘린더에 추가하세요.</span></li>
        <li><b>앱 설치</b><span>App Store에서 무료 앱 DuePal 또는 NextCal을 설치하고 캘린더 접근을 허용하세요.</span></li>
        <li><b>다이나믹 아일랜드 켜기</b><span>앱에서 «이번주극장» 일정을 고르고 라이브 액티비티를 켜면 시작 전부터 종료까지 남은 시간이 다이나믹 아일랜드에 떠요.</span></li>
      </ol>
      <p class="cal-w-note" id="cwIcsNote"></p>
      <button class="btn btn-primary" type="button" id="cwIcsBtn">캘린더 앱에 추가 (.ics) 내려받기</button>
    </section>

    <section class="cal-w-method" aria-labelledby="calWMethodB">
      <span class="cal-w-kicker">방법 B</span>
      <h3 id="calWMethodB">초록색 홈 화면 · 잠금화면 위젯</h3>
      <p class="cal-w-sub">무료 앱 Scriptable · «이번주극장» 디자인 그대로</p>
      <p class="cal-w-desc">아래 코드를 복사해 Scriptable에 붙여넣으면 «이번주극장» 초록 카드 위젯이 만들어져요. 상영 전에는 ‘시작까지 N시간 N분 남음’, 상영 중에는 ‘종료까지 N분 남음’과 진행률 바를 보여줘요.</p>
      <ol class="cal-w-steps">
        <li><b>Scriptable 설치</b><span>App Store에서 무료 앱 Scriptable을 설치하세요.</span></li>
        <li><b>코드 붙여넣기</b><span>Scriptable에서 + 를 눌러 새 스크립트를 만들고, 아래 코드를 모두 붙여넣고 저장하세요.</span></li>
        <li><b>위젯 추가</b><span>홈 화면·잠금화면을 길게 눌러 위젯 추가 → Scriptable → 소형·중형·잠금화면 사각·잠금화면 한 줄 중 골라 이 스크립트를 지정하세요.</span></li>
      </ol>
      <p class="cal-w-source" id="cwSourceNote"></p>
      <div class="cal-w-codewrap">
        <pre class="cal-w-code" id="cwCode" tabindex="0" aria-label="Scriptable 위젯 코드"></pre>
      </div>
      <div class="cal-w-actions">
        <button class="btn btn-primary" type="button" id="cwCopy">코드 복사</button>
        <button class="btn btn-ghost" type="button" id="cwDownload">.js 파일 다운로드</button>
      </div>
      <p class="tiny muted" style="margin:10px 0 0;">코드 안 SCHEDULES에 지금 내 캘린더에 담긴 영화 일정이 자동으로 들어가요. 일정이 바뀌면 이 창을 다시 열어 코드를 새로 복사하세요.</p>
    </section>
    <script type="text/plain" id="calWidgetTpl">{WIDGET_JS_TEMPLATE}</script>
  </div>
</div>"""


def calendar_page_widget(root):
    return f"""
<div class="cal-app" data-calendar>
  <div class="cal-stats" id="calStats">
    <span><b id="calStatPlan">0</b> 볼 영화</span>
    <span><b id="calStatSeen">0</b> 본 영화</span>
    <span><b id="calStatCard">0</b> 관람 카드</span>
    <span class="cal-stats-note">이 기기에 저장된 일정</span>
  </div>
  <div class="cal-layout">
    <div class="cal-board">
      <div class="cal-toolbar">
        <div class="cal-nav">
          <button class="cal-icon-btn" type="button" data-cal-prev aria-label="이전 달">‹</button>
          <h2 id="calMonthTitle" aria-live="polite">2026년 12월</h2>
          <button class="cal-icon-btn" type="button" data-cal-next aria-label="다음 달">›</button>
          <button class="cal-today-btn" type="button" data-cal-today>이번 달</button>
        </div>
        <p class="cal-legend"><span class="lg lg-plan"></span>볼 영화 <span class="lg lg-seen"></span>본 영화 <span class="lg lg-card"></span>관람 카드</p>
      </div>
      <div class="cal-weekdays" aria-hidden="true">
        <span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span>
      </div>
      <div class="cal-grid" id="calGrid" role="group" aria-label="월간 영화 일정"></div>
      <p class="cal-board-hint tiny muted">날짜를 누르면 그날 일정과 추가 버튼이 오른쪽에 열립니다. 휴대폰에서는 날짜 아래 목록으로 보여요.</p>
    </div>
    <aside class="cal-side" aria-live="polite">
      <div class="cal-day-head">
        <h2 id="calDayTitle">12월 18일 금요일</h2>
        <p id="calDaySub" class="tiny muted"></p>
      </div>
      <div id="calDayList"></div>
      <div class="cal-day-actions">
        <button class="btn btn-primary btn-small" type="button" data-cal-add="plan">＋ 볼 영화 추가</button>
        <button class="btn btn-ghost btn-small" type="button" data-cal-add="seen">＋ 본 영화 기록</button>
      </div>
    </aside>
  </div>
  <section class="cal-upcoming" aria-labelledby="calUpTitle">
    <div class="section-head" style="margin-bottom:10px;">
      <div><h2 class="display" id="calUpTitle" style="font-size:clamp(22px,3vw,30px);">다가오는 볼 영화</h2>
      <p class="tiny muted" style="margin-top:4px;">오늘 이후 담아 둔 일정을 시간순으로 보여드려요. 남은 시간은 1분마다 새로 고쳐져요.</p></div>
    </div>
    <div class="cal-live" id="calLive" hidden></div>
    <div id="calUpcoming"></div>
  </section>
  <noscript><p class="notice-box">달력과 일정은 브라우저의 스크립트로 그려집니다. 스크립트를 켜면 내 일정을 볼 수 있어요.</p></noscript>
</div>"""


# ---------------------------------------------------------------------------
# HUB — 통합 뷰 (이번 주 캘린더 · 내 캘린더 · 영화 · 극장 · 관람 카드 · 소개를 한 화면에서)
# ---------------------------------------------------------------------------
def hub_movie_tile(m, root):
    art = art_of(m["code"])
    g1, g2 = art["palette"][0], art["palette"][1]
    acc = art["accent"]
    rank = f'<span class="hm-rank">★ {m["dailyRank"]}위</span>' if m.get("dailyRank") else ""
    text = " ".join([
        m["title"], m.get("titleEn") or "", m.get("genre") or "", m.get("director") or "",
        art["motif"], " ".join(art["keys"]), m["tag"],
    ]).lower()
    return f"""<a class="hm" href="{movie_url(root, m)}" data-hub-item data-code="{e(m["code"])}"
   data-tag="{e(m["tag"])}" data-formats="{e("|".join(m.get("formats") or []))}" data-text="{e(text)}"
   style="--h1:{e(g1)};--h2:{e(g2)};--ha:{e(acc)}">
  <span class="hm-art" aria-hidden="true"><i></i></span>
  <span class="hm-body">
    <span class="hm-top"><span class="hm-motif">{e(art["motif"])}</span>{rank}</span>
    <b class="hm-title">{e(m["title"])}</b>
    <span class="hm-meta">{e(m["genre"] or "영화")} · {e(runtime_display(m["runtime"]))} · {e(rating_display(m["rating"]))}</span>
    <span class="hm-foot">{e(m["releaseDate"] or "개봉일 미정")} · {e(" ".join(m.get("formats") or ["2D"]))}</span>
  </span>
</a>"""


def hub_theater_tile(t, root):
    return f"""<a class="ht" href="{theater_url(root, t)}" data-hub-theater data-region="{e(t["regionSlug"])}"
   data-text="{e((t["name"] + " " + t["district"] + " " + t["address"] + " " + t["region"]).lower())}">
  <span class="ht-main">
    <b>{e(t["name"])}</b>
    <span class="ht-meta">{e(t["district"])} · {e(t["chain"])}</span>
  </span>
  <span class="ht-nums"><i>{t["screens"]}관</i><i>{fmt_num(t["seats"])}석</i></span>
  <span class="ht-go" aria-hidden="true">→</span>
</a>"""


def hub_search_bar(uid, dropdown=True, root=""):
    """영시미식 검색창 — 초성·영문·감독·장르 즉시 검색. 같은 마크업을 히어로·영화 섹션에서 함께 쓴다."""
    drop = f'<div class="ms-list" id="{uid}List" data-ms-list role="listbox" aria-label="검색 결과" hidden></div>' if dropdown else ""
    ctl = f' aria-controls="{uid}List" aria-expanded="false" aria-autocomplete="list"' if dropdown else ""
    return f"""<div class="msearch" data-msearch data-ms-uid="{uid}"{'' if dropdown else ' data-ms-nodrop="1"'}>
  <span class="ms-ico" aria-hidden="true">{SEARCH_ICON}</span>
  <input class="ms-input" id="{uid}" type="search" inputmode="search" autocomplete="off"
     placeholder="영화 제목·감독·장르·초성 검색 (예: 어벤져스, ㅇㅂㅈㅅ, 듄)"
     aria-label="영화 검색"{ctl}/>
  <button class="ms-clear" type="button" data-ms-clear aria-label="검색어 지우기" hidden>✕</button>
  {drop}
</div>"""


def build_hub():
    root = ""
    top10 = BO["dailyTop40"][:10]
    art_default = art_of("20250808")

    # ---- 이번 주 캘린더 ----
    week_days = [("월", "14", ""), ("화", "15", ""), ("수", "16", "4편 개봉"), ("목", "17", "1편 개봉"),
                 ("금", "18", "오늘"), ("토", "19", "주말"), ("일", "20", "주말")]
    strip = "".join(
        f'<div class="day{" today" if d == "18" else ""}{" sat" if wd in ("토", "일") else ""}">'
        f'<div class="wd">{"금" if d == "18" else wd}</div><div class="dn">{d}</div>'
        f'<div class="ev">{e(ev) if ev else "—"}</div></div>'
        for wd, d, ev in week_days
    )
    week_cards = grid_fill(
        [movie_card(m, root) for m in THIS_WEEK_RELEASES], 3,
        lambda sd, st: fill_tile(
            "영화 42편", "제목·감독·초성으로 바로 찾기",
            "검색창에 ‘ㅇㅂㅈㅅ’처럼 초성만 넣어도 찾아 드려요.",
            "#movies", "영화 찾기", sd=sd, st=st, hide_t=(st == 0),
        ),
    )
    half = (len(BO["dailyTop40"][:10]) + 1) // 2
    bo_cols = "".join(
        rank_list(chunk, root, len(chunk), show_share=True)
        for chunk in (BO["dailyTop40"][:half], BO["dailyTop40"][half:10])
    )

    # ---- 영화 ----
    movie_tiles = "".join(hub_movie_tile(m, root) for m in MOVIES_ORDERED)
    tag_chips = '<button class="fchip is-on" type="button" data-hub-tag="ALL" aria-pressed="true">전체 <b>%d</b></button>' % len(MOVIES)
    for tag in TAG_ORDER:
        n = len([m for m in MOVIES_ORDERED if m["tag"] == tag])
        if n:
            tag_chips += f'<button class="fchip" type="button" data-hub-tag="{e(tag)}" aria-pressed="false">{e(tag)} <b>{n}</b></button>'

    # ---- 극장 ----
    theater_tiles = "".join(hub_theater_tile(t, root) for t in THEATERS)
    region_chips = f'<button class="fchip is-on" type="button" data-hub-region="ALL" aria-pressed="true">전체 <b>{len(THEATERS)}</b></button>'
    for r in REGIONS:
        n = len([t for t in THEATERS if t["regionSlug"] == r["slug"]])
        region_chips += f'<button class="fchip" type="button" data-hub-region="{e(r["slug"])}" aria-pressed="false">{e(r["label"])} <b>{n}</b></button>'
    total_seats = sum(t["seats"] for t in THEATERS)
    total_screens = sum(t["screens"] for t in THEATERS)

    overview = [
        ("week", "01", "이번 주 캘린더", "개봉 5편 · 12.17 박스오피스 TOP 10", "51주차 · 12.14–12.20"),
        ("calendar", "02", "내 캘린더", "볼 영화·본 영화를 한 달 달력에", "이 기기에만 저장"),
        ("movies", "03", "영화", f"{len(MOVIES)}편 · 검색·포맷·태그로 찾기", "KOBIS 기준"),
        ("theaters", "04", "극장", f"{len(THEATERS)}곳 · 스크린 {total_screens} · 좌석 {fmt_num(total_seats)}", "서울·경기·충남·대전·부산"),
        ("cards", "05", "관람 카드", "영화별 홀로그래픽 카드 · 내 덱", "영화 42편 · 등급 뽑기"),
        ("about", "06", "소개", "데이터 출처·저작권·앱 설치", "독립 서비스"),
    ]
    overview_html = "".join(
        f"""<a class="ovc" href="#{key}" data-ovc="{key}">
      <span class="ovc-no">{no}</span>
      <b class="ovc-t">{e(title)}</b>
      <span class="ovc-d">{e(desc)}</span>
      <span class="ovc-m">{e(meta)}</span>
    </a>"""
        for key, no, title, desc, meta in overview
    )

    body = f"""
<section class="hub-hero wrap" id="top">
  <div class="hh-grid">
    <div class="hh-main">
      <span class="eyebrow">통합 뷰 · 2026.12.18</span>
      <h1 class="display">이번 주,<br/>극장에서 <em>뭐 볼까</em></h1>
      <p class="lede">이번 주 캘린더·내 캘린더·영화·극장·관람 카드·소개를 한 화면에 모았습니다. 위 탭을 누르거나 아래 검색으로 바로 찾아보세요.</p>
      {hub_search_bar("hubSearch")}
      <div class="hh-stats">
        <span><b>{len(MOVIES)}</b>편 영화</span><span><b>{len(THEATERS)}</b>곳 극장</span><span><b>5</b>개 지역</span><span>박스오피스 <b>12.17</b> 기준</span>
      </div>
    </div>
    <aside class="hh-pick" aria-label="오늘 인기 영화">
      <div class="hh-pick-top"><span class="pill pill-accent">오늘의 추천</span><span class="tiny muted">12.17 기준</span></div>
      <h2>지금 가장 많이 보는 세 편</h2>
      {''.join(f'<a class="pick" href="{movie_url(root, MOVIES[c])}"><span class="no">{i:02d}</span><span><span class="t">{e(MOVIES[c]["title"])}</span><span class="d">{e(d2)}</span><span class="d d2">{e(d1)}</span></span><span class="arrow" aria-hidden="true">→</span></a>' for i, (c, d1, d2) in enumerate(HOME_PICKS, 1))}
    </aside>
  </div>
  <div class="hub-map" aria-label="통합 뷰 여섯 영역">
    <div class="hub-map-head"><b>여섯 영역 한눈에</b><span>누르면 그 영역으로 바로 갑니다</span></div>
    <div class="ovc-grid">{overview_html}</div>
  </div>
</section>

<section class="hub-sec" id="week" data-sec="week">
  <div class="wrap hub-sec-head">
    <span class="hub-num">01</span>
    <div class="hub-sec-t"><h2 class="display">이번 주 캘린더</h2><p>51주차 · {e(WEEK_RANGE)} · 개봉 5편과 12.17(목) 박스오피스</p></div>
    <a class="hub-only" href="{week_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    <div class="week-strip" aria-label="51주차 날짜">{strip}</div>
    <div class="sub-head"><h3>이번 주 개봉 5편</h3><a class="link-arrow" href="#movies">영화 전체 →</a></div>
    <div class="grid grid-3 rv">{week_cards}</div>
    <div class="sub-head"><h3>12.17(목) 일별 박스오피스 TOP 10</h3><a class="link-arrow" href="{week_url(root)}#daily">30위까지 →</a></div>
    <div class="rank-split">{bo_cols}</div>
  </div>
</section>

<section class="hub-sec" id="calendar" data-sec="calendar">
  <div class="wrap hub-sec-head">
    <span class="hub-num">02</span>
    <div class="hub-sec-t"><h2 class="display">내 캘린더</h2><p>볼 영화는 날짜·시간·극장으로, 본 영화는 한 줄 기록으로. 아이폰·구글 캘린더로 내보낼 수 있어요.</p></div>
    <a class="hub-only" href="{calendar_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    <div class="hub-tools">
      <button class="btn btn-primary" type="button" data-cal-open>＋ 영화 담기</button>
      <button class="btn btn-ghost" type="button" id="calExportAll">내 일정 전체 내보내기 (.ics)</button>
      <button class="btn btn-ghost" type="button" data-cal-widget-open>위젯 · 다이나믹 아일랜드</button>
      <span class="tiny muted">일정은 이 브라우저에만 저장됩니다.</span>
    </div>
    {calendar_page_widget(root)}
  </div>
</section>

<section class="hub-sec" id="movies" data-sec="movies">
  <div class="wrap hub-sec-head">
    <span class="hub-num">03</span>
    <div class="hub-sec-t"><h2 class="display">영화</h2><p>{len(MOVIES)}편 — 제목·영문명·감독·장르·초성으로 즉시 찾고, 포맷·태그로 좁혀 보세요.</p></div>
    <a class="hub-only" href="{movies_index_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    <div class="hub-finder">
      {hub_search_bar("moviesSearch", dropdown=False)}
      <div class="hub-filters">
        <div class="filter-line"><span class="ff-label">구분</span><div class="format-chips" id="hubTagChips">{tag_chips}</div></div>
        <div class="filter-line"><span class="ff-label">상영 포맷</span>{format_filter_html("hubFormatChips")}</div>
      </div>
      <div class="hub-count"><b id="hubMovieCount">{len(MOVIES)}</b>편 <span class="tiny muted" id="hubMovieNote">42편 전체</span></div>
    </div>
    <div class="hm-grid rv" id="hubMovieGrid">{movie_tiles}</div>
    <div class="hub-empty" id="hubMovieEmpty" hidden>
      <b>조건에 맞는 영화가 없습니다.</b>
      <span>초성(ㅇㅂㅈㅅ)·감독·장르로 다시 찾거나 필터를 풀어 보세요.</span>
      <button class="btn btn-ghost btn-small" type="button" data-hub-reset>검색·필터 초기화</button>
    </div>
  </div>
</section>

<section class="hub-sec" id="theaters" data-sec="theaters">
  <div class="wrap hub-sec-head">
    <span class="hub-num">04</span>
    <div class="hub-sec-t"><h2 class="display">극장</h2><p>{len(THEATERS)}곳 · 스크린 {total_screens} · 좌석 {fmt_num(total_seats)} — 주소·전화·공식 예매 페이지까지.</p></div>
    <a class="hub-only" href="{theaters_index_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    <div class="hub-filters">
      <div class="filter-line"><span class="ff-label">지역</span><div class="format-chips" id="hubRegionChips">{region_chips}</div></div>
    </div>
    <div class="ht-grid rv" id="hubTheaterGrid">{theater_tiles}</div>
  </div>
</section>

<section class="hub-sec" id="cards" data-sec="cards">
  <div class="wrap hub-sec-head">
    <span class="hub-num">05</span>
    <div class="hub-sec-t"><h2 class="display">관람 카드</h2><p>영화마다 장면·색·키워드가 다른 카드. 등급을 뽑아 내 덱에 담고 링크로 주고받아요.</p></div>
    <a class="hub-only" href="{cards_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    {cards_app_html(root)}
  </div>
</section>

<section class="hub-sec" id="about" data-sec="about">
  <div class="wrap hub-sec-head">
    <span class="hub-num">06</span>
    <div class="hub-sec-t"><h2 class="display">소개</h2><p>이번주극장은 공공데이터로 만든 독립 서비스입니다. 예매·결제를 대행하지 않고, 포스터·스틸·극장 로고를 쓰지 않습니다.</p></div>
    <a class="hub-only" href="{about_url(root)}">이 영역만 크게 보기 →</a>
  </div>
  <div class="wrap hub-body">
    <div class="grid grid-3">
      <div class="side-panel">
        <h3>데이터</h3>
        <ul class="note-list">
          <li>영화 정보·박스오피스·개봉 일정 — 영화진흥위원회 KOBIS (12.17 집계, 12.18 조회)</li>
          <li>극장 정보 — KOFIC 영화상영관정보 · 행정안전부 공공데이터</li>
          <li>수집률: 영화 {len(MOVIES)}편 · 극장 {len(THEATERS)}곳 · 지역 5</li>
        </ul>
      </div>
      <div class="side-panel">
        <h3>관람 카드</h3>
        <ul class="note-list">
          <li>영화·날짜·극장·포맷·한 줄 기록으로 카드를 만들고 <b>내 덱</b>에 저장합니다.</li>
          <li>카드는 영화의 장르·분위기·모티프를 도형과 색으로 그립니다. 포스터·스틸 이미지는 쓰지 않습니다.</li>
          <li>C는 매트, R은 메탈릭 보더, SR·SSR은 포일 홀로그램 카드입니다.</li>
        </ul>
      </div>
      <div class="side-panel">
        <h3>예고편·앱</h3>
        <ul class="note-list">
          <li>공식 채널이 퍼가기를 허용한 예고편만 youtube-nocookie로 재생합니다.</li>
          <li>휴대폰은 홈 화면에 추가하면 앱처럼 열리고, 한 번 연 페이지는 오프라인에서도 열립니다.</li>
          <li>의견·정정은 GitHub 이슈로 받습니다.</li>
        </ul>
      </div>
    </div>
    <div class="notice-box" style="margin-top:18px;">
      <strong>예매·결제를 대행하지 않습니다.</strong> 상영시간표·회차·잔여 좌석은 각 극장 공식 페이지에서 확인해 주세요. 영화명·극장명은 각 권리자의 상표이며, 이번주극장은 특정 극장사와 무관한 독립 서비스입니다.
    </div>
  </div>
</section>
"""

    ld = [
        {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": SITE,
            "url": BASE,
            "description": "이번 주 개봉작·재개봉·전국 극장을 공공데이터로 정리한 주간 영화 캘린더와 영화별 홀로그래픽 관람 카드 덱.",
            "inLanguage": "ko",
        },
        {
            "@context": "https://schema.org",
            "@type": "ItemList",
            "name": "2026-12-17 KOBIS 일별 박스오피스 TOP 10",
            "itemListElement": [
                {"@type": "ListItem", "position": r["rank"], "name": r["title"]} for r in top10
            ],
        },
    ]
    return page_shell(
        path="",
        title=f"{SITE} — 이번 주, 극장에서 뭐 볼까",
        desc="이번 주 개봉작·재개봉·박스오피스·전국 60곳 극장을 공공데이터로 정리한 주간 영화 캘린더. 영화 검색과 영화별 홀로그래픽 관람 카드 덱을 한 화면에서. 예매는 각 극장 공식 페이지에서.",
        body=body, root=root, active="week", jsonld=ld, cal=True, hub=True,
    )


# ---------------------------------------------------------------------------
# WEEK PAGE
# ---------------------------------------------------------------------------
def build_week():
    root = "../../"

    def day_cell(wd, d, cls, ev):
        parts = ev.split(" ", 1)
        head = e(parts[0])
        tail = f'<span class="ev-x"> {e(parts[1])}</span>' if len(parts) > 1 else ""
        label = "금" if cls == "today" else wd
        return (
            f'<div class="day {cls}"><div class="wd">{label}</div><div class="dn">{d}</div>'
            f'<div class="ev">{head}{tail}</div></div>'
        )
    days = [
        ("월", "14", "", "—"),
        ("화", "15", "", "—"),
        ("수", "16", "", "4편 개봉"),
        ("목", "17", "", "1편 개봉"),
        ("금", "18", "today", "오늘"),
        ("토", "19", "sat", "주말"),
        ("일", "20", "sat", "주말"),
    ]
    strip = "".join(
        day_cell(wd, d, cls, ev)
        for wd, d, cls, ev in days
    )

    this_week_cards = grid_fill(
        [movie_card(m, root) for m in THIS_WEEK_RELEASES], 3,
        lambda sd, st: fill_tile(
            "내 영화 캘린더", "이번 주 5편을 달력에 담기",
            "본 영화는 한 줄 기록으로, 다음에 볼 영화는 날짜를 정해 담아 두세요.",
            calendar_url(root), "내 캘린더", sd=sd, st=st, hide_t=(st == 0),
        ),
    )
    classics_cards = "".join(movie_card(m, root) for m in CLASSICS)
    upcoming_cards = "".join(movie_card(m, root) for m in UPCOMING)
    specials_html = grid_fill(
        [special_card(s, root) for s in SPECIALS], 3,
        lambda sd, st: fill_tile(
            "관람 카드", "이번 주에 고른 영화를 카드로",
            "영화·날짜·극장·한 줄 기록을 담아 링크 하나로 친구와 주고받아요.",
            cards_url(root), "카드 만들기", sd=sd, st=st, hide_t=(st == 0),
        ),
    )
    def later_row(d, t, g):
        return (
            f'<li><div class="rank-row" style="grid-template-columns:84px minmax(0,1fr)">'
            f'<span class="rk" style="font-size:13.5px;width:auto">{e(d)}</span>'
            f'<span><span class="ti">{e(t)}</span><br/><span class="su">{e(g)}</span></span><span></span></div></li>'
        )
    _half = (len(LATER_DEC_RELEASES) + 1) // 2
    later_cols = "".join(
        f'<ol class="rank-list">{"".join(later_row(*x) for x in chunk)}</ol>'
        for chunk in (LATER_DEC_RELEASES[:_half], LATER_DEC_RELEASES[_half:])
    )

    # week partial top 15
    partial_rows = "".join(
        f'<li><div class="rank-row"><span class="rk">{i:02d}</span><span><span class="ti">{e(r["title"])}</span><br/><span class="su">개봉 {e(r["releaseDate"] or "—")}</span></span><span class="aud"><b>{fmt_num(r["audience"])}명</b><span>12.14–12.17 합계</span></span></div></li>'
        for i, r in enumerate(BO["weekPartialTop"][:12], 1)
    )

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("51주차 극장 캘린더", None)])}
<section class="hero wrap" style="padding-top:22px;">
  <span class="eyebrow">51주차 · {e(WEEK_RANGE)}</span>
  <h1 class="display" style="margin-top:18px;">51주차<br/>극장 캘린더</h1>
  <p class="lede" style="margin-top:18px;max-width:52ch;">이번 주 개봉작과 재개봉, 박스오피스, 다음 주 개봉 예고를 한 장에 정리했습니다. 박스오피스는 12월 17일(목) 기준입니다.</p>
  <div class="btn-row" style="margin-top:22px;">
    <a class="btn btn-primary" href="#daily">일별 박스오피스 보기</a>
    <a class="btn btn-ghost" href="{calendar_url(root)}">내 영화 캘린더</a>
    <a class="btn btn-ghost" href="{cards_url(root)}">관람 카드 만들기</a>
  </div>
  <div class="week-strip" style="margin-top:30px;" aria-label="51주차 날짜">
    {strip}
  </div>
</section>

<section class="section wrap" id="my-calendar">
  <div class="section-head">
    <div><h2 class="display">내 영화 캘린더</h2>
      <p>이번 주에 담아 둔 볼 영화와 본 영화를 한눈에. 날짜를 누르면 그날 일정을 바로 열고 담을 수 있어요.</p></div>
    <a class="link-arrow" href="{calendar_url(root)}">내 캘린더 열기 →</a>
  </div>
  <div class="cal-week-card" data-cal-week></div>
</section>

<section class="section wrap" id="new-this-week">
  <div class="section-head">
    <div><h2 class="display">이번 주 개봉 5편</h2>
      <p>12월 16일(수)에 4편, 12월 17일(목)에 1편이 새로 걸렸습니다. 영화진흥위원회 개봉 일정·영화 정보 기준입니다.</p></div>
  </div>
  <div class="grid grid-3">{this_week_cards}</div>
</section>

<section class="section wrap" id="daily">
  <div class="section-head">
    <div><h2 class="display">12.17(목) 일별 박스오피스</h2>
      <p>12월 17일(목) 하루 관객 수 상위 30편입니다. 누적 관객과 매출 점유율도 함께 보여드려요.</p></div>
  </div>
  <div class="rank-split">
    {rank_list(BO["dailyTop40"][:15], root, 15, show_share=True)}
    {rank_list(BO["dailyTop40"][15:30], root, 15, show_share=True)}
  </div>
  <div class="summary-row">
    <div class="side-panel">
      <h3>이번 주(12.14–12.17) 누적 관객</h3>
      <p class="tiny muted" style="margin:4px 0 2px;">12월 17일까지의 일별 관객 수를 합친 참고치입니다. (주간 공식 집계 전)</p>
      <ol class="rank-list" style="margin-top:6px">{partial_rows}</ol>
    </div>
    <div class="side-panel">
      <h3>50주차 주간 박스오피스 TOP 10</h3>
      <p class="tiny muted" style="margin:4px 0 2px;">2026-12-07 ~ 2026-12-13 주간 집계</p>
      {rank_list(BO["weeklyTop20"][:10], root, 10)}
    </div>
  </div>
</section>

<section class="section wrap" id="rerelease">
  <div class="section-head">
    <div><h2 class="display">이번 주 재개봉·기념상영 9편</h2>
      <p>12월 17일 집계에 오른 재개봉·클래식 작품입니다. 상영 여부와 회차는 극장 공식 페이지에서 확인하세요.</p></div>
    <a class="link-arrow" href="{special_url(root, 'yearend-classics')}">재개봉 가이드 →</a>  </div>
  <div class="grid grid-3">{classics_cards}</div>
</section>

<section class="section wrap" id="specials">
  <div class="section-head">
    <div><h2 class="display">주간 특별전·가이드</h2>
      <p>크리스마스 주간, 듄 3부작, 가족 애니메이션, 천안·대전 독립영화관, 관람료 체크리스트.</p></div>
  </div>
  <div class="grid grid-3">{specials_html}</div>
</section>

<section class="section wrap" id="next-week">
  <div class="section-head">
    <div><h2 class="display">다음 주 개봉 예고</h2>
      <p>12월 23일(수)~24일(목) 개봉 예정작과 12월 말 개봉작입니다.</p></div>
  </div>
  <div class="grid grid-3">{upcoming_cards}</div>
  <div class="side-panel" style="margin-top:16px">
    <h3>12월 남은 개봉 예정작</h3>
    <div class="rank-cols" style="margin-top:8px">{later_cols}</div>
    <p class="tiny muted" style="margin:10px 0 0;">출처: 영화진흥위원회 개봉 일정 · 12월 18일 기준 · 개봉일은 변경될 수 있습니다.</p>
  </div>
</section>

<section class="section wrap">
  <div class="side-panel" style="display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;">
    <div><h3 style="margin:0;">이번 주 영화를 골랐다면, 관람 카드로 남겨 보세요.</h3><p class="small muted" style="margin:6px 0 0;">영화·날짜·극장·포맷·한 줄 기록. 링크 하나로 친구와 카드를 주고받습니다.</p></div>
    <a class="btn btn-primary" href="{cards_url(root)}">관람 카드 만들기</a>
  </div>
</section>
"""
    by_title = {_norm_title(m["title"]): m["slug"] for m in MOVIES.values()}
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "name": "51주차 극장 캘린더 — 2026.12.14–12.20",
            "url": BASE + "week/2026-w51/",
            "inLanguage": "ko",
            "description": "2026년 12월 셋째 주 개봉작·박스오피스·재개봉·다음 주 개봉 예고.",
            "mainEntity": {
                "@type": "ItemList",
                "itemListElement": [
                    {"@type": "ListItem", "position": i, "url": BASE + f"movies/{MOVIES[c]['slug']}/", "name": MOVIES[c]["title"]}
                    for i, c in enumerate(["20250808", "20262701", "20265201", "20268911", "20269386"], 1)
                ],
            },
        }
    ]
    return page_shell(
        path="week/2026-w51/",
        title="51주차 극장 캘린더 (2026.12.14–12.20)",
        desc="2026년 12월 셋째 주 이번 주 개봉작 5편, 12.17 일별 박스오피스 TOP 30, 재개봉 클래식 9편, 주간 특별전과 다음 주 개봉 예고를 한 장에.",
        body=body, root=root, active="week", jsonld=ld, cal=True,
    )


# ---------------------------------------------------------------------------
# MY MOVIE CALENDAR PAGE
# ---------------------------------------------------------------------------
def build_calendar_page():
    root = "../"
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("내 영화 캘린더", None)])}
<section class="hero wrap cal-hero">
  <span class="eyebrow">내 영화 캘린더</span>
  <h1 class="display" style="margin-top:18px;">볼 영화도, 본 영화도<br/><em>한 달 달력</em>에</h1>
  <p class="lede" style="margin-top:18px;max-width:54ch;">보고 싶은 영화는 날짜·시간·극장을 정해 담아 두고, 본 영화는 한 줄 기록으로 남겨요. 담은 일정은 아이폰 캘린더·구글 캘린더로 바로 보낼 수 있습니다.</p>
  <div class="btn-row" style="margin-top:24px;">
    <button class="btn btn-primary" type="button" data-cal-open>＋ 영화 담기</button>
    <a class="btn btn-ghost" href="{movies_index_url(root)}">영화 42편 보기</a>
    <button class="btn btn-ghost" type="button" id="calExportAll">내 일정 전체 캘린더 앱으로 내보내기 (.ics)</button>
    <button class="btn btn-ghost" type="button" data-cal-widget-open>위젯 · 다이나믹 아일랜드</button>
  </div>
</section>

<section class="wrap" style="padding-bottom:clamp(24px,4vw,44px);">
  {calendar_page_widget(root)}
</section>

"""
    ld = [
        {
            "@context": "https://schema.org", "@type": "WebApplication",
            "name": "이번주극장 내 영화 캘린더", "url": BASE + "calendar/", "inLanguage": "ko",
            "applicationCategory": "EntertainmentApplication",
            "description": "볼 영화와 본 영화를 날짜·시간·지역·극장·포맷으로 달력에 담고, 아이폰·구글 캘린더로 내보내는 무료 도구.",
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "KRW"},
        }
    ]
    return page_shell(
        path="calendar/",
        title="내 영화 캘린더 — 볼 영화·본 영화를 달력에, 폰 캘린더로",
        desc="볼 영화는 날짜·시간·지역·극장·포맷으로, 본 영화는 한 줄 기록으로 달력에 담아 보세요. 아이폰 캘린더(.ics)와 구글 캘린더로 바로 내보낼 수 있습니다.",
        body=body, root=root, active="calendar", jsonld=ld, cal=True,
    )


# ---------------------------------------------------------------------------
# MOVIES INDEX + MOVIE PAGES
# ---------------------------------------------------------------------------
def duration_iso(runtime):
    m = re.search(r"(\d+)\s*분\s*(\d+)?\s*초?", runtime or "")
    if not m:
        return None
    h, mi, se = int(m.group(1)) // 60, int(m.group(1)) % 60, int(m.group(2) or 0)
    out = "PT"
    if h: out += f"{h}H"
    if mi: out += f"{mi}M"
    if se: out += f"{se}S"
    return out if out != "PT" else None


def parse_genres(g):
    return [x.strip() for x in re.split(r"[,/]", g or "") if x.strip()]


def related_movies(m, n=4):
    toks = set(parse_genres(m.get("genre", "")))
    scored = []
    for o in MOVIES.values():
        if o["code"] == m["code"]:
            continue
        ot = set(parse_genres(o.get("genre", "")))
        score = len(toks & ot) * 10
        if o.get("tag") == m.get("tag"): score += 2
        if o.get("dailyRank"): score += 1
        scored.append((score, -(o.get("dailyRank") or 999), o["title"], o))
    scored.sort(key=lambda x: (-x[0], -x[1], x[2]))
    return [x[3] for x in scored[:n]]


def build_movies_index():
    root = "../"
    groups = [
        ("이번 주 개봉", "12월 14–20일 개봉한 5편",
         ("이번 주 캘린더", "5편 개봉일과 요일별 회차", "날짜를 누르면 그날 볼 영화를 바로 담아요.", week_url(root), "캘린더 열기")),
        ("재개봉·기념상영", "다시 극장에서 만나는 13편",
         ("연말 재개봉 가이드", "상영관과 포맷을 한 번에", "12.17 집계에 잡힌 재개봉·기념상영 9편을 골랐어요.", special_url(root, "yearend-classics"), "가이드 읽기")),
        ("최근 개봉", "11월~12월 초 개봉작 14편",
         ("내 영화 캘린더", "본 영화를 날짜에 남기기", "한 줄 기록으로 남기면 달력에서 다시 볼 수 있어요.", calendar_url(root), "내 캘린더")),
        ("상영 중", "꾸준히 상영 중인 7편",
         ("관람 카드 덱", "본 영화를 홀로그램 카드로", "영화·날짜·극장·기록을 담아 링크로 친구와 나눠요.", cards_url(root), "카드 만들기")),
        ("개봉 예정", "12월 23–24일 개봉 예정 3편",
         ("다음 주 개봉 예고", "12월 말 개봉작까지", "개봉일이 가까운 순서로 정리했어요.", week_url(root) + "#next-week", "예고 보기")),
    ]
    html_groups = ""
    for i, (tag, sub, tile) in enumerate(groups, 1):
        ms = [m for m in MOVIES_ORDERED if m["tag"] == tag]
        cards = [movie_card(m, root, show_syn=True) for m in ms]
        grid = grid_fill(
            cards, 3,
            lambda sd, st, tile=tile: fill_tile(*tile, sd=sd, st=st, hide_t=(st == 0)),
        )
        html_groups += f"""
<section class="section wrap" id="tag-{i}">
  <div class="section-head"><div><h2 class="display">{e(tag)}</h2><p>{e(sub)}</p></div></div>
  <div class="grid grid-3">{grid}</div>
</section>"""

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("영화", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">영화 찾기</span>
  <h1 class="display" style="margin-top:16px;">영화 42편</h1>
  <p class="lede" style="margin-top:16px;max-width:52ch;">이번 주 개봉작부터 재개봉 클래식, 개봉 예정작까지 42편을 모았습니다. 영화를 누르면 줄거리와 기본 정보, 공식 예매 페이지를 볼 수 있어요. 상영 포맷을 고르면 그 포맷을 지원하는 영화만 보입니다.</p>
  <div class="chips" style="margin-top:18px;">
    {''.join(f'<a class="chip" href="#tag-{i}">{e(tag)}</a>' for i, (tag, _s, _t) in enumerate(groups, 1))}
  </div>
  <div class="format-filter" id="movieFormatFilter" data-format-filter="movies">
    <span class="ff-label">상영 포맷</span>
    {format_filter_html("movieFormatChips")}
    <span class="ff-count tiny muted" id="movieFormatCount">전체 42편</span>
  </div>
</section>
{html_groups}
"""
    ld = {
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": "영화 42편 — 이번주극장", "url": BASE + "movies/", "inLanguage": "ko",
        "mainEntity": {"@type": "ItemList",
                       "itemListElement": [{"@type": "ListItem", "position": i, "url": BASE + f"movies/{m['slug']}/", "name": m["title"]} for i, m in enumerate(MOVIES_ORDERED, 1)]},
    }
    return page_shell(
        path="movies/",
        title="영화 42편 — 이번 주 개봉·재개봉·개봉 예정작",
        desc="이번 주 개봉작 5편, 재개봉·기념상영 13편, 최근 개봉 14편, 상영 중 7편, 개봉 예정 3편. 영화별 KOBIS 정보와 공식 예매 링크, 관람 카드 만들기.",
        body=body, root=root, active="movies", jsonld=ld, cal=True,
    )


def build_movie_page(m):
    root = "../../"
    code = m["code"]
    path = f"movies/{m['slug']}/"
    bo = DAILY_BY_TITLE.get(_norm_title(m["title"]))
    genres = parse_genres(m.get("genre", ""))
    formats = m.get("formats") or []
    synopsis = tidy_ko(m.get("synopsis") or "")
    syn_html = f'<blockquote class="synopsis" style="margin:0 0 14px;">{e(synopsis)}</blockquote>' if synopsis else '<p class="notice-box">이 영화의 줄거리는 아직 등록되어 있지 않습니다.</p>'

    meta_items = [
        ("개봉일", m["releaseDate"] or "미정"),
        ("러닝타임", runtime_display(m["runtime"])),
        ("관람등급", rating_display(m["rating"])),
        ("장르", m["genre"] or "정보 없음"),
        ("감독", m["director"] or "정보 없음"),
        ("제작연도", (m["year"] or "—") + ("년" if m["year"] else "")),
        ("제작국가", m["nation"] or "정보 없음"),
        ("배급사", m["distributor"] or "정보 없음"),
    ]
    meta_html = "".join(
        f'<div{" class=\"wide\"" if k == "배급사" else ""}><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k, v in meta_items
    )

    fmt_html = "".join(f'<span class="chip">{e(f)}</span>' for f in formats) if formats else '<span class="chip">상영타입 정보 없음</span>'

    # box office facts
    facts = []
    if bo:
        facts.append(("12.17 일별 순위", f'{bo["rank"]}위'))
        facts.append(("당일 관객", f'{fmt_num(bo["audience"])}명'))
        facts.append(("누적 관객", f'{fmt_num(bo["cumAudience"])}명'))
        facts.append(("매출 점유율", bo["share"]))
        facts.append(("스크린 수", f'{fmt_num(bo["screens"])}개'))
        facts.append(("상영 횟수", f'{fmt_num(bo["shows"])}회'))
    if m.get("weeklyRank"):
        facts.append(("50주차 주간 순위", f'{m["weeklyRank"]}위'))
        facts.append(("50주차 관객", f'{fmt_num(m["weeklyAudience"])}명'))
    facts_html = "".join(
        f'<div class="cell"><div class="k">{e(k)}</div><div class="v">{e(v)}</div></div>' for k, v in facts
    ) if facts else '<p class="small muted" style="margin:0">12.17 일별 박스오피스 상위 40위 밖이거나 주간 집계에 없는 작품입니다.</p>'

    related = related_movies(m, 4)
    related_html = "".join(movie_card(r, root) for r in related)

    edition_note = {
        "이번 주 개봉": "First Edition 카드로 남겨 보세요.",
        "재개봉·기념상영": "Holographic Edition 카드로 남겨 보세요.",
        "최근 개봉": "관람 카드 한 장으로 남겨 보세요.",
        "상영 중": "Screening Edition 카드로 남겨 보세요.",
        "개봉 예정": "Preview Edition 카드로 미리 남겨 보세요.",
    }.get(m["tag"], "관람 카드로 남겨 보세요.")

    yt_query = f"{m['title']} 공식 예고편"
    kofic_query = quote(m["title"])

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("이번 주 캘린더", week_url(root)), ("영화", movies_index_url(root)), (m["title"], None)])}
<article>
<section class="wrap detail-hero">
  <div class="detail-head">
    <div class="detail-head-main">
      <div class="kicker-row">
        {tag_pill(m["tag"])}
        {''.join(f'<span class="pill">{e(g)}</span>' for g in genres[:3])}
        {f'<span class="pill pill-dark">12.17 박스오피스 {bo["rank"]}위</span>' if bo else ''}
      </div>
      <h1 class="display">{e(m["title"])}</h1>
      <div class="en-title">{e(m["titleEn"])}</div>
      <div class="btn-row" style="margin-top:14px;">
        <button class="btn btn-primary" type="button" data-cal-movie="{e(code)}">＋ 캘린더에 담기</button>
        <a class="btn btn-ghost" href="{cards_url(root, '?movie=' + code)}">관람 카드 만들기</a>
      </div>
    </div>
    <aside class="trailer-compact" aria-label="공식 예고편">
      {trailer_player_html(m, root)}
    </aside>
  </div>
  <div class="detail-cols" style="margin-top:16px;">
    <div class="col-card">
      {syn_html}
      <h3 style="margin-top:16px;font-size:18px;">상영 포맷</h3>
      <div class="chips" style="margin-top:10px;">{fmt_html}</div>
      <p class="tiny muted" style="margin-top:8px;">영화진흥위원회에 등록된 상영 포맷입니다. 실제 상영 포맷과 회차는 극장 공식 예매 페이지에서 확인하세요.</p>
      <div class="notice-box" style="margin-top:14px;">
        <strong>공식 예매처가 아닙니다.</strong> 이번주극장은 예매·결제를 대행하지 않으며 회차·잔여 좌석·요금 정보를 제공하지 않습니다. 아래 공식 예매 페이지에서 확인하세요. 포스터·스틸 이미지는 저장하지 않고, 예고편은 배급사 공식 채널의 YouTube 플레이어로만 재생합니다.
      </div>
    </div>
    <div class="col-card">
      <h3 style="font-size:18px;">영화 정보</h3>
      <dl class="meta-grid" style="margin-top:10px;">{meta_html}</dl>
    </div>
  </div>
  <div class="record-band">
    <h3>이번 주 기록</h3>
    <p class="tiny muted" style="margin:4px 0 0;">12.17 일별 집계 기준입니다.</p>
    <div class="stat-strip">{facts_html}</div>
  </div>
  <div class="panel-row" style="margin-top:20px;">
    <div class="side-panel">
      <h3>공식 예매 페이지로 이동</h3>
      <p class="small muted" style="margin:0;">회차와 잔여 좌석은 각 극장 공식 페이지에서 가장 정확합니다.</p>
      <div class="booking-links">
        <a class="booking-link" href="https://www.cgv.co.kr/ticket/" data-mobile-href="https://cgv.co.kr/" target="_blank" rel="noopener">CGV 공식 예매 <small>cgv.co.kr ↗</small></a>
        <a class="booking-link" href="https://www.lottecinema.co.kr/NLCHS/Ticketing" target="_blank" rel="noopener">롯데시네마 공식 예매 <small>lottecinema.co.kr ↗</small></a>
        <a class="booking-link" href="https://www.megabox.co.kr/booking" target="_blank" rel="noopener">메가박스 공식 예매 <small>megabox.co.kr ↗</small></a>
      </div>
      <p class="tiny muted" style="margin:10px 0 0;">새 창으로 열립니다. 이번주극장은 각 극장과 제휴 관계가 아닙니다.</p>
      <p class="tiny muted" style="margin:6px 0 0;">휴대폰에서는 각 극장 앱이 설치돼 있고 해당 주소에 앱 링크가 걸려 있을 때만 앱으로 열립니다. 그 외에는 공식 웹으로 안전하게 열립니다.</p>
    </div>
    <div class="side-panel">
      <h3>이 영화로 관람 카드</h3>
      <p class="small muted" style="margin:0;">{e(edition_note)}</p>
      <div class="panel-actions">
        <a class="btn btn-primary btn-wide" href="{cards_url(root, '?movie=' + code)}">관람 카드 만들기</a>
        <button class="btn btn-ghost btn-wide" type="button" data-cal-movie="{e(code)}">＋ 캘린더에 담기</button>
      </div>
    </div>
    <div class="side-panel">
      <h3>공식 채널에서 더 보기</h3>
      <p class="small muted" style="margin:0;">예고편·메이킹은 배급사 공식 채널에 더 있습니다.</p>
      <div class="panel-actions">
        {f'<a class="btn btn-ghost btn-wide" href="{e(trailer_of(m)["channelUrl"])}" target="_blank" rel="noopener">{e(trailer_of(m)["channel"])} 공식 채널 ↗</a>' if trailer_of(m) else ''}
        <a class="btn btn-ghost btn-wide" href="{e(format_youtube(yt_query))}" target="_blank" rel="noopener">YouTube에서 ‘{e(m['title'])} 공식 예고편’ 검색 ↗</a>
        <a class="btn btn-ghost btn-wide" href="https://www.kobis.or.kr/kobis/business/mast/mvie/searchMovieList.do" target="_blank" rel="noopener">영화진흥위원회에서 ‘{e(m['title'])}’ 검색 ↗</a>
      </div>
    </div>
  </div>
  <p class="tiny muted" style="margin-top:14px;">데이터 출처: 영화진흥위원회 KOBIS · 2026-12-18 조회</p>
</section>

<section class="section wrap">
  <div class="section-head"><div><h2 class="display">비슷한 장르의 다른 작품</h2></div></div>
  <div class="grid grid-4">{related_html}</div>
</section>
</article>
"""
    director_objs = [{"@type": "Person", "name": d.strip()} for d in re.split(r",|，", m.get("director", "")) if d.strip() and m.get("director") != "정보 없음"]
    mv_ld = {
        "@context": "https://schema.org", "@type": "Movie",
        "name": m["title"], "alternateName": m["titleEn"], "url": BASE + path,
        "description": synopsis or None,
        "genre": genres or None,
        "datePublished": m["releaseDate"] or None,
        "contentRating": m["rating"] or None,
        "duration": duration_iso(m["runtime"]),
        "director": director_objs or None,
        "countryOfOrigin": m["nation"] or None,
        "inLanguage": "ko",
    }
    mv_ld = {k: v for k, v in mv_ld.items() if v not in (None, [], "")}
    bc_ld = {
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "홈", "item": BASE},
            {"@type": "ListItem", "position": 2, "name": "영화", "item": BASE + "movies/"},
            {"@type": "ListItem", "position": 3, "name": m["title"], "item": BASE + path},
        ],
    }
    desc = f"{m['title']} ({m['year']}) — {m['genre']} · {m['runtime']} · {m['rating']}. {m['director']} 연출. 개봉일 {m['releaseDate']}. KOBIS 정보와 공식 예매 링크, 관람 카드 만들기."
    if synopsis:
        desc = f"{m['title']} — {m['genre']} · {m['runtime']} · {m['rating']} · {m['releaseDate']} 개봉. {synopsis[:90]}"
    return page_shell(
        path=path, title=f"{m['title']} — {m['releaseDate']} 개봉 · {m['genre']}",
        desc=desc, body=body, root=root, active="movies", jsonld=[mv_ld, bc_ld], og_type="video.movie", cal=True,
    )


# ---------------------------------------------------------------------------
# THEATERS INDEX + THEATER PAGES + REGIONS
# ---------------------------------------------------------------------------
def fmt_phone(p):
    digits = re.sub(r"[^\d]", "", p or "")
    if not digits:
        return ""
    if (p or "").count("-") >= 1:
        return p
    if len(digits) == 11:
        return f"{digits[:3]}-{digits[3:7]}-{digits[7:]}"
    if len(digits) == 10:
        if digits.startswith("02"):
            return f"{digits[:2]}-{digits[2:6]}-{digits[6:]}"
        return f"{digits[:3]}-{digits[3:6]}-{digits[6:]}"
    if len(digits) == 8:
        return f"{digits[:4]}-{digits[4:]}"
    return p


def region_by_slug(slug):
    for r in REGIONS:
        if r["slug"] == slug:
            return r
    return None


def build_theaters_index():
    root = "../"
    groups = ""
    for i, r in enumerate(REGIONS, 1):
        ts = [t for t in THEATERS if t["regionSlug"] == r["slug"]]
        screens = sum(t["screens"] for t in ts)
        seats = sum(t["seats"] for t in ts)
        cards = [theater_card(t, root) for t in ts]
        grid = grid_fill(
            cards, 3,
            lambda sd, st, r=r, ts=ts, screens=screens, seats=seats: fill_tile(
                f'{r["label"]} {len(ts)}곳 · 스크린 {screens} · 좌석 {fmt_num(seats)}',
                "지역 페이지에서 한 화면에",
                "주소·전화·스크린·좌석과 공식 페이지를 지역별로 모았어요.",
                region_url(root, r["slug"]), "지역 페이지", sd=sd, st=st, hide_t=(st == 0),
            ),
        )
        groups += f"""
<section class="section wrap" id="{r['slug']}">
  <div class="section-head"><div><h2 class="display">{e(r['title'])}</h2><p>{e(r['blurb'])}</p></div>
  <a class="link-arrow" href="{region_url(root, r['slug'])}">지역 페이지 →</a></div>
  <div class="grid grid-3">{grid}</div>
</section>"""
    total_screens = sum(t["screens"] for t in THEATERS)
    total_seats = sum(t["seats"] for t in THEATERS)
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("극장", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">서울·경기·충남·대전·부산</span>
  <h1 class="display" style="margin-top:16px;">극장 60곳</h1>
  <p class="lede" style="margin-top:16px;max-width:54ch;">서울·경기·충남(천안)·대전·부산의 60곳 극장을 정리했습니다. 주소·전화·스크린 수·좌석 수와 공식 예매 페이지를 볼 수 있어요.</p>
  <div class="big-stat" style="margin-top:22px;">
    <div class="st"><b>{len(THEATERS)}</b><span>극장</span></div>
    <div class="st"><b>{total_screens}</b><span>스크린</span></div>
    <div class="st"><b>{fmt_num(total_seats)}</b><span>좌석</span></div>
    <div class="st"><b>5</b><span>권역 · 서울·경기·충남·대전·부산</span></div>
  </div>
  <div class="chips" style="margin-top:18px;">
    {''.join(f'<a class="chip" href="#{r["slug"]}">{e(r["label"])}</a>' for r in REGIONS)}
  </div>
</section>
{groups}
"""
    ld = {
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": "극장 60곳 — 이번주극장", "url": BASE + "theaters/", "inLanguage": "ko",
        "mainEntity": {"@type": "ItemList",
                       "itemListElement": [{"@type": "ListItem", "position": i, "url": BASE + f"theaters/{t['code']}/", "name": t["name"]} for i, t in enumerate(THEATERS, 1)]},
    }
    return page_shell(
        path="theaters/",
        title="극장 60곳 — 서울·경기·충남·대전·부산",
        desc="서울 16곳, 경기 10곳, 충남·천안 14곳, 대전 12곳, 부산 8곳. 극장 주소·전화·스크린·좌석·공식 페이지와 행정안전부 인허가 데이터 대조 결과.",
        body=body, root=root, active="theaters", jsonld=ld,
    )


def build_theater_page(t):
    root = "../../"
    code = t["code"]
    path = f"theaters/{code}/"
    reg = region_by_slug(t["regionSlug"])
    lic = t.get("license", {})
    phone_main = t.get("phoneKobis") or t.get("phone") or ""
    phone_lic = t.get("phone") or ""
    home = t.get("homepage") or ""
    if home and not home.startswith("http"):
        home = "https://" + home
    home_html = f'<a class="link-arrow" style="font-size:14px" href="{e(home)}" target="_blank" rel="noopener">{e(home.replace("https://","").replace("http://","").rstrip("/"))} ↗</a>' if home else '<span class="muted">등록된 홈페이지 없음</span>'

    meta_items = [
        ("주소", t["address"]),
        ("권역", reg["full"] if reg else t["region"]),
        ("대표 전화", fmt_phone(phone_main) or "정보 없음"),
        ("지점 전화", fmt_phone(phone_lic) if phone_lic and phone_lic != phone_main else "—"),
        ("개관일", t["opened"] or "정보 없음"),
        ("스크린 수", f'{t["screens"]}개'),
        ("좌석 수", f'{fmt_num(t["seats"])}석'),
        ("체인", t["chain"]),
    ]
    meta_html = "".join(
        f'<div{" class=\"wide\"" if k == "주소" else ""}><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k, v in meta_items
    )

    # neighbours
    same = [x for x in THEATERS if x["regionSlug"] == t["regionSlug"] and x["code"] != code]
    same.sort(key=lambda x: (0 if x["district"] == t["district"] else 1, -x["screens"], x["name"]))
    nb = same[:6]
    nb_html = "".join(theater_card(x, root) for x in nb)

    lic_rows = [
        ("영업 상태", (lic.get("status") or "—").replace("/", "·")),
        ("인허가일", lic.get("permitDate") or "—"),
        ("도로명주소(인허가)", lic.get("road") or "—"),
        ("데이터 최종수정", lic.get("updated") or "—"),
        ("대조 행 수", f'{lic.get("matchedRows", 0)}행 (상영관 단위 등록)'),
        ("관리번호 예시", lic.get("mgmt") or "—"),
    ]
    lic_html = "".join(
        f'<div{" class=\"wide\"" if k in ("도로명주소(인허가)", "관리번호 예시") else ""}><dt>{e(k)}</dt><dd{" class=\"code\"" if k == "관리번호 예시" else ""}>{e(v)}</dd></div>'
        for k, v in lic_rows
    )
    mismatch = ""

    booking_url = t["bookingUrl"]
    booking_label = t["bookingLabel"]
    # 모바일에서만 쓸 공식 모바일 진입 주소 — 확인된 것만 적용(없으면 같은 주소가 열림)
    mobile_booking = MOBILE_BOOKING.get((t.get("chain") or "").split()[0], "")
    mobile_attr = f' data-mobile-href="{e(mobile_booking)}"' if mobile_booking else ""

    body = f"""
{crumbs(root, [("홈", root + "index.html"), (reg["label"], region_url(root, reg["slug"])), (t["name"], None)])}
<article>
<section class="wrap detail-hero">
  <div class="kicker-row">
    <span class="pill pill-accent">{e(reg["label"])}</span>
    <span class="pill">{e(t["district"])}</span>
    <span class="pill">{e(t["chain"])}</span>
    <span class="pill pill-green">{e((lic.get("status") or "영업 중").replace("/", "·"))}</span>
  </div>
  <h1 class="display">{e(t["name"])}</h1>
  <div class="en-title">{e(t["address"])}</div>
  <div class="detail-cols" style="margin-top:26px;">
    <div class="col-card">
      <h3 style="font-size:18px;">영화관 정보</h3>
      <dl class="meta-grid" style="margin-top:10px;">{meta_html}</dl>
      <div class="chips" style="margin-top:18px;">
        <span class="chip">{t["screens"]}관</span>
        <span class="chip">{fmt_num(t["seats"])}석</span>
        <span class="chip">{e(t["perm"] or "상설")}</span>
        <span class="chip">{e(t["sender"] or "전송사업자 정보 없음")}</span>
      </div>
      <div class="notice-box" style="margin-top:20px;">
        <strong>공식 시간표·예매 페이지로 이동합니다.</strong> 이번주극장은 공식 예매처가 아니며 예매·결제를 대행하지 않습니다. 회차·상영작·잔여 좌석·요금은 아래 공식 페이지에서 확인하세요.
      </div>
    </div>
    <div class="col-card">
      <h3 style="font-size:18px;">영업·인허가 정보</h3>
      <p class="tiny muted" style="margin:4px 0 10px;">행정안전부 공공데이터에 등록된 정보입니다.</p>
      <dl class="meta-grid" style="margin-top:0;">{lic_html}</dl>
      <p class="tiny muted" style="margin:12px 0 0;">극장 정보 출처: KOFIC 영화상영관정보·행정안전부 공공데이터 · 2026-12-18 기준</p>
    </div>
  </div>
  <div class="panel-row two" style="margin-top:20px;">
    <div class="side-panel">
      <h3>공식 예매·시간표 페이지</h3>
      <p class="small muted" style="margin:0;">회차와 잔여 좌석은 각 극장 공식 페이지에서 가장 정확합니다.</p>
      <div class="booking-links">
        <a class="booking-link" href="{e(booking_url)}"{mobile_attr} target="_blank" rel="noopener">{e(booking_label)} <small>공식 ↗</small></a>
        {f'<a class="booking-link" href="{e(home)}" target="_blank" rel="noopener">극장 홈페이지 <small>공식 ↗</small></a>' if home else ''}
        <a class="booking-link" href="https://www.kobis.or.kr/kobis/business/mast/thea/findTheaterSchedule.do" target="_blank" rel="noopener">KOBIS 상영스케줄 조회 <small>kobis.or.kr ↗</small></a>
      </div>
      <p class="tiny muted" style="margin:10px 0 0;">새 창으로 열립니다. 제휴 관계가 아닙니다.</p>
    </div>
    <div class="side-panel">
      <h3>관람 카드 · 지역</h3>
      <p class="small muted" style="margin:0;">본 영화는 영화·날짜·포맷·한 줄 기록으로 남기고, {e(reg["label"])}의 다른 극장은 지역 페이지에서 보세요.</p>
      <div class="panel-actions">
        <a class="btn btn-primary btn-wide" href="{cards_url(root, '?t=' + code)}">이 극장으로 관람 카드 만들기</a>
        <a class="btn btn-ghost btn-wide" href="{region_url(root, reg["slug"])}">{e(reg["title"])} {sum(1 for x in THEATERS if x["regionSlug"]==reg["slug"])}곳 보기</a>
        <a class="btn btn-ghost btn-wide" href="{week_url(root)}">이번 주 캘린더 보기</a>
      </div>
    </div>
  </div>
</section>

<section class="section wrap">
  <div class="section-head"><div><h2 class="display">주변 극장</h2><p>같은 지역의 가까운 극장을 함께 볼 수 있게 정리했습니다. 같은 시·군·구를 먼저 보여드립니다.</p></div></div>
  <div class="grid grid-3">{nb_html}</div>
</section>
</article>
"""
    addr = {
        "@type": "PostalAddress",
        "streetAddress": t["address"],
        "addressLocality": t["region"],
        "addressCountry": "KR",
    }
    th_ld = {
        "@context": "https://schema.org", "@type": "MovieTheater",
        "name": t["name"], "url": BASE + path,
        "address": addr,
        "telephone": fmt_phone(phone_main),
        "openingDate": t["opened"] or None,
        "brand": t["chain"],
        "description": f'{t["name"]} — {t["region"]} {t["district"]}, 스크린 {t["screens"]}관·{fmt_num(t["seats"])}석. 주소 {t["address"]}.',
    }
    th_ld = {k: v for k, v in th_ld.items() if v not in (None, "")}
    bc_ld = {
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "홈", "item": BASE},
            {"@type": "ListItem", "position": 2, "name": reg["label"], "item": BASE + f"regions/{reg['slug']}/"},
            {"@type": "ListItem", "position": 3, "name": t["name"], "item": BASE + path},
        ],
    }
    return page_shell(
        path=path,
        title=f"{t['name']} — {t['region']} {t['district']} · {t['screens']}관 {fmt_num(t['seats'])}석",
        desc=f'{t["name"]}({t["region"]} {t["district"]}) 주소 {t["address"]} · 전화 {fmt_phone(phone_main)} · 스크린 {t["screens"]}관 · {fmt_num(t["seats"])}석. 공식 예매·시간표 페이지와 이번 주 영화 정보.',
        body=body, root=root, active="theaters", jsonld=[th_ld, bc_ld],
    )


def build_region_page(reg):
    root = "../../"
    slug = reg["slug"]
    ts = [t for t in THEATERS if t["regionSlug"] == slug]
    screens = sum(t["screens"] for t in ts)
    seats = sum(t["seats"] for t in ts)
    cards = grid_fill(
        [theater_card(t, root) for t in ts], 3,
        lambda sd, st: fill_tile(
            "이번 주 캘린더", "이 극장들에서 볼 영화",
            "12월 14–20일 개봉작과 회차를 날짜별로 정리했어요.",
            week_url(root), "캘린더 보기", sd=sd, st=st, hide_t=(st == 0),
        ),
    )
    movies_here = THIS_WEEK_RELEASES[:3] + CLASSICS[:3]
    mv_cards = "".join(movie_card(m, root) for m in movies_here)
    others = "".join(
        f'<a class="card region-card card-interactive" href="{region_url(root, r["slug"])}"><span class="sub">{e(r["full"])} · {sum(1 for x in THEATERS if x["regionSlug"]==r["slug"])}곳</span><span class="name">{e(r["label"])}</span><span class="stat"><span>스크린 <b>{sum(x["screens"] for x in THEATERS if x["regionSlug"]==r["slug"])}</b></span><span class="link-arrow" aria-hidden="true">→</span></span></a>'
        for r in REGIONS if r["slug"] != slug
    )
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("극장", theaters_index_url(root)), (reg["label"], None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:16px;">
  <span class="eyebrow">{e(reg["full"])} · {len(ts)}곳</span>
  <h1 class="display" style="margin-top:16px;">{e(reg["title"])} {len(ts)}곳</h1>
  <p class="lede" style="margin-top:16px;max-width:56ch;">{e(reg["blurb"])}</p>
  <div class="big-stat" style="margin-top:22px;">
    <div class="st"><b>{len(ts)}</b><span>극장</span></div>
    <div class="st"><b>{screens}</b><span>스크린</span></div>
    <div class="st"><b>{fmt_num(seats)}</b><span>좌석</span></div>
    <div class="st"><b>{e(reg["label"])}</b><span>권역</span></div>
  </div>
</section>

<section class="section wrap" id="theaters">
  <div class="section-head"><div><h2 class="display">{e(reg["label"])} 극장 목록</h2>
    <p>주소·전화·스크린·좌석과 공식 페이지를 한눈에 볼 수 있습니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}">이번 주 캘린더 →</a></div>
  <div class="grid grid-3">{cards}</div>
</section>

<section class="section wrap" id="movies">
  <div class="section-head"><div><h2 class="display">이 지역에서 이번 주 볼 영화</h2>
    <p>상영 여부와 회차는 각 극장 공식 페이지에서 확인하세요. 영화를 누르면 예매 페이지로 갑니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}">이번 주 캘린더 →</a></div>
  <div class="grid grid-3">{mv_cards}</div>
</section>

<section class="section wrap">
  <div class="section-head"><div><h2 class="display">다른 지역</h2></div></div>
  <div class="grid-fill">{others}</div>
</section>
"""
    ld = {
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": f"{reg['title']} {len(ts)}곳", "url": BASE + f"regions/{slug}/", "inLanguage": "ko",
        "mainEntity": {"@type": "ItemList",
                       "itemListElement": [{"@type": "ListItem", "position": i, "url": BASE + f"theaters/{t['code']}/", "name": t["name"]} for i, t in enumerate(ts, 1)]},
    }
    return page_shell(
        path=f"regions/{slug}/",
        title=f"{reg['title']} {len(ts)}곳 — 주소·스크린·좌석·공식 페이지",
        desc=f"{reg['title']} {len(ts)}곳. {reg['blurb']} 스크린 {screens}개 · 좌석 {fmt_num(seats)}석.",
        body=body, root=root, active="theaters", jsonld=ld, cal=True,
    )


# ---------------------------------------------------------------------------
# SPECIALS
# ---------------------------------------------------------------------------
def special_movie_item(m, note, root):
    return f"""<div class="card" style="padding:18px;display:flex;flex-direction:column;gap:8px;min-height:100%">
  <div class="top" style="display:flex;justify-content:space-between;gap:8px;align-items:center">{tag_pill(m["tag"])}<span class="genre tiny muted">{e(m["genre"])}</span></div>
  <h3 style="font-size:18px;line-height:1.4"><a href="{movie_url(root, m)}">{e(m["title"])}</a></h3>
  <div class="meta small muted">{e(m["releaseDate"] or "—")} · {e(runtime_display(m["runtime"]))} · {e(rating_display(m["rating"]))} · {e(m["director"])}</div>
  <p class="small" style="margin:0;color:var(--ink-2);line-height:1.55">{e(note)}</p>
  <div style="margin-top:auto;padding-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px">
    {trailer_play_button(m, "btn-small") if trailer_of(m) else f'<a class="link-arrow" href="{movie_url(root, m)}">영화 페이지 →</a>'}
    <a class="btn btn-ghost btn-small" href="{cards_url(root, '?movie=' + m['code'])}">카드 만들기</a>
  </div>
</div>"""


def build_special_page(s):
    root = "../../"
    slug = s["slug"]
    path = f"specials/{slug}/"
    b = s.get("band", ["#1b2a4a", "#0f1626"])
    codes = s.get("movieCodes", [])
    tcs = s.get("theaterCodes", [])
    notes = s.get("notes", {})

    items_html = ""
    if codes:
        items = [special_movie_item(MOVIES[c], notes.get(c, tidy_ko(MOVIES[c]["synopsis"])[:80] + "…"), root) for c in codes if c in MOVIES]
        grid = grid_fill(
            items, 3,
            lambda sd, st: fill_tile(
                "이번 주 캘린더", "51주차 개봉작·재개봉·박스오피스",
                "추천 작품이 극장에 걸렸는지 주간 캘린더에서 확인하세요.",
                week_url(root), "캘린더 보기", sd=sd, st=st, hide_t=(st == 0),
            ),
        )
        items_html += f'<section class="section wrap"><div class="section-head"><div><h2 class="display">큐레이션 작품</h2></div></div><div class="grid grid-3">{grid}</div></section>'
    if tcs:
        tcards = [theater_card(TH_BY_CODE[c], root) for c in tcs if c in TH_BY_CODE]
        tgrid = grid_fill(
            tcards, 4,
            lambda sd, st: fill_tile(
                "지역 페이지", "이 극장이 있는 지역의 다른 극장",
                "주소·전화·스크린·좌석과 공식 페이지를 함께 뒀아요.",
                region_url(root, TH_BY_CODE[tcs[0]]["regionSlug"]) if tcs and tcs[0] in TH_BY_CODE else theaters_index_url(root),
                "극장 더 보기", sd=sd, st=st, hide_t=(st == 0),
            ),
        )
        items_html += f'<section class="section wrap"><div class="section-head"><div><h2 class="display">이 가이드의 극장</h2></div></div><div class="grid grid-4">{tgrid}</div></section>'

    secs = ""
    for sec in s.get("sections", []):
        if sec.get("p"):
            body = "".join(f"<p>{e(p)}</p>" for p in sec["p"])
            secs += f'<div class="side-panel" style="margin-top:14px"><h3>{e(sec["h"])}</h3><div class="prose" style="font-size:15.5px;margin-top:8px">{body}</div></div>'
        if sec.get("items"):
            lis = "".join(f"<li>{e(i)}</li>" for i in sec["items"])
            secs += f'<div class="side-panel" style="margin-top:14px"><h3>{e(sec["h"])}</h3><ul class="note-list" style="margin-top:8px">{lis}</ul></div>'

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("이번 주 캘린더", week_url(root)), ("특별전·가이드", None)])}
<section class="hero wrap" style="padding-top:18px;">
  <div class="special-band" style="height:12px;border-radius:999px;background:linear-gradient(90deg,{b[0]},{b[1]});max-width:160px;overflow:hidden"></div>
  <span class="eyebrow" style="margin-top:20px;">{KICKER_KO.get(s["kicker"], s["kicker"])}</span>
  <h1 class="display" style="margin-top:16px;font-size:clamp(36px,6vw,68px)">{e(s["title"])}</h1>
  <p class="lede" style="margin-top:16px;max-width:58ch;">{e(s["short"])}</p>
  <p class="tiny muted" style="margin-top:16px;">12월 17일 집계 기준 · 12월 18일 정리</p>
</section>
{items_html}
<section class="section wrap">
  <div class="section-head"><div><h2 class="display">읽어 두면 좋은 메모</h2></div></div>
  {secs}
  <div class="notice-box" style="margin-top:20px;">이 페이지는 공공데이터를 바탕으로 정리한 가이드입니다. 공식 예매처가 아니며, 상영 여부·회차·요금은 각 영화 페이지의 공식 예매 링크나 지역 극장 페이지에서 확인하세요.</div>
</section>
<section class="section wrap">
  <div class="side-panel" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
    <div><h3 style="margin:0;">이번 주 캘린더로 돌아가기</h3><p class="small muted" style="margin:6px 0 0;">51주차 개봉작·박스오피스·재개봉을 한 장에.</p></div>
    <div class="btn-row"><a class="btn btn-ghost" href="{week_url(root)}">51주차 캘린더</a><a class="btn btn-primary" href="{cards_url(root)}">관람 카드 만들기</a></div>
  </div>
</section>
"""
    ld = {
        "@context": "https://schema.org", "@type": "CollectionPage",
        "name": s["title"], "url": BASE + path, "inLanguage": "ko", "description": s["short"],
        "mainEntity": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i, "url": BASE + f"movies/{MOVIES[c]['slug']}/", "name": MOVIES[c]["title"]}
            for i, c in enumerate(codes, 1) if c in MOVIES
        ]} if codes else None,
    }
    ld = {k: v for k, v in ld.items() if v is not None}
    return page_shell(
        path=path, title=s["title"], desc=s["short"], body=body, root=root, active="week", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# ABOUT
# ---------------------------------------------------------------------------
def build_about():
    root = "../"
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("소개", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">이번주극장 소개</span>
  <h1 class="display" style="margin-top:16px;">이번 주 극장에서<br/>뭐 볼지, 한눈에</h1>
  <p class="lede" style="margin-top:18px;max-width:56ch;">이번 주 개봉작과 다시 상영하는 영화, 전국 60곳 극장 정보를 공공데이터로 정리한 주간 영화 캘린더입니다. 본 영화는 관람 카드로 남겨 친구와 나눠 보세요.</p>
</section>

<section class="section wrap">
  <div class="grid grid-3">
    <div class="side-panel">
      <h3>무엇을 볼 수 있나요?</h3>
      <ul class="note-list">
        <li>이번 주 극장에 새로 걸린 <strong>개봉작</strong></li>
        <li>다시 극장에서 만나는 <strong>재개봉·기념상영</strong></li>
        <li>매일의 <strong>박스오피스 순위</strong></li>
        <li>서울·경기·충남·대전·부산 <strong>60곳 극장 정보</strong></li>
        <li>60곳의 주소·전화·스크린·좌석 수</li>
        <li>영화별 정보와 <strong>공식 예매 페이지</strong> 링크</li>
      </ul>
    </div>
    <div class="side-panel">
      <h3>관람 카드</h3>
      <ul class="note-list">
        <li>영화·날짜·극장·포맷·한 줄 기록으로 <strong>나만의 관람 카드</strong>를 만들 수 있습니다.</li>
        <li>카드는 영화의 장르·분위기·모티프(사막·재즈·눈보라·스타디움 등)를 도형과 색으로 그려 영화마다 다르게 만들어집니다.</li>
        <li>영화를 고르고 <strong>카드 뽑기</strong>를 누르면 C·R·SR·SSR 등급이 정해집니다(무료).</li>
        <li>C는 홀로그램 없는 매트 카드, R은 메탈릭 보더, SR·SSR은 카드를 기울이면 빛이 따라오는 포일 홀로그램 카드입니다.</li>
        <li>링크 하나로 뽑은 등급까지 그대로 친구와 카드를 주고받습니다.</li>
        <li>기록은 내 브라우저에만 저장되고, 로그인이나 결제가 필요 없습니다.</li>
      </ul>
    </div>
    <div class="side-panel">
      <h3>데이터 출처</h3>
      <ul class="note-list">
        <li><strong>영화 정보·박스오피스·개봉 일정</strong> — 영화진흥위원회 KOBIS</li>
        <li><strong>극장 정보</strong> — KOFIC 영화상영관정보, 행정안전부 공공데이터</li>
        <li>12월 17일 집계, 12월 18일 조회 기준입니다. 공공데이터포털 이용 조건에 따라 자유롭게 쓸 수 있는 자료를 바탕으로 합니다.</li>        <li>개봉일과 상영 정보는 극장 사정에 따라 바뀔 수 있습니다.</li>
      </ul>
    </div>
  </div>
  <div class="notice-box about-notice">
    <strong>이번주극장은 특정 극장사와 무관한 독립 서비스입니다.</strong><br/>
    예매·결제를 대행하지 않으며, 상영시간표·회차·잔여 좌석·요금은 각 극장 공식 페이지에서 확인해 주세요. 영화 포스터·스틸 이미지와 극장 로고는 사용하지 않습니다.
  </div>
</section>

<section class="section wrap" id="trailer">
  <div class="section-head"><div><h2 class="display">공식 예고편과 저작권</h2></div></div>
  <div class="grid grid-2">
    <div class="side-panel">
      <h3>어떤 영상만 넣었나요</h3>
      <ul class="note-list">
        <li>배급사·수입사·제작사·멀티플렉스의 <strong>공식 채널</strong>이 직접 올린 예고편만 골랐습니다.</li>
        <li>영상별로 실제 영상·제목·채널을 확인하고, <strong>외부 퍼가기(임베드)가 허용된 영상</strong>인지 확인했습니다.</li>
        <li>무단 재업로드·비공식 채널 영상, 퍼가기가 막힌 영상은 <strong>쓰지 않습니다</strong>(우회하지 않습니다).</li>
        <li>확인되지 않은 영화는 억지로 채우지 않고, YouTube 공식 검색 링크로 안내합니다.</li>
      </ul>
    </div>
    <div class="side-panel">
      <h3>어떻게 재생하나요</h3>
      <ul class="note-list">
        <li>영상은 <strong>YouTube 공식 퍼가기 플레이어</strong>로만 재생합니다. 파일을 내려받아 저장하거나 다시 올리지 않습니다.</li>
        <li>개인정보 보호 강화 모드(<span class="mono">youtube-nocookie.com</span>)를 쓰고, 누를 때만 플레이어를 불러옵니다.</li>
        <li>영상 옆에 <strong>공식 채널 이름과 원본 영상 제목</strong>을 함께 표시합니다.</li>
        <li>영상의 권리는 각 권리자에게 있습니다. 권리자가 공개·퍼가기 설정을 바꾸면 그에 따르며, 요청이 있으면 해당 영상을 즉시 빼겠습니다.</li>
      </ul>
    </div>
  </div>
  <div class="notice-box" style="margin-top:16px;">
    <strong>근거</strong> — 링크·임베드는 저작권법상 ‘전송’이 아니어서 전송권 직접 침해가 아니라는 것이 대법원의 확립된 판례입니다(대법원 2010. 3. 11. 선고 2009다80637, 2017. 9. 7. 선고 2017다222757). 반면 <strong>불법 유통물</strong>에 연결하는 임베드는 방조가 될 수 있습니다(대법원 2021. 9. 9. 선고 2017도19025 전원합의체). 그래서 권리자의 공식 채널이 공개하고 퍼가기를 허용한 영상만 사용합니다. YouTube 약관도 “임베드 가능한 YouTube 플레이어로 영상을 보여줄 수 있다”고 정하고 있습니다.
  </div>
</section>

<section class="section wrap" id="app">
  <div class="side-panel about-contact">
    <h3>휴대폰에서는 앱처럼</h3>
    <p class="small muted" style="margin:0 0 8px;">이번주극장은 별도 앱 설치 없이 웹 앱(PWA)으로 동작합니다. 아이폰은 사파리 공유 → <strong>홈 화면에 추가</strong>, 안드로이드는 브라우저 메뉴의 <strong>앱 설치</strong>를 누르면 주소창 없이 전체 화면으로 열리고, 한 번 연 페이지는 오프라인에서도 열립니다.</p>
    <p class="small muted" style="margin:0;">예매 버튼은 각 극장 <strong>공식 모바일 페이지</strong>로 연결합니다. 극장 앱이 설치돼 있고 그 주소에 앱 링크가 걸려 있으면 OS가 앱으로 열어 주고, 아니면 공식 웹이 그대로 열립니다(먹통이 되는 자동 실행은 쓰지 않습니다).</p>
  </div>
</section>

<section class="section wrap" id="contact">
  <div class="side-panel about-contact">
    <h3>의견·정정 제보</h3>
    <p class="small muted" style="margin:0;">영화나 극장 정보가 실제와 다르면 <a class="link-arrow" href="{REPO_URL}/issues" rel="noopener">GitHub 이슈</a>로 알려 주세요. 확인 후 반영하겠습니다.</p>
  </div>
</section>
"""
    ld = {
        "@context": "https://schema.org", "@type": "AboutPage",
        "name": "이번주극장 소개", "url": BASE + "about/", "inLanguage": "ko",
    }
    return page_shell(
        path="about/", title="소개",
        desc="이번주극장은 이번 주 개봉작·재개봉·박스오피스와 전국 60곳 극장 정보를 영화진흥위원회 KOBIS·공공데이터로 정리한 주간 영화 캘린더입니다. 관람 카드로 본 영화를 기록해 보세요.",
        body=body, root=root, active="about", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# CARDS PAGE
# ---------------------------------------------------------------------------
TAG_ORDER = ["이번 주 개봉", "재개봉·기념상영", "최근 개봉", "상영 중", "개봉 예정"]


GRADES = [
    ("C", "일반", "홀로그램 없는 매트 카드"),
    ("R", "레어", "은은한 메탈릭 보더"),
    ("SR", "슈퍼레어", "프리즘 포일 홀로그램"),
    ("SSR", "울트라레어", "골드·무지개 홀로그램"),
]


def cards_app_html(root):
    """관람 카드 앱 전체(고르기 · 카드 · 만들기 · 내 덱). /cards/ 와 통합 뷰가 함께 쓴다."""
    movie_opts = ""
    for tag in TAG_ORDER:
        ms = [m for m in MOVIES_ORDERED if m["tag"] == tag]
        if not ms:
            continue
        opts = "".join(
            f'<option value="{e(m["code"])}"{" selected" if m["code"]=="20250808" else ""}>{e(m["title"])} ({e(m["year"])}) · {e(m["genre"])}</option>'
            for m in ms
        )
        movie_opts += f'<optgroup label="{e(tag)}">{opts}</optgroup>'

    theater_opts = ""
    for r in REGIONS:
        ts = [t for t in THEATERS if t["regionSlug"] == r["slug"]]
        opts = "".join(
            f'<option value="{e(t["code"])}"{" selected" if t["code"]=="005064" else ""}>{e(t["name"])} · {e(t["district"])}</option>'
            for t in ts
        )
        theater_opts += f'<optgroup label="{e(r["label"])}">{opts}</optgroup>'

    default_m = MOVIES["20250808"]
    default_t = TH_BY_CODE["005064"]
    default_art = art_of(default_m["code"])
    default_fmts = default_m.get("formats") or ["2D"]
    format_opts = "".join(
        f'<option value="{e(f)}"{" selected" if f==default_fmts[0] else ""}>{e(f)}</option>' for f in default_fmts
    )

    def card_movie(m):
        director = re.sub(r"\s*,\s*", ", ", (m.get("director") or "").strip())
        art = art_of(m["code"])
        return {
            "code": m["code"], "title": m["title"], "titleEn": m["titleEn"], "genre": m["genre"],
            "rating": m["rating"], "runtime": runtime_display(m["runtime"]), "tag": m["tag"],
            "formats": m.get("formats") or [], "year": m["year"], "releaseDate": m["releaseDate"],
            "director": director, "synopsis": tidy_ko(m.get("synopsis") or ""),
            "dailyRank": m.get("dailyRank"), "dailyAudience": m.get("dailyAudience"),
            "dailyCumAudience": m.get("dailyCumAudience"),
            "weeklyRank": m.get("weeklyRank"), "weeklyAudience": m.get("weeklyAudience"),
            "art": art,
        }

    card_data = {
        "movies": [card_movie(m) for m in MOVIES_ORDERED],
        "theaters": [
            {"code": t["code"], "name": t["name"], "region": t["region"], "district": t["district"], "chain": t["chain"]}
            for t in THEATERS
        ],
        "grades": [{"key": g, "name": n, "desc": d} for g, n, d in GRADES],
    }
    data_json = json.dumps(card_data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    default_fmts_html = "".join(
        f'<span class="fmt-chip{" is-current" if f==default_fmts[0] else ""}">{e(f)}</span>' for f in default_fmts
    )
    guide_html = "".join(
        f'<li data-grade="{g}"><span class="gg">{g}</span><span class="gn">{e(n)}</span><span class="gd">{e(d)}</span></li>'
        for g, n, d in GRADES
    )
    default_director = re.sub(r"\s*,\s*", ", ", (default_m.get("director") or "").strip())

    return f"""
<section class="wrap" id="cardApp">
  <div id="receivedBanner" class="received-banner" hidden>
    <span id="receivedText">친구가 보낸 관람 카드입니다.</span>
    <button class="btn btn-primary btn-small" type="button" id="btnReceiveSave">이 카드를 내 덱에 담기</button>
  </div>

  <section class="picker" id="moviePicker" aria-labelledby="pickerTitle">
    <div class="picker-head">
      <div class="picker-head-l"><h2 id="pickerTitle">영화 고르기</h2><span class="pill pill-accent" id="pickerFilterLabel">전체</span></div>
      <span class="tiny muted" id="pickerCount">전체 42편</span>
    </div>
    <div class="picker-filter">
      <span class="ff-label">포맷 필터</span>
      {format_filter_html("cardFormatChips")}
    </div>
    <div class="picker-row" id="pickerRow" role="listbox" aria-label="포맷별 영화 카드 목록"></div>
  </section>

  <div class="cards-layout" style="margin-top:18px;">
    <div class="card-stage">
      <article class="viewing-card" id="viewingCard" data-grade="none" data-motif="{e(default_art['pattern'])}" tabindex="0" role="button" aria-label="관람 카드. 마우스나 손가락으로 기울이고, 누르면 뒷면이 보입니다.">
        <div class="v-face front">
          <div class="v-holo" id="vHolo" aria-hidden="true"></div>
          <div class="v-rays" aria-hidden="true"></div>
          <div class="v-sparkles" aria-hidden="true"></div>
          <div class="v-sheen" aria-hidden="true"></div>
          <div class="v-frame" aria-hidden="true"></div>
          <div class="v-top">
            <span class="v-edition" id="vEdition">FIRST EDITION</span>
            <span class="v-top-right">
              <span class="v-grade" id="vGrade" data-grade="none" title="아직 뽑지 않았어요" aria-label="등급 미정">?</span>
              <span class="v-no" id="vSerial">NO. —</span>
            </span>
          </div>
          <div class="v-title">
            <div class="v-kicker">
              <span class="v-motif" id="vMotif">{e(default_art['motif'])}</span>
              <span class="v-genre" id="vKicker">{e(default_m["genre"])}</span>
              <span class="v-rating" id="vRating" data-rating="12">{e(rating_display(default_m["rating"]))}</span>
            </div>
            <h2 id="vTitle">{e(default_m["title"])}</h2>
            <div class="v-en" id="vEn">{e(default_m["titleEn"])}</div>
          </div>
          <div class="v-art" id="vArt">
            <div class="v-scene" id="vScene" aria-hidden="true"></div>
            <div class="v-art-top">
              <span class="v-emblem" id="vEmblem" aria-hidden="true"></span>
              <span class="v-facts" id="vFacts"></span>
            </div>
            <div class="v-art-body">
              <p class="v-hook" id="vHook">{e(default_art['hook'])}</p>
              <div class="v-keys" id="vKeys">{''.join(f'<span>{e(k)}</span>' for k in default_art['keys'])}</div>
              <div class="v-fmts" id="vFormats">{default_fmts_html}</div>
            </div>
          </div>
          <div class="v-meta">
            <div class="cell"><div class="k">관람일</div><div class="val" id="vDate">2026-12-18</div></div>
            <div class="cell"><div class="k">포맷</div><div class="val" id="vFormat">2D</div></div>
            <div class="cell wide"><div class="k">극장</div><div class="val" id="vTheater">{e(default_t["name"])}</div></div>
          </div>
          <div class="v-note" id="vNote">“한 줄 기록을 남겨 보세요.”</div>
          <div class="v-foot"><span id="vDirector">감독 {e(default_director)}</span><span>눌러서 뒤집기 ↻</span></div>
        </div>
        <div class="v-face back">
          <div class="v-top">
            <span class="v-edition">FIELD NOTE</span>
            <span class="v-no" id="bNo">NO. —</span>
          </div>
          <div class="v-back-body">
            <h3 id="bTitle">{e(default_m["title"])}</h3>
            <div class="field"><div class="k">한 줄 기록</div><div class="v" id="bNote">—</div></div>
            <div class="field"><div class="k">관람 정보</div><div class="v" id="bMeta">2026-12-18 · {e(default_t["name"])} · 2D</div></div>
            <div class="field"><div class="k">영화 정보</div><div class="v" id="bMovie">—</div></div>
            <div class="field"><div class="k">등급</div><div class="v" id="bGrade">아직 뽑지 않았어요</div></div>
            <div class="tip">이 카드는 기록용이며 실제 티켓이 아닙니다. 포스터·스틸 이미지 없이 영화의 분위기만 도형과 색으로 그렸습니다.</div>
          </div>
          <div class="v-foot" style="justify-content:flex-end"><span>다시 누르면 앞면 ↻</span></div>
        </div>
      </article>
      <div class="card-controls">
        <button class="btn btn-ghost btn-small" type="button" id="btnFlip">카드 뒤집기</button>
        <button class="btn btn-ghost btn-small" type="button" id="btnNextMovie">다음 영화 카드 →</button>
      </div>
      <p class="card-hint">영화마다 장면·색·키워드가 다른 카드가 만들어집니다. 마우스나 손가락으로 기울이면 등급에 따라 홀로그램 빛이 따라오고, 누르면 앞·뒷면이 뒤집힙니다.</p>
      <ol class="stage-steps">
        <li><b>포맷·영화</b>를 고르고</li>
        <li><b>카드 뽑기</b>로 등급을 받고</li>
        <li><b>‘내 덱에 담기’</b>로 저장해요</li>
      </ol>
      <p class="sr-only" id="cardLive" aria-live="polite"></p>
    </div>

    <aside class="builder" aria-label="관람 카드 만들기">
      <h3>내 관람 카드 만들기</h3>
      <p class="small muted" style="margin:0;">포맷과 영화를 고르고 카드를 뽑아 보세요. ‘내 덱에 담기’를 누르면 등급과 함께 이 브라우저에 저장됩니다.</p>

      <div class="field-row two">
        <div class="field">
          <label for="fMovie">영화 <span class="label-count" id="movieCount">42편</span></label>
          <select id="fMovie">{movie_opts}</select>
        </div>
        <div class="field">
          <label for="fDate">관람일</label>
          <input type="date" id="fDate" value="2026-12-18" min="2020-01-01" max="2030-12-31"/>
        </div>
      </div>
      <p class="tiny muted" id="movieFormats" style="margin:6px 0 0;">상영 포맷: —</p>
      <div class="field-row two">
        <div class="field">
          <label for="fTheater">극장</label>
          <select id="fTheater">{theater_opts}</select>
        </div>
        <div class="field">
          <label for="fFormat">관람 포맷</label>
          <select id="fFormat">{format_opts}</select>
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="fNote">한 줄 기록 (최대 60자)</label>
          <input type="text" id="fNote" maxlength="60" placeholder="예: 자막 없이도 좋았던 장면" autocomplete="off"/>
        </div>
        <div class="field">
          <label for="fUser">닉네임 또는 핸들 (선택, 최대 20자)</label>
          <input type="text" id="fUser" maxlength="20" placeholder="실명 대신 닉네임만" autocomplete="off"/>
        </div>
      </div>

      <div class="draw-box" id="drawBox">
        <div class="draw-head">
          <div>
            <span class="draw-kicker">CARD DRAW · 등급 뽑기</span>
            <strong class="draw-result" id="drawResult" data-grade="none" aria-live="polite">아직 뽑지 않았어요</strong>
          </div>
          <button class="btn btn-primary btn-draw" type="button" id="btnDraw">카드 뽑기</button>
        </div>
        <ul class="grade-guide" id="gradeGuide" aria-label="등급별 카드 재질">{guide_html}</ul>
        <p class="tiny muted draw-note">등급은 카드·내 덱·공유 링크에 함께 저장됩니다. C는 홀로그램 없는 매트 카드, R은 메탈릭 보더, SR·SSR은 카드를 기울이면 빛이 따라오는 포일 홀로그램 카드입니다.</p>
      </div>

      <div class="form-actions">
        <button class="btn btn-primary" type="button" id="btnSave">내 덱에 담기</button>
        <a class="btn btn-ghost" href="{root}#week">이번 주 영화 보기</a>
      </div>

      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line);">
        <label class="small" for="shareUrl" style="font-size:13.5px;font-weight:600;color:var(--muted);display:block;margin-bottom:6px;">친구에게 보낼 카드 링크</label>
        <div class="share-box">
          <input type="text" id="shareUrl" readonly aria-label="공유 링크"/>
          <button class="btn btn-ghost btn-small" type="button" id="btnShare" style="flex:none;">복사</button>
        </div>
        <div class="copy-status" id="copyStatus" role="status" aria-live="polite"></div>
        <p class="tiny muted" style="margin:4px 0 0;">링크를 받은 사람은 같은 카드와 등급을 보게 되고, ‘내 덱에 담기’로 자기 카드처럼 받아 둘 수 있습니다. 서버에는 아무것도 저장되지 않습니다.</p>
      </div>
    </aside>
  </div>

  <section class="deck-section" aria-labelledby="deckTitle">
    <div class="section-head" style="margin-bottom:6px;">
      <div><h2 class="display" id="deckTitle" style="font-size:clamp(26px,4vw,36px);">내 덱 — <span id="deckCount">0</span>장</h2>
      <p class="small muted" style="margin-top:6px;">카드를 누르면 위로 불러오고, 오른쪽 위 ×로 삭제합니다. 최대 60장까지 저장됩니다.</p>
      <p class="tiny muted deck-note" id="deckNote" hidden></p></div>
    </div>
    <div class="deck-grid" id="deckGrid"></div>
  </section>

  <div class="notice-box" style="margin-top:24px;">
    <strong>기록은 이 기기의 브라우저에만 저장됩니다.</strong> 서버로 보내지 않으며, 시크릿 모드나 브라우저 내용을 지우면 덱이 비워져요. 공유 링크에는 입력한 영화·날짜·극장·포맷·한 줄 기록·닉네임과 뽑은 등급만 담깁니다. 한 번 보낸 링크와 상대방 브라우저에 저장된 사본은 되돌릴 수 없으니 개인정보나 민감한 내용은 적지 마세요. 등급 뽑기는 결제·현금 거래가 없는 무료 재미 요소이고, 이 카드는 실제 티켓이 아니며 예매를 대행하지 않습니다.
  </div>
</section>

<script type="application/json" id="cardData">{data_json}</script>
"""


HUB_CARDS_INTRO = """
<p class="lede hub-lede">영화를 고르고 카드를 뽑으면 등급이 붙어요. 영화마다 사막·재즈·눈보라·스타디움처럼 장면과 색이 다른 카드가 만들어지고, 등급이 높을수록 포일 홀로그램이 화려해집니다. 링크 하나로 친구와 주고받아요.</p>
"""


def build_cards_page():
    root = "../"
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("관람 카드 덱", None)])}
<section class="cards-hero wrap">
  <span class="eyebrow">관람 카드</span>
  <h1 class="display" style="margin-top:16px;font-size:clamp(40px,7vw,72px)">관람 카드 덱</h1>
  <p class="lede" style="margin-top:16px;max-width:60ch;">영화를 고르고 카드를 뽑으면 <b>C · R · SR · SSR</b> 등급이 붙어요. 영화마다 다른 장면·색·키워드로 카드가 만들어지고, 등급이 높을수록 포일 홀로그램이 화려해져요. 링크 하나로 친구와 주고받을 수 있습니다.</p>
</section>
{cards_app_html(root)}
"""
    ld = {
        "@context": "https://schema.org", "@type": "WebApplication",
        "name": "이번주극장 관람 카드 덱", "url": BASE + "cards/", "inLanguage": "ko",
        "applicationCategory": "EntertainmentApplication",
        "description": "영화를 고르고 카드를 뽑아 C·R·SR·SSR 등급의 홀로그래픽 관람 카드를 만들고 내 덱에 담아 친구와 링크로 주고받는 무료 도구. 영화마다 다른 장면·색·키워드로 카드가 만들어집니다.",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "KRW"},
    }
    return page_shell(
        path="cards/", title="관람 카드 덱 — 영화별로 다른 홀로그래픽 관람 카드",
        desc="영화를 고르고 카드를 뽑으면 C·R·SR·SSR 등급이 붙는 홀로그래픽 관람 카드. 사막·재즈·눈보라·스타디움처럼 영화마다 다른 장면·색·키워드로 만들어지고, 포맷 필터로 지원 영화만 골라 내 덱에 모아 링크 하나로 친구와 주고받으세요.",
        body=body, root=root, active="cards", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# 404, robots, sitemap, main
# ---------------------------------------------------------------------------
def build_404():
    root = ""
    body = f"""
<section class="hero wrap" style="min-height:56vh;display:flex;flex-direction:column;justify-content:center;">
  <span class="eyebrow">페이지를 찾을 수 없어요</span>
  <h1 class="display" style="margin-top:16px;">이 페이지는<br/>상영이 끝났어요</h1>
  <p class="lede" style="margin-top:16px;max-width:44ch;">주소가 바뀌었거나 없는 페이지입니다. 이번 주 캘린더로 돌아가 영화를 골라 보세요.</p>
  <div class="btn-row" style="margin-top:22px;">
    <a class="btn btn-primary" href="{week_url(root)}">이번 주 캘린더</a>
    <a class="btn btn-ghost" href="{root}index.html">홈으로</a>
  </div>
</section>
"""
    return page_shell(path="404.html", title="404 — 페이지를 찾을 수 없습니다", desc="요청한 페이지를 찾을 수 없습니다.", body=body, root=root, active="none")


def write(path, content):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(content)


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT, exist_ok=True)

    # assets
    os.makedirs(os.path.join(OUT, "assets"), exist_ok=True)
    for fn in ["style.css", "app.js", "calendar.js", "site.js", "search.js", "motion.js", "logo.svg"]:
        shutil.copyfile(os.path.join(ASSETS, fn), os.path.join(OUT, "assets", fn))
    os.makedirs(os.path.join(OUT, "assets", "icons"), exist_ok=True)
    for fn in os.listdir(os.path.join(ASSETS, "icons")):
        shutil.copyfile(os.path.join(ASSETS, "icons", fn), os.path.join(OUT, "assets", "icons", fn))

    # PWA: manifest + service worker (사이트 루트 기준 상대 경로)
    manifest = {
        "id": BASE,
        "name": f"{SITE} — 주간 영화 캘린더",
        "short_name": SITE,
        "description": "이번 주 개봉작·재개봉과 전국 60곳 극장, 공식 예고편을 한 화면에. 예매는 각 극장 공식 페이지에서.",
        "lang": "ko",
        "dir": "ltr",
        "start_url": "./index.html?src=pwa",
        "scope": "./",
        "display": "standalone",
        "display_override": ["standalone", "minimal-ui"],
        "orientation": "any",
        "background_color": "#f2f4f6",
        "theme_color": "#00a862",
        "categories": ["entertainment", "lifestyle"],
        "icons": [
            {"src": "assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": "assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": "assets/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
        "shortcuts": [
            {"name": "이번 주 캘린더", "short_name": "주간", "url": f"./week/{WEEK_SLUG}/"},
            {"name": "내 영화 캘린더", "short_name": "내 캘린더", "url": "./calendar/"},
            {"name": "영화 42편", "short_name": "영화", "url": "./movies/"},
        ],
    }
    with open(os.path.join(OUT, "manifest.webmanifest"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    with open(os.path.join(OUT, "sw.js"), "w", encoding="utf-8") as f:
        f.write(SW_JS)

    urls = []  # (path, priority, changefreq)

    # home
    write("index.html", build_hub()); urls.append(("", "1.0", "daily"))

    # week
    write(f"week/{WEEK_SLUG}/index.html", build_week()); urls.append((f"week/{WEEK_SLUG}/", "0.9", "daily"))

    # movies index + pages
    write("movies/index.html", build_movies_index()); urls.append(("movies/", "0.8", "weekly"))
    for m in MOVIES_ORDERED:
        write(f"movies/{m['slug']}/index.html", build_movie_page(m))
        urls.append((f"movies/{m['slug']}/", "0.7", "weekly"))

    # theaters index + pages
    write("theaters/index.html", build_theaters_index()); urls.append(("theaters/", "0.8", "weekly"))
    for t in THEATERS:
        write(f"theaters/{t['code']}/index.html", build_theater_page(t))
        urls.append((f"theaters/{t['code']}/", "0.6", "monthly"))

    # regions
    for r in REGIONS:
        write(f"regions/{r['slug']}/index.html", build_region_page(r))
        urls.append((f"regions/{r['slug']}/", "0.7", "weekly"))

    # specials
    for s in SPECIALS:
        write(f"specials/{s['slug']}/index.html", build_special_page(s))
        urls.append((f"specials/{s['slug']}/", "0.6", "weekly"))

    # cards, about
    write("calendar/index.html", build_calendar_page()); urls.append(("calendar/", "0.9", "weekly"))
    write("cards/index.html", build_cards_page()); urls.append(("cards/", "0.8", "monthly"))
    write("about/index.html", build_about()); urls.append(("about/", "0.5", "monthly"))

    # 404
    write("404.html", build_404())

    # robots.txt
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml\n")

    # sitemap.xml
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p, pri, freq in urls:
        sm.append(f"  <url><loc>{BASE}{p}</loc><lastmod>{LAST_MOD}</lastmod><changefreq>{freq}</changefreq><priority>{pri}</priority></url>")
    sm.append("</urlset>")
    write("sitemap.xml", "\n".join(sm) + "\n")

    # .nojekyll
    with open(os.path.join(OUT, ".nojekyll"), "w") as f:
        f.write("")

    print(f"built {len(urls)} URLs into {OUT}")
    print(f"  movies: {len(MOVIES)} · theaters: {len(THEATERS)} · regions: {len(REGIONS)} · specials: {len(SPECIALS)}")


if __name__ == "__main__":
    main()
