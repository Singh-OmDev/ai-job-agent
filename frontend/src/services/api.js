import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3446/api';

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

API.interceptors.response.use(
  res => res,
  err => {
    const message = err.response?.data?.message || err.message || 'Network error';
    return Promise.reject(new Error(message));
  }
);

export const uploadResume = (file, onProgress) => {
  const formData = new FormData();
  formData.append('resume', file);
  return API.post('/resumes/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: e => {
      if (onProgress) onProgress(Math.round((e.loaded * 100) / e.total));
    },
  });
};

export const getResumes = () => API.get('/resumes');
export const getResume = (id) => API.get(`/resumes/${id}`);
export const activateResume = (id) => API.patch(`/resumes/${id}/activate`);

export const getJobs = (params = {}) => API.get('/jobs', { params });
export const getJobById = (id) => API.get(`/jobs/${id}`);
export const getJobStats = () => API.get('/jobs/stats');
export const scrapeJobs = (data) => API.post('/jobs/scrape', data);
export const evaluateJobs = () => API.post('/jobs/evaluate');

export const getApplications = (params = {}) => API.get('/applications', { params });
export const getApplicationStats = () => API.get('/applications/stats');
export const getApplicationById = (id) => API.get(`/applications/${id}`);
export const applyToJob = (data) => API.post('/applications/apply', data);

export const startAgent = (data) => API.post('/agent/start', data);
export const getAgentStatus = () => API.get('/agent/status');
