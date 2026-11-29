
import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import {
  Building2, Users, UserRound, UserPlus, Search,
  RefreshCw, Plus, X, Pencil, Trash2, ShieldCheck,
  CheckCircle2, AlertCircle, BriefcaseBusiness,
  ChevronRight, Network, LayoutGrid
} from 'lucide-react';

export default function Departments() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    name: '',
    description: '',
    head_id: '',
  });
  const [editing, setEditing] = useState(null);
  const [show, setShow] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const canManage = ['owner', 'admin'].includes(user?.role);

  const load = async () => {
    setLoading(true);

    try {
      const [departments, employees] = await Promise.all([
        api.get('/departments'),
        api.get('/users').catch(() => ({ data: [] })),
      ]);

      setList(departments.data);
      setUsers(employees.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const heads = useMemo(
    () => users.filter(u => u.role === 'dept_head' && u.status === 'active'),
    [users]
  );

  const totalMembers = list.reduce(
    (sum, department) => sum + Number(department.member_count || 0), 0
  );

  const filtered = list.filter(d =>
    `${d.name} ${d.description || ''} ${d.head_name || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', description: '', head_id: '' });
    setError('');
    setShow(true);
  };

  const openEdit = department => {
    setEditing(department);
    setForm({
      name: department.name,
      description: department.description || '',
      head_id: department.head_id ? String(department.head_id) : '',
    });
    setError('');
    setShow(true);
  };

  const submit = async e => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        ...form,
        head_id: form.head_id || null,
      };

      if (editing) {
        await api.patch(`/departments/${editing.id}`, payload);
        setMessage('Department updated successfully.');
      } else {
        await api.post('/departments', payload);
        setMessage('New department created successfully.');
      }

      setShow(false);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to save department.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async department => {
    if (!window.confirm(
      `Are you sure you want to delete ${department.name}?`
    )) return;

    try {
      await api.delete(`/departments/${department.id}`);
      setMessage(`${department.name} deleted.`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to delete department.');
    }
  };

  return (
    <div className="space-y-7">

      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
            <Network size={14}/>
            Organisation Structure
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#102746] sm:text-3xl">
            Department Management
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            Organise departments, assign leadership and manage workforce structure.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>
            Refresh
          </button>

          {canManage && (
            <button
              onClick={openCreate}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
            >
              <Plus size={17}/>
              New Department
            </button>
          )}
        </div>
      </div>

      {/* FEEDBACK */}
      {message && (
        <Feedback type="success" message={message} close={() => setMessage('')}/>
      )}

      {error && (
        <Feedback type="error" message={error} close={() => setError('')}/>
      )}

      {/* OVERVIEW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Departments"
          value={list.length}
          detail="Registered departments"
          icon={Building2}
          color="blue"
        />
        <StatCard
          title="Total Workforce"
          value={totalMembers}
          detail="Accounts assigned to departments"
          icon={Users}
          color="green"
        />
        <StatCard
          title="Department Heads"
          value={new Set(list.map(d => d.head_id).filter(Boolean)).size}
          detail="Assigned department leaders"
          icon={ShieldCheck}
          color="purple"
        />
      </div>

      {/* ORGANISATION INTRO */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#102746] via-[#153c6b] to-blue-600 p-6 text-white shadow-lg">
        <div className="relative z-10 max-w-xl">
          <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">
            <LayoutGrid size={15}/>
            Organisation Directory
          </div>

          <h2 className="text-xl font-extrabold sm:text-2xl">
            A connected organisational structure.
          </h2>

          <p className="mt-2 text-xs leading-relaxed text-blue-100/80">
            Each department has its own leadership and workforce.
            Department assignments support reporting, approvals and operational management.
          </p>
        </div>

        <Building2
          size={150}
          className="absolute -bottom-8 -right-5 text-white/[0.08]"
          strokeWidth={1}
        />
      </div>

      {/* DIRECTORY */}
      <div className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-[#102746]">Department Directory</h2>
            <p className="mt-1 text-xs text-slate-400">
              {filtered.length} departments displayed
            </p>
          </div>

          <div className="relative sm:w-72">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search departments..."
              className="department-input pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-400">
            <RefreshCw size={23} className="mx-auto mb-3 animate-spin"/>
            Loading departments...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
            <Building2 size={34} className="mx-auto mb-3 text-slate-300"/>
            <p className="text-sm font-semibold text-slate-600">
              No departments found
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Try another search or create a department.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(department => (
              <div
                key={department.id}
                className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="h-1.5 bg-gradient-to-r from-blue-600 to-sky-400"/>

                <div className="p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Building2 size={23}/>
                    </div>

                    {canManage && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => openEdit(department)}
                          title="Edit department"
                          className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Pencil size={15}/>
                        </button>

                        <button
                          onClick={() => remove(department)}
                          title="Delete department"
                          className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={15}/>
                        </button>
                      </div>
                    )}
                  </div>

                  <h3 className="mt-4 text-lg font-extrabold text-[#102746]">
                    {department.name}
                  </h3>

                  <p className="mt-1 min-h-10 text-xs leading-relaxed text-slate-400">
                    {department.description || 'No department description provided.'}
                  </p>

                  <div className="mt-5 rounded-xl bg-slate-50 p-3.5">
                    <div className="mb-2 flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      <ShieldCheck size={13}/>
                      Department Leadership
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-xs font-bold text-blue-700">
                        {department.head_name
                          ? department.head_name.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()
                          : <UserRound size={16}/>}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-700">
                          {department.head_name || 'No department head assigned'}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Department Head
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Users size={15} className="text-blue-500"/>
                      <span className="font-bold text-[#102746]">
                        {department.member_count || 0}
                      </span>
                      Staff Members
                    </div>

                    <span className="flex items-center gap-1 text-[10px] font-semibold text-blue-600">
                      Department #{department.id}
                      <ChevronRight size={13}/>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE / EDIT FORM */}
      {show && canManage && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="font-bold text-[#102746]">
                  {editing ? 'Edit Department' : 'Create Department'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Configure department details and leadership.
                </p>
              </div>

              <button
                onClick={() => setShow(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19}/>
              </button>
            </div>

            <form onSubmit={submit} className="space-y-4 p-5">
              <Field label="Department Name">
                <input
                  required
                  className="department-input"
                  placeholder="Enter department name"
                  value={form.name}
                  onChange={e => setForm({...form,name:e.target.value})}
                />
              </Field>

              <Field label="Department Head">
                <select
                  className="department-input"
                  value={form.head_id}
                  onChange={e => setForm({...form,head_id:e.target.value})}
                >
                  <option value="">No head assigned</option>
                  {heads.map(head => (
                    <option key={head.id} value={head.id}>
                      {head.name} — {head.department || 'Unassigned'}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Department Description">
                <textarea
                  rows="3"
                  className="department-input resize-y"
                  placeholder="Describe the department's responsibilities..."
                  value={form.description}
                  onChange={e => setForm({...form,description:e.target.value})}
                />
              </Field>

              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-6 py-3 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editing
                      ? 'Save Changes'
                      : 'Create Department'}
                </button>

                <button
                  type="button"
                  onClick={() => setShow(false)}
                  className="rounded-xl border border-slate-200 px-6 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style>{`
        .department-input {
          width: 100%;
          min-height: 42px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: white;
          padding: 10px 12px;
          color: #334155;
          font-size: 12px;
          outline: none;
          transition: all .2s;
        }
        .department-input:focus {
          border-color: #60a5fa;
          box-shadow: 0 0 0 3px rgba(59,130,246,.10);
        }
      `}</style>
    </div>
  );
}

function StatCard({ title, value, detail, icon: Icon, color }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-emerald-50 text-emerald-600',
    purple: 'bg-violet-50 text-violet-600',
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">{title}</p>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#102746]">{value}</p>
          <p className="mt-1 text-[10px] text-slate-400">{detail}</p>
        </div>
        <div className={`rounded-xl p-3 ${colors[color]}`}>
          <Icon size={21}/>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

function Feedback({ type, message, close }) {
  const success = type === 'success';

  return (
    <div className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
      success
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-red-200 bg-red-50 text-red-700'
    }`}>
      {success ? <CheckCircle2 size={17}/> : <AlertCircle size={17}/>}
      <span>{message}</span>
      <button onClick={close} className="ml-auto"><X size={15}/></button>
    </div>
  );
}
