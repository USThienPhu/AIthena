const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { app, io } = require('../src/app');
const User = require('../src/models/User');
const Message = require('../src/models/Message');
const Report = require('../src/models/Report');
const Block = require('../src/models/Block');
const Blacklist = require('../src/models/Blacklist');
const { signToken } = require('../src/middlewares/auth');
const { makeConversationId } = require('../src/utils/conversation');

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_safety_admin_test' });
  await Promise.all([User.init(), Message.init(), Report.init(), Block.init(), Blacklist.init()]);
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  io.close();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Message.deleteMany({}),
    Report.deleteMany({}),
    Block.deleteMany({}),
    Blacklist.deleteMany({}),
  ]);
});

async function createUser(username, role = 'user') {
  const user = await User.create({
    username,
    passwordHash: '$2a$10$abcdefghijklmnopqrstuv',
    role,
  });
  return { user, token: signToken(user) };
}

describe('/api/reports & /api/blocks (W3-2.2)', () => {
  test('POST /reports chống báo cáo trùng 409, tự tăng reportCount, bật isFlagged khi >= 3 và upsert Blacklist', async () => {
    const u1 = await createUser('reporter_1');
    const u2 = await createUser('reporter_2');
    const u3 = await createUser('reporter_3');
    const target = await createUser('scammer_target');

    const evidenceMsg = await Message.create({
      conversationId: makeConversationId(u1.user._id, target.user._id),
      senderId: target.user._id,
      receiverId: u1.user._id,
      type: 'image',
      content: 'Vào http://m0mo-xacminh.xyz/ và chuyển QR',
      extractedLinks: ['http://m0mo-xacminh.xyz/'],
      qrData: {
        isVietQR: true,
        bankBin: '970418',
        bankName: 'BIDV',
        accountNumber: '123456789',
      },
    });

    const emittedEvents = [];
    const origEmit = io.emit.bind(io);
    io.emit = (event, payload) => {
      emittedEvents.push({ event, payload });
      return origEmit(event, payload);
    };

    try {
      const r1 = await request(app)
        .post('/api/reports')
        .set('Authorization', `Bearer ${u1.token}`)
        .send({
          reportedUserId: String(target.user._id),
          reason: 'phishing',
          description: 'Gửi link giả và mã QR',
          evidenceMessageIds: [String(evidenceMsg._id)],
        });
      assert.equal(r1.status, 201);
      assert.equal(r1.body.reportedUser.reportCount, 1);
      assert.equal(r1.body.reportedUser.isFlagged, false);

      // Báo cáo lại lần 2 bởi cùng u1 -> 409
      const dup = await request(app)
        .post('/api/reports')
        .set('Authorization', `Bearer ${u1.token}`)
        .send({
          reportedUserId: String(target.user._id),
          reason: 'phishing',
        });
      assert.equal(dup.status, 409);

      // Kiểm tra Blacklist đã được upsert pending
      const blLink = await Blacklist.findOne({ type: 'link', value: 'http://m0mo-xacminh.xyz' }).lean();
      const blAcc = await Blacklist.findOne({ type: 'bank_account', value: '123456789' }).lean();
      assert.equal(blLink.status, 'pending');
      assert.equal(blAcc.bankBin, '970418');

      // Báo cáo thứ 2 và thứ 3 từ user khác -> đạt mốc 3 -> isFlagged = true + emit user_flagged
      const r2 = await request(app)
        .post('/api/reports')
        .set('Authorization', `Bearer ${u2.token}`)
        .send({ reportedUserId: String(target.user._id), reason: 'impersonation' });
      assert.equal(r2.status, 201);
      assert.equal(r2.body.reportedUser.isFlagged, false);

      const r3 = await request(app)
        .post('/api/reports')
        .set('Authorization', `Bearer ${u3.token}`)
        .send({ reportedUserId: String(target.user._id), reason: 'job_scam' });
      assert.equal(r3.status, 201);
      assert.equal(r3.body.reportedUser.reportCount, 3);
      assert.equal(r3.body.reportedUser.isFlagged, true);

      const flaggedEvent = emittedEvents.find((e) => e.event === 'user_flagged');
      assert.ok(flaggedEvent);
      assert.equal(flaggedEvent.payload.userId, String(target.user._id));
      assert.equal(flaggedEvent.payload.isFlagged, true);
    } finally {
      io.emit = origEmit;
    }
  });

  test('POST /blocks và DELETE /blocks/:targetUserId tạo và xóa chặn idempotent', async () => {
    const me = await createUser('me_user');
    const peer = await createUser('peer_user');

    const block1 = await request(app)
      .post('/api/blocks')
      .set('Authorization', `Bearer ${me.token}`)
      .send({ blockedId: String(peer.user._id) });
    assert.equal(block1.status, 200);
    assert.equal(block1.body.blocked, true);

    // Gọi lại lần nữa vẫn 200 (idempotent)
    const block2 = await request(app)
      .post('/api/blocks')
      .set('Authorization', `Bearer ${me.token}`)
      .send({ blockedId: String(peer.user._id) });
    assert.equal(block2.status, 200);
    assert.equal(await Block.countDocuments({ blockerId: me.user._id, blockedId: peer.user._id }), 1);

    const unblock = await request(app)
      .delete(`/api/blocks/${peer.user._id}`)
      .set('Authorization', `Bearer ${me.token}`);
    assert.equal(unblock.status, 200);
    assert.equal(unblock.body.blocked, false);
    assert.equal(await Block.countDocuments({ blockerId: me.user._id, blockedId: peer.user._id }), 0);
  });
});

describe('/api/admin endpoints (W3-3.2)', () => {
  test('user thường bị chặn 403; admin xem overview và duyệt/gỡ Blacklist', async () => {
    const normal = await createUser('normal_u', 'user');
    const admin = await createUser('admin_u', 'admin');
    const suspect = await createUser('suspect_u', 'user');

    await User.findByIdAndUpdate(suspect.user._id, { $set: { reportCount: 2 } });
    await Report.create({
      reporterId: normal.user._id,
      reportedUserId: suspect.user._id,
      reason: 'investment_scam',
      description: 'Hứa lãi 30%/tuần',
    });
    const blUser = await Blacklist.create({
      type: 'user',
      value: String(suspect.user._id),
      reportCount: 2,
      status: 'pending',
    });

    const forbidden = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${normal.token}`);
    assert.equal(forbidden.status, 403);

    const overview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(overview.status, 200);
    assert.equal(overview.body.flaggedUsers.length, 1);
    assert.equal(overview.body.flaggedUsers[0].username, 'suspect_u');
    assert.equal(overview.body.recentReports.length, 1);
    assert.equal(overview.body.blacklist.length, 1);

    // Xác nhận Blacklist type 'user' -> bật isFlagged của user
    const confirmRes = await request(app)
      .patch(`/api/admin/blacklist/${blUser._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'confirmed' });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.body.status, 'confirmed');
    assert.equal((await User.findById(suspect.user._id)).isFlagged, true);

    // Gỡ bỏ -> tắt isFlagged
    const dismissRes = await request(app)
      .patch(`/api/admin/blacklist/${blUser._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'dismissed' });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.body.status, 'dismissed');
    assert.equal((await User.findById(suspect.user._id)).isFlagged, false);
  });
});
