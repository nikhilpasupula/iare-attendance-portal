import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireFacultyAuth } from '../auth.ts';

export const batchesRouter = Router();

const BATCH_ORDER = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'];

function getTodayIstIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

batchesRouter.use(requireFacultyAuth);

batchesRouter.get('/', async (req, res) => {
  try {
    const rawDate = String(req.query.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIstIso();
    const sessionSlot = req.query.session === 'AN' ? 'AN' : 'FN';
    const db = getDb();

    const students = await db.query<{
      batch: string;
      pat_batch: string;
      branch: string;
    }>('SELECT batch, pat_batch, branch FROM students WHERE is_active = 1');

    const sessions = await db.query<{
      id: number;
      batch: string;
      total_count: number;
      present_count: number;
      absent_count: number;
      marked_by_name: string;
      marked_by_username: string;
      updated_at: string;
    }>(
      'SELECT id, batch, total_count, present_count, absent_count, marked_by_name, marked_by_username, updated_at FROM attendance_sessions WHERE attendance_date = ? AND session_slot = ?',
      [date, sessionSlot]
    );

    const sessionMap = new Map(sessions.map((s) => [s.batch, s]));
    const grouped = new Map<string, { total: number; patBatches: Set<string>; branches: Record<string, number> }>();

    for (const s of students) {
      let entry = grouped.get(s.batch);
      if (!entry) {
        entry = { total: 0, patBatches: new Set(), branches: {} };
        grouped.set(s.batch, entry);
      }
      entry.total += 1;
      if (s.pat_batch) entry.patBatches.add(s.pat_batch);
      entry.branches[s.branch] = (entry.branches[s.branch] || 0) + 1;
    }

    const allBatchKeys = Array.from(new Set([...BATCH_ORDER, ...Array.from(grouped.keys())])).filter((b) =>
      grouped.has(b) || BATCH_ORDER.includes(b)
    );

    allBatchKeys.sort((a, b) => {
      const ia = BATCH_ORDER.indexOf(a);
      const ib = BATCH_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    const batches = allBatchKeys.map((batch) => {
      const info = grouped.get(batch);
      const saved = sessionMap.get(batch);
      return {
        batch,
        group: batch.startsWith('A') ? 'Group A' : batch.startsWith('B') ? 'Group B' : 'Other',
        totalStudents: info?.total ?? 0,
        patBatches: Array.from(info?.patBatches ?? []).sort(),
        branches: info?.branches ?? {},
        attendance: saved
          ? {
              sessionId: saved.id,
              marked: true,
              presentCount: Number(saved.present_count),
              absentCount: Number(saved.absent_count),
              totalCount: Number(saved.total_count),
              markedByName: saved.marked_by_name,
              markedByUsername: saved.marked_by_username,
              updatedAt: saved.updated_at,
            }
          : null,
      };
    });

    res.json({
      date,
      sessionSlot,
      totalStudents: students.length,
      batches,
    });
  } catch (err) {
    console.error('List batches error:', err);
    res.status(500).json({ error: 'Failed to load batches.' });
  }
});

batchesRouter.get('/:batch/students', async (req, res) => {
  try {
    const batch = String(req.params.batch || '').trim().toUpperCase();
    const rawDate = String(req.query.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIstIso();
    const sessionSlot = req.query.session === 'AN' ? 'AN' : 'FN';
    const db = getDb();

    const students = await db.query<{
      id: number;
      master_sno: number;
      batch_sno: number;
      roll_no: string;
      name: string;
      branch: string;
      pat_batch: string;
      batch: string;
    }>(
      'SELECT id, master_sno, batch_sno, roll_no, name, branch, pat_batch, batch FROM students WHERE batch = ? AND is_active = 1 ORDER BY batch_sno ASC, id ASC',
      [batch]
    );

    const existingSession = await db.queryOne<{
      id: number;
      marked_by_name: string;
      marked_by_username: string;
      updated_at: string;
      present_count: number;
      absent_count: number;
      total_count: number;
    }>(
      'SELECT id, marked_by_name, marked_by_username, updated_at, present_count, absent_count, total_count FROM attendance_sessions WHERE batch = ? AND attendance_date = ? AND session_slot = ?',
      [batch, date, sessionSlot]
    );

    const recordById = new Map<number, { status: 'P' | 'A' | null; remarks: string }>();
    const recordByRoll = new Map<string, { status: 'P' | 'A' | null; remarks: string }>();
    if (existingSession) {
      const records = await db.query<{ student_id: number; roll_no: string; status: string; remarks: string }>(
        'SELECT student_id, roll_no, status, remarks FROM attendance_records WHERE session_id = ?',
        [existingSession.id]
      );
      for (const r of records) {
        const entry = {
          status: (r.status === 'A' ? 'A' : r.status === 'P' ? 'P' : null) as 'P' | 'A' | null,
          remarks: r.remarks || '',
        };
        recordById.set(Number(r.student_id), entry);
        if (r.roll_no) {
          recordByRoll.set(String(r.roll_no).trim().toUpperCase(), entry);
        }
      }
    }

    const enriched = students.map((s, idx) => {
      const rec = recordById.get(Number(s.id)) ?? recordByRoll.get(String(s.roll_no).trim().toUpperCase());
      return {
        id: Number(s.id),
        sno: idx + 1,
        masterSno: Number(s.master_sno),
        rollNo: s.roll_no,
        name: s.name,
        branch: s.branch,
        patBatch: s.pat_batch,
        batch: s.batch,
        status: rec ? rec.status : null,
        remarks: rec ? rec.remarks : '',
      };
    });

    res.json({
      batch,
      date,
      sessionSlot,
      savedSession: existingSession
        ? {
            id: Number(existingSession.id),
            markedByName: existingSession.marked_by_name,
            markedByUsername: existingSession.marked_by_username,
            updatedAt: existingSession.updated_at,
            presentCount: Number(existingSession.present_count),
            absentCount: Number(existingSession.absent_count),
            totalCount: Number(existingSession.total_count),
          }
        : null,
      students: enriched,
    });
  } catch (err) {
    console.error('Get batch students error:', err);
    res.status(500).json({ error: 'Failed to load students for batch.' });
  }
});
