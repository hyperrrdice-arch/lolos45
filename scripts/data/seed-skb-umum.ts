import path from "node:path";
import { getDb } from "@/server/db/db";
import { seedSkbUmum } from "@/server/services/skb-umum";

// Seed track "SKB Umum (Pengayaan)" ke DB aktif (Brief Upgrade SKB F2).
// Konten orisinal/redistributable dari data/skb (masuk repo & image) — BUKAN
// paket privat. Impor berjalan atas nama admin pertama di DB karena
// skb_import_runs mencatat pemilik preview; buat admin dulu bila belum ada
// (npm run admin:create).
const db = getDb();
const admin = db.prepare("SELECT id, login FROM users WHERE is_admin=1 ORDER BY created_at LIMIT 1").get() as { id: string; login: string } | undefined;
if (!admin) {
  console.error("Ditolak: belum ada pengguna admin di DB. Buat dulu: npm run admin:create");
  process.exit(1);
}
const result = seedSkbUmum(db, { ownerUserId: admin.id, dataDir: path.join(process.cwd(), "data", "skb") });
console.log(JSON.stringify({ admin: admin.login, seeded: result }));
