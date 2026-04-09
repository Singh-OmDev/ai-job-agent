const Job = require('../models/Job');
const { fetchAndSaveJobs } = require('../services/scraperService');
const { evaluateJobMatch } = require('../services/aiService');
const { getActiveResume } = require('../services/resumeService');
const logger = require('../utils/logger');

const getJobs = async (req, res) => {
  try {
    const { status, source, minScore, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (source) filter.source = source;
    if (minScore) filter.matchScore = { $gte: parseInt(minScore) };

    const jobs = await Job.find(filter)
      .sort({ matchScore: -1, scrapedAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Job.countDocuments(filter);

    res.json({
      success: true,
      data: jobs,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const scrapeJobs = async (req, res) => {
  try {
    const { keywords, location, maxJobs } = req.body;

    if (!keywords) {
      return res.status(400).json({ success: false, message: 'keywords is required' });
    }

    // Run scraping in background
    res.json({ success: true, message: 'Job scraping started in background' });

    // Fire and forget
    fetchAndSaveJobs(
      keywords,
      location || process.env.DEFAULT_LOCATION || 'United States',
      maxJobs || 15
    ).then(result => {
      logger.info(`Background scrape complete: ${JSON.stringify(result)}`);
    }).catch(err => {
      logger.error(`Background scrape error: ${err.message}`);
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const evaluateJobs = async (req, res) => {
  try {
    const resume = await getActiveResume();
    if (!resume) return res.status(400).json({ success: false, message: 'No active resume found' });

    const unevaluatedJobs = await Job.find({ evaluated: false }).limit(10);
    const results = [];

    for (const job of unevaluatedJobs) {
      const evaluation = await evaluateJobMatch(resume.parsed, job.description, job.title);
      await Job.findByIdAndUpdate(job._id, {
        matchScore: evaluation.score,
        matchReason: evaluation.reason,
        evaluated: true,
        status: evaluation.score >= 70 ? 'queued' : 'skipped'
      });
      results.push({ jobId: job._id, title: job.title, ...evaluation });
    }

    res.json({ success: true, data: results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getJobById = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    res.json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getJobStats = async (req, res) => {
  try {
    const stats = await Job.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const bySource = await Job.aggregate([
      { $group: { _id: '$source', count: { $sum: 1 } } }
    ]);

    const avgScore = await Job.aggregate([
      { $match: { evaluated: true } },
      { $group: { _id: null, avg: { $avg: '$matchScore' } } }
    ]);

    res.json({
      success: true,
      data: {
        byStatus: stats,
        bySource,
        avgMatchScore: avgScore[0]?.avg ? Math.round(avgScore[0].avg) : 0,
        total: await Job.countDocuments()
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getJobs, scrapeJobs, evaluateJobs, getJobById, getJobStats };
