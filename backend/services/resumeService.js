const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const Resume = require('../models/Resume');
const { parseResumeWithAI } = require('./aiService');
const logger = require('../utils/logger');

/**
 * Extract text from PDF file
 */
async function extractTextFromPDF(filePath) {
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdfParse(dataBuffer);
  return data.text;
}

/**
 * Parse and store resume
 */
async function parseAndStoreResume(file) {
  logger.info(`Processing resume: ${file.originalname}`);

  // Extract raw text from PDF
  const rawText = await extractTextFromPDF(file.path);
  logger.debug(`Extracted ${rawText.length} characters from PDF`);

  if (!rawText || rawText.trim().length < 50) {
    throw new Error('Could not extract meaningful text from PDF. Please ensure the PDF is not scanned/image-based.');
  }

  // Use Groq to parse the resume
  const parsedData = await parseResumeWithAI(rawText);
  logger.info(`Resume parsed: ${parsedData.name}, ${parsedData.skills?.length} skills found`);

  // Save to database
  const resume = new Resume({
    originalFilename: file.originalname,
    filePath: file.path,
    rawText,
    parsed: parsedData
  });

  await resume.save();
  logger.info(`Resume saved to DB: ${resume._id}`);

  return resume;
}

/**
 * Get the most recent active resume
 */
async function getActiveResume() {
  return Resume.findOne({ active: true }).sort({ createdAt: -1 });
}

/**
 * Get resume by ID
 */
async function getResumeById(id) {
  return Resume.findById(id);
}

/**
 * List all resumes
 */
async function listResumes() {
  return Resume.find({}).sort({ createdAt: -1 }).select('-rawText');
}

/**
 * Set a resume as active (deactivates others)
 */
async function setActiveResume(resumeId) {
  await Resume.updateMany({}, { active: false });
  return Resume.findByIdAndUpdate(resumeId, { active: true }, { new: true });
}

module.exports = {
  parseAndStoreResume,
  getActiveResume,
  getResumeById,
  listResumes,
  setActiveResume,
  extractTextFromPDF
};
