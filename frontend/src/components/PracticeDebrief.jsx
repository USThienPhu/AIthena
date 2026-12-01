import { Link } from 'react-router-dom';
import { CircleCheck, CircleX, Lightbulb, RotateCcw } from 'lucide-react';
import MessageBubble from './MessageBubble';
import { toBubbleMessage } from './PracticeChat';

// Màu theo ĐÁP ÁN THẬT (mức rủi ro), không tô xanh/đỏ theo đúng/sai để màu luôn mang nghĩa rủi ro như phần còn lại của app.
const LABEL_STYLES = {
  scam: 'border-risk-high-border bg-risk-high-bg text-risk-high-text',
  safe: 'border-risk-low-border bg-risk-low-bg text-risk-low-text',
};
const SIGNAL_STYLES = {
  red: { box: 'border-risk-high-border bg-risk-high-bg text-risk-high-text', prefix: 'Dấu hiệu lừa đảo' },
  green: { box: 'border-risk-low-border bg-risk-low-bg text-risk-low-text', prefix: 'Dấu hiệu bình thường' },
};
const GUESS_TEXT = { scam: 'Khả năng lừa đảo', safe: 'Khả năng không lừa đảo' };
const ACTUAL_TEXT = { scam: 'Kịch bản lừa đảo', safe: 'Người bình thường' };

function SignalNote({ signal }) {
  const style = SIGNAL_STYLES[signal.kind] ?? SIGNAL_STYLES.green;
  return (
    <li className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${style.box}`}>
      <p className="font-semibold">
        {style.prefix}: {signal.title}
      </p>
      <p className="mt-0.5">{signal.explanation}</p>
    </li>
  );
}

/**
 * Màn tổng kết sau khi gửi nhận định. Props: debrief (response của POST .../guess), onRestart.
 */
export default function PracticeDebrief({ debrief, onRestart }) {
  const { isCorrect, userGuess, actualLabel, scenario, messages } = debrief;
  const ResultIcon = isCorrect ? CircleCheck : CircleX;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <section
        className={`rounded-2xl border p-5 shadow-sm ${LABEL_STYLES[actualLabel] ?? LABEL_STYLES.safe}`}
        aria-labelledby="practice-result-title"
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold tracking-wide uppercase">Kết quả luyện tập</p>
          <span className="rounded-full border border-current px-2.5 py-0.5 text-xs font-semibold">
            {ACTUAL_TEXT[actualLabel]}
          </span>
        </div>
        <h1 id="practice-result-title" className="mt-1 flex items-center gap-2 text-xl font-bold">
          <ResultIcon className="h-6 w-6 shrink-0" aria-hidden="true" />
          {isCorrect ? 'Bạn nhận định chính xác!' : 'Chưa chính xác'}
        </h1>
        <p className="mt-2 text-sm">
          Bạn chọn: {GUESS_TEXT[userGuess]}. Đáp án: {ACTUAL_TEXT[actualLabel]}.
        </p>
        <p className="mt-3 text-sm font-semibold">{scenario.title}</p>
        {actualLabel === 'scam' && <p className="text-xs">Loại lừa đảo: {scenario.scamType}</p>}
        <p className="mt-1 text-sm leading-relaxed">{scenario.summary}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="practice-flow-title">
        <h2 id="practice-flow-title" className="text-base font-semibold text-slate-900">
          Diễn biến cuộc trò chuyện
        </h2>
        <ol className="bg-chat-pattern mt-3 space-y-3 rounded-xl p-3">
          {messages.map((message) => (
            <li key={message._id} className="space-y-2">
              <MessageBubble message={toBubbleMessage(message)} isMine={message.sender === 'user'} />
              {message.signals.length > 0 && (
                <ul className="ml-0 max-w-[85%] space-y-1.5 sm:max-w-[70%]">
                  {message.signals.map((signal) => (
                    <SignalNote key={signal.id} signal={signal} />
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="practice-signals-title">
        <h2 id="practice-signals-title" className="text-base font-semibold text-slate-900">
          Dấu hiệu cần nhớ
        </h2>
        <ul className="mt-3 space-y-1.5">
          {scenario.keySignals.map((signal) => (
            <SignalNote key={signal.id} signal={signal} />
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-brand-border bg-brand-soft p-4" aria-labelledby="practice-lessons-title">
        <h2 id="practice-lessons-title" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Lightbulb className="h-4 w-4 text-brand-primary" aria-hidden="true" />
          Bài học rút ra
        </h2>
        <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-900">
          {scenario.lessons.map((lesson) => (
            <li key={lesson}>• {lesson}</li>
          ))}
        </ul>
      </section>

      <p className="text-xs text-slate-600">
        Đây là cuộc trò chuyện giả lập để luyện tập. Khi nhắn tin thật, hãy dùng &quot;Kiểm tra lừa đảo&quot; và xác minh
        qua kênh chính thức.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Link
          to="/tips"
          className="flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 transition-colors duration-200 hover:bg-slate-100"
        >
          Xem mẹo an toàn
        </Link>
        <button
          type="button"
          onClick={onRestart}
          className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Luyện tập lượt mới
        </button>
      </div>
    </div>
  );
}
