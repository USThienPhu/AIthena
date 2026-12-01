import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import PracticePage from './PracticePage';
import { ToastProvider } from '../context/ToastContext';
import { mockApi } from '../test/mockApi';
import failOnConsole from '../test/failOnConsole';

failOnConsole();

const OPENING = 'Chào anh/chị, tôi là cán bộ Trần Hùng, công an quận.';
const SESSION = {
  id: 's1',
  topic: { id: 'earning', title: 'Cơ hội việc làm và kiếm tiền' },
  botName: 'Cán bộ Trần Hùng',
  status: 'active',
  turnsCount: 0,
  maxTurns: 10,
  messages: [{ _id: 'm1', sender: 'bot', text: OPENING, createdAt: '2026-12-01T08:00:00.000Z' }],
};

const SIGNAL = {
  id: 'authority_claim',
  kind: 'red',
  title: 'Xưng là công an qua tin nhắn',
  explanation: 'Cơ quan công an không thông báo vụ án qua tin nhắn.',
};
const DEBRIEF = {
  sessionId: 's1',
  userGuess: 'scam',
  actualLabel: 'scam',
  isCorrect: true,
  turnsCount: 1,
  scenario: {
    title: 'Giả danh công an yêu cầu chuyển tiền "tạm giữ"',
    botName: 'Cán bộ Trần Hùng',
    scamType: 'Giả danh cơ quan chức năng',
    summary: 'Kẻ gian giả danh công an và đòi chuyển tiền.',
    lessons: ['Công an không yêu cầu chuyển tiền.'],
    keySignals: [SIGNAL],
  },
  messages: [
    { _id: 'm1', sender: 'bot', text: OPENING, createdAt: '2026-12-01T08:00:00.000Z', signals: [SIGNAL] },
    { _id: 'm2', sender: 'user', text: 'Anh là ai?', createdAt: '2026-12-01T08:01:00.000Z', signals: [] },
  ],
};

const SEND_RESULT = {
  userMessage: { _id: 'm2', sender: 'user', text: 'Anh là ai?', createdAt: '2026-12-01T08:01:00.000Z' },
  botMessage: { _id: 'm3', sender: 'bot', text: 'Bot trả lời', createdAt: '2026-12-01T08:01:05.000Z' },
  turnsCount: 1,
  maxTurns: 10,
};

function renderPage(routes = {}) {
  const calls = mockApi({
    'POST /practice/sessions': () => ({ status: 201, data: SESSION }),
    ...routes,
  });
  render(
    <MemoryRouter>
      <ToastProvider>
        <PracticePage />
      </ToastProvider>
    </MemoryRouter>
  );
  return calls;
}

async function startChat(routes = {}) {
  const calls = renderPage(routes);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Đồng ý và bắt đầu' }));
  await screen.findByRole('heading', { name: 'Cán bộ Trần Hùng' });
  return { calls, user };
}

const input = () => screen.getByRole('textbox', { name: 'Nhập tin nhắn luyện tập' });
const messageCalls = (calls) => calls.filter((c) => c.key.endsWith('/messages'));

describe('PracticePage: màn mở đầu', () => {
  it('hiện khối thông báo và nút bắt đầu, không có phần chọn bối cảnh', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Luyện tập nhận biết lừa đảo' })).toBeInTheDocument();
    expect(screen.getByText('Trước khi bắt đầu')).toBeInTheDocument();
    expect(screen.getByText(/được gửi tới AI để tạo câu trả lời/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đồng ý và bắt đầu' })).toBeEnabled();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText(/Cơ quan chức năng liên hệ|Cơ hội việc làm|Giao hàng và tài khoản|Người quen nhắn tin/)).not.toBeInTheDocument();
    expect(screen.queryByText('Ngẫu nhiên')).not.toBeInTheDocument();
  });

  it('bấm bắt đầu không gửi lựa chọn nào và mở khung chat, không lộ đáp án', async () => {
    const { calls } = await startChat();
    const start = calls.find((c) => c.key === 'POST /practice/sessions');
    expect(start.body).toEqual({});
    expect(screen.getByRole('note')).toHaveTextContent('CHẾ ĐỘ MÔ PHỎNG — Dữ liệu giả lập');
    expect(screen.getByText(OPENING)).toBeInTheDocument();
    expect(screen.getByText('Lượt 0/10')).toBeInTheDocument();
    expect(screen.queryByText(/Kịch bản lừa đảo|Người bình thường/)).not.toBeInTheDocument();
  });

  it('đang chuẩn bị thì khóa nút; lỗi mạng hiện toast và cho bấm lại', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    renderPage({
      'POST /practice/sessions': async () => {
        await gate;
        return { networkError: true };
      },
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Đồng ý và bắt đầu' }));
    expect(screen.getByRole('button', { name: 'Đang chuẩn bị cuộc trò chuyện...' })).toBeDisabled();

    release();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối tới máy chủ');
    expect(screen.getByRole('button', { name: 'Đồng ý và bắt đầu' })).toBeEnabled();
    expect(screen.getByRole('heading', { level: 1, name: 'Luyện tập nhận biết lừa đảo' })).toBeInTheDocument();
  });
});
describe('PracticePage: chat', () => {
  it('gửi tin: xóa ô nhập ngay, hiện tin đang gửi và trạng thái soạn tin, rồi hiện cả hai tin', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const { user } = await startChat({
      'POST /practice/sessions/s1/messages': async () => {
        await gate;
        return { data: SEND_RESULT };
      },
    });

    await user.type(input(), 'Anh là ai?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(input()).toHaveValue('');
    expect(screen.getByText('Anh là ai?')).toBeInTheDocument();
    expect(screen.getByText('Cán bộ Trần Hùng đang soạn tin...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();

    release();
    expect(await screen.findByText('Bot trả lời')).toBeInTheDocument();
    expect(screen.getByText('Anh là ai?')).toBeInTheDocument();
    expect(screen.getByText('Lượt 1/10')).toBeInTheDocument();
    expect(screen.queryByText('Cán bộ Trần Hùng đang soạn tin...')).not.toBeInTheDocument();
  });

  it('Enter gửi tin, Shift+Enter xuống dòng và không gửi', async () => {
    const { calls, user } = await startChat({
      'POST /practice/sessions/s1/messages': () => ({ data: SEND_RESULT }),
    });
    await user.type(input(), 'dòng một{Shift>}{Enter}{/Shift}dòng hai');
    expect(messageCalls(calls)).toHaveLength(0);
    expect(input()).toHaveValue('dòng một\ndòng hai');

    await user.keyboard('{Enter}');
    await waitFor(() => expect(messageCalls(calls)).toHaveLength(1));
    expect(messageCalls(calls)[0].body).toEqual({ content: 'dòng một\ndòng hai' });
  });

  it('lỗi mạng khi gửi: hiện toast, bỏ tin đang gửi và điền lại nội dung đã gõ', async () => {
    const { user } = await startChat({
      'POST /practice/sessions/s1/messages': () => ({ networkError: true }),
    });
    await user.type(input(), 'xin chào');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối tới máy chủ');
    await waitFor(() => expect(input()).toHaveValue('xin chào'));
    expect(screen.queryByText('xin chào', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('đủ 10 lượt: khóa ô nhập nhưng vẫn gửi được nhận định', async () => {
    const { user } = await startChat({
      'POST /practice/sessions/s1/messages': () => ({ data: { ...SEND_RESULT, turnsCount: 10 } }),
    });
    await user.type(input(), 'Anh là ai?');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Bạn đã dùng hết 10 lượt nhắn. Hãy gửi nhận định của bạn.')).toBeInTheDocument();
    expect(input()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gửi nhận định' })).toBeEnabled();
  });
});

describe('PracticePage: nhận định và tổng kết', () => {
  async function openGuess(user) {
    await user.click(screen.getByRole('button', { name: 'Gửi nhận định' }));
    return screen.getByRole('dialog');
  }

  it('hộp thoại: nút gửi bị khóa tới khi chọn, Escape đóng', async () => {
    const { user } = await startChat();
    const dialog = await openGuess(user);
    expect(within(dialog).getByText('Bạn nhận định thế nào về người này?')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Gửi nhận định' })).toBeDisabled();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gửi "Khả năng lừa đảo" rồi hiện tổng kết với dấu hiệu dưới tin của nhân vật', async () => {
    const { calls, user } = await startChat({
      'POST /practice/sessions/s1/guess': () => ({ data: DEBRIEF }),
    });
    const dialog = await openGuess(user);
    await user.click(within(dialog).getByRole('radio', { name: /^Khả năng lừa đảo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi nhận định' }));

    expect(await screen.findByRole('heading', { name: 'Bạn nhận định chính xác!' })).toBeInTheDocument();
    expect(calls.find((c) => c.key === 'POST /practice/sessions/s1/guess').body).toEqual({ guess: 'scam' });
    expect(screen.getByText('Kịch bản lừa đảo')).toBeInTheDocument();
    expect(screen.getByText(/Đáp án: Kịch bản lừa đảo\./)).toBeInTheDocument();

    const flow = screen.getByRole('region', { name: 'Diễn biến cuộc trò chuyện' });
    expect(within(flow).getByText(OPENING)).toBeInTheDocument();
    expect(within(flow).getByText('Dấu hiệu lừa đảo: Xưng là công an qua tin nhắn')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Dấu hiệu cần nhớ' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bài học rút ra' })).toBeInTheDocument();
    expect(screen.getByText('• Công an không yêu cầu chuyển tiền.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem mẹo an toàn' })).toHaveAttribute('href', '/tips');
  });

  it('đoán sai hiện "Chưa chính xác" cùng lựa chọn và đáp án', async () => {
    const { user } = await startChat({
      'POST /practice/sessions/s1/guess': () => ({ data: { ...DEBRIEF, isCorrect: false, userGuess: 'safe' } }),
    });
    const dialog = await openGuess(user);
    await user.click(within(dialog).getByRole('radio', { name: /^Khả năng không lừa đảo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi nhận định' }));

    expect(await screen.findByRole('heading', { name: 'Chưa chính xác' })).toBeInTheDocument();
    expect(
      screen.getByText('Bạn chọn: Khả năng không lừa đảo. Đáp án: Kịch bản lừa đảo.')
    ).toBeInTheDocument();
  });

  it('"Luyện tập lượt mới" quay lại màn mở đầu', async () => {
    const { user } = await startChat({
      'POST /practice/sessions/s1/guess': () => ({ data: DEBRIEF }),
    });
    const dialog = await openGuess(user);
    await user.click(within(dialog).getByRole('radio', { name: /^Khả năng lừa đảo/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi nhận định' }));
    await user.click(await screen.findByRole('button', { name: 'Luyện tập lượt mới' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Luyện tập nhận biết lừa đảo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đồng ý và bắt đầu' })).toBeEnabled();
  });
});
