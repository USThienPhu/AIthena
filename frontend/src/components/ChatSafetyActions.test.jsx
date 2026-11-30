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

describe('ClarificationStepper', () => {
  const questions = [
    { questionCode: 'deposit_for_job', questionText: 'Bạn có phải nạp tiền trước không?' },
    { questionCode: 'secret_or_urgent', questionText: 'Họ có yêu cầu giữ bí mật không?' },
    { questionCode: 'contact_first', questionText: 'Đối phương liên hệ trước phải không?' },
  ];

  it('yêu cầu trả lời đủ các câu hỏi trước khi gửi và trả về đúng mảng answers', async () => {
    const onSubmit = vi.fn();
    render(<ClarificationStepper questions={questions} onSubmit={onSubmit} />);

    const submitBtn = screen.getByRole('button', { name: 'Gửi câu trả lời xác minh' });
    expect(submitBtn).toBeDisabled();

    const yesButtons = screen.getAllByRole('button', { name: 'Có' });
    const noButtons = screen.getAllByRole('button', { name: 'Không' });
    const unsureButtons = screen.getAllByRole('button', { name: 'Không chắc' });

    await userEvent.click(yesButtons[0]);
    await userEvent.click(noButtons[1]);
    expect(submitBtn).toBeDisabled();

    await userEvent.click(unsureButtons[2]);
    expect(submitBtn).toBeEnabled();

    await userEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledWith([
      { questionCode: 'deposit_for_job', answer: 'yes' },
      { questionCode: 'secret_or_urgent', answer: 'no' },
      { questionCode: 'contact_first', answer: 'unsure' },
    ]);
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
    clarificationQuestions: [],
    userFeedback: null,
  };

  it('hiển thị đúng mức Thấp, Trung bình kèm ClarificationStepper, và lưu ý tham khảo AI', () => {
    const { rerender } = render(<ScamResultModal isOpen result={baseResult} onClose={vi.fn()} />);
    expect(screen.getByText('Mức rủi ro: Thấp')).toBeInTheDocument();
    expect(screen.getByText('15/100')).toBeInTheDocument();
    expect(screen.getByText(/Kết quả chỉ mang tính tham khảo của AI/)).toBeInTheDocument();

    rerender(
      <ScamResultModal
        isOpen
        result={{
          ...baseResult,
          initialScore: 52,
          finalScore: 52,
          riskLevel: 'medium',
          analysisSource: 'heuristic',
          clarificationQuestions: [
            { questionCode: 'deposit_for_job', questionText: 'Bạn có phải nạp tiền trước không?' },
          ],
        }}
        onSubmitClarification={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText('Mức rủi ro: Trung bình')).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống AI đang bận, đây là đánh giá nhanh từ bộ lọc kỹ thuật/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi câu trả lời xác minh' })).toBeInTheDocument();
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
  it('bắt buộc qua PrivacyConfirmModal, gọi /scam-check/analyze, trả lời /clarify và gửi /feedback', async () => {
    const calls = mockApi({
      'POST /scam-check/analyze': () => ({
        data: {
          _id: 'check-1',
          initialScore: 50,
          finalScore: 50,
          riskLevel: 'medium',
          scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
          suspiciousSigns: [{ quote: 'Ứng trước tiền', explanation: 'Nghi vấn CTV' }],
          advice: ['Không nạp tiền trước.'],
          clarificationQuestions: [
            { questionCode: 'deposit_for_job', questionText: 'Bạn có phải nạp tiền trước không?' },
          ],
          userFeedback: null,
        },
      }),
      'POST /scam-check/check-1/clarify': () => ({
        data: {
          _id: 'check-1',
          initialScore: 50,
          finalScore: 80,
          riskLevel: 'high',
          scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
          suspiciousSigns: [{ quote: 'Ứng trước tiền', explanation: 'Nghi vấn CTV' }],
          advice: ['Không nạp tiền trước.'],
          clarificationQuestions: [
            { questionCode: 'deposit_for_job', questionText: 'Bạn có phải nạp tiền trước không?', answer: 'yes', scoreDelta: 30 },
          ],
          scoreChangeReason: 'Điểm thay đổi từ 50 thành 80 dựa trên các câu trả lời xác minh của bạn.',
          userFeedback: null,
        },
      }),
      'POST /scam-check/check-1/feedback': () => ({
        data: {
          _id: 'check-1',
          initialScore: 50,
          finalScore: 80,
          riskLevel: 'high',
          scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
          suspiciousSigns: [],
          advice: [],
          scoreChangeReason: 'Điểm thay đổi từ 50 thành 80 dựa trên các câu trả lời xác minh của bạn.',
          userFeedback: 'accurate',
        },
      }),
    });

    const targetUser = { id: 'u2', username: 'TuyenDung_CTV_Online', isFlagged: false, isBlockedByMe: false };
    const messages = [{ _id: 'm1', content: 'Ứng trước tiền nhận hoa hồng' }];

    render(<ChatSafetyActions targetUser={targetUser} messages={messages} />, { wrapper: ToastProvider });

    await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra lừa đảo' }));
    expect(screen.getByRole('heading', { name: 'Xác nhận kiểm tra lừa đảo bằng AI' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Mức rủi ro: Trung bình')).toBeInTheDocument();
    expect(calls[0].body).toEqual({ targetUserId: 'u2' });

    await userEvent.click(screen.getByRole('button', { name: 'Có' }));
    await userEvent.click(screen.getByRole('button', { name: 'Gửi câu trả lời xác minh' }));

    expect(await screen.findByText('Mức rủi ro: Cao')).toBeInTheDocument();
    expect(screen.getByText(/Điểm thay đổi từ 50 thành 80/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Đúng' }));
    await waitFor(() => expect(calls.map((c) => c.key)).toContain('POST /scam-check/check-1/feedback'));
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
