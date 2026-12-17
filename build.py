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
REPO_URL = "https://github.com/cfz566stzm-png/thisweek-theater"

REGIONS = [
    {"slug": "seoul", "label": "서울", "full": "서울특별시", "title": "서울 영화관",
     "blurb": "용산·코엑스·월드타워·영등포 등 서울 16곳의 스크린·좌석·주소와 공식 예매 링크를 정리했습니다."},
    {"slug": "gyeonggi", "label": "경기", "full": "경기도", "title": "경기 영화관",
     "blurb": "하남스타필드·소풍·의정부·평촌·오리·일산 등 경기 10곳. 수도권 외곽과 신도시 극장을 함께 담았습니다."},
    {"slug": "chungnam", "label": "충남·천안", "full": "충청남도", "title": "천안·충남 영화관",
     "blurb": "천안 7곳(터미널·펜타포트·천안·청당·불당·메가박스 천안·인디플러스·천안인생극장 포함)과 아산·논산·공주·서산·당진까지 충남 14곳."},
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
with open(os.path.join(DATA, "theaters.json"), encoding="utf-8") as f:
    THEATERS = json.load(f)
with open(os.path.join(DATA, "boxoffice.json"), encoding="utf-8") as f:
    BO = json.load(f)
with open(os.path.join(DATA, "specials.json"), encoding="utf-8") as f:
    SPECIALS = json.load(f)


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
    ("20250808", "오늘 37만 5,506명 · 일별 1위", "12.16 개봉 · 12세 · 149분 · IMAX·4D·ScreenX"),
    ("20262701", "일별 2위 · 누적 18만 1,925명", "12.16 개봉 · 12세 · 150분 · IMAX 포함"),
    ("20050082", "재개봉 클래식 · 일별 17위", "미셸 공드리 · 15세 · 107분"),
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


def format_youtube(query):
    return "https://www.youtube.com/results?search_query=" + quote(query)


# ---------------------------------------------------------------------------
# Shared layout
# ---------------------------------------------------------------------------
NAV = [
    ("week", "이번 주 캘린더", "week/2026-w51/"),
    ("movies", "영화", "movies/"),
    ("theaters", "극장", "theaters/"),
    ("cards", "관람 카드", "cards/"),
    ("about", "소개", "about/"),
]

LOGO_SVG = (
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    '<rect x="2.6" y="4.6" width="18.8" height="14.8" rx="3.6" stroke="currentColor" stroke-width="2"/>'
    '<path d="M6.6 10h10.8M8.8 14h6.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    "</svg>"
)


def header_html(root, active):
    links = []
    for key, label, path in NAV:
        cur = ' aria-current="page"' if key == active else ""
        links.append(f'<a href="{root}{path}"{cur}>{e(label)}</a>')
    return f"""
<header class="site-header">
  <div class="wrap header-in">
    <a class="brand" href="{root}index.html" aria-label="{SITE} 홈">
      <span class="brand-mark">{LOGO_SVG}</span>
      <span><span class="brand-name">{SITE}</span><span class="brand-sub">{SITE_SUB} · 2026 W51</span></span>
    </a>
    <nav class="nav" aria-label="주 메뉴">{''.join(links)}</nav>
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
        <p class="small muted" style="margin:0 0 10px;max-width:38ch;">이번 주, 극장에서 뭐 볼까를 10초에 결정하는 주간 영화 캘린더. 본 영화는 홀로그래픽 관람 카드로 남기고 친구와 링크로 나눠요.</p>
        <p class="tiny muted" style="margin:0;">공식 예매처가 아닙니다 · 예매·결제를 대행하지 않습니다.<br/>포스터 이미지와 극장 로고·BI는 사용하지 않습니다.</p>
      </div>
      <div>
        <h4>둘러보기</h4>
        <a href="{root}index.html">홈 — 10초 결정</a>
        <a href="{week_url(root)}">51주차 극장 캘린더</a>
        <a href="{cards_url(root)}">관람 카드 덱</a>
        <a href="{movies_index_url(root)}">영화 42편</a>
        <a href="{theaters_index_url(root)}">극장 60곳</a>
      </div>
      <div>
        <h4>지역 · 안내</h4>
        {''.join(f'<a href="{region_url(root, r["slug"])}">{e(r["title"])}</a>' for r in REGIONS)}
        <a href="{about_url(root)}">소개 · 데이터 출처</a>
        <a href="{REPO_URL}" rel="noopener">GitHub 저장소</a>
      </div>
    </div>
    <div class="footer-note">
      <p><strong>데이터 출처 · 기준일</strong> — 영화 정보·박스오피스·개봉스케줄: 영화진흥위원회 KOBIS(영화정보 DB·영화 상세정보·일별/주간 박스오피스·개봉스케줄, 2026-12-17 집계, 2026-12-18 조회) · 극장 현황: KOFIC 영화상영관정보(5개 권역 699행 중 엄선 60곳) · 인허가 대조: 행정안전부_문화_영화상영관(공공데이터포털 15045008, CSV 5,245행·영업/정상 3,481행, 최종수정 2026-12-16).</p>
      <p>이용허락범위 제한 없음(공공데이터포털). 포스터·스틸·극장 BI 미사용, 타사 좌석도·상영시간표 크롤링 없음. 영화명·극장명은 사실적 언급이며 각 상표는 권리자에게 있습니다.</p>
      <p>© 2026 {SITE} · 개인 운영 · 데이터 오류·정정 제보는 <a href="{REPO_URL}/issues" rel="noopener" style="text-decoration:underline">GitHub 이슈</a>로 받습니다.</p>
    </div>
  </div>
</footer>"""


def page_shell(*, path, title, desc, body, root, active, jsonld=None, body_class="", og_type="website", head_extra=""):
    canonical = BASE + path
    full_title = title if SITE in title else f"{title} — {SITE}"
    ld = ""
    if jsonld is not None:
        arr = jsonld if isinstance(jsonld, list) else [jsonld]
        for obj in arr:
            ld += f'<script type="application/ld+json">{json_ld(obj)}</script>\n'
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
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin/>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" crossorigin/>
<link rel="stylesheet" href="{root}assets/style.css"/>
{head_extra}{ld}</head>
<body{(' class="' + body_class + '"') if body_class else ''}>
<a class="skip-link" href="#main">본문으로 건너뛰기</a>
{header_html(root, active)}
<main id="main">
{body}
</main>
{footer_html(root)}
<script src="{root}assets/app.js" defer></script>
</body>
</html>"""


def crumbs(root, items):
    """items: list of (label, href or None)"""
    out = []
    for i, (label, href) in enumerate(items):
        if i:
            out.append('<span aria-hidden="true">/</span>')
        if href:
            out.append(f'<a href="{href}">{e(label)}</a>')
        else:
            out.append(f'<span aria-current="page">{e(label)}</span>')
    return f'<nav class="crumbs wrap" aria-label="현재 위치">{"".join(out)}</nav>'


# ---------------------------------------------------------------------------
# Reusable cards
# ---------------------------------------------------------------------------
def movie_card(m, root, show_syn=False):
    aud = ""
    if m.get("dailyRank"):
        aud = f'<span>12.17 {m["dailyRank"]}위 · {fmt_num(m["dailyAudience"])}명</span>'
    elif m.get("tag") == "개봉 예정":
        aud = f'<span>{e(m["releaseDate"][5:])} 개봉 예정</span>'
    else:
        aud = f'<span>{e(m["rating"] or "등급 정보 없음")}</span>'
    syn = f'<p class="syn">{e(m["synopsis"][:120])}…</p>' if (show_syn and m.get("synopsis")) else ""
    return f"""<a class="card movie-card card-interactive" href="{movie_url(root, m)}">
  <div class="top">{tag_pill(m["tag"])}<span class="genre">{e(m["genre"] or "영화")}</span></div>
  <h3>{e(m["title"])}</h3>
  <div class="en">{e(m["titleEn"])}</div>
  <div class="meta"><span>{e(m["releaseDate"] or "개봉일 미정")}</span><span>{e(m["runtime"] or "—")}</span><span>{e(m["rating"] or "—")}</span></div>
  {syn}
  <div class="foot">{aud}<span class="link-arrow" aria-hidden="true">보기 →</span></div>
</a>"""


def movie_card_mini(m, root):
    return f"""<a class="card movie-card card-interactive" href="{movie_url(root, m)}">
  <div class="top">{tag_pill(m["tag"])}<span class="genre">{e(m["genre"] or "영화")}</span></div>
  <h3>{e(m["title"])}</h3>
  <div class="meta"><span>{e(m["releaseDate"] or "—")}</span><span>{e(m["runtime"] or "—")}</span></div>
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
    return f"""<a class="card special-card card-interactive" href="{special_url(root, s["slug"])}">
  <div class="special-band" style="background:linear-gradient(135deg,{b[0]},{b[1]})"></div>
  <div class="body">
    <span class="kick">{e(s["kicker"])}</span>
    <h3>{e(s["title"])}</h3>
    <p>{e(s["short"])}</p>
    <div class="foot"><span>{cnt}편 큐레이션</span><span class="link-arrow" aria-hidden="true">읽기 →</span></div>
  </div>
</a>"""


# ---------------------------------------------------------------------------
# HOME
# ---------------------------------------------------------------------------
def build_home():
    root = ""
    top10 = BO["dailyTop40"][:10]
    picks_html = ""
    for i, (code, d1, d2) in enumerate(HOME_PICKS, 1):
        m = MOVIES[code]
        picks_html += f"""<a class="pick" href="{movie_url(root, m)}">
      <span class="no">{i:02d}</span>
      <span><span class="t">{e(m["title"])}</span><span class="d">{e(d2)} · {e(d1)}</span></span>
      <span class="arrow" aria-hidden="true">→</span>
    </a>"""

    this_week_cards = "".join(movie_card(m, root) for m in THIS_WEEK_RELEASES)
    classics_cards = "".join(movie_card(m, root) for m in CLASSICS[:4])
    upcoming_cards = "".join(movie_card(m, root) for m in UPCOMING)
    regions_html = "".join(region_card(r, root) for r in REGIONS)
    specials_html = "".join(special_card(s, root) for s in SPECIALS[:3])
    later_rows = "".join(
        f'<li><div class="rank-row"><span class="rk" style="font-size:13px;width:74px">{e(d)}</span>'
        f'<span><span class="ti">{e(t)}</span><br/><span class="su">{e(g)}</span></span><span></span></div></li>'
        for d, t, g in LATER_DEC_RELEASES[:8]
    )

    body = f"""
<section class="hero wrap">
  <div class="hero-grid">
    <div>
      <span class="eyebrow">2026년 12월 18일 금요일 · 51주차</span>
      <h1 class="display">이번 주,<br/>극장에서 <em>뭐 볼까</em></h1>
      <p class="lede">공공데이터로 정리한 이번 주 개봉작·재개봉·전국 60곳 극장. 10초 안에 고르고, 예매는 각 극장 공식 페이지에서 하세요.</p>
      <div class="btn-row">
        <a class="btn btn-primary" href="{week_url(root)}">이번 주 캘린더 보기</a>
        <a class="btn btn-ghost" href="{cards_url(root)}">관람 카드 만들기</a>
      </div>
      <div class="hero-stats">
        <span><b>42</b>편 영화</span><span><b>60</b>곳 극장</span><span><b>5</b>개 지역</span><span>기준 <b>2026-12-17</b> KOBIS</span>
      </div>
    </div>
    <aside class="decision" aria-label="10초 결정 보드">
      <div class="decision-top"><span class="pill pill-accent">10초 결정 보드</span><span class="tiny muted">12.17 KOBIS 기준</span></div>
      <h2>지금 가장 많이 보는 세 편</h2>
      <p class="hint">탭하면 영화 페이지로 이동합니다.</p>
      {picks_html}
    </aside>
  </div>
</section>

<section class="section wrap" id="new-this-week">
  <div class="section-head">
    <div><span class="num">01 — NEW THIS WEEK</span><h2 class="display">이번 주 개봉작 5편</h2>
      <p>12월 14–20일, KOBIS 개봉스케줄에 등록된 이번 주 개봉작. 개봉일·러닝타임·등급은 KOBIS 영화정보 기준입니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}">51주차 캘린더 →</a>
  </div>
  <div class="grid grid-3">{this_week_cards}</div>
</section>

<section class="section wrap" id="boxoffice">
  <div class="section-head">
    <div><span class="num">02 — BOX OFFICE</span><h2 class="display">오늘의 박스오피스 TOP 10</h2>
      <p>2026년 12월 17일(목) KOBIS 일별 박스오피스 · 12월 18일 오전 조회. 관객 수 기준이며 전일 대비 변동을 함께 표시합니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}#daily">30위까지 보기 →</a>
  </div>
  {rank_list(top10, root, 10, show_share=True)}
</section>

<section class="section wrap" id="rerelease">
  <div class="section-head">
    <div><span class="num">03 — RE-RELEASE &amp; CLASSICS</span><h2 class="display">재개봉·기념상영</h2>
      <p>12.17 일별 집계에 이름을 올린 재개봉 클래식. 이번 주말 극장에서 다시 만날 수 있는 작품들입니다.</p></div>
    <a class="link-arrow" href="{special_url(root, 'yearend-classics')}">연말 재개봉 가이드 →</a>
  </div>
  <div class="grid grid-4">{classics_cards}</div>
</section>

<section class="section wrap" id="special">
  <div class="section-head">
    <div><span class="num">04 — EDITORIAL</span><h2 class="display">이번 주의 특별전·가이드</h2>
      <p>영화를 고르는 기준이 되는 큐레이션. 포스터 없이, 데이터와 짧은 해설로만 정리했습니다.</p></div>
  </div>
  <div class="grid grid-3">{specials_html}</div>
</section>

<section class="section wrap" id="upcoming">
  <div class="section-head">
    <div><span class="num">05 — NEXT WEEK</span><h2 class="display">다음 주 개봉 예고</h2>
      <p>KOBIS 개봉스케줄 기준 12월 23일(수)~24일(목) 개봉 예정작. 아래 ‘더 보기’에는 12월 말 개봉 예정도 정리했습니다.</p></div>
    <a class="link-arrow" href="{special_url(root, 'new-this-week')}">이번 주 개봉작 읽기 →</a>
  </div>
  <div class="grid grid-3">{upcoming_cards}</div>
  <div class="grid grid-2" style="margin-top:16px">
    <div class="side-panel">
      <h3>12월 남은 개봉 예정 (KOBIS 개봉스케줄)</h3>
      <ol class="rank-list" style="margin-top:8px">{later_rows}</ol>
      <p class="tiny muted" style="margin:10px 0 0;">출처: KOBIS 개봉스케줄 2026년 12월 (2026-12-18 조회). 개봉일은 변경될 수 있습니다.</p>
    </div>
    <div class="side-panel">
      <h3>왜 ‘이번주극장’인가요?</h3>
      <p class="small muted">상영시간표·회차는 이미 통합 서비스가 있습니다. 이번주극장은 <strong>이번 주 무엇이 걸려 있는지 10초에 결정</strong>하고, 본 영화를 <strong>홀로그래픽 관람 카드</strong>로 남겨 친구와 링크로 나누는 데 집중합니다. 포스터·로고 없이 타이포그래피로만 읽고, 회차·잔여 좌석은 각 극장 공식 페이지로 보냅니다.</p>
      <p class="small muted">로그인도, 결제도, 확률형 요소도 없습니다. 기록은 내 브라우저에만 저장됩니다.</p>
      <a class="link-arrow" href="{about_url(root)}">서비스 소개·데이터 출처 →</a>
    </div>
  </div>
</section>

<section class="section wrap" id="regions">
  <div class="section-head">
    <div><span class="num">06 — REGIONS</span><h2 class="display">지역별 극장</h2>
      <p>KOFIC 영화상영관정보와 행정안전부 인허가 데이터로 확인한 5개 권역 60곳. 극장별 페이지에서 주소·전화·스크린·좌석·공식 페이지를 볼 수 있습니다.</p></div>
    <a class="link-arrow" href="{theaters_index_url(root)}">극장 60곳 전체 →</a>
  </div>
  <div class="grid grid-4" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">{regions_html}</div>
</section>

<section class="section wrap" id="cards-teaser">
  <div class="side-panel" style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:24px;align-items:center;border-radius:24px;padding:clamp(20px,3vw,32px);background:linear-gradient(150deg,var(--surface),var(--paper-2));">
    <div>
      <span class="eyebrow">VIEWING CARD DECK</span>
      <h2 class="display" style="font-size:clamp(28px,4vw,42px);margin-top:14px;">본 영화를, 홀로그래픽 카드로.</h2>
      <p class="lede" style="margin-top:12px;">영화·날짜·극장·포맷·한 줄 기록으로 나만의 관람 카드를 만들고, 링크 하나로 친구와 맞교환하세요. 첫 관람은 First Edition, 재개봉·기념상영은 Holographic Edition. 좌석 정보·확률형·결제 없음.</p>
      <div class="btn-row" style="margin-top:20px;">
        <a class="btn btn-primary" href="{cards_url(root)}">관람 카드 덱 열기</a>
        <a class="btn btn-ghost" href="{week_url(root)}">이번 주 영화 고르기</a>
      </div>
    </div>
    <div style="font-size:13px;line-height:1.95;color:var(--muted);border-left:2px solid var(--line);padding-left:20px;">
      <div>FIRST EDITION — 이번 주 개봉</div>
      <div>HOLOGRAPHIC EDITION — 재개봉·기념상영</div>
      <div>SCREENING EDITION — 상영 중</div>
      <div>PREVIEW EDITION — 개봉 예정</div>
      <div style="margin-top:8px;color:var(--ink-2);">Deck Builder · localStorage · URL 공유</div>
    </div>
  </div>
</section>

<section class="section wrap" id="discount">
  <div class="section-head">
    <div><span class="num">07 — SAVE</span><h2 class="display">관람료 아끼는 체크리스트</h2>
      <p>조조·심야, 문화가 있는 날, 공식 할인권, 통신사·카드 혜택. 결제 전에 확인할 다섯 가지를 정리했습니다.</p></div>
    <a class="link-arrow" href="{special_url(root, 'booking-discounts')}">체크리스트 전체 →</a>
  </div>
  <div class="grid grid-3">
    <div class="card" style="padding:18px"><h3>조조 · 심야</h3><p class="small muted" style="margin:8px 0 0;">이른 오전과 늦은 밤 회차가 가장 저렴한 경우가 많습니다. 기준 시간은 극장마다 다릅니다.</p></div>
    <div class="card" style="padding:18px"><h3>문화가 있는 날</h3><p class="small muted" style="margin:8px 0 0;">12월은 12월 30일(수). 참여 극장·할인 범위는 공식 안내를 확인하세요.</p></div>
    <div class="card" style="padding:18px"><h3>공식 할인권 · 제휴 카드</h3><p class="small muted" style="margin:8px 0 0;">KOFIC 할인권, 통신사·카드·포인트 혜택은 조건이 자주 바뀝니다. 예매 직전 공식 앱에서 확인하세요.</p></div>
  </div>
  <p class="tiny muted" style="margin-top:14px;">이번주극장은 할인권을 판매하지 않고 특정 프로모션을 광고하지 않습니다. 공식 안내를 확인하는 방법만 안내합니다.</p>
</section>
"""

    ld = [
        {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": SITE,
            "url": BASE,
            "description": "이번 주 개봉작·재개봉·전국 극장을 공공데이터로 정리한 주간 영화 캘린더와 홀로그래픽 관람 카드 덱.",
            "inLanguage": "ko",
            "potentialAction": {
                "@type": "SearchAction",
                "target": BASE + "movies/?q={search_term_string}",
                "query-input": "required name=search_term_string",
            },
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
        desc="이번 주 개봉작·재개봉·박스오피스·전국 60곳 극장을 공공데이터로 정리한 주간 영화 캘린더. 본 영화는 홀로그래픽 관람 카드로 남기고 친구와 나눠요. 예매는 각 극장 공식 페이지에서.",
        body=body, root=root, active="home", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# WEEK PAGE
# ---------------------------------------------------------------------------
def build_week():
    root = "../../"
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
        f'<div class="day {"today" if cls=="today" else ""} {"sat" if cls=="sat" else ""}"><div class="wd">{"금" if cls=="today" else wd}</div><div class="dn">{d}</div><div class="ev">{e(ev)}</div></div>'
        for wd, d, cls, ev in days
    )

    this_week_cards = "".join(movie_card(m, root) for m in THIS_WEEK_RELEASES)
    classics_cards = "".join(movie_card(m, root) for m in CLASSICS)
    upcoming_cards = "".join(movie_card(m, root) for m in UPCOMING)
    specials_html = "".join(special_card(s, root) for s in SPECIALS)
    later_rows = "".join(
        f'<li><div class="rank-row"><span class="rk" style="font-size:13px;width:82px">{e(d)}</span>'
        f'<span><span class="ti">{e(t)}</span><br/><span class="su">{e(g)}</span></span><span></span></div></li>'
        for d, t, g in LATER_DEC_RELEASES
    )

    # week partial top 15
    partial_rows = "".join(
        f'<li><div class="rank-row"><span class="rk">{i:02d}</span><span><span class="ti">{e(r["title"])}</span><br/><span class="su">개봉 {e(r["releaseDate"] or "—")}</span></span><span class="aud"><b>{fmt_num(r["audience"])}명</b><span>12.14–12.17 합계</span></span></div></li>'
        for i, r in enumerate(BO["weekPartialTop"][:12], 1)
    )

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("51주차 극장 캘린더", None)])}
<section class="hero wrap" style="padding-top:22px;">
  <span class="eyebrow">WEEK 51 · {e(WEEK_RANGE)}</span>
  <h1 class="display" style="margin-top:18px;">51주차<br/>극장 캘린더</h1>
  <p class="lede" style="margin-top:18px;max-width:52ch;">이번 주 개봉·재개봉·박스오피스·다음 주 예고를 한 장에. KOBIS 집계 기준일은 2026년 12월 17일(목)입니다.</p>
  <div class="btn-row" style="margin-top:22px;">
    <a class="btn btn-primary" href="#daily">일별 박스오피스 보기</a>
    <a class="btn btn-ghost" href="{cards_url(root)}">관람 카드 만들기</a>
  </div>
  <div class="week-strip" style="margin-top:30px;" aria-label="51주차 날짜">
    {strip}
  </div>
</section>

<section class="section wrap" id="new-this-week">
  <div class="section-head">
    <div><span class="num">01 — OPENING THIS WEEK</span><h2 class="display">이번 주 개봉 5편</h2>
      <p>12월 16일(수) 4편, 12월 17일(목) 1편. KOBIS 개봉스케줄·영화정보 기준.</p></div>
  </div>
  <div class="grid grid-3">{this_week_cards}</div>
</section>

<section class="section wrap" id="daily">
  <div class="section-head">
    <div><span class="num">02 — DAILY BOX OFFICE</span><h2 class="display">12.17(목) 일별 박스오피스</h2>
      <p>KOBIS 일별 박스오피스 상위 30편. 관객 수·누적 관객·매출 점유율은 12월 17일(목) 기준입니다. 제목을 누르면 영화 페이지로 이동합니다.</p></div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.5fr) minmax(0,.9fr);gap:32px;" id="dailyGrid">
    {rank_list(BO["dailyTop40"][:30], root, 30, show_share=True)}
    <aside>
      <div class="side-panel">
        <h3>이번 주(12.14–12.17) 누적 관객</h3>
        <p class="tiny muted" style="margin:4px 0 2px;">KOBIS 일별 박스오피스를 합산한 참고치입니다. (12.17 기준, 주간 공식 집계 전)</p>
        <ol class="rank-list" style="margin-top:6px">{partial_rows}</ol>
      </div>
      <div class="side-panel">
        <h3>50주차 주간 박스오피스 TOP 10</h3>
        <p class="tiny muted" style="margin:4px 0 2px;">2026-12-07 ~ 2026-12-13 · KOBIS 주간 박스오피스</p>
        {rank_list(BO["weeklyTop20"][:10], root, 10)}
      </div>
    </aside>
  </div>
</section>

<section class="section wrap" id="rerelease">
  <div class="section-head">
    <div><span class="num">03 — RE-RELEASE</span><h2 class="display">이번 주 재개봉·기념상영 9편</h2>
      <p>12.17 일별 집계에 잡힌 재개봉·클래식 작품. 상영 여부와 회차는 극장 공식 페이지에서 확인하세요.</p></div>
    <a class="link-arrow" href="{special_url(root, 'yearend-classics')}">재개봉 가이드 →</a>
  </div>
  <div class="grid grid-3">{classics_cards}</div>
</section>

<section class="section wrap" id="specials">
  <div class="section-head">
    <div><span class="num">04 — SPECIALS</span><h2 class="display">주간 특별전·가이드</h2>
      <p>크리스마스 주간, 듄 3부작, 가족 애니메이션, 천안·대전 독립영화관, 관람료 체크리스트까지.</p></div>
  </div>
  <div class="grid grid-3">{specials_html}</div>
</section>

<section class="section wrap" id="next-week">
  <div class="section-head">
    <div><span class="num">05 — NEXT WEEK</span><h2 class="display">다음 주 개봉 예고</h2>
      <p>12월 23일(수)~24일(목) 개봉 예정작과 12월 말 라인업.</p></div>
  </div>
  <div class="grid grid-3">{upcoming_cards}</div>
  <div class="side-panel" style="margin-top:16px">
    <h3>12월 남은 개봉 예정 — KOBIS 개봉스케줄</h3>
    <ol class="rank-list" style="margin-top:8px">{later_rows}</ol>
    <p class="tiny muted" style="margin:10px 0 0;">출처: KOBIS 개봉스케줄 2026년 12월 (2026-12-18 조회). 개봉일은 변경될 수 있습니다.</p>
  </div>
</section>

<section class="section wrap">
  <div class="side-panel" style="display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;">
    <div><h3 style="margin:0;">이번 주 영화를 골랐다면, 관람 카드로 남겨 보세요.</h3><p class="small muted" style="margin:6px 0 0;">영화·날짜·극장·포맷·한 줄 기록. 링크 하나로 친구와 카드를 주고받습니다.</p></div>
    <a class="btn btn-primary" href="{cards_url(root)}">관람 카드 덱 열기</a>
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
        body=body, root=root, active="week", jsonld=ld,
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
        ("이번 주 개봉", "12월 14–20일 개봉한 5편"),
        ("재개봉·기념상영", "다시 극장에서 만나는 13편"),
        ("최근 개봉", "11월~12월 초 개봉작 14편"),
        ("상영 중", "꾸준히 상영 중인 7편"),
        ("개봉 예정", "12월 23–24일 개봉 예정 3편"),
    ]
    html_groups = ""
    for i, (tag, sub) in enumerate(groups, 1):
        ms = [m for m in MOVIES_ORDERED if m["tag"] == tag]
        cards = "".join(movie_card(m, root, show_syn=True) for m in ms)
        html_groups += f"""
<section class="section wrap" id="tag-{i}">
  <div class="section-head"><div><span class="num">0{i} — {len(ms)} MOVIES</span><h2 class="display">{e(tag)}</h2><p>{e(sub)}</p></div></div>
  <div class="grid grid-3">{cards}</div>
</section>"""

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("영화", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">ALL MOVIES · 42 TITLES</span>
  <h1 class="display" style="margin-top:16px;">영화 42편</h1>
  <p class="lede" style="margin-top:16px;max-width:52ch;">이번 주 개봉작부터 재개봉 클래식, 개봉 예정작까지. KOBIS 영화정보·영화 상세정보로 정리한 작품 페이지 모음입니다.</p>
  <div class="chips" style="margin-top:18px;">
    {''.join(f'<a class="chip" href="#tag-{i}">{e(tag)}</a>' for i, (tag, _) in enumerate(groups, 1))}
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
        body=body, root=root, active="movies", jsonld=ld,
    )


def build_movie_page(m):
    root = "../../"
    code = m["code"]
    path = f"movies/{m['slug']}/"
    bo = DAILY_BY_TITLE.get(_norm_title(m["title"]))
    genres = parse_genres(m.get("genre", ""))
    formats = m.get("formats") or []
    synopsis = m.get("synopsis") or ""
    syn_html = f'<blockquote class="synopsis" style="margin:0 0 22px;">{e(synopsis)}</blockquote>' if synopsis else '<p class="notice-box">이 영화의 시놉시스는 KOBIS 영화 상세정보에 등록되어 있지 않습니다.</p>'

    meta_items = [
        ("개봉일", m["releaseDate"] or "미정"),
        ("러닝타임", m["runtime"] or "정보 없음"),
        ("관람등급", m["rating"] or "정보 없음"),
        ("장르", m["genre"] or "정보 없음"),
        ("감독", m["director"] or "정보 없음"),
        ("제작연도", (m["year"] or "—") + ("년" if m["year"] else "")),
        ("제작국가", m["nation"] or "정보 없음"),
        ("배급사", m["distributor"] or "정보 없음"),
    ]
    meta_html = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in meta_items)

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
    facts_html = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in facts) if facts else '<p class="small muted" style="margin:0">12.17 일별 박스오피스 상위 40위 밖이거나 주간 집계에 없는 작품입니다.</p>'

    related = related_movies(m, 4)
    related_html = "".join(movie_card(r, root) for r in related)

    edition_note = {
        "이번 주 개봉": "이번 주 개봉작 — FIRST EDITION 카드로 남겨 보세요.",
        "재개봉·기념상영": "재개봉·기념상영 — HOLOGRAPHIC EDITION 카드로 남겨 보세요.",
        "최근 개봉": "최근 개봉작 — NEW RELEASE EDITION 카드로 남겨 보세요.",
        "상영 중": "상영 중 — SCREENING EDITION 카드로 남겨 보세요.",
        "개봉 예정": "개봉 예정 — PREVIEW EDITION 카드로 미리 남겨 보세요.",
    }.get(m["tag"], "관람 카드로 남겨 보세요.")

    yt_query = f"{m['title']} 공식 예고편"
    kofic_query = quote(m["title"])

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("이번 주 캘린더", week_url(root)), ("영화", movies_index_url(root)), (m["title"], None)])}
<article>
<section class="wrap detail-hero">
  <div class="kicker-row">
    {tag_pill(m["tag"])}
    {''.join(f'<span class="pill">{e(g)}</span>' for g in genres[:3])}
    {f'<span class="pill pill-dark">12.17 박스오피스 {bo["rank"]}위</span>' if bo else ''}
  </div>
  <h1 class="display">{e(m["title"])}</h1>
  <div class="en-title">{e(m["titleEn"])}</div>
  <div class="detail-layout" style="margin-top:30px;">
    <div>
      {syn_html}
      <dl class="meta-grid">{meta_html}</dl>
      <h3 style="margin-top:28px;font-size:18px;">KOBIS 등록 상영타입</h3>
      <div class="chips" style="margin-top:10px;">{fmt_html}</div>
      <p class="tiny muted" style="margin-top:8px;">영화 상세정보의 상영타입 등록값입니다. 실제 회차·상영관 포맷은 극장 공식 예매 페이지에서 확인하세요.</p>

      <div class="notice-box" style="margin-top:24px;">
        <strong>공식 예매처가 아닙니다.</strong> 이번주극장은 예매·결제를 대행하지 않으며 회차·잔여 좌석·요금 정보를 제공하지 않습니다. 오른쪽의 공식 예매 페이지 링크에서 확인하세요. 포스터·스틸 이미지와 좌석 정보는 사용하지 않습니다.
      </div>
      <p class="tiny muted" style="margin-top:14px;">데이터 출처: 영화진흥위원회 KOBIS 영화정보 DB·영화 상세정보(최종수정 2026-12-17), 일별/주간 박스오피스(2026-12-17 집계) · 2026-12-18 조회.</p>
    </div>
    <aside>
      <div class="side-panel">
        <h3>공식 예매 페이지로 이동</h3>
        <p class="small muted" style="margin:0;">회차와 잔여 좌석은 각 극장 공식 페이지에서 가장 정확합니다.</p>
        <div class="booking-links">
          <a class="booking-link" href="https://www.cgv.co.kr/ticket/" target="_blank" rel="noopener">CGV 공식 예매 <small>cgv.co.kr ↗</small></a>
          <a class="booking-link" href="https://www.lottecinema.co.kr/NLCHS/Ticketing" target="_blank" rel="noopener">롯데시네마 공식 예매 <small>lottecinema.co.kr ↗</small></a>
          <a class="booking-link" href="https://www.megabox.co.kr/booking" target="_blank" rel="noopener">메가박스 공식 예매 <small>megabox.co.kr ↗</small></a>
        </div>
        <p class="tiny muted" style="margin:10px 0 0;">새 창으로 열립니다. 이번주극장은 각 극장과 제휴 관계가 아닙니다.</p>
      </div>
      <div class="side-panel">
        <h3>이 영화로 관람 카드</h3>
        <p class="small muted" style="margin:0 0 12px;">{e(edition_note)}</p>
        <a class="btn btn-primary btn-wide" href="{cards_url(root, '?movie=' + code)}">관람 카드 만들기</a>
      </div>
      <div class="side-panel">
        <h3>공식 예고편 찾기</h3>
        <p class="small muted" style="margin:0 0 12px;">예고편을 직접 임베드하지 않고, YouTube 검색 결과로 이동합니다.</p>
        <a class="btn btn-ghost btn-wide" href="{e(format_youtube(yt_query))}" target="_blank" rel="noopener">YouTube에서 ‘{e(m['title'])} 공식 예고편’ 검색 ↗</a>
        <p class="tiny muted" style="margin:10px 0 0;">KOBIS 영화정보: <a class="link-arrow" style="font-size:12px" href="https://www.kobis.or.kr/kobis/business/mast/mvie/searchMovieList.do" target="_blank" rel="noopener">KOBIS에서 ‘{e(m['title'])}’ 검색 ↗</a></p>
      </div>
      <div class="side-panel">
        <h3>이번 주 데이터</h3>
        <dl class="kv" style="margin-top:8px;">{facts_html}</dl>
      </div>
    </aside>
  </div>
</section>

<section class="section wrap">
  <div class="section-head"><div><span class="num">RELATED</span><h2 class="display">비슷한 장르의 다른 작품</h2></div></div>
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
        desc=desc, body=body, root=root, active="movies", jsonld=[mv_ld, bc_ld], og_type="video.movie",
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
        cards = "".join(theater_card(t, root) for t in ts)
        groups += f"""
<section class="section wrap" id="{r['slug']}">
  <div class="section-head"><div><span class="num">0{i} — {len(ts)} THEATERS</span><h2 class="display">{e(r['title'])}</h2><p>{e(r['blurb'])}</p></div>
  <a class="link-arrow" href="{region_url(root, r['slug'])}">지역 페이지 →</a></div>
  <div class="grid grid-3">{cards}</div>
</section>"""
    total_screens = sum(t["screens"] for t in THEATERS)
    total_seats = sum(t["seats"] for t in THEATERS)
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("극장", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">ALL THEATERS · 5 REGIONS · 60 PLACES</span>
  <h1 class="display" style="margin-top:16px;">극장 60곳</h1>
  <p class="lede" style="margin-top:16px;max-width:54ch;">서울·경기·충남(천안)·대전·부산의 60곳. KOFIC 영화상영관정보와 행정안전부 인허가 데이터로 확인한 기본 정보와 공식 페이지 링크입니다.</p>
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
        ("대표 전화", fmt_phone(phone_main) or "정보 없음"),
        ("지점 전화", fmt_phone(phone_lic) if phone_lic and phone_lic != phone_main else "—"),
        ("개관일", t["opened"] or "정보 없음"),
        ("스크린 수", f'{t["screens"]}개'),
        ("좌석 수", f'{fmt_num(t["seats"])}석'),
        ("체인", t["chain"]),
        ("상영관 코드", f'KOBIS {code}'),
    ]
    meta_html = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in meta_items)

    # neighbours
    same = [x for x in THEATERS if x["regionSlug"] == t["regionSlug"] and x["code"] != code]
    same.sort(key=lambda x: (0 if x["district"] == t["district"] else 1, -x["screens"], x["name"]))
    nb = same[:6]
    nb_html = "".join(theater_card(x, root) for x in nb)

    lic_rows = [
        ("영업 상태", lic.get("status", "—")),
        ("인허가일", lic.get("permitDate") or "—"),
        ("도로명주소(인허가)", lic.get("road") or "—"),
        ("데이터 최종수정", lic.get("updated") or "—"),
        ("대조 행 수", f'{lic.get("matchedRows", 0)}행 (상영관 단위 등록)'),
        ("관리번호 예시", lic.get("mgmt") or "—"),
    ]
    lic_html = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in lic_rows)
    mismatch = ""
    if lic.get("matchedRows") and lic.get("matchedRows") != t["screens"]:
        mismatch = f'<p class="tiny muted" style="margin:10px 0 0;">KOFIC 영화상영관정보의 스크린 수는 {t["screens"]}개, 인허가 데이터 대조 행 수는 {lic.get("matchedRows")}행입니다. 인허가 데이터는 상영관(관)별 또는 신고 단위로 행이 나뉘어 있어 차이가 날 수 있습니다.</p>'

    booking_url = t["bookingUrl"]
    booking_label = t["bookingLabel"]

    body = f"""
{crumbs(root, [("홈", root + "index.html"), (reg["label"], region_url(root, reg["slug"])), (t["name"], None)])}
<article>
<section class="wrap detail-hero">
  <div class="kicker-row">
    <span class="pill pill-accent">{e(reg["label"])}</span>
    <span class="pill">{e(t["district"])}</span>
    <span class="pill">{e(t["chain"])}</span>
    <span class="pill pill-green">영업/정상 · 인허가 대조</span>
  </div>
  <h1 class="display">{e(t["name"])}</h1>
  <div class="en-title">{e(t["address"])}</div>
  <div class="detail-layout" style="margin-top:30px;">
    <div>
      <dl class="meta-grid">{meta_html}</dl>
      <div class="chips" style="margin-top:18px;">
        <span class="chip">{t["screens"]}관</span>
        <span class="chip">{fmt_num(t["seats"])}석</span>
        <span class="chip">{e(t["perm"] or "상설")}</span>
        <span class="chip">{e(t["sender"] or "전송사업자 정보 없음")}</span>
      </div>

      <div class="notice-box" style="margin-top:24px;">
        <strong>공식 시간표·예매 페이지로 이동합니다.</strong> 이번주극장은 공식 예매처가 아니며 예매·결제를 대행하지 않습니다. 회차·상영작·잔여 좌석·요금은 아래 공식 페이지에서 확인하세요. 극장 로고·BI·좌석 배치도는 사용하지 않습니다.
      </div>

      <h3 style="margin-top:28px;font-size:18px;">행정안전부 인허가 데이터 대조</h3>
      <p class="small muted" style="margin:6px 0 0;">공공데이터포털 <strong>행정안전부_문화_영화상영관</strong>(데이터셋 15045008, CSV)에서 같은 도로명주소·상호로 대조한 값입니다. 파일은 2026-12-16 12:18까지 수정된 행을 포함합니다.</p>
      <dl class="kv" style="margin-top:10px;">{lic_html}</dl>
      {mismatch}
      <p class="tiny muted" style="margin-top:10px;">원본: 공공데이터포털 data.go.kr/data/15045008/fileData.do · 제공처 file.localdata.go.kr · 이용허락범위 제한 없음. KOBIS 영화상영관정보 기준일 2026-12-18 조회.</p>
    </div>
    <aside>
      <div class="side-panel">
        <h3>공식 예매·시간표 페이지</h3>
        <p class="small muted" style="margin:0;">회차와 잔여 좌석은 각 극장 공식 페이지에서 가장 정확합니다.</p>
        <div class="booking-links">
          <a class="booking-link" href="{e(booking_url)}" target="_blank" rel="noopener">{e(booking_label)} <small>공식 ↗</small></a>
          {f'<a class="booking-link" href="{e(home)}" target="_blank" rel="noopener">극장 홈페이지 <small>공식 ↗</small></a>' if home else ''}
          <a class="booking-link" href="https://www.kobis.or.kr/kobis/business/mast/thea/findTheaterSchedule.do" target="_blank" rel="noopener">KOBIS 상영스케줄 조회 <small>kobis.or.kr ↗</small></a>
        </div>
        <p class="tiny muted" style="margin:10px 0 0;">새 창으로 열립니다. 이번주극장은 각 극장·KOBIS와 제휴 관계가 아닙니다.</p>
      </div>
      <div class="side-panel">
        <h3>이 극장에서 본 영화를 카드로</h3>
        <p class="small muted" style="margin:0 0 12px;">영화·날짜·포맷·한 줄 기록으로 관람 카드를 만들어 보세요.</p>
        <a class="btn btn-primary btn-wide" href="{cards_url(root, '?t=' + code)}">이 극장으로 관람 카드 만들기</a>
      </div>
      <div class="side-panel">
        <h3>지역 페이지</h3>
        <p class="small muted" style="margin:0 0 10px;">{e(reg["label"])}의 다른 극장을 한 화면에.</p>
        <a class="btn btn-ghost btn-wide" href="{region_url(root, reg["slug"])}">{e(reg["title"])} {sum(1 for x in THEATERS if x["regionSlug"]==reg["slug"])}곳 보기</a>
      </div>
    </aside>
  </div>
</section>

<section class="section wrap">
  <div class="section-head"><div><span class="num">NEARBY · {e(reg["label"])}</span><h2 class="display">주변 극장</h2><p>같은 권역의 가까운 극장을 함께 볼 수 있게 정리했습니다. 가까운 순서 정렬이 아니라 같은 시·군·구 우선입니다.</p></div></div>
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
    cards = "".join(theater_card(t, root) for t in ts)
    movies_here = THIS_WEEK_RELEASES[:3] + CLASSICS[:3]
    mv_cards = "".join(movie_card(m, root) for m in movies_here)
    others = "".join(
        f'<a class="card region-card card-interactive" href="{region_url(root, r["slug"])}"><span class="sub">{e(r["full"])} · {sum(1 for x in THEATERS if x["regionSlug"]==r["slug"])}곳</span><span class="name">{e(r["label"])}</span><span class="stat"><span>스크린 <b>{sum(x["screens"] for x in THEATERS if x["regionSlug"]==r["slug"])}</b></span><span class="link-arrow" aria-hidden="true">→</span></span></a>'
        for r in REGIONS if r["slug"] != slug
    )
    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("극장", theaters_index_url(root)), (reg["label"], None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:16px;">
  <span class="eyebrow">REGION · {e(reg["full"])} · {len(ts)} THEATERS</span>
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
  <div class="section-head"><div><span class="num">THEATERS</span><h2 class="display">{e(reg["label"])} 극장 목록</h2>
    <p>KOFIC 영화상영관정보 기준 주소·스크린·좌석과 행정안전부 인허가 데이터 대조 결과를 담았습니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}">이번 주 캘린더 →</a></div>
  <div class="grid grid-3">{cards}</div>
</section>

<section class="section wrap" id="movies">
  <div class="section-head"><div><span class="num">THIS WEEK</span><h2 class="display">이 지역에서 이번 주 볼 영화</h2>
    <p>상영 여부·회차는 각 극장 공식 페이지에서 확인하세요. 위 영화 카드를 누르면 영화 페이지에서 공식 예매 링크를 볼 수 있습니다.</p></div>
    <a class="link-arrow" href="{week_url(root)}">51주차 캘린더 →</a></div>
  <div class="grid grid-3">{mv_cards}</div>
</section>

<section class="section wrap">
  <div class="section-head"><div><span class="num">OTHER REGIONS</span><h2 class="display">다른 지역</h2></div></div>
  <div class="grid grid-4" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">{others}</div>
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
        body=body, root=root, active="theaters", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# SPECIALS
# ---------------------------------------------------------------------------
def special_movie_item(m, note, root):
    return f"""<div class="card" style="padding:18px;display:flex;flex-direction:column;gap:8px;min-height:100%">
  <div class="top" style="display:flex;justify-content:space-between;gap:8px;align-items:center">{tag_pill(m["tag"])}<span class="genre tiny muted">{e(m["genre"])}</span></div>
  <h3 style="font-size:18px;line-height:1.4"><a href="{movie_url(root, m)}">{e(m["title"])}</a></h3>
  <div class="meta small muted">{e(m["releaseDate"] or "—")} · {e(m["runtime"] or "—")} · {e(m["rating"] or "—")} · {e(m["director"])}</div>
  <p class="small" style="margin:0;color:var(--ink-2);line-height:1.55">{e(note)}</p>
  <div style="margin-top:auto;padding-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px">
    <a class="link-arrow" href="{movie_url(root, m)}">영화 페이지 →</a>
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
        items = "".join(special_movie_item(MOVIES[c], notes.get(c, MOVIES[c]["synopsis"][:80] + "…"), root) for c in codes if c in MOVIES)
        items_html += f'<section class="section wrap"><div class="section-head"><div><span class="num">CURATED · {len(codes)} TITLES</span><h2 class="display">큐레이션 작품</h2></div></div><div class="grid grid-3">{items}</div></section>'
    if tcs:
        tcards = "".join(theater_card(TH_BY_CODE[c], root) for c in tcs if c in TH_BY_CODE)
        items_html += f'<section class="section wrap"><div class="section-head"><div><span class="num">THEATERS · {len(tcs)} PLACES</span><h2 class="display">이 가이드의 극장</h2></div></div><div class="grid grid-4">{tcards}</div></section>'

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
  <span class="eyebrow" style="margin-top:20px;">{e(s["kicker"])} · 2026 W51</span>
  <h1 class="display" style="margin-top:16px;font-size:clamp(36px,6vw,68px)">{e(s["title"])}</h1>
  <p class="lede" style="margin-top:16px;max-width:58ch;">{e(s["short"])}</p>
  <p class="tiny muted" style="margin-top:16px;">기준 2026-12-17 KOBIS · 정리 2026-12-18 · 이번주극장 편집부</p>
</section>
{items_html}
<section class="section wrap">
  <div class="section-head"><div><span class="num">READ</span><h2 class="display">읽어 두면 좋은 메모</h2></div></div>
  {secs}
  <div class="notice-box" style="margin-top:20px;">이 페이지는 편집부가 공공데이터를 정리한 가이드입니다. 공식 예매처가 아니며, 상영 여부·회차·요금은 각 영화 페이지의 공식 예매 링크나 지역 극장 페이지에서 확인하세요.</div>
</section>
<section class="section wrap">
  <div class="side-panel" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
    <div><h3 style="margin:0;">이번 주 캘린더로 돌아가기</h3><p class="small muted" style="margin:6px 0 0;">51주차 개봉·박스오피스·재개봉을 한 장에.</p></div>
    <div class="btn-row"><a class="btn btn-ghost" href="{week_url(root)}">51주차 캘린더</a><a class="btn btn-primary" href="{cards_url(root)}">관람 카드 덱</a></div>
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
    comp_rows = [
        ("마티네 <span class='tiny muted'>matine.day</span>", "KOBIS 상영시간표를 약 3시간마다 갱신해 전국 극장 통합 상영표·최저가·개봉 캘린더 제공(서울 중심 상세).", "주간 개봉·재개봉 캘린더", "회차·최저가에 강함. 이번주극장은 회차를 다루지 않고 ‘이번 주 무엇을 볼지’ 결정과 관람 카드에 집중."),
        ("무비바라 <span class='tiny muted'>moviebara.com</span>", "577곳 상영시간표·GV·기획전·이동시간 안내.", "극장·기획전·개봉 정보", "상영표·GV 탐색 중심. 홀로그래픽 관람 카드 덱과 친구 교환 기능은 확인되지 않음."),
        ("인더씨어터 <span class='tiny muted'>intheatre.kr</span>", "현재상영작을 극장 수·장르·국적으로 거르고 취향에 맞는 영화를 찾는 탐색.", "작품 목록·극장 수", "취향 필터 중심. 이번주극장은 1영화=1페이지·1극장=1페이지 정적 페이지와 카드 컬렉션."),
        ("잇츠무비 <span class='tiny muted'>itsmovie.net</span>", "오늘의 박스오피스 TOP 5, 이번 주 개봉, 개봉 예정작을 한 화면에.", "박스오피스·개봉 예정", "개봉·박스오피스 요약은 겹침. 극장 페이지·관람 카드·수집·교환은 없음."),
        ("무비픽·쿨스·영화개봉캘린더·무비차트", "개봉·OTT 공개 일정 달력(무비픽, 쿨스, filmcalendar.app), 박스오피스·예매 대행(무비차트).", "개봉일 캘린더", "일정 나열 중심. 이번주극장은 ‘이번 주 극장’ 관점의 편집·카드·공식 링크."),
        ("키노라이츠", "OTT 통합검색·OTT별 랭킹·박스오피스·평점·종료 예정작·취향 분석. 무료.", "박스오피스·평점", "OTT 중심. 극장 관람 카드 덱·친구 링크 교환 없음."),
        ("왓챠피디아", "별점·감상 기록, 예상 별점 추천, 월말 결산, 캘린더, 컬렉션·팔로우.", "관람 기록·컬렉션", "기록·컬렉션은 있으나 포스터·계정 기반. 이번주극장은 포스터 없이 타이포그래피 카드, 로그인 없음, URL 맞교환."),
        ("씨네스팟 <span class='tiny muted'>cinespot.co.kr</span>", "271개 지점 1,621개 상영관의 좌석별 시야 리뷰·사진·특별관 비교.", "좌석 시야", "다른 영역. 이번주극장은 좌석·시야 정보를 아예 다루지 않음."),
        ("Letterboxd", "영화 일기·리뷰·평점·리스트·팔로우·통계(영문권).", "관람 기록·리스트", "소셜 다이어리. 홀로그래픽 카드·한국 주간 극장 캘린더·친구 카드 교환은 없음."),
        ("Flicit <span class='tiny muted'>flicit.top</span>", "본 영화를 티켓으로 인쇄하는 iOS 앱. 9가지 테마, 스탬프, 스크랩북, 위젯, 기록은 기기에 저장.", "관람 티켓 카드 기록", "가장 가까운 기록 앱. 포스터 기반·iOS 앱 중심이며, 주간 극장 캘린더와 링크 카드 맞교환은 확인되지 않음."),
        ("티킵 <span class='tiny muted'>App Store</span>", "관극기록을 티켓·포토카드로. 예매처 연동, 통계, 포토카드 저장·공유.", "관람 카드·포토카드", "포토카드 제작·공유 있음. 영화·공연 전반의 기록 앱이고 로그인 기반, 주간 캘린더 결합은 없음."),
        ("PocketStubs", "종이 티켓 스캔 → 여정 카드, AI 포스터 아트, 소셜·통계(해외, 2026.4 출시).", "티켓 카드 기록", "스캔·AI 아트 중심. 한국 극장 공공데이터 캘린더와 무관."),
        ("CGV 포토플레이(구 포토티켓)", "CGV 예매 내역과 사진으로 실물 포토카드 제작(장당 1,000원, 키오스크 출력).", "포토카드", "유료 실물 출력. 디지털 덱·교환·다른 체인 결합 없음."),
        ("CGV·롯데시네마·메가박스 공식 앱", "자사 극장 예매·시간표·혜택·매점 주문·이벤트.", "예매·시간표", "자사 전용. 이번주극장은 체인 횡단 ‘이번 주’ 관점 + 각 사 공식 페이지로 보내는 송객만."),
    ]
    comp_html = "".join(
        f"<tr><td><strong>{r[0]}</strong></td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td></tr>" for r in comp_rows
    )

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("소개 · 데이터 출처", None)])}
<section class="hero wrap" style="padding-top:22px;padding-bottom:18px;">
  <span class="eyebrow">ABOUT · DATA · ZERO-PRESSURE</span>
  <h1 class="display" style="margin-top:16px;">이번주극장은<br/>이렇게 만듭니다</h1>
  <p class="lede" style="margin-top:18px;max-width:56ch;">이번 주, 극장에서 뭐 볼까를 10초에 답하는 주간 영화 캘린더. 공공데이터와 자체 기록만으로, 포스터·로고·크롤링 없이 운영합니다.</p>
</section>

<section class="section wrap">
  <div class="grid grid-2">
    <div class="side-panel">
      <h3>하는 것</h3>
      <ul class="note-list">
        <li>KOBIS 영화정보·상세정보·일별/주간 박스오피스·개봉스케줄로 <strong>이번 주 상영·개봉·재개봉</strong>을 정리</li>
        <li>KOFIC 영화상영관정보 + 행정안전부 인허가 데이터로 <strong>극장 60곳</strong>의 기본 정보와 공식 페이지 링크 제공</li>
        <li><strong>1 영화 = 1 페이지, 1 극장 = 1 페이지, 1 지역 = 1 페이지, 1 특별전 = 1 페이지</strong> 정적 HTML</li>
        <li>본 영화를 <strong>홀로그래픽 관람 카드 덱</strong>으로 남기고 URL 하나로 친구와 맞교환</li>
        <li>예매는 각 극장 <strong>공식 페이지로 이동(송객)</strong> — 회차·좌석은 공식 페이지에서</li>
      </ul>
    </div>
    <div class="side-panel">
      <h3>하지 않는 것</h3>
      <ul class="note-list">
        <li>CJ CGV·롯데시네마·메가박스 앱/홈페이지의 <strong>좌석도·상영시간표 크롤링</strong> 없음</li>
        <li><strong>영화 포스터·스틸·예고편 임베드</strong> 없음 (예고편은 YouTube 검색 링크만)</li>
        <li>극장 <strong>로고·BI·브랜드 색상</strong> 사용 없음 — 이름은 사실적 텍스트 언급만</li>
        <li>예매·결제 대행, 로그인·회원가입, <strong>확률형(가챠)</strong> 요소 없음</li>
        <li>좌석·시야 정보 없음 — 이 카드는 ‘내가 본 사실’만 담습니다</li>
        <li>팝업·자동 리디렉션·반복 배너 없음 — 예매 링크는 탐색 후 사용자가 누를 때만 열립니다</li>
      </ul>
    </div>
  </div>
</section>

<section class="section wrap" id="sources">
  <div class="section-head"><div><span class="num">01 — SOURCES</span><h2 class="display">데이터 출처와 기준일</h2>
    <p>모든 수치는 아래 공개 출처에서 2026-12-18에 조회·내려받아 정리했습니다. 추정치와 미확인 항목은 표에 그대로 적었습니다.</p></div></div>
  <div style="overflow-x:auto">
  <table class="data-table">
    <thead><tr><th>데이터</th><th>출처 · 식별자</th><th>기준일 · 규모</th><th>이용 조건</th><th>사용처</th></tr></thead>
    <tbody>
      <tr><td><strong>영화 정보·상세</strong></td><td>영화진흥위원회 KOBIS 영화정보 DB·영화 상세정보<br/><span class="tiny muted">kobis.or.kr · 공공데이터포털 3076402 / 15095140</span></td><td>최종수정 2026-12-17 · 영화 42편 상세(감독·등급·러닝타임·시놉시스·상영타입)</td><td>이용허락범위 제한 없음</td><td>영화 페이지 42개</td></tr>
      <tr><td><strong>일별 박스오피스</strong></td><td>KOBIS 일별 박스오피스 (kobis.or.kr)</td><td>2026-12-17(목) · 170편 전체 중 상위 40편 수록</td><td>공공데이터 · 제한 없음</td><td>홈 TOP 10, 주간 페이지 TOP 30</td></tr>
      <tr><td><strong>주간 박스오피스</strong></td><td>KOBIS 주간 박스오피스 (kobis.or.kr)</td><td>50주차 2026-12-07~12-13 · 342편 중 상위 20편 수록</td><td>공공데이터 · 제한 없음</td><td>주간 페이지</td></tr>
      <tr><td><strong>개봉 스케줄</strong></td><td>KOBIS 개봉스케줄 (kobis.or.kr)</td><td>2026년 12월 · 12월 개봉예정작 목록</td><td>공공데이터 · 제한 없음</td><td>이번 주 개봉 5편, 다음 주 예고</td></tr>
      <tr><td><strong>극장 현황</strong></td><td>KOFIC 영화상영관정보 (kobis.or.kr)</td><td>2026-12-18 조회 · 5개 권역 699행(영업 417) 중 60곳 선정</td><td>공공데이터 · 제한 없음</td><td>극장 60곳 페이지, 지역 5곳</td></tr>
      <tr><td><strong>인허가 대조</strong></td><td>행정안전부_문화_영화상영관 <strong>파일데이터(CSV)</strong><br/><span class="tiny muted">공공데이터포털 15045008 · file.localdata.go.kr/file/download/movie_theaters/info</span></td><td>실제 내려받은 CSV <strong>5,245행</strong>(헤더 제외) · 영업/정상 3,481행 · 최종수정 2026-12-16 12:18 · 60곳 도로명주소·상호 대조 완료</td><td>이용허락범위 제한 없음 · 무료</td><td>극장 영업상태·인허가일·지점 전화</td></tr>
      <tr><td><strong>공공 API (미호출)</strong></td><td>행정안전부_문화_영화상영관 조회서비스(15154848) · 영화진흥위원회 영화 상세정보(15095140) · 영화정보 DB(3076402)</td><td>오픈API — <strong>인증키(활용신청) 없이는 호출 불가</strong>로 이번 빌드에서 직접 호출하지 않음. 데이터셋 페이지의 명세·이용조건만 확인.</td><td>제한 없음(키 발급 후)</td><td>파일데이터 15045008 + KOBIS 공개 페이지로 대체</td></tr>
    </tbody>
  </table>
  </div>
  <div class="notice-box" style="margin-top:14px;">
    <strong>파일데이터 수치에 관한 메모.</strong> 공공데이터포털 15045008 파일데이터 페이지에는 “전체 행 5,042”로 표기되어 있지만, 2026-12-18에 실제로 내려받은 CSV는 5,245행(헤더 제외)이었고 최종수정시점이 2026-12-16까지 포함되어 있었습니다. 페이지 표기가 이전 스냅샷 기준으로 보여, 사이트에는 <strong>실제 내려받아 파싱한 값</strong>을 사용했습니다. 인허가 데이터는 상영관(관) 단위로 행이 나뉘어 있어, 대조 행 수가 KOFIC 스크린 수와 다른 극장이 있습니다(각 극장 페이지에 병기).
  </div>
  <p class="tiny muted" style="margin-top:10px;">CSV 인코딩은 EUC-KR(CP949)로 내려받아 UTF-8로 변환해 파싱했습니다. KOBIS 조회는 공개 게시판의 조회 폼(일별·주간 박스오피스, 영화정보 검색·상세, 개봉스케줄, 영화상영관정보)을 일반 브라우저와 같은 방식으로 요청했습니다. CGV·롯데시네마·메가박스 사이트는 요청하지 않았습니다.</p>
</section>

<section class="section wrap" id="compare">
  <div class="section-head"><div><span class="num">02 — LANDSCAPE</span><h2 class="display">이미 있는 것, 비어 있는 것</h2>
    <p>2026-12-18에 검색과 사이트 접속으로 확인한 서비스입니다. “없다”는 말은 아래 목록에서 확인하지 못했다는 뜻이며, 모든 시장을 전수 조사한 것은 아닙니다.</p></div></div>
  <div style="overflow-x:auto">
  <table class="matrix">
    <thead><tr><th>서비스</th><th>실제로 제공하는 것</th><th>겹치는 부분</th><th>이번주극장과 다른 점</th></tr></thead>
    <tbody>{comp_html}</tbody>
  </table>
  </div>
  <div class="grid grid-2" style="margin-top:20px">
    <div class="side-panel"><h3>이미 있는 기능 (경쟁·겹침)</h3>
      <ul class="note-list">
        <li>KOBIS 기반 <strong>전국 상영시간표·최저가·GV·기획전</strong> — 마티네, 무비바라 등이 이미 강하게 제공</li>
        <li>박스오피스·개봉 예정 <strong>요약 대시보드</strong> — 잇츠무비, 무비픽, 무비차트 등</li>
        <li>개봉일·OTT 공개 <strong>캘린더</strong> — 쿨스, 무비픽, filmcalendar.app 등</li>
        <li>별점·감상 <strong>기록·컬렉션</strong> — 왓챠피디아, Letterboxd, 키노라이츠</li>
        <li>티켓·포토카드 형태의 <strong>관람 기록</strong> — Flicit, 티킵, PocketStubs, CGV 포토플레이</li>
        <li>좌석 시야 리뷰 — 씨네스팟 등(이번주극장은 다루지 않음)</li>
      </ul>
    </div>
    <div class="side-panel"><h3>비어 있어 우리만의 지점이 되는 것</h3>
      <ul class="note-list">
        <li><strong>체인 횡단 ‘이번 주 극장 캘린더’를 1서비스=1페이지 정적 HTML로</strong> 펼친 구조 — 영화·극장·지역·특별전이 각각 독립 URL과 구조화 데이터(Movie·MovieTheater)를 가짐</li>
        <li><strong>포스터·로고 없이</strong> 공공데이터와 타이포그래피·컬러 스펙트럼만으로 만든 편집형 화면(법적 무마찰)</li>
        <li><strong>홀로그래픽 관람 카드 + URL 맞교환</strong> — 로그인·결제·확률형 없이, 링크 하나로 친구 카드를 받아 내 덱(localStorage)에 담는 흐름은 확인된 서비스 중 없음</li>
        <li>이번 주 개봉·재개봉·박스오피스를 <strong>카드 에디션(First / Holographic / Screening / Preview)</strong> 과 연결해 기록과 캘린더를 한 서비스로 묶음</li>
        <li>팝업·자동 리디렉션·반복 배너 없이 <strong>사용자가 누를 때만 공식 예매 링크를 여는</strong> 송객 원칙</li>
      </ul>
    </div>
  </div>
  <div class="notice-box" style="margin-top:14px;">확인 방법: 각 서비스 공식 페이지·앱스토어 설명을 web_search/web_fetch로 2026-12-18에 조회(마티네, 무비바라, 인더씨어터, 잇츠무비, 무비픽, 쿨스, 무비차트, 키노라이츠, 왓챠피디아, 씨네스팟, Letterboxd, Flicit, 티킵, PocketStubs, CGV·롯데시네마·메가박스 앱 소개). 일부 서비스는 검색 스니펫·소개 페이지 기준이며 전 기능을 로그인해 전수 확인한 것은 아닙니다.</div>
</section>

<section class="section wrap" id="principles">
  <div class="section-head"><div><span class="num">03 — PRINCIPLES</span><h2 class="display">관람 카드 원칙</h2></div></div>
  <div class="grid grid-2">
    <div class="side-panel"><h3>카드에 담는 것</h3><ul class="note-list">
      <li>영화명, 본 날짜, 극장명, 내가 고른 포맷, 내가 쓴 한 줄 기록, 닉네임(선택)</li>
      <li>에디션은 <strong>행동으로만</strong> 정해짐: 이번 주 개봉=First Edition, 재개봉·기념상영=Holographic Edition, 상영 중=Screening Edition, 개봉 예정=Preview Edition</li>
      <li>기록은 이 브라우저의 localStorage에만 저장. 서버 전송 없음</li>
    </ul></div>
    <div class="side-panel"><h3>카드에 담지 않는 것</h3><ul class="note-list">
      <li>좌석·시야·좌석 배치도(권원 문제) — 이 카드는 ‘기록’이지 티켓이 아님</li>
      <li>포스터·스틸 이미지(별도 저작권) — 컬러 스펙트럼과 타이포그래피로 대신함</li>
      <li>확률형 등급·카드 뽑기·결제 유도·유료 팩 없음</li>
      <li>실명·이메일·전화번호 — 닉네임도 선택 입력. 공유 링크와 상대방 브라우저에 남은 사본은 회수할 수 없으므로 민감한 내용은 적지 않도록 안내</li>
    </ul></div>
  </div>
</section>

<section class="section wrap" id="contact">
  <div class="side-panel">
    <h3>정정·문의</h3>
    <p class="small muted">영화·극장 정보 오류나 정정 요청은 <a class="link-arrow" href="{REPO_URL}/issues" rel="noopener">GitHub 이슈({REPO_URL.split('/')[-2]}/{REPO_URL.split('/')[-1]})</a>로 보내 주세요. 확인 후 반영하겠습니다.</p>
    <p class="tiny muted" style="margin:8px 0 0;">운영: 개인 프로젝트 · 무료 공개 · 광고·결제 없음 · 제휴 링크 없음.</p>
  </div>
</section>
"""
    ld = {
        "@context": "https://schema.org", "@type": "AboutPage",
        "name": "이번주극장 소개 · 데이터 출처", "url": BASE + "about/", "inLanguage": "ko",
    }
    return page_shell(
        path="about/", title="소개 · 데이터 출처와 서비스 원칙",
        desc="이번주극장의 데이터 출처(영화진흥위원회 KOBIS, KOFIC 영화상영관정보, 행정안전부_문화_영화상영관 15045008), 기준일, 법적 무마찰 원칙과 기존 서비스 비교.",
        body=body, root=root, active="about", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# CARDS PAGE (Codédex 05–07 grammar)
# ---------------------------------------------------------------------------
TAG_ORDER = ["이번 주 개봉", "재개봉·기념상영", "최근 개봉", "상영 중", "개봉 예정"]


def build_cards_page():
    root = "../"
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

    format_opts = "".join(
        f'<option value="{f}"{" selected" if f=="2D" else ""}>{f}</option>' for f in ["2D", "IMAX", "4DX", "ScreenX", "Dolby Cinema", "리클라이너", "3D", "기타"]
    )

    card_data = {
        "movies": [
            {"code": m["code"], "title": m["title"], "titleEn": m["titleEn"], "genre": m["genre"], "rating": m["rating"],
             "runtime": m["runtime"], "tag": m["tag"], "formats": m["formats"], "year": m["year"], "releaseDate": m["releaseDate"]}
            for m in MOVIES_ORDERED
        ],
        "theaters": [
            {"code": t["code"], "name": t["name"], "region": t["region"], "district": t["district"], "chain": t["chain"]}
            for t in THEATERS
        ],
    }
    data_json = json.dumps(card_data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    default_m = MOVIES["20250808"]
    default_t = TH_BY_CODE["005064"]

    body = f"""
{crumbs(root, [("홈", root + "index.html"), ("관람 카드 덱", None)])}
<section class="cards-hero wrap">
  <span class="eyebrow">VIEWING CARD DECK · HOLOGRAPHIC · DECK BUILDER</span>
  <h1 class="display" style="margin-top:16px;font-size:clamp(40px,7vw,76px)">관람 카드 덱</h1>
  <p class="lede" style="margin-top:16px;max-width:58ch;">본 영화를 이름·날짜·극장·포맷·한 줄 기록으로 카드에 담으세요. 카드를 기울이면 홀로그램 광택이 움직이고, 탭하면 뒷면 메모가 열립니다. 링크 하나로 친구와 카드를 맞교환합니다.</p>
  <div class="chips" style="margin-top:18px;">
    <span class="chip chip-accent">확률형 없음</span>
    <span class="chip chip-accent">결제·유료팩 없음</span>
    <span class="chip chip-accent">로그인 없음</span>
    <span class="chip">기록은 이 브라우저에만</span>
    <span class="chip">포스터·좌석 정보 없음</span>
  </div>
</section>

<section class="wrap" id="cardApp">
  <div id="receivedBanner" class="received-banner" hidden>
    <span id="receivedText">친구가 보낸 관람 카드입니다.</span>
    <button class="btn btn-primary btn-small" type="button" id="btnReceiveSave">이 카드를 내 덱에 담기</button>
  </div>

  <div class="cards-layout" style="margin-top:16px;">
    <div class="card-stage">
      <article class="viewing-card" id="viewingCard" tabindex="0" role="button" aria-label="관람 카드. 마우스나 손가락으로 기울이고, 누르면 뒷면이 보입니다.">
        <div class="v-face front">
          <div class="v-holo" id="vHolo" aria-hidden="true"></div>
          <div class="v-top">
            <span class="v-edition" id="vEdition">FIRST EDITION</span>
            <span class="v-no" id="vSerial">NO. —</span>
          </div>
          <div class="v-title">
            <div class="v-kicker" id="vKicker">{e(default_m["genre"])} · {e(default_m["rating"])}</div>
            <h2 id="vTitle">{e(default_m["title"])}</h2>
            <div class="v-en" id="vEn">{e(default_m["titleEn"])}</div>
          </div>
          <div class="v-art" id="vArt" aria-hidden="true">
            <span class="cap">{e(" / ".join(default_m["formats"][:3]) if default_m["formats"] else "2D")}</span>
          </div>
          <div class="v-meta">
            <div class="cell"><div class="k">관람일</div><div class="val" id="vDate">2026-12-18</div></div>
            <div class="cell"><div class="k">포맷</div><div class="val" id="vFormat">2D</div></div>
            <div class="cell" style="grid-column:1 / -1;"><div class="k">극장</div><div class="val" id="vTheater">{e(default_t["name"])}</div></div>
          </div>
          <div class="v-note" id="vNote">“한 줄 기록을 남겨 보세요.”</div>
          <div class="v-foot"><span>이번주극장 · VIEWING CARD</span><span>탭해서 뒤집기 ↻</span></div>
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
            <div class="tip">이 카드는 기록용이며 실제 티켓이 아닙니다. 좌석 정보·포스터 이미지 없이, 내가 본 사실만 담았습니다. 확률형 요소와 결제는 없습니다.</div>
          </div>
          <div class="v-foot"><span>기록은 이 브라우저에만 저장</span><span>다시 탭하면 앞면 ↻</span></div>
        </div>
      </article>
      <div class="card-controls">
        <button class="btn btn-ghost btn-small" type="button" id="btnFlip">카드 뒤집기</button>
      </div>
      <p class="card-hint">마우스·손가락으로 카드를 기울이면 홀로그램 광택이 따라옵니다. 탭하면 앞/뒷면이 뒤집힙니다.</p>
      <p class="sr-only" id="cardLive" aria-live="polite"></p>
    </div>

    <aside class="builder" aria-label="관람 카드 만들기">
      <span class="eyebrow">DECK BUILDER</span>
      <h3 style="margin-top:12px;">내 관람 카드 만들기</h3>
      <p class="small muted" style="margin:0;">왼쪽 카드가 실시간으로 바뀝니다. ‘내 덱에 담기’를 누르면 이 브라우저에 저장됩니다.</p>

      <div class="field-row two">
        <div class="field">
          <label for="fMovie">영화</label>
          <select id="fMovie">{movie_opts}</select>
        </div>
        <div class="field">
          <label for="fDate">관람일</label>
          <input type="date" id="fDate" value="2026-12-18" min="2020-01-01" max="2030-12-31"/>
        </div>
      </div>
      <p class="tiny muted" id="movieFormats" style="margin:6px 0 0;">KOBIS 등록 상영타입: —</p>
      <div class="field-row two">
        <div class="field">
          <label for="fTheater">극장</label>
          <select id="fTheater">{theater_opts}</select>
        </div>
        <div class="field">
          <label for="fFormat">포맷</label>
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

      <div class="form-actions">
        <button class="btn btn-primary" type="button" id="btnSave">내 덱에 담기</button>
        <a class="btn btn-ghost" href="{week_url(root)}">이번 주 영화 보기</a>
      </div>

      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line);">
        <label class="small" for="shareUrl" style="font-size:12px;font-weight:600;color:var(--muted);display:block;margin-bottom:6px;">친구 카드 링크 (URL 공유 · 맞교환)</label>
        <div class="share-box">
          <input type="text" id="shareUrl" readonly aria-label="공유 링크"/>
          <button class="btn btn-ghost btn-small" type="button" id="btnShare" style="flex:none;">복사</button>
        </div>
        <div class="copy-status" id="copyStatus" role="status" aria-live="polite"></div>
        <p class="tiny muted" style="margin:4px 0 0;">링크를 받은 사람은 같은 카드를 보게 되고, ‘내 덱에 담기’로 자기 카드처럼 받아 둘 수 있습니다. 서버에는 아무것도 저장되지 않습니다.</p>
      </div>
    </aside>
  </div>

  <section class="deck-section" aria-labelledby="deckTitle">
    <div class="section-head" style="margin-bottom:6px;">
      <div><span class="num">DECK BUILDER · localStorage</span><h2 class="display" id="deckTitle" style="font-size:clamp(26px,4vw,36px);">내 덱 — <span id="deckCount">0</span>장</h2>
      <p class="small muted" style="margin-top:6px;">카드를 누르면 위로 불러오고, 오른쪽 위 ×로 삭제합니다. 최대 60장까지 저장됩니다.</p></div>
    </div>
    <div class="deck-grid" id="deckGrid"></div>
  </section>

  <section class="section" style="padding-top:34px;">
    <div class="section-head"><div><span class="num">HOW IT WORKS</span><h2 class="display">카드 문법 — Codédex 05–07</h2>
      <p>UI/UX 코스의 타이포그래피·효과·트레이딩 카드 문법을 관람 기록에 옮겼습니다. 좌석 정보나 확률형 등급은 없습니다.</p></div></div>
    <div class="grid grid-4">
      <div class="card" style="padding:18px"><h3>First Edition</h3><p class="small muted" style="margin:8px 0 0;">이번 주 개봉작은 <strong>FIRST EDITION</strong>. 처음부터 극장에서 본 기록이라는 뜻입니다.</p></div>
      <div class="card" style="padding:18px"><h3>Holographic</h3><p class="small muted" style="margin:8px 0 0;">재개봉·기념상영은 <strong>HOLOGRAPHIC EDITION</strong>. 포인터·터치 기울기에 반응하는 홀로그램 포일이 사용됩니다.</p></div>
      <div class="card" style="padding:18px"><h3>Card Flip</h3><p class="small muted" style="margin:8px 0 0;">앞면은 영화·날짜·극장·포맷, 뒷면은 한 줄 기록과 메모. 탭하면 부드러운 3D 플립으로 뒤집힙니다.</p></div>
      <div class="card" style="padding:18px"><h3>Deck Builder &amp; Share</h3><p class="small muted" style="margin:8px 0 0;">내 덱은 localStorage에 저장됩니다. URL에는 카드 정보만 담겨, 링크 하나로 친구와 카드를 주고받습니다.</p></div>
    </div>
  </section>

  <div class="notice-box" style="margin-top:20px;">
    <strong>기록은 이 기기의 이 브라우저에만 저장됩니다.</strong> 서버 전송·계정·결제가 없고, 시크릿 모드나 브라우저 데이터를 지우면 덱이 비워집니다. 공유 링크에는 입력한 영화·날짜·극장·포맷·한 줄 기록·닉네임만 담깁니다. 한 번 보낸 링크와 상대방 브라우저에 저장된 사본은 회수·삭제할 수 없으니 개인정보나 민감한 내용은 적지 마세요. 이 카드는 실제 티켓이 아니며 예매를 대행하지 않습니다.
  </div>
</section>

<script type="application/json" id="cardData">{data_json}</script>
"""
    ld = {
        "@context": "https://schema.org", "@type": "WebApplication",
        "name": "이번주극장 관람 카드 덱", "url": BASE + "cards/", "inLanguage": "ko",
        "applicationCategory": "EntertainmentApplication",
        "description": "본 영화를 홀로그래픽 관람 카드로 만들고 내 덱(localStorage)에 담아 친구와 URL로 맞교환하는 무료 도구. 확률형·결제·로그인 없음.",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "KRW"},
    }
    return page_shell(
        path="cards/", title="관람 카드 덱 — 홀로그래픽 관람 카드 · 친구와 맞교환",
        desc="본 영화를 영화·날짜·극장·포맷·한 줄 기록으로 홀로그래픽 관람 카드에 담고, localStorage 내 덱에 모아 URL 하나로 친구와 맞교환하세요. 확률형·결제·로그인 없음.",
        body=body, root=root, active="cards", jsonld=ld,
    )


# ---------------------------------------------------------------------------
# 404, robots, sitemap, main
# ---------------------------------------------------------------------------
def build_404():
    root = ""
    body = f"""
<section class="hero wrap" style="min-height:56vh;display:flex;flex-direction:column;justify-content:center;">
  <span class="eyebrow">404 · NOT FOUND</span>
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
    for fn in ["style.css", "app.js", "logo.svg"]:
        shutil.copyfile(os.path.join(ASSETS, fn), os.path.join(OUT, "assets", fn))

    urls = []  # (path, priority, changefreq)

    # home
    write("index.html", build_home()); urls.append(("", "1.0", "daily"))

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
