"""Pydantic schemas cho ai-service (docs/aws-llm-service-spec.md mục 2)."""
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

# Giữ khớp với backend/src/config/scamTypes.js
SCAM_TYPES = [
    "Giả danh ngân hàng / ví điện tử",
    "Giả danh cơ quan chức năng",
    "Đánh cắp mã OTP / tài khoản",
    "Lừa đảo tuyển cộng tác viên / việc làm",
    "Lừa đảo đầu tư",
    "Link giả mạo (phishing)",
    "Lừa cài ứng dụng điều khiển từ xa",
    "Lừa đảo tình cảm",
    "Giả danh shipper / chuyển nhầm tiền",
    "Giả danh người thân / lãnh đạo",
    "Khác",
    "Chưa xác định",
]

Sender = Literal["user", "target"]


class ChatMessage(BaseModel):
    sender: Sender
    text: str


class LinkSignal(BaseModel):
    url: str
    flags: list[str] = []
    safe_browsing_flagged: bool = False
    official_domain: bool = False
    sender: Sender = "target"
    in_blacklist: bool = False
    blacklist_pending: bool = False


class QRSignal(BaseModel):
    bank_name: str = ""
    account_number: str
    amount: Optional[float] = None
    purpose: Optional[str] = ""
    sender: Sender = "target"
    in_blacklist: bool = False
    blacklist_pending: bool = False


class ExtractedSignals(BaseModel):
    links: list[LinkSignal] = []
    qr_transfers: list[QRSignal] = []


class AnalyzeRequest(BaseModel):
    target_username: str
    target_report_count: int = 0
    messages: list[ChatMessage]
    extracted_signals: ExtractedSignals


class SuspiciousSign(BaseModel):
    quote: str
    explanation: str


class AnalyzeResponse(BaseModel):
    risk_score: int = Field(ge=0, le=100)
    risk_level: Literal["low", "medium", "high"]
    scam_type: str
    suspicious_signs: list[SuspiciousSign] = []
    advice: list[str] = []
    # 1–3 câu hỏi người dùng có thể nhắn cho đối phương để kiểm chứng (chỉ khi risk_score 30–69).
    suggested_questions: list[str] = []

    @field_validator("suggested_questions", mode="before")
    @classmethod
    def _lenient_questions(cls, value):
        # Trường phụ: sai kiểu thì bỏ qua, không làm hỏng cả kết quả phân tích.
        if not isinstance(value, list):
            return []
        return [v for v in value if isinstance(v, str)]


class AnalyzeResult(AnalyzeResponse):
    model_id: str


class SimSignal(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    hint: str = Field(default="", max_length=300)


class SimMessage(BaseModel):
    sender: Literal["user", "bot"]
    text: str = Field(max_length=2000)


class SimulateRequest(BaseModel):
    """Yêu cầu đóng vai nhân vật cho Practice Mode (docs/aws-llm-service-spec.md mục 8)."""
    bot_name: str = Field(min_length=1, max_length=60)
    persona: str = Field(min_length=1, max_length=4000)
    signals: list[SimSignal] = Field(default=[], max_length=12)
    # Mạch kịch bản: các tin mẫu theo thứ tự. AI bám theo mạch nhưng tự viết lại lời thoại.
    outline: list[str] = Field(default=[], max_length=10)
    next_step: int = Field(default=0, ge=0, le=50)
    messages: list[SimMessage] = Field(min_length=1, max_length=40)


class SimulateResponse(BaseModel):
    reply: str
    signals: list[str] = []

    @field_validator("signals", mode="before")
    @classmethod
    def _lenient_signals(cls, value):
        # Trường phụ: sai kiểu thì bỏ qua, không làm hỏng lời thoại.
        if not isinstance(value, list):
            return []
        return [v for v in value if isinstance(v, str)]


class SimulateResult(SimulateResponse):
    model_id: str