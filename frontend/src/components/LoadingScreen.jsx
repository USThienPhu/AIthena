import { LoaderCircle } from 'lucide-react';
import Logo from './Logo';

export default function LoadingScreen({ message = 'Đang tải...' }) {
  return (
    <div
      role="status"
      className="bg-plum-hero flex min-h-screen flex-col items-center justify-center gap-4 text-sm font-medium text-plum-100"
    >
      <Logo className="h-14 w-14 animate-float" />
      <span className="flex items-center gap-2">
        <LoaderCircle className="h-5 w-5 animate-spin text-glow-pink" aria-hidden="true" />
        <span>{message}</span>
      </span>
    </div>
  );
}
