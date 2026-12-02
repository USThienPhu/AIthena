# AegisAI — Nền tảng nhắn tin tích hợp AI nhận diện lừa đảo & giải mã VietQR

## 1. Giới thiệu

**AegisAI** là ứng dụng web nhắn tin 1-1 theo thời gian thực tích hợp **AI Scam Detection Engine** hỗ trợ phòng chống lừa đảo trực tuyến tại Việt Nam (dự án của đội **The Peach Guys** tham gia **MoMo Tech Contest 2026**).

Hệ thống hoạt động theo nguyên tắc **Privacy-First**: tin nhắn không bị quét ngầm tự động. Chỉ khi người dùng chủ động bấm **"Kiểm tra lừa đảo"** và xác nhận thông báo quyền riêng tư, backend mới trích xuất tối đa 30 tin nhắn gần nhất cùng các tín hiệu kỹ thuật (đường link, mã chuyển khoản VietQR, lịch sử báo cáo, Blacklist) để phân tích kết hợp giữa **Heuristic nội bộ** và mô hình **LLM trên Amazon Bedrock**.

- **Bản triển khai trực tuyến:** https://aegis-ai-cyan-seven.vercel.app

---

## 2. Tính năng chính đã triển khai

1. **Xác thực & Quản lý tài khoản (`auth.routes.js`):**
   - Đăng ký tài khoản mới kèm xác thực email bằng mã OTP 6 chữ số qua Brevo SMTP (`nodemailer`, mã hash HMAC-SHA256 lưu trong `email_otps`).
   - Đăng nhập bằng email + mật khẩu (`bcrypt` + `JWT`).
2. **Nhắn tin 1-1 & Giải mã VietQR (`chat.routes.js`, `chat.socket.js`, `qrParser.service.js`):**
   - Chat realtime qua Socket.IO (gửi văn bản và ảnh `JPG`/`PNG`/`WEBP` tối đa 5 MB).
   - Tự động giải mã QR chuyển khoản chuẩn **EMVCo / VietQR** từ ảnh PNG/JPG (trích xuất mã BIN ngân hàng, tên ngân hàng theo `bankBins.json`, số tài khoản, số tiền, nội dung chuyển khoản) và tách URL trong nội dung tin nhắn / mã QR chứa link `http(s)://`.
3. **AI Scam Detection Engine (`scamCheck.routes.js`, `ai-service/`):**
   - **Phân tích đa tín hiệu:** Nội dung hội thoại + URL (`linkAnalyzer.service.js` + Google Safe Browsing API tùy chọn) + thông tin VietQR + Blacklist MongoDB + bộ luật Heuristic (`heuristic.service.js`) + **Sổ tay chống lừa đảo Việt Nam** (`vn_scam_playbook.md`) + LLM trên Amazon Bedrock.
   - **3 vùng mức độ rủi ro:** Thấp (`< 30`), Trung bình (`30–69`), Cao (`>= 70` hoặc trùng Blacklist xác nhận sẽ ép tối thiểu `85`; nút _"Tôi đã kiểm tra và vẫn muốn tiếp tục"_ bị khóa đếm ngược 3 giây ở mức Cao).
   - **Gợi ý câu hỏi kiểm chứng (điểm 30–69):** AI sinh 1–3 câu hỏi tự nhiên để người dùng chọn _"Điền vào ô chat"_, hỏi lại đối phương rồi bấm kiểm tra lại.
   - **Lịch sử & Phản hồi:** Xem lại kết quả tại tab **Lịch sử** và đánh giá **Đúng / Sai**.
4. **An toàn, Quản trị & Luyện tập:**
   - **Báo cáo & Chặn:** Báo cáo tài khoản kèm tối đa 5 tin nhắn bằng chứng; chặn/bỏ chặn gửi tin hai chiều; tự động gắn cảnh báo khi tài khoản có `reportCount >= 3` hoặc `isFlagged`.
   - **Quản trị (`/admin`):** Xem tài khoản bị báo cáo kèm bằng chứng, xác nhận hoặc gỡ bỏ các mục `bank_account` / `link` / `user` trong Blacklist.
   - **Mẹo an toàn (`TipsPage.jsx`):** Cẩm nang nhận biết 5 kịch bản lừa đảo phổ biến tại Việt Nam.
   - **Luyện tập (`practice.routes.js`, `simulator.service.js`):** Chế độ nhập vai trò chuyện thử với nhân vật AI ngẫu nhiên (4 chủ đề, 10 kịch bản kết hợp kịch bản định sẵn và `/simulate`), sau đó gửi nhận định **Lừa đảo / An toàn** để xem phân tích chi tiết.

---

## 3. Kiến trúc & Cấu trúc thư mục

```text
MoMo_contest_code/
├── frontend/                  # React + Vite + TailwindCSS (deploy trên Vercel)
├── backend/                   # Node.js + Express + Socket.IO + MongoDB (deploy trên AWS EC2 + PM2 + Cloudflare)
│   ├── src/
│   │   ├── config/            # env, db, bankBins.json, scamTypes.js, practiceScenarios.js
│   │   ├── models/            # User, EmailOtp, Message, Report, Block, Blacklist, ScamCheck, PracticeSession
│   │   ├── routes/            # auth, chat, scamCheck, safety, admin, practice
│   │   ├── services/          # heuristic, linkAnalyzer, llmClient, qrParser, clarification, mailer, simulator
│   │   ├── sockets/           # chat.socket.js
│   │   └── seeds/             # seedDemo.js
│   ├── scripts/               # build.js, importBenchmarkDataset.js, evaluateHeuristic.js, evaluateLinks.js
│   └── test/                  # Unit & integration tests (node --test)
├── ai-service/                # Python FastAPI + Amazon Bedrock (systemd service trên AWS EC2)
│   ├── app.py                 # API /health, /analyze, /simulate + hậu kiểm JSON & trích dẫn
│   ├── model_loader.py        # Kết nối Amazon Bedrock (boto3 converse + prompt cache + fallback)
│   ├── prompt_builder.py      # Sanitize chống prompt injection + nạp sổ tay + prompt /analyze
│   ├── simulator.py           # Sinh thoại cho chế độ Luyện tập (/simulate)
│   ├── knowledge/             # vn_scam_playbook.md (Sổ tay chống lừa đảo Việt Nam)
│   ├── data/                  # Tập dev/test, url_benchmark.csv, SOURCES.md, benchmark_result.md
│   ├── deploy/                # File systemd unit aegisai-ai.service
│   └── tests/                 # Unit tests (pytest)
├── docs/                      # Tài liệu đặc tả kiến trúc, API, UI/UX, theme, deploy & checklist E2E
├── skills/ui-ux-pro-max/      # Bộ skill hỗ trợ thiết kế giao diện
├── AGENTS.md                  # Hướng dẫn ngữ cảnh cho AI Coding Agent
├── convention.md              # Quy ước code, API, bảo mật và Git workflow
├── use_case.md                # Đặc tả Use Case nghiệp vụ
└── task.md                    # Kế hoạch phân công công việc
```

### Luồng xử lý AI & Hợp nhất điểm

```text
Người dùng bấm "Kiểm tra lừa đảo" & xác nhận quyền riêng tư
        │
        ▼
Backend (Node.js) lấy tối đa 30 tin nhắn (5 đầu + 25 cuối) + link + VietQR + Blacklist
        │
        ├──► Tính điểm Heuristic nội bộ (tín hiệu đối phương, link, QR, reportCount, injection)
        │
        └──► Gửi JSON sang AI Service (FastAPI /analyze) ──► Amazon Bedrock (Nova Lite)
                                                                    │
        ┌───────────────────────────────────────────────────────────┘
        ▼
Backend hợp nhất điểm Hybrid:
  - Điểm cơ sở = max(llmScore, min(heuristicScore, 69))
    (nếu phát hiện dấu hiệu Prompt Injection: không giới hạn trần 69 và ép >= 70)
  - Link có apk_download / safe_browsing_flagged: ép >= 70
  - Trúng Blacklist đã xác nhận (link hoặc STK do đối phương gửi): ép >= 85
  - AI Service lỗi / timeout: fallback dùng điểm Heuristic
```

---

## 4. Công nghệ sử dụng

| Thành phần           | Công nghệ & Hạ tầng                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**         | React 19, Vite 8, TailwindCSS 4, React Router 7, Axios, Socket.IO Client, Lucide React; triển khai trên **Vercel** (`frontend/vercel.json`)          |
| **Backend**          | Node.js (CommonJS), Express 5, Socket.IO 4, Mongoose 9, JWT, Bcryptjs, Multer, Express Rate Limit; triển khai trên **AWS EC2 + PM2 + Cloudflare**    |
| **Cơ sở dữ liệu**    | **MongoDB / MongoDB Atlas** (8 collections: `users`, `email_otps`, `messages`, `reports`, `blocks`, `blacklist`, `scam_checks`, `practice_sessions`) |
| **AI Service**       | Python, FastAPI, Uvicorn, Pydantic v2, **Boto3 (Amazon Bedrock Runtime)**; chạy nền qua `systemd` (`aegisai-ai.service`) trên **AWS EC2**            |
| **Giải mã QR & Ảnh** | `jimp` + `jsqr` + bộ parser TLV chuẩn EMVCo/VietQR tự xây                                                                                            |
| **Dịch vụ ngoài**    | **Amazon Bedrock** (LLM), **Google Safe Browsing API v4** (tùy chọn kiểm tra URL), **Brevo SMTP Relay** (`nodemailer`, gửi email OTP đăng ký)        |

---

## 5. Cách chạy dự án (Local)

### Yêu cầu môi trường

- **Node.js** `>= 20` (khuyến nghị Node 22) và **npm**
- **Python** `>= 3.11`
- **MongoDB** (local hoặc MongoDB Atlas URI)
- **AWS credentials** có quyền gọi Amazon Bedrock (`bedrock:InvokeModel`) trong region `us-east-1` nếu muốn chạy `ai-service` gọi LLM thật _(nếu chưa bật `ai-service`, backend vẫn chạy bình thường và tự fallback về Heuristic)_.

### Bước 1: Khởi chạy AI Service (`ai-service/`)

```bash
cd ai-service
python -m venv .venv
# Windows (PowerShell): .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Cấu hình trong `ai-service/.env`:

- `AWS_LLM_API_KEY`: chuỗi khóa bí mật dùng chung với Backend (header `X-API-Key`)
- `AWS_REGION=us-east-1`
- `BEDROCK_MODEL_ID=us.amazon.nova-lite-v1:0`
- `BEDROCK_FALLBACK_MODEL_ID=` _(tùy chọn)_
- `PLAYBOOK_ENABLED=1`
- `BEDROCK_PROMPT_CACHE=0` _(đặt `1` khi chạy production để bật Prompt Caching)_

Chạy service và kiểm thử:

```bash
uvicorn app:app --host 127.0.0.1 --port 8000
# Chạy unit test (trong thư mục ai-service):
pytest
```

### Bước 2: Khởi chạy Backend (`backend/`)

```bash
cd backend
npm install
cp .env.example .env
```

Cấu hình các biến chính trong `backend/.env`:

- `PORT=5000`
- `MONGODB_URI`: chuỗi kết nối MongoDB / MongoDB Atlas _(bắt buộc)_
- `JWT_SECRET`: khóa ký JWT _(bắt buộc)_
- `CLIENT_URL=http://localhost:5173`
- `TRUST_PROXY=0` _(đặt `1` nếu đứng sau 1 lớp proxy như Cloudflare)_
- `AWS_LLM_API_URL=http://localhost:8000/analyze`
- `AWS_LLM_API_KEY`: khớp với `ai-service/.env`
- `GOOGLE_SAFE_BROWSING_KEY`: khóa Google Safe Browsing _(tùy chọn)_
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`: cấu hình Brevo SMTP _(khi chạy local có thể bỏ trống, mã OTP đăng ký sẽ được in trực tiếp ra console server)_

Nạp dữ liệu mẫu (tùy chọn), chạy server và chạy test:

```bash
# Seed dữ liệu demo (local DB):
npm run seed
# Hoặc xem trước / xác nhận khi seed lên DB remote:
npm run seed -- --dry-run
npm run seed -- --yes

# Chạy chế độ phát triển:
npm run dev

# Hoặc build sang dist/ và chạy production:
npm run build
node dist/main.js

# Chạy toàn bộ test backend:
npm test
```

### Bước 3: Khởi chạy Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env
```

Kiểm tra `frontend/.env`:

- `VITE_API_URL=http://localhost:5000/api`
- `VITE_SOCKET_URL=http://localhost:5000`

Chạy dev server, build và test:

```bash
npm run dev      # Mặc định tại http://localhost:5173
npm run build    # Xuất static bundle vào frontend/dist/
npm test         # Chạy test với Vitest
```

### Chạy đánh giá AI & Benchmark (tùy chọn)

```bash
# 1. Tính điểm heuristic trước trên backend:
cd backend
node scripts/evaluateHeuristic.js
node scripts/evaluateLinks.js

# 2. Chạy benchmark AI (trong ai-service):
cd ../ai-service
python validate_dataset.py
python evaluate.py --label http          # Đánh giá qua HTTP endpoint đang chạy
python evaluate.py --report              # Tổng hợp báo cáo vào data/benchmark_result.md
```

---

## 6. Danh sách Tài sản có sẵn (Assets, Dữ liệu & Tri thức)

### A. Tập dữ liệu công khai & Nguồn tham khảo bên ngoài (`ai-service/data/SOURCES.md`)

| Tài sản / Dataset                                   | Nguồn                                                                                                                      | Giấy phép       | Mục đích sử dụng trong dự án                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Vietnamese SMS Phishing Sample**                  | HuggingFace (`trannguyenthaituan/vietnamese_sms_phishing_sample`)                                                          | CC BY 4.0       | Lấy 20 mẫu SMS thật (10 lừa đảo `scam_sms`, 10 tin hợp lệ `safe_sms_real`) đưa vào tập benchmark                      |
| **Quality-Assured Vietnamese SMS Phishing Dataset** | HuggingFace (`trannguyenthaituan/vietnamese_sms_dataset`)                                                                  | CC BY 4.0       | Lấy 10 mẫu từ `test.csv` (5 nhãn 1, 5 nhãn 0) đưa vào tập benchmark                                                   |
| **PhishVN v3.1.1**                                  | Mendeley Data (`10.17632/b97hxbxtpd.5`)                                                                                    | CC BY 4.0       | Tạo `url_benchmark.csv` (200 URL lừa đảo + 200 URL thật) đánh giá `linkAnalyzer`                                      |
| **adamtc/scam_dialogues**                           | HuggingFace (`adamtc/scam_dialogues`)                                                                                      | Apache 2.0      | 6 hội thoại tier `aux` (`dialogue_translated`) phục vụ báo cáo phụ                                                    |
| **vietnamese-sms-spam-detection-dataset**           | Kaggle (`trnminhmn/vietnamese-sms-spam-detection-dataset`)                                                                 | DbCL v1.0       | 6 tin tier `aux` (`sms_translated`) phục vụ báo cáo phụ                                                               |
| **wikiepeidia/vnphish-dataset**                     | HuggingFace (`wikiepeidia/vnphish-dataset`)                                                                                | CC BY-NC 4.0    | 5 mẫu chỉ dùng trong `dev.jsonl` (không đưa vào tập `test.jsonl`, không dùng thương mại)                              |
| **Synthetic Data for Scam Detection**               | GitHub (`BothBosu`)                                                                                                        | MIT             | Tham khảo phương pháp sinh dữ liệu                                                                                    |
| **Nguồn báo chí & cảnh báo chính thống VN**         | MoMo, VTV, Bộ Công an (A05), Công an tỉnh/thành, ACB, Nhân Dân, VnExpress, VietNamNet, Thanh Niên, CafeF, Soha, Báo Mới... | Nguồn công khai | Nhóm A (22 bài) dùng viết mẫu `SCAM-NEWS-*`; Nhóm B (9 bài) dùng biên soạn sổ tay tri thức (tách biệt test và sổ tay) |

### B. Tài sản dữ liệu, tri thức, cấu hình & đồ họa trong mã nguồn

- **Sổ tay tri thức lừa đảo (`ai-service/knowledge/vn_scam_playbook.md`):** Tài liệu tóm tắt 18 nhóm dấu hiệu & phân biệt thật/giả (`[PB-01]` đến `[PB-18]`) do nhóm biên soạn.
- **Bộ dữ liệu Benchmark (`ai-service/data/`):** `dev.jsonl` (20 mẫu), `test.jsonl` (113 mẫu), `url_benchmark.csv` (400 URL), báo cáo `benchmark_result.md` và `url_benchmark_result.md`.
- **Dữ liệu Demo Seed (`backend/src/seeds/seedDemo.js`):** Tạo sẵn 13 tài khoản mẫu (`admin`, `demo_user` và 11 tài khoản kịch bản), 11 cuộc hội thoại mẫu ở cả 3 mức rủi ro (kèm ca Prompt Injection và VietQR) và 4 mục Blacklist mẫu (`2 confirmed`, `2 pending`).
- **Cấu hình ngân hàng & Phân loại:**
  - `backend/src/config/bankBins.json`: Bảng ánh xạ 10 mã BIN ngân hàng Việt Nam (BIDV, MBBank, Vietcombank, Techcombank, ACB, VPBank, VietinBank, Sacombank, TPBank, Agribank).
  - `backend/src/config/scamTypes.js` & `ai-service/schemas.py`: Bộ 12 nhãn phân loại lừa đảo chuẩn hóa.
  - `backend/src/config/practiceScenarios.js`: Bộ 4 chủ đề và 10 kịch bản cho chế độ Luyện tập.
  - `frontend/src/pages/TipsPage.jsx`: Nội dung cẩm nang 5 kịch bản lừa đảo phổ biến.
- **Tài nguyên giao diện & Font chữ:** Biểu tượng `frontend/public/favicon.svg`, các thành phần SVG minh họa tự thiết kế (`Logo.jsx`, `ChatEmptyIllustration.jsx`, `frontend/src/components/decor/` gồm `GlossyShield.jsx`, `PulseRings.jsx`, `Sparkle.jsx`), và bộ font tự host `@fontsource-variable/plus-jakarta-sans` & `@fontsource-variable/jetbrains-mono`.
- **Skill & Đặc tả thiết kế (`skills/`, `docs/`):** Bộ skill giao diện `skills/ui-ux-pro-max/` (từ `nextlevelbuilder/ui-ux-pro-max-skill`) cùng bộ tài liệu đặc tả thiết kế trong `docs/`, `AGENTS.md`, `convention.md`, `use_case.md` và `task.md`.

---

## 7. Thư viện mã nguồn mở đã sử dụng

### Frontend (`frontend/package.json`)

- **Runtime:** `react` (`^19.3.1`), `react-dom` (`^19.3.1`), `react-router-dom` (`^7.18.7`), `axios` (`^1.21.1`), `socket.io-client` (`^4.8.4`), `lucide-react` (`^1.82.0`), `@fontsource-variable/plus-jakarta-sans` (`^5.3.0`), `@fontsource-variable/jetbrains-mono` (`^5.3.0`).
- **Build & Styling:** `vite` (`^8.4.0`), `@vitejs/plugin-react` (`^6.3.0`), `tailwindcss` (`^4.3.5`), `@tailwindcss/vite` (`^4.3.5`).
- **Kiểm thử (Dev):** `vitest` (`^5.1.2`), `jsdom` (`^31.0.1`), `@testing-library/react` (`^16.3.3`), `@testing-library/user-event` (`^14.6.13`), `@testing-library/jest-dom` (`^8.0.0`).

### Backend (`backend/package.json`)

- **Runtime:** `express` (`^5.3.0`), `socket.io` (`^4.8.4`), `mongoose` (`^9.13.1`), `bcryptjs` (`^3.0.3`), `jsonwebtoken` (`^9.0.3`), `dotenv` (`^18.0.10`), `cors` (`^2.8.6`), `express-rate-limit` (`^8.7.5`), `multer` (`^2.5.0`), `nodemailer` (`^8.0.11`), `jimp` (`^2.2.1`), `jsqr` (`^1.4.0`).
- **Phát triển & Kiểm thử (Dev):** `nodemon` (`^3.1.14`), `supertest` (`^7.3.2`), `mongodb-memory-server` (`^11.4.0`), `qrcode` (`^1.5.4`), `socket.io-client` (`^4.8.4`).

### AI Service (`ai-service/requirements.txt`)

- **Runtime:** `fastapi` (`>=0.115`), `uvicorn` (`>=0.30`), `pydantic` (`>=2.7`), `boto3` (`>=1.35`), `python-dotenv` (`>=1.0`), `httpx` (`>=0.27`).
- **Kiểm thử:** `pytest` (`>=8.0`).

---

## 8. Công cụ AI đã sử dụng

1. **Mô hình AI vận hành trực tiếp trong sản phẩm (Amazon Bedrock):**
   - **Amazon Nova Lite (`us.amazon.nova-lite-v1:0`)** qua AWS SDK `boto3` (`bedrock-runtime` Converse API, region `us-east-1`): đảm nhiệm phân tích hội thoại lừa đảo tại endpoint `/analyze` (kèm tùy chọn Prompt Caching `BEDROCK_PROMPT_CACHE=1` cho System Prompt + Sổ tay) và sinh lời thoại nhân vật mô phỏng trong chế độ Luyện tập tại endpoint `/simulate`.
   - **Amazon Nova Micro (`us.amazon.nova-micro-v1:0`):** được thử nghiệm so sánh benchmark trong `ai-service/data/benchmark_result.md` và hỗ trợ cấu hình qua biến `BEDROCK_FALLBACK_MODEL_ID`.
2. **Công cụ AI & Hỗ trợ phát triển phần mềm (AI-Driven Development):**
   - Quy trình phát triển phối hợp **AI Coding Agents** đọc ngữ cảnh từ bộ đặc tả `docs/`, quy ước `convention.md` và hướng dẫn `AGENTS.md`.
   - Tích hợp bộ skill thiết kế giao diện **`ui-ux-pro-max`** (`skills/ui-ux-pro-max/`, từ `nextlevelbuilder/ui-ux-pro-max-skill`) để chuẩn hóa UI/UX, hệ thống màu sắc và TailwindCSS theo `docs/theme.md`.
