#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""airmoa.kr(data/ai/index.json)에서 인천(ICN) 출발 왕복 특가를 모아 월별·도시별로 집계한다.

- 표준 라이브러리만 사용합니다.
- 이 모듈은 data.js의 `airmoa` 객체에 들어갈 dict만 만듭니다. (파일 쓰기는 update_tteujago.py가 합니다.)
- 필터: departure_airport == "ICN", price > 0, code 3글자, dep/ret 날짜 유효 & ret > dep,
  nights > 0, 출발일 >= 오늘(KST 기준 --today).
- 지역: index.json 파일의 region을 그대로 씁니다. region이 빈 파일 3건(아시가바트)은
  서아시아(중앙아시아)로 분류합니다.
- 도시명: airmoa가 같은 도시를 두 이름으로 적은 '선양'(1건)은 다수 표기인 '심양'으로 통일합니다.
- 집계: (도시, 출발월)별로 가장 싼 날짜 1건 + 다음으로 싼 출발 날짜 top 3
  (같은 출발일은 가장 싼 한 건만) — 13,000행 원본을 통째로 싣지 않기 위해서입니다.
- 실패(파일 하나라도 못 받음 / 유효 행이 너무 적음)하면 AirMoaError를 던져 기존 airmoa 데이터를 지킵니다.
"""
import datetime as _dt
import json
import os
import re
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

INDEX_URL = "https://www.airmoa.kr/data/ai/index.json"
USER_AGENT = "Mozilla/5.0 (compatible; icn-flights-airmoa-updater/1.0; +https://icn-flightboard.github.io/)"
MIN_ICN_ROWS = 500          # 이보다 적으면 파싱/구조가 바뀐 것으로 보고 중단
FETCH_WORKERS = 6
FETCH_RETRIES = 3

# 화면 권역 칩 순서 (앞쪽부터). airmoa에 없는 권역이 뒤에 새로 생기면 그대로 뒤에 붙입니다.
REGION_ORDER = ["일본", "동남아", "중국", "미주", "유럽", "오세아니아", "서아시아", "남태평양", "중동"]
# airmoa index의 region이 빈 값인 파일(투르크메니스탄 아시가바트 3건)의 분류
REGION_FALLBACK = {"": "서아시아"}
# airmoa 표기 흔들림 정리 (다수 표기로 통일)
CITY_ALIASES = {"선양": "심양"}
CODE_RE = re.compile(r"^[A-Z]{3}$")


class AirMoaError(Exception):
    """airmoa 갱신을 안전하게 건너뛰어야 하는 오류 (기존 airmoa 데이터 유지)."""


def _fetch_bytes(url, timeout=20.0, retries=FETCH_RETRIES):
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept": "application/json,text/plain,*/*",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError, ValueError) as e:
            last = e
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
    raise AirMoaError("요청 실패: %s (%s)" % (url, last))


def _load_json(url, timeout=20.0, cache_path=None):
    if cache_path is not None:
        try:
            return json.loads(Path(cache_path).read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            raise AirMoaError("캐시 파일을 읽지 못했습니다: %s (%s)" % (cache_path, e))
    raw = _fetch_bytes(url, timeout=timeout)
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError) as e:
        raise AirMoaError("JSON 파싱 실패: %s (%s)" % (url, e))


def _to_int(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return None


def _parse_date(s):
    if not isinstance(s, str):
        return None
    try:
        return _dt.date.fromisoformat(s.strip())
    except ValueError:
        return None


def _compact_fare(row):
    """화면·용량을 위해 짧은 키로 한 건의 운임을 표현한다.

    p: 가격(KRW) · c: 도착 공항 코드 · a: 항공사 · d: 출발일 · r: 귀국일 · nt: 박수
    s: 최저가 출처 · v: 30일 평균가 · x: 평균 대비 % (음수면 평균보다 비쌈)
    l: 필요한 연차 일수 · w: 주말 포함 · h: 공휴일 포함
    """
    fare = {
        "p": row["price"],
        "c": row["code"],
        "a": row["airline"],
        "d": row["dep_date"],
        "r": row["ret_date"],
        "nt": row["nights"],
        "s": row["source"],
    }
    avg = _to_int(row.get("avg_30d"))
    if avg is not None and avg > 0:
        fare["v"] = avg
    disc = _to_int(row.get("discount_pct"))
    if disc is not None:
        fare["x"] = disc
    leave = _to_int(row.get("leave_days"))
    if leave is not None and leave >= 0:
        fare["l"] = leave
    if row.get("weekend"):
        fare["w"] = 1
    if row.get("holiday"):
        fare["h"] = 1
    return fare


def _clean_row(raw, columns, today):
    """원본 행(dict)을 검증해 정리된 dict로 돌려준다. 버리면 None."""
    if not isinstance(raw, dict):
        return None
    # columns 순서와 rows 배열은 dict로 이미 묶여 들어옵니다.
    if str(raw.get("departure_airport") or "").upper() != "ICN":
        return None
    code = str(raw.get("code") or "").upper().strip()
    if not CODE_RE.match(code):
        return None
    city = str(raw.get("destination") or "").strip()
    country = str(raw.get("country") or "").strip()
    if not city or not country:
        return None
    city = CITY_ALIASES.get(city, city)

    dep = _parse_date(raw.get("dep_date"))
    ret = _parse_date(raw.get("ret_date"))
    if not dep or not ret or ret <= dep or dep < today:
        return None

    price = _to_int(raw.get("price"))
    if price is None or price <= 0:
        return None

    nights = _to_int(raw.get("nights"))
    if nights is None or nights <= 0:
        nights = (ret - dep).days
    if nights <= 0:
        return None

    airline = str(raw.get("airline") or "").strip() or "항공사 미상"
    source = str(raw.get("source") or "").strip() or "airmoa"
    return {
        "destination": city,
        "country": country,
        "code": code,
        "dep_date": dep.isoformat(),
        "ret_date": ret.isoformat(),
        "nights": nights,
        "airline": airline,
        "price": price,
        "avg_30d": raw.get("avg_30d"),
        "discount_pct": raw.get("discount_pct"),
        "leave_days": raw.get("leave_days"),
        "weekend": bool(raw.get("weekend")),
        "holiday": bool(raw.get("holiday")),
        "source": source,
    }


def _rows_from_file(payload):
    if not isinstance(payload, dict):
        raise AirMoaError("파일 형식이 올바르지 않습니다.")
    cols = payload.get("columns")
    rows = payload.get("rows")
    if not isinstance(cols, list) or not isinstance(rows, list):
        raise AirMoaError("columns/rows가 없습니다.")
    out = []
    for r in rows:
        if isinstance(r, list) and len(r) == len(cols):
            out.append(dict(zip(cols, r)))
        elif isinstance(r, dict):
            out.append(r)
    return out


def build_airmoa_payload(today, timeout=20.0, cache_dir=None, out=None):
    """airmoa.kr 전체 월 파일을 받아 집계 payload(dict)를 돌려준다.

    cache_dir을 주면 네트워크 대신 cache_dir/index.json 과 cache_dir/files/<파일명>을 읽는다.
    """
    today_s = str(today)
    try:
        today_date = _dt.date.fromisoformat(today_s)
    except ValueError:
        raise AirMoaError("today는 YYYY-MM-DD 형식이어야 합니다: %r" % (today_s,))

    cache_path = Path(cache_dir) if cache_dir else None
    if cache_path is not None:
        index = _load_json(INDEX_URL, cache_path=cache_path / "index.json")
    else:
        index = _load_json(INDEX_URL, timeout=timeout)
    if not isinstance(index, dict) or not isinstance(index.get("files"), list):
        raise AirMoaError("index.json에 files 목록이 없습니다.")
    files = index["files"]
    if not files:
        raise AirMoaError("index.json의 files가 비어 있습니다.")

    def _one(entry):
        name = os.path.basename(str(entry.get("path") or ""))
        url = entry.get("url")
        if cache_path is not None:
            data = _load_json(url, cache_path=cache_path / "files" / name)
        else:
            if not url or not name.endswith(".json"):
                raise AirMoaError("파일 항목이 올바르지 않습니다: %r" % (entry,))
            data = _load_json(url, timeout=timeout)
        region = entry.get("region")
        if region is None:
            region = data.get("region") if isinstance(data, dict) else ""
        region = REGION_FALLBACK.get(region, region) or "기타"
        month = entry.get("month") or (data.get("month") if isinstance(data, dict) else "") or ""
        return name, region, month, _rows_from_file(data)

    results = []
    errors = []
    with ThreadPoolExecutor(max_workers=FETCH_WORKERS) as ex:
        futs = {ex.submit(_one, f): f for f in files}
        for fut in as_completed(futs):
            entry = futs[fut]
            try:
                results.append(fut.result())
            except AirMoaError as e:
                errors.append("%s: %s" % (os.path.basename(str(entry.get("path") or "?")), e))
            except Exception as e:  # noqa: BLE001 — 예상 못 한 파싱 오류도 안전하게 중단
                errors.append("%s: %s" % (os.path.basename(str(entry.get("path") or "?")), e))

    if errors:
        # 파일 하나라도 빠지면 월·도시 커버리지가 줄어드므로 통째로 건너뛴다 (기존 데이터 유지).
        raise AirMoaError("월 파일 %d/%d개를 받지 못했습니다: %s"
                          % (len(errors), len(files), "; ".join(errors[:3])))

    # (country, city) -> 월 -> 행 목록
    grouped = {}
    total_icn = 0
    raw_icn = 0
    seen_rows = set()
    for _name, region, _month, rows in results:
        for raw in rows:
            if str(raw.get("departure_airport") or "").upper() != "ICN":
                continue
            raw_icn += 1
            row = _clean_row(raw, None, today_date)
            if row is None:
                continue
            sig = (row["code"], row["dep_date"], row["ret_date"], row["airline"], row["price"], row["source"])
            if sig in seen_rows:
                continue
            seen_rows.add(sig)
            total_icn += 1
            key = (row["country"], row["destination"])
            bucket = grouped.setdefault(key, {"region_counts": {}, "months": {}, "codes": {}})
            bucket["region_counts"][region] = bucket["region_counts"].get(region, 0) + 1
            month = row["dep_date"][:7]
            bucket["months"].setdefault(month, []).append(row)
            bucket["codes"][row["code"]] = bucket["codes"].get(row["code"], 0) + 1

    if total_icn < MIN_ICN_ROWS:
        raise AirMoaError("유효한 ICN 운임이 %d건뿐입니다 (최소 %d건). 구조가 바뀌었을 수 있어 기존 데이터를 유지합니다."
                          % (total_icn, MIN_ICN_ROWS))

    def _region_rank(region):
        return REGION_ORDER.index(region) if region in REGION_ORDER else len(REGION_ORDER)

    dests = []
    months_all = set()
    for (country, city), bucket in grouped.items():
        region = sorted(bucket["region_counts"].items(), key=lambda kv: (-kv[1], _region_rank(kv[0])))[0][0]
        codes = [c for c, _n in sorted(bucket["codes"].items(), key=lambda kv: (-kv[1], kv[0]))]
        months_out = {}
        for month, rows in sorted(bucket["months"].items()):
            months_all.add(month)
            rows_sorted = sorted(rows, key=lambda r: (r["price"], r["dep_date"], r["ret_date"], r["airline"]))
            top = []
            seen = set()
            for r in rows_sorted:
                # 같은 출발일은 가장 싼 한 건만 남겨 top 3가 서로 다른 출발 날짜가 되게 한다.
                k = r["dep_date"]
                if k in seen:
                    continue
                seen.add(k)
                top.append(_compact_fare(r))
                if len(top) >= 3:
                    break
            months_out[month] = {"n": len(rows), "t": top}
        dests.append({
            "city": city,
            "country": country,
            "region": region,
            "codes": codes,
            "m": months_out,
        })

    region_order = sorted({d["region"] for d in dests}, key=lambda r: (_region_rank(r), r))
    # 도시 순서: 권역 순 → 도시명 가나다순
    dests.sort(key=lambda d: (_region_rank(d["region"]), d["city"]))

    payload = {
        "source": "airmoa.kr",
        "updatedAt": str(index.get("updated_at") or ""),
        "fetchedAt": today_s,
        "baseCount": _to_int(index.get("count")),
        "icnRows": total_icn,
        "fileCount": len(files),
        "months": sorted(months_all),
        "regionOrder": region_order,
        "dests": dests,
    }
    if out is not None:
        print("[airmoa] files: %d개 · ICN 원본 %d행 → 유효 %d행 · 도시 %d · 월 %d개 (%s ~ %s)"
              % (len(files), raw_icn, total_icn, len(dests), len(months_all),
                 payload["months"][0] if months_all else "-",
                 payload["months"][-1] if months_all else "-"), file=out)
    return payload
