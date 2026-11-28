const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const REQUIRED = ['MONGODB_URI', 'JWT_SECRET'];

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(`Thiếu biến môi trường bắt buộc trong backend/.env: ${missing.join(', ')}`);
}

// Số lớp proxy đứng trước server (ví dụ 1 khi chỉ có Cloudflare). 0 = không tin header X-Forwarded-For.
// Chỉ nhận số nguyên để không lỡ bật "tin mọi proxy" (giá trị true) làm giả được IP của người dùng.
function parseTrustProxy(raw) {
  if (raw === undefined || String(raw).trim() === '') return 0;
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error(
      'TRUST_PROXY trong backend/.env phải là số nguyên từ 0 đến 10 (số lớp proxy phía trước server, ví dụ 1 khi chỉ có Cloudflare).'
    );
  }
  return hops;
}

module.exports = {
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  // Bỏ dấu "/" ở cuối: header Origin của trình duyệt không có dấu này, nên "https://app.vercel.app/" sẽ làm CORS từ chối.
  CLIENT_URL: (process.env.CLIENT_URL || 'http://localhost:5173').trim().replace(/\/+$/, ''),
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  parseTrustProxy,
  AWS_LLM_API_URL: process.env.AWS_LLM_API_URL || '',
  AWS_LLM_API_KEY: process.env.AWS_LLM_API_KEY || '',
  GOOGLE_SAFE_BROWSING_KEY: process.env.GOOGLE_SAFE_BROWSING_KEY || '',
};
