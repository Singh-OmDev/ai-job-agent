import React, { useState, useEffect } from 'react';
import { getApplications } from '../services/api';

export default function ApplicationsPage() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const params = filter !== 'all' ? { status: filter } : {};
      const r = await getApplications(params);
      setApps(r.data.data || []);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [filter]);

  const statusFilters = ['all','applied','pending','in_progress','failed','captcha_blocked','skipped'];

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div><h2>Applications</h2><p>Track every job application submitted by the agent</p></div>
          <button className="btn btn-ghost" onClick={load}>↻ Refresh</button>
        </div>
      </div>

      <div className="tab-bar">
        {statusFilters.map(f => (
          <button key={f} className={`tab ${filter===f?'active':''}`} onClick={()=>setFilter(f)}>
            {f.replace('_',' ').charAt(0).toUpperCase()+f.replace('_',' ').slice(1)}
            {f==='all'&&` (${apps.length})`}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{textAlign:'center',padding:'40px 0'}}><div className="spinner" style={{width:32,height:32,margin:'0 auto'}} /></div>
      ) : apps.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📋</div>
          <h3>No Applications Yet</h3>
          <p>Start the agent or manually apply to jobs from the Jobs page</p>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Job</th><th>Company</th><th>Score</th><th>Status</th><th>Applied</th><th>Details</th></tr>
              </thead>
              <tbody>
                {apps.map(app=>(
                  <React.Fragment key={app._id}>
                    <tr>
                      <td>
                        <div className="font-bold" style={{maxWidth:220}}>{app.jobId?.title||'—'}</div>
                        {app.jobId?.source && <div className="text-xs text-muted mono">{app.jobId.source}</div>}
                      </td>
                      <td className="text-accent font-bold">{app.jobId?.company||'—'}</td>
                      <td>
                        <div className={`score-ring ${(app.matchScore||0)>=70?'score-high':(app.matchScore||0)>=50?'score-mid':'score-low'}`} style={{width:40,height:40,fontSize:12}}>
                          {app.matchScore||0}
                        </div>
                      </td>
                      <td><span className={`badge badge-${app.status}`}>{app.status.replace('_',' ')}</span></td>
                      <td className="text-sm mono text-muted">
                        {app.appliedAt ? new Date(app.appliedAt).toLocaleString() : '—'}
                      </td>
                      <td>
                        <button className="btn btn-ghost btn-sm" onClick={()=>setExpanded(expanded===app._id?null:app._id)}>
                          {expanded===app._id?'▲ Hide':'▼ Show'}
                        </button>
                      </td>
                    </tr>
                    {expanded===app._id && (
                      <tr>
                        <td colSpan={6} style={{background:'var(--surface2)',padding:'16px 20px'}}>
                          <div className="two-col" style={{gap:24}}>
                            <div>
                              <div className="section-title">Match Reason</div>
                              <p className="text-sm text-muted">{app.matchReason||'No analysis available'}</p>
                              {app.errorMessage && (
                                <div className="alert alert-error mt-16">
                                  <span>⚠️</span> {app.errorMessage}
                                </div>
                              )}
                              {app.notes && <p className="text-xs text-muted mt-8">📝 {app.notes}</p>}
                              {app.retryCount>0 && <p className="text-xs text-warning mt-4">⟳ {app.retryCount} retries</p>}
                            </div>
                            <div>
                              <div className="section-title">Cover Letter Preview</div>
                              <div style={{fontSize:12,color:'var(--text-muted)',lineHeight:1.6,maxHeight:120,overflowY:'auto',padding:12,background:'var(--surface)',borderRadius:'var(--radius-sm)',border:'1px solid var(--border)'}}>
                                {app.coverLetter
                                  ? app.coverLetter.substring(0,400)+(app.coverLetter.length>400?'...':'')
                                  : 'No cover letter generated'}
                              </div>
                            </div>
                          </div>
                          {app.jobId?.applyUrl && (
                            <div className="mt-16">
                              <a href={app.jobId.applyUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">↗ View Job Posting</a>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
