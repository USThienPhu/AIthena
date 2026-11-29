const express = require('express');
const mongoose = require('mongoose');

const User = require('../models/User');
const Message = require('../models/Message');
const Report = require('../models/Report');
const Block = require('../models/Block');
const Blacklist = require('../models/Blacklist');
const { authMiddleware } = require('../middlewares/auth');
const { makeConversationId } = require('../utils/conversation');
const linkAnalyzer = require('../services/linkAnalyzer.service');

const router = express.Router();

const VALID_REASONS = ['impersonation', 'investment_scam', 'job_scam', 'phishing', 'other'];
const REASON_SUMMARIES = {
  impersonation: 'Giả danh tổ chức/ngân hàng (từ báo cáo)',
  investment_scam: 'Lừa đảo đầu tư (từ báo cáo)',
  job_scam: 'Lừa đảo tuyển CTV/việc làm (từ báo cáo)',
  phishing: 'Link giả mạo / đánh cắp OTP (từ báo cáo)',
  other: 'Dấu hiệu lừa đảo từ báo cáo người dùng',
};

function normalizeUrl(url) {
  if (typeof linkAnalyzer?.normalizeUrl === 'function') {
    return linkAnalyzer.normalizeUrl(url);
  }
  let s = String(url ?? '').trim().replace(/[.,;:!?)\]}'"]+$/, '');
  const m = s.match(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)(.*)$/i);
  if (m) s = m[1].toLowerCase() + m[2].toLowerCase() + m[3];
  return s.replace(/\/+$/, '');
}

router.post('/reports', authMiddleware, async (req, res, next) => {
  try {
    const { reportedUserId, reason, description = '', evidenceMessageIds = [] } = req.body ?? {};

    if (typeof reportedUserId !== 'string' || !mongoose.isValidObjectId(reportedUserId)) {
      return res.status(400).json({ message: 'Tài khoản bị báo cáo không hợp lệ.', code: 'INVALID_REPORTED_USER' });
    }
    if (String(reportedUserId) === String(req.user.id)) {
      return res.status(400).json({ message: 'Không thể tự báo cáo tài khoản của chính mình.', code: 'INVALID_REPORTED_USER' });
    }
    if (!VALID_REASONS.includes(reason)) {
      return res.status(400).json({ message: 'Lý do báo cáo không hợp lệ.', code: 'INVALID_REASON' });
    }
    if (typeof description !== 'string' || description.length > 500) {
      return res.status(400).json({ message: 'Mô tả không được vượt quá 500 ký tự.', code: 'INVALID_DESCRIPTION' });
    }

    const targetExists = await User.exists({ _id: reportedUserId });
    if (!targetExists) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản bị báo cáo.', code: 'USER_NOT_FOUND' });
    }

    const alreadyReported = await Report.exists({
      reporterId: req.user.id,
      reportedUserId,
    });
    if (alreadyReported) {
      return res.status(409).json({
        message: 'Bạn đã báo cáo tài khoản này trước đó.',
        code: 'ALREADY_REPORTED',
      });
    }

    const validEvidenceIds = Array.isArray(evidenceMessageIds)
      ? [...new Set(evidenceMessageIds.filter((id) => typeof id === 'string' && mongoose.isValidObjectId(id)))].slice(0, 5)
      : [];

    const conversationId = makeConversationId(req.user.id, reportedUserId);
    const evidenceMessages =
      validEvidenceIds.length > 0
        ? await Message.find({ _id: { $in: validEvidenceIds }, conversationId }).lean()
        : [];
    const safeEvidenceIds = evidenceMessages.map((m) => m._id);

    let report;
    try {
      report = await Report.create({
        reporterId: req.user.id,
        reportedUserId,
        reason,
        description: description.trim(),
        evidenceMessageIds: safeEvidenceIds,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          message: 'Bạn đã báo cáo tài khoản này trước đó.',
          code: 'ALREADY_REPORTED',
        });
      }
      throw err;
    }

    let updatedUser = await User.findByIdAndUpdate(
      reportedUserId,
      { $inc: { reportCount: 1 } },
      { new: true }
    );

    if (updatedUser && updatedUser.reportCount >= 3 && !updatedUser.isFlagged) {
      updatedUser = await User.findByIdAndUpdate(
        reportedUserId,
        { $set: { isFlagged: true } },
        { new: true }
      );
      const io = req.app.get('io');
      if (io) {
        io.emit('user_flagged', {
          userId: String(reportedUserId),
          isFlagged: true,
          reportCount: updatedUser.reportCount,
        });
      }
    }

    const seenLinks = new Set();
    const seenAccounts = new Map();

    for (const msg of evidenceMessages) {
      if (Array.isArray(msg.extractedLinks)) {
        for (const rawUrl of msg.extractedLinks) {
          const norm = normalizeUrl(rawUrl);
          if (norm) seenLinks.add(norm);
        }
      }
      if (msg.qrData?.isVietQR && msg.qrData.accountNumber) {
        const account = String(msg.qrData.accountNumber).trim();
        if (account && !seenAccounts.has(account)) {
          seenAccounts.set(account, msg.qrData.bankBin || '');
        }
      }
    }

    const reasonSummary = REASON_SUMMARIES[reason] || REASON_SUMMARIES.other;
    const upsertTasks = [];

    for (const linkValue of seenLinks) {
      upsertTasks.push(
        Blacklist.findOneAndUpdate(
          { type: 'link', value: linkValue },
          {
            $inc: { reportCount: 1 },
            $setOnInsert: { status: 'pending', reasonSummary },
          },
          { upsert: true, new: true }
        )
      );
    }

    for (const [accountValue, bankBin] of seenAccounts.entries()) {
      upsertTasks.push(
        Blacklist.findOneAndUpdate(
          { type: 'bank_account', value: accountValue },
          {
            $inc: { reportCount: 1 },
            $setOnInsert: { status: 'pending', bankBin, reasonSummary },
          },
          { upsert: true, new: true }
        )
      );
    }

    await Promise.all(upsertTasks);

    return res.status(201).json({
      report,
      reportedUser: {
        id: String(updatedUser._id),
        reportCount: updatedUser.reportCount,
        isFlagged: updatedUser.isFlagged,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/blocks', authMiddleware, async (req, res, next) => {
  try {
    const { blockedId } = req.body ?? {};
    if (typeof blockedId !== 'string' || !mongoose.isValidObjectId(blockedId)) {
      return res.status(400).json({ message: 'Mã người dùng cần chặn không hợp lệ.', code: 'INVALID_BLOCKED_USER' });
    }
    if (String(blockedId) === String(req.user.id)) {
      return res.status(400).json({ message: 'Không thể tự chặn chính mình.', code: 'INVALID_BLOCKED_USER' });
    }

    const targetExists = await User.exists({ _id: blockedId });
    if (!targetExists) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.', code: 'USER_NOT_FOUND' });
    }

    await Block.findOneAndUpdate(
      { blockerId: req.user.id, blockedId },
      { $setOnInsert: { blockerId: req.user.id, blockedId } },
      { upsert: true, new: true }
    );

    return res.status(200).json({ blockedId: String(blockedId), blocked: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/blocks/:targetUserId', authMiddleware, async (req, res, next) => {
  try {
    const { targetUserId } = req.params;
    if (!mongoose.isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: 'Mã người dùng không hợp lệ.', code: 'INVALID_TARGET_USER' });
    }

    await Block.deleteOne({ blockerId: req.user.id, blockedId: targetUserId });
    return res.status(200).json({ blockedId: String(targetUserId), blocked: false });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
