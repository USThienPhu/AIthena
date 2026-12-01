import { useState } from 'react';
import { GraduationCap, LoaderCircle, LockKeyhole, Shuffle } from 'lucide-react';

const RANDOM_TOPIC = {
  id: 'random',
  title: 'Ngẫu nhiên',
  description: 'Hệ thống chọn ngẫu nhiên một bối cảnh.',
};

const NOTICE_ITEMS = [
  'Tin nhắn bạn gửi trong phần luyện tập sẽ được gửi tới AI để tạo câu trả lời.',
  'Không nhập mã OTP, mật khẩu, số tài khoản hay thông tin cá nhân thật. Dãy số dài sẽ được tự động che.',
  'Mọi link và số tài khoản trong cuộc trò chuyện đều là dữ liệu giả lập.',
];

/**
 * Màn chọn bối cảnh luyện tập (docs/practice-mode-spec.md mục 5).
 * Props: topics, status ('loading' | 'ready' | 'error'), error, onRetry, starting, onStart(topicId).
 */
export default function PracticeTopicPicker({ topics = [], status, error = '', onRetry, starting = false, onStart }) {
  const [selected, setSelected] = useState('');
  const options = [...topics, RANDOM_TOPIC];

  function renderTopics() {
    if (status === 'loading') {
      return (
        <p role="status" className="flex items-center gap-2 py-6 text-sm text-slate-600">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          Đang tải các bối cảnh luyện tập...
        </p>
      );
    }
    if (status === 'error') {
      return (
        <div role="alert" className="py-4 text-sm text-slate-900">
          <p>{error || 'Không tải được các bối cảnh luyện tập.'}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 min-h-11 cursor-pointer rounded-xl border border-slate-200 bg-white px-4 font-medium transition-colors duration-200 hover:bg-slate-100"
          >
            Thử lại
          </button>
        </div>
      );
    }
    return (
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Chọn bối cảnh luyện tập</legend>
        {options.map((topic) => {
          const checked = selected === topic.id;
          return (
            <label
              key={topic.id}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border p-4 shadow-sm transition-colors duration-200 ${
                checked ? 'border-brand-border bg-brand-soft' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="practice-topic"
                value={topic.id}
                checked={checked}
                onChange={() => setSelected(topic.id)}
                disabled={starting}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-brand-primary"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  {topic.id === 'random' && <Shuffle className="h-4 w-4 text-brand-primary" aria-hidden="true" />}
                  {topic.title}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{topic.description}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-primary">
          <GraduationCap className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Luyện tập nhận biết lừa đảo</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Trò chuyện với một nhân vật do AI đóng vai. Người này có thể là kẻ lừa đảo hoặc chỉ là người bình thường.
            Khi đã có nhận định, hãy bấm &quot;Gửi nhận định&quot;.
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

      <div className="mt-5">{renderTopics()}</div>

      {status === 'ready' && (
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => onStart?.(selected)}
            disabled={!selected || starting}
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
      )}
    </div>
  );
}
