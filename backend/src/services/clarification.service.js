// Gợi ý câu hỏi kiểm chứng đối phương (docs/ai-scam-detection-spec.md mục 3.3).
// LLM sinh câu hỏi theo ngữ cảnh hội thoại; service này chỉ quyết định có lưu hay không và làm sạch trước khi lưu.
// Câu trả lời của đối phương không được chấm ở đây: người dùng bấm "Kiểm tra lừa đảo" lại để LLM phân tích lại từ đầu.
const MAX_SUGGESTED_QUESTIONS = 3;
const MAX_QUESTION_LENGTH = 300;

function buildSuggestedQuestions({ riskLevel, candidates } = {}) {
  if (riskLevel !== 'medium' || !Array.isArray(candidates)) return [];

  const seen = new Set();
  const questions = [];
  for (const item of candidates) {
    if (typeof item !== 'string') continue;
    const text = item.replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_QUESTION_LENGTH) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    questions.push(text);
    if (questions.length === MAX_SUGGESTED_QUESTIONS) break;
  }
  return questions;
}

module.exports = { MAX_SUGGESTED_QUESTIONS, MAX_QUESTION_LENGTH, buildSuggestedQuestions };
