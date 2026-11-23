import { useEffect, useState } from 'react';
import api from '../api';

export default function Visitors() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({});

  const load = () => api.get('/visitors').then(({ data }) => setList(data));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    await api.post('/visitors', form);
    setForm({}); load();
  };

  const checkout = async (id) => { await api.patch(`/visitors/${id}/checkout`); load(); };

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy mb-4">Visitor Log / Gate</h1>

      <form onSubmit={submit} className="card mb-4 grid md:grid-cols-5 gap-3">
        <div><label className="label">Name</label>
          <input className="input" value={form.name||''} onChange={e=>setForm({...form,name:e.target.value})} required/></div>
        <div><label className="label">Phone</label>
          <input className="input" value={form.phone||''} onChange={e=>setForm({...form,phone:e.target.value})}/></div>
        <div><label className="label">Purpose</label>
          <input className="input" value={form.purpose||''} onChange={e=>setForm({...form,purpose:e.target.value})}/></div>
        <div><label className="label">Host</label>
          <input className="input" value={form.host||''} onChange={e=>setForm({...form,host:e.target.value})}/></div>
        <div className="flex items-end"><button className="btn btn-primary w-full">Log visitor</button></div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr><th className="py-2">Name</th><th>Phone</th><th>Purpose</th><th>Host</th><th>In</th><th>Out</th><th></th></tr>
          </thead>
          <tbody>
            {list.map(v => (
              <tr key={v.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{v.name}</td>
                <td>{v.phone||'—'}</td>
                <td>{v.purpose||'—'}</td>
                <td>{v.host||'—'}</td>
                <td>{v.time_in?.slice(11,16)}</td>
                <td>{v.time_out?.slice(11,16) || '—'}</td>
                <td>{!v.time_out && <button className="text-navy underline" onClick={()=>checkout(v.id)}>Check out</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
