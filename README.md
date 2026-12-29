# 인천 출발 최저가 항공편 — 전 권역 · 월별 조회

인천(ICN) 출발 **전 권역 직항 왕복 특가**를 **출발월별**로 보고, **뜨자고 땡처리**와 함께 비교하는 480px 모노크롬 보드입니다.
화면의 가격은 전부 매일 자동 갱신되는 **`airmoa.kr` + `뜨자고`** 데이터만 씁니다(고정 스냅샷 없음).
빌드 도구 없이 `index.html` 하나로 열리고, 그대로 GitHub Pages에 올라갑니다 (`https://icn-flightboard.github.io/`).

## 데이터 출처

| 데이터 | 내용 | 갱신 |
| --- | --- | --- |
| `airmoa.kr` (`data/ai/index.json`, 92개 월 파일) | 인천 출발 **직항 왕복 특가** — 2026-12-29 13:11 기준 ICN 9,868행 · 68개 도시 · 13개월(2026-12~2027-12) | 매일 08:57 KST (GitHub Actions, `57 23 * * *`) |
| `뜨자고` (`tteujago.co.kr/ttang.php`) | 인천 출발 직항 땡처리 15개 노선 — `data.js`의 `tteujago.deals`(공항 코드별) 중 airmoa 도시와 코드가 맞는 11개를 목록·상세에 표시 | 매일 08:57 KST |

- airmoa 데이터는 **인천 출발(`departure_airport == "ICN"`) · 왕복 · 성인 1인 · 세금 포함 · 직항**만 필터합니다. 출발일이 지났거나 날짜·가격이 이상한 행은 버립니다.
- 도시 묶음: 같은 도시의 여러 공항(오사카 KIX·UKB·OSA, 도쿄 NRT·HND·TYO, 뉴욕 EWR·NYC 등)은 한 도시로 묶고, 그 달 가장 싼 운임의 공항 코드를 씁니다. airmoa 표기가 갈린 `선양`(1건)은 `심양`으로 통일했고, region이 빈 3건(아시가바트)은 서아시아로 분류했습니다.
- airmoa에 없는 도시는 목록에 넣지 않습니다. `뜨자고` 땡처리 중 airmoa 도시와 공항 코드가 맞지 않는 클락(CRK)·비엔티엔(VTE)·오키나와(OKA)·치앙마이(CNX)도 `tteujago.deals`에만 저장하고 목록에는 표시하지 않습니다.
- 뜨자고 땡처리가 airmoa 최저가보다 싸면 `더 쌈 · 뜨자고`, 비싸면 `뜨자고 땡처리`로 있는 그대로 적습니다.

## 파일 구조

```
icn-flights-site/
├── index.html                 화면 뼈대 (헤더 · 월 칩 · 권역 칩 · 핵심 필터 · 정렬 · 상세 시트)
├── styles.css                 모노크롬 미니멀 CSS (0 !important)
├── data.js                    window.ICN_FLIGHTS_DATA — meta · tteujago · airmoa(68개 도시)
├── app.js                     월·권역·필터·정렬 렌더링 · 상세 시트 · 동적 예약 링크 · ↻ 갱신 요청
├── data/
│   ├── history.json           매일 08:57 KST에 쌓이는 airmoa 도시별 최저가 + 뜨자고 땡처리 기록 (90일 유지)
│   └── airmoa-cache/          로컬 테스트용 캐시 (저장소에 커밋하지 않음)
├── scripts/
│   ├── fetch_airmoa.py        airmoa 월 파일 수집 · 필터 · (도시, 월)별 최저가 + top 3 집계
│   └── update_tteujago.py     뜨자고 + airmoa 갱신 → data.js / history.json (워크플로가 실행)
└── .github/workflows/update-flights.yml   매일 08:57 KST 자동 갱신 (수동 실행 가능)
```

## 화면

1. **헤더** — `✈️ 인천 출발 최저가 68개` · `12/29 13:11 기준`(airmoa 갱신 시각) · `↻` 갱신 요청(비공개 Google 시트 `site: "flights"`).
2. **출발월 칩** — `전체 · 26.12월 · 27.1월 … 27.12월` (가로 스크롤, 파란 알약이 선택됨).
3. **권역 칩** — `전체 · 일본 · 동남아 · 중국 · 미주 · 유럽 · 오세아니아 · 서아시아 · 남태평양 · 중동` + 현재 조건의 도시 수. 데이터가 없는 달·권역은 `0`으로 흐리게 표시됩니다.
4. **핵심 필터** — `전체 · 🔥 땡처리 있음 · 직항만 · 15kg 포함 (추정)`.
5. **정렬** — `최저가순 · 할인율순 · 출발일순`. 오른쪽에 출처 표시(`airmoa.kr · 뜨자고`).
6. **목록 행** — 국기 · 공항 코드 · 도시 / `2/12~2/17 (5박) · 항공사` / `직항` 또는 `N회 경유` / 가격 + `평소보다 36%↓`(airmoa 제공값) 또는 `27.2월 최저`. 뜨자고 땡처리가 있으면 아래에 앰버 줄(`더 쌈 · 뜨자고` 또는 `뜨자고 땡처리` + 출발일·할인율·가격).
7. **상세 바텀시트**
   - 선택한 달(또는 전체 기간) 최저가 · 일정 · 항공사·운항 · 최저가 출처 · 30일 평균가 · 평소 대비 · 필요 연차 · 수하물(확인 여부만)
   - 그 달 다른 최저 날짜 top 3 (서로 다른 출발일)
   - **월별 최저가 그리드** — 탭하면 그 달로 바로 이동 (13개월 미만이면 수집 개월 수를 그대로 안내)
   - 뜨자고 땡처리 비교(더 싼지 비싼지, 차액, `뜨자고에서 보기` 링크)
   - **예약 링크 3개**: 구글 플라이트 · 스카이스캐너 · 네이버 항공권 — 선택한 최저가의 공항·출발일·귀국일로 조립
8. **빈 달·적은 달 안내** — 유럽(4개월)·중동(5개월)·남태평양(5개월)처럼 수집 개월이 적으면 목록 위에 정확한 수집 달을 적어 둡니다.

## 정직함 원칙

- 화면의 가격·할인율·평균가는 **airmoa.kr 또는 뜨자고가 준 값**입니다. 계산·추정한 가격은 넣지 않습니다.
- `15kg 포함` 칩은 항공사 기본 운임 기준 **추정**입니다 (진에어 15kg 기본 포함 확인, FSC 일반 운임 포함 경향). 특가·라이트 운임은 별도일 수 있어 상세 시트와 푸터에 그대로 적습니다. 확인되지 않은 항공사는 "포함 여부 미확인"으로 둡니다.
- airmoa가 주는 `필요 연차`·`주말/공휴일 포함`·`평소 대비 %`는 airmoa 값 그대로이며, 30일 평균가가 없는 운임은 표시하지 않습니다.
- 땡처리가 지금 최저가보다 비싸면 "비싸요"라고 그대로 적고, 출발일·운임 조건이 다르다는 점을 함께 적습니다.
- 가격은 실시간 조회가 아니라 **매일 08:57 KST에 자동 갱신된 값**이며, 화면 아래 푸터에 마지막 갱신 시각을 적습니다.

## 자동 갱신

`.github/workflows/update-flights.yml`이 매일 08:57 KST(`57 23 * * *`)에 아래를 실행합니다 (워크플로 파일은 변경하지 않았습니다).

```
python3 scripts/update_tteujago.py --history data/history.json
python3 scripts/update_tteujago.py --history-report data/history.json
git add data.js data/history.json && git commit && git push
```

- `update_tteujago.py`가 뜨자고와 airmoa를 **각각 독립적으로** 수집합니다. 한쪽이 실패하면 그 소스의 기존 값은 그대로 두고 다른 쪽만 갱신합니다. 둘 다 실패하면 data.js를 덮어쓰지 않습니다.
- airmoa 월 파일은 6개씩 병렬로 받고(파일당 3회 재시도), **파일 하나라도 못 받거나 유효 ICN 행이 500건 미만이면** `airmoa`를 건드리지 않습니다.
- `data.js`는 `meta`만 보기 좋게 들여쓰고 `airmoa`·`tteujago`는 한 줄로 압축합니다 (약 153KB · gzip 18.6KB).
- `history.json`은 그날 airmoa 도시별 최저가(`airmoaKrw`)와 뜨자고 땡처리(`tteujagoKrw`)를 하루 1줄로 남깁니다. 7일 이상 쌓이면 도시별 중앙값·오늘 차이를 계산할 수 있습니다.

### 로컬 테스트

```
python3 scripts/update_tteujago.py --dry-run --input data/airmoa-cache/ttang.html --airmoa-cache data/airmoa-cache
python3 scripts/update_tteujago.py --dry-run --skip-tteujago --airmoa-cache data/airmoa-cache
python3 scripts/update_tteujago.py --history-report data/history.json
```
