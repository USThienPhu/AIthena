const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../src/models/User');
const PracticeSession = require('../src/models/PracticeSession');
const { SimulatorBotPartner, ChatPartner, ChatError } = require('../src/services/chatPartner.interface');
const { getScenario } = require('../src/config/practiceScenarios');

const scenario = getScenario('authority_police_transfer');
let mongod;
let alice;
let bob;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'aegisai_test_simulator_partner' });
});

after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), PracticeSession.deleteMany({})]);
  alice = await User.create({ username: 'alice', passwordHash: 'x' });
  bob = await User.create({ username: 'bob', passwordHash: 'x' });
});

const id = (doc) => String(doc._id);

async function createSession(extra = {}) {
  return PracticeSession.create({
    userId: alice._id,
    scenarioId: scenario.id,
    topicId: scenario.topicId,
    actualLabel: scenario.label,
    messages: [
      { sender: 'bot', text: scenario.script[0].text, signalIds: scenario.script[0].signalIds, source: 'script' },
    ],
    ...extra,
  });
}

function makeSimulator() {
  const calls = [];
  return {
    calls,
    async reply(args) {
      calls.push(args);
      return { text: 'Bot trả lời', signalIds: ['fear_pressure'], source: 'llm' };
    },
  };
}

describe('SimulatorBotPartner', () => {
  test('là một ChatPartner', () => {
    assert.ok(new SimulatorBotPartner() instanceof ChatPartner);
  });

  test('lưu tin đã che số, gọi simulator, lưu tin bot và trả về dữ liệu công khai', async () => {
    const session = await createSession();
    const simulator = makeSimulator();
    const partner = new SimulatorBotPartner({ simulator });

    const out = await partner.sendMessage(id(alice), id(session), { content: 'Anh là ai? Số em 0912345678' });

    const saved = await PracticeSession.findById(session._id).lean();
    assert.equal(saved.messages.length, 3);
    assert.equal(saved.messages[1].text, 'Anh là ai? Số em [số đã ẩn]');
    assert.equal(saved.messages[1].source, 'user');
    assert.equal(saved.messages[2].sender, 'bot');
    assert.equal(saved.messages[2].source, 'llm');
    assert.deepEqual(saved.messages[2].signalIds, ['fear_pressure']);
    assert.equal(saved.turnsCount, 1);

    assert.equal(simulator.calls.length, 1);
    assert.equal(simulator.calls[0].botTurnIndex, 1);
    assert.equal(simulator.calls[0].scenario.id, scenario.id);
    assert.equal(simulator.calls[0].messages.at(-1).text, 'Anh là ai? Số em [số đã ẩn]');

    assert.equal(out.turnsCount, 1);
    assert.equal(out.maxTurns, 10);
    assert.equal(out.userMessage.text, 'Anh là ai? Số em [số đã ẩn]');
    assert.equal(out.botMessage.text, 'Bot trả lời');
    for (const m of [out.userMessage, out.botMessage]) {
      assert.deepEqual(Object.keys(m).sort(), ['_id', 'createdAt', 'sender', 'text']);
    }
  });

  test('phiên của người khác trả PRACTICE_SESSION_NOT_FOUND và không đổi dữ liệu', async () => {
    const session = await createSession();
    const partner = new SimulatorBotPartner({ simulator: makeSimulator() });
    await assert.rejects(partner.sendMessage(id(bob), id(session), { content: 'xin chào' }), (err) => {
      assert.ok(err instanceof ChatError);
      assert.equal(err.code, 'PRACTICE_SESSION_NOT_FOUND');
      return true;
    });
    const saved = await PracticeSession.findById(session._id).lean();
    assert.equal(saved.messages.length, 1);
    assert.equal(saved.turnsCount, 0);
  });

  test('sessionId sai định dạng trả INVALID_SESSION_ID', async () => {
    const partner = new SimulatorBotPartner({ simulator: makeSimulator() });
    await assert.rejects(partner.sendMessage(id(alice), 'abc', { content: 'x' }), { code: 'INVALID_SESSION_ID' });
  });

  test('phiên đã kết thúc trả PRACTICE_FINISHED và không gọi simulator', async () => {
    const session = await createSession({ status: 'finished' });
    const simulator = makeSimulator();
    const partner = new SimulatorBotPartner({ simulator });
    await assert.rejects(partner.sendMessage(id(alice), id(session), { content: 'x' }), { code: 'PRACTICE_FINISHED' });
    assert.equal(simulator.calls.length, 0);
  });

  test('đã đủ 10 lượt trả PRACTICE_TURN_LIMIT và không gọi simulator', async () => {
    const session = await createSession({ turnsCount: 10 });
    const simulator = makeSimulator();
    const partner = new SimulatorBotPartner({ simulator });
    await assert.rejects(partner.sendMessage(id(alice), id(session), { content: 'x' }), { code: 'PRACTICE_TURN_LIMIT' });
    assert.equal(simulator.calls.length, 0);
  });

  test('nội dung rỗng hoặc quá 500 ký tự bị từ chối, dữ liệu không đổi', async () => {
    const session = await createSession();
    const partner = new SimulatorBotPartner({ simulator: makeSimulator() });
    await assert.rejects(partner.sendMessage(id(alice), id(session), { content: '   ' }), { code: 'EMPTY_MESSAGE' });
    await assert.rejects(partner.sendMessage(id(alice), id(session), {}), { code: 'EMPTY_MESSAGE' });
    await assert.rejects(partner.sendMessage(id(alice), id(session), { content: 'a'.repeat(501) }), {
      code: 'CONTENT_TOO_LONG',
    });
    const saved = await PracticeSession.findById(session._id).lean();
    assert.equal(saved.messages.length, 1);
    assert.equal(saved.turnsCount, 0);
  });

  test('người dùng gửi nhận định trong lúc chờ bot thì không thêm tin bot', async () => {
    const session = await createSession();
    const simulator = {
      async reply() {
        await PracticeSession.updateOne({ _id: session._id }, { status: 'finished' });
        return { text: 'Trả lời muộn', signalIds: [], source: 'llm' };
      },
    };
    const partner = new SimulatorBotPartner({ simulator });
    const out = await partner.sendMessage(id(alice), id(session), { content: 'xin chào' });
    assert.equal(out.botMessage, null);
    const saved = await PracticeSession.findById(session._id).lean();
    assert.equal(saved.messages.length, 2);
  });

  test('hai lời gọi song song ở lượt thứ 10: đúng một lời gọi thành công', async () => {
    const session = await createSession({ turnsCount: 9 });
    const partner = new SimulatorBotPartner({ simulator: makeSimulator() });
    const results = await Promise.allSettled([
      partner.sendMessage(id(alice), id(session), { content: 'một' }),
      partner.sendMessage(id(alice), id(session), { content: 'hai' }),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.code, 'PRACTICE_TURN_LIMIT');
    const saved = await PracticeSession.findById(session._id).lean();
    assert.equal(saved.turnsCount, 10);
  });
});
