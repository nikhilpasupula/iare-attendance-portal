import { Router } from 'express';
import { getDb } from '../db.ts';
import { hashPassword, requireFacultyAuth, SESSION_COOKIE, signSession, verifyPassword } from '../auth.ts';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const db = getDb();
    const user = await db.queryOne<{
      id: number;
      username: string;
      full_name: string;
      department: string;
      role: string;
      password_hash: string;
      is_active: number;
    }>(
      'SELECT id, username, full_name, department, role, password_hash, is_active FROM faculty_users WHERE LOWER(username) = ?',
      [username]
    );

    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid faculty username or password.' });
      return;
    }

    const role = user.role === 'coordinator' ? 'coordinator' : 'faculty';
    const token = signSession({
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      department: user.department,
      role,
    });

    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIES !== 'true',
      maxAge: 7 * 24 * 3600 * 1000,
    });

    res.json({
      user: {
        userId: user.id,
        username: user.username,
        fullName: user.full_name,
        department: user.department,
        role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

authRouter.get('/me', requireFacultyAuth, (req, res) => {
  res.json({ user: req.faculty });
});

authRouter.post('/change-password', requireFacultyAuth, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (!currentPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const db = getDb();
    const user = await db.queryOne<{ id: number; password_hash: string }>(
      'SELECT id, password_hash FROM faculty_users WHERE id = ?',
      [req.faculty!.userId]
    );
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    await db.exec('UPDATE faculty_users SET password_hash = ? WHERE id = ?', [
      hashPassword(newPassword),
      user.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

authRouter.get('/faculty', requireFacultyAuth, async (req, res) => {
  if (req.faculty!.role !== 'coordinator') {
    res.status(403).json({ error: 'Coordinator access required.' });
    return;
  }
  const db = getDb();
  const list = await db.query<{
    id: number;
    username: string;
    full_name: string;
    department: string;
    role: string;
    is_active: number;
    created_at: string;
  }>('SELECT id, username, full_name, department, role, is_active, created_at FROM faculty_users ORDER BY id ASC');
  res.json({ faculty: list });
});

authRouter.post('/faculty', requireFacultyAuth, async (req, res) => {
  try {
    if (req.faculty!.role !== 'coordinator') {
      res.status(403).json({ error: 'Coordinator access required.' });
      return;
    }
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const department = String(req.body?.department ?? 'AI Experience Centre').trim();
    const role = req.body?.role === 'coordinator' ? 'coordinator' : 'faculty';
    const password = String(req.body?.password ?? '');

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' });
      return;
    }
    if (!fullName || password.length < 6) {
      res.status(400).json({ error: 'Full name and a password of at least 6 characters are required.' });
      return;
    }

    const db = getDb();
    const existing = await db.queryOne('SELECT id FROM faculty_users WHERE LOWER(username) = ?', [username]);
    if (existing) {
      res.status(409).json({ error: `Username "${username}" already exists.` });
      return;
    }

    await db.exec(
      'INSERT INTO faculty_users (username, full_name, department, role, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [username, fullName, department, role, hashPassword(password), new Date().toISOString()]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Create faculty error:', err);
    res.status(500).json({ error: 'Failed to create faculty account.' });
  }
});

authRouter.patch('/faculty/:id', requireFacultyAuth, async (req, res) => {
  try {
    if (req.faculty!.role !== 'coordinator') {
      res.status(403).json({ error: 'Coordinator access required.' });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid faculty ID.' });
      return;
    }

    const db = getDb();
    if (typeof req.body?.isActive === 'boolean') {
      if (id === req.faculty!.userId && !req.body.isActive) {
        res.status(400).json({ error: 'You cannot deactivate your own active session account.' });
        return;
      }
      await db.exec('UPDATE faculty_users SET is_active = ? WHERE id = ?', [req.body.isActive ? 1 : 0, id]);
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
      await db.exec('UPDATE faculty_users SET password_hash = ? WHERE id = ?', [
        hashPassword(req.body.newPassword),
        id,
      ]);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Update faculty error:', err);
    res.status(500).json({ error: 'Failed to update faculty account.' });
  }
});
