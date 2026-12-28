/* ICN Flightboard Preview — Spotless Bottom Sheet JS */
(function () {
  var data = window.ICN_FLIGHTS_DATA;
  var routes = (data && data.routes) || [];
  var state = { filter: "all", sort: "price", bag: "none" };
  var FLAGS = {
    "일본": "🇯🇵", "대만": "🇹🇼", "홍콩": "🇭🇰", "태국": "🇹🇭",
    "베트남": "🇻🇳", "싱가포르": "🇸🇬", "인도네시아": "🇮🇩",
    "프랑스": "🇫🇷", "영국": "🇬🇧", "이탈리아": "🇮🇹",
    "미국": "🇺🇸", "호주": "🇦🇺"
  };
  var AIRLINE_KO = { "Trinity Airways": "트리니티항공", "T'way Air": "트리니티항공", "Tigerair Taiwan": "타이거항공" };
  function koAirline(n) { return AIRLINE_KO[n] || n || "-"; }
  function won(n) { return n == null ? "링크 확인" : Math.round(n).toLocaleString("ko-KR") + "원"; }
  function parseDur(str) {
    if (!str) return 9999;
    return Number((str.match(/(\d+)\s*시간/) || [])[1] || 0) * 60 + Number((str.match(/(\d+)\s*분/) || [])[1] || 0);
  }
  function shortDates(s, td) {
    if (!s) return td || "";
    var p = s.split("~").map(function (x) { return x.trim(); });
    if (p.length !== 2) return s;
    function fmt(dt) { var m = dt.match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? Number(m[1]) + "/" + Number(m[2]) : dt; }
    var n = (td || "").match(/(\d+박)/);
    return fmt(p[0]) + "~" + fmt(p[1]) + (n ? " (" + n[1] + ")" : "");
  }
  function has15(r) {
    var a = koAirline(r.airline);
    return !["제주항공", "트리니티항공", "피치항공", "타이거항공", "홍콩 익스프레스항공", "비엣젯항공"].some(function (x) { return a.indexOf(x) >= 0; });
  }
  function bagAdd(r) {
    if (state.bag === "none" || has15(r)) return 0;
    var ow = (r.region === "일본") ? 40000 : 60000;
    if (koAirline(r.airline).indexOf("피치") >= 0) ow = 50000;
    return state.bag === "oneway" ? ow : ow * 2;
  }
  function effPrice(r) { return r.priceKrw == null ? 99999999 : r.priceKrw + bagAdd(r); }
  function discPct(r) {
    if (!r.tteujago || !r.tteujago.note) return 0;
    var m = r.tteujago.note.match(/(\d+)%\s*↓/);
    return m ? Number(m[1]) : 0;
  }
  function match(r) {
    if (state.filter === "deal") return Boolean(r.tteujago && r.tteujago.priceKrw);
    if (state.filter === "direct") return r.stops === 0;
    if (state.filter === "bag15") return has15(r);
    return true;
  }

  function render() {
    var list = routes.filter(match).slice().sort(function (a, b) {
      if (state.sort === "duration") return parseDur(a.duration) - parseDur(b.duration);
      if (state.sort === "discount") return discPct(b) - discPct(a) || effPrice(a) - effPrice(b);
      return effPrice(a) - effPrice(b);
    });
    var root = document.getElementById("routeList");
    var minP = list.length ? Math.min.apply(null, list.map(effPrice)) : 0;
    root.innerHTML = list.map(function (r) {
      var p = effPrice(r), add = bagAdd(r), inc = has15(r);
      var bagNote = inc ? '<div class="r-bag-note inc">15kg 포함 추정</div>'
        : (add > 0 ? '<div class="r-bag-note">+' + Math.round(add / 10000) + '만 추정</div>' : '<div class="r-bag-note">위탁 별도</div>');
      var stopChip = r.stops === 0 ? '<span class="r-chip direct">직항</span>' : '<span class="r-chip stop">' + r.stops + '회 경유</span>';
      var dealHtml = "";
      if (r.tteujago && r.tteujago.priceKrw) {
        var cheaper = r.priceKrw != null && r.tteujago.priceKrw < r.priceKrw;
        var pct = discPct(r);
        dealHtml = '<div class="deal-row" data-open="' + r.id + '">' +
          '<span class="deal-left"><span class="deal-badge">' + (cheaper ? "더 쌈 · 뜨자고" : "뜨자고 땡처리") + '</span>' +
          '<span>' + (pct ? '최대 ' + pct + '%↓ · ' : '') + '통상 15kg 포함</span></span>' +
          '<span class="deal-price">' + won(r.tteujago.priceKrw) + '</span></div>';
      }
      return '<div class="route-group"><button type="button" class="route-row" data-open="' + r.id + '">' +
        '<div class="r-dest"><div class="r-top"><span class="r-flag">' + (FLAGS[r.country] || "🌍") + '</span>' +
        '<span class="r-code">' + r.airport + '</span><span class="r-city">' + r.city + '</span></div>' +
        '<div class="r-dates">' + shortDates(r.sampleDates, r.tripDays) + ' · ' + koAirline(r.airline) + '</div></div>' +
        '<div class="r-meta">' + stopChip + '<span class="r-dur">' + (r.duration || '-') + '</span></div>' +
        '<div class="r-price-col"><div class="r-price' + (p === minP && list.length > 1 ? ' best' : '') + '">' + won(p) + '</div>' + bagNote + '</div>' +
        '</button>' + dealHtml + '</div>';
    }).join("");
    root.querySelectorAll("[data-open]").forEach(function (el) {
      el.addEventListener("click", function () { openDetail(el.getAttribute("data-open")); });
    });
  }

  function openDetail(id) {
    var r = routes.find(function (x) { return x.id === id; });
    if (!r) return;
    document.getElementById("dSub").textContent = "ICN → " + r.airport + " · " + (r.country || r.region);
    document.getElementById("dTitle").textContent = (FLAGS[r.country] || "🌍") + " " + r.city + " 왕복";
    var add = bagAdd(r);
    var body = '<div class="d-box">' +
      '<div class="d-kv"><span>Google Flights 최저가</span><strong>' + won(r.priceKrw) + '</strong></div>' +
      '<div class="d-kv"><span>현재 수하물 반영가</span><strong>' + won(effPrice(r)) + (add ? ' (+' + won(add) + ')' : '') + '</strong></div>' +
      '<div class="d-kv"><span>항공사 · 운항</span><strong>' + koAirline(r.airline) + ' · ' + (r.stops === 0 ? '직항' : r.stops + '회 경유') + '</strong></div>' +
      '<div class="d-kv"><span>일정 · 비행시간</span><strong>' + shortDates(r.sampleDates, r.tripDays) + ' · ' + (r.duration || '-') + '</strong></div>' +
      '<div class="d-kv"><span>수하물</span><strong>' + (has15(r) ? '15kg 포함 추정' : '위탁 별도 확인') + '</strong></div>' +
      (r.decisionNote ? '<p class="d-note">' + r.decisionNote + '</p>' : '') + '</div>';
    if (r.tteujago && r.tteujago.priceKrw) {
      body += '<div class="d-box amber"><div class="d-kv"><span>🔥 뜨자고 직항 땡처리</span><strong>' + won(r.tteujago.priceKrw) + '</strong></div>' +
        '<p class="d-note">' + (r.tteujago.note || '통상 15kg 포함 확인') + '</p></div>';
    }
    if (r.direct && r.direct.priceKrw) {
      body += '<div class="d-box"><div class="d-kv"><span>직항 대안</span><strong>' + won(r.direct.priceKrw) + '</strong></div>' +
        '<p class="d-note">' + koAirline(r.direct.airline) + ' · ' + (r.direct.duration || '') + '</p></div>';
    }
    document.getElementById("detailBody").innerHTML = body;
    document.querySelectorAll(".static-links").forEach(function (el) { el.classList.toggle("show", el.getAttribute("data-route") === id); });
    document.getElementById("modalBg").hidden = false;
    document.getElementById("detailSheet").hidden = false;
  }
  function closeDetail() {
    document.getElementById("modalBg").hidden = true;
    document.getElementById("detailSheet").hidden = true;
  }
  document.getElementById("modalBg").addEventListener("click", closeDetail);
  document.getElementById("detailClose").addEventListener("click", closeDetail);
  document.querySelectorAll(".f-tab").forEach(function (b) {
    b.addEventListener("click", function () { state.filter = b.getAttribute("data-filter"); document.querySelectorAll(".f-tab").forEach(function (x) { x.classList.toggle("active", x === b); }); render(); });
  });
  document.querySelectorAll(".s-pill").forEach(function (b) {
    b.addEventListener("click", function () { state.sort = b.getAttribute("data-sort"); document.querySelectorAll(".s-pill").forEach(function (x) { x.classList.toggle("active", x === b); }); render(); });
  });
  document.querySelectorAll(".b-pill").forEach(function (b) {
    b.addEventListener("click", function () { state.bag = b.getAttribute("data-bag"); document.querySelectorAll(".b-pill").forEach(function (x) { x.classList.toggle("active", x === b); }); render(); });
  });
  document.getElementById("cntAll").textContent = String(routes.length);
  document.getElementById("cntDeal").textContent = String(routes.filter(function (r) { return r.tteujago && r.tteujago.priceKrw; }).length);
  document.getElementById("cntDirect").textContent = String(routes.filter(function (r) { return r.stops === 0; }).length);
  document.getElementById("cntBag").textContent = String(routes.filter(has15).length);
  render();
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
