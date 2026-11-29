
import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import {
  Users, UserPlus, Search, RefreshCw, Building2,
  ShieldCheck, UserCheck, UserX, KeyRound,
  MoreHorizontal, Mail, Phone, Filter, X,
  ChevronDown, BriefcaseBusiness, Activity,
  CheckCircle2, AlertCircle
} from 'lucide-react';

const ROLES = ['owner','admin','gm','hr','dept_head','security','employee'];

const roleLabel = role =>
  (role || 'employee').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function Employees() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [depts, setDepts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    department_id: '',
    phone: '',
  });

  const canManage = ['owner','admin'].includes(user?.role);

  const load = async () => {
    setLoading(true);
    try {
      const [employees, departments] = await Promise.all([
        api.get('/users'),
        api.get('/departments'),
      ]);
      setList(employees.data);
      setDepts(departments.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load employee records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => ({
    total: list.length,
    active: list.filter(u => u.status === 'active').length,
    inactive: list.filter(u => u.status !== 'active').length,
    departments: new Set(list.map(u => u.department_id).filter(Boolean)).size,
  }), [list]);

  const filtered = useMemo(() => {
    return list.filter(u => {
      const term = search.toLowerCase();
      const matchesSearch =
        !term ||
        (u.name || '').toLowerCase().includes(term) ||
        (u.email || '').toLowerCase().includes(term) ||
        (u.phone || '').toLowerCase().includes(term);

      return matchesSearch &&
        (department === 'all' || String(u.department_id) === department) &&
        (role === 'all' || u.role === role) &&
        (status === 'all' || (status === 'active' ? u.status === 'active' : u.status !== 'active'));
    });
  }, [list, search, department, role, status]);

  const submit = async e => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      await api.post('/users', {
        ...form,
        department_id: form.department_id || null,
      });

      setForm({
        name: '',
        email: '',
        password: '',
        role: 'employee',
        department_id: '',
        phone: '',
      });

      setShowForm(false);
      setMessage('Employee account created successfully.');
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to create employee account.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async id => {
    const password = prompt('Enter the new password (minimum 6 characters):');
    if (!password) return;

    if (password.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    try {
      await api.post(`/users/${id}/reset-password`, { password });
      setMessage('Employee password updated successfully.');
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Password reset failed.');
    }
  };

  const toggle = async employee => {
    const action = employee.status === 'active' ? 'deactivate' : 'activate';

    if (!window.confirm(`Are you sure you want to ${action} ${employee.name}?`)) return;

    try {
      await api.patch(`/users/${employee.id}`, {
        status: employee.status === 'active' ? 'inactive' : 'active',
      });
      setMessage(`${employee.name} has been ${action}d.`);
      setError('');
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to update employee status.');
    }
  };

  return (
    <div className="space-y-7">

      {/* PAGE INTRO */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
            <Users size={14} />
            Human Resources
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102746] sm:text-3xl">
            Employee Directory
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Manage employee accounts, departments and workforce information.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          {canManage && (
            <button
              onClick={() => {
                setShowForm(!showForm);
                setError('');
                setMessage('');
              }}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
            >
              <UserPlus size={16} />
              Add Employee
            </button>
          )}
        </div>
      </div>

      {/* FEEDBACK */}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 size={17} />
          {message}
          <button onClick={() => setMessage('')} className="ml-auto"><X size={15}/></button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={17} />
          {error}
          <button onClick={() => setError('')} className="ml-auto"><X size={15}/></button>
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Accounts" value={stats.total} icon={Users} color="blue" detail="Registered users"/>
        <StatCard title="Active Accounts" value={stats.active} icon={UserCheck} color="green" detail="Currently active"/>
        <StatCard title="Inactive Accounts" value={stats.inactive} icon={UserX} color="orange" detail="Deactivated accounts"/>
        <StatCard title="Departments" value={stats.departments} icon={Building2} color="purple" detail="Departments represented"/>
      </div>

      {/* CREATE EMPLOYEE */}
      {showForm && canManage && (
        <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <div>
              <h2 className="font-bold text-[#102746]">Create Employee Account</h2>
              <p className="mt-1 text-xs text-slate-500">Register a new user on Blue World.</p>
            </div>
            <button onClick={() => setShowForm(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-200">
              <X size={19}/>
            </button>
          </div>

          <form onSubmit={submit} className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
            <FormField label="Full Name">
              <input required className="employee-input" placeholder="Enter full name" value={form.name}
                onChange={e => setForm({...form,name:e.target.value})}/>
            </FormField>

            <FormField label="Email Address">
              <input required type="email" className="employee-input" placeholder="employee@company.com" value={form.email}
                onChange={e => setForm({...form,email:e.target.value})}/>
            </FormField>

            <FormField label="Temporary Password">
              <input required type="password" minLength={6} className="employee-input" placeholder="Minimum 6 characters" value={form.password}
                onChange={e => setForm({...form,password:e.target.value})}/>
            </FormField>

            <FormField label="System Role">
              <select className="employee-input" value={form.role}
                onChange={e => setForm({...form,role:e.target.value})}>
                {ROLES.map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select>
            </FormField>

            <FormField label="Department">
              <select className="employee-input" value={form.department_id}
                onChange={e => setForm({...form,department_id:e.target.value})}>
                <option value="">Unassigned</option>
                {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </FormField>

            <FormField label="Phone Number">
              <input className="employee-input" placeholder="Enter phone number" value={form.phone}
                onChange={e => setForm({...form,phone:e.target.value})}/>
            </FormField>

            <div className="flex flex-wrap items-center gap-3 pt-2 md:col-span-2 xl:col-span-3">
              <button disabled={saving} type="submit"
                className="rounded-xl bg-blue-600 px-6 py-3 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Creating account...' : 'Create Employee Account'}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="rounded-xl border border-slate-200 px-6 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DIRECTORY */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">

        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="font-bold text-[#102746]">All Employees & Users</h2>
            <p className="mt-1 text-xs text-slate-400">
              Showing {filtered.length} of {list.length} registered accounts
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex">
            <div className="relative sm:col-span-2 xl:w-64">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
              <input
                className="employee-input pl-9"
                placeholder="Search name, email or phone..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <select className="employee-input xl:w-44" value={department} onChange={e => setDepartment(e.target.value)}>
              <option value="all">All Departments</option>
              {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>

            <select className="employee-input xl:w-40" value={role} onChange={e => setRole(e.target.value)}>
              <option value="all">All Roles</option>
              {ROLES.map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}
            </select>

            <select className="employee-input xl:w-36" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-4">Employee</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Department</th>
                <th className="px-5 py-4">Contact</th>
                <th className="px-5 py-4">Account Status</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="6" className="py-16 text-center text-sm text-slate-400">
                  <RefreshCw className="mx-auto mb-3 animate-spin" size={22}/>
                  Loading employee records...
                </td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="6" className="py-16 text-center">
                  <Users className="mx-auto mb-3 text-slate-300" size={32}/>
                  <p className="text-sm font-semibold text-slate-600">No matching employees</p>
                  <p className="mt-1 text-xs text-slate-400">Try changing your search or filters.</p>
                </td></tr>
              ) : filtered.map(employee => (
                <tr key={employee.id} className="transition hover:bg-slate-50/80">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-xs font-bold text-blue-700">
                        {employee.avatar_path ? (
                          <img src={employee.avatar_path} alt="" className="h-full w-full object-cover"/>
                        ) : (
                          employee.name?.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="text-[13px] font-bold text-slate-800">{employee.name}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">ID: BW-{String(employee.id).padStart(4,'0')}</p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-semibold capitalize text-slate-600">
                      <BriefcaseBusiness size={12}/>
                      {roleLabel(employee.role)}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-600">
                    {employee.department || 'Unassigned'}
                  </td>

                  <td className="px-5 py-4">
                    <div className="space-y-1">
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <Mail size={12} className="text-slate-400"/>
                        {employee.email}
                      </p>
                      {employee.phone && (
                        <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <Phone size={11}/>
                          {employee.phone}
                        </p>
                      )}
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      employee.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${employee.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`}/>
                      {employee.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-right">
                    {canManage ? (
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => reset(employee.id)}
                          title="Reset password"
                          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <KeyRound size={15}/>
                        </button>

                        {employee.id !== user.id && (
                          <button
                            onClick={() => toggle(employee)}
                            title={employee.status === 'active' ? 'Deactivate account' : 'Activate account'}
                            className={`rounded-lg border p-2 transition ${
                              employee.status === 'active'
                                ? 'border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                            }`}
                          >
                            {employee.status === 'active' ? <UserX size={15}/> : <UserCheck size={15}/>}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-300">View only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-[10px] text-slate-400 sm:flex-row">
          <span>Blue World Employee Management</span>
          <span>{filtered.length} records displayed</span>
        </div>
      </div>

      <style>{`
        .employee-input {
          width: 100%;
          min-height: 42px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: white;
          padding: 9px 12px;
          color: #334155;
          font-size: 12px;
          outline: none;
          transition: all .2s;
        }
        .employee-input:focus {
          border-color: #60a5fa;
          box-shadow: 0 0 0 3px rgba(59,130,246,.10);
        }
      `}</style>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color, detail }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-orange-50 text-orange-600',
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

function FormField({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold text-slate-600">{label}</span>
      {children}
    </label>
  );
}
