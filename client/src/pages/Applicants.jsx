import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

const STATUS = ['pending','gm_approved','gm_rejected','hired'];

export default function Applicants() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [cv, setCv] = useState(null);
  const [msg, setMsg] = useState('');

  const load = () => api.get('/applicants' + (filter ? `?status=${filter}` : '')).then(({ data }) => setList(data));
  useEffect(() => { load(); }, [filter]);

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => v && fd.append(k, v));
    if (photo) fd.append('photo', photo);
    if (cv) fd.append('cv', cv);
    await api.post('/applicants', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    setForm({}); setPhoto(null); setCv(null); setShowForm(false); load();
    setMsg('Applicant registered and forwarded to GM.');
    setTimeout(() => setMsg(''), 4000);
  };

  const review = async (id, decision) => {
    const notes = prompt(`Notes for ${decision}? (optional)`) || '';
    await api.post(`/applicants/${id}/review`, { decision, notes });
    load();
  };

  const hire = async (a) => {
    const email = prompt('Employee email:', a.email || '');
    if (!email) return;
    const { data } = await api.post(`/applicants/${a.id}/hire`, { email });
    alert(`Employee created.\nEmail: ${data.email}\nTemp password: ${data.temp_password}\n\nShare securely with the employee.`);
    load();
  };

  const canReview = ['gm','owner'].includes(user.role);
  const canHire = ['hr','admin','owner'].includes(user.role);
  const canCreate = ['hr','admin','owner'].includes(user.role);

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-navy">Applicants & Recruitment</h1>
        <div className="flex gap-2 items-center">
          <select className="input" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUS.map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
          </select>
          {canCreate && <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>+ New Applicant</button>}
        </div>
      </div>

      {msg && <div className="bg-green-50 text-green-700 p-3 rounded-lg mb-3 text-sm">{msg}</div>}

      {showForm && (
        <form onSubmit={submit} className="card mb-4 grid md:grid-cols-2 gap-3">
          {[
            ['full_name','Full name*'], ['email','Email'], ['phone','Phone'],
            ['dob','Date of birth','date'], ['qualification','Qualification'],
            ['department_applied','Department applied'], ['position_applied','Position applied'],
            ['address','Residential address'],
          ].map(([k, label, type]) => (
            <div key={k}>
              <label className="label">{label}</label>
              <input type={type || 'text'} className="input" value={form[k] || ''}
                onChange={e => setForm({ ...form, [k]: e.target.value })} />
            </div>
          ))}
          <div><label className="label">Passport photo</label>
            <input type="file" accept="image/*" onChange={e => setPhoto(e.target.files[0])} /></div>
          <div><label className="label">CV / Documents</label>
            <input type="file" accept=".pdf,.doc,.docx" onChange={e => setCv(e.target.files[0])} /></div>
          <div className="md:col-span-2 flex gap-2">
            <button className="btn btn-primary" type="submit">Submit</button>
            <button className="btn btn-secondary" type="button" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr>
              <th className="py-2">Name</th><th>Position</th><th>Department</th>
              <th>Status</th><th>Applied</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map(a => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="py-2 font-medium">{a.full_name}</td>
                <td>{a.position_applied}</td>
                <td>{a.department_applied}</td>
                <td>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    a.status === 'gm_approved' ? 'bg-green-100 text-green-700' :
                    a.status === 'gm_rejected' ? 'bg-red-100 text-red-700' :
                    a.status === 'hired' ? 'bg-blue-100 text-blue-700' :
                    'bg-amber-100 text-amber-700'}`}>{a.status.replace('_',' ')}</span>
                </td>
                <td>{a.created_at?.slice(0,10)}</td>
                <td className="space-x-2 whitespace-nowrap">
                  {a.photo_path && <a className="text-navy underline" href={a.photo_path} target="_blank">Photo</a>}
                  {a.cv_path && <a className="text-navy underline" href={a.cv_path} target="_blank">CV</a>}
                  {canReview && a.status === 'pending' && (
                    <>
                      <button onClick={() => review(a.id,'approve')} className="text-green-700 font-medium">Approve</button>
                      <button onClick={() => review(a.id,'reject')} className="text-red-700 font-medium">Reject</button>
                    </>
                  )}
                  {canHire && a.status === 'gm_approved' && (
                    <button onClick={() => hire(a)} className="text-blue-700 font-medium">Hire</button>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan="6" className="py-6 text-center text-slate-500">No applicants</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
