// Tạo lời thoại cho nhân vật trong Practice Mode (docs/practice-mode-spec.md mục 6).
// Gọi POST /simulate của ai-service; lỗi hoặc quá thời gian thì dùng câu soạn sẵn của kịch bản.
const MAX_TURNS = 10;
const MAX_USER_TEXT = 500;
const MAX_CONTEXT_MESSAGES = 20;
const MAX_BOT_TEXT = 600;

const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LONG_DIGITS_RE = /\d{6,}/g;
// Cùng quy tắc với ai-service/simulator.py.
const URL_RE =
  /https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|vn|xyz|top|vip|cc|tk|ml|ga|cf|info|io|me|app|link|site|online|shop)\b\S*/gi;

// Tin của người dùng: che dãy từ 6 chữ số liền nhau (OTP, số tài khoản, số điện thoại) trước khi lưu và gửi LLM.
function maskUserText(text) {
  return String(text ?? '').replace(LONG_DIGITS_RE, '[số đã ẩn]').trim();
}

// Lời của bot: không được chứa link hay số tài khoản thật.
function scrubBotText(text) {
  return String(text ?? '')
    .replace(INVISIBLE_RE, '')
    .replace(URL_RE, '[đường link giả mạo]')
    .replace(LONG_DIGITS_RE, '[số tài khoản giả lập]')
    .trim()
    .slice(0, MAX_BOT_TEXT);
}

// ai-service chạy cùng origin với AWS_LLM_API_URL, đường dẫn /simulate.
function simulateUrlFrom(analyzeUrl) {
  if (!analyzeUrl) return '';
  try {
    return new URL('/simulate', analyzeUrl).href;
  } catch {
    return '';
  }
}

// Chỉ gửi những gì LLM cần để đóng vai. Không gửi nhãn đáp án, tên kịch bản hay loại lừa đảo.
// outline là mạch kịch bản (các tin soạn sẵn theo thứ tự): AI bám theo mạch này nhưng tự viết lại lời thoại
// cho hợp với câu người dùng vừa nói. next_step là bước tiếp theo trong mạch (số tin của nhân vật đã có).
function toSimulateRequest(scenario, messages, botTurnIndex = 0) {
  return {
    bot_name: scenario.botName,
    persona: scenario.persona,
    signals: scenario.signals.map(({ id, hint }) => ({ id, hint })),
    outline: scenario.script.map((line) => line.text),
    next_step: Math.max(0, botTurnIndex),
    messages: messages.slice(-MAX_CONTEXT_MESSAGES).map((m) => ({ sender: m.sender, text: String(m.text ?? '') })),
  };
}

function scriptReply(scenario, botTurnIndex) {
  const line = scenario.script[Math.min(Math.max(botTurnIndex, 0), scenario.script.length - 1)];
  return { text: line.text, signalIds: [...line.signalIds], source: 'script' };
}

const STATUS_HINTS = {
  401: ' (sai AWS_LLM_API_KEY)',
  404: ' (ai-service chưa có /simulate, cần cập nhật và restart)',
  502: ' (Bedrock lỗi)',
};

// Gọi ai-service. Trả { reply } nếu có lời thoại hợp lệ, hoặc { failure } với lý do để ghi log.
async function callSimulator({ scenario, messages, botTurnIndex }, { fetchImpl, url, apiKey, timeoutMs }) {
  if (!url) return { failure: 'chưa cấu hình AWS_LLM_API_URL' };
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify(toSimulateRequest(scenario, messages, botTurnIndex)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) {
      return { failure: `ai-service trả ${res.status}${STATUS_HINTS[res.status] ?? ''}` };
    }
    const data = await res.json();
    const text = typeof data?.reply === 'string' ? scrubBotText(data.reply) : '';
    if (!text) return { failure: 'lời thoại rỗng hoặc sai định dạng' };
    const allowed = new Set(scenario.signals.map((s) => s.id));
    const ids = Array.isArray(data.signals) ? data.signals.filter((id) => allowed.has(id)) : [];
    return { reply: { text, signalIds: [...new Set(ids)], source: 'llm' } };
  } catch (err) {
    return { failure: `không gọi được ai-service (${err?.name || 'lỗi'})` };
  }
}

async function reply({ scenario, messages, botTurnIndex }, options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    url = simulateUrlFrom(process.env.AWS_LLM_API_URL),
    apiKey = process.env.AWS_LLM_API_KEY || '',
    timeoutMs = 12000,
  } = options;

  const result = await callSimulator({ scenario, messages, botTurnIndex }, { fetchImpl, url, apiKey, timeoutMs });
  if (result.reply) return result.reply;
  // Ghi rõ lý do để biết vì sao bot trả lời cứng nhắc. Không log nội dung tin nhắn.
  console.warn(`[simulator] dùng câu soạn sẵn: ${result.failure}`);
  return scriptReply(scenario, botTurnIndex);
}
// Chỉ những trường người dùng được thấy trong lúc chat.
function publicMessage(message) {
  return {
    _id: String(message._id),
    sender: message.sender,
    text: message.text,
    createdAt: message.createdAt,
  };
}

function publicSession(session, scenario) {
  return {
    id: String(session._id),
    botName: scenario.botName,
    status: session.status,
    turnsCount: session.turnsCount,
    maxTurns: MAX_TURNS,
    messages: session.messages.map(publicMessage),
  };
}

function toSignalView({ id, kind, title, explanation }) {
  return { id, kind, title, explanation };
}

// Bản tổng kết sau khi gửi nhận định: đáp án và dấu hiệu theo từng tin của nhân vật.
function buildDebrief(session, scenario) {
  const byId = new Map(scenario.signals.map((s) => [s.id, s]));
  return {
    sessionId: String(session._id),
    userGuess: session.userGuess,
    actualLabel: session.actualLabel,
    isCorrect: session.isCorrect,
    turnsCount: session.turnsCount,
    scenario: {
      title: scenario.title,
      botName: scenario.botName,
      scamType: scenario.scamType,
      summary: scenario.summary,
      lessons: [...scenario.lessons],
      keySignals: scenario.signals.map(toSignalView),
    },
    messages: session.messages.map((m) => ({
      ...publicMessage(m),
      signals:
        m.sender === 'bot'
          ? (m.signalIds || []).filter((id) => byId.has(id)).map((id) => toSignalView(byId.get(id)))
          : [],
    })),
  };
}

module.exports = {
  MAX_TURNS,
  MAX_USER_TEXT,
  MAX_CONTEXT_MESSAGES,
  maskUserText,
  scrubBotText,
  simulateUrlFrom,
  toSimulateRequest,
  scriptReply,
  reply,
  publicMessage,
  publicSession,
  buildDebrief,
};
