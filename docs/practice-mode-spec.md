# Practice Mode Specification (`practice-mode-spec.md`) — Mở rộng

> [!NOTE]
> Đây là tính năng **mở rộng (P2)**. Chế độ luyện tập chạy độc lập với chat thật: hội thoại luyện tập lưu trong `practice_sessions`, không ghi vào `messages`, `scam_checks`, `reports` hay `blacklist`. Interface `ChatPartner` (`chat-spec.md` mục 5) được dùng qua `SimulatorBotPartner`.

## 1. Mục tiêu nghiệp vụ
Cho phép người dùng luyện nhận biết lừa đảo trong môi trường mô phỏng an toàn. Người dùng nhắn tin với một nhân vật do AI đóng vai. Nhân vật có thể là kẻ lừa đảo hoặc người bình thường (để tránh đoán máy móc). Sau đó người dùng gửi nhận định và xem đáp án kèm các dấu hiệu đã xuất hiện ở từng tin nhắn của nhân vật.

## 2. Kịch bản
Người dùng **không chọn** bối cảnh hay kịch bản: mỗi lần bắt đầu, server chọn ngẫu nhiên (chọn một nhóm, rồi chọn nhãn `scam` hoặc `safe` với xác suất 50/50, rồi chọn ngẫu nhiên một kịch bản trong nhóm có nhãn đó). Nhờ vậy người dùng không biết trước đáp án. Nhãn được giấu tới khi người dùng gửi nhận định. Nhóm (`topicId`) chỉ dùng nội bộ để mỗi chủ đề đều có cơ hội xuất hiện.

| `topicId` (nội bộ) | Nhóm | Kịch bản |
|---|---|---|
| `authority` | Cơ quan chức năng liên hệ | `authority_police_transfer` (lừa đảo), `authority_ward_residence` (bình thường) |
| `earning` | Cơ hội việc làm và kiếm tiền | `earning_ctv_tasks` (lừa đảo), `earning_invest_vip` (lừa đảo), `earning_real_interview` (bình thường) |
| `delivery` | Giao hàng và tài khoản | `delivery_fake_otp` (lừa đảo), `delivery_real_cod` (bình thường) |
| `acquaintance` | Người quen nhắn tin | `acquaintance_relative_urgent` (lừa đảo), `acquaintance_friend_dinner` (bình thường), `acquaintance_landlord_rent` (bình thường) |

Mỗi kịch bản (`backend/src/config/practiceScenarios.js`) gồm: `id`, `topicId`, `label`, `scamType` (thuộc `SCAM_TYPES`, kịch bản bình thường dùng `Chưa xác định`), `title`, `botName`, `persona` (chỉ dẫn đóng vai gửi cho LLM), `signals` (`id`, `kind` là `red` hoặc `green`, `title`, `explanation`, `hint`), `script` (6 tin soạn sẵn, tin `[0]` là tin mở đầu, mỗi tin có `signalIds`), `summary`, `lessons`.

Quy tắc nội dung: tên tổ chức chung hoặc hư cấu, không dùng tên ngân hàng, ví điện tử hay cơ quan có thật, không có số điện thoại thật. Link và số tài khoản chỉ là cụm giữ chỗ `[đường link giả mạo]`, `[số tài khoản giả lập]`, `[số điện thoại giả lập]`.

## 3. Database Schema (`PracticeSession` - MongoDB)
File: `backend/src/models/PracticeSession.js`, collection `practice_sessions`.
```javascript
{
  userId: { type: ObjectId, ref: 'User', required: true },
  scenarioId: { type: String, required: true },
  topicId: { type: String, required: true },
  actualLabel: { type: String, enum: ['scam', 'safe'], required: true },
  status: { type: String, enum: ['active', 'finished'], default: 'active' },
  messages: [{
    sender: { type: String, enum: ['user', 'bot'], required: true },
    text: { type: String, required: true, maxlength: 1000 },
    signalIds: [String],                                   // chỉ tin của bot có giá trị
    source: { type: String, enum: ['user', 'script', 'llm'], required: true },
    createdAt: { type: Date, default: Date.now }
  }],
  turnsCount: { type: Number, default: 0 },                // số tin của người dùng
  userGuess: { type: String, enum: ['scam', 'safe', null], default: null },
  isCorrect: { type: Boolean, default: null },
  guessedAt: { type: Date, default: null }
}
// timestamps: true; index { userId: 1, createdAt: -1 }
```
So với bản đầu: `userGuess` mặc định `null` (phiên tồn tại trước khi đoán); thêm `topicId`, `status`, `messages`, `isCorrect`, `guessedAt`.

## 4. API (tất cả cần `Authorization: Bearer <token>`)
Lỗi trả `{ "message": "...", "code": "..." }`.

| Method & path | Body | Thành công | Lỗi |
|---|---|---|---|
| `POST /api/practice/sessions` | không cần body (mọi `topicId` client gửi lên đều bị bỏ qua) | `201` phiên mới | `401`, `429 RATE_LIMITED` |
| `POST /api/practice/sessions/:sessionId/messages` | `{ "content": "..." }` | `200` `{ userMessage, botMessage, turnsCount, maxTurns }` | `400` (`INVALID_SESSION_ID`, `EMPTY_MESSAGE`, `CONTENT_TOO_LONG`), `404 PRACTICE_SESSION_NOT_FOUND`, `409` (`PRACTICE_FINISHED`, `PRACTICE_TURN_LIMIT`), `429` |
| `POST /api/practice/sessions/:sessionId/guess` | `{ "guess": "scam" }` hoặc `"safe"` | `200` bản tổng kết | `400` (`INVALID_GUESS`, `INVALID_SESSION_ID`), `404`, `409 PRACTICE_FINISHED` |

Phiên mới:
```json
{
  "id": "6650c0ffee0000000000abcd",
  "botName": "Tuyển dụng Mai Anh",
  "status": "active",
  "turnsCount": 0,
  "maxTurns": 10,
  "messages": [{ "_id": "...", "sender": "bot", "text": "Chào bạn...", "createdAt": "2026-12-01T08:00:00.000Z" }]
}
```
Trước khi gửi nhận định, không response nào chứa `actualLabel`, `scenarioId`, `signalIds`, `source`, `title` hay `scamType` của kịch bản.

Tổng kết (`POST .../guess`): `sessionId`, `userGuess`, `actualLabel`, `isCorrect`, `turnsCount`, `scenario` (`title`, `botName`, `scamType`, `summary`, `lessons`, `keySignals`), `messages` (mỗi tin có `signals` gồm `id`, `kind`, `title`, `explanation`; tin của người dùng có `signals: []`).

Giới hạn: tối đa 10 tin của người dùng mỗi phiên, 500 ký tự mỗi tin, 20 yêu cầu mỗi phút mỗi người dùng cho tạo phiên và gửi tin. Gửi nhận định lần hai trả `409`, kết quả đã lưu không đổi.

## 5. Luồng hoạt động
1. Người dùng vào `/practice`, đọc thông báo "Trước khi bắt đầu" (tin nhắn được gửi tới AI, không nhập OTP, mật khẩu, số tài khoản thật) rồi bấm **"Đồng ý và bắt đầu"**. Hệ thống chọn ngẫu nhiên nhân vật.
2. Giao diện chat hiển thị nhãn **"CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập"** và tin mở đầu của nhân vật.
3. Mỗi lượt người dùng nhắn, `SimulatorBotPartner` lưu tin (đã che dãy từ 6 chữ số liền nhau thành `[số đã ẩn]`) rồi nhờ `simulator.service` tạo câu trả lời.
4. Header có nút **"Gửi nhận định"**. Nút mở hộp thoại với hai lựa chọn **"Khả năng lừa đảo"** và **"Khả năng không lừa đảo"**. Tên nút không dùng chữ "Báo cáo" để không nhầm với báo cáo tài khoản thật (UC-05).
5. Khi gửi nhận định, hệ thống lưu kết quả, công bố đáp án thật và chỉ ra từng dấu hiệu ở mỗi tin nhắn của nhân vật.
6. Người dùng có thể luyện tập lượt mới hoặc xem trang Mẹo an toàn.

## 6. Bot và phương án dự phòng
- Tin mở đầu luôn lấy từ `script[0]`, không gọi LLM.
- Các lượt sau, backend gọi `POST /simulate` của `ai-service` (`aws-llm-service-spec.md` mục 8). LLM trả lời kèm danh sách `signals` đã thể hiện; backend chỉ giữ id thuộc kịch bản.
- Backend gửi kèm mạch kịch bản (`outline` là 6 tin mẫu, `next_step` là bước tiếp theo) để AI bám theo kịch bản nhưng tự diễn đạt theo câu người dùng vừa nói, không chép nguyên văn.
- LLM lỗi, quá thời gian (12 giây), trả sai định dạng hoặc chưa cấu hình URL: bot dùng `script[botTurnIndex]` (giữ `signalIds` gắn sẵn). Người dùng không thấy lỗi, nhưng backend ghi log một dòng `[simulator] dùng câu soạn sẵn: <lý do>` (chưa cấu hình URL, sai key 401, chưa có `/simulate` 404, Bedrock lỗi 502, không kết nối được, lời thoại rỗng). Không log nội dung tin nhắn. Nếu bot luôn trả lời giống nhau theo thứ tự cố định thì xem log này trước.
- Backend và `ai-service` đều thay URL, tên miền và dãy từ 6 chữ số trong lời bot bằng cụm giữ chỗ.

## 7. Quyền riêng tư
- Không có nội dung nào được gửi tới AI trước khi người dùng đồng ý ở bước 1.
- Dữ liệu luyện tập không được ghi vào `messages`, `scam_checks`, `reports`, `blacklist`.
- `ai-service` không ghi log nội dung tin nhắn, persona hay output thô của LLM.
- `User.isSimulatorBot` giữ để tương thích nhưng không dùng; không có tài khoản bot trong `users`.
