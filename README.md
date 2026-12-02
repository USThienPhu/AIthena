# AegisAI: Web nhắn tin tích hợp AI phát hiện lừa đảo

## 1. Giới thiệu

AegisAI là một nền tảng web nhắn tin demo tích hợp AI phòng chống lừa đảo trực tuyến (dự án tham gia **MoMo TechDays**). Phần nhắn tin được giữ ở mức gọn nhẹ để tập trung vào trọng tâm của dự án: **xây dựng AI Scam Detection Engine nhận diện lừa đảo** và các công cụ bảo vệ người dùng đi kèm (giải mã VietQR đa ngân hàng, phân tích link, gợi ý câu hỏi kiểm chứng đối phương, cảnh báo, chặn và báo cáo tài khoản).

Khi nghi ngờ một cuộc trò chuyện, người dùng chủ động bấm **"Kiểm tra lừa đảo"**. Hệ thống chỉ đọc tin nhắn tại thời điểm người dùng yêu cầu, tiền xử lý các tín hiệu kỹ thuật (Link, mã VietQR, Blacklist) và gửi sang mô hình LLM để trả về mức độ rủi ro, dấu hiệu đáng ngờ và lời khuyên hành động. Kết quả chỉ mang tính tham khảo, không khẳng định chắc chắn một người là kẻ lừa đảo.

## 2. Mục tiêu

- Xây dựng **AI Scam Detection Engine** cho domain lừa đảo tại Việt Nam: mô hình nền trên **Amazon Bedrock** được tùy chỉnh bằng prompt + few-shot, kết hợp pipeline đa tín hiệu tự xây (heuristic link, parser VietQR, blacklist) và bộ fallback khi AI gián đoạn. Dự án không fine-tune hay tự huấn luyện model.
- Kết hợp đa tín hiệu (văn bản hội thoại, đường link, tên người dùng, mã QR chuyển khoản VietQR) thay vì chỉ đọc văn bản đơn thuần.
- Cung cấp công cụ tự bảo vệ đầy đủ: gợi ý câu hỏi kiểm chứng đối phương khi nghi ngờ, cảnh báo tự động, báo cáo, chặn, và trang quản trị theo dõi tài khoản bị báo cáo nhiều lần.
- Thiết kế kiến trúc chuẩn để thực hiện **AI-Driven Development**, có sẵn bộ tài liệu đặc tả (`docs/`), bảng Use Case (`use_case.md`) và phân chia công việc 4 ngày (`task.md`) cho nhóm 3 người.

## 3. Phạm vi

**Làm (MVP hoàn chỉnh trong 4 ngày)**
- Đăng ký, đăng nhập (JWT + bcrypt).
- Chat 1-1 realtime (văn bản và ảnh chứa mã QR).
- Module AI phát hiện lừa đảo (Mục 4) và các tính năng an toàn (Mục 5).
- Trang Quản trị (Admin) đơn giản để xem danh sách tài khoản/số tài khoản/link bị báo cáo nhiều lần và quản lý Blacklist.

**Không làm**
- Chat nhóm, gọi thoại/video, mã hóa đầu cuối, ứng dụng di động native.

**Mở rộng (đã làm)**
- Chế độ luyện tập nhận biết lừa đảo với nhân vật do AI đóng vai (Mục 11, `docs/practice-mode-spec.md`).

## 4. Tính năng AI phát hiện lừa đảo

Người dùng chọn một cuộc hội thoại và bấm **"Kiểm tra lừa đảo"**. Hệ thống thực hiện phân tích các yếu tố sau:

| Yếu tố | Nội dung phân tích |
|---|---|
| Nội dung hội thoại | Kịch bản lừa đảo phổ biến tại VN: tạo áp lực thời gian, hứa lãi suất cao, giả danh ngân hàng/ví điện tử/công an/shipper, yêu cầu OTP, mời đầu tư, tuyển CTV online, tình cảm rồi vay tiền. |
| Đường link | **Heuristic nội bộ + Google Safe Browsing API (chạy song song)**: phát hiện tên miền giả mạo (typosquatting như `m0mo.vn`), link rút gọn (`bit.ly`, `tinyurl`), đuôi rủi ro (`.xyz`, `.top`, `.tk`), link IP trực tiếp, link tải file `.apk`. Đây là tín hiệu rủi ro, không phải kết luận độc hại. |
| Tên người dùng | Giả danh tổ chức/nhân viên hỗ trợ, ký tự lạ, tài khoản có lịch sử bị báo cáo nhiều lần. |
| Mã QR chuyển tiền | Giải mã chuẩn **EMVCo / VietQR** (hỗ trợ tất cả ngân hàng VN như **BIDV, MBBank, Vietcombank, Techcombank, ACB, MoMo...** thông qua mã BIN). Trích xuất ngân hàng, số tài khoản, số tiền, nội dung chuyển khoản và đối chiếu `blacklist`. |

**Kết quả trả về**
- Mức rủi ro: **Thấp** (< 30) / **Trung bình** (30 – 69) / **Cao** (>= 70 hoặc trúng Blacklist).
- Điểm rủi ro (0 đến 100).
- Danh sách dấu hiệu đáng ngờ, kèm trích dẫn đoạn tin nhắn liên quan.
- Loại lừa đảo nghi ngờ (đầu tư, giả danh, việc làm online, tình cảm, phishing...).
- Lời khuyên hành động cụ thể + Nút hành động nhanh (**Chặn người dùng**, **Báo cáo**, hoặc **Tôi đã kiểm tra và vẫn muốn tiếp tục**).
- Dòng lưu ý: đây là đánh giá tham khảo của AI.

### 4.1. Gợi ý câu hỏi kiểm chứng đối phương khi chưa chắc chắn (Điểm 30 – 69)

Khi điểm rủi ro nằm ở vùng lưng chừng (30 đến 69), AI không kết luận ngay mà đóng vai cố vấn: dựa vào chính đoạn hội thoại vừa phân tích, AI gợi ý **1–3 câu hỏi tự nhiên** để người dùng nhắn cho đối phương nhằm kiểm chứng dấu hiệu còn nghi ngờ (danh tính, kênh liên hệ chính thức, lý do chuyển vào tài khoản cá nhân...).

- Chỉ gợi ý ở vùng chưa chắc chắn (30–69). Điểm >= 70 hoặc trúng Blacklist sẽ cảnh báo đỏ ngay; điểm < 30 kết luận an toàn.
- Người dùng bấm **"Điền vào ô chat"** để đưa câu hỏi vào ô nhập, chỉnh sửa nếu cần rồi tự gửi. Hệ thống không tự gửi tin thay người dùng.
- Sau khi đối phương trả lời, người dùng bấm **"Kiểm tra lừa đảo"** lại. Backend đọc lại hội thoại mới nhất (gồm câu hỏi kiểm chứng và câu trả lời) để LLM phân tích lại từ đầu, vì LLM không lưu trạng thái giữa các lần gọi.

## 5. Tính năng an toàn & Quản trị

- **Báo cáo tài khoản (`reports`):** chọn lý do, mô tả, đính kèm tin nhắn làm bằng chứng.
- **Chặn người dùng (`blocks`):** người bị chặn không thể gửi tin nhắn mới qua Socket.IO.
- **Cảnh báo tự động:** hiển thị nhãn cảnh báo trên tài khoản bị báo cáo nhiều lần (`reportCount >= 3`), hoặc khi tin nhắn chứa link/QR nằm trong `blacklist`.
- **Trang Admin đơn giản:** xem danh sách các tài khoản/link/STK bị báo cáo nhiều lần, chi tiết bằng chứng và xác nhận đưa vào `blacklist` chính thức.
- **Lịch sử kiểm tra & Phản hồi AI:** xem lại các lần kiểm tra và bấm **Đúng / Sai** để thu thập phản hồi cải thiện prompt, luật heuristic và bộ test (phản hồi chưa được coi là nhãn chuẩn khi chưa kiểm duyệt).
- **Mẹo phòng chống lừa đảo:** trang hướng dẫn nhận biết các hình thức lừa đảo phổ biến.

## 6. Luồng hoạt động của AI

```text
Người dùng bấm "Kiểm tra lừa đảo" (xác nhận thông báo quyền riêng tư)
        |
        v
Backend Node.js thu thập: tối đa 30 tin nhắn (5 tin đầu + 25 tin cuối nếu dài hơn), link, thông tin đối phương, ảnh QR
        |
        v
Tiền xử lý tại Node.js
  - Phân tích link bằng Heuristic + Google Safe Browsing (song song)
  - Giải mã ảnh QR (jimp + jsqr) -> Parse chuẩn VietQR/EMVCo (BIDV, MB, VCB...)
  - Đối chiếu MongoDB blacklist (chỉ bản ghi Admin đã xác nhận mới tính là trúng) & số lần bị báo cáo
  - Tính điểm Heuristic theo luật cố định (chỉ tính tín hiệu do đối phương gửi)
        |
        v
Gửi payload chuẩn hóa sang AI Service trên AWS (FastAPI trên EC2 -> Amazon Bedrock)
        |
        v
AWS LLM trả về JSON: risk_score, suspicious_signs (đã kiểm tra trích dẫn), scam_type, advice
        |
        v
Backend hợp nhất: điểm = max(điểm LLM, min(điểm Heuristic, 69))
  (có lệnh thao túng AI -> bỏ giới hạn 69)
  Link .apk / Safe Browsing gắn cờ / lệnh thao túng AI -> tối thiểu 70
  Trúng Blacklist đã xác nhận -> tối thiểu 85
(AI lỗi/timeout -> dùng điểm Heuristic)
        |
        v
Điểm ở vùng chưa chắc chắn (30 đến 69)?
  - Có: Trả về 1-3 câu hỏi AI gợi ý -> User nhắn cho đối phương -> Đối phương trả lời -> User bấm "Kiểm tra lừa đảo" lại
  - Không: Hiển thị kết luận ngay (An toàn hoặc Cảnh báo đỏ + Chặn/Báo cáo)
        |
        v
Lưu lịch sử vào MongoDB (scam_checks)
```

## 7. Kiến trúc & Công nghệ chính

| Thành phần | Công nghệ đã chốt |
|---|---|
| **Frontend** | React + Vite + TailwindCSS (`socket.io-client`, `axios`, `lucide-react`) |
| **Backend** | Node.js + Express + Socket.IO |
| **Cơ sở dữ liệu** | **MongoDB** (Mongoose + MongoDB Atlas) |
| **AI / LLM** | **AI Scam Detection Engine**: FastAPI trên AWS EC2 gọi mô hình nền qua **Amazon Bedrock** (prompt + few-shot), hợp nhất với Heuristic tại Backend |
| **Đọc mã QR** | `jimp` + `jsqr` + Bộ parser EMVCo/VietQR (hỗ trợ mọi ngân hàng VN) |
| **Kiểm tra link** | Bộ luật Heuristic nội bộ + Fallback Google Safe Browsing API |

## 8. Cấu trúc dữ liệu chính (MongoDB Collections)

- `users`: `_id`, `username`, `passwordHash`, `role` (`user`/`admin`), `reportCount`, `isFlagged`, `isSimulatorBot`, `createdAt`.
- `messages`: `_id`, `conversationId`, `senderId`, `receiverId`, `type` (`text`/`image`), `content`, `imageUrl`, `extractedLinks`, `qrData` (object VietQR), `createdAt`.
- `reports`: `_id`, `reporterId`, `reportedUserId`, `reason`, `description`, `evidenceMessageIds`, `status`, `createdAt`.
- `blocks`: `_id`, `blockerId`, `blockedId`, `createdAt`.
- `blacklist`: `_id`, `type` (`bank_account`/`link`/`user`), `value`, `bankBin`, `reportCount`, `status`, `reasonSummary`, `updatedAt`.
- `scam_checks`: `_id`, `requesterId`, `targetUserId`, `conversationId`, `initialScore`, `finalScore`, `riskLevel`, `scamType`, `suspiciousSigns`, `advice`, `suggestedQuestions`, `analysisSource`, `llmScore`, `heuristicScore`, `modelId`, `latencyMs`, `userFeedback`, `createdAt`.
- `practice_sessions` *(mở rộng)*: `_id`, `userId`, `scenarioId`, `topicId`, `actualLabel`, `status`, `messages`, `turnsCount`, `userGuess`, `isCorrect`, `guessedAt`, `createdAt`.

## 9. Quyền riêng tư và bảo mật

- **Chỉ đọc khi được bấm:** Tuyệt đối không quét ngầm tin nhắn. Chỉ phân tích khi người dùng chủ động bấm "Kiểm tra lừa đảo".
- Hiện thông báo xác nhận trước khi gửi dữ liệu hội thoại tới AWS LLM.
- Chỉ gửi tối đa 20–30 tin nhắn gần nhất, không gửi mật khẩu hay token.
- Mật khẩu băm bằng `bcrypt`, xác thực bằng `JWT`, API key và DB URI lưu trong `.env`.
- Kiểm tra loại và dung lượng ảnh tải lên; giới hạn tần suất (rate limit) gọi AI.
- **Chống Prompt Injection (nhiều lớp):** tin nhắn được làm sạch (xóa thẻ giả, ký tự vô hình) và đưa vào dạng JSON trong vùng `<CONVERSATION_DATA>`; LLM không có quyền hành động; output được kiểm tra schema và trích dẫn; điểm cuối được hợp nhất với Heuristic và Blacklist nên LLM bị thao túng cũng không thể hạ cảnh báo của các tín hiệu chắc chắn; bộ test có các ca injection chạy tự động.
- AI Service không ghi log nội dung tin nhắn.

## 9.1. Đánh giá chất lượng AI (Evaluation)

- **Tập test** (`ai-service/data/test.jsonl`): hội thoại viết theo các vụ lừa đảo thật được báo chí cảnh báo, SMS thật từ dataset công khai (CC BY 4.0), mẫu "người tốt trông giống lừa đảo", ca lệch QR/hội thoại và các ca prompt injection. Nguồn và license: `ai-service/data/SOURCES.md`.
- **Thí nghiệm:** (A) Nova Lite không sổ tay, (B) có sổ tay tri thức lừa đảo Việt Nam, (C) có sổ tay + prompt caching; so sánh thêm Nova Micro. Mỗi run chấm theo 3 chế độ: chỉ heuristic, chỉ LLM, hybrid.
- **Chỉ số:** Precision, Recall, F1, FPR ở ngưỡng 70; phân bố 3 vùng điểm; tỷ lệ chống injection (tính riêng); độ trễ p50/p95; số token. Benchmark riêng tầng URL trên PhishVN.
- Kết quả: `ai-service/data/benchmark_result.md`, `ai-service/data/url_benchmark_result.md`.
- **Giới hạn đã biết:** tin SMS OTP / thông báo tự động thật (không có ngữ cảnh chat) vẫn hay bị chấm >= 70. Trong app chat 1-1, một người nhắn cho bạn mã OTP thường là bước mở đầu để xin lại mã, nên hệ thống chấp nhận nghiêng về cảnh báo; người dùng vẫn thấy lý do và lời khuyên cụ thể.

## 9.2. Khi có lỗi (Failure modes)

| Tình huống | Hệ thống xử lý |
|---|---|
| AI trả JSON sai | Sửa JSON, thử lại 1 lần; vẫn sai thì backend dùng điểm heuristic và gắn nhãn "Đánh giá nhanh" |
| AI chậm / Bedrock lỗi / hết hạn mức | Thử model dự phòng (nếu còn thời gian), quá 6s thì dừng; backend dùng heuristic |
| AI bị thao túng bởi nội dung tin nhắn | Tin nhắn được làm sạch và đưa vào dạng JSON; trích dẫn bịa bị loại; tín hiệu chắc chắn (Blacklist đã xác nhận, link `.apk`) vẫn giữ mức cảnh báo |
| Heuristic bắt nhầm từ khóa | Khi AI trả lời được, heuristic chỉ đẩy tới vùng nghi ngờ 30–69, không tự kết luận nguy cơ cao |
| Google Safe Browsing lỗi / hết quota | Bỏ qua, vẫn dùng heuristic link nội bộ và Blacklist |
| Không đọc được QR | Phân tích dựa trên nội dung hội thoại và link |

## 10. Tài liệu dự án & Tổ chức nhóm (3 người - 4 ngày)

Dự án được tổ chức theo hướng **AI-Driven Development** với các tài liệu đi kèm:
- Thư mục [`docs/`](docs/architecture-spec.md): Bộ tài liệu đặc tả phân tách theo từng module (`architecture-spec.md`, `auth-spec.md`, `chat-spec.md`, `ai-scam-detection-spec.md`, `safety-admin-spec.md`, `practice-mode-spec.md`) để AI coding agent đọc đúng ngữ cảnh khi phát triển.
- [`use_case.md`](use_case.md): Toàn bộ bảng Use Case và đặc tả chi tiết luồng nghiệp vụ.
- [`task.md`](task.md): Bảng phân chia công việc chi tiết theo 4 ngày cho 3 thành viên (1 AI/LLM + 2 Web/Backend).

## 11. Tính năng mở rộng: Luyện tập nhận biết lừa đảo (đã làm)

Chừa sẵn interface `ChatPartner` và bảng `practice_sessions` trong thiết kế để bổ sung chế độ **Luyện tập nhận biết lừa đảo**:
- Mỗi lần bắt đầu, hệ thống chọn ngẫu nhiên một kịch bản (giả danh công an, đầu tư, việc làm online, bình thường...) và người dùng chat thử với chatbot mô phỏng mà không biết trước đáp án.
- Giao diện có nút **"Gửi nhận định"** mở hộp thoại hai lựa chọn **"Khả năng lừa đảo"** / **"Khả năng không lừa đảo"** để người dùng đoán và xem giải thích chi tiết sau khi kết thúc.
