import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

export default function Employees() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [depts, setDepts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ role: 'employee' });

  const load = () => Promise.all([api.get('/users'), api.get('/departments')])
    .then(([u, d]) => { setList(u.data); setDepts(d.data); });
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', form);
      setForm({ role: 'employee' }); setShowForm(false); load();
    } catch (err) { alert(err.response?.data?.error || 'Failed'); }
  };

  const reset = async (id) => {
    const p = prompt('New password (min 6):');
    if (!p) return;
    await api.post(`/users/${id}/reset-password`, { password: p });
    alert('Password updated.');
  };

  const toggle = async (u) => {
    await api.patch(`/users/${u.id}`, { status: u.status === 'active' ? 'inactive' : 'active' });
    load();
  };

  const canManage = ['owner','admin'].includes(user.role);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-navy">Employees & Users</h1>
        {canManage && <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>+ New User</button>}
      </div>

      {showForm && (
        <form onSubmit={submit} className="card mb-4 grid md:grid-cols-2 gap-3">
          <div><label className="label">Name</label>
            <input className="input" value={form.name || ''} onChange={e => setForm({...form,name:e.target.value})} required/></div>
          <div><label className="label">Email</label>
            <input className="input" type="email" value={form.email || ''} onChange={e => setForm({...form,email:e.target.value})} required/></div>
          <div><label className="label">Password</label>
            <input className="input" type="password" value={form.password || ''} onChange={e => setForm({...form,password:e.target.value})} required/></div>
          <div><label className="label">Role</label>
            <select className="input" value={form.role} onChange={e => setForm({...form,role:e.target.value})}>
              {['owner','admin','gm','hr','dept_head','security','employee'].map(r =>
                <option key={r} value={r}>{r.replace('_',' ')}</option>)}
            </select></div>
          <div><label className="label">Department</label>
            <select className="input" value={form.department_id || ''} onChange={e => setForm({...form,department_id: e.target.value || null})}>
              <option value="">—</option>
              {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></div>
          <div><label className="label">Phone</label>
            <input className="input" value={form.phone || ''} onChange={e => setForm({...form,phone:e.target.value})}/></div>
          <div className="md:col-span-2 flex gap-2">
            <button className="btn btn-primary" type="submit">Create</button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {list.map(u => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{u.name}</td>
                <td>{u.email}</td>
                <td className="capitalize">{u.role.replace('_',' ')}</td>
                <td>{u.department || '—'}</td>
                <td>
                  <span className={`px-2 py-0.5 rounded text-xs ${u.status==='active'?'bg-green-100 text-green-700':'bg-slate-200 text-slate-600'}`}>{u.status}</span>
                </td>
                <td className="space-x-2">
                  {canManage && <button onClick={()=>reset(u.id)} className="text-navy underline">Reset PW</button>}
                  {canManage && u.id !== user.id && (
                    <button onClick={()=>toggle(u)} className="text-red-600 underline">
                      {u.status==='active'?'Deactivate':'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
