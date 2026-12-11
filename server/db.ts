import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import pg from 'pg';

const require = createRequire(import.meta.url);

export type SqlParam = string | number | null;
export type DbDialect = 'sqlite' | 'postgres';

interface DbClient {
  dialect: DbDialect;
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  exec(sql: string, params?: SqlParam[]): Promise<{ lastInsertId?: number; changes?: number }>;
  execRaw(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

function toPgSql(sql: string): string {
  let idx = 0;
  let out = '';
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

class SqliteDb implements DbClient {
  dialect: DbDialect = 'sqlite';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private db: any;

  constructor(filePath: string) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const { DatabaseSync } = require('node:sqlite');
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    return stmt.get(...params) as T | undefined;
  }

  async exec(sql: string, params: SqlParam[] = []): Promise<{ lastInsertId?: number; changes?: number }> {
    const stmt = this.db.prepare(sql);
    const info = stmt.run(...params);
    return {
      lastInsertId: typeof info.lastInsertRowid === 'bigint' ? Number(info.lastInsertRowid) : Number(info.lastInsertRowid ?? 0),
      changes: Number(info.changes ?? 0),
    };
  }

  async execRaw(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    this.db.exec('BEGIN');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}

class PostgresDb implements DbClient {
  dialect: DbDialect = 'postgres';
  private pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({
      connectionString,
      ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    });
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const res = await this.pool.query(toPgSql(sql), params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows[0];
  }

  private preparePgInsert(sql: string): string {
    const pgSql = toPgSql(sql);
    const hasIdCol = /^\s*INSERT\s+INTO\s+(faculty_users|students|attendance_sessions|attendance_records)\b/i.test(pgSql);
    const isInsert = hasIdCol && !/\bRETURNING\b/i.test(pgSql);
    return isInsert ? `${pgSql} RETURNING id` : pgSql;
  }

  async exec(sql: string, params: SqlParam[] = []): Promise<{ lastInsertId?: number; changes?: number }> {
    const pgSql = this.preparePgInsert(sql);
    const res = await this.pool.query(pgSql, params);
    return {
      lastInsertId: res.rows?.[0]?.id ? Number(res.rows[0].id) : undefined,
      changes: res.rowCount ?? 0,
    };
  }

  async execRaw(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const preparePgInsert = this.preparePgInsert.bind(this);
    const txDb: DbClient = {
      dialect: 'postgres',
      query: async <R = Record<string, unknown>>(sql: string, params: SqlParam[] = []) => {
        const res = await client.query(toPgSql(sql), params);
        return res.rows as R[];
      },
      queryOne: async <R = Record<string, unknown>>(sql: string, params: SqlParam[] = []) => {
        const res = await client.query(toPgSql(sql), params);
        return res.rows[0] as R | undefined;
      },
      exec: async (sql: string, params: SqlParam[] = []) => {
        const pgSql = preparePgInsert(sql);
        const res = await client.query(pgSql, params);
        return {
          lastInsertId: res.rows?.[0]?.id ? Number(res.rows[0].id) : undefined,
          changes: res.rowCount ?? 0,
        };
      },
      execRaw: async (sql: string) => {
        await client.query(sql);
      },
      transaction: async <R>(inner: (t: DbClient) => Promise<R>) => inner(txDb),
    };
    try {
      await client.query('BEGIN');
      const out = await fn(txDb);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

let dbInstance: DbClient | null = null;

export function getDb(): DbClient {
  if (!dbInstance) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (databaseUrl) {
      dbInstance = new PostgresDb(databaseUrl);
    } else {
      const sqlitePath = process.env.SQLITE_PATH?.trim() || path.resolve(process.cwd(), 'data', 'attendance.db');
      dbInstance = new SqliteDb(sqlitePath);
    }
  }
  return dbInstance;
}

export async function initSchema(): Promise<void> {
  const db = getDb();
  const idCol = db.dialect === 'postgres' ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';

  await db.execRaw(`
    CREATE TABLE IF NOT EXISTS faculty_users (
      id ${idCol},
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'AI Experience Centre',
      role TEXT NOT NULL DEFAULT 'faculty',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id ${idCol},
      master_sno INTEGER NOT NULL,
      batch_sno INTEGER NOT NULL,
      roll_no TEXT NOT NULL,
      name TEXT NOT NULL,
      branch TEXT NOT NULL,
      pat_batch TEXT NOT NULL,
      batch TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_students_batch ON students (batch);
    CREATE INDEX IF NOT EXISTS idx_students_roll ON students (roll_no);

    CREATE TABLE IF NOT EXISTS attendance_sessions (
      id ${idCol},
      batch TEXT NOT NULL,
      attendance_date TEXT NOT NULL,
      session_slot TEXT NOT NULL,
      marked_by_username TEXT NOT NULL,
      marked_by_name TEXT NOT NULL,
      total_count INTEGER NOT NULL,
      present_count INTEGER NOT NULL,
      absent_count INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (batch, attendance_date, session_slot)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id ${idCol},
      session_id INTEGER NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      roll_no TEXT NOT NULL,
      student_name TEXT NOT NULL,
      branch TEXT NOT NULL,
      pat_batch TEXT NOT NULL,
      batch TEXT NOT NULL,
      status TEXT NOT NULL,
      remarks TEXT NOT NULL DEFAULT '',
      UNIQUE (session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_sessions_date_slot ON attendance_sessions (attendance_date, session_slot);
    CREATE INDEX IF NOT EXISTS idx_attendance_records_session ON attendance_records (session_id);
  `);
}
