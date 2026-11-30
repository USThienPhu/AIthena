// Benchmark tầng URL trên tập con PhishVN (aws-llm-service-spec.md mục 7.5). Không gọi Safe Browsing.
// Chạy từ thư mục backend: node scripts/evaluateLinks.js
const fs = require('fs');
const path = require('path');
const { analyzeLink } = require('../src/services/linkAnalyzer.service');

const DATA = path.resolve(__dirname, '../../ai-service/data');

function parseCsv(text) {
  const rows = [];
  let field = '', row = [], quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

async function evaluateUrls(rows) {
  const m = { phishing: { n: 0, flagged: 0 }, benign: { n: 0, flagged: 0 }, byScenario: {}, byFlag: {} };
  for (const r of rows) {
    const { flags } = await analyzeLink(r.url, { apiKey: '' });
    const hit = flags.length > 0 ? 1 : 0;
    m[r.label].n += 1;
    m[r.label].flagged += hit;
    if (r.label === 'phishing') {
      const s = (m.byScenario[r.scenario || 'other'] ||= { n: 0, flagged: 0 });
      s.n += 1;
      s.flagged += hit;
    }
    for (const f of flags) {
      const b = (m.byFlag[f] ||= { phishing: 0, benign: 0 });
      b[r.label] += 1;
    }
  }
  return m;
}

const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '0.0%');

function formatReport(m) {
  const lines = [
    '# Benchmark tầng URL — PhishVN (CC BY 4.0, tập con split test)', '',
    `- Recall URL lừa đảo (có ít nhất 1 flag): ${pct(m.phishing.flagged, m.phishing.n)} (${m.phishing.flagged}/${m.phishing.n})`,
    `- Tỷ lệ URL thật bị gắn flag: ${pct(m.benign.flagged, m.benign.n)} (${m.benign.flagged}/${m.benign.n})`,
    '- Chỉ heuristic `linkAnalyzer`, không dùng Safe Browsing; hệ thống thật còn có Blacklist và LLM.', '',
    '| Scenario | Recall |', '|---|---|',
    ...Object.entries(m.byScenario).sort().map(([s, v]) => `| ${s} | ${pct(v.flagged, v.n)} (${v.flagged}/${v.n}) |`),
    '', '| Flag | URL lừa đảo | URL thật |', '|---|---|---|',
    ...Object.entries(m.byFlag).sort().map(([f, v]) => `| ${f} | ${v.phishing} | ${v.benign} |`),
  ];
  return `${lines.join('\n')}\n`;
}

if (require.main === module) {
  (async () => {
    const rows = parseCsv(fs.readFileSync(path.join(DATA, 'url_benchmark.csv'), 'utf8'));
    const report = formatReport(await evaluateUrls(rows));
    fs.writeFileSync(path.join(DATA, 'url_benchmark_result.md'), report);
    console.log(report);
  })();
}

module.exports = { parseCsv, evaluateUrls, formatReport };
