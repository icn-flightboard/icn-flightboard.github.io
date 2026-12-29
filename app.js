/* ICN Flightboard — 인천 출발 전 권역 · 월별 최저가 보드 (0 important rules) */
(function () {
  "use strict";

  var D = window.ICN_FLIGHTS_DATA || {};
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

  /* ------------------------------------------------------------ 도시 목록 만들기 (airmoa.kr 자동 갱신 데이터만) */
  var dests = [];
  var byKey = {};

  AM_DESTS.forEach(function (d) {
    var dest = {
      key: cityKey(d.country, d.city),
      city: d.city,
      country: d.country,
      region: d.region || "기타",
      codes: (d.codes || []).slice(),
      m: d.m || {}
    };
    dests.push(dest);
    byKey[dest.key] = dest;
  });

  var REGIONS = REGION_ORDER.slice();
  dests.forEach(function (d) {
    if (REGIONS.indexOf(d.region) === -1) REGIONS.push(d.region);
  });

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

  /* 뜨자고 땡처리의 출발월(YYYY-MM) — depart "M/D" + checkedAt 기준으로 해석한다. 알 수 없으면 "" */
  function dealMonthOf(deal) {
    var m = String(deal.depart || "").match(/^(\d{1,2})\/(\d{1,2})$/);
    var c = String(deal.checkedAt || TT.checkedAt || "").match(/^(\d{4})-(\d{1,2})/);
    if (!m || !c) return "";
    var y = Number(c[1]);
    var mo = Number(m[1]);
    if (mo < Number(c[2])) y += 1;
    return y + "-" + (mo < 10 ? "0" + mo : String(mo));
  }

  function dealDateOf(deal) {
    var mo = dealMonthOf(deal);
    var m = String(deal.depart || "").match(/^(\d{1,2})\/(\d{1,2})$/);
    if (!mo || !m) return "";
    var d = Number(m[2]);
    return mo + "-" + (d < 10 ? "0" + d : String(d));
  }

  function pctNum(s) {
    var m = String(s || "").match(/(\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) : null;
  }

  function destDeal(dest) {
    var best = null;
    for (var i = 0; i < dest.codes.length; i++) {
      var code = dest.codes[i];
      var d = DEALS[code];
      if (d && d.priceKrw && (!best || d.priceKrw < best.price)) {
        best = {
          code: code,
          price: d.priceKrw,
          depart: d.depart || "",
          pct: d.pct || "",
          url: d.url || "",
          dealCount: d.dealCount,
          checkedAt: d.checkedAt || TT.checkedAt || ""
        };
      }
    }
    if (best) {
      best.month = dealMonthOf(best);
      best.date = dealDateOf(best);
    }
    return best;
  }

  /* 이 도시·월의 진짜 최저가 1개 — airmoa 최저가 vs 뜨자고(같은 달일 때만·엄격히 더 쌀 때만 뜨자고) */
  function winnerOf(dest, month) {
    var b = bestOf(dest, month);
    if (!b) return null;
    var f = b.fare;
    var deal = destDeal(dest);
    var eligible = !!(deal && (month === "all" || (deal.month && deal.month === month)));
    if (eligible && deal.price < f.p) {
      return {
        src: "tteujago", code: deal.code, price: deal.price, month: deal.month, date: deal.date,
        datesText: deal.depart ? deal.depart + " 출발~" : "출발일 미표기",
        stops: 0, disc: pctNum(deal.pct), bag: false, deal: deal, airmoa: b
      };
    }
    return {
      src: "airmoa", code: f.c || (dest.codes && dest.codes[0]) || "", price: f.p, month: b.month, date: f.d,
      stops: stopsOf(f), disc: discOf(f), bag: hasBag(f), fare: f, airmoa: b
    };
  }

  function rowsFor(month, region) {
    var out = [];
    dests.forEach(function (dest) {
      if (region !== "all" && dest.region !== region) return;
      var w = winnerOf(dest, month);
      if (!w) return;
      out.push({
        dest: dest, win: w, price: w.price, month: w.month, date: w.date,
        stops: w.stops, disc: w.disc, bag: w.bag
      });
    });
    return out;
  }

  function matchFilter(v) {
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
        return a.price - b.price;
      }
      if (state.sort === "depart") {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return a.price - b.price;
      }
      if (a.price !== b.price) return a.price - b.price;
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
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
    foot += " · 매일 08:57 KST 자동 갱신";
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
    document.getElementById("cntDirect").textContent = base.filter(function (v) { return v.stops === 0; }).length;
    document.getElementById("cntBag").textContent = base.filter(function (v) { return v.bag; }).length;
  }

  function rowHtml(v, isBest) {
    var d = v.dest, w = v.win;
    var flag = FLAGS[d.country] || "🌍";
    var code = w.code || (d.codes && d.codes[0]) || "";
    var dates = "", airline = "", dur = "";
    var sub = "";
    var down = false;

    if (w.src === "tteujago") {
      dates = w.datesText;
      if (state.month === "all") {
        var lead = w.month ? monthShort(w.month) : "";
        if (w.deal.pct) {
          sub = (lead ? lead + " · " : "") + String(w.deal.pct).replace(/^평소보다\s*/, "");
          down = true;
        } else if (lead) {
          sub = lead + " 최저";
        }
      } else if (w.deal.pct) {
        sub = w.deal.pct;
        down = true;
      }
    } else {
      var f = w.fare;
      dates = dateRangeShort(f.d, f.r) + (f.nt ? " (" + f.nt + "박)" : "");
      airline = koAirline(f.a);
      dur = f.du ? '<span class="r-dur">' + esc(f.du) + "</span>" : "";
      if (state.month === "all") {
        sub = monthShort(w.month) + " 최저";
        if (w.disc != null && w.disc > 0) {
          sub = monthShort(w.month) + " · " + w.disc + "%↓";
          down = true;
        }
      } else if (w.disc != null && w.disc > 0) {
        sub = "평소보다 " + w.disc + "%↓";
        down = true;
      } else if (w.disc != null && w.disc < 0) {
        sub = "평소보다 " + Math.abs(w.disc) + "%↑";
      } else if (f.s) {
        sub = f.s;
      }
    }

    var stopChip = v.stops === 0
      ? '<span class="r-chip direct">직항</span>'
      : '<span class="r-chip stop">' + v.stops + "회 경유</span>";

    return '<div class="route-group"><button type="button" class="route-row" data-open="' + esc(d.key) + '">' +
      '<div class="r-dest"><div class="r-top"><span class="r-flag">' + flag + "</span>" +
      '<span class="r-code">' + esc(code) + '</span><span class="r-city">' + esc(d.city) + "</span></div>" +
      '<div class="r-dates">' + esc(dates) + (airline ? " · " + esc(airline) : "") + "</div></div>" +
      '<div class="r-meta">' + stopChip + dur + "</div>" +
      '<div class="r-price-col"><div class="r-price' + (isBest ? " best" : "") + '">' + won(w.price) + "</div>" +
      (sub ? '<div class="r-sub' + (down ? " down" : "") + '">' + esc(sub) + "</div>" : "") + "</div></div>" +
      "</button></div>";
  }

  function renderList() {
    var root = document.getElementById("routeList");
    var all = rowsFor(state.month, state.region);
    var rows = sortRows(all.filter(matchFilter));
    var resultLine = document.getElementById("resultLine");
    var regionNote = document.getElementById("regionNote");

    var monthLabel = state.month === "all" ? "전체 기간" : monthTitle(state.month);
    var regionLabel = state.region === "all" ? "전체 권역" : state.region;

    if (rows.length) {
      resultLine.innerHTML = "<span><span class='rl-strong'>" + esc(monthLabel) + "</span> · " + esc(regionLabel) +
        " " + rows.length + "개 도시</span>";
    } else {
      resultLine.innerHTML = "<span><span class='rl-strong'>" + esc(monthLabel) + "</span> · " + esc(regionLabel) + " 0개 도시</span>";
    }

    // 권역별 수집 개월이 적으면 그대로 알려 준다 (유럽·중동·남태평양 등)
    var noteText = "";
    if (state.region !== "all") {
      var rms = regionMonths(state.region);
      if (rms.length && rms.length <= 5) {
        noteText = state.region + "은 airmoa.kr 수집 데이터가 " + rms.length + "개월(" +
          rms.map(monthShort).join(", ") + ")뿐이에요.";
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

    var minPrice = Math.min.apply(null, rows.map(function (v) { return v.price; }));
    root.innerHTML = rows.map(function (v) {
      return rowHtml(v, rows.length > 1 && v.price === minPrice);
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
    var w = winnerOf(dest, state.month) || winnerOf(dest, "all");
    if (!w) return;
    var code = w.code || dest.codes[0] || "";
    var flag = FLAGS[dest.country] || "🌍";

    var subParts = ["ICN → " + code, dest.region];
    if (dest.country && dest.country !== dest.region) subParts.push(dest.country);
    document.getElementById("dSub").textContent = subParts.join(" · ");
    document.getElementById("dTitle").textContent = flag + " " + dest.city + " 왕복";

    var label;
    if (state.month === "all") {
      label = "전체 기간 최저" + (w.month ? " (" + monthShort(w.month) + ")" : "");
    } else {
      label = monthTitle(w.month || state.month) + " 최저가";
    }
    var bagLine = (w.src === "airmoa" && w.bag)
      ? "포함 추정 (항공사 기본 운임 기준)"
      : "포함 여부 미확인 · 운임 조건 확인";

    var main = '<div class="d-box">' +
      '<div class="d-kv"><span>' + esc(label) + "</span><strong>" + won(w.price) + "</strong></div>";

    if (w.src === "tteujago") {
      var deal = w.deal;
      var sched = esc(w.datesText) + (deal.dealCount ? " · 싼 날짜 " + deal.dealCount + "개" : "");
      main += '<div class="d-kv"><span>일정</span><strong>' + sched + "</strong></div>" +
        '<div class="d-kv"><span>항공사 · 운항</span><strong>항공사 미표기 · 직항</strong></div>' +
        '<div class="d-kv"><span>최저가 출처</span><strong>뜨자고</strong></div>' +
        (deal.pct ? '<div class="d-kv"><span>평소 대비</span><strong>' + esc(String(deal.pct).replace(/^평소보다\s*/, "")) + "</strong></div>" : "") +
        '<div class="d-kv"><span>수하물</span><strong>' + esc(bagLine) + "</strong></div>" +
        '<p class="d-note">출발일·운임 조건은 예약 전 뜨자고에서 확인하세요.</p>';
    } else {
      var f = w.fare;
      main += '<div class="d-kv"><span>일정</span><strong>' + esc(f.d + " ~ " + f.r) + (f.nt ? " · " + f.nt + "박" : "") + "</strong></div>" +
        '<div class="d-kv"><span>항공사 · 운항</span><strong>' + esc(koAirline(f.a)) + " · " + stopText(w.stops) +
        (f.du ? " · " + esc(f.du) : "") + "</strong></div>" +
        '<div class="d-kv"><span>최저가 출처</span><strong>' + esc(f.s || "-") + "</strong></div>" +
        (typeof f.v === "number"
          ? '<div class="d-kv"><span>30일 평균가</span><strong>' + won(f.v) + "</strong></div>"
          : "") +
        (w.disc != null && w.disc !== 0
          ? '<div class="d-kv"><span>평소 대비</span><strong>' + (w.disc > 0 ? w.disc + "% 저렴" : Math.abs(w.disc) + "% 비쌈") + "</strong></div>"
          : "") +
        (typeof f.l === "number"
          ? '<div class="d-kv"><span>필요 연차</span><strong>' + f.l + "일" +
            (f.w ? " · 주말 포함" : "") + (f.h ? " · 공휴일 포함" : "") + "</strong></div>"
          : "") +
        '<div class="d-kv"><span>수하물</span><strong>' + esc(bagLine) + "</strong></div>";
    }
    main += "</div>";

    var body = main;

    // airmoa가 이 달 최저면 그 달 다른 최저 날짜 TOP 3 (뜨자고가 이긴 달이면 다른 날짜를 보여 주지 않음)
    if (w.src === "airmoa") {
      var entry = dest.m[w.month];
      var top = (entry && entry.t) || [];
      if (top.length > 1) {
        body += '<div class="d-box"><h3>' + esc(monthShort(w.month)) + " 다른 최저 날짜</h3>" +
          top.map(function (t) {
            var td = discOf(t);
            return '<div class="t-row"><span class="t-left"><b>' + esc(dateRangeShort(t.d, t.r)) +
              (t.nt ? " (" + t.nt + "박)" : "") + "</b> · " + esc(koAirline(t.a)) +
              (td != null && td > 0 ? " · " + td + "%↓" : "") + "</span>" +
              '<span class="t-price">' + won(t.p) + "</span></div>";
          }).join("") + "</div>";
      }
    }

    // 월별 최저가 (airmoa + 그 달 뜨자고를 비교한 최저가 · 탭하면 그 달로 이동)
    var ms = monthsOf(dest);
    if (ms.length > 1) {
      var grid = '<div class="d-box"><h3>월별 최저가 · ' + ms.length + "개월</h3><div class=\"m-grid\">";
      ms.forEach(function (mo) {
        var mw = winnerOf(dest, mo);
        var mp = mw ? mw.price : dest.m[mo].t[0].p;
        grid += '<button type="button" class="m-cell' + (mo === w.month ? " active" : "") +
          '" data-m="' + esc(mo) + '"><span>' + esc(monthShort(mo)) + "</span><strong>" + won(mp) + "</strong></button>";
      });
      grid += "</div>";
      if (ms.length <= 6) {
        grid += '<p class="d-note">이 도시는 수집 데이터가 ' + ms.length + "개월(" +
          esc(ms.map(monthShort).join(", ")) + ")뿐이에요.</p>";
      }
      grid += "</div>";
      body += grid;
    }

    document.getElementById("detailBody").innerHTML = body;

    var linksEl = document.getElementById("detailLinks");
    var srcEl = document.getElementById("sheetSrc");
    if (w.src === "tteujago") {
      var dUrl = w.deal.url || TT.source || "https://tteujago.co.kr/ttang.php";
      linksEl.className = "book-links single";
      linksEl.innerHTML = '<a class="bk-btn primary" href="' + esc(dUrl) + '" target="_blank" rel="noopener">뜨자고에서 보기</a>';
      if (srcEl) srcEl.textContent = "뜨자고 땡처리 페이지로 이동합니다 · 가격은 사이트에서 최신값을 확인하세요";
    } else {
      linksEl.className = "book-links";
      linksEl.innerHTML = bookingLinks(w.fare, code);
      if (srcEl) srcEl.textContent = "예약 링크는 선택한 최저가의 공항·날짜로 자동 조립됩니다 · 가격은 사이트에서 최신값을 확인하세요";
    }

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
