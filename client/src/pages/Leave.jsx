import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

export default function Leave() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ type: 'annual' });

  const load = () => api.get('/leave').then(({ data }) => setList(data));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post('/leave', form); setForm({ type: 'annual' }); load(); }
    catch (err) { alert(err.response?.data?.error || 'Failed'); }
  };

  const review = async (id, decision) => {
    const notes = prompt('Notes (optional)') || '';
    await api.patch(`/leave/${id}/review`, { decision, notes });
    load();
  };

  const canReview = ['dept_head','hr','gm','owner'].includes(user.role);

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy mb-4">Leave Requests</h1>

      <form onSubmit={submit} className="card mb-4 grid md:grid-cols-4 gap-3">
        <div><label className="label">Type</label>
          <select className="input" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
            {['annual','sick','maternity','paternity','unpaid','other'].map(t => <option key={t}>{t}</option>)}
          </select></div>
        <div><label className="label">Start</label>
          <input type="date" className="input" value={form.start_date||''} onChange={e=>setForm({...form,start_date:e.target.value})} required/></div>
        <div><label className="label">End</label>
          <input type="date" className="input" value={form.end_date||''} onChange={e=>setForm({...form,end_date:e.target.value})} required/></div>
        <div><label className="label">Reason</label>
          <input className="input" value={form.reason||''} onChange={e=>setForm({...form,reason:e.target.value})}/></div>
        <div className="md:col-span-4">
          <button className="btn btn-primary">Submit request</button>
        </div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr><th className="py-2">Employee</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {list.map(l => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{l.employee || user.name}</td>
                <td className="capitalize">{l.type}</td>
                <td>{l.start_date} → {l.end_date}</td>
                <td>{l.reason || '—'}</td>
                <td>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    l.status==='approved'?'bg-green-100 text-green-700':
                    l.status==='rejected'?'bg-red-100 text-red-700':
                    'bg-amber-100 text-amber-700'}`}>{l.status}</span>
                </td>
                <td>
                  {canReview && l.status==='pending' && (
                    <>
                      <button className="text-green-700 underline mr-2" onClick={()=>review(l.id,'approve')}>Approve</button>
                      <button className="text-red-600 underline" onClick={()=>review(l.id,'reject')}>Reject</button>
                    </>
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
