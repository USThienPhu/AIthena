// Các vòng tròn đồng tâm như sóng radar quét, sáng dần vào tâm: gợi ý AI đang "rà soát" để bảo vệ người dùng.
// Thuần trang trí: aria-hidden, không nhận sự kiện chuột. Màu theo currentColor để dùng được trên nền sáng/tối.
const RINGS = [280, 240, 200, 160, 120, 80];

export default function PulseRings({ className = '' }) {
  return (
    <svg
      viewBox="0 0 600 600"
      className={`pointer-events-none ${className}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      {RINGS.map((r, index) => (
        <circle
          key={r}
          cx="300"
          cy="300"
          r={r}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeOpacity={0.1 + index * 0.06}
          strokeDasharray={index % 2 === 1 ? '2 10' : undefined}
          strokeLinecap="round"
        />
      ))}
      {/* Tia quét */}
      <path d="M300 300 L300 20" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.25" strokeLinecap="round" />
      <path d="M300 300 L498 102" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.15" strokeLinecap="round" />
    </svg>
  );
}
