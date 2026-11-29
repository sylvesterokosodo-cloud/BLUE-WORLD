
import { useEffect, useMemo, useState } from 'react';
import {
  Clock3,
  CalendarDays,
  CheckCircle2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Fingerprint,
  Users,
  Activity,
  CalendarCheck,
  ShieldCheck
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../auth';

const formatTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export default function Attendance() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [today, setToday] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [search, setSearch] = useState('');

  const isEmployee = user?.role === 'employee';
  const isHR = user?.role === 'hr';
  const canSeeWorkforceSummary = ['gm', 'admin', 'owner', 'dept_head'].includes(user?.role);

  const load = async () => {
    try {
      setLoading(true);

      const requests = [api.get('/attendance')];

      if (isEmployee) {
        requests.push(api.get('/attendance/today'));
      }

      const results = await Promise.all(requests);

      setList(Array.isArray(results[0].data) ? results[0].data : []);

      if (isEmployee) {
        setToday(results[1].data || null);
      }
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load attendance records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const checkIn = async () => {
    try {
      setActionLoading(true);
      await api.post('/attendance/check-in');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to check in.');
    } finally {
      setActionLoading(false);
    }
  };

  const checkOut = async () => {
    try {
      setActionLoading(true);
      await api.post('/attendance/check-out');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to check out.');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredList = useMemo(() => {
    return list.filter((item) => {
      const employee = item.employee || '';
      const date = item.date || '';

      return employee.toLowerCase().includes(search.toLowerCase()) ||
        date.toLowerCase().includes(search.toLowerCase());
    });
  }, [list, search]);

  const attendanceStats = useMemo(() => {
    const present = list.filter((item) => item.check_in).length;
    const completed = list.filter((item) => item.check_in && item.check_out).length;

    return {
      records: list.length,
      present,
      completed,
      outstanding: Math.max(0, present - completed)
    };
  }, [list]);

  const checkedIn = !!today?.check_in;
  const checkedOut = !!today?.check_out;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <Clock3 size={16} />
            People management
            <span>/</span>
            Attendance
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor workforce attendance and daily attendance activity.
          </p>
        </div>

        <button
          onClick={load}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh records
        </button>
      </div>

      {isEmployee && (
        <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b2545] to-[#16477e] p-6 text-white shadow-sm">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm text-blue-100">
                <CalendarDays size={16} />
                Today's attendance
              </div>
              <h2 className="mt-3 text-2xl font-bold">
                {checkedOut
                  ? 'Your workday is complete'
                  : checkedIn
                    ? 'You are checked in'
                    : 'Ready to start your day?'}
              </h2>
              <p className="mt-2 text-sm text-blue-100">
                {checkedIn
                  ? `Check-in recorded at ${formatTime(today.check_in)}`
                  : 'Record your attendance when you arrive at work.'}
                {checkedOut ? ` · Check-out at ${formatTime(today.check_out)}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={checkIn}
                disabled={actionLoading || checkedIn}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#12366a] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogIn size={17} />
                {actionLoading ? 'Please wait...' : 'Check in'}
              </button>

              <button
                onClick={checkOut}
                disabled={actionLoading || !checkedIn || checkedOut}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <LogOut size={17} />
                Check out
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-white/15 pt-5 sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/10 p-3">
                <LogIn size={19} />
              </div>
              <div>
                <div className="text-xs text-blue-200">Check-in time</div>
                <div className="mt-1 font-semibold">
                  {checkedIn ? formatTime(today.check_in) : 'Not recorded'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/10 p-3">
                <LogOut size={19} />
              </div>
              <div>
                <div className="text-xs text-blue-200">Check-out time</div>
                <div className="mt-1 font-semibold">
                  {checkedOut ? formatTime(today.check_out) : 'Not recorded'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {isHR && (
        <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <ShieldCheck size={21} className="mt-0.5 shrink-0 text-blue-700" />
          <div>
            <h3 className="text-sm font-bold text-blue-900">HR attendance access</h3>
            <p className="mt-1 text-sm text-blue-800">
              HR can review individual employee attendance records, including recorded check-in and check-out times.
            </p>
          </div>
        </div>
      )}

      {canSeeWorkforceSummary && !isHR && (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <ShieldCheck size={21} className="mt-0.5 shrink-0 text-slate-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Attendance overview</h3>
            <p className="mt-1 text-sm text-slate-500">
              This view is intended for workforce-level attendance monitoring. Individual employee sign-in timestamps are restricted to HR.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Attendance records</span>
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <CalendarCheck size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">
            {attendanceStats.records}
          </div>
          <p className="mt-1 text-xs text-slate-500">Records returned for your access level</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Check-ins recorded</span>
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <LogIn size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">
            {attendanceStats.present}
          </div>
          <p className="mt-1 text-xs text-slate-500">Records with a check-in</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Completed days</span>
            <span className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <CheckCircle2 size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">
            {attendanceStats.completed}
          </div>
          <p className="mt-1 text-xs text-slate-500">Check-in and check-out recorded</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Awaiting check-out</span>
            <span className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
              <Activity size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">
            {attendanceStats.outstanding}
          </div>
          <p className="mt-1 text-xs text-slate-500">Recorded check-ins without check-out</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">
              {isEmployee ? 'My attendance history' : 'Attendance records'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isHR
                ? 'Employee attendance details and recorded times.'
                : isEmployee
                  ? 'Your personal attendance history.'
                  : 'Attendance activity available to your role.'}
            </p>
          </div>

          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employee or date..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-64"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading attendance...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <Clock3 size={28} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">No attendance records found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Attendance records will appear here when they are available.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  {!isEmployee && (
                    <th className="px-5 py-4 font-semibold">Employee</th>
                  )}
                  <th className="px-5 py-4 font-semibold">Date</th>
                  {isHR || isEmployee ? (
                    <>
                      <th className="px-5 py-4 font-semibold">Check-in</th>
                      <th className="px-5 py-4 font-semibold">Check-out</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                    </>
                  ) : (
                    <th className="px-5 py-4 font-semibold">Attendance activity</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-slate-50/70">
                    {!isEmployee && (
                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {item.employee || 'Employee'}
                      </td>
                    )}
                    <td className="px-5 py-4 font-medium text-slate-700">
                      {formatDate(item.date)}
                    </td>

                    {isHR || isEmployee ? (
                      <>
                        <td className="px-5 py-4 text-slate-600">
                          {formatTime(item.check_in)}
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {formatTime(item.check_out)}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                            item.check_out
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.check_in
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}>
                            {item.check_out
                              ? 'Completed'
                              : item.check_in
                                ? 'Checked in'
                                : 'No check-in'}
                          </span>
                        </td>
                      </>
                    ) : (
                      <td className="px-5 py-4 text-slate-500">
                        Attendance recorded
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
          <span>Showing {filteredList.length} records</span>
          <span>Blue World Attendance</span>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-white p-3 text-blue-700 shadow-sm">
            <Fingerprint size={22} />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Biometric attendance integration</h3>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
              Blue World is being prepared to receive attendance records from the ZKTeco biometric system. Biometric punches and manual attendance will be stored in the same employee attendance records.
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              <Clock3 size={13} />
              Integration pending
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
