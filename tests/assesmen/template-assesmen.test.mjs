import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const template = await importTs("src/constants/template-assesmen.ts");

function rag(overrides = {}) {
  return {
    rulesPrompt: "### Aturan [assesmen/PRD.md] RULE-MARKER-123",
    guardrailPrompt: "### Aturan [RULES.md] GUARD-MARKER-456",
    sourceExcerptsPrompt: "[S1] Modul Ajar · Ekosistem · EXCERPT-MARKER-789",
    retrievedSources: [],
    isPabp: false,
    ...overrides,
  };
}

const input = {
  title: "UTS IPA",
  examLabel: "UTS",
  subject: "IPA",
  level: "SMP",
  className: "VII",
  phase: "",
  semester: "Ganjil",
  curriculum: "Kurikulum Merdeka",
  sourceMode: "library",
  complexScoring: "partial_no_negative",
};

const slots = [
  { slotIndex: 8, number: 9, kind: "pg", chapter: "Ekosistem", indicator: "Menjelaskan produsen", points: 10 },
  { slotIndex: 9, number: 10, kind: "pg_kompleks", chapter: "Ekosistem", indicator: "Mengelompokkan biotik", points: 10 },
  { slotIndex: 10, number: 11, kind: "menjodohkan", chapter: "Pencemaran Air", indicator: "Memasangkan istilah", points: 10 },
  { slotIndex: 11, number: 12, kind: "esai", chapter: "Pencemaran Air", indicator: "Mengusulkan upaya", points: 10 },
];

test("system instruction memuat aturan wajib keempat tipe soal dan JSON murni", () => {
  const text = template.buildAssessmentSystemInstruction(rag());
  assert.match(text, /tepat 4 opsi/i);
  assert.match(text, /A, B, C, D/);
  assert.match(text, /tepat 1 opsi.*isCorrect/i);
  assert.match(text, /2 sampai 3/);
  assert.match(text, /2 sampai 5 pasangan/);
  assert.match(text, /left.*unik/i);
  assert.match(text, /answerKey/);
  assert.match(text, /rubric/);
  assert.match(text, /\[CONTOH\]/);
  assert.match(text, /JSON/);
  assert.doesNotMatch(text, /mengarang ayat/i);
});

test("guardrail PABP muncul di system instruction dan prompt batch", () => {
  const pabp = rag({ isPabp: true });
  const system = template.buildAssessmentSystemInstruction(pabp);
  const batch = template.buildAssessmentBatchPrompt({ ...input, subject: "PABP" }, slots, pabp);
  for (const text of [system, batch]) {
    assert.match(text, /ayat Al-Qur'an/);
    assert.match(text, /hadis/);
    assert.match(text, /nomor surat\/ayat/);
    assert.match(text, /terjemahan/);
    assert.match(text, /tidak (boleh )?mengarang|jangan mengarang|dilarang mengarang/i);
  }
});

test("prompt batch memuat RAG Lapis 1 & 2 dan manifest slot", () => {
  const text = template.buildAssessmentBatchPrompt(input, slots, rag());
  assert.match(text, /RULE-MARKER-123/);
  assert.match(text, /GUARD-MARKER-456/);
  assert.match(text, /EXCERPT-MARKER-789/);
  for (const slot of slots) {
    assert.ok(text.includes(`"slotIndex": ${slot.slotIndex}`), `slotIndex ${slot.slotIndex}`);
    assert.ok(text.includes(`"number": ${slot.number}`));
    assert.ok(text.includes(`"kind": "${slot.kind}"`));
    assert.ok(text.includes(slot.chapter));
    assert.ok(text.includes(slot.indicator));
  }
  assert.match(text, /"items"/);
  assert.match(text, /parsial/i);
  assert.match(text, /4 butir/);
});

test("mode Buat Sendiri eksplisit dan tanpa kutipan sumber", () => {
  const text = template.buildAssessmentBatchPrompt({ ...input, sourceMode: "manual", manualNotes: "Catatan guru" }, slots, rag({ sourceExcerptsPrompt: "" }));
  assert.match(text, /Buat Sendiri/);
  assert.doesNotMatch(text, /EXCERPT-MARKER-789/);
  assert.match(text, /Catatan guru/);
});

test("prompt satu butir memuat target dan naskah lama untuk dihindari", () => {
  const text = template.buildAssessmentSingleItemPrompt(
    input,
    { number: 4, kind: "esai", chapter: "Ekosistem", indicator: "Menjelaskan rantai makanan", points: 12.5, previousPrompt: "SOAL-LAMA-XYZ" },
    rag()
  );
  assert.match(text, /SOAL-LAMA-XYZ/);
  assert.match(text, /"slotIndex": 0/);
  assert.match(text, /"number": 4/);
  assert.match(text, /12\.5/);
  assert.match(text, /EXCERPT-MARKER-789/);
});

test("repair prompt memotong raw JSON panjang dan mencantumkan isu serta slot", () => {
  const raw = "x".repeat(50000);
  const text = template.buildAssessmentRepairPrompt(raw, ["items[0]: PG wajib tepat 1 kunci", "slotIndex 11 hilang"], slots);
  assert.ok(text.length < 20000, `panjang ${text.length}`);
  assert.match(text, /dipotong/i);
  assert.match(text, /PG wajib tepat 1 kunci/);
  assert.match(text, /slotIndex 11 hilang/);
  assert.match(text, /8, 9, 10, 11/);
});
