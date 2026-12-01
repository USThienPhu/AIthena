# Checklist deploy Backend: AWS EC2 + PM2 + Cloudflare (TV2, task W2-3.1 và W2-4.1)

Kiến trúc hiện tại: `Trình duyệt (Vercel, HTTPS)` → `Cloudflare (tên miền backend)` → `EC2, cổng 5000, PM2` → `MongoDB Atlas`.
Không có Nginx. Mọi lệnh dưới đây chạy trên EC2 (qua SSH) hoặc trên máy cá nhân khi ghi rõ. Thay `<...>` bằng giá trị thật.

---

## 1. Cập nhật backend bằng `git pull` (quan trọng)

PM2 chạy `dist/main.js`, và `dist/` được tạo bằng `npm run build` (sao chép `src/` sang `dist/`). `dist/` nằm trong `.gitignore`, nên **`git pull` không làm code chạy thật thay đổi nếu bạn quên build**.

```bash
cd <đường-dẫn>/backend
git pull
npm ci                      # chỉ cần khi package.json hoặc package-lock.json thay đổi
npm run build               # bắt buộc sau mỗi lần pull
pm2 restart <tên-app>       # tên xem bằng: pm2 list
pm2 logs <tên-app> --lines 50
```

Kiểm tra PM2 đang chạy đúng file: `pm2 describe <tên-app>` → mục `script path` phải kết thúc bằng `dist/main.js`.
Để app tự chạy lại sau khi reboot EC2: `pm2 save` rồi `pm2 startup` (làm theo lệnh nó in ra).

## 2. Biến môi trường

**`backend/.env` trên EC2** (không commit, `chmod 600 .env`):

| Biến | Giá trị production |
|---|---|
| `PORT` | `5000` |
| `MONGODB_URI` | Chuỗi kết nối Atlas |
| `JWT_SECRET` | Chuỗi ngẫu nhiên dài (đã có) |
| `CLIENT_URL` | URL Vercel **đúng một giá trị**, ví dụ `https://ten-app.vercel.app` (dấu `/` cuối được tự bỏ) |
| `TRUST_PROXY` | `1` nếu chỉ có Cloudflare trước server. Cộng thêm 1 cho mỗi lớp proxy khác (Nginx, ALB) |
| `AWS_LLM_API_URL`, `AWS_LLM_API_KEY` | URL và key của `ai-service` (TV1) |
| `GOOGLE_SAFE_BROWSING_KEY` | Tùy chọn |
| `SMTP_HOST`, `SMTP_PORT` | `smtp-relay.brevo.com`, `587` (EC2 chặn cổng 25 nhưng không chặn 587) |
| `SMTP_USER`, `SMTP_PASS` | SMTP login (`xxxxxx@smtp-brevo.com`) và SMTP key (`xsmtpsib-...`) của Brevo. **Bắt buộc ở production**: thiếu thì server không gửi email mà chỉ in mã OTP đăng ký vào `pm2 logs`, người dùng thật không đăng ký được (đăng nhập vẫn bình thường) |
| `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | `no-reply@thaithienphu.id.vn`, `AegisAI`. Domain phải được xác thực trên Brevo |

`TRUST_PROXY` là biến mới. Đặt sai (ví dụ `true`) thì server từ chối khởi động và in lý do trong `pm2 logs`. Để trống thì coi là `0`.
Vì sao cần: nếu không có nó, Express thấy mọi request đến từ IP của Cloudflare, nên rate limit theo IP (TV3) sẽ gộp mọi người dùng vào một bộ đếm.

**Vercel (frontend):** `VITE_API_URL=https://<tên-miền-backend>/api` và `VITE_SOCKET_URL=https://<tên-miền-backend>`. Biến `VITE_*` được nhúng lúc build, nên đổi xong phải **Redeploy**.

## 3. Cloudflare và cổng 5000

Cloudflare chỉ proxy mặc định các cổng 80, 8080, 8880, 2052, 2082, 2086, 2095 (HTTP) và 443, 2053, 2083, 2087, 2096, 8443 (HTTPS), theo [tài liệu Cloudflare](https://developers.cloudflare.com/fundamentals/reference/network-ports). Cổng 5000 không nằm trong danh sách, nên hệ thống dùng **Origin Rule đổi cổng đích** (Rules → Origin Rules → Destination Port = 5000) với SSL/TLS ở chế độ **Flexible** (đã xác nhận). Hệ quả:

- Trình duyệt → Cloudflare là HTTPS. Cloudflare → EC2 cổng 5000 là **HTTP thường**: mật khẩu lúc đăng nhập và JWT đi không mã hóa trên đoạn này. Backend (Node) không cần chứng chỉ.
- Cổng 5000 phải mở ra Internet, nên **bắt buộc** siết Security Group theo dải IP Cloudflare (mục 4).
- `TRUST_PROXY=1` là đúng, vì chỉ có một lớp proxy (Cloudflare).

Các cách làm đoạn Cloudflare → EC2 an toàn hơn (không bắt buộc cho demo):

- **Cloudflare Tunnel** (`cloudflared` chạy trên EC2, kết nối đi ra Cloudflare). Mã hóa cả đoạn này, không cần mở cổng 5000, và không cần sửa code backend. Khi chuyển sang Tunnel thì bỏ Origin Rule và đóng cổng 5000 trong Security Group.
- **Full (strict) + Cloudflare Origin Certificate.** Cần cho Node (hoặc một Nginx đứng trước, nghe cổng 443) chạy TLS bằng chứng chỉ đó; code hiện tại chưa hỗ trợ TLS.

WebSocket (Socket.IO) chạy qua Cloudflare được trên mọi gói. Giới hạn upload của gói miễn phí là 100MB, lớn hơn mức 5MB của app.

## 4. Security Group của EC2

Hiện cổng 5000 đang mở cho `0.0.0.0/0`. Điều đó cho phép bất kỳ ai biết IP của EC2 gọi thẳng `http://<ip>:5000`, bỏ qua Cloudflare, và gửi header `X-Forwarded-For` giả để vượt rate limit theo IP.

Cách xử lý (nếu bạn dùng Origin Rule, không phải Tunnel):
1. Lấy danh sách IP Cloudflare: `curl https://www.cloudflare.com/ips-v4` và `curl https://www.cloudflare.com/ips-v6`.
2. **Thêm** các rule inbound cổng 5000 cho từng dải IP đó. Chưa xóa rule cũ.
3. Mở app trên Vercel, đăng nhập, chat, gửi ảnh. Nếu đều chạy tốt, **xóa** rule `0.0.0.0/0` của cổng 5000.
4. Từ máy cá nhân kiểm tra: `curl -m 5 http://<ip-ec2>:5000/api/health` phải bị timeout.

Cổng SSH 22: chỉ cho IP của bạn (`<ip-của-bạn>/32`), không để `0.0.0.0/0`. Kiểm tra lại trong Security Group vì câu trả lời trước chưa nói rõ.

## 5. MongoDB Atlas

Network Access đang có `0.0.0.0/0` và IP của EC2. Dòng `0.0.0.0/0` làm dòng IP của EC2 mất tác dụng: ai có chuỗi kết nối đều vào được từ bất kỳ đâu. Muốn siết:
1. Gán **Elastic IP** cho EC2. Nếu không, IP công khai đổi mỗi lần stop/start và backend mất kết nối DB.
2. Đảm bảo Atlas đang cho đúng Elastic IP đó.
3. Xóa `0.0.0.0/0`, rồi gọi `/api/health`: phải thấy `"db":"connected"`.

Nếu sắp demo và chưa muốn rủi ro, có thể giữ `0.0.0.0/0` với điều kiện mật khẩu DB mạnh. Hãy tự quyết định, đây là đánh đổi giữa an toàn và độ ổn định.

## 6. Ảnh upload

Ảnh nằm ở `backend/uploads/` trên đĩa EBS của EC2 (MongoDB chỉ lưu đường dẫn). `git pull`, `npm run build` và `pm2 restart` không xóa thư mục này. Cần tránh: `git clean -fdx`, xóa thư mục dự án rồi clone lại, terminate instance.

```bash
ls -la <đường-dẫn>/backend/uploads | head     # có file ảnh chưa
du -sh <đường-dẫn>/backend/uploads             # dung lượng ảnh
df -h /                                        # dung lượng đĩa còn trống
tar czf ~/uploads-$(date +%F).tar.gz -C <đường-dẫn>/backend uploads   # sao lưu
```
Trước buổi demo nên chụp snapshot EBS trong AWS Console.
Mọi người có đường dẫn ảnh đều xem được ảnh mà không cần đăng nhập. Tên file là chuỗi ngẫu nhiên nên khó đoán.

## 7. Kiểm tra sau mỗi lần deploy

Chạy trên máy cá nhân.

```bash
# 1) Backend sống, DB nối được, đi qua Cloudflare, không lộ X-Powered-By
curl -i https://<tên-miền-backend>/api/health
#   mong đợi: 200, {"status":"ok","db":"connected"}, có "server: cloudflare", không có "x-powered-by"

# 2) CORS cho đúng origin Vercel
curl -i -X OPTIONS https://<tên-miền-backend>/api/users \
  -H "Origin: https://<url-vercel>" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"
#   mong đợi: access-control-allow-origin: https://<url-vercel>
#   thử lại với Origin lạ (https://example.com): KHÔNG được có access-control-allow-origin

# 3) Socket.IO tới được
curl -s "https://<tên-miền-backend>/socket.io/?EIO=4&transport=polling"
#   mong đợi: chuỗi bắt đầu bằng 0{"sid":

# 4) Ảnh được phục vụ với nosniff (thay <file> bằng một ảnh đã upload)
curl -I https://<tên-miền-backend>/uploads/<file>
#   mong đợi: 200, content-type image/..., x-content-type-options: nosniff
```
Sau đó thử trên giao diện Vercel: đăng nhập, mở chat 2 trình duyệt, gửi chữ và ảnh QR, kiểm tra dấu chấm "Đã kết nối". Trên EC2 chạy `pm2 logs <tên-app> --lines 50` và xác nhận không có lỗi.

## 8. Việc cần theo dõi (ngoài phạm vi TV2)

- **Đăng nhập/đăng ký đã có giới hạn theo IP** (`docs/auth-spec.md` mục 3.5): 20 email OTP đăng ký và 30 lần thất bại mỗi 15 phút. Giới hạn chỉ đúng khi `TRUST_PROXY` đã đặt đúng. Nếu BGK dùng chung Wi-Fi, họ chung một IP; đăng nhập không gửi email nên chỉ lần sai mật khẩu bị tính.
- `rateLimit.js` của TV3 (10 req/phút cho scam-check) hiện chỉ là TODO. Nên đếm theo `req.user.id` thay vì IP, vì nhiều người dùng chung một IP (mạng công ty, trường học).
- `ai-service/` (TV1): kiểm tra nó chạy ở đâu bằng `pm2 list` và `sudo ss -tlnp`. `AWS_LLM_API_URL` phải truy cập được từ EC2 của backend.
