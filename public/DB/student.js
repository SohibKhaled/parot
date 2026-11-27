const mongoose = require('mongoose');
const Schema = mongoose.Schema;
const passportLocalMongoose = require('passport-local-mongoose');

const studentSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    id: {
      type: String,
      required: true,
    },
    userType: {
      type: String,
      enum: ['student', 'teacher', 'admin'],
      default: 'student',
    },
    department: {
      type: String,
      default: 'Computer Science',
    },
    university: {
      type: String,
      default: 'Pharos University',
    },
    phone: {
      type: String,
      default: '+201557527365',
    },
    bio: {
      type: String,
      default: 'PAROT Educational Platform Member',
    },
    avatar: {
      type: String,
      default: '/sohib.jpeg',
    },
  },
  {
    timestamps: true,
    strict: false,
  }
);

studentSchema.plugin(passportLocalMongoose, {
  usernameField: 'email',
  usernameUnique: false,
});

const Student = mongoose.model('student', studentSchema);
module.exports = Student;
