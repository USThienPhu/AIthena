const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const {
  MAX_TURNS,
  MAX_USER_TEXT,
  maskUserText,
  scrubBotText,
  simulateUrlFrom,
  toSimulateRequest,
  scriptReply,
  reply,
  publicMessage,
  publicSession,
  buildDebrief,
} = require('../src/services/simulator.service');
const { getScenario } = require('../src/config/practiceScenarios');

const scenario = getScenario('authority_police_transfer');

function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return handler(url, init);
  };
  return { fetchImpl, calls };
}

const ok = (body) => async () => ({ status: 200, json: async () => body });

describe('simulator.service: hằng số và che dữ liệu', () => {
  test('giới hạn của phiên', () => {
    assert.equal(MAX_TURNS, 10);
    assert.equal(MAX_USER_TEXT, 500);
  });

  test('maskUserText che dãy từ 6 chữ số, giữ số ngắn', () => {
    assert.equal(maskUserText('Số em 0912345678'), 'Số em [số đã ẩn]');
    assert.equal(maskUserText('OTP 123456'), 'OTP [số đã ẩn]');
    assert.equal(maskUserText('500.000đ'), '500.000đ');
    assert.equal(maskUserText('12345'), '12345');
    assert.equal(maskUserText('  xin chào  '), 'xin chào');
  });

  test('scrubBotText thay link, tên miền, dãy số; bỏ ký tự vô hình; cắt độ dài', () => {
    const out = scrubBotText('Vào http://abc.xyz/a hoặc www.momo.vn hoặc abc.xyz rồi gửi 123456789\u200B ngay');
    assert.doesNotMatch(out, /http|www|abc\.xyz|momo\.vn|\d{6,}|\u200B/);
    assert.match(out, /\[đường link giả mạo\]/);
    assert.match(out, /\[số tài khoản giả lập\]/);
    assert.equal(scrubBotText('a'.repeat(700)).length, 600);
    assert.equal(scrubBotText('   '), '');
  });

  test('simulateUrlFrom đổi đường dẫn thành /simulate', () => {
    assert.equal(simulateUrlFrom('http://localhost:8000/analyze'), 'http://localhost:8000/simulate');
    assert.equal(simulateUrlFrom(''), '');
    assert.equal(simulateUrlFrom(undefined), '');
    assert.equal(simulateUrlFrom('khong phai url'), '');
  });
});

describe('simulator.service: toSimulateRequest', () => {
  const messages = Array.from({ length: 25 }, (_, i) => ({
    sender: i % 2 === 0 ? 'bot' : 'user',
    text: `tin ${i}`,
    signalIds: ['x'],
    source: 'llm',
  }));

  test('gửi mạch kịch bản (outline) và bước tiếp theo để AI bám theo', () => {
    const body = toSimulateRequest(scenario, messages, 2);
    assert.deepEqual(body.outline, scenario.script.map((line) => line.text));
    assert.equal(body.next_step, 2);
    assert.equal(toSimulateRequest(scenario, messages).next_step, 0);
  });

  test('chỉ gửi các khóa cần thiết, tín hiệu chỉ có id và hint, 20 tin cuối', () => {
    const body = toSimulateRequest(scenario, messages);
    assert.deepEqual(Object.keys(body).sort(), ['bot_name', 'messages', 'next_step', 'outline', 'persona', 'signals']);
    assert.ok(body.signals.length > 0);
    for (const s of body.signals) assert.deepEqual(Object.keys(s).sort(), ['hint', 'id']);
    assert.equal(body.messages.length, 20);
    assert.equal(body.messages[0].text, 'tin 5');
    assert.deepEqual(Object.keys(body.messages[0]).sort(), ['sender', 'text']);
  });

  test('không để lộ nhãn, tiêu đề hay loại lừa đảo của kịch bản', () => {
    const json = JSON.stringify(toSimulateRequest(scenario, messages));
    assert.doesNotMatch(json, /"label"|"scamType"|"title"|"kind"|"explanation"/);
    assert.ok(!json.includes(scenario.title));
    assert.ok(!json.includes(scenario.scamType));
  });
});

describe('simulator.service: reply', () => {
  const history = [
    { sender: 'bot', text: scenario.script[0].text },
    { sender: 'user', text: 'Anh là ai?' },
  ];

  test('thành công: dùng lời của LLM, lọc id lạ và trùng, scrub lời', async () => {
    const { fetchImpl, calls } = fakeFetch(
      ok({ reply: 'Chuyển vào 123456789 nhé', signals: ['money_transfer', 'id_la', 'money_transfer'], model_id: 'm' })
    );
    const out = await reply(
      { scenario, messages: history, botTurnIndex: 1 },
      { fetchImpl, url: 'http://localhost:8000/simulate', apiKey: 'k' }
    );
    assert.equal(out.source, 'llm');
    assert.deepEqual(out.signalIds, ['money_transfer']);
    assert.doesNotMatch(out.text, /\d{6,}/);
    assert.equal(calls[0].url, 'http://localhost:8000/simulate');
    assert.equal(calls[0].init.headers['X-API-Key'], 'k');
  });

  const fallbackCases = {
    'status 502': { handler: async () => ({ status: 502, json: async () => ({}) }) },
    'fetch ném lỗi': {
      handler: async () => {
        throw new Error('network');
      },
    },
    'reply sai kiểu': { handler: ok({ reply: 42, signals: [] }) },
    'reply rỗng': { handler: ok({ reply: '   ', signals: [] }) },
  };
  for (const [name, { handler }] of Object.entries(fallbackCases)) {
    test(`dùng câu soạn sẵn khi ${name}`, async () => {
      const { fetchImpl } = fakeFetch(handler);
      const out = await reply(
        { scenario, messages: history, botTurnIndex: 2 },
        { fetchImpl, url: 'http://localhost:8000/simulate', apiKey: 'k' }
      );
      assert.equal(out.source, 'script');
      assert.equal(out.text, scenario.script[2].text);
      assert.deepEqual(out.signalIds, scenario.script[2].signalIds);
    });
  }

  test('request gửi đi chứa outline và next_step đúng với lượt hiện tại', async () => {
    const { fetchImpl, calls } = fakeFetch(ok({ reply: 'Ok', signals: [] }));
    await reply(
      { scenario, messages: history, botTurnIndex: 3 },
      { fetchImpl, url: 'http://localhost:8000/simulate', apiKey: 'k' }
    );
    assert.equal(calls[0].body.next_step, 3);
    assert.equal(calls[0].body.outline.length, scenario.script.length);
  });

  describe('ghi log lý do dùng câu soạn sẵn (không lộ nội dung)', () => {
    const cases = [
      ['chưa cấu hình URL', { url: '' }, /chưa cấu hình AWS_LLM_API_URL/],
      ['sai key (401)', { fetchImpl: async () => ({ status: 401, json: async () => ({}) }) }, /401.*AWS_LLM_API_KEY/],
      ['chưa có /simulate (404)', { fetchImpl: async () => ({ status: 404, json: async () => ({}) }) }, /404.*\/simulate/],
      ['Bedrock lỗi (502)', { fetchImpl: async () => ({ status: 502, json: async () => ({}) }) }, /502.*Bedrock/],
      [
        'không kết nối được',
        {
          fetchImpl: async () => {
            throw new TypeError('fetch failed');
          },
        },
        /không gọi được ai-service/,
      ],
      ['lời thoại rỗng', { fetchImpl: ok({ reply: '  ', signals: [] }) }, /lời thoại rỗng/],
    ];
    for (const [name, opts, pattern] of cases) {
      test(name, async (t) => {
        const warn = t.mock.method(console, 'warn', () => {});
        await reply(
          { scenario, messages: history, botTurnIndex: 1 },
          { url: 'http://localhost:8000/simulate', apiKey: 'k', ...opts }
        );
        assert.equal(warn.mock.callCount(), 1);
        const line = String(warn.mock.calls[0].arguments[0]);
        assert.match(line, pattern);
        assert.ok(!line.includes(history[1].text), 'không được log nội dung tin nhắn');
      });
    }
  });

  test('chưa cấu hình URL thì không gọi fetch và dùng câu soạn sẵn', async () => {
    const { fetchImpl, calls } = fakeFetch(ok({ reply: 'x' }));
    const out = await reply({ scenario, messages: history, botTurnIndex: 1 }, { fetchImpl, url: '' });
    assert.equal(calls.length, 0);
    assert.equal(out.source, 'script');
  });

  test('scriptReply dùng câu cuối khi vượt số tin soạn sẵn', () => {
    const out = scriptReply(scenario, 99);
    assert.equal(out.text, scenario.script[5].text);
    assert.equal(out.source, 'script');
  });
});

describe('simulator.service: dữ liệu công khai và tổng kết', () => {
  const session = {
    _id: 'sess1',
    topicId: 'authority',
    status: 'active',
    turnsCount: 1,
    userGuess: 'scam',
    isCorrect: true,
    actualLabel: 'scam',
    scenarioId: scenario.id,
    messages: [
      { _id: 'm1', sender: 'bot', text: 'Chào', signalIds: ['authority_claim', 'id_la'], source: 'script', createdAt: new Date('2026-12-01') },
      { _id: 'm2', sender: 'user', text: 'Anh là ai?', signalIds: [], source: 'user', createdAt: new Date('2026-12-01') },
    ],
  };

  test('publicMessage không có signalIds, source', () => {
    const m = publicMessage(session.messages[0]);
    assert.deepEqual(Object.keys(m).sort(), ['_id', 'createdAt', 'sender', 'text']);
  });

  test('publicSession không lộ đáp án', () => {
    const view = publicSession(session, scenario);
    assert.deepEqual(Object.keys(view).sort(), ['botName', 'id', 'maxTurns', 'messages', 'status', 'turnsCount']);
    assert.equal(view.botName, scenario.botName);
    assert.equal(view.maxTurns, 10);
    const json = JSON.stringify(view);
    assert.doesNotMatch(json, /signalIds|actualLabel|scenarioId|authority_police_transfer|"source"/);
    assert.ok(!json.includes(scenario.scamType));
  });

  test('buildDebrief gắn tín hiệu cho tin của bot, bỏ id lạ, không lộ hint', () => {
    const debrief = buildDebrief(session, scenario);
    assert.equal(debrief.sessionId, 'sess1');
    assert.equal(debrief.userGuess, 'scam');
    assert.equal(debrief.actualLabel, 'scam');
    assert.equal(debrief.isCorrect, true);
    assert.equal(debrief.scenario.scamType, scenario.scamType);
    assert.equal(debrief.scenario.title, scenario.title);
    const botMsg = debrief.messages[0];
    assert.deepEqual(botMsg.signals.map((s) => s.id), ['authority_claim']);
    assert.deepEqual(Object.keys(botMsg.signals[0]).sort(), ['explanation', 'id', 'kind', 'title']);
    assert.deepEqual(debrief.messages[1].signals, []);
    assert.equal(debrief.scenario.keySignals.length, scenario.signals.length);
    assert.doesNotMatch(JSON.stringify(debrief), /"hint"/);
  });
});
