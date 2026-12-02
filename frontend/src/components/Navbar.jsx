import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  History,
  Lightbulb,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

const NAV_ITEMS = [
  { to: '/', label: 'Tin nhắn', Icon: MessageCircle, end: true, userOnly: true },
  { to: '/history', label: 'Lịch sử', Icon: History, userOnly: true },
  { to: '/tips', label: 'Mẹo an toàn', Icon: Lightbulb, userOnly: true },
  { to: '/practice', label: 'Luyện tập', Icon: GraduationCap, userOnly: true },
  { to: '/admin', label: 'Quản trị', Icon: ShieldCheck, adminOnly: true },
];

// Nền mận đậm: mục đang mở sáng nền nhẹ, chữ trắng và có vạch gradient hồng → cam phía dưới; mục khác chữ hồng nhạt.
function linkClass({ isActive }) {
  return `relative flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors duration-200 after:pointer-events-none after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:rounded-full after:bg-linear-to-r after:from-glow-pink after:to-accent-orange after:transition-opacity after:duration-200 ${
    isActive
      ? 'bg-white/10 text-white after:opacity-100'
      : 'text-plum-200 after:opacity-0 hover:bg-white/5 hover:text-white'
  }`;
}

const LOGOUT_CLASS =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/20 px-3.5 text-sm font-semibold text-white transition-colors duration-200 hover:border-white/40 hover:bg-white/10';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = user?.role === 'admin';
  const items = NAV_ITEMS.filter((item) => (isAdmin ? !item.userOnly : !item.adminOnly));

  function handleLogout() {
    setMenuOpen(false);
    // Điều hướng thẳng về /login để không bị gắn "trang đang mở dở" cho lần đăng nhập sau.
    navigate('/login', { replace: true });
    logout();
  }

  function renderLinks() {
    return items.map(({ to, label, Icon, end }) => (
      <NavLink key={to} to={to} end={end} className={linkClass} onClick={() => setMenuOpen(false)}>
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </NavLink>
    ));
  }

  return (
    <header
      className="sticky top-0 z-30 border-b border-white/10 bg-plum-950/95 shadow-[0_8px_24px_-16px_rgb(31_4_19/0.8)] backdrop-blur-md"
      onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
    >
      {/* Vệt sáng gradient mảnh dưới đáy Navbar, chỉ để trang trí. */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-glow-pink/0 via-glow-pink/60 to-accent-orange/70"
        aria-hidden="true"
      />
      <div className="flex h-14 items-center gap-4 px-4">
        <NavLink
          to={isAdmin ? '/admin' : '/'}
          className="flex items-center gap-2 rounded-xl"
          aria-label={isAdmin ? 'AegisAI - về trang quản trị' : 'AegisAI - về trang tin nhắn'}
        >
          <Logo className="h-8 w-8 shrink-0" />
          <span className="text-lg font-extrabold tracking-tight text-white">
            Aegis<span className="text-gradient-warm">AI</span>
          </span>
        </NavLink>

        <nav aria-label="Điều hướng chính" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
          {renderLinks()}
        </nav>

        <div className="ml-auto hidden items-center gap-3 lg:flex">
          <span
            className="flex max-w-48 items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-sm font-medium text-plum-100"
            title={user?.username}
          >
            <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{user?.username}</span>
          </span>
          <button type="button" onClick={handleLogout} className={LOGOUT_CLASS}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
          className="ml-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-white transition-colors duration-200 hover:bg-white/10 lg:hidden"
        >
          {menuOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="space-y-1 border-t border-white/10 bg-plum-950 p-3 lg:hidden">
          <nav aria-label="Điều hướng chính (di động)" className="space-y-1">
            {renderLinks()}
          </nav>
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-plum-100">
              <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{user?.username}</span>
            </span>
            <button type="button" onClick={handleLogout} className={LOGOUT_CLASS}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
