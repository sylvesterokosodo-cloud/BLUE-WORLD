
import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Clock3,
  CheckCircle2,
  RefreshCw,
  Search,
  Plus,
  X,
  Send,
  Star,
  FileText,
  Filter,
  UserRoundCheck
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../auth';

const statusClass = (status) => {
  if (status === 'reviewed' || status === 'approved') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  }
  if (status === 'rejected') {
    return 'bg-red-50 text-red-700 border-red-100';
  }
  return 'bg-amber-50 text-amber-700 border-amber-100';
};

function Rating({ value }) {
  if (!value) return <span className="text-slate-400">Not rated</span>;

  return (
    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
      <Star size={15} className="fill-amber-400 text-amber-400" />
      {value}/5
    </span>
  );
}

export default function Appraisals() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [form, setForm] = useState({
    period: '',
    self_rating: 3,
    self_comments: ''
  });

  const canReview = ['dept_head', 'hr', 'gm', 'owner'].includes(user?.role);

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/appraisals');
      setList(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load appraisals.');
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
    reviewed: list.filter((item) => item.status === 'reviewed').length,
    average: (() => {
      const ratings = list
        .map((item) => Number(item.manager_rating))
        .filter((rating) => rating >= 1 && rating <= 5);

      return ratings.length
        ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1)
        : '—';
    })()
  }), [list]);

  const filteredList = useMemo(() => {
    return list.filter((item) => {
      const employee = item.employee || user?.name || '';
      const matchesSearch =
        employee.toLowerCase().includes(search.toLowerCase()) ||
        (item.period || '').toLowerCase().includes(search.toLowerCase());

      const matchesFilter =
        filter === 'all' || item.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [list, search, filter, user]);

  const submit = async (event) => {
    event.preventDefault();

    if (!form.period.trim()) {
      alert('Please enter the appraisal period.');
      return;
    }

    try {
      setSaving(true);
      await api.post('/appraisals', form);
      setForm({
        period: '',
        self_rating: 3,
        self_comments: ''
      });
      setShowForm(false);
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to submit self-appraisal.');
    } finally {
      setSaving(false);
    }
  };

  const review = async (id) => {
    const ratingInput = window.prompt('Manager rating (1–5):', '3');

    if (ratingInput === null) return;

    const rating = Number(ratingInput);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      alert('Enter a whole number between 1 and 5.');
      return;
    }

    const comments = window.prompt('Manager comments (optional):') || '';

    try {
      await api.patch(`/appraisals/${id}/review`, {
        manager_rating: rating,
        manager_comments: comments
      });
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to submit appraisal review.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <ClipboardCheck size={16} />
            People management
            <span>/</span>
            Performance
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Performance Appraisals
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track employee self-assessments and performance reviews.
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
            New self-appraisal
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total appraisals</span>
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <FileText size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.total}</div>
          <p className="mt-1 text-xs text-slate-500">Recorded assessments</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Awaiting review</span>
            <span className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
              <Clock3 size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.pending}</div>
          <p className="mt-1 text-xs text-slate-500">Pending assessments</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Reviewed</span>
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <CheckCircle2 size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.reviewed}</div>
          <p className="mt-1 text-xs text-slate-500">Completed manager reviews</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Average manager rating</span>
            <span className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <UserRoundCheck size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{stats.average}</div>
          <p className="mt-1 text-xs text-slate-500">Out of 5, where ratings exist</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Appraisal records</h2>
            <p className="mt-1 text-sm text-slate-500">
              Review self-ratings, manager ratings and appraisal status.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search employee or period..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-64"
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
                <option value="reviewed">Reviewed</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading appraisal records...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <ClipboardCheck size={28} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">No appraisal records found</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              No records match your search. Start a self-appraisal or adjust the filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Employee</th>
                  <th className="px-5 py-4 font-semibold">Period</th>
                  <th className="px-5 py-4 font-semibold">Self-rating</th>
                  <th className="px-5 py-4 font-semibold">Manager rating</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Action</th>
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
                        Appraisal #{item.id}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-700">
                      {item.period || '—'}
                    </td>
                    <td className="px-5 py-4">
                      <Rating value={item.self_rating} />
                    </td>
                    <td className="px-5 py-4">
                      <Rating value={item.manager_rating} />
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusClass(item.status)}`}>
                        {item.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {canReview && item.status === 'pending' ? (
                        <button
                          onClick={() => review(item.id)}
                          className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Review appraisal
                        </button>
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
          <span>Showing {filteredList.length} of {list.length} records</span>
          <span>Blue World HR</span>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Self-appraisal</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your appraisal period and assess your performance.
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
                  Appraisal period
                </label>
                <input
                  required
                  value={form.period}
                  onChange={(event) => setForm({ ...form, period: event.target.value })}
                  placeholder="e.g. Q1 2026 or January–June 2026"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Your performance rating
                </label>
                <select
                  value={form.self_rating}
                  onChange={(event) => setForm({ ...form, self_rating: Number(event.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value={1}>1 — Poor</option>
                  <option value={2}>2 — Below expectations</option>
                  <option value={3}>3 — Meets expectations</option>
                  <option value={4}>4 — Exceeds expectations</option>
                  <option value={5}>5 — Outstanding</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Self-assessment comments
                </label>
                <textarea
                  rows={5}
                  value={form.self_comments}
                  onChange={(event) => setForm({ ...form, self_comments: event.target.value })}
                  placeholder="Describe your achievements, contributions, challenges and areas for improvement..."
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
                  {saving ? 'Submitting...' : 'Submit appraisal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
