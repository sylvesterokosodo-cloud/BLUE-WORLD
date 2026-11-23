import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

export default function Departments() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({});
  const [show, setShow] = useState(false);

  const load = () => Promise.all([api.get('/departments'), api.get('/users').catch(() => ({ data: [] }))])
    .then(([d, u]) => { setList(d.data); setUsers(u.data); });
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    await api.post('/departments', form);
    setForm({}); setShow(false); load();
  };

  const canManage = ['owner','admin'].includes(user.role);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-navy">Departments</h1>
        {canManage && <button className="btn btn-primary" onClick={()=>setShow(!show)}>+ New Department</button>}
      </div>

      {show && (
        <form onSubmit={submit} className="card mb-4 grid md:grid-cols-2 gap-3">
          <div><label className="label">Name</label>
            <input className="input" value={form.name||''} onChange={e=>setForm({...form,name:e.target.value})} required/></div>
          <div><label className="label">Head</label>
            <select className="input" value={form.head_id||''} onChange={e=>setForm({...form,head_id:e.target.value||null})}>
              <option value="">—</option>
              {users.filter(u=>['dept_head','gm','hr'].includes(u.role)).map(u =>
                <option key={u.id} value={u.id}>{u.name}</option>)}
            </select></div>
          <div className="md:col-span-2"><label className="label">Description</label>
            <input className="input" value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
          <div className="md:col-span-2 flex gap-2">
            <button className="btn btn-primary" type="submit">Create</button>
            <button type="button" className="btn btn-secondary" onClick={()=>setShow(false)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map(d => (
          <div key={d.id} className="card">
            <h3 className="font-semibold text-navy">{d.name}</h3>
            <p className="text-sm text-slate-500 mt-1">{d.description || 'No description'}</p>
            <div className="mt-3 text-sm">
              <div><span className="text-slate-500">Head:</span> {d.head_name || '—'}</div>
              <div><span className="text-slate-500">Members:</span> {d.member_count}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
