# Auth & User Specification (`auth-spec.md`)

## 1. Mục tiêu nghiệp vụ
Cung cấp cơ chế đăng ký và đăng nhập bằng **email + mật khẩu, xác nhận bằng mã OTP gửi về email**, cho ứng dụng chat 1-1 và phân quyền truy cập trang Quản trị (`admin`).
- `username` vẫn là tên hiển thị duy nhất của người dùng (danh sách chat, Navbar, Admin...), nhưng **không còn dùng để đăng nhập**.
- `email` dùng để đăng nhập và nhận OTP. Email chỉ người dùng đó thấy, không trả về trong `GET /api/users` hay API của người khác.
- Tài khoản demo do seed tạo (`isDemoAccount: true`, email `@example.com`) đăng nhập bằng email + mật khẩu **không cần OTP**, vì `example.com` không nhận được thư (xem `testing-seed-spec.md` mục 1.1).

## 2. Database Schema

### 2.1. `User` (`backend/src/models/User.js`)
```javascript
const userSchema = new mongoose.Schema({
  username: { type: String, unique: true, required: true, trim: true, minlength: 3, maxlength: 30 },
  usernameLower: { type: String, unique: true, required: true, select: false }, // tự sinh = username.toLowerCase(), chống trùng tên chỉ khác hoa/thường
  email: { type: String, unique: true, sparse: true, lowercase: true, trim: true, maxlength: 254, select: false },
  passwordHash: { type: String, required: true, select: false }, // mặc định ẩn khi query
  isDemoAccount: { type: Boolean, default: false, select: false }, // chỉ seed đặt; true = đăng nhập không cần OTP
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  reportCount: { type: Number, default: 0 },
  isFlagged: { type: Boolean, default: false },      // true khi reportCount >= 3 hoặc Admin gắn cờ
  isSimulatorBot: { type: Boolean, default: false }, // chừa sẵn cho Practice Mode
}, { timestamps: true });
```
- `email` không `required` ở tầng schema để tài khoản tạo trước khi có tính năng này và bot mô phỏng vẫn hợp lệ (`sparse` cho phép nhiều tài khoản không có email). API đăng ký luôn bắt buộc email. Tài khoản cũ không có email thì không đăng nhập được, cần tạo lại hoặc chạy lại seed.

### 2.2. `EmailOtp` (`backend/src/models/EmailOtp.js`, collection `email_otps`)
Mã OTP đang chờ xác nhận. Mỗi `(email, purpose)` chỉ có một bản ghi (unique index).
| Trường | Ý nghĩa |
|---|---|
| `email`, `purpose` | `purpose` là `register` hoặc `login` |
| `codeHash` | `HMAC-SHA256(mã, JWT_SECRET)`. Không lưu mã thô |
| `attempts` | Số lần nhập mã (tối đa 5) |
| `expiresAt` | Mã hết hạn sau **5 phút**. TTL index xóa bản ghi 10 phút sau `expiresAt` |
| `lastSentAt` | Lần gửi email gần nhất, để chặn gửi lại trong **60 giây** |
| `username`, `passwordHash`, `emailTaken` | Chỉ cho `register`: thông tin tài khoản sẽ tạo sau khi xác nhận. `emailTaken: true` khi email đã có tài khoản |
| `userId` | Chỉ cho `login` |

## 3. API Contract (`/api/auth` & `/api/users`)
Quy tắc chung của OTP: mã gồm 6 chữ số, sinh bằng `crypto.randomInt`, hiệu lực 5 phút, dùng một lần. Nhập sai 5 lần thì mã bị khóa, phải bấm "Gửi lại mã". Số lần thử được tăng nguyên tử **trước** khi so sánh, nên gửi song song cũng không vượt 5 lần. Email luôn được `trim()` và chuyển chữ thường trước khi xử lý.

Response chờ OTP (dùng chung cho các API ở bước 1, status `202 Accepted`):
```json
{ "otpRequired": true, "email": "nguyen.a@gmail.com", "expiresInSeconds": 300, "resendAfterSeconds": 60 }
```

Lỗi OTP chung (`400 Bad Request`):
| `code` | `message` |
|---|---|
| `OTP_INVALID` | `Mã xác nhận gồm 6 chữ số.` (sai định dạng, không tính lần thử) hoặc `Mã xác nhận không đúng. Bạn còn N lần thử.` |
| `OTP_TOO_MANY_ATTEMPTS` | `Bạn đã nhập sai quá nhiều lần. Vui lòng bấm "Gửi lại mã" để nhận mã mới.` |
| `OTP_EXPIRED` | `Mã xác nhận đã hết hạn. Vui lòng bấm "Gửi lại mã" để nhận mã mới.` |

Gửi email lỗi (SMTP từ chối, mất kết nối): `503 { "message": "Không gửi được email mã xác nhận. Vui lòng thử lại sau ít phút.", "code": "EMAIL_SEND_FAILED" }`. Bản ghi OTP vừa tạo bị xóa để người dùng bấm lại được ngay.

### 3.1. `POST /api/auth/register` (bước 1: gửi mã)
- **Request Body:** `{ "username": "nguyen_van_a", "email": "nguyen.a@gmail.com", "password": "password123" }`
- **Validation:** `username` 3–30 ký tự (chỉ chữ không dấu, số, `_`); `email` đúng dạng `x@y.z`, tối đa 254 ký tự; `password` từ 6 ký tự đến tối đa 72 byte (giới hạn của bcrypt). Cả ba phải là chuỗi.
- **Username không phân biệt hoa/thường khi kiểm tra trùng** (`Admin` và `admin` là cùng một tên). Cách viết hoa/thường gốc vẫn được giữ khi hiển thị.
- **Chưa tạo tài khoản ở bước này.** Server lưu thông tin (mật khẩu đã băm) vào `EmailOtp` rồi gửi mã.
- **Email đã có tài khoản:** vẫn trả `202` giống hệt trường hợp thường để không lộ email nào đã đăng ký, nhưng không gửi mã mà gửi thư báo "Email này đã có tài khoản AegisAI" cho chủ email. Mọi mã nhập vào đều sai.
- **Bấm lại trong 60 giây:** cập nhật thông tin đăng ký theo lần bấm mới nhất, không gửi thêm email, mã cũ vẫn dùng được.
- **Responses:**
  - `202 Accepted`: response chờ OTP.
  - `400 Bad Request`: `{ "message": "Tên người dùng, email hoặc mật khẩu không hợp lệ.", "code": "INVALID_INPUT" }`
  - `409 Conflict`: `{ "message": "Tên người dùng đã tồn tại.", "code": "USERNAME_TAKEN" }`

### 3.2. `POST /api/auth/register/verify` (bước 2: tạo tài khoản)
- **Request Body:** `{ "email": "nguyen.a@gmail.com", "otp": "123456" }`
- **Role mặc định:** luôn là `user`, bỏ qua mọi `role`, `isFlagged`, `isDemoAccount` client gửi lên.
- **Responses:**
  - `201 Created`: `{ "token": "<jwt>", "user": { "id": "...", "username": "...", "role": "user" } }`
  - `400 Bad Request`: lỗi OTP chung.
  - `409 Conflict`: tên hoặc email bị tài khoản khác dùng trong lúc chờ nhập mã: `{ "code": "USERNAME_TAKEN", "message": "Tên người dùng đã tồn tại. Vui lòng đăng ký lại với tên khác." }` hoặc `{ "code": "EMAIL_TAKEN", "message": "Email này đã có tài khoản. Vui lòng đăng nhập." }`

### 3.3. `POST /api/auth/login` (bước 1: kiểm tra mật khẩu)
- **Request Body:** `{ "email": "nguyen.a@gmail.com", "password": "password123" }`
- **Quy tắc:** email không phân biệt hoa/thường, mật khẩu có phân biệt. Sai email hoặc sai mật khẩu đều trả cùng một thông báo `401` và không gửi email. Không còn đăng nhập bằng `username`.
- **Đúng mật khẩu:** gửi mã OTP `login` tới email, trả `202`. Tài khoản `isDemoAccount: true` nhận token ngay (`200`), không qua OTP.
- **Responses:**
  - `202 Accepted`: response chờ OTP.
  - `200 OK` (chỉ tài khoản demo): `{ "token": "<jwt>", "user": { "id": "...", "username": "...", "role": "user", "isFlagged": false } }`
  - `401 Unauthorized`: `{ "message": "Sai email hoặc mật khẩu.", "code": "INVALID_CREDENTIALS" }`

### 3.4. `POST /api/auth/login/verify` (bước 2: cấp token)
- **Request Body:** `{ "email": "nguyen.a@gmail.com", "otp": "123456" }`
- **JWT:** ký HS256 bằng `JWT_SECRET`, payload `{ id, username, role }`, hết hạn sau **7 ngày**.
- **Responses:**
  - `200 OK`: `{ "token": "<jwt>", "user": { "id": "...", "username": "...", "role": "user", "isFlagged": false } }`
  - `400 Bad Request`: lỗi OTP chung.

### 3.5. `POST /api/auth/otp/resend`
- **Request Body:** `{ "email": "nguyen.a@gmail.com", "purpose": "register" | "login" }`
- Chỉ gửi lại cho phiên đang chờ xác nhận (đã qua bước 1). Mã mới thay mã cũ, số lần thử về `0`, hạn 5 phút tính lại.
- **Responses:**
  - `202 Accepted`: response chờ OTP.
  - `400 Bad Request`: `INVALID_INPUT` (email / purpose sai) hoặc `{ "code": "OTP_SESSION_EXPIRED", "message": "Phiên xác nhận đã hết hạn. Vui lòng đăng nhập lại." }` (hoặc "... đăng ký lại.")
  - `429 Too Many Requests`: `{ "message": "Vui lòng đợi 42 giây rồi gửi lại mã.", "code": "OTP_COOLDOWN", "retryAfterSeconds": 42 }`

### 3.6. Giới hạn tần suất theo IP (`backend/src/middlewares/rateLimit.js`)
| Giới hạn | Áp dụng cho | Chỉ đếm | Mức |
|---|---|---|---|
| `otpEmailRateLimit` | `register`, `login`, `otp/resend` | Request thật sự gửi email | 20 / 15 phút |
| `authFailureRateLimit` | `login`, `register/verify`, `login/verify` | Request thất bại (status ≥ 400) | 30 / 15 phút |

Vượt giới hạn: `429 { "code": "RATE_LIMITED" }` kèm thông báo tiếng Việt. Đếm theo IP nên phải đặt `TRUST_PROXY` đúng khi chạy sau Cloudflare. Bộ đếm nằm trong bộ nhớ của process.

### 3.7. `GET /api/auth/me` *(Yêu cầu `authMiddleware`)*
- **Responses:** `200 OK`: `{ "id": "...", "username": "...", "role": "...", "isFlagged": false }` | `401 Unauthorized`

### 3.8. `GET /api/users` *(Yêu cầu `authMiddleware`)*
- **Logic:** Lấy tất cả user khác `req.user.id` (không lấy `isSimulatorBot: true` trừ khi bật Practice Mode), sắp xếp theo `username`. Đối chiếu bảng `Block` để gắn thêm 2 cờ trạng thái chặn: `isBlockedByMe` (mình chặn họ) và `hasBlockedMe` (họ chặn mình). Không trả `email`.
- **Responses:** `200 OK`:
```json
[
  {
    "id": "65f...",
    "username": "HoTro_MoMo_247",
    "reportCount": 3,
    "isFlagged": true,
    "isBlockedByMe": false,
    "hasBlockedMe": false
  }
]
```

## 4. Middlewares (`backend/src/middlewares/auth.js`)
- **`authMiddleware(req, res, next)`:** Đọc `Authorization: Bearer <token>`, verify bằng `process.env.JWT_SECRET`. Gắn `req.user = { id, username, role }`. Lỗi -> `401`.
- **Mount route:** `auth.routes.js` được mount tại `/api` và tự khai báo đường dẫn đầy đủ (`/auth/register`, `/auth/register/verify`, `/auth/login`, `/auth/login/verify`, `/auth/otp/resend`, `/auth/me`, `/users`).
- **Kiểm thử:** `npm test` trong `backend/` chạy test bằng MongoDB trong bộ nhớ, không dùng database Atlas. Test thay hàm của `mailer.service.js` để lấy mã OTP, không gửi email thật.
- **`adminOnly(req, res, next)`:** Kiểm tra `req.user?.role === 'admin'`. Nếu không -> `403 Forbidden: { message: "Bạn không có quyền truy cập." }`.

## 5. Gửi email (`backend/src/services/mailer.service.js`)
- Gửi qua **Brevo SMTP relay** bằng `nodemailer`. Biến môi trường trong `backend/.env`:
  | Biến | Ví dụ | Ghi chú |
  |---|---|---|
  | `SMTP_HOST` | `smtp-relay.brevo.com` | |
  | `SMTP_PORT` | `587` | `587`/`2525` dùng STARTTLS, `465` dùng SSL |
  | `SMTP_USER` | `xxxxxx@smtp-brevo.com` | "SMTP login" ở Brevo > SMTP & API > tab SMTP, **không** phải email tài khoản |
  | `SMTP_PASS` | `xsmtpsib-...` | SMTP key, không phải API key (`xkeysib-...`) |
  | `MAIL_FROM_EMAIL` | `no-reply@thaithienphu.id.vn` | Phải thuộc domain đã xác thực (DKIM/DMARC) hoặc là sender đã xác minh trên Brevo |
  | `MAIL_FROM_NAME` | `AegisAI` | |
- Thiếu `SMTP_USER`, `SMTP_PASS` hoặc `MAIL_FROM_EMAIL`: không gửi email mà in mã ra console (`[mail:dev] ...`). Chỉ dùng khi chạy local.
- Nội dung email: tiếng Việt, có cảnh báo "Không chia sẻ mã này với bất kỳ ai, kể cả người tự xưng là nhân viên AegisAI, MoMo hay ngân hàng". Tên người dùng được escape trước khi chèn vào HTML.

## 6. Yêu cầu Frontend (`frontend/`)
- `AuthContext.jsx`: Lưu `user` và `token` vào `localStorage`, cung cấp `login(email, password)` (trả dữ liệu chờ OTP, hoặc `null` nếu đã đăng nhập luôn), `verifyLogin(email, otp)`, `register(username, email, password)` (trả dữ liệu chờ OTP), `verifyRegister(email, otp)`, `resendOtp(email, purpose)`, `logout()`, `loading`.
- `axiosInstance.js`: Tự động đính kèm `Authorization: Bearer <token>`. Nếu gặp `401`, tự động `logout()` và điều hướng về `/login`, trừ các endpoint của form đăng nhập / đăng ký ở mục 3.1–3.5.
- `LoginPage.jsx` & `RegisterPage.jsx`: hai bước trong cùng một trang. Bước 1 là form (Đăng nhập: **Email**, **Mật khẩu**; Đăng ký: **Tên người dùng**, **Email**, **Mật khẩu**, **Nhập lại mật khẩu**). Bước 2 dùng `components/OtpVerifyForm.jsx`:
  - Tiêu đề "Nhập mã đăng nhập" / "Xác nhận email", khối thông báo email đã nhận mã và nhắc kiểm tra thư mục Spam.
  - Ô **Mã xác nhận** (`inputMode="numeric"`, `autoComplete="one-time-code"`, chỉ giữ chữ số, tối đa 6), nút **Xác nhận**.
  - Nút **Gửi lại mã** bị khóa và hiện "Gửi lại mã sau N giây" theo `resendAfterSeconds`; gửi lại thành công hiện "Đã gửi mã mới. Vui lòng kiểm tra hộp thư."
  - Nút **Quay lại** (đăng nhập) / **Đổi thông tin** (đăng ký) đưa về bước 1, giữ dữ liệu đã nhập (trừ mật khẩu ở trang đăng nhập).
  - Lỗi `OTP_INVALID`, `OTP_TOO_MANY_ATTEMPTS`, `OTP_EXPIRED` hiện ngay dưới ô mã. `409` lúc xác nhận đăng ký đưa về bước 1 và báo lỗi dưới ô Tên người dùng hoặc Email.
- Tuân thủ `docs/theme.md`, hiển thị lỗi validation tiếng Việt rõ ràng.
