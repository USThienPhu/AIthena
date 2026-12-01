import { useId } from 'react';
import { SPARKLE_PATH } from './Sparkle';

/*
 * Tấm khiên 3D bóng kính màu magenta có dấu tích, quấn quanh bởi vòng quỹ đạo (lấy từ logo AegisAI),
 * kèm vài ngôi sao 4 cánh. Vẽ hoàn toàn bằng SVG, màu lấy từ token trong index.css.
 *
 * Props:
 *  - className: kích thước (ví dụ "h-40 w-auto")
 *  - label: có giá trị thì hình được đọc như một ảnh (role="img"); không có thì là trang trí (aria-hidden)
 *  - animated: khiên bồng bềnh, sao lấp lánh (tự tắt khi người dùng bật giảm chuyển động)
 */

// Đường viền khiên trong hệ tọa độ 500x500, cùng hình với khiên trong Logo.jsx.
const SHIELD_PATH =
  'M250 56 C215 92 140 104 80 96 C76 215 110 345 250 450 C390 345 424 215 420 96 C360 104 285 92 250 56 Z';
const INNER = 'translate(250 253) scale(0.8) translate(-250 -253)';

const SPARKLES = [
  { x: 52, y: 54, size: 22, delay: '0s' },
  { x: 274, y: 42, size: 14, delay: '-1.2s' },
  { x: 286, y: 178, size: 18, delay: '-2.1s' },
  { x: 34, y: 168, size: 10, delay: '-0.7s' },
];

const stop = (offset, color, opacity = 1) => (
  <stop offset={offset} style={{ stopColor: `var(${color})`, stopOpacity: opacity }} />
);

export default function GlossyShield({ className = 'h-48 w-auto', label, animated = true }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ids = {
    front: `gs-front-${uid}`,
    face: `gs-face-${uid}`,
    side: `gs-side-${uid}`,
    rim: `gs-rim-${uid}`,
    orbit: `gs-orbit-${uid}`,
    star: `gs-star-${uid}`,
    glow: `gs-glow-${uid}`,
  };
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };

  return (
    <svg viewBox="0 0 320 240" className={className} focusable="false" {...a11y}>
      <defs>
        <linearGradient id={ids.front} x1="0" y1="0" x2="1" y2="1">
          {stop('0', '--color-brand-primary')}
          {stop('0.55', '--color-glow-pink')}
          {stop('1', '--color-accent-orange')}
        </linearGradient>
        <linearGradient id={ids.face} x1="0.1" y1="0" x2="0.7" y2="1">
          {stop('0', '--color-brand-primary')}
          {stop('1', '--color-accent-orange')}
        </linearGradient>
        <linearGradient id={ids.side} x1="0" y1="0" x2="0" y2="1">
          {stop('0', '--color-brand-hover')}
          {stop('1', '--color-plum-700')}
        </linearGradient>
        <linearGradient id={ids.rim} x1="0" y1="0" x2="1" y2="1">
          {stop('0', '--color-plum-100', 0.95)}
          {stop('0.5', '--color-glow-pink')}
          {stop('1', '--color-accent-orange')}
        </linearGradient>
        <linearGradient id={ids.orbit} x1="0" y1="0" x2="1" y2="0">
          {stop('0', '--color-glow-pink')}
          {stop('1', '--color-accent-orange')}
        </linearGradient>
        <radialGradient id={ids.star}>
          {stop('0.2', '--color-orange-50')}
          {stop('1', '--color-accent-orange')}
        </radialGradient>
        <filter id={ids.glow} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse cx="160" cy="228" rx="62" ry="7" fill="var(--color-brand-deep)" opacity="0.25" />

      {/* Nửa sau vòng quỹ đạo: vẽ trước để nằm sau khiên */}
      <g transform="translate(160 132) rotate(-14)">
        <path d="M-138 0 A138 34 0 0 1 138 0" fill="none" stroke={`url(#${ids.orbit})`} strokeWidth="4" opacity="0.55" />
      </g>

      <g transform="translate(160 122) scale(0.45) translate(-250 -253)">
        <g className={animated ? 'animate-float' : undefined}>
          {/* Thân khiên (độ dày) + ánh xanh trời ở mép dưới */}
          <path d={SHIELD_PATH} transform="translate(0 24)" fill={`url(#${ids.side})`} />
          <path
            d={SHIELD_PATH}
            transform="translate(0 24)"
            fill="none"
            stroke="var(--color-accent-orange)"
            strokeWidth="5"
            opacity="0.55"
          />
          {/* Mặt trước + viền ánh kim */}
          <path d={SHIELD_PATH} fill={`url(#${ids.front})`} />
          <path d={SHIELD_PATH} fill="none" stroke={`url(#${ids.rim})`} strokeWidth="7" strokeLinejoin="round" />
          {/* Mặt lõm bên trong */}
          <path d={SHIELD_PATH} transform={INNER} fill={`url(#${ids.face})`} stroke="#ffffff" strokeOpacity="0.4" strokeWidth="3" />
          {/* Vệt bóng */}
          <path d="M126 132 C166 134 204 122 232 102" fill="none" stroke="#ffffff" strokeWidth="11" strokeLinecap="round" opacity="0.6" />
          <path d="M138 170 C142 250 168 318 220 378" fill="none" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" opacity="0.18" />
          {/* Dấu tích */}
          <path
            d="M186 262 L234 308 L322 212"
            transform="translate(0 8)"
            fill="none"
            stroke="var(--color-brand-deep)"
            strokeWidth="32"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.28"
          />
          <path
            d="M186 262 L234 308 L322 212"
            fill="none"
            stroke="#ffffff"
            strokeWidth="32"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>

      {/* Nửa trước vòng quỹ đạo + "vệ tinh" nhỏ */}
      <g transform="translate(160 132) rotate(-14)">
        <path d="M-138 0 A138 34 0 0 0 138 0" fill="none" stroke={`url(#${ids.orbit})`} strokeWidth="5" />
        <circle cx="96" cy="24.5" r="7" fill="var(--color-accent-orange)" stroke="#ffffff" strokeWidth="2" />
      </g>

      <g filter={`url(#${ids.glow})`}>
        {SPARKLES.map((star) => (
          <g key={`${star.x}-${star.y}`} transform={`translate(${star.x - star.size / 2} ${star.y - star.size / 2})`}>
            <g
              className={animated ? 'animate-twinkle' : undefined}
              style={{ animationDelay: star.delay, transformBox: 'fill-box', transformOrigin: 'center' }}
            >
              <path d={SPARKLE_PATH} transform={`scale(${star.size / 24})`} fill={`url(#${ids.star})`} />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}
