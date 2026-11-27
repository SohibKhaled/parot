const mongoose = require('mongoose');

const tableSchema = new mongoose.Schema(
  {
    Sname: {
      type: String,
      required: true,
    },
    Sid: {
      type: String,
      required: true,
    },
    Time: {
      type: Number,
      required: true,
    },
    Day: {
      type: String,
      required: true,
      lowercase: true,
    },
    Short: {
      type: String,
      required: true,
    },
    index: {
      type: Number,
      required: true,
    },
    teacherName: {
      type: String,
      default: 'Faculty Staff',
    },
    room: {
      type: String,
      default: 'Hall A1',
    },
  },
  {
    timestamps: true,
    strict: false,
  }
);

const Table = mongoose.model('Table', tableSchema);

module.exports = Table;