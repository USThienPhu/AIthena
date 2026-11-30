import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flag,
  LoaderCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import axiosInstance from '../api/axiosInstance';
import getErrorMessage from '../api/getErrorMessage';
import { useToast } from '../context/ToastContext';
import { REPORT_REASONS } from '../components/ReportModal';

const REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((item) => [item.value, item.label]));

const BLACKLIST_TYPE_LABELS = {
  bank_account: 'STK ngân hàng',
  link: 'Đường link',
  user: 'Tài khoản',
};

const BLACKLIST_STATUS_STYLES = {
  pending: {
    label: 'Chờ duyệt',
    badge: 'border-risk-medium-border bg-risk-medium-bg text-risk-medium-text',
  },
  confirmed: {
    label: 'Đã xác nhận',
    badge: 'border-risk-high-border bg-risk-high-bg text-risk-high-text',
  },
  dismissed: {
    label: 'Đã gỡ',
    badge: 'border-slate-200 bg-slate-100 text-slate-600',
  },
};

function formatEvidencePreview(msg) {
  if (!msg) return '';
  if (msg.content && msg.content.trim()) return msg.content;
  if (msg.qrData?.isVietQR) {
    const bank = msg.qrData.bankName || 'Ngân hàng';
    const stk = msg.qrData.accountNumber || '---';
    return `[Ảnh QR ${bank} - STK: ${stk}]`;
  }
  return '[Hình ảnh]';
}

export default function AdminPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('users');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [overview, setOverview] = useState({ flaggedUsers: [], recentReports: [], blacklist: [] });
  const [selectedUser, setSelectedUser] = useState(null);
  const [updatingId, setUpdatingId] = useState('');

  const loadOverview = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const { data } = await axiosInstance.get('/admin/overview');
      setOverview({
        flaggedUsers: data.flaggedUsers || [],
        recentReports: data.recentReports || [],
        blacklist: data.blacklist || [],
      });
      setStatus('ready');
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải dữ liệu quản trị.'));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!selectedUser) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') setSelectedUser(null);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedUser]);

  async function handleUpdateBlacklist(itemId, nextStatus) {
    if (updatingId) return;
    setUpdatingId(itemId);
    try {
      const { data } = await axiosInstance.patch(`/admin/blacklist/${itemId}`, { status: nextStatus });
      setOverview((prev) => ({
        ...prev,
        blacklist: prev.blacklist.map((item) => (item._id === itemId ? data : item)),
        flaggedUsers:
          data.type === 'user'
            ? prev.flaggedUsers.map((u) =>
                u._id === data.value || u.username?.toLowerCase() === String(data.value).toLowerCase()
                  ? { ...u, isFlagged: nextStatus === 'confirmed' }
                  : u
              )
            : prev.flaggedUsers,
      }));
      showToast(
        nextStatus === 'confirmed' ? 'Đã xác nhận đưa vào Blacklist.' : 'Đã gỡ mục khỏi Blacklist.',
        { type: 'success' }
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể cập nhật trạng thái Blacklist.'), { type: 'error' });
    } finally {
      setUpdatingId('');
    }
  }

  const userReports = selectedUser
    ? overview.recentReports.filter((r) => String(r.reportedUserId?._id || r.reportedUserId) === String(selectedUser._id))
    : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-brand-primary" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">Quản trị</h1>
            <p className="text-sm text-slate-600">
              Theo dõi tài khoản bị báo cáo nhiều lần và phê duyệt danh sách đen (Blacklist).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          disabled={status === 'loading'}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 transition-colors duration-200 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Làm mới
        </button>
      </div>

      <div role="tablist" aria-label="Danh mục quản trị" className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors duration-200 ${
            activeTab === 'users'
              ? 'bg-brand-soft text-brand-primary'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Flag className="h-4 w-4" aria-hidden="true" />
          Tài khoản bị báo cáo nhiều
          <span className="rounded-full bg-white px-2 py-0.5 font-mono text-xs text-slate-900">
            {overview.flaggedUsers.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'blacklist'}
          onClick={() => setActiveTab('blacklist')}
          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors duration-200 ${
            activeTab === 'blacklist'
              ? 'bg-brand-soft text-brand-primary'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          Danh sách Blacklist
          <span className="rounded-full bg-white px-2 py-0.5 font-mono text-xs text-slate-900">
            {overview.blacklist.length}
          </span>
        </button>
      </div>

      {status === 'loading' && (
        <div role="status" className="mt-8 flex items-center gap-2 text-sm text-slate-600">
          <LoaderCircle className="h-4 w-4 animate-spin text-brand-primary" aria-hidden="true" />
          Đang tải dữ liệu quản trị...
        </div>
      )}

      {status === 'error' && (
        <div className="mt-6 rounded-2xl border border-risk-high-border bg-risk-high-bg p-4">
          <p role="alert" className="text-sm text-risk-high-text">
            {error}
          </p>
          <button
            type="button"
            onClick={loadOverview}
            className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      )}

      {status === 'ready' && activeTab === 'users' && (
        <div className="mt-6">
          {overview.flaggedUsers.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              Chưa có tài khoản nào bị báo cáo.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Tài khoản</th>
                    <th className="px-4 py-3">Số lượt báo cáo</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Bằng chứng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {overview.flaggedUsers.map((u) => (
                    <tr key={u._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">{u.username}</td>
                      <td className="px-4 py-3 font-mono text-slate-900">{u.reportCount}</td>
                      <td className="px-4 py-3">
                        {u.isFlagged ? (
                          <span className="rounded-full border border-risk-high-border bg-risk-high-bg px-2.5 py-0.5 text-xs font-semibold text-risk-high-text">
                            Đã gắn cờ cảnh báo
                          </span>
                        ) : (
                          <span className="rounded-full border border-risk-medium-border bg-risk-medium-bg px-2.5 py-0.5 text-xs font-semibold text-risk-medium-text">
                            Đang theo dõi
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 transition-colors duration-200 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem bằng chứng
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {status === 'ready' && activeTab === 'blacklist' && (
        <div className="mt-6">
          {overview.blacklist.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              Danh sách Blacklist hiện đang trống.
            </p>
          ) : (
            <div className="space-y-3">
              {overview.blacklist.map((item) => {
                const badgeStyle = BLACKLIST_STATUS_STYLES[item.status] || BLACKLIST_STATUS_STYLES.pending;
                const busy = updatingId === item._id;
                return (
                  <div
                    key={item._id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-900">
                          {BLACKLIST_TYPE_LABELS[item.type] || item.type}
                        </span>
                        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyle.badge}`}>
                          {badgeStyle.label}
                        </span>
                        <span className="font-mono text-xs text-slate-600">{item.reportCount} báo cáo</span>
                      </div>
                      <p className="break-all font-mono text-sm font-semibold text-slate-900">
                        {item.value}
                        {item.bankBin ? ` (BIN: ${item.bankBin})` : ''}
                      </p>
                      {item.reasonSummary && <p className="text-xs text-slate-600">{item.reasonSummary}</p>}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || item.status === 'confirmed'}
                        onClick={() => handleUpdateBlacklist(item._id, 'confirmed')}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-brand-primary px-3.5 text-xs font-semibold text-white transition-colors duration-200 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Xác nhận
                      </button>
                      <button
                        type="button"
                        disabled={busy || item.status === 'dismissed'}
                        onClick={() => handleUpdateBlacklist(item._id, 'dismissed')}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-900 transition-colors duration-200 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Gỡ bỏ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedUser(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="evidence-modal-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 id="evidence-modal-title" className="text-base font-semibold text-slate-900">
                  Bằng chứng báo cáo: {selectedUser.username}
                </h2>
                <p className="text-xs text-slate-600">Tổng số báo cáo: {selectedUser.reportCount}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Đóng chi tiết bằng chứng"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              {userReports.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  Chưa có bản ghi báo cáo chi tiết nào kèm theo tài khoản này.
                </p>
              ) : (
                userReports.map((rep) => (
                  <div key={rep._id} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Người báo cáo: {rep.reporterId?.username || 'Không rõ'}
                      </span>
                      <span className="rounded-full border border-risk-high-border bg-risk-high-bg px-2.5 py-0.5 text-xs font-semibold text-risk-high-text">
                        {REASON_LABELS[rep.reason] || rep.reason}
                      </span>
                    </div>
                    {rep.description && <p className="text-xs leading-relaxed text-slate-900">{rep.description}</p>}
                    {rep.evidenceMessageIds?.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs font-semibold text-slate-600">Tin nhắn bằng chứng:</p>
                        {rep.evidenceMessageIds.map((msg, idx) => (
                          <div
                            key={msg._id || idx}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                          >
                            <p>{formatEvidencePreview(msg)}</p>
                            {msg.extractedLinks?.length > 0 && (
                              <p className="mt-1 break-all font-mono text-risk-high-text">
                                Link: {msg.extractedLinks.join(', ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="min-h-11 cursor-pointer rounded-xl bg-brand-primary px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-hover"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
