const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

// Đặt biến môi trường TRƯỚC khi nạp app. dotenv không ghi đè biến đã có,
// nên test không bao giờ dùng MONGODB_URI thật của Atlas trong backend/.env.
process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { app, io } = require('../src/app');
const User = require('../src/models/User');
const EmailOtp = require('../src/models/EmailOtp');
const mailer = require('../src/services/mailer.service');
const { adminOnly } = require('../src/middlewares/auth');
const { resetAuthRateLimits, createOtpEmailRateLimit } = require('../src/middlewares/rateLimit');

// Không gửi email thật: thay hàm gửi của mailer, ghi lại để test lấy mã OTP.
let sentMails = [];
let failNextSend = false;
const realMailer = { ...mailer };
mailer.sendOtpEmail = async (mail) => {
  if (failNextSend) {
    failNextSend = false;
    throw new Error('SMTP giả lập lỗi');
  }
  sentMails.push({ type: 'otp', ...mail });
};
mailer.sendAccountExistsEmail = async (mail) => {
  sentMails.push({ type: 'exists', ...mail });
};

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_test' });
  await Promise.all([User.init(), EmailOtp.init()]); // đảm bảo index unique đã được tạo trước khi test
});

after(async () => {
  Object.assign(mailer, realMailer);
  await mongoose.disconnect();
  await mongod.stop();
  io.close();
});

beforeEach(async () => {
  await User.deleteMany({});
  await EmailOtp.deleteMany({});
  await mongoose.connection.collection('blocks').deleteMany({});
  await resetAuthRateLimits();
  sentMails = [];
  failNextSend = false;
});

const emailOf = (username) => `${username.toLowerCase()}@test.vn`;
const otpMails = (to) => sentMails.filter((m) => m.type === 'otp' && m.to === to);
const lastOtp = (to) => otpMails(to).at(-1)?.otp;
const wrongOtpFor = (code) => (code === '000000' ? '111111' : '000000');

function startRegister(username = 'nguyen_van_a', password = 'password123', email = emailOf(username)) {
  return request(app).post('/api/auth/register').send({ username, email, password });
}

function verifyRegister(email, otp) {
  return request(app).post('/api/auth/register/verify').send({ email, otp });
}

// Đăng ký đầy đủ 2 bước, trả về response của bước xác nhận (201 + token).
async function register(username = 'nguyen_van_a', password = 'password123', email = emailOf(username)) {
  const start = await startRegister(username, password, email);
  assert.equal(start.status, 202, `đăng ký ${username}: ${JSON.stringify(start.body)}`);
  return verifyRegister(email.trim().toLowerCase(), lastOtp(email.trim().toLowerCase()));
}

function startLogin(email, password) {
  return request(app).post('/api/auth/login').send({ email, password });
}

function verifyLogin(email, otp) {
  return request(app).post('/api/auth/login/verify').send({ email, otp });
}

describe('GET /api/health', () => {
  test('trả 200 và trạng thái kết nối DB', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok', db: 'connected' });
  });
});

describe('POST /api/auth/register (bước 1: gửi mã)', () => {
  test('thông tin hợp lệ: trả 202, gửi mã 6 số tới email, chưa tạo tài khoản', async () => {
    const res = await startRegister();
    assert.equal(res.status, 202);
    assert.deepEqual(res.body, {
      otpRequired: true,
      email: 'nguyen_van_a@test.vn',
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
    });
    assert.equal(JSON.stringify(res.body).includes('token'), false);

    const mails = otpMails('nguyen_van_a@test.vn');
    assert.equal(mails.length, 1);
    assert.match(mails[0].otp, /^\d{6}$/);
    assert.equal(mails[0].purpose, 'register');
    assert.equal(mails[0].username, 'nguyen_van_a');
    assert.equal(await User.countDocuments(), 0);
  });

  test('không lưu mã OTP và mật khẩu dạng thô', async () => {
    await startRegister('nguyen_van_a', 'password123');
    const record = await EmailOtp.findOne({ email: 'nguyen_van_a@test.vn' }).lean();
    const otp = lastOtp('nguyen_van_a@test.vn');
    assert.equal(JSON.stringify(record).includes(otp), false);
    assert.match(record.codeHash, /^[0-9a-f]{64}$/);
    assert.match(record.passwordHash, /^\$2[aby]\$/);
  });

  test('email được chuẩn hóa: bỏ khoảng trắng, chữ thường', async () => {
    const res = await startRegister('nguyen_van_a', 'password123', '  Nguyen.A@Gmail.COM ');
    assert.equal(res.status, 202);
    assert.equal(res.body.email, 'nguyen.a@gmail.com');
    assert.equal(otpMails('nguyen.a@gmail.com').length, 1);
  });

  const invalidCases = [
    ['username quá ngắn', { username: 'ab', email: 'a@test.vn', password: 'password123' }],
    ['username quá dài', { username: 'a'.repeat(31), email: 'a@test.vn', password: 'password123' }],
    ['username có ký tự đặc biệt', { username: 'nguyen van a!', email: 'a@test.vn', password: 'password123' }],
    ['username có dấu tiếng Việt', { username: 'nguyễn_a', email: 'a@test.vn', password: 'password123' }],
    ['mật khẩu dưới 6 ký tự', { username: 'nguyen_van_a', email: 'a@test.vn', password: '12345' }],
    ['mật khẩu quá 72 byte', { username: 'nguyen_van_a', email: 'a@test.vn', password: 'a'.repeat(73) }],
    ['thiếu username', { email: 'a@test.vn', password: 'password123' }],
    ['thiếu password', { username: 'nguyen_van_a', email: 'a@test.vn' }],
    ['thiếu email', { username: 'nguyen_van_a', password: 'password123' }],
    ['email sai định dạng', { username: 'nguyen_van_a', email: 'khong-phai-email', password: 'password123' }],
    ['email có khoảng trắng ở giữa', { username: 'nguyen_van_a', email: 'a b@test.vn', password: 'password123' }],
    ['email quá dài', { username: 'nguyen_van_a', email: `${'a'.repeat(250)}@t.vn`, password: 'password123' }],
    ['email là object', { username: 'nguyen_van_a', email: { $ne: null }, password: 'password123' }],
    ['username là object', { username: { $ne: null }, email: 'a@test.vn', password: 'password123' }],
    ['password là số', { username: 'nguyen_van_a', email: 'a@test.vn', password: 123456 }],
  ];
  for (const [name, body] of invalidCases) {
    test(`từ chối ${name} bằng 400 và không gửi email`, async () => {
      const res = await request(app).post('/api/auth/register').send(body);
      assert.equal(res.status, 400);
      assert.equal(res.body.message, 'Tên người dùng, email hoặc mật khẩu không hợp lệ.');
      assert.equal(sentMails.length, 0);
    });
  }

  test('không gửi body vẫn trả 400, không làm sập server', async () => {
    const res = await request(app).post('/api/auth/register');
    assert.equal(res.status, 400);
  });

  test('JSON sai cú pháp trả 400 với thông báo tiếng Việt', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"username": ');
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'INVALID_JSON');
  });

  test('trùng username (kể cả khác hoa/thường) trả 409, không gửi email', async () => {
    await register('HoTro_MoMo_247');
    sentMails = [];
    const res = await startRegister('hotro_momo_247', 'password123', 'khac@test.vn');
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'USERNAME_TAKEN');
    assert.equal(res.body.message, 'Tên người dùng đã tồn tại.');
    assert.equal(sentMails.length, 0);
  });

  test('email đã có tài khoản: trả 202 như bình thường nhưng chỉ gửi thư báo, không gửi mã', async () => {
    await register('chu_email', 'password123', 'trung@test.vn');
    sentMails = [];

    const res = await startRegister('nguoi_khac', 'password123', 'Trung@Test.vn');
    assert.equal(res.status, 202);
    assert.equal(res.body.otpRequired, true);
    assert.deepEqual(sentMails, [{ type: 'exists', to: 'trung@test.vn', username: 'chu_email' }]);

    // Không có mã nào đúng, tài khoản thứ hai không được tạo.
    const verify = await verifyRegister('trung@test.vn', '123456');
    assert.equal(verify.status, 400);
    assert.equal(verify.body.code, 'OTP_INVALID');
    assert.equal(await User.countDocuments(), 1);
  });

  test('bấm đăng ký lại trong 60 giây: không gửi thêm email, mã cũ vẫn dùng được', async () => {
    await startRegister('nguyen_van_a', 'password123');
    const first = lastOtp('nguyen_van_a@test.vn');
    const again = await startRegister('nguyen_van_b', 'password456', 'nguyen_van_a@test.vn');

    assert.equal(again.status, 202);
    assert.ok(again.body.resendAfterSeconds > 0 && again.body.resendAfterSeconds <= 60);
    assert.equal(otpMails('nguyen_van_a@test.vn').length, 1);

    // Thông tin đăng ký lấy theo lần bấm gần nhất.
    const res = await verifyRegister('nguyen_van_a@test.vn', first);
    assert.equal(res.status, 201);
    assert.equal(res.body.user.username, 'nguyen_van_b');
  });

  test('gửi email lỗi: trả 503, không để lại mã, bấm lại gửi được ngay', async () => {
    failNextSend = true;
    const res = await startRegister();
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'EMAIL_SEND_FAILED');
    assert.equal(res.body.message, 'Không gửi được email mã xác nhận. Vui lòng thử lại sau ít phút.');
    assert.equal(await EmailOtp.countDocuments(), 0);

    const retry = await startRegister();
    assert.equal(retry.status, 202);
    assert.equal(otpMails('nguyen_van_a@test.vn').length, 1);
  });
});

describe('POST /api/auth/register/verify (bước 2: xác nhận mã)', () => {
  test('đúng mã: trả 201, token và user (không lộ passwordHash, email)', async () => {
    const res = await register();
    assert.equal(res.status, 201);
    assert.equal(typeof res.body.token, 'string');
    assert.deepEqual(Object.keys(res.body.user).sort(), ['id', 'role', 'username']);
    assert.equal(res.body.user.username, 'nguyen_van_a');
    assert.equal(res.body.user.role, 'user');
    assert.equal(JSON.stringify(res.body).includes('passwordHash'), false);
  });

  test('tài khoản lưu email chữ thường và mật khẩu đã băm', async () => {
    await register('nguyen_van_a', 'password123', 'Nguyen.A@Gmail.com');
    const saved = await User.findOne({ username: 'nguyen_van_a' }).select('+passwordHash +email +isDemoAccount');
    assert.equal(saved.email, 'nguyen.a@gmail.com');
    assert.notEqual(saved.passwordHash, 'password123');
    assert.match(saved.passwordHash, /^\$2[aby]\$/);
    assert.equal(saved.isDemoAccount, false);
    assert.equal(await EmailOtp.countDocuments(), 0, 'mã đã dùng phải bị xóa');
  });

  test('token chứa id, username, role và hết hạn sau 7 ngày', async () => {
    const res = await register();
    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);
    assert.equal(payload.id, res.body.user.id);
    assert.equal(payload.username, 'nguyen_van_a');
    assert.equal(payload.role, 'user');
    assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);
  });

  test('user mới luôn có role "user" dù client gửi role admin hoặc isDemoAccount', async () => {
    await request(app).post('/api/auth/register').send({
      username: 'ke_gian',
      email: 'ke_gian@test.vn',
      password: 'password123',
      role: 'admin',
      isFlagged: true,
      isDemoAccount: true,
    });
    const res = await request(app)
      .post('/api/auth/register/verify')
      .send({ email: 'ke_gian@test.vn', otp: lastOtp('ke_gian@test.vn'), role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'user');
    const saved = await User.findOne({ username: 'ke_gian' }).select('+isDemoAccount');
    assert.equal(saved.role, 'user');
    assert.equal(saved.isFlagged, false);
    assert.equal(saved.isDemoAccount, false);
  });

  test('giữ nguyên cách viết hoa/thường của username', async () => {
    const res = await register('HoTro_MoMo_247');
    assert.equal(res.body.user.username, 'HoTro_MoMo_247');
  });

  test('sai mã: 400 kèm số lần thử còn lại; sai 5 lần thì khóa mã, nhập đúng cũng không được', async () => {
    await startRegister();
    const email = 'nguyen_van_a@test.vn';
    const right = lastOtp(email);
    const wrong = wrongOtpFor(right);

    const first = await verifyRegister(email, wrong);
    assert.equal(first.status, 400);
    assert.equal(first.body.code, 'OTP_INVALID');
    assert.equal(first.body.message, 'Mã xác nhận không đúng. Bạn còn 4 lần thử.');

    for (let i = 0; i < 3; i += 1) await verifyRegister(email, wrong);
    const fifth = await verifyRegister(email, wrong);
    assert.equal(fifth.body.code, 'OTP_TOO_MANY_ATTEMPTS');

    const correct = await verifyRegister(email, right);
    assert.equal(correct.status, 400);
    assert.equal(correct.body.code, 'OTP_TOO_MANY_ATTEMPTS');
    assert.equal(await User.countDocuments(), 0);
  });

  test('đoán song song không vượt quá 5 lần thử', async () => {
    await startRegister();
    const email = 'nguyen_van_a@test.vn';
    const wrong = wrongOtpFor(lastOtp(email));
    await Promise.all(Array.from({ length: 10 }, () => verifyRegister(email, wrong)));
    const record = await EmailOtp.findOne({ email }).lean();
    assert.equal(record.attempts, 5);
  });

  test('mã không phải 6 chữ số: 400 và không tính vào số lần thử', async () => {
    await startRegister();
    for (const otp of ['12345', 'abcdef', '1234567', 123456, { $ne: null }, undefined]) {
      const res = await verifyRegister('nguyen_van_a@test.vn', otp);
      assert.equal(res.status, 400, String(otp));
      assert.equal(res.body.message, 'Mã xác nhận gồm 6 chữ số.');
    }
    const record = await EmailOtp.findOne({ email: 'nguyen_van_a@test.vn' }).lean();
    assert.equal(record.attempts, 0);
  });

  test('mã hết hạn sau 5 phút', async () => {
    await startRegister();
    await EmailOtp.updateOne({ email: 'nguyen_van_a@test.vn' }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await verifyRegister('nguyen_van_a@test.vn', lastOtp('nguyen_van_a@test.vn'));
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_EXPIRED');
  });

  test('mỗi mã chỉ dùng được một lần', async () => {
    await startRegister();
    const otp = lastOtp('nguyen_van_a@test.vn');
    assert.equal((await verifyRegister('nguyen_van_a@test.vn', otp)).status, 201);
    const again = await verifyRegister('nguyen_van_a@test.vn', otp);
    assert.equal(again.status, 400);
    assert.equal(await User.countDocuments(), 1);
  });

  test('email chưa từng đăng ký: 400 OTP_EXPIRED', async () => {
    const res = await verifyRegister('khong_co@test.vn', '123456');
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_EXPIRED');
  });

  test('hai người cùng chờ xác nhận một tên: người xác nhận sau nhận 409', async () => {
    await startRegister('dong_thoi', 'password123', 'a@test.vn');
    await startRegister('dong_thoi', 'password123', 'b@test.vn');
    const results = await Promise.all([
      verifyRegister('a@test.vn', lastOtp('a@test.vn')),
      verifyRegister('b@test.vn', lastOtp('b@test.vn')),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(results.find((r) => r.status === 409).body.code, 'USERNAME_TAKEN');
    assert.equal(await User.countDocuments({ usernameLower: 'dong_thoi' }), 1);
  });
});

describe('POST /api/auth/otp/resend', () => {
  test('trong 60 giây đầu: 429 kèm số giây phải đợi', async () => {
    await startRegister();
    const res = await request(app).post('/api/auth/otp/resend').send({ email: 'nguyen_van_a@test.vn', purpose: 'register' });
    assert.equal(res.status, 429);
    assert.equal(res.body.code, 'OTP_COOLDOWN');
    assert.ok(res.body.retryAfterSeconds > 0);
    assert.match(res.body.message, /^Vui lòng đợi \d+ giây rồi gửi lại mã\.$/);
  });

  test('sau 60 giây: gửi mã mới, mã cũ hết dùng được, số lần thử về 0', async () => {
    const email = 'nguyen_van_a@test.vn';
    await startRegister();
    const oldOtp = lastOtp(email);
    await verifyRegister(email, wrongOtpFor(oldOtp));
    await EmailOtp.updateOne({ email }, { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } });

    const res = await request(app).post('/api/auth/otp/resend').send({ email: 'Nguyen_Van_A@test.vn', purpose: 'register' });
    assert.equal(res.status, 202);
    assert.equal(res.body.resendAfterSeconds, 60);
    assert.equal(otpMails(email).length, 2);
    assert.equal((await EmailOtp.findOne({ email }).lean()).attempts, 0);

    const newOtp = lastOtp(email);
    if (newOtp !== oldOtp) {
      assert.equal((await verifyRegister(email, oldOtp)).status, 400);
    }
    assert.equal((await verifyRegister(email, newOtp)).status, 201);
  });

  test('gửi lại mã đăng nhập dùng đúng tên người dùng của tài khoản', async () => {
    await register('nguoi_dung', 'password123');
    await startLogin('nguoi_dung@test.vn', 'password123');
    await EmailOtp.updateOne({ email: 'nguoi_dung@test.vn', purpose: 'login' }, { $set: { lastSentAt: new Date(0) } });
    const res = await request(app).post('/api/auth/otp/resend').send({ email: 'nguoi_dung@test.vn', purpose: 'login' });
    assert.equal(res.status, 202);
    const mail = otpMails('nguoi_dung@test.vn').at(-1);
    assert.equal(mail.purpose, 'login');
    assert.equal(mail.username, 'nguoi_dung');
  });

  test('không có phiên đang chờ: 400 OTP_SESSION_EXPIRED', async () => {
    const res = await request(app).post('/api/auth/otp/resend').send({ email: 'khong_co@test.vn', purpose: 'login' });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_SESSION_EXPIRED');
    assert.equal(sentMails.length, 0);
  });

  test('purpose hoặc email không hợp lệ: 400', async () => {
    for (const body of [{ email: 'a@test.vn', purpose: 'reset' }, { email: { $ne: null }, purpose: 'login' }, {}]) {
      const res = await request(app).post('/api/auth/otp/resend').send(body);
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'INVALID_INPUT');
    }
  });
});

describe('POST /api/auth/login (email + mật khẩu, rồi OTP)', () => {
  beforeEach(async () => {
    await register('HoTro_MoMo_247', 'password123', 'hotro@test.vn');
    sentMails = [];
  });

  test('đúng email và mật khẩu: trả 202, gửi mã đăng nhập, chưa cấp token', async () => {
    const res = await startLogin('hotro@test.vn', 'password123');
    assert.equal(res.status, 202);
    assert.deepEqual(res.body, { otpRequired: true, email: 'hotro@test.vn', expiresInSeconds: 300, resendAfterSeconds: 60 });
    const mail = otpMails('hotro@test.vn')[0];
    assert.equal(mail.purpose, 'login');
    assert.equal(mail.username, 'HoTro_MoMo_247');
  });

  test('nhập đúng mã: trả 200, token và user có isFlagged', async () => {
    await startLogin('hotro@test.vn', 'password123');
    const res = await verifyLogin('hotro@test.vn', lastOtp('hotro@test.vn'));
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, 'string');
    assert.deepEqual(
      { ...res.body.user, id: undefined },
      { id: undefined, username: 'HoTro_MoMo_247', role: 'user', isFlagged: false }
    );
    const raw = JSON.stringify(res.body);
    assert.equal(raw.includes('passwordHash'), false);
    assert.equal(raw.includes('hotro@test.vn'), false);
  });

  test('email không phân biệt hoa/thường', async () => {
    const res = await startLogin('  HoTro@Test.VN ', 'password123');
    assert.equal(res.status, 202);
    assert.equal(res.body.email, 'hotro@test.vn');
  });

  test('mật khẩu vẫn phân biệt hoa/thường', async () => {
    const res = await startLogin('hotro@test.vn', 'PASSWORD123');
    assert.equal(res.status, 401);
  });

  test('sai mật khẩu và sai email trả cùng một thông báo 401, không gửi email', async () => {
    const wrongPassword = await startLogin('hotro@test.vn', 'sai_mat_khau');
    const wrongEmail = await startLogin('khong_ton_tai@test.vn', 'password123');
    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongEmail.status, 401);
    assert.equal(wrongPassword.body.message, 'Sai email hoặc mật khẩu.');
    assert.deepEqual(wrongEmail.body, wrongPassword.body);
    assert.equal(sentMails.length, 0);
  });

  test('không đăng nhập được bằng tên người dùng nữa', async () => {
    const byUsernameField = await request(app).post('/api/auth/login').send({ username: 'HoTro_MoMo_247', password: 'password123' });
    const usernameAsEmail = await startLogin('HoTro_MoMo_247', 'password123');
    assert.equal(byUsernameField.status, 401);
    assert.equal(usernameAsEmail.status, 401);
  });

  test('chặn NoSQL injection: email/password là object', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    assert.equal(res.status, 401);
  });

  test('thiếu thông tin trả 401, không làm sập server', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    assert.equal(res.status, 401);
  });

  test('sai mã đăng nhập: 400, không cấp token', async () => {
    await startLogin('hotro@test.vn', 'password123');
    const res = await verifyLogin('hotro@test.vn', wrongOtpFor(lastOtp('hotro@test.vn')));
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_INVALID');
    assert.equal(res.body.token, undefined);
  });

  test('mã đăng ký và mã đăng nhập tách biệt: không dùng chéo được', async () => {
    await startLogin('hotro@test.vn', 'password123');
    const res = await verifyRegister('hotro@test.vn', lastOtp('hotro@test.vn'));
    assert.equal(res.status, 400);
  });

  test('chưa qua bước mật khẩu thì không xin được mã đăng nhập', async () => {
    const res = await request(app).post('/api/auth/otp/resend').send({ email: 'hotro@test.vn', purpose: 'login' });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_SESSION_EXPIRED');
    assert.equal(sentMails.length, 0);
  });

  test('tài khoản demo (isDemoAccount) nhận token ngay, không gửi email', async () => {
    await User.updateOne({ username: 'HoTro_MoMo_247' }, { $set: { isDemoAccount: true } });
    const res = await startLogin('hotro@test.vn', 'password123');
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, 'string');
    assert.equal(res.body.user.username, 'HoTro_MoMo_247');
    assert.equal(sentMails.length, 0);
  });

  test('tài khoản cũ chưa có email không đăng nhập được', async () => {
    await User.create({ username: 'tai_khoan_cu', passwordHash: 'x' });
    const res = await startLogin('', 'password123');
    assert.equal(res.status, 401);
  });
});

describe('Giới hạn gửi mã OTP theo IP', () => {
  test('chỉ tính request thật sự gửi email, vượt giới hạn trả 429 tiếng Việt', async () => {
    const limited = express();
    limited.use(express.json());
    limited.post('/send', createOtpEmailRateLimit({ limit: 2 }), (req, res) => {
      if (req.body.send) res.locals.otpEmailSent = true;
      res.status(202).json({ ok: true });
    });

    for (let i = 0; i < 5; i += 1) {
      assert.equal((await request(limited).post('/send').send({ send: false })).status, 202);
    }
    assert.equal((await request(limited).post('/send').send({ send: true })).status, 202);
    assert.equal((await request(limited).post('/send').send({ send: true })).status, 202);
    const blocked = await request(limited).post('/send').send({ send: true });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'RATE_LIMITED');
    assert.equal(blocked.body.message, 'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau 15 phút.');
  });
});

describe('mailer.service', () => {
  test('escapeHtml chặn chèn HTML qua tên người dùng', () => {
    assert.equal(realMailer.escapeHtml('<b>"x"&\'y\'</b>'), '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;');
  });
});

describe('GET /api/auth/me', () => {
  test('có token hợp lệ trả 200 với thông tin người dùng', async () => {
    const { body } = await register();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      id: body.user.id,
      username: 'nguyen_van_a',
      role: 'user',
      isFlagged: false,
    });
  });

  test('không có header Authorization trả 401', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  test('sai định dạng Authorization trả 401', async () => {
    const { body } = await register();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Token ${body.token}`);
    assert.equal(res.status, 401);
  });

  test('token rác trả 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    assert.equal(res.status, 401);
  });

  test('token ký bằng secret khác trả 401', async () => {
    const { body } = await register();
    const forged = jwt.sign({ id: body.user.id, username: 'x', role: 'admin' }, 'secret-khac');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    assert.equal(res.status, 401);
  });

  test('token đã hết hạn trả 401', async () => {
    const { body } = await register();
    const expired = jwt.sign(
      { id: body.user.id, username: 'nguyen_van_a', role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    assert.equal(res.status, 401);
  });

  test('token hợp lệ nhưng user đã bị xóa trả 401', async () => {
    const { body } = await register();
    await User.deleteOne({ username: 'nguyen_van_a' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
    assert.equal(res.status, 401);
  });
});

describe('adminOnly', () => {
  function run(user) {
    const req = { user };
    const res = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    let nextCalled = false;
    adminOnly(req, res, () => {
      nextCalled = true;
    });
    return { res, nextCalled };
  }

  test('admin được đi tiếp', () => {
    const { res, nextCalled } = run({ id: '1', username: 'admin', role: 'admin' });
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
  });

  test('user thường bị 403', () => {
    const { res, nextCalled } = run({ id: '2', username: 'u', role: 'user' });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.message, 'Bạn không có quyền truy cập.');
  });

  test('chưa có req.user bị 403', () => {
    const { res, nextCalled } = run(undefined);
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  });
});

describe('GET /api/users', () => {
  test('chưa đăng nhập trả 401', async () => {
    const res = await request(app).get('/api/users');
    assert.equal(res.status, 401);
  });

  test('trả danh sách user khác, không có mình, bot mô phỏng, passwordHash và email', async () => {
    const me = await register('demo_user');
    await register('HoTro_MoMo_247');
    await register('ChuTro_AnhMinh');
    await User.create({ username: 'Bot_MoPhong', passwordHash: 'x', isSimulatorBot: true });

    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${me.body.token}`);
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.map((u) => u.username),
      ['ChuTro_AnhMinh', 'HoTro_MoMo_247']
    );
    const raw = JSON.stringify(res.body);
    assert.equal(raw.includes('passwordHash'), false);
    assert.equal(raw.includes('usernameLower'), false);
    assert.equal(raw.includes('@test.vn'), false);
    for (const u of res.body) {
      assert.deepEqual(Object.keys(u).sort(), [
        'hasBlockedMe',
        'id',
        'isBlockedByMe',
        'isFlagged',
        'reportCount',
        'username',
      ]);
    }
  });

  test('trả reportCount và isFlagged của đối phương', async () => {
    const me = await register('demo_user');
    await User.create({
      username: 'HoTro_MoMo_247',
      passwordHash: 'x',
      reportCount: 4,
      isFlagged: true,
    });
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${me.body.token}`);
    assert.equal(res.body[0].reportCount, 4);
    assert.equal(res.body[0].isFlagged, true);
  });

  test('gắn đúng cờ isBlockedByMe và hasBlockedMe theo collection blocks', async () => {
    const me = await register('demo_user');
    const a = await register('nguoi_toi_chan');
    const b = await register('nguoi_chan_toi');
    const c = await register('nguoi_binh_thuong');
    const oid = (r) => new mongoose.Types.ObjectId(r.body.user.id);

    await mongoose.connection.collection('blocks').insertMany([
      { blockerId: oid(me), blockedId: oid(a) },
      { blockerId: oid(b), blockedId: oid(me) },
      // Chặn nhau giữa hai người khác không được ảnh hưởng đến mình.
      { blockerId: oid(a), blockedId: oid(c) },
    ]);

    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${me.body.token}`);
    const byName = Object.fromEntries(res.body.map((u) => [u.username, u]));

    assert.equal(byName.nguoi_toi_chan.isBlockedByMe, true);
    assert.equal(byName.nguoi_toi_chan.hasBlockedMe, false);
    assert.equal(byName.nguoi_chan_toi.isBlockedByMe, false);
    assert.equal(byName.nguoi_chan_toi.hasBlockedMe, true);
    assert.equal(byName.nguoi_binh_thuong.isBlockedByMe, false);
    assert.equal(byName.nguoi_binh_thuong.hasBlockedMe, false);
  });

  test('chưa có ai chặn thì cả hai cờ đều false', async () => {
    const me = await register('demo_user');
    await register('nguoi_khac');
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${me.body.token}`);
    assert.equal(res.body[0].isBlockedByMe, false);
    assert.equal(res.body[0].hasBlockedMe, false);
  });
});

describe('Đường dẫn không tồn tại', () => {
  test('trả 404 với định dạng lỗi thống nhất', async () => {
    const res = await request(app).get('/api/khong-co');
    assert.equal(res.status, 404);
    assert.equal(res.body.code, 'NOT_FOUND');
  });
});
