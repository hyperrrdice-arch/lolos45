#!/usr/bin/env python3
"""Ekstraktor Modul CPNS 45 Hari (milik pemilik) -> question.v1 JSONL.

Sumber: PDF yang diberikan pemilik. Parser deterministik atas teks `pdftotext -layout`.
Konsistensi silang yang diperiksa (gagal = soal ditandai, bukan ditebak):
- kunci tabel (Bagian 10) vs huruf pada baris pembahasan, soal 1-65
- argmax rubrik TKP vs huruf pembahasan, soal 66-110
- rubrik TKP harus permutasi 1..5
- tepat 5 opsi per soal; total 110 soal
Output: JSONL status needs_review (belum approved), split learning (BUKAN holdout:
pemilik sudah dapat mempelajari modul ini).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

PDF = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "workspace/user/files/Modul_CPNS_2026_45_Hari__1__0_thck.pdf"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("data/approved/modul-questions.jsonl")

LABEL_TO_TOPIC = {
    "Nasionalisme": "twk.nasionalisme",
    "Integritas": "twk.integritas",
    "Bela negara": "twk.bela_negara",
    "Pancasila": "twk.konsensus",
    "UUD 1945": "twk.konsensus",
    "NKRI": "twk.konsensus",
    "Bhinneka Tunggal Ika": "twk.konsensus",
    "Sejarah": "twk.konsensus",
    "Bahasa": "twk.bahasa",
    "Silogisme": "tiu.silogisme",
    "Induktif": "tiu.induktif",
    "Analitis": "tiu.analitis",
    "Berhitung": "tiu.hitung",
    "Deret": "tiu.deret",
    "Kuantitatif": "tiu.perbandingan",
    "Perbandingan": "tiu.perbandingan",
    "Soal cerita": "tiu.cerita",
    "Figural serial": "tiu.figural.serial",
    "Figural analogi": "tiu.figural.analogi",
    "Figural matriks": "tiu.figural.matriks",
    "Penalaran matriks": "tiu.figural.matriks",
    "Pelayanan publik": "tkp.pelayanan",
    "Jejaring kerja": "tkp.jejaring",
    "Sosial budaya": "tkp.sosbud",
    "Adaptasi TIK": "tkp.adaptasi_tik",
    "Profesionalisme": "tkp.profesional",
    "Anti radikalisme": "tkp.anti_radikalisme",
}

SKIP_PATTERNS = [
    re.compile(r"^\s*09 / SIMULASI\s*$"),
    re.compile(r"^\s*10 / PEMBAHASAN\s*$"),
    re.compile(r"^\s*CPNS 2026 / MODUL 45 HARI\s*$"),
    re.compile(r"^\s*Panduan independen"),
    re.compile(r"^\s*(TWK|TIU|TKP) • soal"),
    re.compile(r"^\s*(TWK|TIU|TKP) • alasan jawaban"),
    re.compile(r"^\s*$"),
]


def is_skip(line: str) -> bool:
    return any(p.match(line) for p in SKIP_PATTERNS)


def main() -> int:
    text = subprocess.run(
        ["pdftotext", "-layout", str(PDF), "-"], capture_output=True, text=True, check=True
    ).stdout
    lines = [ln.replace("\f", "") for ln in text.split("\n")]

    # --- Wilayah soal: dari kemunculan pertama header SIMULASI soal sampai PEMBAHASAN pertama
    start = next(i for i, ln in enumerate(lines) if "TWK • soal 1" in ln)
    end = next(i for i, ln in enumerate(lines) if i > start and "Kunci dan penghitungan skor" in ln)
    qlines = lines[start:end]

    questions: dict[int, dict] = {}
    cur_num: int | None = None
    cur_opt: str | None = None
    q_start = re.compile(r"^\s*(\d{3})\. (.*)$")
    o_start = re.compile(r"^\s*([A-E])\. (.*)$")
    for ln in qlines:
        if is_skip(ln):
            continue
        m = q_start.match(ln)
        if m and (cur_num is None or int(m.group(1)) == cur_num + 1 or int(m.group(1)) > (cur_num or 0)):
            n = int(m.group(1))
            if n not in questions:
                questions[n] = {"stem_parts": [m.group(2).strip()], "options": {}}
                cur_num = n
                cur_opt = None
                continue
        m = o_start.match(ln)
        if m and cur_num is not None:
            cur_opt = m.group(1)
            questions[cur_num]["options"][cur_opt] = [m.group(2).strip()]
            continue
        if cur_num is None:
            continue
        frag = ln.strip()
        if not frag:
            continue
        if cur_opt is None:
            questions[cur_num]["stem_parts"].append(frag)
        else:
            questions[cur_num]["options"][cur_opt].append(frag)

    # --- Kunci TWK/TIU dari tabel Bagian 10
    keys: dict[int, str] = {}
    region = lines[end:]
    mode = None
    for ln in region:
        if re.match(r"^\s*TWK\s*$", ln):
            mode = "twk"
            continue
        if re.match(r"^\s*TIU\s*$", ln):
            mode = "tiu"
            continue
        if "Rumus skor" in ln:
            mode = None
        if mode:
            for num, letter in re.findall(r"(\d{1,3})\s+([A-E])\b", ln):
                n = int(num)
                if (mode == "twk" and 1 <= n <= 30) or (mode == "tiu" and 31 <= n <= 65):
                    keys[n] = letter

    # --- Rubrik TKP
    rubric: dict[int, list[int]] = {}
    row2 = re.compile(r"^\s*(\d{2,3})\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d{2,3})\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s*$")
    row1 = re.compile(r"^\s*(\d{2,3})\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s*$")
    for ln in region:
        m = row2.match(ln)
        if m:
            g = m.groups()
            rubric[int(g[0])] = [int(x) for x in g[1:6]]
            rubric[int(g[6])] = [int(x) for x in g[7:12]]
            continue
        m = row1.match(ln)
        if m and 66 <= int(m.group(1)) <= 110:
            rubric[int(m.group(1))] = [int(x) for x in m.groups()[1:6]]

    # --- Pembahasan per soal
    explanations: dict[int, dict] = {}
    e_start = re.compile(r"^\s*(\d{3})\. ([A-E]) \| (.+?) — (.*)$")
    cur: int | None = None
    for ln in region:
        m = e_start.match(ln)
        if m:
            cur = int(m.group(1))
            explanations[cur] = {"letter": m.group(2), "label": m.group(3).strip(), "parts": [m.group(4).strip()]}
            continue
        if cur is not None:
            if is_skip(ln) or "11 / SKB" in ln:
                if "11 / SKB" in ln:
                    cur = None
                continue
            frag = ln.strip()
            if frag:
                explanations[cur]["parts"].append(frag)

    # --- Rakit + cek silang
    problems: list[str] = []
    out_rows = []
    letters = "abcde"
    for n in range(1, 111):
        q = questions.get(n)
        if not q:
            problems.append(f"soal {n}: tidak terparse")
            continue
        opts = q["options"]
        if sorted(opts.keys()) != ["A", "B", "C", "D", "E"]:
            problems.append(f"soal {n}: opsi terparse {sorted(opts.keys())}")
            continue
        stem = " ".join(q["stem_parts"]).strip()
        options = [{"id": letters[i], "text": " ".join(opts[ch]).strip()} for i, ch in enumerate("ABCDE")]
        expl = explanations.get(n)
        if not expl:
            problems.append(f"soal {n}: pembahasan tidak ditemukan")
            continue
        topic = LABEL_TO_TOPIC.get(expl["label"])
        if not topic:
            problems.append(f"soal {n}: label topik tidak dikenal '{expl['label']}'")
            continue
        section = "TWK" if n <= 30 else "TIU" if n <= 65 else "TKP"
        expl_text = " ".join(expl["parts"]).strip()
        base = {
            "schemaVersion": 1,
            "revision": 1,
            "section": section,
            "topicId": topic,
            "tags": ["modul-simulasi"],
            "difficulty": 2,
            "estimatedSeconds": 80 if section == "TIU" else 45,
            "stem": stem,
            "options": options,
            "explanation": expl_text,
            "media": [],
            "sourceRefs": [{"sourceId": "modul-cpns-45-hari-owner", "locator": f"simulasi soal {n}; pembahasan soal {n}"}],
            "familyId": f"modul-2026-q{n:03d}",
            "split": "learning",
            "status": "needs_review",
            "reviewMethod": "ai_assisted",
            "ruleVersion": "skd-2026-674",
        }
        if section in ("TWK", "TIU"):
            key = keys.get(n)
            if not key:
                problems.append(f"soal {n}: kunci tabel tidak ditemukan")
                continue
            if key != expl["letter"]:
                problems.append(f"soal {n}: KONFLIK kunci tabel {key} vs pembahasan {expl['letter']}")
                continue
            kid = key.lower()
            base.update({
                "id": f"modul-{section.lower()}-{n:03d}",
                "correctOptionId": kid,
                "optionScores": None,
                "optionRationales": {
                    o["id"]: ("Jawaban benar menurut kunci dan pembahasan modul. " + expl_text) if o["id"] == kid
                    else "Bukan jawaban yang benar menurut kunci dan pembahasan modul untuk soal ini."
                    for o in options
                },
            })
        else:
            scores = rubric.get(n)
            if not scores:
                problems.append(f"soal {n}: rubrik TKP tidak ditemukan")
                continue
            if sorted(scores) != [1, 2, 3, 4, 5]:
                problems.append(f"soal {n}: rubrik bukan permutasi 1..5: {scores}")
                continue
            best_letter = "ABCDE"[scores.index(5)]
            if best_letter != expl["letter"]:
                problems.append(f"soal {n}: KONFLIK rubrik argmax {best_letter} vs pembahasan {expl['letter']}")
                continue
            score_map = {letters[i]: scores[i] for i in range(5)}
            base.update({
                "id": f"modul-tkp-{n:03d}",
                "correctOptionId": None,
                "optionScores": score_map,
                "optionRationales": {
                    o["id"]: (f"Bobot rubrik latihan modul: {score_map[o['id']]}/5. " + (expl_text if score_map[o["id"]] == 5 else "Rubrik ini adalah rubrik latihan modul, bukan bobot resmi BKN."))
                    for o in options
                },
            })
        out_rows.append(base)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", encoding="utf-8") as f:
        for row in out_rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(json.dumps({
        "parsed_questions": len(questions),
        "keys_found": len(keys),
        "rubric_found": len(rubric),
        "explanations_found": len(explanations),
        "emitted": len(out_rows),
        "problems": problems,
    }, ensure_ascii=False, indent=2))
    return 0 if not problems and len(out_rows) == 110 else 1


if __name__ == "__main__":
    raise SystemExit(main())
