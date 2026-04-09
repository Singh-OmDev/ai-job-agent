import React, { useState, useEffect } from 'react';
import { startAgent, getAgentStatus } from '../services/api';

export default function AgentPage() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);
  const [form, setForm] = useState({
    keywords: 'software engineer',
    location: 'United States',
    maxJobs: 20,
    autoApply: true
  });

  const loadStatus = async () => {
    try { const r = await getAgentStatus(); setStatus(r.data.data); } catch {}
  };

  useEffect(() => {
    loadStatus();
    const iv = setInterval(loadStatus, 5000);
    return () => clearInterval(iv);
  }, []);

  const showAlert = (type, msg) => { setAlert({ type, msg }); setTimeout(() => setAlert(null), 6000); };

  const handleStart = async () => {
    setLoading(true);
    try {
      await startAgent(form);
      showAlert('success', 'Agent started! It will scrape, evaluate, and apply to jobs automatically.');
      setTimeout(loadStatus, 1000);
    } catch (err) { showAlert('error', err.message); }
    finally { setLoading(false); }
  };

  const lastCycle = status?.lastCycle;

  return (
    <div>
      <div className="page-header"><h2>Job Agent</h2><p>Configure and launch the AI-powered automated job application agent</p></div>

      {alert && <div className={`alert alert-${alert.type==='success'?'success':'error'} mb-24`}><span>{alert.type==='success'?'🤖':'❌'}</span>{alert.msg}</div>}

      {/* Status */}
      <div className="agent-panel mb-24">
        <div className="flex items-center gap-12 mb-16">
          <span className={`agent-status-dot ${status?.running?'running':'idle'}`} />
          <span className="font-bold text-xl">Agent is {status?.running ? 'Running' : 'Idle'}</span>
        </div>

        {status?.running && (
          <div className="alert alert-info">
            <span>🔄</span>
            Agent is actively working. It will scrape jobs → evaluate with AI → generate cover letters → auto-apply. This may take several minutes.
          </div>
        )}

        {lastCycle && !status?.running && (
          <div>
            <div className="section-title" style={{marginTop:16}}>Last Cycle Results</div>
            <div className="stats-grid" style={{marginBottom:0}}>
              {[
                ['jobsFetched','Jobs Fetched','info'],
                ['jobsEvaluated','Evaluated','accent'],
                ['jobsMatched','Matched','success'],
                ['jobsApplied','Applied','success'],
                ['jobsFailed','Failed','danger'],
                ['jobsSkipped','Skipped','warning'],
              ].map(([k,l,c])=>(
                <div key={k} className={`stat-card ${c}`} style={{padding:16}}>
                  <div className="stat-label">{l}</div>
                  <div className="stat-value" style={{fontSize:24}}>{lastCycle[k]||0}</div>
                </div>
              ))}
            </div>
            {lastCycle.duration && (
              <div className="text-sm text-muted mt-12 mono">⏱ Completed in {lastCycle.duration}s · {new Date(lastCycle.startTime).toLocaleString()}</div>
            )}
            {lastCycle.errors?.length>0 && (
              <div className="mt-12">
                <div className="section-title">Errors</div>
                {lastCycle.errors.map((e,i)=>(
                  <div key={i} className="text-xs text-danger mono" style={{padding:'4px 0'}}>{e.job||'System'}: {e.error}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Config */}
      <div className="card">
        <div className="section-title">Configure & Launch</div>
        <div className="two-col">
          <div>
            <div className="form-group">
              <label className="form-label">Job Keywords *</label>
              <input className="input" value={form.keywords} onChange={e=>setForm({...form,keywords:e.target.value})} placeholder="e.g. React developer, Python engineer" />
            </div>
            <div className="form-group">
              <label className="form-label">Location</label>
              <input className="input" value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="e.g. United States, Remote, New York" />
            </div>
            <div className="form-group">
              <label className="form-label">Max Jobs to Process</label>
              <input className="input" type="number" min={5} max={100} value={form.maxJobs} onChange={e=>setForm({...form,maxJobs:parseInt(e.target.value)})} />
            </div>
            <div className="form-group">
              <label className="form-label">Auto Apply</label>
              <div className="flex items-center gap-12" style={{marginTop:4}}>
                <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}>
                  <input type="checkbox" checked={form.autoApply} onChange={e=>setForm({...form,autoApply:e.target.checked})} style={{width:16,height:16,accentColor:'var(--accent)'}} />
                  <span className="text-sm">Automatically submit applications (uses Playwright)</span>
                </label>
              </div>
            </div>
          </div>

          <div>
            <div className="card" style={{background:'var(--surface2)',border:'1px solid var(--border)'}}>
              <div className="section-title">Agent Pipeline</div>
              {[
                ['🔍','Scrape','Fetches jobs from Indeed & LinkedIn using Playwright'],
                ['🧠','Evaluate','Claude AI scores each job against your resume (0-100)'],
                ['✂️','Filter','Only jobs scoring ≥70 proceed to application'],
                ['✉️','Cover Letter','Personalized cover letter generated per job'],
                ['🤖','Auto Apply','Playwright fills and submits application forms'],
                ['📊','Track','All results saved with status and screenshots'],
              ].map(([icon,step,desc])=>(
                <div key={step} className="flex gap-12 mb-12" style={{alignItems:'flex-start'}}>
                  <span style={{fontSize:18,flexShrink:0}}>{icon}</span>
                  <div>
                    <div className="font-bold text-sm">{step}</div>
                    <div className="text-xs text-muted">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-12 mt-8">
          <button
            className="btn btn-primary btn-lg"
            onClick={handleStart}
            disabled={loading || status?.running}
          >
            {status?.running
              ? <><span className="spinner" style={{width:18,height:18}} />Agent Running...</>
              : loading
                ? <><span className="spinner" style={{width:18,height:18}} />Starting...</>
                : '🚀 Launch Agent'}
          </button>
          <button className="btn btn-ghost btn-lg" onClick={loadStatus}>↻ Refresh Status</button>
        </div>

        {!form.autoApply && (
          <div className="alert alert-info mt-16">
            <span>ℹ️</span>
            Auto-apply is disabled. The agent will scrape and evaluate jobs but won't submit applications. You can apply manually from the Jobs page.
          </div>
        )}
      </div>
    </div>
  );
}
