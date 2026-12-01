# UI/UX & Frontend Architecture Specification (`ui-ux-spec.md`)

Tài liệu này mô tả chi tiết cấu trúc **Frontend (React + Vite + TailwindCSS)** để các thành viên triển khai đồng bộ mà không xung đột giao diện.

## 1. Theme chủ đạo & Hệ thống màu sắc
- **Theme chủ đạo toàn dự án được quy định tại:** [`docs/theme.md`](theme.md).
- AI Agent và Frontend Developer bắt buộc đọc [`docs/theme.md`](theme.md) kết hợp với bộ UI/UX Skills trong `/skills/ui-ux-pro-max/.claude/skills/` trước khi tạo hoặc sửa component.

## 2. Cấu trúc Routing (`client/src/App.jsx`)

| Route | Page Component | Quyền truy cập | Mô tả |
|---|---|---|---|
| `/login` | `LoginPage.jsx` | Public (Redirect `/` nếu đã login) | Form đăng nhập |
| `/register` | `RegisterPage.jsx` | Public (Redirect `/` nếu đã login) | Form đăng ký |
| `/` | `ChatPage.jsx` | `ProtectedRoute` (Đã đăng nhập) | Giao diện Chat 1-1 chính + Kiểm tra lừa đảo |
| `/history` | `HistoryPage.jsx` | `ProtectedRoute` | Lịch sử các lần kiểm tra AI & Feedback |
| `/tips` | `TipsPage.jsx` | `ProtectedRoute` | Trang mẹo phòng chống lừa đảo tại VN |
| `/practice` | `PracticePage.jsx` | `ProtectedRoute` + `UserRoute` | Luyện tập nhận biết lừa đảo với nhân vật AI đóng vai |
| `/admin` | `AdminPage.jsx` | `AdminRoute` (`user.role === 'admin'`) | Xem tài khoản bị report nhiều & duyệt Blacklist |

> [!IMPORTANT]
> **Dành cho AI Agent của TV1 và TV3 — gắn trang của bạn vào Router:**
> Trong `frontend/src/App.jsx`, các route `/history`, `/tips` và `/admin` hiện trỏ tới `<PlaceholderPage title="..." />` (trang giữ chỗ do TV2 tạo) vì trang thật chưa có. Khi hoàn thành trang của mình, hãy sửa **đúng dòng route tương ứng** trong `App.jsx`:
> 1. Thêm `import XxxPage from './pages/XxxPage';` ở đầu file (trang phải có `export default`).
> 2. Đổi `element={<PlaceholderPage title="..." />}` của route đó thành `element={<XxxPage />}`.
>
> Phân công: **TV1** sửa `/history` (`HistoryPage`) và `/tips` (`TipsPage`); **TV3** sửa `/admin` (`AdminPage`, giữ nguyên route nằm trong `<AdminRoute />`).
> Không sửa các phần còn lại của `App.jsx`, `RouteGuards.jsx`, `Navbar.jsx`, `AuthContext.jsx`, `axiosInstance.js` (thuộc TV2). Cần thay đổi thì báo TV2. Gọi API luôn qua `axiosInstance` và lấy người dùng hiện tại bằng `useAuth()`.

## 3. Cây Component & Trách nhiệm chi tiết

### 3.1. `Navbar.jsx` (Dùng chung cho các trang đã đăng nhập)
- Chiều cao cố định `h-14`, nền `bg-white border-b border-slate-200`.
- Trái: Logo SVG (`components/Logo.jsx`: khiên hồng chứa trái đào, vòng quỹ đạo, ngôi sao; flat art, không gradient) + chữ **AegisAI** (màu `#D82D8B`). Favicon dùng cùng hình vẽ tại `frontend/public/favicon.svg`.
- Giữa: các link điều hướng. User thường thấy **Tin nhắn**, **Lịch sử**, **Mẹo an toàn**, **Luyện tập**; **Quản trị** chỉ hiện khi `user.role === 'admin'` (admin không thấy 4 link của user).
- Phải: Tên `user.username` + nút **Đăng xuất**.

### 3.2. `ChatPage.jsx` & `ChatWindow.jsx`
- **Sidebar trái (`w-80` trên desktop, ẩn/hiện toggle trên mobile):**
  - Ô tìm kiếm nhanh theo `username`.
  - Danh sách user: hiển thị Avatar chữ cái đầu, `username`, badge đỏ **"Cảnh báo"** nếu `isFlagged === true`, badge xám **"Đã chặn"** nếu `isBlockedByMe === true`.
- **Header `ChatWindow`:**
  - Tên đối phương + trạng thái.
  - 3 nút hành động bên phải:
    1. **"Kiểm tra lừa đảo"** (nút chính màu `#D82D8B`, icon Sparkles/Shield).
    2. **"Báo cáo"** (nút viền xám, icon Flag).
    3. **"Chặn"** / **"Bỏ chặn"** (nút đỏ nhạt nếu chưa chặn).
- **Flagged Banner:** Nếu đối phương có `isFlagged === true`, hiển thị thanh cảnh báo cố định ngay dưới Header: *"Tài khoản này đã bị nhiều người dùng báo cáo. Hãy thận trọng khi giao dịch."*

### 3.3. `ScamResultModal.jsx` & `ClarificationStepper.jsx`
- **Header Modal:** Thanh điểm rủi ro `0 - 100` + Badge mức độ (`Thấp` Xanh / `Trung bình` Vàng / `Cao` Đỏ) + `scamType`.
- **Thân Modal:**
  - Danh sách `suspiciousSigns`: mỗi mục hiển thị trích dẫn tin nhắn (`quote`) in nghiêng trong khung xám + giải thích (`explanation`).
  - Danh sách `advice`: các gạch đầu dòng hành động cụ thể.
  - Nếu `riskLevel === 'medium'` và `suggestedQuestions` có ít nhất 1 câu → nhúng `ClarificationStepper.jsx`, hiển thị khối **"Gợi ý câu hỏi kiểm chứng đối phương"** (nền `bg-risk-medium-bg`, viền `border-risk-medium-border`):
    - Hướng dẫn ngay dưới tiêu đề: *"Chọn một câu hỏi để nhắn cho đối phương. Sau khi họ trả lời, hãy bấm “Kiểm tra lừa đảo” lại để AI đánh giá chính xác hơn."*
    - Danh sách tối đa 3 câu hỏi do AI sinh theo ngữ cảnh hội thoại. Mỗi câu nằm trong thẻ trắng, kèm 2 nút (vùng chạm tối thiểu 44×44px):
      1. **"Điền vào ô chat"** (nút nhấn nhẹ `bg-brand-soft text-brand-hover border-brand-border`, icon `PencilLine`): đóng `ScamResultModal`, điền câu hỏi vào ô nhập tin nhắn của `ChatWindow` (thay nội dung đang soạn), focus ô nhập và đặt con trỏ ở cuối. Hệ thống **không** tự gửi tin; người dùng sửa nhẹ hoặc bấm Gửi.
      2. Nút icon **"Sao chép"** (icon `Copy`, `aria-label` chứa nội dung câu hỏi): ghi câu hỏi vào clipboard, đổi icon thành dấu tích (`Check`) trong 2 giây và thông báo cho trình đọc màn hình. Clipboard lỗi → hiện dòng lỗi *"Không thể sao chép tự động. Hãy chọn câu hỏi và sao chép thủ công."*
    - Khi cuộc trò chuyện bị chặn (ô nhập bị khóa), `ChatWindow` không truyền `onUseQuestion` nên chỉ còn nút **"Sao chép"**.
    - Mức `low` / `high`, hoặc `medium` nhưng không có câu hỏi (AI lỗi, đang dùng bộ lọc kỹ thuật) → không hiện khối này.
    - Không còn nút `Có` / `Không` / `Không chắc`, nút `Gửi câu trả lời xác minh` và dòng `scoreChangeReason`. Điểm chỉ thay đổi khi người dùng bấm **"Kiểm tra lừa đảo"** lại (tạo lượt kiểm tra mới, xem `ai-scam-detection-spec.md` mục 3.3).
  - **Luồng dữ liệu:** `ChatWindow` truyền `onUseQuestion` → `ChatSafetyActions` (đóng modal rồi gọi `onUseQuestion(question)`) → `ScamResultModal` → `ClarificationStepper`.
- **Footer Modal:**
  - Dòng lưu ý bắt buộc (`text-xs text-slate-500`): *"Lưu ý: Kết quả chỉ mang tính tham khảo của AI, không thay thế kết luận của cơ quan chức năng hoặc ngân hàng."*
  - Nếu `riskLevel === 'high'`: Hiện nút **"Chặn & Báo cáo ngay"** và nút **"Tôi đã kiểm tra và vẫn muốn tiếp tục"** (bị `disabled` trong 3 giây đầu kèm đếm ngược `3s... 2s... 1s...`).
  - Nút đánh giá AI: **"Kết quả này có chính xác?"** (`Đúng` / `Sai`).

### 3.4. Practice Mode (`PracticePage.jsx`)
Route `/practice`, chỉ user thường. Ba màn trong cùng một trang: chọn bối cảnh, chat luyện tập, tổng kết. Nghiệp vụ: `practice-mode-spec.md`.
- **Chọn bối cảnh:** tiêu đề **"Luyện tập nhận biết lừa đảo"**; khối **"Trước khi bắt đầu"** (3 dòng: tin nhắn được gửi tới AI; không nhập OTP, mật khẩu, số tài khoản hay thông tin cá nhân thật, dãy số dài tự động bị che; link và số tài khoản trong cuộc trò chuyện là dữ liệu giả lập); nhóm radio gồm 4 bối cảnh và **"Ngẫu nhiên"**; nút **"Đồng ý và bắt đầu"** (`disabled` tới khi chọn). Có đủ trạng thái đang tải ("Đang tải các bối cảnh luyện tập..."), lỗi ("Không tải được các bối cảnh luyện tập." kèm nút **Thử lại**).
- **Chat:** dải nhãn cố định **"CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập"**; header có tên nhân vật, **"Lượt n/10"**, nút **"Gửi nhận định"** và **"Chọn bối cảnh khác"**; bong bóng dùng lại `MessageBubble`; khi chờ hiện "{tên} đang soạn tin..."; hết lượt thì khóa ô nhập và hiện "Bạn đã dùng hết 10 lượt nhắn. Hãy gửi nhận định của bạn."
- **Hộp thoại nhận định:** "Bạn nhận định thế nào về người này?" với hai lựa chọn **"Khả năng lừa đảo"** và **"Khả năng không lừa đảo"**; nút **"Gửi nhận định"** bị `disabled` tới khi đã chọn.
- **Tổng kết:** "Bạn nhận định chính xác!" hoặc "Chưa chính xác"; so sánh lựa chọn và đáp án; huy hiệu **"Kịch bản lừa đảo"** / **"Người bình thường"** tô màu theo mức rủi ro (không tô theo đúng/sai); diễn biến cuộc trò chuyện với dấu hiệu dưới từng tin của nhân vật; mục **"Dấu hiệu cần nhớ"** và **"Bài học rút ra"**; nút **"Luyện tập lượt mới"** và **"Xem mẹo an toàn"**.

## 4. Các trạng thái UI bắt buộc (States)
1. **Loading State:** Spinner + text *"Đang phân tích hội thoại & giải mã QR..."* khi chờ AWS LLM.
2. **Empty State:** Minh họa + text *"Chọn một cuộc trò chuyện để bắt đầu"* khi chưa chọn ai ở `ChatPage`.
3. **Blocked State:** Khóa ô nhập tin nhắn và nút gửi ảnh, hiển thị thanh thông báo: *"Cuộc trò chuyện này đã bị chặn."*
4. **Error Toast:** Hiển thị thông báo lỗi tiếng Việt rõ ràng khi mất mạng, upload ảnh sai định dạng, hoặc gọi API thất bại.
   - Triển khai bằng toast dùng chung: `ToastProvider` và `useToast()` trong `frontend/src/context/ToastContext.jsx` (đã gắn trong `AppLayout`). Toast hiện ở giữa phía trên, dưới Navbar. Mất mạng và có mạng lại do `NetworkStatusToasts` báo.
   - Lỗi gắn với một form (Login, Register) hoặc có nút "Thử lại" (tải danh sách, tải lịch sử) vẫn hiện ngay tại chỗ, không đi qua toast.
