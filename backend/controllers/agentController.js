const { runJobAgentCycle } = require('../agents/jobAgent');
const logger = require('../utils/logger');

let agentRunning = false;
let lastCycleStats = null;

const startAgent = async (req, res) => {
  if (agentRunning) {
    return res.status(409).json({ success: false, message: 'Agent is already running' });
  }

  const { keywords, location, maxJobs, autoApply, resumeId } = req.body;

  res.json({ success: true, message: 'Agent started. Check /api/agent/status for progress.' });

  agentRunning = true;
  runJobAgentCycle({ keywords, location, maxJobs, autoApply: autoApply !== false, resumeId })
    .then(stats => {
      lastCycleStats = stats;
      agentRunning = false;
      logger.info('Agent cycle finished');
    })
    .catch(err => {
      logger.error(`Agent error: ${err.message}`);
      agentRunning = false;
    });
};

const getAgentStatus = (req, res) => {
  res.json({
    success: true,
    data: {
      running: agentRunning,
      lastCycle: lastCycleStats
    }
  });
};

module.exports = { startAgent, getAgentStatus };
