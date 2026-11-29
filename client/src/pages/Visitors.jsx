
import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  Clock3,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  CalendarDays,
  CheckCircle2,
  X,
  Send,
  Building2,
  Phone,
  ClipboardList,
  Filter
} from 'lucide-react';
import api from '../api';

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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export default function Visitors() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    purpose: '',
    host: ''
  });

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/visitors');
      setList(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load visitor records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => ({
    total: list.length,
    inside: list.filter((visitor) => !visitor.time_out).length,
    departed: list.filter((visitor) => !!visitor.time_out).length,
    today: list.filter((visitor) => {
      if (!visitor.time_in) return false;
      return new Date(visitor.time_in).toDateString() === new Date().toDateString();
    }).length
  }), [list]);

  const filteredList = useMemo(() => {
    return list.filter((visitor) => {
      const query = search.toLowerCase();

      const matchesSearch =
        (visitor.name || '').toLowerCase().includes(query) ||
        (visitor.phone || '').toLowerCase().includes(query) ||
        (visitor.host || '').toLowerCase().includes(query) ||
        (visitor.purpose || '').toLowerCase().includes(query);

      const matchesFilter =
        filter === 'all' ||
        (filter === 'inside' && !visitor.time_out) ||
        (filter === 'departed' && !!visitor.time_out);

      return matchesSearch && matchesFilter;
    });
  }, [list, search, filter]);

  const submit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      await api.post('/visitors', form);

      setForm({
        name: '',
        phone: '',
        purpose: '',
        host: ''
      });

      setShowForm(false);
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to register visitor.');
    } finally {
      setSaving(false);
    }
  };

  const checkout = async (id) => {
    if (!window.confirm('Confirm that this visitor has physically left the premises?')) {
      return;
    }

    try {
      await api.patch(`/visitors/${id}/checkout`);
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to check out visitor.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <ShieldCheck size={16} />
            Security management
            <span>/</span>
            Visitors
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Visitor Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage visitor registration, premises entry and departure records.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#12366a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0b2545]"
          >
            <UserPlus size={17} />
            Register visitor
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total visitors</span>
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <Users size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.total}</div>
          <p className="mt-1 text-xs text-slate-500">Visitor records available</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Currently inside</span>
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <Building2 size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.inside}</div>
          <p className="mt-1 text-xs text-slate-500">Visitors without checkout recorded</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Departed</span>
            <span className="rounded-xl bg-slate-100 p-2.5 text-slate-600">
              <LogOut size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.departed}</div>
          <p className="mt-1 text-xs text-slate-500">Visitors checked out</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Today's arrivals</span>
            <span className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <CalendarDays size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.today}</div>
          <p className="mt-1 text-xs text-slate-500">Recorded arrivals today</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
              <CalendarDays size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Appointments</h3>
              <p className="text-xs text-slate-500">Pre-arranged visitor access</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            Staff will be able to arrange visits in advance and generate unique visitor access codes.
          </p>
          <div className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Backend upgrade pending
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-700">
              <UserPlus size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Walk-in visitors</h3>
              <p className="text-xs text-slate-500">Security registration and verification</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            Security will record unexpected visitors and obtain confirmation from the intended host or department.
          </p>
          <div className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Backend upgrade pending
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
              <CheckCircle2 size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Departure control</h3>
              <p className="text-xs text-slate-500">Host completion and security checkout</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            Hosts will mark visits as finished, and Security will confirm physical departure at the gate.
          </p>
          <div className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Backend upgrade pending
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Visitor register</h2>
            <p className="mt-1 text-sm text-slate-500">
              Review visitor details, arrival times and departure status.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search visitors..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-56"
              />
            </div>

            <div className="relative">
              <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-sm outline-none focus:border-blue-400 sm:w-40"
              >
                <option value="all">All visitors</option>
                <option value="inside">Currently inside</option>
                <option value="departed">Departed</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading visitor register...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <Users size={28} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">No visitor records found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Register a visitor or adjust your search filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Visitor</th>
                  <th className="px-5 py-4 font-semibold">Purpose</th>
                  <th className="px-5 py-4 font-semibold">Host</th>
                  <th className="px-5 py-4 font-semibold">Arrival</th>
                  <th className="px-5 py-4 font-semibold">Departure</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredList.map((visitor) => (
                  <tr key={visitor.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-800">{visitor.name}</div>
                      <div className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                        <Phone size={12} />
                        {visitor.phone || 'No phone provided'}
                      </div>
                    </td>

                    <td className="max-w-[180px] px-5 py-4 text-slate-600">
                      {visitor.purpose || '—'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {visitor.host || '—'}
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-700">
                        {formatTime(visitor.time_in)}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {formatDate(visitor.time_in)}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {visitor.time_out ? formatTime(visitor.time_out) : '—'}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        visitor.time_out
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}>
                        {visitor.time_out ? 'Departed' : 'Inside'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {!visitor.time_out ? (
                        <button
                          onClick={() => checkout(visitor.id)}
                          className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Check out
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
          <span>Showing {filteredList.length} of {list.length} visitors</span>
          <span>Blue World Security</span>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Register visitor</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the visitor's details in the register.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submit} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Visitor's full name
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Phone number
                </label>
                <input
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  placeholder="Enter phone number"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Purpose of visit
                </label>
                <input
                  value={form.purpose}
                  onChange={(event) => setForm({ ...form, purpose: event.target.value })}
                  placeholder="Why is the visitor coming?"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Host / person to visit
                </label>
                <input
                  value={form.host}
                  onChange={(event) => setForm({ ...form, host: event.target.value })}
                  placeholder="Enter employee or department contact"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                This currently creates a basic visitor log. Host verification and entry authorisation will be added in the backend upgrade.
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#12366a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b2545] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send size={16} />
                  {saving ? 'Saving...' : 'Register visitor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
