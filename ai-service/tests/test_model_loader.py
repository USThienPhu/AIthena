import pytest
from botocore.exceptions import ClientError

import model_loader


def throttle(*_args, **_kw):
    raise ClientError({"Error": {"Code": "ThrottlingException", "Message": "slow down"}}, "Converse")


def test_dung_model_chinh_khi_thanh_cong(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    monkeypatch.setenv("BEDROCK_FALLBACK_MODEL_ID", "backup")
    calls = []
    monkeypatch.setattr(model_loader, "_converse", lambda m, s, u, **_: calls.append(m) or ('{"ok": 1}', {"inputTokens": 5}))
    assert model_loader.generate("sys", "user") == ('{"ok": 1}', "main", {"inputTokens": 5})
    assert calls == ["main"]


def test_chuyen_sang_model_du_phong_khi_model_chinh_loi(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    monkeypatch.setenv("BEDROCK_FALLBACK_MODEL_ID", "backup")

    def fake(model_id, _s, _u, **_):
        if model_id == "main":
            throttle()
        return "text", {}

    monkeypatch.setattr(model_loader, "_converse", fake)
    assert model_loader.generate("sys", "user") == ("text", "backup", {})


def test_moi_model_loi_thi_nem_llm_unavailable(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    monkeypatch.delenv("BEDROCK_FALLBACK_MODEL_ID", raising=False)
    monkeypatch.setattr(model_loader, "_converse", throttle)
    with pytest.raises(model_loader.LLMUnavailable):
        model_loader.generate("sys", "user")


def test_chua_cau_hinh_model_thi_nem_llm_unavailable(monkeypatch):
    monkeypatch.delenv("BEDROCK_MODEL_ID", raising=False)
    monkeypatch.delenv("BEDROCK_FALLBACK_MODEL_ID", raising=False)
    with pytest.raises(model_loader.LLMUnavailable):
        model_loader.generate("sys", "user")


def test_client_chi_goi_mot_lan_khong_tu_retry(monkeypatch):
    captured = {}
    monkeypatch.setattr(model_loader, "_client", None)
    monkeypatch.setattr(model_loader.boto3, "client", lambda *a, **k: captured.update(k) or object())
    model_loader._get_client()
    assert captured["config"].retries == {"mode": "standard", "max_attempts": 1}


def test_bo_qua_model_du_phong_khi_da_qua_han(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    monkeypatch.setenv("BEDROCK_FALLBACK_MODEL_ID", "backup")
    clock = {"t": 0.0}
    calls = []
    monkeypatch.setattr(model_loader, "_now", lambda: clock["t"])

    def slow_fail(model_id, _s, _u, **_):
        calls.append(model_id)
        clock["t"] += 7.0
        throttle()

    monkeypatch.setattr(model_loader, "_converse", slow_fail)
    with pytest.raises(model_loader.LLMUnavailable):
        model_loader.generate("sys", "user", deadline=6.0)
    assert calls == ["main"]


class FakeClient:
    def __init__(self):
        self.kwargs = None

    def converse(self, **kwargs):
        self.kwargs = kwargs
        return {"output": {"message": {"content": [{"text": "x"}]}}, "usage": {"inputTokens": 9, "cacheReadInputTokens": 7}}


def test_cache_point_chi_them_khi_bat(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr(model_loader, "_get_client", lambda: fake)
    monkeypatch.delenv("BEDROCK_PROMPT_CACHE", raising=False)
    assert model_loader._converse("m", "sys", "u") == ("x", {"inputTokens": 9, "cacheReadInputTokens": 7})
    assert fake.kwargs["system"] == [{"text": "sys"}]
    monkeypatch.setenv("BEDROCK_PROMPT_CACHE", "1")
    model_loader._converse("m", "sys", "u")
    assert fake.kwargs["system"] == [{"text": "sys"}, {"cachePoint": {"type": "default"}}]


def test_model_ids_ghi_de_danh_sach_model(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    calls = []
    monkeypatch.setattr(model_loader, "_converse", lambda m, s, u, **_: calls.append(m) or ("t", {}))
    assert model_loader.generate("s", "u", model_ids=["pro"]) == ("t", "pro", {})
    assert calls == ["pro"]


def test_generate_truyen_temperature_va_max_tokens(monkeypatch):
    monkeypatch.setenv("BEDROCK_MODEL_ID", "main")
    seen = {}

    def fake(m, s, u, temperature=0.0, max_tokens=1024):
        seen.update(temperature=temperature, max_tokens=max_tokens)
        return "t", {}

    monkeypatch.setattr(model_loader, "_converse", fake)
    model_loader.generate("s", "u", temperature=0.7, max_tokens=400)
    assert seen == {"temperature": 0.7, "max_tokens": 400}


def test_converse_mac_dinh_giu_temperature_0_cho_analyze(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr(model_loader, "_get_client", lambda: fake)
    model_loader._converse("m", "sys", "u")
    assert fake.kwargs["inferenceConfig"] == {"maxTokens": 1024, "temperature": 0}
    model_loader._converse("m", "sys", "u", temperature=0.7, max_tokens=400)
    assert fake.kwargs["inferenceConfig"] == {"maxTokens": 400, "temperature": 0.7}