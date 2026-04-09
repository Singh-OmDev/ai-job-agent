const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema({
  originalFilename: { type: String, required: true },
  filePath: { type: String, required: true },
  rawText: { type: String },
  parsed: {
    name: { type: String },
    email: { type: String },
    phone: { type: String },
    location: { type: String },
    summary: { type: String },
    skills: [{ type: String }],
    experience: [{
      title: String,
      company: String,
      duration: String,
      description: String,
      startDate: String,
      endDate: String
    }],
    education: [{
      degree: String,
      institution: String,
      year: String,
      field: String
    }],
    projects: [{
      name: String,
      description: String,
      technologies: [String]
    }],
    certifications: [{ type: String }],
    languages: [{ type: String }]
  },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

resumeSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Resume', resumeSchema);
