import React, { useState, useEffect } from 'react';
import { getJobs, scrapeJobs, evaluateJobs, applyToJob } from '../services/api';

const ScoreRing = ({ score }) => {
  const cls = score >= 70 ? 'score-high' : score >= 50 ? 'score-mid' : 'score-low';
  return <div className={`score-ring ${cls}`}>{score}</div>;
};

export default function JobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scraping, setScraping] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [alert, setAlert] = useState(null);
  const [filter, setFilter] = useState('all');
  const [keywords, setKeywords] = useState('software engineer');
  const [location, setLocation] = useState('United States');
  const [expanded, setExpanded] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const params = filter !== 'all' ? { status: filter } : {};
      const r = await getJobs({ ...params, limit: 50 });
      setJobs(r.data.data || []);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [filter]);

  const showAlert = (type, msg) => { setAlert({ type, msg }); setTimeout(() => setAlert(null), 5000); };

  const handleScrape = async () => {
    setScraping(true);
    try { await scrapeJobs({ keywords, location, maxJobs: 15 }); showAlert('success', 'Job scraping started in background. Refresh in 1-2 min.'); }
    catch (err) { showAlert('error', err.message); }
    finally { setScraping(false); }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    try { const r = await evaluateJobs(); showAlert('success', `Evaluated ${r.data.data?.length || 0} jobs.`); load(); }
    catch (err) { showAlert('error', err.message); }
    finally { setEvaluating(false); }
  };

  const handleApply = async (jobId) => {
    try { await applyToJob({ jobId }); showAlert('success', 'Application queued! Check Applications tab.'); }
    catch (err) { showAlert('error', err.message); }
  };

  const statusFilters = ['all','pending','queued','applied','failed','skipped'];

  return (
    <div>
      <div className="page-header"><h2>Jobs</h2><p>Browse scraped jobs, evaluate matches, and apply</p></div>

      {alert && <div className={`alert alert-${alert.type==='success'?'success':'error'} mb-24`}><span>{alert.type==='success'?'✅':'❌'}</span>{alert.msg}</div>}

      {/* Scrape Controls */}
      <div className="card mb-24">
        <div className="section-title">Scrape New Jobs</div>
        <div className="flex flex-wrap gap-12 items-center">
          <div className="form-group" style={{margin:0,flex:1,minWidth:180}}>
            <input className="input" placeholder="Keywords (e.g. React developer)" value={keywords} onChange={e=>setKeywords(e.target.value)} />
          </div>
          <div className="form-group" style={{margin:0,flex:1,minWidth:180}}>
            <input className="input" placeholder="Location" value={location} onChange={e=>setLocation(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={handleScrape} disabled={scraping}>
            {scraping ? <><span className="spinner" style={{width:16,height:16}} />Scraping...</> : '🔍 Scrape Jobs'}
          </button>
          <button className="btn btn-ghost" onClick={handleEvaluate} disabled={evaluating}>
            {evaluating ? <><span className="spinner" style={{width:16,height:16}} />Evaluating...</> : '🧠 Evaluate All'}
          </button>
          <button className="btn btn-ghost" onClick={load}>↻ Refresh</button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="tab-bar">
        {statusFilters.map(f => (
          <button key={f} className={`tab ${filter===f?'active':''}`} onClick={()=>setFilter(f)}>
            {f.charAt(0).toUpperCase()+f.slice(1)}
          </button>
        ))}
      </div>

      {/* Jobs List */}
      {loading ? (
        <div style={{textAlign:'center',padding:'40px 0'}}><div className="spinner" style={{width:32,height:32,margin:'0 auto'}} /></div>
      ) : jobs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <h3>No Jobs Found</h3>
          <p>Use "Scrape Jobs" above to fetch jobs from Indeed and LinkedIn</p>
        </div>
      ) : (
        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          {jobs.map(job=>(
            <div key={job._id} className="job-card">
              <ScoreRing score={job.matchScore||0} />
              <div className="job-info">
                <div className="job-title">{job.title}</div>
                <div className="job-company">{job.company}</div>
                <div className="job-meta">
                  {job.location && <span className="job-meta-item">📍 {job.location}</span>}
                  {job.source && <span className="job-meta-item">🌐 {job.source}</span>}
                  {job.salary && <span className="job-meta-item">💰 {job.salary}</span>}
                  <span className="job-meta-item">🕒 {new Date(job.scrapedAt).toLocaleDateString()}</span>
                </div>
                {job.matchReason && <div className="job-desc">{job.matchReason}</div>}
                {expanded===job._id && job.description && (
                  <div style={{marginTop:12,padding:12,background:'var(--surface2)',borderRadius:'var(--radius-sm)',fontSize:13,color:'var(--text-muted)',lineHeight:1.6,maxHeight:200,overflowY:'auto'}}>
                    {job.description.substring(0,1200)}
                    {job.description.length>1200&&'...'}
                  </div>
                )}
              </div>
              <div className="job-actions">
                <span className={`badge badge-${job.status}`}>{job.status}</span>
                {job.status==='queued'&&(
                  <button className="btn btn-success btn-sm" onClick={()=>handleApply(job._id)}>⚡ Apply</button>
                )}
                <button className="btn btn-ghost btn-sm" onClick={()=>setExpanded(expanded===job._id?null:job._id)}>
                  {expanded===job._id?'Less':'More'}
                </button>
                <a href={job.applyUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">↗</a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
