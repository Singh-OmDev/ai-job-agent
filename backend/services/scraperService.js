const { chromium } = require('playwright');
const Job = require('../models/Job');
const logger = require('../utils/logger');

// Human-like random delay
const delay = (min = 1000, max = 4000) =>
  new Promise(res => setTimeout(res, Math.floor(Math.random() * (max - min) + min)));

// Rotate user agents
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Safari/605.1.15'
];

const getRandomUserAgent = () => USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

/**
 * Create a stealth browser instance
 */
async function createBrowser() {
  return chromium.launch({
    headless: process.env.HEADLESS !== 'false',
    slowMo: parseInt(process.env.SLOW_MO) || 50,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--window-size=1920,1080',
      '--disable-dev-shm-usage'
    ]
  });
}

/**
 * Create a stealth browser context
 */
async function createContext(browser) {
  const context = await browser.newContext({
    userAgent: getRandomUserAgent(),
    viewport: { width: 1920, height: 1080 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
    extraHTTPHeaders: {
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
    }
  });

  // Hide automation fingerprints
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] });
    window.chrome = { runtime: {} };
  });

  return context;
}

/**
 * Scrape jobs from Indeed
 */
async function scrapeIndeed(keywords, location = 'United States', maxJobs = 20) {
  logger.info(`Scraping Indeed for: "${keywords}" in ${location}`);
  const jobs = [];
  let browser;

  try {
    browser = await createBrowser();
    const context = await createContext(browser);
    const page = await context.newPage();

    const searchUrl = `https://www.indeed.com/jobs?q=${encodeURIComponent(keywords)}&l=${encodeURIComponent(location)}&sort=date`;
    logger.debug(`Navigating to: ${searchUrl}`);

    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(2000, 4000);

    // Handle cookie consent if present
    try {
      await page.click('button[id*="onetrust-accept"]', { timeout: 3000 });
      await delay(1000, 2000);
    } catch { /* No cookie dialog */ }

    // Wait for job cards
    await page.waitForSelector('[data-testid="slider_container"], .job_seen_beacon, .jobsearch-ResultsList li', {
      timeout: 15000
    }).catch(() => logger.warn('Job cards selector timed out, continuing anyway'));

    // Extract job cards
    const jobCards = await page.evaluate(() => {
      const cards = [];
      const elements = document.querySelectorAll('.job_seen_beacon, [data-testid="slider_container"]');

      elements.forEach(el => {
        try {
          const titleEl = el.querySelector('h2.jobTitle a, [data-testid="jobTitle"] a, h2 a');
          const companyEl = el.querySelector('[data-testid="company-name"], .companyName');
          const locationEl = el.querySelector('[data-testid="text-location"], .companyLocation');
          const salaryEl = el.querySelector('[data-testid="attribute_snippet_testid"], .salary-snippet');
          const summaryEl = el.querySelector('.job-snippet, [data-testid="myJobsStateLabel"]');

          if (!titleEl) return;

          const href = titleEl.getAttribute('href');
          const jobKey = href?.match(/jk=([^&]+)/)?.[1];

          cards.push({
            title: titleEl.textContent?.trim(),
            company: companyEl?.textContent?.trim() || 'Unknown',
            location: locationEl?.textContent?.trim() || '',
            salary: salaryEl?.textContent?.trim() || null,
            description: summaryEl?.textContent?.trim() || '',
            applyUrl: jobKey ? `https://www.indeed.com/viewjob?jk=${jobKey}` : null,
            sourceJobId: jobKey,
            source: 'indeed'
          });
        } catch (e) { /* skip malformed card */ }
      });

      return cards;
    });

    logger.info(`Found ${jobCards.length} job cards on Indeed`);

    // Visit each job for full description
    for (const card of jobCards.slice(0, maxJobs)) {
      if (!card.applyUrl || !card.title) continue;

      try {
        await delay(1500, 3500);
        await page.goto(card.applyUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await delay(1000, 2000);

        const fullDescription = await page.evaluate(() => {
          const descEl = document.querySelector('#jobDescriptionText, .jobsearch-jobDescriptionText, [data-testid="jobDescriptionText"]');
          return descEl?.innerText?.trim() || '';
        });

        const applyButtonHref = await page.evaluate(() => {
          const btn = document.querySelector('.jobsearch-IndeedApplyButton, a[href*="apply"], button[id*="applyButton"]');
          return btn?.href || btn?.getAttribute('href') || null;
        }).catch(() => null);

        jobs.push({
          ...card,
          description: fullDescription || card.description,
          applyUrl: applyButtonHref || card.applyUrl
        });

        logger.debug(`Scraped job: ${card.title} at ${card.company}`);
      } catch (err) {
        logger.warn(`Failed to scrape job details for ${card.title}: ${err.message}`);
        jobs.push(card); // Still add with basic info
      }
    }
  } catch (err) {
    logger.error(`Indeed scraping error: ${err.message}`);
  } finally {
    if (browser) await browser.close();
  }

  logger.info(`Indeed scraping complete. ${jobs.length} jobs collected.`);
  return jobs;
}

/**
 * Scrape jobs from LinkedIn
 */
async function scrapeLinkedIn(keywords, location = 'United States', maxJobs = 20) {
  logger.info(`Scraping LinkedIn for: "${keywords}" in ${location}`);
  const jobs = [];
  let browser;

  try {
    browser = await createBrowser();
    const context = await createContext(browser);
    const page = await context.newPage();

    // LinkedIn public job search (no login required)
    const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&sortBy=DD&f_TPR=r86400`;
    logger.debug(`Navigating to: ${searchUrl}`);

    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(2000, 4000);

    // Dismiss sign-in modal if present
    try {
      await page.click('button[data-tracking-control-name="public_jobs_guest_sign_in_prompt_close"]', { timeout: 3000 });
      await delay(500, 1000);
    } catch { /* No modal */ }

    // Scroll to load more jobs
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await delay(1500, 2500);
    }

    // Extract job cards
    const jobCards = await page.evaluate(() => {
      const cards = [];
      const items = document.querySelectorAll('.jobs-search__results-list li, .base-card');

      items.forEach(item => {
        try {
          const titleEl = item.querySelector('h3.base-search-card__title, .base-card__full-link');
          const companyEl = item.querySelector('h4.base-search-card__subtitle, a.hidden-nested-link');
          const locationEl = item.querySelector('.job-search-card__location, .base-search-card__metadata');
          const linkEl = item.querySelector('a.base-card__full-link, a[href*="/jobs/view/"]');

          if (!titleEl || !linkEl) return;

          cards.push({
            title: titleEl.textContent?.trim(),
            company: companyEl?.textContent?.trim() || 'Unknown',
            location: locationEl?.textContent?.trim() || '',
            applyUrl: linkEl.href,
            source: 'linkedin'
          });
        } catch (e) { /* skip */ }
      });

      return cards;
    });

    logger.info(`Found ${jobCards.length} LinkedIn job cards`);

    // Fetch details for each job
    for (const card of jobCards.slice(0, maxJobs)) {
      if (!card.applyUrl || !card.title) continue;

      try {
        await delay(2000, 4000);
        await page.goto(card.applyUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await delay(1500, 3000);

        const details = await page.evaluate(() => {
          const descEl = document.querySelector('.show-more-less-html__markup, .description__text');
          const applyBtn = document.querySelector('.apply-button--link, a[href*="jobs/apply"]');

          return {
            description: descEl?.innerText?.trim() || '',
            applyUrl: applyBtn?.href || null
          };
        });

        // Extract LinkedIn job ID for apply URL
        const jobIdMatch = card.applyUrl.match(/\/jobs\/view\/(\d+)/);
        const sourceJobId = jobIdMatch?.[1];

        jobs.push({
          ...card,
          description: details.description || '',
          applyUrl: details.applyUrl || card.applyUrl,
          sourceJobId
        });

        logger.debug(`Scraped LinkedIn job: ${card.title}`);
      } catch (err) {
        logger.warn(`Failed to get LinkedIn job details: ${err.message}`);
        jobs.push(card);
      }
    }
  } catch (err) {
    logger.error(`LinkedIn scraping error: ${err.message}`);
  } finally {
    if (browser) await browser.close();
  }

  logger.info(`LinkedIn scraping complete. ${jobs.length} jobs collected.`);
  return jobs;
}

/**
 * Save scraped jobs to database (deduplicates by URL)
 */
async function saveJobs(jobs) {
  let saved = 0;
  let skipped = 0;

  for (const job of jobs) {
    if (!job.applyUrl || !job.title) {
      skipped++;
      continue;
    }

    try {
      await Job.findOneAndUpdate(
        { applyUrl: job.applyUrl },
        { $setOnInsert: job },
        { upsert: true, new: false }
      );
      saved++;
    } catch (err) {
      if (err.code === 11000) {
        skipped++; // Duplicate
      } else {
        logger.error(`Failed to save job: ${err.message}`);
      }
    }
  }

  logger.info(`Jobs saved: ${saved}, Skipped (duplicates): ${skipped}`);
  return { saved, skipped };
}

/**
 * Fetch jobs from all sources and save
 */
async function fetchAndSaveJobs(keywords, location, maxPerSource = 15) {
  logger.info(`Starting job fetch for keywords: "${keywords}"`);

  const [indeedJobs, linkedinJobs] = await Promise.all([
    scrapeIndeed(keywords, location, maxPerSource).catch(err => {
      logger.error(`Indeed scrape failed: ${err.message}`);
      return [];
    }),
    scrapeLinkedIn(keywords, location, maxPerSource).catch(err => {
      logger.error(`LinkedIn scrape failed: ${err.message}`);
      return [];
    })
  ]);

  const allJobs = [...indeedJobs, ...linkedinJobs];
  const result = await saveJobs(allJobs);

  return {
    total: allJobs.length,
    indeed: indeedJobs.length,
    linkedin: linkedinJobs.length,
    ...result
  };
}

module.exports = {
  fetchAndSaveJobs,
  scrapeIndeed,
  scrapeLinkedIn,
  saveJobs
};
