import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const { resolveModuleDbFields } = await importTs(
  "src/lib/modul/module-db-fields.ts"
);

const BASE_STRUCTURED = {
  informasiUmum: {
    mataPelajaran: "IPA",
    kelas: "7",
    fase: "D",
  },
  materiAlatBahan: {
    materiUtama: "Ringkasan Panjang Materi Utama dari AI yang Tidak Boleh Jadi Judul Bab",
  },
  tujuanPembelajaran: {
    tujuan: ["Peserta didik mampu menjelaskan fungsi organ pencernaan secara rinci."],
  },
};

test("R-11: judul_bab dan topik dipetakan dari payload identitas, bukan materiUtama/tujuan", () => {
  const result = resolveModuleDbFields({
    identitas: {
      bab: "Bab 2: Sistem Pencernaan",
      topik: "Enzim dan Organ Pencernaan",
    },
    title: "Modul Ajar IPA Kelas 7",
    structuredData: BASE_STRUCTURED,
  });

  assert.equal(result.judul_bab, "Bab 2: Sistem Pencernaan");
  assert.equal(result.topik, "Enzim dan Organ Pencernaan");
});

test("R-11: jika payload identitas tidak dikirim, membaca informasiUmum.bab dan informasiUmum.topik", () => {
  const result = resolveModuleDbFields({
    title: "Modul Ajar IPA Kelas 7",
    structuredData: {
      ...BASE_STRUCTURED,
      informasiUmum: {
        ...BASE_STRUCTURED.informasiUmum,
        bab: "Ekosistem",
        topik: "Rantai Makanan",
      },
    },
  });

  assert.equal(result.judul_bab, "Ekosistem");
  assert.equal(result.topik, "Rantai Makanan");
});

test("R-11: tanpa identitas.bab/topik maupun informasiUmum.bab/topik, TIDAK jatuh ke materiUtama atau tujuan[0]", () => {
  const result = resolveModuleDbFields({
    title: "Modul Ajar IPA Kelas 7",
    structuredData: BASE_STRUCTURED,
  });

  assert.equal(result.judul_bab, "Modul Ajar IPA Kelas 7");
  assert.notEqual(result.judul_bab, BASE_STRUCTURED.materiAlatBahan.materiUtama);
  assert.equal(result.topik, null);
});

test("R-11: tanpa title dan tanpa bab, fallback aman ke Bab <kelas> dan topik null", () => {
  const result = resolveModuleDbFields({
    structuredData: BASE_STRUCTURED,
  });

  assert.equal(result.judul_bab, "Bab 7");
  assert.equal(result.topik, null);
});

test("R-11: spasi berlebih di-trim dan identitas memprioritaskan nilai eksplisit atas informasiUmum", () => {
  const result = resolveModuleDbFields({
    identitas: {
      bab: "  Bab 3: Suhu dan Kalor  ",
      topik: "  Perpindahan Kalor  ",
    },
    structuredData: {
      ...BASE_STRUCTURED,
      informasiUmum: {
        ...BASE_STRUCTURED.informasiUmum,
        bab: "Bab Lama",
        topik: "Topik Lama",
      },
    },
  });

  assert.equal(result.judul_bab, "Bab 3: Suhu dan Kalor");
  assert.equal(result.topik, "Perpindahan Kalor");
});
