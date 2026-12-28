# 인천국제공항 출발 최저가 항공편 · ICN (v4.0)

인천(ICN) 출발 인기 도시의 **왕복 최저가 항공편 스냅샷**을 **클린 에디토리얼 플라이트보드** 무드의 정적 웹사이트로 보여 줍니다.
빌드 도구 없이 `index.html` 하나로 열리고, 그대로 GitHub Pages에 올릴 수 있습니다.

- 조회일: **2026-12-28** (Google Flights, 성인 1인 · 왕복 · 이코노미 · 최저가순)
- 18개 노선 (일본 5 · 동남아·근거리 6 · 유럽 3 · 미주·대양주 4)
- 예시 일정: 출발 **2027-02-16**, 귀국 **2027-02-19 / 02-20 / 02-22** (노선별 실제 조회 일정)

> 가격은 2026-12-28 조회 시점의 스냅샷이며 실시간으로 변동됩니다. 예약 전 상세 시트의 검색 링크에서 최신 가격과 운임 조건을 확인하세요.

---

## v4.0 — 무엇이 달라졌나

1. **헤더를 플랫 화이트 에디토리얼로 교체** — 쨍한 파란 그라데이션 포털 배너를 없앴습니다.
   - 배경 `#FFFFFF`, 아래 1px 헤어라인 `#E8EDF4`, 캔버스는 맑은 아이스 `#F6F8FB` (밝은 화면 유지 — 다크 테마 아님)
   - 작은 대문자 아이브로우 **`ICN DEPARTURES`**(Barlow Condensed · 슬레이트 블루 `#1B5E9E` · `letter-spacing: .18em`)
   - 한글 제목 **`인천 출발 최저가`** (Pretendard 21px · 600 · `-0.035em`)
   - 오른쪽 컴팩트 메타 **`2026-12-28 기준 · 18개 노선`** (숫자는 JetBrains Mono · `tabular-nums`)
   - **삭제**: 파란 그라데이션 · 앰버 라이브 점 · `Incheon International · 18 Routes` 영문 배지 · `HH:MM KST` 시계 박스 · 구름/항로 SVG · **검색 버튼과 검색창 전체**(DOM·리스너·상태 모두 제거, 죽은 코드 없음)
2. **3역할 타이포 분리** (Pickle 미니앱에 기본 내장된 오프라인 폰트만 사용)
   - 디스플레이·아이브로우·공항 코드: `'Barlow Condensed', 'Pretendard', sans-serif` (`--font-display`)
   - 가격·날짜·시간·개수: `'JetBrains Mono', 'Barlow Condensed', monospace` + `font-variant-numeric: tabular-nums` (`--font-mono`)
   - 한글 UI·도시명·항공사명: `'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif` (`--font-ui`)
   - 화면의 모든 숫자는 `.num` 토큰으로 감싸 모노·고정폭 숫자로 표시합니다(예: `2/16~2/20`, `4h 5m`, `₩280,800`, `18개 노선`).
   - 웹(GitHub Pages) 버전은 같은 3서체를 CDN(Pretendard · Barlow Condensed · JetBrains Mono)에서 불러옵니다.
3. **상세 시트를 열기 전에 실제 여행 날짜 표시** — 각 노선 카드 2줄에 `data.js`의 `sampleDates`·`tripDays`를 그대로 줄여 표기합니다.
   - 예: `2/16~2/20 (4박) · 4h 5m · 홍콩 익스프레스항공` · `2/16~2/19 (3박) · 1h 30m · 트리니티항공`
   - 날짜를 새로 만들지 않고 `sampleDates`(`2027-02-16 ~ 2027-02-20`)와 `tripDays`(`4박 5일`)만 `M/D~M/D (N박)` 형태로 줄입니다.
4. **영문 항공사명 한글화** — 표시 단계에서 정규화합니다(`AIRLINE_KO` 맵: `Trinity Airways → 트리니티항공`). `data.js`의 원본 값은 사실 그대로 보존합니다. 18개 노선 + 직항 대안 전체에서 라틴 문자 항공사명 0건.
5. **`땡처리` 칩은 실제로 더 쌀 때만** — 현재 화면에 표시된 가격(수하물 +15kg ON이면 합산가)보다 뜨자고 가격이 **낮을 때만** 목록 카드 3줄에 로즈 칩이 나타납니다.
   - 예: 타이베이 표시가 `₩307,764` vs 뜨자고 `₩424,000` → **목록에서 숨김**(상세 시트의 비교 박스에는 그대로 유지)
   - 다낭 `₩279,000 < ₩403,216` → 표시. 수하물 토글 ON에서 오사카·오키나와·타이베이도 `₩345,200/₩349,000/₩424,000`이 합산가보다 낮아져 표시됩니다.
6. **뜨자고가 스스로 표시한 할인율만 함께 표기** — `tteujago.note`에 들어 있는 `평소보다 최대 29%↓` 같은 문구에서 퍼센트만 정규화해 `최대 29%↓`로 보여 줍니다.
   - 목록 칩 옆, 상세 비교 박스 헤더, 그리고 `할인율은 뜨자고가 자체 표시한 평소 대비 기준이며 구글 플라이트 최저가 대비 수치가 아닙니다`라는 한 줄 안내에 함께 표시합니다.
   - **Google Flights 최저가에 대한 할인율(%)은 만들지 않습니다.** (하루치 실측만으로는 계산할 수 없음 — 아래 ‘일별 기록’ 참고)

### 유지한 것

- 권역별 파스텔 공항 코드 배지(`HKG` · `FUK` · `TPE` …), 헤어라인 화이트 슬림 카드, 5등분 2줄 권역 탭(`전체 · 일본 · 동남아 · 유럽 · 미주·대양`), `전체 · 직항 · 경유` 필터, `수하물 +15kg` 토글, `최저가순 / 비행시간순` 정렬, 현재 목록 최저가 카드 강조, 상세 바텀 시트
- `data.js`의 2026-12-28 Google Flights 실측 18개 노선 가격·항공사·시간·직항 대안·검색 링크, 뜨자고 땡처리 값 — **한 글자도 바꾸지 않았습니다.**
- `scripts/update_tteujago.py` · `.github/workflows/update-flights.yml` · 미니앱의 `#staticRouteActions` 정적 링크 18×3 = **54개**(Pickle 미니앱에서 외부 예약 링크가 그대로 열리도록 유지, 군더더기 뜨자고/에어모아 하단 버튼 없음)

---

## 파일 구조

```
icn-flights-site/
├── index.html   화면 뼈대 (플랫 화이트 헤더 · 5등분 권역 탭 · 한 줄 컨트롤 · 노선 카드 · 상세 바텀시트)
├── styles.css   클린 에디토리얼 스타일 (모바일 390px 우선 / 넓은 화면 대응)
├── data.js      노선 데이터 — window.ICN_FLIGHTS_DATA (meta · regions · regionGroups · routes 18개 + tteujago)
├── app.js       권역 탭 · 보기/정렬 · 수하물 +15kg 토글 · 날짜/항공사 표기 · 땡처리 칩 · 상세 시트
├── data/
│   └── history.json   매일 08:30 KST에 쌓이는 가격 기록 (아래 ‘일별 기록’ 참고)
├── scripts/
│   └── update_tteujago.py   뜨자고 땡처리 파서 + 하루 기록 누적 + 중앙값 리포트
├── .github/
│   └── workflows/
│       └── update-flights.yml   매일 08:30 KST 자동 갱신 + 기록 누적 (수동 실행 가능)
└── README.md    이 문서
```

모든 파일이 상대 경로로 연결되어 있어 `index.html`을 더블클릭(`file://`)으로 열어도, GitHub Pages에 올려도 동일하게 동작합니다.
(웹폰트만 CDN에서 불러오며, 오프라인에서는 시스템 폰트로 자연스럽게 대체됩니다.)

---

## 화면 구성

1. **헤더 (플랫 화이트 · 헤어라인)** — `ICN DEPARTURES` / `인천 출발 최저가` / `2026-12-28 기준 · 18개 노선`. 검색·시계·영문 배지 없음.
2. **권역 최저가 요약 탭 (5등분 · 2줄)** — `전체 28.1만~` · `일본 30.1만~` · `동남아 28.1만~` · `유럽 80.0만~` · `미주·대양 74.0만~`. 선택된 탭은 잉크색 글자 + 2px 밑줄. 현재 보기 방식에 맞춰 `data.js`에서 자동 계산합니다.
3. **한 줄 컨트롤 + 메타 줄** — 왼쪽 보기 세그먼트 `전체 / 직항 / 경유`, 오른쪽 `수하물 +15kg` 토글(기본 OFF). 그 아래 왼쪽 결과 요약, 오른쪽 정렬 칩 `최저가순 / 비행시간순`.
   - **수하물 +15kg ON**: FSC·진에어 `+0원`, 일본 LCC `+80,000원`, 동남아 LCC `+120,000원`, 혼합·장거리 LCC는 자동 합산 없이 `수하물 별도 확인`. 화면 계산값이며 `data.js` 원가는 그대로입니다.
   - 피치항공은 국적 LCC 15kg 기준과 다른 **20kg 단위 판매**라 별도 메모를 표시합니다.
4. **노선 카드 (헤어라인 화이트 슬림 카드)** — 노선당 2줄(뜨자고가 더 쌀 때만 3줄).
   - 1줄: **파스텔 공항 코드 배지**(42×30 · Barlow Condensed 14px · 일본 `#FDF0F3/#F3D7DE/#A85A70`, 동남아 `#EDF8F5/#CDE9E1/#2F6B60`, 유럽 `#F2F0FA/#DCD6F0/#584A93`, 미주·대양주 `#EFF5FB/#D3E2F0/#14548C`) + 도시명(Pretendard 14px · 600) + 통일 마이크로 필(`직항`·`경유`·`직항 대안`, 높이 20px · 4px 색 도트) + 오른쪽 **가격**(JetBrains Mono 14.5px · 600 · `tabular-nums`)
   - 2줄: **`2/16~2/20 (4박) · 4h 5m · 홍콩 익스프레스항공`** — 실제 예시 일정 날짜 범위 · 비행시간 · 한글 항공사명
   - 3줄(해당 시): **`땡처리 ₩279,000`** 로즈 칩 + **`최대 23%↓`** (뜨자고가 실제로 더 쌀 때만)
   - 현재 목록 최저가 카드: 은은한 스카이 보더 + 가격 옆 작은 `최저` 표식
5. **최하단 범례 & 푸터** — `직항 · 경유 · 직항 대안(직항만 보기 시) | Google Flights 2026-12-28 실측 · 예매 전 수하물 포함 총액 재확인` + 스냅샷 안내.
6. **노선 상세 바텀 시트** — 행을 탭하면 열립니다.
   - 최저가 vs 직항 대안 2열 비교 카드(없으면 1개), 항공편 상세(예시 일정·항공사·경유·비행시간·수하물·판단 포인트·직항 옵션·조회 기준일), 결제 전 체크리스트
   - **뜨자고 땡처리 비교 박스** — `뜨자고 땡처리 비교` + `최대 N%↓`(뜨자고 자체 표시값) | `₩___~` · 구글 최저가(또는 수하물 합산가)와의 차액 · `뜨자고 2026-12-28 기준` · 할인율 기준 안내 · `통상 15kg 위탁 수하물 포함 여부 확인 권장(여행사 공동구매)`
   - 구글 플라이트로 검색 / 스카이스캐너로 검색 / 네이버 항공권 (+웹 버전은 뜨자고 · 에어모아)

### 정직함 원칙

- 화면에 표시하는 수치는 **`data.js`의 2026-12-28 Google Flights 실측값 18개 노선**과 **뜨자고가 표시한 값**, 그리고 `data.js`의 실제 예시 일정뿐입니다.
- **구글 플라이트 대비 할인율(%)·평균가·조회 건수·실시간 갱신 시각은 만들지 않습니다.** 하루치 실측만으로 ‘평소 대비’를 계산하면 거짓말이 되기 때문입니다.
- 표시하는 할인율은 **뜨자고가 자기 페이지에 적어 둔 값**(`평소보다 최대 29%↓` → `최대 29%↓`)뿐이며, 화면에도 그 출처를 함께 적습니다.
- 수하물은 확인된 정보만 표시하고, `+15kg` 금액은 토글 ON일 때만 붙는 참고치입니다.

---

## 로컬에서 미리 보기

- **가장 쉬운 방법**: `index.html` 파일을 브라우저로 열기
- 또는:

```bash
cd icn-flights-site
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

---

## 가격을 새로 조회해 갱신하기

`data.js`의 `routes` 배열에서 노선별로 아래 값만 바꾸면 됩니다.

| 필드 | 설명 |
| --- | --- |
| `region` | `regionGroups`의 `region` 중 하나: `일본` · `동남아·근거리` · `유럽` · `미주·대양주` |
| `city`, `cityEn` | 도시 한글명 · 영문명(상세 시트 표기) |
| `priceKrw` | 조회한 왕복 최저가(원, 정수). 확인하지 못한 노선은 `null` + `priceLabel` |
| `airline`, `stops`, `duration` | 최저가 항공편의 항공사 · 경유 횟수(0=직항) · 총 비행시간(가는 편 기준) |
| `sampleDates`, `tripDays` | 가격을 확인한 예시 일정 (`"2027-02-16 ~ 2027-02-20"`, `"4박 5일"`) — 카드 2줄의 `2/16~2/20 (4박)`이 이 값에서 계산됩니다 |
| `checkedAt` | 조회일. `meta.checkedAt`을 바꾸면 헤더 메타·범례·푸터 날짜도 함께 바뀝니다 |
| `airlineType` | `"LCC"` · `"FSC"` · `"mix"`(하이브리드·인터라인) · `null` |
| `baggage`, `baggageTip` | 수하물 요약 한 줄과 실전 팁 |
| `decisionNote` | 상세 시트의 “판단 포인트” |
| `note` | 짧은 참고 사실 (없으면 `""`) |
| `direct` | 최저가가 경유일 때만: `{ priceKrw, airline, duration, airlineType, baggage, note }` |
| `googleFlightsUrl`, `skyscannerUrl`, `naverFlightUrl` | 검색 버튼 링크 (미니앱은 `index.html`의 `#staticRouteActions` 정적 링크도 함께 갱신해야 합니다) |
| `tteujago` | (선택) 뜨자고 인천 출발 직항 땡처리 교차 확인값 `{ priceKrw, note, url, checkedAt }`. `note`에 `평소보다 최대 N%↓`가 들어 있으면 카드·상세에 `최대 N%↓`로 표시됩니다 |

> 영문 항공사명이 들어와도 화면에는 한글로 표시됩니다(`app.js`의 `AIRLINE_KO`). 새 항공사를 추가하면 그 맵에 한글명을 함께 넣어 주세요.

---

## GitHub에 올리고 GitHub Pages 켜기

1. GitHub에서 **+ → New repository** → 이름 지정(예: `icn-flights`) → **Public** → **Create repository**
2. **Add file → Upload files**로 `index.html`, `styles.css`, `data.js`, `app.js`, `README.md`와 폴더 `scripts/`(`update_tteujago.py`), `data/`(`history.json`), `.github/`(`workflows/update-flights.yml`)를 올리고 **Commit changes**
   - 자동 갱신을 쓰지 않는다면 웹 파일 다섯 개만 올려도 그대로 동작합니다.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**
4. 1~2분 뒤 `https://<아이디>.github.io/<저장소>/` 로 접속 → 휴대폰에서 **홈 화면에 추가**

---

## 매일 08:30 KST 자동 갱신 (GitHub Actions)

`.github/workflows/update-flights.yml` 워크플로가 **매일 오전 8시 30분(KST)** 에 한 번 돌아서

1. 뜨자고(`https://tteujago.co.kr/ttang.php`)의 **인천 ICN 출발 직항 땡처리**만 `data.js`의 각 노선 `tteujago` 필드와 `meta.tteujagoCheckedAt`에 반영하고,
2. 그날 화면에 보이는 값(Google Flights 스냅샷 가격 + 뜨자고 땡처리)을 `data/history.json`에 **하루 1줄**로 남깁니다.

**한 줄 설정** — 저장소 **Settings → Actions → General → Workflow permissions**에서 **Read and write permissions** → **Save**.

- **수동 실행**: **Actions → Update Tteujago flight deals → Run workflow**
- **안전장치**: 네트워크 오류, 페이지 구조 변경으로 인한 파싱 0건, 우리 18개 노선과 매칭 0건이면 `data.js`를 **절대 덮어쓰지 않고** 종료합니다. Google Flights 가격·항공사·수하물 등 다른 필드는 건드리지 않습니다. `history.json`은 `data.js`를 쓴 뒤에만 남기며, 기록 실패는 경고로만 끝납니다.
- **로컬 미리보기** (표준 라이브러리만 사용):

```bash
cd icn-flights-site
python3 scripts/update_tteujago.py --dry-run        # data.js에 쓰지 않고 바뀔 내용만 출력
python3 scripts/update_tteujago.py                  # 실제 갱신 (Actions와 동일)
python3 scripts/update_tteujago.py --dry-run --input ttang_sample.html   # 받아 둔 HTML로 파싱만 시험
python3 scripts/update_tteujago.py --dry-run --history data/history.json # 오늘 1줄 누적 미리보기
python3 scripts/update_tteujago.py --history-report data/history.json    # 쌓인 기록 요약
```

### 일별 기록 (`data/history.json`) — 정직한 할인율 계획

지금 파일에는 **2026-12-28 하루치**만 들어 있습니다(`version`, `updatedAt`, `routeCount`, `days{날짜: {"ICN-HKG": {"googleKrw": 280800}}}` 형태). 뜨자고 값이 있는 노선은 `tteujagoKrw`도 함께 남습니다.

- **왜 필요한가**: “후쿠오카 30만 / 파리 80만”은 금액만으로는 싼지 알 수 없습니다. **그 노선의 평소 가격**이 있어야 `-12%↓` 같은 진짜 할인 폭이 보입니다.
- **어떻게 쌓이나**: 위 워크플로가 매일 08:30 KST에 그날 값을 한 줄씩 덧붙입니다(같은 날짜는 덮어씀, 최근 90일 보관). 사람이 손으로 채우지 않습니다.
- **언제 계산되나**: **7일 이상** 쌓인 뒤부터 `--history-report`가 노선별 **중앙값 대비 오늘 차이(%)** 를 계산해 로그로 보여 줍니다. 중앙값은 그 노선의 그동안 `googleKrw` 값들의 가운데 값이고, 7일 미만이면 **아무것도 계산하지 않습니다**(추정 금지).
- **화면 반영은 그다음 단계**: 실제로 7~30일이 쌓여 값이 검증되면, 같은 계산을 페이지에도 넣어 카드에 `평소 대비 -12%` 식으로 표시할 계획입니다. 그때까지 페이지에는 **할인율을 표시하지 않습니다.**
- Google Flights 가격은 `data.js`를 실제로 다시 조회해 갱신할 때만 바뀌므로, 기록의 `googleKrw`가 매일 같다면 그 기간 가격을 새로 조회하지 않았다는 뜻입니다. (뜨자고 값은 매일 자동 갱신됩니다.)

---

## 참고

- 이 사이트는 가격 비교·예약 서비스가 아니라 **2026-12-28 조회 시점의 스냅샷**입니다. 실제 결제는 검색 링크를 통해 항공사 · 예약처에서 진행합니다.
- 표시 가격은 세금·수수료가 포함된 1인 왕복 이코노미 최저가이며, 위탁 수하물·좌석 지정·환불 규정은 운임 등급마다 다릅니다.
- 같은 디자인의 **미니앱 버전**은 `/workspace/icn-flights-mini-app/`에 있으며, 외부 CDN 없이(Pickle 앱 내장 오프라인 폰트) 동일하게 동작합니다. (미니앱에는 `scripts/`·`data/`·`.github/`가 포함되지 않고, 예약 링크는 `#staticRouteActions` 정적 링크를 사용합니다.)
- 뜨자고 땡처리는 여행사 공동구매 상품이 많아 **통상 15kg 위탁 수하물 포함 여부를 꼭 확인**해야 하며, 임박 출발일 기준이라 구글 플라이트 최저가(예시 일정 기준)와 날짜가 다릅니다. `tteujago.checkedAt`(및 `meta.tteujagoCheckedAt`)에 교차 확인한 날짜를 표시합니다.
- 디자인은 인천국제공항 안내판의 **정보 위계와 가독성 원리**만 참고했으며 공식 로고·CI·사이트를 복제하지 않았습니다.
