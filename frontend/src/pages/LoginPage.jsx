import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import getErrorMessage from '../api/getErrorMessage';
import { validateEmail, validateLoginPassword } from '../utils/authValidation';
import AuthLayout from '../components/AuthLayout';
import TextField from '../components/TextField';
import PasswordField from '../components/PasswordField';
import OtpVerifyForm from '../components/OtpVerifyForm';

const footer = (
  <>
    Chưa có tài khoản?{' '}
    <Link to="/register" className="font-semibold text-brand-primary hover:text-brand-hover">
      Đăng ký
    </Link>
  </>
);

// Bước 1: email + mật khẩu. Bước 2: mã OTP gửi về email (tài khoản demo bỏ qua bước 2).
export default function LoginPage() {
  const { login, verifyLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pending, setPending] = useState(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  // Đăng nhập thành công thì AuthContext có user, PublicOnlyRoute tự chuyển về trang đang mở dở hoặc "/".
  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {
      email: validateEmail(email),
      password: validateLoginPassword(password),
    };
    setErrors(nextErrors);
    setServerError('');
    if (nextErrors.email) return emailRef.current?.focus();
    if (nextErrors.password) return passwordRef.current?.focus();

    setSubmitting(true);
    try {
      const otpStep = await login(email.trim(), password);
      if (otpStep) {
        setPending(otpStep);
        setSubmitting(false);
      }
    } catch (error) {
      setServerError(getErrorMessage(error, 'Đăng nhập không thành công. Vui lòng thử lại.'));
      setSubmitting(false);
    }
  }

  function handleBack() {
    setPending(null);
    setPassword('');
    // Đợi form bước 1 hiện lại rồi mới focus.
    setTimeout(() => passwordRef.current?.focus(), 0);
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
      <AuthLayout title="Nhập mã đăng nhập" subtitle="Bước cuối để xác nhận đúng là bạn đang đăng nhập." footer={footer}>
        <OtpVerifyForm
          pending={pending}
          purpose="login"
          onVerify={(otp) => verifyLogin(pending.email, otp)}
          onBack={handleBack}
          backLabel="Quay lại"
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Đăng nhập" subtitle="Đăng nhập để nhắn tin và kiểm tra lừa đảo bằng AI." footer={footer}>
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
          id="login-email"
          label="Email"
          type="email"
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
          id="login-password"
          label="Mật khẩu"
          inputRef={passwordRef}
          value={password}
          onChange={handleChange(setPassword, 'password')}
          error={errors.password}
          autoComplete="current-password"
        />

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
    </AuthLayout>
  );
}
