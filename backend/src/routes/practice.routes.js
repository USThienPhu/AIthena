const express = require('express');

const PracticeSession = require('../models/PracticeSession');
const { authMiddleware } = require('../middlewares/auth');
const { practiceRateLimit } = require('../middlewares/rateLimit');
const { getScenario, pickScenario, listPublicTopics } = require('../config/practiceScenarios');
const { SimulatorBotPartner, ChatError, isObjectId } = require('../services/chatPartner.interface');
const { publicSession, buildDebrief } = require('../services/simulator.service');

// practice.routes được mount tại /api/practice (docs/practice-mode-spec.md mục 4).

const STATUS_BY_CODE = {
  INVALID_SESSION_ID: 400,
  EMPTY_MESSAGE: 400,
  CONTENT_TOO_LONG: 400,
  PRACTICE_SESSION_NOT_FOUND: 404,
  PRACTICE_FINISHED: 409,
  PRACTICE_TURN_LIMIT: 409,
};

function createPracticeRouter(deps = {}) {
  const router = express.Router();
  const partner = deps.partner ?? new SimulatorBotPartner();
  const rateLimiter = deps.rateLimiter ?? practiceRateLimit;
  const rng = deps.rng ?? Math.random;

  router.get('/topics', authMiddleware, (req, res) => {
    res.status(200).json(listPublicTopics());
  });

  router.post('/sessions', authMiddleware, rateLimiter, async (req, res, next) => {
    try {
      const { topicId } = req.body ?? {};
      const scenario = typeof topicId === 'string' ? pickScenario(topicId, rng) : null;
      if (!scenario) {
        return res.status(400).json({ message: 'Bối cảnh luyện tập không hợp lệ.', code: 'INVALID_TOPIC' });
      }

      const opening = scenario.script[0];
      const session = await PracticeSession.create({
        userId: req.user.id,
        scenarioId: scenario.id,
        topicId: scenario.topicId,
        actualLabel: scenario.label,
        messages: [{ sender: 'bot', text: opening.text, signalIds: opening.signalIds, source: 'script' }],
      });
      return res.status(201).json(publicSession(session, scenario));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/sessions/:sessionId/messages', authMiddleware, rateLimiter, async (req, res, next) => {
    try {
      const result = await partner.sendMessage(req.user.id, req.params.sessionId, req.body ?? {});
      return res.status(200).json(result);
    } catch (err) {
      if (err instanceof ChatError && STATUS_BY_CODE[err.code]) {
        return res.status(STATUS_BY_CODE[err.code]).json({ message: err.message, code: err.code });
      }
      return next(err);
    }
  });

  router.post('/sessions/:sessionId/guess', authMiddleware, async (req, res, next) => {
    try {
      const { guess } = req.body ?? {};
      if (!['scam', 'safe'].includes(guess)) {
        return res.status(400).json({ message: 'Nhận định không hợp lệ.', code: 'INVALID_GUESS' });
      }
      const { sessionId } = req.params;
      if (!isObjectId(sessionId)) {
        return res.status(400).json({ message: 'Phiên luyện tập không hợp lệ.', code: 'INVALID_SESSION_ID' });
      }

      const filter = { _id: sessionId, userId: req.user.id };
      const current = await PracticeSession.findOne(filter).select('status actualLabel').lean();
      if (!current) {
        return res
          .status(404)
          .json({ message: 'Không tìm thấy phiên luyện tập.', code: 'PRACTICE_SESSION_NOT_FOUND' });
      }
      const finished = { message: 'Bạn đã gửi nhận định cho phiên này.', code: 'PRACTICE_FINISHED' };
      if (current.status === 'finished') return res.status(409).json(finished);

      // Điều kiện status: 'active' làm hai request đồng thời không ghi đè kết quả của nhau.
      const updated = await PracticeSession.findOneAndUpdate(
        { ...filter, status: 'active' },
        { $set: { status: 'finished', userGuess: guess, isCorrect: guess === current.actualLabel, guessedAt: new Date() } },
        { returnDocument: 'after' }
      ).lean();
      if (!updated) return res.status(409).json(finished);

      return res.status(200).json(buildDebrief(updated, getScenario(updated.scenarioId)));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

const router = createPracticeRouter();
router.createPracticeRouter = createPracticeRouter;

module.exports = router;
