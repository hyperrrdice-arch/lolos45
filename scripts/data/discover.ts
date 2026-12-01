import fs from "node:fs";

// data:discover — ringkas status manifes sumber (docs/DATA_SOURCE_AUDIT.md adalah dokumen auditnya).
const manifestPath = "data/manifests/sources.jsonl";
if (!fs.existsSync(manifestPath)) {
  console.log("Manifes belum ada:", manifestPath);
  process.exit(0);
}
const rows = fs.readFileSync(manifestPath, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
console.table(rows.map((r: Record<string, string>) => ({ id: r.id, decision: r.decision, license: r.license })));
