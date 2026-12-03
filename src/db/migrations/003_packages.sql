-- Brief v1.1 F4: identitas paket privat pada famili soal. NULL = pool umum.
-- Paket privat disimpan di luar repo publik dan diimpor lewat jalur privat;
-- kolom ini hanya penanda pengelompokan untuk komposisi CAT & ketersediaan.
ALTER TABLE question_families ADD COLUMN package_id TEXT;
CREATE INDEX idx_families_package ON question_families(package_id);
