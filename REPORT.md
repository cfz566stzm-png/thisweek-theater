# 이번주극장 — 구축 보고서 (2026-12-18)

## 1. 결론 요약

- 기존 영시미(`yeongsimi.kr`, `-cgv-chungnam-seat-view`)와 완전히 분리된 새 서비스 **「이번주극장」**을 설계·구현했습니다. 작업 폴더는 `work/new-movie-site/`이며 기존 저장소와 `work/deploy-a/`는 수정하지 않았습니다.
- **정적 HTML 120장**을 `build.py`로 생성하고 `docs/`에 담았습니다(GitHub Pages `/docs` 루트용). 로컬 Playwright(Chromium)로 12개 라우트 200 OK, 콘솔 에러·경고 0, pageerror 0, 실패 요청 0, 모바일 390px 가로 오버플로 0px, 카드 인터랙션 전 항목 통과를 확인했습니다. 스크린샷 18장은 `screenshots/`.
- **GitHub 배포는 차단되었습니다.** (→ 같은 날 오후 해소: 문서 맨 끝 ‘2026-12-18 오후’ 절 참고. 현재 라이브 200) `gh repo create`가 GitHub App(Pickle) 권한 문제로 거절되었습니다(정확한 에러 §7). 로컬 `main` 브랜치에 7개 커밋이 완성되어 있어, 쓰기 권한이 있는 계정/토큰으로 §7의 명령 2줄을 실행하면 바로 배포됩니다. 라이브 URL(`https://cfz566stzm-png.github.io/thisweek-theater/`)은 현재 404입니다.

## 2. 서비스명

- **이번주극장 (THIS WEEK'S THEATER)** — 후보 `이번주극장`, `무비위크`, `스크린로그`, `극장달력`, `무비캘린더`, `주간극장` 등을 web_search로 확인.
  - `무비위크`: 기존 영화 주간지 `movieweek.co.kr`(2001~2013 발행, 사이트 존속) → 제외
  - `스크린로그`: 스크린천 맞춤제작 주문센터 `sorder.co.kr`의 상호와 겹침 → 제외
  - `이번주극장`이라는 동명 영화 서비스는 검색에서 확인되지 않음. 단, **KIPRIS 상표 조사는 하지 않음(미확인)**.

## 3. 실제 데이터 수집

| 항목 | 원천 | 규모·기준 | 결과 |
|---|---|---|---|
| 영화 상세 42편 | KOBIS 영화정보 검색 + 영화 상세정보(`searchMovieDtl.do`) | 최종수정 2026-12-17 | 감독·등급·러닝타임·시놉시스·상영타입·배급사 |
| 일별 박스오피스 | KOBIS 일별 박스오피스 | 2026-12-17(목), 170행 | TOP 40 수록(1위 어벤져스: 둠스데이 375,506명, 2위 듄: 파트 3 73,536명) |
| 주간 박스오피스 | KOBIS 주간 박스오피스 | 50주차 2026-12-07~13, 342행 | TOP 20 수록(1위 폭설 222,534명) |
| 개봉 스케줄 | KOBIS 개봉스케줄 | 2026년 12월 | 이번 주 개봉 5편, 다음 주(12.23~24) 3편, 12월 말 12편 |
| 극장 현황 | KOFIC 영화상영관정보 | 5개 권역 699행(영업 417) 중 60곳 | 서울16·경기10·충남14·대전12·부산8 · 스크린 529 · 좌석 83,448 |
| 인허가 대조 | 행정안전부_문화_영화상영관 파일데이터 **15045008** CSV | 실제 CSV **5,245행**, 영업/정상 **3,481행**, 최종수정 2026-12-16 12:18 | 60/60곳 도로명주소·상호 대조 완료 |

- 영화 구성: 이번 주 개봉 5 · 재개봉·기념상영 13 · 최근 개봉 14 · 상영 중 7 · 개봉 예정 3 = 42편.
- 천안 포함: CGV 천안터미널(005064)·CGV 천안펜타포트·CGV 천안·롯데시네마 천안청당·천안불당·메가박스 천안·인디플러스 천안·천안인생극장, 대전신세계 아트앤사이언스, 용산아이파크몰, 대전신세계, 부산 서면 등 포함.

## 4. 공공데이터포털(data.go.kr) 확인 결과

| 데이터셋 | 유형 | 페이지 확인 | 실제 사용 |
|---|---|---|---|
| **15045008** 행정안전부_문화_영화상영관_20251127 | 파일데이터 CSV | data.go.kr/data/15045008/fileData.do (200). 이용허락 제한 없음·무료. 페이지 표기 “전체 행 5,042” | **내려받아 파싱** — `https://file.localdata.go.kr/file/download/movie_theaters/info` (Referer 헤더 필요, EUC-KR). 실제 **5,245행**, 영업/정상 3,481행, 최종수정 2026-12-16 12:18. 페이지 표기 5,042는 이전 스냅샷으로 보임(실측값 사용) |
| **15154848** 행정안전부_문화_영화상영관 조회서비스 | 오픈API | 200 · 이용허락 제한 없음 · 일간 | **미호출** — 인증키(활용신청) 없이 호출 불가 |
| **15095140** 영화진흥위원회_영화 상세정보 | 오픈API | 200 · 이용허락 제한 없음 · 실시간 | **미호출** — 동일 |
| **3076402** 영화진흥위원회_영화정보 DB | 오픈API | 200 · 이용허락 제한 없음 · 실시간 | **미호출** — 동일 |

> 정정: 요청 문구에서 15095140을 ‘행안부 영화상영관 인허가’로 예시하셨으나, 실제 페이지 기준 15095140=영화진흥위원회_영화 상세정보, 15154848=행정안전부_문화_영화상영관 조회서비스, 15045008=행정안전부_문화_영화상영관 파일데이터입니다. 사이트에는 이 실제 명칭으로 표기했습니다.

- API 인증키 발급은 로그인이 필요해 진행하지 않았고, **파일데이터 15045008 + KOBIS 공개 페이지**로 대체했습니다. sitemap·푸터·소개 페이지에 데이터셋 번호·기준일·건수·출처를 명시했습니다.
- KOBIS 요청은 공개 조회 폼에 대한 일반 POST(CSRF 토큰·세션 쿠키) 방식이며, CGV·롯데시네마·메가박스 사이트는 요청하지 않았습니다.

## 5. 사이트 구조 (1 Service = 1 Page, 정적 120 URL)

- `/` 홈(10초 결정 보드 3편·이번 주 개봉 5·박스오피스 TOP10·재개봉·특별전·다음 주·지역·카드·할인 체크리스트)
- `/week/2026-w51/` 51주차 캘린더(날짜 스트립·이번 주 개봉·12.17 TOP30·12.14–17 합산·50주차 TOP10·재개봉 9·특별전·다음 주)
- `/movies/` + `/movies/{slug}/` ×42 (시놉시스·메타·상영타입·공식 예매 3사 링크·예고편 검색·카드 CTA·관련작품·JSON-LD `Movie`)
- `/theaters/` + `/theaters/{code}/` ×60 (주소·전화·개관일·스크린·좌석·공식 페이지·인허가 대조·주변 극장·JSON-LD `MovieTheater`)
- `/regions/{seoul|gyeonggi|chungnam|daejeon|busan}/` ×5
- `/specials/{new-this-week|yearend-classics|christmas-screenings|dune-trilogy|family-animation|indie-art-theaters|booking-discounts}/` ×7
- `/cards/` 관람 카드 덱
- `/about/` 소개·데이터 출처·서비스 비교
- `404.html`, `robots.txt`(Allow: / + Sitemap), `sitemap.xml`(120 URL·lastmod 2026-12-18), `.nojekyll`
- SEO 감사: 120개 페이지 `<title>`·`description` 중복 0, OG 누락 0, JSON-LD `Movie`×42·`MovieTheater`×60·`CollectionPage`×15·`BreadcrumbList`×102·`WebSite`·`WebApplication`·`AboutPage`.

## 6. UI/UX 원칙 적용 (지시 4~5개 출처)

1. **Codédex UI/UX 05–07강** (오늘 `codedex.io/ui-ux-design/05-first-edition`, `/06-holographic`, `/07-deck-builder` 본문 직접 확인)
   - 05 First Edition(타이포·그룹핑): **2026-12-18 개편** — 세리프(`ThisWeekSerif`) 제거, Pretendard Variable(CDN)+시스템 산스 단일 산세리프, `letter-spacing: -0.02em`·tabular-nums, 영시미와 같은 토스/HIG풍 UI(#F2F4F6 페이지·#FFFFFF 카드·#00A862 그린·1px 헤어라인·12~20px 라운드, 다크 #101012/#1C1C22). 종이톤 배경·그레인 제거, 어두운 대비는 홀로그래픽 카드 내부에만 유지.
   - 06 Holographic(효과): 드롭 섀도(`--shadow-1/2`), 이너 섀도(버튼·면·카드), 그라데이션(카드 3색·히어로·특별전 밴드), 배경 블러(헤더 `backdrop-filter`), 그레인 질감, 포인터·터치 기울기(`pointermove`)에 따라 `--mx/--my`가 움직이는 홀로그램 포일(`color-dodge` + radial/repeating-linear), 앞/뒷면 3D 플립(0.62s cubic-bezier).
   - 07 Deck Builder: cardData 42편·60곳으로 실시간 카드 생성, `localStorage` 내 덱(최대 60장·미니카드 그리드·불러오기·삭제), URL 파라미터 공유·맞교환(받은 카드 배너·내 덱에 담기).
2. **인스타 릴스(`DhCjaM0hkGL`)**: 1서비스=1페이지(영화·극장·지역·특별전·주차별 독립 HTML). 각 상세 페이지에 ‘공식 예매 페이지로 이동’과 ‘관람 카드 만들기’ CTA를 둠. 내부 링크 사슬(홈→주간→영화/극장→지역/특별전→카드).
3. **톡키 AI 리서치(페르소나·마케팅 리포트)**: 첫 화면 상단에 ‘10초 결정 보드’ 3편 + 주 CTA 2개. 포스터 없이 타이포·컬러 스펙트럼·자체 SVG 도형 텍스트 카드. 다관람자(페르소나 ③) 겨냥 재개봉 클래식 섹션·특별전. 저관람자·학생(가격 민감) 겨냥 할인 체크리스트.
4. **유통계산기 AI UX 원칙**: 팝업·자동 리디렉션·반복 배너 없음(app.js에 `window.open`/자동 이동 없음; 공식 예매는 사용자가 누르는 `<a target=_blank>`만). 탐색 후 선택 시점에만 예매 링크 노출, ‘공식 예매처 아님’ 고지, 제휴 링크 아님을 사실대로 표시. 빌더는 기본값(영화·날짜·기본 극장 천안터미널·2D)을 미리 채워 계산/입력 흐름을 단순화.
5. **다른 AI 교차 적용(오늘 재방문)**: `uton-ai.com`·`research.tokki-ai.com` 영시미 프로젝트 `AI 어시스턴트`에 UI/UX 검수 5문항을 질의. 응답은 기존 ‘규제·법률 체크’ 답변이 먼저 길게 나오다 잘렸고(계속 대기 상태), UX 5문항 답변은 받지 못함(미확인). 대신 그 부분 답변에서 얻은 유효한 체크 1건을 반영: **URL 공유 카드는 상대 기기 사본을 회수·삭제할 수 없음** → 카드·소개 페이지 고지 추가. 나머지는 각 서비스의 확인된 페이지 내용과 기존 리포트 원칙으로 교차 적용.

## 7. GitHub 배포 차단 (정확한 에러)

- `gh repo create thisweek-theater --public --description "..." --source=. --remote=origin --push`
  → `GraphQL: Resource not accessible by integration (createRepository)`
- `gh api -X POST user/repos -f name=thisweek-theater -F private=false`
  → HTTP 403 `{"message":"Resource not accessible by integration","documentation_url":"https://docs.github.com/rest/repos/repos#create-a-repository-for-the-authenticated-user","status":"403"}`
- `gh api installation/repositories` → HTTP 403 `GitHub request address is not permitted for credential use.`
- 계정: `cfz566stzm-png` (GH_TOKEN). 기존 저장소 `-cgv-chungnam-seat-view`(PRIVATE)만 보이며 수정하지 않음. 브라우저는 GitHub 미로그인 상태(`github.com/new`→로그인 페이지).
- 배포 명령(권한 있는 토큰으로 실행):
  ```bash
  cd work/new-movie-site
  gh repo create thisweek-theater --public --source=. --remote=origin --push \
    --description "이번 주, 극장에서 뭐 볼까 — 공공데이터 기반 주간 영화 캘린더 + 홀로그래픽 관람 카드 덱"
  gh api -X POST repos/cfz566stzm-png/thisweek-theater/pages \
    -f "source[branch]=main" -f "source[path]=/docs"
  ```
- Pages 활성화 후 라이브 검증 대상: `/`, `/week/2026-w51/`, `/movies/`, `/movies/avengers-doomsday-20250808/`, `/theaters/005064/`, `/regions/chungnam/`, `/specials/yearend-classics/`, `/cards/`, `/about/`, `/robots.txt`, `/sitemap.xml`.

## 8. 로컬 실측 검증 (Playwright Chromium, 1280×900 / 390×844)

- 라우트 12개 전부 200. 콘솔 error/warning 0 · pageerror 0 · requestfailed 0.
- 모바일 가로 오버플로: 홈·주간·영화·극장·지역·특별전·카드·소개 모두 0px.
- 관람 카드: 영화 변경 시 타이틀·에디션 전환(이터널 선샤인→HOLOGRAPHIC EDITION), 클릭 플립 true, 모바일 탭 플립 true, 틸트 홀로그램 `--mx=80.0%`, 내 덱 담기 후 1장, 공유 URL 재열기 시 받은 카드 배너 표시·불러오기 동작.
- 스크린샷 `work/new-movie-site/screenshots/`: desktop-home/week/movie/theater/region/special/cards/cards-filled/about 9장, mobile-home/week/movie/theater/region/special/cards/cards-back/about 9장. (2026-12-18 폰트·UI 개편 후 Playwright로 전량 재촬영; Pretendard Variable 로드 확인·라이트/다크 배경 rgb(242,244,246)/rgb(255,255,255)·rgb(16,16,18)/rgb(28,28,34) 확인.)

## 9. 아이디어 중복 검증 (2026-12-18)

**이미 있는 것** — ① 통합 상영시간표·최저가: 마티네(`matine.day`), 무비바라(`moviebara.com`, 577곳·GV·기획전) ② 박스오피스·개봉 요약: 잇츠무비(`itsmovie.net`), 무비차트(`moviechart.co.kr`, 예매대행) ③ 개봉·OTT 달력: 쿨스(`cools.kr/movie-calendar`), 무비픽(`moviepick.co.kr`), filmcalendar.app ④ 기록·컬렉션: 왓챠피디아, Letterboxd, 키노라이츠(OTT 통합검색·랭킹) ⑤ 티켓·포토카드 기록: Flicit(`flicit.top`), 티킵(App Store), PocketStubs, CGV 포토플레이(실물 1,000원) ⑥ 좌석 시야: 씨네스팟(271지점·1,621관).

**비어 있는 차별점** — ① 체인 횡단 ‘이번 주 극장 캘린더’를 1서비스=1페이지 정적 HTML + 구조화 데이터로 펼친 편집형 구조 ② 포스터·로고 없이 공공데이터·타이포그래피·컬러 스펙트럼만으로 구성 ③ **홀로그래픽 관람 카드 + URL 맞교환**(로그인·결제·확률형 없음, localStorage) 결합 — 확인한 서비스 중 없음(가장 가까운 Flicit·티킵·PocketStubs도 포스터/사진 기반 개별 앱이고 주간 캘린더·URL 카드 교환은 확인되지 않음) ④ 에디션(First/Holographic/Screening/Preview)이 캘린더 분류와 연결. 상세 비교표는 `/about/`과 README.

## 10. 남은 한계·미확인

- 회차·시간·잔여 좌석·요금은 공공데이터에 없고 크롤링하지 않아 제공하지 않음.
- 공공 API(15154848·15095140·3076402)는 인증키 없이 미호출.
- 극장 60곳은 5개 권역 699행 중 표본(전국 전수 아님).
- 상표(KIPRIS) 조사 미수행. 일부 경쟁사는 소개·검색 스니펫 기준(로그인 전수 확인 아님).
- 톡키 AI의 UX 5문항 답변은 미수신(기존 법률 답변 출력 중 잘림).
- GitHub Pages 라이브 200 확인·라이브 스크린샷은 배포 차단으로 미수행(로컬 검증으로 대체).

## 11. 내 영화 캘린더 추가 (2026-12-18 야간 요청)

요청: "캘린더 추가해서 내가 본영화, 지역, 시간, 앱 연동해서 바로바로 볼영화 추가하도록 캘린더에"

### 11.1 구현

- **새 페이지 `/calendar/` (내 영화 캘린더)** — 월간 달력 그리드(요일 고정, 오늘·선택일 표시, 셀마다 최대 3개 일정 + `+n`), 날짜별 일정 패널, 다가오는 볼 영화 목록, 통계(볼 영화/본 영화/관람 카드), `.ics` 전체 내보내기. 상단 내비게이션에 `내 캘린더` 추가.
- **두 종류 일정**: `볼 영화`(날짜·시간·지역·극장·포맷) / `본 영화`(날짜·시간 선택·지역·극장·포맷·한 줄 메모). 셀·배지·점 색으로 구분하고 텍스트 배지도 병기.
- **어디서나 바로 담기**: 홈 영화 카드 12개, `/movies/` 42편, 영화 상세 2곳(히어로·사이드 패널), 지역 페이지 카드에 `＋ 캘린더에 담기` 버튼. 누르면 영화가 자동 선택된 모달(모바일은 바텀시트)이 열리고 영화(직접 입력 포함)·날짜·시간·구분·지역·극장(지역 연동, 직접 입력 포함)·포맷·메모를 고쳐 저장.
- **일정 관리**: 날짜 클릭 → 그날 목록에서 `관람 완료`(관람 카드 덱에 자동 담기, 중복 표시 없음)·`수정`(같은 모달 프리필)·`삭제`(확인). 모달에서도 삭제 가능. Esc·배경 클릭 닫기, 포커스 트랩.
- **관람 카드 연동**: 기존 관람 카드 덱(`ibk_deck_v2`)의 기록을 `관람 카드` 배지로 달력에 자동 표시(같은 영화·날짜·극장은 중복 제거). 카드에서 `관람 카드 덱에서 보기`로 이동.
- **앱 연동**: RFC 5545 `VCALENDAR`/`VEVENT`를 브라우저에서 생성해 `.ics`로 저장 — `DTSTART/DTEND`는 KST→UTC 변환, 러닝타임 기준 종료(정보 없으면 150분), `SUMMARY:[영화] 제목`, `LOCATION:지역 · 극장`, `DESCRIPTION:포맷·구분·메모`, 75바이트 줄 폴딩, CRLF. 시간 없는 본 영화는 종일(`VALUE=DATE`) 일정. `calendar.google.com/calendar/render?action=TEMPLATE` 링크도 같은 값으로 생성.
- **이번 주 캘린더(`/week/2026-w51/`)**: 7일 주간 요약 스트립(볼/본 영화 점·개수) 추가, 날짜를 누르면 `/calendar/?d=YYYY-MM-DD`로 그날 일정을 연다.
- 저장은 이 기기 브라우저에만. 화면 문구는 "이 기기의 브라우저에만 저장됩니다"로 통일하고 개발 용어는 노출하지 않음.

### 11.2 검증 (Playwright Chromium, `_scratch/verify_calendar.py`)

- 라우트 12개 200 OK · 콘솔 error/warning 0 · pageerror 0 · 실패 요청 0.
- 홈 카드 → 모달(영화 자동 선택) → 지역 선택 시 극장 목록 연동(대전 12곳+선택안함+직접입력) → 저장 → 완료 패널 → `.ics` 다운로드.
- `.ics`를 Python `icalendar` 7.3.3으로 파싱: VEVENT 1, `SUMMARY=[영화] 어벤져스: 둠스데이`, `DTSTART=2026-12-20 10:30 UTC`(19:30 KST), `DTEND=12:59 UTC`(149분), `LOCATION=대전 · …`, 최대 줄 72바이트·CRLF만 사용.
- 달력: 12월 31칸, 20일 일정 1개, 날짜 클릭 시 패널 표시, `관람 완료` → 배지 `본 영화`·덱 1장·중복 0, 수정 후 시간 20:10 반영, 직접 입력 영화(`지우러 가는 길`)·직접 입력 극장으로 저장·삭제, Esc 닫기, `?d=2026-12-23` 딥링크, 관람 카드 페이지에서 새 카드 노출.
- 주간 스트립 7일·요약 문구·`?d=` 이동, 전체 내보내기 VEVENT 6개(관람 카드 1건 포함, 중복 없음).
- 가로 오버플로: 데스크톱 1280·모바일 390 모두 0px(홈·달력·주간·영화·모달). 달력 관련 최소 폰트 13px.
- 스크린샷 `screenshots/`: `desktop-calendar.png`, `desktop-calendar-dark.png`, `desktop-calendar-modal.png`, `desktop-calendar-full.png`, `desktop-week-calendar.png`, `desktop-movie-calendar.png`, `mobile-calendar.png`, `mobile-calendar-day.png`, `mobile-calendar-modal.png`, `mobile-home-calendar.png`, `mobile-home-calendar-modal.png`, `mobile-week-calendar.png`.

### 11.3 라이브 반영 확인 (2026-12-18 09:19~09:23 KST)

- `git push origin main` 완료(`1af46bf` → 문구 교정 `e54e0a6`). GitHub Pages 재빌드 후 `https://cfz566stzm-png.github.io/thisweek-theater/calendar/` **200**.
- 라이브 파일과 로컬 `docs/` 산출물의 SHA-256이 일치: `calendar/index.html`, `assets/calendar.js`, `assets/style.css`, `index.html`, `week/2026-w51/index.html`, 영화 상세, `sitemap.xml` — 로컬 Playwright 검증 결과가 라이브에도 그대로 적용됨을 확인.
- 라이브 Chrome에서 실제 조작: `＋ 영화 담기` → 충남·천안 선택 시 극장 목록 연동 → CGV 천안터미널 선택 → 저장 → 완료 패널 → `.ics` 다운로드(`downloads/thisweek-theater-2026-12-20.ics`, 640 bytes, `DTSTART:20261219T223000Z`=12-20 07:30 KST·149분·LOCATION·DESCRIPTION 확인) → 삭제 후 통계 0으로 복귀.

### 11.4 남은 확인

- 실제 아이폰 사파리에서 `.ics` 다운로드 후 캘린더 추가 동작은 기기에서 확인 필요(데스크톱 Chromium 다운로드·파일 내용 검증까지 완료). 아이폰에서는 파일을 내려받아 누르면 기본 캘린더에 등록되고, Google 캘린더 버튼은 앱/웹 일정 추가 화면을 바로 연다.
- 일정 저장은 기기별이므로 다른 기기·브라우저와 자동 동기화되지 않음(로그인 없는 정적 사이트 원칙 유지).

## 12. 빈 공간 해소·한국어 줄바꿈 정리 (2026-12-18 오전 요청)

요청(내게쓴메일함 `(쿠퍼)` 2건): `"빈 공간 없게 고쳐줘"` · `"줄 바꿈 신경써서 다시 작성해줘"`

### 12.1 빈 공간

- **그리드 마지막 줄 빈칸 0**: 카드 수가 열 수로 나뉘지 않는 모든 섹션(홈 이번 주 개봉작 5편, 주간 페이지 개봉 5편·특별전 7편, 영화 13/14/7편, 극장 지역별 16/10/14/8곳, 지역 14곳, 특별전 7편)에 `fill-tile`(그린 틴트 안내 타일)을 붙여 빈칸을 실제 안내로 채웠다. 타일은 데스크톱 1~2칸·태블릿 2열 기준으로 폭을 다시 계산하고 모바일에서는 숨긴다(`grid_fill()`).
- **두 단 높이 균형**: 영화·극장 상세를 `detail-cols`(정보 카드 2단) + `record-band`(이번 주 기록 가로 8칸) + `panel-row`(예매/카드/예고편)로 재배치해 기존 오른쪽 레일이 535px 더 길던 문제를 72~88px 차이로 줄였다. 극장 상세는 쓰지 않고 있던 인허가 데이터를 카드로 살렸다.
- **주간 박스오피스**: 30행 1단 + 짧은 레일(1,300px 빈 공간) → 15행 2단(`rank-split`) + 요약 패널 2개를 아래 2단(`summary-row`)으로 이동.
- **지역 카드 줄**: `auto-fit` 그리드에서 `flex` 채움(`grid-fill`)으로 바꿔 5곳이 몇 열로 접히든 남는 폭을 나눠 갖는다.
- **모바일 주간 스트립**: 4열(7일 중 3칸 + 빈 1칸) → 7열 한 줄. 좁은 칸에서는 `4편 개봉`을 `4편`으로 줄인다(`.ev-x`).
- 카드 내부: 극장 카드 주소 최소 2줄 높이, 패널 버튼을 하단 정렬, 섹션 상하 여백 `60→54px`, 푸터 상단 여백 `72→56px`.
- 홈 좌우 추천 카드 메타를 2줄 구조로 바꿔 한 줄에 몰리던 정보를 나눴다.

### 12.2 줄바꿈

- 전역 `word-break: keep-all`은 유지하고, 제목·짧은 문장에 `text-wrap: balance`, 본문·목록·주소에 `text-wrap: pretty`를 적용.
- 카드 메타(개봉일·러닝타임·등급)를 `·` 구분 flex로 바꾸고 각 항목 `nowrap`, 구분점을 항목 뒤에 붙여 줄이 바뀌어도 `·`로 시작하지 않게 했다. 동시에 표기를 줄여(`149분 36초→149분`, `12세이상관람가→12세 관람가`, `청소년관람불가→청소년 관람 불가`) 대부분 한 줄에 들어가게 했다.
- 섹션 설명 폭 `64ch→46em`(한글 기준 약 46자)로 넓혀 한 줄로 끝나게 하고, 넘치는 문구는 짧게 다시 썼다(홈·주간·지역·극장·소개·카드 히어로).
- KOBIS 줄글에 섞여 있던 붙임 오류를 복원하는 `tidy_ko()` 추가: 마침표·쉼표 뒤 붙은 글자, 줄바꿈이 사라지며 붙은 접속 부사(마침내·그러나·그런데…)에 공백 삽입. 42편 시놉시스 전체에 적용하고 `? !` `! ?` 같은 문장부호 결합은 건드리지 않는다.
- 특별전 카드의 `0편 큐레이션`(작품 0편 가이드) → `가이드 n개`로 수정.

### 12.3 검증 (Playwright Chromium 1280×900·390×844, 라이트)

- 대상 16개 라우트(홈/주간/캘린더/영화 목록·상세 2/극장 목록·상세 2/지역 2/특별전 2/카드/소개/404) × 2 뷰포트 32회.
- 콘솔 에러·pageerror **0**, 가로 오버플로 **0px**, 그리드 마지막 줄 빈칸 **0**(월간 달력의 말일 이후 칸은 달력 구조상 빈칸).
- 마지막 줄 1~2글자로 떨어지는 제목·문장 0. 남은 것은 2줄 클램프된 카드 시놉시스(의도된 말줄임).
- 달력 모달 열기·카드 저장(덱 1장)·카드 뒤집기 동작 확인.
- `screenshots/` 37장 전량 재촬영(데스크톱 17·모바일 20, 캘린더는 일정 3건 시드 상태).

### 12.4 라이브 반영

- `git push origin main`(`04ce002`), GitHub Pages 재빌드 후 `https://cfz566stzm-png.github.io/thisweek-theater/` **200**, 라이브 HTML에 `fill-tile`·새 메타 표기 반영 확인(라이브 Chrome에서 홈·영화 상세 렌더 확인).

## 13. 공식 예고편 + 홈 화면 앱(PWA) (2026-12-18 요청: uid 599·600)

### 13.1 예고편 — 무엇을 넣었나

- **42편 전부 공식 예고편 1편씩 연결**(인페이지/모달 즉시 재생 42편, 링크 폴백 0편).
- 후보 수집: YouTube 검색(한국어 제목+예고편 / 영문 제목+official trailer) → **공식 채널 화이트리스트**만 통과 → 영화 제목 일치 + 예고편 종류(메인>1차>2·3차>파이널>티저) 점수화 → 사람 검토로 확정.
- 공식 채널 판정 기준: 배급사·수입사·제작사·멀티플렉스·권리자(아티스트/제작사) 본인 채널. 예: MarvelKorea, Disney Korea, Warner Bros. Korea, 소니픽쳐스코리아, 유니버설 픽쳐스, 쇼박스 SHOWBOX, 롯데엔터테인먼트, CJ ENM Movie, 플러스엠 엔터테인먼트, 판씨네마, 미디어캐슬, 바이포엠스튜디오, 엣나인필름, 마인드마크, 삼백상회 300&Co., 키노라이츠, 와이드릴리즈, 위너리즘, 안다미로 필름, 에무 아트스페이스, 퍼레이드픽쳐스, challanfilm, 영화가 좋아MnMFilm, Tooniverse-투니버스, MEGABOX·CGV·LOTTE CINEMA, 임영웅, 핑크퐁, Lionsgate, Sony Pictures Classics, Magnolia, Sola Media.
- 제외: KinoCheck·Rotten Tomatoes·IGN·MovieGasm·영화예고편·기사 채널 등 재업로드/미디어 채널, MV·리뷰·인터뷰·비하인드·쇼츠, 다른 작품(예: '왓츠 러브'를 러브 액츄얼리로, 'Batman: Knightfall'을 작전명 나이트폴로 잘못 잡은 후보) 전부 탈락.
- 검증: 42/42 `youtube.com/oembed`로 영상 존재·제목·채널명 재확인. 영상별 실제 재생 가능 여부는 YouTube IFrame API로 42편(중복 1편 포함 41개 ID)을 5배치로 재생 로드해 **오류 코드 0건**(101/150 = 소유자 퍼가기 차단 신호 없음) 확인 — `docs/_qa/embed.html`(검증 후 삭제).
- 재생 방식: `youtube-nocookie.com/embed/{id}` iframe, **누를 때만 로드**(초기 로드 0), 옆에 공식 채널명·원본 영상 제목·YouTube 원본 링크 표기. 포스터·썸네일 이미지는 저장·표시하지 않음(기존 원칙 유지).
- 위치: ① 영화 상세 히어로 — 플레이어(좌) + 영화 정보(우) 2단, ② 영화 카드(홈·주간·영화 목록·지역·특별전·비슷한 작품) 하단 `▶ 예고편` 버튼 → 모달 재생. Esc/배경/✕ 닫기, 닫으면 iframe 제거.
- 데이터: `data/trailers.json` (code → videoId·영상 제목·채널·채널 URL). 빌드시 `TRAILERS`로 읽어 42편 페이지·카드에 자동 주입.

### 13.2 저작권·약관 검증 (요지)

| 쟁점 | 결론 | 근거 |
|---|---|---|
| 링크·임베드가 전송권 직접 침해인가 | **아니다** | 대법원 2010. 3. 11. 선고 2009다80637, 2017. 9. 7. 선고 2017다222757 — 링크는 저작물의 위치·경로 표시에 불과, ‘전송’(저작권법 §2⑩) 아님 |
| 침해물에 붙인 임베드는 | **방조 성립 가능** | 대법원 2021. 9. 9. 선고 2017도19025 전원합의체 — 불법 유통물임을 알면서 영리·계속적으로 링크 제공 시 공중송신권 침해 방조 |
| 권리자 공식 채널 영상을 퍼가기 허용 상태로 임베드 | **침해 아님** | 원 업로드가 권리자 자신의 적법한 이용제공 → 방조의 정범 행위가 없음. YouTube 약관 “임베드 가능한 YouTube 플레이어로 영상을 보여줄 수 있다” (Permissions and Restrictions) |
| 퍼가기 금지 영상 우회 | **금지(미구현)** | YouTube 약관 §Permissions and Restrictions 2 — 권리 제한 기능의 우회 금지. 퍼가기 차단 영상은 후보에서 제외 |
| 개인정보(쿠키) | 강화 모드 사용 | YouTube 고객센터 ‘동영상 및 재생목록 퍼가기’ — youtube-nocookie.com 권장 |
| 연령 제한 영상 | 재생 불가 → 링크 폴백 | 같은 고객센터 문서: 연령 제한 영상은 대부분 서드파티에서 재생 불가 |

- 사이트 `소개 → 공식 예고편과 저작권`에 같은 취지를 공개 문구로 게시(권리자 요청 시 즉시 제거 안내 포함).

### 13.3 모바일 앱 연동 — 가능한 것과 불가능한 것

- **(A) 극장 앱 자동 실행: 불가/미구현.** iOS Universal Links·Android App Links는 해당 도메인 소유자가 `apple-app-site-association`/`assetlinks.json`으로 앱을 등록해야만 동작하고, 자동 리다이렉트·커스텀 스킴 자동 호출은 브라우저가 차단하거나 미설치 시 먹통이 된다. 확인 시도 결과: `www.cgv.co.kr/.well-known/apple-app-site-association` → CGV 오류 페이지, `www.lottecinema.co.kr/...` → Incapsula 차단, `www.megabox.co.kr/...` → 빈 응답. **공개적으로 확인 불가**(확인 불가 = 미확인이지, 없다는 뜻은 아님). 극장사가 회차·좌석 딥링크를 열지 않는 점은 12-16 조사와 동일.
- **(B) 구현한 것 — 한 번 누르면 OS가 알아서:** 모바일에서 예매 링크의 `href`를 공식 모바일 진입 주소로 바꾼다(확인: `m.cgv.co.kr` → `https://cgv.co.kr/`로 302, 모바일 우선 SPA. 롯데시네마·메가박스는 별도 m 도메인 없이 www 반응형이 정상 응답 → 기존 주소 유지). 앱이 설치돼 있고 그 주소에 앱 링크가 걸려 있으면 OS가 앱으로 열고, 아니면 공식 웹이 그대로 열린다. 강제 팝업·미확인 스킴 호출 없음.
- **(C) 사이트 자체를 앱처럼(PWA): 구현·검증.** `manifest.webmanifest`(standalone, 테마 컬러, 192/512·maskable 아이콘, 바로가기 3개), `apple-mobile-web-app-*` 메타, `sw.js`(앱 셸 캐시 + 내비게이션 네트워크 우선), iOS ‘홈 화면에 추가’ 안내 바(2.6초 후 표시, 30일 무시 저장), Android `beforeinstallprompt` 설치 버튼.
- 정리: **웹에서 네이티브 앱을 강제로 여는 것은 정책상 불가**하지만, “한 번 누르면 앱이 있으면 앱으로, 없으면 웹으로” + “사이트 자체를 앱처럼 설치”까지는 실제로 구현·검증했다.

### 13.4 검증 (Playwright Chromium, 로컬 빌드 + 라이브)

- 데스크톱 1280×900 / 아이폰 390×844 각 12개 라우트: 콘솔 에러 0, pageerror 0, 가로 오버플로 0px.
- 상세 인라인 재생(iframe src·포스터 숨김), 카드 모달(열기·메타 표기·body 스크롤 잠금·Esc 후 iframe 제거), 모바일 예매 href 전환(CGV→cgv.co.kr), iOS 설치 안내 문구·닫기 저장, 서비스 워커 `active` + 오프라인 재로드 성공(본문 4,774자 렌더), 매니페스트 파싱·아이콘 3종 확인.
- 라이브(2026-12-18 10:5x KST, `adc7e20`→`b967aa4`): 영화 상세 **42/42 페이지 200 + `data-trailer` ID 42/42 일치**, 홈 12·영화목록 42·주간 17·지역 6·특별전 3개 카드 버튼, `manifest.webmanifest`·`sw.js` 200, 라이브 Chrome에서 서비스워커 `active`+`controller=true`(scope `/thisweek-theater/`) 확인. 검증용 `_qa/`는 배포 전 삭제(라이브 404).
- 스크린샷: `screenshots/desktop-movie-detail.png`, `desktop-trailer-modal.png`, `desktop-movie-trailer-inline.png`, `mobile-movie-detail.png`, `mobile-movie-trailer.png`, `mobile-home-installbar.png`, `mobile-card-actions.png`, `desktop-card-actions.png`.

## 14. 영화 상세 UI 복원 + 컴팩트 예고편 (2026-12-18 요청: uid 606)

- 요청 원문: “예고편이 너무 커서 아까 만들었던 Ui로 바꿔서 조금 작게 해서 만들어줘”
- **이전 UI 복원:** `adc7e20`에서 2단 히어로(좌 대형 플레이어 + 우 영화 정보)로 바꾼 부분을 되돌려, `7a9ea57`의 영화 상세 UI(좌 카드: 시놉시스·상영 포맷·공지 / 우 카드: 영화 정보 `.detail-cols` 2단)를 그대로 복원했다.
- **예고편 컴팩트 배치:** 히어로를 `detail-head` 2단(좌: 태그·제목·영문 제목·캘린더/관람 카드 버튼 / 우: `max-width 380px` 예고편 카드)으로 구성. 데스크톱 1280×900 기준 플레이어가 **755×425px → 380×214px**로 줄었다(폭 -50%, 면적 약 1/4). 전체폭(1180×664)이던 `4bf55a5` 대비 면적 약 12%. 960px 이하에서는 제목 아래 세로 배치(모바일 390×844: 350×197px, 최대 440px).
- 플레이어는 기존 그대로 클릭-투-로드(`youtube-nocookie.com/embed`, 누를 때만 iframe 로드)이며 배지·재생 버튼·캡션을 컴팩트 크기에 맞춰 축소(56px 재생 버튼, 12px 캡션).
- 카드 하단 `▶ 예고편` 모달 버튼(42개), `/about/`의 예고편·저작권 안내, `data/trailers.json`(42편 매칭)는 변경 없음.
- 서비스 워커 캐시 키를 `ibk-shell-v1 → ibk-shell-v2`로 올려, 정적 자산 캐시 우선 환경에서 기존 방문자도 새 CSS를 받도록 했다.
- **검증(로컬 Playwright Chromium):** 데스크톱 1280×900·모바일 390×844(라이트/다크) 콘솔 에러 0·pageerror 0·가로 오버플로 0px. 인라인 재생 클릭 시 `youtube-nocookie.com/embed/Oae1ZnQ15gQ?...` iframe 생성·포스터 숨김, 영화 목록 42개 예고편 버튼·모달 열림 확인. 중간 폭(1024·960·768·600px)도 오버플로 0.
- 스크린샷: `screenshots/desktop-movie-detail-compact-light.png`, `desktop-movie-detail-compact-dark.png`, `desktop-movie-detail-compact-fold-light.png`, `desktop-movie-detail-compact-longtitle.png`, `desktop-movie-detail-compact-playing.png`, `mobile-movie-detail-compact-light.png`, `mobile-movie-detail-compact-dark.png`.

## 15. 카드 등급 뽑기·포맷 필터·영화 특징 카드 + 영화 상세 컴팩트 + 헤더/홈 문구 삭제 (2026-12-18 요청: uid 609·610·612·613)

- 요청 원문
  - uid 609: “너무 큰데 노트북에서는 좀 크게 보여서 그리고 정보가 너무 밑에 있어서 보기 힘들어” (참고 이미지 `downloads/1797558814549.png`)
  - uid 610: “그리고 관람 카드 덱을 뭔가 영화의 특징들을 활용해서 꾸며주고 영화 포멧을 바꾸면 그것만 뜨도록”
  - uid 612: “그리고 확률도 넣고싶은데 영화를 고르고 카드를 뽑았을떄 등급이 있는카드를 뽑고 등급이 높은 건 포켓몬 카드처럼 멋지게 그렇지 않은 카드는 홀로그럄이 없는 카드로”
  - uid 613: `2026년 12월 18일 금요일 · 51주차` / `THIS WEEK'S THEATER · 12.14–12.20` 삭제

- **uid 613 — 문구 삭제**: 홈 히어로의 `2026년 12월 18일 금요일 · 51주차` eyebrow를 삭제하고, 전 페이지 공통 헤더 브랜드 영역의 `THIS WEEK'S THEATER · 12.14–12.20` 서브타이틀(`.brand-sub`)을 삭제했다. 헤더는 로고 마크 + `이번주극장` 한 줄로 정리.
- **uid 609 — 영화 상세 컴팩트**: `.trailer-compact`를 데스크톱 380×214 → **340×191px**로 줄이고, 예고편 캡션을 2줄(11px·한 줄 말줄임, nocookie 안내 유지)로 압축. 히어로 패딩 10/40 → 6/32px, h1 `clamp(32px, 4.6vw, 54px)`, kicker-row 하단 14 → 10px, en-title 8 → 6px, `.detail-cols` 상단 30 → 16px, 시놉시스 하단 22 → 14px, col-card 패딩 22 → 18/22px, ‘상영 포맷’ h3 24 → 16px, 공지 20 → 14px, `.crumbs` 패딩 16 → 11px, 시놉시스 16.5/1.66 → 16/1.62px.
  - 실측(1280×800, 어벤져스): 예고편 340×191, head 230px, `.detail-cols` 시작 y=357 → 좌 시놉시스 카드 bottom **754**, 우 영화 정보 카드 bottom **702** — 두 카드 모두 첫 화면(800px) 안에 완전히 들어온다. 직전 380px 버전은 cols top 436·좌 카드 bottom 862로 1280×800에서 62px 잘렸다. 1280×900·1440×900도 bottom 754. 긴 제목(‘극장판 짱구는 못말려…’ 2줄)도 cols top 384·우 카드 bottom 707. 42편 상세 전부 오버플로 0.
- **uid 610 — 영화 특징 카드 꾸밈 + 포맷 필터**
  - `card_data`에 감독·러닝타임·개봉연도·상영 포맷·관람등급·12.17 박스오피스 순위·누적 관객·주간 순위를 확장 전달.
  - 장르별 테마 13종(액션·SF·애니·로맨스·다큐·미스터리·공연·코미디·판타지·사극·스릴러·범죄·드라마) — 그라데이션 색·악센트·SVG 아이콘·영화별 그라데이션 각도(코드 해시 128–175deg). 카드 앞면에 관람등급 컬러 칩(전체 초록·12 파랑·15 주황·18/청불 빨강), 상영 포맷 배지(현재 관람 포맷 강조), 박스오피스 순위·누적 관객, 러닝타임·개봉연도, 감독을 표시하고 뒷면에 ‘영화 정보’·‘등급’ 필드를 추가.
  - `/cards/` 상단에 **영화 카드 고르기**(가로 스크롤 42장 타일: 장르 테마·아이콘·순위·포맷·제목)와 **포맷 필터** 칩(전체 42 / 2D 42 / 4D 12 / DOLBYCINEMA 10 / IMAX 8 / 필름 8 / ScreenX 5). 필터를 바꾸면 타일 목록·영화 select 선택지·관람 포맷 select·**내 덱**까지 해당 포맷 지원 영화만 표시. 현재 영화가 그 포맷을 지원하지 않으면 그 포맷 첫 영화로 자동 전환.
  - `/movies/`에도 같은 포맷 필터 바를 추가(각 카드 `data-formats`). 필터 시 해당 포맷 지원 카드만 보이고 빈 그룹은 숨김. 검증: IMAX 8편·ScreenX 5편·4D 12편·DOLBYCINEMA 10편·필름 8편·2D 42편 = 데이터 편수와 일치.
  - 42편 전 영화에 대해 카드 앞면 넘침 없음(`.v-face` scrollHeight=clientHeight=516, 제목 2줄 포함).
- **uid 612 — 카드 등급 뽑기(확률 공개)**
  - 등급 확률: **C 일반 55% · R 레어 28% · SR 슈퍼레어 13% · SSR 울트라레어 4%** (합계 100%). `crypto.getRandomValues()` 난수로 누적 확률 추첨. 실제 버튼 클릭 표본 검증 — 3,000회: C 1,677(55.90%)·R 821(27.37%)·SR 389(12.97%)·SSR 113(3.77%) / 1,500회: C 774(51.60%)·R 452(30.13%)·SR 207(13.80%)·SSR 67(4.47%) → 합산 4,500회 C 2,451(54.47%)·R 1,273(28.29%)·SR 596(13.24%)·SSR 180(4.00%)로 기대 분포와 일치.
  - UI: builder 안 CARD DRAW 상자에 ‘카드 뽑기’ 버튼, 등급별 확률 4칸(C/R/SR/SSR·이름·%·설명), 확률 비율 막대, 안내 문구. 뽑으면 카드 `data-grade`·상단 등급 배지·뒷면 등급·결과 문구·범례 강조·aria-live 갱신, 카드 팝 애니메이션. 영화를 바꾸면 등급 초기화(`?`). ‘내 덱에 담기’를 누를 때 등급이 없으면 자동으로 한 번 뽑아 저장.
  - 등급별 연출: **C/미뽑음** — `.v-holo`·`.v-ray`·`.v-sparkles`·`.v-sheen`·`.v-frame` 모두 `display:none`인 깔끔한 매트 카드(computed style로 확인). **R** — 은은한 실버 메탈릭 보더만. **SR** — 프리즘 conic 테두리, 포인터 `--mx/--my`·기울기 `--tx/--ty`에 반응하는 color-dodge 홀로그램, 광선, 스파클(점·4각 별), sheen. **SSR** — 골드·무지개 conic 테두리+골드 글로우, 더 강한 홀로그램·회전 광선, 스파클, 골드 배지 글로우. 포인터를 기울이면 `rotateX/rotateY`와 `--mx/--my`가 따라 움직이는 것 확인.
  - 저장·공유: localStorage `ibk_deck_v2` 항목에 `grade` 저장 → 새로고침 후에도 덱 미니카드에 등급 배지(`.dg`)와 등급별 프레임/홀로그램 스타일 표시. 공유 URL에 `g=SSR` 등 포함, 친구 링크를 열면 배너에 “(SSR 등급)” 표시·등급 그대로 재현. 덱은 포맷 필터에도 연동(예: ScreenX 필터 시 IMAX로 담은 카드는 숨김과 안내 표시).
- **검증**: 로컬 Playwright Chromium — 1280×800·1280×900·1440×900·390×844·390×844(모바일). 라우트 10개(데스크톱·모바일) 전부 200, **콘솔 에러 0·pageerror 0**, 가로 오버플로 0px(모든 라우트), 헤더 brand-sub 0건(모든 라우트), 홈 날짜/주차 라인 미존재. 상세 예고편 클릭 시 `youtube-nocookie.com/embed/...` iframe 생성 확인. (참고: 예고편 재생 시 YouTube iframe 내부에서 “No available adapters.” 경고 1건이 헤드리스 Chromium에서 나오지만 자사 스크립트 에러 아님·콘솔 에러 아님. iframe allow에서 미지원 `web-share` 토큰은 제거.)
- 서비스 워커 캐시 키 `ibk-shell-v2 → ibk-shell-v3`.
- README·`/about/` 관람 카드 설명을 등급 뽑기(무료·확률 공개)·포맷 필터·영화 특징 반영으로 갱신.
- 스크린샷: `screenshots/desktop-home.png`, `desktop-home-dark.png`, `desktop-movie-detail-fold-1280x800.png`, `desktop-movie-detail-compact-light.png`, `desktop-movie-detail-compact-dark.png`, `desktop-cards.png`, `desktop-cards-full.png`, `desktop-cards-imax.png`, `desktop-card-C.png`, `desktop-card-R.png`, `desktop-card-SR.png`, `desktop-card-SSR.png`, `desktop-card-SSR-dark.png`, `desktop-movies-imax.png`, `mobile-home.png`, `mobile-cards.png`, `mobile-cards-full.png`, `mobile-card-front.png`, `mobile-card-SSR.png`, `mobile-movie-detail-fold.png` + 라이브 스크린샷 `live-*-20261218.png`.

---

## 2026-12-18 오후 — 통합 뷰 · 영화 검색엔진 · 카드 재디자인 (내게쓴메일함 `(쿠퍼)` uid 622·623·625)

> 위 §1의 “GitHub 배포 차단·404”는 같은 날 오전 해소되었습니다. 저장소 `cfz566stzm-png/thisweek-theater`(public) + Pages(`main` `/docs`)가 살아 있고, 이 절의 변경까지 라이브에 반영했습니다.

### 요청 원문
- **uid 622**: “이번 주 캘린더내 캘린더영화극장관람 카드소개 이거를 하나로 볼 수 있게 바꿔줘”
- **uid 623**: “이번주극장 영시미 처럼 검색엔진 만들어줘 영화관말고 영화로 애니메이션도 영시미랑 같은거 추가 해주고”
- **uid 625**: “영화의 특징을 살려서 다시 카드 만들고 확률은 알려주지말고”

### 1) 통합 뷰 (uid 622)
- `/` 한 장에 여섯 영역을 모두 담았다: `#week`(51주차 스트립·개봉 5편·12.17 TOP 10) · `#calendar`(월간 달력 위젯·`＋ 영화 담기`·`.ics` 전체 내보내기) · `#movies`(검색·태그·포맷 필터 + 42편 타일) · `#theaters`(지역 칩 + 60곳) · `#cards`(관람 카드 앱 전체) · `#about`(데이터·카드·예고편 3패널).
- 상단 헤더 탭이 스위처: `#siteNav`의 6개 탭을 누르면 해당 섹션으로 부드럽게 이동하고, 스크롤 스파이(`motion.js`)가 현재 영역을 `aria-current`로 표시하며 검정 알약 인디케이터(`.nav-ink`)가 스프링으로 따라 움직인다.
- 히어로에 **‘여섯 영역 한눈에’ 지도**(`.ovc-grid`)를 넣어 한 화면에서 전체 구조를 보고 바로 뛰어들 수 있게 했다.
- 기존 개별 URL은 그대로 살아 있고(`/week/2026-w51/`·`/calendar/`·`/movies/`·`/theaters/`·`/cards/`·`/about/`), 각 섹션의 `이 영역만 크게 보기`와 개별 페이지의 헤더 탭(`../#movies` 등)이 서로를 잇는다. `/#movies`처럼 해시로 바로 들어와도 그 영역에서 시작한다.
- 내 캘린더·관람 카드 앱은 페이지를 복제하지 않고 같은 마크업(`calendar_page_widget`, `cards_app_html`)을 통합 뷰에서도 그대로 쓴다 — 일정 저장·덱 담기가 두 곳에서 같은 localStorage를 공유한다.

### 2) 영화 검색엔진 (uid 623)
- 영시미(`work/deploy-a/index.html`)의 구현을 먼저 읽고 같은 방식으로 만들었다: 한글 초성 변환(`CHO` 테이블), `isJamo` 판별, **점수제 정렬**(제목 일치 0 → 제목 시작 1 → 제목 포함 2 → 초성 시작 3 → 초성 포함 4 → 영문명 5 → 감독 6 → 장르·키워드 7), 조합 입력 중에도 목록만 갱신.
- 대상은 **영화 42편**(영화관 아님). 색인은 `#searchData` JSON(제목·영문명·감독·등급·러닝타임·포맷·태그·박스오피스·모티프·키워드·예고편 ID)으로 모든 페이지에 주입.
- 두 곳에서 동작: ① 통합 뷰 히어로·영화 섹션 검색창(`.msearch`) — 입력하는 동안 결과 드롭다운과 **42편 카드 목록을 동시에 거른다**, ② 모든 페이지 헤더 돋보기 — 같은 엔진을 검색 시트로 띄운다(↑↓·Enter·Esc, `Esc` 닫기).
- 결과 한 줄에 **상세 링크 · ▶ 예고편 · ＋ 캘린더** 세 동작을 붙여 “선택하면 상세/예고편/캘린더 담기로 바로” 이어지게 했다(예고편은 `site.js`의 nocookie 모달, 캘린더는 `calendar.js`의 `[data-cal-movie]`를 그대로 사용).
- 검색은 브라우저 안에서만 돌고 아무것도 전송하지 않는다.

### 3) 관람 카드 재디자인 + 확률 비공개 (uid 625)
- **확률 UI 전면 제거**: 카드 페이지의 등급 확률 목록(`#gradeOdds`)·비율 막대(`.odds-bar`)·`C 55%·R 28%·SR 13%·SSR 4%` 문구·뽑기 결과/뒷면/aria-live의 `%` 표기·‘확률 공개’ 칩·JSON-LD·meta 설명을 모두 지웠다. 추첨 가중치는 `assets/app.js`의 `GRADE_WEIGHT`(추첨 계산 전용)로 옮겨 화면·HTML·공유 URL 어디에도 숫자가 나오지 않는다. 자리에 **등급 안내**(C 매트 / R 메탈릭 보더 / SR 프리즘 포일 / SSR 골드·무지개)만 남겼다.
- **영화 42편 각각의 특징으로 다시 그린 카드**: `data/card_motifs.json`에 영화별 `pattern`(장면 23종)·`palette`(3색)·`accent`·`motif`(모티프 이름)·`hook`(한 줄)·`keys`(키워드 2~3)를 정의하고, `assets/app.js`의 `SCENES`가 **SVG로 장면을 그린다** — 어벤져스 멀티버스 포털 / 듄 사막·스파이스 / 짱구 여름밤 등불 / 라라랜드 재즈·네온(스포트라이트+건반) / 임영웅 스타디움 골드(조명빔+응원봉) / 폭설 눈보라(설산+램프) / 아기상어 바닷속 거품 / 치이카와 인어 섬 / 헝거게임·슬픈 열대 불꽃 / 누아르(노인을 위한 나라는 없다·청어·미망교실) / 크리스마스 시즌작(러브 액츄얼리·미션산타·스크루지·아기상어) / 클래식 재개봉(이터널 선샤인·베를린 천사의 시·행잉록 소풍) 등.
- 카드 앞면 구성: 모티프 칩 + 장르 + 관람등급 → 제목/영문명 → **장면 패널**(엠블럼, 12.17 박스오피스·누적 관객·러닝타임, 한 줄 훅, 키워드 칩, 상영 포맷 배지) → 관람일/포맷/극장 → 한 줄 기록 → 감독+뒤집기. 포스터·스틸 이미지는 쓰지 않는다(도형·색만).
- 등급 차별화는 유지: C 매트(홀로그램 레이어 전부 `display:none`) / R 실버 프레임 / SR 프리즘 프레임+포일+스파클 / SSR 골드·무지개 프레임+광선+스파클. 숫자만 없다.
- 영화 고르기 타일과 내 덱 미니카드에도 팔레트·모티프 한 줄을 넣어 목록에서도 영화별 개성이 보이게 했고, 카드 아래에 `다음 영화 카드 →` 버튼을 추가했다.

### 4) 모션 (영시미 톤)
- `assets/motion.js`: 스크롤 등장(`.rv` → `is-in`, IntersectionObserver), 탭 인디케이터 슬라이드, 스크롤 스파이, sticky 헤더 그림자, `--hdr` 실측(앵커 여백). 검색 시트는 페이드+스프링 시트업, 결과 드롭다운은 짧은 팝. 모두 `prefers-reduced-motion`에서 꺼진다.

### 5) 검증 (로컬 Playwright Chromium · 1280×800 / 390×844)
- 통합 뷰: 여섯 섹션 존재·순서, 영화 타일 42·극장 60, 카드 앱 임베드, 탭 이동 후 섹션 상단 도착(데스크톱 75px·모바일 113px), 탭 `aria-current`, `#theaters` 해시 진입, `/cards/`→`../#movies` 이동까지 통과.
- 검색: `ㅇㅂㅈㅅ` → **어벤져스: 둠스데이**(초성), `듄` → 3편(듄3·듄2·듄2 특별판), `라라` → 라라랜드, `애니` → 8편. 검색어가 42편 그리드를 실제로 거르고, 태그(재개봉 13편)·포맷(IMAX) 필터 조합·초기화·0건 안내 동작.
- 카드: `#gradeOdds`/`.odds-bar` 없음, 등급 안내 4개에 `%` 없음, 뽑기 결과 `C · 일반` 형태(숫자 없음), `#cardApp` 안에 `55%·28%·13%·4%` 문자열 0건, 장면 SVG(1,475자) 렌더, 등급 `data-grade` 부여.
- 콘솔 에러·경고 0, pageerror 0, 실패 요청 0, 16개 라우트(데스크톱·모바일) 가로 오버플로 **0px**. 기존 7개 URL 200·내용 정상.
- 통합 뷰에서 캘린더 일정 저장(`볼 영화 1`)과 관람 카드 덱 담기(`내 덱 1장`) 실제 동작 확인.
- 서비스 워커 캐시 키 `ibk-shell-v3 → ibk-shell-v4`.
- 스크린샷: `screenshots/`(라우트별 desktop-/mobile- 16장), `screenshots/hub/`(섹션별 7장×2), `screenshots/cards/`(영화별 카드 9장: 짱구·듄·임영웅·라라랜드·아기상어·폭설·어벤져스 C/SR/SSR·노인을 위한…), `screenshots/search/`(검색 드롭다운·시트 6장), 라이브 `live-*`.

### 6) 2차 요청 — uid 635·636·637·638 (2026-12-18, 같은 날 추가)
- **uid 635 문구·배지 삭제**: 관람 카드 페이지 상단 칩 4개(`로그인 없음`·`결제 없음`·`기록은 이 브라우저에만` 등)를 통째로 지웠고, 카드 뒷면 `기록은 이 브라우저에만 저장`, 통합 뷰 소개 패널의 같은 문구, draw-note의 `무료 · 결제·로그인 없음`, meta/JSON-LD의 `로그인·결제 없음`까지 정리했다. 빌드 산출물 121장 전체에서 네 문구(`로그인 없음`·`결제 없음`·`등급 확률 공개`·`기록은 이 브라우저에만`) **grep 0건** 확인.
- **uid 636 슬래시 제거**: 빵부스러기 구분자(`<span aria-hidden>/</span>`), 카드 시리얼 `NO. 7539 / 2026` → `NO. 7539 · 2026`, 장르 표기 `멜로/로맨스` → `멜로·로맨스`(빌드 시 1회 정규화), 극장 영업 상태 `영업/정상` → `영업·정상`, 특별전 문장의 `영업/정상`·`공식 앱/페이지`도 `·`/`과`로 수정. 11개 주요 라우트에서 화면 텍스트 노드를 전수 스캔한 결과 남은 `/`는 KOBIS 시놉시스 원문의 `24/7`(코다 소개문) 하나뿐 — 인용문이라 임의로 고치지 않았다.
- **uid 637 헤더 자동 숨김**: `motion.js`에 스크롤 방향 누적 로직을 넣어 아래로 26px 넘게 내리면 `.site-header.is-hidden`(`translateY(-104%)`, 0.32s), 위로 8px만 올리거나 `scrollY ≤ 4`면 복귀. 방향이 바뀌면 누적을 초기화하고, 탭·해시 이동 중에는 1.0~1.2초간 숨김을 잠근다. `prefers-reduced-motion`에서는 이동 없이 그림자만.
  - 실측(Playwright, 휠 스크롤): 데스크톱 헤더 top `0 → -63.4px`, 모바일 `0 → -102.8px`로 숨고, 위로 스크롤하면 `0`으로 복귀. 탭 클릭 직후에는 `is-hidden`이 붙지 않음.
- **uid 638 캘린더 안내 삭제**: `/calendar/`의 `이렇게 쓰면 됩니다` 섹션(1·2·3단계 카드 + `일정은 이 기기의 브라우저에만 저장됩니다…` 안내 + 하단 예매 대행 고지)을 통째로 삭제. 하단 고지는 전 페이지 푸터에 그대로 남아 있다.
- **검증**: 위 4건을 포함해 통합 뷰·검색·카드·기존 URL 전 항목 재검증 — **실패 0**, 콘솔 에러·경고 0, pageerror 0, 가로 오버플로 0px(데스크톱 1280×800·모바일 390×844).
- 서비스 워커 캐시 키는 `ibk-shell-v4` 유지(자산 변경은 네트워크 우선 문서 캐시로 즉시 반영).
