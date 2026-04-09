const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const Application = require('../models/Application');
const Job = require('../models/Job');
const { identifyFormFields } = require('./aiService');
const logger = require('../utils/logger');

// Ensure screenshots dir exists
const SCREENSHOTS_DIR = path.join(__dirname, '../../screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const delay = (min = 1000, max = 4000) =>
  new Promise(res => setTimeout(res, Math.floor(Math.random() * (max - min) + min)));

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
];

/**
 * Type text like a human (random delays between keystrokes)
 */
async function humanType(page, selector, text) {
  await page.focus(selector);
  await page.fill(selector, ''); // Clear first
  await delay(200, 500);

  for (const char of text) {
    await page.type(selector, char, { delay: Math.floor(Math.random() * 80 + 40) });
  }
  await delay(200, 600);
}

/**
 * Take a screenshot with timestamp
 */
async function takeScreenshot(page, name) {
  const filename = `${name}_${Date.now()}.png`;
  const screenshotPath = path.join(SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
  return screenshotPath;
}

/**
 * Check for CAPTCHA on page
 */
async function detectCaptcha(page) {
  const captchaSelectors = [
    'iframe[src*="recaptcha"]',
    'iframe[src*="hcaptcha"]',
    '.g-recaptcha',
    '#captcha',
    '[class*="captcha"]',
    'iframe[title*="reCAPTCHA"]'
  ];

  for (const sel of captchaSelectors) {
    const el = await page.$(sel).catch(() => null);
    if (el) return true;
  }

  const pageText = await page.evaluate(() => document.body?.innerText?.toLowerCase() || '');
  return pageText.includes('captcha') || pageText.includes('robot') || pageText.includes('verify you are human');
}

/**
 * Try to fill a standard job application form
 */
async function fillApplicationForm(page, resumeData, coverLetter, resumeFilePath) {
  const filledFields = {};

  // Common field selectors for name
  const nameSelectors = [
    'input[name*="name" i]:not([name*="company" i])',
    'input[id*="name" i]:not([id*="company" i])',
    'input[placeholder*="name" i]:not([placeholder*="company" i])',
    'input[aria-label*="name" i]:not([aria-label*="company" i])'
  ];

  // First name
  const firstNameSelectors = [
    'input[name*="first_name" i]',
    'input[name*="firstname" i]',
    'input[id*="first_name" i]',
    'input[placeholder*="first name" i]'
  ];

  // Last name
  const lastNameSelectors = [
    'input[name*="last_name" i]',
    'input[name*="lastname" i]',
    'input[id*="last_name" i]',
    'input[placeholder*="last name" i]'
  ];

  const emailSelectors = [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[id*="email" i]',
    'input[placeholder*="email" i]'
  ];

  const phoneSelectors = [
    'input[type="tel"]',
    'input[name*="phone" i]',
    'input[id*="phone" i]',
    'input[placeholder*="phone" i]'
  ];

  const coverLetterSelectors = [
    'textarea[name*="cover" i]',
    'textarea[id*="cover" i]',
    'textarea[placeholder*="cover" i]',
    'textarea[name*="letter" i]',
    'textarea[aria-label*="cover" i]'
  ];

  const nameParts = (resumeData.name || '').split(' ');
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Helper: fill first matching selector
  async function fillFirst(selectors, value) {
    for (const sel of selectors) {
      try {
        const el = await page.$(sel);
        if (el && await el.isVisible()) {
          await humanType(page, sel, value);
          filledFields[sel] = value;
          return true;
        }
      } catch { /* try next */ }
    }
    return false;
  }

  // Try full name first, then first/last
  const filledName = await fillFirst(nameSelectors, resumeData.name || '');
  if (!filledName) {
    await fillFirst(firstNameSelectors, firstName);
    await fillFirst(lastNameSelectors, lastName);
  }

  await fillFirst(emailSelectors, resumeData.email || process.env.DEFAULT_EMAIL || '');
  await fillFirst(phoneSelectors, resumeData.phone || process.env.DEFAULT_PHONE || '');
  await fillFirst(coverLetterSelectors, coverLetter || '');

  // Upload resume file
  const fileInputSelectors = [
    'input[type="file"][accept*="pdf" i]',
    'input[type="file"][name*="resume" i]',
    'input[type="file"][id*="resume" i]',
    'input[type="file"]'
  ];

  for (const sel of fileInputSelectors) {
    try {
      const el = await page.$(sel);
      if (el) {
        await el.setInputFiles(resumeFilePath);
        filledFields['resume_file'] = resumeFilePath;
        logger.debug('Resume file uploaded');
        await delay(1000, 2000);
        break;
      }
    } catch (e) {
      logger.debug(`File input ${sel} failed: ${e.message}`);
    }
  }

  // Experience years (common field)
  const expSelectors = [
    'input[name*="years_of_experience" i]',
    'input[name*="experience" i]',
    'select[name*="experience" i]'
  ];

  const totalYears = resumeData.experience?.length
    ? Math.round(resumeData.experience.reduce((sum, e) => {
        const dur = e.duration || '';
        const match = dur.match(/(\d+)\s*year/);
        return sum + (match ? parseInt(match[1]) : 1);
      }, 0))
    : 3;

  await fillFirst(expSelectors, String(totalYears));

  return filledFields;
}

/**
 * Submit application form
 */
async function submitForm(page) {
  const submitSelectors = [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:text("Submit")',
    'button:text("Apply")',
    'button:text("Send Application")',
    '[data-testid*="submit" i]',
    '.submit-button'
  ];

  for (const sel of submitSelectors) {
    try {
      const el = await page.$(sel);
      if (el && await el.isVisible()) {
        await page.waitForTimeout(500);
        await el.click();
        logger.info('Submit button clicked');
        return true;
      }
    } catch { /* try next */ }
  }

  logger.warn('Could not find submit button');
  return false;
}

/**
 * Main auto-apply function for a single job
 */
async function autoApplyToJob(application, job, resumeData, coverLetter, resumeFilePath) {
  let browser;
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    logger.info(`Apply attempt ${attempt}/${maxRetries} for: ${job.title} at ${job.company}`);

    try {
      browser = await chromium.launch({
        headless: process.env.HEADLESS !== 'false',
        slowMo: parseInt(process.env.SLOW_MO) || 100,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-blink-features=AutomationControlled',
          '--disable-infobars',
          '--window-size=1366,768'
        ]
      });

      const context = await browser.newContext({
        userAgent: USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)],
        viewport: { width: 1366, height: 768 },
        locale: 'en-US',
        timezoneId: 'America/New_York'
      });

      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        window.chrome = { runtime: {} };
      });

      const page = await context.newPage();

      // Navigate to apply URL
      logger.info(`Navigating to: ${job.applyUrl}`);
      await page.goto(job.applyUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await delay(2000, 4000);

      // Check for CAPTCHA immediately
      if (await detectCaptcha(page)) {
        logger.warn(`CAPTCHA detected on ${job.company} application page`);
        const screenshotPath = await takeScreenshot(page, `captcha_${job.company.replace(/\s/g, '_')}`);

        await Application.findByIdAndUpdate(application._id, {
          status: 'captcha_blocked',
          errorMessage: 'CAPTCHA detected - human intervention required',
          screenshotPath
        });

        await Job.findByIdAndUpdate(job._id, { status: 'captcha' });
        return { success: false, reason: 'captcha' };
      }

      // Get page content for AI analysis
      const pageContent = await page.content();

      // Use AI to identify form fields
      const formAnalysis = await identifyFormFields(pageContent, resumeData).catch(() => ({
        fields: [],
        submitSelector: 'button[type="submit"]',
        hasCaptcha: false
      }));

      if (formAnalysis.hasCaptcha) {
        logger.warn(`AI detected CAPTCHA indicator on ${job.company}`);
        await Application.findByIdAndUpdate(application._id, {
          status: 'captcha_blocked',
          errorMessage: 'AI detected CAPTCHA'
        });
        return { success: false, reason: 'captcha' };
      }

      // Fill the form
      const filledFields = await fillApplicationForm(page, resumeData, coverLetter, resumeFilePath);
      logger.info(`Filled ${Object.keys(filledFields).length} form fields`);

      await delay(1000, 2000);

      // Check for CAPTCHA again after filling
      if (await detectCaptcha(page)) {
        logger.warn('CAPTCHA appeared after form fill');
        const screenshotPath = await takeScreenshot(page, `captcha_post_fill_${job.company.replace(/\s/g, '_')}`);
        await Application.findByIdAndUpdate(application._id, {
          status: 'captcha_blocked',
          errorMessage: 'CAPTCHA appeared after form fill',
          screenshotPath
        });
        return { success: false, reason: 'captcha' };
      }

      // Take pre-submit screenshot
      const preSubmitScreenshot = await takeScreenshot(page, `pre_submit_${job._id}`);

      // Submit the form
      const submitted = await submitForm(page);

      if (submitted) {
        // Wait for navigation/confirmation
        await Promise.race([
          page.waitForNavigation({ timeout: 10000 }).catch(() => {}),
          page.waitForTimeout(5000)
        ]);

        await delay(1500, 3000);

        // Check for success indicators
        const confirmationText = await page.evaluate(() => document.body?.innerText?.toLowerCase() || '');
        const isSuccess = confirmationText.includes('thank you') ||
          confirmationText.includes('application submitted') ||
          confirmationText.includes('successfully applied') ||
          confirmationText.includes('we received your application') ||
          confirmationText.includes('application received');

        const postSubmitScreenshot = await takeScreenshot(page, `post_submit_${job._id}`);

        if (isSuccess || submitted) {
          logger.info(`Successfully applied to: ${job.title} at ${job.company}`);

          await Application.findByIdAndUpdate(application._id, {
            status: 'applied',
            appliedAt: new Date(),
            formFieldsFilled: filledFields,
            screenshotPath: postSubmitScreenshot,
            notes: isSuccess ? 'Confirmation message detected' : 'Submitted but no confirmation detected'
          });

          await Job.findByIdAndUpdate(job._id, { status: 'applied' });
          return { success: true };
        }
      }

      // If we get here, submission may have failed
      logger.warn(`Form submission unclear for ${job.title}`);
      const screenshotPath = await takeScreenshot(page, `unclear_${job._id}`);

      if (attempt === maxRetries) {
        await Application.findByIdAndUpdate(application._id, {
          status: 'failed',
          errorMessage: 'Form submission result unclear after all retries',
          screenshotPath,
          retryCount: attempt
        });
        await Job.findByIdAndUpdate(job._id, { status: 'failed' });
        return { success: false, reason: 'unclear_submission' };
      }

      await delay(3000, 5000);

    } catch (err) {
      logger.error(`Apply attempt ${attempt} failed: ${err.message}`);

      if (attempt === maxRetries) {
        await Application.findByIdAndUpdate(application._id, {
          status: 'failed',
          errorMessage: err.message,
          retryCount: attempt
        });
        await Job.findByIdAndUpdate(job._id, { status: 'failed' });
        return { success: false, reason: err.message };
      }

      await delay(5000, 10000);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
        browser = null;
      }
    }
  }

  return { success: false, reason: 'Max retries exhausted' };
}

module.exports = { autoApplyToJob };
