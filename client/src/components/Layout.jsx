
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import {
  LayoutDashboard,
  Users,
  Building2,
  UserCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Shield,
  Bell,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';

const MENU = [
  {
    section: 'WORKSPACE',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: '*' },
      { to: '/applicants', label: 'Applicants', icon: UserCheck, roles: ['hr','gm','admin','owner'] },
      { to: '/employees', label: 'Employees', icon: Users, roles: ['hr','gm','admin','owner'] },
      { to: '/departments', label: 'Departments', icon: Building2, roles: ['admin','owner','gm','hr'] },
    ],
  },
  {
    section: 'OPERATIONS',
    items: [
      { to: '/leave', label: 'Leave Management', icon: CalendarDays, roles: '*' },
      { to: '/appraisals', label: 'Performance', icon: ClipboardList, roles: '*' },
      { to: '/attendance', label: 'Attendance', icon: Clock, roles: '*' },
     { to: '/visitors', label: 'Visitor Management', icon: Shield, roles: ['security','admin','owner','gm','hr','dept_head','employee'] },
    ],
  },
  {
    section: 'COMMUNICATION',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell, roles: '*' },
    ],
  },
];

const PAGE_NAMES = {
  '/': 'Dashboard',
  '/applicants': 'Applicants',
  '/employees': 'Employees',
  '/departments': 'Departments',
  '/leave': 'Leave Management',
  '/appraisals': 'Performance Management',
  '/attendance': 'Attendance',
  '/visitors': 'Visitor Security',
  '/notifications': 'Notifications',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadNotifications = () => {
      api.get('/notifications')
        .then(({ data }) => {
          if (mounted) {
            setUnread(data.filter(n => !n.read).length);
          }
        })
        .catch(() => {});
    };

    loadNotifications();

    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const roleName = user?.role
    ? user.role.replaceAll('_', ' ')
    : 'Employee';

  const initials = (user?.name || 'Blue World')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();

  const pageTitle = PAGE_NAMES[location.pathname] || 'Blue World Operations';

  const visibleMenu = MENU.map(group => ({
    ...group,
    items: group.items.filter(item =>
      item.roles === '*' || item.roles.includes(user?.role)
    ),
  })).filter(group => group.items.length > 0);

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-slate-800">

      {/* MOBILE BACKDROP */}
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm md:hidden"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col bg-[#091a32] text-white shadow-2xl transition-transform duration-300 md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >

        {/* BRAND */}
        <div className="flex h-[88px] items-center justify-between border-b border-white/[0.08] px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-lg shadow-black/20">
              <img
                src="/logo.png"
                alt="BLUE WORLD"
                className="h-full w-full object-contain"
              />
            </div>

            <div>
              <h1 className="text-[17px] font-extrabold tracking-[0.13em]">
                BLUE WORLD
              </h1>
              <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-sky-300">
                Enterprise Management
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 md:hidden"
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        {/* SIDEBAR INTRO */}
        <div className="mx-4 mt-5 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-sky-400" />
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-300">
              Connected Workplace
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            One platform for people, performance and operations.
          </p>
        </div>

        {/* NAVIGATION */}
        <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-7">
          {visibleMenu.map(group => (
            <div key={group.section}>
              <p className="mb-3 px-3 text-[9px] font-bold tracking-[0.2em] text-slate-500">
                {group.section}
              </p>

              <div className="space-y-1">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-medium transition-all duration-200 ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-950/30'
                          : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          size={18}
                          strokeWidth={isActive ? 2.4 : 1.8}
                        />

                        <span className="flex-1">{label}</span>

                        {to === '/notifications' && unread > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}

                        {isActive && (
                          <ChevronRight size={15} className="text-white/80" />
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* SIDEBAR FOOTER */}
        <div className="border-t border-white/[0.08] p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/[0.05] p-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-sm font-bold text-white">
              {initials}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">
                {user?.name || 'User'}
              </p>
              <p className="mt-0.5 truncate text-[10px] capitalize text-sky-300">
                {roleName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[12px] font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut size={17} />
            Sign out of Blue World
          </button>

          <p className="mt-4 text-center text-[9px] tracking-wider text-slate-600">
            BLUE WORLD • ENTERPRISE PLATFORM
          </p>
        </div>
      </aside>

      {/* MAIN APPLICATION */}
      <div className="min-h-screen min-w-0 md:pl-[270px]">

        {/* TOP HEADER */}
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 shadow-sm backdrop-blur-xl sm:px-7 lg:px-9">

          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 md:hidden"
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                <span>Blue World</span>
                <ChevronRight size={12} />
                <span className="truncate text-blue-600">{pageTitle}</span>
              </div>

              <h2 className="mt-1 truncate text-lg font-bold tracking-tight text-[#102746] sm:text-xl">
                {pageTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">

            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-400 lg:flex">
              <Search size={15} />
              <span className="text-[11px]">Enterprise workspace</span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
              aria-label="Notifications"
            >
              <Bell size={19} />

              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-bold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>

            <div className="hidden h-9 w-px bg-slate-200 sm:block" />

            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102746] text-xs font-bold text-white">
                {initials}
              </div>
              <div className="max-w-[130px]">
                <p className="truncate text-[11px] font-bold text-slate-800">
                  {user?.name || 'User'}
                </p>
                <p className="truncate text-[10px] capitalize text-slate-400">
                  {roleName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 sm:hidden"
              aria-label="Open notifications"
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="min-h-[calc(100vh-76px)] p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1600px]">
            <Outlet />
          </div>
        </main>

        {/* FOOTER */}
        <footer className="border-t border-slate-200/70 bg-white px-6 py-4">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
            <span>© {new Date().getFullYear()} BLUE WORLD. All rights reserved.</span>
            <span>One Connected System.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
