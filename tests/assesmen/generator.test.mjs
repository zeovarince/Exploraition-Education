import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";
import { lkpdPencemaranAir, makeAiItem, modulEkosistem, rows } from "./helpers/fixtures.mjs";

const generator = await importTs("src/lib/assesmen/generator.ts");
const extractor = await importTs("src/lib/assesmen/source-extractor.ts");

const ALL_KEYS = { GEMINI_API_KEY: "g", NVIDIA_API_KEY: "q", OPENROUTER_API_KEY: "o" };

/** Membaca manifest slot dari prompt lalu membuat item valid untuk tiap slot. */
function itemsFromPrompt(prompt, tag = "") {
  const pattern = /\{ "slotIndex": (\d+), "number": (\d+), "kind": "(\w+)", "chapter": ("(?:[^"\\]|\\.)*"), "indicator": ("(?:[^"\\]|\\.)*"), "points": ([\d.]+) \}/g;
  const items = [];
  const seen = new Set();
  for (const match of prompt.matchAll(pattern)) {
    if (seen.has(match[1])) continue;
    seen.add(match[1]);
    items.push(makeAiItem({
      slotIndex: Number(match[1]),
      number: Number(match[2]),
      kind: match[3],
      chapter: JSON.parse(match[4]),
      indicator: JSON.parse(match[5]),
      points: Number(match[6]),
    }, tag));
  }
  return items;
}

function slotCount(prompt) {
  return itemsFromPrompt(prompt).length;
}

function chatCompletion(content) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { total_tokens: 7 } }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function librarySources() {
  const modul = extractor.extractSourceSectionsFromModul(modulEkosistem());
  const lkpd = extractor.extractSourceSectionsFromLkpd(lkpdPencemaranAir());
  return [
    { id: "modul:eko", kind: "Modul Ajar", title: "Modul Ekosistem", topic: "Ekosistem", subject: "IPA", sections: modul },
    { id: "lkpd:air", kind: "LKPD", title: "LKPD Pencemaran Air", topic: "Pencemaran Air", subject: "IPA", sections: lkpd },
  ];
}

function request(overrides = {}) {
  return {
    title: "Asesmen Uji",
    examLabel: "Penilaian Harian",
    subject: "IPA",
    level: "SMP",
    className: "VII",
    phase: "",
    semester: "Ganjil",
    curriculum: "Kurikulum Merdeka",
    sourceMode: "library",
    maxPoints: 100,
    complexScoring: "partial_no_negative",
    sources: librarySources().slice(0, 1),
    counts: { pg: 1, pg_kompleks: 1, menjodohkan: 1, esai: 1 },
    rows: rows([["Ekosistem", "Menjelaskan komponen biotik dan abiotik", { pg: 1, pg_kompleks: 1, menjodohkan: 1, esai: 1 }]]),
    consentAccepted: true,
    ...overrides,
  };
}

function sum(values) {
  return Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
}

test("1. Penilaian Harian 4 soal campuran mode pustaka: RAG terisi, referensi terhubung, skor tepat", async () => {
  const prompts = [];
  const result = await generator.generateAssessmentPackage(request(), {
    deps: {
      env: ALL_KEYS,
      callGemini: async ({ userPrompt, systemInstruction }) => {
        prompts.push({ userPrompt, systemInstruction });
        return { text: JSON.stringify({ items: itemsFromPrompt(userPrompt) }), tokensUsed: 100 };
      },
    },
  });
  assert.equal(result.items.length, 4);
  assert.deepEqual(result.items.map((i) => i.kind), ["pg", "pg_kompleks", "menjodohkan", "esai"]);
  assert.equal(sum(result.items.map((i) => i.points)), 100);
  assert.ok(result.items.every((i) => i.reviewed === false));
  assert.ok(result.items.every((i) => i.sourceReferences.length === 1 && i.sourceReferences[0].id === "modul:eko"));
  assert.ok(result.items.some((i) => i.sourceReferences[0].excerpt), "kutipan sumber terlampir");
  assert.equal(result.provider, "gemini");
  assert.ok(result.ragSources.some((s) => s.kind === "rule"));
  assert.ok(result.ragSources.some((s) => s.kind === "source_material"));
  assert.match(result.promptHash, /^[a-f0-9]{64}$/);
  assert.equal(result.tokensUsed, 100);
  assert.match(prompts[0].userPrompt, /\[S1\]/);
  assert.match(prompts[0].userPrompt, /komponen biotik/);
});

test("2. UTS 12 soal: batch 8 + 4, batch kedua failover ke NVIDIA, nomor 1..12 tanpa duplikat", async () => {
  const geminiBatches = [];
  const nvidiaBatches = [];
  const input = request({
    examLabel: "UTS",
    sources: librarySources(),
    counts: { pg: 6, pg_kompleks: 2, menjodohkan: 2, esai: 2 },
    rows: rows([
      ["Ekosistem", "Menjelaskan komponen ekosistem", { pg: 3, pg_kompleks: 1, menjodohkan: 1, esai: 1 }],
      ["Pencemaran Air", "Menjelaskan penyebab pencemaran air", { pg: 3, pg_kompleks: 1, menjodohkan: 1, esai: 1 }],
    ]),
  });
  const result = await generator.generateAssessmentPackage(input, {
    deps: {
      env: ALL_KEYS,
      callGemini: async ({ userPrompt }) => {
        const count = slotCount(userPrompt);
        geminiBatches.push(count);
        if (count === 4) throw Object.assign(new Error("quota"), { status: 429 });
        return { text: JSON.stringify({ items: itemsFromPrompt(userPrompt) }) };
      },
      fetchImpl: async (url, init) => {
        const body = JSON.parse(init.body);
        const prompt = body.messages[1].content;
        nvidiaBatches.push(slotCount(prompt));
        assert.ok(String(url).includes("nvidia"));
        return chatCompletion(JSON.stringify({ items: itemsFromPrompt(prompt) }));
      },
    },
  });
  assert.deepEqual([...geminiBatches].sort(), [4, 4, 4, 8]);
  assert.deepEqual(nvidiaBatches, [4]);
  assert.equal(result.items.length, 12);
  assert.deepEqual(result.items.map((i) => i.number), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(new Set(result.items.map((i) => i.id)).size, 12);
  assert.equal(sum(result.items.map((i) => i.points)), 100);
  assert.ok(result.attempts.some((a) => a.provider === "nvidia" && a.status === "ok"));
  assert.ok(result.warnings.some((w) => /nvidia/i.test(w)), "warning menyebut failover");
  const pollution = result.items.filter((i) => i.chapter === "Pencemaran Air");
  assert.ok(pollution.every((i) => i.sourceReferences[0].id === "lkpd:air"));
});

test("3. Buat Sendiri menghasilkan item valid tanpa referensi sumber", async () => {
  const result = await generator.generateAssessmentPackage(request({ sourceMode: "manual", sources: [] }), {
    deps: {
      env: { NVIDIA_API_KEY: "q" },
      fetchImpl: async (url, init) => {
        const prompt = JSON.parse(init.body).messages[1].content;
        assert.match(prompt, /Buat Sendiri/);
        assert.doesNotMatch(prompt, /\[S1\]/);
        return chatCompletion(JSON.stringify({ items: itemsFromPrompt(prompt).map((item) => ({ ...item, sourceRefs: [] })) }));
      },
    },
  });
  assert.equal(result.provider, "nvidia");
  assert.ok(result.items.every((i) => i.sourceReferences.length === 0));
  assert.ok(!result.ragSources.some((s) => s.kind === "source_material"));
});

test("kegagalan satu batch menggagalkan paket tanpa hasil parsial", async () => {
  const input = request({
    counts: { pg: 10, pg_kompleks: 0, menjodohkan: 0, esai: 0 },
    rows: rows([["Ekosistem", "Menjelaskan komponen", { pg: 10 }]]),
  });
  await assert.rejects(
    () => generator.generateAssessmentPackage(input, {
      deps: {
        env: { GEMINI_API_KEY: "g" },
        callGemini: async ({ userPrompt }) => {
          if (slotCount(userPrompt) === 2) throw Object.assign(new Error("busy"), { status: 503 });
          return { text: JSON.stringify({ items: itemsFromPrompt(userPrompt) }) };
        },
      },
    }),
    (error) => error.name === "AssessmentFailoverError" && error.statusCode === 503
  );
});

test("naskah ganda lintas batch dibuat ulang otomatis", async () => {
  const input = request({
    counts: { pg: 9, pg_kompleks: 0, menjodohkan: 0, esai: 0 },
    rows: rows([["Ekosistem", "Menjelaskan komponen", { pg: 9 }]]),
  });
  let singleCalls = 0;
  const result = await generator.generateAssessmentPackage(input, {
    deps: {
      env: { GEMINI_API_KEY: "g" },
      callGemini: async ({ userPrompt }) => {
        const items = itemsFromPrompt(userPrompt);
        if (/BUAT ULANG BUTIR/.test(userPrompt)) {
          singleCalls += 1;
          return { text: JSON.stringify({ items: itemsFromPrompt(userPrompt, " versi baru") }) };
        }
        if (items.length === 1) items[0].prompt = "Soal 1: berdasarkan materi Ekosistem, Menjelaskan komponen?";
        return { text: JSON.stringify({ items }) };
      },
    },
  });
  assert.equal(singleCalls, 1);
  const prompts = result.items.map((i) => i.prompt.toLowerCase());
  assert.equal(new Set(prompts).size, 9);
  assert.equal(result.items[8].number, 9);
});

test("perbaikan naskah ganda gagal → paket tetap utuh dengan peringatan, bukan error", async () => {
  const input = request({
    counts: { pg: 9, pg_kompleks: 0, menjodohkan: 0, esai: 0 },
    rows: rows([["Ekosistem", "Menjelaskan komponen", { pg: 9 }]]),
  });
  const result = await generator.generateAssessmentPackage(input, {
    deps: {
      env: { GEMINI_API_KEY: "g" },
      callGemini: async ({ userPrompt }) => {
        if (/BUAT ULANG BUTIR/.test(userPrompt)) throw Object.assign(new Error("quota"), { status: 429 });
        const items = itemsFromPrompt(userPrompt);
        if (items.length === 1) items[0].prompt = "Soal 1: berdasarkan materi Ekosistem, Menjelaskan komponen?";
        return { text: JSON.stringify({ items }) };
      },
    },
  });
  assert.equal(result.items.length, 9);
  assert.deepEqual(result.items.map((i) => i.number), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(result.warnings.some((w) => /Soal 9 mirip soal 1/.test(w)), JSON.stringify(result.warnings));
  assert.ok(result.attempts.some((a) => a.status === "error"), "percobaan gagal tetap tercatat");
});

test("waktu hampir habis → naskah ganda tidak diperbaiki, cukup diberi peringatan", async () => {
  const input = request({
    counts: { pg: 9, pg_kompleks: 0, menjodohkan: 0, esai: 0 },
    rows: rows([["Ekosistem", "Menjelaskan komponen", { pg: 9 }]]),
  });
  let singleCalls = 0;
  const result = await generator.generateAssessmentPackage(input, {
    deadlineAt: Date.now() + 5000,
    deps: {
      env: { GEMINI_API_KEY: "g" },
      callGemini: async ({ userPrompt }) => {
        if (/BUAT ULANG BUTIR/.test(userPrompt)) singleCalls += 1;
        const items = itemsFromPrompt(userPrompt);
        if (items.length === 1) items[0].prompt = "Soal 1: berdasarkan materi Ekosistem, Menjelaskan komponen?";
        return { text: JSON.stringify({ items }) };
      },
    },
  });
  assert.equal(singleCalls, 0);
  assert.equal(result.items.length, 9);
  assert.ok(result.warnings.some((w) => /mirip/.test(w)));
});

test("4. regenerateAssessmentItem mengganti 1 butir dengan id, nomor, tipe, dan skor tetap", async () => {
  const { consentAccepted, ...assessment } = request();
  void consentAccepted;
  const target = { id: "item-keep", number: 4, kind: "esai", chapter: "Ekosistem", indicator: "Menjelaskan rantai makanan", points: 25, previousPrompt: "Soal lama tentang rantai makanan" };
  const result = await generator.regenerateAssessmentItem({ assessment, target, consentAccepted: true }, {
    deps: {
      env: { GEMINI_API_KEY: "g" },
      callGemini: async ({ userPrompt }) => ({ text: JSON.stringify({ items: itemsFromPrompt(userPrompt, " baru") }) }),
    },
  });
  assert.equal(result.item.id, "item-keep");
  assert.equal(result.item.number, 4);
  assert.equal(result.item.kind, "esai");
  assert.equal(result.item.points, 25);
  assert.equal(sum(result.item.rubric.map((r) => r.points)), 25);
  assert.equal(result.item.reviewed, false);
  assert.equal(result.item.sourceReferences[0].id, "modul:eko");
});

test("Task 8: regenerasi PABP memuat naskah lama + guardrail, Gemini 503 & NVIDIA 429 -> OpenRouter", async () => {
  const { consentAccepted, ...assessment } = request({
    subject: "PABP",
    sourceMode: "manual",
    sources: [],
    rows: rows([["Iman kepada Allah", "Menjelaskan makna iman", { pg: 1, pg_kompleks: 1, menjodohkan: 1, esai: 1 }]]),
  });
  void consentAccepted;
  const target = { id: "pabp-1", number: 2, kind: "pg_kompleks", chapter: "Iman kepada Allah", indicator: "Menjelaskan makna iman", points: 25, previousPrompt: "NASKAH-LAMA-PABP" };
  const seen = [];
  const result = await generator.regenerateAssessmentItem({ assessment, target, consentAccepted: true }, {
    deps: {
      env: ALL_KEYS,
      callGemini: async () => {
        seen.push("gemini");
        throw Object.assign(new Error("unavailable"), { status: 503 });
      },
      fetchImpl: async (url, init) => {
        const body = JSON.parse(init.body);
        if (String(url).includes("nvidia")) {
          seen.push("nvidia");
          return new Response(JSON.stringify({ error: { message: "rate limit" } }), { status: 429 });
        }
        seen.push("openrouter");
        const [system, user] = body.messages.map((m) => m.content);
        assert.match(user, /NASKAH-LAMA-PABP/);
        assert.match(system + user, /ayat Al-Qur'an/);
        assert.deepEqual(body.provider, { data_collection: "deny" });
        return chatCompletion(JSON.stringify({ items: itemsFromPrompt(user, " pengganti").map((i) => ({ ...i, sourceRefs: [] })) }));
      },
    },
  });
  assert.deepEqual(seen, ["gemini", "gemini", "gemini", "nvidia", "openrouter"]);
  assert.equal(result.provider, "openrouter");
  assert.equal(result.item.number, 2);
  assert.equal(result.item.points, 25);
  assert.equal(result.item.id, "pabp-1");
  assert.equal(result.item.options.filter((o) => o.isCorrect).length, 2);
  assert.ok(result.warnings.some((w) => /PABP|ayat/i.test(w)));
});

test("regenerasi menolak naskah identik dengan naskah lama", async () => {
  const { consentAccepted, ...assessment } = request({ sourceMode: "manual", sources: [] });
  void consentAccepted;
  const target = { id: "x", number: 1, kind: "pg", chapter: "Ekosistem", indicator: "Menjelaskan komponen biotik dan abiotik", points: 25 };
  const fixedPrompt = makeAiItem({ ...target, slotIndex: 0 }).prompt;
  await assert.rejects(
    () => generator.regenerateAssessmentItem({ assessment, target: { ...target, previousPrompt: fixedPrompt }, consentAccepted: true }, {
      deps: {
        env: { GEMINI_API_KEY: "g" },
        callGemini: async ({ userPrompt }) => ({ text: JSON.stringify({ items: itemsFromPrompt(userPrompt) }) }),
      },
    }),
    (error) => error.name === "AssessmentFailoverError" && error.statusCode === 502
  );
});

test("konkurensi batch default 2 dan dapat diatur lewat ASSESMEN_BATCH_CONCURRENCY (1..4)", () => {
  assert.equal(generator.getAssessmentBatchConcurrency({}), 2);
  assert.equal(generator.getAssessmentBatchConcurrency({ ASSESMEN_BATCH_CONCURRENCY: "1" }), 1);
  assert.equal(generator.getAssessmentBatchConcurrency({ ASSESMEN_BATCH_CONCURRENCY: "4" }), 4);
  assert.equal(generator.getAssessmentBatchConcurrency({ ASSESMEN_BATCH_CONCURRENCY: "0" }), 2);
  assert.equal(generator.getAssessmentBatchConcurrency({ ASSESMEN_BATCH_CONCURRENCY: "10" }), 2);
});
