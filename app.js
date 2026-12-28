/* 인천국제공항 출발 최저가 항공편 v5.0 — 밝은 공항 출발 시간표 테이블
 * 데스크톱(>=768px): 정확히 8열 출발 시간표 — 국기 · 공항 · 도시 · 운항 · 일정 · 비행 · 항공사 · 가격
 * 모바일(<768px): 국기+공항코드+도시+운항 pill / 가격 | 일정 · 비행 · 항공사 2줄 공항 행
 * 최저가(현재 모드·수하물 기준 동적 계산) 행은 연한 블루(#EAF3FF) + 왼쪽 3px 액센트 + '최저' pill
 * 메인 테이블은 Google Flights 가격만 깔끔하게(땡처리 pill 없음) — 뜨자고 땡처리는 아래 별도 로즈 보드
 * 수하물 3단계 세그먼트: 없음(+0원) / 15kg 편도(왕복 참고치의 절반) / 15kg 왕복(LCC 사전구매 참고치)
 * 피치항공 20kg 기준 상이 · FSC·진에어 +0원 · 장거리 LCC·혼합 운임은 수하물 별도 확인
 * 뜨자고 땡처리 보드: data.js의 실제 6개 노선, 출발일·뜨자고 자체 할인율·구글 대비 차액을 있는 그대로 표시
 * 표시하는 가격·항공사·시간·날짜는 모두 data.js의 2026-12-28 Google Flights 실측값만 사용합니다.
 */
(function () {
  'use strict';

  var data = window.ICN_FLIGHTS_DATA || {};
  var meta = data.meta || {};
  var routes = Array.isArray(data.routes) ? data.routes : [];
  var GROUPS = Array.isArray(data.regionGroups) && data.regionGroups.length
    ? data.regionGroups
    : [
        { code: 'JPN', region: '일본', en: 'JAPAN' },
        { code: 'SEA', region: '동남아·근거리', en: 'SOUTHEAST ASIA' },
        { code: 'EUR', region: '유럽', en: 'EUROPE' },
        { code: 'AME/OCE', region: '미주·대양주', en: 'AMERICAS · OCEANIA' }
      ];

  var ALL = '전체';
  var MODE_LABEL = { all: '전체', direct: '직항', transfers: '경유' };
  var REGION_SHORT = {
    '일본': '일본',
    '동남아·근거리': '동남아',
    '유럽': '유럽',
    '미주·대양주': '미주·대양'
  };
  var TYPE_INFO = {
    LCC: { tag: 'LCC', cls: 'tag-lcc', name: '저비용 항공사(LCC)' },
    FSC: { tag: 'FSC', cls: 'tag-fsc', name: '대형 항공사(FSC)' },
    mix: { tag: '운임별', cls: 'tag-mix', name: '하이브리드·인터라인 운임' }
  };

  /* 영문 항공사명 → 한글 표기 (data.js에 영문 이름이 들어와도 화면에는 한글로만 표시) */
  var AIRLINE_KO = {
    'Trinity Airways': '트리니티항공'
  };

  /* 18개 노선 목적지 국가/지역 국기 이모지 — 실제 국가와 정확히 일치 */
  var COUNTRY_FLAG = {
    '일본': '🇯🇵',
    '대만': '🇹🇼',
    '홍콩': '🇭🇰',
    '태국': '🇹🇭',
    '베트남': '🇻🇳',
    '싱가포르': '🇸🇬',
    '인도네시아': '🇮🇩',
    '프랑스': '🇫🇷',
    '영국': '🇬🇧',
    '이탈리아': '🇮🇹',
    '미국': '🇺🇸',
    '호주': '🇦🇺'
  };
  var AIRPORT_SHORT = {
    tyo: '나리타',
    hkg: '첵랍콕',
    nyc: 'JFK'
  };
  var BAGGAGE_MODES = { none: '없음', oneway: '15kg 편도', roundtrip: '15kg 왕복' };
  var BAGGAGE_STORAGE_KEY = 'icnFlights.baggageMode';
  var BAGGAGE_OLD_KEY = 'icnFlights.baggage';

  /* 수하물 15kg 참고치 — 왕복(roundTripAddKrw)과 편도(왕복의 절반)
     LCC 일본 +8만/왕복 · +4만/편도, 동남아 +12만/왕복 · +6만/편도, 진에어·FSC +0원 */
  var BAGGAGE_JPN_RT_KRW = 80000;
  var BAGGAGE_SEA_RT_KRW = 120000;
  var BAGGAGE_JPN_OW_KRW = BAGGAGE_JPN_RT_KRW / 2;
  var BAGGAGE_SEA_OW_KRW = BAGGAGE_SEA_RT_KRW / 2;
  var BAGGAGE_LEGEND_BY_MODE = {
    none: '',
    oneway: ' · 수하물 15kg 편도 참고치: 왕복 참고치의 절반(일본 +4만·동남아 +6만, 진에어·FSC +0원) · 피치항공은 20kg 기준 상이(별도 확인 권장) · 귀국편 통화·운임별 상이',
    roundtrip: ' · 수하물 15kg 왕복 참고치: LCC 왕복 사전구매(일본 +8만·동남아 +12만, 진에어·FSC +0원) · 피치항공은 20kg 기준 상이(별도 확인 권장) · 귀국편 통화·운임별 상이'
  };
  /* 피치항공(Peach): 국적 LCC 15kg 기준과 달라 20kg 단위 판매 — 참고치에 별도 확인 메모 */
  var PEACH_NAME = '피치항공';
  var PEACH_MEMO = '피치항공은 20kg 기준 상이(별도 확인 권장)';
  var PEACH_MEMO_LONG = '피치항공은 국적 LCC 15kg 기준과 달라 20kg 단위 사전구매 · 별도 확인 권장';
  var TT_GUIDE = '통상 15kg 위탁 수하물 포함 여부 확인 권장(여행사 공동구매)';

  var checkedDate = meta.checkedAt || '2026-12-28';
  var state = { mode: 'all', region: ALL, sort: 'price', baggage: 'none' };
  var lastFocus = null;
  var closeTimer = null;

  /* ---------- elements ---------- */
  var statusText = document.getElementById('statusText');
  var legendDate = document.getElementById('legendDate');
  var footerDate = document.getElementById('footerDate');
  var regionTabs = document.getElementById('regionTabs');
  var modeBar = document.getElementById('modeBar');
  var modeButtons = modeBar ? Array.prototype.slice.call(modeBar.querySelectorAll('.seg-btn')) : [];
  var sortChips = document.getElementById('sortChips');
  var baggageBar = document.getElementById('baggageBar');
  var bagButtons = baggageBar ? Array.prototype.slice.call(baggageBar.querySelectorAll('.bag-seg')) : [];
  var baggageLegend = document.getElementById('baggageLegend');
  var resultCount = document.getElementById('resultCount');
  var listCard = document.getElementById('listCard');
  var flightList = document.getElementById('flightList');
  var emptyState = document.getElementById('emptyState');
  var resetFilters = document.getElementById('resetFilters');
  var tteujagoBoard = document.getElementById('tteujagoBoard');
  var tteujagoCount = document.getElementById('tteujagoCount');
  var tteujagoList = document.getElementById('tteujagoList');
  var modal = document.getElementById('detailModal');
  var modalBackdrop = document.getElementById('modalBackdrop');
  var modalSheet = modal ? modal.querySelector('.modal-sheet') : null;
  var detailClose = document.getElementById('detailClose');
  var detailBody = document.getElementById('detailBody');

  /* ---------- small helpers ---------- */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function hasPrice(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function num(v) {
    return hasPrice(v) ? v : 1e15;
  }

  function fmt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatKrw(n) {
    return '₩' + fmt(n);
  }

  /* 301497 -> "30.1만" */
  function manText(n) {
    return (n / 10000).toFixed(1) + '만';
  }

  /* 숫자(가격·날짜·시간·개수)만 Pretendard tabular-nums로 고정폭 정렬하기 위한 토큰 래핑 */
  var NUM_TOKEN_RE = /(₩?\d[\d,]*(?:[.:~\-\/]\d[\d,]*)*)/g;

  function appendRich(parent, text) {
    var s = String(text === undefined || text === null ? '' : text);
    var last = 0;
    var m;
    NUM_TOKEN_RE.lastIndex = 0;
    while ((m = NUM_TOKEN_RE.exec(s)) !== null) {
      if (m[0] === '') { NUM_TOKEN_RE.lastIndex += 1; continue; }
      if (m.index > last) parent.appendChild(document.createTextNode(s.slice(last, m.index)));
      parent.appendChild(el('span', 'num', m[0]));
      last = m.index + m[0].length;
    }
    if (last < s.length) parent.appendChild(document.createTextNode(s.slice(last)));
    return parent;
  }

  function richEl(tag, className, text) {
    var node = el(tag, className);
    return appendRich(node, text);
  }

  function setRichText(node, text) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
    node.textContent = '';
    appendRich(node, text);
  }

  function airlineName(name) {
    var s = String(name || '');
    var key = s.trim();
    if (Object.prototype.hasOwnProperty.call(AIRLINE_KO, key)) return AIRLINE_KO[key];
    return s;
  }

  function flagFor(r) {
    if (r && r.country && COUNTRY_FLAG[r.country]) return COUNTRY_FLAG[r.country];
    return '🌐';
  }

  /* 공항 코드 옆에 깔끔하게 들어가는 짧은 공항명 (긴 복수 공항명은 첫 이름만) */
  function shortAirportName(r) {
    if (!r) return '';
    if (Object.prototype.hasOwnProperty.call(AIRPORT_SHORT, r.id)) return AIRPORT_SHORT[r.id];
    var s = String(r.airportName || '').trim();
    if (!s || s === r.city || s === r.airport) return '';
    return s.split(/[·(]/)[0].trim();
  }

  /* 뜨자고 note("1/1 출발~ · 직항 · 평소보다 최대 23%↓")에서 출발일 안내만 추출 */
  function ttDepartNote(tteujago) {
    var note = tteujago && typeof tteujago.note === 'string' ? tteujago.note : '';
    return note.split('·')[0].trim();
  }

  /* 뜨자고가 스스로 표시한 할인율만 추출한다 (예: "평소보다 최대 29%↓" → "최대 29%↓").
     구글 플라이트 최저가에 대한 할인율은 절대 지어내지 않는다. */
  function ttDiscountText(tteujago) {
    var note = tteujago && typeof tteujago.note === 'string' ? tteujago.note : '';
    var m = /(\d{1,2})\s*%/.exec(note);
    if (!m) return '';
    var pct = parseInt(m[1], 10);
    if (!isFinite(pct)) return '';
    var hasMax = /최대\s*\d{1,2}\s*%/.test(note);
    return (hasMax ? '최대 ' : '') + pct + '%↓';
  }

  function stopsText(stops) {
    if (stops === 0) return '직항';
    if (stops === 1) return '1회 경유';
    if (typeof stops === 'number') return stops + '회 경유';
    return '경유 정보 확인';
  }

  function typeName(type) {
    return TYPE_INFO[type] ? TYPE_INFO[type].name : '항공사 유형 확인';
  }

  function typeTagFor(type) {
    if (!TYPE_INFO[type]) return null;
    return { label: TYPE_INFO[type].tag, cls: TYPE_INFO[type].cls };
  }

  function parseMinutes(duration) {
    var s = String(duration || '');
    var h = /(\d+)\s*시간/.exec(s);
    var m = /(\d+)\s*분/.exec(s);
    if (!h && !m) return 1e9;
    return (h ? parseInt(h[1], 10) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
  }

  /* "4시간 5분" -> "4h 5m" / "7시간" -> "7h" (목록 서브라인용 짧은 표기) */
  function shortDuration(duration) {
    var s = String(duration || '');
    var h = /(\d+)\s*시간/.exec(s);
    var m = /(\d+)\s*분/.exec(s);
    if (!h && !m) return s;
    var out = '';
    if (h) out += h[1] + 'h';
    if (m) out += (out ? ' ' : '') + m[1] + 'm';
    return out;
  }

  function sampleDatesText(sampleDates) {
    return String(sampleDates || '').split('~').map(function (part) {
      return part.trim().replace(/-/g, '.');
    }).join(' ~ ');
  }

  function nightsText(tripDays) {
    var m = /(\d+)\s*박/.exec(String(tripDays || ''));
    return m ? m[1] + '박' : String(tripDays || '');
  }

  /* sampleDates("2027-02-16 ~ 2027-02-20") + tripDays("4박 5일") → "2/16~2/20 (4박)"
     data.js의 실제 값만 그대로 줄여 표기한다 (날짜를 새로 만들지 않음). */
  function compactDateRange(r) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})\s*~\s*(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(r.sampleDates || '').trim());
    if (!m) return '';
    var range = parseInt(m[2], 10) + '/' + parseInt(m[3], 10) + '~' + parseInt(m[5], 10) + '/' + parseInt(m[6], 10);
    var nights = nightsText(r.tripDays);
    return nights ? range + ' (' + nights + ')' : range;
  }

  function groupFor(regionName) {
    for (var i = 0; i < GROUPS.length; i++) {
      if (GROUPS[i].region === regionName) return GROUPS[i];
    }
    return null;
  }

  function regionShort(regionName) {
    return REGION_SHORT[regionName] || regionName;
  }

  function findRoute(id) {
    for (var i = 0; i < routes.length; i++) {
      if (routes[i].id === id) return routes[i];
    }
    return null;
  }

  /* ---------- baggage 15kg reference (3 modes: none / oneway / roundtrip) ---------- */
  function isPeach(airline) {
    return String(airline || '').indexOf(PEACH_NAME) !== -1;
  }

  function baggageFor(opt, r) {
    var mode = state.baggage || 'none';
    if (mode !== 'oneway' && mode !== 'roundtrip') {
      return { addKrw: 0, kind: 'off', note: '', mode: 'none' };
    }
    var oneway = mode === 'oneway';
    var airline = String(opt.airline || '');
    var type = opt.airlineType;
    var g = groupFor(r.region);
    var code = g ? g.code : '';
    /* FSC(대형항공사): 기본 포함 참고 +0원 (편도·왕복 공통) */
    if (type === 'FSC') return { addKrw: 0, kind: 'included', note: '', mode: mode };
    /* 진에어 포함 표시·단독 운항: 기본 15kg 무료 포함 참고 +0원 */
    if (airline.indexOf('진에어') !== -1) return { addKrw: 0, kind: 'included', note: '', mode: mode };
    if (type === 'LCC') {
      if (code === 'JPN' || r.region === '일본') {
        var jpnAdd = oneway ? BAGGAGE_JPN_OW_KRW : BAGGAGE_JPN_RT_KRW;
        var jpnNote = oneway ? '참고 +4만 포함' : '참고 +8만 포함';
        if (isPeach(airline)) {
          return { addKrw: jpnAdd, kind: 'added', note: jpnNote, peach: true, mode: mode };
        }
        return { addKrw: jpnAdd, kind: 'added', note: jpnNote, mode: mode };
      }
      if (code === 'SEA' || r.region === '동남아·근거리') {
        var seaAdd = oneway ? BAGGAGE_SEA_OW_KRW : BAGGAGE_SEA_RT_KRW;
        var seaNote = oneway ? '참고 +6만 포함' : '참고 +12만 포함';
        return { addKrw: seaAdd, kind: 'added', note: seaNote, mode: mode };
      }
      /* 장거리 LCC(유럽·미주·대양주): 자동 합산하지 않음 */
      return { addKrw: 0, kind: 'check', note: '수하물 별도 확인', mode: mode };
    }
    /* 혼합(mix)·인터라인·유형 미확인: 자동 단정하지 않음 */
    return { addKrw: 0, kind: 'check', note: '수하물 별도 확인', mode: mode };
  }

  function entryFor(r, mode) {
    var opt = optionFor(r, mode || state.mode);
    var bag = baggageFor(opt, r);
    var effPrice = hasPrice(opt.priceKrw) ? opt.priceKrw + bag.addKrw : null;
    return { r: r, opt: opt, bag: bag, effPrice: effPrice };
  }

  /* ---------- option by mode ---------- */
  function modeAllows(r, mode) {
    if (mode === 'transfers') return r.stops !== 0; /* 최저가가 경유인 노선 */
    if (mode === 'direct') return r.stops === 0 || !!r.direct;
    return true;
  }

  function optionFor(r, mode) {
    if (mode === 'direct' && r.stops !== 0 && r.direct) {
      return {
        priceKrw: r.direct.priceKrw,
        airline: r.direct.airline,
        duration: r.direct.duration,
        stops: 0,
        airlineType: r.direct.airlineType,
        baggage: r.direct.baggage,
        isDirectAlt: true
      };
    }
    return {
      priceKrw: r.priceKrw,
      airline: r.airline,
      duration: r.duration,
      stops: r.stops,
      airlineType: r.airlineType,
      baggage: r.baggage,
      isDirectAlt: false
    };
  }

  function regionHasModeRoutes(regionName) {
    for (var i = 0; i < routes.length; i++) {
      if (routes[i].region === regionName && modeAllows(routes[i], state.mode)) return true;
    }
    return false;
  }

  function regionStats(regionName) {
    var min = Infinity;
    var count = 0;
    for (var i = 0; i < routes.length; i++) {
      var r = routes[i];
      if (r.region !== regionName || !modeAllows(r, state.mode)) continue;
      count += 1;
      var p = num(entryFor(r).effPrice);
      if (p < min) min = p;
    }
    return { min: min, count: count };
  }

  /* ---------- filtering & sorting (flat list) ---------- */
  function getEntries() {
    var out = [];
    for (var i = 0; i < routes.length; i++) {
      var r = routes[i];
      if (!modeAllows(r, state.mode)) continue;
      if (state.region !== ALL && r.region !== state.region) continue;
      out.push(entryFor(r));
    }
    out.sort(function (a, b) {
      return compareEntries(a, b, state.sort);
    });
    return out;
  }

  function compareEntries(a, b, sort) {
    if (sort === 'duration') {
      var da = parseMinutes(a.opt.duration);
      var db = parseMinutes(b.opt.duration);
      if (da !== db) return da - db;
      return num(a.effPrice) - num(b.effPrice);
    }
    var pa = num(a.effPrice);
    var pb = num(b.effPrice);
    if (pa !== pb) return pa - pb;
    return parseMinutes(a.opt.duration) - parseMinutes(b.opt.duration);
  }

  /* ---------- tags ---------- */
  function stopTagFor(opt) {
    if (opt.isDirectAlt) return { label: '직항 대안', cls: 'tag-alt' };
    if (opt.stops === 0) return { label: '직항', cls: 'tag-direct' };
    return { label: '경유', cls: 'tag-transfer' };
  }

  /* ---------- render: region summary tabs (5 equal columns · 2 lines) ---------- */
  function renderRegionTabs() {
    if (!regionTabs) return;
    while (regionTabs.firstChild) regionTabs.removeChild(regionTabs.firstChild);
    var frag = document.createDocumentFragment();
    var items = [ALL].concat(GROUPS.map(function (g) { return g.region; }));
    var total = 0;
    var minAll = Infinity;
    for (var ti = 0; ti < routes.length; ti++) {
      if (!modeAllows(routes[ti], state.mode)) continue;
      total += 1;
      var tp = num(entryFor(routes[ti]).effPrice);
      if (tp < minAll) minAll = tp;
    }

    items.forEach(function (regionName) {
      var btn = el('button', 'region-tab');
      btn.type = 'button';
      btn.dataset.region = regionName;
      var active = state.region === regionName;
      if (active) btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');

      if (regionName === ALL) {
        btn.appendChild(el('span', 'rt-name', '전체'));
        if (total > 0 && isFinite(minAll)) {
          btn.appendChild(richEl('span', 'rt-min', manText(minAll) + '~'));
          btn.setAttribute('aria-label', '전체 최저 ' + manText(minAll) + ', ' + total + '개 노선 보기');
        } else {
          btn.appendChild(richEl('span', 'rt-min', '—'));
          btn.setAttribute('aria-label', '전체 노선 보기');
        }
      } else {
        var shortName = regionShort(regionName);
        var st = regionStats(regionName);
        var empty = st.count === 0 || !isFinite(st.min);
        btn.appendChild(el('span', 'rt-name', shortName));
        if (empty) {
          btn.disabled = true;
          btn.classList.add('is-empty');
          btn.appendChild(richEl('span', 'rt-min', state.mode === 'transfers' ? '없음' : '—'));
          btn.setAttribute('aria-label', shortName + ' 해당 보기 노선 없음');
        } else {
          var minText = manText(st.min) + '~';
          btn.appendChild(richEl('span', 'rt-min', minText));
          btn.setAttribute('aria-label',
            shortName + ' 최저 ' + manText(st.min) + ', ' + st.count + '개 노선, 탭하면 ' + regionName + '만 보기');
        }
      }
      frag.appendChild(btn);
    });

    regionTabs.appendChild(frag);
  }

  /* ---------- render: mode & sort controls ---------- */
  function renderModeButtons() {
    modeButtons.forEach(function (btn) {
      var on = btn.dataset.mode === state.mode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderSortChips() {
    if (!sortChips) return;
    var chips = sortChips.querySelectorAll('.sort-chip');
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].dataset.sort === state.sort;
      chips[i].classList.toggle('is-active', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function renderBaggageButtons() {
    bagButtons.forEach(function (btn) {
      var on = btn.dataset.baggage === state.baggage;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (baggageLegend) {
      var legendText = BAGGAGE_LEGEND_BY_MODE[state.baggage] || '';
      baggageLegend.textContent = legendText;
      baggageLegend.hidden = !legendText;
    }
  }

  /* ---------- render: 8-column departure board rows ---------- */
  function priceSubText(r, opt) {
    if (opt.isDirectAlt) {
      return hasPrice(r.priceKrw) ? '경유 최저 ' + formatKrw(r.priceKrw) : '';
    }
    if (r.stops !== 0 && r.direct && hasPrice(r.direct.priceKrw)) {
      return '직항 ' + formatKrw(r.direct.priceKrw);
    }
    return '';
  }

  function baggageSubNote(bag) {
    if (!bag) return '';
    if (bag.kind === 'added' || bag.kind === 'check') return bag.note || '';
    return '';
  }

  function combinedPriceSub(r, opt, bag) {
    var alt = priceSubText(r, opt);
    var note = baggageSubNote(bag);
    if (alt && note) return note + ' · ' + alt;
    return note || alt;
  }

  function buildPriceSub(r, opt, bag) {
    var text = combinedPriceSub(r, opt, bag);
    if (!text) return null;
    return appendRich(el('span', 'fc-price-sub'), text);
  }

  function createRow(e, isLowest) {
    var r = e.r;
    var opt = e.opt;
    var bag = e.bag;
    var shownPrice = e.effPrice;
    var li = el('li', 'flight-row');
    li.dataset.id = r.id;
    li.dataset.region = r.region;
    if (isLowest) li.classList.add('is-lowest');
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-haspopup', 'dialog');

    var stop = stopTagFor(opt);
    var subPrice = combinedPriceSub(r, opt, bag);
    var flag = flagFor(r);
    var airportShort = shortAirportName(r);
    var datesText = compactDateRange(r);
    var durText = shortDuration(opt.duration);
    var airText = airlineName(opt.airline);
    var subline = [datesText, durText, airText].filter(Boolean).join(' · ');
    li.setAttribute('aria-label',
      flag + ' ' + r.city + ' ' + (hasPrice(shownPrice) ? formatKrw(shownPrice) : '가격 확인 필요') +
      (isLowest ? ' 현재 목록 최저가' : '') +
      ', ' + stop.label + ' ' + (airportShort ? airportShort + ' ' : '') + airText + ', ' + subline +
      (subPrice ? ', ' + subPrice : '') + ', 상세 보기');

    /* 1. 국기 */
    var flagNode = el('span', 'fc-flag', flag);
    flagNode.setAttribute('aria-hidden', 'true');
    li.appendChild(flagNode);

    /* 2. 공항 (코드 배지 + 짧은 공항명) */
    var airport = el('div', 'fc-airport');
    airport.appendChild(el('span', 'fc-code', r.airport));
    if (airportShort) airport.appendChild(el('span', 'fc-airport-name', airportShort));
    li.appendChild(airport);

    /* 3. 도시 */
    var city = el('div', 'fc-city');
    city.appendChild(el('span', 'fc-city-name', r.city));
    li.appendChild(city);

    /* 4. 운항 (직항 / 경유 / 직항 대안) */
    var badge = el('div', 'fc-badge');
    badge.appendChild(el('span', 'tag ' + stop.cls, stop.label));
    li.appendChild(badge);

    /* 5~7. 일정 · 비행 · 항공사 (데스크톱은 display:contents로 3개 열, 모바일은 한 줄) */
    var meta = el('div', 'fc-meta');
    if (datesText) meta.appendChild(appendRich(el('span', 'fc-dates'), datesText));
    if (durText) meta.appendChild(el('span', 'fc-dur', durText));
    if (airText) meta.appendChild(el('span', 'fc-airline', airText));
    li.appendChild(meta);

    /* 8. 가격 (Google Flights 가격만 깔끔하게 — 땡처리 pill 없음) */
    var priceBox = el('div', 'fc-price');
    var priceMain = el('div', 'fc-price-main');
    var amount = el('span', 'fc-amount');
    if (hasPrice(shownPrice)) {
      amount.textContent = formatKrw(shownPrice);
    } else {
      amount.textContent = r.priceLabel || '검색 링크에서 확인';
      amount.classList.add('is-label');
    }
    priceMain.appendChild(amount);
    if (isLowest) priceMain.appendChild(el('span', 'fc-lowest', '최저'));
    priceBox.appendChild(priceMain);
    var priceSub = buildPriceSub(r, opt, bag);
    if (priceSub) priceBox.appendChild(priceSub);
    li.appendChild(priceBox);

    return li;
  }

  /* ---------- render: separate 뜨자고 땡처리 rose board below the main table ---------- */
  function tteujagoRoutes() {
    var out = [];
    for (var i = 0; i < routes.length; i++) {
      var r = routes[i];
      if (r.tteujago && typeof r.tteujago.priceKrw === 'number') out.push(r);
    }
    out.sort(function (a, b) {
      var d = a.tteujago.priceKrw - b.tteujago.priceKrw;
      if (d !== 0) return d;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    return out;
  }

  function ttCompareInfo(r, ttPrice, googlePrice) {
    if (hasPrice(googlePrice) && ttPrice < googlePrice) {
      var diff = googlePrice - ttPrice;
      return {
        cheaper: true,
        label: '구글보다 ' + formatKrw(diff) + '↓',
        aria: '현재 구글 플라이트 가격 ' + formatKrw(googlePrice) + '보다 ' + formatKrw(diff) + ' 저렴'
      };
    }
    var ariaBase = hasPrice(googlePrice)
      ? '현재 구글 플라이트 가격 ' + formatKrw(googlePrice) + '보다 ' + formatKrw(ttPrice - googlePrice) + ' 높음'
      : '현재 구글 플라이트 가격 확인 불가';
    return { cheaper: false, label: '기본가 비교 참고', aria: ariaBase };
  }


  function createTteujagoSubrow(r, googleEntry) {
    var tt = r.tteujago;
    if (!tt || !hasPrice(tt.priceKrw)) return null;
    var depart = ttDepartNote(tt);
    var disc = ttDiscountText(tt);
    var priceText = formatKrw(tt.priceKrw) + '~';
    var cmp = ttCompareInfo(r, tt.priceKrw, googleEntry.effPrice);

    var li = el('li', 'tt-subrow');
    li.dataset.id = r.id;
    li.dataset.region = r.region;
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-haspopup', 'dialog');
    li.setAttribute('aria-label',
      r.city + ' 뜨자고 땡처리 ' + priceText + ', 직항, ' + depart +
      (disc ? ', 뜨자고 자체 할인율 ' + disc : '') + ', ' + cmp.label + ', 상세 보기');

    /* Desktop aligned cells (hidden/wrapped smoothly on mobile via CSS) */
    var arrow = el('span', 'tt-subrow-arrow', '↳');
    arrow.setAttribute('aria-hidden', 'true');
    li.appendChild(arrow);

    var label = el('span', 'tt-subrow-tag', '뜨자고 땡처리');
    li.appendChild(label);

    var cityNote = el('span', 'tt-subrow-note', r.city + ' · 별도 특가');
    li.appendChild(cityNote);

    var modeCell = el('span', 'tt-badge');
    modeCell.appendChild(el('span', 'tag tag-direct', '직항'));
    li.appendChild(modeCell);

    li.appendChild(el('span', 'tt-subrow-note', depart || '출발일 별도'));

    if (disc) {
      li.appendChild(el('span', 'tt-subrow-disc', disc));
    } else {
      li.appendChild(el('span', 'tt-subrow-note', ''));
    }

    li.appendChild(el('span', 'tt-subrow-note', '일정·항공사 상이'));

    var priceBox = el('div', 'tt-subrow-pricebox');
    priceBox.appendChild(appendRich(el('span', 'tt-subrow-price'), priceText));
    priceBox.appendChild(el('span', 'tt-subrow-cmp ' + (cmp.cheaper ? 'is-cheaper' : 'is-ref'), cmp.label));
    li.appendChild(priceBox);
    return li;
  }

  function createTteujagoRow(r) {
    var tt = r.tteujago;
    var flag = flagFor(r);
    var depart = ttDepartNote(tt);
    var disc = ttDiscountText(tt);
    var priceText = formatKrw(tt.priceKrw) + '~';
    var googleEntry = entryFor(r);
    var cmp = ttCompareInfo(r, tt.priceKrw, googleEntry.effPrice);

    var li = el('li', 'tt-row');
    li.dataset.id = r.id;
    li.dataset.region = r.region;
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-haspopup', 'dialog');
    li.setAttribute('aria-label',
      flag + ' ' + r.city + ' 뜨자고 땡처리 ' + priceText + ', 직항, ' + depart +
      (disc ? ', 뜨자고 할인율 ' + disc : '') + ', ' + cmp.label + ', ' + cmp.aria + ', 상세 보기');

    var flagNode = el('span', 'tt-flag', flag);
    flagNode.setAttribute('aria-hidden', 'true');
    li.appendChild(flagNode);
    li.appendChild(el('span', 'tt-code', r.airport));
    li.appendChild(el('span', 'tt-city', r.city));
    var badge = el('span', 'tt-badge');
    badge.appendChild(el('span', 'tag tag-direct', '직항'));
    li.appendChild(badge);
    if (depart) li.appendChild(el('span', 'tt-depart', depart));
    if (disc) li.appendChild(el('span', 'tt-disc', disc));
    li.appendChild(appendRich(el('span', 'tt-price'), priceText));
    li.appendChild(el('span', 'tt-compare ' + (cmp.cheaper ? 'is-cheaper' : 'is-ref'), cmp.label));
    return li;
  }

  function renderTteujagoBoard() {
    if (!tteujagoBoard || !tteujagoList) return;
    var deals = tteujagoRoutes();
    while (tteujagoList.firstChild) tteujagoList.removeChild(tteujagoList.firstChild);
    var frag = document.createDocumentFragment();
    deals.forEach(function (r) {
      frag.appendChild(createTteujagoRow(r));
    });
    tteujagoList.appendChild(frag);
    tteujagoBoard.hidden = deals.length === 0;
    if (tteujagoCount) setRichText(tteujagoCount, deals.length + '개 노선');
  }

  function resultText(count) {
    return (state.region !== ALL ? state.region + ' ' : '') + count + '개 노선 · ' + MODE_LABEL[state.mode];
  }

  function render() {
    var entries = getEntries();

    /* 현재 목록(모드·수하물 기준)에서 가장 싼 행 하나에 '최저' pill + 연한 블루 행 강조 */
    var lowestId = null;
    var lowestPrice = Infinity;
    for (var li = 0; li < entries.length; li++) {
      var ep = entries[li].effPrice;
      if (hasPrice(ep) && ep < lowestPrice) {
        lowestPrice = ep;
        lowestId = entries[li].r.id;
      }
    }

    if (flightList) {
      while (flightList.firstChild) flightList.removeChild(flightList.firstChild);
      var frag = document.createDocumentFragment();
      entries.forEach(function (e) {
        frag.appendChild(createRow(e, e.r.id === lowestId));
        var sub = createTteujagoSubrow(e.r, e);
        if (sub) frag.appendChild(sub);
      });
      flightList.appendChild(frag);
    }

    var isEmpty = entries.length === 0;
    if (emptyState) emptyState.hidden = !isEmpty;
    if (listCard) listCard.hidden = isEmpty;
    if (resultCount) setRichText(resultCount, resultText(entries.length));

    renderRegionTabs();
    renderModeButtons();
    renderSortChips();
    renderBaggageButtons();
    renderTteujagoBoard();
  }

  /* ---------- actions ---------- */
  function setMode(mode) {
    if (!MODE_LABEL[mode]) return;
    state.mode = mode;
    if (state.region !== ALL && !regionHasModeRoutes(state.region)) {
      state.region = ALL;
    }
    render();
  }

  function setRegion(region) {
    if (region !== ALL && !regionHasModeRoutes(region)) return;
    state.region = region;
    render();
  }

  function setSort(sort) {
    if (sort !== 'price' && sort !== 'duration') return;
    state.sort = sort;
    render();
  }

  function normalizeBaggageMode(v) {
    if (v === true || v === 'true' || v === 'on') return 'roundtrip';
    if (v === false || v === 'false' || v === 'off' || v === '' || v === null || v === undefined) return 'none';
    return BAGGAGE_MODES[v] ? v : null;
  }

  function saveBaggage(mode) {
    try {
      if (window.localStorage) window.localStorage.setItem(BAGGAGE_STORAGE_KEY, mode);
    } catch (e) {}
  }

  function loadBaggage() {
    try {
      var ls = window.localStorage;
      if (!ls) return 'none';
      var v = ls.getItem(BAGGAGE_STORAGE_KEY);
      if (v === 'none' || v === 'oneway' || v === 'roundtrip') return v;
      /* 이전 불리언 키 호환: true/1 → 15kg 왕복, false/0 → 없음 */
      var old = ls.getItem(BAGGAGE_OLD_KEY);
      if (old === 'true' || old === '1' || old === 'on') {
        try { ls.setItem(BAGGAGE_STORAGE_KEY, 'roundtrip'); } catch (e) {}
        return 'roundtrip';
      }
      if (old === 'false' || old === '0' || old === 'off') return 'none';
    } catch (e) {}
    return 'none';
  }

  function setBaggage(mode) {
    var norm = normalizeBaggageMode(mode);
    if (!norm) return;
    state.baggage = norm;
    saveBaggage(norm);
    render();
  }

  function resetAllFilters() {
    state.mode = 'all';
    state.region = ALL;
    state.sort = 'price';
    state.baggage = 'none';
    saveBaggage('none');
    render();
  }

  /* ---------- detail modal ---------- */
  function addRow(dl, term, valueNode) {
    dl.appendChild(el('dt', null, term));
    var dd = el('dd');
    if (typeof valueNode === 'string') {
      dd.textContent = valueNode;
    } else if (valueNode) {
      dd.appendChild(valueNode);
    }
    dl.appendChild(dd);
  }

  function fillDd(mainText, subText, strong) {
    var frag = document.createDocumentFragment();
    frag.appendChild(el('span', strong ? 'row-strong' : null, mainText));
    if (subText) frag.appendChild(el('span', 'row-sub-text', subText));
    return frag;
  }

  function actionLink(id, label, href, primary) {
    var a = el('a', 'action-btn' + (primary ? ' is-primary' : ''));
    a.id = id;
    a.href = href || '#';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.appendChild(document.createTextNode(label));
    var ext = el('span', 'ext', '↗');
    ext.setAttribute('aria-hidden', 'true');
    a.appendChild(ext);
    return a;
  }

  function fareCard(label, priceKrw, airline, metaText, opt, stopOverride, isAlt, r) {
    var bag = baggageFor(opt, r);
    var shownPrice = hasPrice(priceKrw) ? priceKrw + bag.addKrw : null;
    var card = el('div', 'fare-card' + (isAlt ? ' fare-card-alt' : ''));
    card.appendChild(el('p', 'fare-label', label));
    var price = el('p', 'fare-price');
    price.textContent = hasPrice(shownPrice) ? formatKrw(shownPrice) : '검색 링크에서 확인';
    card.appendChild(price);
    card.appendChild(el('p', 'fare-airline', airlineName(airline)));
    card.appendChild(el('p', 'fare-meta', metaText));

    var tags = el('div', 'row-tags');
    var stop = stopOverride || stopTagFor(opt);
    tags.appendChild(el('span', 'tag ' + stop.cls, stop.label));
    var tt = typeTagFor(opt.airlineType);
    if (tt) tags.appendChild(el('span', 'tag ' + tt.cls, tt.label));
    card.appendChild(tags);

    card.appendChild(el('p', 'fare-baggage', '수하물 · ' + (opt.baggage || '운임별 확인')));
    if (bag.kind === 'added') {
      card.appendChild(el('p', 'fare-bag-add',
        bag.note + ' (' + formatKrw(priceKrw) + ' + ' + formatKrw(bag.addKrw) + ')'));
      if (bag.peach) card.appendChild(el('p', 'fare-bag-memo', PEACH_MEMO));
    } else if (bag.kind === 'check') {
      card.appendChild(el('p', 'fare-bag-add', bag.note));
    }
    return card;
  }

  function baggageDetailNote(r) {
    var opt = { priceKrw: r.priceKrw, airline: r.airline, airlineType: r.airlineType };
    var bag = baggageFor(opt, r);
    var modeLabel = state.baggage === 'oneway' ? '15kg 편도' : '15kg 왕복';
    var head = '수하물 ' + modeLabel + ' 참고 합산 안내 · ';
    var tail = ' · 실제 결제 시 항공사 운임별 재확인';
    if (!hasPrice(r.priceKrw)) return head + '운임별 별도 확인' + tail;
    if (bag.kind === 'added') {
      var isJpn = bag.addKrw === BAGGAGE_JPN_OW_KRW || bag.addKrw === BAGGAGE_JPN_RT_KRW;
      var zone = isJpn ? '일본 LCC' : '동남아 LCC';
      var extra = bag.peach ? ' · ' + PEACH_MEMO_LONG : '';
      return head + zone + ' 참고 +' + fmt(bag.addKrw) + '원 적용(원가 ' + formatKrw(r.priceKrw) +
        ' → ' + formatKrw(r.priceKrw + bag.addKrw) + ')' + extra + tail;
    }
    if (bag.kind === 'included') {
      var who = String(r.airline || '').indexOf('진에어') !== -1
        ? '진에어 기본 15kg 포함'
        : 'FSC(대형항공사) 기본 포함';
      return head + who + '으로 참고 +0원' + tail;
    }
    return head + '혼합·인터라인 또는 장거리 LCC는 자동 합산하지 않음(수하물 별도 확인)' + tail;
  }

  function buildDetail(r) {
    while (detailBody.firstChild) detailBody.removeChild(detailBody.firstChild);
    detailBody.dataset.region = r.region || '';

    var hero = el('div', 'detail-hero');
    var heroFlag = el('span', 'detail-flag', flagFor(r));
    heroFlag.setAttribute('aria-hidden', 'true');
    hero.appendChild(heroFlag);
    hero.appendChild(el('span', 'detail-code', r.airport));
    var headText = el('div', 'detail-headtext');
    var title = el('h2', 'detail-title');
    title.id = 'detailTitle';
    title.appendChild(document.createTextNode(r.city));
    if (r.cityEn) title.appendChild(el('span', 'detail-title-en', r.cityEn));
    headText.appendChild(title);
    headText.appendChild(el('p', 'detail-airport',
      r.airport + ' · ' + r.airportName + (r.country ? ' · ' + r.country : '')));
    hero.appendChild(headText);
    detailBody.appendChild(hero);

    /* fare comparison: 최저가 vs 직항 대안 (2 columns when alt exists) */
    var hasAlt = !!(r.direct && hasPrice(r.direct.priceKrw));
    var fares = el('div', 'detail-fares' + (hasAlt ? ' has-alt' : ' is-single'));
    fares.appendChild(fareCard(
      r.stops !== 0 ? '최저가 · 경유' : '최저가 · 직항',
      r.priceKrw,
      r.airline,
      stopsText(r.stops) + (r.via ? ' · ' + r.via : '') + ' · ' + r.duration,
      { stops: r.stops, airline: r.airline, airlineType: r.airlineType, baggage: r.baggage },
      null,
      false,
      r
    ));
    if (hasAlt) {
      var d = r.direct;
      fares.appendChild(fareCard(
        '직항 대안',
        d.priceKrw,
        d.airline,
        '직항 · ' + d.duration + (d.note ? ' · ' + d.note : ''),
        { stops: 0, airline: d.airline, airlineType: d.airlineType, baggage: d.baggage },
        { label: '직항 대안', cls: 'tag-alt' },
        true,
        r
      ));
    }
    detailBody.appendChild(fares);

    if (state.baggage !== 'none') {
      detailBody.appendChild(el('p', 'detail-baggage-line', baggageDetailNote(r)));
    }

    if (r.tteujago && typeof r.tteujago.priceKrw === 'number') {
      var ttDeal = r.tteujago;
      var ttDate = ttDeal.checkedAt || meta.tteujagoCheckedAt || checkedDate;
      var ttBag = baggageFor({ priceKrw: r.priceKrw, airline: r.airline, airlineType: r.airlineType }, r);
      var ttBase = hasPrice(r.priceKrw) ? r.priceKrw + ttBag.addKrw : null;
      var ttDiff = hasPrice(ttBase) ? ttDeal.priceKrw - ttBase : null;
      var ttCheaperDetail = ttDiff !== null && ttDiff < 0;
      var ttBox = el('div', ttCheaperDetail ? 'detail-tt-box is-cheaper' : 'detail-tt-box');
      var ttHead = el('div', 'detail-tt-head');
      var ttHeadLeft = el('div', 'detail-tt-headleft');
      ttHeadLeft.appendChild(el('span', 'detail-tt-badge', '뜨자고 땡처리 비교'));
      var ttDiscText = ttDiscountText(ttDeal);
      if (ttDiscText) ttHeadLeft.appendChild(el('span', 'detail-tt-disc', ttDiscText));
      ttHead.appendChild(ttHeadLeft);
      ttHead.appendChild(el('span', 'detail-tt-price', formatKrw(ttDeal.priceKrw) + '~'));
      ttBox.appendChild(ttHead);
      if (state.baggage !== 'none') {
        ttBox.appendChild(el('p', 'detail-tt-basis',
          '구글 + 수하물 15kg ' + (state.baggage === 'oneway' ? '편도' : '왕복') +
          ' 참고가 vs 뜨자고 땡처리(통상 15kg 포함 확인)'));
      }
      if (ttDiff !== null) {
        var ttBaseLabel = state.baggage !== 'none'
          ? '구글 + 수하물 15kg ' + (state.baggage === 'oneway' ? '편도' : '왕복') +
            ' 참고가(' + formatKrw(ttBase) + ')'
          : '구글 플라이트 최저가(' + formatKrw(ttBase) + ')';
        var ttDiffMsg = ttCheaperDetail
          ? ttBaseLabel + '보다 ' + formatKrw(-ttDiff) + ' 저렴!'
          : ttBaseLabel + '보다 ' + formatKrw(ttDiff) + ' 높음 (임박 출발일 기준)';
        ttBox.appendChild(el('p', 'detail-tt-diff', ttDiffMsg));
      }
      ttBox.appendChild(el('p', 'detail-tt-note', ttDeal.note + ' · 뜨자고 ' + ttDate + ' 기준'));
      if (ttDiscText) {
        ttBox.appendChild(el('p', 'detail-tt-pctnote',
          '할인율(' + ttDiscText + ')은 뜨자고가 자체 표시한 평소 대비 기준이며, 구글 플라이트 최저가 대비 수치가 아닙니다.'));
      }
      ttBox.appendChild(el('p', 'detail-tt-guide', TT_GUIDE));
      detailBody.appendChild(ttBox);
    }

    /* flight details */
    detailBody.appendChild(el('p', 'detail-section', '항공편 상세'));
    var dl = el('dl', 'detail-rows');
    addRow(dl, '예시 일정',
      fillDd(sampleDatesText(r.sampleDates) + (r.tripDays ? ' · ' + r.tripDays : ''), null, true));
    addRow(dl, '항공사', fillDd(airlineName(r.airline), typeName(r.airlineType), true));
    addRow(dl, '직항 / 경유',
      fillDd(stopsText(r.stops) + (r.via ? ' · ' + r.via : ''), null, true));
    addRow(dl, '비행시간', fillDd(r.duration, '가는 편 기준', true));
    addRow(dl, '수하물 안내', fillDd(r.baggage || '운임별 확인', r.baggageTip || null, true));
    if (isPeach(r.airline) || (r.direct && isPeach(r.direct.airline))) {
      addRow(dl, '수하물 참고', fillDd('피치항공 20kg 기준', PEACH_MEMO_LONG, true));
    }
    if (r.decisionNote) {
      addRow(dl, '판단 포인트', r.decisionNote);
    }
    if (r.direct && hasPrice(r.direct.priceKrw)) {
      var d2 = r.direct;
      addRow(dl, '직항 옵션', fillDd(
        airlineName(d2.airline) + ' · ' + d2.duration + ' · ' + formatKrw(d2.priceKrw),
        typeName(d2.airlineType) + ' · ' + (d2.baggage || '운임별 확인') + (d2.note ? ' · ' + d2.note : ''),
        true
      ));
    }
    if (r.note) {
      addRow(dl, '참고', r.note);
    }
    addRow(dl, '조회 기준일',
      fillDd(checkedDate + ' · ' + (r.source || 'Google Flights'),
        meta.tripType || '왕복 · 성인 1인 · 이코노미'));
    detailBody.appendChild(dl);

    /* pre-payment checklist */
    detailBody.appendChild(el('p', 'detail-section', '결제 전 체크리스트'));
    var checklist = el('ul', 'checklist');
    [
      '위탁 수하물 포함 여부와 허용 무게 — 표시 가격에 포함되지 않았을 수 있습니다',
      '좌석 지정·수하물 추가·결제 수수료까지 더한 최종 총액 확인',
      '출발 전·후 변경 및 환불 규정 확인',
      '출발·도착 시각과 공항 이동 수단(첫차·막차) 확인',
      '예약 화면의 가격이 이 스냅샷(' + checkedDate + ')과 같은지 확인'
    ].forEach(function (text) {
      checklist.appendChild(el('li', 'check-item', text));
    });
    detailBody.appendChild(checklist);

    detailBody.appendChild(el('p', 'detail-warning',
      '가격은 ' + checkedDate + ' 조회 시점 스냅샷이며 실시간으로 변동됩니다. 예약 전 아래 검색 링크에서 최신 가격과 운임 조건을 확인하세요.'));

    var actions = el('div', 'detail-actions');
    actions.appendChild(actionLink('btnGoogle', '구글 플라이트로 검색', r.googleFlightsUrl, true));
    actions.appendChild(actionLink('btnSkyscanner', '스카이스캐너로 검색', r.skyscannerUrl, false));
    actions.appendChild(actionLink('btnNaver', '네이버 항공권', r.naverFlightUrl, false));
    var ttUrl = (r.tteujago && r.tteujago.url) ? r.tteujago.url : 'https://tteujago.co.kr/ttang.php';
    var row2 = el('div', 'action-row-2');
    var ttA = actionLink('btnTteujago', (r.tteujago && r.tteujago.url) ? '뜨자고 땡처리' : '뜨자고 전체', ttUrl, false);
    ttA.className = 'action-btn is-sub';
    var amA = actionLink('btnAirmoa', '에어모아 특가', 'https://www.airmoa.kr/', false);
    amA.className = 'action-btn is-sub';
    row2.appendChild(ttA);
    row2.appendChild(amA);
    actions.appendChild(row2);
    detailBody.appendChild(actions);
  }

  function raf(fn) {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(fn);
    } else {
      window.setTimeout(fn, 0);
    }
  }

  function openDetail(id) {
    var r = findRoute(id);
    if (!r || !modal) return;
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }
    lastFocus = document.activeElement;
    buildDetail(r);
    modal.hidden = false;
    document.body.classList.add('modal-open');
    raf(function () {
      modal.classList.add('is-open');
    });
    if (detailClose && typeof detailClose.focus === 'function') detailClose.focus();
  }

  function closeDetail() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    closeTimer = window.setTimeout(function () {
      modal.hidden = true;
      closeTimer = null;
    }, 240);
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus();
    }
  }

  function trapFocus(e) {
    if (!modalSheet) return;
    var focusables = Array.prototype.slice.call(
      modalSheet.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (node) {
      return node.offsetParent !== null || node === document.activeElement;
    });
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === modalSheet)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ---------- events ---------- */
  function on(node, type, fn) {
    if (node && node.addEventListener) node.addEventListener(type, fn);
  }

  function closestFrom(target, selector) {
    return target && target.closest ? target.closest(selector) : null;
  }

  function bindEvents() {
    on(modeBar, 'click', function (e) {
      var btn = closestFrom(e.target, '.seg-btn');
      if (!btn || !btn.dataset.mode) return;
      setMode(btn.dataset.mode);
    });

    on(regionTabs, 'click', function (e) {
      var btn = closestFrom(e.target, '.region-tab');
      if (!btn || btn.disabled) return;
      var region = btn.dataset.region;
      if (!region) return;
      if (region === ALL) setRegion(ALL);
      else setRegion(state.region === region ? ALL : region);
    });

    on(sortChips, 'click', function (e) {
      var btn = closestFrom(e.target, '.sort-chip');
      if (!btn || !btn.dataset.sort) return;
      setSort(btn.dataset.sort);
    });

    on(baggageBar, 'click', function (e) {
      var btn = closestFrom(e.target, '.bag-seg');
      if (!btn || !btn.dataset.baggage) return;
      setBaggage(btn.dataset.baggage);
    });

    on(flightList, 'click', function (e) {
      var row = closestFrom(e.target, '.flight-row');
      if (row) openDetail(row.dataset.id);
    });

    on(flightList, 'keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = closestFrom(e.target, '.flight-row');
      if (!row) return;
      e.preventDefault();
      openDetail(row.dataset.id);
    });

    on(tteujagoList, 'click', function (e) {
      var row = closestFrom(e.target, '.tt-row');
      if (row) openDetail(row.dataset.id);
    });

    on(tteujagoList, 'keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = closestFrom(e.target, '.tt-row');
      if (!row) return;
      e.preventDefault();
      openDetail(row.dataset.id);
    });

    on(resetFilters, 'click', resetAllFilters);

    on(detailClose, 'click', closeDetail);
    on(modalBackdrop, 'click', closeDetail);

    on(document, 'keydown', function (e) {
      if (modal && !modal.hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeDetail();
        } else if (e.key === 'Tab') {
          trapFocus(e);
        }
      }
    });
  }

  /* ---------- init ---------- */
  function applyMeta() {
    if (statusText) {
      setRichText(statusText, checkedDate + ' 기준 · ' + routes.length + '개 노선');
    }
    if (legendDate) {
      legendDate.textContent = checkedDate;
      legendDate.setAttribute('datetime', checkedDate);
    }
    if (footerDate) {
      footerDate.textContent = checkedDate;
      footerDate.setAttribute('datetime', checkedDate);
    }
  }

  function init() {
    state.baggage = loadBaggage();
    applyMeta();
    bindEvents();
    render();
  }

  init();
})();
