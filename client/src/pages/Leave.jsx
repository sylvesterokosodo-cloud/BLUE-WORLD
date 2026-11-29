
import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock3,
  CheckCircle2,
  XCircle,
  Plus,
  Search,
  RefreshCw,
  CalendarCheck,
  FileText,
  X,
  Send,
  Filter
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../auth';

const leaveTypes = [
  'annual',
  'sick',
  'maternity',
  'paternity',
  'unpaid',
  'other'
];

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
};

const statusStyle = (status) => {
  if (status === 'approved') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  }
  if (status === 'rejected') {
    return 'bg-red-50 text-red-700 border-red-100';
  }
  return 'bg-amber-50 text-amber-700 border-amber-100';
};

export default function Leave() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [form, setForm] = useState({
    type: 'annual',
    start_date: '',
    end_date: '',
    reason: ''
  });

  const canReview = ['dept_head', 'hr', 'gm', 'owner'].includes(user?.role);

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/leave');
      setList(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load leave requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => ({
    total: list.length,
    pending: list.filter((item) => item.status === 'pending').length,
    approved: list.filter((item) => item.status === 'approved').length,
    rejected: list.filter((item) => item.status === 'rejected').length
  }), [list]);

  const filteredList = useMemo(() => {
    return list.filter((item) => {
      const employee = item.employee || user?.name || '';
      const matchesSearch =
        employee.toLowerCase().includes(search.toLowerCase()) ||
        (item.type || '').toLowerCase().includes(search.toLowerCase()) ||
        (item.reason || '').toLowerCase().includes(search.toLowerCase());

      const matchesFilter =
        filter === 'all' || item.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [list, search, filter, user]);

  const submit = async (event) => {
    event.preventDefault();

    if (form.end_date < form.start_date) {
      alert('The end date cannot be earlier than the start date.');
      return;
    }

    try {
      setSaving(true);
      await api.post('/leave', form);
      setForm({
        type: 'annual',
        start_date: '',
        end_date: '',
        reason: ''
      });
      setShowForm(false);
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Failed to submit leave request.');
    } finally {
      setSaving(false);
    }
  };

  const review = async (id, decision) => {
    const action = decision === 'approve' ? 'approve' : 'reject';

    if (!window.confirm(`Are you sure you want to ${action} this leave request?`)) {
      return;
    }

    const notes = window.prompt('Add review notes (optional):') || '';

    try {
      await api.patch(`/leave/${id}/review`, { decision, notes });
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to review this request.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
            <CalendarDays size={16} />
            People management
            <span>/</span>
            Leave
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Leave Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Submit, monitor and manage employee leave requests.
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
            <Plus size={17} />
            New request
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-500">Total requests</div>
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <FileText size={19} />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.total}</div>
          <div className="mt-1 text-xs text-slate-500">Recorded leave applications</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-500">Awaiting review</div>
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
              <Clock3 size={19} />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.pending}</div>
          <div className="mt-1 text-xs text-slate-500">Pending requests</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-500">Approved</div>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <CheckCircle2 size={19} />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.approved}</div>
          <div className="mt-1 text-xs text-slate-500">Approved leave requests</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-slate-500">Rejected</div>
            <div className="rounded-xl bg-red-50 p-2.5 text-red-700">
              <XCircle size={19} />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.rejected}</div>
          <div className="mt-1 text-xs text-slate-500">Rejected requests</div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Leave applications</h2>
            <p className="mt-1 text-sm text-slate-500">
              View and track submitted leave requests.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search requests..."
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
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading leave requests...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <CalendarCheck size={28} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">No leave requests found</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              There are no requests matching your search. Create a new request or change your filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Employee</th>
                  <th className="px-5 py-4 font-semibold">Leave type</th>
                  <th className="px-5 py-4 font-semibold">Duration</th>
                  <th className="px-5 py-4 font-semibold">Reason</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-800">
                        {item.employee || user?.name || 'Employee'}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        Request #{item.id}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="capitalize font-medium text-slate-700">
                        {item.type}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-700">
                        {formatDate(item.start_date)}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        to {formatDate(item.end_date)}
                      </div>
                    </td>
                    <td className="max-w-[220px] px-5 py-4 text-slate-500">
                      <span className="line-clamp-2">
                        {item.reason || 'No reason provided'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusStyle(item.status)}`}>
                        {item.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {canReview && item.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => review(item.id, 'approve')}
                            className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => review(item.id, 'reject')}
                            className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No action</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
          <span>Showing {filteredList.length} of {list.length} requests</span>
          <span>Blue World HR</span>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">New leave request</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Complete the details below to submit your application.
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
                  Leave category
                </label>
                <select
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  {leaveTypes.map((type) => (
                    <option key={type} value={type}>
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Start date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(event) => setForm({ ...form, start_date: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    End date
                  </label>
                  <input
                    type="date"
                    required
                    min={form.start_date || undefined}
                    value={form.end_date}
                    onChange={(event) => setForm({ ...form, end_date: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Reason for leave
                </label>
                <textarea
                  rows={4}
                  value={form.reason}
                  onChange={(event) => setForm({ ...form, reason: event.target.value })}
                  placeholder="Provide a brief explanation for your leave request..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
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
                  {saving ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
