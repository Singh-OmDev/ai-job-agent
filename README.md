# AI Job Application Agent

A fully automated AI-powered job application system built with React, Node.js, Groq, Playwright, and MongoDB.

## Architecture

```
ai-job-agent/
├── backend/
│   ├── agents/jobAgent.js           # Main orchestration loop
│   ├── config/database.js           # MongoDB connection
│   ├── controllers/
│   │   ├── agentController.js
│   │   ├── applicationController.js
│   │   ├── jobController.js
│   │   └── resumeController.js
│   ├── models/
│   │   ├── Application.js
│   │   ├── Job.js
│   │   └── Resume.js
│   ├── routes/index.js
│   ├── services/
│   │   ├── aiService.js             # Groq AI integration
│   │   ├── applicationService.js
│   │   ├── applyService.js          # Playwright auto-apply
│   │   ├── resumeService.js         # PDF parsing
│   │   └── scraperService.js        # Playwright job scraping
│   ├── utils/logger.js
│   ├── .env.example
│   └── server.js
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── Dashboard.jsx
│       │   ├── ResumePage.jsx
│       │   ├── JobsPage.jsx
│       │   ├── ApplicationsPage.jsx
│       │   └── AgentPage.jsx
│       ├── services/api.js
│       ├── App.js
│       └── index.css
└── README.md
```

## Prerequisites
- Node.js v18+
- MongoDB (local or Atlas)
- Groq API Key

## Setup

### 1. Install dependencies

Backend:
```bash
cd backend
npm install
npx playwright install chromium
```

Frontend:
```bash
cd frontend
npm install
```

### 2. Configure environment

```bash
cd backend
cp .env.example .env
```

Edit .env and set:
- MONGODB_URI=mongodb://localhost:27017/ai-job-agent
- GROQ_API_KEY=your-groq-api-key
- GROQ_MODEL=llama-3.3-70b-versatile
- DEFAULT_EMAIL=your@email.com

### 3. Start MongoDB

```bash
# macOS
brew services start mongodb-community

# Linux
sudo systemctl start mongod

# Docker
docker run -d -p 27017:27017 mongo:7
```

### 4. Run

Terminal 1 - Backend:
```bash
cd backend && npm run dev
```

Terminal 2 - Frontend:
```bash
cd frontend && npm start
```

Open http://localhost:3000

## Usage

1. Go to Resume page and upload your PDF resume
2. Go to Agent page, configure keywords and location
3. Click Launch Agent
4. Monitor progress on Dashboard and Applications pages

## API Endpoints

POST   /api/resumes/upload        - Upload PDF resume
GET    /api/resumes               - List resumes
GET    /api/jobs                  - List jobs
POST   /api/jobs/scrape           - Trigger scraping
POST   /api/jobs/evaluate         - AI evaluate jobs
GET    /api/applications          - List applications
GET    /api/applications/stats    - Stats
POST   /api/applications/apply    - Apply to specific job
POST   /api/agent/start           - Start agent cycle
GET    /api/agent/status          - Agent status

## Anti-Detection Features
- Random delays (1-5 seconds)
- Human-like typing speeds
- Rotating user agents
- Browser fingerprint masking

## Limitations
- CAPTCHAs are detected and skipped
- Multi-page forms may partially fail
- Sites requiring account creation are skipped
- LinkedIn may require login for some features
