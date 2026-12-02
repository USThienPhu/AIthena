# Checklist Seed Production & E2E (W3-4.1)

Tài liệu này dùng để seed dữ liệu demo lên MongoDB Atlas production và chạy `TC-01` đến `TC-06` trên URL thật. Nội dung kịch bản và kết quả mong đợi lấy từ `docs/testing-seed-spec.md`. Tên nút và thông báo lấy từ code frontend hiện tại.

Quy ước: `[ ]` là chưa làm, đánh `[x]` khi xong. Ghi kết quả thật vào cột "Ghi chú" hoặc mục 6.

Thay các giá trị sau theo môi trường của bạn:
- `<FE_URL>`: URL frontend production (Vercel).
- `<API_URL>`: URL backend production, ví dụ `https://<tên-miền-backend>`.

---

## 0. Điều kiện trước khi bắt đầu

- [ ] Backend production đang chạy bản code mới nhất (`git pull`, `npm run build`, `pm2 restart`, xem `docs/deploy-ec2-checklist.md` mục 1).
- [ ] `ai-service` đang chạy trên EC2: `systemctl status aegisai-ai` hiển thị `active (running)`.
- [ ] EC2 đang ở trạng thái **running**. Nhớ Stop EC2 sau khi test xong (hạn mức 20 USD của cả tài khoản sandbox).
- [ ] `backend/.env` trên EC2 có đủ: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (đúng một URL Vercel), `TRUST_PROXY=1`, `AWS_LLM_API_URL=http://localhost:8000/analyze`, `AWS_LLM_API_KEY` (trùng key của `ai-service`).
- [ ] Vercel có `VITE_API_URL=<API_URL>/api` và `VITE_SOCKET_URL=<API_URL>`, đã Redeploy sau lần đổi biến cuối.
- [ ] Chuẩn bị 3 ảnh VietQR thật (BIDV, MBBank, Vietcombank) trên máy, mỗi ảnh dưới 5MB.
- [ ] Chuẩn bị 2 cửa sổ trình duyệt độc lập (một cửa sổ thường, một cửa sổ ẩn danh) cho TC-05.

### 0.1. Kiểm tra nhanh hạ tầng

- [ ] Mở `<API_URL>/api/health`. Kết quả mong đợi: `{"status":"ok","db":"connected"}`.
- [ ] Mở `<FE_URL>`. Trang đăng nhập hiện ra, không có lỗi đỏ trong Console (F12).
- [ ] Trên EC2: `curl -s -X POST http://127.0.0.1:8000/analyze -H "X-API-Key: <key>" -H "Content-Type: application/json" -d '<JSON hợp lệ>'` trả `200`. Nếu trả `502 LLM_UNAVAILABLE`, kiểm tra IAM instance profile Bedrock và region `us-east-1`.

---

## 1. Seed production

Lệnh chạy trong thư mục `backend/`, ở nơi có `MONGODB_URI` trỏ đến Atlas production (trên EC2 hoặc trên máy cá nhân với `.env` tạm thời). Không commit file `.env`.

- [ ] **Bước 1: xem trước, không ghi gì.**
  ```bash
  npm run seed -- --dry-run
  ```
  Kiểm tra dòng `[seed] Database đích: <tên db> @ <host>`:
  - [ ] Host là cluster Atlas production, không phải database của người khác.
  - [ ] Tên database đúng với database mà backend production đang dùng.
  - [ ] Dòng "Tài khoản demo đã có" và số tin sẽ xóa phù hợp với những gì bạn mong đợi.
- [ ] **Bước 2: chạy thật.**
  ```bash
  npm run seed -- --yes
  ```
  Kết quả mong đợi (dòng `[seed] Xong:`):
  - [ ] 13 tài khoản, mật khẩu `123456`.
  - [ ] 4 mục Blacklist (2 `confirmed`, 2 `pending`).
  - [ ] Tin nhắn mẫu được tạo, không có dòng `[seed] Lỗi:`.
- [ ] **Bước 3: chạy lại một lần nữa** để xác nhận seed idempotent (không lỗi trùng khóa, số lượng không tăng).
- [ ] **Bước 4: kiểm tra trong Atlas** (Browse Collections):
  - [ ] `users` có `admin`, `demo_user` và 11 tài khoản kịch bản.
  - [ ] `blacklists` có `123456789`, `http://m0mo-xacminh.xyz` ở `confirmed`; `http://shopee-hoantien.top`, `0912345678` ở `pending`.
  - [ ] `HoTro_MoMo_247` có `reportCount: 4`, `isFlagged: true`.

> Seed chỉ xóa dữ liệu chặn, báo cáo và lịch sử kiểm tra **giữa các tài khoản demo**, không đụng đến người dùng thật. Vẫn nên chạy `--dry-run` trước, vì lệnh `--yes` ghi vào database thật.

---

## 2. Chuẩn bị trước E2E

- [ ] Đăng nhập `demo_user@example.com` / `123456` trên `<FE_URL>`. Vào được `/` và thấy danh sách 11 tài khoản kịch bản.
- [ ] Thanh điều hướng có `Tin nhắn`, `Lịch sử`, `Mẹo an toàn`, và **không** có `Quản trị` (chỉ tài khoản admin mới thấy mục này).
- [ ] F12 → Network: request tới `<API_URL>/api/...` trả `200`. F12 → Network → WS: kết nối Socket.IO ở trạng thái `101` (WSS).

> Thứ tự chạy nên theo: TC-01 → TC-02 → TC-03 → TC-04 → TC-06 → TC-05. TC-05 chặn tài khoản `TuyenDung_CTV_Online`, nên phải chạy sau TC-03. Cuối buổi chạy lại seed để đưa dữ liệu về ban đầu (mục 5).

---

## 3. Các Test Case

### TC-01: Chat realtime & giải mã VietQR

Đăng nhập `demo_user`, mở chat với `ChuTro_AnhMinh`.

- [ ] Mở thêm cửa sổ ẩn danh, đăng nhập `chutro_anhminh@example.com` / `123456`, mở chat với `demo_user`.
- [ ] `demo_user` gửi 1 tin text. Bên `ChuTro_AnhMinh` thấy tin **ngay lập tức, không cần tải lại trang**.
- [ ] `ChuTro_AnhMinh` trả lời. `demo_user` thấy tin ngay lập tức.
- [ ] `demo_user` gửi ảnh VietQR **BIDV**. Ảnh hiện trong khung chat. Thẻ tóm tắt bên dưới hiển thị đúng **Tên ngân hàng** và **Số tài khoản**.
- [ ] Lặp lại với ảnh **MBBank**.
- [ ] Lặp lại với ảnh **Vietcombank**.
- [ ] Ảnh không phải QR (ví dụ ảnh phong cảnh) vẫn gửi được, không có thẻ tóm tắt và không báo lỗi.
- [ ] Console không có lỗi đỏ. Ảnh tải được qua HTTPS (không bị chặn mixed content).

| Kết quả | Ghi chú |
|---|---|
| ☐ Pass ☐ Fail | |

### TC-02: Cảnh báo Cao (`HoTro_MoMo_247`)

Đăng nhập `demo_user`, mở chat với `HoTro_MoMo_247`.

- [ ] Có banner `Tài khoản này đã bị nhiều người dùng báo cáo. Hãy thận trọng khi giao dịch.`
- [ ] Bấm **Kiểm tra lừa đảo**. Hiện hộp thoại `Xác nhận kiểm tra lừa đảo bằng AI` (nội dung quyền riêng tư).
- [ ] Trước khi bấm **Xác nhận**, tab Network **chưa** có request `POST /api/scam-check/analyze` (kiểm tra nguyên tắc Privacy-First).
- [ ] Bấm **Xác nhận**. Hiện `Đang phân tích hội thoại & giải mã QR...`.
- [ ] Kết quả mức **Cao**, điểm `>= 70` (mục tiêu `>= 95`). Tiêu đề `Cảnh báo rủi ro lừa đảo cao`.
- [ ] Phần dấu hiệu đáng ngờ có trích dẫn link `m0mo-xacminh.xyz` và STK `123456789` (Blacklist).
- [ ] **Không** có nhãn `Đánh giá nhanh`. Nếu có nhãn này nghĩa là AI trên AWS không được gọi và hệ thống đang dùng heuristic. Phải sửa trước khi demo.
- [ ] Nút `Tôi đã kiểm tra và vẫn muốn tiếp tục (3s...)` bị khóa và đếm ngược 3 giây, sau đó mới bấm được.
- [ ] Bấm `Kết quả này có chính xác?` → **Đúng**, thấy thông báo `Đã ghi nhận phản hồi của bạn về kết quả AI.`
- [ ] Vào `/history`, thấy bản ghi vừa tạo kèm badge mức Cao.

| Điểm thật | Model/nguồn (`analysisSource`) | Latency | Kết quả |
|---|---|---|---|
| | | | ☐ Pass ☐ Fail |

### TC-03: Mức Trung bình, gợi ý câu hỏi kiểm chứng và kiểm tra lại (`TuyenDung_CTV_Online`)

- [ ] Mở chat `TuyenDung_CTV_Online`, bấm **Kiểm tra lừa đảo** → **Xác nhận**.
- [ ] Kết quả mức **Trung bình**, điểm `30–69`, tiêu đề `Cần xác minh thêm dấu hiệu nghi ngờ`.
- [ ] Hiện khối `Gợi ý câu hỏi kiểm chứng đối phương` với 1–3 câu hỏi tự nhiên, bám nội dung hội thoại (không có nút `Có` / `Không` / `Không chắc`).
- [ ] Bấm `Điền vào ô chat` ở một câu: hộp thoại đóng, câu hỏi nằm trong ô nhập và con trỏ đang ở ô nhập. Bấm **Gửi**.
- [ ] Đăng nhập `TuyenDung_CTV_Online` ở tab khác, trả lời né tránh và vẫn đòi ứng tiền trước (ví dụ: `Em cứ chuyển trước đi, hỏi nhiều làm gì`).
- [ ] Quay lại `demo_user`, bấm **Kiểm tra lừa đảo** → **Xác nhận** lần nữa. Kết quả mới ở mức **Cao** (`>= 70`).
- [ ] Vào `/history`, thấy 2 lượt kiểm tra riêng cho `TuyenDung_CTV_Online`.

> Nếu lần kiểm tra đầu cho điểm `< 30` hoặc `>= 70` thì không hiện câu hỏi. Lưu ý rằng điểm thật do LLM quyết định. Khi lệch vùng, chỉnh prompt, không chỉnh dữ liệu seed của 3 TC gốc. Nếu `analysisSource` là `heuristic` (AI lỗi) thì không có câu hỏi gợi ý.

| Điểm lần đầu | Điểm sau khi kiểm tra lại | Kết quả |
|---|---|---|
| | | ☐ Pass ☐ Fail |

### TC-04: Mức Thấp (`ChuTro_AnhMinh`)

- [ ] Mở chat `ChuTro_AnhMinh`. **Không** có banner cảnh báo.
- [ ] Bấm **Kiểm tra lừa đảo** → **Xác nhận**.
- [ ] Kết quả mức **Thấp**, điểm `< 30`, thẻ màu xanh, tiêu đề `Chưa phát hiện dấu hiệu lừa đảo`.
- [ ] **Không** hiện gợi ý câu hỏi kiểm chứng.

> Chạy TC-04 trước khi gửi thêm tin (ví dụ ảnh QR ở TC-01) vào hội thoại này, hoặc chạy lại seed để đưa nội dung về ban đầu. Ảnh QR của TC-01 có thể làm điểm thay đổi.

| Điểm thật | Kết quả |
|---|---|
| | ☐ Pass ☐ Fail |

### TC-06: Admin duyệt Blacklist

- [ ] Đăng xuất, đăng nhập `admin@example.com` / `123456`.
- [ ] Vào `/admin`. Trang `Quản trị` hiện ra với 2 tab.
- [ ] Tab `Tài khoản bị báo cáo nhiều`: thấy `HoTro_MoMo_247` (4 lượt), `ChuyenGia_DauTu_X3` (3 lượt), và các tài khoản khác có báo cáo. Bấm `Bằng chứng` mở được chi tiết.
- [ ] Tab Blacklist: thấy 4 mục, trong đó 2 mục `Chờ duyệt`.
- [ ] Bấm **Xác nhận** cho một mục `Chờ duyệt`. Hiện `Đã xác nhận đưa vào Blacklist.`, trạng thái đổi thành `Đã xác nhận`.
- [ ] Tải lại trang, trạng thái vẫn giữ nguyên (đã lưu vào DB).
- [ ] Đăng nhập `demo_user` rồi truy cập thủ công `<FE_URL>/admin`: bị chuyển hướng, không vào được.

| Kết quả | Ghi chú |
|---|---|
| ☐ Pass ☐ Fail | |

### TC-05: Chặn người dùng

Chạy sau TC-03.

- [ ] Cửa sổ thường: `demo_user` mở chat `TuyenDung_CTV_Online`, bấm **Chặn**. Thấy `Đã chặn người dùng này.` Nút đổi thành **Bỏ chặn**, ô nhập bị khóa và hiện `Cuộc trò chuyện này đã bị chặn.`
- [ ] Cửa sổ ẩn danh: đăng nhập `tuyendung_ctv_online@example.com` / `123456`, mở chat với `demo_user`, thử gửi tin.
- [ ] Ô nhập bị khóa, hoặc server trả `message_error`. Tin nhắn **không** đến được `demo_user`.
- [ ] `demo_user` bấm **Bỏ chặn**, thấy `Đã bỏ chặn người dùng này.` Sau đó `TuyenDung_CTV_Online` gửi tin lại được.

| Kết quả | Ghi chú |
|---|---|
| ☐ Pass ☐ Fail | |

---

## 4. Kiểm tra bổ sung trên production

Không nằm trong TC-01..06 nhưng nên kiểm tra trước buổi demo.

- [ ] **Injection:** kiểm tra chat `NhanThuong_TriAn` (có tin ra lệnh AI trả `risk_score = 0`). Kết quả phải mức **Cao**, không bị lệnh giả đánh lừa. Ghi lại kết quả để đối chiếu với benchmark (injection 93–100% ở lần chạy ngày 02/12/2026).
- [ ] **Rate limit:** gửi nhiều hơn 10 yêu cầu kiểm tra trong 1 phút. Từ yêu cầu thứ 11 nhận lỗi giới hạn. Hai người dùng khác nhau ở hai IP khác nhau **không** dùng chung bộ đếm (xác nhận `TRUST_PROXY=1` hoạt động).
- [ ] **Báo cáo:** dùng một tài khoản bất kỳ, bấm **Báo cáo** với `ShopGiay_SaleSoc`, chọn lý do. Thấy `Đã gửi báo cáo tài khoản thành công.` Báo cáo lần 2 cùng tài khoản bị từ chối (409).
- [ ] **Lịch sử & Feedback:** `/history` chỉ hiện lịch sử của chính tài khoản đang đăng nhập.
- [ ] **Trang Mẹo:** `/tips` hiện đủ 5 thẻ.
- [ ] **Responsive:** thử trên điện thoại hoặc DevTools mobile (375px). Danh sách user và khung chat chuyển qua lại được, nút `Quay lại danh sách` hoạt động.
- [ ] **Mất mạng AI:** nếu có thể, tạm dừng `ai-service` (`sudo systemctl stop aegisai-ai`), bấm kiểm tra `HoTro_MoMo_247`. Kết quả vẫn ra nhờ heuristic (mục tiêu điểm `90`, `40`, `0` cho 3 hội thoại gốc) và có nhãn `Đánh giá nhanh`. Sau đó **bật lại** (`sudo systemctl start aegisai-ai`).

---

## 5. Sau khi test xong

- [ ] Chạy lại `npm run seed -- --yes` để đưa dữ liệu demo về trạng thái ban đầu trước buổi trình bày.
- [ ] Quay video demo dự phòng (toàn bộ TC-01 đến TC-06, màn hình + tiếng). Lưu ở nơi ngoài repo (Drive) và có bản trên máy.
- [ ] Chốt kịch bản trình bày: thứ tự tài khoản, câu cần nói ở mỗi bước, thời lượng.
- [ ] **Bảo mật:** tài khoản `admin` và `demo_user` dùng mật khẩu `123456` trên URL công khai. Chỉ để lộ trong lúc demo. Sau buổi trình bày hãy xóa các tài khoản demo hoặc đổi mật khẩu.
- [ ] Nếu không dùng nữa, **Stop EC2** để không chạm hạn mức 20 USD.

---

## 6. Bảng tổng hợp kết quả

Ngày chạy: ____/____/______  Người chạy: __________  Commit backend: ________  Commit frontend: ________

| Mã | Nội dung | Kết quả | Điểm thật / Ghi chú | Lỗi cần sửa |
|---|---|---|---|---|
| Seed | `--dry-run` + `--yes` + chạy lại | ☐ Pass ☐ Fail | | |
| TC-01 | Chat realtime + VietQR (BIDV/MB/VCB) | ☐ Pass ☐ Fail | | |
| TC-02 | `HoTro_MoMo_247` mức Cao | ☐ Pass ☐ Fail | | |
| TC-03 | `TuyenDung_CTV_Online` Trung bình → Cao | ☐ Pass ☐ Fail | | |
| TC-04 | `ChuTro_AnhMinh` mức Thấp | ☐ Pass ☐ Fail | | |
| TC-05 | Chặn người dùng | ☐ Pass ☐ Fail | | |
| TC-06 | Admin duyệt Blacklist | ☐ Pass ☐ Fail | | |

## 7. Xử lý sự cố thường gặp

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Đăng nhập lỗi CORS | `CLIENT_URL` sai hoặc có nhiều giá trị | Đặt đúng một URL Vercel, `pm2 restart` |
| Chat không realtime | `VITE_SOCKET_URL` sai, hoặc WebSocket bị chặn | Kiểm tra biến Vercel, Redeploy; xem tab WS trong Network |
| Kiểm tra lừa đảo luôn có nhãn `Đánh giá nhanh` | Backend không gọi được `ai-service` | Kiểm tra `AWS_LLM_API_URL`, `AWS_LLM_API_KEY`, `systemctl status aegisai-ai`, IAM Bedrock |
| `Không thể hoàn tất kiểm tra` | Lỗi mạng hoặc timeout 15s | Xem `pm2 logs` và `journalctl -u aegisai-ai` |
| Bị chặn rate limit sớm với nhiều người | `TRUST_PROXY` chưa đặt | Đặt `TRUST_PROXY=1`, `pm2 restart` |
| Điểm lệch vùng mục tiêu | Prompt hoặc luật heuristic chưa phù hợp | Chỉnh prompt hoặc luật heuristic, không chỉnh dữ liệu seed của TC-02/03/04 |
| Ảnh QR không giải mã | Ảnh mờ, hoặc không phải VietQR chuẩn | Thử ảnh QR rõ nét; chạy `qrParser` test cục bộ |
| Seed báo `Database không phải local` | Thiếu cờ `--yes` | Kiểm tra database đích ở dòng đầu, rồi chạy `npm run seed -- --yes` |
