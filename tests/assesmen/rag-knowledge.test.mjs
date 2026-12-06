import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const store = await importTs("src/lib/rag/knowledge-store.ts");
const retriever = await importTs("src/lib/rag/retriever.ts");

const SAMPLE_QUESTION_MARKERS = [/Arti kata "iman"/i, /Asmaul Husna/i, /Sujud sahwi/i];

test("loadKnowledgeBase mengindeks dokumen aturan asesmen dengan kategori assesmen", async () => {
  const chunks = await store.loadKnowledgeBase();
  const docs = new Set(chunks.filter((c) => c.category === "assesmen").map((c) => c.sourceDoc));
  for (const doc of ["assesmen/PRD.md", "assesmen/SYSTEM_DESIGN.md", "assesmen/SCHEMA.md", "assesmen/USERFLOW.md"]) {
    assert.ok(docs.has(doc), `chunk ${doc} harus terindeks`);
  }
});

test("sourceDoc asesmen tidak bertabrakan dengan dokumen root", async () => {
  const chunks = await store.loadKnowledgeBase();
  const rootPrd = chunks.filter((c) => c.sourceDoc === "PRD.md");
  const assesmenPrd = chunks.filter((c) => c.sourceDoc === "assesmen/PRD.md");
  assert.ok(rootPrd.length > 0, "PRD.md root tetap terindeks");
  assert.ok(assesmenPrd.length > 0);
  assert.ok(rootPrd.every((c) => c.category === "prd"));
  assert.ok(assesmenPrd.every((c) => c.category === "assesmen" && c.id.startsWith("assesmen/")));
  const ids = chunks.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, "id chunk harus unik");
});

test("contoh soal PABP di acuan_template.md tidak masuk indeks RAG", async () => {
  const chunks = await store.loadKnowledgeBase();
  const assesmen = chunks.filter((c) => c.category === "assesmen");
  for (const chunk of assesmen) {
    for (const marker of SAMPLE_QUESTION_MARKERS) {
      assert.ok(!marker.test(chunk.content), `${chunk.sourceDoc} memuat contoh soal ${marker}`);
    }
  }
  assert.ok(assesmen.some((c) => c.sourceDoc === "assesmen/acuan_template.md" && /Catatan Konversi/i.test(c.title)));
  assert.ok(!assesmen.some((c) => /TASKS\.md|TEST_PLAN\.md|PLAN_BACKEND/i.test(c.sourceDoc)));

  for (const subject of ["Fisika", "Matematika"]) {
    const results = await retriever.retrieveContext({
      query: `aturan asesmen ${subject} pilihan ganda menjodohkan esai`,
      category: "assesmen",
      topK: 8,
      threshold: 1,
    });
    for (const r of results) {
      for (const marker of SAMPLE_QUESTION_MARKERS) assert.ok(!marker.test(r.chunk.content));
    }
  }
});

test("retrieveContext kategori assesmen mengembalikan aturan relevan", async () => {
  const results = await retriever.retrieveContext({
    query: "aturan pilihan ganda kompleks skor parsial kisi-kisi",
    category: "assesmen",
    topK: 4,
  });
  assert.ok(results.length >= 1);
  assert.ok(results.every((r) => r.chunk.category === "assesmen"));
});
