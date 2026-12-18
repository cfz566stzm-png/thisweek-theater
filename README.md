# 이번주극장 — THIS WEEK'S THEATER

> 이번 주, 극장에서 뭐 볼까 — 10초에 결정하고, 본 영화는 홀로그래픽 관람 카드로 남기는 주간 영화 캘린더.

- 라이브: https://cfz566stzm-png.github.io/thisweek-theater/
- 저장소: https://github.com/cfz566stzm-png/thisweek-theater
- 빌드: `python3 build.py` → `docs/` (GitHub Pages `/docs`, main 브랜치)
- 운영: 무료 정적 사이트 · 광고·결제·로그인 없음 · 등급 뽑기는 무료·확률 공개

---

## 1. 무엇인가

기존 영시미(`yeongsimi.kr`, `-cgv-chungnam-seat-view`)와 **완전히 분리된** 새 서비스입니다.
CJ CGV·롯데시네마·메가박스의 좌석 배치도·3D 시야·상영시간표 크롤링, BI/로고, 영화 포스터 이미지를 **일절 사용하지 않습니다.**

- **데이터**: 영화진흥위원회 KOBIS(영화정보·영화 상세정보·일별/주간 박스오피스·개봉스케줄) + KOFIC 영화상영관정보 + 행정안전부_문화_영화상영관 인허가 파일데이터(공공데이터포털 15045008) + 자체 UGC(관람 카드, localStorage)
- **송객**: 회차·잔여 좌석은 공공데이터에 없고 크롤링하지 않으므로, 각 영화/극장 페이지에서 **각 체인 공식 예매 페이지로 이동**만 합니다. 팝업·자동 리디렉션·반복 배너 없음.
- **1 Service = 1 Page**: 빌드 스크립트가 실제 개별 HTML 파일 121장을 생성합니다.
  - `/` 홈(10초 결정)
  - `/week/2026-w51/` 51주차 극장 캘린더 + 이번 주 내 일정 요약
  - `/calendar/` 내 영화 캘린더 (월간 달력 · 볼 영화/본 영화 · .ics/Google 캘린더 내보내기)
  - `/movies/{slug}/` 영화 42편 (개별 페이지)
  - `/theaters/{code}/` 극장 60곳 (개별 페이지)
  - `/regions/{seoul|gyeonggi|chungnam|daejeon|busan}/` 지역 5
  - `/specials/{slug}/` 특별전·가이드 7
  - `/cards/` 관람 카드 덱 (Codédex 05–07 문법)
  - `/about/` 소개·데이터 출처·서비스 비교
  - `robots.txt`(`Allow: /` + Sitemap), `sitemap.xml`(121 URL + lastmod), 페이지별 title/description/canonical/OG/JSON-LD(`Movie`, `MovieTheater`, `CollectionPage`, `WebSite`, `BreadcrumbList`)

## 2. 폴더 구조

```
work/new-movie-site/
├── build.py            # 정적 빌더 (Python 표준 라이브러리만 사용)
├── data/
│   ├── movies.json     # KOBIS 영화 42편 상세 (감독·등급·러닝타임·시놉시스·상영타입·박스오피스)
│   ├── theaters.json   # KOFIC 영화상영관정보 60곳 + 행안부 인허가 대조
│   ├── boxoffice.json  # 2026-12-17 일별 TOP 40, 50주차 주간 TOP 20, 12.14–17 합산
│   └── specials.json   # 특별전·가이드 7편 정의
├── assets/
│   ├── style.css       # 에디토리얼 매거진 + Apple HIG, 라이트/다크, 카드 3D/홀로그램
│   ├── app.js          # 테마 토글 + 관람 카드 덱 (틸트·플립·localStorage·URL 공유)
│   ├── calendar.js     # 내 영화 캘린더 (월간 달력·일정 저장·.ics/Google 내보내기)
│   └── logo.svg
├── docs/               # GitHub Pages 배포 루트 (build.py 산출물)
├── screenshots/        # 라이브 검증 스크린샷 (390px / 1280px)
├── _scratch/           # 수집 원본·파싱 스크립트 (git 제외)
└── README.md
```

## 3. 데이터 출처·기준일 (2026-12-18 조회)

| 데이터 | 출처 | 규모·기준일 | 비고 |
|---|---|---|---|
| 영화 정보·상세 | KOBIS 영화정보 DB·영화 상세정보 (공공데이터포털 3076402·15095140) | 42편, 최종수정 2026-12-17 | 이용허락 제한 없음 |
| 일별 박스오피스 | KOBIS 일별 박스오피스 | 2026-12-17(목), 전체 170편 중 TOP 40 수록 | 12-18 오전 조회 |
| 주간 박스오피스 | KOBIS 주간 박스오피스 | 50주차 2026-12-07~13, 전체 342편 중 TOP 20 수록 | |
| 개봉 스케줄 | KOBIS 개봉스케줄 | 2026년 12월 개봉예정작 | 다음 주 예고 |
| 극장 현황 | KOFIC 영화상영관정보 | 5개 권역 699행(영업 417) 중 60곳 | 서울16·경기10·충남14·대전12·부산8 |
| 인허가 대조 | 행정안전부_문화_영화상영관 **파일데이터 CSV** (공공데이터포털 **15045008**) | 실제 CSV **5,245행** / 영업·정상 3,481행 / 최종수정 2026-12-16 12:18 | 60/60곳 도로명주소·상호 대조 |
| 공공 API (미호출) | 15154848(행안부 영화상영관 조회서비스), 15095140(영화 상세정보), 3076402(영화정보 DB) | 인증키(활용신청) 없이 호출 불가 → 이번 빌드에서 직접 호출 안 함 | 파일데이터 15045008 + KOBIS 공개 페이지로 대체 |

- 파일데이터 페이지의 “전체 행 5,042” 표기는 이전 스냅샷으로 보이며, 실제 내려받은 CSV는 5,245행(헤더 제외)이었습니다. 사이트에는 **실제 CSV 실측값**을 사용했습니다.
- 인허가 데이터는 상영관(관) 단위로 행이 나뉘어 있어 대조 행 수가 KOFIC 스크린 수와 다른 극장이 있습니다(각 극장 페이지에 병기).
- CSV는 EUC-KR(CP949)로 내려받아 UTF-8로 변환·파싱했습니다.
- KOBIS는 공개 게시판의 조회 폼을 일반 브라우저와 같은 POST 방식으로 요청했습니다. CGV·롯데시네마·메가박스 사이트는 요청하지 않았습니다.

## 4. 법적 무마찰 원칙

- 포스터·스틸 이미지 없음 (별도 저작권) → 타이포그래피·컬러 스펙트럼·자체 SVG 도형
- 예고편 임베드 없음 → YouTube 검색 링크만
- 극장 로고·BI·브랜드 색상 없음 → 극장명은 사실적 텍스트 언급
- 좌석 배치도·시야·상영시간표 크롤링 없음
- 예매·결제 대행 없음, 로그인·회원가입 없음, 유료 확률형 요소 없음(관람 카드 등급 뽑기는 무료이며 확률 C 55%·R 28%·SR 13%·SSR 4%를 공개)
- 전 페이지 푸터에 독립 서비스 고지·공공데이터 출처·기준일 명시
- UGC(관람 카드)는 사용자 브라우저 localStorage에만 저장, 서버 전송 없음

## 5. 관람 카드 덱 (Codédex UI/UX 05–07 문법)

- **05 First Edition(타이포그래피·그룹핑)**: Pretendard Variable 산세리프 단일 계열 + 모노·tabular-nums 숫자, 자간(-0.02em)·행간·위계가 분명한 정리, 카드 정보 그룹(제목/메타/노트)
- **06 Holographic(효과)**: 드롭 섀도, 이너 섀도, 그라데이션, backdrop-filter 글래스 헤더, 포인터·터치 기울기에 반응하는 홀로그램 포일(`color-dodge`+radial/ repeating-linear gradient)
- **07 Deck Builder**: `localStorage` 내 덱(최대 60장), 미니 카드 그리드, 불러오기·삭제, URL 파라미터 기반 친구 카드 공유·맞교환, 앞/뒷면 3D 플립
- 에디션은 행동으로만 결정: 이번 주 개봉=First Edition, 재개봉·기념상영=Holographic Edition, 상영 중=Screening Edition, 개봉 예정=Preview Edition
- **영화 특징 반영(2026-12-18)**: 장르별 컬러 그라데이션·전용 아이콘, 관람등급 컬러 칩, 상영 포맷 배지, 12.17 박스오피스 순위·누적 관객, 러닝타임·개봉연도·감독을 카드 앞면과 카드 목록 타일에 표시
- **포맷 필터(2026-12-18)**: `/cards/`의 영화 카드 목록·영화 선택지·내 덱과 `/movies/`의 영화 목록에서 2D·4D·DOLBYCINEMA·IMAX·필름·ScreenX 등 데이터에 있는 포맷을 고르면 해당 포맷을 지원하는 영화만 표시
- **등급 뽑기(2026-12-18)**: 영화를 고르고 ‘카드 뽑기’를 누르면 암호학적 난수로 등급 결정 — C 일반 55% · R 레어 28% · SR 슈퍼레어 13% · SSR 울트라레어 4%(합계 100%). C는 홀로그램 없는 매트 카드, R은 은은한 메탈릭 보더, SR은 프리즘 포일 홀로그램+스파클, SSR은 골드·무지개 테두리+광선+스파클. 등급은 localStorage 덱·공유 URL(`g`)에 함께 저장되어 덱에서 등급별로 구분됨
- 좌석·시야·결제·포스터 없음(등급 뽑기는 결제·현금 거래가 없는 무료 재미 요소)

## 6. 기존 서비스와의 관계 (2026-12-18 확인)

- 이미 충분한 것: 통합 상영시간표·최저가(마티네, 무비바라), 박스오피스·개봉 요약(잇츠무비, 무비차트), 개봉일 캘린더(쿨스, 무비픽, filmcalendar.app), 관람 기록·컬렉션(왓챠피디아, Letterboxd, 키노라이츠), 티켓·포토카드 기록(Flicit, 티킵, PocketStubs, CGV 포토플레이), 좌석 시야(씨네스팟).
- 이번주극장의 차별점: 체인 횡단 ‘이번 주 극장 캘린더’의 **1서비스=1페이지 정적 HTML**, 포스터·로고 없는 편집형 타이포그래피, **영화 특징으로 꾸민 등급형 홀로그래픽 관람 카드 + URL 맞교환(로그인·결제 없음, 등급 확률 공개)** 결합. 상세 비교는 `/about/` 참고.

## 7. 로컬 빌드

```bash
cd work/new-movie-site
python3 build.py            # docs/ 생성 (121 URL)
# 로컬 확인: python3 -m http.server 8000 --directory docs
```

외부 JS·CSS는 없습니다. 본문 폰트는 jsDelivr CDN의 **Pretendard Variable**(`pretendardvariable-dynamic-subset.min.css`, OFL)을 불러오고, CDN에 닿지 않으면 `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`로 자동 대체됩니다. 세리프·자체 서브셋 폰트 파일은 모두 제거했습니다.

- **UI 톤(2026-12-18 개편)**: 영시미(`work/deploy-a/`)와 같은 토스/애플 HIG풍 클린 UI — 페이지 `#F2F4F6` · 카드 `#FFFFFF` · 포인트 그린 `#00A862` · 1px 헤어라인 `#E8EBED` · 12~20px 라운드 · 다크 `#101012`/`#1C1C22`/`#22C55E`. 종이톤 배경·노이즈/그레인 장식은 제거했고, 어두운 프리미엄 대비는 홀로그래픽 관람 카드 내부에만 남겼습니다.

## 7-1. 로컬 검증 (2026-12-18, Playwright Chromium)

- 12개 라우트(`/`, `/week/2026-w51/`, `/calendar/`, `/movies/`, 영화 1, `/theaters/`, 극장 1, `/regions/chungnam/`, `/specials/yearend-classics/`, `/cards/`, `/about/`, `sitemap.xml`) 전부 **200**
- 내 영화 캘린더: 카드·목록·상세의 `캘린더에 담기` → 일정 저장 → 월간 달력·날짜별 목록·관람 완료(관람 카드 자동 담기)·수정·삭제, `.ics`(RFC 5545, UTC 변환·75바이트 폴딩, icalendar 파서 검증)와 Google 캘린더 링크, 전체 내보내기, 모바일 390px 오버플로 0
- 콘솔 에러·경고 0, pageerror 0, 실패한 요청 0
- 모바일 390×844에서 8개 주요 페이지 가로 오버플로 **0px**
- 관람 카드: 영화 변경 시 HOLOGRAPHIC EDITION 전환, 카드 플립(데스크톱 클릭·모바일 탭), 틸트 홀로그램 `--mx` 추적, 내 덱 저장(장수 1), 공유 URL 재열기 시 받은 카드 배너·불러오기 확인
- 스크린샷: `screenshots/` — 데스크톱 1280×900 (`desktop-*.png`) 9장 + 모바일 390×844 (`mobile-*.png`) 9장

## 7-2. GitHub 배포 상태 (차단됨 — 2026-12-18)

`gh repo create thisweek-theater --public ...` 는 GitHub App(Pickle) 권한 문제로 거절되었습니다.

- `gh repo create`: `GraphQL: Resource not accessible by integration (createRepository)`
- `gh api -X POST user/repos`: HTTP 403 `{"message":"Resource not accessible by integration","status":"403"}`
- `gh api installation/repositories`: HTTP 403 `GitHub request address is not permitted for credential use.`
- 기존 저장소(`-cgv-chungnam-seat-view`, PRIVATE)는 수정하지 않았고, 브라우저는 GitHub에 로그인되어 있지 않았습니다.

로컬 `main` 브랜치에 전체 커밋이 완성되어 있습니다. 쓰기 권한이 있는 계정/토큰으로 아래를 실행하면 즉시 배포됩니다.

```bash
cd work/new-movie-site
gh repo create thisweek-theater --public --source=. --remote=origin --push \
  --description "이번 주, 극장에서 뭐 볼까 — 공공데이터 기반 주간 영화 캘린더 + 홀로그래픽 관람 카드 덱"
gh api -X POST repos/cfz566stzm-png/thisweek-theater/pages \
  -f "source[branch]=main" -f "source[path]=/docs"
```

배포 후 라이브 URL: https://cfz566stzm-png.github.io/thisweek-theater/ (현재 404 확인).

## 8. 한계와 미확인

- 회차·시간·잔여 좌석·요금: 공공데이터에 없고 크롤링하지 않아 **제공하지 않음**
- 공공 API(15154848·15095140·3076402): 인증키 없이는 호출 불가 → 파일데이터·공개 페이지로 대체
- 극장 60곳은 5개 권역 699행 중 엄선한 표본이며 전국 전수가 아님
- 서비스명 ‘이번주극장’은 검색으로 동명 서비스가 없음을 확인했으나 상표(KIPRIS) 조사는 하지 않음
- 상세 비교 중 일부 서비스는 소개·검색 스니펫 기준이며 로그인 전수 확인은 아님
