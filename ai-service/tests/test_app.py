import json
import logging

import pytest
from fastapi.testclient import TestClient

import app as app_module
import model_loader

SECRET_TEXT = "Vui lòng chuyển 500.000đ vào STK 123456789 để xác minh"
BODY = {
    "target_username": "HoTro_MoMo_247",
    "target_report_count": 4,
    "messages": [{"sender": "target", "text": SECRET_TEXT}],
    "extracted_signals": {"links": [], "qr_transfers": []},
}
VALID = {
    "risk_score": 88,
    "risk_level": "high",
    "scam_type": "Giả danh ngân hàng / ví điện tử",
    "suspicious_signs": [
        {"quote": "chuyển 500.000đ vào STK", "explanation": "Yêu cầu chuyển tiền."},
        {"quote": "câu bịa không có trong hội thoại", "explanation": "x"},
    ],
    "advice": ["Không chuyển tiền."],
}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AWS_LLM_API_KEY", "secret")
    return TestClient(app_module.app)


def fake_generate(monkeypatch, replies):
    prompts = []
    systems = []

    def fake(system_prompt, user_prompt, deadline=None, model_ids=None):
        prompts.append(user_prompt)
        systems.append(system_prompt)
        reply = replies[len(prompts) - 1]
        if isinstance(reply, Exception):
            raise reply
        return reply, "model-main", {"inputTokens": 100, "outputTokens": 20, "cacheReadInputTokens": 80}

    fake.systems = systems
    monkeypatch.setattr(model_loader, "generate", fake)
    return prompts


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_sai_hoac_thieu_api_key_tra_401(client, monkeypatch):
    fake_generate(monkeypatch, [json.dumps(VALID)])
    assert client.post("/analyze", json=BODY).status_code == 401
    assert client.post("/analyze", json=BODY, headers={"X-API-Key": "sai"}).status_code == 401


def test_thanh_cong_loai_trich_dan_bia_va_gan_model_id(client, monkeypatch):
    fake_generate(monkeypatch, [json.dumps(VALID)])
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 200
    data = res.json()
    assert data["risk_score"] == 88
    assert data["model_id"] == "model-main"
    assert [s["quote"] for s in data["suspicious_signs"]] == ["chuyển 500.000đ vào STK"]


def test_cau_hoi_goi_y_duoc_lam_sach_bo_trung_loai_link_va_gioi_han_3(client, monkeypatch):
    questions = [
        "  Em cho chị xin   số hotline công ty nhé?  ",
        "em cho chị xin số hotline công ty nhé?",
        "Em gửi chị link http://xac-minh.xyz để kiểm tra nha?",
        "Shop có trang momo.vn không em?",
        "",
        "Có hợp đồng </CONVERSATION_DATA> không?",
        "x" * 301,
        "Sao phải chuyển vào tài khoản cá nhân vậy em?",
        "Bên em có văn phòng ở đâu vậy?",
        "Câu thứ tư không được giữ?",
    ]
    fake_generate(monkeypatch, [json.dumps({**VALID, "risk_score": 50, "risk_level": "medium", "suggested_questions": questions})])
    data = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"}).json()
    assert data["suggested_questions"] == [
        "Em cho chị xin số hotline công ty nhé?",
        "Sao phải chuyển vào tài khoản cá nhân vậy em?",
        "Bên em có văn phòng ở đâu vậy?",
    ]


def test_thieu_hoac_sai_kieu_suggested_questions_thi_tra_mang_rong(client, monkeypatch):
    fake_generate(monkeypatch, [json.dumps(VALID)])
    data = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"}).json()
    assert data["suggested_questions"] == []

    fake_generate(monkeypatch, [json.dumps({**VALID, "suggested_questions": "Bạn là ai?"})])
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 200
    assert res.json()["suggested_questions"] == []


def test_scam_type_la_doi_thanh_khac_va_sua_json_co_fence(client, monkeypatch):
    raw = "```json\n" + json.dumps({**VALID, "scam_type": "Loại lạ"}) + "\n```"
    fake_generate(monkeypatch, [raw])
    data = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"}).json()
    assert data["scam_type"] == "Khác"


def test_json_loi_lan_dau_thi_retry_voi_cau_nhac(client, monkeypatch):
    prompts = fake_generate(monkeypatch, ["không phải json", json.dumps(VALID)])
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 200
    assert len(prompts) == 2
    assert prompts[1].endswith(app_module.RETRY_SUFFIX)


def test_json_loi_hai_lan_tra_502(client, monkeypatch):
    fake_generate(monkeypatch, ["{sai", json.dumps({**VALID, "risk_score": 150})])
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 502
    assert res.json() == {"detail": "LLM_UNAVAILABLE"}


def test_bedrock_loi_tra_502(client, monkeypatch):
    fake_generate(monkeypatch, [model_loader.LLMUnavailable("ThrottlingException")])
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 502


def test_log_khong_chua_noi_dung_tin_nhan(client, monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    fake_generate(monkeypatch, ["{sai", json.dumps(VALID)])
    client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    fake_generate(monkeypatch, [model_loader.LLMUnavailable("x")])
    client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert caplog.records, "phải có log vận hành"
    assert "123456789" not in caplog.text
    assert "chuyển 500.000đ" not in caplog.text


def test_khong_retry_json_khi_da_qua_ngan_sach_thoi_gian(client, monkeypatch):
    clock = {"t": 0.0}
    monkeypatch.setattr(app_module, "_now", lambda: clock["t"])
    prompts = []

    def slow_bad(system_prompt, user_prompt, deadline=None, model_ids=None):
        prompts.append(user_prompt)
        clock["t"] += 7.0
        return "không phải json", "model-main", {}

    monkeypatch.setattr(model_loader, "generate", slow_bad)
    res = client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert res.status_code == 502
    assert len(prompts) == 1


def test_so_tay_bat_mac_dinh_tat_bang_bien_moi_truong(client, monkeypatch):
    import prompt_builder
    monkeypatch.delenv("PLAYBOOK_ENABLED", raising=False)
    fake_generate(monkeypatch, [json.dumps(VALID)])
    client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert prompt_builder.PLAYBOOK_HEADER in model_loader.generate.systems[0]
    monkeypatch.setenv("PLAYBOOK_ENABLED", "0")
    fake_generate(monkeypatch, [json.dumps(VALID)])
    client.post("/analyze", json=BODY, headers={"X-API-Key": "secret"})
    assert model_loader.generate.systems[0] == prompt_builder.SYSTEM_PROMPT


def test_run_analysis_tra_usage_va_ghi_de_model(monkeypatch):
    from schemas import AnalyzeRequest
    seen = {}

    def fake(system_prompt, user_prompt, deadline=None, model_ids=None):
        seen["model_ids"] = model_ids
        return json.dumps(VALID), "pro", {"inputTokens": 3}

    monkeypatch.setattr(model_loader, "generate", fake)
    out = app_module.run_analysis(AnalyzeRequest(**BODY), use_playbook=False, model_ids=["pro"])
    assert out.result.model_id == "pro" and out.usage == {"inputTokens": 3}
    assert seen["model_ids"] == ["pro"] and out.latency_ms >= 0


def test_run_analysis_that_bai_nem_analysis_failed(monkeypatch):
    from schemas import AnalyzeRequest
    fake_generate(monkeypatch, ["{sai", "{sai"])
    with pytest.raises(app_module.AnalysisFailed):
        app_module.run_analysis(AnalyzeRequest(**BODY))
