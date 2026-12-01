import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import getErrorMessage from '../api/getErrorMessage';
import {
  validateConfirmPassword,
  validateEmail,
  validateRegisterPassword,
  validateRegisterUsername,
} from '../utils/authValidation';
import AuthLayout from '../components/AuthLayout';
import TextField from '../components/TextField';
import PasswordField from '../components/PasswordField';
import OtpVerifyForm from '../components/OtpVerifyForm';

const footer = (
  <>
    Đã có tài khoản?{' '}
    <Link to="/login" className="font-semibold text-brand-primary hover:text-brand-hover">
      Đăng nhập
    </Link>
  </>
);

// Bước 1: tên người dùng, email, mật khẩu. Bước 2: mã OTP gửi về email, đúng mã thì tạo tài khoản và đăng nhập.
export default function RegisterPage() {
  const { register, verifyRegister } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pending, setPending] = useState(null);
  const usernameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {
      username: validateRegisterUsername(username),
      email: validateEmail(email),
      password: validateRegisterPassword(password),
      confirm: validateConfirmPassword(password, confirm),
    };
    setErrors(nextErrors);
    setServerError('');
    if (nextErrors.username) return usernameRef.current?.focus();
    if (nextErrors.email) return emailRef.current?.focus();
    if (nextErrors.password) return passwordRef.current?.focus();
    if (nextErrors.confirm) return confirmRef.current?.focus();

    setSubmitting(true);
    try {
      // Ô nhập lại mật khẩu chỉ kiểm tra ở client, không gửi lên server.
      setPending(await register(username.trim(), email.trim(), password));
    } catch (error) {
      const message = getErrorMessage(error, 'Đăng ký không thành công. Vui lòng thử lại.');
      if (error.response?.status === 409) {
        setErrors({ username: message });
        usernameRef.current?.focus();
      } else {
        setServerError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Tên hoặc email bị người khác dùng trong lúc chờ nhập mã: quay về form, báo lỗi dưới ô tương ứng.
  async function handleVerify(otp) {
    try {
      await verifyRegister(pending.email, otp);
    } catch (error) {
      if (error.response?.status !== 409) throw error;
      const field = error.response.data?.code === 'EMAIL_TAKEN' ? 'email' : 'username';
      setPending(null);
      setErrors({ [field]: getErrorMessage(error) });
      setTimeout(() => (field === 'email' ? emailRef : usernameRef).current?.focus(), 0);
    }
  }

  function handleBack() {
    setPending(null);
    setTimeout(() => emailRef.current?.focus(), 0);
  }

  function handleChange(setter, field) {
    return (event) => {
      setter(event.target.value);
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
      if (serverError) setServerError('');
    };
  }

  if (pending) {
    return (
      <AuthLayout title="Xác nhận email" subtitle="Nhập mã để hoàn tất tạo tài khoản." footer={footer}>
        <OtpVerifyForm
          pending={pending}
          purpose="register"
          onVerify={handleVerify}
          onBack={handleBack}
          backLabel="Đổi thông tin"
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Tạo tài khoản" subtitle="Đăng ký miễn phí để bắt đầu trò chuyện an toàn hơn." footer={footer}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-risk-high-border bg-risk-high-bg px-3 py-2 text-sm text-risk-high-text"
          >
            {serverError}
          </div>
        )}

        <TextField
          id="register-username"
          label="Tên người dùng"
          hint="Tên hiển thị với người khác. 3 đến 30 ký tự: chữ không dấu, số hoặc dấu gạch dưới (_)."
          inputRef={usernameRef}
          value={username}
          onChange={handleChange(setUsername, 'username')}
          error={errors.username}
          autoComplete="nickname"
          autoCapitalize="none"
          spellCheck={false}
        />

        <TextField
          id="register-email"
          label="Email"
          type="email"
          hint="Dùng để nhận mã xác nhận và để đăng nhập."
          inputRef={emailRef}
          value={email}
          onChange={handleChange(setEmail, 'email')}
          error={errors.email}
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
        />

        <PasswordField
          id="register-password"
          label="Mật khẩu"
          hint="Ít nhất 6 ký tự."
          inputRef={passwordRef}
          value={password}
          onChange={handleChange(setPassword, 'password')}
          error={errors.password}
          autoComplete="new-password"
        />

        <PasswordField
          id="register-confirm"
          label="Nhập lại mật khẩu"
          inputRef={confirmRef}
          value={confirm}
          onChange={handleChange(setConfirm, 'confirm')}
          error={errors.confirm}
          autoComplete="new-password"
        />

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Đang gửi mã xác nhận...' : 'Đăng ký'}
        </button>
      </form>
    </AuthLayout>
  );
}
