// Logo AegisAI: khiên hồng chứa trái đào, vòng quỹ đạo và các ngôi sao.
// Flat art: chỉ dùng màu phẳng, không gradient/filter. Nội dung trùng với public/favicon.svg,
// nếu sửa hình vẽ thì cập nhật cả hai file.
// Kích thước điều khiển bằng className (ví dụ "h-8 w-8"). Logo mang tính trang trí vì luôn đi kèm chữ "AegisAI".
export default function Logo({ className = 'h-8 w-8' }) {
  return (
    <svg
      viewBox="0 0 500 500"
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Nửa sau vòng quỹ đạo */}
      <g data-layer="back-orbit" transform="translate(250 265) rotate(-18)">
        <path d="M-225 0 A225 62 0 0 1 225 0 A225 38 0 0 0 -225 0 Z" fill="#FFD1DD" stroke="#F07198" strokeWidth="4" />
      </g>

      {/* Khiên bảo vệ */}
      <g data-layer="shield" transform="translate(32.5 32.5) scale(0.87)">
        <path
          d="M250 56 C215 92 140 104 80 96 C76 215 110 345 250 450 C390 345 424 215 420 96 C360 104 285 92 250 56 Z"
          fill="#9C1D42"
          stroke="#9C1D42"
          strokeWidth="12"
        />
        <g transform="translate(250 245) scale(0.91) translate(-250 -245)">
          <path
            d="M250 56 C215 92 140 104 80 96 C76 215 110 345 250 450 C390 345 424 215 420 96 C360 104 285 92 250 56 Z"
            fill="#F07198"
          />
        </g>
        <g transform="translate(250 245) scale(0.845) translate(-250 -245)">
          <path d="M80 132 C82.1 190 94.4 249.7 124.7 307.1" fill="none" stroke="#FFC2D4" strokeWidth="9" />
        </g>
        <g transform="translate(250 245) scale(0.78) translate(-250 -245)">
          <path
            d="M250 56 C215 92 140 104 80 96 C76 215 110 345 250 450 C390 345 424 215 420 96 C360 104 285 92 250 56 Z"
            fill="#D83D67"
            stroke="#9C1D42"
            strokeWidth="4"
          />
        </g>
      </g>

      {/* Trái đào trung tâm */}
      <g data-layer="peach" transform="translate(32.5 32.5) scale(0.87)">
        <g stroke="#9C1D42" strokeWidth="4">
          <g>
            <path d="M248 208 C238 182 210 170 184 176 L248 208 Z" fill="#FFE0E8" />
            <path d="M248 208 C228 212 198 198 184 176 L248 208 Z" fill="#F07198" />
          </g>
          <g transform="translate(500 0) scale(-1 1)">
            <path d="M248 208 C238 182 210 170 184 176 L248 208 Z" fill="#FFE0E8" />
            <path d="M248 208 C228 212 198 198 184 176 L248 208 Z" fill="#F07198" />
          </g>
        </g>
        <g stroke="#9C1D42" strokeWidth="5">
          <path d="M250 208 C232 186 184 184 176 226 C170 268 205 304 250 324 C244 290 244 240 250 208 Z" fill="#FFB2C5" />
          <path d="M250 208 C268 186 316 184 324 226 C330 268 295 304 250 324 C244 290 244 240 250 208 Z" fill="#F27A9C" />
        </g>
        <path d="M198 252 C190 234 198 214 214 212 C205 224 205 238 198 252 Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3" />
      </g>

      {/* Các ngôi sao 4 cánh */}
      <g data-layer="stars">
        <path d="M250 129 Q254 138 263 142 Q254 146 250 155 Q246 146 237 142 Q246 138 250 129 Z" fill="#FFFFFF" />
        <path d="M250 349 Q253 357 261 360 Q253 363 250 371 Q247 363 239 360 Q247 357 250 349 Z" fill="#FFFFFF" />
        <path
          d="M62 24 Q68 50 94 56 Q68 62 62 88 Q56 62 30 56 Q56 50 62 24 Z"
          fill="#FFD1DD"
          stroke="#9C1D42"
          strokeWidth="4"
        />
        <path
          d="M440 398 Q444 414 460 418 Q444 422 440 438 Q436 422 420 418 Q436 414 440 398 Z"
          fill="#FFD1DD"
          stroke="#9C1D42"
          strokeWidth="3.5"
        />
      </g>

      {/* Nửa trước vòng quỹ đạo */}
      <g data-layer="front-orbit" transform="translate(250 265) rotate(-18)">
        <path d="M-225 0 A225 62 0 0 0 225 0 A225 38 0 0 1 -225 0 Z" fill="#FFD1DD" stroke="#9C1D42" strokeWidth="4" />
      </g>
    </svg>
  );
}
