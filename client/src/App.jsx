import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Applicants from './pages/Applicants';
import Employees from './pages/Employees';
import Departments from './pages/Departments';
import Leave from './pages/Leave';
import Appraisals from './pages/Appraisals';
import Attendance from './pages/Attendance';
import Visitors from './pages/Visitors';
import Notifications from './pages/Notifications';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="applicants" element={<Applicants />} />
        <Route path="employees" element={<Employees />} />
        <Route path="departments" element={<Departments />} />
        <Route path="leave" element={<Leave />} />
        <Route path="appraisals" element={<Appraisals />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="visitors" element={<Visitors />} />
        <Route path="notifications" element={<Notifications />} />
      </Route>
    </Routes>
  );
}
