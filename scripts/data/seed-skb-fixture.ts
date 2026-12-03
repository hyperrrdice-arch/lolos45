import { getDb } from "@/server/db/db";
import { seedSkbFixture } from "@/server/services/skb-fixture";

// Seed fixture sintetis SKB ke DB aktif (Brief Upgrade SKB F1).
// Fixture TERKUNCI untuk lingkungan tes/dev: wajib SKB_FIXTURE_SEED=1 dan
// NODE_ENV bukan production. Fixture tidak pernah masuk data produksi.
if (process.env.NODE_ENV === "production" || process.env.SKB_FIXTURE_SEED !== "1") {
  console.error("Ditolak: seed fixture SKB hanya untuk tes/dev (set SKB_FIXTURE_SEED=1, NODE_ENV != production).");
  process.exit(1);
}
const result = seedSkbFixture(getDb());
console.log(JSON.stringify({ seeded: result }));
