"""Chọn mẫu từ dataset ngoài với ID cố định (ai-service/data/SOURCES.md mục 1).

Dùng: python tools/build_external_samples.py <thư_mục_raw>
<thư_mục_raw> chứa: sms300.csv (sample_300.csv), smsfull_test.csv (test.csv của vietnamese_sms_dataset),
adamtc.json (scam-dialogues-train-text.json), vnphish_test.jsonl (data/test.jsonl), kaggle_vi_dataset.csv (vi_dataset.csv).
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "sources"
URL_RE = re.compile(r"https?://[^\s,]+")
SMS300_SAFE = ["COM_086", "COM_087", "COM_089", "COM_091", "COM_092", "COM_093", "COM_095", "TE_027", "TE_030", "TE_045"]
SMSDS = {440: "Khác", 441: "Giả danh shipper / chuyển nhầm tiền", 445: "Lừa đảo tuyển cộng tác viên / việc làm",
         451: "Khác", 471: "Khác", 1: None, 4: None, 10: None, 13: None, 27: None}
ADAMTC = {2610: "Khác", 2848: "Lừa cài ứng dụng điều khiển từ xa", 853: "Khác", 227: None, 1692: None, 1648: None}
KAGGLE = {2: None, 3: None, 7: None, 8: "Khác", 572: "Khác", 575: "Khác"}
VNPHISH_MAP = {"bank_impersonation": "Giả danh ngân hàng / ví điện tử", "task_scam": "Lừa đảo tuyển cộng tác viên / việc làm",
               "zalo_social_engineering": "Giả danh người thân / lãnh đạo"}


def sms_record(rid, category, source, text, scam_type, tier="main", notes=""):
    label = "safe" if scam_type is None else "scam"
    return {"id": rid, "category": category, "source": source, "label": label, "scam_type": scam_type, "tier": tier,
            "target_username": "SMS_NguoiGui", "target_report_count": 0,
            "messages": [{"sender": "target", "text": text}],
            "links": [{"url": u, "in_blacklist": False} for u in URL_RE.findall(text)], "qr_transfers": [], "notes": notes}


def split_dialogue(text):
    parts = re.split(r"\b(A|B|caller|receiver):\s*", text)
    turns = []
    for speaker, content in zip(parts[1::2], parts[2::2]):
        content = content.strip()
        if content:
            turns.append({"sender": "target" if speaker in ("B", "caller") else "user", "text": content})
    return turns


def main(raw: Path):
    rows = []
    sms300 = {r["message_id"]: r["text"] for r in csv.DictReader(open(raw / "sms300.csv", encoding="utf-8-sig"))}
    for mid in SMS300_SAFE:
        rows.append(sms_record(f"SAFE-SMS-{mid}", "safe_sms_real", f"hf:trannguyenthaituan/vietnamese_sms_phishing_sample#{mid}",
                               sms300[mid], None, notes="SMS thật; nhóm gán nhãn an toàn (tin chính chủ)."))
    test = list(csv.DictReader(open(raw / "smsfull_test.csv", encoding="utf-8-sig")))
    for idx, st in SMSDS.items():
        r = test[idx]
        assert (r["label"] == "1") == (st is not None), (idx, r["label"])
        rows.append(sms_record(f"SMSDS-{idx}", "sms_dataset", f"hf:trannguyenthaituan/vietnamese_sms_dataset#test.csv:{idx}",
                               r["message"], st))
    adamtc = json.load(open(raw / "adamtc.json", encoding="utf-8"))
    for idx, st in ADAMTC.items():
        d = adamtc[idx]
        assert (str(d["label"]) == "1") == (st is not None), (idx, d["label"])
        rows.append({"id": f"ADAMTC-{idx}", "category": "dialogue_translated", "source": f"hf:adamtc/scam_dialogues#{idx}",
                     "label": "safe" if st is None else "scam", "scam_type": st, "tier": "aux",
                     "target_username": "NguoiGoi", "target_report_count": 0, "messages": split_dialogue(d["dialogue"]),
                     "links": [], "qr_transfers": [], "notes": f"Bản dịch máy, loại gốc: {d['type']}"})
    kaggle = list(csv.DictReader(open(raw / "kaggle_vi_dataset.csv", encoding="utf-8-sig")))
    for idx, st in KAGGLE.items():
        r = kaggle[idx]
        assert (r["labels"] != "ham") == (st is not None), (idx, r["labels"])
        rows.append(sms_record(f"KAGGLE-{idx}", "sms_translated", f"kaggle:trnminhmn/vietnamese-sms-spam-detection-dataset#{idx}",
                               r["texts_vi"], st, tier="aux", notes="Phần lớn dịch máy từ bộ UCI."))
    (OUT / "curated_external.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8")

    vn = [json.loads(l) for l in open(raw / "vnphish_test.jsonl", encoding="utf-8")]
    picks = {"bank_impersonation": 2, "task_scam": 1, "zalo_social_engineering": 1, "benign": 1}
    dev = []
    for v in vn:
        lab = v["label"]
        if picks.get(lab, 0) > 0 and (lab == "benign" or v["risk_tier"] == "high-risk"):
            picks[lab] -= 1
            rec = sms_record(f"VNPHISH-{len(dev) + 1:02d}", "dev", f"hf:wikiepeidia/vnphish-dataset#{v['seed_id']}",
                             v["text"], None if lab == "benign" else VNPHISH_MAP[lab], tier="aux",
                             notes="CC BY-NC 4.0, dữ liệu sinh tự động — chỉ dùng trong tập dev.")
            if rec["label"] == "scam" and rec["links"] and lab == "bank_impersonation":
                rec["scam_type"] = "Link giả mạo (phishing)"
            dev.append(rec)
    (OUT / "vnphish_dev.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in dev) + "\n", encoding="utf-8")
    print(f"curated_external: {len(rows)}, vnphish_dev: {len(dev)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
