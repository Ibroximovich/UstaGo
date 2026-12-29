import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  ClipboardList,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ModeButtons, BotButton } from '@/components/auth/AccountEntry';
import { resolveMediaUrl } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/cn';
import type { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Wrench;
  roles?: UserRole[];
}

const navItems: NavItem[] = [
  { to: '/masters', label: 'Ustalar', icon: Wrench },
  { to: '/orders/my', label: 'Kabinetim', icon: ClipboardList, roles: ['CLIENT'] },
  { to: '/profile', label: 'Profilim', icon: UserIcon, roles: ['CLIENT'] },
  { to: '/master/dashboard', label: 'Kabinet', icon: Briefcase, roles: ['MASTER'] },
  { to: '/master/profile', label: 'Profilim', icon: UserIcon, roles: ['MASTER'] },
  { to: '/admin', label: 'Admin panel', icon: ShieldCheck, roles: ['ADMIN'] },
];

const roleLabel: Record<UserRole, string> = {
  CLIENT: 'Mijoz',
  MASTER: 'Usta',
  ADMIN: 'Admin',
};

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, role, isAuthenticated, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Prevent background scroll when drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  const visibleNavItems = navItems.filter((item) => {
    if (!item.roles) return true;
    return role ? item.roles.includes(role) : false;
  });

  const handleLogout = () => {
    logout();
    setDrawerOpen(false);
    toast.info('Hisobdan muvaffaqiyatli chiqdingiz.');
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-surface-muted text-slate-900">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
              <Wrench className="h-5 w-5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Usta<span className="text-accent-600">Top</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 hidden sm:block">
                Ishonchli ustalar
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Asosiy navigatsiya">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'inline-flex min-h-[44px] items-center gap-2 rounded-control px-3.5 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden items-center gap-2.5 lg:flex">
            {isAuthenticated && user && role ? (
              <>
                <Link
                  to={role === 'MASTER' ? '/master/profile' : '/profile'}
                  className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-2.5 hover:bg-slate-100 transition-colors"
                >
                  {resolveMediaUrl(user.avatarUrl) ? (
                    <img
                      src={resolveMediaUrl(user.avatarUrl) ?? undefined}
                      alt={user.fullName}
                      className="h-7 w-7 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700">
                      {user.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="max-w-[140px] truncate text-sm font-semibold text-slate-800">
                    {user.fullName}
                  </span>
                  <Badge variant={role === 'ADMIN' ? 'danger' : role === 'MASTER' ? 'warning' : 'primary'}>
                    {roleLabel[role]}
                  </Badge>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  leftIcon={<LogOut className="h-4 w-4" />}
                >
                  Chiqish
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Kirish
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="accent" size="sm">
                    Ro‘yxatdan o‘tish
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Menyuni ochish"
            aria-expanded={drawerOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobil navigatsiya menyusi"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside className="fixed inset-y-0 right-0 flex w-[min(320px,88vw)] flex-col bg-white shadow-modal">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <span className="text-base font-extrabold text-slate-900">
                Usta<span className="text-accent-600">Top</span>
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Menyuni yopish"
                className="inline-flex h-11 w-11 items-center justify-center rounded-control text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isAuthenticated && user && role && (
              <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3.5">
                {resolveMediaUrl(user.avatarUrl) ? (
                  <img
                    src={resolveMediaUrl(user.avatarUrl) ?? undefined}
                    alt={user.fullName}
                    className="h-11 w-11 shrink-0 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-700">
                    {user.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{user.fullName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{user.phone}</p>
                  <div className="mt-1.5">
                    <Badge variant={role === 'ADMIN' ? 'danger' : role === 'MASTER' ? 'warning' : 'primary'}>
                      {roleLabel[role]}
                    </Badge>
                  </div>
                </div>
              </div>
            )}

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNavItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-[44px] items-center gap-3 rounded-control px-3.5 text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-700 hover:bg-slate-100',
                    )
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="border-t border-slate-100 p-4 space-y-2">
              {isAuthenticated ? (
                <Button
                  variant="danger"
                  fullWidth
                  leftIcon={<LogOut className="h-4 w-4" />}
                  onClick={handleLogout}
                >
                  Hisobdan chiqish
                </Button>
              ) : (
                <>
                  <Link to="/login" className="block">
                    <Button variant="secondary" fullWidth>
                      Kirish
                    </Button>
                  </Link>
                  <Link to="/register" className="block">
                    <Button variant="accent" fullWidth>
                      Ro‘yxatdan o‘tish
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {user && role !== 'ADMIN' && ['/', '/profile', '/orders/my', '/master/profile',
          '/master/dashboard', '/master/onboarding'].includes(location.pathname) && (
          <section aria-label="Hisob sozlamalari" className="mx-auto mt-4 w-full max-w-lg space-y-3 px-4">
            <ModeButtons />
            {!user.phoneVerifiedAt && (
              <div className="space-y-2 rounded-card border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <p>E’lon yoki taklif yuborish uchun raqamingizni Telegram orqali tasdiqlang.</p>
                <BotButton verify />
                <Button variant="ghost" fullWidth onClick={() => window.location.reload()}>Qayta tekshirish</Button>
              </div>
            )}
          </section>
        )}
        {children}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary-600" />
            <span className="text-sm font-bold text-slate-800">UstaTop</span>
            <span className="text-xs text-slate-400">— Ishonchli ustalar platformasi</span>
          </div>
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} UstaTop. Barcha huquqlar himoyalangan.
          </p>
        </div>
      </footer>
    </div>
  );
}
