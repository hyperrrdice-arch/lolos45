import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type DatabaseType from "better-sqlite3";
import { createDb } from "@/server/db/db";
import { hashPassword, newId } from "@/server/auth/password";
import { seedSkbFixture } from "@/server/services/skb-fixture";
import {
  commitSkbImport, listSkbReviewQueue, previewSkbImport, reviewSkbQuestion,
  skbBankQuality, syncSkbSources,
} from "@/server/services/skb-import";
import { countEligible } from "@/server/services/skb";
import { ServiceError } from "@/server/services/attempts";
import type { SkbSource } from "@/domain/skb/source";

// Brief Upgrade SKB F2 — SKB-04 PENUH: sumber historis, hak belum jelas,
// duplikat, konflik kunci, berkas valid; impor ulang tidak menaikkan stok;
// field approved pada masukan tidak menerbitkan item.
let db: DatabaseType.Database;
let adminId = "";
let otherAdminId = "";

const REV_A = "fixture-track-1";
const TOPIC = "fixture-topic-prosedur";
const INDICATOR = "fixture-indikator-prosedur";

const SOURCES: SkbSource[] = [
  { id: "uji-sumber-ok", title: "Sumber Uji Redistributable", kind: "reference", licenseStatus: "redistributable", validityStatus: "current", licenseEvidence: "Lisensi uji", status: "active" },
  { id: "uji-sumber-ref", title: "Sumber Uji Reference Only", kind: "reference", licenseStatus: "reference_only", validityStatus: "current", status: "active" },
  { id: "uji-sumber-historis", title: "Sumber Uji Historis", kind: "reference", licenseStatus: "reference_only", validityStatus: "historical", status: "active" },
  { id: "uji-sumber-unknown", title: "Sumber Uji Hak Belum Jelas", kind: "reference", licenseStatus: "unknown", validityStatus: "current", status: "active" },
  { id: "uji-sumber-rejected", title: "Sumber Uji Ditolak", kind: "reference", licenseStatus: "rejected", validityStatus: "current", licenseEvidence: "Alasan penolakan uji", status: "active" },
];

function makeUser(login: string, isAdmin = 0): string {
  const id = newId("usr_");
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,?,?)").run(
    id, login, hashPassword("password-12345"), isAdmin, new Date().toISOString(),
  );
  return id;
}

interface QOpts { stem?: string; answer?: string; sourceId?: string; origin?: string; extra?: Record<string, unknown> }

function question(id: string, opts: QOpts = {}): Record<string, unknown> {
  const stem = opts.stem ?? `Berkas uji impor ${id} memuat angka unik ${id.length * 7 + id.charCodeAt(4)}. Berapa hasil akhirnya?`;
  return {
    schemaVersion: "skb-question.v1",
    id,
    revision: 1,
    familyId: `fam-${id}`,
    trackRevisionId: REV_A,
    topicId: TOPIC,
    indicatorId: INDICATOR,
    kind: "single_choice",
    stem,
    options: [
      { id: "a", text: "Sepuluh" }, { id: "b", text: "Dua puluh" }, { id: "c", text: "Tiga puluh" },
      { id: "d", text: "Empat puluh" }, { id: "e", text: "Lima puluh" },
    ],
    answerOptionId: opts.answer ?? "c",
    optionOrder: "shuffle",
    rationales: { a: "Bukan.", b: "Bukan.", c: "Sesuai kunci uji.", d: "Bukan.", e: "Bukan." },
    explanation: "Pembahasan uji impor.",
    difficulty: "easy",
    sourceRefs: [{ id: opts.sourceId ?? "uji-sumber-ok", locator: "bagian uji 1" }],
    origin: opts.origin ?? "original",
    ...(opts.extra ?? {}),
  };
}

const jsonl = (items: Record<string, unknown>[]) => items.map((x) => JSON.stringify(x)).join("\n");
const statusOf = (id: string) => (db.prepare("SELECT status FROM skb_questions WHERE id=?").get(id) as { status: string } | undefined)?.status;
const totalQuestions = () => (db.prepare("SELECT COUNT(*) AS n FROM skb_questions").get() as { n: number }).n;

beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lolos45-skbimp-"));
  db = createDb(path.join(dir, "test.sqlite"));
  seedSkbFixture(db);
  adminId = makeUser("admin-impor", 1);
  otherAdminId = makeUser("admin-lain", 1);
  const first = syncSkbSources(db, SOURCES);
  expect(first.inserted).toBe(SOURCES.length);
  const second = syncSkbSources(db, SOURCES); // idempoten
  expect(second.inserted).toBe(0);
  expect(second.updated).toBe(SOURCES.length);
}, 60_000);

describe("SKB-04 berkas valid & field approved masukan", () => {
  it("preview menerima baris valid; field status pada berkas diabaikan; commit masuk needs_review, BUKAN approved", () => {
    const file = jsonl([
      question("uji-imp-001"),
      question("uji-imp-002", { extra: { status: "approved" } }),
    ]);
    const preview = previewSkbImport(db, adminId, file);
    expect(preview.counts).toMatchObject({ total: 2, accepted: 2, rejected: 0 });
    expect(preview.rows[1].status).toBe("accepted");
    expect(preview.rows[1].issues.join(" ")).toMatch(/diabaikan/);
    expect(preview.manifestHash).toHaveLength(64);
    expect(new Date(preview.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const before = totalQuestions();
    const commit = commitSkbImport(db, preview.runId, adminId);
    expect(commit).toMatchObject({ inserted: 2, alreadyCommitted: false });
    expect(totalQuestions()).toBe(before + 2);
    expect(statusOf("uji-imp-001")).toBe("needs_review");
    expect(statusOf("uji-imp-002")).toBe("needs_review"); // approved masukan TIDAK menerbitkan

    // Commit ulang run yang sama: idempoten, tidak menggandakan.
    const again = commitSkbImport(db, preview.runId, adminId);
    expect(again.alreadyCommitted).toBe(true);
    expect(totalQuestions()).toBe(before + 2);

    // Soal belum approved -> belum layak masuk sesi latihan.
    expect(listSkbReviewQueue(db, "needs_review").map((q) => q.id)).toEqual(expect.arrayContaining(["uji-imp-001", "uji-imp-002"]));
  });

  it("impor ulang berkas yang sama: semua duplikat, stok tidak naik", () => {
    const file = jsonl([question("uji-imp-001"), question("uji-imp-002", { extra: { status: "approved" } })]);
    const preview = previewSkbImport(db, adminId, file);
    expect(preview.counts).toMatchObject({ accepted: 0, duplicates: 2 });
    const before = totalQuestions();
    const commit = commitSkbImport(db, preview.runId, adminId);
    expect(commit.inserted).toBe(0);
    expect(totalQuestions()).toBe(before);
  });
});

describe("SKB-04 duplikat & konflik", () => {
  it("ID+revisi sama isi berbeda -> konflik; fingerprint sama kunci beda -> konflik kunci; fingerprint sama kunci sama -> duplikat", () => {
    const changed = question("uji-imp-001", { stem: "Stem yang sama sekali berbeda untuk ID yang sama." });
    const p1 = previewSkbImport(db, adminId, jsonl([changed]));
    expect(p1.rows[0].status).toBe("conflict");
    expect(p1.rows[0].issues.join(" ")).toMatch(/isi berbeda/);

    const base = question("uji-imp-010", { stem: "Stem struktur bersama untuk uji konflik kunci." });
    const pBase = previewSkbImport(db, adminId, jsonl([base]));
    expect(pBase.rows[0].status).toBe("accepted");
    commitSkbImport(db, pBase.runId, adminId);

    const sameKey = question("uji-imp-011", { stem: "Stem struktur bersama untuk uji konflik kunci." });
    const p2 = previewSkbImport(db, adminId, jsonl([sameKey]));
    expect(p2.rows[0].status).toBe("duplicate");
    expect(p2.rows[0].duplicateOf).toBe("uji-imp-010");

    const diffKey = question("uji-imp-012", { stem: "Stem struktur bersama untuk uji konflik kunci.", answer: "a" });
    const p3 = previewSkbImport(db, adminId, jsonl([diffKey]));
    expect(p3.rows[0].status).toBe("conflict");
    expect(p3.rows[0].issues.join(" ")).toMatch(/KUNCI BERBEDA/);
    expect(statusOf("uji-imp-011")).toBeUndefined();
    expect(statusOf("uji-imp-012")).toBeUndefined();
  });

  it("baris JSON rusak & skema tidak sah -> rejected dengan alasan", () => {
    const bad = `{bukan json\n${JSON.stringify({ schemaVersion: "skb-question.v1", id: "uji-bad" })}`;
    const preview = previewSkbImport(db, adminId, bad);
    expect(preview.counts).toMatchObject({ total: 2, rejected: 2, accepted: 0 });
    expect(preview.rows[0].issues.join(" ")).toMatch(/JSON tidak valid/);
  });
});

describe("SKB-04 sumber: historis, hak belum jelas, rujukan hilang", () => {
  it("sumber historis -> diterima dengan peringatan historis; unknown/rejected/belum terdaftar -> status tepat", () => {
    const hist = previewSkbImport(db, adminId, jsonl([question("uji-imp-020", { sourceId: "uji-sumber-historis" })]));
    expect(hist.rows[0].status).toBe("accepted");
    expect(hist.rows[0].issues.join(" ")).toMatch(/historis/);

    const unknown = previewSkbImport(db, adminId, jsonl([question("uji-imp-021", { sourceId: "uji-sumber-unknown" })]));
    expect(unknown.rows[0].status).toBe("license_unclear");
    expect(unknown.rows[0].issues.join(" ")).toMatch(/belum jelas/);

    const rejected = previewSkbImport(db, adminId, jsonl([question("uji-imp-022", { sourceId: "uji-sumber-rejected" })]));
    expect(rejected.rows[0].status).toBe("license_unclear");
    expect(rejected.rows[0].issues.join(" ")).toMatch(/rejected/);

    const missing = previewSkbImport(db, adminId, jsonl([question("uji-imp-023", { sourceId: "sumber-tidak-ada" })]));
    expect(missing.rows[0].status).toBe("rejected");
    expect(missing.rows[0].issues.join(" ")).toMatch(/tidak terdaftar/);

    const licensed = previewSkbImport(db, adminId, jsonl([question("uji-imp-024", { sourceId: "uji-sumber-ref", origin: "licensed_import" })]));
    expect(licensed.rows[0].status).toBe("license_unclear");
    expect(licensed.rows[0].issues.join(" ")).toMatch(/licensed_import/);

    // Yang berstatus tidak tepat tidak masuk stok sama sekali.
    for (const id of ["uji-imp-021", "uji-imp-022", "uji-imp-023", "uji-imp-024"]) {
      expect(statusOf(id)).toBeUndefined();
    }
  });
});

describe("SKB-04 kepemilikan preview, kedaluwarsa, dan alur review", () => {
  it("commit oleh admin lain -> 404; preview kedaluwarsa -> 410", () => {
    const preview = previewSkbImport(db, adminId, jsonl([question("uji-imp-030")]));
    expect(() => commitSkbImport(db, preview.runId, otherAdminId)).toThrowError(ServiceError);
    try {
      commitSkbImport(db, preview.runId, otherAdminId);
    } catch (e) {
      expect((e as ServiceError).status).toBe(404);
    }
    db.prepare("UPDATE skb_import_runs SET expires_at=? WHERE id=?").run(new Date(Date.now() - 1000).toISOString(), preview.runId);
    try {
      commitSkbImport(db, preview.runId, adminId);
      expect.unreachable("preview kedaluwarsa");
    } catch (e) {
      expect((e as ServiceError).status).toBe(410);
    }
    expect(statusOf("uji-imp-030")).toBeUndefined();
  });

  it("approve membuat soal layak; karantina mengeluarkannya dari stok baru; laporan kualitas konsisten", () => {
    const eligibleBefore = countEligible(db, REV_A, "learning", TOPIC);
    const ok = reviewSkbQuestion(db, "uji-imp-001", { verdict: "approved", reviewer: "admin:admin-impor", method: "uji_skb04", reason: "Kunci terverifikasi pada sumber uji" });
    expect(ok.status).toBe("approved");
    expect(countEligible(db, REV_A, "learning", TOPIC)).toBe(eligibleBefore + 1);
    const reviewRow = db.prepare("SELECT reviewer, method, verdict FROM skb_reviews WHERE question_id='uji-imp-001' ORDER BY created_at DESC LIMIT 1").get() as { reviewer: string; method: string; verdict: string };
    expect(reviewRow).toMatchObject({ reviewer: "admin:admin-impor", verdict: "approved" });

    reviewSkbQuestion(db, "uji-imp-002", { verdict: "rejected", reviewer: "admin:admin-impor", method: "uji_skb04", reason: "Ditolak pada uji" });
    expect(statusOf("uji-imp-002")).toBe("rejected");

    reviewSkbQuestion(db, "uji-imp-001", { verdict: "quarantined", reviewer: "admin:admin-impor", method: "uji_skb04", reason: "Karantina uji" });
    expect(countEligible(db, REV_A, "learning", TOPIC)).toBe(eligibleBefore);

    const quality = skbBankQuality(db);
    expect(quality.byStatus.find((s) => s.status === "quarantined")?.n).toBeGreaterThanOrEqual(1);
    expect(quality.byStatus.find((s) => s.status === "needs_review")?.n).toBeGreaterThanOrEqual(1);
    expect(quality.importRuns.committed).toBeGreaterThanOrEqual(2);
    expect(quality.importRuns.rowTotals.duplicates).toBeGreaterThanOrEqual(2);
    expect(quality.sources.byLicense.find((s) => s.k === "redistributable")?.n).toBeGreaterThanOrEqual(1);
    expect(quality.conditions.approvedUsingBlockedSource).toBe(0);
  });
});
