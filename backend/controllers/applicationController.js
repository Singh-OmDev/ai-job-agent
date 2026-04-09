const { getAllApplications, getApplicationStats, createApplication } = require('../services/applicationService');
const { generateCoverLetter } = require('../services/aiService');
const { getActiveResume, getResumeById } = require('../services/resumeService');
const { autoApplyToJob } = require('../services/applyService');
const Job = require('../models/Job');
const Application = require('../models/Application');
const logger = require('../utils/logger');

const getApplications = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const applications = await getAllApplications(filter);
    res.json({ success: true, data: applications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getStats = async (req, res) => {
  try {
    const stats = await getApplicationStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const applyToJob = async (req, res) => {
  try {
    const { jobId, resumeId } = req.body;

    if (!jobId) return res.status(400).json({ success: false, message: 'jobId is required' });

    const job = await Job.findById(jobId);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

    let resume;
    if (resumeId) {
      resume = await getResumeById(resumeId);
    } else {
      resume = await getActiveResume();
    }

    if (!resume) return res.status(400).json({ success: false, message: 'No resume found' });

    // Generate cover letter
    const coverLetter = await generateCoverLetter(resume.parsed, job);

    // Create application record
    const application = await createApplication(
      resume._id, job._id, job.matchScore, job.matchReason, coverLetter
    );

    res.json({
      success: true,
      message: 'Application queued. Auto-apply will run shortly.',
      data: { applicationId: application._id }
    });

    // Run apply in background
    autoApplyToJob(application, job, resume.parsed, coverLetter, resume.filePath)
      .then(result => logger.info(`Manual apply result: ${JSON.stringify(result)}`))
      .catch(err => logger.error(`Manual apply error: ${err.message}`));

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getApplicationById = async (req, res) => {
  try {
    const application = await Application.findById(req.params.id)
      .populate('jobId')
      .populate('resumeId', 'parsed originalFilename');

    if (!application) return res.status(404).json({ success: false, message: 'Application not found' });
    res.json({ success: true, data: application });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getApplications, getStats, applyToJob, getApplicationById };
