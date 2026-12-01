const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const SCAM_TYPES = require('../src/config/scamTypes');
const {
  TOPICS,
  SCENARIOS,
  getScenario,
  getTopic,
  pickScenario,
  listPublicTopics,
} = require('../src/config/practiceScenarios');

const EXPECTED_IDS = [
  'authority_police_transfer',
  'authority_ward_residence',
  'earning_ctv_tasks',
  'earning_invest_vip',
  'earning_real_interview',
  'delivery_fake_otp',
  'delivery_real_cod',
  'acquaintance_relative_urgent',
  'acquaintance_friend_dinner',
  'acquaintance_landlord_rent',
];

// rng giả: trả lần lượt các số trong mảng.
function seq(values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

describe('practiceScenarios: dữ liệu', () => {
  test('có 4 bối cảnh, mỗi bối cảnh có cả kịch bản lừa đảo và bình thường', () => {
    assert.deepEqual(
      TOPICS.map((t) => t.id),
      ['authority', 'earning', 'delivery', 'acquaintance']
    );
    for (const topic of TOPICS) {
      const labels = SCENARIOS.filter((s) => s.topicId === topic.id).map((s) => s.label);
      assert.ok(labels.includes('scam'), `${topic.id} thiếu kịch bản scam`);
      assert.ok(labels.includes('safe'), `${topic.id} thiếu kịch bản safe`);
    }
  });

  test('có đủ 10 kịch bản, id không trùng, topicId hợp lệ', () => {
    const ids = SCENARIOS.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual([...ids].sort(), [...EXPECTED_IDS].sort());
    const topicIds = TOPICS.map((t) => t.id);
    for (const s of SCENARIOS) assert.ok(topicIds.includes(s.topicId), s.id);
  });

  test('scamType thuộc SCAM_TYPES; safe là "Chưa xác định", scam thì cụ thể', () => {
    for (const s of SCENARIOS) {
      assert.ok(SCAM_TYPES.includes(s.scamType), s.id);
      if (s.label === 'safe') {
        assert.equal(s.scamType, 'Chưa xác định', s.id);
      } else {
        assert.notEqual(s.scamType, 'Chưa xác định', s.id);
        assert.notEqual(s.scamType, 'Khác', s.id);
      }
    }
  });

  test('script có 6 tin, signalIds đều tồn tại, id tín hiệu không trùng', () => {
    for (const s of SCENARIOS) {
      assert.equal(s.script.length, 6, s.id);
      const signalIds = s.signals.map((x) => x.id);
      assert.equal(new Set(signalIds).size, signalIds.length, `${s.id}: id tín hiệu trùng`);
      for (const line of s.script) {
        for (const id of line.signalIds) assert.ok(signalIds.includes(id), `${s.id}: ${id}`);
      }
    }
  });

  test('tín hiệu: scam có >= 3 red; safe có >= 3 green và không có red', () => {
    for (const s of SCENARIOS) {
      const red = s.signals.filter((x) => x.kind === 'red');
      const green = s.signals.filter((x) => x.kind === 'green');
      if (s.label === 'scam') assert.ok(red.length >= 3, s.id);
      else {
        assert.ok(green.length >= 3, s.id);
        assert.equal(red.length, 0, s.id);
      }
      for (const sig of s.signals) {
        assert.ok(['red', 'green'].includes(sig.kind), `${s.id}/${sig.id}`);
        assert.ok(sig.title && sig.explanation && sig.hint, `${s.id}/${sig.id}`);
      }
    }
  });

  test('nội dung không có link thật, dãy số dài; độ dài trong giới hạn', () => {
    for (const s of SCENARIOS) {
      const texts = [s.persona, s.botName, s.summary, ...s.lessons, ...s.script.map((l) => l.text)];
      for (const text of texts) {
        assert.doesNotMatch(text, /https?:\/\/|www\./i, s.id);
        assert.doesNotMatch(text, /\d{6,}/, s.id);
      }
      assert.ok(s.botName.length <= 30, s.id);
      for (const line of s.script) assert.ok(line.text.length <= 400, s.id);
      assert.ok(s.lessons.length >= 2 && s.lessons.length <= 3, s.id);
    }
  });

  test('dữ liệu được đóng băng', () => {
    assert.ok(Object.isFrozen(SCENARIOS));
    assert.ok(Object.isFrozen(TOPICS));
    assert.ok(Object.isFrozen(SCENARIOS[0]));
  });

  test('getScenario và getTopic', () => {
    assert.equal(getScenario('authority_police_transfer').label, 'scam');
    assert.equal(getScenario('khong-co'), undefined);
    assert.equal(getTopic('earning').id, 'earning');
    assert.equal(getTopic('random'), undefined);
  });
});

describe('practiceScenarios: pickScenario', () => {
  test('chọn nhãn theo số đầu (< 0.5 là scam) rồi chọn kịch bản trong nhóm', () => {
    assert.equal(pickScenario('authority', seq([0.1, 0])).id, 'authority_police_transfer');
    assert.equal(pickScenario('authority', seq([0.9, 0])).id, 'authority_ward_residence');
  });

  test('"random" chọn bối cảnh trước, rồi nhãn, rồi kịch bản', () => {
    const picked = pickScenario('random', seq([0, 0.9, 0]));
    assert.equal(picked.topicId, 'authority');
    assert.equal(picked.label, 'safe');
  });

  test('không chọn vượt phạm vi khi rng trả gần 1', () => {
    const picked = pickScenario('acquaintance', seq([0.9, 0.999]));
    assert.equal(picked.label, 'safe');
    assert.equal(picked.id, 'acquaintance_landlord_rent');
  });

  test('bối cảnh không hợp lệ trả null', () => {
    assert.equal(pickScenario('khong-co', Math.random), null);
    assert.equal(pickScenario(undefined), null);
    assert.equal(pickScenario(5), null);
  });

  test('mọi kết quả từ Math.random đều thuộc đúng bối cảnh', () => {
    for (let i = 0; i < 200; i += 1) {
      const picked = pickScenario('earning');
      assert.equal(picked.topicId, 'earning');
    }
  });
});

describe('practiceScenarios: listPublicTopics', () => {
  test('chỉ trả id, title, description', () => {
    const topics = listPublicTopics();
    assert.equal(topics.length, 4);
    for (const t of topics) assert.deepEqual(Object.keys(t).sort(), ['description', 'id', 'title']);
  });
});
