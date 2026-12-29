#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""뜨자고(tteujago.co.kr/ttang.php) 땡처리 + airmoa.kr 월별 ICN 직항 특가를 data.js에 반영.

- 표준 라이브러리만 사용합니다.
- data.js에는 자동 갱신 데이터만 담습니다: `meta` · `airmoa` · `tteujago` (고정 스냅샷 없음).
- 두 소스를 각각 독립적으로 수집합니다. 한쪽이 실패하면 그 소스의 기존 값은 그대로 두고 다른 쪽만 갱신합니다.
  · 뜨자고: `meta.tteujagoCheckedAt`, 그리고 ICN 직항 전체 목록 `tteujago.deals`
  · airmoa: `airmoa` 객체 (월별·권역별 ICN 직항 특가 집계 — scripts/fetch_airmoa.py)
- 뜨자고: 네트워크 실패, 파싱 0건, airmoa 도시와 매칭 0건이면 뜨자고 필드를 건드리지 않습니다.
- airmoa: 파일 하나라도 못 받거나 유효 행이 너무 적으면 `airmoa`를 건드리지 않습니다.
- 둘 다 실패하면 data.js를 덮어쓰지 않고 오류로 끝납니다.
- `--history data/history.json`을 주면 그날 화면에 보이는 자동 갱신 값(airmoa 도시별 최저가 + 뜨자고 땡처리)을
  하루 1줄로 남깁니다. 며칠이 쌓이면 그 기록만으로 도시별 중앙값·오늘 차이를 계산할 수 있습니다.
  기록은 data.js를 쓴 뒤에만 남기며, 기록 실패는 경고로만 끝나고 data.js는 그대로 유지됩니다.

사용법:
  python3 scripts/update_tteujago.py            # 실제 갱신 (뜨자고 + airmoa)
  python3 scripts/update_tteujago.py --dry-run  # 변경 미리보기만 (data.js 쓰지 않음)
  python3 scripts/update_tteujago.py --dry-run --input sample.html   # 로컬 HTML로 파싱 테스트
  python3 scripts/update_tteujago.py --airmoa-cache data/airmoa-cache # airmoa를 로컬 캐시로 테스트
  python3 scripts/update_tteujago.py --data data.js --today 2026-12-28
  python3 scripts/update_tteujago.py --history data/history.json     # 오늘 값 1줄 누적
  python3 scripts/update_tteujago.py --history-report data/history.json  # 쌓인 기록 요약만 출력
"""
import argparse
import datetime as _dt
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

try:
    from fetch_airmoa import build_airmoa_payload, AirMoaError
except ImportError:  # 패키지로 import 할 때 (python3 -m scripts.update_tteujago 등)
    from scripts.fetch_airmoa import build_airmoa_payload, AirMoaError

SOURCE_URL = "https://tteujago.co.kr/ttang.php"
DEFAULT_DATA = Path(__file__).resolve().parent.parent / "data.js"
DEFAULT_HISTORY = Path(__file__).resolve().parent.parent / "data" / "history.json"
HISTORY_KEEP_DAYS = 90
HISTORY_MIN_DAYS_FOR_MEDIAN = 7
HISTORY_VERSION = 2
KST = _dt.timezone(_dt.timedelta(hours=9))
USER_AGENT = "Mozilla/5.0 (compatible; icn-flights-tteujago-updater/1.0; +https://tteujago.co.kr/ttang.php)"

ANCHOR_RE = re.compile(r"<a\b([^>]*)>(.*?)</a>", re.S | re.I)
ATTR_CLASS_RE = re.compile(r'class="([^"]*)"', re.I)
ATTR_HREF_RE = re.compile(r'href="([^"]*)"', re.I)
ROUTE_RE = re.compile(r"route=([A-Z]{3})-([A-Z]{3})\b")
SMALL_CODE_RE = re.compile(r"<small>\s*([A-Z]{3})\s*</small>")
NAME_RE = re.compile(r'<span class="name"[^>]*>(.*?)</span>', re.S | re.I)
META_RE = re.compile(r'<span class="meta"[^>]*>(.*?)</span>', re.S | re.I)
PRICE_RE = re.compile(r'<span class="tt-price[^"]*"[^>]*>(.*?)</span>', re.S | re.I)
PCT_RE = re.compile(r'<span class="tt-pct"[^>]*>(.*?)</span>', re.S | re.I)
DEPART_RE = re.compile(r"(\d{1,2}/\d{1,2})\s*출발부터")
PRICE_NUM_RE = re.compile(r"([\d,]+)\s*원")
TAG_RE = re.compile(r"<[^>]+>")
DATA_JSON_RE = re.compile(r"window\.ICN_FLIGHTS_DATA\s*=\s*(\{.*\})\s*;\s*$", re.S)


class UpdateError(Exception):
    """안전하게 중단해야 하는 오류 (data.js를 쓰지 않음)."""


def _text(html_fragment):
    """태그를 제거하고 연속 공백을 정리한 순수 텍스트."""
    import html as _html
    return " ".join(_html.unescape(TAG_RE.sub(" ", html_fragment)).split())


def parse_tteujago_routes(html):
    """뜨자고 목록 HTML에서 `인천 ICN → ...` 직항 노선을 파싱해 돌려준다.

    반환: { 'CTS': { priceKrw, note, url, name, depart, dealCount, pct }, ... }
    """
    routes = {}
    if not html:
        return routes
    for m in ANCHOR_RE.finditer(html):
        attrs, body = m.group(1), m.group(2)
        cm = ATTR_CLASS_RE.search(attrs)
        if not cm or "tt-route" not in cm.group(1).split():
            continue
        hm = ATTR_HREF_RE.search(attrs)
        if not hm:
            continue
        href = hm.group(1).replace("&amp;", "&")
        rm = ROUTE_RE.search(href)
        if not rm:
            continue
        origin, dest = rm.group(1), rm.group(2)
        if origin != "ICN":
            continue

        name_m = NAME_RE.search(body)
        name_html = name_m.group(1) if name_m else ""
        small_codes = SMALL_CODE_RE.findall(name_html)
        if small_codes and (len(small_codes) < 2 or small_codes[0] != "ICN" or small_codes[1] != dest):
            # 링크 코드와 표시 이름이 어긋나면 잘못 읽은 것으로 보고 건너뛴다.
            continue
        name = _text(name_html)

        meta_m = META_RE.search(body)
        meta = _text(meta_m.group(1)) if meta_m else ""
        # 직항 땡처리만 대상 (경유 노선은 건너뜀)
        if not meta.startswith("직항"):
            continue

        price_m = PRICE_RE.search(body)
        if not price_m:
            continue
        price_num = PRICE_NUM_RE.search(_text(price_m.group(1)))
        if not price_num:
            continue
        try:
            price_krw = int(price_num.group(1).replace(",", ""))
        except ValueError:
            continue
        if price_krw <= 0:
            continue

        depart_m = DEPART_RE.search(meta)
        depart = depart_m.group(1) if depart_m else ""
        deal_m = re.search(r"싼 날짜\s*(\d+)\s*개", meta)
        deal_count = int(deal_m.group(1)) if deal_m else None
        pct_m = PCT_RE.search(body)
        pct = _text(pct_m.group(1)) if pct_m else ""

        parts = []
        if depart:
            parts.append(depart + " 출발~")
        parts.append("직항")
        if pct:
            parts.append(pct)
        note = " · ".join(parts)

        routes[dest] = {
            "priceKrw": price_krw,
            "note": note,
            "url": href if href.startswith("http") else SOURCE_URL + "?route=ICN-" + dest,
            "name": name,
            "depart": depart,
            "dealCount": deal_count,
            "pct": pct,
        }
    return routes


def load_data_js(path):
    """data.js를 읽어 (원문, JSON 시작/끝 위치, 파싱된 dict)를 돌려준다."""
    try:
        src = path.read_text(encoding="utf-8")
    except OSError as e:
        raise UpdateError("data.js를 읽을 수 없습니다: %s (%s)" % (path, e))
    m = DATA_JSON_RE.search(src)
    if not m:
        raise UpdateError("data.js에서 window.ICN_FLIGHTS_DATA = {...}; 를 찾지 못했습니다.")
    try:
        data = json.loads(m.group(1))
    except ValueError as e:
        raise UpdateError("data.js JSON 파싱 실패: %s" % e)
    if not isinstance(data, dict) or not isinstance(data.get("airmoa"), dict) or not data["airmoa"].get("dests"):
        raise UpdateError("data.js에 airmoa 데이터가 없습니다.")
    return src, m, data


def airmoa_code_map(data):
    """airmoa 도시들의 공항 코드 -> 도시명."""
    out = {}
    for dest in (data.get("airmoa") or {}).get("dests", []):
        for code in dest.get("codes") or []:
            out[str(code).upper()] = dest.get("city") or ""
    return out


def apply_updates(data, parsed, today):
    """meta.tteujagoCheckedAt를 갱신하고 airmoa 도시와 코드가 맞는 땡처리 목록을 돌려준다."""
    code_map = airmoa_code_map(data)
    matched = []
    for code in sorted(parsed):
        if code in code_map:
            hit = parsed[code]
            matched.append((code_map[code], code, int(hit["priceKrw"]), hit["note"]))
    data.setdefault("meta", {})["tteujagoCheckedAt"] = today
    return matched, []


def build_tteujago_store(parsed, today):
    """뜨자고 ICN 직항 전체 목록을 data.js의 tteujago.deals에 넣을 형태로 정리한다."""
    deals = {}
    for code, hit in parsed.items():
        deals[code] = {
            "priceKrw": int(hit["priceKrw"]),
            "note": hit.get("note", ""),
            "url": hit.get("url", ""),
            "name": hit.get("name", ""),
            "depart": hit.get("depart", ""),
            "dealCount": hit.get("dealCount"),
            "pct": hit.get("pct", ""),
            "checkedAt": today,
        }
    return {"checkedAt": today, "source": SOURCE_URL, "count": len(deals), "deals": deals}


def render_data_js(prefix, data, suffix):
    """meta는 읽기 좋게 들여쓰고, 큰 airmoa·tteujago 집계는 한 줄로 압축해 모바일 로딩을 가볍게 한다."""
    lines = ["{"]
    keys = list(data.keys())
    for i, k in enumerate(keys):
        comma = "," if i < len(keys) - 1 else ""
        key_js = json.dumps(k, ensure_ascii=False)
        if k in ("airmoa", "tteujago"):
            body = json.dumps(data[k], ensure_ascii=False, separators=(",", ":"))
            lines.append("  %s: %s%s" % (key_js, body, comma))
        else:
            body = json.dumps(data[k], ensure_ascii=False, indent=2)
            body = "\n".join(("  " + ln) if j > 0 else ln for j, ln in enumerate(body.split("\n")))
            lines.append("  %s: %s%s" % (key_js, body, comma))
    lines.append("}")
    return prefix + "\n".join(lines) + suffix


# ---------------------------------------------------------------- daily history
def history_entry(data):
    """그날 화면에 보이는 자동 갱신 값만 기록한다 (airmoa 도시별 최저가 + 뜨자고 땡처리 가격).

    확인하지 못한 값은 넣지 않는다. 계산·추정값은 넣지 않는다.
    """
    day = {}
    for dest in (data.get("airmoa") or {}).get("dests", []):
        best = None
        best_code = ""
        for entry in (dest.get("m") or {}).values():
            fares = (entry or {}).get("t") or []
            if not fares:
                continue
            f = fares[0]
            p = f.get("p")
            if not isinstance(p, int):
                continue
            if best is None or p < best:
                best = p
                best_code = str(f.get("c") or "").upper()
        code = best_code or str((dest.get("codes") or [""])[0] or "").upper()
        if best is None or not code:
            continue
        day["ICN-" + code] = {"airmoaKrw": best}
    deals = (data.get("tteujago") or {}).get("deals") or {}
    for code, deal in deals.items():
        key = "ICN-" + str(code).upper()
        p = deal.get("priceKrw")
        if isinstance(p, int) and key in day:
            day[key]["tteujagoKrw"] = p
    return day


def load_history(path):
    """history.json을 읽는다. 없으면 새 구조, 깨져 있으면 UpdateError."""
    path = Path(path)
    if not path.exists():
        return {"version": HISTORY_VERSION, "updatedAt": "", "days": {}}
    try:
        store = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise UpdateError("history.json을 읽을 수 없습니다: %s (%s)" % (path, e))
    if not isinstance(store, dict) or not isinstance(store.get("days"), dict):
        raise UpdateError("history.json 구조가 예상과 다릅니다: %s" % path)
    store.setdefault("version", HISTORY_VERSION)
    return store


def append_history(path, data, today, out=sys.stdout):
    """오늘 값을 하루 1줄로 남긴다 (같은 날짜는 덮어씀 · 오래된 날짜는 잘라냄)."""
    store = load_history(path)
    entry = history_entry(data)
    if not entry:
        raise UpdateError("기록할 가격이 없습니다 (airmoa.dests 확인).")
    store["days"][today] = entry
    days = sorted(store["days"])
    if len(days) > HISTORY_KEEP_DAYS:
        for old in days[: len(days) - HISTORY_KEEP_DAYS]:
            del store["days"][old]
        days = sorted(store["days"])
    store["version"] = HISTORY_VERSION
    store["updatedAt"] = today
    store["routeCount"] = len(entry)
    text = json.dumps({k: store[k] for k in ("version", "updatedAt", "routeCount", "days")},
                      ensure_ascii=False, indent=2, sort_keys=False) + "\n"
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    _write_atomic(path, text)
    print("[update_tteujago] history: %s (%d일 누적 · %d개 노선)" % (path, len(days), len(entry)), file=out)
    return store


def summarize_history(store, min_days=HISTORY_MIN_DAYS_FOR_MEDIAN):
    """쌓인 기록으로 노선별 중앙값과 오늘 차이(%)를 계산한다.

    min_days 미만이면 아무것도 계산하지 않는다(추정 금지).
    """
    days = sorted(store.get("days", {}))
    if len(days) < min_days:
        return {"days": len(days), "ready": False, "routes": []}
    today = days[-1]
    rows = []
    for code in sorted(store["days"][today]):
        series = [store["days"][d][code]["airmoaKrw"] for d in days if code in store["days"][d]
                  and isinstance(store["days"][d][code].get("airmoaKrw"), int)]
        if len(series) < min_days:
            continue
        series_sorted = sorted(series)
        n = len(series_sorted)
        median = series_sorted[n // 2] if n % 2 else (series_sorted[n // 2 - 1] + series_sorted[n // 2]) / 2.0
        cur = series[-1]
        delta = None
        if median:
            delta = round((cur - median) / median * 100.0, 1)
        rows.append({"route": code, "today": cur, "median": median, "deltaPct": delta, "days": n})
    return {"days": len(days), "ready": True, "today": today, "routes": rows}


def fetch_html(url=SOURCE_URL, timeout=20.0):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "ko-KR,ko;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
    return raw.decode(charset, errors="replace")


def _write_atomic(path, text):
    fd, tmp = tempfile.mkstemp(prefix=".data-js-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        try:
            os.chmod(tmp, 0o644)
        except OSError:
            pass
        os.replace(tmp, str(path))
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def run(dry_run=False, input_path=None, data_path=DEFAULT_DATA, today=None, timeout=20.0, out=sys.stdout,
        url=SOURCE_URL, history_path=None, airmoa_cache=None, skip_airmoa=False, skip_tteujago=False):
    today = today or _dt.datetime.now(_dt.timezone.utc).astimezone(KST).date().isoformat()
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", today):
        raise UpdateError("--today 는 YYYY-MM-DD 형식이어야 합니다: %r" % (today,))

    src, m, data = load_data_js(Path(data_path))
    warnings = []
    tt_ok = False
    am_ok = False
    matched, removed = [], []

    # 1) 뜨자고 땡처리 — 실패해도 기존 tteujago 값을 그대로 두고 airmoa는 계속 진행한다.
    if not skip_tteujago:
        try:
            if input_path is not None:
                try:
                    html = Path(input_path).read_text(encoding="utf-8")
                except OSError as e:
                    raise UpdateError("입력 HTML을 읽을 수 없습니다: %s (%s)" % (input_path, e))
                source_label = "file:%s" % input_path
            else:
                try:
                    html = fetch_html(url, timeout=timeout)
                except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError, ValueError) as e:
                    raise UpdateError("뜨자고 페이지를 가져오지 못했습니다: %s" % e)
                source_label = url

            parsed = parse_tteujago_routes(html)
            if not parsed:
                raise UpdateError(
                    "인천 ICN 출발 직항 땡처리 노선을 0건 파싱했습니다. 페이지 구조가 바뀌었을 수 있어 "
                    "기존 tteujago 값을 그대로 둡니다."
                )
            code_map = airmoa_code_map(data)
            if not any(code in code_map for code in parsed):
                raise UpdateError(
                    "뜨자고에서 ICN 직항 %d개 노선을 찾았지만 airmoa 도시와 매칭이 0건입니다. "
                    "기존 tteujago 값을 그대로 둡니다." % len(parsed)
                )
            matched, removed = apply_updates(data, parsed, today)
            data["tteujago"] = build_tteujago_store(parsed, today)
            tt_ok = True

            print("[update_tteujago] tteujago source: %s" % source_label, file=out)
            print("[update_tteujago] tteujago parsed ICN direct routes: %d · airmoa cities matched: %d"
                  % (len(parsed), len(matched)), file=out)
            for city, code, price, note in matched:
                print("  - %s (%s)  %s원  (%s)" % (city, code, format(price, ","), note), file=out)
        except UpdateError as e:
            warnings.append("tteujago: %s" % e)
            print("[update_tteujago] WARN tteujago: %s" % e, file=out)

    # 2) airmoa.kr — 월별·권역별 ICN 직항 특가 집계
    if not skip_airmoa:
        try:
            payload = build_airmoa_payload(today, timeout=timeout, cache_dir=airmoa_cache, out=out)
            data["airmoa"] = payload
            am_ok = True
            print("[update_tteujago] airmoa updatedAt: %s · dests %d · months %d"
                  % (payload.get("updatedAt") or "-", len(payload.get("dests", [])),
                     len(payload.get("months", []))), file=out)
        except (AirMoaError, ValueError, OSError) as e:
            warnings.append("airmoa: %s" % e)
            print("[update_tteujago] WARN airmoa: %s" % e, file=out)

    if not (tt_ok or am_ok) and not (skip_airmoa and skip_tteujago):
        raise UpdateError("모든 소스를 갱신하지 못했습니다 — " + " / ".join(warnings))

    prefix, suffix = src[: m.start(1)], src[m.end(1):]
    new_src = render_data_js(prefix, data, suffix)
    changed = new_src != src

    print("[update_tteujago] date: %s (KST)" % today, file=out)
    print("[update_tteujago] data.js %s (%d -> %d bytes)"
          % ("would change" if changed else "unchanged", len(src.encode("utf-8")), len(new_src.encode("utf-8"))), file=out)

    if dry_run:
        print("[update_tteujago] DRY-RUN: data.js not written", file=out)
        return {"changed": changed, "matched": matched, "removed": removed,
                "written": False, "history": None, "airmoa": am_ok, "tteujago": tt_ok, "warnings": warnings}

    if not changed:
        print("[update_tteujago] nothing to write", file=out)
        written = False
    else:
        _write_atomic(Path(data_path), new_src)
        print("[update_tteujago] wrote %s" % data_path, file=out)
        written = True

    # data.js를 쓴 뒤에만 하루 기록을 남긴다. 기록 실패는 경고로만 끝난다.
    history = None
    if history_path:
        if tt_ok:
            try:
                history = append_history(Path(history_path), data, today, out=out)
            except UpdateError as e:
                print("[update_tteujago] WARN: history 기록을 건너뜁니다: %s" % e, file=out)
                history = None
        else:
            print("[update_tteujago] WARN: tteujago 갱신에 실패해 history 기록을 건너뜁니다.", file=out)
    return {"changed": changed, "matched": matched, "removed": removed,
            "written": written, "history": history, "airmoa": am_ok, "tteujago": tt_ok, "warnings": warnings}


def main(argv=None):
    ap = argparse.ArgumentParser(description="뜨자고 ICN 직항 땡처리 가격을 data.js에 반영")
    ap.add_argument("--dry-run", action="store_true", help="data.js에 쓰지 않고 변경 예정만 출력")
    ap.add_argument("--input", default=None, help="네트워크 대신 읽을 로컬 HTML 파일 (파싱 테스트용)")
    ap.add_argument("--data", default=str(DEFAULT_DATA), help="갱신할 data.js 경로 (기본: 저장소 루트 data.js)")
    ap.add_argument("--today", default=None, help="기준일 YYYY-MM-DD (기본: 한국 시간 오늘)")
    ap.add_argument("--timeout", type=float, default=20.0, help="HTTP 타임아웃(초)")
    ap.add_argument("--url", default=SOURCE_URL, help="가져올 목록 URL (기본: 뜨자고 ttang.php)")
    ap.add_argument("--history", default=None,
                    help="그날 값을 하루 1줄로 누적할 history.json 경로 (예: data/history.json)")
    ap.add_argument("--history-report", default=None,
                    help="쌓인 history.json의 노선별 중앙값·오늘 차이를 출력만 함 (7일 이상)")
    ap.add_argument("--airmoa-cache", default=None,
                    help="airmoa 월 파일을 네트워크 대신 읽을 로컬 캐시 폴더 (테스트용)")
    ap.add_argument("--skip-airmoa", action="store_true", help="airmoa.kr 수집을 건너뛰고 기존 airmoa 데이터 유지")
    ap.add_argument("--skip-tteujago", action="store_true", help="뜨자고 수집을 건너뛰고 기존 tteujago 데이터 유지")
    args = ap.parse_args(argv)

    if args.history_report:
        try:
            store = load_history(Path(args.history_report))
        except UpdateError as e:
            print("[update_tteujago] ABORT: %s" % e, file=sys.stderr)
            return 2
        report = summarize_history(store)
        print("[update_tteujago] history report: %d일 누적" % report["days"])
        if not report["ready"]:
            print("[update_tteujago] %d일 이상 쌓이면 중앙값을 계산합니다 (지금은 계산하지 않음)"
                  % HISTORY_MIN_DAYS_FOR_MEDIAN)
            return 0
        print("[update_tteujago] 기준일: %s" % report["today"])
        for row in report["routes"]:
            delta = "—" if row["deltaPct"] is None else "%+.1f%%" % row["deltaPct"]
            print("  - ICN-%-3s 오늘 %s원 · 중앙값 %s원 · %s (%d일)"
                  % (row["route"], format(row["today"], ","),
                     format(int(row["median"]), ","), delta, row["days"]))
        return 0

    try:
        run(dry_run=args.dry_run, input_path=args.input, data_path=Path(args.data),
            today=args.today, timeout=args.timeout, url=args.url,
            history_path=Path(args.history) if args.history else None,
            airmoa_cache=args.airmoa_cache, skip_airmoa=args.skip_airmoa,
            skip_tteujago=args.skip_tteujago)
    except UpdateError as e:
        print("[update_tteujago] ABORT: %s" % e, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
