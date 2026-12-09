import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";
import { makeAiItem, rows } from "./helpers/fixtures.mjs";

const schema = await importTs("src/lib/assesmen/ai-schema.ts");

function request(overrides = {}) {
  return {
    title: "Penilaian Harian Ekosistem",
    examLabel: "Penilaian Harian",
    subject: "IPA",
    level: "SMP",
    className: "VII",
    phase: "",
    semester: "Ganjil",
    curriculum: "Kurikulum Merdeka",
    sourceMode: "library",
    maxPoints: 100,
    complexScoring: "all_or_nothing",
    sources: [{ id: "modul:1", kind: "Modul Ajar", title: "Modul Ekosistem", topic: "Ekosistem" }],
    counts: { pg: 2, pg_kompleks: 1, menjodohkan: 0, esai: 1 },
    rows: rows([["Ekosistem", "Menjelaskan komponen ekosistem", { pg: 2, pg_kompleks: 1, esai: 1 }]]),
    consentAccepted: true,
    ...overrides,
  };
}

function slotsFor(spec, maxPoints = 100) {
  return schema.buildPlannedSlots({ rows: rows(spec), maxPoints });
}

function sum(values) {
  return Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
}

test("validateAssessmentRequest: consent, batas soal, kecocokan rows-counts, phase kosong", () => {
  const ok = schema.validateAssessmentRequest(request());
  assert.equal(ok.ok, true);
  assert.equal(ok.value.phase, "");

  const noConsent = schema.validateAssessmentRequest(request({ consentAccepted: false }));
  assert.equal(noConsent.ok, false);
  assert.ok(noConsent.errors.some((e) => /Persetujuan privasi/.test(e)));

  const tooMany = schema.validateAssessmentRequest(request({
    counts: { pg: 51, pg_kompleks: 0, menjodohkan: 0, esai: 0 },
    rows: rows([["Ekosistem", "X", { pg: 51 }]]),
  }));
  assert.equal(tooMany.ok, false);
  assert.ok(tooMany.errors.some((e) => /50/.test(e)));

  const mismatch = schema.validateAssessmentRequest(request({ counts: { pg: 3, pg_kompleks: 1, menjodohkan: 0, esai: 1 } }));
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.errors.some((e) => /kisi-kisi/i.test(e)));

  const noSource = schema.validateAssessmentRequest(request({ sources: [] }));
  assert.equal(noSource.ok, false);

  const manual = schema.validateAssessmentRequest(request({ sourceMode: "manual" }));
  assert.equal(manual.ok, true);
  assert.deepEqual(manual.value.sources, [], "mode Buat Sendiri tidak mengirim sumber");

  assert.equal(schema.validateAssessmentRequest(null).ok, false);
  assert.equal(schema.validateAssessmentRequest(request({ maxPoints: 0 })).ok, false);
});

test("validateRegenerateItemRequest memvalidasi target dan consent", () => {
  const { consentAccepted, ...assessment } = request();
  void consentAccepted;
  const target = { id: "item-1", number: 3, kind: "esai", chapter: "Ekosistem", indicator: "X", points: 25, previousPrompt: "lama" };
  assert.equal(schema.validateRegenerateItemRequest({ assessment, target, consentAccepted: true }).ok, true);
  assert.equal(schema.validateRegenerateItemRequest({ assessment, target, consentAccepted: false }).ok, false);
  assert.equal(schema.validateRegenerateItemRequest({ assessment, target: { ...target, kind: "isian" }, consentAccepted: true }).ok, false);
  assert.equal(schema.validateRegenerateItemRequest({ assessment, target: { ...target, points: 0 }, consentAccepted: true }).ok, false);
});

test("buildPlannedSlots: 7 soal 100 poin = 6 x 14.28 + 14.32 dan urutan tipe tetap", () => {
  const slots = slotsFor([
    ["Bab 1", "Ind 1", { esai: 1, pg: 2 }],
    ["Bab 2", "Ind 2", { menjodohkan: 1, pg_kompleks: 1, pg: 2 }],
  ]);
  assert.equal(slots.length, 7);
  assert.deepEqual(slots.map((s) => s.points), [14.28, 14.28, 14.28, 14.28, 14.28, 14.28, 14.32]);
  assert.equal(sum(slots.map((s) => s.points)), 100);
  assert.deepEqual(slots.map((s) => s.kind), ["pg", "pg", "esai", "pg", "pg", "pg_kompleks", "menjodohkan"]);
  assert.deepEqual(slots.map((s) => s.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(slots.map((s) => s.slotIndex), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(slots[3].chapter, "Bab 2");
});

test("chunkPlannedSlots: 18 soal menjadi [8, 8, 2] dan indeks terjaga", () => {
  const slots = slotsFor([["Bab", "Ind", { pg: 10, esai: 8 }]]);
  const batches = schema.chunkPlannedSlots(slots);
  assert.equal(schema.ASSESSMENT_BATCH_SIZE, 8);
  assert.deepEqual(batches.map((b) => b.length), [8, 8, 2]);
  assert.deepEqual(batches.flat().map((s) => s.slotIndex), Array.from({ length: 18 }, (_, i) => i));
  assert.deepEqual(batches.flat().map((s) => s.number), Array.from({ length: 18 }, (_, i) => i + 1));
});

test("validateBatchAiOutput menerima output valid (dengan code fence) dan array langsung", () => {
  const slots = slotsFor([["Bab", "Ind", { pg: 1, pg_kompleks: 1, menjodohkan: 1, esai: 1 }]]);
  const items = slots.map((s) => makeAiItem(s));
  assert.equal(schema.validateBatchAiOutput("```json\n" + JSON.stringify({ items }) + "\n```", slots).ok, true);
  assert.equal(schema.validateBatchAiOutput(JSON.stringify(items), slots).ok, true);
  const labelled = structuredClone(items);
  labelled[0].options = labelled[0].options.map((o) => ({ ...o, label: o.label + "." }));
  assert.equal(schema.validateBatchAiOutput(JSON.stringify({ items: labelled }), slots).ok, true, "label 'A.' dinormalisasi");
});

test("validateBatchAiOutput menolak pelanggaran aturan bentuk soal", () => {
  const slots = slotsFor([["Bab", "Ind", { pg: 1, pg_kompleks: 1, menjodohkan: 1, esai: 1 }]]);
  const good = () => slots.map((s) => makeAiItem(s));
  const expectFail = (mutate, pattern) => {
    const items = good();
    mutate(items);
    const result = schema.validateBatchAiOutput(JSON.stringify({ items }), slots);
    assert.equal(result.ok, false, "harus gagal: " + pattern);
    assert.ok(result.issues.some((issue) => pattern.test(issue)), result.issues.join(" | "));
  };
  expectFail((items) => { items[0].options[0].isCorrect = true; }, /tepat 1 kunci/);
  expectFail((items) => { items[1].options.forEach((o, i) => { o.isCorrect = i === 0; }); }, /2 sampai 3 kunci/);
  expectFail((items) => { items[1].options.forEach((o) => { o.isCorrect = true; }); }, /2 sampai 3 kunci/);
  expectFail((items) => { items[0].options.pop(); }, /4 opsi/);
  expectFail((items) => { items[0].options[2].text = items[0].options[3].text; }, /opsi .*(duplikat|sama)/i);
  expectFail((items) => { items[2].pairs[1].right = items[2].pairs[0].right; }, /right.*unik/i);
  expectFail((items) => { items[2].pairs = items[2].pairs.slice(0, 1); }, /2 sampai 5 pasangan/);
  expectFail((items) => { items[3].answerKey = " "; }, /answerKey/);
  expectFail((items) => { items[3].rubric = []; }, /rubrik/i);
  expectFail((items) => { items[3].rubric[0].points = 0; }, /points/);
  expectFail((items) => { items[0].prompt = "[CONTOH] Tulis soal"; }, /placeholder/i);
  expectFail((items) => { items[2].pairs[0].left = "lorem ipsum dolor"; }, /placeholder/i);
  expectFail((items) => { items.pop(); }, /slotIndex 3 hilang/);
  expectFail((items) => { items[1].slotIndex = 0; }, /duplikat/i);
  expectFail((items) => { items[1].prompt = items[0].prompt; }, /naskah soal sama/i);
  assert.equal(schema.validateBatchAiOutput("bukan json", slots).ok, false);
});

test("validateSingleItemAiOutput menerima item tunggal dan mengabaikan slotIndex", () => {
  const [slot] = slotsFor([["Bab", "Ind", { esai: 1 }]]);
  const item = { ...makeAiItem(slot), slotIndex: 99 };
  assert.equal(schema.validateSingleItemAiOutput(JSON.stringify({ items: [item] }), slot).ok, true);
  assert.equal(schema.validateSingleItemAiOutput(JSON.stringify({ item }), slot).ok, true);
  assert.equal(schema.validateSingleItemAiOutput(JSON.stringify({ items: [{ ...item, answerKey: "" }] }), slot).ok, false);
});

test("normalizeBatchItems: kunci slot dari manifest, rubrik dikalibrasi, manual tanpa referensi", () => {
  const slots = slotsFor([
    ["Ekosistem", "Ind A", { pg: 6 }],
    ["Pencemaran Air", "Ind B", { esai: 1 }],
  ]);
  assert.equal(slots[6].points, 14.32);
  const raw = slots.map((s) => ({ ...makeAiItem(s), number: 99, points: 1, kind: "pg" }));
  const validated = schema.validateBatchAiOutput(JSON.stringify({ items: raw }), slots);
  assert.equal(validated.ok, true);

  const manual = schema.normalizeBatchItems(validated.data, slots, [{ id: "x", kind: "LKPD", title: "T", topic: "Ekosistem" }], "manual");
  const essay = manual[6];
  assert.equal(essay.kind, "esai");
  assert.equal(essay.number, 7);
  assert.equal(essay.points, 14.32);
  assert.deepEqual(essay.rubric.map((r) => r.points), [4.77, 4.77, 4.78]);
  assert.equal(sum(essay.rubric.map((r) => r.points)), 14.32);
  assert.ok(manual.every((item) => item.sourceReferences.length === 0));
  assert.ok(manual.every((item) => item.reviewed === false));
  assert.ok(manual.every((item) => typeof item.id === "string" && item.id.length > 8));
  assert.equal(new Set(manual.map((item) => item.id)).size, manual.length);
  assert.deepEqual(manual[0].options.map((o) => o.label), ["A", "B", "C", "D"]);
  assert.equal(manual[0].answerKey, "");
  assert.deepEqual(manual[0].pairs, []);

  const sources = [
    { id: "modul:eko", kind: "Modul Ajar", title: "Modul Ekosistem", topic: "Ekosistem" },
    { id: "lkpd:air", kind: "LKPD", title: "LKPD Air", topic: "Pencemaran Air" },
  ];
  const excerpts = new Map([["Pencemaran Air", { sourceId: "lkpd:air", excerpt: "Limbah deterjen menurunkan oksigen." }]]);
  const library = schema.normalizeBatchItems(validated.data, slots, sources, "library", excerpts);
  assert.deepEqual(library[0].sourceReferences.map((r) => r.id), ["modul:eko"]);
  assert.deepEqual(library[6].sourceReferences.map((r) => r.id), ["lkpd:air"]);
  assert.equal(library[6].sourceReferences[0].excerpt, "Limbah deterjen menurunkan oksigen.");
  assert.equal(library[6].sourceReferences[0].chapter, "Pencemaran Air");
});

test("rubrik dengan poin sangat kecil tetap valid", () => {
  const slot = { slotIndex: 0, number: 1, kind: "esai", chapter: "B", indicator: "I", points: 0.02 };
  const raw = makeAiItem(slot);
  const item = schema.normalizeSingleItem(raw, slot, [], "manual", "fixed-id");
  assert.equal(item.id, "fixed-id");
  assert.ok(item.rubric.every((r) => r.points >= 0.01));
  assert.equal(sum(item.rubric.map((r) => r.points)), 0.02);
});

test("verifyCompletedPackage lulus untuk 18 soal ternormalisasi dan gagal bila skor/jumlah meleset", () => {
  const spec = [
    ["Ekosistem", "Ind A", { pg: 5, pg_kompleks: 2, esai: 2 }],
    ["Pencemaran Air", "Ind B", { pg: 5, menjodohkan: 2, esai: 2 }],
  ];
  const slots = slotsFor(spec);
  assert.equal(slots.length, 18);
  const items = schema.chunkPlannedSlots(slots).flatMap((batch) => {
    const result = schema.validateBatchAiOutput(JSON.stringify({ items: batch.map((s) => makeAiItem(s)) }), batch);
    assert.equal(result.ok, true);
    return schema.normalizeBatchItems(result.data, batch, [], "manual");
  });
  const counts = { pg: 10, pg_kompleks: 2, menjodohkan: 2, esai: 4 };
  const verify = schema.verifyCompletedPackage(items, { counts, maxPoints: 100, sourceMode: "manual", rows: rows(spec) });
  assert.deepEqual(verify, { ok: true });
  assert.equal(sum(items.map((i) => i.points)), 100);

  const broken = structuredClone(items);
  broken[0].points += 1;
  assert.equal(schema.verifyCompletedPackage(broken, { counts, maxPoints: 100, sourceMode: "manual" }).ok, false);
  assert.equal(schema.verifyCompletedPackage(items.slice(1), { counts, maxPoints: 100, sourceMode: "manual" }).ok, false);
  assert.equal(schema.verifyCompletedPackage(items, { counts, maxPoints: 100, sourceMode: "library" }).ok, false, "library wajib referensi");
});

test("posisi kunci PG diacak deterministik dan tersebar; opsi yang merujuk posisi tidak diacak", async () => {
  const { shuffleChoiceOptions } = await importTs("src/lib/assesmen/ai-schema.ts");
  const base = [
    { label: "A", text: "jawaban benar", isCorrect: true },
    { label: "B", text: "pengecoh satu", isCorrect: false },
    { label: "C", text: "pengecoh dua", isCorrect: false },
    { label: "D", text: "pengecoh tiga", isCorrect: false },
  ];
  const positions = new Set();
  for (let n = 1; n <= 40; n += 1) {
    const shuffled = shuffleChoiceOptions(base, `${n}|Soal nomor ${n}`);
    assert.deepEqual(shuffled.map((o) => o.label), ["A", "B", "C", "D"], "label tetap A-D berurutan");
    assert.equal(shuffled.filter((o) => o.isCorrect).length, 1, "kunci tidak hilang/bertambah");
    assert.deepEqual([...shuffled.map((o) => o.text)].sort(), base.map((o) => o.text).sort(), "teks opsi utuh");
    positions.add(shuffled.findIndex((o) => o.isCorrect));
    assert.deepEqual(shuffleChoiceOptions(base, `${n}|Soal nomor ${n}`), shuffled, "deterministik");
  }
  assert.equal(positions.size, 4, "kunci muncul di keempat posisi");

  const positional = [...base.slice(0, 3), { label: "D", text: "Semua jawaban di atas benar", isCorrect: false }];
  assert.deepEqual(shuffleChoiceOptions(positional, "x"), positional);
  const letters = [...base.slice(0, 3), { label: "D", text: "A dan C benar", isCorrect: false }];
  assert.deepEqual(shuffleChoiceOptions(letters, "x"), letters);
  const pair = [...base.slice(0, 3), { label: "D", text: "B, C", isCorrect: false }];
  assert.deepEqual(shuffleChoiceOptions(pair, "x"), pair);
  const refer = [...base.slice(0, 3), { label: "D", text: "Sama seperti opsi A", isCorrect: false }];
  assert.deepEqual(shuffleChoiceOptions(refer, "x"), refer);

  // Isi materi yang kebetulan memuat huruf (bukan rujukan posisi) tetap diacak.
  const vitamins = [
    { label: "A", text: "Vitamin A dan C", isCorrect: true },
    { label: "B", text: "vitamin b dan d", isCorrect: false },
    { label: "C", text: "Zat besi", isCorrect: false },
    { label: "D", text: "Kalsium", isCorrect: false },
  ];
  const moved = Array.from({ length: 20 }, (_, n) => shuffleChoiceOptions(vitamins, `v${n}`))
    .some((result) => result.findIndex((o) => o.isCorrect) !== 0);
  assert.ok(moved, "opsi 'Vitamin A dan C' tidak menghentikan pengacakan");
});
