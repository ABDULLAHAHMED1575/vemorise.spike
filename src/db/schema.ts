import { open, type DB } from '@op-engineering/op-sqlite';

export type PipelineStage =
  | 'draft'
  | 'script'
  | 'audio'
  | 'visuals'
  | 'merge'
  | 'done'
  | 'failed';

export type Project = {
  id: string;
  prompt: string;
  stage: PipelineStage;
  scriptText: string | null;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
};

let db: DB | undefined;

export function getDb(): DB {
  if (!db) {
    db = open({ name: 'vemorise.db' });
  }
  return db;
}

export async function initDb(): Promise<void> {
  const database = getDb();
  await database.execute(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      prompt TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'draft',
      scriptText TEXT,
      errorMessage TEXT,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL
    );
  `);
}

function rowToProject(row: Record<string, unknown>): Project {
  return {
    id: row.id as string,
    prompt: row.prompt as string,
    stage: row.stage as PipelineStage,
    scriptText: (row.scriptText as string | null) ?? null,
    errorMessage: (row.errorMessage as string | null) ?? null,
    createdAt: row.createdAt as number,
    updatedAt: row.updatedAt as number,
  };
}

export async function createProject(
  id: string,
  prompt: string,
): Promise<Project> {
  const now = Date.now();
  const database = getDb();
  await database.execute(
    `INSERT INTO projects (id, prompt, stage, createdAt, updatedAt) VALUES (?, ?, 'draft', ?, ?)`,
    [id, prompt, now, now],
  );
  return {
    id,
    prompt,
    stage: 'draft',
    scriptText: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listProjects(): Promise<Project[]> {
  const database = getDb();
  const result = await database.execute(
    `SELECT * FROM projects ORDER BY createdAt DESC`,
  );
  return (result.rows ?? []).map(rowToProject);
}

export async function getProject(id: string): Promise<Project | null> {
  const database = getDb();
  const result = await database.execute(
    `SELECT * FROM projects WHERE id = ?`,
    [id],
  );
  const row = result.rows?.[0];
  return row ? rowToProject(row) : null;
}

export async function updateProjectStage(
  id: string,
  stage: PipelineStage,
  fields?: { scriptText?: string; errorMessage?: string | null },
): Promise<void> {
  const database = getDb();
  await database.execute(
    `UPDATE projects SET stage = ?, scriptText = COALESCE(?, scriptText), errorMessage = ?, updatedAt = ? WHERE id = ?`,
    [
      stage,
      fields?.scriptText ?? null,
      fields?.errorMessage ?? null,
      Date.now(),
      id,
    ],
  );
}

export async function deleteProject(id: string): Promise<void> {
  const database = getDb();
  await database.execute(`DELETE FROM projects WHERE id = ?`, [id]);
}
