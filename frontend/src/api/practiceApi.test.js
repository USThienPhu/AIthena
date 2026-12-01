import { describe, expect, it } from 'vitest';
import { mockApi } from '../test/mockApi';
import {
  getPracticeTopics,
  sendPracticeMessage,
  startPracticeSession,
  submitPracticeGuess,
} from './practiceApi';

describe('practiceApi', () => {
  it('getPracticeTopics gọi GET /practice/topics và trả data', async () => {
    const calls = mockApi({ 'GET /practice/topics': () => ({ data: [{ id: 'authority' }] }) });
    localStorage.setItem('aegisai_token', 'tok');
    expect(await getPracticeTopics()).toEqual([{ id: 'authority' }]);
    expect(calls[0].key).toBe('GET /practice/topics');
    expect(calls[0].headers.Authorization).toBe('Bearer tok');
  });

  it('startPracticeSession gửi topicId', async () => {
    const calls = mockApi({ 'POST /practice/sessions': () => ({ status: 201, data: { id: 's1' } }) });
    expect(await startPracticeSession('earning')).toEqual({ id: 's1' });
    expect(calls[0].body).toEqual({ topicId: 'earning' });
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
