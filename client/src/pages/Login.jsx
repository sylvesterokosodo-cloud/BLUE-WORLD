import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { Globe } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('owner@blueworld.com');
  const [password, setPassword] = useState('Owner@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await login(email, password); nav('/'); }
    catch (err) { setError(err.response?.data?.error || 'Login failed'); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="bg-navy text-white p-10 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <Globe className="w-9 h-9 text-sky-300" />
          <div>
            <div className="text-2xl font-bold">BLUE WORLD</div>
            <div className="text-xs text-sky-200 uppercase tracking-widest">One Connected System</div>
          </div>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight">One Company.<br/>Every Department.<br/>One Connected System.</h1>
          <p className="mt-4 text-sky-100 max-w-md">A unified operations and workforce management platform for the modern enterprise.</p>
        </div>
        <div className="text-xs text-sky-300">© {new Date().getFullYear()} BLUE WORLD</div>
      </div>

      <div className="flex items-center justify-center p-10 bg-slate-50">
        <form onSubmit={submit} className="w-full max-w-md card">
          <h2 className="text-2xl font-bold text-navy mb-1">Sign in</h2>
          <p className="text-slate-500 mb-6 text-sm">Access your company dashboard</p>
          {error && <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4">{error}</div>}
          <div className="mb-4">
            <label className="label">Email</label>
            <input className="input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="mb-6">
            <label className="label">Password</label>
            <input type="password" className="input" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <button disabled={busy} className="btn btn-primary w-full">{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="text-xs text-slate-500 mt-4">
            Demo: <code>owner@blueworld.com / Owner@123</code> — see README for others.
          </p>
        </form>
      </div>
    </div>
  );
}
