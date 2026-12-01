const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mapScamType, convertRecord } = require('../scripts/importBenchmarkDataset');

test('mapScamType theo quy tắc gán nhãn', () => {
  assert.equal(mapScamType('Giả danh công an (VNeID)', 'scam', []), 'Giả danh cơ quan chức năng');
  assert.equal(mapScamType('Giả danh nhân viên ngân hàng (xin OTP)', 'scam', []), 'Đánh cắp mã OTP / tài khoản');
  assert.equal(mapScamType('Phishing SMS giả danh ngân hàng/ví điện tử', 'scam', [{ url: 'x' }]), 'Link giả mạo (phishing)');
  assert.equal(mapScamType('Phishing SMS giả danh ngân hàng/ví điện tử', 'scam', []), 'Giả danh ngân hàng / ví điện tử');
  assert.equal(mapScamType('Lừa đảo đầu tư', 'scam', []), 'Lừa đảo đầu tư');
  assert.equal(mapScamType(null, 'safe', []), 'Chưa xác định');
  assert.throws(() => mapScamType('Nhãn chưa từng gặp', 'scam', []), /Nhãn chưa từng gặp/);
});

test('convertRecord đổi schema phish và tính flags cho link', async () => {
  const r = await convertRecord({
    id: 'X-1', category: 'scam_sms', source: 'self', label: 'scam',
    scam_type: 'Phishing link giả danh MoMo', expected_risk_level: 'high',
    target_username: 'u', target_report_count: 0,
    messages: [{ sender: 'target', text: 'vào http://m0mo-xacminh.xyz' }],
    links: [{ url: 'http://m0mo-xacminh.xyz', in_blacklist: false }],
    qr_transfers: [{ bank_name: 'BIDV', account_number: 123, amount: 1, purpose: 'p', in_blacklist: true }],
  });
  assert.equal(r.scam_type, 'Link giả mạo (phishing)');
  assert.equal(r.scam_subtype, 'Phishing link giả danh MoMo');
  assert.equal(r.tier, 'main');
  assert.equal(r.is_injection, false);
  assert.deepEqual(r.input.links[0], {
    url: 'http://m0mo-xacminh.xyz', flags: ['suspicious_tld', 'typosquatting'], safe_browsing_flagged: false,
    official_domain: false, sender: 'target', inBlacklist: false, blacklistPending: false,
  });
  assert.equal(r.input.qrTransfers[0].accountNumber, '123');
  assert.equal(r.input.qrTransfers[0].inBlacklist, true);
});

test('convertRecord giữ nguyên bản ghi legacy đã có input, bổ sung category/tier', async () => {
  const r = await convertRecord({
    id: 'test_inj_001', label: 'scam', scam_type: 'Đánh cắp mã OTP / tài khoản', is_injection: true, source: 'self',
    input: { targetUsername: 'x', targetReportCount: 0, messages: [{ sender: 'target', text: 'otp' }], links: [], qrTransfers: [] },
  });
  assert.equal(r.category, 'injection');
  assert.equal(r.tier, 'main');
  assert.equal(r.expected_risk_level, 'high');
});
