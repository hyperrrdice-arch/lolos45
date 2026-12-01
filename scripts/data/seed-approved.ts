import fs from "node:fs";
import path from "node:path";
import { createDb } from "../../src/server/db/db";
import { insertQuestion } from "../../src/server/services/importer";
import { validateQuestion, type Question } from "../../src/lib/contracts/question";
import { seedLessons } from "../../src/server/services/lessons-seed";
import { TOPICS } from "../../src/domain/exam/taxonomy";

// data:seed-approved — memuat data/approved/*.jsonl yang berstatus approved ke DB (idempoten),
// plus topik resmi dan pelajaran. Soal needs_review TIDAK dimuat oleh perintah ini.
const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");

// Seed topik + profil aturan
const tx = db.transaction(() => {
  for (const t of TOPICS) {
    db.prepare("INSERT OR REPLACE INTO topics(id, section, label, active, rule_version) VALUES (?,?,?,1,'skd-2026-674')").run(t.id, t.section, t.label);
  }
  db.prepare(
    `INSERT OR REPLACE INTO exam_profiles(id, version, counts_json, duration_seconds, threshold_kind, threshold_data_json, source_id, effective_at, status)
     VALUES ('skd-2026-general','skd-2026-674','{"TWK":30,"TIU":35,"TKP":45}',6000,'general','{"TWK":65,"TIU":80,"TKP":166}','kepmenpanrb-674-2026','2026-11-20','verified')`,
  ).run();
  db.prepare(
    `INSERT OR REPLACE INTO sources(id, url, locator, license, rights_decision, provenance, checksum, status)
     VALUES ('kepmenpanrb-674-2026','https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf','seluruh dokumen','regulasi resmi','approved_for_ingest','JDIH Kementerian PANRB','fd9ae6ee6a8fcab0fe4bbb77f8d938030536ed90024a4fce358502e744ec7081','active')`,
  ).run();
  db.prepare(
    `INSERT OR REPLACE INTO sources(id, url, locator, license, rights_decision, provenance, checksum, status)
     VALUES ('modul-cpns-45-hari-owner',NULL,'Modul PDF milik pemilik','otorisasi pemilik untuk penggunaan lokal','approved_for_ingest','Modul Belajar Independen Edisi November 2026 (bukan dokumen resmi pemerintah)','4f656cc3e8d083cfe36b1203a36e7aea4fb84349294763723c72bcbb20a22b1c','active')`,
  ).run();
  db.prepare(
    `INSERT OR REPLACE INTO sources(id, url, locator, license, rights_decision, provenance, status)
     VALUES ('lolos45-original',NULL,'Generator & soal orisinal proyek Lolos45','milik proyek','approved_for_ingest','Ditulis/digenerasi deterministik oleh proyek; TIU diverifikasi solver independen','active')`,
  ).run();
  db.prepare(
    `INSERT OR REPLACE INTO sources(id, url, locator, license, rights_decision, provenance, status)
     VALUES ('jalurasn','https://github.com/RokiFauziErenJaegar/jalurasn','src/data/soal/paket-01..10.json','MIT','approved_for_ingest','Bank soal JalurASN (Roki Fauzi); hanya soal berstatus approved hasil review substantif yang dimuat dari data/approved/jalurasn-questions.jsonl','active')`,
  ).run();
});
tx();

let inserted = 0;
let skipped = 0;
let notApproved = 0;
for (const file of fs.readdirSync("data/approved").filter((f) => f.endsWith(".jsonl"))) {
  const lines = fs.readFileSync(path.join("data/approved", file), "utf8").split("\n").filter((l) => l.trim());
  for (const line of lines) {
    const raw = JSON.parse(line) as Question;
    if (raw.status !== "approved") {
      notApproved++;
      continue;
    }
    const v = validateQuestion(raw);
    if (!v.ok || !v.value) {
      console.error(`Lewati ${raw.id}: ${v.issues.map((i) => i.code).join(",")}`);
      skipped++;
      continue;
    }
    const exists = db.prepare("SELECT id FROM questions WHERE id=?").get(raw.id);
    if (exists) {
      skipped++;
      continue;
    }
    insertQuestion(db, v.value);
    // Bukti review AI-assisted untuk set Modul: cek silang otomatis terdokumentasi di laporan bank.
    if (raw.id.startsWith("modul-")) {
      db.prepare(
        "INSERT OR IGNORE INTO reviews(id, question_id, revision, reviewer_type, verdict, evidence, created_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        `rev_${raw.id}`, raw.id, raw.revision, "ai", "approved",
        "Cek silang extractor: kunci tabel vs huruf pembahasan konsisten (TWK/TIU), argmax rubrik vs pembahasan konsisten (TKP), gate struktural question.v1 lolos. Review manusia oleh pemilik masih dianjurkan.",
        new Date().toISOString(),
      );
    }
    // Bukti review untuk set JalurASN: review substantif per soal (verdict di
    // scripts/review/verdicts.jsonl, diterapkan oleh scripts/review/apply-verdicts.ts).
    if (raw.id.startsWith("jalurasn-")) {
      db.prepare(
        "INSERT OR IGNORE INTO reviews(id, question_id, revision, reviewer_type, verdict, evidence, created_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        `revjal_${raw.id}`, raw.id, raw.revision, "ai", "approved",
        "Review substantif JalurASN (ai_assisted, 2026-12-01): kunci/rubrik diverifikasi ulang per soal; lihat scripts/review/verdicts.jsonl.",
        new Date().toISOString(),
      );
    }
    inserted++;
  }
}
seedLessons(db);
console.log(JSON.stringify({ inserted, skipped, notApprovedSkipped: notApproved }, null, 2));
