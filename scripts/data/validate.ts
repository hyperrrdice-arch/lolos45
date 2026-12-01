import fs from "node:fs";
import path from "node:path";
import { validateQuestion } from "../../src/lib/contracts/question";
import { checkDuplicate, exactHash } from "../../src/domain/content/dedup";
import type { Question } from "../../src/lib/contracts/question";

// data:validate — validasi semua JSONL di data/approved (atau berkas yang diberikan).
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync("data/approved").filter((f) => f.endsWith(".jsonl")).map((f) => path.join("data/approved", f));

let total = 0;
let valid = 0;
const all: Question[] = [];
const hashIndex = new Map<string, Question>();
const problems: string[] = [];

for (const file of files) {
  const lines = fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim());
  lines.forEach((line, i) => {
    total++;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      problems.push(`${file}:${i + 1} JSON tidak valid`);
      return;
    }
    const v = validateQuestion(parsed);
    if (!v.ok || !v.value) {
      problems.push(`${file}:${i + 1} ${v.issues.map((x) => x.code).join(",")}`);
      return;
    }
    const dup = checkDuplicate(v.value, all, hashIndex);
    if (dup.exactDuplicateOf) problems.push(`${file}:${i + 1} duplikat eksak dari ${dup.exactDuplicateOf}${dup.conflictingAnswer ? " (KONFLIK KUNCI)" : ""}`);
    else {
      all.push(v.value);
      hashIndex.set(exactHash(v.value), v.value);
      valid++;
    }
  });
}
console.log(JSON.stringify({ files, total, valid, problems: problems.slice(0, 50), problemCount: problems.length }, null, 2));
process.exit(problems.length ? 1 : 0);
