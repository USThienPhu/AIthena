import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, SendHorizontal } from 'lucide-react';
import { getInitial } from '../utils/chatFormat';
import MessageBubble from './MessageBubble';

export const GUESS_BUTTON_LABEL = 'Gửi nhận định';
export const SIMULATION_LABEL = 'CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập';

const MAX_INPUT_LENGTH = 500; // khớp MAX_USER_TEXT của backend (simulator.service.js)
const COUNTER_THRESHOLD = 450;

// Tin luyện tập dùng lại MessageBubble của chat thật (chỉ cần type, content, createdAt).
export function toBubbleMessage(message) {
  return { _id: message._id, type: 'text', content: message.text, createdAt: message.createdAt };
}

/**
 * Khung chat luyện tập.
 * Props: session { botName, messages, turnsCount, maxTurns }, pendingText (tin đang gửi), sending,
 * onSend(text) -> Promise<boolean> (true nếu gửi được), onOpenGuess, onReset.
 */
export default function PracticeChat({ session, pendingText = '', sending = false, onSend, onOpenGuess, onReset }) {
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);
  const textareaRef = useRef(null);

  const limitReached = session.turnsCount >= session.maxTurns;
  const trimmed = draft.trim();
  const canSend = !sending && !limitReached && trimmed.length > 0;

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [session.messages.length, pendingText, sending]);

  async function handleSend() {
    if (!canSend) return;
    const text = trimmed;
    setDraft('');
    const ok = await onSend?.(text);
    if (!ok) setDraft((current) => current || text);
    textareaRef.current?.focus();
  }

  function handleSubmit(event) {
    event.preventDefault();
    handleSend();
  }

  function handleKeyDown(event) {
    // Enter gửi, Shift+Enter xuống dòng. Bỏ qua Enter dùng để chốt chữ khi đang gõ Telex/VNI (IME).
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    handleSend();
  }

  return (
    <section
      className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col bg-white supports-[height:100dvh]:h-[calc(100dvh-3.5rem)]"
      aria-label={`Cuộc trò chuyện luyện tập với ${session.botName}`}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-brand-border/60 bg-white px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
          <span
            className="avatar-brand flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold"
            aria-hidden="true"
          >
            {getInitial(session.botName)}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-plum-900">{session.botName}</h1>
            <p className="mt-0.5 inline-flex items-center rounded-full bg-brand-soft px-2 py-0.5 font-mono text-xs font-semibold text-brand-hover">
              Lượt {session.turnsCount}/{session.maxTurns}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap gap-2 md:ml-auto md:w-auto">
          <button
            type="button"
            onClick={onOpenGuess}
            disabled={sending}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl btn-brand px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 md:flex-none"
          >
            {GUESS_BUTTON_LABEL}
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={sending}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 transition-colors duration-200 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 md:flex-none"
          >
            Bắt đầu lại
          </button>
        </div>
      </header>

      <p
        role="note"
        className="bg-plum-card px-4 py-1.5 text-center text-xs font-bold tracking-wide text-white"
      >
        {SIMULATION_LABEL}
      </p>

      <div className="bg-chat-pattern relative min-h-0 flex-1">
        <div
          ref={listRef}
          role="log"
          aria-label="Tin nhắn luyện tập"
          aria-live="polite"
          className="h-full space-y-3 overflow-y-auto px-4 py-4"
        >
          {session.messages.map((message) => (
            <MessageBubble key={message._id} message={toBubbleMessage(message)} isMine={message.sender === 'user'} />
          ))}
          {pendingText && (
            <MessageBubble message={{ _id: 'pending', type: 'text', content: pendingText }} isMine />
          )}
          {sending && (
            <p role="status" className="flex items-center gap-2 text-xs text-slate-600">
              <LoaderCircle className="h-4 w-4 animate-spin text-brand-primary" aria-hidden="true" />
              {session.botName} đang soạn tin...
            </p>
          )}
        </div>
      </div>

      {limitReached && (
        <p role="status" className="border-t border-risk-medium-border bg-risk-medium-bg px-4 py-2 text-center text-sm text-risk-medium-text">
          Bạn đã dùng hết {session.maxTurns} lượt nhắn. Hãy gửi nhận định của bạn.
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-brand-border/60 bg-white p-3">
        <div className="min-w-0 flex-1">
          {/* Chữ 16px trên mobile để iOS không tự phóng to trang khi chạm vào ô nhập. */}
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={MAX_INPUT_LENGTH}
            rows={1}
            disabled={limitReached}
            aria-label="Nhập tin nhắn luyện tập"
            placeholder="Nhập tin nhắn luyện tập..."
            className="max-h-32 min-h-11 w-full resize-none rounded-xl border border-slate-200 bg-blush-50 px-3.5 py-2.5 text-base text-slate-900 transition-[background-color,border-color,box-shadow] duration-200 placeholder:text-slate-600 focus:border-brand-primary focus:bg-white focus:shadow-[0_0_0_4px_rgb(216_45_139/0.12)] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          />
          {draft.length >= COUNTER_THRESHOLD && (
            <p className="mt-1 text-right font-mono text-xs text-slate-600">
              {draft.length}/{MAX_INPUT_LENGTH}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={!canSend}
          className="flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl btn-brand px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
        >
          <SendHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Gửi</span>
        </button>
      </form>
    </section>
  );
}
