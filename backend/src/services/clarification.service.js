const WEIGHTS = {
  contact_first: {
    text: 'Đối phương chủ động liên hệ bạn trước phải không?',
    yes: 12,
    no: -5,
    unsure: 4,
  },
  personal_account_for_org: {
    text: 'Họ tự xưng cơ quan/công ty nhưng yêu cầu chuyển vào tài khoản cá nhân?',
    yes: 25,
    no: -5,
    unsure: 8,
  },
  prior_verified_contact: {
    text: 'Bạn đã từng giao dịch với họ, hoặc đã gọi lại số cũ để xác nhận?',
    yes: -20,
    no: 10,
    unsure: 5,
  },
  secret_or_urgent: {
    text: 'Họ có yêu cầu bạn giữ bí mật hoặc phải chuyển tiền ngay trong hôm nay?',
    yes: 22,
    no: -5,
    unsure: 6,
  },
  deposit_for_job: {
    text: 'Bạn có phải nạp/chuyển tiền trước để được nhận việc hoặc rút tiền công?',
    yes: 30,
    no: -5,
    unsure: 8,
  },
};

function riskLevelFromScore(score) {
  if (score >= 70) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

function selectClarificationQuestions({ hasQrTransfer = false, scamType = '' } = {}) {
  let codes;
  if (/việc làm|cộng tác viên|ctv/i.test(String(scamType))) {
    codes = ['deposit_for_job', 'secret_or_urgent', 'contact_first'];
  } else if (hasQrTransfer) {
    codes = ['personal_account_for_org', 'contact_first', 'prior_verified_contact'];
  } else {
    codes = ['secret_or_urgent', 'contact_first', 'prior_verified_contact'];
  }

  return codes.map((code) => ({
    questionCode: code,
    questionText: WEIGHTS[code].text,
    answer: null,
    scoreDelta: 0,
  }));
}

function applyClarificationAnswers(initialScore, existingQuestions = [], answers = []) {
  const answerMap = new Map();
  for (const item of answers) {
    if (
      item &&
      typeof item.questionCode === 'string' &&
      ['yes', 'no', 'unsure'].includes(item.answer)
    ) {
      answerMap.set(item.questionCode, item.answer);
    }
  }

  let sumDelta = 0;
  const updatedQuestions = existingQuestions.map((q) => {
    const code = q.questionCode;
    const chosen = answerMap.get(code);
    const weightConfig = WEIGHTS[code];
    if (!chosen || !weightConfig) {
      return {
        questionCode: code,
        questionText: q.questionText,
        answer: q.answer ?? null,
        scoreDelta: q.scoreDelta ?? 0,
      };
    }

    const delta = weightConfig[chosen];
    sumDelta += delta;
    return {
      questionCode: code,
      questionText: q.questionText,
      answer: chosen,
      scoreDelta: delta,
    };
  });

  const finalScore = Math.max(0, Math.min(100, Number(initialScore) + sumDelta));
  const riskLevel = riskLevelFromScore(finalScore);
  const scoreChangeReason = `Điểm thay đổi từ ${initialScore} thành ${finalScore} dựa trên các câu trả lời xác minh của bạn.`;

  return {
    updatedQuestions,
    finalScore,
    riskLevel,
    scoreChangeReason,
  };
}

module.exports = {
  WEIGHTS,
  riskLevelFromScore,
  selectClarificationQuestions,
  applyClarificationAnswers,
};
