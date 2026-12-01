const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    username: { type: String, unique: true, required: true, trim: true, minlength: 3, maxlength: 30 },
    // Bản chữ thường của username, dùng để chống tạo tài khoản trùng tên chỉ khác hoa/thường
    // (ví dụ "Admin" và "admin"). Tự sinh từ username, không nhận từ client.
    usernameLower: { type: String, unique: true, required: true, select: false },
    // Email dùng để đăng nhập và nhận OTP, luôn lưu chữ thường. Không bắt buộc ở tầng schema để tài khoản cũ
    // (tạo trước khi có email) và bot mô phỏng vẫn hợp lệ; API đăng ký luôn yêu cầu email.
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true, maxlength: 254, select: false },
    passwordHash: { type: String, required: true, select: false }, // mặc định ẩn khi query
    // Tài khoản demo do seed tạo (email @example.com không nhận được thư): đăng nhập không cần bước OTP.
    // Chỉ seed đặt được cờ này, API không nhận từ client.
    isDemoAccount: { type: Boolean, default: false, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    reportCount: { type: Number, default: 0 },
    isFlagged: { type: Boolean, default: false }, // true khi reportCount >= 3 hoặc Admin gắn cờ
    isSimulatorBot: { type: Boolean, default: false }, // chừa sẵn cho Practice Mode
  },
  { timestamps: true }
);

userSchema.pre('validate', function () {
  if (typeof this.username === 'string') {
    this.usernameLower = this.username.trim().toLowerCase();
  }
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
