import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireFacultyAuth } from '../auth.ts';

export const attendanceRouter = Router();

attendanceRouter.use(requireFacultyAuth);

interface SaveRecordInput {
  studentId: number;
  status: 'P' | 'A';
  remarks?: string;
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

attendanceRouter.post('/save', async (req, res) => {
  try {
    const batch = String(req.body?.batch ?? '').trim().toUpperCase();
    const date = String(req.body?.date ?? '').trim();
    const sessionSlot = req.body?.sessionSlot === 'AN' ? 'AN' : 'FN';
    const records = Array.isArray(req.body?.records) ? (req.body.records as SaveRecordInput[]) : [];

    if (!batch || !isValidIsoDate(date) || records.length === 0) {
      res.status(400).json({ error: 'Batch, valid date (YYYY-MM-DD), and attendance records are required.' });
      return;
    }

    const db = getDb();
    const batchStudents = await db.query<{
      id: number;
      roll_no: string;
      name: string;
      branch: string;
      pat_batch: string;
      batch: string;
    }>(
      'SELECT id, roll_no, name, branch, pat_batch, batch FROM students WHERE batch = ? AND is_active = 1 ORDER BY batch_sno ASC, id ASC',
      [batch]
    );

    if (batchStudents.length === 0) {
      res.status(404).json({ error: `No active students found for Batch ${batch}.` });
      return;
    }

    const incomingByStudentId = new Map<number, SaveRecordInput>();
    for (const r of records) {
      const sid = Number(r?.studentId);
      if (Number.isFinite(sid) && sid > 0) {
        incomingByStudentId.set(sid, r);
      }
    }

    const validated: Array<{
      studentId: number;
      rollNo: string;
      name: string;
      branch: string;
      patBatch: string;
      batch: string;
      status: 'P' | 'A';
      remarks: string;
    }> = [];

    const unmarkedRollNos: string[] = [];
    for (const st of batchStudents) {
      const sid = Number(st.id);
      const r = incomingByStudentId.get(sid);
      if (!r || (r.status !== 'P' && r.status !== 'A')) {
        unmarkedRollNos.push(st.roll_no);
        continue;
      }
      validated.push({
        studentId: sid,
        rollNo: st.roll_no,
        name: st.name,
        branch: st.branch,
        patBatch: st.pat_batch,
        batch: st.batch,
        status: r.status,
        remarks: String(r.remarks ?? '').trim().slice(0, 120),
      });
    }

    if (unmarkedRollNos.length > 0) {
      const preview = unmarkedRollNos.slice(0, 3).join(', ');
      const suffix = unmarkedRollNos.length > 3 ? ` +${unmarkedRollNos.length - 3} more` : '';
      res.status(400).json({
        error: `Every student must be marked Present or Absent (${unmarkedRollNos.length} unmarked: ${preview}${suffix}).`,
      });
      return;
    }

    const presentCount = validated.filter((v) => v.status === 'P').length;
    const absentCount = validated.length - presentCount;
    const now = new Date().toISOString();
    const faculty = req.faculty!;

    const sessionId = await db.transaction(async (tx) => {
      const existing = await tx.queryOne<{ id: number }>(
        'SELECT id FROM attendance_sessions WHERE batch = ? AND attendance_date = ? AND session_slot = ?',
        [batch, date, sessionSlot]
      );

      let sid: number;
      if (existing) {
        sid = Number(existing.id);
        await tx.exec(
          'UPDATE attendance_sessions SET marked_by_username = ?, marked_by_name = ?, total_count = ?, present_count = ?, absent_count = ?, updated_at = ? WHERE id = ?',
          [faculty.username, faculty.fullName, validated.length, presentCount, absentCount, now, sid]
        );
        await tx.exec('DELETE FROM attendance_records WHERE session_id = ?', [sid]);
      } else {
        const inserted = await tx.exec(
          'INSERT INTO attendance_sessions (batch, attendance_date, session_slot, marked_by_username, marked_by_name, total_count, present_count, absent_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [batch, date, sessionSlot, faculty.username, faculty.fullName, validated.length, presentCount, absentCount, now]
        );
        if (inserted.lastInsertId) {
          sid = inserted.lastInsertId;
        } else {
          const row = await tx.queryOne<{ id: number }>(
            'SELECT id FROM attendance_sessions WHERE batch = ? AND attendance_date = ? AND session_slot = ?',
            [batch, date, sessionSlot]
          );
          sid = Number(row!.id);
        }
      }

      const chunkSize = 100;
      for (let i = 0; i < validated.length; i += chunkSize) {
        const chunk = validated.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params: Array<string | number> = [];
        for (const item of chunk) {
          params.push(
            sid,
            item.studentId,
            item.rollNo,
            item.name,
            item.branch,
            item.patBatch,
            item.batch,
            item.status,
            item.remarks
          );
        }
        await tx.exec(
          `INSERT INTO attendance_records (session_id, student_id, roll_no, student_name, branch, pat_batch, batch, status, remarks) VALUES ${placeholders}`,
          params
        );
      }

      return sid;
    });

    res.json({
      ok: true,
      session: {
        id: sessionId,
        batch,
        date,
        sessionSlot,
        totalCount: validated.length,
        presentCount,
        absentCount,
        markedByName: faculty.fullName,
        markedByUsername: faculty.username,
        updatedAt: now,
      },
    });
  } catch (err) {
    console.error('Save attendance error:', err);
    res.status(500).json({ error: 'Failed to save attendance.' });
  }
});

attendanceRouter.get('/history', async (req, res) => {
  try {
    const batch = String(req.query.batch ?? '').trim().toUpperCase();
    const date = String(req.query.date ?? '').trim();
    const sessionSlot = String(req.query.session ?? '').trim().toUpperCase();

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (batch) {
      conditions.push('batch = ?');
      params.push(batch);
    }
    if (date) {
      conditions.push('attendance_date = ?');
      params.push(date);
    }
    if (sessionSlot === 'FN' || sessionSlot === 'AN') {
      conditions.push('session_slot = ?');
      params.push(sessionSlot);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const db = getDb();
    const sessions = await db.query<{
      id: number;
      batch: string;
      attendance_date: string;
      session_slot: string;
      marked_by_username: string;
      marked_by_name: string;
      total_count: number;
      present_count: number;
      absent_count: number;
      updated_at: string;
    }>(
      `SELECT id, batch, attendance_date, session_slot, marked_by_username, marked_by_name, total_count, present_count, absent_count, updated_at FROM attendance_sessions ${whereClause} ORDER BY attendance_date DESC, updated_at DESC LIMIT 200`,
      params
    );

    res.json({
      sessions: sessions.map((s) => ({
        id: Number(s.id),
        batch: s.batch,
        date: s.attendance_date,
        sessionSlot: s.session_slot,
        markedByUsername: s.marked_by_username,
        markedByName: s.marked_by_name,
        totalCount: Number(s.total_count),
        presentCount: Number(s.present_count),
        absentCount: Number(s.absent_count),
        updatedAt: s.updated_at,
      })),
    });
  } catch (err) {
    console.error('History error:', err);
    res.status(500).json({ error: 'Failed to fetch attendance history.' });
  }
});

attendanceRouter.get('/session/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const db = getDb();
    const session = await db.queryOne<{
      id: number;
      batch: string;
      attendance_date: string;
      session_slot: string;
      marked_by_username: string;
      marked_by_name: string;
      total_count: number;
      present_count: number;
      absent_count: number;
      updated_at: string;
    }>('SELECT * FROM attendance_sessions WHERE id = ?', [id]);

    if (!session) {
      res.status(404).json({ error: 'Attendance session not found.' });
      return;
    }

    const records = await db.query<{
      student_id: number;
      roll_no: string;
      student_name: string;
      branch: string;
      pat_batch: string;
      batch: string;
      status: 'P' | 'A';
      remarks: string;
    }>(
      'SELECT student_id, roll_no, student_name, branch, pat_batch, batch, status, remarks FROM attendance_records WHERE session_id = ? ORDER BY id ASC',
      [id]
    );

    res.json({
      session: {
        id: Number(session.id),
        batch: session.batch,
        date: session.attendance_date,
        sessionSlot: session.session_slot,
        markedByUsername: session.marked_by_username,
        markedByName: session.marked_by_name,
        totalCount: Number(session.total_count),
        presentCount: Number(session.present_count),
        absentCount: Number(session.absent_count),
        updatedAt: session.updated_at,
      },
      records: records.map((r, i) => ({
        id: Number(r.student_id),
        sno: i + 1,
        rollNo: r.roll_no,
        name: r.student_name,
        branch: r.branch,
        patBatch: r.pat_batch,
        batch: r.batch,
        status: r.status,
        remarks: r.remarks || '',
      })),
    });
  } catch (err) {
    console.error('Get session error:', err);
    res.status(500).json({ error: 'Failed to load attendance session.' });
  }
});

attendanceRouter.delete('/session/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const db = getDb();
    const session = await db.queryOne<{ id: number; marked_by_username: string }>(
      'SELECT id, marked_by_username FROM attendance_sessions WHERE id = ?',
      [id]
    );
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (req.faculty!.role !== 'coordinator' && session.marked_by_username !== req.faculty!.username) {
      res.status(403).json({ error: 'Only the faculty who marked this session or a coordinator can delete it.' });
      return;
    }

    await db.exec('DELETE FROM attendance_sessions WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete session error:', err);
    res.status(500).json({ error: 'Failed to delete session.' });
  }
});
