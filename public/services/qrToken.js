const crypto = require('crypto');

const QR_SECRET = process.env.SESSION_KEY || 'parot-educational-platform-secret-2024';

function signStudentToken(user) {
  const payload = {
    uid: String(user.id || ''),
    email: String(user.email || '').toLowerCase(),
    name: String(user.name || ''),
    v: 1,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', QR_SECRET).update(encoded).digest('base64url').slice(0, 16);
  return `${encoded}.${sig}`;
}

function verifyStudentToken(token) {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();

  // Also support direct student ID or URL containing ?token=
  if (trimmed.includes('token=')) {
    try {
      const parsedUrl = new URL(trimmed, 'http://localhost');
      const inner = parsedUrl.searchParams.get('token');
      if (inner) return verifyStudentToken(inner);
    } catch (e) {}
  }

  const parts = trimmed.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', QR_SECRET).update(encoded).digest('base64url').slice(0, 16);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch (e) {
    return null;
  }
}

function calcDistanceMeters(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))) {
    return null;
  }
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

module.exports = {
  signStudentToken,
  verifyStudentToken,
  calcDistanceMeters,
};
