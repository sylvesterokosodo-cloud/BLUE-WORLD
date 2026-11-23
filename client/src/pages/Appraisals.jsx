import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

export default function Appraisals() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ self_rating: 3 });

  const load = () => api.get('/appraisals').then(({ data }) => setList(data));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    await api.post('/appraisals', form);
    setForm({ self_rating: 3 }); load();
  };

  const review = async (id) => {
    const rating = Number(prompt('Manager rating 1-5:') || 3);
    const comments = prompt('Manager comments (optional)') || '';
    await api.patch(`/appraisals/${id}/review`, { manager_rating: rating, manager_comments: comments });
    load();
  };

  const canReview = ['dept_head','hr','gm','owner'].includes(user.role);

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy mb-4">Appraisals</h1>

      <form onSubmit={submit} className="card mb-4 grid md:grid-cols-3 gap-3">
        <div><label className="label">Period</label>
          <input className="input" placeholder="e.g. Q1 2025" value={form.period||''} onChange={e=>setForm({...form,period:e.target.value})} required/></div>
        <div><label className="label">Self rating (1-5)</label>
          <input type="number" min="1" max="5" className="input" value={form.self_rating} onChange={e=>setForm({...form,self_rating:+e.target.value})}/></div>
        <div><label className="label">Self comments</label>
          <input className="input" value={form.self_comments||''} onChange={e=>setForm({...form,self_comments:e.target.value})}/></div>
        <div className="md:col-span-3"><button className="btn btn-primary">Submit self-appraisal</button></div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr><th className="py-2">Employee</th><th>Period</th><th>Self</th><th>Manager</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {list.map(a => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{a.employee || user.name}</td>
                <td>{a.period}</td>
                <td>{a.self_rating ?? '—'}/5</td>
                <td>{a.manager_rating ?? '—'}{a.manager_rating ? '/5' : ''}</td>
                <td>
                  <span className={`px-2 py-0.5 rounded text-xs ${a.status==='reviewed'?'bg-green-100 text-green-700':'bg-amber-100 text-amber-700'}`}>{a.status}</span>
                </td>
                <td>
                  {canReview && a.status==='pending' && (
                    <button className="text-navy underline" onClick={()=>review(a.id)}>Review</button>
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
