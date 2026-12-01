import GlossyShield from './decor/GlossyShield';

// Minh họa cho empty state của ChatPage: tấm khiên 3D có dấu tích và vòng quỹ đạo,
// thể hiện trò chuyện được AI bảo vệ.
export default function ChatEmptyIllustration({ className = '' }) {
  return <GlossyShield className={className} label="Minh họa cuộc trò chuyện được bảo vệ" />;
}
