import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cookieParser from 'cookie-parser';
import { getDb, initSchema } from './db.ts';
import { seedInitialData } from './seed.ts';
import { authRouter } from './routes/auth.ts';
import { batchesRouter } from './routes/batches.ts';
import { attendanceRouter } from './routes/attendance.ts';
import { studentsRouter } from './routes/students.ts';
import { settingsRouter } from './routes/settings.ts';

async function bootstrap() {
  await initSchema();
  await seedInitialData();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      const db = getDb();
      const row = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM students WHERE is_active = 1');
      res.json({
        ok: true,
        dialect: db.dialect,
        activeStudents: Number(row?.cnt ?? 0),
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'DB error' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/batches', batchesRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/settings', settingsRouter);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const clientDist = path.resolve(process.cwd(), 'dist', 'client');
    if (fs.existsSync(clientDist)) {
      app.use(express.static(clientDist));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(clientDist, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    const db = getDb();
    console.log(`IARE Faculty Attendance Portal running on http://localhost:${port} (DB: ${db.dialect})`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
