require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const connectDB = require('./config/database');
const routes = require('./routes/index');
const logger = require('./utils/logger');

['uploads', 'screenshots', 'logs'].forEach(dir => {
  const dirPath = path.join(__dirname, '..', dir);
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
});

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 5000;
const MAX_PORT_ATTEMPTS = 10;

connectDB();

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/screenshots', express.static(path.join(__dirname, '../screenshots')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api', routes);

app.use((err, req, res, next) => {
  logger.error(`Unhandled error: ${err.message}`);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error'
  });
});

function startServer(port = DEFAULT_PORT, attemptsLeft = MAX_PORT_ATTEMPTS) {
  const server = app.listen(port, () => {
    logger.info(`AI Job Agent server running on port ${port}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) {
      const nextPort = port + 1;
      logger.warn(`Port ${port} is already in use. Retrying on port ${nextPort}...`);
      setTimeout(() => startServer(nextPort, attemptsLeft - 1), 300);
      return;
    }

    logger.error(`Server failed to start: ${err.message}`);
    process.exit(1);
  });
}

startServer();

module.exports = app;
