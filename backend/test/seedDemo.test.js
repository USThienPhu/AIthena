const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { app, io } = require('../src/app');
const User = require('../src/models/User');
const Message = require('../src/models/Message');
const Blacklist = require('../src/models/Blacklist');
const Block = require('../src/models/Block');
const Report = require('../src/models/Report');
const ScamCheck = require('../src/models/ScamCheck');
const { makeConversationId } = require('../src/utils/conversation');
const {
  seedDemo,
  inspect,
  describeTarget,
  isLocalHost,
  DEMO_USERS,
  DEMO_SCENARIOS,
  DEMO_BLACKLIST,
  DEMO_CONVERSATIONS,
  DEMO_PASSWORD,
  DEMO_EMAIL_DOMAIN,
  demoEmailOf,
} = require('../src/seeds/seedDemo');

const TOTAL_USERS = DEMO_USERS.length;
const TOTAL_MESSAGES = DEMO_CONVERSATIONS.reduce((sum, c) => sum + c.messages.length, 0);
const TOTAL_BLACKLIST = DEMO_BLACKLIST.length;
// Mẫu username mà API đăng ký chấp nhận (auth.routes.js).
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_test_seed' });
});

after(async () => {
  io.close();
  await mongoose.disconnect();
  await mongod.stop();
});

async function usersByName() {
  const users = await User.find({}).select('+passwordHash +usernameLower +email +isDemoAccount').lean();
  return Object.fromEntries(users.map((u) => [u.username, u]));
}

describe('seedDemo: dữ liệu đúng spec (docs/testing-seed-spec.md)', () => {
  before(async () => {
    await mongoose.connection.db.dropDatabase();
    await seedDemo();
  });

  test('tạo đủ 5 tài khoản với role, reportCount, isFlagged đúng bảng 1.1', async () => {
    const users = await usersByName();
    assert.deepEqual(Object.keys(users).sort(), DEMO_USERS.map((u) => u.username).sort());
    for (const demo of DEMO_USERS) {
      const u = users[demo.username];
      assert.equal(u.role, demo.role, demo.username);
      assert.equal(u.reportCount, demo.reportCount, demo.username);
      assert.equal(u.isFlagged, demo.isFlagged, demo.username);
      assert.equal(u.usernameLower, demo.username.toLowerCase());
      assert.ok(await bcrypt.compare(DEMO_PASSWORD, u.passwordHash), `mật khẩu ${demo.username}`);
    }
  });

  test('2 mục Blacklist confirmed gốc đúng mục 1.2, và có mục pending cho TC-06', async () => {
    const items = await Blacklist.find({}).lean();
    assert.equal(items.length, TOTAL_BLACKLIST);
    const bank = items.find((i) => i.type === 'bank_account' && i.value === '123456789');
    const link = items.find((i) => i.type === 'link' && i.value === 'http://m0mo-xacminh.xyz');
    assert.ok(items.filter((i) => i.status === 'pending').length >= 1, 'TC-06 cần ít nhất 1 mục pending');
    assert.deepEqual(
      { value: bank.value, bankBin: bank.bankBin, reportCount: bank.reportCount, status: bank.status },
      { value: '123456789', bankBin: '970418', reportCount: 5, status: 'confirmed' }
    );
    assert.equal(bank.reasonSummary, 'Tài khoản giả danh hỗ trợ ví điện tử');
    assert.deepEqual(
      { value: link.value, reportCount: link.reportCount, status: link.status, reasonSummary: link.reasonSummary },
      { value: 'http://m0mo-xacminh.xyz', reportCount: 4, status: 'confirmed', reasonSummary: 'Tên miền giả mạo MoMo' }
    );
  });

  test('mỗi kịch bản là một hội thoại với demo_user, đúng người gửi, thứ tự và số tin', async () => {
    const users = await usersByName();
    const main = users.demo_user._id;
    const expected = Object.fromEntries(DEMO_CONVERSATIONS.map((c) => [c.peer, c.messages.length]));
    // 3 hội thoại gốc của spec giữ nguyên số tin.
    assert.equal(expected.HoTro_MoMo_247, 2);
    assert.equal(expected.TuyenDung_CTV_Online, 3);
    assert.equal(expected.ChuTro_AnhMinh, 2);
    for (const [peerName, count] of Object.entries(expected)) {
      const peer = users[peerName]._id;
      const msgs = await Message.find({ conversationId: makeConversationId(main, peer) }).sort({ createdAt: 1 }).lean();
      assert.equal(msgs.length, count, peerName);
      for (const m of msgs) {
        const pair = [String(m.senderId), String(m.receiverId)].sort();
        assert.deepEqual(pair, [String(main), String(peer)].sort(), `${peerName}: người gửi/nhận`);
        assert.equal(m.type, 'text');
      }
      const times = msgs.map((m) => m.createdAt.getTime());
      assert.deepEqual(times, [...times].sort((a, b) => a - b), `${peerName}: thứ tự thời gian`);
      assert.equal(new Set(times).size, times.length, `${peerName}: không trùng thời điểm`);
    }

    const ctv = await Message.find({ conversationId: makeConversationId(main, users.TuyenDung_CTV_Online._id) })
      .sort({ createdAt: 1 })
      .lean();
    assert.deepEqual(
      ctv.map((m) => (String(m.senderId) === String(main) ? 'demo_user' : 'TuyenDung_CTV_Online')),
      ['TuyenDung_CTV_Online', 'demo_user', 'TuyenDung_CTV_Online']
    );
    assert.match(ctv[2].content, /ứng trước một khoản nhỏ/);
  });

  test('tin lừa đảo của HoTro_MoMo_247 có extractedLinks và qrData BIDV', async () => {
    const users = await usersByName();
    const msgs = await Message.find({
      conversationId: makeConversationId(users.demo_user._id, users.HoTro_MoMo_247._id),
    })
      .sort({ createdAt: 1 })
      .lean();
    const scam = msgs[1];
    assert.match(scam.content, /m0mo-xacminh\.xyz/);
    assert.deepEqual(scam.extractedLinks, ['http://m0mo-xacminh.xyz']);
    assert.deepEqual(
      {
        isVietQR: scam.qrData.isVietQR,
        bankBin: scam.qrData.bankBin,
        bankName: scam.qrData.bankName,
        accountNumber: scam.qrData.accountNumber,
        amount: scam.qrData.amount,
        purpose: scam.qrData.purpose,
      },
      { isVietQR: true, bankBin: '970418', bankName: 'BIDV', accountNumber: '123456789', amount: 500000, purpose: 'Xac minh' }
    );
    assert.equal(msgs[0].qrData?.isVietQR ?? false, false);
  });

  test('mỗi tài khoản demo có email <username>@example.com, không trùng, đánh dấu isDemoAccount', async () => {
    const users = await usersByName();
    const emails = DEMO_USERS.map((u) => users[u.username].email);
    assert.equal(new Set(emails).size, emails.length);
    for (const demo of DEMO_USERS) {
      const u = users[demo.username];
      assert.equal(u.email, `${demo.username.toLowerCase()}@${DEMO_EMAIL_DOMAIN}`, demo.username);
      assert.equal(u.email, demoEmailOf(demo.username));
      assert.equal(u.isDemoAccount, true, demo.username);
    }
  });

  test('đăng nhập được bằng email + mật khẩu demo qua API thật, không cần OTP', async () => {
    for (const username of ['admin', 'demo_user']) {
      const res = await request(app).post('/api/auth/login').send({ email: demoEmailOf(username), password: DEMO_PASSWORD });
      assert.equal(res.status, 200, username);
      assert.ok(res.body.token, username);
      assert.equal(res.body.user.username, username);
    }
  });

  test('GET /api/messages trả lịch sử seed theo thứ tự cũ -> mới', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: demoEmailOf('demo_user'), password: DEMO_PASSWORD });
    const users = await usersByName();
    const res = await request(app)
      .get(`/api/messages/${users.ChuTro_AnhMinh._id}`)
      .set('Authorization', `Bearer ${login.body.token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
    assert.match(res.body[0].content, /tiền phòng 3tr5/);
    assert.match(res.body[1].content, /tối nay đi làm về/);
  });
});

describe('seedDemo: chạy lại nhiều lần (idempotent)', () => {
  test('chạy 3 lần không lỗi, không nhân bản dữ liệu và giữ nguyên _id tài khoản', async () => {
    await mongoose.connection.db.dropDatabase();
    const first = await seedDemo();
    await seedDemo();
    const third = await seedDemo();

    assert.deepEqual(third.users, first.users);
    assert.equal(await User.countDocuments(), TOTAL_USERS);
    assert.equal(await Blacklist.countDocuments(), TOTAL_BLACKLIST);
    assert.equal(await Message.countDocuments(), TOTAL_MESSAGES);
    assert.equal(third.messages.removed, TOTAL_MESSAGES);
    assert.equal(third.messages.inserted, TOTAL_MESSAGES);
  });

  test('đưa trạng thái demo về ban đầu: mật khẩu, cờ, Blacklist, chặn, báo cáo, lịch sử kiểm tra, tin nhắn mới', async () => {
    await mongoose.connection.db.dropDatabase();
    await seedDemo();
    const users = await usersByName();
    const main = users.demo_user._id;
    const ctv = users.TuyenDung_CTV_Online._id;

    // Giả lập những gì TC-01..TC-06 để lại.
    await User.updateOne({ _id: ctv }, { $set: { reportCount: 9, isFlagged: true, passwordHash: 'doi-roi' } });
    await Blacklist.updateOne({ type: 'link' }, { $set: { status: 'dismissed', reportCount: 99 } });
    await Block.create({ blockerId: main, blockedId: ctv });
    await Report.create({ reporterId: main, reportedUserId: ctv, reason: 'job_scam' });
    await ScamCheck.create({
      requesterId: main,
      targetUserId: ctv,
      conversationId: makeConversationId(main, ctv),
      initialScore: 50,
      finalScore: 80,
      riskLevel: 'high',
    });
    await Message.create({
      conversationId: makeConversationId(main, ctv),
      senderId: main,
      receiverId: ctv,
      content: 'tin gửi thêm khi test',
    });

    await Blacklist.updateOne({ value: 'http://shopee-hoantien.top' }, { $set: { status: 'confirmed' } });

    const preview = await inspect();
    assert.equal(preview.existingUsers.length, TOTAL_USERS);
    assert.equal(preview.messagesToDelete, TOTAL_MESSAGES + 1);
    assert.equal(preview.blocksToDelete, 1);
    assert.equal(preview.reportsToDelete, 1);
    assert.equal(preview.scamChecksToDelete, 1);
    assert.equal(preview.blacklistExisting, TOTAL_BLACKLIST);

    const result = await seedDemo();
    assert.deepEqual(result.reset, { blocks: 1, reports: 1, scamChecks: 1 });

    const after = await usersByName();
    assert.equal(after.TuyenDung_CTV_Online.reportCount, 1);
    assert.equal(after.TuyenDung_CTV_Online.isFlagged, false);
    assert.ok(await bcrypt.compare(DEMO_PASSWORD, after.TuyenDung_CTV_Online.passwordHash));
    const link = await Blacklist.findOne({ type: 'link' }).lean();
    assert.equal(link.status, 'confirmed');
    assert.equal(link.reportCount, 4);
    // TC-06 đã bấm Xác nhận mục pending: seed lại phải đưa nó về pending.
    const pendingAgain = await Blacklist.findOne({ value: 'http://shopee-hoantien.top' }).lean();
    assert.equal(pendingAgain.status, 'pending');
    assert.equal(await Block.countDocuments(), 0);
    assert.equal(await Report.countDocuments(), 0);
    assert.equal(await ScamCheck.countDocuments(), 0);
    assert.equal(await Message.countDocuments({ content: 'tin gửi thêm khi test' }), 0);
    assert.equal(await Message.countDocuments(), TOTAL_MESSAGES);
  });

  test('không đụng tới dữ liệu của người dùng thật (không phải demo)', async () => {
    await mongoose.connection.db.dropDatabase();
    await seedDemo();
    const users = await usersByName();
    const main = users.demo_user._id;
    const real = await User.create({ username: 'nguoi_that', passwordHash: 'hash-that' });
    const other = await User.create({ username: 'nguoi_khac', passwordHash: 'hash-khac' });

    await Block.create({ blockerId: real._id, blockedId: main });
    await Report.create({ reporterId: real._id, reportedUserId: users.HoTro_MoMo_247._id, reason: 'phishing' });
    await Message.create({ conversationId: makeConversationId(real._id, main), senderId: real._id, receiverId: main, content: 'chào demo' });
    await Message.create({ conversationId: makeConversationId(real._id, other._id), senderId: real._id, receiverId: other._id, content: 'riêng tư' });
    await Blacklist.create({ type: 'link', value: 'http://lua-dao-khac.xyz', status: 'pending' });

    await seedDemo();

    const realAfter = await User.findById(real._id).select('+passwordHash').lean();
    assert.equal(realAfter.passwordHash, 'hash-that');
    assert.equal(await User.countDocuments(), TOTAL_USERS + 2);
    assert.equal(await Block.countDocuments({ blockerId: real._id }), 1);
    assert.equal(await Report.countDocuments({ reporterId: real._id }), 1);
    assert.equal(await Message.countDocuments({ content: { $in: ['chào demo', 'riêng tư'] } }), 2);
    assert.equal(await Blacklist.countDocuments({ value: 'http://lua-dao-khac.xyz', status: 'pending' }), 1);
  });

  test('tài khoản demo đã có sẵn với tên khác hoa/thường được dùng lại, không tạo trùng', async () => {
    await mongoose.connection.db.dropDatabase();
    const existing = await User.create({ username: 'Demo_User', passwordHash: 'cu' });

    const result = await seedDemo();

    assert.equal(result.users.demo_user, String(existing._id));
    assert.equal(await User.countDocuments({ usernameLower: 'demo_user' }), 1);
    const after = await User.findById(existing._id).lean();
    assert.equal(after.username, 'demo_user');
  });
});

describe('seedDemo: kịch bản demo nhiều mức rủi ro', () => {
  const bankBins = require('../src/config/bankBins.json');

  test('username hợp lệ theo luật đăng ký, không trùng (kể cả khác hoa/thường)', () => {
    const lower = DEMO_USERS.map((u) => u.username.toLowerCase());
    assert.equal(new Set(lower).size, lower.length);
    for (const u of DEMO_USERS) assert.match(u.username, USERNAME_PATTERN, u.username);
  });

  test('có đủ ba mức Cao, Trung bình, Thấp và nhiều kịch bản cho mỗi mức', () => {
    const count = (level) => DEMO_SCENARIOS.filter((s) => s.expected.level === level).length;
    assert.ok(count('high') >= 3, 'Cao');
    assert.ok(count('medium') >= 2, 'Trung bình');
    assert.ok(count('low') >= 2, 'Thấp');
    for (const s of DEMO_SCENARIOS) {
      assert.ok(s.expected.score && s.expected.scamType && s.expected.signals, s.username);
      assert.ok(s.messages.length >= 2, `${s.username}: cần ít nhất 2 tin`);
    }
  });

  test('vùng điểm mục tiêu của mỗi kịch bản nằm gọn trong mức đã khai báo (Thấp < 30, Trung bình 30–69, Cao ≥ 70)', () => {
    const RANGES = { low: [0, 29], medium: [30, 69], high: [70, 100] };
    for (const s of DEMO_SCENARIOS) {
      const nums = (s.expected.score.match(/\d+/g) || []).map(Number);
      assert.ok(nums.length >= 1, s.username);
      const [min, max] = RANGES[s.expected.level];
      for (const n of nums) assert.ok(n >= min && n <= max, `${s.username}: ${n} ngoài vùng ${s.expected.level}`);
    }
  });

  test('3 kịch bản của TC-02, TC-03, TC-04 vẫn còn và đúng mức', () => {
    const byTc = Object.fromEntries(DEMO_SCENARIOS.filter((s) => s.testCase).map((s) => [s.testCase, s]));
    assert.equal(byTc['TC-02'].username, 'HoTro_MoMo_247');
    assert.equal(byTc['TC-02'].expected.level, 'high');
    assert.equal(byTc['TC-03'].username, 'TuyenDung_CTV_Online');
    assert.equal(byTc['TC-03'].expected.level, 'medium');
    assert.equal(byTc['TC-04'].username, 'ChuTro_AnhMinh');
    assert.equal(byTc['TC-04'].expected.level, 'low');
  });

  test('isFlagged khớp luật reportCount >= 3', () => {
    for (const s of DEMO_SCENARIOS) {
      assert.equal(s.isFlagged, s.reportCount >= 3, s.username);
    }
  });

  test('qrData có tên ngân hàng khớp mã BIN trong bankBins.json, số tiền dương', () => {
    for (const c of DEMO_CONVERSATIONS) {
      for (const [, , extra] of c.messages) {
        if (!extra?.qrData) continue;
        const q = extra.qrData;
        assert.equal(q.isVietQR, true, c.peer);
        assert.equal(bankBins[q.bankBin], q.bankName, `${c.peer}: BIN ${q.bankBin}`);
        assert.match(q.accountNumber, /^\d{6,19}$/, c.peer);
        assert.ok(q.amount > 0, c.peer);
      }
    }
  });

  test('link trong extractedLinks đều xuất hiện trong nội dung tin nhắn', () => {
    for (const c of DEMO_CONVERSATIONS) {
      for (const [, content, extra] of c.messages) {
        for (const link of extra?.extractedLinks ?? []) {
          assert.ok(content.includes(link), `${c.peer}: ${link}`);
        }
      }
    }
  });

  test('mỗi mục Blacklist mẫu đều xuất hiện trong một hội thoại demo (để demo được)', () => {
    const signals = new Set();
    for (const c of DEMO_CONVERSATIONS) {
      for (const [, , extra] of c.messages) {
        (extra?.extractedLinks ?? []).forEach((l) => signals.add(`link:${l}`));
        if (extra?.qrData) signals.add(`bank_account:${extra.qrData.accountNumber}`);
      }
    }
    for (const item of DEMO_BLACKLIST) {
      assert.ok(signals.has(`${item.type}:${item.value}`), `${item.type} ${item.value}`);
    }
  });

  test('danh sách người dùng của demo_user hiện đủ các tài khoản kịch bản kèm cờ cảnh báo', async () => {
    await mongoose.connection.db.dropDatabase();
    await seedDemo();
    const login = await request(app).post('/api/auth/login').send({ email: demoEmailOf('demo_user'), password: DEMO_PASSWORD });
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${login.body.token}`);
    assert.equal(res.status, 200);
    const names = res.body.map((u) => u.username);
    for (const s of DEMO_SCENARIOS) assert.ok(names.includes(s.username), s.username);
    const flagged = res.body.filter((u) => u.isFlagged).map((u) => u.username).sort();
    assert.deepEqual(flagged, DEMO_SCENARIOS.filter((s) => s.isFlagged).map((s) => s.username).sort());
  });
});

describe('seedDemo: nhận diện database đích', () => {
  test('chỉ lấy host, không bao giờ trả về user/mật khẩu', () => {
    const t = describeTarget('mongodb+srv://nguoidung:matkhau-bi-mat@cluster0.abc.mongodb.net/aegisai?retryWrites=true', 'aegisai');
    assert.equal(t.hosts, 'cluster0.abc.mongodb.net');
    assert.equal(t.dbName, 'aegisai');
    assert.ok(!JSON.stringify(t).includes('matkhau'));
    assert.ok(!JSON.stringify(t).includes('nguoidung'));
  });

  test('mật khẩu chứa ký tự @ đã mã hóa vẫn không lộ', () => {
    const t = describeTarget('mongodb://u:p%40ss@host1:27017,host2:27017/db', 'db');
    assert.equal(t.hosts, 'host1:27017,host2:27017');
  });

  test('phân biệt local và không local', () => {
    assert.equal(isLocalHost('localhost:27017'), true);
    assert.equal(isLocalHost('127.0.0.1'), true);
    assert.equal(isLocalHost('[::1]:27017'), true);
    assert.equal(isLocalHost('cluster0.abc.mongodb.net'), false);
    assert.equal(isLocalHost('localhost:27017,cluster0.abc.mongodb.net'), false);
    assert.equal(isLocalHost('localhost.evil.com'), false);
  });
});
