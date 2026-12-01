"""FastAPI wrapper gọi Bedrock (docs/aws-llm-service-spec.md mục 4)."""
import json
import logging
import os
import re
import time
import uuid
from dataclasses import dataclass
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from pydantic import ValidationError

load_dotenv()

import model_loader  # noqa: E402
import prompt_builder  # noqa: E402
import simulator  # noqa: E402
from schemas import (  # noqa: E402
    SCAM_TYPES,
    AnalyzeRequest,
    AnalyzeResponse,
    AnalyzeResult,
    SimulateRequest,
    SimulateResult,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("ai-service")
app = FastAPI(title="AegisAI AI Service")

# Backend chờ tối đa 15s; quá 6s thì không thử lại nữa để tổng thời gian < 12s.
RETRY_CUTOFF_S = 6.0
_now = time.monotonic
RETRY_SUFFIX = "\n\nChỉ trả về đúng một object JSON theo schema, không kèm giải thích."
FENCE_RE = re.compile(r"```(?:json)?", re.IGNORECASE)
MAX_SUGGESTED_QUESTIONS = 3
MAX_QUESTION_CHARS = 300
# Câu gợi ý được người dùng gửi đi nguyên văn, nên loại câu có link hoặc thẻ dữ liệu (dấu hiệu bị thao túng).
URL_RE = re.compile(r"https?://|www\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|vn|xyz|top|vip|cc|tk|ml|ga|cf|info|io|me|app|link|site|online|shop)\b", re.IGNORECASE)


def repair_json(raw: str) -> AnalyzeResponse:
    text = FENCE_RE.sub("", raw or "")
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("không tìm thấy object JSON")
    return AnalyzeResponse(**json.loads(text[start : end + 1]))


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def clean_questions(questions: list[str]) -> list[str]:
    kept, seen = [], set()
    for raw in questions:
        text = re.sub(r"\s+", " ", prompt_builder.INVISIBLE_RE.sub("", raw)).strip()
        if not text or len(text) > MAX_QUESTION_CHARS or URL_RE.search(text) or prompt_builder.TAG_RE.search(text):
            continue
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        kept.append(text)
        if len(kept) == MAX_SUGGESTED_QUESTIONS:
            break
    return kept


def postprocess(resp: AnalyzeResponse, texts: list[str], model_id: str) -> AnalyzeResult:
    corpus = [_normalize(t) for t in texts]
    signs = [
        s for s in resp.suspicious_signs if _normalize(s.quote) and any(_normalize(s.quote) in c for c in corpus)
    ]
    scam_type = resp.scam_type if resp.scam_type in SCAM_TYPES else "Khác"
    base = resp.model_dump(exclude={"suspicious_signs", "scam_type", "suggested_questions"})
    return AnalyzeResult(
        **base,
        suspicious_signs=signs,
        scam_type=scam_type,
        suggested_questions=clean_questions(resp.suggested_questions),
        model_id=model_id,
    )


@app.get("/health")
def health():
    return {"status": "ok"}


class AnalysisFailed(Exception):
    """Không có kết quả hợp lệ từ LLM."""


@dataclass
class AnalysisOutcome:
    result: AnalyzeResult
    latency_ms: int
    usage: dict


def playbook_enabled() -> bool:
    return os.getenv("PLAYBOOK_ENABLED", "1") != "0"


def run_analysis(req: AnalyzeRequest, use_playbook: bool | None = None,
                 model_ids: list[str] | None = None) -> AnalysisOutcome:
    request_id = uuid.uuid4().hex[:8]
    started = _now()
    deadline = started + RETRY_CUTOFF_S
    system = prompt_builder.system_prompt(playbook_enabled() if use_playbook is None else use_playbook)
    user_prompt = prompt_builder.build_user_prompt(req)
    texts = prompt_builder.conversation_texts(req)

    for attempt in (1, 2):
        if attempt == 2 and _now() >= deadline:
            logger.warning("rid=%s skip_retry over_budget", request_id)
            break
        prompt = user_prompt if attempt == 1 else user_prompt + RETRY_SUFFIX
        try:
            raw, model_id, usage = model_loader.generate(system, prompt, deadline=deadline, model_ids=model_ids)
        except model_loader.LLMUnavailable as err:
            logger.warning("rid=%s llm_unavailable error=%s", request_id, err)
            raise AnalysisFailed(str(err)) from err
        try:
            result = postprocess(repair_json(raw), texts, model_id)
        except (ValueError, ValidationError) as err:
            logger.warning("rid=%s invalid_json attempt=%d error=%s", request_id, attempt, type(err).__name__)
            continue
        latency_ms = int((_now() - started) * 1000)
        logger.info(
            "rid=%s ok model=%s messages=%d prompt_chars=%d in_tokens=%s out_tokens=%s cache_read=%s latency_ms=%d",
            request_id, model_id, len(req.messages), len(prompt),
            usage.get("inputTokens"), usage.get("outputTokens"), usage.get("cacheReadInputTokens", 0), latency_ms,
        )
        return AnalysisOutcome(result=result, latency_ms=latency_ms, usage=usage)
    raise AnalysisFailed("invalid_json")


def _require_api_key(x_api_key: Optional[str]) -> None:
    expected = os.getenv("AWS_LLM_API_KEY", "")
    if not expected or x_api_key != expected:
        raise HTTPException(status_code=401, detail="UNAUTHORIZED")


@app.post("/analyze", response_model=AnalyzeResult)
def analyze(req: AnalyzeRequest, x_api_key: Optional[str] = Header(default=None)):
    _require_api_key(x_api_key)
    try:
        return run_analysis(req).result
    except AnalysisFailed:
        raise HTTPException(status_code=502, detail="LLM_UNAVAILABLE")


@app.post("/simulate", response_model=SimulateResult)
def simulate(req: SimulateRequest, x_api_key: Optional[str] = Header(default=None)):
    _require_api_key(x_api_key)
    try:
        return simulator.run_simulation(req)
    except simulator.SimulationFailed:
        raise HTTPException(status_code=502, detail="LLM_UNAVAILABLE")
