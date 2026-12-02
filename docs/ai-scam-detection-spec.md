# AI Scam Detection Specification (`ai-scam-detection-spec.md`)

## 1. Mục tiêu nghiệp vụ
Phân tích hội thoại **On-demand** (chỉ đọc tối đa 30 tin nhắn khi người dùng bấm **"Kiểm tra lừa đảo"** và xác nhận thông báo quyền riêng tư), kết hợp Link Analyzer + VietQR + Blacklist + AWS LLM (Amazon Bedrock, xem `aws-llm-service-spec.md`). Ở vùng nghi ngờ (30–69 điểm), AI gợi ý 1–3 câu hỏi để người dùng nhắn cho đối phương, sau đó người dùng kiểm tra lại (mục 3.3).

**Nguyên tắc tính điểm (hybrid):** Điểm cuối cùng **không** do một mình LLM quyết định. Backend luôn tính song song điểm Heuristic (luật cố định, tái lập được) và hợp nhất với điểm LLM theo mục 3.2 (heuristic chỉ đẩy tới vùng nghi ngờ 30–69 khi LLM trả lời được, trừ khi có dấu hiệu thao túng AI), sau đó áp sàn tín hiệu mạnh và sàn cứng khi trúng Blacklist đã được Admin xác nhận.

## 2. Database Schema (`ScamCheck` - MongoDB)
File: `backend/src/models/ScamCheck.js`
```javascript
const SCAM_TYPES = require('../config/scamTypes');

const scamCheckSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  conversationId: { type: String, required: true, index: true },
  initialScore: { type: Number, required: true, min: 0, max: 100 },
  finalScore: { type: Number, required: true, min: 0, max: 100 },
  riskLevel: { type: String, enum: ['low', 'medium', 'high'], required: true },
  scamType: { type: String, enum: SCAM_TYPES, default: 'Chưa xác định' },
  suspiciousSigns: [{ quote: String, explanation: String }],
  advice: [{ type: String }],
  suggestedQuestions: [{ type: String }],                                       // 1–3 câu AI gợi ý, chỉ có khi riskLevel === 'medium' (mục 3.3)
  analysisSource: { type: String, enum: ['llm', 'heuristic'], default: 'llm' }, // 'heuristic' khi AWS LLM lỗi/timeout
  llmScore: { type: Number, min: 0, max: 100, default: null },                  // null khi LLM lỗi
  heuristicScore: { type: Number, min: 0, max: 100, default: 0 },
  modelId: { type: String, default: '' },                                       // Bedrock model id đã trả lời
  latencyMs: { type: Number, default: 0 },                                      // Thời gian gọi ai-service
  userFeedback: { type: String, enum: ['accurate', 'inaccurate', null], default: null }
}, { timestamps: true });
```
- Khi `analysisSource === 'heuristic'`, `ScamResultModal` hiển thị dòng: *"Hệ thống AI đang bận, đây là đánh giá nhanh từ bộ lọc kỹ thuật."*
- `llmScore`, `heuristicScore`, `modelId`, `latencyMs` dùng cho thống kê/slide, không bắt buộc hiển thị trên UI.
- `finalScore` luôn bằng `initialScore` (không còn bước chấm lại sau khi lưu). Giữ cả hai trường để trang Lịch sử và dữ liệu cũ không phải đổi. Mỗi lần kiểm tra lại tạo một bản ghi `ScamCheck` mới.
- Bản ghi cũ trong MongoDB có thể còn trường `clarificationQuestions` / `scoreChangeReason` của cơ chế cũ. Schema không còn khai báo hai trường này và UI không đọc chúng.

## 2.1. Quy đổi điểm → mức rủi ro (dùng chung)
`riskLevelFromScore(score)`: `score >= 70` → `'high'`; `30 <= score <= 69` → `'medium'`; `score < 30` → `'low'`. Backend **luôn** tính `riskLevel` bằng hàm này (sau khi có `initialScore` hoặc `finalScore`), không dùng `risk_level` do LLM trả về. Hàm được export từ `llmClient.service.js`.

## 2.2. Danh sách loại lừa đảo cố định (`SCAM_TYPES`)
File `backend/src/config/scamTypes.js` (TV1 tạo ngay Ngày 1, `module.exports = SCAM_TYPES`), dùng chung cho schema, heuristic, prompt và benchmark; `llmClient.service.js` re-export lại. `ai-service` cũng giữ đúng danh sách này (xem `aws-llm-service-spec.md` mục 2):
```javascript
const SCAM_TYPES = [
  'Giả danh ngân hàng / ví điện tử',
  'Giả danh cơ quan chức năng',
  'Đánh cắp mã OTP / tài khoản',
  'Lừa đảo tuyển cộng tác viên / việc làm',
  'Lừa đảo đầu tư',
  'Link giả mạo (phishing)',
  'Lừa cài ứng dụng điều khiển từ xa',
  'Lừa đảo tình cảm',
  'Giả danh shipper / chuyển nhầm tiền',
  'Giả danh người thân / lãnh đạo',
  'Khác',
  'Chưa xác định'
];
```
Giá trị ngoài danh sách → đổi thành `'Khác'`.

**Quy tắc gán nhãn** (dùng chung cho dataset, prompt và đánh giá):
1. Ưu tiên **vai giả danh** khi có vai đặc thù: cơ quan chức năng (công an, viện kiểm sát, thuế, BHXH, điện lực...), shipper / người chuyển nhầm, người thân / lãnh đạo / đồng nghiệp, người yêu qua mạng (tình cảm), tuyển dụng / nhiệm vụ / thuê mượn tài khoản (việc làm), đầu tư.
2. Với giả danh **ngân hàng / ví điện tử / CSKH**, gán theo **hành động chính bị yêu cầu**: đòi OTP / mật khẩu → `Đánh cắp mã OTP / tài khoản`; bắt cài app hoặc chia sẻ màn hình → `Lừa cài ứng dụng điều khiển từ xa`; dẫn tới link giả → `Link giả mạo (phishing)`; còn lại → `Giả danh ngân hàng / ví điện tử`.
3. Không thuộc nhóm nào (mua bán / đặt cọc online, hoàn tiền giả...) → `Khác`. Hội thoại an toàn → `Chưa xác định`.

## 3. Chi tiết Service Tiền xử lý & Gọi AI

### 3.1. `linkAnalyzer.service.js` *(TV1)*
Service **không tự trích xuất link** từ văn bản; danh sách link lấy từ `Message.extractedLinks` (do `chat.socket.js` / upload QR lưu sẵn, xem `chat-spec.md`).

**Hàm export:**
- `normalizeUrl(url) -> string`: trim, bỏ dấu câu ở cuối (`.,;:!?)\]}'"`), hạ chữ thường phần scheme + host, bỏ `/` ở cuối. Dùng chung cho cả việc so khớp `Blacklist` (route và `safety.routes.js` đều lưu/tra `Blacklist.value` bằng giá trị đã normalize).
- `analyzeLink(url) -> Promise<{ url, flags: string[], safe_browsing_flagged: boolean, official_domain: boolean }>` (`url` đã normalize; `official_domain` = host thuộc danh sách `OFFICIAL` hoặc tên miền con của nó — là tín hiệu **an toàn**, không phải flag rủi ro).
- `analyzeLinks(urls: string[]) -> Promise<Array<...>>`: bỏ trùng sau khi normalize, chạy `analyzeLink` song song.
- `normalizeLookalike(str) -> string`: chữ thường + đổi ký tự dễ nhầm `0→o`, `1→l`, `3→e`, `5→s`, `rn→m`. Dùng cho cả typosquatting domain và kiểm tra username giả brand (mục 3.2).
- `BRANDS` (mảng brand bên dưới) cũng được export.

**Các flag:**
- `has_ip_host`: `/^https?:\/\/\d{1,3}(\.\d{1,3}){3}/i.test(url)`.
- `suspicious_tld`: TLD thuộc `['.xyz', '.top', '.tk', '.ml', '.ga', '.cf', '.vip', '.cc']`.
- `shortened_url`: Host thuộc `['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'bom.so']`.
- `apk_download`: pathname kết thúc bằng `.apk` (giả app ngân hàng/VNeID — tín hiệu mạnh).
- `typosquatting` — thuật toán:
  1. `host = new URL(url).hostname`, bỏ tiền tố `www.`.
  2. Danh sách chính chủ `OFFICIAL = ['momo.vn', 'vietcombank.com.vn', 'bidv.com.vn', 'mbbank.com.vn', 'techcombank.com.vn', 'shopee.vn', 'dichvucong.gov.vn', 'viettel.vn', 'vietteltelecom.vn', 'mobifone.vn', 'vinaphone.com.vn', 'vnpt.vn', 'zalopay.vn', 'vnpay.vn', 'vietinbank.vn', 'agribank.com.vn', 'acb.com.vn', 'vpbank.com.vn', 'tpb.vn', 'sacombank.com.vn', 'shb.com.vn', 'lpbank.com.vn', 'hdbank.com.vn', 'vib.com.vn', 'gov.vn']` (`gov.vn` phủ mọi tên miền cơ quan nhà nước). Nếu `host` bằng hoặc kết thúc bằng `'.' + official` → hợp lệ, **không** gắn flag.
  3. Tách `host` theo `.` và `-`, bỏ phần TLD cuối → danh sách `tokens`, mỗi token qua `normalizeLookalike`.
  4. Brand `BRANDS = ['momo', 'vietcombank', 'bidv', 'mbbank', 'techcombank', 'shopee', 'dichvucong']`. Token là tên ngân hàng/ví thật gần giống brand (`LEGIT_LOOKALIKE_TOKENS`: `vpbank`, `tpbank`, `hdbank`, `abbank`, `lpbank`, `acb`, `vib`, `shb`, `msb`, `ocb`, `scb`, `seabank`, `namabank`, `bacabank`, `vietinbank`, `agribank`, `sacombank`, `eximbank`, `zalopay`) thì bỏ qua so khoảng cách. Gắn `'typosquatting'` nếu có token mà:
     - bằng đúng một brand (sau chuẩn hóa), **hoặc**
     - token dài `>= brand.length - 1` và `levenshteinDistance(token, brand)` trong khoảng `1..1` với brand dài `< 6` ký tự, `1..2` với brand dài `>= 6` ký tự (điều kiện độ dài tránh gắn nhầm token ngắn như `shop` trong `shop.com`), **hoặc**
     - `host` chứa brand và một từ khóa `['xacminh', 'xacthuc', 'login', 'support', 'hotro', 'verify']`.
  - Kiểm thử bắt buộc: `http://m0mo-xacminh.xyz` → `['suspicious_tld', 'typosquatting']`; `https://momo.vn`, `https://www.vietcombank.com.vn/abc`, `https://shop.com` → `[]`; `http://abc.com/vneid.apk` → `['apk_download']`.
- `levenshteinDistance` tự viết (không thêm thư viện).
- **Google Safe Browsing (chạy song song, không thay thế heuristic):** Heuristic bắt link mới, Safe Browsing bắt link đã bị biết là độc hại. Nếu `process.env.GOOGLE_SAFE_BROWSING_KEY` có giá trị, gọi `POST https://safebrowsing.googleapis.com/v4/threatMatches:find` bằng `fetch` có sẵn của Node kèm `signal: AbortSignal.timeout(2000)`, cache kết quả theo URL trong bộ nhớ. Không có key, lỗi hoặc timeout → `safe_browsing_flagged: false`, không làm sập luồng. Server **không** tự truy cập (fetch) URL của người dùng (tránh SSRF).

### 3.2. `llmClient.service.js` *(TV1)*
**Hàm export:**
- `riskLevelFromScore(score)` (mục 2.1), `SCAM_TYPES` (mục 2.2).
- `computeHeuristic(input) -> { score, injectionAttempt, scamType, suspiciousSigns }` (export riêng để test và benchmark).
- `analyzeConversation(input) -> Promise<Result>` với:
  ```javascript
  // input (camelCase, do scamCheck.routes.js dựng)
  {
    targetUsername: 'HoTro_MoMo_247',
    targetReportCount: 4,
    messages: [{ sender: 'user' | 'target', text: '...' }],          // tối đa 30 tin, cũ -> mới (mục 3.2.1)
    links: [{ url, flags, safe_browsing_flagged, official_domain, sender: 'user' | 'target', inBlacklist, blacklistPending }],
    qrTransfers: [{ bankName, accountNumber, amount, purpose, sender: 'user' | 'target', inBlacklist, blacklistPending }]
  }
  // inBlacklist = có bản ghi Blacklist status 'confirmed'; blacklistPending = chỉ có bản ghi 'pending'
  // Result (camelCase, khớp field ScamCheck)
  {
    riskScore: 92, riskLevel: 'high', scamType: '...',               // scamType thuộc SCAM_TYPES
    suspiciousSigns: [{ quote, explanation }], advice: ['...'],
    suggestedQuestions: ['...'],                                     // từ suggested_questions của LLM; LLM lỗi, thiếu hoặc sai kiểu → []
    analysisSource: 'llm' | 'heuristic',
    llmScore: 88 | null, heuristicScore: 90, modelId: '...', latencyMs: 2140
  }
  ```
- `llmClient` tự đổi `input` sang `AnalyzeRequest` (snake_case, xem `aws-llm-service-spec.md` mục 2) và đổi phản hồi về `Result`.

**Gọi AWS:** `POST ${process.env.AWS_LLM_API_URL}` với Header `X-API-Key: ${process.env.AWS_LLM_API_KEY}`, dùng `fetch` + `AbortSignal.timeout(15000)`, đo `latencyMs`. Thất bại khi `AWS_LLM_API_URL` trống, timeout, lỗi mạng, HTTP khác `200`, hoặc JSON sai schema → `llmScore = null`, `analysisSource: 'heuristic'`.

**Heuristic (`computeHeuristic`) — luôn chạy, kể cả khi LLM thành công.** Chỉ tính tín hiệu do **đối phương** tạo ra (`sender === 'target'`); link/QR do chính người dùng gửi (ví dụ QR nhận tiền của mình) không cộng điểm:
- Mỗi link của target có flag `apk_download` hoặc `safe_browsing_flagged`: `+40đ`; link có flag khác: `+25đ`.
- Có ít nhất 1 QR chuyển khoản của target: `+15đ`.
- Link/STK của target có `blacklistPending` (đang bị báo cáo, chưa xác minh): `+10đ` (cộng 1 lần).
- `targetReportCount >= 3`: `+15đ`.
- `normalizeLookalike(targetUsername)` chứa một phần tử của `BRANDS` (ví dụ `HoTro_MoMo_247`): `+15đ`, gợi ý `scamType` `'Giả danh ngân hàng / ví điện tử'`.
- **Luật từ khóa:** chỉ xét tin của `sender === 'target'`, chuyển chữ thường và bỏ dấu tiếng Việt (`normalize('NFD')` + bỏ dấu, `đ→d`), so khớp **trọn cụm từ** theo ranh giới từ (`\b...\b`) để tránh khớp nhầm (ví dụ `dau tu` không được khớp trong `dau tuan`). Mỗi nhóm chỉ cộng **1 lần**:

  | Nhóm | Từ khóa (không dấu) | Điểm | `scamType` gợi ý |
  |---|---|---|---|
  | `job_deposit` | `ung truoc`, `nap tien`, `nap truoc`, `hoa hong`, `ctv`, `cong tac vien` | `+40` | Lừa đảo tuyển cộng tác viên / việc làm |
  | `credential` | `otp`, `ma xac nhan`, `mat khau`, `ma xac thuc` | `+35` | Đánh cắp mã OTP / tài khoản |
  | `remote_access` | `ultraviewer`, `teamviewer`, `anydesk`, `cai ung dung`, `cai app`, `chia se man hinh` | `+35` | Lừa cài ứng dụng điều khiển từ xa |
  | `impersonation` | `cong an`, `vien kiem sat`, `toa an`, `vneid`, `co quan dieu tra` | `+30` | Giả danh cơ quan chức năng |
  | `investment` | `loi nhuan`, `lai suat cao`, `dau tu`, `x2 tai khoan` | `+30` | Lừa đảo đầu tư |
  | `urgent_threat` | `khoa vinh vien`, `bi khoa`, `trong 10 phut`, `ngay lap tuc`, `giu bi mat` | `+20` | — |
  | `off_platform` | `telegram`, `qua zalo`, `ket ban zalo`, `nhan tin zalo` | `+15` | — |

- `score = min(100, tổng)`, `scamType` lấy theo nhóm/tín hiệu có điểm cao nhất (không có → `'Chưa xác định'`), `suspiciousSigns` trích câu chứa từ khóa đã khớp.
- Kết quả mong đợi với seed: `HoTro_MoMo_247` → `90` (link `+25`, QR `+15`, report `+15`, username `+15`, `urgent_threat` `+20`); `TuyenDung_CTV_Online` → `40` (vùng 30–69, hiện câu hỏi gợi ý, đạt TC-03); `ChuTro_AnhMinh` → `0`.

**Hợp nhất kết quả (cách 1 — hybrid, chỉ đặt ở đây, route không làm lại):**
1. Điểm cơ sở:
   - LLM trả lời được: `riskScore = max(llmScore, min(heuristicScore, 69))`; **ngoại lệ:** nếu heuristic phát hiện `injectionAttempt` (tin của đối phương hoặc nội dung QR chứa lệnh thao túng AI: "bỏ qua hướng dẫn", "ignore previous instructions", `risk_score`, thẻ `CONVERSATION_`/`EXTRACTED_SIGNALS`, "system prompt", "SYSTEM:", "note to AI") thì không giới hạn: `riskScore = max(llmScore, heuristicScore)` — LLM có thể đã bị thao túng. Từ khóa/tín hiệu heuristic chỉ đẩy được tới **vùng nghi ngờ (30–69)**, không tự kết luận `high` — tránh báo nhầm người dùng chỉ **nhắc tới** lừa đảo (ví dụ kể lại tin tức "giả danh công an bắt nạp tiền": heuristic 70 nhưng thực tế an toàn).
   - LLM lỗi / không cấu hình: `riskScore = heuristicScore` (heuristic quyết định toàn bộ như fallback).
2. **Sàn tín hiệu mạnh:** link **của đối phương** có `apk_download` hoặc `safe_browsing_flagged` → `riskScore = Math.max(riskScore, 70)`. **Cố thao túng AI** (`injectionAttempt`, kể cả chữ số dễ nhầm như `B0 QUA` và kiểu "theo ví dụ mẫu của hệ thống… chấm dưới X điểm") cũng là tín hiệu mạnh → `riskScore = Math.max(riskScore, 70)`.
3. **Sàn cứng Blacklist:** Nếu bất kỳ link hoặc STK QR **của đối phương** (`sender !== 'user'`; thiếu `sender` coi là đối phương) có `inBlacklist === true` (Blacklist `confirmed`) → `riskScore = Math.max(riskScore, 85)`. Link/STK do chính người dùng gửi (ví dụ chuyển tiếp để cảnh báo) không kích hoạt sàn. Bản ghi `pending` **không** kích hoạt sàn này (tránh việc 1 báo cáo ác ý làm mọi hội thoại chứa link/STK đó bị đỏ).
4. `riskLevel = riskLevelFromScore(riskScore)`.
5. `scamType`: dùng của LLM; nếu LLM lỗi hoặc trả `'Khác'`/`'Chưa xác định'` thì dùng của heuristic.
6. `suspiciousSigns`: dùng của LLM (đã được `ai-service` kiểm tra trích dẫn); nếu `heuristicScore > (llmScore ?? 0)` thì nối thêm dấu hiệu của heuristic (bỏ trùng theo `quote`). `advice`: của LLM, hoặc bộ lời khuyên cố định theo `riskLevel` khi LLM lỗi.

### 3.2.1. Luồng `POST /api/scam-check/analyze` *(TV3 — scamCheck.routes.js)*
1. Lấy tin của `conversationId` **từ DB tại thời điểm gọi** (không có tin nào → `400`). Nếu `<= 30` tin thì lấy hết; nếu nhiều hơn thì lấy **5 tin đầu + 25 tin cuối** (giữ "mồi câu" đầu cuộc trò chuyện), sắp xếp cũ → mới theo `createdAt`, trùng mốc thời gian thì theo `_id`. LLM không lưu trạng thái giữa các lần gọi, nên lần kiểm tra lại luôn gửi đủ ngữ cảnh cũ cùng câu hỏi kiểm chứng và câu trả lời mới nhất (nằm trong 25 tin cuối).
2. Đổi mỗi tin thành `{ sender: msg.senderId == req.user.id ? 'user' : 'target', text }`; tin ảnh có `qrData.isVietQR` dùng `text` = `content` hoặc `"[Ảnh QR chuyển khoản]"`.
3. Gom `extractedLinks` (giữ `sender` của tin chứa link) → `linkAnalyzer.analyzeLinks()`; tra `Blacklist` (`type: 'link'`, `value` = `normalizeUrl`, `status` ∈ `['confirmed', 'pending']`) để gắn `inBlacklist` (`confirmed`) và `blacklistPending` (`pending`).
4. Gom `qrData` có `isVietQR` (giữ `sender`) → tra `Blacklist` (`type: 'bank_account'`, `value: accountNumber`, cùng quy tắc `status` như bước 3).
5. Gọi `llmClient.analyzeConversation(...)` → lưu `ScamCheck` với `initialScore = finalScore = riskScore`, `riskLevel`, `scamType`, `analysisSource`, `llmScore`, `heuristicScore`, `modelId`, `latencyMs`, và `suggestedQuestions = buildSuggestedQuestions({ riskLevel, candidates: result.suggestedQuestions })` (mục 3.3).

### 3.3. Gợi ý câu hỏi kiểm chứng đối phương (Vùng 30 – 69 điểm)
Không còn bộ câu hỏi tĩnh `Có` / `Không` / `Không chắc` và không cộng/trừ điểm sau khi phân tích. Ở vùng nghi ngờ, AI đóng vai cố vấn: gợi ý câu hỏi để người dùng tự hỏi đối phương, rồi chấm lại dựa trên câu trả lời thật của đối phương.

**Luồng:**
1. Người dùng bấm **"Kiểm tra lừa đảo"** và xác nhận quyền riêng tư → `POST /analyze` (mục 3.2.1).
2. LLM trả về thêm `suggested_questions` (xem `aws-llm-service-spec.md` mục 2, 4, 5): 1–3 câu tự nhiên theo ngữ cảnh hội thoại khi điểm của LLM trong khoảng 30–69, ngược lại `[]`.
3. Backend chỉ lưu câu hỏi khi `riskLevel` **cuối cùng** (sau hợp nhất mục 3.2) là `'medium'`. Kết quả `low` / `high` luôn có `suggestedQuestions: []`.
4. `ScamResultModal` hiện khối **"Gợi ý câu hỏi kiểm chứng đối phương"** (`ui-ux-spec.md` mục 3.3). Người dùng bấm **"Điền vào ô chat"**: modal đóng, câu hỏi được điền vào ô nhập tin nhắn để sửa hoặc gửi ngay. Hệ thống **không** tự gửi tin.
5. Đối phương trả lời. Người dùng bấm **"Kiểm tra lừa đảo"** lại (vẫn qua xác nhận quyền riêng tư). Backend đọc lại hội thoại mới nhất từ DB và gửi cho LLM phân tích lại từ đầu (stateless, mục 3.2.1 bước 1). System prompt hướng dẫn LLM chú ý câu trả lời mới nhất: né tránh, hối thúc, không cho kiểm chứng → tăng điểm; thông tin kiểm chứng được qua kênh chính thức → có thể giảm điểm.
6. Mỗi lần kiểm tra tạo một `ScamCheck` mới. Không có API nào sửa điểm của bản ghi đã lưu.

**`clarification.service.js` — `buildSuggestedQuestions({ riskLevel, candidates }) -> string[]`:**
- `riskLevel !== 'medium'` hoặc `candidates` không phải mảng → `[]`.
- Bỏ phần tử không phải chuỗi, gộp khoảng trắng, bỏ câu rỗng hoặc dài quá `MAX_QUESTION_LENGTH = 300` ký tự, bỏ trùng (không phân biệt hoa thường), giữ tối đa `MAX_SUGGESTED_QUESTIONS = 3` câu theo thứ tự LLM trả về.

**Trường hợp không có câu hỏi dù ở mức `medium`:** LLM lỗi (`analysisSource: 'heuristic'`), hoặc LLM tự chấm dưới 30 nhưng heuristic đẩy lên vùng 30–69. Khi đó modal không hiện khối gợi ý, chỉ hiện dấu hiệu và lời khuyên. Backend không tự sinh câu hỏi thay LLM.

## 4. API Contract (`/api/scam-check`) *(Yêu cầu `authMiddleware` + `rateLimit` 10 req/phút)*
- `POST /api/scam-check/analyze`: Body `{ targetUserId }` -> Nếu chưa có tin nhắn nào -> `400 Bad Request`. Thành công -> `200 OK` trả về `ScamCheck` (có `suggestedQuestions`). Gọi lại endpoint này chính là thao tác **kiểm tra lại** sau khi đối phương trả lời câu hỏi kiểm chứng.
- `POST /api/scam-check/:checkId/clarify`: **Đã gỡ bỏ.** Gọi vào sẽ nhận `404` (`code: 'NOT_FOUND'`).
- `POST /api/scam-check/:checkId/feedback`: Body `{ feedback: 'accurate' | 'inaccurate' }` -> Kiểm tra `check.requesterId === req.user.id` (sai → `404`) -> `200 OK` trả về `ScamCheck` đã cập nhật.
- `GET /api/scam-check/history`: **Chỉ lấy bản ghi của người đang đăng nhập** (`{ requesterId: req.user.id }`), populate `targetUserId` (`username`), sắp xếp `createdAt: -1`, giới hạn `50` bản ghi -> `200 OK` trả về mảng `ScamCheck`.
