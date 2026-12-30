#!/usr/bin/env python3
"""KREAM 数据源健康探测（云端出口）。

用途：本机在中国大陆，KREAM 源站可能返回 5xx。此脚本在 GitHub Actions
（美国出口）运行，避免 GFW/本地线路干扰，用于判断“源站是否恢复”，
并把结论写入 data/source_status.json。

结论口径：
  UP     → 首页/商品页/搜索页均 200
  DOWN   → 源站返回 5xx/403，判定“源站故障”
  NETERR → 全部连接失败/超时，判定“出口不可达”
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone, timedelta

CST = timezone(timedelta(hours=8))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

TARGETS = [
    ("home", "https://kream.co.kr/"),
    ("product", "https://kream.co.kr/products/46020"),
    ("search", "https://kream.co.kr/search?keyword=celine"),
    ("api", "https://api.kream.co.kr/"),
    ("mobile", "https://m.kream.co.kr/"),
]


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
    })
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read()
            return {"code": r.getcode(), "size": len(body),
                    "elapsed": round(time.time() - t0, 2),
                    "body": body.decode("utf-8", "replace"),
                    "error": None}
    except urllib.error.HTTPError as e:
        body = b""
        try:
            body = e.read()
        except Exception:
            pass
        return {"code": e.code, "size": len(body),
                "elapsed": round(time.time() - t0, 2),
                "body": body.decode("utf-8", "replace")[:2000],
                "error": None}
    except Exception as e:  # noqa: BLE001
        return {"code": 0, "size": 0, "elapsed": round(time.time() - t0, 2),
                "body": "", "error": f"{type(e).__name__}: {e}"}


def main():
    os.makedirs("data", exist_ok=True)
    results = {}
    for key, url in TARGETS:
        r = fetch(url)
        title = re.search(r"<title>([^<]*)</title>", r["body"] or "")
        results[key] = {
            "url": url,
            "code": r["code"],
            "size": r["size"],
            "elapsed": r["elapsed"],
            "title": title.group(1).strip() if title else None,
            "error": r["error"],
        }
        print(f"{key:7s} code={r['code']:<4d} size={r['size']:<8d} "
              f"{r['elapsed']}s title={results[key]['title']!r} err={r['error']}")

    core = [results[k]["code"] for k in ("home", "product", "search")]
    any_err = any(results[k]["error"] for k in results)

    if core.count(200) == 3:
        state = "UP"
    elif any_err and core.count(0) == 3:
        state = "NETERR"
    elif any(500 <= c < 600 for c in core) or 403 in core:
        state = "DOWN"
    else:
        state = "UNKNOWN"

    reason = {
        "UP": "源站可访问，可执行采集",
        "DOWN": f"KREAM 源站故障：首页/商品页/搜索页返回 {core}",
        "NETERR": "云端出口连接 KREAM 失败（超时/连接被重置）",
        "UNKNOWN": "状态不明确，需人工复核",
    }[state]

    out = {
        "generated_at": datetime.now(CST).isoformat(timespec="seconds"),
        "state": state,
        "reason": reason,
        "probe_origin": "GitHub Actions (cloud egress)",
        "targets": results,
    }
    with open("data/source_status.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"STATE={state} {reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
