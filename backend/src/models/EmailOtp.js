const mongoose = require('mongoose');

// Mã OTP đang chờ xác nhận (docs/auth-spec.md mục 2.2). Mỗi email chỉ có một bản ghi cho mỗi mục đích.
// Không lưu mã thô: codeHash = HMAC-SHA256(mã, JWT_SECRET).
const emailOtpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: ['register', 'login'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true }, // mã hết hiệu lực
    lastSentAt: { type: Date, required: true }, // để chặn gửi lại quá nhanh
    // purpose = 'register': thông tin tài khoản sẽ tạo sau khi xác nhận.
    // emailTaken = true khi email đã có tài khoản: không gửi mã, xác nhận luôn báo sai mã.
    username: { type: String },
    passwordHash: { type: String },
    emailTaken: { type: Boolean, default: false },
    // purpose = 'login'
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'email_otps' }
);

emailOtpSchema.index({ email: 1, purpose: 1 }, { unique: true });
// MongoDB tự xóa bản ghi 10 phút sau khi mã hết hạn (vẫn kịp bấm "Gửi lại mã").
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 10 * 60 });

module.exports = mongoose.models.EmailOtp || mongoose.model('EmailOtp', emailOtpSchema);
