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
const { buildSuggestedQuestions, MAX_QUESTION_LENGTH } = require('../src/services/clarification.service');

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

describe('clarification.service: gợi ý câu hỏi kiểm chứng', () => {
  test('chỉ giữ câu hỏi khi riskLevel là medium', () => {
    const candidates = ['Em cho chị xin số hotline công ty nhé?'];
    assert.deepEqual(buildSuggestedQuestions({ riskLevel: 'medium', candidates }), candidates);
    assert.deepEqual(buildSuggestedQuestions({ riskLevel: 'low', candidates }), []);
    assert.deepEqual(buildSuggestedQuestions({ riskLevel: 'high', candidates }), []);
  });

  test('làm sạch khoảng trắng, bỏ câu rỗng / quá dài / sai kiểu / trùng và giới hạn 3 câu', () => {
    const res = buildSuggestedQuestions({
      riskLevel: 'medium',
      candidates: [
        '  Bên em có   văn phòng ở đâu vậy?  ',
        'bên em có văn phòng ở đâu vậy?',
        '',
        42,
        null,
        'x'.repeat(MAX_QUESTION_LENGTH + 1),
        'Sao phải chuyển vào tài khoản cá nhân vậy em?',
        'Có hợp đồng gửi qua email công ty không em?',
        'Câu thứ tư không được giữ?',
      ],
    });
    assert.deepEqual(res, [
      'Bên em có văn phòng ở đâu vậy?',
      'Sao phải chuyển vào tài khoản cá nhân vậy em?',
      'Có hợp đồng gửi qua email công ty không em?',
    ]);
  });

  test('candidates không phải mảng thì trả mảng rỗng', () => {
    assert.deepEqual(buildSuggestedQuestions({ riskLevel: 'medium', candidates: 'Bạn là ai?' }), []);
    assert.deepEqual(buildSuggestedQuestions({ riskLevel: 'medium' }), []);
    assert.deepEqual(buildSuggestedQuestions(), []);
  });
});

function mockLlm(result, captured = []) {
  return {
    analyzeConversation: async (input) => {
      captured.push(input);
      return {
        riskScore: 45,
        riskLevel: 'medium',
        scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
        suspiciousSigns: [],
        advice: ['Không nộp tiền trước'],
        suggestedQuestions: [],
        analysisSource: 'llm',
        llmScore: 45,
        heuristicScore: 25,
        modelId: 'mock-model',
        latencyMs: 120,
        ...result,
      };
    },
  };
}

const noRateLimit = (req, res, next) => next();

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

  test('POST /analyze lấy 5 tin đầu + 25 tin cuối khi > 30 tin, chỉ đánh dấu confirmed Blacklist, lưu câu hỏi gợi ý khi medium', async () => {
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
            suggestedQuestions: [
              'Chị cho em xin tên công ty và số hotline để em gọi xác nhận trước nhé?',
              'Sao phải ứng tiền trước mới được nhận đơn vậy chị?',
            ],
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
    assert.deepEqual(res.body.suggestedQuestions, [
      'Chị cho em xin tên công ty và số hotline để em gọi xác nhận trước nhé?',
      'Sao phải ứng tiền trước mới được nhận đơn vậy chị?',
    ]);
    assert.equal(res.body.clarificationQuestions, undefined);
    assert.equal(res.body.scoreChangeReason, undefined);
  });

  test('POST /analyze không lưu câu hỏi gợi ý khi mức rủi ro cuối không phải medium', async () => {
    const { user: me, token } = await createUser('demo_high');
    const { user: target } = await createUser('target_high');
    await Message.create({
      conversationId: makeConversationId(me._id, target._id),
      senderId: target._id,
      receiverId: me._id,
      content: 'Gửi mã OTP cho anh ngay',
    });

    const router = createScamCheckRouter({
      llmClient: mockLlm({ riskScore: 88, riskLevel: 'high', suggestedQuestions: ['Anh là ai vậy?'] }),
      rateLimiter: noRateLimit,
    });
    const res = await request(buildTestApp(router))
      .post('/api/scam-check/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUserId: String(target._id) });

    assert.equal(res.status, 200);
    assert.equal(res.body.riskLevel, 'high');
    assert.deepEqual(res.body.suggestedQuestions, []);
  });

  test('Kiểm tra lại đọc lại hội thoại mới nhất: câu hỏi kiểm chứng và câu trả lời của đối phương nằm cuối, đúng vai', async () => {
    const { user: me, token } = await createUser('demo_recheck');
    const { user: target } = await createUser('TuyenDung_Recheck');
    const conversationId = makeConversationId(me._id, target._id);
    const at = new Date(2026, 10, 28, 9, 0, 0);
    const msg = (from, content, createdAt = at) => ({
      conversationId,
      senderId: from._id,
      receiverId: from === me ? target._id : me._id,
      content,
      createdAt,
    });
    // Hai tin đầu cùng mốc thời gian: thứ tự phải giữ theo _id (thứ tự gửi).
    await Message.insertMany([msg(target, 'Bên chị tuyển CTV, ứng trước 200k nhé'), msg(me, 'Dạ việc gì vậy chị?')]);

    const captured = [];
    const router = createScamCheckRouter({
      llmClient: mockLlm({ suggestedQuestions: ['Chị cho em xin tên công ty nhé?'] }, captured),
      rateLimiter: noRateLimit,
    });
    const testApp = buildTestApp(router);
    const analyze = () =>
      request(testApp)
        .post('/api/scam-check/analyze')
        .set('Authorization', `Bearer ${token}`)
        .send({ targetUserId: String(target._id) });

    const first = await analyze();
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.suggestedQuestions, ['Chị cho em xin tên công ty nhé?']);
    assert.deepEqual(
      captured[0].messages.map((m) => [m.sender, m.text]),
      [
        ['target', 'Bên chị tuyển CTV, ứng trước 200k nhé'],
        ['user', 'Dạ việc gì vậy chị?'],
      ]
    );

    // Người dùng gửi câu hỏi gợi ý, đối phương trả lời, rồi người dùng bấm "Kiểm tra lừa đảo" lại.
    await Message.insertMany([
      msg(me, 'Chị cho em xin tên công ty nhé?', new Date(2026, 10, 28, 9, 5, 0)),
      msg(target, 'Em cứ chuyển trước đi, hỏi nhiều làm gì', new Date(2026, 10, 28, 9, 6, 0)),
    ]);
    const second = await analyze();
    assert.equal(second.status, 200);
    assert.notEqual(second.body._id, first.body._id);
    assert.deepEqual(
      captured[1].messages.map((m) => [m.sender, m.text]),
      [
        ['target', 'Bên chị tuyển CTV, ứng trước 200k nhé'],
        ['user', 'Dạ việc gì vậy chị?'],
        ['user', 'Chị cho em xin tên công ty nhé?'],
        ['target', 'Em cứ chuyển trước đi, hỏi nhiều làm gì'],
      ]
    );
    assert.equal(await ScamCheck.countDocuments({ requesterId: me._id }), 2);
  });

  test('POST /:checkId/clarify đã gỡ bỏ (404); /:checkId/feedback cập nhật đúng và chặn người lạ (404)', async () => {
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
      suggestedQuestions: ['Chị cho em xin tên công ty nhé?'],
    });

    // Endpoint chấm điểm theo câu trả lời Có/Không cũ không còn tồn tại.
    const clarifyRes = await request(app)
      .post(`/api/scam-check/${check._id}/clarify`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [{ questionCode: 'deposit_for_job', answer: 'yes' }] });
    assert.equal(clarifyRes.status, 404);
    assert.equal(clarifyRes.body.code, 'NOT_FOUND');
    const unchanged = await ScamCheck.findById(check._id).lean();
    assert.equal(unchanged.finalScore, 50);
    assert.equal(unchanged.riskLevel, 'medium');

    // Người khác gửi feedback -> 404
    const foreignFeedback = await request(app)
      .post(`/api/scam-check/${check._id}/feedback`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ feedback: 'accurate' });
    assert.equal(foreignFeedback.status, 404);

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
