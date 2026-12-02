import { useCallback, useEffect, useState } from 'react';
import { History, Loader2, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import axiosInstance from '../api/axiosInstance';
import getErrorMessage from '../api/getErrorMessage';
import PageHeader from '../components/PageHeader';
import GlossyShield from '../components/decor/GlossyShield';

const RISK_STYLES = {
  low: { label: 'Thấp', className: 'bg-risk-low-bg text-risk-low-text border-risk-low-border', bar: 'bg-risk-low-accent' },
  medium: {
    label: 'Trung bình',
    className: 'bg-risk-medium-bg text-risk-medium-text border-risk-medium-border',
    bar: 'bg-risk-medium-accent',
  },
  high: { label: 'Cao', className: 'bg-risk-high-bg text-risk-high-text border-risk-high-border', bar: 'bg-risk-high-accent' },
};

const FEEDBACK_BUTTON_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 transition-colors duration-200 hover:border-brand-border hover:bg-brand-soft hover:text-brand-hover disabled:cursor-not-allowed disabled:opacity-50';
const FEEDBACK_LABELS = { accurate: 'Chính xác', inaccurate: 'Chưa chính xác' };

function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

export default function HistoryPage() {
  const [checks, setChecks] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState(null);
  const [feedbackError, setFeedbackError] = useState('');

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const { data } = await axiosInstance.get('/scam-check/history');
      setChecks(Array.isArray(data) ? data : []);
      setStatus('ready');
    } catch (err) {
      setError(getErrorMessage(err, 'Không tải được lịch sử kiểm tra.'));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function sendFeedback(id, feedback) {
    setPendingId(id);
    setFeedbackError('');
    try {
      const { data } = await axiosInstance.post(`/scam-check/${id}/feedback`, { feedback });
      setChecks((prev) => prev.map((c) => (c._id === id ? { ...c, userFeedback: data?.userFeedback ?? feedback } : c)));
    } catch (err) {
      setFeedbackError(getErrorMessage(err, 'Không gửi được phản hồi. Vui lòng thử lại.'));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <PageHeader
        eyebrow="Nhật ký kiểm tra bằng AI"
        title="Lịch sử kiểm tra"
        description={
          <p className="flex items-start gap-2 text-xs text-slate-600 sm:text-sm">
            <History className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
            Lưu ý: Kết quả chỉ mang tính tham khảo của AI, không thay thế kết luận của cơ quan chức năng hoặc ngân hàng.
          </p>
        }
      />

      {status === 'loading' && (
        <div role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Đang tải lịch sử kiểm tra...
        </div>
      )}

      {status === 'error' && (
        <div className="mt-8 rounded-2xl border border-risk-high-border bg-risk-high-bg p-4">
          <p role="alert" className="text-sm text-risk-high-text">
            {error}
          </p>
          <button
            type="button"
            onClick={load}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl btn-brand px-4 text-sm font-medium text-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      )}

      {status === 'ready' && checks.length === 0 && (
        <div className="relative mt-8 overflow-hidden rounded-3xl border border-brand-border/60 bg-white/90 px-6 pt-4 pb-8 text-center shadow-card">
          <div className="bg-dots-faint pointer-events-none absolute inset-0" aria-hidden="true" />
          <GlossyShield className="relative mx-auto h-32 w-auto" />
          <p className="relative text-sm font-medium text-slate-700">Bạn chưa thực hiện lần kiểm tra nào.</p>
        </div>
      )}

      {status === 'ready' && checks.length > 0 && (
        <>
          {feedbackError && (
            <p role="alert" className="mt-6 text-sm text-risk-high-text">
              {feedbackError}
            </p>
          )}
          <ul className="mt-6 space-y-3">
            {checks.map((check) => {
              const risk = RISK_STYLES[check.riskLevel] ?? RISK_STYLES.medium;
              const name = check.targetUserId?.username ?? 'Người dùng không còn tồn tại';
              const busy = pendingId === check._id;
              return (
                <li
                  key={check._id}
                  className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white/95 p-5 pl-6 shadow-card transition-[box-shadow,border-color] duration-200 hover:border-brand-border hover:shadow-lift"
                >
                  <span className={`absolute inset-y-0 left-0 w-1.5 ${risk.bar}`} aria-hidden="true" />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-plum-900">{name}</p>
                      <p className="text-xs text-slate-600">{formatDate(check.createdAt)}</p>
                    </div>
                    <span className={`rounded-full border px-3 py-1 font-mono text-xs font-semibold ${risk.className}`}>
                      {`${risk.label} · ${check.finalScore} điểm`}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    <span>{check.scamType}</span>
                    {check.analysisSource === 'heuristic' && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Đánh giá nhanh</span>
                    )}
                  </div>
                  <div className="mt-3 border-t border-dashed border-brand-border pt-3">
                    {check.userFeedback ? (
                      <p className="text-xs text-slate-600">{`Bạn đã đánh giá: ${FEEDBACK_LABELS[check.userFeedback]}`}</p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-600">Kết quả này có chính xác?</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => sendFeedback(check._id, 'accurate')}
                          className={FEEDBACK_BUTTON_CLASS}
                        >
                          <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                          Đúng
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => sendFeedback(check._id, 'inaccurate')}
                          className={FEEDBACK_BUTTON_CLASS}
                        >
                          <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                          Sai
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
