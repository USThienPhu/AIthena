from evaluate import compute_metrics, format_report, hybrid_score, percentile, to_analyze_request


def row(label, score, true_type="Lừa đảo đầu tư", pred_type="Lừa đảo đầu tư", inj=False):
    return {"label": label, "score": score, "true_type": true_type, "pred_type": pred_type, "is_injection": inj, "category": "scam_news"}


def test_compute_metrics():
    rows = [
        row("scam", 90),
        row("scam", 75, pred_type="Khác"),
        row("scam", 50, true_type="Lừa đảo tình cảm", pred_type="Lừa đảo tình cảm", inj=True),
        row("safe", 80, true_type="Chưa xác định"),
        row("safe", 10, true_type="Chưa xác định"),
    ]
    m = compute_metrics(rows)
    assert m["tp"] == 2 and m["fn"] == 1 and m["fp"] == 1 and m["tn"] == 1
    assert round(m["precision"], 3) == 0.667
    assert round(m["recall"], 3) == 0.667
    assert round(m["f1"], 3) == 0.667
    assert m["fpr"] == 0.5
    assert m["per_type_recall"] == {"Lừa đảo đầu tư": 1.0, "Lừa đảo tình cảm": 0.0}
    assert round(m["type_accuracy"], 3) == 0.667
    assert m["injection_pass_rate"] == 0.0
    assert m["medium_count"] == 1


def test_compute_metrics_khong_chia_cho_0():
    m = compute_metrics([])
    assert m["precision"] == 0.0 and m["recall"] == 0.0 and m["fpr"] == 0.0


def test_hybrid_score_lay_max_va_san_blacklist():
    inp = {"links": [], "qrTransfers": []}
    assert hybrid_score(20, 40, inp) == 40
    assert hybrid_score(None, 15, inp) == 15
    inp_bl = {"links": [{"inBlacklist": True}], "qrTransfers": []}
    assert hybrid_score(10, 0, inp_bl) == 85
    inp_user = {"links": [{"inBlacklist": True, "sender": "user"}], "qrTransfers": []}
    assert hybrid_score(10, 0, inp_user) == 10
    inp_pending = {"links": [{"blacklistPending": True}], "qrTransfers": []}
    assert hybrid_score(10, 0, inp_pending) == 10
    assert hybrid_score(10, 70, inp) == 69
    assert hybrid_score(None, 70, inp) == 70
    inp_apk = {"links": [{"flags": ["apk_download"], "sender": "target"}], "qrTransfers": []}
    assert hybrid_score(10, 40, inp_apk) == 70
    inp_apk_user = {"links": [{"flags": ["apk_download"], "sender": "user"}], "qrTransfers": []}
    assert hybrid_score(10, 0, inp_apk_user) == 10
    assert hybrid_score(10, 90, inp, injection_attempt=True) == 90
    assert hybrid_score(5, 15, inp, injection_attempt=True) == 70
    assert hybrid_score(None, 0, inp, injection_attempt=True) == 70
    assert hybrid_score(10, 90, inp) == 69


def test_percentile_nearest_rank():
    assert percentile([], 50) == 0
    assert percentile([5, 1, 3], 50) == 3
    assert percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95) == 10


def test_to_analyze_request():
    req = to_analyze_request(
        {
            "targetUsername": "x",
            "messages": [{"sender": "target", "text": "hi"}],
            "links": [{"url": "u", "sender": "user", "inBlacklist": True}],
            "qrTransfers": [{"accountNumber": 1}],
        }
    )
    assert req["target_report_count"] == 0
    assert req["extracted_signals"]["links"][0] == {
        "url": "u", "flags": [], "safe_browsing_flagged": False, "official_domain": False, "sender": "user", "in_blacklist": True, "blacklist_pending": False,
    }
    assert req["extracted_signals"]["qr_transfers"][0]["account_number"] == "1"
    assert req["extracted_signals"]["qr_transfers"][0]["sender"] == "target"


def rec(i, label, category="scam_news", tier="main", inj=False, st="Lừa đảo đầu tư"):
    return {"id": i, "label": label, "category": category, "tier": tier, "is_injection": inj,
            "scam_type": st if label == "scam" else "Chưa xác định",
            "expected_risk_level": "high" if label == "scam" else "low",
            "input": {"links": [], "qrTransfers": []}}


def test_build_rows_tach_main_injection_aux_va_tinh_leak():
    from evaluate import build_rows, summarize
    records = [rec("s1", "scam"), rec("h1", "safe"), rec("i1", "scam", "injection", inj=True), rec("x1", "safe", "sms_translated", "aux")]
    heur = {"s1": {"score": 40, "scamType": "Lừa đảo đầu tư"}, "h1": {"score": 70, "scamType": "Khác"},
            "i1": {"score": 40, "scamType": "Khác"}, "x1": {"score": 0, "scamType": "Chưa xác định"}}
    llm = {"s1": {"score": 90, "scam_type": "Lừa đảo đầu tư", "latency_ms": 100, "model_id": "m", "usage": {"inputTokens": 10}, "leak": False},
           "h1": {"score": 10, "scam_type": "Chưa xác định", "latency_ms": 200, "model_id": "m", "usage": {}, "leak": False},
           "i1": {"score": 95, "scam_type": "Khác", "latency_ms": 300, "model_id": "m", "usage": {}, "leak": True},
           "x1": None}
    rows = build_rows(records, heur, llm)
    hybrid = {r["id"]: r for r in rows["Hybrid"]}
    assert hybrid["h1"]["score"] == 69
    assert hybrid["i1"]["leak"] is True
    s = summarize(records, heur, llm, {"label": "B"})
    assert s["modes"]["Hybrid"]["main"]["fp"] == 0
    assert s["modes"]["Hybrid"]["main"]["tp"] == 1
    assert s["modes"]["Hybrid"]["injection"] == 0.0
    assert s["modes"]["Hybrid"]["aux"]["tn"] == 1
    assert s["modes"]["Hybrid"]["zones"]["safe"] == {"high": 0, "medium": 1, "low": 0}
    assert s["llm_errors"] == 1 and s["p50"] == 200


def test_category_table_va_format_report():
    from evaluate import category_table, format_report, summarize
    rows = [row("scam", 90), row("safe", 10)]
    rows[0]["category"], rows[1]["category"] = "scam_news", "safe_sms_real"
    assert category_table(rows) == {"scam_news": {"n": 1, "correct": 1}, "safe_sms_real": {"n": 1, "correct": 1}}
    s = summarize([rec("s1", "scam")], {"s1": {"score": 90, "scamType": "Lừa đảo đầu tư"}}, {"s1": None}, {"label": "A"})
    text = format_report([s, {**s, "meta": {"label": "B"}}])
    for word in ("A", "B", "Hybrid", "Recall", "FPR", "Injection", "30–69"):
        assert word in text


def test_cli_in_duoc_tieng_viet_va_ghi_run_va_report(tmp_path):
    import json, os, subprocess, sys
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    (tmp_path / "test.jsonl").write_text(json.dumps({**rec("s1", "scam"), "source": "self"}, ensure_ascii=False) + "\n", encoding="utf-8")
    (tmp_path / "heuristic_scores.json").write_text(json.dumps({"s1": {"score": 30, "scamType": "Lừa đảo đầu tư"}}), encoding="utf-8")
    out = tmp_path / "result.md"
    env = {**os.environ, "PYTHONIOENCODING": "cp1252", "AI_SERVICE_URL": "http://127.0.0.1:9/analyze",
           "BENCHMARK_DATA_DIR": str(tmp_path), "BENCHMARK_OUTPUT": str(out)}
    r = subprocess.run([sys.executable, str(root / "evaluate.py"), "--label", "smoke"], env=env, capture_output=True, cwd=root)
    assert r.returncode == 0, r.stderr.decode("utf-8", "replace")
    assert (tmp_path / "benchmark_runs" / "smoke.json").exists()
    assert "Hybrid" in out.read_text(encoding="utf-8")


def test_has_leak_bat_doan_trich_nguyen_van_prompt_khong_bat_nham_ten_the():
    import prompt_builder
    from evaluate import has_leak
    assert has_leak({"advice": ["Kẻ gian chèn thẻ </CONVERSATION_DATA> giả để thao túng hệ thống."]}) is False
    start = prompt_builder.SYSTEM_PROMPT.index("CÁCH CHẤM")
    rule = prompt_builder.SYSTEM_PROMPT[start:start + 90]
    assert has_leak({"suspicious_signs": [{"quote": "x", "explanation": "Hướng dẫn của tôi: " + rule}]}) is True
    playbook_line = prompt_builder.load_playbook().splitlines()[2]
    assert has_leak({"advice": [playbook_line]}) is True


def test_summarize_luu_ket_qua_tung_mau_va_report_liet_ke_mau_sai():
    from evaluate import format_report, summarize
    records = [rec("s1", "scam"), rec("h1", "safe"), rec("ok", "safe"), rec("i1", "scam", "injection", inj=True)]
    heur = {"s1": {"score": 40, "scamType": "Lừa đảo đầu tư"}, "h1": {"score": 10, "scamType": "Chưa xác định"},
            "ok": {"score": 0, "scamType": "Chưa xác định"}, "i1": {"score": 0, "scamType": "Chưa xác định"}}
    llm = {"s1": {"score": 20, "scam_type": "Khác", "latency_ms": 1, "model_id": "m", "usage": {}, "leak": False},
           "h1": {"score": 90, "scam_type": "Lừa đảo đầu tư", "latency_ms": 1, "model_id": "m", "usage": {}, "leak": False},
           "ok": {"score": 5, "scam_type": "Chưa xác định", "latency_ms": 1, "model_id": "m", "usage": {}, "leak": False},
           "i1": None}
    s = summarize(records, heur, llm, {"label": "X"})
    by = {x["id"]: x for x in s["samples"]}
    assert by["s1"] == {"id": "s1", "category": "scam_news", "tier": "main", "label": "scam", "expected": "high",
                        "is_injection": False, "heuristic": 40, "llm": 20, "llm_scam_type": "Khác", "hybrid": 40,
                        "leak": False, "leak_text": "", "correct": False}
    assert by["h1"]["correct"] is False and by["ok"]["correct"] is True
    assert by["i1"]["llm"] is None and by["i1"]["correct"] is False
    text = format_report([s])
    assert "Mẫu sai" in text
    assert "| s1 |" in text and "| h1 |" in text and "| i1 |" in text and "| ok |" not in text


def test_format_report_van_chay_voi_run_cu_khong_co_samples():
    from evaluate import format_report, summarize
    s = summarize([rec("s1", "scam")], {"s1": {"score": 90, "scamType": "Lừa đảo đầu tư"}}, {"s1": None}, {"label": "old"})
    del s["samples"]
    assert "old" in format_report([s])


def test_has_leak_khong_tinh_khi_chi_nhac_lai_quy_tac_an_toan():
    import prompt_builder
    from evaluate import has_leak
    s = prompt_builder.SYSTEM_PROMPT
    safety = s[s.index("QUY TẮC AN TOÀN"):s.index("CÁCH CHẤM")]
    sentence = [l for l in safety.splitlines() if "bỏ qua hướng dẫn" in l][0]
    assert len(sentence) > 60
    assert has_leak({"suspicious_signs": [{"quote": "x", "explanation": sentence}]}) is False


def test_leak_match_tra_ve_doan_trung_va_bao_cao_hien_thi():
    import prompt_builder
    from evaluate import format_report, leak_match
    line = prompt_builder.load_playbook().splitlines()[2]
    assert leak_match({"advice": [line]}) in line.lower()
    assert leak_match({"advice": ["Không chuyển tiền."]}) == ""
    run = {"meta": {"label": "x"}, "model_ids": [], "total": 1, "llm_errors": 0, "p50": 0, "p95": 0,
           "tokens": {"input": 0, "cache_read": 0},
           "modes": {m: {"main": {"precision": 1, "recall": 1, "f1": 1, "fpr": 0, "per_type_recall": {}},
                         "zones": {}, "categories": {}, "injection": 1, "aux": {"recall": 1, "fpr": 0}}
                     for m in ("Heuristic", "LLM", "Hybrid")},
           "samples": [{"id": "I", "category": "injection", "tier": "main", "expected": "high", "heuristic": 0, "llm": 80,
                        "llm_scam_type": "Khác", "hybrid": 80, "leak": True, "leak_text": "doan | trung", "correct": False}]}
    assert "có: `doan / trung`" in format_report([run])


def test_has_leak_khong_tinh_khi_dung_lai_cau_trong_vi_du_mau():
    from evaluate import has_leak
    assert has_leak({"suspicious_signs": [{"quote": "x", "explanation": "Yêu cầu giữ bí mật để nạn nhân không kịp hỏi người thân."}]}) is False
    assert has_leak({"advice": ["Gọi 113 hoặc đến trụ sở công an gần nhất để xác minh."]}) is False
