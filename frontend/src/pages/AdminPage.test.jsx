import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../context/ToastContext';
import { mockApi } from '../test/mockApi';
import AdminPage from './AdminPage';

const SAMPLE_OVERVIEW = {
  flaggedUsers: [
    { _id: 'u-bad', username: 'HoTro_MoMo_247', reportCount: 4, isFlagged: true },
  ],
  recentReports: [
    {
      _id: 'r1',
      reporterId: { _id: 'u1', username: 'demo_user' },
      reportedUserId: { _id: 'u-bad', username: 'HoTro_MoMo_247' },
      reason: 'phishing',
      description: 'Giả danh hỗ trợ MoMo gửi link độc hại',
      evidenceMessageIds: [
        { _id: 'm1', content: 'Vào http://m0mo-xacminh.xyz', extractedLinks: ['http://m0mo-xacminh.xyz'] },
      ],
    },
  ],
  blacklist: [
    {
      _id: 'bl1',
      type: 'link',
      value: 'http://shopee-hoantien.top',
      bankBin: '',
      reportCount: 2,
      status: 'pending',
      reasonSummary: 'Nghi giả mạo Shopee hoàn tiền',
    },
  ],
};

describe('AdminPage (W3-3.2)', () => {
  it('hiển thị danh sách tài khoản bị báo cáo và mở được modal xem bằng chứng', async () => {
    mockApi({
      'GET /admin/overview': () => ({ data: SAMPLE_OVERVIEW }),
    });

    render(<AdminPage />, { wrapper: ToastProvider });

    expect(await screen.findByText('HoTro_MoMo_247')).toBeInTheDocument();
    expect(screen.getByText('Đã gắn cờ cảnh báo')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Xem bằng chứng' }));
    expect(await screen.findByRole('heading', { name: /Bằng chứng báo cáo: HoTro_MoMo_247/ })).toBeInTheDocument();
    expect(screen.getByText(/demo_user/)).toBeInTheDocument();
    expect(screen.getByText(/Giả danh hỗ trợ MoMo gửi link độc hại/)).toBeInTheDocument();
  });

  it('chuyển tab Blacklist và bấm Xác nhận cập nhật trạng thái thành công', async () => {
    const calls = mockApi({
      'GET /admin/overview': () => ({ data: SAMPLE_OVERVIEW }),
      'PATCH /admin/blacklist/bl1': () => ({
        data: { ...SAMPLE_OVERVIEW.blacklist[0], status: 'confirmed' },
      }),
    });

    render(<AdminPage />, { wrapper: ToastProvider });

    await screen.findByText('HoTro_MoMo_247');
    await userEvent.click(screen.getByRole('tab', { name: /Danh sách Blacklist/ }));

    expect(screen.getByText('http://shopee-hoantien.top')).toBeInTheDocument();
    expect(screen.getByText('Chờ duyệt')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

    await waitFor(() => expect(calls.map((c) => c.key)).toContain('PATCH /admin/blacklist/bl1'));
    expect(screen.getByText('Đã xác nhận')).toBeInTheDocument();
    expect(screen.getByText('Đã xác nhận đưa vào Blacklist.')).toBeInTheDocument();
  });

  it('hiện thông báo lỗi và nút Thử lại khi tải dữ liệu thất bại', async () => {
    let attempt = 0;
    mockApi({
      'GET /admin/overview': () => {
        attempt += 1;
        if (attempt === 1) return { status: 500, data: { message: 'Lỗi máy chủ.' } };
        return { data: SAMPLE_OVERVIEW };
      },
    });

    render(<AdminPage />, { wrapper: ToastProvider });

    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ.');
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('HoTro_MoMo_247')).toBeInTheDocument();
  });
});
