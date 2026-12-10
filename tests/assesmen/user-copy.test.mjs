import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { importTs } from "./helpers/load-ts.mjs";

const { filterUserFacingWarnings } = await importTs(
  "src/lib/assesmen/user-copy.ts"
);

const ROOT = process.cwd();

const USER_FACING_FILES = [
  "src/app/(dashboard)/assesmen/buat/GenerationReview.tsx",
  "src/app/(dashboard)/assesmen/buat/page.tsx",
  "src/app/(dashboard)/assesmen/sumber/page.tsx",
  "src/app/(dashboard)/create/page.tsx",
  "src/app/(dashboard)/dashboard/page.tsx",
  "src/app/(dashboard)/editor/HistoryDashboard.tsx",
  "src/app/(dashboard)/editor/page.tsx",
  "src/components/layout/Navbar.tsx",
  "src/components/lkpd/StepSumber.tsx",
  "src/components/modul/OfficialTablePreview.tsx",
  "src/components/modul/InlineDocumentFields.tsx",
  "src/components/tour/WorkspaceTour.tsx",
  "src/components/tour/tour-steps.ts",
  "src/components/ui/FieldInfoTip.tsx",
  "src/components/lkpd/LkpdGenerate.tsx",
  "src/components/lkpd/StepIdentitas.tsx",
  "src/app/tentang/page.tsx",
  "src/app/fitur/page.tsx",
  "src/app/kebijakan-privasi/page.tsx",
  "src/app/syarat-ketentuan/page.tsx",
  "src/app/layout.tsx",
  "src/lib/seo/metadata.ts",
  "public/manifest.json",
];

const FORBIDDEN_PATTERNS = [
  { label: "Google Gemini", regex: /Google Gemini/i },
  { label: "Groq", regex: /\bGroq\b/i },
  { label: "NVIDIA", regex: /\bNVIDIA\b/i },
  { label: "OpenRouter", regex: /OpenRouter/i },
  { label: "Microsoft Foundry", regex: /Microsoft Foundry/i },
  { label: "multi-LLM / LLM", regex: /\b(multi-LLM|LLM)\b/i },
  { label: "rujukan RAG / AI + RAG", regex: /rujukan RAG|AI \+ RAG/i },
  { label: "renderer backend / ekstraksi backend / backend", regex: /\bbackend\b/i },
  { label: "lokal di browser", regex: /lokal di browser/i },
  { label: "antrean frontend / frontend", regex: /\bfrontend\b/i },
  { label: "melatih model", regex: /melatih model/i },
  { label: "kata AI di copy pengguna", regex: /(?:layanan|generasi|berbasis|oleh|dengan|sistem|tulisan|penggunaan|privasi|konteks bagi|disusun|sedang menyusun|asisten|model|generator\s+modul\s+ajar|perangkat\s+ajar)\s+AI\b|\bAI\s+(?:sedang|menyusun|yang|Modulin|guru|\(\*Artificial)/i },
  { label: "Artificial Intelligence / kecerdasan buatan", regex: /Artificial Intelligence|kecerdasan buatan/i },
  { label: "nama library TipTap di copy fitur", regex: /Real-time TipTap/i },
  { label: "kontrak generasi", regex: /kontrak generasi/i },
];

test("filterUserFacingWarnings menyaring peringatan failover/provider teknis dan mempertahankan catatan pedagogis guru", () => {
  const input = [
    "Sebagian batch dilayani penyedia cadangan (failover): batch 2 → nvidia:minimaxai/minimax-m3.1-flash.",
    "Mapel PABP/PAI: periksa setiap ayat, hadis, dan terjemahan terhadap sumber sebelum menyetujui.",
    "Soal 4 mirip soal 2; gunakan \"Buat ulang butir\" sebelum menyetujui.",
    "Sebagian batch tidak menemukan kutipan materi yang cocok; periksa kesesuaian soal dengan sumber.",
  ];
  const filtered = filterUserFacingWarnings(input);
  assert.equal(filtered.length, 3);
  assert.equal(filtered.some((w) => /failover|nvidia|groq|gemini|openrouter/i.test(w)), false);
  assert.ok(filtered.some((w) => w.includes("Mapel PABP/PAI")));
  assert.ok(filtered.some((w) => w.includes("Soal 4 mirip soal 2")));
});

test("filterUserFacingWarnings aman terhadap input kosong atau undefined", () => {
  assert.deepEqual(filterUserFacingWarnings(undefined), []);
  assert.deepEqual(filterUserFacingWarnings([]), []);
});

test("seluruh berkas tampilan pengguna bebas dari istilah AI, nama penyedia LLM, dan jargon teknis backend/renderer", () => {
  const violations = [];
  for (const relPath of USER_FACING_FILES) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      // Lewati baris komentar kode internal
      if (/^\s*(\/\/|\*|\/\*|\{\s*\/\*)/.test(line)) continue;
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(line)) {
          violations.push(`${relPath}:${i + 1} [${rule.label}] -> ${line.trim()}`);
        }
      }
    }
  }
  assert.deepEqual(violations, [], `Ditemukan teks AI/teknis di UI:\n${violations.join("\n")}`);
});

test("pesan error API tidak membocorkan nama env key atau penyedia LLM", () => {
  const apiFiles = [
    "src/lib/ai/llm-failover.ts",
    "src/app/api/assesmen/generate/route.ts",
    "src/app/api/assesmen/regenerate-item/route.ts",
    "src/app/api/modules/generate/route.ts",
    "src/app/api/lkpd/generate/route.ts",
  ];
  const leaks = [];
  for (const relPath of apiFiles) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    if (/Layanan AI belum dikonfigurasi|Semua layanan AI/.test(content)) {
      leaks.push(relPath);
    }
  }
  assert.deepEqual(leaks, [], `Pesan error API masih menyebut Layanan AI/env key: ${leaks.join(", ")}`);
});
