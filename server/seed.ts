import { getDb } from './db.ts';
import { hashPassword } from './auth.ts';
import seedStudents from './data/students.seed.json' with { type: 'json' };

export const DEFAULT_SETTINGS: Record<string, string> = {
  institutionName: 'INSTITUTE OF AERONAUTICAL ENGINEERING',
  institutionSubtitle: '(AUTONOMOUS)',
  institutionAddress: 'Dundigal - 500 043, Hyderabad',
  centreName: 'AI EXPERIENCE CENTRE',
  semesterTitle: 'B. TECH VI SEMESTER',
  reportTitle: 'BOOTCAMP ON AI EXPERIENCE ATTENDANCE REPORT',
  signatoryTitle: 'DEAN - AIEC',
  logoDataUrl: '',
};

const INITIAL_FACULTY = [
  { username: 'coordinator', fullName: 'AIEC Coordinator', department: 'AI Experience Centre', role: 'coordinator', password: 'iare@2026' },
  { username: 'faculty', fullName: 'Faculty Member', department: 'CSE / AI Experience Centre', role: 'faculty', password: 'faculty@2026' },
  { username: 'faculty1', fullName: 'Batch A1 Faculty', department: 'CSE / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty2', fullName: 'Batch A2 Faculty', department: 'CSE / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty3', fullName: 'Batch A3 Faculty', department: 'IT / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty4', fullName: 'Batch A4 Faculty', department: 'CSE / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty5', fullName: 'Batch B1 Faculty', department: 'CSE / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty6', fullName: 'Batch B2 Faculty', department: 'CSE / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty7', fullName: 'Batch B3 Faculty', department: 'CSE (AI&ML) / AIEC', role: 'faculty', password: 'iare@2026' },
  { username: 'faculty8', fullName: 'Batch B4 Faculty', department: 'CSE (AI&ML) / AIEC', role: 'faculty', password: 'iare@2026' },
];

export async function seedInitialData(): Promise<void> {
  const db = getDb();

  // 1. Seed faculty users if empty
  const facultyCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM faculty_users');
  if (!facultyCount || Number(facultyCount.cnt) === 0) {
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      for (const f of INITIAL_FACULTY) {
        await tx.exec(
          'INSERT INTO faculty_users (username, full_name, department, role, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
          [f.username, f.fullName, f.department, f.role, hashPassword(f.password), now]
        );
      }
    });
  }

  // 2. Seed 928 unique students if empty (batched for fast remote PostgreSQL startup)
  const studentCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM students');
  if (!studentCount || Number(studentCount.cnt) === 0) {
    await db.transaction(async (tx) => {
      const chunkSize = 100;
      for (let i = 0; i < seedStudents.length; i += chunkSize) {
        const chunk = seedStudents.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, 1)').join(', ');
        const params: Array<string | number> = [];
        for (const s of chunk) {
          params.push(s.masterSno, s.batchSno, s.rollNo, s.name, s.branch, s.patBatch, s.batch);
        }
        await tx.exec(
          `INSERT INTO students (master_sno, batch_sno, roll_no, name, branch, pat_batch, batch, is_active) VALUES ${placeholders}`,
          params
        );
      }
    });
  } else {
    // Clean up any accidental duplicate active (batch, roll_no) rows from earlier seed data
    const activeStudents = await db.query<{ id: number; batch: string; roll_no: string }>(
      'SELECT id, batch, roll_no FROM students WHERE is_active = 1 ORDER BY batch_sno ASC, id ASC'
    );
    const seenKeys = new Set<string>();
    const dupIds: number[] = [];
    for (const s of activeStudents) {
      const key = `${s.batch}::${s.roll_no}`;
      if (seenKeys.has(key)) {
        dupIds.push(Number(s.id));
      } else {
        seenKeys.add(key);
      }
    }
    if (dupIds.length > 0) {
      await db.transaction(async (tx) => {
        for (const id of dupIds) {
          await tx.exec('UPDATE students SET is_active = 0 WHERE id = ?', [id]);
        }
      });
    }
  }

  // 3. Seed default report settings if missing
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await db.queryOne<{ key: string }>('SELECT key FROM app_settings WHERE key = ?', [key]);
    if (!existing) {
      await db.exec('INSERT INTO app_settings (key, value) VALUES (?, ?)', [key, value]);
    }
  }
}
