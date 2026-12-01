const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const User = require('../models/User');
const EmailOtp = require('../models/EmailOtp');
const mailer = require('../services/mailer.service');
const { JWT_SECRET } = require('../config/env');
const { authMiddleware, signToken } = require('../middlewares/auth');
const { otpEmailRateLimit, authFailureRateLimit } = require('../middlewares/rateLimit');

// auth.routes được mount tại /api (docs/auth-spec.md mục 3):
//   POST /api/auth/register, /api/auth/register/verify, /api/auth/login, /api/auth/login/verify,
//   /api/auth/otp/resend; GET /api/auth/me, /api/users

const router = express.Router();

const BCRYPT_COST = 10;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_BYTES = 72; // bcrypt chỉ dùng tối đa 72 byte đầu của mật khẩu
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MAX_LENGTH = 254;
const OTP_PATTERN = /^\d{6}$/;
const OTP_PURPOSES = ['register', 'login'];

const OTP_TTL_MS = 5 * 60 * 1000; // mã có hiệu lực 5 phút
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // tối thiểu 60 giây giữa hai lần gửi cho cùng một email
const OTP_MAX_ATTEMPTS = 5; // nhập sai 5 lần thì mã bị khóa, phải gửi lại mã mới

// Hash giả để login tốn thời gian tương đương dù email không tồn tại.
const DUMMY_HASH = bcrypt.hashSync('khong-ton-tai', BCRYPT_COST);

function isValidUsername(value) {
  return typeof value === 'string' && USERNAME_PATTERN.test(value.trim());
}

function isValidPassword(value) {
  return (
    typeof value === 'string' &&
    value.length >= PASSWORD_MIN_LENGTH &&
    Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES
  );
}

// Trả '' nếu không phải chuỗi, để không bị truyền object kiểu { "$ne": null } vào truy vấn MongoDB.
function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

// HMAC với JWT_SECRET: lộ database cũng không dò ngược được mã 6 số.
function hashOtp(code) {
  return crypto.createHmac('sha256', JWT_SECRET).update(code).digest('hex');
}

function otpMatches(code, codeHash) {
  const actual = Buffer.from(hashOtp(code), 'hex');
  const expected = Buffer.from(codeHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function secondsUntil(time, now) {
  return Math.max(0, Math.ceil((time - now) / 1000));
}

function otpPendingBody(email, record, now = Date.now()) {
  return {
    otpRequired: true,
    email,
    expiresInSeconds: secondsUntil(record.expiresAt.getTime(), now),
    resendAfterSeconds: secondsUntil(record.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS, now),
  };
}

function sessionUser(user) {
  return { id: String(user._id), username: user.username, role: user.role, isFlagged: user.isFlagged };
}

function emailSendFailed(cause) {
  console.error('[mail] Gửi email thất bại:', cause?.message || cause);
  const err = new Error('Không gửi được email mã xác nhận. Vui lòng thử lại sau ít phút.');
  err.status = 503;
  err.code = 'EMAIL_SEND_FAILED';
  return err;
}

/**
 * Tạo (hoặc thay) mã OTP cho (email, purpose) rồi gửi email qua send(code).
 * Nếu vừa gửi chưa quá 60 giây và mã cũ còn hạn: chỉ cập nhật `fields`, không gửi thêm email.
 */
async function issueOtp(res, { email, purpose, fields, send }) {
  const now = new Date();
  const existing = await EmailOtp.findOne({ email, purpose });
  if (existing && existing.expiresAt > now && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
    existing.set(fields);
    await existing.save();
    return existing;
  }

  const code = generateOtp();
  const record = await EmailOtp.findOneAndUpdate(
    { email, purpose },
    {
      $set: {
        ...fields,
        codeHash: hashOtp(code),
        attempts: 0,
        expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        lastSentAt: now,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }
  );

  try {
    await send(code);
  } catch (err) {
    // Không để lại mã chưa gửi được, người dùng bấm lại là gửi ngay (không phải chờ 60 giây).
    await EmailOtp.deleteOne({ _id: record._id });
    throw emailSendFailed(err);
  }
  res.locals.otpEmailSent = true;
  return record;
}

function otpError(res, code, message) {
  return res.status(400).json({ message, code });
}

/**
 * Kiểm tra mã OTP. Tăng số lần thử TRƯỚC khi so sánh (nguyên tử) để không đoán song song vượt giới hạn.
 * Đúng mã thì xóa bản ghi (mỗi mã chỉ dùng được một lần) và trả về bản ghi; sai thì đã trả lỗi 400 và trả null.
 */
async function consumeOtp(res, { email, purpose, otp }) {
  if (typeof otp !== 'string' || !OTP_PATTERN.test(otp.trim())) {
    otpError(res, 'OTP_INVALID', 'Mã xác nhận gồm 6 chữ số.');
    return null;
  }

  const now = new Date();
  const record = await EmailOtp.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: now }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );

  if (!record) {
    const stale = email ? await EmailOtp.exists({ email, purpose, expiresAt: { $gt: now } }) : null;
    if (stale) {
      otpError(res, 'OTP_TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai quá nhiều lần. Vui lòng bấm "Gửi lại mã" để nhận mã mới.');
    } else {
      otpError(res, 'OTP_EXPIRED', 'Mã xác nhận đã hết hạn. Vui lòng bấm "Gửi lại mã" để nhận mã mới.');
    }
    return null;
  }

  // emailTaken: email đã có tài khoản nên chưa từng gửi mã, mọi mã đều sai.
  if (record.emailTaken || !otpMatches(otp.trim(), record.codeHash)) {
    const left = OTP_MAX_ATTEMPTS - record.attempts;
    if (left > 0) {
      otpError(res, 'OTP_INVALID', `Mã xác nhận không đúng. Bạn còn ${left} lần thử.`);
    } else {
      otpError(res, 'OTP_TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai quá nhiều lần. Vui lòng bấm "Gửi lại mã" để nhận mã mới.');
    }
    return null;
  }

  const consumed = await EmailOtp.findOneAndDelete({ _id: record._id, codeHash: record.codeHash });
  if (!consumed) {
    otpError(res, 'OTP_EXPIRED', 'Mã xác nhận đã hết hạn. Vui lòng bấm "Gửi lại mã" để nhận mã mới.');
    return null;
  }
  return consumed;
}

// Bước 1 đăng ký: kiểm tra thông tin rồi gửi mã OTP tới email. Tài khoản chỉ được tạo ở bước 2.
router.post('/auth/register', otpEmailRateLimit, async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    const email = normalizeEmail(req.body?.email);

    if (!isValidUsername(username) || !isValidEmail(email) || !isValidPassword(password)) {
      return res.status(400).json({
        message: 'Tên người dùng, email hoặc mật khẩu không hợp lệ.',
        code: 'INVALID_INPUT',
      });
    }

    const cleanUsername = username.trim();
    const taken = await User.exists({ usernameLower: cleanUsername.toLowerCase() });
    if (taken) {
      return res.status(409).json({ message: 'Tên người dùng đã tồn tại.', code: 'USERNAME_TAKEN' });
    }

    // Email đã có tài khoản: vẫn trả 202 như bình thường (không để lộ email nào đã đăng ký),
    // nhưng gửi email báo cho chủ tài khoản thay vì gửi mã.
    const owner = await User.findOne({ email }).select('username').lean();
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    const record = await issueOtp(res, {
      email,
      purpose: 'register',
      fields: { username: cleanUsername, passwordHash, emailTaken: Boolean(owner) },
      send: (code) =>
        owner
          ? mailer.sendAccountExistsEmail({ to: email, username: owner.username })
          : mailer.sendOtpEmail({
              to: email,
              username: cleanUsername,
              otp: code,
              purpose: 'register',
              expiresInMinutes: OTP_TTL_MS / 60000,
            }),
    });

    return res.status(202).json(otpPendingBody(email, record));
  } catch (err) {
    return next(err);
  }
});

// Bước 2 đăng ký: đúng mã thì tạo tài khoản và đăng nhập luôn.
router.post('/auth/register/verify', authFailureRateLimit, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const record = await consumeOtp(res, { email, purpose: 'register', otp: req.body?.otp });
    if (!record) return undefined;

    let user;
    try {
      user = await User.create({ username: record.username, email, passwordHash: record.passwordHash });
    } catch (err) {
      // Trong lúc chờ nhập mã, tên hoặc email đã bị một tài khoản khác dùng.
      if (err.code === 11000) {
        if (err.keyPattern?.email) {
          return res.status(409).json({ message: 'Email này đã có tài khoản. Vui lòng đăng nhập.', code: 'EMAIL_TAKEN' });
        }
        return res.status(409).json({
          message: 'Tên người dùng đã tồn tại. Vui lòng đăng ký lại với tên khác.',
          code: 'USERNAME_TAKEN',
        });
      }
      throw err;
    }

    return res.status(201).json({
      token: signToken(user),
      user: { id: String(user._id), username: user.username, role: user.role },
    });
  } catch (err) {
    return next(err);
  }
});

// Bước 1 đăng nhập: đúng email + mật khẩu thì gửi mã OTP. Tài khoản demo của seed nhận token ngay.
router.post('/auth/login', authFailureRateLimit, otpEmailRateLimit, async (req, res, next) => {
  try {
    const { password } = req.body ?? {};
    const email = normalizeEmail(req.body?.email);
    const invalidCredentials = () =>
      res.status(401).json({ message: 'Sai email hoặc mật khẩu.', code: 'INVALID_CREDENTIALS' });

    if (!email || typeof password !== 'string') {
      return invalidCredentials();
    }

    const user = await User.findOne({ email }).select('+passwordHash +isDemoAccount');
    const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);

    if (!user || !passwordOk) {
      return invalidCredentials();
    }

    if (user.isDemoAccount) {
      return res.status(200).json({ token: signToken(user), user: sessionUser(user) });
    }

    const record = await issueOtp(res, {
      email,
      purpose: 'login',
      fields: { userId: user._id },
      send: (code) =>
        mailer.sendOtpEmail({
          to: email,
          username: user.username,
          otp: code,
          purpose: 'login',
          expiresInMinutes: OTP_TTL_MS / 60000,
        }),
    });

    return res.status(202).json(otpPendingBody(email, record));
  } catch (err) {
    return next(err);
  }
});

// Bước 2 đăng nhập: đúng mã thì cấp JWT.
router.post('/auth/login/verify', authFailureRateLimit, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const record = await consumeOtp(res, { email, purpose: 'login', otp: req.body?.otp });
    if (!record) return undefined;

    const user = await User.findById(record.userId);
    if (!user) {
      return otpError(res, 'OTP_EXPIRED', 'Mã xác nhận đã hết hạn. Vui lòng đăng nhập lại.');
    }

    return res.status(200).json({ token: signToken(user), user: sessionUser(user) });
  } catch (err) {
    return next(err);
  }
});

// Gửi lại mã cho phiên đăng ký / đăng nhập đang chờ xác nhận.
router.post('/auth/otp/resend', otpEmailRateLimit, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { purpose } = req.body ?? {};
    if (!isValidEmail(email) || !OTP_PURPOSES.includes(purpose)) {
      return res.status(400).json({ message: 'Yêu cầu gửi lại mã không hợp lệ.', code: 'INVALID_INPUT' });
    }

    const existing = await EmailOtp.findOne({ email, purpose });
    if (!existing) {
      return res.status(400).json({
        message:
          purpose === 'login'
            ? 'Phiên xác nhận đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Phiên xác nhận đã hết hạn. Vui lòng đăng ký lại.',
        code: 'OTP_SESSION_EXPIRED',
      });
    }

    const now = Date.now();
    const retryAfterSeconds = secondsUntil(existing.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS, now);
    if (retryAfterSeconds > 0) {
      return res.status(429).json({
        message: `Vui lòng đợi ${retryAfterSeconds} giây rồi gửi lại mã.`,
        code: 'OTP_COOLDOWN',
        retryAfterSeconds,
      });
    }

    let send;
    if (purpose === 'login') {
      const user = await User.findById(existing.userId).select('username').lean();
      if (!user) {
        await EmailOtp.deleteOne({ _id: existing._id });
        return res
          .status(400)
          .json({ message: 'Phiên xác nhận đã hết hạn. Vui lòng đăng nhập lại.', code: 'OTP_SESSION_EXPIRED' });
      }
      send = (code) =>
        mailer.sendOtpEmail({ to: email, username: user.username, otp: code, purpose, expiresInMinutes: OTP_TTL_MS / 60000 });
    } else if (existing.emailTaken) {
      const owner = await User.findOne({ email }).select('username').lean();
      send = () => mailer.sendAccountExistsEmail({ to: email, username: owner?.username || existing.username });
    } else {
      send = (code) =>
        mailer.sendOtpEmail({ to: email, username: existing.username, otp: code, purpose, expiresInMinutes: OTP_TTL_MS / 60000 });
    }

    const record = await issueOtp(res, { email, purpose, fields: {}, send });
    return res.status(202).json(otpPendingBody(email, record));
  } catch (err) {
    return next(err);
  }
});

router.get('/auth/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res
        .status(401)
        .json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', code: 'UNAUTHORIZED' });
    }

    return res.status(200).json({
      id: String(user._id),
      username: user.username,
      role: user.role,
      isFlagged: user.isFlagged,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', authMiddleware, async (req, res, next) => {
  try {
    const me = new mongoose.Types.ObjectId(req.user.id);

    const users = await User.find({ _id: { $ne: me }, isSimulatorBot: { $ne: true } })
      .sort({ username: 1 })
      .lean();

    // Model Block thuộc TV3 nên đọc trực tiếp collection "blocks" (blockerId, blockedId).
    // Khi Block.js có trong nhánh chính, thay bằng Block.find(...).
    const blocks = await mongoose.connection
      .collection('blocks')
      .find({ $or: [{ blockerId: me }, { blockedId: me }] })
      .project({ blockerId: 1, blockedId: 1 })
      .toArray();

    const blockedByMe = new Set();
    const blockedMe = new Set();
    for (const block of blocks) {
      if (String(block.blockerId) === req.user.id) blockedByMe.add(String(block.blockedId));
      if (String(block.blockedId) === req.user.id) blockedMe.add(String(block.blockerId));
    }

    return res.status(200).json(
      users.map((u) => ({
        id: String(u._id),
        username: u.username,
        reportCount: u.reportCount,
        isFlagged: u.isFlagged,
        isBlockedByMe: blockedByMe.has(String(u._id)),
        hasBlockedMe: blockedMe.has(String(u._id)),
      }))
    );
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
