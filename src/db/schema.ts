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
  audioPath: string | null;
  keyframePaths: string[] | null;
  videoPath: string | null;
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

export type McpServer = {
  id: string;
  name: string;
  url: string;
  createdAt: number;
};

export async function initDb(): Promise<void> {
  const database = getDb();
  await database.execute(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      prompt TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'draft',
      scriptText TEXT,
      audioPath TEXT,
      keyframePaths TEXT,
      videoPath TEXT,
      errorMessage TEXT,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL
    );
  `);

  // url is not treated as sensitive, so it's fine in SQLite; any auth token
  // for a server is kept out of this table, in the Keychain instead (same
  // reasoning as the BYOK vault).
  await database.execute(`
    CREATE TABLE IF NOT EXISTS mcp_servers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      createdAt INTEGER NOT NULL
    );
  `);

  // Migration: add columns that didn't exist in earlier versions of this
  // table. ALTER TABLE has no "IF NOT EXISTS" for columns, so ignore the
  // "duplicate column" error when it's already there.
  for (const column of ['audioPath TEXT', 'keyframePaths TEXT', 'videoPath TEXT']) {
    try {
      await database.execute(`ALTER TABLE projects ADD COLUMN ${column};`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes('duplicate column')) {
        throw err;
      }
    }
  }
}

function rowToProject(row: Record<string, unknown>): Project {
  const keyframePathsRaw = row.keyframePaths as string | null;
  return {
    id: row.id as string,
    prompt: row.prompt as string,
    stage: row.stage as PipelineStage,
    scriptText: (row.scriptText as string | null) ?? null,
    audioPath: (row.audioPath as string | null) ?? null,
    keyframePaths: keyframePathsRaw ? JSON.parse(keyframePathsRaw) : null,
    videoPath: (row.videoPath as string | null) ?? null,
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
    audioPath: null,
    keyframePaths: null,
    videoPath: null,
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
  fields?: {
    scriptText?: string;
    audioPath?: string;
    keyframePaths?: string[];
    videoPath?: string;
    errorMessage?: string | null;
  },
): Promise<void> {
  const database = getDb();
  await database.execute(
    `UPDATE projects SET stage = ?, scriptText = COALESCE(?, scriptText), audioPath = COALESCE(?, audioPath), keyframePaths = COALESCE(?, keyframePaths), videoPath = COALESCE(?, videoPath), errorMessage = ?, updatedAt = ? WHERE id = ?`,
    [
      stage,
      fields?.scriptText ?? null,
      fields?.audioPath ?? null,
      fields?.keyframePaths ? JSON.stringify(fields.keyframePaths) : null,
      fields?.videoPath ?? null,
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

function rowToMcpServer(row: Record<string, unknown>): McpServer {
  return {
    id: row.id as string,
    name: row.name as string,
    url: row.url as string,
    createdAt: row.createdAt as number,
  };
}

export async function createMcpServer(
  id: string,
  name: string,
  url: string,
): Promise<McpServer> {
  const now = Date.now();
  const database = getDb();
  await database.execute(
    `INSERT INTO mcp_servers (id, name, url, createdAt) VALUES (?, ?, ?, ?)`,
    [id, name, url, now],
  );
  return { id, name, url, createdAt: now };
}

export async function listMcpServers(): Promise<McpServer[]> {
  const database = getDb();
  const result = await database.execute(
    `SELECT * FROM mcp_servers ORDER BY createdAt DESC`,
  );
  return (result.rows ?? []).map(rowToMcpServer);
}

export async function deleteMcpServer(id: string): Promise<void> {
  const database = getDb();
  await database.execute(`DELETE FROM mcp_servers WHERE id = ?`, [id]);
}
