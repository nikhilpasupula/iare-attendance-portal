import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from './db.ts';

export const SESSION_COOKIE = 'iare_faculty_session';

export interface FacultySession {
  userId: number;
  username: string;
  fullName: string;
  department: string;
  role: 'faculty' | 'coordinator';
  exp: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      faculty?: FacultySession;
    }
  }
}

function getSecret(): string {
  return process.env.SESSION_SECRET || 'iare-aiec-attendance-dev-secret-key-2026';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSession(payload: Omit<FacultySession, 'exp'>, ttlHours = 24 * 7): string {
  const fullPayload: FacultySession = {
    ...payload,
    exp: Date.now() + ttlHours * 3600 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): FacultySession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as FacultySession;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIES !== 'true',
    path: '/',
  };
}

export async function requireFacultyAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Faculty authentication required. Please sign in.' });
    return;
  }
  const db = getDb();
  const user = await db.queryOne<{ id: number; is_active: number; full_name: string; department: string; role: string }>(
    'SELECT id, is_active, full_name, department, role FROM faculty_users WHERE id = ?',
    [session.userId]
  );
  if (!user || !user.is_active) {
    res.clearCookie(SESSION_COOKIE, getSessionCookieOptions());
    res.status(401).json({ error: 'Faculty account is inactive or no longer exists.' });
    return;
  }
  req.faculty = {
    ...session,
    fullName: user.full_name,
    department: user.department,
    role: (user.role === 'coordinator' ? 'coordinator' : 'faculty'),
  };
  next();
}
