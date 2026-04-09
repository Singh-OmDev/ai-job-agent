const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { uploadResume, getResumes, getResume, activateResume } = require('../controllers/resumeController');
const { getJobs, scrapeJobs, evaluateJobs, getJobById, getJobStats } = require('../controllers/jobController');
const { getApplications, getStats, applyToJob, getApplicationById } = require('../controllers/applicationController');
const { startAgent, getAgentStatus } = require('../controllers/agentController');

const router = express.Router();

// Multer config for resume uploads
const uploadsDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `resume-${unique}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files allowed'));
    }
  }
});

// Resume routes
router.post('/resumes/upload', upload.single('resume'), uploadResume);
router.get('/resumes', getResumes);
router.get('/resumes/:id', getResume);
router.patch('/resumes/:id/activate', activateResume);

// Job routes
router.get('/jobs', getJobs);
router.get('/jobs/stats', getJobStats);
router.get('/jobs/:id', getJobById);
router.post('/jobs/scrape', scrapeJobs);
router.post('/jobs/evaluate', evaluateJobs);

// Application routes
router.get('/applications', getApplications);
router.get('/applications/stats', getStats);
router.get('/applications/:id', getApplicationById);
router.post('/applications/apply', applyToJob);

// Agent routes
router.post('/agent/start', startAgent);
router.get('/agent/status', getAgentStatus);

module.exports = router;
