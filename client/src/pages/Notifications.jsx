
import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Clock3,
  RefreshCw,
  Search,
  Filter,
  Inbox
} from 'lucide-react';
import api from '../api';

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value.replace(' ', 'T'));

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function Notifications() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/notifications');
      setList(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const unreadCount = list.filter((item) => !item.read).length;
  const readCount = list.length - unreadCount;

  const filteredList = useMemo(() => {
    return list.filter((item) => {
      const query = search.toLowerCase();

      const matchesSearch =
        (item.title || '').toLowerCase().includes(query) ||
        (item.message || '').toLowerCase().includes(query);

      const matchesFilter =
        filter === 'all' ||
        (filter === 'unread' && !item.read) ||
        (filter === 'read' && !!item.read);

      return matchesSearch && matchesFilter;
    });
  }, [list, search, filter]);

  const markAll = async () => {
    if (!unreadCount) return;

    try {
      setMarking(true);
      await api.patch('/notifications/read-all');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to update notifications.');
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <Bell size={16} />
            Workspace
            <span>/</span>
            Notifications
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Stay updated on requests, approvals and important activities.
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
            onClick={markAll}
            disabled={!unreadCount || marking}
            className="inline-flex items-center gap-2 rounded-xl bg-[#12366a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b2545] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck size={16} />
            {marking ? 'Updating...' : 'Mark all as read'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">All notifications</span>
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <Bell size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{list.length}</div>
          <p className="mt-1 text-xs text-slate-500">Total messages received</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Unread</span>
            <span className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
              <BellRing size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{unreadCount}</div>
          <p className="mt-1 text-xs text-slate-500">Require your attention</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Read</span>
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <CheckCheck size={19} />
            </span>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-900">{readCount}</div>
          <p className="mt-1 text-xs text-slate-500">Previously viewed messages</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Your inbox</h2>
            <p className="mt-1 text-sm text-slate-500">
              System updates and messages related to your account.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search notifications..."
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
                <option value="all">All messages</option>
                <option value="unread">Unread</option>
                <option value="read">Read</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading notifications...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <Inbox size={28} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">
              {list.length ? 'No matching notifications' : 'Your inbox is empty'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {list.length
                ? 'Try changing your search or filter.'
                : 'New notifications will appear here when there are updates to your account.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredList.map((item) => (
              <div
                key={item.id}
                className={`flex gap-4 px-5 py-5 transition-colors hover:bg-slate-50 ${
                  !item.read ? 'bg-blue-50/40' : ''
                }`}
              >
                <div className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  !item.read
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-100 text-slate-500'
                }`}>
                  {!item.read ? <BellRing size={20} /> : <CheckCheck size={20} />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className={`text-sm ${
                      !item.read
                        ? 'font-bold text-slate-900'
                        : 'font-semibold text-slate-700'
                    }`}>
                      {item.title}
                    </h3>

                    {!item.read && (
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                        New
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {item.message || 'No additional details provided.'}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={13} />
                      {formatDate(item.created_at)}
                    </span>
                    {item.link && (
                      <a
                        href={item.link}
                        className="font-semibold text-blue-700 hover:text-blue-900"
                      >
                        View details
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
          <span>Showing {filteredList.length} of {list.length} notifications</span>
          <span>Blue World Workspace</span>
        </div>
      </div>
    </div>
  );
}
