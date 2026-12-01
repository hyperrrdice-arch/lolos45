import "server-only";
import type Database from "better-sqlite3";

// Retrieval FTS5 (PRD §9.2): BM25, filter topik, sitasi wajib dari hasil retrieval nyata.
// Query dinormalisasi menjadi token dan di-bind sebagai parameter — tidak ada MATCH mentah dari pengguna.
export interface Chunk {
  id: string;
  sourceId: string;
  locator: string;
  body: string;
  topicId: string | null;
  rank: number;
}

export function searchChunks(d: Database.Database, query: string, topicId: string | null, limit = 5): Chunk[] {
  const tokens = query
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3)
    .slice(0, 12);
  if (!tokens.length) return [];
  const match = tokens.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
  const rows = d
    .prepare(
      `SELECT c.id, c.source_id, c.locator, c.body, c.topic_id, bm25(knowledge_fts) as rank
       FROM knowledge_fts f JOIN knowledge_chunks c ON c.rowid = f.rowid
       WHERE knowledge_fts MATCH ? AND c.status='approved' AND (? IS NULL OR c.topic_id = ? OR c.topic_id IS NULL)
       ORDER BY rank LIMIT ?`,
    )
    .all(match, topicId, topicId, limit) as { id: string; source_id: string; locator: string; body: string; topic_id: string | null; rank: number }[];
  return rows.map((r) => ({ id: r.id, sourceId: r.source_id, locator: r.locator, body: r.body, topicId: r.topic_id, rank: r.rank }));
}
