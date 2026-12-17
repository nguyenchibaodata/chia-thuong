"""Bản tính độc lập. Chạy python tests/tinh_chia.py để kiểm tra bộ ca.
Dùng --write để tạo cases.json và test.html nếu chưa tồn tại.
Trong JSON, chuỗi "NaN" biểu diễn giá trị số NaN khi đưa vào hàm tính.
"""

import argparse
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent


def tinh(input):
    fund = input["fund"]
    pct = input["managerSharePct"]
    step = input["rounding"] or 1
    warnings = []
    rows = []

    for person in input["people"]:
        row = dict(person)
        for field in ("hours", "coef"):
            value = float(person[field])
            if not math.isfinite(value) or value < 0:
                warnings.append(f"{person['name']} có {field} không hợp lệ, tính bằng 0.")
                value = 0
            row[field] = value
        row["weight"] = row["hours"] * row["coef"]
        row["share"] = 0
        rows.append(row)

    managers = [r for r in rows if r["isManager"]]
    split = pct > 0 and any(r["weight"] > 0 for r in managers)
    management = fund * pct / 100 if split else 0
    rest = fund - management
    if split:
        groups = [(management, managers), (rest, [r for r in rows if not r["isManager"]])]
    else:
        if pct > 0:
            warnings.append("Quản lý không có trọng số dương, chia chung toàn bộ quỹ.")
        groups = [(fund, rows)]

    unallocated = 0
    for pool, members in groups:
        if pool <= 0:
            continue
        weight_sum = sum(r["weight"] for r in members)
        if weight_sum == 0:
            unallocated += pool
            warnings.append("Nhóm không có trọng số để chia phần quỹ này.")
            continue
        for row in members:
            row["share"] = pool * row["weight"] / weight_sum

    for row in rows:
        raw = row["share"] + row["bonus"]
        row["totalRaw"] = raw
        # Không dùng round() của Python vì với .5 hàm đó ưu tiên số chẵn.
        row["total"] = math.floor(raw / step + 0.5) * step

    paid = sum(r["total"] for r in rows)
    return {
        "rows": rows, "poolManager": management, "poolRest": rest,
        "unallocated": unallocated, "totalPaid": paid,
        "roundingDiff": paid - (fund - unallocated + sum(r["bonus"] for r in rows)),
        "warnings": warnings,
    }


def ca(ten, fund, people, pct=0, rounding=1000):
    # Mỗi bộ gồm giờ, hệ số, có phải quản lý, thưởng riêng.
    persons = [
        dict(id=f"p{i}", name=f"Người {i}", hours=h, coef=c, isManager=m, bonus=b)
        for i, (h, c, m, b) in enumerate(people, 1)
    ]
    data = dict(fund=fund, managerSharePct=pct, rounding=rounding, people=persons)
    result = tinh(data)
    expected = {"totals": {r["id"]: r["total"] for r in result["rows"]}}
    for key in ("poolManager", "poolRest", "unallocated", "totalPaid", "roundingDiff"):
        expected[key] = result[key]
    expected["soWarning"] = len(result["warnings"])
    return {"ten": ten, "input": data, "expected": expected}


def bo_ca():
    a = (8, 1, False, 0)
    m = (8, 2, True, 0)
    zero = (0, 1, False, 0)
    return [
        ca("8 người chia chung, có quản lý", 12345678, [
            m, (7.5, 1.2, False, 0), a, (5, 1, False, 0), (4, 0.8, False, 0),
            (6, 1.5, False, 0), (3, 1, False, 0), (6.5, 0.9, False, 0)]),
        ca("Hai quản lý chia 30% theo trọng số", 1000000,
           [a, m, (4, 1, False, 0), (8, 1, True, 0)], pct=30),
        ca("Quản lý 0 giờ, quay về chia chung", 90000,
           [(0, 1.5, True, 0), a, (4, 1, False, 0)], pct=25),
        ca("Tất cả 0 giờ, giữ nguyên quỹ chưa chia", 125000, [zero, zero]),
        ca("Thử việc hệ số 0", 62500, [(8, 0, False, 0), a]),
        ca("Cộng thưởng riêng trước khi làm tròn", 20800,
           [(8, 1, False, 200), a, (0, 1, False, 1750)]),
        ca("Làm tròn từng người tới 500 đồng", 12000, [a, (3, 1, False, 0)], rounding=500),
        ca("Không làm tròn theo bội, vẫn làm tròn đồng", 10001, [a, a], rounding=0),
        ca("Quỹ 0 chỉ trả thưởng riêng", 0,
           [(0, 1, False, 2500), (5, 1, True, 1499)], pct=20),
        ca("Đúng nửa nghìn làm tròn lên cho từng người", 21000, [a, a]),
        ca("Giờ âm tính bằng 0", 12000, [(-3, 2, False, 0), a]),
        ca("Giờ NaN tính bằng 0", 21000, [a, ("NaN", 1, False, 0)]),
        ca("Một người nhận toàn quỹ", 87654, [a]),
        ca("Chỉ có quản lý, phần còn lại chưa chia", 100001, [m], pct=25),
        ca("Nhóm thường 0 giờ vẫn nhận thưởng riêng", 200000,
           [m, (0, 1, False, 7000)], pct=40),
        ca("Quản lý nhận 100%, nhóm còn lại không có quỹ", 45678, [m, zero], pct=100),
        ca("Không có quản lý, có đặt tỷ lệ", 33333, [a, a, a], pct=10),
        ca("Hệ số âm tính bằng 0", 40000, [(4, -1, False, 0), a]),
        ca("Hệ số NaN tính bằng 0", 40000, [a, (4, "NaN", False, 0)]),
        ca("Tỷ lệ lẻ, hai nhóm có giờ lẻ", 123457,
           [(2.5, 1.2, False, 100), (3.25, 1.5, True, 0), a], pct=12.5, rounding=0),
        ca("Quản lý 0 giờ và cả nhóm 0 giờ", 50000,
           [(0, 2, True, 0), zero], pct=20),
        ca("Danh sách trống vẫn còn quỹ", 15000, []),
        ca("Đúng nửa bước 500 đồng", 8500, [a, a], rounding=500),
        ca("Quỹ 0 và 0 giờ không cảnh báo thiếu trọng số", 0, [zero]),
    ]


HTML = """<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kiểm thử chia thưởng</title>
<style>
  :root { color-scheme: light dark; --ok:#09633d; --bad:#ae2121; --line:#d1d9df; --head:#eef3f6 }
  @media (prefers-color-scheme:dark) {
    :root { --ok:#6fe4a7; --bad:#ff9b9b; --line:#414d58; --head:#23303a }
  }
  body { margin:2rem auto; padding:0 1rem; max-width:66rem; font:1rem/1.5 system-ui,sans-serif }
  h1 { font-size:1.55rem; margin-bottom:.3rem }
  table { width:100%; border-collapse:collapse; text-align:left }
  th,td { padding:.65rem; vertical-align:top; border-bottom:1px solid var(--line); overflow-wrap:anywhere }
  th { background:var(--head) }
  td:first-child { white-space:nowrap; font-weight:700 }
  .ok { color:var(--ok) } .bad { color:var(--bad) }
  #summary { font-weight:700 }
  @media (max-width:36rem) { body { margin:1rem auto; padding:0 .5rem; font-size:.88rem } th,td { padding:.35rem } }
</style>
</head>
<body>
<h1>Kiểm thử chia thưởng</h1>
<p id="summary" role="status">Đang kiểm tra… Nếu dòng này vẫn hiện, hãy kiểm tra JavaScript và chay_test.js.</p>
<table>
  <thead><tr><th>Kết quả</th><th>Ca kiểm thử</th><th>Chi tiết</th></tr></thead>
  <tbody id="results"></tbody>
</table>
<script id="cases" type="application/json">__CASES__</script>
<script src="../js/calc.js"></script>
<script src="chay_test.js"></script>
</body>
</html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Tạo các tệp còn thiếu")
    args = parser.parse_args()
    cases = bo_ca()
    data = json.dumps(cases, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    page = HTML.replace("__CASES__", data.replace("<", "\\u003c"))
    for name, content in [("cases.json", data), ("test.html", page)]:
        path = HERE / name
        if args.write and not path.exists():
            with path.open("x", encoding="utf-8", newline="\n") as file:
                file.write(content)
        if not path.is_file() or path.read_text(encoding="utf-8") != content:
            raise SystemExit(f"{name} thiếu hoặc khác bản tham chiếu. Không ghi đè.")
    print(f"ĐẠT: {len(cases)} ca trong cases.json và test.html khớp bản Python.")


if __name__ == "__main__":
    main()
