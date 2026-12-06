import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";
import { lkpdPencemaranAir, modulEkosistem } from "./helpers/fixtures.mjs";

const extractor = await importTs("src/lib/assesmen/source-extractor.ts");
const chunker = await importTs("src/lib/rag/source-chunker.ts");
const retriever = await importTs("src/lib/rag/retriever.ts");

function headings(sections) {
  return sections.map((s) => s.heading);
}

function buildSources() {
  const modulSections = extractor.extractSourceSectionsFromModul(modulEkosistem());
  const lkpdSections = extractor.extractSourceSectionsFromLkpd(lkpdPencemaranAir());
  return [
    {
      id: "modul:eko",
      kind: "Modul Ajar",
      title: "Modul Ekosistem",
      topic: "Ekosistem",
      subject: "IPA",
      sections: modulSections,
      contentText: extractor.buildSourceContentText(modulSections),
    },
    {
      id: "lkpd:air",
      kind: "LKPD",
      title: "LKPD Pencemaran Air",
      topic: "Pencemaran Air",
      subject: "IPA",
      sections: lkpdSections,
      contentText: extractor.buildSourceContentText(lkpdSections),
    },
  ];
}

test("extractSourceSectionsFromModul mengekstrak bagian utama Modul", () => {
  const sections = extractor.extractSourceSectionsFromModul(modulEkosistem());
  const names = headings(sections);
  for (const expected of ["Tujuan Pembelajaran", "Materi Utama", "Kegiatan Inti", "Asesmen & Rubrik", "Pengayaan/Remedial"]) {
    assert.ok(names.includes(expected), `bagian ${expected} harus ada`);
  }
  const materi = sections.find((s) => s.heading === "Materi Utama");
  assert.match(materi.content, /komponen biotik dan abiotik/);
  assert.ok(sections.every((s) => s.id && s.content.trim()));
});

test("extractSourceSectionsFromLkpd mengekstrak bagian utama LKPD", () => {
  const sections = extractor.extractSourceSectionsFromLkpd(lkpdPencemaranAir());
  const names = headings(sections);
  for (const expected of ["Tujuan Pembelajaran", "Pojok Literasi", "Aktivitas", "Rubrik"]) {
    assert.ok(names.includes(expected), `bagian ${expected} harus ada`);
  }
  assert.match(sections.find((s) => s.heading === "Pojok Literasi").content, /eutrofikasi/i);
});

test("extractor membersihkan HTML dan buildSourceContentText menghormati batas karakter", () => {
  const modul = modulEkosistem();
  modul.materiAlatBahan.materiUtama = "<p>Ekosistem <strong>sawah</strong></p><script>alert(1)</script>";
  const sections = extractor.extractSourceSectionsFromModul(modul);
  const materi = sections.find((s) => s.heading === "Materi Utama");
  assert.ok(!/[<>]/.test(materi.content));
  assert.ok(!/alert/.test(materi.content));
  const text = extractor.buildSourceContentText(sections, 120);
  assert.ok(text.length <= 120);
});

test("retrieveSourceMaterialChunks memilih potongan relevan, mewakili tiap sumber, dan patuh batas", () => {
  const sources = buildSources();
  const all = chunker.chunkAssessmentSources(sources);
  assert.ok(all.length >= 4);
  assert.ok(all.every((c) => c.text.length <= 1100), "ukuran potongan ±900 karakter");

  const results = chunker.retrieveSourceMaterialChunks({
    sources,
    subject: "IPA",
    queries: [
      { chapter: "Pencemaran Air", indicator: "Menjelaskan penyebab pencemaran air dan eutrofikasi" },
      { chapter: "Ekosistem", indicator: "Menjelaskan komponen biotik dan abiotik" },
    ],
  });
  assert.ok(results.length >= 2 && results.length <= 6);
  const total = results.reduce((sum, r) => sum + r.text.length, 0);
  assert.ok(total <= 4500, `total ${total} melebihi 4500`);
  assert.ok(results.some((r) => r.sourceId === "lkpd:air"));
  assert.ok(results.some((r) => r.sourceId === "modul:eko"));

  const pollutionOnly = chunker.retrieveSourceMaterialChunks({
    sources,
    subject: "IPA",
    queries: [{ chapter: "Pencemaran Air", indicator: "Menjelaskan penyebab pencemaran air dan eutrofikasi" }],
    topK: 2,
  });
  assert.equal(pollutionOnly[0].sourceId, "lkpd:air", "potongan teratas harus dari LKPD pencemaran");
  assert.match(pollutionOnly[0].text, /pencemar|eutrofikasi/i);
});

test("retrieveSourceMaterialChunks memakai contentText/indikator/topik saat sections kosong", () => {
  const results = chunker.retrieveSourceMaterialChunks({
    sources: [{ id: "x", kind: "LKPD", title: "Lama", topic: "Gaya", indicators: ["Menjelaskan gaya gesek"] }],
    subject: "IPA",
    queries: [{ chapter: "Gaya", indicator: "gaya gesek" }],
    maxTotalChars: 300,
  });
  assert.ok(results.length >= 1);
  assert.match(results[0].text, /gaya gesek/i);
});

test("getAssessmentRAGContext menggabungkan Lapis 1 dan Lapis 2 serta mendeteksi PABP", async () => {
  const sources = buildSources();
  const base = {
    examLabel: "UTS",
    subject: "IPA",
    level: "SMP",
    className: "VII",
    phase: "",
    curriculum: "Kurikulum Merdeka",
    sources,
    batchSlots: [
      { chapter: "Pencemaran Air", indicator: "Menjelaskan penyebab pencemaran air", kind: "pg" },
      { chapter: "Ekosistem", indicator: "Menjelaskan komponen biotik", kind: "esai" },
    ],
  };

  const library = await retriever.getAssessmentRAGContext({ ...base, sourceMode: "library" });
  assert.equal(library.isPabp, false);
  assert.ok(library.rulesPrompt.length > 0);
  assert.ok(library.guardrailPrompt.length > 0);
  assert.ok(library.sourceExcerptsPrompt.length > 0);
  assert.ok(library.retrievedSources.some((s) => s.kind === "rule" && s.doc.startsWith("assesmen/")));
  assert.ok(library.retrievedSources.some((s) => s.kind === "rule" && s.doc === "RULES.md"));
  assert.ok(library.retrievedSources.some((s) => s.kind === "source_material"));

  const manual = await retriever.getAssessmentRAGContext({ ...base, sourceMode: "manual", sources: [] });
  assert.equal(manual.sourceExcerptsPrompt, "");
  assert.ok(!manual.retrievedSources.some((s) => s.kind === "source_material"));

  const pabp = await retriever.getAssessmentRAGContext({ ...base, subject: "PABP", sourceMode: "manual", sources: [] });
  assert.equal(pabp.isPabp, true);
  const pai = await retriever.getAssessmentRAGContext({ ...base, subject: "Pendidikan Agama Islam dan Budi Pekerti", sourceMode: "manual", sources: [] });
  assert.equal(pai.isPabp, true);
  assert.equal(retriever.isPabpSubject("Matematika"), false);
  assert.equal(retriever.isPabpSubject("Al-Qur'an Hadis"), true);
});
