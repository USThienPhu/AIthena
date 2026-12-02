// Nhãn nhỏ phía trên tiêu đề: vạch gradient hồng → cam + chữ thường, ví dụ "Cẩm nang phòng chống lừa đảo".
export function Eyebrow({ children, className = '' }) {
  return (
    <p className={`flex items-center gap-2.5 text-sm font-semibold text-brand-hover ${className}`}>
      <span className="bg-gradient-warm h-1.5 w-8 shrink-0 rounded-full" aria-hidden="true" />
      {children}
    </p>
  );
}

/**
 * Khối tiêu đề dùng chung cho các trang nội dung.
 * Props: eyebrow, title, description, actions (nút bên phải), art (minh họa trang trí).
 */
export default function PageHeader({ eyebrow, title, description, actions, art }) {
  return (
    <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 flex-1 animate-rise-in">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance text-plum-900 sm:text-4xl">{title}</h1>
        {description && (
          <div className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">{description}</div>
        )}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {art && <div className="hidden shrink-0 sm:block">{art}</div>}
    </div>
  );
}
