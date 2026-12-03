import type Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { newId } from "../auth/password";
import { ServiceError } from "./attempts";
import { SkbQuestionSchema, type SkbQuestion } from "@/domain/skb/question";
import { SkbSourceSchema, type SkbSource } from "@/domain/skb/source";

// Mesin impor + registry SKB (Brief Upgrade SKB F2, jalur impor & persetujuan).
// Pola mengikuti importer SKD (preview -> commit) tetapi persisten: payload
// preview disimpan di skb_import_runs (migrasi 005) bersama hash manifest dan
// masa berlaku, sehingga commit memvalidasi ulang dari payload tersimpan —
// bukan dari memori proses. Item baru SELALU masuk needs_review; field status
// pada berkas masukan tidak pernah menerbitkan item.

export type SkbSplit = "learning" | "simulation";
export type SkbRowStatus = "accepted" | "rejected" | "duplicate" | "conflict" | "license_unclear";

export interface SkbImportRow {
  index: number;
  id: string | null;
  status: SkbRowStatus;
  issues: string[];
  duplicateOf?: string;
}

export interface SkbImportCounts {
  total: number;
  accepted: number;
  rejected: number;
  duplicates: number;
  conflicts: number;
  licenseUnclear: number;
}

const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LINES = 5000;
export const SKB_IMPORT_MAX_BYTES = 10 * 1024 * 1024;

// ---------- Registry sumber ----------

interface SourceRow {
  id: string; title: string; publisher: string | null; doc_number: string | null; url: string | null;
  kind: string; accessed_at: string | null; version: string | null; locator: string | null;
  claim_scope: string | null; scope_json: string; validity_status: string; license_status: string;
  license_evidence: string | null; attribution: string | null; reviewer: string | null; status: string;
}

function sourceDto(r: SourceRow) {
  return {
    id: r.id, title: r.title, publisher: r.publisher, docNumber: r.doc_number, url: r.url,
    kind: r.kind, accessedAt: r.accessed_at, version: r.version, locator: r.locator,
    claimScope: r.claim_scope, scope: JSON.parse(r.scope_json) as Record<string, unknown>,
    validityStatus: r.validity_status, licenseStatus: r.license_status,
    licenseEvidence: r.license_evidence, attribution: r.attribution, reviewer: r.reviewer, status: r.status,
  };
}

export function listSkbSources(d: Database.Database) {
  const rows = d.prepare("SELECT * FROM skb_sources ORDER BY id").all() as SourceRow[];
  return rows.map(sourceDto);
}

export function getSkbSource(d: Database.Database, id: string) {
  const row = d.prepare("SELECT * FROM skb_sources WHERE id=?").get(id) as SourceRow | undefined;
  return row ? sourceDto(row) : null;
}

/** Sinkronkan entri registry (berkas = sumber kebenaran) ke tabel. Idempoten. */
export function syncSkbSources(d: Database.Database, entries: SkbSource[]): { inserted: number; updated: number } {
  let inserted = 0;
  let updated = 0;
  const now = new Date().toISOString();
  d.transaction(() => {
    for (const e of entries) {
      const exists = d.prepare("SELECT id FROM skb_sources WHERE id=?").get(e.id);
      d.prepare(
        `INSERT INTO skb_sources(id, title, publisher, doc_number, url, kind, accessed_at, version, locator, claim_scope, license_status, license_evidence, attribution, reviewer, status, created_at, scope_json, validity_status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, publisher=excluded.publisher, doc_number=excluded.doc_number,
           url=excluded.url, kind=excluded.kind, accessed_at=excluded.accessed_at, version=excluded.version,
           locator=excluded.locator, claim_scope=excluded.claim_scope, license_status=excluded.license_status,
           license_evidence=excluded.license_evidence, attribution=excluded.attribution, reviewer=excluded.reviewer,
           status=excluded.status, scope_json=excluded.scope_json, validity_status=excluded.validity_status`,
      ).run(
        e.id, e.title, e.publisher ?? null, e.docNumber ?? null, e.url ?? null, e.kind, e.accessedAt ?? null,
        e.version ?? null, e.locator ?? null, e.claimScope ?? null, e.licenseStatus, e.licenseEvidence ?? null,
        e.attribution ?? null, e.reviewer ?? null, e.status, now, JSON.stringify(e.scope ?? {}), e.validityStatus,
      );
      if (exists) updated++; else inserted++;
    }
  })();
  return { inserted, updated };
}

export function parseSkbSourcesJsonl(text: string): SkbSource[] {
  const lines = text.split("\n").filter((l) => l.trim().length);
  return lines.map((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new ServiceError("VALIDATION", 422, `Registry sumber baris ${i + 1}: JSON tidak valid`);
    }
    const v = SkbSourceSchema.safeParse(parsed);
    if (!v.success) {
      throw new ServiceError("VALIDATION", 422, `Registry sumber baris ${i + 1}: ${v.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
    }
    return v.data;
  });
}

// ---------- Fingerprint & hash ----------

function normalizeText(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Fingerprint brief §4: stem ternormalisasi + multiset teks opsi. */
export function skbFingerprint(q: Pick<SkbQuestion, "stem" | "options">): string {
  const opts = q.options.map((o) => normalizeText(o.text)).sort();
  return createHash("sha256").update(`${normalizeText(q.stem)}||${opts.join("||")}`).digest("hex");
}

export function skbContentHash(q: SkbQuestion): string {
  return createHash("sha256")
    .update(JSON.stringify({
      id: q.id, revision: q.revision, familyId: q.familyId, trackRevisionId: q.trackRevisionId,
      topicId: q.topicId, indicatorId: q.indicatorId, stem: q.stem,
      options: q.options.map((o) => ({ id: o.id, text: o.text })),
      answerOptionId: q.answerOptionId, optionOrder: q.optionOrder, rationales: q.rationales,
      explanation: q.explanation, difficulty: q.difficulty, sourceRefs: q.sourceRefs, origin: q.origin,
    }))
    .digest("hex");
}

// ---------- Validasi baris ----------

interface ExistingIndex {
  byIdRevision: Map<string, string>; // `${id}@${revision}` -> content_hash
  knownIds: Set<string>;
  byFingerprint: Map<string, { questionId: string; answerText: string }>;
  families: Map<string, { trackRevisionId: string; split: SkbSplit }>;
}

function buildExistingIndex(d: Database.Database, trackRevisionId: string): ExistingIndex {
  const byIdRevision = new Map<string, string>();
  const knownIds = new Set<string>();
  const byFingerprint = new Map<string, { questionId: string; answerText: string }>();
  const revisions = d
    .prepare(
      `SELECT q.id, q.current_revision FROM skb_questions q WHERE q.track_revision_id=?`,
    )
    .all(trackRevisionId) as { id: string; current_revision: number }[];
  for (const q of revisions) {
    knownIds.add(q.id);
    const allRevs = d.prepare("SELECT revision, content_hash FROM skb_question_revisions WHERE question_id=?").all(q.id) as { revision: number; content_hash: string }[];
    for (const r of allRevs) byIdRevision.set(`${q.id}@${r.revision}`, r.content_hash);
    const rev = d.prepare("SELECT stem, answer_option_id FROM skb_question_revisions WHERE question_id=? AND revision=?").get(q.id, q.current_revision) as { stem: string; answer_option_id: string };
    const opts = d.prepare("SELECT option_id, text FROM skb_question_options WHERE question_id=? AND revision=?").all(q.id, q.current_revision) as { option_id: string; text: string }[];
    const answer = opts.find((o) => o.option_id === rev.answer_option_id);
    byFingerprint.set(
      skbFingerprint({ stem: rev.stem, options: opts.map((o) => ({ id: o.option_id as SkbQuestion["options"][number]["id"], text: o.text })) }),
      { questionId: q.id, answerText: normalizeText(answer?.text ?? "") },
    );
  }
  const families = new Map<string, { trackRevisionId: string; split: SkbSplit }>();
  const famRows = d.prepare("SELECT id, track_revision_id, split FROM skb_question_families").all() as { id: string; track_revision_id: string; split: SkbSplit }[];
  for (const f of famRows) families.set(f.id, { trackRevisionId: f.track_revision_id, split: f.split });
  return { byIdRevision, knownIds, byFingerprint, families };
}

function validateLines(d: Database.Database, jsonl: string, batchSplit: SkbSplit): { rows: SkbImportRow[]; accepted: { question: SkbQuestion; split: SkbSplit }[]; counts: SkbImportCounts } {
  const lines = jsonl.split("\n").filter((l) => l.trim().length);
  if (lines.length > MAX_LINES) throw new ServiceError("VALIDATION", 422, `Terlalu banyak baris (maks ${MAX_LINES} per impor)`);
  const rows: SkbImportRow[] = [];
  const accepted: { question: SkbQuestion; split: SkbSplit }[] = [];
  // Indeks per track revision dibangun malas (lazy) sesuai kebutuhan baris.
  const indexByTrack = new Map<string, ExistingIndex>();
  const indexFor = (revId: string) => {
    let idx = indexByTrack.get(revId);
    if (!idx) {
      idx = buildExistingIndex(d, revId);
      indexByTrack.set(revId, idx);
    }
    return idx;
  };
  const seenInFile = new Map<string, string>(); // id@revision -> hash
  const seenFingerprints = new Map<string, { questionId: string; answerText: string }>();

  lines.forEach((line, i) => {
    const reject = (id: string | null, issues: string[], status: SkbRowStatus = "rejected", duplicateOf?: string) => {
      rows.push({ index: i, id, status, issues, ...(duplicateOf ? { duplicateOf } : {}) });
    };
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      reject(null, ["JSON tidak valid"]);
      return;
    }
    const raw = parsed as Record<string, unknown>;
    const warnings: string[] = [];
    // Field status dari berkas TIDAK pernah dihormati: dicatat lalu dibuang
    // sebelum validasi skema ketat (brief: status berasal dari server).
    for (const key of ["status", "reviewStatus", "approved"]) {
      if (key in raw) {
        warnings.push(`Field "${key}" pada berkas diabaikan — status ditetapkan server; item masuk sebagai needs_review.`);
        delete raw[key];
      }
    }
    const v = SkbQuestionSchema.safeParse(raw);
    if (!v.success) {
      reject(typeof raw.id === "string" ? raw.id : null, v.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`));
      return;
    }
    const q = v.data;
    const rev = d.prepare("SELECT id FROM skb_track_revisions WHERE id=?").get(q.trackRevisionId);
    if (!rev) {
      reject(q.id, [`trackRevisionId tidak dikenal: ${q.trackRevisionId}`]);
      return;
    }
    const topic = d.prepare("SELECT id FROM skb_topics WHERE id=? AND track_revision_id=?").get(q.topicId, q.trackRevisionId);
    if (!topic) {
      reject(q.id, [`topicId tidak termasuk track revision ini: ${q.topicId}`]);
      return;
    }
    const indicator = d.prepare("SELECT id FROM skb_indicators WHERE id=? AND topic_id=?").get(q.indicatorId, q.topicId);
    if (!indicator) {
      reject(q.id, [`indicatorId tidak termasuk topik ini: ${q.indicatorId}`]);
      return;
    }
    // Rujukan & hak pakai: semua rujukan wajib terdaftar di registry.
    const licenseIssues: string[] = [];
    let hasImportLicense = false;
    for (const ref of q.sourceRefs) {
      const src = d.prepare("SELECT license_status, validity_status FROM skb_sources WHERE id=?").get(ref.id) as { license_status: string; validity_status: string } | undefined;
      if (!src) {
        reject(q.id, [`Rujukan sumber tidak terdaftar di registry: ${ref.id}`]);
        return;
      }
      if (src.license_status === "rejected") licenseIssues.push(`Sumber ${ref.id} berstatus hak pakai rejected — tidak boleh dipakai.`);
      else if (src.license_status === "unknown") licenseIssues.push(`Status hak pakai sumber ${ref.id} belum jelas (unknown).`);
      if (src.license_status === "redistributable" || src.license_status === "private_import") hasImportLicense = true;
      if (src.validity_status === "historical" || src.validity_status === "superseded") {
        warnings.push(`Sumber ${ref.id} berstatus ${src.validity_status} — hanya pembanding historis; kunci wajib ditinjau terhadap sumber berlaku.`);
      }
    }
    if (q.origin === "licensed_import" && !hasImportLicense) {
      licenseIssues.push("origin licensed_import membutuhkan sekurang-kurangnya satu rujukan redistributable/private_import.");
    }
    if (licenseIssues.length) {
      reject(q.id, [...licenseIssues, ...warnings], "license_unclear");
      return;
    }
    // Famili: tidak boleh melintasi track revision atau split.
    const idx = indexFor(q.trackRevisionId);
    const fam = idx.families.get(q.familyId);
    let split: SkbSplit = batchSplit;
    if (fam) {
      if (fam.trackRevisionId !== q.trackRevisionId) {
        reject(q.id, [`familyId ${q.familyId} sudah terikat ke track revision lain.`], "conflict");
        return;
      }
      split = fam.split;
    }
    // Duplikat / konflik ID+revisi.
    const hash = skbContentHash(q);
    const key = `${q.id}@${q.revision}`;
    const existingHash = idx.byIdRevision.get(key) ?? seenInFile.get(key);
    if (existingHash) {
      if (existingHash === hash) {
        reject(q.id, ["ID+revisi sudah terdaftar dengan isi yang sama — tidak digandakan."], "duplicate", q.id);
        return;
      }
      reject(q.id, ["ID+revisi sama dengan isi berbeda — konflik; revisi baru diterbitkan lewat alur review, bukan impor ulang."], "conflict");
      return;
    }
    if (idx.knownIds.has(q.id) || [...seenInFile.keys()].some((k) => k.startsWith(`${q.id}@`))) {
      reject(q.id, ["ID soal sudah terdaftar pada revisi lain — konflik; gunakan alur penerbitan revisi."], "conflict");
      return;
    }
    // Duplikat fingerprint (stem + multiset opsi) dalam cakupan track revision.
    const fp = skbFingerprint(q);
    const answerText = normalizeText(q.options.find((o) => o.id === q.answerOptionId)?.text ?? "");
    const dup = idx.byFingerprint.get(fp) ?? seenFingerprints.get(fp);
    if (dup) {
      if (dup.answerText === answerText) {
        reject(q.id, [`Duplikat struktur dari ${dup.questionId} (stem + opsi sama, kunci sama).`], "duplicate", dup.questionId);
        return;
      }
      reject(q.id, [`Duplikat struktur dari ${dup.questionId} dengan KUNCI BERBEDA — konflik kunci, wajib karantina & tinjau manual.`], "conflict", dup.questionId);
      return;
    }
    seenInFile.set(key, hash);
    seenFingerprints.set(fp, { questionId: q.id, answerText });
    rows.push({ index: i, id: q.id, status: "accepted", issues: warnings });
    accepted.push({ question: q, split });
  });

  const counts: SkbImportCounts = {
    total: rows.length,
    accepted: rows.filter((r) => r.status === "accepted").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
    duplicates: rows.filter((r) => r.status === "duplicate").length,
    conflicts: rows.filter((r) => r.status === "conflict").length,
    licenseUnclear: rows.filter((r) => r.status === "license_unclear").length,
  };
  return { rows, accepted, counts };
}

// ---------- Preview & commit ----------

export interface SkbImportPreviewResult {
  runId: string;
  manifestHash: string;
  schemaVersion: string;
  split: SkbSplit;
  expiresAt: string;
  counts: SkbImportCounts;
  rows: SkbImportRow[];
}

export function previewSkbImport(d: Database.Database, ownerUserId: string, jsonl: string, split: SkbSplit = "learning"): SkbImportPreviewResult {
  if (Buffer.byteLength(jsonl, "utf8") > SKB_IMPORT_MAX_BYTES) {
    throw new ServiceError("VALIDATION", 413, "Berkas melebihi 10MB");
  }
  const { rows, counts } = validateLines(d, jsonl, split);
  const runId = newId("ski_");
  const manifestHash = createHash("sha256").update(jsonl).digest("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PREVIEW_TTL_MS).toISOString();
  d.prepare(
    `INSERT INTO skb_import_runs(id, owner_user_id, manifest_hash, schema_version, stage, counts_json, reasons_json, created_at, payload_text, expires_at)
     VALUES (?,?,?,'skb-question.v1','preview',?,?,?,?,?)`,
  ).run(runId, ownerUserId, manifestHash, JSON.stringify({ split, ...counts }), JSON.stringify(rows), now.toISOString(), jsonl, expiresAt);
  return { runId, manifestHash, schemaVersion: "skb-question.v1", split, expiresAt, counts, rows };
}

interface ImportRunRow {
  id: string; owner_user_id: string; manifest_hash: string; stage: string;
  counts_json: string; payload_text: string | null; expires_at: string | null; committed_at: string | null;
}

export function commitSkbImport(d: Database.Database, runId: string, userId: string): { runId: string; inserted: number; skippedExisting: number; alreadyCommitted: boolean } {
  const run = d.prepare("SELECT * FROM skb_import_runs WHERE id=?").get(runId) as ImportRunRow | undefined;
  // Objek milik pengguna lain = 404 (pola kontrak brief), bukan 403.
  if (!run || run.owner_user_id !== userId) throw new ServiceError("NOT_FOUND", 404, "Preview impor tidak ditemukan");
  const stored = JSON.parse(run.counts_json) as Record<string, unknown>;
  if (run.stage === "committed") {
    return { runId, inserted: (stored.inserted as number) ?? 0, skippedExisting: (stored.skippedExisting as number) ?? 0, alreadyCommitted: true };
  }
  if (run.stage !== "preview") throw new ServiceError("CONFLICT", 409, "Preview impor tidak dalam tahap preview");
  if (run.expires_at && new Date(run.expires_at).getTime() <= Date.now()) {
    throw new ServiceError("EXPIRED", 410, "Preview impor kedaluwarsa. Jalankan preview lagi.");
  }
  if (!run.payload_text) throw new ServiceError("CONFLICT", 409, "Payload preview tidak tersimpan");
  const split = (stored.split as SkbSplit) ?? "learning";
  // Validasi ulang penuh terhadap keadaan DB saat ini, lalu impor transaksional.
  const { accepted, counts } = validateLines(d, run.payload_text, split);
  const now = new Date().toISOString();
  let inserted = 0;
  d.transaction(() => {
    for (const { question: q, split: itemSplit } of accepted) {
      const famExists = d.prepare("SELECT id FROM skb_question_families WHERE id=?").get(q.familyId);
      if (!famExists) {
        d.prepare("INSERT INTO skb_question_families(id, track_revision_id, split, created_at) VALUES (?,?,?,?)").run(q.familyId, q.trackRevisionId, itemSplit, now);
      }
      d.prepare(
        "INSERT INTO skb_questions(id, family_id, track_revision_id, topic_id, indicator_id, current_revision, status, origin, created_at) VALUES (?,?,?,?,?,?,'needs_review',?,?)",
      ).run(q.id, q.familyId, q.trackRevisionId, q.topicId, q.indicatorId, q.revision, q.origin, now);
      d.prepare(
        `INSERT INTO skb_question_revisions(question_id, revision, kind, stem, explanation, answer_option_id, option_order, difficulty, rationales_json, source_refs_json, content_hash)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(q.id, q.revision, q.kind, q.stem, q.explanation, q.answerOptionId, q.optionOrder, q.difficulty, JSON.stringify(q.rationales), JSON.stringify(q.sourceRefs), skbContentHash(q));
      for (const opt of q.options) {
        d.prepare("INSERT INTO skb_question_options(question_id, revision, option_id, text) VALUES (?,?,?,?)").run(q.id, q.revision, opt.id, opt.text);
      }
      inserted++;
    }
    d.prepare("UPDATE skb_import_runs SET stage='committed', committed_at=?, counts_json=? WHERE id=?").run(
      now, JSON.stringify({ ...stored, ...counts, inserted, skippedExisting: counts.duplicates }), runId,
    );
  })();
  return { runId, inserted, skippedExisting: counts.duplicates, alreadyCommitted: false };
}

// ---------- Antrean review & persetujuan ----------

export function listSkbReviewQueue(d: Database.Database, status?: string) {
  const rows = d
    .prepare(
      `SELECT q.id, q.status, q.origin, q.track_revision_id, q.topic_id, q.current_revision, f.split,
              r.stem, r.difficulty, t.label AS topic_label
       FROM skb_questions q
       JOIN skb_question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision
       JOIN skb_question_families f ON f.id=q.family_id
       JOIN skb_topics t ON t.id=q.topic_id
       ${status ? "WHERE q.status=?" : "WHERE q.status IN ('draft','needs_review','quarantined')"}
       ORDER BY q.created_at, q.id LIMIT 500`,
    )
    .all(...(status ? [status] : [])) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as string, status: r.status as string, origin: r.origin as string,
    trackRevisionId: r.track_revision_id as string, topicId: r.topic_id as string,
    topicLabel: r.topic_label as string, revision: r.current_revision as number,
    split: r.split as string, stem: r.stem as string, difficulty: r.difficulty as string,
  }));
}

export type SkbReviewVerdict = "approved" | "rejected" | "quarantined";

/** Keputusan review atas revisi aktif. Pointer tidak bergerak (revisi yang
 * sama); penerbitan revisi BARU memakai publishSkbRevision di services/skb. */
export function reviewSkbQuestion(
  d: Database.Database,
  questionId: string,
  input: { verdict: SkbReviewVerdict; reviewer: string; method: string; reason?: string },
): { questionId: string; status: string; revision: number } {
  const q = d.prepare("SELECT current_revision, status FROM skb_questions WHERE id=?").get(questionId) as { current_revision: number; status: string } | undefined;
  if (!q) throw new ServiceError("NOT_FOUND", 404, "Soal SKB tidak ditemukan");
  const now = new Date().toISOString();
  d.transaction(() => {
    d.prepare("UPDATE skb_questions SET status=? WHERE id=?").run(input.verdict, questionId);
    d.prepare("INSERT INTO skb_reviews(id, question_id, revision, reviewer, method, verdict, reason, created_at) VALUES (?,?,?,?,?,?,?,?)").run(
      newId("skr_"), questionId, q.current_revision, input.reviewer, input.method, input.verdict, input.reason ?? null, now,
    );
  })();
  return { questionId, status: input.verdict, revision: q.current_revision };
}

// ---------- Laporan kualitas bank ----------

export function skbBankQuality(d: Database.Database) {
  const byStatus = d.prepare("SELECT status, COUNT(*) AS n FROM skb_questions GROUP BY status ORDER BY status").all() as { status: string; n: number }[];
  const byOrigin = d.prepare("SELECT origin, COUNT(*) AS n FROM skb_questions GROUP BY origin ORDER BY origin").all() as { origin: string; n: number }[];
  const familiesByTopicSplit = d
    .prepare(
      `SELECT q.track_revision_id AS trackRevisionId, q.topic_id AS topicId, t.label AS topicLabel, f.split AS split, COUNT(DISTINCT f.id) AS families
       FROM skb_questions q JOIN skb_question_families f ON f.id=q.family_id JOIN skb_topics t ON t.id=q.topic_id
       WHERE q.status='approved' GROUP BY q.track_revision_id, q.topic_id, f.split ORDER BY q.track_revision_id, t.sort_order`,
    )
    .all() as { trackRevisionId: string; topicId: string; topicLabel: string; split: string; families: number }[];
  const runs = d.prepare("SELECT stage, counts_json FROM skb_import_runs").all() as { stage: string; counts_json: string }[];
  const importTotals: SkbImportCounts = { total: 0, accepted: 0, rejected: 0, duplicates: 0, conflicts: 0, licenseUnclear: 0 };
  let previewRuns = 0;
  let committedRuns = 0;
  for (const r of runs) {
    if (r.stage === "committed") committedRuns++; else previewRuns++;
    if (r.stage !== "committed") continue; // hitungan baris final hanya dari run yang ter-commit (validasi ulang)
    const c = JSON.parse(r.counts_json) as Partial<SkbImportCounts>;
    importTotals.total += c.total ?? 0;
    importTotals.accepted += c.accepted ?? 0;
    importTotals.rejected += c.rejected ?? 0;
    importTotals.duplicates += c.duplicates ?? 0;
    importTotals.conflicts += c.conflicts ?? 0;
    importTotals.licenseUnclear += c.licenseUnclear ?? 0;
  }
  const sourcesByLicense = d.prepare("SELECT license_status AS k, COUNT(*) AS n FROM skb_sources GROUP BY license_status ORDER BY k").all() as { k: string; n: number }[];
  const sourcesByValidity = d.prepare("SELECT validity_status AS k, COUNT(*) AS n FROM skb_sources GROUP BY validity_status ORDER BY k").all() as { k: string; n: number }[];
  // Kondisi yang perlu perhatian reviewer: soal approved yang merujuk sumber
  // historis/superseded (kunci perlu cek ulang) atau — seharusnya mustahil —
  // sumber rejected/unknown.
  const approvedRefs = d
    .prepare(
      `SELECT r.source_refs_json FROM skb_questions q JOIN skb_question_revisions r ON r.question_id=q.id AND r.revision=q.current_revision WHERE q.status='approved'`,
    )
    .all() as { source_refs_json: string }[];
  let approvedUsingHistorical = 0;
  let approvedUsingBlockedSource = 0;
  const srcCache = new Map<string, { license_status: string; validity_status: string } | undefined>();
  const srcOf = (id: string) => {
    if (!srcCache.has(id)) {
      srcCache.set(id, d.prepare("SELECT license_status, validity_status FROM skb_sources WHERE id=?").get(id) as { license_status: string; validity_status: string } | undefined);
    }
    return srcCache.get(id);
  };
  for (const row of approvedRefs) {
    const refs = JSON.parse(row.source_refs_json) as { id: string }[];
    let historical = false;
    let blocked = false;
    for (const ref of refs) {
      const s = srcOf(ref.id);
      if (!s || s.license_status === "rejected" || s.license_status === "unknown") blocked = true;
      if (s && (s.validity_status === "historical" || s.validity_status === "superseded")) historical = true;
    }
    if (historical) approvedUsingHistorical++;
    if (blocked) approvedUsingBlockedSource++;
  }
  const families = (d.prepare("SELECT COUNT(*) AS n FROM skb_question_families").get() as { n: number }).n;
  return {
    byStatus, byOrigin, familiesByTopicSplit, families,
    importRuns: { preview: previewRuns, committed: committedRuns, rowTotals: importTotals },
    sources: { byLicense: sourcesByLicense, byValidity: sourcesByValidity },
    conditions: { approvedUsingHistorical, approvedUsingBlockedSource },
  };
}
