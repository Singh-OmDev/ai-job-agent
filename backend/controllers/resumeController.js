const { parseAndStoreResume, listResumes, getResumeById, setActiveResume } = require('../services/resumeService');
const logger = require('../utils/logger');

const uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    if (!req.file.mimetype.includes('pdf')) {
      return res.status(400).json({ success: false, message: 'Only PDF files are accepted' });
    }

    logger.info(`Resume upload: ${req.file.originalname}`);
    const resume = await parseAndStoreResume(req.file);

    res.status(201).json({
      success: true,
      message: 'Resume uploaded and parsed successfully',
      data: {
        id: resume._id,
        filename: resume.originalFilename,
        parsed: resume.parsed
      }
    });
  } catch (err) {
    logger.error(`Resume upload error: ${err.message}`);
    res.status(500).json({ success: false, message: err.message });
  }
};

const getResumes = async (req, res) => {
  try {
    const resumes = await listResumes();
    res.json({ success: true, data: resumes });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getResume = async (req, res) => {
  try {
    const resume = await getResumeById(req.params.id);
    if (!resume) return res.status(404).json({ success: false, message: 'Resume not found' });
    res.json({ success: true, data: resume });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const activateResume = async (req, res) => {
  try {
    const resume = await setActiveResume(req.params.id);
    if (!resume) return res.status(404).json({ success: false, message: 'Resume not found' });
    res.json({ success: true, message: 'Resume activated', data: resume });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { uploadResume, getResumes, getResume, activateResume };
