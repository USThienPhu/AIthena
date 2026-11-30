import { useEffect, useState } from 'react';
import { Ban, Flag, ShieldCheck, UserCheck } from 'lucide-react';
import axiosInstance from '../api/axiosInstance';
import getErrorMessage from '../api/getErrorMessage';
import { useToast } from '../context/ToastContext';
import PrivacyConfirmModal from './PrivacyConfirmModal';
import ScamResultModal from './ScamResultModal';
import ReportModal from './ReportModal';

export default function ChatSafetyActions({ targetUser, messages = [], onBlockChange }) {
  const { showToast } = useToast();
  const targetId = targetUser?.id || targetUser?._id || '';

  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');
  const [scamResult, setScamResult] = useState(null);

  const [clarifying, setClarifying] = useState(false);
  const [clarifyError, setClarifyError] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);

  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');

  const [isBlocked, setIsBlocked] = useState(Boolean(targetUser?.isBlockedByMe));
  const [blockSubmitting, setBlockSubmitting] = useState(false);

  useEffect(() => {
    setPrivacyOpen(false);
    setResultOpen(false);
    setReportOpen(false);
    setAnalyzing(false);
    setAnalyzeError('');
    setScamResult(null);
    setClarifying(false);
    setClarifyError('');
    setFeedbackSubmitting(false);
    setReportSubmitting(false);
    setReportError('');
  }, [targetId]);

  useEffect(() => {
    setIsBlocked(Boolean(targetUser?.isBlockedByMe));
  }, [targetId, targetUser?.isBlockedByMe]);

  if (!targetUser) return null;

  const hasMessages = messages.length > 0;

  async function handleConfirmPrivacy() {
    if (analyzing) return;
    setPrivacyOpen(false);
    setResultOpen(true);
    setAnalyzing(true);
    setAnalyzeError('');
    setClarifyError('');
    setScamResult(null);

    try {
      const { data } = await axiosInstance.post('/scam-check/analyze', { targetUserId: targetId });
      setScamResult(data);
    } catch (error) {
      const msg = getErrorMessage(error, 'Không thể kiểm tra lừa đảo lúc này. Vui lòng thử lại.');
      setAnalyzeError(msg);
      showToast(msg, { type: 'error' });
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmitClarification(answers) {
    if (!scamResult?._id || clarifying) return;
    setClarifying(true);
    setClarifyError('');
    try {
      const { data } = await axiosInstance.post(`/scam-check/${scamResult._id}/clarify`, { answers });
      setScamResult(data);
      showToast('Đã cập nhật điểm rủi ro theo câu trả lời xác minh.', { type: 'success' });
    } catch (error) {
      setClarifyError(getErrorMessage(error, 'Không thể gửi câu trả lời. Vui lòng thử lại.'));
    } finally {
      setClarifying(false);
    }
  }

  async function handleFeedback(checkId, feedback) {
    if (!checkId || feedbackSubmitting) return;
    setFeedbackSubmitting(true);
    try {
      const { data } = await axiosInstance.post(`/scam-check/${checkId}/feedback`, { feedback });
      setScamResult(data);
      showToast('Đã ghi nhận phản hồi của bạn về kết quả AI.', { type: 'success' });
    } catch (error) {
      showToast(getErrorMessage(error, 'Không thể gửi phản hồi. Vui lòng thử lại.'), { type: 'error' });
    } finally {
      setFeedbackSubmitting(false);
    }
  }

  async function handleToggleBlock() {
    if (blockSubmitting) return;
    const nextBlocked = !isBlocked;
    setBlockSubmitting(true);
    try {
      if (nextBlocked) {
        await axiosInstance.post('/blocks', { blockedId: targetId });
      } else {
        await axiosInstance.delete(`/blocks/${targetId}`);
      }
      setIsBlocked(nextBlocked);
      onBlockChange?.(nextBlocked);
      showToast(nextBlocked ? 'Đã chặn người dùng này.' : 'Đã bỏ chặn người dùng này.', { type: 'success' });
    } catch (error) {
      showToast(getErrorMessage(error, 'Không thể cập nhật trạng thái chặn. Vui lòng thử lại.'), {
        type: 'error',
      });
    } finally {
      setBlockSubmitting(false);
    }
  }

  async function handleBlockAndReport() {
    if (!isBlocked && !blockSubmitting) {
      setBlockSubmitting(true);
      try {
        await axiosInstance.post('/blocks', { blockedId: targetId });
        setIsBlocked(true);
        onBlockChange?.(true);
        showToast('Đã chặn người dùng này.', { type: 'success' });
      } catch (error) {
        showToast(getErrorMessage(error, 'Không thể chặn người dùng lúc này.'), { type: 'error' });
      } finally {
        setBlockSubmitting(false);
      }
    }
    setResultOpen(false);
    setReportError('');
    setReportOpen(true);
  }

  async function handleSubmitReport(payload) {
    if (reportSubmitting) return;
    setReportSubmitting(true);
    setReportError('');
    try {
      await axiosInstance.post('/reports', payload);
      setReportOpen(false);
      showToast('Đã gửi báo cáo tài khoản thành công.', { type: 'success' });
    } catch (error) {
      setReportError(getErrorMessage(error, 'Không thể gửi báo cáo. Vui lòng thử lại.'));
    } finally {
      setReportSubmitting(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          disabled={!hasMessages}
          title={!hasMessages ? 'Cần ít nhất 1 tin nhắn để kiểm tra' : 'Kiểm tra dấu hiệu lừa đảo bằng AI'}
          className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-brand-primary px-3.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Kiểm tra lừa đảo
        </button>

        <button
          type="button"
          onClick={() => {
            setReportError('');
            setReportOpen(true);
          }}
          className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 transition-colors duration-200 hover:bg-slate-100"
        >
          <Flag className="h-4 w-4 text-slate-600" aria-hidden="true" />
          Báo cáo
        </button>

        <button
          type="button"
          onClick={handleToggleBlock}
          disabled={blockSubmitting}
          className={`flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
            isBlocked
              ? 'border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200'
              : 'border-risk-high-border bg-risk-high-bg text-risk-high-text hover:opacity-90'
          }`}
        >
          {isBlocked ? (
            <>
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Bỏ chặn
            </>
          ) : (
            <>
              <Ban className="h-4 w-4" aria-hidden="true" />
              Chặn
            </>
          )}
        </button>
      </div>

      <PrivacyConfirmModal
        isOpen={privacyOpen}
        targetUsername={targetUser.username}
        loading={analyzing}
        onConfirm={handleConfirmPrivacy}
        onCancel={() => setPrivacyOpen(false)}
      />

      <ScamResultModal
        isOpen={resultOpen}
        result={scamResult}
        loading={analyzing}
        error={analyzeError}
        targetUsername={targetUser.username}
        onClose={() => setResultOpen(false)}
        onBlockAndReport={handleBlockAndReport}
        onContinueAnyway={() => setResultOpen(false)}
        onFeedback={handleFeedback}
        feedbackSubmitting={feedbackSubmitting}
        onSubmitClarification={handleSubmitClarification}
        clarifying={clarifying}
        clarifyError={clarifyError}
      />

      <ReportModal
        isOpen={reportOpen}
        targetUser={targetUser}
        messages={messages}
        submitting={reportSubmitting}
        serverError={reportError}
        onSubmit={handleSubmitReport}
        onClose={() => setReportOpen(false)}
      />
    </>
  );
}
