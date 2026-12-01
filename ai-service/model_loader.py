"""Gọi Amazon Bedrock qua boto3 converse (docs/aws-llm-service-spec.md mục 3)."""
import os
import time

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError


class LLMUnavailable(Exception):
    """Không model nào trả lời được."""


_client = None
_now = time.monotonic


def _get_client():
    global _client
    if _client is None:
        _client = boto3.client(
            "bedrock-runtime",
            region_name=os.getenv("AWS_REGION", "us-east-1"),
            config=Config(read_timeout=10, connect_timeout=3, retries={"mode": "standard", "max_attempts": 1}),
        )
    return _client


def _converse(model_id: str, system_prompt: str, user_prompt: str,
              temperature: float = 0.0, max_tokens: int = 1024) -> tuple[str, dict]:
    system = [{"text": system_prompt}]
    if os.getenv("BEDROCK_PROMPT_CACHE", "0") == "1":
        system.append({"cachePoint": {"type": "default"}})
    response = _get_client().converse(
        modelId=model_id,
        system=system,
        messages=[{"role": "user", "content": [{"text": user_prompt}]}],
        inferenceConfig={"maxTokens": max_tokens, "temperature": temperature},
    )
    return response["output"]["message"]["content"][0]["text"], response.get("usage", {})


def generate(system_prompt: str, user_prompt: str, deadline: float | None = None,
             model_ids: list[str] | None = None, temperature: float = 0.0,
             max_tokens: int = 1024) -> tuple[str, str, dict]:
    """deadline (theo _now): quá hạn thì không thử model dự phòng nữa. model_ids: ghi đè danh sách model.

    Mặc định temperature 0 và 1024 token cho /analyze; /simulate truyền giá trị riêng."""
    if model_ids is None:
        model_ids = [os.getenv("BEDROCK_MODEL_ID", ""), os.getenv("BEDROCK_FALLBACK_MODEL_ID", "")]
    models = [m for m in model_ids if m]
    if not models:
        raise LLMUnavailable("BEDROCK_MODEL_ID chưa được cấu hình")
    last_error = None
    for index, model_id in enumerate(models):
        if index > 0 and deadline is not None and _now() >= deadline:
            break
        try:
            text, usage = _converse(model_id, system_prompt, user_prompt,
                                    temperature=temperature, max_tokens=max_tokens)
            return text, model_id, usage
        except (BotoCoreError, ClientError, KeyError, IndexError) as err:
            last_error = err
    raise LLMUnavailable(type(last_error).__name__)
