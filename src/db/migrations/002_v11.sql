-- Migrasi 002 (Brief v1.1 F2): bukti idempotensi simpan + penanda revisi cacat.
-- payload_hash mengikat requestId ke isi mutasi (replay dengan isi berbeda -> 409).
ALTER TABLE response_events ADD COLUMN payload_hash TEXT;

-- Revisi soal yang terbukti cacat (mis. kunci salah): sesi yang memakainya ditandai
-- lewat attempts.quality_flag, pengamatan itemnya disaring dari penguasaan, dan
-- attempt-nya dikeluarkan dari metrik kesiapan bersih.
CREATE TABLE IF NOT EXISTS defective_revisions (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  reason TEXT NOT NULL,
  marked_at TEXT NOT NULL,
  PRIMARY KEY (question_id, revision)
);
