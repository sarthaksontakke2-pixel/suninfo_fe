import React, { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import CameraModal from '../components/CameraModal';
import ThemeSwitcher from '../components/ThemeSwitcher';
import { getProfiles, updateProfile, uploadPhoto, uploadExcel, exportExcel, bulkUploadPhotos } from '../utils/api';

const BASE_URL = process.env.REACT_APP_API_URL || '';
const STATUS_COLOR = { unprocessed: 'badge-green', inprocess: 'badge-orange', processed: 'badge-blue' };

const ALL_FIELDS = [
  { key: 'name',               label: 'Full Name',            type: 'text',     section: 'Personal' },
  { key: 'prnCode',            label: 'PRN Code',             type: 'text',     section: 'Personal' },
  { key: 'dob',                label: 'Date of Birth',        type: 'date',     section: 'Personal' },
  { key: 'class',              label: 'Class / Grade',        type: 'text',     section: 'Personal' },
  { key: 'mobile',             label: 'Mobile',               type: 'text',     section: 'Personal' },
  { key: 'address',            label: 'Address',              type: 'textarea', section: 'Personal' },
  { key: 'bloodGroup',         label: 'Blood Group',          type: 'text',     section: 'Personal' },
  { key: 'fatherName',         label: "Father's Name",        type: 'text',     section: 'Family' },
  { key: 'fatherContactNo',    label: "Father's Contact",     type: 'text',     section: 'Family' },
  { key: 'motherName',         label: "Mother's Name",        type: 'text',     section: 'Family' },
  { key: 'motherContactNo',    label: "Mother's Contact",     type: 'text',     section: 'Family' },
  { key: 'emergencyName',      label: 'Emergency Name',       type: 'text',     section: 'Family' },
  { key: 'emergencyContactNo', label: 'Emergency Contact No', type: 'text',     section: 'Family' },
  { key: 'designation',        label: 'Designation',          type: 'text',     section: 'Employee' },
  { key: 'employeeCode',       label: 'Employee Code',        type: 'text',     section: 'Employee' },
  { key: 'doj',                label: 'Date of Joining',      type: 'date',     section: 'Employee' },
  { key: 'dor',                label: 'Date of Retirement',   type: 'date',     section: 'Employee' },
  { key: 'department',         label: 'Department',           type: 'text',     section: 'Employee' },
  { key: 'aadhar',             label: 'Aadhar No',            type: 'text',     section: 'IDs' },
  { key: 'pan',                label: 'PAN',                  type: 'text',     section: 'IDs' },
  { key: 'rfidCode',           label: 'RFID Code',            type: 'text',     section: 'IDs' },
  { key: 'barCode',            label: 'Bar Code',             type: 'text',     section: 'IDs' },
  { key: 'qrCode',             label: 'QR Code / Data',       type: 'text',     section: 'IDs' },
  { key: 'photoName',          label: 'Photo Reference',      type: 'text',     section: 'IDs' },
];
const SECTION_ICONS = { Personal: '👤', Family: '👨‍👩‍👧', Employee: '💼', IDs: '🪪' };
const fmtDate = v => v ? new Date(v).toISOString().slice(0, 10) : '';
const FIELDS_BY_SECTION = ALL_FIELDS.reduce((a, f) => { (a[f.section] = a[f.section]||[]).push(f); return a; }, {});

/* ─── Tiny XLSX writer (client-side template) ─────────────────────────────── */
function downloadBlankTemplate(selectedKeys) {
  // Build a minimal xlsx manually using a data-URI
  // We'll use the exportExcel endpoint with zero rows — but that needs backend.
  // Instead, generate a CSV and let user save as .xlsx, OR use the backend endpoint.
  // Actually we call our export endpoint with ?template=true – but simpler: just download CSV.
  const labels = selectedKeys.map(k => ALL_FIELDS.find(f => f.key === k)?.label || k);
  const csv = labels.join(',') + '\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'profile_template.csv';
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Template downloaded! Open in Excel and save as .xlsx');
}

export default function UserDashboard() {
  const { user } = useAuth();
  const year = new Date().getFullYear();

  /* ── tab ───────────────────────────────────────────────────────────────── */
  const [tab, setTab] = useState('list');

  /* ── profiles list ─────────────────────────────────────────────────────── */
  const [profiles,  setProfiles]  = useState([]);
  const [total,     setTotal]     = useState(0);
  const [page,      setPage]      = useState(1);
  const [pages,     setPages]     = useState(1);
  const [search,    setSearch]    = useState('');
  const [loading,   setLoading]   = useState(false);

  /* ── edit modal ─────────────────────────────────────────────────────────── */
  const [editTarget, setEditTarget] = useState(null);
  const [editForm,   setEditForm]   = useState({});
  const [saving,     setSaving]     = useState(false);

  /* ── photo modal ────────────────────────────────────────────────────────── */
  const [photoTarget,    setPhotoTarget]    = useState(null);
  const [showCamera,     setShowCamera]     = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const filePhotoRef = useRef(null);

  /* ── excel import ───────────────────────────────────────────────────────── */
  const [excelFile,      setExcelFile]      = useState(null);
  const [excelDrag,      setExcelDrag]      = useState(false);
  const [excelLoading,   setExcelLoading]   = useState(false);
  const [excelProgress,  setExcelProgress]  = useState(0);
  const [excelResult,    setExcelResult]    = useState(null);
  const [templateFields, setTemplateFields] = useState(() => ALL_FIELDS.map(f => f.key));
  const [showTemplate,   setShowTemplate]   = useState(false);
  const excelInputRef = useRef(null);

  /* ── excel export ───────────────────────────────────────────────────────── */
  const [showExport,     setShowExport]     = useState(false);
  const [exportFields,   setExportFields]   = useState(() => ALL_FIELDS.map(f => f.key));
  const [exportingExcel, setExportingExcel] = useState(false);

  /* ── bulk photo upload ──────────────────────────────────────────────────── */
  const [bulkFiles,    setBulkFiles]    = useState([]);
  const [bulkDrag,     setBulkDrag]     = useState(false);
  const [bulkLoading,  setBulkLoading]  = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkResult,   setBulkResult]   = useState(null);
  const bulkInputRef = useRef(null);

  /* ── fetch profiles ─────────────────────────────────────────────────────── */
  const fetchProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getProfiles({ search, page, limit: 15 });
      setProfiles(data.profiles); setTotal(data.total); setPages(data.pages);
    } catch { toast.error('Failed to load profiles'); }
    finally { setLoading(false); }
  }, [search, page]);

  useEffect(() => { setPage(1); }, [search]);
  useEffect(() => { fetchProfiles(); }, [fetchProfiles]);

  /* ── edit ───────────────────────────────────────────────────────────────── */
  const openEdit = useCallback(p => {
    if (p.status !== 'unprocessed') {
      toast.error('🔒 Profile is locked. Ask admin to set status to Unprocessed.');
      return;
    }
    const f = {};
    ALL_FIELDS.forEach(({ key, type }) => { f[key] = type === 'date' ? fmtDate(p[key]) : (p[key] || ''); });
    setEditForm(f); setEditTarget(p);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile(editTarget._id, editForm);
      toast.success('✅ Profile saved!');
      setEditTarget(null); fetchProfiles();
    } catch (e) { toast.error(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  /* ── photo upload ───────────────────────────────────────────────────────── */
  const doUploadPhoto = useCallback(async file => {
    if (!file || !photoTarget) return;
    setPhotoUploading(true);
    try {
      const fd = new FormData(); fd.append('photo', file);
      await uploadPhoto(photoTarget._id, fd);
      toast.success(`📸 Saved to ${user.username}_${year}/`);
      setPhotoTarget(null); setShowCamera(false); fetchProfiles();
    } catch { toast.error('Photo upload failed'); }
    finally { setPhotoUploading(false); }
  }, [photoTarget, user, year, fetchProfiles]);

  /* ── excel import ───────────────────────────────────────────────────────── */
  const handleExcelDrop = e => {
    e.preventDefault(); setExcelDrag(false);
    const f = e.dataTransfer.files[0];
    if (f && (f.name.endsWith('.xlsx') || f.name.endsWith('.xls'))) { setExcelFile(f); setExcelResult(null); }
    else toast.error('Drop a .xlsx or .xls file');
  };

  const handleExcelUpload = async () => {
    if (!excelFile) { toast.error('Select a file first'); return; }
    setExcelLoading(true); setExcelProgress(0); setExcelResult(null);
    try {
      const { data } = await uploadExcel(excelFile, setExcelProgress);
      setExcelResult({ ok: true, data });
      toast.success(`${data.inserted} inserted, ${data.updated} updated`);
      fetchProfiles();
    } catch (e) {
      const msg = e.response?.data?.message || 'Upload failed';
      setExcelResult({ ok: false, msg }); toast.error(msg);
    } finally { setExcelLoading(false); }
  };

  /* ── excel export ───────────────────────────────────────────────────────── */
  const handleExport = async () => {
    if (!exportFields.length) { toast.error('Select at least one field'); return; }
    setExportingExcel(true);
    try {
      const { data } = await exportExcel(exportFields, []);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url; a.download = `${user.username}_${year}_export.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Excel downloaded!'); setShowExport(false);
    } catch { toast.error('Export failed'); }
    finally { setExportingExcel(false); }
  };

  /* ── bulk photo upload ──────────────────────────────────────────────────── */
  const addBulkFiles = files => {
    const imgs = Array.from(files).filter(f =>
      ['.jpg','.jpeg','.png','.webp'].some(ext => f.name.toLowerCase().endsWith(ext))
    );
    if (imgs.length < files.length) toast.error('Some files skipped — only JPG/PNG/WEBP allowed');
    setBulkFiles(prev => {
      const names = new Set(prev.map(f => f.name));
      return [...prev, ...imgs.filter(f => !names.has(f.name))];
    });
    setBulkResult(null);
  };

  const handleBulkDrop = e => {
    e.preventDefault(); setBulkDrag(false);
    addBulkFiles(e.dataTransfer.files);
  };

  const handleBulkUpload = async () => {
    if (!bulkFiles.length) { toast.error('Add photos first'); return; }
    setBulkLoading(true); setBulkProgress(0); setBulkResult(null);
    try {
      const { data } = await bulkUploadPhotos(bulkFiles, setBulkProgress);
      setBulkResult({ ok: true, data });
      toast.success(`${data.saved} photos saved, ${data.skipped} skipped`);
      fetchProfiles();
    } catch (e) {
      const msg = e.response?.data?.message || 'Upload failed';
      setBulkResult({ ok: false, msg }); toast.error(msg);
    } finally { setBulkLoading(false); }
  };

  const fmtSize = bytes => bytes < 1048576 ? `${(bytes/1024).toFixed(0)} KB` : `${(bytes/1048576).toFixed(1)} MB`;
  const toggleTField = k => setTemplateFields(f => f.includes(k) ? f.filter(x=>x!==k) : [...f, k]);
  const toggleEField = k => setExportFields(f => f.includes(k) ? f.filter(x=>x!==k) : [...f, k]);

  /* ── render ─────────────────────────────────────────────────────────────── */
  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-text">
          <h1>👋 Welcome, <span style={{ color: 'var(--primary)' }}>{user?.username}</span></h1>
          <p>
            {total} profile{total !== 1 ? 's' : ''} · Photo folder:&nbsp;
            <code style={{ fontFamily: 'monospace', fontSize: '.8rem', background: 'var(--bg3)', padding: '1px 6px', borderRadius: 4 }}>
              {user?.username}_{year}
            </code>
          </p>
        </div>
        <ThemeSwitcher />
      </div>

      {/* Tabs */}
      <div className="tab-row">
        <button className={`tab-btn${tab==='list'   ?' active':''}`} onClick={()=>setTab('list')}>
          📋 My Profiles {total>0&&<span className="tab-count">{total}</span>}
        </button>
        <button className={`tab-btn${tab==='excel'  ?' active':''}`} onClick={()=>setTab('excel')}>
          📊 Import Excel
        </button>
        <button className={`tab-btn${tab==='photos' ?' active':''}`} onClick={()=>setTab('photos')}>
          🖼️ Bulk Photos
        </button>
      </div>

      {/* ══ PROFILES LIST ══════════════════════════════════════════════════ */}
      {tab === 'list' && (
        <div className="card">
          <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:16, alignItems:'center' }}>
            <input
              className="search-input" style={{ flex:1, minWidth:220 }}
              placeholder="🔍  Search by name or PRN number…"
              value={search} onChange={e => setSearch(e.target.value)}
            />
            <button className="btn btn-outline btn-sm" onClick={fetchProfiles} title="Refresh">🔄</button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowExport(true)}>⬇️ Export Excel</button>
          </div>

          {loading ? (
            <div className="loading"><div className="spinner"/><p style={{marginTop:12}}>Loading…</p></div>
          ) : profiles.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📭</div>
              <h3>No profiles found</h3>
              <p>{search ? 'Try a different search.' : 'Use Import Excel tab to upload data.'}</p>
            </div>
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Photo</th><th>Name</th><th>PRN</th><th>Class</th><th>Mobile</th><th>Dept</th><th>QR</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {profiles.map(p => {
                      const locked = p.status !== 'unprocessed';
                      return (
                        <tr key={p._id}>
                          <td>
                            {p.photoPath
                              ? <img className="photo-thumb" src={`${BASE_URL}${p.photoPath}`} alt=""
                                  onError={e=>{e.target.style.display='none';e.target.nextSibling.style.display='flex';}}/>
                              : null}
                            <div className="photo-placeholder" style={{display:p.photoPath?'none':'flex'}}>👤</div>
                          </td>
                          <td className="td-bold">{p.name||'—'}</td>
                          <td className="td-mono">{p.prnCode||'—'}</td>
                          <td>{p.class||'—'}</td>
                          <td>{p.mobile||'—'}</td>
                          <td>{p.department||'—'}</td>
                          <td><span className="qr-cell" title={p.qrCode||''}>{p.qrCode||'—'}</span></td>
                          <td><span className={`badge ${STATUS_COLOR[p.status]||'badge-orange'}`}>{p.status}</span></td>
                          <td>
                            <div className="action-btns">
                              <button
                                className={`btn btn-sm ${locked?'btn-ghost':'btn-outline'}`}
                                onClick={() => openEdit(p)}
                                style={locked?{opacity:.5}:{}}
                                title={locked?'Locked — ask admin':'Edit'}
                              >{locked?'🔒 Locked':'✏️ Edit'}</button>
                              <button className="btn btn-outline btn-sm"
                                onClick={()=>{setPhotoTarget(p);setShowCamera(false);}}>📷</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {pages > 1 && (
                <div className="pagination">
                  <button className="page-btn" onClick={()=>setPage(1)} disabled={page===1}>«</button>
                  <button className="page-btn" onClick={()=>setPage(p=>p-1)} disabled={page===1}>‹</button>
                  {Array.from({length:Math.min(pages,7)},(_,i)=>{
                    const n=page<=4?i+1:page-3+i; if(n<1||n>pages)return null;
                    return <button key={n} className={`page-btn${n===page?' current':''}`} onClick={()=>setPage(n)}>{n}</button>;
                  })}
                  <button className="page-btn" onClick={()=>setPage(p=>p+1)} disabled={page===pages}>›</button>
                  <button className="page-btn" onClick={()=>setPage(pages)} disabled={page===pages}>»</button>
                  <span className="page-info">Page {page} / {pages}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══ EXCEL IMPORT ═══════════════════════════════════════════════════ */}
      {tab === 'excel' && (
        <div className="card">
          <div className="card-title">📊 Import Profiles from Excel</div>

          {/* Template download section */}
          <div style={{ background:'var(--bg3)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'16px 18px', marginBottom:18 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 }}>
              <div>
                <div style={{ fontWeight:700, fontSize:'.9rem', marginBottom:3 }}>📥 Download Blank Template</div>
                <div style={{ color:'var(--text-muted)', fontSize:'.8rem' }}>Select which columns you need, then download a blank .csv template to fill in</div>
              </div>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={() => setShowTemplate(t => !t)}>
                  {showTemplate ? '▲ Hide' : '▼ Select Fields'}
                </button>
                <button className="btn btn-success btn-sm" onClick={() => downloadBlankTemplate(templateFields)}
                  disabled={!templateFields.length}>
                  ⬇️ Download Template
                </button>
              </div>
            </div>

            {showTemplate && (
              <div style={{ marginTop:14 }}>
                <div style={{ display:'flex', gap:6, marginBottom:10 }}>
                  <button className="btn btn-ghost btn-xs" onClick={()=>setTemplateFields(ALL_FIELDS.map(f=>f.key))}>All</button>
                  <button className="btn btn-ghost btn-xs" onClick={()=>setTemplateFields([])}>None</button>
                  <span style={{ color:'var(--text-muted)', fontSize:'.75rem', alignSelf:'center' }}>{templateFields.length} selected</span>
                </div>
                {Object.entries(FIELDS_BY_SECTION).map(([sec, fields]) => (
                  <div key={sec} style={{ marginBottom:10 }}>
                    <div style={{ fontSize:'.7rem', fontWeight:800, textTransform:'uppercase', letterSpacing:'.06em', color:'var(--primary)', marginBottom:6 }}>
                      {SECTION_ICONS[sec]} {sec}
                    </div>
                    <div className="checkbox-grid">
                      {fields.map(f => (
                        <div key={f.key} className="checkbox-item" onClick={()=>toggleTField(f.key)}>
                          <input type="checkbox" readOnly checked={templateFields.includes(f.key)}/>
                          <label>{f.label}</label>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Column hints */}
          <div className="instructions">
            <strong>✅ Supported headers — English · Marathi · Urdu</strong>
            <ul>
              <li><b>Personal:</b> Name / नाव / الاسم, PRNCode, DOB / जन्म तारीख, Class / वर्ग, Mobile / मोबाइल, Address / पत्ता, BloodGroup / रक्तगट</li>
              <li><b>Family:</b> FatherName / वडिलांचे नाव / पिता का नाम, MotherName / आईचे नाव, EmergencyName…</li>
              <li><b>Employee:</b> Designation / पदनाम, EmployeeCode, DOJ, DOR, Department / विभाग</li>
              <li><b>IDs:</b> Aadhar, PAN, RFIDCode, BarCode, QRCode, PhotoName</li>
            </ul>
            <p style={{ marginTop:8, color:'var(--warning)', fontWeight:600 }}>⚠️ Status auto-set to <b>unprocessed</b> on import</p>
          </div>

          {/* Upload area */}
          <div
            className={`drop-zone${excelDrag?' active':''}`}
            onClick={()=>excelInputRef.current.click()}
            onDragOver={e=>{e.preventDefault();setExcelDrag(true);}}
            onDragLeave={()=>setExcelDrag(false)}
            onDrop={handleExcelDrop}
          >
            <div className="drop-zone-icon">📄</div>
            <h3>Drag & drop or click to select</h3>
            <p>.xlsx or .xls · Marathi / Urdu / English supported</p>
            <input ref={excelInputRef} type="file" accept=".xlsx,.xls"
              onChange={e=>{setExcelFile(e.target.files[0]);setExcelResult(null);e.target.value='';}}/>
          </div>

          {excelFile && (
            <div className="file-item" style={{ marginTop:10 }}>
              <span className="file-icon">📊</span>
              <span className="file-name">{excelFile.name}</span>
              <button className="btn btn-ghost btn-xs" onClick={()=>{setExcelFile(null);setExcelResult(null);}}>✕</button>
            </div>
          )}

          {excelLoading && (
            <div className="progress-wrap">
              <div className="progress-label"><span>Importing…</span><span>{excelProgress}%</span></div>
              <div className="progress-bar-bg"><div className="progress-bar-fill" style={{width:`${excelProgress}%`}}/></div>
            </div>
          )}

          <div style={{ display:'flex', gap:8, marginTop:14 }}>
            <button className="btn btn-primary" onClick={handleExcelUpload} disabled={excelLoading||!excelFile}>
              {excelLoading?'⏳ Importing…':'🚀 Import Now'}
            </button>
          </div>

          {excelResult && (
            <div className={`result-box ${excelResult.ok?'success':'error'}`}>
              {excelResult.ok ? (
                <>
                  <div className="result-stats">
                    <div className="stat"><div className="stat-num" style={{color:'var(--primary)'}}>{excelResult.data.total}</div><div className="stat-label">Total</div></div>
                    <div className="stat"><div className="stat-num" style={{color:'var(--success)'}}>{excelResult.data.inserted}</div><div className="stat-label">Inserted</div></div>
                    <div className="stat"><div className="stat-num" style={{color:'var(--warning)'}}>{excelResult.data.updated}</div><div className="stat-label">Updated</div></div>
                  </div>
                  {excelResult.data.mappedFields?.length>0 && <p className="result-mapped">✅ Mapped: {excelResult.data.mappedFields.join(', ')}</p>}
                  {excelResult.data.unmappedCols?.length>0 && <p className="result-unmapped">⚠️ Ignored: {excelResult.data.unmappedCols.join(', ')}</p>}
                </>
              ) : <p style={{color:'var(--error)',fontWeight:700}}>❌ {excelResult.msg}</p>}
            </div>
          )}
        </div>
      )}

      {/* ══ BULK PHOTO UPLOAD ══════════════════════════════════════════════ */}
      {tab === 'photos' && (
        <div className="card">
          <div className="card-title">🖼️ Bulk Photo Upload</div>

          <div className="instructions">
            <strong>📋 How it works</strong>
            <ul>
              <li>Name each photo file exactly as the <b>PRN Code</b> or <b>Photo Name</b> of the student</li>
              <li>e.g. if PRN is <code style={{fontFamily:'monospace',background:'var(--bg)',padding:'1px 5px',borderRadius:3}}>ABC001</code>, file should be <code style={{fontFamily:'monospace',background:'var(--bg)',padding:'1px 5px',borderRadius:3}}>ABC001.jpg</code></li>
              <li>Photos that don't match any profile are <b>skipped automatically</b></li>
              <li>Matched photos saved in: <code style={{fontFamily:'monospace',background:'var(--bg)',padding:'1px 5px',borderRadius:3}}>{user?.username}_{year}/</code></li>
              <li>Formats accepted: JPG, JPEG, PNG, WEBP · Max 500 at once</li>
            </ul>
          </div>

          {/* Drop zone */}
          <div
            className={`drop-zone${bulkDrag?' active':''}`}
            onClick={() => bulkInputRef.current.click()}
            onDragOver={e=>{e.preventDefault();setBulkDrag(true);}}
            onDragLeave={()=>setBulkDrag(false)}
            onDrop={handleBulkDrop}
          >
            <div className="drop-zone-icon">🗂️</div>
            <h3>Drag & drop photos here</h3>
            <p>or click to browse · JPG, PNG, WEBP</p>
            <input ref={bulkInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple
              onChange={e=>{addBulkFiles(e.target.files);e.target.value='';}}/>
          </div>

          {/* File list */}
          {bulkFiles.length > 0 && (
            <div style={{ marginTop:12 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                <span style={{ fontWeight:600, fontSize:'.85rem' }}>
                  {bulkFiles.length} photo{bulkFiles.length!==1?'s':''} selected
                </span>
                <button className="btn btn-ghost btn-xs" onClick={()=>{setBulkFiles([]);setBulkResult(null);}}>Clear all</button>
              </div>
              <div style={{ maxHeight:200, overflowY:'auto', display:'flex', flexDirection:'column', gap:4 }}>
                {bulkFiles.slice(0,50).map((f,i) => (
                  <div key={i} className="file-item">
                    <span className="file-icon">🖼️</span>
                    <span className="file-name">{f.name}</span>
                    <span style={{ color:'var(--text-muted)', fontSize:'.74rem', flexShrink:0 }}>{fmtSize(f.size)}</span>
                    <button className="btn btn-ghost btn-xs"
                      onClick={()=>setBulkFiles(p=>p.filter((_,j)=>j!==i))}>✕</button>
                  </div>
                ))}
                {bulkFiles.length > 50 && (
                  <div style={{ textAlign:'center', padding:'6px', color:'var(--text-muted)', fontSize:'.8rem' }}>
                    …and {bulkFiles.length - 50} more files
                  </div>
                )}
              </div>
            </div>
          )}

          {bulkLoading && (
            <div className="progress-wrap" style={{ marginTop:12 }}>
              <div className="progress-label"><span>Uploading & matching…</span><span>{bulkProgress}%</span></div>
              <div className="progress-bar-bg"><div className="progress-bar-fill" style={{width:`${bulkProgress}%`}}/></div>
            </div>
          )}

          <div style={{ display:'flex', gap:8, marginTop:14 }}>
            <button className="btn btn-primary" onClick={handleBulkUpload} disabled={bulkLoading||!bulkFiles.length}>
              {bulkLoading?`⏳ Uploading ${bulkFiles.length} photos…`:`🚀 Upload ${bulkFiles.length||''} Photos`}
            </button>
          </div>

          {/* Result */}
          {bulkResult && (
            <div className={`result-box ${bulkResult.ok?'success':'error'}`} style={{ marginTop:14 }}>
              {bulkResult.ok ? (
                <>
                  <div className="result-stats">
                    <div className="stat"><div className="stat-num" style={{color:'var(--primary)'}}>{bulkResult.data.total}</div><div className="stat-label">Total</div></div>
                    <div className="stat"><div className="stat-num" style={{color:'var(--success)'}}>{bulkResult.data.saved}</div><div className="stat-label">Saved</div></div>
                    <div className="stat"><div className="stat-num" style={{color:'var(--warning)'}}>{bulkResult.data.skipped}</div><div className="stat-label">Skipped</div></div>
                  </div>
                  {bulkResult.data.details.saved.length > 0 && (
                    <>
                      <p style={{ fontWeight:700, marginBottom:6, marginTop:8, color:'var(--success)', fontSize:'.82rem' }}>✅ Matched & saved:</p>
                      <div style={{ maxHeight:140, overflowY:'auto' }}>
                        {bulkResult.data.details.saved.map((s,i) => (
                          <div key={i} style={{ display:'flex', justifyContent:'space-between', padding:'3px 0', borderBottom:'1px solid rgba(255,255,255,.05)', fontSize:'.78rem' }}>
                            <span style={{ color:'var(--text)' }}>{s.file}</span>
                            <span style={{ color:'var(--text-muted)' }}>{s.name||s.prnCode}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {bulkResult.data.details.skipped.length > 0 && (
                    <>
                      <p style={{ fontWeight:700, marginBottom:6, marginTop:8, color:'var(--warning)', fontSize:'.82rem' }}>⚠️ No match found:</p>
                      <div style={{ maxHeight:100, overflowY:'auto' }}>
                        {bulkResult.data.details.skipped.map((s,i) => (
                          <div key={i} style={{ padding:'3px 0', borderBottom:'1px solid rgba(255,255,255,.05)', fontSize:'.78rem', color:'var(--text-muted)' }}>
                            {s.file}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : <p style={{color:'var(--error)',fontWeight:700}}>❌ {bulkResult.msg}</p>}
            </div>
          )}
        </div>
      )}

      {/* ══ EDIT MODAL ═════════════════════════════════════════════════════ */}
      {editTarget && (
        <div className="modal-overlay" onClick={()=>setEditTarget(null)}>
          <div className="modal" onClick={e=>e.stopPropagation()}>
            <div className="modal-header">
              <h2>✏️ Edit — {editTarget.name||editTarget.username}</h2>
              <button className="modal-close" onClick={()=>setEditTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              {Object.entries(FIELDS_BY_SECTION).map(([section,fields])=>(
                <div className="form-grid" key={section} style={{marginBottom:4}}>
                  <div className="form-section-title">{SECTION_ICONS[section]} {section}</div>
                  {fields.map(({key,label,type})=>(
                    <div key={key} className={`form-group${type==='textarea'?' span-2':''}`}>
                      <label>{label}</label>
                      {type==='textarea'
                        ? <textarea className="form-input" rows={2} value={editForm[key]||''} onChange={e=>setEditForm({...editForm,[key]:e.target.value})}/>
                        : <input className="form-input" type={type} value={editForm[key]||''} onChange={e=>setEditForm({...editForm,[key]:e.target.value})}/>
                      }
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={()=>setEditTarget(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving?'⏳ Saving…':'💾 Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ PHOTO CHOICE MODAL ═════════════════════════════════════════════ */}
      {photoTarget && !showCamera && (
        <div className="modal-overlay" onClick={()=>setPhotoTarget(null)}>
          <div className="modal modal-sm" onClick={e=>e.stopPropagation()}>
            <div className="modal-header">
              <h2>📷 Upload Photo</h2>
              <button className="modal-close" onClick={()=>setPhotoTarget(null)}>✕</button>
            </div>
            <div className="modal-body" style={{textAlign:'center',padding:'24px 28px 28px'}}>
              {photoTarget.photoPath && (
                <img src={`${BASE_URL}${photoTarget.photoPath}`} alt="current"
                  style={{width:90,height:90,borderRadius:'50%',objectFit:'cover',border:'3px solid var(--primary)',boxShadow:'var(--glow)',marginBottom:16,display:'block',margin:'0 auto 16px'}}/>
              )}
              <p style={{fontWeight:700,color:'var(--text)',marginBottom:4,fontSize:'.9rem'}}>{photoTarget.name||photoTarget.username}</p>
              <p style={{color:'var(--text-muted)',fontSize:'.76rem',marginBottom:20}}>
                📁 Saves to: <code style={{fontFamily:'monospace',background:'var(--bg3)',padding:'1px 5px',borderRadius:4}}>{user?.username}_{year}/</code>
              </p>
              {photoUploading ? (
                <div className="loading" style={{padding:12}}><div className="spinner"/><p style={{marginTop:10,fontSize:'.84rem'}}>Uploading…</p></div>
              ) : (
                <div style={{display:'flex',gap:12,justifyContent:'center',flexWrap:'wrap'}}>
                  <button className="btn btn-primary" style={{minWidth:150}} onClick={()=>setShowCamera(true)}>📷 Open Camera</button>
                  <button className="btn btn-outline" style={{minWidth:150}} onClick={()=>filePhotoRef.current.click()}>🗂️ Choose from Device</button>
                  <input ref={filePhotoRef} type="file" accept="image/*" style={{display:'none'}}
                    onChange={e=>{if(e.target.files[0]) doUploadPhoto(e.target.files[0]);}}/>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ CAMERA POPUP ═══════════════════════════════════════════════════ */}
      {showCamera && photoTarget && (
        <CameraModal
          onCapture={file=>{setShowCamera(false);doUploadPhoto(file);}}
          onClose={()=>setShowCamera(false)}
        />
      )}

      {/* ══ EXPORT MODAL ═══════════════════════════════════════════════════ */}
      {showExport && (
        <div className="modal-overlay" onClick={()=>setShowExport(false)}>
          <div className="modal" style={{maxWidth:640}} onClick={e=>e.stopPropagation()}>
            <div className="modal-header">
              <h2>⬇️ Export to Excel — Choose Fields</h2>
              <button className="modal-close" onClick={()=>setShowExport(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div style={{display:'flex',gap:8,marginBottom:14,alignItems:'center'}}>
                <button className="btn btn-outline btn-sm" onClick={()=>setExportFields(ALL_FIELDS.map(f=>f.key))}>Select All</button>
                <button className="btn btn-outline btn-sm" onClick={()=>setExportFields([])}>Clear All</button>
                <span style={{color:'var(--text-muted)',fontSize:'.78rem',marginLeft:4}}>{exportFields.length}/{ALL_FIELDS.length} fields</span>
              </div>
              {Object.entries(FIELDS_BY_SECTION).map(([sec,fields])=>(
                <div key={sec} style={{marginBottom:14}}>
                  <div style={{fontSize:'.7rem',fontWeight:800,textTransform:'uppercase',letterSpacing:'.07em',color:'var(--primary)',marginBottom:8}}>
                    {SECTION_ICONS[sec]} {sec}
                  </div>
                  <div className="checkbox-grid">
                    {fields.map(f=>(
                      <div key={f.key} className="checkbox-item" onClick={()=>toggleEField(f.key)}>
                        <input type="checkbox" readOnly checked={exportFields.includes(f.key)}/>
                        <label>{f.label}</label>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={()=>setShowExport(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleExport} disabled={exportingExcel||!exportFields.length}>
                {exportingExcel?'⏳ Exporting…':`⬇️ Download (${exportFields.length} cols)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
