import { useEffect, useRef, useState } from 'react';
import { Check, Copy, MessageCircleQuestion, PencilLine } from 'lucide-react';

const MAX_QUESTIONS = 3;
const COPIED_RESET_MS = 2000;

/**
 * Gợi ý câu hỏi kiểm chứng đối phương (vùng nghi ngờ 30–69 điểm).
 * Câu hỏi do AI sinh theo ngữ cảnh hội thoại. Người dùng điền câu hỏi vào ô chat, gửi cho đối phương,
 * rồi bấm "Kiểm tra lừa đảo" lại để AI phân tích lại toàn bộ hội thoại mới nhất.
 *
 * Props:
 *  - questions: string[] (result.suggestedQuestions)
 *  - onUseQuestion(question): điền câu hỏi vào ô nhập tin nhắn. Không truyền thì ẩn nút "Điền vào ô chat".
 */
export default function ClarificationStepper({ questions = [], onUseQuestion }) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [copyError, setCopyError] = useState('');
  const resetTimerRef = useRef(null);

  useEffect(() => () => window.clearTimeout(resetTimerRef.current), []);

  const displayed = questions
    .filter((q) => typeof q === 'string' && q.trim().length > 0)
    .slice(0, MAX_QUESTIONS);

  if (displayed.length === 0) return null;

  async function handleCopy(question, index) {
    window.clearTimeout(resetTimerRef.current);
    try {
      await navigator.clipboard.writeText(question);
      setCopyError('');
      setCopiedIndex(index);
      resetTimerRef.current = window.setTimeout(() => setCopiedIndex(null), COPIED_RESET_MS);
    } catch {
      setCopiedIndex(null);
      setCopyError('Không thể sao chép tự động. Hãy chọn câu hỏi và sao chép thủ công.');
    }
  }

  return (
    <section
      aria-labelledby="suggested-questions-heading"
      className="rounded-2xl border border-risk-medium-border bg-risk-medium-bg p-4"
    >
      <div className="flex items-start gap-2">
        <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-risk-medium-accent" aria-hidden="true" />
        <div>
          <h3 id="suggested-questions-heading" className="text-sm font-semibold text-risk-medium-text">
            Gợi ý câu hỏi kiểm chứng đối phương
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-risk-medium-text">
            Chọn một câu hỏi để nhắn cho đối phương. Sau khi họ trả lời, hãy bấm &ldquo;Kiểm tra lừa đảo&rdquo; lại để AI
            đánh giá chính xác hơn.
          </p>
        </div>
      </div>

      <ol className="mt-3 space-y-2.5">
        {displayed.map((question, index) => {
          const copied = copiedIndex === index;
          return (
            <li key={`${index}-${question}`} className="rounded-xl border border-risk-medium-border bg-white p-3">
              <p className="text-sm leading-relaxed text-slate-900">{question}</p>
              <div className="mt-2.5 flex items-center gap-2">
                {onUseQuestion && (
                  <button
                    type="button"
                    onClick={() => onUseQuestion(question)}
                    aria-label={`Điền vào ô chat: ${question}`}
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-brand-border bg-brand-soft px-3 text-xs font-semibold text-brand-hover transition-colors duration-200 hover:bg-brand-border"
                  >
                    <PencilLine className="h-4 w-4" aria-hidden="true" />
                    Điền vào ô chat
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(question, index)}
                  aria-label={copied ? `Đã sao chép: ${question}` : `Sao chép: ${question}`}
                  title={copied ? 'Đã sao chép' : 'Sao chép câu hỏi'}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors duration-200 hover:bg-slate-100 hover:text-slate-900"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-risk-low-accent" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="sr-only" aria-live="polite">
        {copiedIndex !== null ? 'Đã sao chép câu hỏi.' : ''}
      </p>

      {copyError && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-risk-high-text">
          {copyError}
        </p>
      )}
    </section>
  );
}
