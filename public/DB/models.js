const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    category: { type: String, default: 'General' },
    priority: { type: String, enum: ['normal', 'important', 'urgent'], default: 'normal' },
    authorName: { type: String, default: 'PAROT Admin' },
    authorRole: { type: String, default: 'admin' },
  },
  { timestamps: true }
);

const submissionSchema = new mongoose.Schema(
  {
    studentEmail: { type: String, required: true },
    studentName: { type: String, required: true },
    fileName: { type: String, required: true },
    fileUrl: { type: String, required: true },
    notes: { type: String, default: '' },
    status: { type: String, default: 'Submitted' },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const assignmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    subject: { type: String, required: true },
    description: { type: String, default: '' },
    dueDate: { type: String, default: 'Next Week' },
    fileName: { type: String, default: 'parotpdf.pdf' },
    fileUrl: { type: String, default: 'files/parotpdf.pdf' },
    createdBy: { type: String, default: 'Instructor' },
    submissions: [submissionSchema],
  },
  { timestamps: true }
);

const gradeSchema = new mongoose.Schema(
  {
    studentEmail: { type: String, required: true, lowercase: true, trim: true },
    studentName: { type: String, required: true },
    subject: { type: String, required: true },
    assessment: { type: String, required: true },
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true, default: 100 },
    feedback: { type: String, default: '' },
    gradedBy: { type: String, default: 'Instructor' },
  },
  { timestamps: true }
);

const reportSchema = new mongoose.Schema(
  {
    studentName: { type: String, required: true, trim: true },
    teacherName: { type: String, required: true, trim: true },
    subject: { type: String, default: 'General' },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Open', 'In Review', 'Resolved'], default: 'Open' },
    createdBy: { type: String, default: 'User' },
  },
  { timestamps: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    studentId: { type: String, required: true, trim: true },
    studentName: { type: String, required: true, trim: true },
    studentEmail: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true, trim: true },
    sessionDate: { type: String, required: true },
    status: { type: String, enum: ['Present', 'Late', 'Excused', 'Absent'], default: 'Present' },
    method: { type: String, enum: ['QR-Scan', 'Manual', 'Self-Verify'], default: 'QR-Scan' },
    scannedBy: { type: String, default: 'Instructor' },
    scannedByEmail: { type: String, default: '' },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracyMeters: { type: Number, default: null },
      label: { type: String, default: '' },
      distanceMeters: { type: Number, default: null },
    },
  },
  { timestamps: true }
);

const Announcement = mongoose.model('Announcement', announcementSchema);
const Assignment = mongoose.model('Assignment', assignmentSchema);
const Grade = mongoose.model('Grade', gradeSchema);
const Report = mongoose.model('Report', reportSchema);
const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = {
  Announcement,
  Assignment,
  Grade,
  Report,
  Attendance,
};
