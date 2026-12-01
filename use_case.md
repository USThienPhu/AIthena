# Danh sách Use Case — AegisAI

Tài liệu mô tả toàn bộ các Use Case của hệ thống **AegisAI** phục vụ thiết kế và kiểm thử.

## 1. Các tác nhân (Actors)
- **Người dùng (User):** Người sử dụng ứng dụng chat và công cụ AI kiểm tra lừa đảo.
- **Đối phương (Peer):** Người dùng khác đang nhắn tin 1-1 với User.
- **Quản trị viên (Admin):** Người theo dõi các tài khoản/tài nguyên bị báo cáo nhiều lần và quản lý danh sách đen.
- **Hệ thống AI (AI Scam Detection Engine trên AWS):** Dịch vụ FastAPI trên AWS gọi mô hình nền qua Amazon Bedrock, tiếp nhận dữ liệu đã tiền xử lý và trả về đánh giá rủi ro.

---

## 2. Sơ đồ tổng quan Use Case

```mermaid
flowchart LR
    User(["Người dùng (User)"])
    Admin(["Quản trị viên (Admin)"])
    AI(["AI Scam Detection Engine (AWS Bedrock)"])

    subgraph AegisAI["Hệ thống AegisAI"]
        UC01["UC-01: Đăng ký / Đăng nhập"]
        UC02["UC-02: Chat 1-1 & Gửi ảnh QR"]
        UC03["UC-03: Kiểm tra lừa đảo (On-demand)"]
        UC04["UC-04: Hỏi kiểm chứng đối phương theo gợi ý AI (30-69đ)"]
        UC05["UC-05: Báo cáo tài khoản & bằng chứng"]
        UC06["UC-06: Chặn / Bỏ chặn người dùng"]
        UC07["UC-07: Xem cảnh báo tự động"]
        UC08["UC-08: Xem lịch sử & Phản hồi AI"]
        UC09["UC-09: Xem mẹo phòng chống lừa đảo"]
        UC10["UC-10: Quản lý tài khoản bị báo cáo & Blacklist"]
        UC11["UC-11: Luyện tập với Bot mô phỏng (Mở rộng)"]
    end

    User --> UC01
    User --> UC02
    User --> UC03
    User --> UC04
    User --> UC05
    User --> UC06
    User --> UC07
    User --> UC08
    User --> UC09
    User --> UC11

    UC03 -.-> AI
    Admin --> UC10
```

---

## 3. Bảng tổng hợp Use Case

| Mã UC | Tên Use Case | Tác nhân chính | Độ ưu tiên | Mô tả ngắn |
|---|---|---|---|---|
| **UC-01** | Đăng ký & Đăng nhập | User, Admin | P0 (Bắt buộc) | Tạo tài khoản mới hoặc đăng nhập nhận JWT token để vào hệ thống chat. |
| **UC-02** | Chat 1-1 & Gửi ảnh QR | User, Peer | P0 (Bắt buộc) | Gửi/nhận tin nhắn văn bản và ảnh theo thời gian thực qua Socket.IO; tự động giải mã VietQR khi gửi ảnh. |
| **UC-03** | Kiểm tra lừa đảo (On-demand) | User, AWS LLM | P0 (Bắt buộc) | Người dùng bấm nút kiểm tra, xác nhận quyền riêng tư; hệ thống tiền xử lý Link/QR/Blacklist, gọi AI trên AWS Bedrock và hợp nhất với điểm Heuristic. |
| **UC-04** | Hỏi kiểm chứng đối phương theo gợi ý AI | User | P0 (Bắt buộc) | Khi điểm rủi ro từ 30–69, AI gợi ý 1–3 câu hỏi theo ngữ cảnh để người dùng nhắn cho đối phương; sau khi đối phương trả lời, người dùng kiểm tra lại để AI phân tích lại toàn bộ hội thoại. |
| **UC-05** | Báo cáo tài khoản | User | P0 (Bắt buộc) | Gửi báo cáo kèm lý do và tin nhắn bằng chứng; hệ thống tự động cộng số lần báo cáo và cập nhật Blacklist. |
| **UC-06** | Chặn / Bỏ chặn người dùng | User | P0 (Bắt buộc) | Ngăn chặn đối phương gửi tin nhắn mới tới mình qua Socket.IO. |
| **UC-07** | Cảnh báo tự động | User | P1 (Quan trọng) | Hiển thị nhãn cảnh báo khi đối phương có nhiều báo cáo hoặc tin nhắn chứa Link/QR nằm trong Blacklist. |
| **UC-08** | Lịch sử kiểm tra & Phản hồi AI | User | P1 (Quan trọng) | Xem lại các kết quả kiểm tra cũ và đánh dấu AI nhận diện Đúng / Sai. |
| **UC-09** | Xem mẹo phòng chống lừa đảo | User | P1 (Quan trọng) | Đọc trang hướng dẫn nhận biết các chiêu trò lừa đảo phổ biến tại Việt Nam. |
| **UC-10** | Quản trị báo cáo & Blacklist | Admin | P1 (Quan trọng) | Xem danh sách tài khoản, số tài khoản ngân hàng, link bị báo cáo nhiều lần; xác nhận hoặc gỡ khỏi Blacklist. |
| **UC-11** | Luyện tập mô phỏng lừa đảo | User | P2 (Mở rộng) | Chat thử với Bot đóng vai kẻ lừa đảo theo kịch bản để rèn luyện kỹ năng nhận biết. |

---

## 4. Đặc tả chi tiết các Use Case trọng tâm

### UC-02: Chat 1-1 & Gửi ảnh (Giải mã VietQR)
- **Tiền điều kiện:** Người dùng đã đăng nhập và không nằm trong danh sách chặn nhau (`blocks`).
- **Luồng chính:**
  1. Người dùng chọn một người trong danh sách để mở khung chat 1-1.
  2. Nhập văn bản hoặc chọn file ảnh (VD: ảnh mã QR chuyển khoản BIDV, MBBank, Vietcombank, MoMo...) để gửi.
  3. Nếu gửi ảnh, Backend nhận file, dùng `jimp` + `jsqr` trích xuất chuỗi QR và chạy bộ parser EMVCo/VietQR để lấy `bankName`, `accountNumber`, `amount`, `purpose`.
  4. Backend lưu tin nhắn vào MongoDB (`messages`) và phát sự kiện `receive_message` qua Socket.IO cho cả 2 bên.
- **Luồng ngoại lệ:** Nếu một trong hai người đã chặn người kia, hệ thống từ chối gửi tin và báo lỗi trên giao diện.

### UC-03: Kiểm tra lừa đảo (On-demand)
- **Tiền điều kiện:** Cuộc hội thoại có ít nhất 1 tin nhắn.
- **Luồng chính:**
  1. Người dùng bấm nút **"Kiểm tra lừa đảo"** trên thanh tiêu đề cuộc trò chuyện.
  2. Hệ thống hiển thị thông báo: *"Nội dung 20-30 tin nhắn gần nhất sẽ được gửi tới hệ thống AI để phân tích tham khảo. Bạn có đồng ý?"*.
  3. Người dùng bấm **Xác nhận**.
  4. Backend lấy tối đa 30 tin nhắn gần nhất, chạy bộ phân tích Link (Heuristic + Safe Browsing fallback), đọc dữ liệu `qrData` đã trích xuất, đối chiếu `blacklist` và `reportCount`.
  5. Backend đóng gói thành Text Payload (bọc tin nhắn chống Prompt Injection) và gọi `POST <AWS_LLM_URL>/analyze`.
  6. Backend nhận JSON từ AWS LLM, lưu vào `scam_checks` và trả về Frontend:
     - **Điểm < 30:** Hiển thị thẻ xanh "Chưa phát hiện dấu hiệu lừa đảo".
     - **Điểm 30 – 69:** Chuyển sang **UC-04** (hiện 1–3 câu hỏi kiểm chứng do AI gợi ý).
     - **Điểm >= 70 (hoặc trúng Blacklist):** Hiển thị cảnh báo đỏ, trích dẫn câu nghi ngờ, lời khuyên, kèm nút **"Chặn & Báo cáo ngay"** và nút **"Tôi đã kiểm tra và vẫn muốn tiếp tục"** (có đếm ngược ngắn).
- **Luồng ngoại lệ:** Nếu AWS LLM timeout hoặc lỗi kết nối, hệ thống trả về kết quả đánh giá sơ bộ dựa trên Heuristic Link/Blacklist và thông báo AI tạm thời gián đoạn.

### UC-04: Hỏi kiểm chứng đối phương theo gợi ý của AI (Vùng 30 – 69 điểm)
- **Tiền điều kiện:** Kết quả từ UC-03 có `riskLevel === 'medium'` (điểm `30..69`) và AI trả về ít nhất 1 câu trong `suggestedQuestions`.
- **Luồng chính:**
  1. Hệ thống hiển thị khối **"Gợi ý câu hỏi kiểm chứng đối phương"** gồm 1–3 câu hỏi tự nhiên do AI sinh theo ngữ cảnh hội thoại (VD: *"Sao phí làm thẻ không chuyển vào tài khoản công ty mà lại vào tài khoản cá nhân vậy em?"*).
  2. Người dùng bấm **"Điền vào ô chat"** trên một câu: hộp thoại kết quả đóng, câu hỏi được điền vào ô nhập tin nhắn và ô nhập được focus. (Hoặc bấm nút **Sao chép**.)
  3. Người dùng sửa nhẹ nếu cần rồi tự gửi tin cho đối phương. Hệ thống không tự gửi.
  4. Đối phương trả lời trong cuộc trò chuyện.
  5. Người dùng bấm **"Kiểm tra lừa đảo"** lại và xác nhận quyền riêng tư (quay lại UC-03). Backend đọc lại các tin nhắn mới nhất (gồm ngữ cảnh cũ, câu hỏi kiểm chứng và câu trả lời) và gửi cho LLM phân tích lại từ đầu, tạo một lượt kiểm tra mới.
- **Luồng ngoại lệ:** AI lỗi hoặc không trả về câu hỏi → không hiện khối gợi ý; người dùng vẫn xem dấu hiệu và lời khuyên, có thể tự xác minh qua kênh chính thức. Cuộc trò chuyện bị chặn → chỉ còn nút Sao chép.

### UC-05: Báo cáo tài khoản & Cập nhật Blacklist
- **Luồng chính:**
  1. Người dùng bấm **Báo cáo**, chọn lý do (`giả danh`, `việc làm online`, `đầu tư`, `phishing`, `khác`), nhập mô tả và chọn các tin nhắn làm bằng chứng.
  2. Backend lưu vào `reports`, tăng `reportCount` của `reportedUserId`. Nếu `reportCount >= 3`, tự động bật `isFlagged = true`.
  3. Nếu tin nhắn bằng chứng chứa Link hoặc Số tài khoản QR, hệ thống tự động thêm/tăng `reportCount` cho đối tượng đó trong `blacklist`.

### UC-11: Luyện tập mô phỏng lừa đảo
- **Tiền điều kiện:** Người dùng (`role: 'user'`) đã đăng nhập.
- **Luồng chính:**
  1. Người dùng vào trang **Luyện tập**, đọc thông báo "Trước khi bắt đầu", chọn một bối cảnh (hoặc Ngẫu nhiên) và bấm **"Đồng ý và bắt đầu"**.
  2. Hệ thống chọn ngẫu nhiên một kịch bản lừa đảo hoặc bình thường trong bối cảnh, giấu đáp án, hiển thị nhãn **"CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập"** và tin mở đầu của nhân vật.
  3. Người dùng nhắn tin (tối đa 10 lượt). Mỗi lượt, nhân vật do AI đóng vai trả lời.
  4. Người dùng bấm **"Gửi nhận định"** và chọn **"Khả năng lừa đảo"** hoặc **"Khả năng không lừa đảo"**.
  5. Hệ thống lưu `practice_sessions`, công bố đáp án và chỉ ra dấu hiệu ở từng tin của nhân vật.
  6. Người dùng luyện tập lượt mới hoặc xem trang Mẹo an toàn.
- **Luồng ngoại lệ:** AI lỗi hoặc quá thời gian thì nhân vật dùng câu soạn sẵn của kịch bản. Hết 10 lượt thì chỉ còn gửi nhận định. Gửi nhận định lần hai bị từ chối. Dữ liệu luyện tập không ghi vào `messages`, `scam_checks`, `reports`, `blacklist`.

### UC-10: Quản trị báo cáo & Blacklist (Admin)
- **Tiền điều kiện:** Tài khoản đăng nhập có `role === 'admin'`.
- **Luồng chính:**
  1. Admin truy cập trang `/admin`.
  2. Hệ thống hiển thị 2 bảng: **Tài khoản bị báo cáo nhiều lần** (sắp xếp theo `reportCount` giảm dần) và **Danh sách Blacklist** (Link / Số tài khoản ngân hàng).
  3. Admin có thể bấm xem chi tiết bằng chứng từ `reports`, bấm **"Xác nhận Blacklist"** (`status: 'confirmed'`) hoặc **"Gỡ cảnh báo"** nếu báo cáo sai.
