/* ICN Flightboard — 인천 출발 전 권역 · 월별 최저가 보드 (0 important rules) */
(function () {
  "use strict";

  var D = window.ICN_FLIGHTS_DATA || {};
  var ROUTES = D.routes || [];
  var AM = D.airmoa || {};
  var AM_DESTS = AM.dests || [];
  var TT = D.tteujago || {};
  var DEALS = TT.deals || {};

  var REGION_ORDER = (AM.regionOrder && AM.regionOrder.length)
    ? AM.regionOrder.slice()
    : ["일본", "동남아", "중국", "미주", "유럽", "오세아니아", "서아시아", "남태평양", "중동"];

  var FLAGS = {
    "일본": "🇯🇵", "중국": "🇨🇳", "대만": "🇹🇼", "홍콩": "🇭🇰", "마카오": "🇲🇴",
    "태국": "🇹🇭", "베트남": "🇻🇳", "싱가포르": "🇸🇬", "인도네시아": "🇮🇩",
    "필리핀": "🇵🇭", "말레이시아": "🇲🇾", "캄보디아": "🇰🇭",
    "몽골": "🇲🇳", "우즈베키스탄": "🇺🇿", "카자흐스탄": "🇰🇿", "투르크메니스탄": "🇹🇲",
    "미국": "🇺🇸", "캐나다": "🇨🇦", "호주": "🇦🇺", "뉴질랜드": "🇳🇿",
    "프랑스": "🇫🇷", "영국": "🇬🇧", "이탈리아": "🇮🇹", "스페인": "🇪🇸",
    "튀르키예": "🇹🇷", "아랍에미리트": "🇦🇪"
  };

  var AIRLINE_KO = {
    "Trinity Airways": "트리니티항공",
    "T'way Air": "트리니티항공",
    "Tigerair Taiwan": "타이거항공 타이완"
  };

  /* 항공사 기본 운임 기준으로 위탁 수하물이 포함되는 경우가 많다고 알려진 항공사 (추정 · 특가 운임은 별도일 수 있음) */
  var BAG_INCLUDED = [
    "진에어", "대한항공", "아시아나", "싱가포르항공", "유나이티드", "델타", "콴타스",
    "중국동방", "중국남방", "중국국제", "산둥", "칭다오", "미아트", "에티하드", "샤먼", "동방항공"
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function koAirline(n) { return AIRLINE_KO[n] || n || "-"; }
  function won(n) { return n == null ? "링크 확인" : Math.round(n).toLocaleString("ko-KR") + "원"; }
  function fmtMD(iso) {
    var m = String(iso || "").match(/^\d{4}-(\d{2})-(\d{2})$/);
    return m ? Number(m[1]) + "/" + Number(m[2]) : String(iso || "");
  }
  function dateRangeShort(d, r) { return fmtMD(d) + "~" + fmtMD(r); }
  function monthShort(mo) { return String(mo || "").slice(2, 4) + "." + Number(String(mo || "").slice(5, 7)) + "월"; }
  function monthTitle(mo) { return String(mo || "").slice(0, 4) + "년 " + Number(String(mo || "").slice(5, 7)) + "월"; }
  function cityKey(country, city) { return String(country || "") + "|" + String(city || ""); }

  function curatedRegion(r) {
    if (r.region === "일본") return "일본";
    if (r.region === "동남아·근거리") return "동남아";
    if (r.region === "유럽") return "유럽";
    if (r.country === "호주" || r.country === "뉴질랜드") return "오세아니아";
    if (r.country === "미국" || r.country === "캐나다") return "미주";
    return r.region || "기타";
  }

  /* ------------------------------------------------------------ 도시 목록 만들기 */
  var dests = [];
  var byKey = {};
  var curatedByKey = {};
  ROUTES.forEach(function (r) { curatedByKey[cityKey(r.country, r.city)] = r; });

  AM_DESTS.forEach(function (d) {
    var dest = {
      key: cityKey(d.country, d.city),
      city: d.city,
      country: d.country,
      region: d.region || "기타",
      codes: (d.codes || []).slice(),
      m: d.m || {},
      curated: null,
      curatedOnly: false
    };
    dests.push(dest);
    byKey[dest.key] = dest;
  });

  var EXTRA_REGIONS = [];
  ROUTES.forEach(function (r) {
    var key = cityKey(r.country, r.city);
    var dest = byKey[key];
    if (dest) { dest.curated = r; return; }
    if (r.priceKrw == null) return;
    var reg = curatedRegion(r);
    var parts = String(r.sampleDates || "").split("~").map(function (x) { return x.trim(); });
    var dep = parts[0] || "";
    var ret = parts[1] || "";
    var mo = dep.slice(0, 7);
    var nb = String(r.tripDays || "").match(/(\d+)\s*박/);
    var nights = nb ? Number(nb[1]) : null;
    var fare = {
      p: r.priceKrw, c: r.airport, a: r.airline, d: dep, r: ret, nt: nights,
      s: "Google Flights", st: r.stops, du: r.duration, g: 1
    };
    var mObj = {};
    if (mo) mObj[mo] = { n: 1, t: [fare] };
    dest = {
      key: key, city: r.city, country: r.country, region: reg,
      codes: [r.airport], m: mObj, curated: r, curatedOnly: true
    };
    dests.push(dest);
    byKey[key] = dest;
    if (REGION_ORDER.indexOf(reg) === -1 && EXTRA_REGIONS.indexOf(reg) === -1) EXTRA_REGIONS.push(reg);
  });

  dests.forEach(function (d) {
    if (!d.curated && curatedByKey[d.key]) d.curated = curatedByKey[d.key];
  });

  var REGIONS = REGION_ORDER.concat(EXTRA_REGIONS);

  var MONTH_SET = {};
  (AM.months || []).forEach(function (m) { MONTH_SET[m] = 1; });
  dests.forEach(function (d) {
    Object.keys(d.m).forEach(function (m) { MONTH_SET[m] = 1; });
  });
  var MONTHS = Object.keys(MONTH_SET).filter(Boolean).sort();

  /* ------------------------------------------------------------ 상태 · 계산 */
  var state = { month: "all", region: "all", filter: "all", sort: "price" };

  function monthsOf(dest) { return Object.keys(dest.m).sort(); }

  function bestOf(dest, month) {
    if (!dest) return null;
    if (month === "all") {
      var best = null, bestMo = null;
      var ms = monthsOf(dest);
      for (var i = 0; i < ms.length; i++) {
        var entry = dest.m[ms[i]];
        var f = entry && entry.t && entry.t[0];
        if (!f) continue;
        if (!best || f.p < best.p || (f.p === best.p && f.d < best.d)) { best = f; bestMo = ms[i]; }
      }
      return best ? { fare: best, month: bestMo } : null;
    }
    var e = dest.m[month];
    if (!e || !e.t || !e.t.length) return null;
    return { fare: e.t[0], month: month };
  }

  function stopsOf(f) { return (f && f.st != null) ? Number(f.st) : 0; }
  function discOf(f) { return (f && typeof f.x === "number") ? f.x : null; }
  function stopText(n) { return n === 0 ? "직항" : n + "회 경유"; }

  function hasBag(f) {
    var a = koAirline(f.a);
    if (a === "GS") return true;
    for (var i = 0; i < BAG_INCLUDED.length; i++) {
      if (a.indexOf(BAG_INCLUDED[i]) !== -1) return true;
    }
    return false;
  }

  function destDeal(dest) {
    for (var i = 0; i < dest.codes.length; i++) {
      var d = DEALS[dest.codes[i]];
      if (d && d.priceKrw) return d;
    }
    if (dest.curated && dest.curated.tteujago && dest.curated.tteujago.priceKrw) return dest.curated.tteujago;
    return null;
  }

  function rowsFor(month, region) {
    var out = [];
    dests.forEach(function (dest) {
      if (region !== "all" && dest.region !== region) return;
      var b = bestOf(dest, month);
      if (!b) return;
      out.push({
        dest: dest, fare: b.fare, month: b.month, deal: destDeal(dest),
        stops: stopsOf(b.fare), disc: discOf(b.fare), bag: hasBag(b.fare)
      });
    });
    return out;
  }

  function matchFilter(v) {
    if (state.filter === "deal") return Boolean(v.deal);
    if (state.filter === "direct") return v.stops === 0;
    if (state.filter === "bag15") return v.bag;
    return true;
  }

  function sortRows(list) {
    return list.slice().sort(function (a, b) {
      if (state.sort === "discount") {
        var da = a.disc == null ? -999 : a.disc;
        var db = b.disc == null ? -999 : b.disc;
        if (db !== da) return db - da;
        return a.fare.p - b.fare.p;
      }
      if (state.sort === "depart") {
        if (a.fare.d !== b.fare.d) return a.fare.d < b.fare.d ? -1 : 1;
        return a.fare.p - b.fare.p;
      }
      if (a.fare.p !== b.fare.p) return a.fare.p - b.fare.p;
      if (a.fare.d !== b.fare.d) return a.fare.d < b.fare.d ? -1 : 1;
      return 0;
    });
  }

  function regionMonths(region) {
    var set = {};
    dests.forEach(function (d) {
      if (d.region !== region) return;
      Object.keys(d.m).forEach(function (m) { set[m] = 1; });
    });
    return Object.keys(set).sort();
  }

  /* ------------------------------------------------------------ 렌더 */
  function renderMeta() {
    document.getElementById("brandCount").textContent = dests.length + "개";
    var up = AM.updatedAt || "";
    var m = up.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    var pill = m
      ? (Number(m[2]) + "/" + Number(m[3]) + " " + m[4] + ":" + m[5] + " 기준")
      : (AM.fetchedAt ? fmtMD(AM.fetchedAt) + " 기준" : "–");
    document.getElementById("datePill").textContent = pill;

    var foot = "데이터 갱신: airmoa.kr " + (up ? up.replace("T", " ").slice(0, 16) : "-") + " KST";
    if (TT.checkedAt) foot += " · 뜨자고 " + TT.checkedAt;
    if (D.meta && D.meta.checkedAt) foot += " · Google Flights 스냅샷 " + D.meta.checkedAt;
    foot += " · 매일 08:30 KST 자동 갱신";
    document.getElementById("footUpdated").textContent = foot;
  }

  function renderMonthChips() {
    var html = '<button type="button" class="m-chip' + (state.month === "all" ? " active" : "") +
      '" role="tab" aria-selected="' + (state.month === "all") + '" data-month="all">전체</button>';
    MONTHS.forEach(function (mo) {
      var on = state.month === mo;
      html += '<button type="button" class="m-chip' + (on ? " active" : "") +
        '" role="tab" aria-selected="' + on + '" data-month="' + esc(mo) + '">' +
        esc(monthShort(mo)) + "</button>";
    });
    document.getElementById("monthRow").innerHTML = html;
  }

  function renderRegionChips() {
    var base = rowsFor(state.month, "all").filter(matchFilter);
    var counts = {};
    base.forEach(function (v) { counts[v.dest.region] = (counts[v.dest.region] || 0) + 1; });
    var html = '<button type="button" class="g-chip' + (state.region === "all" ? " active" : "") +
      '" role="tab" aria-selected="' + (state.region === "all") + '" data-region="all">전체 <span class="g-cnt">' +
      base.length + "</span></button>";
    REGIONS.forEach(function (reg) {
      var n = counts[reg] || 0;
      var on = state.region === reg;
      html += '<button type="button" class="g-chip' + (on ? " active" : "") + (n ? "" : " zero") +
        '" role="tab" aria-selected="' + on + '" data-region="' + esc(reg) + '">' +
        esc(reg) + ' <span class="g-cnt">' + n + "</span></button>";
    });
    document.getElementById("regionRow").innerHTML = html;
  }

  function renderCounts() {
    var base = rowsFor(state.month, state.region);
    document.getElementById("cntAll").textContent = base.length;
    document.getElementById("cntDeal").textContent = base.filter(function (v) { return Boolean(v.deal); }).length;
    document.getElementById("cntDirect").textContent = base.filter(function (v) { return v.stops === 0; }).length;
    document.getElementById("cntBag").textContent = base.filter(function (v) { return v.bag; }).length;
  }

  function rowHtml(v, isBest) {
    var d = v.dest, f = v.fare, deal = v.deal;
    var flag = FLAGS[d.country] || "🌍";
    var code = f.c || (d.codes && d.codes[0]) || "";
    var dates = dateRangeShort(f.d, f.r) + (f.nt ? " (" + f.nt + "박)" : "");
    var stopChip = v.stops === 0
      ? '<span class="r-chip direct">직항</span>'
      : '<span class="r-chip stop">' + v.stops + "회 경유</span>";
    var dur = f.du ? '<span class="r-dur">' + esc(f.du) + "</span>" : "";

    var sub = "";
    var subCls = "r-sub";
    if (state.month === "all") {
      sub = monthShort(v.month) + " 최저";
      if (v.disc != null && v.disc > 0) sub = monthShort(v.month) + " · " + v.disc + "%↓";
      if (v.disc != null && v.disc > 0) subCls = "r-sub down";
    } else if (v.disc != null && v.disc > 0) {
      sub = "평소보다 " + v.disc + "%↓";
      subCls = "r-sub down";
    } else if (v.disc != null && v.disc < 0) {
      sub = "평소보다 " + Math.abs(v.disc) + "%↑";
    } else if (f.g) {
      sub = "Google Flights 스냅샷";
      subCls = "r-sub snap";
    } else if (f.s) {
      sub = f.s;
    }

    var dealHtml = "";
    if (deal && deal.priceKrw) {
      var cheaper = deal.priceKrw < f.p;
      var parts = [];
      if (deal.depart) parts.push(deal.depart + " 출발~");
      if (deal.pct) parts.push(String(deal.pct).replace(/^평소보다\s*/, ""));
      dealHtml = '<div class="deal-row" data-open="' + esc(d.key) + '">' +
        '<span class="deal-left"><span class="deal-badge">' + (cheaper ? "더 쌈 · 뜨자고" : "뜨자고 땡처리") + "</span>" +
        "<span>" + esc(parts.join(" · ") || "직항 땡처리") + "</span></span>" +
        '<span class="deal-price">' + won(deal.priceKrw) + "</span></div>";
    }

    return '<div class="route-group"><button type="button" class="route-row" data-open="' + esc(d.key) + '">' +
      '<div class="r-dest"><div class="r-top"><span class="r-flag">' + flag + "</span>" +
      '<span class="r-code">' + esc(code) + '</span><span class="r-city">' + esc(d.city) + "</span></div>" +
      '<div class="r-dates">' + esc(dates) + " · " + esc(koAirline(f.a)) + "</div></div>" +
      '<div class="r-meta">' + stopChip + dur + "</div>" +
      '<div class="r-price-col"><div class="r-price' + (isBest ? " best" : "") + '">' + won(f.p) + "</div>" +
      '<div class="' + subCls + '">' + esc(sub) + "</div></div>" +
      "</button>" + dealHtml + "</div>";
  }

  function renderList() {
    var root = document.getElementById("routeList");
    var all = rowsFor(state.month, state.region);
    var rows = sortRows(all.filter(matchFilter));
    var resultLine = document.getElementById("resultLine");
    var regionNote = document.getElementById("regionNote");

    var monthLabel = state.month === "all" ? "전체 기간" : monthTitle(state.month);
    var regionLabel = state.region === "all" ? "전체 권역" : state.region;
    var hasSnapshot = rows.some(function (v) { return v.fare.g; });

    if (rows.length) {
      var minP = Math.min.apply(null, rows.map(function (v) { return v.fare.p; }));
      resultLine.innerHTML = "<span><span class='rl-strong'>" + esc(monthLabel) + "</span> · " + esc(regionLabel) +
        " " + rows.length + "개 도시" + (hasSnapshot ? " · 일부 Google Flights 스냅샷" : "") + "</span>" +
        "<span>최저 <span class='rl-strong'>" + won(minP) + "</span></span>";
    } else {
      resultLine.innerHTML = "<span><span class='rl-strong'>" + esc(monthLabel) + "</span> · " + esc(regionLabel) + " 0개 도시</span>";
    }

    // 권역별 수집 개월이 적으면 그대로 알려 준다 (유럽·중동·남태평양 등)
    var noteText = "";
    if (state.region !== "all") {
      var rms = regionMonths(state.region);
      if (rms.length && rms.length <= 5) {
        noteText = state.region + "은 airmoa.kr 수집 데이터가 " + rms.length + "개월(" +
          rms.map(monthShort).join(", ") + ")뿐이에요. Google Flights 스냅샷이 있는 도시는 2027년 2월에 함께 보여요.";
      }
    }
    regionNote.hidden = !noteText;
    regionNote.textContent = noteText;

    if (!rows.length) {
      var msg = "";
      if (state.month !== "all" && state.region !== "all") {
        var rm = regionMonths(state.region);
        msg = "<strong>" + esc(state.region) + "은 " + esc(monthTitle(state.month)) + " 데이터가 없어요</strong>" +
          "수집된 달: " + esc(rm.map(monthShort).join(", ")) + "<br>다른 달을 선택하거나 전체를 눌러 보세요.";
      } else {
        msg = "<strong>조건에 맞는 항공권이 없어요</strong>월·권역·필터를 하나씩 바꿔 보세요.";
      }
      root.innerHTML = '<div class="empty-state">' + msg + "</div>";
      return;
    }

    var minPrice = Math.min.apply(null, rows.map(function (v) { return v.fare.p; }));
    root.innerHTML = rows.map(function (v) {
      return rowHtml(v, rows.length > 1 && v.fare.p === minPrice);
    }).join("");

    root.querySelectorAll("[data-open]").forEach(function (el) {
      el.addEventListener("click", function () { openDetail(el.getAttribute("data-open")); });
    });
  }

  function renderAll() {
    renderMonthChips();
    renderRegionChips();
    renderCounts();
    renderList();
  }

  /* ------------------------------------------------------------ 상세 바텀시트 */
  function bookingLinks(f, code) {
    var c = String(code || f.c || "").toUpperCase();
    var d8 = String(f.d || "").replace(/-/g, "");
    var r8 = String(f.r || "").replace(/-/g, "");
    var d6 = d8.slice(2);
    var r6 = r8.slice(2);
    var direct = stopsOf(f) === 0;
    var gUrl = "https://www.google.com/travel/flights?q=" +
      encodeURIComponent("Flights to " + c + " from ICN on " + f.d + " through " + f.r) +
      "&curr=KRW&hl=ko";
    var sUrl = "https://www.skyscanner.co.kr/transport/flights/icn/" + c.toLowerCase() + "/" +
      d6 + "/" + r6 + "/?adults=1&cabinclass=economy&currency=KRW&locale=ko-KR";
    var nUrl = "https://flight.naver.com/flights/international/ICN:airport-" + c + ":airport-" + d8 +
      "/" + c + ":airport-ICN:airport-" + r8 + "?adult=1" + (direct ? "&isDirect=true" : "") + "&fareType=Y";
    return '<a class="bk-btn primary" href="' + esc(gUrl) + '" target="_blank" rel="noopener">구글 플라이트</a>' +
      '<a class="bk-btn" href="' + esc(sUrl) + '" target="_blank" rel="noopener">스카이스캐너</a>' +
      '<a class="bk-btn" href="' + esc(nUrl) + '" target="_blank" rel="noopener">네이버 항공권</a>';
  }

  function openDetail(key) {
    var dest = byKey[key];
    if (!dest) return;
    var b = bestOf(dest, state.month) || bestOf(dest, "all");
    if (!b) return;
    var f = b.fare;
    var c = dest.curated;
    var code = f.c || dest.codes[0] || (c && c.airport) || "";
    var flag = FLAGS[dest.country] || "🌍";
    var disc = discOf(f);
    var stops = stopsOf(f);

    var subParts = ["ICN → " + code, dest.region];
    if (dest.country && dest.country !== dest.region) subParts.push(dest.country);
    document.getElementById("dSub").textContent = subParts.join(" · ");
    document.getElementById("dTitle").textContent = flag + " " + dest.city + " 왕복";

    var label = state.month === "all"
      ? "전체 기간 최저 (" + monthShort(b.month) + ")"
      : monthTitle(b.month) + " 최저가";
    var bagLine = hasBag(f) ? "포함 추정 (항공사 기본 운임 기준)" : "포함 여부 미확인 · 운임 조건 확인";

    var main = '<div class="d-box">' +
      '<div class="d-kv"><span>' + esc(label) + "</span><strong>" + won(f.p) + "</strong></div>" +
      '<div class="d-kv"><span>일정</span><strong>' + esc(f.d + " ~ " + f.r) + (f.nt ? " · " + f.nt + "박" : "") + "</strong></div>" +
      '<div class="d-kv"><span>항공사 · 운항</span><strong>' + esc(koAirline(f.a)) + " · " + stopText(stops) +
      (f.du ? " · " + esc(f.du) : "") + "</strong></div>" +
      '<div class="d-kv"><span>최저가 출처</span><strong>' + esc(f.s || "-") + "</strong></div>" +
      (typeof f.v === "number"
        ? '<div class="d-kv"><span>30일 평균가</span><strong>' + won(f.v) + "</strong></div>"
        : "") +
      (disc != null && disc !== 0
        ? '<div class="d-kv"><span>평소 대비</span><strong>' + (disc > 0 ? disc + "% 저렴" : Math.abs(disc) + "% 비쌈") + "</strong></div>"
        : "") +
      (typeof f.l === "number"
        ? '<div class="d-kv"><span>필요 연차</span><strong>' + f.l + "일" +
          (f.w ? " · 주말 포함" : "") + (f.h ? " · 공휴일 포함" : "") + "</strong></div>"
        : "") +
      '<div class="d-kv"><span>수하물</span><strong>' + esc(bagLine) + "</strong></div>";

    if (dest.curatedOnly && c) {
      if (c.direct && c.direct.priceKrw) {
        main += '<div class="d-kv"><span>직항 대안</span><strong>' + won(c.direct.priceKrw) + " · " +
          esc(koAirline(c.direct.airline)) + (c.direct.duration ? " · " + esc(c.direct.duration) : "") + "</strong></div>";
      }
      if (c.via) main += '<p class="d-note">경유: ' + esc(c.via) + "</p>";
      if (c.decisionNote) main += '<p class="d-note">' + esc(c.decisionNote) + "</p>";
      main += '<p class="d-note">airmoa.kr에는 이 도시 데이터가 없어 2026-12-28 Google Flights 실측값만 보여요.</p>';
    }
    main += "</div>";

    var body = main;

    // 이 달 다른 최저 날짜 TOP 3
    var entry = dest.m[b.month];
    var top = (entry && entry.t) || [];
    if (top.length > 1) {
      body += '<div class="d-box"><h3>' + esc(monthShort(b.month)) + " 다른 최저 날짜</h3>" +
        top.map(function (t) {
          var td = discOf(t);
          return '<div class="t-row"><span class="t-left"><b>' + esc(dateRangeShort(t.d, t.r)) +
            (t.nt ? " (" + t.nt + "박)" : "") + "</b> · " + esc(koAirline(t.a)) +
            (td != null && td > 0 ? " · " + td + "%↓" : "") + "</span>" +
            '<span class="t-price">' + won(t.p) + "</span></div>";
        }).join("") + "</div>";
    }

    // 월별 최저가 (탭하면 그 달로 이동)
    var ms = monthsOf(dest);
    if (ms.length > 1) {
      var grid = '<div class="d-box"><h3>월별 최저가 · ' + ms.length + "개월</h3><div class=\"m-grid\">";
      ms.forEach(function (mo) {
        var t0 = dest.m[mo].t[0];
        grid += '<button type="button" class="m-cell' + (mo === b.month ? " active" : "") +
          '" data-m="' + esc(mo) + '"><span>' + esc(monthShort(mo)) + "</span><strong>" + won(t0.p) + "</strong></button>";
      });
      grid += "</div>";
      if (ms.length <= 6) {
        grid += '<p class="d-note">이 도시는 수집 데이터가 ' + ms.length + "개월(" +
          esc(ms.map(monthShort).join(", ")) + ")뿐이에요.</p>";
      }
      grid += "</div>";
      body += grid;
    }

    // Google Flights 실측 참고 (2026-12-28 스냅샷 · airmoa에도 있는 도시)
    if (c && !dest.curatedOnly && c.priceKrw != null) {
      var cStops = stopsOf({ st: c.stops });
      body += '<div class="d-box"><h3>Google Flights 실측 참고 · ' + esc(c.checkedAt || "2026-12-28") + " 조회</h3>" +
        '<div class="d-kv"><span>최저가</span><strong>' + won(c.priceKrw) + "</strong></div>" +
        '<div class="d-kv"><span>항공사 · 운항</span><strong>' + esc(koAirline(c.airline)) + " · " + stopText(cStops) +
        (c.duration ? " · " + esc(c.duration) : "") + "</strong></div>" +
        '<div class="d-kv"><span>예시 일정</span><strong>' + esc(c.sampleDates || "") +
        (c.tripDays ? " (" + esc(c.tripDays) + ")" : "") + "</strong></div>" +
        (c.direct && c.direct.priceKrw
          ? '<div class="d-kv"><span>직항 대안</span><strong>' + won(c.direct.priceKrw) + " · " +
            esc(koAirline(c.direct.airline)) + (c.direct.duration ? " · " + esc(c.direct.duration) : "") + "</strong></div>"
          : "") +
        (c.via ? '<p class="d-note">경유: ' + esc(c.via) + "</p>" : "") +
        (c.decisionNote ? '<p class="d-note">' + esc(c.decisionNote) + "</p>" : "") +
        '<p class="d-note">2026-12-28 조회 스냅샷이라 지금 가격과 다를 수 있어요.</p></div>';
    }

    // 뜨자고 땡처리 비교
    var deal = destDeal(dest);
    if (deal && deal.priceKrw) {
      var cheaper = deal.priceKrw < f.p;
      var diff = Math.abs(f.p - deal.priceKrw);
      body += '<div class="d-box amber"><h3>🔥 뜨자고 직항 땡처리</h3>' +
        '<div class="d-kv"><span>땡처리 가격</span><strong>' + won(deal.priceKrw) + "</strong></div>" +
        (deal.note ? '<p class="d-note">' + esc(deal.note) + "</p>" : "") +
        '<p class="d-note">' + (cheaper
          ? "지금 최저가(" + won(f.p) + ")보다 " + won(diff) + " 저렴해요. 출발일·운임 조건이 달라서 예약 전 확인하세요."
          : "지금 최저가(" + won(f.p) + ")보다 " + won(diff) + " 비싸요. 출발일·운임 조건이 달라요.") + "</p>" +
        (deal.url
          ? '<p class="d-note"><a class="d-link" href="' + esc(deal.url) + '" target="_blank" rel="noopener">뜨자고에서 땡처리 보기 →</a></p>'
          : "") +
        "</div>";
    }

    document.getElementById("detailBody").innerHTML = body;
    document.getElementById("detailLinks").innerHTML = bookingLinks(f, code);

    document.querySelectorAll("#detailBody .m-cell").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.month = btn.getAttribute("data-m");
        renderAll();
        openDetail(key);
      });
    });

    document.getElementById("modalBg").hidden = false;
    document.getElementById("detailSheet").hidden = false;
  }

  function closeDetail() {
    document.getElementById("modalBg").hidden = true;
    document.getElementById("detailSheet").hidden = true;
  }

  /* ------------------------------------------------------------ 이벤트 */
  document.getElementById("modalBg").addEventListener("click", closeDetail);
  document.getElementById("detailClose").addEventListener("click", closeDetail);

  function closestClass(el, cls) {
    while (el && el.nodeType === 1) {
      if (el.classList && el.classList.contains(cls)) return el;
      el = el.parentNode;
    }
    return null;
  }

  document.getElementById("monthRow").addEventListener("click", function (e) {
    var b = closestClass(e.target, "m-chip");
    if (!b) return;
    state.month = b.getAttribute("data-month");
    renderAll();
  });
  document.getElementById("regionRow").addEventListener("click", function (e) {
    var b = closestClass(e.target, "g-chip");
    if (!b) return;
    state.region = b.getAttribute("data-region");
    renderAll();
  });
  document.querySelectorAll(".f-tab").forEach(function (b) {
    b.addEventListener("click", function () {
      state.filter = b.getAttribute("data-filter");
      document.querySelectorAll(".f-tab").forEach(function (x) { x.classList.toggle("active", x === b); });
      renderAll();
    });
  });
  document.querySelectorAll(".s-pill").forEach(function (b) {
    b.addEventListener("click", function () {
      state.sort = b.getAttribute("data-sort");
      document.querySelectorAll(".s-pill").forEach(function (x) { x.classList.toggle("active", x === b); });
      renderList();
    });
  });

  renderMeta();
  renderAll();
})();

/* Shared private Google Apps Script sheet (site: "flights") */
(function () {
  var REQ_URL = "https://script.google.com/macros/s/AKfycby1n0Kd-fCG6shz0ve7I0bEFdDonXad0Eepo_HOGfnqNuoTJKhKFZ3Mq9DWjuVbYU_X/exec";
  var rfBtn = document.getElementById("directRefreshBtn");
  var toast = document.getElementById("gasToast");
  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    setTimeout(function () { toast.hidden = true; }, 2400);
  }
  if (rfBtn) rfBtn.addEventListener("click", function () {
    rfBtn.disabled = true;
    fetch(REQ_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ site: "flights", type: "refresh", text: "직접 갱신 요청" })
    })
      .then(function () { showToast("↻ 갱신 요청을 접수했어요! 약 5분 안에 최신 가격으로 반영돼요."); })
      .catch(function () { showToast("전송 실패 · 잠시 후 다시 시도해 주세요"); })
      .finally(function () { setTimeout(function () { rfBtn.disabled = false; }, 1200); });
  });
})();
