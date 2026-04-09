import React, { useState, useEffect } from 'react';
import { getApplicationStats, getJobStats, getAgentStatus } from '../services/api';

export default function Dashboard() {
  const [appStats, setAppStats] = useState(null);
  const [jobStats, setJobStats] = useState(null);
  const [agentStatus, setAgentStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [a, j, ag] = await Promise.all([getApplicationStats(), getJobStats(), getAgentStatus()]);
      setAppStats(a.data.data);
      setJobStats(j.data.data);
      setAgentStatus(ag.data.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); const iv = setInterval(load, 15000); return () => clearInterval(iv); }, []);

  if (loading) return <div style={{textAlign:'center',padding:'80px 0'}}><div className="spinner" style={{width:40,height:40,margin:'0 auto 16px'}} /><p className="text-muted">Loading dashboard...</p></div>;

  const byStatus = {};
  (jobStats?.byStatus || []).forEach(s => { byStatus[s._id] = s.count; });

  return (
    <div>
      <div className="page-header">
        <h2>Dashboard</h2>
        <p>Real-time overview of your AI job agent activity</p>
      </div>

      <div className="agent-panel mb-24">
        <div className="flex items-center justify-between flex-wrap gap-16">
          <div>
            <div className="flex items-center gap-8 mb-4">
              <span className={`agent-status-dot ${agentStatus?.running ? 'running' : 'idle'}`} />
              <span className="font-bold text-lg">Agent {agentStatus?.running ? 'Running' : 'Idle'}</span>
            </div>
            <p className="text-muted text-sm">{agentStatus?.running ? 'Actively searching and applying to jobs...' : 'Idle. Start it from the Agent page.'}</p>
          </div>
          {agentStatus?.lastCycle && (
            <div style={{textAlign:'right'}}>
              <div className="text-xs font-mono text-muted mb-4">LAST CYCLE</div>
              <div className="flex gap-16">
                {[['jobsApplied','Applied'],['jobsMatched','Matched'],['duration','Secs']].map(([k,l]) => (
                  <div key={k}><div className="stat-value" style={{fontSize:20}}>{agentStatus.lastCycle[k]||0}{k==='duration'?'s':''}</div><div className="text-xs text-muted">{l}</div></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="stats-grid">
        {[
          {c:'accent',l:'Total Applied',v:appStats?.applied||0,s:`${appStats?.successRate||0}% success rate`},
          {c:'success',l:'Jobs Matched',v:byStatus['queued']||0,s:'Above threshold'},
          {c:'warning',l:'Pending',v:appStats?.pending||0,s:'In queue'},
          {c:'danger',l:'Failed',v:appStats?.failed||0,s:'Need attention'},
          {c:'info',l:'Jobs Scraped',v:jobStats?.total||0,s:'Total in DB'},
          {c:'accent',l:'Avg Match Score',v:appStats?.avgMatchScore||0,s:'Out of 100'},
        ].map(s=>(
          <div key={s.l} className={`stat-card ${s.c}`}>
            <div className="stat-label">{s.l}</div>
            <div className="stat-value">{s.v}</div>
            <div className="stat-sub">{s.s}</div>
          </div>
        ))}
      </div>

      <div className="two-col">
        <div className="card">
          <div className="section-title">Jobs by Source</div>
          {(jobStats?.bySource||[]).length===0 ? <div className="text-muted text-sm">No jobs scraped yet</div> : (
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              {(jobStats?.bySource||[]).map(s=>(
                <div key={s._id} className="flex items-center justify-between">
                  <div className="flex items-center gap-8">
                    <span style={{fontSize:18}}>{s._id==='indeed'?'🔵':s._id==='linkedin'?'🔷':'⚪'}</span>
                    <span className="font-bold" style={{textTransform:'capitalize'}}>{s._id||'other'}</span>
                  </div>
                  <div className="flex items-center gap-12">
                    <div style={{width:80,height:6,background:'var(--border)',borderRadius:99,overflow:'hidden'}}>
                      <div style={{width:`${Math.min(100,(s.count/(jobStats?.total||1))*100)}%`,height:'100%',background:'var(--accent)',borderRadius:99}} />
                    </div>
                    <span className="mono text-sm font-bold">{s.count}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="section-title">Recent Applications</div>
          {(appStats?.recentApplications||[]).length===0 ? <div className="text-muted text-sm">No applications yet</div> : (
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              {appStats.recentApplications.map(app=>(
                <div key={app._id} className="flex items-center gap-12">
                  <span className="text-success" style={{fontSize:16}}>✓</span>
                  <div className="flex-1" style={{minWidth:0}}>
                    <div className="font-bold text-sm truncate">{app.jobId?.title||'Unknown'}</div>
                    <div className="text-xs text-muted">{app.jobId?.company||''}</div>
                  </div>
                  <div className="text-xs mono text-muted">{app.appliedAt?new Date(app.appliedAt).toLocaleDateString():'—'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
