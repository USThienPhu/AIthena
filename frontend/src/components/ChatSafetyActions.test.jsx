import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ToastProvider } from '../context/ToastContext';
import { mockApi } from '../test/mockApi';
import FlaggedBanner from './FlaggedBanner';
import PrivacyConfirmModal from './PrivacyConfirmModal';
import ScamResultModal from './ScamResultModal';
import ReportModal, { REPORT_REASONS } from './ReportModal';
import ChatSafetyActions from './ChatSafetyActions';
import ClarificationStepper from './ClarificationStepper';

afterEach(() => {
  vi.useRealTimers();
});

describe('FlaggedBanner', () => {
  it('ẩn khi user chưa bị gắn cờ và hiện cảnh báo + số báo cáo khi isFlagged = true', () => {
    const { rerender } = render(<FlaggedBanner user={{ username: 'an_toan', isFlagged: false, reportCount: 1 }} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    rerender(<FlaggedBanner user={{ username: 'HoTro_MoMo_247', isFlagged: true, reportCount: 4 }} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Tài khoản này đã bị nhiều người dùng báo cáo. Hãy thận trọng khi giao dịch.');
    expect(alert).toHaveTextContent('4 báo cáo');
  });
});

describe('ClarificationStepper (gợi ý câu hỏi kiểm chứng đối phương)', () => {
  const questions = [
    'Chị cho em xin tên công ty và số hotline để em gọi xác nhận trước nhé?',
    'Sao phải ứng tiền trước mới được nhận đơn vậy chị?',
    'Bên mình có hợp đồng gửi qua email công ty không chị?',
    'Câu thứ tư không được hiển thị?',
  ];

  function mockClipboard(writeText) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  }

  it('hiển thị tối đa 3 câu kèm hướng dẫn kiểm tra lại, không còn nút Có / Không / Không chắc', () => {
    render(<ClarificationStepper questions={questions} onUseQuestion={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Gợi ý câu hỏi kiểm chứng đối phương' })).toBeInTheDocument();
    expect(screen.getByText(/Chọn một câu hỏi để nhắn cho đối phương\. Sau khi họ trả lời, hãy bấm/)).toHaveTextContent(
      'Kiểm tra lừa đảo” lại để AI đánh giá chính xác hơn.'
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByText('Câu thứ tư không được hiển thị?')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Điền vào ô chat/ })).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Có' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Không chắc' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi câu trả lời xác minh' })).not.toBeInTheDocument();
  });

  it('bấm "Điền vào ô chat" trả về đúng nội dung câu hỏi', async () => {
    const onUseQuestion = vi.fn();
    render(<ClarificationStepper questions={questions} onUseQuestion={onUseQuestion} />);

    await userEvent.click(screen.getAllByRole('button', { name: /^Điền vào ô chat/ })[1]);

    expect(onUseQuestion).toHaveBeenCalledWith('Sao phải ứng tiền trước mới được nhận đơn vậy chị?');
  });

  it('nút Sao chép ghi câu hỏi vào clipboard và báo đã sao chép', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);
    render(<ClarificationStepper questions={questions} />);

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^Sao chép:/ })[0]);
    });

    expect(writeText).toHaveBeenCalledWith(questions[0]);
    expect(screen.getByRole('button', { name: `Đã sao chép: ${questions[0]}` })).toBeInTheDocument();
    expect(screen.getByText('Đã sao chép câu hỏi.')).toBeInTheDocument();
  });

  it('sao chép thất bại thì hướng dẫn sao chép thủ công', async () => {
    mockClipboard(vi.fn().mockRejectedValue(new Error('denied')));
    render(<ClarificationStepper questions={questions} />);

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^Sao chép:/ })[0]);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Không thể sao chép tự động.');
  });

  it('không có onUseQuestion thì ẩn nút "Điền vào ô chat"; không có câu hỏi thì không hiện gì', () => {
    const { rerender, container } = render(<ClarificationStepper questions={questions} />);
    expect(screen.queryByRole('button', { name: /^Điền vào ô chat/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Sao chép:/ })).toHaveLength(3);

    rerender(<ClarificationStepper questions={['', '   ']} onUseQuestion={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ScamResultModal', () => {
  const baseResult = {
    _id: 'sc1',
    initialScore: 15,
    finalScore: 15,
    riskLevel: 'low',
    scamType: 'Không phát hiện dấu hiệu lừa đảo',
    suspiciousSigns: [],
    advice: ['Kiểm tra kỹ tên người nhận trước khi chuyển tiền.'],
    suggestedQuestions: [],
    userFeedback: null,
  };

  it('hiển thị đúng mức Thấp, Trung bình kèm gợi ý câu hỏi kiểm chứng, và lưu ý tham khảo AI', () => {
    const { rerender } = render(<ScamResultModal isOpen result={baseResult} onClose={vi.fn()} />);
    expect(screen.getByText('Mức rủi ro: Thấp')).toBeInTheDocument();
    expect(screen.getByText('15/100')).toBeInTheDocument();
    expect(screen.getByText(/Kết quả chỉ mang tính tham khảo của AI/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gợi ý câu hỏi kiểm chứng đối phương' })).not.toBeInTheDocument();

    rerender(
      <ScamResultModal
        isOpen
        result={{
          ...baseResult,
          initialScore: 52,
          finalScore: 52,
          riskLevel: 'medium',
          analysisSource: 'heuristic',
          suggestedQuestions: ['Chị cho em xin tên công ty nhé?'],
        }}
        onUseQuestion={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText('Mức rủi ro: Trung bình')).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống AI đang bận, đây là đánh giá nhanh từ bộ lọc kỹ thuật/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gợi ý câu hỏi kiểm chứng đối phương' })).toBeInTheDocument();
    expect(screen.getByText('Chị cho em xin tên công ty nhé?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Điền vào ô chat/ })).toBeInTheDocument();
  });

  it('mức Cao không hiện gợi ý câu hỏi dù dữ liệu có câu hỏi', () => {
    render(
      <ScamResultModal
        isOpen
        result={{ ...baseResult, finalScore: 85, riskLevel: 'high', suggestedQuestions: ['Anh là ai vậy?'] }}
        onUseQuestion={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole('heading', { name: 'Gợi ý câu hỏi kiểm chứng đối phương' })).not.toBeInTheDocument();
    expect(screen.queryByText('Anh là ai vậy?')).not.toBeInTheDocument();
  });

  it('khóa nút "Tôi đã kiểm tra và vẫn muốn tiếp tục" trong 3 giây khi rủi ro Cao', () => {
    vi.useFakeTimers();
    const onContinueAnyway = vi.fn();

    render(
      <ScamResultModal
        isOpen
        result={{
          ...baseResult,
          initialScore: 88,
          finalScore: 88,
          riskLevel: 'high',
          suspiciousSigns: [{ quote: 'Chuyển 500k xác minh', explanation: 'Đòi chuyển tiền khẩn cấp' }],
        }}
        onClose={vi.fn()}
        onContinueAnyway={onContinueAnyway}
        onBlockAndReport={vi.fn()}
      />
    );

    expect(screen.getByText('Mức rủi ro: Cao')).toBeInTheDocument();
    const continueBtn = screen.getByRole('button', { name: /Tôi đã kiểm tra và vẫn muốn tiếp tục/ });
    expect(continueBtn).toBeDisabled();
    expect(continueBtn).toHaveTextContent('3s...');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(continueBtn).toHaveTextContent('2s...');
    expect(continueBtn).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(continueBtn).toBeEnabled();
    expect(continueBtn).toHaveTextContent('Tôi đã kiểm tra và vẫn muốn tiếp tục');

    fireEvent.click(continueBtn);
    expect(onContinueAnyway).toHaveBeenCalledTimes(1);
  });

  it('gọi onFeedback với đúng giá trị accurate / inaccurate', async () => {
    const onFeedback = vi.fn();
    render(<ScamResultModal isOpen result={baseResult} onClose={vi.fn()} onFeedback={onFeedback} />);

    await userEvent.click(screen.getByRole('button', { name: 'Đúng' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sai' }));

    expect(onFeedback).toHaveBeenNthCalledWith(1, 'sc1', 'accurate');
    expect(onFeedback).toHaveBeenNthCalledWith(2, 'sc1', 'inaccurate');
  });
});

describe('ReportModal', () => {
  const targetUser = { id: 'u-scam', username: 'HoTro_MoMo_247' };
  const sampleMessages = Array.from({ length: 7 }, (_, i) => ({
    _id: `m${i + 1}`,
    content: `Tin nhắn số ${i + 1}`,
  }));

  it('hiển thị đủ 5 lý do, bắt buộc chọn lý do và giới hạn tối đa 5 tin nhắn gần nhất làm bằng chứng', async () => {
    const onSubmit = vi.fn();
    render(
      <ReportModal isOpen targetUser={targetUser} messages={sampleMessages} onSubmit={onSubmit} onClose={vi.fn()} />
    );

    expect(screen.getAllByRole('radio')).toHaveLength(REPORT_REASONS.length);
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    expect(screen.queryByText('Tin nhắn số 1')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(screen.getByText('Vui lòng chọn lý do báo cáo.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByLabelText(/Gửi link giả mạo/));
    await userEvent.type(screen.getByLabelText(/Mô tả chi tiết/), '  Gửi link lừa đảo  ');
    const checkboxes = screen.getAllByRole('checkbox');
    await userEvent.click(checkboxes[0]);
    await userEvent.click(checkboxes[4]);

    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));

    expect(onSubmit).toHaveBeenCalledWith({
      reportedUserId: 'u-scam',
      reason: 'phishing',
      description: 'Gửi link lừa đảo',
      evidenceMessageIds: ['m3', 'm7'],
    });
  });
});

describe('ChatSafetyActions (tích hợp API thật & ToastContext)', () => {
  it('bắt buộc qua PrivacyConfirmModal, gọi /scam-check/analyze, gửi /feedback; "Điền vào ô chat" đóng modal và trả câu hỏi', async () => {
    const mediumResult = {
      _id: 'check-1',
      initialScore: 50,
      finalScore: 50,
      riskLevel: 'medium',
      scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
      suspiciousSigns: [{ quote: 'Ứng trước tiền', explanation: 'Nghi vấn CTV' }],
      advice: ['Không nạp tiền trước.'],
      suggestedQuestions: ['Chị cho em xin tên công ty và số hotline để em gọi xác nhận trước nhé?'],
      userFeedback: null,
    };
    const calls = mockApi({
      'POST /scam-check/analyze': () => ({ data: mediumResult }),
      'POST /scam-check/check-1/feedback': () => ({ data: { ...mediumResult, userFeedback: 'accurate' } }),
    });
    const onUseQuestion = vi.fn();

    const targetUser = { id: 'u2', username: 'TuyenDung_CTV_Online', isFlagged: false, isBlockedByMe: false };
    const messages = [{ _id: 'm1', content: 'Ứng trước tiền nhận hoa hồng' }];

    render(<ChatSafetyActions targetUser={targetUser} messages={messages} onUseQuestion={onUseQuestion} />, {
      wrapper: ToastProvider,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra lừa đảo' }));
    expect(screen.getByRole('heading', { name: 'Xác nhận kiểm tra lừa đảo bằng AI' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Mức rủi ro: Trung bình')).toBeInTheDocument();
    expect(calls[0].body).toEqual({ targetUserId: 'u2' });
    expect(screen.getByRole('heading', { name: 'Gợi ý câu hỏi kiểm chứng đối phương' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Đúng' }));
    await waitFor(() => expect(calls.map((c) => c.key)).toContain('POST /scam-check/check-1/feedback'));

    await userEvent.click(screen.getByRole('button', { name: /^Điền vào ô chat/ }));

    expect(onUseQuestion).toHaveBeenCalledWith('Chị cho em xin tên công ty và số hotline để em gọi xác nhận trước nhé?');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.map((c) => c.key)).toEqual(['POST /scam-check/analyze', 'POST /scam-check/check-1/feedback']);
  });

  it('gọi POST/DELETE /blocks trước khi gọi onBlockChange và hiện toast dùng chung', async () => {
    const calls = mockApi({
      'POST /blocks': () => ({ data: { blockedId: 'u3', blocked: true } }),
      'DELETE /blocks/u3': () => ({ data: { blockedId: 'u3', blocked: false } }),
    });
    const onBlockChange = vi.fn();
    const targetUser = { id: 'u3', username: 'TuyenDung_CTV_Online', isBlockedByMe: false };

    render(<ChatSafetyActions targetUser={targetUser} messages={[]} onBlockChange={onBlockChange} />, {
      wrapper: ToastProvider,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Chặn' }));
    await waitFor(() => expect(onBlockChange).toHaveBeenNthCalledWith(1, true));
    expect(calls[0].body).toEqual({ blockedId: 'u3' });
    expect(screen.getByText('Đã chặn người dùng này.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Bỏ chặn' }));
    await waitFor(() => expect(onBlockChange).toHaveBeenNthCalledWith(2, false));
    expect(screen.getByText('Đã bỏ chặn người dùng này.')).toBeInTheDocument();
  });

  it('gửi báo cáo trùng (409) hiển thị lỗi trong ReportModal, không đóng modal', async () => {
    mockApi({
      'POST /reports': () => ({ status: 409, data: { message: 'Bạn đã báo cáo tài khoản này trước đó.' } }),
    });

    const targetUser = { id: 'u2', username: 'HoTro_MoMo_247' };
    render(<ChatSafetyActions targetUser={targetUser} messages={[{ _id: 'm1', content: 'hi' }]} />, {
      wrapper: ToastProvider,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Báo cáo' }));
    await userEvent.click(screen.getByLabelText(/Gửi link giả mạo/));
    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));

    expect(await screen.findByText('Bạn đã báo cáo tài khoản này trước đó.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Báo cáo tài khoản' })).toBeInTheDocument();
  });

  it('PrivacyConfirmModal cho phép hủy bỏ kiểm tra', async () => {
    const onCancel = vi.fn();
    render(<PrivacyConfirmModal isOpen targetUsername="demo" onConfirm={vi.fn()} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
