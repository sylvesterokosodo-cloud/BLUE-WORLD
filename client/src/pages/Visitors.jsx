
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, UserPlus, Clock3, LogOut, RefreshCw, Search,
  ShieldCheck, CalendarDays, CheckCircle2, X, Send,
  Building2, Phone, Filter, KeyRound, ClipboardList,
  UserCheck, AlertCircle, History, Check, Ban
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../auth';

const SECURITY_ROLES = ['security', 'admin', 'owner'];
const MANAGEMENT_ROLES = ['admin', 'owner', 'gm', 'hr'];

const formatDate = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
};

const formatDateTime = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-GB', {
        day: 'numeric', month: 'short',
        year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
};

const statusStyles = {
  scheduled: 'bg-blue-50 text-blue-700',
  pending_host: 'bg-amber-50 text-amber-700',
  awaiting_entry: 'bg-violet-50 text-violet-700',
  inside: 'bg-emerald-50 text-emerald-700',
  awaiting_checkout: 'bg-orange-50 text-orange-700',
  checked_out: 'bg-slate-100 text-slate-600',
  declined: 'bg-red-50 text-red-700'
};

const statusLabels = {
  scheduled: 'Scheduled',
  pending_host: 'Awaiting host',
  awaiting_entry: 'Approved - awaiting entry',
  inside: 'Currently inside',
  awaiting_checkout: 'Awaiting security checkout',
  checked_out: 'Checked out',
  declined: 'Declined'
};

export default function Visitors() {
  const { user } = useAuth();
  const role = user?.role || '';
  const isSecurity = SECURITY_ROLES.includes(role);
  const isManagement = MANAGEMENT_ROLES.includes(role);
  const canSchedule = [
    'employee', 'dept_head', 'hr', 'gm', 'admin', 'owner'
  ].includes(role);

  const [list, setList] = useState([]);
  const [hosts, setHosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('all');

  const [showAppointment, setShowAppointment] = useState(false);
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [accessCodeResult, setAccessCodeResult] = useState(null);
  const [codeInputs, setCodeInputs] = useState({});
  const [historyVisitor, setHistoryVisitor] = useState(null);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [appointment, setAppointment] = useState({
    name: '',
    phone: '',
    purpose: '',
    appointment_at: ''
  });

  const [walkIn, setWalkIn] = useState({
    name: '',
    phone: '',
    purpose: '',
    host_user_id: ''
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/visitors');
      setList(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load visitor records.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHosts = useCallback(async () => {
    try {
      const { data } = await api.get('/visitors/hosts');
      setHosts(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load employee list.');
    }
  }, []);

  useEffect(() => {
    load();
    if (isSecurity) loadHosts();
  }, [load, loadHosts, isSecurity]);

  const stats = useMemo(() => ({
    total: list.length,
    inside: list.filter(v => v.visit_status === 'inside').length,
    pending: list.filter(v =>
      ['pending_host', 'awaiting_entry'].includes(v.visit_status)
    ).length,
    checkout: list.filter(v =>
      v.visit_status === 'awaiting_checkout'
    ).length,
    scheduled: list.filter(v =>
      v.visit_status === 'scheduled'
    ).length,
    departed: list.filter(v =>
      v.visit_status === 'checked_out'
    ).length
  }), [list]);

  const filteredList = useMemo(() => {
    return list.filter(visitor => {
      const q = search.toLowerCase();

      const matchesSearch = [
        visitor.name,
        visitor.phone,
        visitor.host_name || visitor.host,
        visitor.department,
        visitor.purpose
      ].some(value => String(value || '').toLowerCase().includes(q));

      const matchesFilter =
        filter === 'all' ||
        visitor.visit_status === filter;

      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'appointments' && visitor.visit_type === 'appointment') ||
        (activeTab === 'walkins' && visitor.visit_type === 'walk_in');

      return matchesSearch && matchesFilter && matchesTab;
    });
  }, [list, search, filter, activeTab]);

  const submitAppointment = async event => {
    event.preventDefault();

    try {
      setSaving(true);

      const appointmentDate = new Date(appointment.appointment_at);

      if (Number.isNaN(appointmentDate.getTime())) {
        alert('Please select a valid appointment date and time.');
        return;
      }

      const { data } = await api.post('/visitors/appointments', {
        ...appointment,
        appointment_at: appointmentDate.toISOString()
      });

      setAppointment({
        name: '',
        phone: '',
        purpose: '',
        appointment_at: ''
      });

      setShowAppointment(false);
      setAccessCodeResult(data);
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to schedule appointment.');
    } finally {
      setSaving(false);
    }
  };

  const submitWalkIn = async event => {
    event.preventDefault();

    try {
      setSaving(true);
      await api.post('/visitors/walk-ins', walkIn);

      setWalkIn({
        name: '',
        phone: '',
        purpose: '',
        host_user_id: ''
      });

      setShowWalkIn(false);
      alert('Walk-in registered. The intended host has been notified.');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to register walk-in.');
    } finally {
      setSaving(false);
    }
  };

  const verifyCode = async visitor => {
    const code = codeInputs[visitor.id];

    if (!code?.trim()) {
      alert('Enter the visitor access code first.');
      return;
    }

    if (!window.confirm(`Verify the access code for ${visitor.name}?`)) return;

    try {
      await api.post(`/visitors/${visitor.id}/verify-code`, {
        access_code: code.trim().toUpperCase()
      });

      setCodeInputs(prev => ({ ...prev, [visitor.id]: '' }));
      alert('Access code verified. Visitor entry recorded.');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to verify access code.');
    }
  };

  const respondToWalkIn = async (visitor, decision) => {
    const message = decision === 'approve'
      ? `Approve ${visitor.name}'s visit request?`
      : `Decline ${visitor.name}'s visit request?`;

    if (!window.confirm(message)) return;

    try {
      await api.post(`/visitors/${visitor.id}/host-response`, {
        decision
      });

      alert(decision === 'approve'
        ? 'Visitor approved. Security can now authorise entry.'
        : 'Visitor request declined.'
      );

      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to submit your response.');
    }
  };

  const authoriseEntry = async visitor => {
    if (!window.confirm(`Authorise entry for ${visitor.name}?`)) return;

    try {
      await api.post(`/visitors/${visitor.id}/entry`);
      alert('Visitor entry has been recorded.');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to authorise entry.');
    }
  };

  const finishVisit = async visitor => {
    if (!window.confirm(
      `Confirm that your meeting with ${visitor.name} has ended? Security will still need to check the visitor out.`
    )) return;

    try {
      await api.post(`/visitors/${visitor.id}/finish`);
      alert('Visit marked as finished. Security has been notified.');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to finish visit.');
    }
  };

  const checkout = async visitor => {
    if (!window.confirm(
      `Confirm that ${visitor.name} has physically left the premises?`
    )) return;

    try {
      await api.patch(`/visitors/${visitor.id}/checkout`);
      alert('Final security checkout recorded.');
      await load();
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to check out visitor.');
    }
  };

  const viewHistory = async visitor => {
    setHistoryVisitor(visitor);
    setHistoryEvents([]);
    setHistoryLoading(true);

    try {
      const { data } = await api.get(`/visitors/${visitor.id}/events`);
      setHistoryEvents(Array.isArray(data) ? data : []);
    } catch (error) {
      alert(error.response?.data?.error || 'Unable to load visitor history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const isHost = visitor =>
    Number(visitor.host_user_id) === Number(user?.id);

  const actionFor = visitor => {
    if (
      visitor.visit_status === 'pending_host' &&
      isHost(visitor)
    ) {
      return (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => respondToWalkIn(visitor, 'approve')}
            className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <Check size={14} className="mr-1 inline" />
            Approve
          </button>
          <button
            onClick={() => respondToWalkIn(visitor, 'decline')}
            className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            <Ban size={14} className="mr-1 inline" />
            Decline
          </button>
        </div>
      );
    }

    if (
      visitor.visit_status === 'scheduled' &&
      isSecurity
    ) {
      return (
        <div className="flex min-w-[190px] gap-2">
          <input
            value={codeInputs[visitor.id] || ''}
            onChange={e => setCodeInputs(prev => ({
              ...prev,
              [visitor.id]: e.target.value.toUpperCase()
            }))}
            placeholder="Access code"
            maxLength={8}
            className="w-28 rounded-lg border border-slate-200 px-2 py-2 text-xs uppercase outline-none focus:border-blue-400"
          />
          <button
            onClick={() => verifyCode(visitor)}
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Verify
          </button>
        </div>
      );
    }

    if (
      visitor.visit_status === 'awaiting_entry' &&
      isSecurity
    ) {
      return (
        <button
          onClick={() => authoriseEntry(visitor)}
          className="rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
        >
          Authorise entry
        </button>
      );
    }

    if (
      visitor.visit_status === 'inside' &&
      (isHost(visitor) || ['admin', 'owner'].includes(role))
    ) {
      return (
        <button
          onClick={() => finishVisit(visitor)}
          className="rounded-lg bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100"
        >
          Mark finished
        </button>
      );
    }

    if (
      visitor.visit_status === 'awaiting_checkout' &&
      isSecurity
    ) {
      return (
        <button
          onClick={() => checkout(visitor)}
          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Final checkout
        </button>
      );
    }

    if (visitor.visit_status === 'checked_out') {
      return <span className="text-xs text-slate-400">Completed</span>;
    }

    return <span className="text-xs text-slate-400">No action</span>;
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <ShieldCheck size={16} />
            Operations / Visitors
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Visitor Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Appointment scheduling, visitor verification, entry and departure control.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          {canSchedule && (
            <button
              onClick={() => setShowAppointment(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#12366a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0b2545]"
            >
              <CalendarDays size={17} />
              Schedule appointment
            </button>
          )}

          {isSecurity && (
            <button
              onClick={() => setShowWalkIn(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
            >
              <UserPlus size={17} />
              Register walk-in
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Total records', value: stats.total, icon: Users, color: 'blue' },
          { label: 'Scheduled', value: stats.scheduled, icon: CalendarDays, color: 'blue' },
          { label: 'Awaiting response / entry', value: stats.pending, icon: Clock3, color: 'amber' },
          { label: 'Currently inside', value: stats.inside, icon: Building2, color: 'emerald' },
          { label: 'Awaiting checkout', value: stats.checkout, icon: LogOut, color: 'orange' },
          { label: 'Departed', value: stats.departed, icon: CheckCircle2, color: 'slate' }
        ].map(item => {
          const Icon = item.icon;
          const colors = {
            blue: 'bg-blue-50 text-blue-700',
            amber: 'bg-amber-50 text-amber-700',
            emerald: 'bg-emerald-50 text-emerald-700',
            orange: 'bg-orange-50 text-orange-700',
            slate: 'bg-slate-100 text-slate-600'
          };

          return (
            <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{item.label}</span>
                <span className={`rounded-xl p-2 ${colors[item.color]}`}>
                  <Icon size={17} />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">{item.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
              <CalendarDays size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Appointments</h3>
              <p className="text-xs text-slate-500">Staff-created visitor invitations</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            Employees schedule their own guests. The creator is automatically recorded as the receiver and receives a unique access code.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-700">
              <UserCheck size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Walk-in verification</h3>
              <p className="text-xs text-slate-500">Security contacts the intended host</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            Security records unexpected visitors. The host must approve the request before Security can authorise entry.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
              <LogOut size={21} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Departure control</h3>
              <p className="text-xs text-slate-500">Host confirmation and security checkout</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-500">
            The host confirms the visit has ended. Security must then record the visitor's physical departure.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Visitor register</h2>
              <p className="mt-1 text-sm text-slate-500">
                Track appointments, host responses, arrivals and final checkout.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search visitor records..."
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400 sm:w-60"
                />
              </div>

              <div className="relative">
                <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  value={filter}
                  onChange={e => setFilter(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-sm outline-none sm:w-52"
                >
                  <option value="all">All statuses</option>
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {[
              ['all', 'All visitors'],
              ['appointments', 'Appointments'],
              ['walkins', 'Walk-ins']
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => setActiveTab(value)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  activeTab === value
                    ? 'bg-[#12366a] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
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
              There are no records matching your current search or filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Visitor</th>
                  <th className="px-5 py-4 font-semibold">Visit details</th>
                  <th className="px-5 py-4 font-semibold">Receiver / host</th>
                  <th className="px-5 py-4 font-semibold">Appointment / arrival</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Action</th>
                  <th className="px-5 py-4 font-semibold">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map(visitor => (
                  <tr key={visitor.id} className="align-top transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-800">{visitor.name}</div>
                      <div className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                        <Phone size={12} />
                        {visitor.phone || 'No phone provided'}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-700">
                        {visitor.visit_type === 'appointment' ? 'Appointment' : 'Walk-in'}
                      </div>
                      <div className="mt-1 max-w-[180px] text-xs text-slate-500">
                        {visitor.purpose || 'Purpose not provided'}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {visitor.department || 'Department not assigned'}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-700">
                        {visitor.host_name || visitor.host || '—'}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {visitor.host_email || ''}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-700">
                        {visitor.appointment_at
                          ? formatDateTime(visitor.appointment_at)
                          : formatDateTime(visitor.time_in)}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {visitor.time_out
                          ? `Departed: ${formatDateTime(visitor.time_out)}`
                          : visitor.time_in
                            ? 'Arrival recorded'
                            : 'Arrival not yet recorded'}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        statusStyles[visitor.visit_status] || 'bg-slate-100 text-slate-600'
                      }`}>
                        {statusLabels[visitor.visit_status] || visitor.visit_status || 'Unknown'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {actionFor(visitor)}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => viewHistory(visitor)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <History size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
          <span>Showing {filteredList.length} of {list.length} visitors</span>
          <span>BLUE WORLD • Visitor Security</span>
        </div>
      </div>

      {showAppointment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Schedule visitor appointment</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Create an appointment for your guest.
                </p>
              </div>
              <button onClick={() => setShowAppointment(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitAppointment} className="space-y-5 p-6">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-blue-900">
                  <ShieldCheck size={17} />
                  Receiver automatically assigned
                </div>
                <p className="mt-1 text-sm text-blue-800">
                  {user?.name || 'Your account'} will be recorded as the receiver of this guest.
                </p>
                <p className="mt-1 text-xs text-blue-700">
                  Department: {user?.department || 'Your registered department'}
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Visitor's full name</label>
                <input required value={appointment.name} onChange={e => setAppointment({ ...appointment, name: e.target.value })} placeholder="Enter visitor's full name" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Phone number</label>
                <input value={appointment.phone} onChange={e => setAppointment({ ...appointment, phone: e.target.value })} placeholder="Visitor's phone number" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Purpose of visit</label>
                <textarea required rows={3} value={appointment.purpose} onChange={e => setAppointment({ ...appointment, purpose: e.target.value })} placeholder="What is the purpose of the visit?" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Appointment date and time</label>
                <input required type="datetime-local" min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} value={appointment.appointment_at} onChange={e => setAppointment({ ...appointment, appointment_at: e.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                A unique access code will be generated after scheduling. Share it with your visitor. Security will verify the code before entry.
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button type="button" onClick={() => setShowAppointment(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#12366a] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  <Send size={16} />
                  {saving ? 'Scheduling...' : 'Create appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showWalkIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Register walk-in visitor</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Record the visitor and contact the intended host.
                </p>
              </div>
              <button onClick={() => setShowWalkIn(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitWalkIn} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Visitor's full name</label>
                <input required value={walkIn.name} onChange={e => setWalkIn({ ...walkIn, name: e.target.value })} placeholder="Enter visitor's name" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Phone number</label>
                <input value={walkIn.phone} onChange={e => setWalkIn({ ...walkIn, phone: e.target.value })} placeholder="Visitor's phone number" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Purpose of visit</label>
                <textarea rows={2} value={walkIn.purpose} onChange={e => setWalkIn({ ...walkIn, purpose: e.target.value })} placeholder="Reason for visit" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400" />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">Employee to visit</label>
                <select required value={walkIn.host_user_id} onChange={e => setWalkIn({ ...walkIn, host_user_id: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-400">
                  <option value="">Select intended receiver</option>
                  {hosts.map(host => (
                    <option key={host.id} value={host.id}>
                      {host.name} {host.department ? `— ${host.department}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                The visitor will remain outside until the selected employee approves the visit. Security must then authorise entry.
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button type="button" onClick={() => setShowWalkIn(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  <Send size={16} />
                  {saving ? 'Registering...' : 'Register walk-in'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {accessCodeResult && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={30} />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">Appointment created</h2>
            <p className="mt-2 text-sm text-slate-500">
              Share this access code with your visitor. Security will request it at the gate.
            </p>

            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50 p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Visitor access code</p>
              <div className="my-3 text-3xl font-extrabold tracking-[0.2em] text-[#12366a]">
                {accessCodeResult.access_code}
              </div>
              <button onClick={() => {
                navigator.clipboard?.writeText(accessCodeResult.access_code);
              }} className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100">
                Copy access code
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              Receiver: {accessCodeResult.receiver || user?.name}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Appointment: {formatDateTime(accessCodeResult.appointment_at)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Code expires: {formatDateTime(accessCodeResult.expires_at)}
            </p>

            <button onClick={() => setAccessCodeResult(null)} className="mt-6 w-full rounded-xl bg-[#12366a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0b2545]">
              Done
            </button>
          </div>
        </div>
      )}

      {historyVisitor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-5">
              <div>
                <h2 className="font-bold text-slate-900">Visitor activity history</h2>
                <p className="mt-1 text-sm text-slate-500">{historyVisitor.name}</p>
              </div>
              <button onClick={() => setHistoryVisitor(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>

            <div className="p-6">
              {historyLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                  <RefreshCw size={17} className="animate-spin" />
                  Loading activity...
                </div>
              ) : historyEvents.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No activity history is available.
                </p>
              ) : (
                <div className="space-y-5">
                  {historyEvents.map(event => (
                    <div key={event.id} className="flex gap-3">
                      <div className="mt-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                        <History size={15} />
                      </div>
                      <div className="min-w-0 flex-1 border-b border-slate-100 pb-4">
                        <p className="text-sm font-semibold text-slate-800">
                          {String(event.event_type || '').replaceAll('_', ' ')}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {event.details || 'Activity recorded'}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {event.performed_by_name || 'System'} · {formatDateTime(event.created_at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
