import { useEffect, useState } from 'react';
import api from '../api';

export default function Notifications() {
  const [list, setList] = useState([]);

  const load = () => api.get('/notifications').then(({ data }) => setList(data));
  useEffect(() => { load(); }, []);

  const markAll = async () => { await api.patch('/notifications/read-all'); load(); };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-navy">Notifications</h1>
        <button className="btn btn-secondary" onClick={markAll}>Mark all as read</button>
      </div>
      <div className="card divide-y divide-slate-100">
        {list.length === 0 && <div className="py-6 text-center text-slate-500 text-sm">No notifications</div>}
        {list.map(n => (
          <div key={n.id} className={`py-3 flex gap-3 ${!n.read ? 'bg-skyblue/40' : ''}`}>
            <div className="flex-1">
              <div className="font-medium text-navy">{n.title}</div>
              <div className="text-sm text-slate-600">{n.message}</div>
            </div>
            <div className="text-xs text-slate-400 whitespace-nowrap">{n.created_at?.slice(0,16)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
