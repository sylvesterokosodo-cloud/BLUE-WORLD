
import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import {
  UserPlus, Users, Search, RefreshCw, BriefcaseBusiness,
  CheckCircle2, XCircle, Clock3, UserCheck, FileText,
  Camera, Mail, Phone, CalendarDays, MapPin, X,
  Check, AlertCircle, ArrowRight, Building2, Eye,
  ClipboardList, Sparkles
} from 'lucide-react';

const STATUSES = ['pending', 'gm_approved', 'gm_rejected', 'hired'];

const STATUS_INFO = {
  pending: { label: 'Awaiting GM Review', style: 'bg-amber-50 text-amber-700', icon: Clock3 },
  gm_approved: { label: 'Approved', style: 'bg-emerald-50 text-emerald-700', icon: CheckCircle2 },
  gm_rejected: { label: 'Rejected', style: 'bg-red-50 text-red-700', icon: XCircle },
  hired: { label: 'Hired', style: 'bg-blue-50 text-blue-700', icon: UserCheck },
};

const EMPTY_FORM = {
  full_name: '',
  email: '',
  phone: '',
  dob: '',
  qualification: '',
  department_applied: '',
  position_applied: '',
  address: '',
};

export default function Applicants() {
  const { user } = useAuth();

  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photo, setPhoto] = useState(null);
  const [cv, setCv] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const canReview = ['gm', 'owner'].includes(user?.role);
  const canHire = ['hr', 'admin', 'owner'].includes(user?.role);
  const canCreate = ['hr', 'admin', 'owner'].includes(user?.role);

  const load = async () => {
    setLoading(true);
    try {
      const query = filter !== 'all' ? `?status=${filter}` : '';
      const { data } = await api.get(`/applicants${query}`);
      setList(data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load applicants.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filter]);

  const stats = useMemo(() => ({
    total: list.length,
    pending: list.filter(a => a.status === 'pending').length,
    approved: list.filter(a => a.status === 'gm_approved').length,
    hired: list.filter(a => a.status === 'hired').length,
    rejected: list.filter(a => a.status === 'gm_rejected').length,
  }), [list]);

  const filtered = useMemo(() => {
    const term = search.toLowerCase();

    return list.filter(a =>
      !term ||
      (a.full_name || '').toLowerCase().includes(term) ||
      (a.email || '').toLowerCase().includes(term) ||
      (a.position_applied || '').toLowerCase().includes(term) ||
      (a.department_applied || '').toLowerCase().includes(term)
    );
  }, [list, search]);

  const submit = async e => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const fd = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        if (value) fd.append(key, value);
      });

      if (photo) fd.append('photo', photo);
      if (cv) fd.append('cv', cv);

      await api.post('/applicants', fd);

      setForm(EMPTY_FORM);
      setPhoto(null);
      setCv(null);
      setShowForm(false);
      setMessage('Applicant registered and forwarded for GM review.');
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Applicant registration failed.');
    } finally {
      setSaving(false);
    }
  };

  const review = async (applicant, decision) => {
    const notes = window.prompt(
      `Enter review notes for ${applicant.full_name} (optional):`
    );

    if (notes === null) return;

    setError('');
    try {
      await api.post(`/applicants/${applicant.id}/review`, {
        decision,
        notes,
      });

      setMessage(
        `${applicant.full_name} has been ${decision === 'approve' ? 'approved' : 'rejected'}.`
      );

      setSelected(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to submit review.');
    }
  };

  const hire = async applicant => {
    const email = window.prompt(
      'Confirm employee email address:',
      applicant.email || ''
    );

    if (!email) return;

    setError('');

    try {
      const { data } = await api.post(
        `/applicants/${applicant.id}/hire`,
        { email }
      );

      window.alert(
        `Employee account created successfully.\n\nEmail: ${data.email}\nTemporary password: ${data.temp_password}\n\nShare these credentials securely with the employee.`
      );

      setSelected(null);
      setMessage(`${applicant.full_name} has been hired and an employee account created.`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to complete hiring.');
    }
  };

  return (
    <div className="space-y-7">

      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
            <BriefcaseBusiness size={14} />
            Talent Acquisition
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#102746] sm:text-3xl">
            Recruitment Centre
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            Manage applications, recruitment decisions and employee onboarding.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>
            Refresh
          </button>

          {canCreate && (
            <button
              onClick={() => {
                setShowForm(!showForm);
                setError('');
                setMessage('');
              }}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
            >
              <UserPlus size={16}/>
              Register Applicant
            </button>
          )}
        </div>
      </div>

      {/* FEEDBACK */}
      {message && (
        <Feedback
          type="success"
          message={message}
          close={() => setMessage('')}
        />
      )}

      {error && (
        <Feedback
          type="error"
          message={error}
          close={() => setError('')}
        />
      )}

      {/* RECRUITMENT OVERVIEW */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          title="Total Applicants"
          value={stats.total}
          detail="Registered applications"
          icon={Users}
          color="blue"
        />
        <Stat
          title="Awaiting Review"
          value={stats.pending}
          detail="Pending GM decision"
          icon={Clock3}
          color="orange"
        />
        <Stat
          title="Approved"
          value={stats.approved}
          detail="Ready for hiring"
          icon={CheckCircle2}
          color="green"
        />
        <Stat
          title="Successfully Hired"
          value={stats.hired}
          detail="Converted to employees"
          icon={UserCheck}
          color="purple"
        />
      </div>

      {/* RECRUITMENT PIPELINE */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#102746]">Recruitment Pipeline</h2>
            <p className="mt-1 text-xs text-slate-400">
              Current applicant distribution
            </p>
          </div>
          <Sparkles className="text-blue-500" size={20}/>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Applications', value: stats.total, color: 'bg-blue-500', key: 'all' },
            { label: 'Pending Review', value: stats.pending, color: 'bg-amber-500', key: 'pending' },
            { label: 'Approved', value: stats.approved, color: 'bg-emerald-500', key: 'gm_approved' },
            { label: 'Hired', value: stats.hired, color: 'bg-violet-500', key: 'hired' },
          ].map(item => (
            <button
              key={item.key}
              onClick={() => setFilter(item.key)}
              className={`rounded-xl border p-4 text-left transition ${
                filter === item.key
                  ? 'border-blue-300 bg-blue-50/60'
                  : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100'
              }`}
            >
              <div className={`mb-3 h-1 w-9 rounded-full ${item.color}`}/>
              <p className="text-2xl font-extrabold text-[#102746]">{item.value}</p>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">{item.label}</p>
            </button>
          ))}
        </div>
      </div>

      {/* REGISTRATION FORM */}
      {showForm && canCreate && (
        <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <div>
              <h2 className="font-bold text-[#102746]">New Applicant Registration</h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter applicant information and upload supporting documents.
              </p>
            </div>

            <button
              onClick={() => setShowForm(false)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200"
            >
              <X size={19}/>
            </button>
          </div>

          <form onSubmit={submit} className="space-y-5 p-5">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Field label="Full Name *">
                <input required className="recruit-input" placeholder="Applicant's full name"
                  value={form.full_name}
                  onChange={e => setForm({...form, full_name:e.target.value})}/>
              </Field>

              <Field label="Email Address">
                <input type="email" className="recruit-input" placeholder="Email address"
                  value={form.email}
                  onChange={e => setForm({...form, email:e.target.value})}/>
              </Field>

              <Field label="Phone Number">
                <input className="recruit-input" placeholder="Phone number"
                  value={form.phone}
                  onChange={e => setForm({...form, phone:e.target.value})}/>
              </Field>

              <Field label="Date of Birth">
                <input type="date" className="recruit-input"
                  value={form.dob}
                  onChange={e => setForm({...form, dob:e.target.value})}/>
              </Field>

              <Field label="Qualification">
                <input className="recruit-input" placeholder="Highest qualification"
                  value={form.qualification}
                  onChange={e => setForm({...form, qualification:e.target.value})}/>
              </Field>

              <Field label="Department Applied For">
                <input className="recruit-input" placeholder="Department"
                  value={form.department_applied}
                  onChange={e => setForm({...form, department_applied:e.target.value})}/>
              </Field>

              <Field label="Position Applied For">
                <input className="recruit-input" placeholder="Job position"
                  value={form.position_applied}
                  onChange={e => setForm({...form, position_applied:e.target.value})}/>
              </Field>

              <div className="md:col-span-2 xl:col-span-3">
                <Field label="Residential Address">
                  <textarea rows="2" className="recruit-input resize-y"
                    placeholder="Applicant's residential address"
                    value={form.address}
                    onChange={e => setForm({...form, address:e.target.value})}/>
                </Field>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <UploadField
                label="Passport Photograph"
                description="Upload a clear applicant photograph"
                icon={Camera}
                accept="image/*"
                file={photo}
                onChange={setPhoto}
              />

              <UploadField
                label="Curriculum Vitae"
                description="PDF or Word document"
                icon={FileText}
                accept=".pdf,.doc,.docx"
                file={cv}
                onChange={setCv}
              />
            </div>

            <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <UserPlus size={16}/>
                {saving ? 'Registering...' : 'Register Applicant'}
              </button>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-slate-200 px-6 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* APPLICANT DIRECTORY */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="font-bold text-[#102746]">Applicant Records</h2>
            <p className="mt-1 text-xs text-slate-400">
              {filtered.length} applications displayed
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative sm:w-72">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
              <input
                className="recruit-input pl-9"
                placeholder="Search applicants..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <select
              className="recruit-input sm:w-48"
              value={filter}
              onChange={e => setFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              {STATUSES.map(s => (
                <option key={s} value={s}>
                  {STATUS_INFO[s].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-4">Applicant</th>
                <th className="px-5 py-4">Position</th>
                <th className="px-5 py-4">Department</th>
                <th className="px-5 py-4">Application Status</th>
                <th className="px-5 py-4">Date Applied</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-16 text-center text-sm text-slate-400">
                    <RefreshCw size={22} className="mx-auto mb-3 animate-spin"/>
                    Loading recruitment records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-16 text-center">
                    <Users size={32} className="mx-auto mb-3 text-slate-300"/>
                    <p className="text-sm font-semibold text-slate-600">No applicants found</p>
                    <p className="mt-1 text-xs text-slate-400">Try changing your filters or search.</p>
                  </td>
                </tr>
              ) : filtered.map(a => (
                <tr key={a.id} className="transition hover:bg-slate-50/80">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-xs font-bold text-blue-600">
                        {a.photo_path ? (
                          <img src={a.photo_path} alt="" className="h-full w-full object-cover"/>
                        ) : (
                          a.full_name?.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()
                        )}
                      </div>

                      <div>
                        <p className="text-[13px] font-bold text-slate-800">{a.full_name}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">{a.email || 'No email provided'}</p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-600">
                    {a.position_applied || 'Not specified'}
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-600">
                    {a.department_applied || 'Not specified'}
                  </td>

                  <td className="px-5 py-4">
                    <StatusBadge status={a.status}/>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-500">
                    {a.created_at?.slice(0,10) || '—'}
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => setSelected(a)}
                        title="View applicant"
                        className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                      >
                        <Eye size={15}/>
                      </button>

                      {canReview && a.status === 'pending' && (
                        <>
                          <button
                            onClick={() => review(a, 'approve')}
                            title="Approve applicant"
                            className="rounded-lg border border-emerald-200 p-2 text-emerald-600 hover:bg-emerald-50"
                          >
                            <Check size={15}/>
                          </button>

                          <button
                            onClick={() => review(a, 'reject')}
                            title="Reject applicant"
                            className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                          >
                            <X size={15}/>
                          </button>
                        </>
                      )}

                      {canHire && a.status === 'gm_approved' && (
                        <button
                          onClick={() => hire(a)}
                          title="Hire applicant"
                          className="rounded-lg bg-blue-600 px-3 py-2 text-[10px] font-bold text-white hover:bg-blue-700"
                        >
                          Hire
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-[10px] text-slate-400">
          <span>BLUE WORLD Recruitment</span>
          <span>{filtered.length} records</span>
        </div>
      </div>

      {/* APPLICANT DETAILS */}
      {selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="font-bold text-[#102746]">Applicant Profile</h2>
                <p className="mt-1 text-xs text-slate-400">Application details and documents</p>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={19}/>
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="h-20 w-20 overflow-hidden rounded-2xl bg-blue-50">
                  {selected.photo_path ? (
                    <img src={selected.photo_path} alt="" className="h-full w-full object-cover"/>
                  ) : (
                    <div className="flex h-full items-center justify-center text-xl font-bold text-blue-600">
                      {selected.full_name?.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="flex-1">
                  <h3 className="text-xl font-extrabold text-[#102746]">{selected.full_name}</h3>
                  <p className="mt-1 text-sm text-slate-500">{selected.position_applied || 'Applicant'}</p>
                  <div className="mt-2"><StatusBadge status={selected.status}/></div>
                </div>
              </div>

              <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <Detail icon={Mail} label="Email" value={selected.email}/>
                <Detail icon={Phone} label="Phone" value={selected.phone}/>
                <Detail icon={CalendarDays} label="Date of Birth" value={selected.dob}/>
                <Detail icon={Building2} label="Department" value={selected.department_applied}/>
                <Detail icon={BriefcaseBusiness} label="Position" value={selected.position_applied}/>
                <Detail icon={ClipboardList} label="Qualification" value={selected.qualification}/>
                <Detail icon={MapPin} label="Address" value={selected.address}/>
                <Detail icon={CalendarDays} label="Date Applied" value={selected.created_at?.slice(0,10)}/>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-bold text-[#102746]">Application Documents</h3>
                <div className="flex flex-wrap gap-3">
                  {selected.photo_path && (
                    <a href={selected.photo_path} target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                      <Camera size={16}/> View Photograph
                    </a>
                  )}
                  {selected.cv_path && (
                    <a href={selected.cv_path} target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                      <FileText size={16}/> Open CV
                    </a>
                  )}
                  {!selected.photo_path && !selected.cv_path && (
                    <p className="text-xs text-slate-400">No documents uploaded.</p>
                  )}
                </div>
              </div>

              {canReview && selected.status === 'pending' && (
                <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                  <button onClick={() => review(selected, 'approve')}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-700">
                    <Check size={16}/> Approve Applicant
                  </button>
                  <button onClick={() => review(selected, 'reject')}
                    className="flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-xs font-bold text-white hover:bg-red-700">
                    <X size={16}/> Reject Applicant
                  </button>
                </div>
              )}

              {canHire && selected.status === 'gm_approved' && (
                <div className="border-t border-slate-100 pt-5">
                  <button onClick={() => hire(selected)}
                    className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-xs font-bold text-white hover:bg-blue-700">
                    <UserCheck size={16}/> Hire & Create Employee Account
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style>{`
        .recruit-input {
          width: 100%;
          min-height: 42px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: white;
          padding: 9px 12px;
          color: #334155;
          font-size: 12px;
          outline: none;
          transition: all .2s;
        }
        .recruit-input:focus {
          border-color: #60a5fa;
          box-shadow: 0 0 0 3px rgba(59,130,246,.10);
        }
      `}</style>
    </div>
  );
}

function Stat({ title, value, detail, icon: Icon, color }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    orange: 'bg-orange-50 text-orange-600',
    green: 'bg-emerald-50 text-emerald-600',
    purple: 'bg-violet-50 text-violet-600',
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">{title}</p>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#102746]">{value}</p>
          <p className="mt-1 text-[10px] text-slate-400">{detail}</p>
        </div>
        <div className={`rounded-xl p-3 ${colors[color]}`}>
          <Icon size={21}/>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

function UploadField({ label, description, icon: Icon, accept, file, onChange }) {
  return (
    <label className="block cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 transition hover:border-blue-400 hover:bg-blue-50/40">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-white p-3 text-blue-600 shadow-sm">
          <Icon size={20}/>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-700">{label}</p>
          <p className="mt-1 text-[10px] text-slate-400">{description}</p>
          <p className="mt-1 truncate text-[10px] font-semibold text-blue-600">
            {file?.name || 'Choose file'}
          </p>
        </div>
      </div>
      <input
        type="file"
        accept={accept}
        className="hidden"
        onChange={e => onChange(e.target.files?.[0] || null)}
      />
    </label>
  );
}

function StatusBadge({ status }) {
  const info = STATUS_INFO[status] || STATUS_INFO.pending;
  const Icon = info.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${info.style}`}>
      <Icon size={12}/>
      {info.label}
    </span>
  );
}

function Detail({ icon: Icon, label, value }) {
  return (
    <div className="flex gap-2.5">
      <Icon size={15} className="mt-0.5 flex-shrink-0 text-blue-500"/>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="mt-1 break-words text-xs font-medium text-slate-700">{value || 'Not provided'}</p>
      </div>
    </div>
  );
}

function Feedback({ type, message, close }) {
  const success = type === 'success';

  return (
    <div className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
      success
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-red-200 bg-red-50 text-red-700'
    }`}>
      {success ? <CheckCircle2 size={17}/> : <AlertCircle size={17}/>}
      <span>{message}</span>
      <button onClick={close} className="ml-auto"><X size={15}/></button>
    </div>
  );
}
