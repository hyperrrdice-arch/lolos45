-- Migrasi 005 (Brief Upgrade SKB F2): registry sumber lengkap + preview impor
-- yang persisten. Aditif murni di atas 004: kolom baru pada skb_sources
-- (cakupan target & status berlaku per register brief) dan skb_import_runs
-- (payload preview untuk validasi ulang saat commit + masa berlaku preview).
-- Mesin impor/registry dibangun di F2; tabel 004 tidak diubah bentuknya.

ALTER TABLE skb_sources ADD COLUMN scope_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE skb_sources ADD COLUMN validity_status TEXT NOT NULL DEFAULT 'unknown';

ALTER TABLE skb_import_runs ADD COLUMN payload_text TEXT;
ALTER TABLE skb_import_runs ADD COLUMN expires_at TEXT;
