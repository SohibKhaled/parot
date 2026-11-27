const path = require('path');
const fs = require('fs');
const compression = require('compression');
const http = require('http');
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const moment = require('moment');
const socketio = require('socket.io');
const qr = require('qrcode');
const multer = require('multer');
const requestIp = require('request-ip');
const { google } = require('googleapis');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const dataStore = require('./services/dataStore');
const aiService = require('./services/aiService');
const { signStudentToken, verifyStudentToken, calcDistanceMeters } = require('./services/qrToken');
const { startKeepAlive, getKeepAliveStatus } = require('./services/keepAlive');

const app = express();
const server = http.createServer(app);
const io = socketio(server);
const PORT = process.env.PORT || 3000;

// Render runs behind a reverse proxy
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Gzip compression for HTML, CSS, JS, JSON, SVG
app.use(compression({ threshold: 512 }));

// Block direct static access to server internals & secrets
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (
    p === '/server.js' ||
    p === '/package.json' ||
    p === '/package-lock.json' ||
    p === '/creds.json' ||
    p === '/token.json' ||
    p === '/tailwind.config.js' ||
    p.startsWith('/db/') ||
    p.startsWith('/services/') ||
    p.startsWith('/data/') ||
    p.startsWith('/test/') ||
    p.startsWith('/views/') ||
    p.startsWith('/node_modules/')
  ) {
    return res.status(404).sendFile(path.join(__dirname, '404.html'));
  }
  return next();
});

const ASSET_VERSION = String(Date.now());

// Serve static assets with browser caching BEFORE session & DB middleware
app.use(
  express.static(path.join(__dirname, '.'), {
    index: false,
    etag: true,
    maxAge: '7d',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=300');
      } else if (filePath.endsWith('.css') || filePath.endsWith('.js')) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    },
  })
);

// Core middleware (single session setup)
app.use(cors());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_KEY || 'parot-educational-platform-secret-2024',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

let cachedAnnCount = { val: 3, ts: 0 };

// Inject template locals safely on HTML requests only
app.use(async (req, res, next) => {
  res.locals.user = req.session?.user || null;
  res.locals.currentPath = req.path;
  res.locals.v = ASSET_VERSION;
  if (req.path.startsWith('/api/') || req.path === '/qr' || req.path === '/health' || req.path === '/ping') {
    return next();
  }
  if (Date.now() - cachedAnnCount.ts > 10000) {
    try {
      const anns = await dataStore.getAnnouncements();
      cachedAnnCount = { val: anns.length, ts: Date.now() };
    } catch (e) {}
  }
  res.locals.announcementsCount = cachedAnnCount.val;
  next();
});

// Start DB connection (non-blocking with fast local fallback if Mongo is unreachable)
dataStore.initDatabase().catch((err) => {
  console.warn('[Server] DB init warning:', err.message);
});

// --- Multer file upload configuration ---
const filesDir = path.join(__dirname, 'files');
if (!fs.existsSync(filesDir)) {
  fs.mkdirSync(filesDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (!fs.existsSync(filesDir)) fs.mkdirSync(filesDir, { recursive: true });
    cb(null, filesDir);
  },
  filename: function (req, file, cb) {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    cb(null, safeName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
});

// --- Auth Helpers ---
function isLoggedIn(req, res, next) {
  if (req.session && req.session.isLoggedIn && req.session.user) {
    return next();
  }
  return res.redirect('/login');
}

function isStaff(req, res, next) {
  const role = req.session?.user?.userType;
  if (role === 'teacher' || role === 'admin') return next();
  return res.redirect('/dashboard');
}

function isAdmin(req, res, next) {
  if (req.session?.user?.userType === 'admin') return next();
  return res.redirect('/dashboard');
}

function saveSessionAndRedirect(req, res, targetUrl) {
  req.session.save((err) => {
    if (err) {
      console.error('[Session] Save error:', err);
    }
    res.redirect(targetUrl);
  });
}

// =========================================================
// Health & Render Keep-Alive Endpoints
// =========================================================
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'PAROT Educational Platform',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    storage: dataStore.getStorageStatus(),
    keepAlive: getKeepAliveStatus(),
  });
});

app.get('/ping', (req, res) => {
  res.status(200).send('pong');
});

// =========================================================
// Public Landing & Payment
// =========================================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'landing.html'));
});

app.get(['/Payment', '/payment'], (req, res) => {
  res.sendFile(path.join(__dirname, 'Payment.html'));
});

app.get('/404', (req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

// =========================================================
// Authentication Routes (Login, Demo, Register, Forgot, Logout)
// =========================================================
app.get('/login', (req, res) => {
  if (req.session?.isLoggedIn && req.session?.user) {
    return res.redirect('/dashboard');
  }
  res.render('login', { error: null, success: null, email: '' });
});

async function handleLogin(req, res) {
  try {
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).render('login', {
        error: 'Please enter both email and password.',
        success: null,
        email,
      });
    }

    const authResult = await dataStore.authenticateUser(email, password);
    if (!authResult.ok) {
      return res.status(401).render('login', {
        error: authResult.message,
        success: null,
        email,
      });
    }

    req.session.user = authResult.user;
    req.session.isLoggedIn = true;
    return saveSessionAndRedirect(req, res, '/dashboard');
  } catch (error) {
    console.error('[Auth] Login error:', error);
    return res.status(500).render('login', {
      error: 'Something went wrong while signing in. Please try again.',
      success: null,
      email: req.body?.email || '',
    });
  }
}

app.post('/dashboard', handleLogin);
app.post('/login', handleLogin);

app.get('/demo/:role', async (req, res) => {
  try {
    const role = String(req.params.role || 'student').toLowerCase();
    const demoEmails = {
      student: 'student@parot.edu',
      teacher: 'teacher@parot.edu',
      admin: 'admin@parot.edu',
    };
    const email = demoEmails[role] || demoEmails.student;
    let user = await dataStore.findUserByEmail(email);

    if (!user) {
      user = await dataStore.createUser({
        name: role === 'admin' ? 'PAROT Admin' : role === 'teacher' ? 'Dr. Ahmed Tawfik' : 'Sohib Khaled',
        email,
        password: '123456',
        userType: ['student', 'teacher', 'admin'].includes(role) ? role : 'student',
      });
    }

    req.session.user = dataStore.sanitizeUser(user);
    req.session.isLoggedIn = true;
    return saveSessionAndRedirect(req, res, '/dashboard');
  } catch (err) {
    console.error('[Demo] Login error:', err);
    return res.redirect('/login');
  }
});

app.get('/register', (req, res) => {
  res.render('register', { error: null, success: null, formData: {} });
});

app.post('/register', async (req, res) => {
  try {
    const { name, email, password, confirmPassword, university, department, userType } = req.body;
    const formData = { name, email, university, department };

    if (!name || !email || !password) {
      return res.status(400).render('register', {
        error: 'Name, email, and password are required.',
        success: null,
        formData,
      });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).render('register', {
        error: 'Passwords do not match.',
        success: null,
        formData,
      });
    }

    const isAdminCreating = req.session?.user?.userType === 'admin';
    const assignedRole = isAdminCreating && userType ? userType : 'student';

    const newUser = await dataStore.createUser({
      name,
      email,
      password,
      university,
      department,
      userType: assignedRole,
    });

    if (isAdminCreating) {
      return res.render('register', {
        error: null,
        success: `Account created for ${newUser.name} (${newUser.userType})!`,
        formData: {},
      });
    }

    req.session.user = newUser;
    req.session.isLoggedIn = true;
    return saveSessionAndRedirect(req, res, '/dashboard');
  } catch (err) {
    return res.status(400).render('register', {
      error: err.message || 'Unable to create account.',
      success: null,
      formData: req.body || {},
    });
  }
});

app.get('/forgot', (req, res) => {
  res.render('forgot', { error: null, success: null });
});

app.post('/forgot', async (req, res) => {
  try {
    const { email, newPassword } = req.body;
    if (!email || !newPassword || newPassword.length < 4) {
      return res.status(400).render('forgot', {
        error: 'Provide a valid email and a new password (at least 4 characters).',
        success: null,
      });
    }
    const updated = await dataStore.resetPasswordByEmail(email, newPassword);
    if (!updated) {
      return res.status(404).render('forgot', {
        error: 'No account found with that email address.',
        success: null,
      });
    }
    return res.render('forgot', {
      error: null,
      success: 'Password updated successfully! You can now sign in with your new password.',
    });
  } catch (err) {
    return res.status(500).render('forgot', {
      error: 'Unable to reset password right now.',
      success: null,
    });
  }
});

app.get('/logout', (req, res) => {
  if (req.session) {
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.redirect('/login');
    });
  } else {
    res.redirect('/login');
  }
});

// =========================================================
// Dashboard & QR & Schedule
// =========================================================
app.get('/dashboard', isLoggedIn, async (req, res) => {
  try {
    const [table, subjects, assignments, grades, announcements, attendance] = await Promise.all([
      dataStore.getTable(),
      dataStore.getSubjects(),
      dataStore.getAssignments(),
      dataStore.getGrades(req.session.user),
      dataStore.getAnnouncements(),
      dataStore.getAttendanceRecords(req.session.user),
    ]);

    const totalScore = grades.reduce((s, g) => s + Number(g.score || 0), 0);
    const totalMax = grades.reduce((s, g) => s + Number(g.maxScore || 100), 0);
    const avgPercent = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 90;
    const presentCount = attendance.filter((a) => a.status === 'Present' || a.status === 'Late').length;

    res.render('index', {
      user: req.session.user,
      table,
      grades,
      announcements,
      attendance,
      qrToken: signStudentToken(req.session.user),
      stats: {
        subjectsCount: subjects.length,
        assignmentsCount: assignments.length,
        avgPercent,
        announcementsCount: announcements.length,
        attendanceCount: presentCount,
      },
    });
  } catch (err) {
    console.error('[Dashboard] Render error:', err);
    res.status(500).send('Unable to load dashboard.');
  }
});

const qrCache = new Map();

app.get('/qr', isLoggedIn, async (req, res) => {
  try {
    const u = req.session.user;
    const token = signStudentToken(u);
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const payload = `${baseUrl}/attendance/scan?token=${encodeURIComponent(token)}`;
    let buf = qrCache.get(payload);
    if (!buf) {
      buf = await qr.toBuffer(payload, { width: 240, margin: 1 });
      if (qrCache.size > 500) qrCache.clear();
      qrCache.set(payload, buf);
    }
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'private, max-age=3600');
    res.send(buf);
  } catch (err) {
    res.sendFile(path.join(__dirname, 'qr_test.png'));
  }
});

app.post('/schedule', isLoggedIn, isStaff, async (req, res) => {
  try {
    await dataStore.addScheduleEntry(req.body);
  } catch (err) {
    console.error('[Schedule] Add error:', err.message);
  }
  res.redirect('/dashboard');
});

app.post('/schedule/:id/delete', isLoggedIn, isStaff, async (req, res) => {
  try {
    await dataStore.deleteScheduleEntry(req.params.id);
  } catch (err) {
    console.error('[Schedule] Delete error:', err.message);
  }
  res.redirect('/dashboard');
});

app.get('/runai', isLoggedIn, async (req, res) => {
  try {
    await dataStore.randomizeScheduleTimes();
    res.json({ ok: true, message: 'Schedule optimized' });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

// =========================================================
// Lectures, Subjects & Materials
// =========================================================
app.get('/lec', isLoggedIn, async (req, res) => {
  const subjects = await dataStore.getSubjects();
  res.render('lec', { user: req.session.user, subjects });
});

app.post('/subjects', isLoggedIn, isStaff, async (req, res) => {
  try {
    await dataStore.createSubject({
      name: req.body.name,
      code: req.body.code,
      description: req.body.description,
      teacherName: req.session.user.name,
    });
  } catch (err) {
    console.error('[Subjects] Create error:', err.message);
  }
  res.redirect('/lec');
});

app.get('/sub', isLoggedIn, async (req, res) => {
  const subject = await dataStore.getSubjectBySlug(req.query.subject);
  res.render('subject', {
    user: req.session.user,
    subject,
    uploaded: Boolean(req.query.uploaded),
  });
});

app.post('/upload', isLoggedIn, upload.array('files', 12), async (req, res) => {
  try {
    const uploadedFiles = req.files || [];
    if (req.body.subjectSlug && uploadedFiles.length > 0) {
      for (const file of uploadedFiles) {
        await dataStore.addSubjectMaterial(req.body.subjectSlug, {
          title: req.body.title || file.originalname,
          type: path.extname(file.originalname).replace('.', '') || 'file',
          fileName: file.originalname,
          fileUrl: `files/${file.filename}`,
          uploadedBy: req.session.user.name,
        });
      }
    }
    if (req.body.redirectTo) {
      return res.redirect(req.body.redirectTo);
    }
    return res.status(200).json({ message: 'Upload completed.', files: uploadedFiles.map((f) => f.filename) });
  } catch (err) {
    console.error('[Upload] Error:', err);
    return res.status(500).send('Something went wrong while uploading.');
  }
});

// =========================================================
// Assignments
// =========================================================
app.get('/Assignment', isLoggedIn, async (req, res) => {
  const assignments = await dataStore.getAssignments();
  res.render('Assignment', {
    user: req.session.user,
    assignments,
    notice: req.query.notice || null,
  });
});

app.post('/assignments', isLoggedIn, isStaff, upload.array('files', 4), async (req, res) => {
  try {
    const firstFile = (req.files && req.files[0]) || null;
    await dataStore.createAssignment({
      title: req.body.title,
      subject: req.body.subject,
      description: req.body.description,
      dueDate: req.body.dueDate || 'Next Week',
      fileName: firstFile ? firstFile.originalname : 'parotpdf.pdf',
      fileUrl: firstFile ? `files/${firstFile.filename}` : 'files/parotpdf.pdf',
      createdBy: req.session.user.name,
    });
    res.redirect('/Assignment?notice=' + encodeURIComponent('Assignment published successfully!'));
  } catch (err) {
    res.redirect('/Assignment');
  }
});

app.post('/assignments/:id/submit', isLoggedIn, upload.array('files', 4), async (req, res) => {
  try {
    const firstFile = (req.files && req.files[0]) || null;
    if (!firstFile) {
      return res.redirect('/Assignment');
    }
    await dataStore.submitAssignment(req.params.id, {
      studentEmail: req.session.user.email,
      studentName: req.session.user.name,
      fileName: firstFile.originalname,
      fileUrl: `files/${firstFile.filename}`,
    });
    res.redirect('/Assignment?notice=' + encodeURIComponent('Your assignment submission was uploaded!'));
  } catch (err) {
    res.redirect('/Assignment');
  }
});

// =========================================================
// Grades & Quizzes
// =========================================================
app.get('/grades', isLoggedIn, async (req, res) => {
  const grades = await dataStore.getGrades(req.session.user);
  res.render('grades', { user: req.session.user, grades });
});

app.post('/grades', isLoggedIn, isStaff, async (req, res) => {
  try {
    await dataStore.addGrade({
      ...req.body,
      gradedBy: req.session.user.name,
    });
  } catch (err) {
    console.error('[Grades] Save error:', err.message);
  }
  res.redirect('/grades');
});

app.get('/quiz', isLoggedIn, (req, res) => {
  res.render('quiz', { user: req.session.user });
});

app.post('/api/quiz/submit', isLoggedIn, async (req, res) => {
  try {
    const { quizTitle, score, maxScore } = req.body;
    const saved = await dataStore.addGrade({
      studentEmail: req.session.user.email,
      studentName: req.session.user.name,
      subject: 'Programming (1)',
      assessment: quizTitle || 'Coding Quiz',
      score: Number(score) || 0,
      maxScore: Number(maxScore) || 100,
      feedback: 'Auto-graded by PAROT Quiz Engine',
      gradedBy: 'PAROT System',
    });
    res.json({ ok: true, grade: saved });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// =========================================================
// Study Tools, Pomodoro, Office & Ask AI
// =========================================================
app.get('/Study', isLoggedIn, (req, res) => {
  res.render('study', { user: req.session.user });
});

app.get('/Pomodoro1', isLoggedIn, (req, res) => {
  res.render('pomodoro', { user: req.session.user });
});

app.get('/Office', isLoggedIn, (req, res) => {
  res.render('office', { user: req.session.user });
});

app.get('/ParotAI', isLoggedIn, (req, res) => {
  res.render('askai', { user: req.session.user });
});

app.post('/api/bot', isLoggedIn, async (req, res) => {
  const reply = await aiService.askNavigationBot(req.body?.message, req.session.user);
  res.json({ reply });
});

app.post('/api/ai/ask', isLoggedIn, async (req, res) => {
  const reply = await aiService.askStudyAI(req.body?.message, req.body?.subject || 'General');
  res.json({ reply });
});

// Backward-compatible GET AI endpoints
app.get('/Bot1/:message', async (req, res) => {
  const reply = await aiService.askNavigationBot(req.params.message, req.session?.user);
  res.send(reply);
});

app.get('/Bot2/:message', async (req, res) => {
  const reply = await aiService.askStudyAI(req.params.message);
  res.send(reply);
});

// =========================================================
// Announcements, Reports, Profile & Admin
// =========================================================
app.get('/Announcement', isLoggedIn, async (req, res) => {
  const announcements = await dataStore.getAnnouncements();
  res.render('announcement', { user: req.session.user, announcements });
});

app.post('/announcements', isLoggedIn, isStaff, async (req, res) => {
  try {
    await dataStore.createAnnouncement({
      title: req.body.title,
      message: req.body.message,
      category: req.body.category,
      priority: req.body.priority,
      authorName: req.session.user.name,
      authorRole: req.session.user.userType,
    });
    cachedAnnCount.ts = 0;
  } catch (err) {
    console.error('[Announcements] Create error:', err.message);
  }
  res.redirect('/Announcement');
});

app.post('/announcements/:id/delete', isLoggedIn, isStaff, async (req, res) => {
  await dataStore.deleteAnnouncement(req.params.id);
  cachedAnnCount.ts = 0;
  res.redirect('/Announcement');
});

app.get('/Report', isLoggedIn, async (req, res) => {
  const reports = await dataStore.getReports();
  res.render('report', {
    user: req.session.user,
    reports,
    notice: req.query.notice || null,
  });
});

app.post('/Report', isLoggedIn, async (req, res) => {
  try {
    await dataStore.createReport({
      studentName: req.body.studentName || req.body['Student-name'] || 'Student',
      teacherName: req.body.teacherName || req.body['Teacher-name'] || 'Teacher',
      subject: req.body.subject || 'General',
      message: req.body.message || req.body.Report || '',
      createdBy: req.session.user.email,
    });
    res.redirect('/Report?notice=' + encodeURIComponent('Report submitted successfully!'));
  } catch (err) {
    res.redirect('/Report');
  }
});

app.post('/reports/:id/status', isLoggedIn, isStaff, async (req, res) => {
  await dataStore.updateReportStatus(req.params.id, req.body.status);
  res.redirect('/Report');
});

app.get('/profile', isLoggedIn, async (req, res) => {
  const clientIp = requestIp.getClientIp(req);
  if (clientIp) console.log('[Profile] Visit IP:', clientIp);
  const attendance = await dataStore.getAttendanceRecords(req.session.user);
  res.render('profile', {
    user: req.session.user,
    qrToken: signStudentToken(req.session.user),
    attendanceCount: attendance.length,
    notice: req.query.notice || null,
  });
});

app.post('/profile', isLoggedIn, async (req, res) => {
  try {
    const updated = await dataStore.updateUserProfile(req.session.user.email, req.body);
    if (updated) {
      req.session.user = updated;
      return req.session.save(() => {
        res.redirect('/profile?notice=' + encodeURIComponent('Profile updated successfully!'));
      });
    }
    return res.redirect('/profile');
  } catch (err) {
    return res.redirect('/profile');
  }
});

// =========================================================
// Smart Attendance, Mobile Camera QR Scanner & GPS Location
// =========================================================
app.get('/attendance', isLoggedIn, async (req, res) => {
  try {
    const selectedSubject = String(req.query.subject || '').trim();
    const todayDate = String(req.query.date || new Date().toISOString().slice(0, 10)).trim();
    const [subjects, users, records] = await Promise.all([
      dataStore.getSubjects(),
      req.session.user.userType === 'student' ? Promise.resolve([]) : dataStore.listUsers(),
      dataStore.getAttendanceRecords(req.session.user, {
        subject: selectedSubject || undefined,
      }),
    ]);

    const students = users.filter((u) => u.userType === 'student');
    res.render('attendance', {
      user: req.session.user,
      subjects,
      students,
      records,
      selectedSubject,
      todayDate,
      qrToken: signStudentToken(req.session.user),
      notice: req.query.notice || null,
    });
  } catch (err) {
    console.error('[Attendance] Render error:', err);
    res.status(500).send('Unable to load attendance.');
  }
});

// Safe QR scan landing route (NEVER authenticates scanner into the student account!)
app.get('/attendance/scan', async (req, res) => {
  try {
    const rawToken = String(req.query.token || '').trim();
    const decoded = verifyStudentToken(rawToken);
    let verifiedStudent = null;

    if (decoded) {
      const dbUser = (await dataStore.findUserByEmail(decoded.email)) || (await dataStore.findUserById(decoded.uid));
      verifiedStudent = dbUser
        ? {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            department: dbUser.department || 'Computer Science',
            university: dbUser.university || 'Pharos University',
            avatar: dbUser.avatar || '/sohib.jpeg',
            userType: dbUser.userType || 'student',
          }
        : {
            id: decoded.uid,
            name: decoded.name,
            email: decoded.email,
            department: 'Computer Science',
            university: 'Pharos University',
            avatar: '/sohib.jpeg',
            userType: 'student',
          };
    }

    const subjects = await dataStore.getSubjects();
    res.render('qr-scan', {
      viewer: req.session?.user || null,
      verifiedStudent,
      token: rawToken,
      subjects,
      todayDate: new Date().toISOString().slice(0, 10),
      notice: req.query.notice || null,
    });
  } catch (err) {
    res.status(400).render('qr-scan', {
      viewer: req.session?.user || null,
      verifiedStudent: null,
      token: '',
      subjects: [],
      todayDate: new Date().toISOString().slice(0, 10),
      notice: null,
    });
  }
});

async function resolveStudentFromRequest(body) {
  if (body.token) {
    const decoded = verifyStudentToken(body.token);
    if (decoded) {
      const dbUser = (await dataStore.findUserByEmail(decoded.email)) || (await dataStore.findUserById(decoded.uid));
      return dbUser || { id: decoded.uid, name: decoded.name, email: decoded.email };
    }
  }
  if (body.studentId) {
    const byId = await dataStore.findUserById(String(body.studentId).trim());
    if (byId) return byId;
  }
  if (body.studentEmail) {
    const byEmail = await dataStore.findUserByEmail(String(body.studentEmail).trim());
    if (byEmail) return byEmail;
  }
  return null;
}

app.post('/api/attendance/mark', isLoggedIn, isStaff, async (req, res) => {
  try {
    const targetStudent = await resolveStudentFromRequest(req.body || {});
    if (!targetStudent) {
      return res.status(404).json({ ok: false, error: 'Invalid QR code or student ID not found.' });
    }

    const lat = req.body.lat !== undefined && req.body.lat !== null && req.body.lat !== '' ? Number(req.body.lat) : null;
    const lng = req.body.lng !== undefined && req.body.lng !== null && req.body.lng !== '' ? Number(req.body.lng) : null;
    const tLat = req.body.teacherLat !== undefined && req.body.teacherLat !== null && req.body.teacherLat !== '' ? Number(req.body.teacherLat) : null;
    const tLng = req.body.teacherLng !== undefined && req.body.teacherLng !== null && req.body.teacherLng !== '' ? Number(req.body.teacherLng) : null;

    const distanceMeters = calcDistanceMeters(lat, lng, tLat, tLng);

    const result = await dataStore.markAttendance({
      studentId: targetStudent.id,
      studentName: targetStudent.name,
      studentEmail: targetStudent.email,
      subject: req.body.subject || 'Programming (1)',
      sessionDate: req.body.sessionDate || new Date().toISOString().slice(0, 10),
      status: req.body.status || 'Present',
      method: req.body.method || 'QR-Scan',
      scannedBy: req.session.user.name,
      scannedByEmail: req.session.user.email,
      location: {
        lat,
        lng,
        accuracyMeters: req.body.accuracyMeters || null,
        label:
          req.body.locationLabel ||
          (lat !== null && lng !== null ? `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : 'Classroom Check-in'),
        distanceMeters,
      },
    });

    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/attendance/mark', isLoggedIn, isStaff, async (req, res) => {
  try {
    const targetStudent = await resolveStudentFromRequest(req.body || {});
    if (!targetStudent) {
      return res.redirect('/attendance?notice=' + encodeURIComponent('Student not found or QR token invalid.'));
    }
    const lat = req.body.lat ? Number(req.body.lat) : null;
    const lng = req.body.lng ? Number(req.body.lng) : null;
    await dataStore.markAttendance({
      studentId: targetStudent.id,
      studentName: targetStudent.name,
      studentEmail: targetStudent.email,
      subject: req.body.subject || 'Programming (1)',
      sessionDate: req.body.sessionDate || new Date().toISOString().slice(0, 10),
      status: req.body.status || 'Present',
      method: req.body.method || 'Manual',
      scannedBy: req.session.user.name,
      scannedByEmail: req.session.user.email,
      location: {
        lat,
        lng,
        accuracyMeters: req.body.accuracyMeters || null,
        label: req.body.locationLabel || (lat && lng ? `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : 'Manual Check-in'),
      },
    });
    const backTo = req.body.redirectTo || `/attendance?subject=${encodeURIComponent(req.body.subject || '')}`;
    const sep = backTo.includes('?') ? '&' : '?';
    return res.redirect(`${backTo}${sep}notice=${encodeURIComponent(`Marked ${targetStudent.name} as ${req.body.status || 'Present'}!`)}`);
  } catch (err) {
    return res.redirect('/attendance');
  }
});

app.post('/attendance/:id/delete', isLoggedIn, isStaff, async (req, res) => {
  await dataStore.deleteAttendanceRecord(req.params.id);
  res.redirect('/attendance');
});

app.get('/admin/users', isLoggedIn, isAdmin, async (req, res) => {
  const users = await dataStore.listUsers();
  res.render('admin', {
    user: req.session.user,
    users,
    keepAlive: getKeepAliveStatus(),
    storage: dataStore.getStorageStatus(),
  });
});

app.post('/admin/users/:id/role', isLoggedIn, isAdmin, async (req, res) => {
  try {
    await dataStore.updateUserRole(req.params.id, req.body.userType);
  } catch (err) {
    console.error('[Admin] Role update error:', err.message);
  }
  res.redirect('/admin/users');
});

// =========================================================
// Live Video Sessions & Rooms (WebRTC + Socket.IO)
// =========================================================
let rooms = {};
let socketroom = {};
let socketname = {};
let micSocket = {};
let videoSocket = {};
let roomBoard = {};

function getActiveRoomsSummary() {
  return Object.entries(rooms)
    .filter(([, members]) => Array.isArray(members) && members.length > 0)
    .map(([id, members]) => ({ id, count: members.length }));
}

app.get('/session', isLoggedIn, (req, res) => {
  res.render('session', {
    user: req.session.user,
    activeRooms: getActiveRoomsSummary(),
  });
});

app.get('/withfriends', isLoggedIn, (req, res) => {
  res.render('session', {
    user: req.session.user,
    activeRooms: getActiveRoomsSummary(),
  });
});

app.get('/room', isLoggedIn, (req, res) => {
  res.render('room', { user: req.session.user });
});

function broadcastAttendees(roomid) {
  const members = rooms[roomid] || [];
  const attendees = members.map((sid) => ({
    id: sid,
    name: socketname[sid] || 'Participant',
    mic: micSocket[sid] || 'on',
    video: videoSocket[sid] || 'on',
  }));
  io.to(roomid).emit('attendees', attendees);
}

io.on('connect', (socket) => {
  socket.on('join room', (roomid, username) => {
    if (!roomid) return;
    socket.join(roomid);
    socketroom[socket.id] = roomid;
    socketname[socket.id] = username || 'Participant';
    micSocket[socket.id] = 'on';
    videoSocket[socket.id] = 'on';

    if (rooms[roomid] && rooms[roomid].length > 0) {
      rooms[roomid].push(socket.id);
      socket.to(roomid).emit('message', `${socketname[socket.id]} joined the room.`, 'Bot', moment().format('h:mm a'));
      io.to(socket.id).emit(
        'join room',
        rooms[roomid].filter((pid) => pid !== socket.id),
        socketname,
        micSocket,
        videoSocket
      );
    } else {
      rooms[roomid] = [socket.id];
      io.to(socket.id).emit('join room', null, null, null, null);
    }

    io.to(roomid).emit('user count', rooms[roomid].length);
    broadcastAttendees(roomid);
  });

  socket.on('action', (msg) => {
    const rid = socketroom[socket.id];
    if (!rid) return;
    if (msg === 'mute') micSocket[socket.id] = 'off';
    else if (msg === 'unmute') micSocket[socket.id] = 'on';
    else if (msg === 'videoon') videoSocket[socket.id] = 'on';
    else if (msg === 'videooff') videoSocket[socket.id] = 'off';
    socket.to(rid).emit('action', msg, socket.id);
    broadcastAttendees(rid);
  });

  socket.on('video-offer', (offer, sid) => {
    socket.to(sid).emit('video-offer', offer, socket.id, socketname[socket.id], micSocket[socket.id], videoSocket[socket.id]);
  });

  socket.on('video-answer', (answer, sid) => {
    socket.to(sid).emit('video-answer', answer, socket.id);
  });

  socket.on('new icecandidate', (candidate, sid) => {
    socket.to(sid).emit('new icecandidate', candidate, socket.id);
  });

  socket.on('message', (msg, username, roomid) => {
    io.to(roomid).emit('message', msg, username, moment().format('h:mm a'));
  });

  socket.on('getCanvas', () => {
    const rid = socketroom[socket.id];
    if (rid && roomBoard[rid]) {
      socket.emit('getCanvas', roomBoard[rid]);
    }
  });

  socket.on('draw', (newx, newy, prevx, prevy, color, size) => {
    const rid = socketroom[socket.id];
    if (rid) socket.to(rid).emit('draw', newx, newy, prevx, prevy, color, size);
  });

  socket.on('clearBoard', () => {
    const rid = socketroom[socket.id];
    if (rid) socket.to(rid).emit('clearBoard');
  });

  socket.on('store canvas', (url) => {
    const rid = socketroom[socket.id];
    if (rid) roomBoard[rid] = url;
  });

  socket.on('disconnect', () => {
    const rid = socketroom[socket.id];
    if (!rid) return;
    const leavingName = socketname[socket.id] || 'Participant';

    socket.to(rid).emit('message', `${leavingName} left the room.`, 'Bot', moment().format('h:mm a'));
    socket.to(rid).emit('remove peer', socket.id);

    if (Array.isArray(rooms[rid])) {
      const idx = rooms[rid].indexOf(socket.id);
      if (idx !== -1) rooms[rid].splice(idx, 1);

      io.to(rid).emit('user count', rooms[rid].length);
      broadcastAttendees(rid);

      if (rooms[rid].length === 0) {
        delete rooms[rid];
        delete roomBoard[rid];
      }
    }

    delete socketroom[socket.id];
    delete socketname[socket.id];
    delete micSocket[socket.id];
    delete videoSocket[socket.id];
  });
});

// =========================================================
// Legacy JSON APIs & Google Drive OAuth (fixed & safe)
// =========================================================
app.get('/students', isLoggedIn, async (req, res) => {
  try {
    const users = await dataStore.listUsers();
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get('/students/:_id', isLoggedIn, async (req, res) => {
  try {
    const student = await dataStore.findUserById(req.params._id);
    if (!student) return res.status(404).json({ message: 'Student not found' });
    return res.status(200).json(dataStore.sanitizeUser(student));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get('/table', async (req, res) => {
  try {
    const table = await dataStore.getTable();
    res.status(200).json(table);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get('/subject', async (req, res) => {
  try {
    const subject = await dataStore.getSubjects();
    res.status(200).json(subject);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/regis', (req, res) => {
  const qrCode = req.body.qrCode;
  if (qrCode) {
    res.status(200).send({ message: 'QR code received successfully' });
  } else {
    res.status(400).send({ message: 'QR code is missing' });
  }
});

// Google Drive integration
const oauth2Client = new google.auth.OAuth2(
  process.env.CLIENT_ID,
  process.env.CLIENT_SECRET,
  process.env.REDIRECT_URI
);

try {
  const credsPath = path.join(__dirname, 'creds.json');
  if (fs.existsSync(credsPath)) {
    const creds = fs.readFileSync(credsPath, 'utf8');
    oauth2Client.setCredentials(JSON.parse(creds));
  }
} catch (err) {
  console.warn('[GoogleOAuth] Could not load creds.json:', err.message);
}

app.get('/auth/google', (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/userinfo.profile', 'https://www.googleapis.com/auth/drive'],
  });
  res.redirect(url);
});

app.get('/google/redirect', async (req, res) => {
  try {
    const { code } = req.query;
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);
    fs.writeFileSync(path.join(__dirname, 'creds.json'), JSON.stringify(tokens));
    res.send('success');
  } catch (err) {
    res.status(400).send('Google OAuth failed: ' + err.message);
  }
});

app.get('/savetextdrive/:textt', async (req, res) => {
  try {
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    await drive.files.create({
      requestBody: { name: 'mytextfile.txt', mimeType: 'text/plain' },
      media: { mimeType: 'text/plain', body: req.params.textt },
    });
    res.send('done');
  } catch (err) {
    res.status(500).send('Drive upload error: ' + err.message);
  }
});

// =========================================================
// Catch-all 404 & Error Handlers
// =========================================================
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.use((err, req, res, next) => {
  console.error('[Server] Unhandled error:', err);
  res.status(500).sendFile(path.join(__dirname, '404.html'));
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`PAROT Server is up and running on port ${PORT}`);
    startKeepAlive({ port: PORT });
  });
}

module.exports = { app, server, io };
