import React from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import ResumePage from './pages/ResumePage';
import JobsPage from './pages/JobsPage';
import ApplicationsPage from './pages/ApplicationsPage';
import AgentPage from './pages/AgentPage';

const navItems = [
  { path: '/', label: 'Dashboard', icon: '📊' },
  { path: '/resume', label: 'Resume', icon: '📄' },
  { path: '/jobs', label: 'Jobs', icon: '💼' },
  { path: '/applications', label: 'Applications', icon: '📋' },
  { path: '/agent', label: 'Agent', icon: '🤖' }
];

function Sidebar() {
  const navigate = useNavigate();
  const loc = useLocation();

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <h1>AI Job Agent</h1>
        <span>Powered by Groq</span>
      </div>
      <nav className="sidebar-nav">
        {navItems.map(item => (
          <button
            key={item.path}
            className={`nav-item ${loc.pathname === item.path ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
      <div style={{ padding: '0 24px' }}>
        <div style={{ padding: '12px 0', borderTop: '1px solid var(--border)' }}>
          <div className="text-xs font-mono text-muted">v1.0.0 | Groq</div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="layout">
        <Sidebar />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/resume" element={<ResumePage />} />
            <Route path="/jobs" element={<JobsPage />} />
            <Route path="/applications" element={<ApplicationsPage />} />
            <Route path="/agent" element={<AgentPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
