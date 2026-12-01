const { rateLimit, ipKeyGenerator, MemoryStore } = require('express-rate-limit');

// Giới hạn theo người dùng đã đăng nhập (rơi về IP nếu chưa có req.user).
function createUserRateLimit({ windowMs = 60 * 1000, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
    handler: (req, res) => {
      res.status(429).json({ message, code: 'RATE_LIMITED' });
    },
  });
}

function createScamCheckRateLimit(options = {}) {
  return createUserRateLimit({
    windowMs: options.windowMs,
    limit: options.limit ?? 10,
    message: 'Bạn đã gửi quá nhiều yêu cầu kiểm tra. Vui lòng thử lại sau 1 phút.',
  });
}

// Practice Mode: mỗi tin nhắn gọi LLM nên cần giới hạn chi phí (docs/practice-mode-spec.md mục 4).
function createPracticeRateLimit(options = {}) {
  return createUserRateLimit({
    windowMs: options.windowMs,
    limit: options.limit ?? 20,
    message: 'Bạn đang nhắn quá nhanh. Vui lòng thử lại sau 1 phút.',
  });
}

const AUTH_WINDOW_MS = 15 * 60 * 1000;

// Đăng ký / đăng nhập (docs/auth-spec.md mục 3.6). Chưa đăng nhập nên đếm theo IP (mặc định của express-rate-limit).
// Cần đặt TRUST_PROXY đúng khi chạy sau Cloudflare, nếu không mọi người dùng chung một bộ đếm.
function createIpRateLimit({ windowMs = AUTH_WINDOW_MS, limit, message, requestWasSuccessful, store }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    store,
    // Request "thành công" không bị tính vào giới hạn.
    skipSuccessfulRequests: true,
    ...(requestWasSuccessful ? { requestWasSuccessful } : {}),
    handler: (req, res) => {
      res.status(429).json({ message, code: 'RATE_LIMITED' });
    },
  });
}

// Chỉ tính các request thật sự gửi email (route đặt res.locals.otpEmailSent = true), để bảo vệ hạn mức gửi mail.
function createOtpEmailRateLimit(options = {}) {
  return createIpRateLimit({
    windowMs: options.windowMs,
    limit: options.limit ?? 20,
    store: options.store,
    message: 'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    requestWasSuccessful: (req, res) => !res.locals.otpEmailSent,
  });
}

// Chỉ tính các lần thất bại (status >= 400): sai mật khẩu, sai mã OTP...
function createAuthFailureRateLimit(options = {}) {
  return createIpRateLimit({
    windowMs: options.windowMs,
    limit: options.limit ?? 30,
    store: options.store,
    message: 'Bạn đã thử sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
  });
}

const scamCheckRateLimit = createScamCheckRateLimit();
const practiceRateLimit = createPracticeRateLimit();

const authStores = { otpEmail: new MemoryStore(), authFailure: new MemoryStore() };
const otpEmailRateLimit = createOtpEmailRateLimit({ store: authStores.otpEmail });
const authFailureRateLimit = createAuthFailureRateLimit({ store: authStores.authFailure });

// Dùng trong test: xóa bộ đếm của các giới hạn đăng ký / đăng nhập.
function resetAuthRateLimits() {
  return Promise.all(Object.values(authStores).map((store) => store.resetAll()));
}

module.exports = {
  createScamCheckRateLimit,
  scamCheckRateLimit,
  createPracticeRateLimit,
  practiceRateLimit,
  createOtpEmailRateLimit,
  createAuthFailureRateLimit,
  otpEmailRateLimit,
  authFailureRateLimit,
  resetAuthRateLimits,
};
