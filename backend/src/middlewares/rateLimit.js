const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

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

const scamCheckRateLimit = createScamCheckRateLimit();
const practiceRateLimit = createPracticeRateLimit();

module.exports = { createScamCheckRateLimit, scamCheckRateLimit, createPracticeRateLimit, practiceRateLimit };
