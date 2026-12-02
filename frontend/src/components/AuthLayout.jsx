import { GraduationCap, QrCode, ShieldCheck } from 'lucide-react';
import Logo from './Logo';
import GlossyShield from './decor/GlossyShield';
import PulseRings from './decor/PulseRings';

const FEATURES = [
  { title: 'Kiểm tra lừa đảo', text: 'AI chấm điểm rủi ro cuộc trò chuyện.', Icon: ShieldCheck },
  { title: 'Giải mã VietQR', text: 'Xem rõ ngân hàng, số tài khoản, số tiền.', Icon: QrCode },
  { title: 'Luyện tập', text: 'Trò chuyện thử với nhân vật do AI đóng vai.', Icon: GraduationCap },
];

// Khung chung cho trang Đăng nhập và Đăng ký: phần giới thiệu trên nền mận đậm bên trái, thẻ form trắng bên phải.
// Phần giới thiệu không có heading, link hay ô nhập để h1 của form luôn là tiêu đề duy nhất.
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="bg-plum-hero relative min-h-screen overflow-hidden text-white">
      <div className="bg-dots-glow pointer-events-none absolute inset-0" aria-hidden="true" />

      <main className="relative mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-12">
        <div className="min-w-0 animate-rise-in">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Logo className="h-11 w-11 shrink-0" />
              <p className="text-2xl font-extrabold tracking-tight">
                Aegis<span className="text-gradient-warm">AI</span>
              </p>
            </div>
            <GlossyShield className="h-20 w-auto shrink-0 lg:hidden" />
          </div>

          <p className="mt-8 text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl lg:mt-12">
            <span className="block text-white">Nhắn tin an toàn,</span>
            <span className="text-gradient-warm block pb-1">có AI đồng hành.</span>
          </p>

          <p className="mt-5 max-w-md text-base leading-relaxed text-plum-100">
            AegisAI giúp bạn nhận ra dấu hiệu lừa đảo trong tin nhắn, mã QR và đường link. AI chỉ phân tích khi bạn bấm
            yêu cầu.
          </p>

          <ul className="mt-8 hidden gap-3 sm:grid sm:grid-cols-3">
            {FEATURES.map(({ title: featureTitle, text, Icon }) => (
              <li
                key={featureTitle}
                className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm transition-colors duration-200 hover:border-white/25 hover:bg-white/10"
              >
                <span className="avatar-brand flex h-9 w-9 items-center justify-center rounded-xl">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-bold text-white">{featureTitle}</p>
                <p className="mt-1 text-xs leading-relaxed text-plum-200">{text}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative w-full max-w-md min-w-0 justify-self-center lg:justify-self-end">
          <PulseRings className="absolute top-1/2 left-1/2 hidden w-[165%] max-w-none -translate-x-1/2 -translate-y-1/2 text-plum-100 lg:block" />
          <GlossyShield className="absolute -top-24 -right-20 z-20 hidden h-40 w-auto lg:block" />

          <div className="relative z-10 animate-rise-in rounded-3xl border border-white/70 bg-white p-6 text-slate-900 shadow-[0_32px_80px_-28px_rgb(216_45_139/0.65)] sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight text-plum-900">{title}</h1>
            {subtitle && <p className="mt-1 text-sm leading-relaxed text-slate-600">{subtitle}</p>}
            <div className="mt-6">{children}</div>
            {footer && (
              <p className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600">{footer}</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
