import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireFacultyAuth } from '../auth.ts';
import { DEFAULT_SETTINGS } from '../seed.ts';

export const settingsRouter = Router();

const ALLOWED_KEYS = Object.keys(DEFAULT_SETTINGS);

settingsRouter.get('/', async (_req, res) => {
  try {
    const db = getDb();
    const rows = await db.query<{ key: string; value: string }>('SELECT key, value FROM app_settings');
    const settings: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      if (ALLOWED_KEYS.includes(r.key)) {
        settings[r.key] = r.value;
      }
    }
    res.json({ settings });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

settingsRouter.put('/', requireFacultyAuth, async (req, res) => {
  try {
    const incoming = req.body?.settings as Record<string, unknown> | undefined;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid settings payload.' });
      return;
    }

    const db = getDb();
    await db.transaction(async (tx) => {
      for (const key of ALLOWED_KEYS) {
        if (typeof incoming[key] === 'string') {
          const val = incoming[key] as string;
          if (key === 'logoDataUrl' && val.length > 1_500_000) {
            throw new Error('Logo image is too large (max ~1 MB).');
          }
          const exists = await tx.queryOne<{ key: string }>('SELECT key FROM app_settings WHERE key = ?', [key]);
          if (exists) {
            await tx.exec('UPDATE app_settings SET value = ? WHERE key = ?', [val, key]);
          } else {
            await tx.exec('INSERT INTO app_settings (key, value) VALUES (?, ?)', [key, val]);
          }
        }
      }
    });

    const rows = await db.query<{ key: string; value: string }>('SELECT key, value FROM app_settings');
    const settings: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      if (ALLOWED_KEYS.includes(r.key)) {
        settings[r.key] = r.value;
      }
    }
    res.json({ ok: true, settings });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings.' });
  }
});
