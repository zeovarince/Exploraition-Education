import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const {
  aiValueToText,
  normalizeModulAjarData,
  findModulContentIssues,
  resolveModelPembelajaranName,
} = await importTs("src/lib/ai/modul-normalize.ts");

const DISCLAIMER =
  "Konten ini dihasilkan oleh AI dan mungkin mengandung ketidakakuratan. Guru bertanggung jawab meninjau dan menyesuaikan sebelum digunakan di kelas.";

function rawModul(overrides = {}) {
  return {
    informasiUmum: { mataPelajaran: "IPA", kelas: "7", fase: "D" },
    tujuanPembelajaran: {
      faseCP: "D",
      elemenCP: ["Pemahaman IPA"],
      tujuan: ["Peserta didik mampu menjelaskan fungsi organ pencernaan."],
      pertanyaanPemantik: ["Bagaimana makanan dicerna?"],
      lingkunganBelajar: "Kelas",
    },
    profilPelajarPancasila: ["Bernalar Kritis"],
    materiAlatBahan: { materiUtama: "Pencernaan", sumberBelajar: [], fasilitas: [] },
    modelPembelajaran: { namaModel: "PjBL", kodeModel: "PJBL", fokus: "", metode: [] },
    kegiatanPembelajaran: {
      pendahuluan: [],
      inti: [{ tahapSintaks: "Orientasi masalah", aktivitasGuru: "Menyajikan kasus.", aktivitasSiswa: "Mengamati." }],
      penutup: [],
    },
    asesmen: { targetPenilaian: "", jenisAsesmen: [], kriteriaKetercapaian: "", caraPenilaian: "", rubrik: [] },
    refleksi: { refleksiGuru: [], refleksiSiswa: [] },
    daftarPustaka: [],
    pengayaanRemedial: { pengayaan: "", remedial: "" },
    ...overrides,
  };
}

test("aiValueToText: objek {dimensi, kaitan} menjadi satu kalimat teks", () => {
  assert.equal(
    aiValueToText({ dimensi: "Gotong Royong", kaitan: "Bekerja dalam kelompok." }),
    "Gotong Royong: Bekerja dalam kelompok."
  );
  assert.equal(aiValueToText("  Mandiri  "), "Mandiri");
  assert.equal(aiValueToText(7), "7");
  assert.equal(aiValueToText(null), "");
});

test("normalize: profilPelajarPancasila berisi objek (penyebab React error #31) dijadikan string[]", () => {
  const data = normalizeModulAjarData(
    rawModul({
      profilPelajarPancasila: [
        { dimensi: "Beriman dan Bertakwa", kaitan: "Menjaga kesehatan tubuh." },
        "Gotong Royong",
      ],
    })
  );
  assert.deepEqual(data.profilPelajarPancasila, [
    "Beriman dan Bertakwa: Menjaga kesehatan tubuh.",
    "Gotong Royong",
  ]);
  for (const item of data.profilPelajarPancasila) assert.equal(typeof item, "string");
});

test("normalize: tujuan berbentuk objek 3 aspek dijadikan daftar string", () => {
  const data = normalizeModulAjarData(
    rawModul({
      tujuanPembelajaran: {
        faseCP: "D",
        elemenCP: [{ elemen: "Pemahaman IPA" }],
        tujuan: { pengetahuan: "Menjelaskan organ.", keterampilan: "Membuat diagram.", sikap: "Peduli kesehatan." },
        pertanyaanPemantik: [],
        lingkunganBelajar: "",
      },
    })
  );
  assert.deepEqual(data.tujuanPembelajaran.tujuan, [
    "Pengetahuan: Menjelaskan organ.",
    "Keterampilan: Membuat diagram.",
    "Sikap: Peduli kesehatan.",
  ]);
  assert.deepEqual(data.tujuanPembelajaran.elemenCP, ["Pemahaman IPA"]);
});

test("normalize: kalimat disclaimer AI yang bocor ke isi modul dibuang", () => {
  const data = normalizeModulAjarData(
    rawModul({
      tujuanPembelajaran: {
        faseCP: "D",
        elemenCP: [],
        tujuan: ["Menjelaskan gaya."],
        pertanyaanPemantik: ["Apa itu gaya?", DISCLAIMER],
        lingkunganBelajar: `Laboratorium IPA. ${DISCLAIMER}`,
      },
    })
  );
  assert.deepEqual(data.tujuanPembelajaran.pertanyaanPemantik, ["Apa itu gaya?"]);
  assert.equal(data.tujuanPembelajaran.lingkunganBelajar, "Laboratorium IPA.");
});

test("findModulContentIssues: tujuan kosong ditolak agar repair/provider cadangan dipakai", () => {
  const ok = normalizeModulAjarData(rawModul());
  assert.deepEqual(findModulContentIssues(ok), []);

  const empty = normalizeModulAjarData(
    rawModul({
      tujuanPembelajaran: { faseCP: "D", elemenCP: [], tujuan: [], pertanyaanPemantik: [], lingkunganBelajar: "" },
    })
  );
  const issues = findModulContentIssues(empty);
  assert.ok(issues.some((issue) => /tujuanPembelajaran\.tujuan/.test(issue)), issues.join("; "));
});

test("resolveModelPembelajaranName: payload UI berkunci `name` tetap dihormati (bukan selalu PBL)", () => {
  assert.equal(
    resolveModelPembelajaranName({ id: "pjbl", abbr: "PjBL", name: "Project-Based Learning" }),
    "Project-Based Learning"
  );
  assert.equal(resolveModelPembelajaranName({ id: "dl" }), "Discovery Learning");
  assert.equal(resolveModelPembelajaranName({ id: "pbl", nama: "Problem-Based Learning" }), "Problem-Based Learning");
  assert.equal(resolveModelPembelajaranName(undefined), "Problem-Based Learning");
});
