const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv, evaluateUrls, formatReport } = require('../scripts/evaluateLinks');

test('parseCsv đọc dấu ngoặc kép và dấu phẩy trong giá trị', () => {
  assert.deepEqual(parseCsv('url,label\n"http://a.com/x,y",phishing\nhttps://b.vn,benign\n'), [
    { url: 'http://a.com/x,y', label: 'phishing' },
    { url: 'https://b.vn', label: 'benign' },
  ]);
});

test('evaluateUrls tính tỷ lệ gắn cờ theo nhãn, scenario và flag', async () => {
  const m = await evaluateUrls([
    { url: 'http://m0mo-xacminh.xyz', label: 'phishing', scenario: 'bank' },
    { url: 'http://abc.com', label: 'phishing', scenario: 'gov' },
    { url: 'https://momo.vn', label: 'benign', scenario: 'other' },
  ]);
  assert.deepEqual(m.phishing, { n: 2, flagged: 1 });
  assert.deepEqual(m.benign, { n: 1, flagged: 0 });
  assert.deepEqual(m.byScenario.bank, { n: 1, flagged: 1 });
  assert.equal(m.byFlag.typosquatting.phishing, 1);
  assert.match(formatReport(m), /Recall URL lừa đảo/);
});
