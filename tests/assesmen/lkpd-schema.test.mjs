import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const lkpdSchema = await importTs("src/lib/ai/lkpd-schema.ts");
const { lkpdContentSchema } = lkpdSchema;

function baseValidLkpd() {
  return {
    tujuanPembelajaran: [
      "Peserta didik mampu mengidentifikasi struktur teks deskripsi dengan tepat.",
      "Peserta didik mampu menulis paragraf deskripsi secara runtut.",
    ],
    petunjukBelajar: [
      "Bacalah setiap petunjuk dengan saksama.",
      "Kerjakan setiap pertanyaan secara mandiri.",
    ],
    pojokLiterasi: {
      judul: "Mengenal Teks Deskripsi",
      hook: null,
      paragraf: [
        "Teks deskripsi menggambarkan suatu objek secara rinci sehingga pembaca seolah melihat langsung.",
      ],
      contoh: [{ teks: "Pantai Parangtritis memiliki hamparan pasir hitam yang luas.", keterangan: null }],
      istilahKunci: [],
    },
    aktivitas: [
      {
        judul: "Membaca dan Menjawab",
        tipe: "membaca_menjawab",
        instruksi: "Bacalah wacana berikut lalu jawab pertanyaan dengan jelas.",
        stimulus: null,
        tabel: null,
        kataKunci: [],
        alatBahan: [],
        langkahKerja: [],
        pertanyaan: [
          { nomor: 1, teks: "Apa objek utama yang digambarkan pada paragraf pertama?", tipeJawaban: "uraian", opsi: [] },
        ],
      },
      {
        judul: "Analisis Struktur",
        tipe: "isian_singkat",
        instruksi: "Lengkapi isian berikut sesuai struktur teks deskripsi.",
        tabel: null,
        alatBahan: null,
        pertanyaan: [
          { nomor: 1, teks: "Sebutkan dua ciri kebahasaan teks deskripsi!", tipeJawaban: "isian_singkat", opsi: null },
        ],
      },
    ],
    refleksi: {
      instruksi: null,
      pernyataan: [
        "Saya memahami struktur utama teks deskripsi dengan baik.",
        "Saya dapat menemukan kata konkret dalam paragraf deskripsi.",
      ],
      skala: ["Ya", "Belum"],
    },
    rubrik: {
      instruksi: null,
      aspek: [
        {
          aspek: "Ketepatan Isi",
          sangatBaik: "Semua jawaban tepat dan lengkap.",
          baik: "Sebagian besar jawaban tepat.",
          cukup: "Beberapa jawaban masih kurang tepat.",
          perluBimbingan: "Jawaban belum sesuai pertanyaan.",
        },
        {
          aspek: "Kerapian Bahasa",
          sangatBaik: "Bahasa baku, runtut, dan mudah dipahami.",
          baik: "Bahasa cukup runtut dan dapat dipahami.",
          cukup: "Terdapat beberapa kesalahan ejaan.",
          perluBimbingan: "Kalimat belum runtut dan perlu bimbingan.",
        },
      ],
    },
    lembarPengesahan: null,
  };
}

test("lkpdContentSchema menerima field opsional null dan array kosong [] dari LLM non-Gemini", () => {
  const parsed = lkpdContentSchema.safeParse(baseValidLkpd());
  assert.equal(parsed.success, true, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  assert.equal(parsed.data.aktivitas[0].alatBahan, undefined);
  assert.equal(parsed.data.aktivitas[1].tabel, undefined);
  assert.equal(parsed.data.lembarPengesahan, undefined);
});

test("lkpdContentSchema tetap menolak praktikum tanpa alatBahan atau langkahKerja", () => {
  const data = baseValidLkpd();
  data.aktivitas[0].tipe = "praktikum";
  const parsed = lkpdContentSchema.safeParse(data);
  assert.equal(parsed.success, false);
  const paths = parsed.error.issues.map((i) => i.path.join("."));
  assert.ok(paths.includes("aktivitas.0.alatBahan"));
  assert.ok(paths.includes("aktivitas.0.langkahKerja"));
});
