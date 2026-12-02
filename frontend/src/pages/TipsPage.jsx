import {
  AlertTriangle,
  Briefcase,
  Eye,
  KeyRound,
  Lightbulb,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  SquareCheck,
  TrendingUp,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import GlossyShield from '../components/decor/GlossyShield';

const TIPS = [
  {
    title: 'Giả danh Công an / VNeID',
    Icon: ShieldAlert,
    signs: [
      'Gọi điện hoặc nhắn tin xưng là công an, viện kiểm sát, nói bạn liên quan tới một vụ án.',
      'Yêu cầu cài ứng dụng VNeID "mới" qua đường link hoặc file .apk.',
      'Đòi chuyển tiền vào "tài khoản tạm giữ" và yêu cầu giữ bí mật.',
    ],
    actions: [
      'Cơ quan công an không làm việc hay yêu cầu chuyển tiền qua điện thoại, tin nhắn.',
      'Chỉ cài VNeID từ App Store hoặc Google Play; gọi 113 hoặc đến trụ sở công an gần nhất để xác minh.',
    ],
  },
  {
    title: 'Giả danh MoMo / Ngân hàng đòi OTP',
    Icon: KeyRound,
    signs: [
      'Báo tài khoản có giao dịch bất thường hoặc sắp bị khóa.',
      'Gửi đường link có tên miền gần giống thật, ví dụ m0mo-xacminh.xyz.',
      'Hỏi mã OTP, mật khẩu hoặc yêu cầu đọc mã xác nhận.',
    ],
    actions: [
      'Không bao giờ cung cấp OTP, mật khẩu cho bất kỳ ai, kể cả người xưng là nhân viên.',
      'Liên hệ tổng đài in trên thẻ hoặc trong ứng dụng chính thức để kiểm tra.',
    ],
  },
  {
    title: 'Tuyển CTV online, nạp tiền nhận việc',
    Icon: Briefcase,
    signs: [
      'Việc nhẹ lương cao, làm tại nhà, "ngày kiếm 300k–500k".',
      'Phải ứng trước hoặc nạp tiền để nhận đơn, rút hoa hồng.',
      'Lần đầu được trả thưởng nhỏ để tạo lòng tin, sau đó bị yêu cầu nạp số tiền lớn hơn.',
    ],
    actions: [
      'Công việc thật không bắt bạn trả tiền để được làm việc.',
      'Dừng chuyển tiền ngay khi bị yêu cầu nạp thêm để "rút tiền về".',
    ],
  },
  {
    title: 'Đầu tư lãi khủng',
    Icon: TrendingUp,
    signs: [
      'Cam kết lợi nhuận cao, cố định, "không thể lỗ".',
      'Mời vào nhóm kín trên Telegram/Zalo có nhiều người "khoe lãi".',
      'Sàn hoặc ứng dụng lạ, không rõ pháp nhân.',
    ],
    actions: [
      'Kiểm tra giấy phép của đơn vị trên trang của Ủy ban Chứng khoán Nhà nước hoặc Ngân hàng Nhà nước.',
      'Không chuyển tiền cho cá nhân để "đầu tư hộ".',
    ],
  },
  {
    title: 'Mã QR giả mạo',
    Icon: QrCode,
    signs: [
      'Mã QR dán đè lên mã thật tại cửa hàng, hoặc gửi qua tin nhắn kèm lời hối thúc.',
      'Tên người nhận trên màn hình chuyển khoản không khớp với cửa hàng hay tổ chức.',
      'Số tiền hoặc nội dung chuyển khoản khác với những gì đã thỏa thuận.',
    ],
    actions: [
      'Luôn đọc kỹ tên người nhận và số tiền trước khi xác nhận chuyển.',
      'Dùng nút "Kiểm tra lừa đảo" trong AegisAI khi nhận mã QR từ người lạ.',
    ],
  },
];

export default function TipsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <PageHeader
        eyebrow="Cẩm nang phòng chống lừa đảo"
        title="Mẹo an toàn"
        description="Nhận biết 5 chiêu trò lừa đảo phổ biến tại Việt Nam và cách xử lý khi gặp phải."
        art={<GlossyShield className="h-32 w-auto" />}
      />

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {TIPS.map(({ title, Icon, signs, actions }, index) => (
          <article
            key={title}
            className={`group relative flex flex-col overflow-hidden rounded-3xl border bg-white/90 p-6 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-border hover:shadow-lift ${
              index === 0 ? 'border-brand-border md:col-span-2' : 'border-slate-200'
            }`}
          >
            <span className="bg-gradient-warm absolute inset-x-0 top-0 h-1" aria-hidden="true" />
            <div className="flex items-center gap-3">
              <span className="avatar-brand flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold text-plum-900">{title}</h2>
            </div>

            <div className={`mt-5 grid gap-5 ${index === 0 ? 'md:grid-cols-2' : ''}`}>
              <div>
                <h3 className="inline-flex items-center gap-1.5 rounded-full border border-risk-medium-border bg-risk-medium-bg px-2.5 py-0.5 text-xs font-bold text-risk-medium-text">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Dấu hiệu nhận biết
                </h3>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                  {signs.map((s) => (
                    <li key={s} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-risk-medium-accent" aria-hidden="true" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-hover">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Cách xử lý
                </h3>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                  {actions.map((a) => (
                    <li key={a} className="flex gap-2">
                      <SquareCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-orange-200 bg-orange-50 px-5 py-4 shadow-card">
        <div className="flex items-start gap-3">
          <span className="avatar-brand flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
            <Lightbulb className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-slate-800">
            Nếu đã lỡ chuyển tiền, hãy liên hệ ngay ngân hàng hoặc ví điện tử để yêu cầu phong tỏa giao dịch và trình báo
            cơ quan công an.
          </p>
        </div>
      </div>
    </div>
  );
}
