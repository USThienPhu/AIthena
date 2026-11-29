const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { app, io } = require('../src/app');
const User = require('../src/models/User');
const Message = require('../src/models/Message');
const Blacklist = require('../src/models/Blacklist');
const ScamCheck = require('../src/models/ScamCheck');
const { signToken } = require('../src/middlewares/auth');
const { makeConversationId } = require('../src/utils/conversation');
const { createScamCheckRouter } = require('../src/routes/scamCheck.routes');
const { createScamCheckRateLimit } = require('../src/middlewares/rateLimit');
const {
  riskLevelFromScore,
  selectClarificationQuestions,
  applyClarificationAnswers,
} = require('../src/services/clarification.service');

let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_scamcheck_test' });
  await Promise.all([User.init(), Message.init(), Blacklist.init(), ScamCheck.init()]);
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
    Blacklist.deleteMany({}),
    ScamCheck.deleteMany({}),
  ]);
});

async function createUser(username, extra = {}) {
  const user = await User.create({
    username,
    passwordHash: '$2a$10$abcdefghijklmnopqrstuv',
    ...extra,
  });
  return { user, token: signToken(user) };
}

function buildTestApp(router) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use('/api/scam-check', router);
  return testApp;
}

describe('clarification.service (W3-3.1)', () => {
  test('riskLevelFromScore quy đổi đúng ngưỡng <30 / 30..69 / >=70', () => {
    assert.equal(riskLevelFromScore(0), 'low');
    assert.equal(riskLevelFromScore(29), 'low');
    assert.equal(riskLevelFromScore(30), 'medium');
    assert.equal(riskLevelFromScore(69), 'medium');
    assert.equal(riskLevelFromScore(70), 'high');
    assert.equal(riskLevelFromScore(100), 'high');
  });

  test('selectClarificationQuestions ưu tiên đúng theo việc làm và QR chuyển khoản', () => {
    const jobQs = selectClarificationQuestions({
      hasQrTransfer: false,
      scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
    });
    assert.deepEqual(
      jobQs.map((q) => q.questionCode),
      ['deposit_for_job', 'secret_or_urgent', 'contact_first']
    );

    const qrQs = selectClarificationQuestions({ hasQrTransfer: true, scamType: 'Khác' });
    assert.deepEqual(
      qrQs.map((q) => q.questionCode),
      ['personal_account_for_org', 'contact_first', 'prior_verified_contact']
    );
  });

  test('applyClarificationAnswers tính điểm kẹp biên 0..100 và sinh scoreChangeReason', () => {
    const questions = selectClarificationQuestions({
      scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
    });
    const res = applyClarificationAnswers(45, questions, [
      { questionCode: 'deposit_for_job', answer: 'yes' },
      { questionCode: 'secret_or_urgent', answer: 'yes' },
      { questionCode: 'contact_first', answer: 'yes' },
    ]);
    // 45 + 30 + 22 + 12 = 109 -> kẹp về 100
    assert.equal(res.finalScore, 100);
    assert.equal(res.riskLevel, 'high');
    assert.equal(
      res.scoreChangeReason,
      'Điểm thay đổi từ 45 thành 100 dựa trên các câu trả lời xác minh của bạn.'
    );
  });
});

describe('/api/scam-check endpoints (W3-2.1 & W3-3.1)', () => {
  test('POST /analyze trả 400 nếu cuộc trò chuyện chưa có tin nhắn', async () => {
    const { token } = await createUser('user_a');
    const { user: target } = await createUser('user_b');

    const res = await request(app)
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: String(target._id) });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'NO_MESSAGES');
  });

  test('POST /analyze lấy 5 tin đầu + 25 tin cuối khi > 30 tin, chỉ đánh dấu confirmed Blacklist, sinh câu hỏi khi medium', async () => {
    const { user: me, token } = await createUser('demo_user');
    const { user: target } = await createUser('TuyenDung_CTV_Online');
    const conversationId = makeConversationId(me._id, target._id);

    const docs = [];
    for (let i = 1; i <= 35; i += 1) {
      docs.push({
        conversationId,
        senderId: i % 2 === 1 ? target._id : me._id,
        receiverId: i % 2 === 1 ? me._id : target._id,
        type: 'text',
        content: `Tin nhắn ${i}`,
        extractedLinks: i === 1 ? ['http://shopee-hoantien.top/'] : [],
        createdAt: new Date(2026, 10, 28, 10, i, 0),
      });
    }
    await Message.insertMany(docs);
    await Blacklist.create({ type: 'link', value: 'http://shopee-hoantien.top', status: 'pending' });

    let capturedInput = null;
    const customRouter = createScamCheckRouter({
      linkAnalyzer: {
        normalizeUrl: (u) => String(u).trim().replace(/\/+$/, ''),
        analyzeLinks: async (urls) => urls.map((url) => ({ url, flags: ['suspicious_tld'], safe_browsing_flagged: false })),
      },
      llmClient: {
        analyzeConversation: async (input) => {
          capturedInput = input;
          return {
            riskScore: 45,
            riskLevel: 'medium',
            scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
            suspiciousSigns: [{ quote: 'Tin nhắn 1', explanation: 'Nghi vấn tuyển CTV' }],
            advice: ['Không nộp tiền trước'],
            analysisSource: 'llm',
            llmScore: 45,
            heuristicScore: 25,
            modelId: 'mock-model',
            latencyMs: 120,
          };
        },
      },
      rateLimiter: (req, res, next) => next(),
    });

    const testApp = buildTestApp(customRouter);
    const res = await request(testApp)
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: String(target._id) });

    assert.equal(res.status, 200);
    assert.equal(capturedInput.messages.length, 30);
    assert.equal(capturedInput.messages[0].text, 'Tin nhắn 1');
    assert.equal(capturedInput.messages[4].text, 'Tin nhắn 5');
    assert.equal(capturedInput.messages[5].text, 'Tin nhắn 11');
    assert.equal(capturedInput.messages[29].text, 'Tin nhắn 35');
    assert.equal(capturedInput.links[0].inBlacklist, false);
    assert.equal(capturedInput.links[0].blacklistPending, true);

    assert.equal(res.body.riskLevel, 'medium');
    assert.equal(res.body.clarificationQuestions.length, 3);
    assert.equal(res.body.clarificationQuestions[0].questionCode, 'deposit_for_job');
  });

  test('POST /:checkId/clarify và /:checkId/feedback cập nhật đúng và chặn người lạ (404)', async () => {
    const { user: me, token } = await createUser('requester');
    const { user: other, token: otherToken } = await createUser('stranger');
    const { user: target } = await createUser('target_u');

    const check = await ScamCheck.create({
      requesterId: me._id,
      targetUserId: target._id,
      conversationId: makeConversationId(me._id, target._id),
      initialScore: 50,
      finalScore: 50,
      riskLevel: 'medium',
      scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
      clarificationQuestions: selectClarificationQuestions({
        scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
      }),
    });

    // Người khác gọi clarify hoặc feedback -> 404
    const foreignClarify = await request(app)
      .post(`/api/scam-check/${check._id}/clarify`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ answers: [{ questionCode: 'deposit_for_job', answer: 'yes' }] });
    assert.equal(foreignClarify.status, 404);

    const foreignFeedback = await request(app)
      .post(`/api/scam-check/${check._id}/feedback`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ feedback: 'accurate' });
    assert.equal(foreignFeedback.status, 404);

    // Chủ sở hữu trả lời clarify: 50 + 30 - 5 + 4 = 79 -> high
    const clarifyRes = await request(app)
      .post(`/api/scam-check/${check._id}/clarify`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        answers: [
          { questionCode: 'deposit_for_job', answer: 'yes' },
          { questionCode: 'secret_or_urgent', answer: 'no' },
          { questionCode: 'contact_first', answer: 'unsure' },
        ],
      });
    assert.equal(clarifyRes.status, 200);
    assert.equal(clarifyRes.body.finalScore, 79);
    assert.equal(clarifyRes.body.riskLevel, 'high');
    assert.match(clarifyRes.body.scoreChangeReason, /50 thành 79/);

    // Chủ sở hữu gửi feedback
    const fbRes = await request(app)
      .post(`/api/scam-check/${check._id}/feedback`)
      .set('Authorization', `Bearer ${token}`)
      .send({ feedback: 'accurate' });
    assert.equal(fbRes.status, 200);
    assert.equal(fbRes.body.userFeedback, 'accurate');

    // GET /history chỉ trả bản ghi của người đang đăng nhập
    await ScamCheck.create({
      requesterId: other._id,
      targetUserId: target._id,
      conversationId: makeConversationId(other._id, target._id),
      initialScore: 10,
      finalScore: 10,
      riskLevel: 'low',
    });

    const histMe = await request(app)
      .get('/api/scam-check/history')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(histMe.status, 200);
    assert.equal(histMe.body.length, 1);
    assert.equal(histMe.body[0].targetUserId.username, 'target_u');
  });

  test('Rate limiter trả 429 khi vượt ngưỡng 10 req/phút', async () => {
    const { token } = await createUser('rate_user');
    const router = createScamCheckRouter({
      rateLimiter: createScamCheckRateLimit({ limit: 2, windowMs: 60000 }),
    });
    const testApp = buildTestApp(router);

    const r1 = await request(testApp)
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: 'invalid' });
    assert.equal(r1.status, 400);

    const r2 = await request(testApp)
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: 'invalid' });
    assert.equal(r2.status, 400);

    const r3 = await request(testApp)
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: 'invalid' });
    assert.equal(r3.status, 429);
    assert.equal(r3.body.code, 'RATE_LIMITED');
  });
});
