import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, LoaderCircle, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import getErrorMessage from '../api/getErrorMessage';
import { validateOtp } from '../utils/authValidation';
import TextField from './TextField';

// Lỗi gắn với mã vừa nhập: hiện ngay dưới ô nhập. Lỗi khác hiện ở khung thông báo chung.
const FIELD_ERROR_CODES = ['OTP_INVALID', 'OTP_TOO_MANY_ATTEMPTS', 'OTP_EXPIRED'];

/**
 * Bước nhập mã OTP 6 số xác minh email khi đăng ký (docs/auth-spec.md mục 6).
 * pending: dữ liệu server trả ở bước 1 { email, expiresInSeconds, resendAfterSeconds }.
 * onVerify(otp): gọi API xác nhận; ném lỗi axios nếu thất bại.
 */
export default function OtpVerifyForm({ pending, onVerify, onBack, backLabel }) {
  const { resendOtp } = useAuth();
  const [otp, setOtp] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(pending.resendAfterSeconds ?? 60);
  const otpRef = useRef(null);

  useEffect(() => {
    otpRef.current?.focus();
  }, []);

  // Đếm ngược tới lúc được bấm "Gửi lại mã".
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const error = validateOtp(otp);
    setFieldError(error);
    setFormError('');
    setNotice('');
    if (error) return otpRef.current?.focus();

    setSubmitting(true);
    try {
      await onVerify(otp);
    } catch (err) {
      const message = getErrorMessage(err, 'Xác nhận không thành công. Vui lòng thử lại.');
      if (FIELD_ERROR_CODES.includes(err.response?.data?.code)) {
        setFieldError(message);
        setOtp('');
        otpRef.current?.focus();
      } else {
        setFormError(message);
      }
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;
    setResending(true);
    setFormError('');
    setNotice('');
    try {
      const data = await resendOtp(pending.email);
      setCooldown(data.resendAfterSeconds ?? 60);
      setOtp('');
      setFieldError('');
      setNotice('Đã gửi mã mới. Vui lòng kiểm tra hộp thư.');
      otpRef.current?.focus();
    } catch (err) {
      const retryAfter = err.response?.data?.retryAfterSeconds;
      if (typeof retryAfter === 'number') setCooldown(retryAfter);
      setFormError(getErrorMessage(err, 'Không gửi lại được mã. Vui lòng thử lại.'));
    } finally {
      setResending(false);
    }
  }

  function handleChange(event) {
    // Chỉ giữ chữ số, để dán "123 456" hay "123-456" vẫn được.
    setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
    if (fieldError) setFieldError('');
    if (formError) setFormError('');
  }

  const minutes = Math.max(1, Math.round((pending.expiresInSeconds ?? 300) / 60));

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex gap-3 rounded-xl border border-brand-border bg-brand-soft p-3 text-sm leading-relaxed text-slate-900">
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-hover" aria-hidden="true" />
        <p>
          Mã gồm 6 chữ số đã được gửi tới <span className="break-all font-semibold">{pending.email}</span>. Mã có
          hiệu lực trong {minutes} phút. Nếu không thấy, hãy kiểm tra thư mục Spam hoặc Quảng cáo.
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-xl border border-risk-high-border bg-risk-high-bg px-3 py-2 text-sm text-risk-high-text"
        >
          {formError}
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-risk-low-border bg-risk-low-bg px-3 py-2 text-sm text-risk-low-text">
          {notice}
        </p>
      )}

      <TextField
        id="register-otp"
        label="Mã xác nhận"
        hint="Không chia sẻ mã này với bất kỳ ai."
        inputRef={otpRef}
        value={otp}
        onChange={handleChange}
        error={fieldError}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        className={`h-14 w-full rounded-xl border bg-blush-50 px-3 text-center font-mono text-2xl font-semibold tracking-[0.5em] text-plum-900 transition-[background-color,border-color,box-shadow] duration-200 focus:border-brand-primary focus:bg-white focus:shadow-[0_0_0_4px_rgb(216_45_139/0.12)] ${
          fieldError ? 'border-risk-high-accent' : 'border-slate-200'
        }`}
      />

      <button
        type="submit"
        disabled={submitting}
        className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl btn-brand px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitting ? 'Đang xác nhận...' : 'Xác nhận'}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-600 transition-colors duration-200 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {backLabel}
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-primary transition-colors duration-200 hover:text-brand-hover disabled:cursor-not-allowed disabled:text-slate-500"
        >
          {resending && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {resending ? 'Đang gửi...' : cooldown > 0 ? `Gửi lại mã sau ${cooldown} giây` : 'Gửi lại mã'}
        </button>
      </div>
    </form>
  );
}
