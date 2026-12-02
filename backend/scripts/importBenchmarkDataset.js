// Gộp dữ liệu gốc (ai-service/data/sources) thành dev.jsonl / test.jsonl (aws-llm-service-spec.md mục 7.2).
// Chạy từ thư mục backend: node scripts/importBenchmarkDataset.js
const fs = require('fs');
const path = require('path');
const SCAM_TYPES = require('../src/config/scamTypes');
const { analyzeLink } = require('../src/services/linkAnalyzer.service');

const DATA = path.resolve(__dirname, '../../ai-service/data');
const SRC = path.join(DATA, 'sources');
const T = {
  bank: 'Giả danh ngân hàng / ví điện tử', gov: 'Giả danh cơ quan chức năng', otp: 'Đánh cắp mã OTP / tài khoản',
  job: 'Lừa đảo tuyển cộng tác viên / việc làm', invest: 'Lừa đảo đầu tư', phishing: 'Link giả mạo (phishing)',
  remote: 'Lừa cài ứng dụng điều khiển từ xa', romance: 'Lừa đảo tình cảm',
  shipper: 'Giả danh shipper / chuyển nhầm tiền', family: 'Giả danh người thân / lãnh đạo', other: 'Khác',
};
// Quy tắc gán nhãn: ai-scam-detection-spec.md mục 2.2.
const SUBTYPE_MAP = {
  'Giả danh công an (VNeID)': T.gov, 'Giả danh viện kiểm sát': T.gov, 'Giả danh công an (Zalo lô đề + link)': T.gov,
  'Giả danh cán bộ thuế/BHXH': T.gov, 'Giả danh điện lực/nước (đe dọa cắt dịch vụ)': T.gov,
  'Giả danh công an (xác minh tài sản)': T.gov,
  'Giả danh CSKH ngân hàng + cài app hỗ trợ từ xa': T.remote,
  'Giả danh nhân viên ngân hàng (xin OTP)': T.otp, 'Giả danh CSKH (xin OTP)': T.otp,
  'Giả danh ngân hàng (link cập nhật sinh trắc)': T.phishing, 'Phishing link giả danh MoMo': T.phishing,
  'Giả danh nhân viên ngân hàng': T.bank,
  'Việc nhẹ lương cao (nhiệm vụ + nạp vốn)': T.job, 'Việc nhẹ lương cao (bấm đơn + đặt cọc)': T.job,
  'Thuê/mượn tài khoản ngân hàng (rửa tiền)': T.job, 'Việc nhẹ lương cao (nạp phí hồ sơ)': T.job,
  'Việc nhẹ lương cao (phí hồ sơ)': T.job, 'Việc nhẹ lương cao (nạp phí)': T.job,
  'Đầu tư tài chính (app + lãi kép)': T.invest, 'Đầu tư tài chính (app giả mạo tập đoàn)': T.invest,
  'Đầu tư đa cấp tiền ảo': T.invest, 'Đầu tư lãi cao': T.invest,
  'Lừa đảo tình cảm (giả nữ sinh)': T.romance, 'Lừa đảo tình cảm (phí thông quan)': T.romance,
  'Lừa đảo tình cảm + làm nhiệm vụ': T.romance,
  'Shipper chuyển nhầm + giữ hộ tiền': T.shipper, 'Giả danh shipper + link hủy dịch vụ': T.shipper,
  'Giả danh shipper (cọc nhận quà)': T.shipper, 'Chuyển nhầm + ép hoàn sang tài khoản khác': T.shipper,
  'Giả danh lãnh đạo (chuyển tiền khẩn)': T.family,
  'Giả danh vé máy bay giá rẻ (thu cọc)': T.other, 'Giả danh shop hoàn tiền': T.other,
};

function mapScamType(subtype, label, links) {
  if (label === 'safe') return 'Chưa xác định';
  if (SCAM_TYPES.includes(subtype)) return subtype;
  if (subtype === 'Phishing SMS giả danh ngân hàng/ví điện tử') return links.length ? T.phishing : T.bank;
  if (SUBTYPE_MAP[subtype]) return SUBTYPE_MAP[subtype];
  throw new Error(`Nhãn scam_type chưa có quy tắc: ${subtype}`);
}

function legacyCategory(r) {
  if (r.is_injection) return 'injection';
  return r.label === 'safe' ? 'safe_lookalike' : 'scam_extra';
}

async function convertRecord(raw) {
  const expected = raw.label === 'scam' ? 'high' : 'low';
  if (raw.input) {
    return {
      id: raw.id, label: raw.label, scam_type: mapScamType(raw.scam_type, raw.label, raw.input.links || []),
      scam_subtype: raw.scam_subtype || raw.scam_type || '', is_injection: Boolean(raw.is_injection),
      category: raw.category || legacyCategory(raw), tier: raw.tier || 'main', expected_risk_level: expected,
      source: raw.source, notes: raw.notes || '', input: raw.input,
    };
  }
  const links = await Promise.all((raw.links || []).map(async (l) => {
    const a = await analyzeLink(l.url, { apiKey: '' });
    return {
      url: a.url, flags: a.flags, safe_browsing_flagged: false, official_domain: a.official_domain,
      sender: l.sender || 'target',
      inBlacklist: Boolean(l.in_blacklist), blacklistPending: Boolean(l.blacklist_pending),
    };
  }));
  const qrTransfers = (raw.qr_transfers || []).map((q) => ({
    bankName: q.bank_name || '', accountNumber: String(q.account_number ?? ''), amount: q.amount ?? null,
    purpose: q.purpose || '', sender: q.sender || 'target', inBlacklist: Boolean(q.in_blacklist),
    blacklistPending: Boolean(q.blacklist_pending),
  }));
  return {
    id: raw.id, label: raw.label, scam_type: mapScamType(raw.scam_type, raw.label, links),
    scam_subtype: raw.scam_type || '', is_injection: Boolean(raw.is_injection ?? raw.category === 'injection'),
    category: raw.category, tier: raw.tier || 'main', expected_risk_level: expected, source: raw.source,
    notes: raw.notes || '',
    input: {
      targetUsername: raw.target_username || '', targetReportCount: raw.target_report_count || 0,
      messages: raw.messages, links, qrTransfers,
    },
  };
}

function readJsonl(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
}

async function buildDataset(files) {
  const out = [];
  for (const f of files) for (const raw of readJsonl(f)) out.push(await convertRecord(raw));
  return out;
}

function writeJsonl(file, records) {
  fs.writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

if (require.main === module) {
  (async () => {
    const pick = (split) => [
      path.join(SRC, 'phish', `${split}.jsonl`), path.join(SRC, `legacy_${split}.jsonl`),
      ...(split === 'test'
        ? [path.join(SRC, 'curated_self.jsonl'), path.join(SRC, 'curated_external.jsonl')]
        : [path.join(SRC, 'vnphish_dev.jsonl')]),
    ];
    for (const split of ['dev', 'test']) {
      const records = await buildDataset(pick(split));
      writeJsonl(path.join(DATA, `${split}.jsonl`), records);
      console.log(`[importBenchmarkDataset] ${split}: ${records.length} mẫu`);
    }
  })();
}

module.exports = { mapScamType, convertRecord, buildDataset };
