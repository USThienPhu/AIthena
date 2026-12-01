import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, ShieldCheck, X } from 'lucide-react';

const CHOICES = [
  {
    value: 'scam',
    title: 'Khả năng lừa đảo',
    description: 'Người này có dấu hiệu muốn lấy tiền hoặc thông tin của bạn.',
  },
  {
    value: 'safe',
    title: 'Khả năng không lừa đảo',
    description: 'Người này có vẻ là người bình thường, không có ý lừa bạn.',
  },
];

/**
 * Hộp thoại gửi nhận định. Props: isOpen, botName, submitting, onSubmit(guess), onCancel.
 */
export default function PracticeGuessModal({ isOpen, botName = '', submitting = false, onSubmit, onCancel }) {
  const [guess, setGuess] = useState('');
  const firstRadioRef = useRef(null);

  // Mỗi lần mở lại là một lựa chọn mới.
  useEffect(() => {
    if (isOpen) {
      setGuess('');
      firstRadioRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) onCancel?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onCancel?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="practice-guess-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="practice-guess-title" className="text-base font-semibold text-slate-900">
              Bạn nhận định thế nào về người này?
            </h2>
            {botName && <p className="mt-0.5 text-xs text-slate-600">Nhân vật: {botName}</p>}
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors duration-200 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <fieldset className="mt-4 space-y-3" disabled={submitting}>
          <legend className="sr-only">Chọn nhận định của bạn</legend>
          {CHOICES.map((choice, index) => {
            const checked = guess === choice.value;
            return (
              <label
                key={choice.value}
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors duration-200 ${
                  checked ? 'border-brand-border bg-brand-soft' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <input
                  ref={index === 0 ? firstRadioRef : undefined}
                  type="radio"
                  name="practice-guess"
                  value={choice.value}
                  checked={checked}
                  onChange={() => setGuess(choice.value)}
                  className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-brand-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{choice.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{choice.description}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 transition-colors duration-200 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Tiếp tục trò chuyện
          </button>
          <button
            type="button"
            onClick={() => onSubmit?.(guess)}
            disabled={!guess || submitting}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang chấm kết quả...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Gửi nhận định
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
