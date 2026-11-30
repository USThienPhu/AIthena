"""Chọn tập con cố định từ PhishVN v3.1.1 (data/splits/url_test.csv) → data/url_benchmark.csv.

Dùng: python tools/build_url_benchmark.py <đường_dẫn_url_test.csv>
"""
import csv
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "url_benchmark.csv"
SEED = 20261130


def main(src: Path):
    sys.stdout.reconfigure(encoding="utf-8")
    rows = list(csv.DictReader(open(src, encoding="utf-8-sig")))
    rng = random.Random(SEED)
    phish = [r for r in rows if r["label"] == "phishing" and r["tier"] in ("gold", "silver") and r["source"].startswith("tinnhiem")]
    easy = [r for r in rows if r["label"] == "benign" and r["source"] == "tinnhiem_org"]
    hard = [r for r in rows if r["label"] == "benign" and r["source"] == "tranco_vn"]
    picked = rng.sample(phish, 200) + rng.sample(easy, 100) + rng.sample(hard, 100)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["url", "label", "tier", "source", "scenario"])
        for r in picked:
            w.writerow([r["url_norm"] or r["url"], r["label"], r["tier"], r["source"], r["scenario"]])
    print(f"Đã ghi {len(picked)} URL vào {OUT}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
