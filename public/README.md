# PAROT Educational Platform

All educational tools in one unified, scalable platform.

## Key Features
- **Render Anti-Sleep Keep-Alive**: Self-pings `/health` every 5 minutes (using `RENDER_EXTERNAL_URL`, `KEEP_ALIVE_URL`, or `APP_URL`) so Render free/starter instances stay awake 24/7.
- **Resilient Auth & Storage**: Supports MongoDB Atlas as primary storage with automatic persistent local-JSON fallback (`data/local-db.json`), fast timeouts, scrypt password hashing, 1-click Demo logins, Registration, and Password Reset.
- **Role-Based Dashboards (`Student`, `Teacher`, `Admin`)**:
  - Dynamic Digital ID QR Pass (`/qr`)
  - Interactive 7x7 Weekly Class Schedule + AI Schedule Optimizer
  - Lectures & Subject Materials with file upload/download
  - Assignments & Student Submissions
  - Grades, GPA Calculator, & Chart.js Analytics
  - Interactive Quizzes with instant explanations & automatic grade recording
  - Live Video Sessions (WebRTC + Socket.IO, Screen Sharing, Live Chat, Attendees panel, Collaborative Whiteboard with PNG export)
  - Study Tools: Pomodoro Focus Timer, PAROT AI Study Tutor, & PAROT Office Document Pad
  - Announcements, Academic Reports, Profile Editor, & Admin System Monitor

## Running Locally or on Render
```bash
cd public
npm install
npm start
```

### Demo Accounts
- **Student**: `student@parot.edu` / `123456`
- **Teacher**: `teacher@parot.edu` / `123456`
- **Admin**: `admin@parot.edu` / `123456`

### Environment Variables
- `PORT`: Server port (default `3000`)
- `DB_KEY`: MongoDB connection URI (falls back gracefully to `data/local-db.json` if unreachable)
- `SESSION_KEY`: Express session secret
- `API_KEY`: Google Gemini API key for PAROT AI & Tutor
- `RENDER_EXTERNAL_URL` / `KEEP_ALIVE_URL`: Public URL pinged every 5 minutes to prevent Render sleep
- `KEEP_ALIVE_INTERVAL_MS`: Optional override (default `300000` ms = 5 minutes)
