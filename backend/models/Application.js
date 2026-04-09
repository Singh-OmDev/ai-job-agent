const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  coverLetter: { type: String },
  matchScore: { type: Number },
  matchReason: { type: String },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'applied', 'failed', 'captcha_blocked', 'skipped'],
    default: 'pending'
  },
  errorMessage: { type: String },
  appliedAt: { type: Date },
  retryCount: { type: Number, default: 0 },
  screenshotPath: { type: String },
  formFieldsFilled: { type: Object },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

applicationSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

applicationSchema.index({ resumeId: 1, jobId: 1 }, { unique: true });
applicationSchema.index({ status: 1 });
applicationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Application', applicationSchema);
