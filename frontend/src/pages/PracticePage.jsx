import { useCallback, useEffect, useState } from 'react';
import getErrorMessage from '../api/getErrorMessage';
import {
  getPracticeTopics,
  sendPracticeMessage,
  startPracticeSession,
  submitPracticeGuess,
} from '../api/practiceApi';
import PracticeChat from '../components/PracticeChat';
import PracticeDebrief from '../components/PracticeDebrief';
import PracticeGuessModal from '../components/PracticeGuessModal';
import PracticeTopicPicker from '../components/PracticeTopicPicker';
import { useToast } from '../context/ToastContext';

// Mã lỗi khiến phiên không dùng được nữa: quay về màn chọn bối cảnh.
const DEAD_SESSION_CODES = ['PRACTICE_FINISHED', 'PRACTICE_SESSION_NOT_FOUND'];

/**
 * Trang luyện tập (docs/practice-mode-spec.md). Ba màn: chọn bối cảnh, chat, tổng kết.
 * Hội thoại luyện tập đi qua REST, không dùng Socket.IO và không ghi vào tin nhắn thật.
 */
export default function PracticePage() {
  const { showToast } = useToast();
  const [phase, setPhase] = useState('pick'); // 'pick' | 'chat' | 'result'
  const [topics, setTopics] = useState([]);
  const [topicsStatus, setTopicsStatus] = useState('loading');
  const [topicsError, setTopicsError] = useState('');
  const [starting, setStarting] = useState(false);
  const [session, setSession] = useState(null);
  const [pendingText, setPendingText] = useState('');
  const [sending, setSending] = useState(false);
  const [guessOpen, setGuessOpen] = useState(false);
  const [guessing, setGuessing] = useState(false);
  const [debrief, setDebrief] = useState(null);

  const loadTopics = useCallback(async () => {
    setTopicsStatus('loading');
    try {
      setTopics(await getPracticeTopics());
      setTopicsStatus('ready');
    } catch (error) {
      setTopicsError(getErrorMessage(error, 'Không tải được các bối cảnh luyện tập.'));
      setTopicsStatus('error');
    }
  }, []);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  function notifyError(error, fallback) {
    showToast(getErrorMessage(error, fallback), { type: 'error' });
  }

  function backToPicker() {
    setPhase('pick');
    setSession(null);
    setDebrief(null);
    setPendingText('');
    setGuessOpen(false);
  }

  async function handleStart(topicId) {
    if (!topicId || starting) return;
    setStarting(true);
    try {
      setSession(await startPracticeSession(topicId));
      setPhase('chat');
    } catch (error) {
      notifyError(error, 'Không thể bắt đầu cuộc trò chuyện. Vui lòng thử lại.');
    } finally {
      setStarting(false);
    }
  }

  // Trả true nếu gửi được, để PracticeChat biết có cần điền lại nội dung vào ô nhập.
  async function handleSend(text) {
    setPendingText(text);
    setSending(true);
    try {
      const result = await sendPracticeMessage(session.id, text);
      setSession((current) => ({
        ...current,
        turnsCount: result.turnsCount,
        maxTurns: result.maxTurns,
        messages: [...current.messages, result.userMessage, ...(result.botMessage ? [result.botMessage] : [])],
      }));
      return true;
    } catch (error) {
      const code = error?.response?.data?.code;
      notifyError(error, 'Không gửi được tin nhắn. Vui lòng thử lại.');
      if (code === 'PRACTICE_TURN_LIMIT') {
        setSession((current) => ({ ...current, turnsCount: current.maxTurns }));
      } else if (DEAD_SESSION_CODES.includes(code)) {
        backToPicker();
      }
      return false;
    } finally {
      setPendingText('');
      setSending(false);
    }
  }

  async function handleGuess(guess) {
    if (!guess || guessing) return;
    setGuessing(true);
    try {
      setDebrief(await submitPracticeGuess(session.id, guess));
      setGuessOpen(false);
      setPhase('result');
    } catch (error) {
      notifyError(error, 'Không thể gửi nhận định. Vui lòng thử lại.');
    } finally {
      setGuessing(false);
    }
  }

  if (phase === 'chat' && session) {
    return (
      <>
        <PracticeChat
          session={session}
          pendingText={pendingText}
          sending={sending}
          onSend={handleSend}
          onOpenGuess={() => setGuessOpen(true)}
          onReset={backToPicker}
        />
        <PracticeGuessModal
          isOpen={guessOpen}
          botName={session.botName}
          submitting={guessing}
          onSubmit={handleGuess}
          onCancel={() => setGuessOpen(false)}
        />
      </>
    );
  }

  if (phase === 'result' && debrief) {
    return <PracticeDebrief debrief={debrief} onRestart={backToPicker} />;
  }

  return (
    <PracticeTopicPicker
      topics={topics}
      status={topicsStatus}
      error={topicsError}
      onRetry={loadTopics}
      starting={starting}
      onStart={handleStart}
    />
  );
}
