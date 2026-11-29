const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

function createScamCheckRateLimit(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 60 * 1000,
    limit: options.limit ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
    handler: (req, res) => {
      res.status(429).json({
        message: 'Bạn đã gửi quá nhiều yêu cầu kiểm tra. Vui lòng thử lại sau 1 phút.',
        code: 'RATE_LIMITED',
      });
    },
  });
}

const scamCheckRateLimit = createScamCheckRateLimit();

module.exports = { createScamCheckRateLimit, scamCheckRateLimit };
