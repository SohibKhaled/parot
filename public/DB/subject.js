const mongoose = require('mongoose');

const materialSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    type: { type: String, default: 'document' },
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    uploadedBy: { type: String, default: 'Instructor' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const subjectSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
    },
    code: {
      type: String,
      default: 'GEN-101',
    },
    description: {
      type: String,
      default: '',
    },
    teacherName: {
      type: String,
      default: 'Faculty Staff',
    },
    image: {
      type: String,
      default: 'assets/img/programming.png',
    },
    hour_per_day: {
      type: String,
      required: false,
    },
    materials: [materialSchema],
  },
  {
    timestamps: true,
    strict: false,
  }
);

const Subject = mongoose.model('subject', subjectSchema);

module.exports = Subject;
