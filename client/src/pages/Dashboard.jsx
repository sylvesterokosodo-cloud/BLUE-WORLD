
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Building2, UserCheck, CalendarDays,
  ClipboardCheck, Clock, ShieldCheck, ArrowUpRight,
  Bell, Activity, BriefcaseBusiness, RefreshCw
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../auth';

const metricConfig = {
  employees: { label: 'Total Employees', icon: Users, color: 'blue', link: '/employees' },
  departments: { label: 'Departments', icon: Building2, color: 'violet', link: '/departments' },
  pending_applicants: { label: 'Pending Applicants', icon: UserCheck, color: 'amber', link: '/applicants' },
  approved_applicants: { label: 'Approved Applicants', icon: UserCheck, color: 'emerald', link: '/applicants' },
  pending_leave: { label: 'Pending Leave', icon: CalendarDays, color: 'rose', link: '/leave' },
  pending_appraisals: { label: 'Pending Appraisals', icon: ClipboardCheck, color: 'cyan', link: '/appraisals' },
  visitors_today: { label: 'Visitors Today', icon: ShieldCheck, color: 'violet', link: '/visitors' },
  present_today: { label: 'Present Today', icon: Clock, color: 'emerald', link: '/attendance' },
  team: { label: 'Team Members', icon: Users, color: 'blue', link: '/employees' },
  on_site: { label: 'On Site Now', icon: Activity, color: 'emerald', link: '/attendance' },
  my_leave: { label: 'My Leave Requests', icon: CalendarDays, color: 'amber', link: '/leave' },
  my_appraisals: { label: 'My Appraisals', icon: ClipboardCheck, color: 'cyan', link: '/appraisals' },
  present_this_month: { label: 'Attendance (30d)', icon: Clock, color: 'blue', link: '/attendance' },
};

const colorStyles = {
  blue: 'bg-blue-50 text-blue-600',
  violet: 'bg-violet-50 text-violet-600',
  amber: 'bg-amber-50 text-amber-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  rose: 'bg-rose-50 text-rose-600',
  cyan: 'bg-cyan-50 text-cyan-600',
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = async () => {
    try {
      setRefreshing(true);
      const { data } = await api.get('/dashboard/stats');
      setStats(data);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const firstName = user?.name?.split(' ')[0] || 'there';

  const today = new Intl.DateTimeFormat('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  if (!stats && !error) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
        <p className="text-slate-500 font-medium">Preparing your workspace...</p>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="bg-white rounded-2xl border p-8 text-center">
        <Activity className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h2 className="font-bold text-xl text-slate-800">Dashboard unavailable</h2>
        <p className="text-slate-500 mt-2 mb-5">We couldn't retrieve your workspace statistics.</p>
        <button onClick={loadDashboard} className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-semibold">
          Try again
        </button>
      </div>
    );
  }

  const cards = Object.entries(stats || {})
    .filter(([key, value]) => metricConfig[key] && value !== null && value !== undefined)
    .map(([key, value]) => ({ ...metricConfig[key], value }));

  const shortcuts = [
    { label: 'Manage Employees', description: 'View workforce records', icon: Users, link: '/employees' },
    { label: 'Review Applicants', description: 'Manage recruitment', icon: UserCheck, link: '/applicants' },
    { label: 'Attendance Centre', description: 'Monitor attendance', icon: Clock, link: '/attendance' },
    { label: 'Leave Management', description: 'Review leave requests', icon: CalendarDays, link: '/leave' },
  ];

  return (
    <div className="space-y-7 max-w-[1600px] mx-auto">

      {/* WELCOME HERO */}
      <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#071b38] via-[#103c78] to-[#0878cf] p-7 md:p-10 text-white shadow-xl shadow-blue-950/10">
        <div className="absolute -right-16 -top-28 w-80 h-80 rounded-full border-[35px] border-white/5" />
        <div className="absolute right-32 -bottom-36 w-72 h-72 rounded-full border-[30px] border-cyan-300/10" />
        <div className="absolute right-10 bottom-0 opacity-10">
          <BriefcaseBusiness size={190} />
        </div>

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-semibold text-blue-100 mb-5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            BLUE WORLD OPERATIONS
          </div>

          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Welcome back, {firstName}.
          </h1>

          <p className="text-blue-100 mt-3 text-sm md:text-base leading-relaxed max-w-lg">
            Your organisation, your people and your operations — connected in one place. Here's what's happening today.
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-7">
            <Link to="/employees" className="inline-flex items-center gap-2 bg-white text-[#103c78] px-5 py-3 rounded-xl text-sm font-bold hover:bg-blue-50 transition">
              Explore Workforce <ArrowUpRight size={16} />
            </Link>
            <span className="text-blue-100/80 text-sm">{today}</span>
          </div>
        </div>
      </section>

      {/* SECTION HEADING */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] font-bold text-blue-600">Performance overview</p>
          <h2 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">Your organisation at a glance</h2>
          <p className="text-sm text-slate-500 mt-1">Live figures from your Blue World workspace.</p>
        </div>

        <button
          onClick={loadDashboard}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              to={card.link}
              key={card.label}
              className="group bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-blue-200 transition-all duration-200"
            >
              <div className="flex items-start justify-between">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${colorStyles[card.color]}`}>
                  <Icon size={23} />
                </div>
                <ArrowUpRight size={18} className="text-slate-300 group-hover:text-blue-600 transition" />
              </div>
              <div className="mt-5">
                <p className="text-3xl font-bold tracking-tight text-slate-900">{card.value}</p>
                <p className="text-sm font-medium text-slate-500 mt-1">{card.label}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* LOWER CONTENT */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">

        {/* QUICK ACCESS */}
        <section className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
          <div className="mb-5">
            <p className="text-xs uppercase tracking-widest text-blue-600 font-bold">Workspace</p>
            <h2 className="text-xl font-bold text-slate-900 mt-1">Quick access</h2>
            <p className="text-sm text-slate-500 mt-1">Get straight to the tools you use most.</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {shortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.link}
                  className="flex items-center gap-4 rounded-xl border border-slate-100 p-4 hover:border-blue-200 hover:bg-blue-50/50 transition group"
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center group-hover:bg-blue-100 group-hover:text-blue-700 transition">
                    <Icon size={21} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-800">{item.label}</p>
                    <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                  </div>
                  <ArrowUpRight size={16} className="ml-auto text-slate-300 group-hover:text-blue-600" />
                </Link>
              );
            })}
          </div>
        </section>

        {/* RECENT NOTIFICATIONS */}
        <section className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-xs uppercase tracking-widest text-blue-600 font-bold">Updates</p>
              <h2 className="text-xl font-bold text-slate-900 mt-1">Recent activity</h2>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Bell size={20} />
            </div>
          </div>

          {stats.recent_notifications?.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {stats.recent_notifications.slice(0, 5).map((notification) => (
                <div key={notification.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start gap-3">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-slate-800">{notification.title}</p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{notification.message}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center">
              <Bell className="mx-auto text-slate-300 mb-3" size={30} />
              <p className="text-sm font-semibold text-slate-600">You're all caught up</p>
              <p className="text-xs text-slate-400 mt-1">New updates will appear here.</p>
            </div>
          )}

          <Link to="/notifications" className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-bold text-blue-600 hover:text-blue-800">
            View all notifications <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>

      {/* FOOTER */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1 pb-3">
        <span>BLUE WORLD · One Connected System</span>
        <span>Enterprise Operations Platform</span>
      </div>
    </div>
  );
}
