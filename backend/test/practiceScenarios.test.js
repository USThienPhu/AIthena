const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const SCAM_TYPES = require('../src/config/scamTypes');
const {
  TOPICS,
  SCENARIOS,
  getScenario,
  pickScenario,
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

  test('getScenario', () => {
    assert.equal(getScenario('authority_police_transfer').label, 'scam');
    assert.equal(getScenario('khong-co'), undefined);
  });
});

describe('practiceScenarios: pickScenario (luôn ngẫu nhiên)', () => {
  test('số thứ nhất chọn nhóm, số thứ hai chọn nhãn (< 0.5 là scam), số thứ ba chọn kịch bản', () => {
    assert.equal(pickScenario(seq([0.1, 0.1, 0])).id, 'authority_police_transfer');
    assert.equal(pickScenario(seq([0.1, 0.9, 0])).id, 'authority_ward_residence');
    assert.equal(pickScenario(seq([0.3, 0.1, 0.9])).id, 'earning_invest_vip');
    assert.equal(pickScenario(seq([0.99, 0.9, 0.999])).id, 'acquaintance_landlord_rent');
  });

  test('không chọn vượt phạm vi khi rng trả đúng 1', () => {
    const picked = pickScenario(seq([1, 1, 1]));
    assert.ok(picked);
    assert.equal(picked.topicId, 'acquaintance');
  });

  test('qua nhiều lần chọn thật, mọi kịch bản đều xuất hiện và cả hai nhãn đều có', () => {
    const seen = new Set();
    for (let i = 0; i < 2000; i += 1) seen.add(pickScenario().id);
    assert.equal(seen.size, SCENARIOS.length);
    const labels = new Set([...seen].map((id) => getScenario(id).label));
    assert.deepEqual([...labels].sort(), ['safe', 'scam']);
  });
});
