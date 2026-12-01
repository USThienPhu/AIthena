import { Bot, KeyRound, Link2, LoaderCircle, LockKeyhole, MessageSquareText, Shuffle } from 'lucide-react';
import PageHeader from './PageHeader';
import GlossyShield from './decor/GlossyShield';

const NOTICE_ITEMS = [
  { text: 'Tin nhắn bạn gửi trong phần luyện tập sẽ được gửi tới AI để tạo câu trả lời.', Icon: MessageSquareText },
  {
    text: 'Không nhập mã OTP, mật khẩu, số tài khoản hay thông tin cá nhân thật. Dãy số dài sẽ được tự động che.',
    Icon: KeyRound,
  },
  { text: 'Mọi link và số tài khoản trong cuộc trò chuyện đều là dữ liệu giả lập.', Icon: Link2 },
];

/**
 * Màn mở đầu phần luyện tập (docs/practice-mode-spec.md mục 5). Người dùng không chọn kịch bản:
 * mỗi lần bắt đầu hệ thống chọn ngẫu nhiên, nên không ai biết trước đáp án.
 * Props: starting, onStart().
 */
export default function PracticeIntro({ starting = false, onStart }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <PageHeader
        eyebrow="Chế độ mô phỏng"
        title="Luyện tập nhận biết lừa đảo"
        description={
          'Trò chuyện với một nhân vật do AI đóng vai. Mỗi lần bắt đầu, nhân vật được chọn ngẫu nhiên: có thể là kẻ lừa đảo hoặc chỉ là người bình thường. Khi đã có nhận định, hãy bấm "Gửi nhận định".'
        }
        art={<GlossyShield className="h-32 w-auto" />}
      />

      {/* Thẻ giới thiệu: nền trắng, vạch gradient hồng → cam bên trái. */}
      <div className="relative mt-8 animate-rise-in overflow-hidden rounded-2xl border border-brand-border/70 bg-white/95 py-5 pr-5 pl-7 shadow-card sm:pr-6">
        <span className="bg-gradient-warm absolute inset-y-0 left-0 w-1.5" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="avatar-brand flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold text-plum-900">Một nhân vật bí ẩn do AI đóng vai</p>
              <p className="mt-0.5 text-sm text-slate-600">
                Đọc kỹ từng tin nhắn, đặt câu hỏi kiểm chứng rồi đưa ra nhận định.
              </p>
            </div>
          </div>
          <p className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
            <Shuffle className="h-3.5 w-3.5 text-brand-hover" aria-hidden="true" />
            Kịch bản ngẫu nhiên mỗi lượt
          </p>
        </div>
      </div>

      <section className="mt-8" aria-labelledby="practice-notice">
        <h2 id="practice-notice" className="flex items-center gap-2 text-base font-bold text-plum-900">
          <LockKeyhole className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          Trước khi bắt đầu
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {NOTICE_ITEMS.map(({ text, Icon }) => (
            <li
              key={text}
              className="flex gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-border hover:shadow-lift sm:flex-col"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-hover">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <p className="text-sm leading-relaxed text-slate-700">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-8 flex justify-end">
        <button
          type="button"
          onClick={() => onStart?.()}
          disabled={starting}
          className="btn-brand flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {starting ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Đang chuẩn bị cuộc trò chuyện...
            </>
          ) : (
            'Đồng ý và bắt đầu'
          )}
        </button>
      </div>
    </div>
  );
}
