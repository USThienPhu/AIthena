const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';

const mongoose = require('mongoose');
const PracticeSession = require('../src/models/PracticeSession');

const base = () => ({
  userId: new mongoose.Types.ObjectId(),
  scenarioId: 'authority_police_transfer',
  topicId: 'authority',
  actualLabel: 'scam',
});

describe('PracticeSession model', () => {
  test('dùng collection practice_sessions', () => {
    assert.equal(PracticeSession.collection.collectionName, 'practice_sessions');
  });

  test('bản ghi tối thiểu hợp lệ và có giá trị mặc định', () => {
    const doc = new PracticeSession(base());
    assert.equal(doc.validateSync(), undefined);
    assert.equal(doc.status, 'active');
    assert.equal(doc.turnsCount, 0);
    assert.equal(doc.userGuess, null);
    assert.equal(doc.isCorrect, null);
    assert.equal(doc.guessedAt, null);
    assert.equal(doc.messages.length, 0);
  });

  test('actualLabel và userGuess chỉ nhận scam hoặc safe', () => {
    assert.ok(new PracticeSession({ ...base(), actualLabel: 'maybe' }).validateSync().errors.actualLabel);
    assert.ok(new PracticeSession({ ...base(), userGuess: 'maybe' }).validateSync().errors.userGuess);
    assert.equal(new PracticeSession({ ...base(), userGuess: 'safe' }).validateSync(), undefined);
  });

  test('tin nhắn phải có sender và source hợp lệ', () => {
    const badSender = new PracticeSession({
      ...base(),
      messages: [{ sender: 'admin', text: 'x', source: 'user' }],
    });
    assert.ok(badSender.validateSync());
    const noSource = new PracticeSession({ ...base(), messages: [{ sender: 'bot', text: 'x' }] });
    assert.ok(noSource.validateSync());
    const ok = new PracticeSession({
      ...base(),
      messages: [{ sender: 'bot', text: 'x', source: 'llm', signalIds: ['a'] }],
    });
    assert.equal(ok.validateSync(), undefined);
  });

  test('có index { userId: 1, createdAt: -1 }', () => {
    const has = PracticeSession.schema.indexes().some(([fields]) => fields.userId === 1 && fields.createdAt === -1);
    assert.ok(has);
  });
});
