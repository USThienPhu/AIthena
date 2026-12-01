const mongoose = require('mongoose');

const User = require('../models/User');
const Block = require('../models/Block');
const Message = require('../models/Message');
const PracticeSession = require('../models/PracticeSession');
const { getScenario } = require('../config/practiceScenarios');
const defaultSimulator = require('./simulator.service');
const { makeConversationId } = require('../utils/conversation');

const { MAX_TURNS, MAX_USER_TEXT, maskUserText, publicMessage } = defaultSimulator;

const MAX_CONTENT_LENGTH = 2000;
const MAX_FIELD_LENGTH = 200;
const LINK_PATTERN = /https?:\/\/[^\s]+/gi;
const IMAGE_URL_PATTERN = /^\/uploads\/[A-Za-z0-9._-]+$/;

// Lỗi nghiệp vụ có thể hiển thị cho người dùng (socket emit message_error).
class ChatError extends Error {
  constructor(message, code = 'CHAT_ERROR') {
    super(message);
    this.name = 'ChatError';
    this.code = code;
  }
}

// Interface cho Practice Mode (docs/chat-spec.md mục 5).
class ChatPartner {
  // eslint-disable-next-line no-unused-vars
  async sendMessage(senderId, receiverId, payload) {
    throw new Error('Not implemented');
  }
}

function isObjectId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value) && /^[a-f\d]{24}$/i.test(value);
}

function optionalString(value, max = MAX_FIELD_LENGTH) {
  return typeof value === 'string' ? value.slice(0, max) : undefined;
}

// Chỉ giữ các trường đã biết với đúng kiểu; bỏ mọi trường lạ do client gửi lên.
function sanitizeQrData(qrData) {
  if (!qrData || typeof qrData !== 'object' || Array.isArray(qrData)) return undefined;
  const clean = {
    raw: optionalString(qrData.raw, 1000),
    isVietQR: qrData.isVietQR === true,
    bankBin: optionalString(qrData.bankBin, 20),
    bankName: optionalString(qrData.bankName),
    accountNumber: optionalString(qrData.accountNumber, 50),
    amount: Number.isFinite(qrData.amount) && qrData.amount >= 0 ? qrData.amount : undefined,
    purpose: optionalString(qrData.purpose),
  };
  return Object.fromEntries(Object.entries(clean).filter(([, v]) => v !== undefined));
}

function extractLinks(content, qrData) {
  const links = new Set(content.match(LINK_PATTERN) || []);
  if (qrData?.raw && /^https?:\/\//i.test(qrData.raw)) links.add(qrData.raw);
  return [...links];
}

// Gửi tin giữa hai người dùng thật: kiểm tra, lưu MongoDB, trả về tin đã lưu.
// Việc phát realtime do chat.socket.js đảm nhiệm.
class HumanPartner extends ChatPartner {
  async sendMessage(senderId, receiverId, payload) {
    const body = payload && typeof payload === 'object' ? payload : {};
    const sender = String(senderId);

    if (!isObjectId(receiverId)) {
      throw new ChatError('Người nhận không hợp lệ.', 'INVALID_RECEIVER');
    }
    if (receiverId === sender) {
      throw new ChatError('Bạn không thể nhắn tin cho chính mình.', 'INVALID_RECEIVER');
    }

    const type = body.type === 'image' ? 'image' : 'text';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (content.length > MAX_CONTENT_LENGTH) {
      throw new ChatError(`Tin nhắn không được dài quá ${MAX_CONTENT_LENGTH} ký tự.`, 'CONTENT_TOO_LONG');
    }

    let imageUrl = '';
    if (type === 'image') {
      if (typeof body.imageUrl !== 'string' || !IMAGE_URL_PATTERN.test(body.imageUrl)) {
        throw new ChatError('Đường dẫn ảnh không hợp lệ.', 'INVALID_IMAGE');
      }
      imageUrl = body.imageUrl;
    } else if (!content) {
      throw new ChatError('Tin nhắn không được để trống.', 'EMPTY_MESSAGE');
    }

    const receiverExists = await User.exists({ _id: receiverId });
    if (!receiverExists) {
      throw new ChatError('Không tìm thấy người nhận.', 'RECEIVER_NOT_FOUND');
    }

    const blocked = await Block.exists({
      $or: [
        { blockerId: sender, blockedId: receiverId },
        { blockerId: receiverId, blockedId: sender },
      ],
    });
    if (blocked) {
      throw new ChatError('Không thể gửi tin nhắn vì cuộc trò chuyện đã bị chặn.', 'CONVERSATION_BLOCKED');
    }

    const qrData = type === 'image' ? sanitizeQrData(body.qrData) : undefined;
    const saved = await Message.create({
      conversationId: makeConversationId(sender, receiverId),
      senderId: sender,
      receiverId,
      type,
      content,
      imageUrl,
      extractedLinks: extractLinks(content, qrData),
      ...(qrData ? { qrData } : {}),
    });
    return saved.toJSON();
  }
}

// Chế độ luyện tập (docs/practice-mode-spec.md): tin lưu trong PracticeSession.messages, không ghi collection
// `messages`. Gọi qua REST, không qua Socket.IO. Tham số thứ hai của interface là id phiên luyện tập.
class SimulatorBotPartner extends ChatPartner {
  constructor({ simulator = defaultSimulator } = {}) {
    super();
    this.simulator = simulator;
  }

  async sendMessage(userId, sessionId, payload) {
    const body = payload && typeof payload === 'object' ? payload : {};
    if (!isObjectId(sessionId)) {
      throw new ChatError('Phiên luyện tập không hợp lệ.', 'INVALID_SESSION_ID');
    }
    const raw = typeof body.content === 'string' ? body.content.trim() : '';
    if (!raw) throw new ChatError('Tin nhắn không được để trống.', 'EMPTY_MESSAGE');
    if (raw.length > MAX_USER_TEXT) {
      throw new ChatError(`Tin nhắn luyện tập không được dài quá ${MAX_USER_TEXT} ký tự.`, 'CONTENT_TOO_LONG');
    }

    // Một lệnh cập nhật duy nhất kiểm tra chủ phiên, trạng thái và số lượt, để hai request đồng thời không vượt giới hạn.
    const session = await PracticeSession.findOneAndUpdate(
      { _id: sessionId, userId: String(userId), status: 'active', turnsCount: { $lt: MAX_TURNS } },
      {
        $push: { messages: { sender: 'user', text: maskUserText(raw), signalIds: [], source: 'user' } },
        $inc: { turnsCount: 1 },
      },
      { returnDocument: 'after' }
    );
    if (!session) throw await this.#explainRejection(userId, sessionId);

    const scenario = getScenario(session.scenarioId);
    const botTurnIndex = session.messages.filter((m) => m.sender === 'bot').length;
    const bot = await this.simulator.reply({ scenario, messages: session.messages, botTurnIndex });
    const botDoc = {
      sender: 'bot',
      text: bot.text,
      signalIds: bot.signalIds,
      source: bot.source,
      createdAt: new Date(),
    };

    // Người dùng có thể đã gửi nhận định trong lúc chờ bot: khi đó không thêm tin bot nữa.
    const saved = await PracticeSession.findOneAndUpdate(
      { _id: session._id, status: 'active' },
      { $push: { messages: botDoc } },
      { returnDocument: 'after' }
    );
    const userMessage = session.messages[session.messages.length - 1];
    const botMessage = saved ? saved.messages[saved.messages.length - 1] : null;
    return {
      userMessage: publicMessage(userMessage),
      botMessage: botMessage ? publicMessage(botMessage) : null,
      turnsCount: session.turnsCount,
      maxTurns: MAX_TURNS,
    };
  }

  async #explainRejection(userId, sessionId) {
    const existing = await PracticeSession.findOne({ _id: sessionId, userId: String(userId) })
      .select('status')
      .lean();
    if (!existing) return new ChatError('Không tìm thấy phiên luyện tập.', 'PRACTICE_SESSION_NOT_FOUND');
    if (existing.status === 'finished') return new ChatError('Phiên luyện tập đã kết thúc.', 'PRACTICE_FINISHED');
    return new ChatError(
      `Bạn đã dùng hết ${MAX_TURNS} lượt nhắn. Hãy gửi nhận định của bạn.`,
      'PRACTICE_TURN_LIMIT'
    );
  }
}

module.exports = {
  ChatPartner,
  HumanPartner,
  SimulatorBotPartner,
  ChatError,
  MAX_CONTENT_LENGTH,
  isObjectId,
};
