import { describe, expect, it } from 'vitest';
import { mockApi } from '../test/mockApi';
import { sendPracticeMessage, startPracticeSession, submitPracticeGuess } from './practiceApi';

describe('practiceApi', () => {
  it('startPracticeSession gọi POST /practice/sessions, không gửi lựa chọn nào và có JWT', async () => {
    const calls = mockApi({ 'POST /practice/sessions': () => ({ status: 201, data: { id: 's1' } }) });
    localStorage.setItem('aegisai_token', 'tok');
    expect(await startPracticeSession()).toEqual({ id: 's1' });
    expect(calls[0].body).toEqual({});
    expect(calls[0].headers.Authorization).toBe('Bearer tok');
  });
  it('sendPracticeMessage gửi content tới đúng phiên', async () => {
    const calls = mockApi({
      'POST /practice/sessions/s1/messages': () => ({ data: { turnsCount: 1 } }),
    });
    expect(await sendPracticeMessage('s1', 'xin chào')).toEqual({ turnsCount: 1 });
    expect(calls[0].body).toEqual({ content: 'xin chào' });
  });

  it('submitPracticeGuess gửi guess tới đúng phiên', async () => {
    const calls = mockApi({
      'POST /practice/sessions/s1/guess': () => ({ data: { isCorrect: true } }),
    });
    expect(await submitPracticeGuess('s1', 'scam')).toEqual({ isCorrect: true });
    expect(calls[0].body).toEqual({ guess: 'scam' });
  });

  it('mã hóa sessionId trong đường dẫn', async () => {
    const calls = mockApi({
      'POST /practice/sessions/a%2Fb/messages': () => ({ data: {} }),
    });
    await sendPracticeMessage('a/b', 'x');
    expect(calls[0].key).toBe('POST /practice/sessions/a%2Fb/messages');
  });
});
