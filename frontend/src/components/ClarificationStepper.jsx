import { useState } from 'react';
import { HelpCircle, LoaderCircle } from 'lucide-react';

const ANSWER_OPTIONS = [
  { value: 'yes', label: 'Có' },
  { value: 'no', label: 'Không' },
  { value: 'unsure', label: 'Không chắc' },
];

export default function ClarificationStepper({ questions = [], submitting = false, error = '', onSubmit }) {
  const displayed = questions.slice(0, 3);
  const [answers, setAnswers] = useState({});

  if (displayed.length === 0) return null;

  const allAnswered = displayed.every((q) => Boolean(answers[q.questionCode]));

  function handleSelect(questionCode, value) {
    if (submitting) return;
    setAnswers((prev) => ({ ...prev, [questionCode]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!allAnswered || submitting) return;
    onSubmit?.(
      displayed.map((q) => ({
        questionCode: q.questionCode,
        answer: answers[q.questionCode],
      }))
    );
  }

  return (
    <section
      aria-labelledby="clarification-heading"
      className="rounded-2xl border border-risk-medium-border bg-risk-medium-bg p-4"
    >
      <div className="flex items-start gap-2">
        <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-medium-accent" aria-hidden="true" />
        <div>
          <h3 id="clarification-heading" className="text-sm font-semibold text-risk-medium-text">
            Câu hỏi làm rõ (vùng nghi ngờ 30 – 69 điểm)
          </h3>
          <p className="mt-0.5 text-xs text-risk-medium-text">
            Trả lời tối đa 3 câu hỏi xác minh dưới đây để hệ thống cập nhật điểm rủi ro chính xác hơn.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        {displayed.map((q, index) => {
          const selected = answers[q.questionCode] || '';
          return (
            <div key={q.questionCode || index} className="rounded-xl border border-risk-medium-border bg-white p-3">
              <p className="text-sm font-medium text-slate-900">
                {index + 1}. {q.questionText}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={q.questionText}>
                {ANSWER_OPTIONS.map((opt) => {
                  const active = selected === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      aria-pressed={active}
                      onClick={() => handleSelect(q.questionCode, opt.value)}
                      className={`min-h-11 flex-1 cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                        active
                          ? 'border-brand-primary bg-brand-soft text-brand-primary'
                          : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {error && (
          <p role="alert" className="text-xs font-medium text-risk-high-text">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!allAnswered || submitting}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Đang cập nhật điểm rủi ro...' : 'Gửi câu trả lời xác minh'}
        </button>
      </form>
    </section>
  );
}
