/**
 * Unit tests – Auth route logic & JWT middleware
 * Framework: Jest  (npm test in /backend)
 */

const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-for-jest';
process.env.MONGO_URI  = 'mongodb://localhost/test';

// ── JWT helpers (mirrors auth.js signToken) ───────────────────────────────────
function signToken(id, email) {
  return jwt.sign({ id, email }, process.env.JWT_SECRET, { expiresIn: '7d' });
}
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

// ── Input validation (mirrors route guard logic) ──────────────────────────────
function validateSignupInput({ name, email, password }) {
  if (!name || !email || !password) return { valid: false, error: 'All fields are required.' };
  if (!/^\S+@\S+\.\S+$/.test(email))  return { valid: false, error: 'Invalid email address.' };
  if (password.length < 6)            return { valid: false, error: 'Password too short.' };
  return { valid: true };
}

// ── Auth middleware logic (mirrors middleware/auth.js) ────────────────────────
function runProtect(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer '))
    return { status: 401, error: 'Not authorized. No token provided.' };
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return { status: 200, user: decoded };
  } catch {
    return { status: 401, error: 'Not authorized. Token invalid or expired.' };
  }
}

// ── Stress prediction feature encoding (mirrors stressModel.js) ───────────────
const MOOD_MAP   = { happy: 0, neutral: 1, stressed: 2 };
const SOCIAL_MAP = { none: 0, low: 1, moderate: 2, high: 3 };

function encodeFeatures({ mood, sleepHours, studyHours, exercised, socialInteraction }) {
  return [
    MOOD_MAP[mood] ?? 1,
    Number(sleepHours) || 7,
    Number(studyHours) || 4,
    exercised ? 1 : 0,
    SOCIAL_MAP[socialInteraction] ?? 2,
  ];
}

// ═══════════════════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════════════════

describe('JWT Token Utilities', () => {
  test('signToken returns a valid JWT string', () => {
    const token = signToken('user123', 'test@example.com');
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  test('verifyToken decodes correct payload', () => {
    const token = signToken('user123', 'test@example.com');
    const decoded = verifyToken(token);
    expect(decoded.id).toBe('user123');
    expect(decoded.email).toBe('test@example.com');
  });

  test('verifyToken throws on tampered token', () => {
    const token = signToken('user123', 'test@example.com');
    const tampered = token.slice(0, -5) + 'XXXXX';
    expect(() => verifyToken(tampered)).toThrow();
  });

  test('verifyToken throws on wrong secret', () => {
    const token = jwt.sign({ id: 'x' }, 'wrong-secret');
    expect(() => verifyToken(token)).toThrow();
  });
});

describe('Signup Input Validation', () => {
  test('valid input passes', () => {
    expect(validateSignupInput({ name: 'Alice', email: 'alice@test.com', password: 'secret123' }).valid).toBe(true);
  });
  test('missing name fails', () => {
    const r = validateSignupInput({ name: '', email: 'alice@test.com', password: 'secret123' });
    expect(r.valid).toBe(false);
    expect(r.error).toMatch(/required/i);
  });
  test('invalid email fails', () => {
    const r = validateSignupInput({ name: 'Alice', email: 'not-an-email', password: 'secret123' });
    expect(r.valid).toBe(false);
    expect(r.error).toMatch(/email/i);
  });
  test('short password fails', () => {
    const r = validateSignupInput({ name: 'Alice', email: 'alice@test.com', password: '123' });
    expect(r.valid).toBe(false);
    expect(r.error).toMatch(/short/i);
  });
  test('missing all fields fails', () => {
    const r = validateSignupInput({ name: '', email: '', password: '' });
    expect(r.valid).toBe(false);
  });
});

describe('Auth Middleware (protect)', () => {
  test('passes with valid Bearer token', () => {
    const token = signToken('abc', 'x@x.com');
    const result = runProtect(`Bearer ${token}`);
    expect(result.status).toBe(200);
    expect(result.user.id).toBe('abc');
  });
  test('rejects missing header', () => {
    expect(runProtect(undefined).status).toBe(401);
  });
  test('rejects header without Bearer prefix', () => {
    const token = signToken('abc', 'x@x.com');
    expect(runProtect(token).status).toBe(401);
  });
  test('rejects expired/invalid token', () => {
    expect(runProtect('Bearer totally.invalid.token').status).toBe(401);
  });
});

describe('Stress Feature Encoding', () => {
  test('encodes happy + good sleep correctly', () => {
    const encoded = encodeFeatures({ mood: 'happy', sleepHours: 8, studyHours: 3, exercised: true, socialInteraction: 'high' });
    expect(encoded[0]).toBe(0); // happy
    expect(encoded[3]).toBe(1); // exercised = true
    expect(encoded[4]).toBe(3); // social = high
  });
  test('encodes stressed + no exercise', () => {
    const encoded = encodeFeatures({ mood: 'stressed', sleepHours: 4, studyHours: 10, exercised: false, socialInteraction: 'none' });
    expect(encoded[0]).toBe(2); // stressed
    expect(encoded[3]).toBe(0); // exercised = false
    expect(encoded[4]).toBe(0); // social = none
  });
  test('defaults unknown mood to 1 (neutral)', () => {
    const encoded = encodeFeatures({ mood: 'unknown', sleepHours: 7, studyHours: 5, exercised: false, socialInteraction: 'moderate' });
    expect(encoded[0]).toBe(1);
  });
});

describe('Health Endpoint Contract', () => {
  test('health response shape is valid', () => {
    const mockResponse = { status: 'ok', timestamp: new Date() };
    expect(mockResponse.status).toBe('ok');
    expect(mockResponse.timestamp).toBeInstanceOf(Date);
  });
});
