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
const ScamCheck = require('../src/models/ScamCheck');
const Report = require('../src/models/Report');
const Blacklist = require('../src/models/Blacklist');
const PracticeSession = require('../src/models/PracticeSession');
const { signToken } = require('../src/middlewares/auth');
const { createPracticeRateLimit } = require('../src/middlewares/rateLimit');
const { createScamCheckRateLimit } = require('../src/middlewares/rateLimit');
const { createPracticeRouter } = require('../src/routes/practice.routes');
const { SimulatorBotPartner } = require('../src/services/chatPartner.interface');
const { getScenario } = require('../src/config/practiceScenarios');

const police = getScenario('authority_police_transfer');
let mongod;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_practice_routes_test' });
  await Promise.all([User.init(), PracticeSession.init()]);
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  io.close();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    PracticeSession.deleteMany({}),
    Message.deleteMany({}),
    ScamCheck.deleteMany({}),
    Report.deleteMany({}),
    Blacklist.deleteMany({}),
  ]);
});

async function createUser(username) {
  const user = await User.create({ username, passwordHash: '$2a$10$abcdefghijklmnopqrstuv' });
  return { user, token: signToken(user) };
}

function seq(values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

const fakeSimulator = {
  async reply() {
    return { text: 'Bot trả lời', signalIds: ['money_transfer'], source: 'llm' };
  },
};

function buildApp({ rng = seq([0.1, 0]), rateLimiter = (req, res, next) => next() } = {}) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(
    '/api/practice',
    createPracticeRouter({ partner: new SimulatorBotPartner({ simulator: fakeSimulator }), rateLimiter, rng })
  );
  return testApp;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function startSession(testApp, token, topicId = 'authority') {
  const res = await request(testApp).post('/api/practice/sessions').set(auth(token)).send({ topicId });
  assert.equal(res.status, 201);
  return res.body;
}

describe('GET /api/practice/topics', () => {
  test('cần đăng nhập', async () => {
    const res = await request(buildApp()).get('/api/practice/topics');
    assert.equal(res.status, 401);
  });

  test('trả 4 bối cảnh chỉ có id, title, description', async () => {
    const { token } = await createUser('alice');
    const res = await request(buildApp()).get('/api/practice/topics').set(auth(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 4);
    for (const topic of res.body) assert.deepEqual(Object.keys(topic).sort(), ['description', 'id', 'title']);
  });
});

describe('POST /api/practice/sessions', () => {
  test('bối cảnh không hợp lệ trả 400 INVALID_TOPIC', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    for (const body of [{ topicId: 'khong-co' }, {}, { topicId: 5 }]) {
      const res = await request(testApp).post('/api/practice/sessions').set(auth(token)).send(body);
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'INVALID_TOPIC');
    }
  });

  test('tạo phiên, chỉ trả tin mở đầu và không lộ đáp án', async () => {
    const { token } = await createUser('alice');
    const res = await request(buildApp()).post('/api/practice/sessions').set(auth(token)).send({ topicId: 'authority' });
    assert.equal(res.status, 201);
    assert.equal(res.body.messages.length, 1);
    assert.equal(res.body.messages[0].sender, 'bot');
    assert.equal(res.body.messages[0].text, police.script[0].text);
    assert.equal(res.body.maxTurns, 10);
    assert.equal(res.body.turnsCount, 0);
    assert.equal(res.body.botName, police.botName);
    for (const key of ['actualLabel', 'scenarioId', 'signalIds', 'source', 'title', 'scamType']) {
      assert.ok(!(key in res.body), key);
    }
    const json = JSON.stringify(res.body);
    assert.ok(!json.includes('authority_police_transfer'));
    assert.ok(!json.includes(police.scamType));

    const saved = await PracticeSession.findById(res.body.id).lean();
    assert.equal(saved.actualLabel, 'scam');
    assert.equal(saved.scenarioId, 'authority_police_transfer');
  });

  test('"random" cũng tạo được phiên', async () => {
    const { token } = await createUser('alice');
    const res = await request(buildApp({ rng: Math.random }))
      .post('/api/practice/sessions')
      .set(auth(token))
      .send({ topicId: 'random' });
    assert.equal(res.status, 201);
  });
});

describe('POST /api/practice/sessions/:id/messages', () => {
  test('gửi tin hợp lệ trả tin người dùng và tin bot, không lộ trường nội bộ', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    const session = await startSession(testApp, token);
    const res = await request(testApp)
      .post(`/api/practice/sessions/${session.id}/messages`)
      .set(auth(token))
      .send({ content: 'Anh là ai?' });
    assert.equal(res.status, 200);
    assert.equal(res.body.turnsCount, 1);
    assert.equal(res.body.maxTurns, 10);
    assert.equal(res.body.userMessage.text, 'Anh là ai?');
    assert.equal(res.body.botMessage.text, 'Bot trả lời');
    for (const m of [res.body.userMessage, res.body.botMessage]) {
      assert.ok(!('signalIds' in m));
      assert.ok(!('source' in m));
    }
  });

  test('lỗi: người khác 404, rỗng 400, đủ 10 lượt 409', async () => {
    const alice = await createUser('alice');
    const bob = await createUser('bob');
    const testApp = buildApp();
    const session = await startSession(testApp, alice.token);
    const url = `/api/practice/sessions/${session.id}/messages`;

    const other = await request(testApp).post(url).set(auth(bob.token)).send({ content: 'xin chào' });
    assert.equal(other.status, 404);
    assert.equal(other.body.code, 'PRACTICE_SESSION_NOT_FOUND');

    const empty = await request(testApp).post(url).set(auth(alice.token)).send({ content: '  ' });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.code, 'EMPTY_MESSAGE');

    const badId = await request(testApp)
      .post('/api/practice/sessions/abc/messages')
      .set(auth(alice.token))
      .send({ content: 'x' });
    assert.equal(badId.status, 400);
    assert.equal(badId.body.code, 'INVALID_SESSION_ID');

    await PracticeSession.updateOne({ _id: session.id }, { turnsCount: 10 });
    const full = await request(testApp).post(url).set(auth(alice.token)).send({ content: 'thêm' });
    assert.equal(full.status, 409);
    assert.equal(full.body.code, 'PRACTICE_TURN_LIMIT');
  });
});

describe('POST /api/practice/sessions/:id/guess', () => {
  test('nhận định không hợp lệ, id sai, người khác', async () => {
    const alice = await createUser('alice');
    const bob = await createUser('bob');
    const testApp = buildApp();
    const session = await startSession(testApp, alice.token);
    const url = `/api/practice/sessions/${session.id}/guess`;

    const bad = await request(testApp).post(url).set(auth(alice.token)).send({ guess: 'maybe' });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'INVALID_GUESS');

    const badId = await request(testApp).post('/api/practice/sessions/abc/guess').set(auth(alice.token)).send({ guess: 'scam' });
    assert.equal(badId.status, 400);
    assert.equal(badId.body.code, 'INVALID_SESSION_ID');

    const other = await request(testApp).post(url).set(auth(bob.token)).send({ guess: 'scam' });
    assert.equal(other.status, 404);
  });

  test('đoán đúng trả tổng kết với tín hiệu theo từng tin và lưu DB', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    const session = await startSession(testApp, token);
    const res = await request(testApp)
      .post(`/api/practice/sessions/${session.id}/guess`)
      .set(auth(token))
      .send({ guess: 'scam' });
    assert.equal(res.status, 200);
    assert.equal(res.body.isCorrect, true);
    assert.equal(res.body.actualLabel, 'scam');
    assert.equal(res.body.scenario.scamType, police.scamType);
    assert.ok(res.body.messages[0].signals.some((s) => s.id === 'authority_claim'));

    const saved = await PracticeSession.findById(session.id).lean();
    assert.equal(saved.status, 'finished');
    assert.equal(saved.userGuess, 'scam');
    assert.equal(saved.isCorrect, true);
    assert.ok(saved.guessedAt);
  });

  test('đoán sai trả isCorrect false', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    const session = await startSession(testApp, token);
    const res = await request(testApp)
      .post(`/api/practice/sessions/${session.id}/guess`)
      .set(auth(token))
      .send({ guess: 'safe' });
    assert.equal(res.status, 200);
    assert.equal(res.body.isCorrect, false);
  });

  test('đoán lần hai trả 409, kết quả không đổi, và không gửi thêm tin được', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    const session = await startSession(testApp, token);
    const url = `/api/practice/sessions/${session.id}/guess`;
    await request(testApp).post(url).set(auth(token)).send({ guess: 'scam' });

    const second = await request(testApp).post(url).set(auth(token)).send({ guess: 'safe' });
    assert.equal(second.status, 409);
    assert.equal(second.body.code, 'PRACTICE_FINISHED');
    const saved = await PracticeSession.findById(session.id).lean();
    assert.equal(saved.userGuess, 'scam');
    assert.equal(saved.isCorrect, true);

    const send = await request(testApp)
      .post(`/api/practice/sessions/${session.id}/messages`)
      .set(auth(token))
      .send({ content: 'thêm' });
    assert.equal(send.status, 409);
    assert.equal(send.body.code, 'PRACTICE_FINISHED');
  });
});

describe('giới hạn tần suất và cách ly dữ liệu', () => {
  test('rate limit trả 429 bằng tiếng Việt, còn rate limit kiểm tra lừa đảo giữ câu cũ', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp({ rateLimiter: createPracticeRateLimit({ limit: 1 }) });
    const first = await request(testApp).post('/api/practice/sessions').set(auth(token)).send({ topicId: 'authority' });
    assert.equal(first.status, 201);
    const second = await request(testApp).post('/api/practice/sessions').set(auth(token)).send({ topicId: 'authority' });
    assert.equal(second.status, 429);
    assert.equal(second.body.code, 'RATE_LIMITED');
    assert.equal(second.body.message, 'Bạn đang nhắn quá nhanh. Vui lòng thử lại sau 1 phút.');

    const scamApp = express();
    scamApp.use(express.json());
    scamApp.post('/x', (req, res, next) => {
      req.user = { id: 'u1' };
      next();
    }, createScamCheckRateLimit({ limit: 1 }), (req, res) => res.json({ ok: true }));
    await request(scamApp).post('/x');
    const limited = await request(scamApp).post('/x');
    assert.equal(limited.status, 429);
    assert.equal(limited.body.message, 'Bạn đã gửi quá nhiều yêu cầu kiểm tra. Vui lòng thử lại sau 1 phút.');
  });

  test('route đã được mount trong app thật (không có token thì 401, không phải 404)', async () => {
    const res = await request(app).get('/api/practice/topics');
    assert.equal(res.status, 401);
  });

  test('toàn bộ luồng luyện tập không tạo dữ liệu ở messages, scam_checks, reports, blacklist', async () => {
    const { token } = await createUser('alice');
    const testApp = buildApp();
    const session = await startSession(testApp, token);
    const url = `/api/practice/sessions/${session.id}`;
    await request(testApp).post(`${url}/messages`).set(auth(token)).send({ content: 'một' });
    await request(testApp).post(`${url}/messages`).set(auth(token)).send({ content: 'hai' });
    await request(testApp).post(`${url}/guess`).set(auth(token)).send({ guess: 'scam' });
    for (const Model of [Message, ScamCheck, Report, Blacklist]) {
      assert.equal(await Model.countDocuments(), 0, Model.modelName);
    }
  });
});
