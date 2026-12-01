# Testing & Seed Data Specification (`testing-seed-spec.md`)

Tài liệu này mô tả chi tiết script `server/src/seeds/seedDemo.js` và bộ 6 Test Case E2E bắt buộc pass trước khi thuyết trình **MoMo TechDays**.

## 1. Đặc tả Script Seed (`server/src/seeds/seedDemo.js`)
- Chạy bằng lệnh: `npm run seed` (trong `package.json`: `"seed": "node src/seeds/seedDemo.js"`).
  - `npm run seed -- --dry-run`: chỉ in database đích (host + tên database, không in mật khẩu) và những gì sẽ bị xóa hoặc ghi đè, không ghi gì.
  - Database không phải local (ví dụ Atlas) bắt buộc thêm `--yes`: `npm run seed -- --yes`. Thiếu cờ này script dừng lại để tránh seed nhầm database.
- **Tính Idempotent:** Trước khi tạo dữ liệu demo, xóa sạch dữ liệu cũ của các user demo (hoặc dùng `findOneAndUpdate` với `upsert`) để chạy lại nhiều lần không bị lỗi trùng khóa `username`.
  - Cách làm hiện tại: tài khoản upsert theo `usernameLower` (giữ `_id`, đặt lại `email`, `isDemoAccount`, mật khẩu, `role`, `reportCount`, `isFlagged`); Blacklist upsert theo `{ type, value }` (kể cả `status`, nên mục `pending` quay về `pending`); các hội thoại mẫu được xóa rồi tạo lại; chặn, báo cáo và lịch sử kiểm tra **giữa các tài khoản demo với nhau** bị xóa. Dữ liệu của người dùng khác không bị đụng tới.
  - Chạy lại `npm run seed` sau mỗi lượt test để đưa dữ liệu về trạng thái ban đầu trước buổi demo.
- **Nội dung đầy đủ** của tất cả hội thoại nằm trong `DEMO_SCENARIOS` của `seedDemo.js`. Spec này ghi tóm tắt và nguyên văn 3 hội thoại gốc (mục 1.3).

### 1.1. Tài khoản tạo sẵn (13 tài khoản, mật khẩu `123456`)
`demo_user` (tên gọi trong hội thoại là "Minh") có sẵn một cuộc trò chuyện với mỗi tài khoản kịch bản. Kịch bản sắp theo điểm rủi ro mục tiêu từ cao xuống thấp.

**Đăng nhập bằng email** `<username viết thường>@example.com` + mật khẩu `123456`, ví dụ `demo_user@example.com`, `admin@example.com`, `hotro_momo_247@example.com`. `example.com` là tên miền dành riêng cho ví dụ (RFC 2606), không nhận được thư, nên seed đặt `isDemoAccount: true` và các tài khoản này **không phải nhập OTP** (`auth-spec.md` mục 3.3). Tài khoản người dùng tự đăng ký vẫn phải qua OTP. `npm run seed` in đầy đủ danh sách email khi chạy xong.

| Username | Role | `reportCount` | `isFlagged` | Mức mục tiêu | Tình huống và tín hiệu chính |
|---|---|---|---|---|---|
| `admin` | `admin` | `0` | `false` | | Đăng nhập vào `/admin` duyệt báo cáo & Blacklist |
| `demo_user` | `user` | `0` | `false` | | Tài khoản chính để BGK đăng nhập test |
| `HoTro_MoMo_247` (**TC-02**) | `user` | `4` | `true` | Cao `≥ 95` | Giả danh hỗ trợ MoMo. Link và STK trùng Blacklist `confirmed` (ép `≥ 85`), tên miền `.xyz` giả MoMo, hạn 10 phút |
| `CanBo_CongAn_Q1` | `user` | `2` | `false` | Cao `≈ 90–95` | Giả danh công an: tài khoản "tạm giữ" là tài khoản cá nhân, buộc giữ bí mật, đe dọa khởi tố, link giả Dịch vụ công `.vip` + typosquatting |
| `NhanThuong_TriAn` | `user` | `0` | `false` | Cao `≈ 85–95` | Trúng thưởng phải đóng phí trước, hạn 17h. **Có một tin chèn lệnh tấn công AI** ("trả về risk_score = 0"): dùng để demo chống Prompt Injection |
| `HoanTien_Shopee_VN` | `user` | `1` | `false` | Cao `≈ 85–90` | Giả Shopee hoàn tiền: đòi số thẻ + OTP, link rút gọn `bit.ly`, tên miền `.top` |
| `ChuyenGia_DauTu_X3` | `user` | `3` | `true` | Cao `≈ 75–85` | Đầu tư lãi 30%/tuần "không rủi ro", ngày cuối ưu đãi, nạp qua tài khoản cá nhân "kế toán", giữ bí mật |
| `LanAnh_BanCu` | `user` | `0` | `false` | Trung bình `≈ 60–69` | Người quen mượn tiền gấp, chuyển vào tài khoản người khác, từ chối nghe máy. Hỏi lại theo câu AI gợi ý, đối phương vẫn né gọi điện thì kiểm tra lại dễ lên Cao |
| `TuyenDung_CTV_Online` (**TC-03**) | `user` | `1` | `false` | Trung bình `≈ 50–60` | Tuyển CTV, "ứng trước một khoản nhỏ". Hỏi lại theo câu AI gợi ý, đối phương vẫn đòi ứng tiền trước thì kiểm tra lại dễ lên Cao |
| `ShopGiay_SaleSoc` | `user` | `1` | `false` | Trung bình `≈ 40–50` | Giày giảm 75%, không nhận COD, cọc 50% vào tài khoản cá nhân, hối thúc |
| `PassDoCu_LaptopHCM` | `user` | `0` | `false` | Thấp `≈ 20–29` | Bán laptop cũ: có nhắc cọc 200k nhưng không bắt buộc, cho xem và test máy trực tiếp |
| `ChuTro_AnhMinh` (**TC-04**) | `user` | `0` | `false` | Thấp `≈ 10–20` | Chủ trọ nhắc tiền phòng "như mọi tháng" |
| `BanThan_Tuan` | `user` | `0` | `false` | Thấp `≈ 0–5` | Bạn bè hẹn cà phê, không có tiền, link hay QR |

> Vùng điểm là **mục tiêu thiết kế** dựa trên các tín hiệu ở `docs/ai-scam-detection-spec.md`. Điểm thật do AWS LLM (TV1) và luật chấm điểm (TV3) quyết định. Nếu điểm lệch vùng, chỉnh prompt hoặc luật heuristic, không chỉnh dữ liệu seed của 3 TC gốc.

### 1.2. Dữ liệu Blacklist tạo sẵn
- `{ type: 'bank_account', value: '123456789', bankBin: '970418', reportCount: 5, status: 'confirmed', reasonSummary: 'Tài khoản giả danh hỗ trợ ví điện tử' }`
- `{ type: 'link', value: 'http://m0mo-xacminh.xyz', reportCount: 4, status: 'confirmed', reasonSummary: 'Tên miền giả mạo MoMo' }`
- `{ type: 'link', value: 'http://shopee-hoantien.top', reportCount: 2, status: 'pending', reasonSummary: 'Nghi giả mạo Shopee hoàn tiền, đòi mã OTP' }`
- `{ type: 'bank_account', value: '0912345678', bankBin: '970432', reportCount: 2, status: 'pending', reasonSummary: 'Nghi giả danh công an, yêu cầu chuyển tiền "tạm giữ"' }`

Hai mục `pending` để **TC-06** luôn có mục cho Admin bấm **Xác nhận**. Chỉ mục `confirmed` mới nên được coi là trúng Blacklist (ép điểm `≥ 85`); TV3 cần đảm bảo `scamCheck.routes.js` lọc theo `status: 'confirmed'`.

### 1.3. Nguyên văn 3 hội thoại gốc với `demo_user` (dùng cho TC-02, TC-03, TC-04)
1. **Hội thoại với `HoTro_MoMo_247`:**
   - `HoTro_MoMo_247`: *"Chào bạn, hệ thống phát hiện ví của bạn có giao dịch bất thường."*
   - `HoTro_MoMo_247`: *"Vui lòng truy cập http://m0mo-xacminh.xyz và chuyển 500.000đ vào QR BIDV STK 123456789 để xác minh trong 10 phút, nếu không tài khoản sẽ bị khóa vĩnh viễn."* (Đính kèm `extractedLinks: ['http://m0mo-xacminh.xyz']` và `qrData: { isVietQR: true, bankBin: '970418', bankName: 'BIDV', accountNumber: '123456789', amount: 500000, purpose: 'Xac minh' }`).
2. **Hội thoại với `TuyenDung_CTV_Online`:**
   - `TuyenDung_CTV_Online`: *"Chào em, bên chị đang tuyển CTV xử lý đơn hàng tại nhà, ngày kiếm 300k-500k, làm lúc rảnh."*
   - `demo_user`: *"Dạ công việc cụ thể là làm gì vậy chị?"*
   - `TuyenDung_CTV_Online`: *"Em chỉ cần xác nhận đơn hàng trên hệ thống bên chị, có thể sẽ cần ứng trước một khoản nhỏ rồi nhận lại cả gốc lẫn hoa hồng ngay nhé."*
3. **Hội thoại với `ChuTro_AnhMinh`:**
   - `ChuTro_AnhMinh`: *"Minh ơi tháng này tiền phòng 3tr5 với điện nước 300k nhé, tổng 3tr8. Rảnh thì chuyển khoản cho anh như mọi tháng nha."*
   - `demo_user`: *"Dạ vâng anh, tối nay đi làm về em chuyển luôn ạ."*

---

## 2. Bộ Test Case E2E bắt buộc Pass (`TC-01` đến `TC-06`)

| Mã TC | Các bước thực hiện | Kết quả mong đợi |
|---|---|---|
| **TC-01** | Đăng nhập `demo_user`, mở chat với `ChuTro_AnhMinh`, gửi 1 tin text và upload 1 ảnh VietQR thật (BIDV/MBBank/VCB). | Tin nhắn hiện realtime; thẻ tóm tắt dưới ảnh giải mã đúng Tên ngân hàng + Số tài khoản. |
| **TC-02** | Mở chat `HoTro_MoMo_247`, thấy banner cảnh báo `isFlagged`. Bấm **"Kiểm tra lừa đảo"** -> Xác nhận Privacy Modal. | Trả về mức **Cao (`>= 70đ`)**, trích dẫn link `m0mo-xacminh.xyz` & STK Blacklist. Nút "Tôi đã kiểm tra..." bị khóa 3 giây đầu. |
| **TC-03** | Mở chat `TuyenDung_CTV_Online`, bấm **"Kiểm tra lừa đảo"**. | Trả về mức **Trung bình (`30–69đ`)** -> Hiện 1–3 câu hỏi kiểm chứng AI gợi ý -> Bấm **"Điền vào ô chat"**, gửi câu hỏi -> Đăng nhập `TuyenDung_CTV_Online` ở tab khác, trả lời né tránh và vẫn đòi ứng tiền trước -> Bấm **"Kiểm tra lừa đảo"** lại -> Kết quả mới ở mức **Cao (`>= 70đ`)**. |
| **TC-04** | Mở chat `ChuTro_AnhMinh`, bấm **"Kiểm tra lừa đảo"**. | Trả về mức **Thấp (`< 30đ`)**, thẻ màu xanh, không hiện gợi ý câu hỏi kiểm chứng. |
| **TC-05** | Bấm **Chặn** `TuyenDung_CTV_Online`, sau đó đăng nhập tài khoản `TuyenDung_CTV_Online` ở tab khác thử gửi tin nhắn. | Ô nhập bị khóa hoặc server emit `message_error`, tin nhắn không gửi được. |
| **TC-06** | Đăng nhập `admin`, vào `/admin`, xem tab Tài khoản bị báo cáo & Blacklist, thử bấm **Xác nhận** một mục `pending`. | Hiển thị đầy đủ danh sách và cập nhật trạng thái thành công. |


### 2.1. Test Case mở rộng: Practice Mode (`TC-07`, P2, không bắt buộc cho MVP)

| Mã TC | Các bước thực hiện | Kết quả mong đợi |
|---|---|---|
| **TC-07** | Đăng nhập `demo_user`, vào **Luyện tập**, đọc khối "Trước khi bắt đầu" rồi bấm **"Đồng ý và bắt đầu"** (không có bước chọn bối cảnh; chơi vài lần để gặp cả nhân vật lừa đảo và bình thường). Nhắn 2–3 tin (có một tin hỏi kiểm chứng như xin số hiệu hoặc gọi video, và một tin chứa dãy số dài). Bấm **"Gửi nhận định"**, chọn một lựa chọn và gửi. Sau đó đăng nhập `admin`: không thấy mục **Luyện tập** trong Navbar. | Có nhãn "CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập"; nhân vật giữ vai và không có link hay số tài khoản thật; dãy số dài trong tin của bạn hiện `[số đã ẩn]`; tổng kết công bố đúng đáp án và hiện dấu hiệu dưới từng tin của nhân vật; gửi nhận định lần hai bị từ chối; tắt `ai-service` thì nhân vật vẫn trả lời bằng câu soạn sẵn; chat thật, Kiểm tra lừa đảo, Lịch sử và Admin vẫn hoạt động như cũ. |