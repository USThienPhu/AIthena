import { describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi as baseMockApi } from './test/mockApi';
import { ADMIN, USER, renderApp, seedSession } from './test/renderApp';

// ChatPage mở socket thật khi hiển thị; test điều hướng không cần kết nối mạng nên dùng bản giả.
vi.mock('./hooks/useChatSocket', () => ({
  default: () => ({ status: 'connected', sendMessage: () => true }),
}));

// ChatPage luôn gọi GET /users khi hiển thị, nên mọi test đều có sẵn route này (danh sách rỗng).
const mockApi = (routes) => baseMockApi({ 'GET /users': () => ({ data: [] }), ...routes });

const ERR_LOGIN = { message: 'Sai email hoặc mật khẩu.', code: 'INVALID_CREDENTIALS' };
const otpPending = (email) => ({
  status: 202,
  data: { otpRequired: true, email, expiresInSeconds: 300, resendAfterSeconds: 60 },
});

async function fillLogin(email, password) {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Mật khẩu'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

async function fillOtp(otp) {
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), otp);
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
}

describe('Điều hướng và phân quyền', () => {
  it('chưa đăng nhập vào "/" thì chuyển về trang đăng nhập', async () => {
    mockApi({});
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('đã đăng nhập vào "/" thấy empty state và Navbar có tên người dùng', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/');

    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
    const nav = screen.getByRole('banner');
    expect(within(nav).getByText('demo_user')).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Đăng xuất/ })).toBeInTheDocument();
  });

  it('đã đăng nhập: mất mạng thì hiện toast cảnh báo, có mạng lại thì báo đã kết nối lại', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' });

    act(() => window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối mạng.');

    act(() => window.dispatchEvent(new Event('online')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Đã kết nối mạng trở lại.');
  });

  it('trong lúc xác thực phiên đã lưu hiện trạng thái đang tải, chưa bị đá về /login', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => new Promise((resolve) => setTimeout(() => resolve({ data: USER }), 50)) });
    renderApp('/history');

    expect(screen.getByRole('status')).toHaveTextContent('Đang tải...');
    expect(await screen.findByRole('heading', { name: 'Lịch sử kiểm tra' })).toBeInTheDocument();
  });

  it('user thường không thấy link Quản trị trên Navbar', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/');
    await screen.findByRole('banner');

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).getByRole('link', { name: 'Tin nhắn' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Lịch sử' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Mẹo an toàn' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Luyện tập' })).toHaveAttribute('href', '/practice');
    expect(within(nav).queryByRole('link', { name: 'Quản trị' })).not.toBeInTheDocument();
  });

  it('route /practice hiển thị trang Luyện tập cho user thường', async () => {
    seedSession(USER);
    mockApi({
      'GET /auth/me': () => ({ data: USER }),
    });
    renderApp('/practice');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Luyện tập nhận biết lừa đảo' })
    ).toBeInTheDocument();
  });

  it('admin không thấy link Luyện tập và bị chuyển khỏi /practice', async () => {
    seedSession(ADMIN);
    mockApi({
      'GET /auth/me': () => ({ data: ADMIN }),
      'GET /admin/overview': () => ({ data: { flaggedUsers: [], recentReports: [], blacklist: [] } }),
    });
    renderApp('/practice');
    expect(await screen.findByRole('heading', { name: 'Quản trị' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).queryByRole('link', { name: 'Luyện tập' })).not.toBeInTheDocument();
  });

  it('user thường vào /admin bị báo không có quyền', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/admin');

    expect(
      await screen.findByRole('heading', { name: 'Bạn không có quyền truy cập.' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về trang tin nhắn' })).toHaveAttribute('href', '/');
  });

  it('admin thấy link Quản trị và vào được /admin', async () => {
    seedSession(ADMIN);
    mockApi({
      'GET /auth/me': () => ({ data: ADMIN }),
      'GET /admin/overview': () => ({ data: { flaggedUsers: [], recentReports: [], blacklist: [] } }),
    });
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Quản trị' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).getByRole('link', { name: 'Quản trị' })).toBeInTheDocument();
  });

  it('route /history hiển thị trang Lịch sử kiểm tra', async () => {
    seedSession(USER);
    mockApi({
      'GET /auth/me': () => ({ data: USER }),
      'GET /scam-check/history': () => ({ data: [] }),
    });
    renderApp('/history');
    expect(await screen.findByRole('heading', { level: 1, name: 'Lịch sử kiểm tra' })).toBeInTheDocument();
    expect(await screen.findByText('Bạn chưa thực hiện lần kiểm tra nào.')).toBeInTheDocument();
  });

  it('route /tips hiển thị trang Mẹo an toàn', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/tips');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mẹo an toàn' })).toBeInTheDocument();
    expect(screen.queryByText('Tính năng này đang được phát triển.')).not.toBeInTheDocument();
  });

  it('đã đăng nhập mà vào /login thì chuyển về "/"', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/login');
    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
  });

  it('đường dẫn không tồn tại chuyển về "/"', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/khong-co-trang-nay');
    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
  });

  it('token hết hạn khi mở lại trang: bị chuyển về đăng nhập', async () => {
    seedSession(USER, 'tok-het-han');
    mockApi({ 'GET /auth/me': () => ({ status: 401, data: { message: 'Hết hạn' } }) });
    renderApp('/history');
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(localStorage.getItem('aegisai_token')).toBeNull();
  });

  it('đăng xuất đưa về trang đăng nhập và xóa phiên', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/');
    await screen.findByRole('banner');

    await userEvent.click(within(screen.getByRole('banner')).getAllByRole('button', { name: /Đăng xuất/ })[0]);

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(localStorage.getItem('aegisai_token')).toBeNull();
  });

  it('menu di động mở/đóng bằng nút và có aria-expanded', async () => {
    seedSession(USER);
    mockApi({ 'GET /auth/me': () => ({ data: USER }) });
    renderApp('/');
    const toggle = await screen.findByRole('button', { name: 'Mở menu' });

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Đóng menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Điều hướng chính (di động)' })).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Điều hướng chính (di động)' })).not.toBeInTheDocument();
  });
});

describe('Trang đăng nhập', () => {
  it('đúng email + mật khẩu: chuyển sang bước nhập mã, nhập đúng mã thì lưu JWT và vào trang chat', async () => {
    const calls = mockApi({
      'POST /auth/login': () => otpPending('a@gmail.com'),
      'POST /auth/login/verify': () => ({ data: { token: 'jwt-123', user: USER } }),
    });
    renderApp('/login');

    await fillLogin('  A@gmail.com ', 'password123');

    expect(await screen.findByRole('heading', { name: 'Nhập mã đăng nhập' })).toBeInTheDocument();
    expect(screen.getByText('a@gmail.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Mã xác nhận')).toHaveFocus();
    expect(screen.getByLabelText('Mã xác nhận')).toHaveAttribute('autocomplete', 'one-time-code');
    expect(localStorage.getItem('aegisai_token')).toBeNull();

    await fillOtp('123 456');

    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
    expect(calls[0].body).toEqual({ email: 'A@gmail.com', password: 'password123' });
    expect(calls[1].body).toEqual({ email: 'a@gmail.com', otp: '123456' });
    expect(localStorage.getItem('aegisai_token')).toBe('jwt-123');
  });

  it('tài khoản demo (server trả token ngay): vào thẳng trang chat, không hỏi mã', async () => {
    mockApi({ 'POST /auth/login': () => ({ data: { token: 'jwt-demo', user: USER } }) });
    renderApp('/login');

    await fillLogin('demo_user@example.com', '123456');

    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
    expect(localStorage.getItem('aegisai_token')).toBe('jwt-demo');
  });

  it('sai mã: lỗi hiện dưới ô nhập mã, ô được xóa để nhập lại', async () => {
    mockApi({
      'POST /auth/login': () => otpPending('a@gmail.com'),
      'POST /auth/login/verify': () => ({
        status: 400,
        data: { message: 'Mã xác nhận không đúng. Bạn còn 4 lần thử.', code: 'OTP_INVALID' },
      }),
    });
    renderApp('/login');
    await fillLogin('a@gmail.com', 'password123');

    await fillOtp('000000');

    expect(await screen.findByText('Mã xác nhận không đúng. Bạn còn 4 lần thử.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mã xác nhận')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Mã xác nhận')).toHaveValue('');
    expect(localStorage.getItem('aegisai_token')).toBeNull();
  });

  it('mã chưa đủ 6 số: báo lỗi và không gọi server', async () => {
    const calls = mockApi({ 'POST /auth/login': () => otpPending('a@gmail.com') });
    renderApp('/login');
    await fillLogin('a@gmail.com', 'password123');

    await fillOtp('12');

    expect(screen.getByText('Mã xác nhận gồm 6 chữ số.')).toBeInTheDocument();
    expect(calls).toHaveLength(1);
  });

  it('nút Gửi lại mã bị khóa và đếm ngược trong 60 giây đầu', async () => {
    mockApi({ 'POST /auth/login': () => otpPending('a@gmail.com') });
    renderApp('/login');
    await fillLogin('a@gmail.com', 'password123');

    expect(await screen.findByRole('button', { name: /^Gửi lại mã sau \d+ giây$/ })).toBeDisabled();
  });

  it('hết thời gian chờ thì gửi lại được mã và báo đã gửi', async () => {
    const calls = mockApi({
      'POST /auth/login': () => ({ ...otpPending('a@gmail.com'), data: { ...otpPending('a@gmail.com').data, resendAfterSeconds: 0 } }),
      'POST /auth/otp/resend': () => otpPending('a@gmail.com'),
    });
    renderApp('/login');
    await fillLogin('a@gmail.com', 'password123');

    await userEvent.click(await screen.findByRole('button', { name: 'Gửi lại mã' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Đã gửi mã mới. Vui lòng kiểm tra hộp thư.');
    expect(calls[1].body).toEqual({ email: 'a@gmail.com', purpose: 'login' });
    expect(screen.getByRole('button', { name: /^Gửi lại mã sau \d+ giây$/ })).toBeDisabled();
  });

  it('nút Quay lại đưa về form email + mật khẩu, giữ email đã nhập', async () => {
    mockApi({ 'POST /auth/login': () => otpPending('a@gmail.com') });
    renderApp('/login');
    await fillLogin('a@gmail.com', 'password123');

    await userEvent.click(await screen.findByRole('button', { name: 'Quay lại' }));

    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('a@gmail.com');
    expect(screen.getByLabelText('Mật khẩu')).toHaveValue('');
  });

  it('đăng nhập khi đang mở dở /history thì quay lại /history', async () => {
    mockApi({
      'POST /auth/login': () => otpPending('a@gmail.com'),
      'POST /auth/login/verify': () => ({ data: { token: 'jwt-123', user: USER } }),
    });
    renderApp('/history');
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    await fillLogin('a@gmail.com', 'password123');
    await fillOtp('123456');

    expect(await screen.findByRole('heading', { name: 'Lịch sử kiểm tra' })).toBeInTheDocument();
  });

  it('admin đăng nhập xong vào được /admin', async () => {
    mockApi({
      'POST /auth/login': () => ({ data: { token: 'jwt-admin', user: ADMIN } }),
      'GET /admin/overview': () => ({ data: { flaggedUsers: [], recentReports: [], blacklist: [] } }),
    });
    renderApp('/admin');
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    await fillLogin('admin@example.com', '123456');

    expect(await screen.findByRole('heading', { name: 'Quản trị' })).toBeInTheDocument();
  });

  it('sai thông tin: hiện thông báo của server, ở lại trang, không lưu token', async () => {
    mockApi({ 'POST /auth/login': () => ({ status: 401, data: ERR_LOGIN }) });
    renderApp('/login');

    await fillLogin('a@gmail.com', 'sai_mat_khau');

    expect(await screen.findByRole('alert')).toHaveTextContent('Sai email hoặc mật khẩu.');
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(localStorage.getItem('aegisai_token')).toBeNull();
    // Nút đăng nhập dùng lại được sau khi lỗi.
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
  });

  it('mất mạng: báo lỗi kết nối bằng tiếng Việt', async () => {
    mockApi({ 'POST /auth/login': () => ({ networkError: true }) });
    renderApp('/login');

    await fillLogin('a@gmail.com', 'password123');

    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối tới máy chủ.');
  });

  it('để trống: báo lỗi từng ô và không gọi server', async () => {
    const calls = mockApi({});
    renderApp('/login');

    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(screen.getByText('Vui lòng nhập email.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');

    await userEvent.type(screen.getByLabelText('Email'), 'abc');
    expect(screen.queryByText('Vui lòng nhập email.')).not.toBeInTheDocument();
  });

  it('email sai định dạng: báo lỗi, không gọi server', async () => {
    const calls = mockApi({});
    renderApp('/login');

    await fillLogin('demo_user', 'password123');

    expect(screen.getByText('Email không hợp lệ, ví dụ: ten@gmail.com.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('nút hiện/ẩn mật khẩu đổi kiểu ô nhập', async () => {
    mockApi({});
    renderApp('/login');
    const input = screen.getByLabelText('Mật khẩu');
    expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu (Mật khẩu)' }));
    expect(input).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu (Mật khẩu)' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('có link sang trang đăng ký', async () => {
    mockApi({});
    renderApp('/login');
    await userEvent.click(screen.getByRole('link', { name: 'Đăng ký' }));
    expect(await screen.findByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument();
  });
});

describe('Trang đăng ký', () => {
  async function fillRegister({
    username = 'nguyen_van_a',
    email = 'nguyen.a@gmail.com',
    password = 'password123',
    confirm = password,
  } = {}) {
    if (username) await userEvent.type(screen.getByLabelText('Tên người dùng'), username);
    if (email) await userEvent.type(screen.getByLabelText('Email'), email);
    if (password) await userEvent.type(screen.getByLabelText('Mật khẩu'), password);
    if (confirm) await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu'), confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
  }

  const CREATED = {
    status: 201,
    data: { token: 'jwt-moi', user: { id: 'u2', username: 'nguyen_van_a', role: 'user' } },
  };

  it('đăng ký đúng: gửi tên, email, mật khẩu (không gửi ô nhập lại), nhập mã rồi vào trang chat', async () => {
    const calls = mockApi({
      'POST /auth/register': () => otpPending('nguyen.a@gmail.com'),
      'POST /auth/register/verify': () => CREATED,
    });
    renderApp('/register');

    await fillRegister();

    expect(await screen.findByRole('heading', { name: 'Xác nhận email' })).toBeInTheDocument();
    expect(calls[0].body).toEqual({ username: 'nguyen_van_a', email: 'nguyen.a@gmail.com', password: 'password123' });
    expect(localStorage.getItem('aegisai_token')).toBeNull();

    await fillOtp('654321');

    expect(
      await screen.findByRole('heading', { name: 'Chọn một cuộc trò chuyện để bắt đầu' })
    ).toBeInTheDocument();
    expect(calls[1].body).toEqual({ email: 'nguyen.a@gmail.com', otp: '654321' });
    expect(localStorage.getItem('aegisai_token')).toBe('jwt-moi');
  });

  it('gửi lại mã đăng ký dùng purpose "register"', async () => {
    const calls = mockApi({
      'POST /auth/register': () => ({
        status: 202,
        data: { otpRequired: true, email: 'nguyen.a@gmail.com', expiresInSeconds: 300, resendAfterSeconds: 0 },
      }),
      'POST /auth/otp/resend': () => otpPending('nguyen.a@gmail.com'),
    });
    renderApp('/register');
    await fillRegister();

    await userEvent.click(await screen.findByRole('button', { name: 'Gửi lại mã' }));

    await screen.findByRole('status');
    expect(calls[1].body).toEqual({ email: 'nguyen.a@gmail.com', purpose: 'register' });
  });

  it('gửi lại mã quá sớm (429): hiện lỗi và đếm ngược theo server', async () => {
    mockApi({
      'POST /auth/register': () => ({
        status: 202,
        data: { otpRequired: true, email: 'nguyen.a@gmail.com', expiresInSeconds: 300, resendAfterSeconds: 0 },
      }),
      'POST /auth/otp/resend': () => ({
        status: 429,
        data: { message: 'Vui lòng đợi 30 giây rồi gửi lại mã.', code: 'OTP_COOLDOWN', retryAfterSeconds: 30 },
      }),
    });
    renderApp('/register');
    await fillRegister();

    await userEvent.click(await screen.findByRole('button', { name: 'Gửi lại mã' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng đợi 30 giây rồi gửi lại mã.');
    expect(screen.getByRole('button', { name: /^Gửi lại mã sau \d+ giây$/ })).toBeDisabled();
  });

  it('tên bị người khác lấy trong lúc nhập mã (409): quay về form, lỗi dưới ô tên người dùng', async () => {
    mockApi({
      'POST /auth/register': () => otpPending('nguyen.a@gmail.com'),
      'POST /auth/register/verify': () => ({
        status: 409,
        data: { message: 'Tên người dùng đã tồn tại. Vui lòng đăng ký lại với tên khác.', code: 'USERNAME_TAKEN' },
      }),
    });
    renderApp('/register');
    await fillRegister();
    await fillOtp('654321');

    expect(await screen.findByText('Tên người dùng đã tồn tại. Vui lòng đăng ký lại với tên khác.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tên người dùng')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveValue('nguyen.a@gmail.com');
  });

  it('nút Đổi thông tin đưa về form, giữ dữ liệu đã nhập', async () => {
    mockApi({ 'POST /auth/register': () => otpPending('nguyen.a@gmail.com') });
    renderApp('/register');
    await fillRegister();

    await userEvent.click(await screen.findByRole('button', { name: 'Đổi thông tin' }));

    expect(screen.getByRole('heading', { name: 'Tạo tài khoản' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tên người dùng')).toHaveValue('nguyen_van_a');
    expect(screen.getByLabelText('Email')).toHaveValue('nguyen.a@gmail.com');
  });

  it('báo lỗi validation bằng tiếng Việt và không gọi server', async () => {
    const calls = mockApi({});
    renderApp('/register');

    await fillRegister({ username: 'ab', password: '123', confirm: '123' });

    expect(screen.getByText(/^Tên người dùng gồm 3 đến 30 ký tự/)).toBeInTheDocument();
    expect(screen.getByLabelText('Tên người dùng')).toHaveFocus();
    expect(calls).toHaveLength(0);
  });

  it('email sai định dạng: lỗi dưới ô email, không gọi server', async () => {
    const calls = mockApi({});
    renderApp('/register');

    await fillRegister({ email: 'nguyen.a' });

    expect(screen.getByText('Email không hợp lệ, ví dụ: ten@gmail.com.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(calls).toHaveLength(0);
  });

  it('báo lỗi mật khẩu quá ngắn', async () => {
    mockApi({});
    renderApp('/register');
    await fillRegister({ username: 'nguyen_van_a', password: '12345', confirm: '12345' });
    expect(screen.getByText('Mật khẩu phải có ít nhất 6 ký tự.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mật khẩu')).toHaveFocus();
  });

  it('báo lỗi khi nhập lại mật khẩu không khớp', async () => {
    const calls = mockApi({});
    renderApp('/register');
    await fillRegister({ password: 'password123', confirm: 'password124' });
    expect(screen.getByText('Mật khẩu nhập lại không khớp.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('tên người dùng đã tồn tại (409): hiện lỗi ngay dưới ô tên người dùng', async () => {
    mockApi({
      'POST /auth/register': () => ({ status: 409, data: { message: 'Tên người dùng đã tồn tại.', code: 'USERNAME_TAKEN' } }),
    });
    renderApp('/register');

    await fillRegister();

    expect(await screen.findByText('Tên người dùng đã tồn tại.')).toBeInTheDocument();
    expect(screen.getByLabelText('Tên người dùng')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Tên người dùng')).toHaveFocus();
    expect(localStorage.getItem('aegisai_token')).toBeNull();
  });

  it('lỗi server khác hiện ở khung thông báo chung', async () => {
    mockApi({
      'POST /auth/register': () => ({ status: 500, data: { message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.' } }),
    });
    renderApp('/register');

    await fillRegister();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.')
    );
  });

  it('có link sang trang đăng nhập', async () => {
    mockApi({});
    renderApp('/register');
    await userEvent.click(screen.getByRole('link', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });
});
