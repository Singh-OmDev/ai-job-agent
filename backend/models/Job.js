const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true },
  company: { type: String, required: true },
  location: { type: String },
  description: { type: String },
  requirements: { type: String },
  salary: { type: String },
  jobType: { type: String }, // full-time, part-time, contract
  applyUrl: { type: String, required: true },
  source: { type: String, enum: ['indeed', 'linkedin', 'other'], default: 'other' },
  sourceJobId: { type: String },
  scrapedAt: { type: Date, default: Date.now },
  matchScore: { type: Number, default: 0 },
  matchReason: { type: String },
  evaluated: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['pending', 'evaluated', 'queued', 'applied', 'failed', 'skipped', 'captcha'],
    default: 'pending'
  }
});

jobSchema.index({ applyUrl: 1 }, { unique: true });
jobSchema.index({ status: 1 });
jobSchema.index({ matchScore: -1 });

module.exports = mongoose.model('Job', jobSchema);
