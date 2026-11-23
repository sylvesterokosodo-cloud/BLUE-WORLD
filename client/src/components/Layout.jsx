
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import {
  LayoutDashboard, Users, Building2, UserCheck, CalendarDays,
  ClipboardList, Clock, Shield, Bell, LogOut,
} from 'lucide-react';

const MENU = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: '*' },
  { to: '/applicants', label: 'Applicants', icon: UserCheck, roles: ['hr','gm','admin','owner'] },
  { to: '/employees', label: 'Employees', icon: Users, roles: ['hr','gm','admin','owner'] },
  { to: '/departments', label: 'Departments', icon: Building2, roles: ['admin','owner','gm','hr'] },
  { to: '/leave', label: 'Leave', icon: CalendarDays, roles: '*' },
  { to: '/appraisals', label: 'Appraisals', icon: ClipboardList, roles: '*' },
  { to: '/attendance', label: 'Attendance', icon: Clock, roles: '*' },
  { to: '/visitors', label: 'Visitors', icon: Shield, roles: ['security','admin','owner','gm','hr'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: '*' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api.get('/notifications').then(({ data }) => {
      setUnread(data.filter(n => !n.read).length);
    }).catch(() => {});
  }, []);

  const allowed = MENU.filter(
    m => m.roles === '*' || m.roles.includes(user.role)
  );

  return (
    <div className="min-h-screen flex bg-slate-50">

      {/* SIDEBAR */}
      <aside className={`bg-navy text-white w-64 flex-shrink-0 flex flex-col fixed md:static inset-y-0 z-40 transition-transform ${
        open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>

        {/* BRAND LOGO */}
        <div className="p-5 border-b border-navy-light flex items-center gap-3">
          <img
            src="/logo.png"
            alt="BLUE WORLD Logo"
            className="w-12 h-12 object-contain bg-white rounded-lg p-1 flex-shrink-0"
          />

          <div>
            <div className="font-bold text-lg tracking-wide">
              BLUE WORLD
            </div>
            <div className="text-[10px] text-sky-200 uppercase tracking-widest">
              One Connected System
            </div>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {allowed.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
                  isActive
                    ? 'bg-sky-500/20 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {label}

              {to === '/notifications' && unread > 0 && (
                <span className="ml-auto bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* USER PROFILE AND SIGN OUT */}
        <div className="p-3 border-t border-navy-light">
          <div className="px-3 py-2">
            <div className="text-sm font-medium truncate">
              {user.name}
            </div>
            <div className="text-xs text-sky-200 capitalize">
              {user.role.replace('_', ' ')}
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0 flex flex-col">

        {/* TOP HEADER */}
        <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between sticky top-0 z-30">

          <div className="flex items-center gap-3">

            <button
              className="md:hidden text-navy text-xl"
              onClick={() => setOpen(!open)}
              aria-label="Toggle navigation menu"
            >
              ☰
            </button>

            <img
              src="/logo.png"
              alt="BLUE WORLD"
              className="w-9 h-9 object-contain"
            />

            <h2 className="text-lg font-semibold text-navy">
              Blue World Operations
            </h2>
          </div>

          <button
            onClick={() => navigate('/notifications')}
            className="relative"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5 text-slate-600" />

            {unread > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full" />
            )}
          </button>
        </header>

        {/* PAGE CONTENT */}
        <main className="p-5 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
