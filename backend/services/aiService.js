const logger = require('../utils/logger');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const GROQ_MAX_RETRIES = parseInt(process.env.GROQ_MAX_RETRIES, 10) || 4;
const GROQ_BASE_RETRY_DELAY_MS = parseInt(process.env.GROQ_BASE_RETRY_DELAY_MS, 10) || 1500;
const GROQ_MAX_RETRY_DELAY_MS = parseInt(process.env.GROQ_MAX_RETRY_DELAY_MS, 10) || 20000;
const GROQ_MIN_REQUEST_INTERVAL_MS = parseInt(process.env.GROQ_MIN_REQUEST_INTERVAL_MS, 10) || 1200;

let requestQueue = Promise.resolve();
let lastRequestStartedAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function parseRetryAfterMs(response) {
  const retryAfter = response.headers.get('retry-after');
  if (!retryAfter) return null;

  const retryAfterSeconds = Number(retryAfter);
  if (Number.isFinite(retryAfterSeconds)) {
    return Math.max(0, retryAfterSeconds * 1000);
  }

  const retryAfterDate = Date.parse(retryAfter);
  if (!Number.isNaN(retryAfterDate)) {
    return Math.max(0, retryAfterDate - Date.now());
  }

  return null;
}

function calculateBackoffMs(attempt, retryAfterMs = null) {
  const exponential = GROQ_BASE_RETRY_DELAY_MS * (2 ** attempt);
  const jitter = Math.floor(Math.random() * 350);
  const fallbackDelay = Math.min(GROQ_MAX_RETRY_DELAY_MS, exponential + jitter);
  if (retryAfterMs == null) return fallbackDelay;
  return Math.min(GROQ_MAX_RETRY_DELAY_MS, Math.max(retryAfterMs, fallbackDelay));
}

function parseDurationToMs(text) {
  if (!text) return null;
  const match = text.match(/try again in\s+(?:(\d+)m)?\s*(\d+(?:\.\d+)?)s/i);
  if (!match) return null;

  const minutes = Number(match[1] || 0);
  const seconds = Number(match[2] || 0);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null;

  return Math.max(0, Math.round((minutes * 60 + seconds) * 1000));
}

function createRateLimitError(status, errorText, retryAfterMs = null) {
  const err = new Error(`Groq API request failed with status ${status}`);
  err.code = 'GROQ_RATE_LIMITED';
  err.status = status;
  err.retryAfterMs = retryAfterMs;
  err.errorText = errorText;
  return err;
}

function enqueueGroqRequest(task) {
  const scheduledTask = async () => {
    const now = Date.now();
    const waitMs = Math.max(0, lastRequestStartedAt + GROQ_MIN_REQUEST_INTERVAL_MS - now);
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    lastRequestStartedAt = Date.now();
    return task();
  };

  const pending = requestQueue.then(scheduledTask, scheduledTask);
  requestQueue = pending.catch(() => {});
  return pending;
}

async function callGroqWithRetry(prompt, maxTokens) {
  for (let attempt = 0; attempt <= GROQ_MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          max_tokens: maxTokens,
          temperature: 0.2,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        })
      });

      if (response.ok) {
        const data = await response.json();
        return data.choices?.[0]?.message?.content?.trim() || '';
      }

      const errorText = await response.text();
      const isRetryable = response.status === 429 || response.status >= 500;
      const isTokenQuotaExceeded = response.status === 429 && /rate_limit_exceeded|tokens per day|service tier/i.test(errorText);
      const retryAfterMs = parseRetryAfterMs(response) ?? (isTokenQuotaExceeded ? parseDurationToMs(errorText) : null);

      if (isTokenQuotaExceeded && retryAfterMs != null && retryAfterMs > 60000) {
        logger.warn('Groq daily token quota reached, skipping retries for this request', {
          status: response.status,
          retryAfterMs
        });

        throw createRateLimitError(response.status, errorText, retryAfterMs);
      }

      if (isRetryable && attempt < GROQ_MAX_RETRIES) {
        const delayMs = calculateBackoffMs(attempt, retryAfterMs);

        logger.warn('Groq API temporarily unavailable, retrying request', {
          status: response.status,
          attempt: attempt + 1,
          maxRetries: GROQ_MAX_RETRIES,
          delayMs,
          tokenQuotaExceeded: isTokenQuotaExceeded
        });

        await sleep(delayMs);
        continue;
      }

      logger.error('Groq API request failed', {
        status: response.status,
        attempt,
        errorText
      });

      if (response.status === 429) {
        throw createRateLimitError(response.status, errorText, retryAfterMs);
      }

      throw new Error(`Groq API request failed with status ${response.status}`);
    } catch (err) {
      if (err.code === 'GROQ_RATE_LIMITED') {
        throw err;
      }

      if (attempt < GROQ_MAX_RETRIES) {
        const delayMs = calculateBackoffMs(attempt);

        logger.warn('Groq API network error, retrying request', {
          attempt: attempt + 1,
          maxRetries: GROQ_MAX_RETRIES,
          delayMs,
          error: err.message
        });

        await sleep(delayMs);
        continue;
      }

      throw err;
    }
  }

  throw new Error('Groq API request failed after retries');
}

async function createCompletion(prompt, maxTokens) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('Missing GROQ_API_KEY in environment');
  }

  return enqueueGroqRequest(() => callGroqWithRetry(prompt, maxTokens));
}

function stripCodeFences(text) {
  return text.replace(/^```json\n?/, '').replace(/^```\n?/, '').replace(/\n?```$/, '').trim();
}

/**
 * Parse resume text using Groq
 */
async function parseResumeWithAI(rawText) {
  logger.info('Parsing resume with Groq...');

  const responseText = await createCompletion(
    `You are an expert resume parser. Extract structured information from this resume text and return it as valid JSON only (no markdown, no explanation).

Resume Text:
${rawText}

Return this exact JSON structure:
{
  "name": "Full Name",
  "email": "email@example.com",
  "phone": "phone number or null",
  "location": "City, State or null",
  "summary": "professional summary or null",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "title": "Job Title",
      "company": "Company Name",
      "startDate": "Month Year or just Year",
      "endDate": "Month Year or Present",
      "duration": "X years Y months",
      "description": "key responsibilities and achievements"
    }
  ],
  "education": [
    {
      "degree": "Degree type",
      "field": "Field of Study",
      "institution": "School Name",
      "year": "graduation year"
    }
  ],
  "projects": [
    {
      "name": "Project Name",
      "description": "what it does",
      "technologies": ["tech1", "tech2"]
    }
  ],
  "certifications": ["cert1", "cert2"],
  "languages": ["English", "Spanish"]
}

Be thorough. Extract ALL skills including soft skills. Return ONLY the JSON, nothing else.`,
    4096
  );

  const jsonStr = stripCodeFences(responseText);

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    logger.error('Failed to parse AI resume response as JSON', { responseText });
    throw new Error('AI returned invalid JSON for resume parsing');
  }
}

/**
 * Evaluate job match score against resume
 */
async function evaluateJobMatch(resumeParsed, jobDescription, jobTitle) {
  logger.info(`Evaluating job match: ${jobTitle}`);

  const resumeSummary = JSON.stringify({
    skills: resumeParsed.skills,
    experience: resumeParsed.experience?.map(e => ({
      title: e.title,
      company: e.company,
      description: e.description
    })),
    education: resumeParsed.education,
    summary: resumeParsed.summary
  });

  const responseText = await createCompletion(
    `You are an expert recruiter and job matching specialist. Evaluate how well this candidate matches the job.

CANDIDATE RESUME:
${resumeSummary}

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jobDescription?.substring(0, 3000)}

Analyze the match and return ONLY valid JSON with this structure:
{
  "score": <number 0-100>,
  "reason": "2-3 sentence explanation of the match quality",
  "matchedSkills": ["skill1", "skill2"],
  "missingSkills": ["skill3", "skill4"],
  "recommendation": "apply" | "skip"
}

Score guidelines:
- 90-100: Perfect match, all requirements met
- 70-89: Strong match, most requirements met
- 50-69: Moderate match, some gaps
- 0-49: Poor match, significant gaps

Return ONLY the JSON.`,
    1024
  );

  const jsonStr = stripCodeFences(responseText);

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    logger.error('Failed to parse job match response', { responseText });
    return { score: 0, reason: 'Evaluation failed', matchedSkills: [], missingSkills: [], recommendation: 'skip' };
  }
}

/**
 * Generate a tailored cover letter
 */
async function generateCoverLetter(resumeParsed, job) {
  logger.info(`Generating cover letter for: ${job.title} at ${job.company}`);

  return createCompletion(
    `You are an expert career coach writing cover letters. Write a compelling, personalized cover letter for this job application.

CANDIDATE INFO:
Name: ${resumeParsed.name}
Skills: ${resumeParsed.skills?.join(', ')}
Current/Latest Role: ${resumeParsed.experience?.[0]?.title} at ${resumeParsed.experience?.[0]?.company}
Summary: ${resumeParsed.summary}
Top Experience: ${resumeParsed.experience?.slice(0, 2).map(e => `${e.title} at ${e.company}: ${e.description?.substring(0, 200)}`).join('\n')}

JOB:
Title: ${job.title}
Company: ${job.company}
Description: ${job.description?.substring(0, 2000)}

Write a professional, enthusiastic cover letter that:
1. Opens with a strong hook mentioning the specific role
2. Highlights 2-3 most relevant experiences/skills
3. Shows genuine interest in the company
4. Closes with a clear call to action
5. Is 3-4 paragraphs, professional but conversational
6. Does NOT use cliched phrases like "I am writing to express my interest"

Return ONLY the cover letter text, no subject line, no "Dear Hiring Manager" needed (they will add that), just the body paragraphs.`,
    1500
  );
}

/**
 * Identify form fields on a page using AI analysis of page HTML
 */
async function identifyFormFields(pageContent, resumeData) {
  logger.info('Identifying form fields with AI...');

  const responseText = await createCompletion(
    `You are analyzing a job application form HTML to identify fillable fields.

PAGE HTML (truncated):
${pageContent.substring(0, 5000)}

CANDIDATE DATA:
${JSON.stringify(resumeData, null, 2)}

Identify all form fields and their best values. Return ONLY valid JSON:
{
  "fields": [
    {
      "selector": "CSS selector or input name/id",
      "type": "text|email|tel|textarea|select|file",
      "label": "field label",
      "value": "what to fill in",
      "required": true/false
    }
  ],
  "submitSelector": "CSS selector for submit button",
  "hasCaptcha": false,
  "notes": "any special handling needed"
}

Common selectors to look for: input[name='name'], input[type='email'], textarea, input[name='phone'], etc.`,
    2048
  );

  const jsonStr = stripCodeFences(responseText);

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    logger.error('Failed to parse form fields response', { responseText });
    return { fields: [], submitSelector: 'button[type="submit"]', hasCaptcha: false };
  }
}

module.exports = {
  parseResumeWithAI,
  evaluateJobMatch,
  generateCoverLetter,
  identifyFormFields
};
