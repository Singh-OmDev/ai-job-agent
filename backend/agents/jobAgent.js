const Job = require('../models/Job');
const { getActiveResume } = require('../services/resumeService');
const { fetchAndSaveJobs } = require('../services/scraperService');
const { evaluateJobMatch, generateCoverLetter } = require('../services/aiService');
const { autoApplyToJob } = require('../services/applyService');
const { createApplication, updateApplicationStatus } = require('../services/applicationService');
const logger = require('../utils/logger');

const MATCH_THRESHOLD = parseInt(process.env.JOB_MATCH_THRESHOLD) || 70;
const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_APPLICATIONS) || 3;

const delay = (min = 2000, max = 6000) =>
  new Promise(res => setTimeout(res, Math.floor(Math.random() * (max - min) + min)));

/**
 * Run a complete job agent cycle
 */
async function runJobAgentCycle(options = {}) {
  const {
    keywords = process.env.DEFAULT_JOB_KEYWORDS || 'software engineer',
    location = process.env.DEFAULT_LOCATION || 'United States',
    maxJobs = parseInt(process.env.MAX_JOBS_PER_RUN) || 20,
    autoApply = true,
    resumeId = null
  } = options;

  logger.info('=== JOB AGENT CYCLE STARTING ===');
  logger.info(`Keywords: ${keywords}, Location: ${location}, Max Jobs: ${maxJobs}`);

  const cycleStats = {
    startTime: new Date(),
    jobsFetched: 0,
    jobsEvaluated: 0,
    jobsMatched: 0,
    jobsApplied: 0,
    jobsFailed: 0,
    jobsSkipped: 0,
    errors: []
  };

  try {
    // Step 1: Get active resume
    let resume;
    if (resumeId) {
      const { getResumeById } = require('../services/resumeService');
      resume = await getResumeById(resumeId);
    } else {
      resume = await getActiveResume();
    }

    if (!resume) {
      throw new Error('No active resume found. Please upload a resume first.');
    }

    logger.info(`Using resume: ${resume.parsed?.name} (${resume._id})`);

    // Step 2: Fetch new jobs
    logger.info('STEP 2: Fetching jobs...');
    const fetchResult = await fetchAndSaveJobs(keywords, location, Math.ceil(maxJobs / 2));
    cycleStats.jobsFetched = fetchResult.saved;
    logger.info(`Fetched ${fetchResult.total} jobs (${fetchResult.saved} new)`);

    // Step 3: Get unevaluated jobs
    const pendingJobs = await Job.find({
      status: 'pending',
      evaluated: false,
      description: { $exists: true, $ne: '' }
    }).limit(maxJobs);

    logger.info(`STEP 3: Evaluating ${pendingJobs.length} jobs...`);

    const matchedJobs = [];

    // Step 4: Evaluate each job
    for (const job of pendingJobs) {
      try {
        logger.info(`Evaluating: ${job.title} at ${job.company}`);

        const evaluation = await evaluateJobMatch(resume.parsed, job.description, job.title);

        await Job.findByIdAndUpdate(job._id, {
          matchScore: evaluation.score,
          matchReason: evaluation.reason,
          evaluated: true,
          status: evaluation.score >= MATCH_THRESHOLD ? 'queued' : 'skipped'
        });

        cycleStats.jobsEvaluated++;

        if (evaluation.score >= MATCH_THRESHOLD) {
          logger.info(`✅ MATCHED: ${job.title} (Score: ${evaluation.score}) - ${evaluation.reason}`);
          matchedJobs.push({ job, evaluation });
          cycleStats.jobsMatched++;
        } else {
          logger.info(`❌ SKIPPED: ${job.title} (Score: ${evaluation.score} < ${MATCH_THRESHOLD})`);
          cycleStats.jobsSkipped++;
        }

        // Rate limit AI calls
        await delay(500, 1500);

      } catch (err) {
        logger.error(`Evaluation failed for ${job.title}: ${err.message}`);
        cycleStats.errors.push({ job: job.title, error: err.message });

        if (err.code === 'GROQ_RATE_LIMITED') {
          const retryMinutes = err.retryAfterMs ? Math.max(1, Math.ceil(err.retryAfterMs / 60000)) : null;
          logger.warn(`Groq rate limit exhausted. Stopping cycle early${retryMinutes ? `; retry in about ${retryMinutes} minute(s)` : ''}.`);
          break;
        }
      }
    }

    logger.info(`Evaluation complete. ${matchedJobs.length} jobs matched threshold.`);

    if (!autoApply || matchedJobs.length === 0) {
      logger.info('Auto-apply disabled or no matches. Cycle complete.');
      return { ...cycleStats, endTime: new Date() };
    }

    // Step 5: Process matched jobs (with concurrency limit)
    logger.info(`STEP 5: Auto-applying to ${matchedJobs.length} jobs...`);

    // Process in batches for concurrency control
    for (let i = 0; i < matchedJobs.length; i += MAX_CONCURRENT) {
      const batch = matchedJobs.slice(i, i + MAX_CONCURRENT);

      await Promise.all(batch.map(async ({ job, evaluation }) => {
        try {
          // Generate cover letter
          logger.info(`Generating cover letter for: ${job.title}`);
          const coverLetter = await generateCoverLetter(resume.parsed, job);

          // Create application record
          const application = await createApplication(
            resume._id,
            job._id,
            evaluation.score,
            evaluation.reason,
            coverLetter
          );

          await updateApplicationStatus(application._id, 'in_progress');

          if (!autoApply) {
            await updateApplicationStatus(application._id, 'pending');
            return;
          }

          // Auto-apply
          logger.info(`Applying to: ${job.title} at ${job.company}`);
          const result = await autoApplyToJob(
            application,
            job,
            resume.parsed,
            coverLetter,
            resume.filePath
          );

          if (result.success) {
            cycleStats.jobsApplied++;
            logger.info(`✅ Applied: ${job.title} at ${job.company}`);
          } else {
            cycleStats.jobsFailed++;
            logger.warn(`❌ Failed: ${job.title} - ${result.reason}`);
          }

          // Human-like delay between applications
          await delay(5000, 15000);

        } catch (err) {
          logger.error(`Application process failed for ${job.title}: ${err.message}`);
          cycleStats.jobsFailed++;
          cycleStats.errors.push({ job: job.title, error: err.message });
        }
      }));

      // Delay between batches
      if (i + MAX_CONCURRENT < matchedJobs.length) {
        logger.info(`Batch complete. Waiting before next batch...`);
        await delay(10000, 20000);
      }
    }

  } catch (err) {
    logger.error(`Agent cycle error: ${err.message}`);
    cycleStats.errors.push({ error: err.message });
  }

  cycleStats.endTime = new Date();
  cycleStats.duration = Math.round((cycleStats.endTime - cycleStats.startTime) / 1000);

  logger.info('=== JOB AGENT CYCLE COMPLETE ===');
  logger.info(`Duration: ${cycleStats.duration}s`);
  logger.info(`Fetched: ${cycleStats.jobsFetched}, Evaluated: ${cycleStats.jobsEvaluated}, Matched: ${cycleStats.jobsMatched}, Applied: ${cycleStats.jobsApplied}, Failed: ${cycleStats.jobsFailed}`);

  return cycleStats;
}

module.exports = { runJobAgentCycle };
