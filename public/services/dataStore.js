const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

const Student = require('../DB/student');
const Table = require('../DB/table');
const Subject = require('../DB/subject');
const { Announcement, Assignment, Grade, Report, Attendance } = require('../DB/models');

const LOCAL_DB_PATH = path.join(__dirname, '..', 'data', 'local-db.json');

let dbConnected = false;
let storageMode = 'initializing';

function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plainPassword, storedPassword) {
  if (!storedPassword) return false;
  if (storedPassword.startsWith('scrypt:')) {
    const parts = storedPassword.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(String(plainPassword), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  // Legacy plaintext compatibility for pre-existing MongoDB users
  return String(plainPassword) === String(storedPassword);
}

function getSeedData() {
  return {
    students: [
      {
        _id: 'stu-demo-1',
        id: '201901116',
        name: 'Sohib Khaled',
        email: 'student@parot.edu',
        password: hashPassword('123456'),
        userType: 'student',
        department: 'Computer Science & AI',
        university: 'Pharos University',
        phone: '+201557527365',
        bio: 'Senior CS student & PAROT co-builder.',
        avatar: '/sohib.jpeg',
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'tch-demo-1',
        id: 'T-1001',
        name: 'Dr. Ahmed Tawfik',
        email: 'teacher@parot.edu',
        password: hashPassword('123456'),
        userType: 'teacher',
        department: 'Software Engineering',
        university: 'Pharos University',
        phone: '+201000000001',
        bio: 'Faculty Lead for Algorithms & Web Engineering.',
        avatar: '/PLogo.png',
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'adm-demo-1',
        id: 'A-0001',
        name: 'PAROT Admin',
        email: 'admin@parot.edu',
        password: hashPassword('123456'),
        userType: 'admin',
        department: 'Academic Operations',
        university: 'Pharos University',
        phone: '+201000000000',
        bio: 'System Administrator for PAROT Educational Suite.',
        avatar: '/PLogo.png',
        createdAt: new Date().toISOString(),
      },
    ],
    table: [
      { _id: 'tbl-1', index: 1, Sname: 'Mathematics II', Short: 'Math', Sid: 'MTH-201', Day: 'sunday', Time: 9, teacherName: 'Dr. Hany Mansour', room: 'Hall A1' },
      { _id: 'tbl-2', index: 2, Sname: 'Programming (1)', Short: 'Prog', Sid: 'CS-101', Day: 'monday', Time: 10, teacherName: 'Dr. Ahmed Tawfik', room: 'Lab C3' },
      { _id: 'tbl-3', index: 3, Sname: 'English Academic', Short: 'Eng', Sid: 'ENG-102', Day: 'tuesday', Time: 11, teacherName: 'Prof. Nadia Adel', room: 'Hall B2' },
      { _id: 'tbl-4', index: 4, Sname: 'Arabic Literature', Short: 'Arab', Sid: 'ARB-101', Day: 'wednesday', Time: 12, teacherName: 'Dr. Khaled Salem', room: 'Hall A4' },
      { _id: 'tbl-5', index: 5, Sname: 'Data Structures', Short: 'DS', Sid: 'CS-202', Day: 'thursday', Time: 10, teacherName: 'Dr. Ahmed Tawfik', room: 'Lab C1' },
      { _id: 'tbl-6', index: 6, Sname: 'AI Fundamentals', Short: 'AI', Sid: 'AI-301', Day: 'sunday', Time: 13, teacherName: 'Dr. Sara Nabil', room: 'Smart Lab' },
    ],
    subjects: [
      {
        _id: 'sub-math',
        slug: 'math',
        name: 'Math',
        code: 'MTH-201',
        description: 'Linear algebra, calculus applications, and discrete structures for computing.',
        teacherName: 'Dr. Hany Mansour',
        image: 'assets/img/math.jpg',
        hour_per_day: '2',
        materials: [
          { _id: 'mat-1', title: 'Lecture 1 - Matrices & Determinants', type: 'pdf', fileName: 'parotpdf.pdf', fileUrl: 'files/parotpdf.pdf', uploadedBy: 'Dr. Hany Mansour', uploadedAt: new Date().toISOString() },
          { _id: 'mat-2', title: 'Formula Sheet & Practice Dataset', type: 'excel', fileName: 'data.xlsx', fileUrl: 'files/data.xlsx', uploadedBy: 'Dr. Hany Mansour', uploadedAt: new Date().toISOString() },
        ],
      },
      {
        _id: 'sub-english',
        slug: 'english',
        name: 'English',
        code: 'ENG-102',
        description: 'Technical communication, academic writing, and presentation fluency.',
        teacherName: 'Prof. Nadia Adel',
        image: 'assets/img/english.jpg',
        hour_per_day: '2',
        materials: [
          { _id: 'mat-3', title: 'Technical Writing Guide', type: 'pdf', fileName: 'parotpdf.pdf', fileUrl: 'files/parotpdf.pdf', uploadedBy: 'Prof. Nadia Adel', uploadedAt: new Date().toISOString() },
        ],
      },
      {
        _id: 'sub-arabic',
        slug: 'arabic',
        name: 'Arabic',
        code: 'ARB-101',
        description: 'Arabic rhetoric, technical terminology, and clear written expression.',
        teacherName: 'Dr. Khaled Salem',
        image: 'assets/img/arabic.jpg',
        hour_per_day: '1.5',
        materials: [
          { _id: 'mat-4', title: 'Course Syllabus & Readings', type: 'pdf', fileName: 'parotpdf.pdf', fileUrl: 'files/parotpdf.pdf', uploadedBy: 'Dr. Khaled Salem', uploadedAt: new Date().toISOString() },
        ],
      },
      {
        _id: 'sub-programming',
        slug: 'programming',
        name: 'Programming (1)',
        code: 'CS-101',
        description: 'Problem solving, JavaScript/Node.js fundamentals, data structures, and web apps.',
        teacherName: 'Dr. Ahmed Tawfik',
        image: 'assets/img/programming.png',
        hour_per_day: '3',
        materials: [
          { _id: 'mat-5', title: 'Web & Backend Architecture Slides', type: 'pdf', fileName: 'parotpdf.pdf', fileUrl: 'files/parotpdf.pdf', uploadedBy: 'Dr. Ahmed Tawfik', uploadedAt: new Date().toISOString() },
          { _id: 'mat-6', title: 'HTML Reference Visual', type: 'image', fileName: 'htmlcode.png', fileUrl: 'files/htmlcode.png', uploadedBy: 'Dr. Ahmed Tawfik', uploadedAt: new Date().toISOString() },
        ],
      },
    ],
    announcements: [
      {
        _id: 'ann-1',
        title: 'Quiz - Math (Chapter 1)',
        message: 'You have an upcoming Mathematics quiz on Chapter 1 in two weeks. Check Study Tools to prepare!',
        category: 'Quiz',
        priority: 'important',
        authorName: 'Dr. Hany Mansour',
        authorRole: 'teacher',
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'ann-2',
        title: 'Lecture Update - Arabic',
        message: 'Next week’s Arabic lecture will be held as an online interactive session via PAROT Live Rooms.',
        category: 'Schedule',
        priority: 'normal',
        authorName: 'Dr. Khaled Salem',
        authorRole: 'teacher',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        _id: 'ann-3',
        title: 'PAROT v2.0 Platform Upgrade',
        message: 'Welcome to the upgraded PAROT platform! Profiles, quizzes, live attendance, AI tutor, and keep-alive uptime are now active.',
        category: 'System',
        priority: 'urgent',
        authorName: 'PAROT Admin',
        authorRole: 'admin',
        createdAt: new Date(Date.now() - 172800000).toISOString(),
      },
    ],
    assignments: [
      {
        _id: 'asg-1',
        title: 'Linear Algebra Problem Set #1',
        subject: 'Math',
        description: 'Solve exercises 1-10 in the attached workbook and upload your solution sheet.',
        dueDate: '2026-12-10',
        fileName: 'data.xlsx',
        fileUrl: 'files/data.xlsx',
        createdBy: 'Dr. Hany Mansour',
        submissions: [],
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'asg-2',
        title: 'Arabic Technical Essay',
        subject: 'Arabic',
        description: 'Write a 500-word summary based on the attached PAROT reference document.',
        dueDate: '2026-12-14',
        fileName: 'parotpdf.pdf',
        fileUrl: 'files/parotpdf.pdf',
        createdBy: 'Dr. Khaled Salem',
        submissions: [],
        createdAt: new Date(Date.now() - 43200000).toISOString(),
      },
      {
        _id: 'asg-3',
        title: 'REST API & Express Mini Project',
        subject: 'Programming (1)',
        description: 'Build a clean Express.js endpoint with validation and error handling.',
        dueDate: '2026-12-18',
        fileName: 'parotpdf.pdf',
        fileUrl: 'files/parotpdf.pdf',
        createdBy: 'Dr. Ahmed Tawfik',
        submissions: [],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    grades: [
      {
        _id: 'grd-1',
        studentEmail: 'student@parot.edu',
        studentName: 'Sohib Khaled',
        subject: 'Programming (1)',
        assessment: 'Midterm Exam',
        score: 19,
        maxScore: 20,
        feedback: 'Excellent problem-solving and clean structure.',
        gradedBy: 'Dr. Ahmed Tawfik',
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'grd-2',
        studentEmail: 'student@parot.edu',
        studentName: 'Sohib Khaled',
        subject: 'English',
        assessment: 'Presentation & Essay',
        score: 26,
        maxScore: 30,
        feedback: 'Strong delivery and clear vocabulary.',
        gradedBy: 'Prof. Nadia Adel',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        _id: 'grd-3',
        studentEmail: 'student@parot.edu',
        studentName: 'Sohib Khaled',
        subject: 'Math',
        assessment: 'Quiz 1',
        score: 18,
        maxScore: 20,
        feedback: 'Great work on matrix transformations.',
        gradedBy: 'Dr. Hany Mansour',
        createdAt: new Date(Date.now() - 172800000).toISOString(),
      },
      {
        _id: 'grd-4',
        studentEmail: 'student@parot.edu',
        studentName: 'Sohib Khaled',
        subject: 'Arabic',
        assessment: 'Midterm Exam',
        score: 24,
        maxScore: 30,
        feedback: 'Good comprehension; review grammar section 3.',
        gradedBy: 'Dr. Khaled Salem',
        createdAt: new Date(Date.now() - 259200000).toISOString(),
      },
    ],
    reports: [
      {
        _id: 'rep-1',
        studentName: 'Sohib Khaled',
        teacherName: 'Dr. Ahmed Tawfik',
        subject: 'Programming (1)',
        message: 'Student demonstrated outstanding leadership during the collaborative whiteboard session.',
        status: 'Reviewed',
        createdBy: 'teacher@parot.edu',
        createdAt: new Date().toISOString(),
      },
    ],
    attendance: [
      {
        _id: 'att-1',
        studentId: '201901116',
        studentName: 'Sohib Khaled',
        studentEmail: 'student@parot.edu',
        subject: 'Programming (1)',
        sessionDate: new Date().toISOString().slice(0, 10),
        status: 'Present',
        method: 'QR-Scan',
        scannedBy: 'Dr. Ahmed Tawfik',
        scannedByEmail: 'teacher@parot.edu',
        location: { lat: 31.2456, lng: 29.9665, accuracyMeters: 15, label: 'Lab C3 - Pharos Campus', distanceMeters: 12 },
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

let localDbCache = null;

function readLocalDb() {
  if (localDbCache) return localDbCache;
  try {
    if (!fs.existsSync(LOCAL_DB_PATH)) {
      fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
      const seed = getSeedData();
      fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
      localDbCache = seed;
      return localDbCache;
    }
    const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const seed = getSeedData();
    localDbCache = {
      students: parsed.students || seed.students,
      table: parsed.table || seed.table,
      subjects: parsed.subjects || seed.subjects,
      announcements: parsed.announcements || seed.announcements,
      assignments: parsed.assignments || seed.assignments,
      grades: parsed.grades || seed.grades,
      reports: parsed.reports || seed.reports,
      attendance: parsed.attendance || seed.attendance,
    };
    return localDbCache;
  } catch (err) {
    console.warn('[DataStore] Local DB read error, using fresh seed:', err.message);
    localDbCache = getSeedData();
    return localDbCache;
  }
}

function writeLocalDb(data) {
  localDbCache = data;
  fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function isMongoReady() {
  return dbConnected && mongoose.connection.readyState === 1;
}

async function seedMongoIfEmpty() {
  const seed = getSeedData();

  // Seed demo users if none of them exist (or if collection is empty)
  for (const demoUser of seed.students) {
    const existing = await Student.findOne({ email: demoUser.email }).lean();
    if (!existing) {
      await Student.create({
        email: demoUser.email,
        name: demoUser.name,
        password: demoUser.password,
        id: demoUser.id,
        userType: demoUser.userType,
        department: demoUser.department,
        university: demoUser.university,
        phone: demoUser.phone,
        bio: demoUser.bio,
        avatar: demoUser.avatar,
      });
    }
  }

  if ((await Table.countDocuments()) === 0) {
    await Table.insertMany(seed.table.map(({ _id, ...rest }) => rest));
  }
  if ((await Subject.countDocuments()) === 0) {
    await Subject.insertMany(seed.subjects.map(({ _id, materials, ...rest }) => ({
      ...rest,
      materials: (materials || []).map(({ _id: mid, ...m }) => m),
    })));
  }
  if ((await Announcement.countDocuments()) === 0) {
    await Announcement.insertMany(seed.announcements.map(({ _id, ...rest }) => rest));
  }
  if ((await Assignment.countDocuments()) === 0) {
    await Assignment.insertMany(seed.assignments.map(({ _id, ...rest }) => rest));
  }
  if ((await Grade.countDocuments()) === 0) {
    await Grade.insertMany(seed.grades.map(({ _id, ...rest }) => rest));
  }
  if ((await Report.countDocuments()) === 0) {
    await Report.insertMany(seed.reports.map(({ _id, ...rest }) => rest));
  }
  if ((await Attendance.countDocuments()) === 0) {
    await Attendance.insertMany(seed.attendance.map(({ _id, ...rest }) => rest));
  }
}

async function initDatabase() {
  // Ensure local store file is ready regardless of Mongo status
  readLocalDb();

  if (!process.env.DB_KEY) {
    dbConnected = false;
    storageMode = 'local-json';
    console.log('[DataStore] No DB_KEY set; running in resilient local-json mode');
    return { mode: storageMode, connected: false };
  }

  // Disable buffering so Mongo queries fail fast instead of hanging 10-30s on disconnects
  mongoose.set('bufferCommands', false);

  mongoose.connection.on('disconnected', () => {
    dbConnected = false;
    storageMode = 'local-fallback';
  });
  mongoose.connection.on('reconnected', () => {
    dbConnected = true;
    storageMode = 'mongodb';
  });

  try {
    await mongoose.connect(process.env.DB_KEY, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500,
      socketTimeoutMS: 8000,
    });
    dbConnected = true;
    storageMode = 'mongodb';
    console.log('[DataStore] Connected to MongoDB!');
    try {
      await seedMongoIfEmpty();
    } catch (seedErr) {
      console.warn('[DataStore] MongoDB seed notice:', seedErr.message);
    }
    return { mode: storageMode, connected: true };
  } catch (err) {
    dbConnected = false;
    storageMode = 'local-fallback';
    console.warn(`[DataStore] MongoDB unavailable (${err.message}). Using local-json fallback seamlessly.`);
    return { mode: storageMode, connected: false, error: err.message };
  }
}

function getStorageStatus() {
  return {
    mode: isMongoReady() ? 'mongodb' : storageMode === 'local-json' ? 'local-json' : 'local-fallback',
    mongoConnected: isMongoReady(),
  };
}

function sanitizeUser(userDoc) {
  if (!userDoc) return null;
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  delete obj.hash;
  delete obj.salt;
  if (!obj.userType) obj.userType = 'student';
  if (!obj.name) obj.name = obj.email ? obj.email.split('@')[0] : 'PAROT User';
  return obj;
}

function genId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

// --- Users / Auth ---
async function findUserByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  if (isMongoReady()) {
    return await Student.findOne({ email: new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).lean();
  }
  const db = readLocalDb();
  return db.students.find((s) => (s.email || '').toLowerCase() === normalized) || null;
}

async function findUserById(id) {
  if (!id) return null;
  if (isMongoReady()) {
    if (mongoose.Types.ObjectId.isValid(id)) {
      const byOid = await Student.findById(id).lean();
      if (byOid) return byOid;
    }
    return await Student.findOne({ id: String(id) }).lean();
  }
  const db = readLocalDb();
  return db.students.find((s) => String(s._id) === String(id) || String(s.id) === String(id)) || null;
}

async function listUsers() {
  if (isMongoReady()) {
    const users = await Student.find().sort({ createdAt: -1 }).lean();
    return users.map(sanitizeUser);
  }
  const db = readLocalDb();
  return db.students.map(sanitizeUser);
}

async function authenticateUser(email, password) {
  const user = await findUserByEmail(email);
  if (!user) return { ok: false, reason: 'not_found', message: 'No account found with that email address.' };
  const valid = verifyPassword(password, user.password);
  if (!valid) return { ok: false, reason: 'invalid_password', message: 'Incorrect password. Please try again.' };
  return { ok: true, user: sanitizeUser(user) };
}

async function createUser({ name, email, password, userType = 'student', department, university, phone }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const allowedRoles = ['student', 'teacher', 'admin'];
  const role = allowedRoles.includes(userType) ? userType : 'student';
  const hashedPassword = hashPassword(password);
  const generatedCode = `${role === 'teacher' ? 'T' : role === 'admin' ? 'A' : 'S'}-${Math.floor(1000 + Math.random() * 9000)}`;

  if (isMongoReady()) {
    const created = await Student.create({
      name: String(name || normalizedEmail.split('@')[0]).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      id: generatedCode,
      userType: role,
      department: department || 'Computer Science',
      university: university || 'Pharos University',
      phone: phone || '+201557527365',
      bio: `PAROT ${role} account`,
      avatar: role === 'student' ? '/sohib.jpeg' : '/PLogo.png',
    });
    return sanitizeUser(created);
  }

  const db = readLocalDb();
  const newUser = {
    _id: genId('usr'),
    id: generatedCode,
    name: String(name || normalizedEmail.split('@')[0]).trim(),
    email: normalizedEmail,
    password: hashedPassword,
    userType: role,
    department: department || 'Computer Science',
    university: university || 'Pharos University',
    phone: phone || '+201557527365',
    bio: `PAROT ${role} account`,
    avatar: role === 'student' ? '/sohib.jpeg' : '/PLogo.png',
    createdAt: new Date().toISOString(),
  };
  db.students.push(newUser);
  writeLocalDb(db);
  return sanitizeUser(newUser);
}

async function updateUserProfile(email, updates) {
  const normalized = String(email || '').trim().toLowerCase();
  const allowed = {};
  if (updates.name) allowed.name = String(updates.name).trim();
  if (updates.department !== undefined) allowed.department = String(updates.department).trim();
  if (updates.university !== undefined) allowed.university = String(updates.university).trim();
  if (updates.phone !== undefined) allowed.phone = String(updates.phone).trim();
  if (updates.bio !== undefined) allowed.bio = String(updates.bio).trim();
  if (updates.newPassword && updates.newPassword.length >= 4) {
    allowed.password = hashPassword(updates.newPassword);
  }

  if (isMongoReady()) {
    const updated = await Student.findOneAndUpdate(
      { email: new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      { $set: allowed },
      { new: true }
    ).lean();
    return sanitizeUser(updated);
  }

  const db = readLocalDb();
  const idx = db.students.findIndex((s) => (s.email || '').toLowerCase() === normalized);
  if (idx === -1) return null;
  db.students[idx] = { ...db.students[idx], ...allowed, updatedAt: new Date().toISOString() };
  writeLocalDb(db);
  return sanitizeUser(db.students[idx]);
}

async function updateUserRole(userId, newRole) {
  if (!['student', 'teacher', 'admin'].includes(newRole)) throw new Error('Invalid role');
  if (isMongoReady()) {
    const updated = await Student.findByIdAndUpdate(userId, { $set: { userType: newRole } }, { new: true }).lean();
    return sanitizeUser(updated);
  }
  const db = readLocalDb();
  const idx = db.students.findIndex((s) => String(s._id) === String(userId) || String(s.id) === String(userId));
  if (idx === -1) return null;
  db.students[idx].userType = newRole;
  writeLocalDb(db);
  return sanitizeUser(db.students[idx]);
}

async function resetPasswordByEmail(email, newPassword) {
  const user = await findUserByEmail(email);
  if (!user) return null;
  return await updateUserProfile(email, { newPassword });
}

// --- Schedule Table ---
async function getTable() {
  if (isMongoReady()) {
    return await Table.find().sort({ index: 1 }).lean();
  }
  const db = readLocalDb();
  return db.table;
}

async function addScheduleEntry({ Sname, Sid, Day, Time, Short, teacherName, room }) {
  const dayNorm = String(Day || 'sunday').toLowerCase();
  const timeNum = Number(Time) || 9;
  const shortCode = Short || String(Sname).slice(0, 4);

  if (isMongoReady()) {
    const count = await Table.countDocuments();
    return await Table.create({
      Sname,
      Sid: Sid || `SUB-${count + 101}`,
      Day: dayNorm,
      Time: timeNum,
      Short: shortCode,
      index: count + 1,
      teacherName: teacherName || 'Faculty Staff',
      room: room || 'Hall A1',
    });
  }

  const db = readLocalDb();
  const entry = {
    _id: genId('tbl'),
    index: db.table.length + 1,
    Sname,
    Sid: Sid || `SUB-${db.table.length + 101}`,
    Day: dayNorm,
    Time: timeNum,
    Short: shortCode,
    teacherName: teacherName || 'Faculty Staff',
    room: room || 'Hall A1',
  };
  db.table.push(entry);
  writeLocalDb(db);
  return entry;
}

async function randomizeScheduleTimes() {
  const slots = [8, 9, 10, 11, 12, 13, 14];
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'];

  if (isMongoReady()) {
    const items = await Table.find();
    for (let i = 0; i < items.length; i++) {
      items[i].Time = slots[Math.floor(Math.random() * slots.length)];
      items[i].Day = days[i % days.length];
      await items[i].save();
    }
    return items;
  }

  const db = readLocalDb();
  db.table = db.table.map((item, idx) => ({
    ...item,
    Time: slots[Math.floor(Math.random() * slots.length)],
    Day: days[idx % days.length],
  }));
  writeLocalDb(db);
  return db.table;
}

async function deleteScheduleEntry(id) {
  if (isMongoReady()) {
    await Table.findByIdAndDelete(id);
    return true;
  }
  const db = readLocalDb();
  db.table = db.table.filter((t) => String(t._id) !== String(id));
  writeLocalDb(db);
  return true;
}

// --- Subjects & Materials ---
async function getSubjects() {
  if (isMongoReady()) {
    return await Subject.find().lean();
  }
  const db = readLocalDb();
  return db.subjects;
}

async function getSubjectBySlug(slug) {
  const norm = String(slug || '').trim().toLowerCase();
  const all = await getSubjects();
  if (!norm) return all[0] || null;
  return (
    all.find(
      (s) =>
        (s.slug && s.slug.toLowerCase() === norm) ||
        (s.name && s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm.replace(/[^a-z0-9]/g, ''))
    ) || all[0] || null
  );
}

async function createSubject({ name, code, description, teacherName, image }) {
  const slug = String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (isMongoReady()) {
    return await Subject.create({
      slug,
      name,
      code: code || 'NEW-101',
      description: description || `Course materials and lectures for ${name}.`,
      teacherName: teacherName || 'Faculty Staff',
      image: image || 'assets/img/programming.png',
      materials: [],
    });
  }
  const db = readLocalDb();
  const item = {
    _id: genId('sub'),
    slug,
    name,
    code: code || 'NEW-101',
    description: description || `Course materials and lectures for ${name}.`,
    teacherName: teacherName || 'Faculty Staff',
    image: image || 'assets/img/programming.png',
    materials: [],
  };
  db.subjects.push(item);
  writeLocalDb(db);
  return item;
}

async function addSubjectMaterial(slug, material) {
  const norm = String(slug || 'math').toLowerCase();
  if (isMongoReady()) {
    let subj = await Subject.findOne({ slug: norm });
    if (!subj) subj = await Subject.findOne();
    if (!subj) return null;
    subj.materials = subj.materials || [];
    subj.materials.unshift({
      title: material.title,
      type: material.type || 'document',
      fileName: material.fileName,
      fileUrl: material.fileUrl,
      uploadedBy: material.uploadedBy || 'Instructor',
      uploadedAt: new Date(),
    });
    await subj.save();
    return subj;
  }
  const db = readLocalDb();
  let subj = db.subjects.find((s) => s.slug === norm) || db.subjects[0];
  if (!subj) return null;
  subj.materials = subj.materials || [];
  subj.materials.unshift({
    _id: genId('mat'),
    ...material,
    uploadedAt: new Date().toISOString(),
  });
  writeLocalDb(db);
  return subj;
}

// --- Announcements ---
async function getAnnouncements() {
  if (isMongoReady()) {
    return await Announcement.find().sort({ createdAt: -1 }).lean();
  }
  const db = readLocalDb();
  return [...db.announcements].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function createAnnouncement({ title, message, category, priority, authorName, authorRole }) {
  if (isMongoReady()) {
    return await Announcement.create({ title, message, category, priority, authorName, authorRole });
  }
  const db = readLocalDb();
  const item = {
    _id: genId('ann'),
    title,
    message,
    category: category || 'General',
    priority: priority || 'normal',
    authorName: authorName || 'Admin',
    authorRole: authorRole || 'admin',
    createdAt: new Date().toISOString(),
  };
  db.announcements.unshift(item);
  writeLocalDb(db);
  return item;
}

async function deleteAnnouncement(id) {
  if (isMongoReady()) {
    await Announcement.findByIdAndDelete(id);
    return true;
  }
  const db = readLocalDb();
  db.announcements = db.announcements.filter((a) => String(a._id) !== String(id));
  writeLocalDb(db);
  return true;
}

// --- Assignments ---
async function getAssignments() {
  if (isMongoReady()) {
    return await Assignment.find().sort({ createdAt: -1 }).lean();
  }
  const db = readLocalDb();
  return [...db.assignments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function createAssignment({ title, subject, description, dueDate, fileName, fileUrl, createdBy }) {
  if (isMongoReady()) {
    return await Assignment.create({ title, subject, description, dueDate, fileName, fileUrl, createdBy, submissions: [] });
  }
  const db = readLocalDb();
  const item = {
    _id: genId('asg'),
    title,
    subject,
    description: description || '',
    dueDate: dueDate || 'Next Week',
    fileName: fileName || 'parotpdf.pdf',
    fileUrl: fileUrl || 'files/parotpdf.pdf',
    createdBy: createdBy || 'Instructor',
    submissions: [],
    createdAt: new Date().toISOString(),
  };
  db.assignments.unshift(item);
  writeLocalDb(db);
  return item;
}

async function submitAssignment(assignmentId, submission) {
  if (isMongoReady()) {
    const asg = await Assignment.findById(assignmentId);
    if (!asg) return null;
    asg.submissions.push({
      ...submission,
      status: 'Submitted',
      submittedAt: new Date(),
    });
    await asg.save();
    return asg;
  }
  const db = readLocalDb();
  const asg = db.assignments.find((a) => String(a._id) === String(assignmentId));
  if (!asg) return null;
  asg.submissions = asg.submissions || [];
  asg.submissions.push({
    _id: genId('subm'),
    ...submission,
    status: 'Submitted',
    submittedAt: new Date().toISOString(),
  });
  writeLocalDb(db);
  return asg;
}

// --- Grades ---
async function getGrades(user) {
  const isStaff = user && (user.userType === 'teacher' || user.userType === 'admin');
  if (isMongoReady()) {
    const query = isStaff ? {} : { studentEmail: (user.email || '').toLowerCase() };
    const list = await Grade.find(query).sort({ createdAt: -1 }).lean();
    // If a newly registered student has no grades yet, return empty list cleanly
    return list;
  }
  const db = readLocalDb();
  const list = isStaff
    ? db.grades
    : db.grades.filter((g) => (g.studentEmail || '').toLowerCase() === (user.email || '').toLowerCase());
  return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function addGrade({ studentEmail, studentName, subject, assessment, score, maxScore, feedback, gradedBy }) {
  const payload = {
    studentEmail: String(studentEmail).trim().toLowerCase(),
    studentName: String(studentName || studentEmail).trim(),
    subject: String(subject).trim(),
    assessment: String(assessment).trim(),
    score: Number(score) || 0,
    maxScore: Number(maxScore) || 100,
    feedback: String(feedback || '').trim(),
    gradedBy: String(gradedBy || 'Instructor').trim(),
  };

  if (isMongoReady()) {
    return await Grade.create(payload);
  }
  const db = readLocalDb();
  const item = {
    _id: genId('grd'),
    ...payload,
    createdAt: new Date().toISOString(),
  };
  db.grades.unshift(item);
  writeLocalDb(db);
  return item;
}

// --- Reports ---
async function getReports() {
  if (isMongoReady()) {
    return await Report.find().sort({ createdAt: -1 }).lean();
  }
  const db = readLocalDb();
  return [...db.reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function createReport({ studentName, teacherName, subject, message, createdBy }) {
  if (isMongoReady()) {
    return await Report.create({ studentName, teacherName, subject, message, createdBy, status: 'Open' });
  }
  const db = readLocalDb();
  const item = {
    _id: genId('rep'),
    studentName,
    teacherName,
    subject: subject || 'General',
    message,
    status: 'Open',
    createdBy: createdBy || 'User',
    createdAt: new Date().toISOString(),
  };
  db.reports.unshift(item);
  writeLocalDb(db);
  return item;
}

async function updateReportStatus(id, status) {
  if (!['Open', 'In Review', 'Resolved'].includes(status)) return null;
  if (isMongoReady()) {
    return await Report.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean();
  }
  const db = readLocalDb();
  const idx = db.reports.findIndex((r) => String(r._id) === String(id));
  if (idx === -1) return null;
  db.reports[idx].status = status;
  writeLocalDb(db);
  return db.reports[idx];
}

// --- Attendance ---
async function getAttendanceRecords(user, filters = {}) {
  const isStaff = user && (user.userType === 'teacher' || user.userType === 'admin');
  const subjectFilter = filters.subject ? String(filters.subject).trim().toLowerCase() : '';
  const dateFilter = filters.sessionDate ? String(filters.sessionDate).trim() : '';

  let list = [];
  if (isMongoReady()) {
    const query = {};
    if (!isStaff && user?.email) query.studentEmail = user.email.toLowerCase();
    if (dateFilter) query.sessionDate = dateFilter;
    list = await Attendance.find(query).sort({ createdAt: -1 }).lean();
  } else {
    const db = readLocalDb();
    list = [...(db.attendance || [])];
    if (!isStaff && user?.email) {
      list = list.filter((a) => (a.studentEmail || '').toLowerCase() === user.email.toLowerCase());
    }
    if (dateFilter) {
      list = list.filter((a) => a.sessionDate === dateFilter);
    }
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  if (subjectFilter && subjectFilter !== 'all') {
    list = list.filter((a) => (a.subject || '').toLowerCase() === subjectFilter);
  }
  return list;
}

async function markAttendance({
  studentId,
  studentName,
  studentEmail,
  subject,
  sessionDate,
  status = 'Present',
  method = 'QR-Scan',
  scannedBy,
  scannedByEmail,
  location = {},
}) {
  const cleanDate = String(sessionDate || new Date().toISOString().slice(0, 10)).trim();
  const cleanSubject = String(subject || 'General Lecture').trim();
  const cleanEmail = String(studentEmail || '').trim().toLowerCase();
  const cleanId = String(studentId || '').trim();
  const validStatus = ['Present', 'Late', 'Excused', 'Absent'].includes(status) ? status : 'Present';

  const locObj = {
    lat: location.lat !== undefined && location.lat !== null && location.lat !== '' ? Number(location.lat) : null,
    lng: location.lng !== undefined && location.lng !== null && location.lng !== '' ? Number(location.lng) : null,
    accuracyMeters:
      location.accuracyMeters !== undefined && location.accuracyMeters !== null && location.accuracyMeters !== ''
        ? Math.round(Number(location.accuracyMeters))
        : null,
    label: String(location.label || '').trim(),
    distanceMeters:
      location.distanceMeters !== undefined && location.distanceMeters !== null && location.distanceMeters !== ''
        ? Math.round(Number(location.distanceMeters))
        : null,
  };

  if (isMongoReady()) {
    const existing = await Attendance.findOne({
      studentEmail: cleanEmail,
      subject: cleanSubject,
      sessionDate: cleanDate,
    });
    if (existing) {
      existing.status = validStatus;
      existing.method = method;
      existing.scannedBy = scannedBy || existing.scannedBy;
      existing.scannedByEmail = scannedByEmail || existing.scannedByEmail;
      if (locObj.lat !== null || locObj.label) existing.location = locObj;
      await existing.save();
      return { record: existing.toObject(), alreadyMarked: true };
    }
    const created = await Attendance.create({
      studentId: cleanId,
      studentName: String(studentName || cleanEmail).trim(),
      studentEmail: cleanEmail,
      subject: cleanSubject,
      sessionDate: cleanDate,
      status: validStatus,
      method,
      scannedBy: scannedBy || 'Instructor',
      scannedByEmail: scannedByEmail || '',
      location: locObj,
    });
    return { record: created.toObject(), alreadyMarked: false };
  }

  const db = readLocalDb();
  db.attendance = db.attendance || [];
  const existingIdx = db.attendance.findIndex(
    (a) =>
      ((a.studentEmail || '').toLowerCase() === cleanEmail || String(a.studentId) === cleanId) &&
      (a.subject || '').toLowerCase() === cleanSubject.toLowerCase() &&
      a.sessionDate === cleanDate
  );

  if (existingIdx !== -1) {
    db.attendance[existingIdx].status = validStatus;
    db.attendance[existingIdx].method = method;
    db.attendance[existingIdx].scannedBy = scannedBy || db.attendance[existingIdx].scannedBy;
    db.attendance[existingIdx].scannedByEmail = scannedByEmail || db.attendance[existingIdx].scannedByEmail;
    if (locObj.lat !== null || locObj.label) db.attendance[existingIdx].location = locObj;
    db.attendance[existingIdx].createdAt = new Date().toISOString();
    writeLocalDb(db);
    return { record: db.attendance[existingIdx], alreadyMarked: true };
  }

  const item = {
    _id: genId('att'),
    studentId: cleanId,
    studentName: String(studentName || cleanEmail).trim(),
    studentEmail: cleanEmail,
    subject: cleanSubject,
    sessionDate: cleanDate,
    status: validStatus,
    method,
    scannedBy: scannedBy || 'Instructor',
    scannedByEmail: scannedByEmail || '',
    location: locObj,
    createdAt: new Date().toISOString(),
  };
  db.attendance.unshift(item);
  writeLocalDb(db);
  return { record: item, alreadyMarked: false };
}

async function deleteAttendanceRecord(id) {
  if (isMongoReady()) {
    await Attendance.findByIdAndDelete(id);
    return true;
  }
  const db = readLocalDb();
  db.attendance = (db.attendance || []).filter((a) => String(a._id) !== String(id));
  writeLocalDb(db);
  return true;
}

module.exports = {
  initDatabase,
  getStorageStatus,
  findUserByEmail,
  findUserById,
  listUsers,
  authenticateUser,
  createUser,
  updateUserProfile,
  updateUserRole,
  resetPasswordByEmail,
  getTable,
  addScheduleEntry,
  randomizeScheduleTimes,
  deleteScheduleEntry,
  getSubjects,
  getSubjectBySlug,
  createSubject,
  addSubjectMaterial,
  getAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
  getAssignments,
  createAssignment,
  submitAssignment,
  getGrades,
  addGrade,
  getReports,
  createReport,
  updateReportStatus,
  getAttendanceRecords,
  markAttendance,
  deleteAttendanceRecord,
  sanitizeUser,
};
