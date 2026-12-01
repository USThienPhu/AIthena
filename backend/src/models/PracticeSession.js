const mongoose = require('mongoose');

// Hội thoại luyện tập (docs/practice-mode-spec.md mục 3). Không dùng chung collection `messages`.
const practiceMessageSchema = new mongoose.Schema({
  sender: { type: String, enum: ['user', 'bot'], required: true },
  text: { type: String, required: true, maxlength: 1000 },
  signalIds: [{ type: String }], // chỉ tin của bot có giá trị
  source: { type: String, enum: ['user', 'script', 'llm'], required: true },
  createdAt: { type: Date, default: Date.now },
});

const practiceSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scenarioId: { type: String, required: true },
    topicId: { type: String, required: true },
    actualLabel: { type: String, enum: ['scam', 'safe'], required: true },
    status: { type: String, enum: ['active', 'finished'], default: 'active' },
    messages: [practiceMessageSchema],
    turnsCount: { type: Number, default: 0, min: 0 }, // số tin của người dùng
    userGuess: { type: String, enum: ['scam', 'safe', null], default: null },
    isCorrect: { type: Boolean, default: null },
    guessedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'practice_sessions' }
);

practiceSessionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.PracticeSession || mongoose.model('PracticeSession', practiceSessionSchema);
