const assert = require('assert');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const { server } = require('../server');
const { startKeepAlive, stopKeepAlive } = require('../services/keepAlive');
const { signStudentToken } = require('../services/qrToken');

async function runTests() {
  const localDbPath = path.join(__dirname, '..', 'data', 'local-db.json');
  const hadLocalDb = fs.existsSync(localDbPath);
  const previousLocalDb = hadLocalDb ? fs.readFileSync(localDbPath, 'utf8') : null;

  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  try {
    startKeepAlive({ port });
    await new Promise((r) => setTimeout(r, 5500));

    const client = (cookieJar = '') =>
      axios.create({
        baseURL: base,
        maxRedirects: 0,
        validateStatus: () => true,
        headers: cookieJar ? { Cookie: cookieJar } : {},
      });

    function extractCookie(res) {
      const sc = res.headers['set-cookie'];
      if (!sc || !sc.length) return '';
      return sc.map((c) => c.split(';')[0]).join('; ');
    }

    // 1. Health & Keep-Alive check
    const health = await client().get('/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'ok');
    assert.strictEqual(health.data.keepAlive.enabled, true);
    assert(health.data.keepAlive.pingCount >= 1, 'Expected at least 1 keep-alive ping');

    // 2. Public routes & 404
    for (const p of ['/', '/login', '/register', '/forgot', '/Payment', '/ping']) {
      const r = await client().get(p);
      assert.strictEqual(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
    }
    const r404 = await client().get('/nonexistent-route');
    assert.strictEqual(r404.status, 404);

    // 3. Invalid login does NOT hang or redirect to 404
    const badLogin = await client().post('/dashboard', { email: 'nobody@parot.edu', password: 'wrong' });
    assert.strictEqual(badLogin.status, 401);
    assert(badLogin.data.includes('No account found'));

    // 4. Valid student login
    const goodLogin = await client().post('/dashboard', { email: 'student@parot.edu', password: '123456' });
    assert.strictEqual(goodLogin.status, 302);
    assert.strictEqual(goodLogin.headers.location, '/dashboard');
    const stuCookie = extractCookie(goodLogin);
    assert(stuCookie.includes('connect.sid'));

    // 5. All student-accessible pages render 200
    const pages = [
      '/dashboard',
      '/qr',
      '/lec',
      '/sub?subject=math',
      '/Assignment',
      '/grades',
      '/quiz',
      '/Study',
      '/Pomodoro1',
      '/Office',
      '/ParotAI',
      '/session',
      '/withfriends',
      '/room?room=parot-test',
      '/Announcement',
      '/Report',
      '/profile',
    ];
    for (const p of pages) {
      const r = await client(stuCookie).get(p);
      assert.strictEqual(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
    }

    // 6. Reports, Quiz save, Bot, AI Tutor
    const repRes = await client(stuCookie).post('/Report', {
      studentName: 'Sohib Khaled',
      teacherName: 'Dr. Ahmed',
      subject: 'Math',
      message: 'Smoke test report',
    });
    assert.strictEqual(repRes.status, 302);
    const repPage = await client(stuCookie).get('/Report');
    assert(repPage.data.includes('Smoke test report'));

    const quizRes = await client(stuCookie).post('/api/quiz/submit', {
      quizTitle: 'Smoke Quiz',
      score: 90,
      maxScore: 100,
    });
    assert.strictEqual(quizRes.status, 200);
    assert.strictEqual(quizRes.data.ok, true);

    const botRes = await client(stuCookie).post('/api/bot', { message: 'How do I join a live session?' });
    assert.strictEqual(botRes.status, 200);
    assert(botRes.data.reply && botRes.data.reply.length > 5);

    const aiRes = await client(stuCookie).post('/api/ai/ask', {
      message: 'What is an API?',
      subject: 'Programming (1)',
    });
    assert.strictEqual(aiRes.status, 200);
    assert(aiRes.data.reply && aiRes.data.reply.length > 10);

    // 6b. QR Code Security (never logs into student account) & Teacher QR Attendance + GPS
    const stuQrToken = signStudentToken({ id: '201901116', email: 'student@parot.edu', name: 'Sohib Khaled' });
    const qrScanUnauth = await client().get(`/attendance/scan?token=${encodeURIComponent(stuQrToken)}`);
    assert.strictEqual(qrScanUnauth.status, 200);
    assert(qrScanUnauth.data.includes('Sohib Khaled'));
    assert(qrScanUnauth.data.includes('Scan GPS Location'));
    const scanCookie = extractCookie(qrScanUnauth);
    const tryDashWithScan = await client(scanCookie).get('/dashboard');
    assert.strictEqual(tryDashWithScan.status, 302);
    assert.strictEqual(tryDashWithScan.headers.location, '/login');

    const stuAttPage = await client(stuCookie).get('/attendance');
    assert.strictEqual(stuAttPage.status, 200);
    assert(stuAttPage.data.includes('Your Attendance QR Pass'));

    const tchDemo = await client().get('/demo/teacher');
    assert.strictEqual(tchDemo.status, 302);
    const tchCookie = extractCookie(tchDemo);
    const markRes = await client(tchCookie).post('/api/attendance/mark', {
      token: stuQrToken,
      subject: 'Math',
      status: 'Present',
      method: 'QR-Scan',
      lat: 31.2456,
      lng: 29.9665,
      accuracyMeters: 12,
      teacherLat: 31.2456,
      teacherLng: 29.9665,
    });
    assert.strictEqual(markRes.status, 200);
    assert.strictEqual(markRes.data.ok, true);
    assert.strictEqual(markRes.data.record.studentId, '201901116');
    assert.strictEqual(markRes.data.record.location.lat, 31.2456);

    const tchAttPage = await client(tchCookie).get('/attendance?subject=Math');
    assert.strictEqual(tchAttPage.status, 200);
    assert(tchAttPage.data.includes('Mobile QR Class Attendance Scanner'));
    assert(tchAttPage.data.includes('Math'));

    // 7. Admin demo & Keep-Alive monitor
    const admDemo = await client().get('/demo/admin');
    assert.strictEqual(admDemo.status, 302);
    const admCookie = extractCookie(admDemo);
    const admPage = await client(admCookie).get('/admin/users');
    assert.strictEqual(admPage.status, 200);
    assert(admPage.data.includes('Keep-Alive'));

    // 8. Register + Forgot Password + Re-login + Logout
    const testEmail = `test_${Date.now()}@parot.edu`;
    const regRes = await client().post('/register', {
      name: 'Test Student',
      email: testEmail,
      password: 'pass1234',
      confirmPassword: 'pass1234',
      university: 'Pharos University',
      department: 'CS',
    });
    assert.strictEqual(regRes.status, 302);
    assert.strictEqual(regRes.headers.location, '/dashboard');

    const forgotRes = await client().post('/forgot', { email: testEmail, newPassword: 'newpass99' });
    assert.strictEqual(forgotRes.status, 200);
    assert(forgotRes.data.includes('Password updated successfully'));

    const reLogin = await client().post('/dashboard', { email: testEmail, password: 'newpass99' });
    assert.strictEqual(reLogin.status, 302);
    assert.strictEqual(reLogin.headers.location, '/dashboard');
    const newCookie = extractCookie(reLogin);

    const logoutRes = await client(newCookie).get('/logout');
    assert.strictEqual(logoutRes.status, 302);
    assert.strictEqual(logoutRes.headers.location, '/login');
    const afterLogout = await client(newCookie).get('/dashboard');
    assert.strictEqual(afterLogout.status, 302);
    assert.strictEqual(afterLogout.headers.location, '/login');

    console.log('ALL PAROT SMOKE TESTS PASSED!');
  } finally {
    stopKeepAlive();
    server.close();
    if (hadLocalDb && previousLocalDb !== null) {
      fs.writeFileSync(localDbPath, previousLocalDb, 'utf8');
    } else if (!hadLocalDb && fs.existsSync(localDbPath)) {
      fs.unlinkSync(localDbPath);
    }
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
  });
