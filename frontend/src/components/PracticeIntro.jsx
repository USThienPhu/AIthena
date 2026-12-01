import { GraduationCap, LoaderCircle, LockKeyhole } from 'lucide-react';

const NOTICE_ITEMS = [
  'Tin nhắn bạn gửi trong phần luyện tập sẽ được gửi tới AI để tạo câu trả lời.',
  'Không nhập mã OTP, mật khẩu, số tài khoản hay thông tin cá nhân thật. Dãy số dài sẽ được tự động che.',
  'Mọi link và số tài khoản trong cuộc trò chuyện đều là dữ liệu giả lập.',
];

/**
 * Màn mở đầu phần luyện tập (docs/practice-mode-spec.md mục 5). Người dùng không chọn kịch bản:
 * mỗi lần bắt đầu hệ thống chọn ngẫu nhiên, nên không ai biết trước đáp án.
 * Props: starting, onStart().
 */
export default function PracticeIntro({ starting = false, onStart }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-primary">
          <GraduationCap className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Luyện tập nhận biết lừa đảo</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Trò chuyện với một nhân vật do AI đóng vai. Mỗi lần bắt đầu, nhân vật được chọn ngẫu nhiên: có thể là kẻ
            lừa đảo hoặc chỉ là người bình thường. Khi đã có nhận định, hãy bấm &quot;Gửi nhận định&quot;.
          </p>
        </div>
      </div>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4" aria-labelledby="practice-notice">
        <h2 id="practice-notice" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <LockKeyhole className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          Trước khi bắt đầu
        </h2>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
          {NOTICE_ITEMS.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      </section>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={() => onStart?.()}
          disabled={starting}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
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
