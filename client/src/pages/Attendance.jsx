import { useEffect, useState } from 'react';
import api from '../api';

export default function Attendance() {
  const [list, setList] = useState([]);
  const [today, setToday] = useState(null);

  const load = () => {
    api.get('/attendance').then(({ data }) => setList(data));
    api.get('/attendance/today').then(({ data }) => setToday(data));
  };
  useEffect(() => { load(); }, []);

  const checkIn = async () => { await api.post('/attendance/check-in'); load(); };
  const checkOut = async () => { await api.post('/attendance/check-out'); load(); };

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy mb-4">Attendance</h1>

      <div className="card mb-4 flex flex-wrap gap-3 items-center">
        <div className="text-sm text-slate-600">
          Today: {today ? `Checked in ${today.check_in?.slice(11,16) || '—'}${today.check_out ? ` · out ${today.check_out.slice(11,16)}` : ''}` : 'Not checked in'}
        </div>
        <div className="ml-auto flex gap-2">
          <button className="btn btn-primary" onClick={checkIn} disabled={!!today}>Check in</button>
          <button className="btn btn-secondary" onClick={checkOut} disabled={!today || !!today.check_out}>Check out</button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-slate-500 text-left border-b">
            <tr><th className="py-2">Employee</th><th>Date</th><th>In</th><th>Out</th></tr>
          </thead>
          <tbody>
            {list.map(a => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="py-2">{a.employee || '—'}</td>
                <td>{a.date}</td>
                <td>{a.check_in?.slice(11,16) || '—'}</td>
                <td>{a.check_out?.slice(11,16) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
