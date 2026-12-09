import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireFacultyAuth } from '../auth.ts';

export const studentsRouter = Router();
studentsRouter.use(requireFacultyAuth);

interface ImportedStudent {
  rollNo: string;
  name: string;
  branch: string;
  patBatch?: string;
  batch: string;
}

studentsRouter.get('/export', async (_req, res) => {
  try {
    const db = getDb();
    const students = await db.query<{
      master_sno: number;
      roll_no: string;
      name: string;
      branch: string;
      pat_batch: string;
      batch: string;
    }>('SELECT master_sno, roll_no, name, branch, pat_batch, batch FROM students WHERE is_active = 1 ORDER BY batch ASC, batch_sno ASC, id ASC');
    res.json({ students });
  } catch (err) {
    console.error('Export students error:', err);
    res.status(500).json({ error: 'Failed to export student list.' });
  }
});

studentsRouter.post('/import', async (req, res) => {
  try {
    const rawList = Array.isArray(req.body?.students) ? (req.body.students as ImportedStudent[]) : [];
    const mode = req.body?.mode === 'append' ? 'append' : 'replace';

    if (rawList.length === 0) {
      res.status(400).json({ error: 'No student rows provided for import.' });
      return;
    }

    const cleaned: Array<{
      masterSno: number;
      batchSno: number;
      rollNo: string;
      name: string;
      branch: string;
      patBatch: string;
      batch: string;
    }> = [];

    const batchCounts: Record<string, number> = {};
    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i];
      const rollNo = String(item.rollNo ?? '').trim().toUpperCase();
      const name = String(item.name ?? '').trim();
      const branch = String(item.branch ?? '').trim() || 'CSE';
      const patBatch = String(item.patBatch ?? '').trim().toUpperCase() || '-';
      const batch = String(item.batch ?? '').trim().toUpperCase();
      if (!rollNo || !name || !batch) continue;
      batchCounts[batch] = (batchCounts[batch] || 0) + 1;
      cleaned.push({
        masterSno: i + 1,
        batchSno: batchCounts[batch],
        rollNo,
        name,
        branch,
        patBatch,
        batch,
      });
    }

    if (cleaned.length === 0) {
      res.status(400).json({ error: 'Could not find valid Roll No, Name, and Batch columns.' });
      return;
    }

    const db = getDb();
    await db.transaction(async (tx) => {
      if (mode === 'replace') {
        await tx.exec('UPDATE students SET is_active = 0');
      }
      for (const s of cleaned) {
        await tx.exec(
          'INSERT INTO students (master_sno, batch_sno, roll_no, name, branch, pat_batch, batch, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
          [s.masterSno, s.batchSno, s.rollNo, s.name, s.branch, s.patBatch, s.batch]
        );
      }
    });

    res.json({
      ok: true,
      importedCount: cleaned.length,
      batches: batchCounts,
    });
  } catch (err) {
    console.error('Import students error:', err);
    res.status(500).json({ error: 'Failed to import students.' });
  }
});
