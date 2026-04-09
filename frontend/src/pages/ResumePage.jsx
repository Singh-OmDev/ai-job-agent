import React, { useState, useEffect, useRef } from 'react';
import { uploadResume, getResumes, activateResume } from '../services/api';

export default function ResumePage() {
  const [resumes, setResumes] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [alert, setAlert] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState(null);
  const fileRef = useRef();

  const loadResumes = async () => {
    try { const r = await getResumes(); setResumes(r.data.data || []); } catch {}
  };

  useEffect(() => { loadResumes(); }, []);

  const showAlert = (type, msg) => { setAlert({ type, msg }); setTimeout(() => setAlert(null), 5000); };

  const handleFile = async (file) => {
    if (!file || file.type !== 'application/pdf') { showAlert('error', 'Please upload a PDF file.'); return; }
    setUploading(true); setProgress(0);
    try {
      const res = await uploadResume(file, p => setProgress(p));
      showAlert('success', `Resume parsed! Found ${res.data.data.parsed.skills?.length || 0} skills.`);
      loadResumes();
      setSelected(res.data.data);
    } catch (err) { showAlert('error', err.message); }
    finally { setUploading(false); setProgress(0); }
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const handleActivate = async (id) => {
    try { await activateResume(id); showAlert('success', 'Resume activated!'); loadResumes(); } catch (err) { showAlert('error', err.message); }
  };

  return (
    <div>
      <div className="page-header"><h2>Resume</h2><p>Upload your resume — Claude AI will extract structured data automatically</p></div>

      {alert && <div className={`alert alert-${alert.type} mb-24`}><span>{alert.type==='success'?'✅':'❌'}</span>{alert.msg}</div>}

      <div className="two-col" style={{alignItems:'start'}}>
        {/* Upload */}
        <div className="card">
          <div className="section-title">Upload Resume</div>
          <div
            className={`upload-zone ${dragging ? 'drag-over' : ''}`}
            onClick={() => !uploading && fileRef.current.click()}
            onDragOver={e=>{e.preventDefault();setDragging(true)}}
            onDragLeave={()=>setDragging(false)}
            onDrop={handleDrop}
          >
            <input ref={fileRef} type="file" accept=".pdf" style={{display:'none'}} onChange={e=>handleFile(e.target.files[0])} />
            {uploading ? (
              <>
                <div className="upload-icon">⏳</div>
                <div className="upload-title">Processing...</div>
                <div className="progress-bar mt-16" style={{width:'80%',margin:'16px auto 0'}}>
                  <div className="progress-fill" style={{width:`${progress}%`}} />
                </div>
                <div className="text-sm text-muted mt-8">{progress}% — Claude AI is parsing your resume</div>
              </>
            ) : (
              <>
                <div className="upload-icon">📄</div>
                <div className="upload-title">Drop your PDF here</div>
                <div className="upload-sub">or click to browse · Max 10MB</div>
              </>
            )}
          </div>
        </div>

        {/* Parsed Preview */}
        {selected && (
          <div className="card">
            <div className="section-title">Parsed Data</div>
            <div className="mb-16">
              <div className="stat-label">Name</div>
              <div className="font-bold text-lg">{selected.parsed?.name || '—'}</div>
            </div>
            <div className="mb-16">
              <div className="stat-label">Contact</div>
              <div className="text-sm">{selected.parsed?.email} · {selected.parsed?.phone}</div>
            </div>
            <div className="mb-16">
              <div className="stat-label">Skills ({selected.parsed?.skills?.length || 0})</div>
              <div className="skills-list mt-8">
                {(selected.parsed?.skills || []).slice(0, 12).map((s,i) => <span key={i} className="skill-chip">{s}</span>)}
                {(selected.parsed?.skills?.length || 0) > 12 && <span className="text-xs text-muted">+{selected.parsed.skills.length - 12} more</span>}
              </div>
            </div>
            <div className="mb-16">
              <div className="stat-label">Experience ({selected.parsed?.experience?.length || 0})</div>
              {(selected.parsed?.experience || []).slice(0,3).map((e,i)=>(
                <div key={i} style={{marginTop:8,paddingLeft:12,borderLeft:'2px solid var(--border)'}}>
                  <div className="font-bold text-sm">{e.title}</div>
                  <div className="text-xs text-muted">{e.company} · {e.startDate} – {e.endDate}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Resumes List */}
      {resumes.length > 0 && (
        <div className="card mt-24">
          <div className="section-title">All Resumes</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>File</th><th>Name</th><th>Skills</th><th>Experience</th><th>Uploaded</th><th>Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {resumes.map(r=>(
                  <tr key={r._id}>
                    <td><span className="mono text-sm">📄 {r.originalFilename}</span></td>
                    <td className="font-bold">{r.parsed?.name||'—'}</td>
                    <td><span className="badge badge-applied">{r.parsed?.skills?.length||0} skills</span></td>
                    <td>{r.parsed?.experience?.length||0} jobs</td>
                    <td className="text-sm text-muted mono">{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td>
                      {r.active
                        ? <span className="badge badge-applied">● Active</span>
                        : <span className="badge badge-skipped">Inactive</span>
                      }
                    </td>
                    <td>
                      <div className="flex gap-8">
                        {!r.active && <button className="btn btn-ghost btn-sm" onClick={()=>handleActivate(r._id)}>Set Active</button>}
                        <button className="btn btn-ghost btn-sm" onClick={()=>setSelected(r)}>Preview</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
