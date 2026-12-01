import axiosInstance from './axiosInstance';

// Các lời gọi REST của Practice Mode (docs/practice-mode-spec.md mục 4). Luôn đi qua axiosInstance để có JWT.

// GET /api/practice/topics -> [{ id, title, description }]
export async function getPracticeTopics() {
  const { data } = await axiosInstance.get('/practice/topics');
  return data;
}

// POST /api/practice/sessions -> phiên mới kèm tin mở đầu (không có đáp án).
export async function startPracticeSession(topicId) {
  const { data } = await axiosInstance.post('/practice/sessions', { topicId });
  return data;
}

// POST /api/practice/sessions/:id/messages -> { userMessage, botMessage, turnsCount, maxTurns }
export async function sendPracticeMessage(sessionId, content) {
  const { data } = await axiosInstance.post(`/practice/sessions/${encodeURIComponent(sessionId)}/messages`, {
    content,
  });
  return data;
}

// POST /api/practice/sessions/:id/guess -> bản tổng kết (đáp án, đúng/sai, dấu hiệu theo từng tin).
export async function submitPracticeGuess(sessionId, guess) {
  const { data } = await axiosInstance.post(`/practice/sessions/${encodeURIComponent(sessionId)}/guess`, { guess });
  return data;
}
