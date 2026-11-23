import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/dashboard/stats').then(({ data }) => setStats(data));
  }, []);

  if (!stats) return <div>Loading…</div>;

  const labels = {
    employees: 'Employees',
    departments: 'Departments',
    pending_applicants: 'Pending Applicants',
    approved_applicants: 'Approved Applicants',
    pending_leave: 'Pending Leave',
    pending_appraisals: 'Pending Appraisals',
    visitors_today: 'Visitors Today',
    present_today: 'Present Today',
    team: 'Team Members',
    on_site: 'On Site Now',
    my_leave: 'My Leave Requests',
    my_appraisals: 'My Appraisals',
    present_this_month: 'Attendance (30d)',
  };

  const cards = Object.entries(stats)
    .filter(([k]) => labels[k])
    .map(([k, v]) => ({ label: labels[k], value: v }));

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy mb-1">Welcome, {user.name.split(' ')[0]}</h1>
      <p className="text-slate-500 mb-6">Here's a snapshot of your workspace.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="card">
            <div className="text-3xl font-bold text-navy">{c.value}</div>
            <div className="text-sm text-slate-500 mt-1">{c.label}</div>
          </div>
        ))}
      </div>
      {stats.recent_notifications?.length > 0 && (
        <div className="card mt-6">
          <h3 className="font-semibold mb-3">Recent notifications</h3>
          <ul className="divide-y divide-slate-100">
            {stats.recent_notifications.map(n => (
              <li key={n.id} className="py-2 text-sm">
                <div className="font-medium text-navy">{n.title}</div>
                <div className="text-slate-500">{n.message}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
