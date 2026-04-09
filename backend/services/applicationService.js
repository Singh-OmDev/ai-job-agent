const Application = require('../models/Application');
const Job = require('../models/Job');
const Resume = require('../models/Resume');
const logger = require('../utils/logger');

/**
 * Create a new application record
 */
async function createApplication(resumeId, jobId, matchScore, matchReason, coverLetter) {
  const existing = await Application.findOne({ resumeId, jobId });
  if (existing) return existing;

  const application = new Application({
    resumeId,
    jobId,
    matchScore,
    matchReason,
    coverLetter,
    status: 'pending'
  });

  await application.save();
  return application;
}

/**
 * Get all applications with populated job and resume data
 */
async function getAllApplications(filter = {}) {
  return Application.find(filter)
    .populate('jobId')
    .populate('resumeId', 'parsed.name originalFilename')
    .sort({ createdAt: -1 });
}

/**
 * Get application stats
 */
async function getApplicationStats() {
  const [total, applied, failed, captchaBlocked, pending, inProgress] = await Promise.all([
    Application.countDocuments(),
    Application.countDocuments({ status: 'applied' }),
    Application.countDocuments({ status: 'failed' }),
    Application.countDocuments({ status: 'captcha_blocked' }),
    Application.countDocuments({ status: 'pending' }),
    Application.countDocuments({ status: 'in_progress' })
  ]);

  const avgScore = await Application.aggregate([
    { $group: { _id: null, avg: { $avg: '$matchScore' } } }
  ]);

  const recentApplications = await Application.find({ status: 'applied' })
    .populate('jobId', 'title company')
    .sort({ appliedAt: -1 })
    .limit(5);

  return {
    total,
    applied,
    failed,
    captchaBlocked,
    pending,
    inProgress,
    successRate: total > 0 ? Math.round((applied / total) * 100) : 0,
    avgMatchScore: avgScore[0]?.avg ? Math.round(avgScore[0].avg) : 0,
    recentApplications
  };
}

/**
 * Update application status
 */
async function updateApplicationStatus(applicationId, status, extras = {}) {
  return Application.findByIdAndUpdate(
    applicationId,
    { status, ...extras, updatedAt: new Date() },
    { new: true }
  );
}

/**
 * Get pending applications
 */
async function getPendingApplications() {
  return Application.find({ status: 'pending' })
    .populate('jobId')
    .populate('resumeId');
}

module.exports = {
  createApplication,
  getAllApplications,
  getApplicationStats,
  updateApplicationStatus,
  getPendingApplications
};
