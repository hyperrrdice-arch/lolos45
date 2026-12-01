import fs from "node:fs";
import { createDb } from "../../src/server/db/db";
import { previewImport, commitImport } from "../../src/server/services/importer";

// data:import -- --source <id> --input <file> [--dry-run]
const args = process.argv.slice(2);
const get = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const input = get("input");
const dryRun = args.includes("--dry-run");
if (!input) {
  console.error("Pemakaian: npm run data:import -- --source <id> --input <file> [--dry-run]");
  process.exit(2);
}
const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
const text = fs.readFileSync(input, "utf8");
const preview = previewImport(db, "cli", text);
console.log(JSON.stringify({ total: preview.total, valid: preview.valid, invalid: preview.invalid, duplicates: preview.duplicates, conflicts: preview.conflicts }, null, 2));
if (dryRun) {
  console.log("DRY-RUN: tidak ada yang ditulis.");
  process.exit(preview.invalid ? 1 : 0);
}
const result = commitImport(db, preview.runId);
console.log(JSON.stringify(result, null, 2));
