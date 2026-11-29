const express = require('express');
const mongoose = require('mongoose');

const User = require('../models/User');
const Message = require('../models/Message');
const Blacklist = require('../models/Blacklist');
const ScamCheck = require('../models/ScamCheck');
const { authMiddleware } = require('../middlewares/auth');
const { scamCheckRateLimit } = require('../middlewares/rateLimit');
const { makeConversationId } = require('../utils/conversation');
const {
  riskLevelFromScore,
  selectClarificationQuestions,
  applyClarificationAnswers,
} = require('../services/clarification.service');
const defaultLinkAnalyzer = require('../services/linkAnalyzer.service');
const defaultLlmClient = require('../services/llmClient.service');

const SUSPICIOUS_TLDS = ['.xyz', '.top', '.tk', '.ml', '.ga', '.cf', '.vip', '.cc'];
const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'bom.so'];

function fallbackNormalizeUrl(url) {
  let s = String(url ?? '').trim().replace(/[.,;:!?)\]}'"]+$/, '');
  const m = s.match(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)(.*)$/i);
  if (m) s = m[1].toLowerCase() + m[2].toLowerCase() + m[3];
  return s.replace(/\/+$/, '');
}

async function fallbackAnalyzeLinks(urls) {
  const unique = [...new Set(urls.map(fallbackNormalizeUrl).filter(Boolean))];
  return unique.map((url) => {
    const flags = [];
    let host = '';
    try {
      host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      host = '';
    }
    if (/^https?:\/\/\d{1,3}(\.\d{1,3}){3}/i.test(url)) flags.push('has_ip_host');
    if (host && SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld))) flags.push('suspicious_tld');
    if (SHORTENERS.includes(host)) flags.push('shortened_url');
    if (host.includes('m0mo') || (host.includes('momo') && host !== 'momo.vn')) flags.push('typosquatting');
    return { url, flags, safe_browsing_flagged: false };
  });
}

async function fallbackAnalyzeConversation(input) {
  const messages = input.messages || [];
  const links = input.links || [];
  const qrTransfers = input.qrTransfers || [];
  const combined = messages.map((m) => String(m.text || '')).join(' ').toLowerCase();

  let score = 0;
  const suspiciousSigns = [];

  for (const link of links) {
    if (link.flags?.length > 0 || link.safe_browsing_flagged) {
      score += 25;
      suspiciousSigns.push({
        quote: link.url,
        explanation: `Đường link có dấu hiệu kỹ thuật đáng ngờ (${link.flags.join(', ') || 'Safe Browsing'}).`,
      });
    }
  }

  if (qrTransfers.length > 0) {
    score += 15;
  }

  if (/otp|ma xac nhan|xac minh|khoa vinh vien|trong 10 phut/.test(combined)) {
    score += 35;
    suspiciousSigns.push({
      quote: 'Yêu cầu xác minh / mã OTP / tạo áp lực thời gian',
      explanation: 'Tin nhắn có nội dung thúc ép hoặc yêu cầu thông tin xác thực nhạy cảm.',
    });
  }

  if (/ctv|cong tac vien|ung truoc|nap tien|hoa hong/.test(combined)) {
    score += 40;
    suspiciousSigns.push({
      quote: 'Tuyển cộng tác viên / ứng trước tiền nhận hoa hồng',
      explanation: 'Dấu hiệu kịch bản lừa đảo việc làm online yêu cầu nộp tiền trước.',
    });
  }

  const hitConfirmedBlacklist = [...links, ...qrTransfers].some(
    (item) => item.inBlacklist === true && item.sender !== 'user'
  );
  if (hitConfirmedBlacklist) {
    score = Math.max(score, 85);
    suspiciousSigns.push({
      quote: 'Liên kết hoặc số tài khoản trùng Blacklist',
      explanation: 'Thông tin thanh toán/đường dẫn đã bị nhiều người dùng báo cáo và xác nhận trong Blacklist.',
    });
  }

  score = Math.max(0, Math.min(100, score));
  const riskLevel = riskLevelFromScore(score);
  const advice =
    riskLevel === 'high'
      ? [
          'Không chuyển tiền, không bấm vào đường link và không cung cấp mã OTP.',
          'Chặn và báo cáo tài khoản này ngay để bảo vệ bản thân.',
        ]
      : riskLevel === 'medium'
        ? [
            'Xác minh lại danh tính đối phương qua kênh chính thức trước khi giao dịch.',
            'Không chuyển tiền hoặc cung cấp mã OTP khi chưa chắc chắn.',
          ]
        : ['Chưa phát hiện dấu hiệu đáng ngờ, vẫn nên kiểm tra kỹ trước khi chuyển tiền.'];

  return {
    riskScore: score,
    riskLevel,
    scamType: score >= 70 ? 'Link giả mạo (phishing)' : score >= 30 ? 'Lừa đảo tuyển cộng tác viên / việc làm' : 'Chưa xác định',
    suspiciousSigns,
    advice,
    analysisSource: 'heuristic',
    llmScore: null,
    heuristicScore: score,
    modelId: '',
    latencyMs: 0,
  };
}

function createScamCheckRouter(deps = {}) {
  const router = express.Router();
  const linkAnalyzer = deps.linkAnalyzer ?? defaultLinkAnalyzer;
  const llmClient = deps.llmClient ?? defaultLlmClient;
  const rateLimiter = deps.rateLimiter ?? scamCheckRateLimit;

  const normalizeUrl =
    typeof linkAnalyzer?.normalizeUrl === 'function' ? linkAnalyzer.normalizeUrl : fallbackNormalizeUrl;
  const analyzeLinks =
    typeof linkAnalyzer?.analyzeLinks === 'function' ? linkAnalyzer.analyzeLinks : fallbackAnalyzeLinks;
  const analyzeConversation =
    typeof llmClient?.analyzeConversation === 'function'
      ? llmClient.analyzeConversation
      : fallbackAnalyzeConversation;

  router.post('/analyze', authMiddleware, rateLimiter, async (req, res, next) => {
    try {
      const { targetUserId } = req.body ?? {};
      if (typeof targetUserId !== 'string' || !mongoose.isValidObjectId(targetUserId)) {
        return res.status(400).json({ message: 'Mã người dùng cần kiểm tra không hợp lệ.', code: 'INVALID_TARGET_USER' });
      }
      if (String(targetUserId) === String(req.user.id)) {
        return res.status(400).json({ message: 'Không thể tự kiểm tra tài khoản của chính mình.', code: 'INVALID_TARGET_USER' });
      }

      const targetUser = await User.findById(targetUserId).select('username reportCount isFlagged').lean();
      if (!targetUser) {
        return res.status(404).json({ message: 'Không tìm thấy người dùng.', code: 'USER_NOT_FOUND' });
      }

      const conversationId = makeConversationId(req.user.id, targetUserId);
      const totalMessages = await Message.countDocuments({ conversationId });
      if (totalMessages === 0) {
        return res.status(400).json({
          message: 'Cuộc trò chuyện chưa có tin nhắn nào để kiểm tra.',
          code: 'NO_MESSAGES',
        });
      }

      let rawMessages;
      if (totalMessages <= 30) {
        rawMessages = await Message.find({ conversationId }).sort({ createdAt: 1 }).lean();
      } else {
        const [firstFive, lastTwentyFive] = await Promise.all([
          Message.find({ conversationId }).sort({ createdAt: 1 }).limit(5).lean(),
          Message.find({ conversationId }).sort({ createdAt: -1 }).limit(25).lean(),
        ]);
        const deduped = new Map();
        for (const msg of [...firstFive, ...lastTwentyFive.reverse()]) {
          deduped.set(String(msg._id), msg);
        }
        rawMessages = [...deduped.values()].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      }

      const messages = rawMessages.map((msg) => ({
        sender: String(msg.senderId) === String(req.user.id) ? 'user' : 'target',
        text: msg.content || (msg.qrData?.isVietQR ? '[Ảnh QR chuyển khoản]' : ''),
      }));

      const linkSenderMap = new Map();
      const qrMap = new Map();

      for (const msg of rawMessages) {
        const sender = String(msg.senderId) === String(req.user.id) ? 'user' : 'target';
        if (Array.isArray(msg.extractedLinks)) {
          for (const rawUrl of msg.extractedLinks) {
            const norm = normalizeUrl(rawUrl);
            if (!norm) continue;
            const prevSender = linkSenderMap.get(norm);
            if (!prevSender || sender === 'target') {
              linkSenderMap.set(norm, sender);
            }
          }
        }
        if (msg.qrData?.isVietQR && msg.qrData.accountNumber) {
          const acc = String(msg.qrData.accountNumber).trim();
          if (!acc) continue;
          const existing = qrMap.get(acc);
          if (!existing || sender === 'target') {
            qrMap.set(acc, {
              bankName: msg.qrData.bankName || '',
              accountNumber: acc,
              amount: msg.qrData.amount ?? null,
              purpose: msg.qrData.purpose || '',
              sender,
            });
          }
        }
      }

      const uniqueUrls = [...linkSenderMap.keys()];
      const uniqueAccounts = [...qrMap.keys()];

      const [analyzedLinks, linkBlacklistRows, qrBlacklistRows] = await Promise.all([
        uniqueUrls.length > 0 ? analyzeLinks(uniqueUrls) : Promise.resolve([]),
        uniqueUrls.length > 0
          ? Blacklist.find({
              type: 'link',
              value: { $in: uniqueUrls },
              status: { $in: ['confirmed', 'pending'] },
            }).lean()
          : Promise.resolve([]),
        uniqueAccounts.length > 0
          ? Blacklist.find({
              type: 'bank_account',
              value: { $in: uniqueAccounts },
              status: { $in: ['confirmed', 'pending'] },
            }).lean()
          : Promise.resolve([]),
      ]);

      const linkBlacklistStatus = new Map(linkBlacklistRows.map((row) => [row.value, row.status]));
      const qrBlacklistStatus = new Map(qrBlacklistRows.map((row) => [row.value, row.status]));

      const links = (analyzedLinks || []).map((item) => {
        const url = normalizeUrl(item.url);
        const status = linkBlacklistStatus.get(url);
        return {
          url,
          flags: Array.isArray(item.flags) ? item.flags : [],
          safe_browsing_flagged: Boolean(item.safe_browsing_flagged),
          sender: linkSenderMap.get(url) || 'target',
          inBlacklist: status === 'confirmed',
          blacklistPending: status === 'pending',
        };
      });

      const qrTransfers = [...qrMap.values()].map((item) => {
        const status = qrBlacklistStatus.get(item.accountNumber);
        return {
          ...item,
          inBlacklist: status === 'confirmed',
          blacklistPending: status === 'pending',
        };
      });

      const analysis = await analyzeConversation({
        targetUsername: targetUser.username,
        targetReportCount: targetUser.reportCount || 0,
        messages,
        links,
        qrTransfers,
      });

      const initialScore = Math.max(0, Math.min(100, Math.round(Number(analysis.riskScore) || 0)));
      const riskLevel = riskLevelFromScore(initialScore);
      const scamType = analysis.scamType || 'Chưa xác định';
      const clarificationQuestions =
        riskLevel === 'medium'
          ? selectClarificationQuestions({
              hasQrTransfer: qrTransfers.length > 0,
              scamType,
            })
          : [];

      const created = await ScamCheck.create({
        requesterId: req.user.id,
        targetUserId,
        conversationId,
        initialScore,
        finalScore: initialScore,
        riskLevel,
        scamType,
        suspiciousSigns: Array.isArray(analysis.suspiciousSigns) ? analysis.suspiciousSigns : [],
        advice: Array.isArray(analysis.advice) ? analysis.advice : [],
        clarificationQuestions,
        analysisSource: analysis.analysisSource === 'heuristic' ? 'heuristic' : 'llm',
        llmScore: analysis.llmScore ?? null,
        heuristicScore: analysis.heuristicScore ?? 0,
        modelId: analysis.modelId || '',
        latencyMs: analysis.latencyMs ?? 0,
      });

      return res.status(200).json(created);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:checkId/clarify', authMiddleware, async (req, res, next) => {
    try {
      const { checkId } = req.params;
      if (!mongoose.isValidObjectId(checkId)) {
        return res.status(400).json({ message: 'Mã lượt kiểm tra không hợp lệ.', code: 'INVALID_CHECK_ID' });
      }

      const { answers } = req.body ?? {};
      if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ message: 'Vui lòng gửi câu trả lời làm rõ.', code: 'INVALID_ANSWERS' });
      }

      const hasInvalidFormat = answers.some(
        (item) =>
          !item ||
          typeof item.questionCode !== 'string' ||
          !['yes', 'no', 'unsure'].includes(item.answer)
      );
      if (hasInvalidFormat) {
        return res.status(400).json({ message: 'Định dạng câu trả lời không hợp lệ.', code: 'INVALID_ANSWERS' });
      }

      const check = await ScamCheck.findOne({ _id: checkId, requesterId: req.user.id });
      if (!check) {
        return res.status(404).json({ message: 'Không tìm thấy kết quả kiểm tra.', code: 'SCAM_CHECK_NOT_FOUND' });
      }

      if (!check.clarificationQuestions || check.clarificationQuestions.length === 0) {
        return res.status(400).json({
          message: 'Lượt kiểm tra này không có câu hỏi làm rõ.',
          code: 'NO_CLARIFICATION_QUESTIONS',
        });
      }

      const validCodes = new Set(check.clarificationQuestions.map((q) => q.questionCode));
      if (!answers.some((item) => validCodes.has(item.questionCode))) {
        return res.status(400).json({
          message: 'Không có câu trả lời nào khớp với bộ câu hỏi.',
          code: 'INVALID_ANSWERS',
        });
      }

      const updated = applyClarificationAnswers(check.initialScore, check.clarificationQuestions, answers);
      check.clarificationQuestions = updated.updatedQuestions;
      check.finalScore = updated.finalScore;
      check.riskLevel = updated.riskLevel;
      check.scoreChangeReason = updated.scoreChangeReason;
      await check.save();

      return res.status(200).json(check);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:checkId/feedback', authMiddleware, async (req, res, next) => {
    try {
      const { checkId } = req.params;
      if (!mongoose.isValidObjectId(checkId)) {
        return res.status(400).json({ message: 'Mã lượt kiểm tra không hợp lệ.', code: 'INVALID_CHECK_ID' });
      }

      const { feedback } = req.body ?? {};
      if (!['accurate', 'inaccurate'].includes(feedback)) {
        return res.status(400).json({ message: 'Giá trị phản hồi không hợp lệ.', code: 'INVALID_FEEDBACK' });
      }

      const check = await ScamCheck.findOne({ _id: checkId, requesterId: req.user.id });
      if (!check) {
        return res.status(404).json({ message: 'Không tìm thấy kết quả kiểm tra.', code: 'SCAM_CHECK_NOT_FOUND' });
      }

      check.userFeedback = feedback;
      await check.save();

      return res.status(200).json(check);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/history', authMiddleware, async (req, res, next) => {
    try {
      const checks = await ScamCheck.find({ requesterId: req.user.id })
        .populate('targetUserId', 'username')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      return res.status(200).json(checks);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

const router = createScamCheckRouter();
router.createScamCheckRouter = createScamCheckRouter;

module.exports = router;
