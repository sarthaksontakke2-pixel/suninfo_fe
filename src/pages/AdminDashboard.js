import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import ThemeSwitcher from '../components/ThemeSwitcher';
import {
  getProfiles, getUsernames, patchStatus, deleteProfile,
  downloadUserZip, getAdminStats, authUsers, authRegister, exportExcel,
} from '../utils/api';

const BASE_URL = process.env.REACT_APP_API_URL || '';
const STATUS_OPTIONS = ['unprocessed', 'inprocess', 'processed'];
const STATUS_COLOR   = { unprocessed: 'badge-green', inprocess: 'badge-orange', processed: 'badge-blue' };

const STATUS_SELECT_COLOR = {
  unprocessed: 'var(--success)',
  inprocess:   'var(--warning)',
  processed:   'var(--primary)',
};

const ALL_FIELD_LABELS = {
  name: 'Name', prnCode: 'PRN Code', dob: 'DOB', class: 'Class', mobile: 'Mobile',
  address: 'Address', bloodGroup: 'Blood Group',
  fatherName: "Father's Name", fatherContactNo: "Father's Contact",
  motherName: "Mother's Name", motherContactNo: "Mother's Contact",
  emergencyName: 'Emergency Name', emergencyContactNo: 'Emergency Contact',
  designation: 'Designation', employeeCode: 'Employee Code',
  doj: 'DOJ', dor: 'DOR', department: 'Department',
  aadhar: 'Aadhar', pan: 'PAN', rfidCode: 'RFID', barCode: 'Bar Code',
  qrCode: 'QR Code', photoName: 'Photo Name', username: 'Username', status: 'Status',
};

export default function AdminDashboard() {
  const year = new Date().getFullYear();
  const [tab, setTab] = useState('profiles');

  // Profiles state
  const [profiles,     setProfiles]     = useState([]);
  const [total,        setTotal]        = useState(0);
  const [pages,        setPages]        = useState(1);
  const [page,         setPage]         = useState(1);
  const [usernames,    setUsernames]    = useState([]);
  const [filterUser,   setFilterUser]   = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [search,       setSearch]       = useState('');
  const [loading,      setLoading]      = useState(false);
  const [stats,        setStats]        = useState(null);

  // Users state
  const [users,        setUsers]        = useState([]);
  const [newUser,      setNewUser]      = useState({ username: '', password: '', role: 'user' });
  const [creatingUser, setCreatingUser] = useState(false);

  // Download state
  const [downloading, setDownloading] = useState('');

  // Export state
  const [showExport,     setShowExport]     = useState(false);
  const [exportFields,   setExportFields]   = useState(() => Object.keys(ALL_FIELD_LABELS));
  const [exportingExcel, setExportingExcel] = useState(false);

  // ── Fetch data ───────────────────────────────────────────────────────────
  const fetchProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (filterUser)   params.username = filterUser;
      if (filterStatus) params.status   = filterStatus;
      if (search)       params.search   = search;
      const { data } = await getProfiles(params);
      setProfiles(data.profiles); setTotal(data.total); setPages(data.pages);
    } catch { toast.error('Failed to load profiles'); }
    finally { setLoading(false); }
  }, [page, filterUser, filterStatus, search]);

  const fetchMeta = useCallback(async () => {
    try {
      const [uRes, sRes, usersRes] = await Promise.all([getUsernames(), getAdminStats(), authUsers()]);
      setUsernames(uRes.data); setStats(sRes.data); setUsers(usersRes.data);
    } catch {}
  }, []);

  useEffect(() => { fetchMeta(); }, [fetchMeta]);
  useEffect(() => { setPage(1); }, [filterUser, filterStatus, search]);
  useEffect(() => { if (tab === 'profiles') fetchProfiles(); }, [fetchProfiles, tab]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const handleStatusChange = async (id, status) => {
    try {
      await patchStatus(id, status);
      toast.success(`Status → ${status}`);
      fetchProfiles();
    } catch { toast.error('Update failed'); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try { await deleteProfile(id); toast.success('Deleted'); fetchProfiles(); fetchMeta(); }
    catch { toast.error('Delete failed'); }
  };

  const handleDownload = async username => {
    setDownloading(username);
    try {
      const { data } = await downloadUserZip(username);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url; a.download = `${username}_${year}.zip`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`⬇️ ${username}_${year}.zip downloaded`);
    } catch { toast.error('Download failed'); }
    finally { setDownloading(''); }
  };

  const handleCreateUser = async e => {
    e.preventDefault();
    if (!newUser.username || !newUser.password) { toast.error('Fill all fields'); return; }
    setCreatingUser(true);
    try {
      await authRegister(newUser);
      toast.success(`User "${newUser.username}" created`);
      setNewUser({ username: '', password: '', role: 'user' });
      fetchMeta();
    } catch (e) { toast.error(e.response?.data?.message || 'Failed'); }
    finally { setCreatingUser(false); }
  };

  const handleExport = async () => {
    if (!exportFields.length) { toast.error('Select at least one field'); return; }
    setExportingExcel(true);
    try {
      const { data } = await exportExcel(exportFields, []);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a'); a.href = url; a.download = `all_profiles_${year}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Excel exported!'); setShowExport(false);
    } catch { toast.error('Export failed'); }
    finally { setExportingExcel(false); }
  };

  const toggleExportField = key => setExportFields(f => f.includes(key) ? f.filter(x => x !== key) : [...f, key]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div>
      {/* Page header */}
      <div className="page-header">
        <div className="page-header-text">
          <h1>🛡️ Admin Dashboard</h1>
          <p>Manage all ID profiles, users, and data exports.</p>
        </div>
        <ThemeSwitcher />
      </div>

      {/* Stats */}
      {stats && (
        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-card-num">{stats.total}</div>
            <div className="stat-card-label">Total Profiles</div>
          </div>
          {stats.byStatus.map(s => (
            <div className="stat-card" key={s._id}>
              <div className={`stat-card-num ${s._id === 'processed' ? 'green' : s._id === 'inprocess' ? 'orange' : 'red'}`}>
                {s.count}
              </div>
              <div className="stat-card-label" style={{ textTransform: 'capitalize' }}>{s._id}</div>
            </div>
          ))}
          <div className="stat-card">
            <div className="stat-card-num">{usernames.length}</div>
            <div className="stat-card-label">Users with Data</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-num">{users.length}</div>
            <div className="stat-card-label">System Users</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="tab-row">
        <button className={`tab-btn${tab === 'profiles'  ? ' active' : ''}`} onClick={() => setTab('profiles')}>
          📋 Profiles {total > 0 && <span className="tab-count">{total}</span>}
        </button>
        <button className={`tab-btn${tab === 'users'     ? ' active' : ''}`} onClick={() => setTab('users')}>
          👥 Users
        </button>
        <button className={`tab-btn${tab === 'download'  ? ' active' : ''}`} onClick={() => setTab('download')}>
          ⬇️ Download
        </button>
      </div>

      {/* ── PROFILES TAB ─────────────────────────────────────────────────── */}
      {tab === 'profiles' && (
        <div className="card">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
            <input
              className="search-input" style={{ flex: 1, minWidth: 180 }}
              placeholder="🔍  Search name or PRN…"
              value={search} onChange={e => setSearch(e.target.value)}
            />
            <select className="search-input" style={{ maxWidth: 170 }} value={filterUser} onChange={e => setFilterUser(e.target.value)}>
              <option value="">All Users</option>
              {usernames.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
            <select className="search-input" style={{ maxWidth: 160 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button className="btn btn-outline btn-sm" onClick={fetchProfiles}>🔄</button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowExport(true)}>⬇️ Export</button>
          </div>

          {loading ? (
            <div className="loading"><div className="spinner" /><p style={{ marginTop: 12 }}>Loading…</p></div>
          ) : profiles.length === 0 ? (
            <div className="empty-state"><div className="empty-state-icon">📭</div><h3>No profiles found</h3></div>
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Photo</th><th>Name</th><th>Username</th><th>PRN</th>
                      <th>Class</th><th>Mobile</th><th>Status</th><th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profiles.map(p => (
                      <tr key={p._id}>
                        <td>
                          {p.photoPath ? (
                            <img className="photo-thumb" src={`${BASE_URL}${p.photoPath}`} alt=""
                              onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }} />
                          ) : null}
                          <div className="photo-placeholder" style={{ display: p.photoPath ? 'none' : 'flex' }}>👤</div>
                        </td>
                        <td className="td-bold">{p.name || '—'}</td>
                        <td className="td-mono">{p.username}</td>
                        <td className="td-mono">{p.prnCode || '—'}</td>
                        <td>{p.class || '—'}</td>
                        <td>{p.mobile || '—'}</td>
                        <td>
                          {/* Inline status dropdown */}
                          <select
                            value={p.status}
                            onChange={e => handleStatusChange(p._id, e.target.value)}
                            style={{
                              background: 'var(--bg3)', border: '1px solid var(--border)',
                              borderRadius: 6, cursor: 'pointer', fontWeight: 700,
                              fontSize: '.75rem', padding: '4px 8px', fontFamily: 'Inter',
                              color: STATUS_SELECT_COLOR[p.status] || 'var(--text)',
                            }}
                          >
                            {STATUS_OPTIONS.map(s => (
                              <option key={s} value={s} style={{ background: 'var(--surface)', color: 'var(--text)' }}>{s}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button className="btn btn-danger btn-xs" onClick={() => handleDelete(p._id, p.name)}>🗑️</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {pages > 1 && (
                <div className="pagination">
                  <button className="page-btn" onClick={() => setPage(1)} disabled={page === 1}>«</button>
                  <button className="page-btn" onClick={() => setPage(p => p - 1)} disabled={page === 1}>‹</button>
                  {Array.from({ length: Math.min(pages, 7) }, (_, i) => {
                    const n = page <= 4 ? i + 1 : page - 3 + i;
                    if (n < 1 || n > pages) return null;
                    return <button key={n} className={`page-btn${n === page ? ' current' : ''}`} onClick={() => setPage(n)}>{n}</button>;
                  })}
                  <button className="page-btn" onClick={() => setPage(p => p + 1)} disabled={page === pages}>›</button>
                  <button className="page-btn" onClick={() => setPage(pages)} disabled={page === pages}>»</button>
                  <span className="page-info">Page {page} / {pages}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── USERS TAB ────────────────────────────────────────────────────── */}
      {tab === 'users' && (
        <div className="card">
          <div className="card-title">👥 System Users</div>
          <div className="table-wrap" style={{ marginBottom: 24 }}>
            <table>
              <thead><tr><th>#</th><th>Username</th><th>Role</th><th>Created</th></tr></thead>
              <tbody>
                {users.map((u, i) => (
                  <tr key={u._id}>
                    <td className="td-mono">{i + 1}</td>
                    <td className="td-bold">{u.username}</td>
                    <td><span className={`badge ${u.role === 'admin' ? 'badge-red' : 'badge-green'}`}>{u.role}</span></td>
                    <td className="td-mono">{new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card-title">➕ Create New User</div>
          <form onSubmit={handleCreateUser}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
              <div className="form-group">
                <label>Username</label>
                <input className="form-input" placeholder="username"
                  value={newUser.username} onChange={e => setNewUser({ ...newUser, username: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input className="form-input" type="password" placeholder="password"
                  value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Role</label>
                <select className="form-input" value={newUser.role}
                  onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={creatingUser}>
              {creatingUser ? '⏳ Creating…' : '➕ Create User'}
            </button>
          </form>
        </div>
      )}

      {/* ── DOWNLOAD TAB ─────────────────────────────────────────────────── */}
      {tab === 'download' && (
        <div className="card">
          <div className="card-title">⬇️ Download User Data as ZIP</div>
          <p style={{ color: 'var(--text-muted)', marginBottom: 18, fontSize: '.85rem' }}>
            Each ZIP contains an Excel file + all photos for that user.
            File name: <code style={{ fontFamily: 'monospace', background: 'var(--bg3)', padding: '1px 5px', borderRadius: 4 }}>username_{year}.zip</code>
          </p>

          {usernames.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📭</div>
              <h3>No user data yet</h3>
              <p>Users need to upload data first.</p>
            </div>
          ) : (
            <div className="download-grid">
              {usernames.map(u => {
                const count = stats?.byUser?.find(x => x._id === u)?.count || 0;
                return (
                  <div key={u} className="download-card">
                    <div style={{ fontSize: '1.8rem' }}>👤</div>
                    <div className="download-card-info">
                      <div className="download-card-name">{u}</div>
                      <div className="download-card-meta">
                        {count} profile{count !== 1 ? 's' : ''} · {u}_{year}/
                      </div>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleDownload(u)}
                      disabled={downloading === u}
                    >
                      {downloading === u ? '⏳' : '⬇️'} {u}_{year}.zip
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── EXPORT MODAL ─────────────────────────────────────────────────── */}
      {showExport && (
        <div className="modal-overlay" onClick={() => setShowExport(false)}>
          <div className="modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>⬇️ Export All Profiles — Select Fields</h2>
              <button className="modal-close" onClick={() => setShowExport(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center' }}>
                <button className="btn btn-outline btn-sm" onClick={() => setExportFields(Object.keys(ALL_FIELD_LABELS))}>Select All</button>
                <button className="btn btn-outline btn-sm" onClick={() => setExportFields([])}>Clear All</button>
                <span style={{ color: 'var(--text-muted)', fontSize: '.78rem', marginLeft: 4 }}>
                  {exportFields.length} / {Object.keys(ALL_FIELD_LABELS).length} selected
                </span>
              </div>
              <div className="checkbox-grid">
                {Object.entries(ALL_FIELD_LABELS).map(([key, label]) => (
                  <div key={key} className="checkbox-item" onClick={() => toggleExportField(key)}>
                    <input type="checkbox" readOnly checked={exportFields.includes(key)} />
                    <label>{label}</label>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowExport(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleExport} disabled={exportingExcel || !exportFields.length}>
                {exportingExcel ? '⏳ Exporting…' : `⬇️ Download (${exportFields.length} cols)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
