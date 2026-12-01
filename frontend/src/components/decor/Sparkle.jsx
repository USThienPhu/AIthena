// Ngôi sao 4 cánh (họa tiết chủ đạo của bộ nhận diện). Thuần trang trí nên luôn aria-hidden.
export const SPARKLE_PATH =
  'M12 0 C12.9 7.6 16.4 11.1 24 12 C16.4 12.9 12.9 16.4 12 24 C11.1 16.4 7.6 12.9 0 12 C7.6 11.1 11.1 7.6 12 0 Z';

export default function Sparkle({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d={SPARKLE_PATH} fill="currentColor" />
    </svg>
  );
}
