import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const { stripMarkdownSyntax } = await importTs("src/lib/ai/sanitize-plain-text.ts");
const { normalizeModulAjarData } = await importTs("src/lib/ai/modul-normalize.ts");
const { normalizeLkpd } = await importTs("src/lib/ai/lkpd-schema.ts");
const { validateBatchAiOutput } = await importTs("src/lib/assesmen/ai-schema.ts");

test("stripMarkdownSyntax membersihkan bold, italic, heading, code, tautan, bullet, dan LaTeX", () => {
  assert.equal(
    stripMarkdownSyntax("### **Pengetahuan:** Memahami *fotosintesis* melalui `klorofil`"),
    "Pengetahuan: Memahami fotosintesis melalui klorofil"
  );
  assert.equal(
    stripMarkdownSyntax("- **Langkah 1:** Buka [Buku IPA](https://kemdikbud.go.id) halaman 12", {
      stripLeadingListMarker: true,
    }),
    "Langkah 1: Buka Buku IPA halaman 12"
  );
  assert.equal(
    stripMarkdownSyntax("Hasil dari $3 \\times 4$ sama dengan \\(12\\)."),
    "Hasil dari 3 × 4 sama dengan 12."
  );
  assert.equal(
    stripMarkdownSyntax("```text\nParagraf biasa\n```"),
    "Paragraf biasa"
  );
});

test("stripMarkdownSyntax mempertahankan operasi matematika, kata berhubung, dan snake_case", () => {
  assert.equal(stripMarkdownSyntax("Hitung 2 * 3 + 4 * 5 = 26"), "Hitung 2 * 3 + 4 * 5 = 26");
  assert.equal(stripMarkdownSyntax("Model Problem-Based Learning (2 x 45 menit)"), "Model Problem-Based Learning (2 x 45 menit)");
  assert.equal(stripMarkdownSyntax("Tipe pilihan_ganda dan harga $100"), "Tipe pilihan_ganda dan harga $100");
});

test("normalizeModulAjarData membersihkan Markdown di seluruh field Modul Ajar", () => {
  const cleaned = normalizeModulAjarData({
    informasiUmum: {
      namaPenyusun: "**Budi Santoso**",
      namaInstitusi: "### SMPN 1 Surabaya",
      mataPelajaran: "*Matematika*",
      tahunPenyusunan: "2026",
      jenjangSekolah: "SMP",
      fase: "D",
      kelas: "7",
      alokasiWaktu: "2 x 45 menit",
    },
    tujuanPembelajaran: {
      faseCP: "**Capaian:** Memahami bilangan bulat.",
      elemenCP: ["- **Bilangan**"],
      tujuan: ["- **Pengetahuan:** Mengoperasikan bilangan `bulat`."],
      pertanyaanPemantik: ["*Mengapa* suhu pegunungan bisa negatif?"],
      lingkunganBelajar: "**Ruang kelas** interaktif",
    },
    profilPelajarPancasila: ["- **Bernalar Kritis:** Mengevaluasi strategi hitung."],
    materiAlatBahan: {
      materiUtama: "## Bilangan Bulat",
      sumberBelajar: ["- *Buku Matematika Kelas VII*"],
      fasilitas: ["- `Papan tulis`"],
    },
    modelPembelajaran: {
      namaModel: "**Problem-Based Learning**",
      kodeModel: "PBL",
      fokus: "*Pemecahan masalah* kontekstual",
      metode: ["- Diskusi", "* Tanya Jawab"],
    },
    kegiatanPembelajaran: {
      pendahuluan: ["- Guru memberi **salam**."],
      inti: [
        {
          tahapSintaks: "### Orientasi Masalah",
          aktivitasGuru: "Menyajikan **kasus** nyata.",
          aktivitasSiswa: "Mengamati *permasalahan* secara kritis.",
        },
      ],
      penutup: ["- Menyimpulkan **materi**."],
    },
    asesmen: {
      targetPenilaian: "**Individu** dan kelompok",
      jenisAsesmen: ["- *Formatif*"],
      kriteriaKetercapaian: "Minimal `75%` benar.",
      caraPenilaian: "**Rubrik** unjuk kerja",
      rubrik: [{ aspek: "**Ketepatan**", skorMaks: 50, kriteria: "Menghitung *tepat*." }],
    },
    refleksi: {
      refleksiGuru: ["- Bagian mana yang **sulit**?"],
      refleksiSiswa: ["- Apa hal *baru* hari ini?"],
    },
    daftarPustaka: ["- Kemendikbud. (2024). *Panduan Kurikulum Merdeka*."],
    pengayaanRemedial: {
      pengayaan: "Soal **HOTS** lanjutan.",
      remedial: "Latihan *terbimbing*.",
    },
    lembarPengesahan: {
      kotaTanggal: "**Surabaya**, 10 Desember 2026",
      kepalaSekolah: { nama: "**Drs. Ahmad**", nip: "19700101" },
      guruPengajar: { nama: "**Budi Santoso**", nip: "-" },
    },
  });

  assert.equal(cleaned.informasiUmum.namaPenyusun, "Budi Santoso");
  assert.equal(cleaned.informasiUmum.namaInstitusi, "SMPN 1 Surabaya");
  assert.equal(cleaned.informasiUmum.mataPelajaran, "Matematika");
  assert.deepEqual(cleaned.tujuanPembelajaran.elemenCP, ["Bilangan"]);
  assert.deepEqual(cleaned.tujuanPembelajaran.tujuan, ["Pengetahuan: Mengoperasikan bilangan bulat."]);
  assert.equal(cleaned.kegiatanPembelajaran.inti[0].tahapSintaks, "Orientasi Masalah");
  assert.equal(cleaned.kegiatanPembelajaran.inti[0].aktivitasGuru, "Menyajikan kasus nyata.");
  assert.equal(cleaned.asesmen.rubrik[0].aspek, "Ketepatan");
  assert.equal(cleaned.lembarPengesahan.kepalaSekolah.nama, "Drs. Ahmad");
});

test("normalizeLkpd membersihkan Markdown dari konten hasil generate LKPD", () => {
  const lkpd = normalizeLkpd(
    {
      tujuanPembelajaran: ["- Peserta didik mampu menjelaskan **ekosistem**."],
      petunjukBelajar: ["- Bacalah *petunjuk* dengan saksama."],
      pojokLiterasi: {
        judul: "### Mengenal Ekosistem",
        hook: "**TAHUKAH KAMU?**",
        paragraf: ["Ekosistem tersusun atas komponen **biotik** dan *abiotik*."],
        contoh: [{ teks: "- **Hutan** adalah ekosistem darat.", keterangan: "*Contoh alami*" }],
        istilahKunci: [{ istilah: "**Biotik**", definisi: "Komponen `makhluk hidup`." }],
      },
      aktivitas: [
        {
          judul: "## Amati Lingkungan",
          tipe: "membaca_menjawab",
          instruksi: "Jawablah **pertanyaan** berikut.",
          pertanyaan: [{ nomor: 1, teks: "- Apa arti **ekosistem**?", tipeJawaban: "uraian" }],
        },
      ],
      refleksi: {
        instruksi: "Beri tanda **centang**.",
        pernyataan: ["- Saya memahami *ekosistem*."],
        skala: ["**Ya**", "Belum"],
      },
      rubrik: {
        instruksi: "Nilai sesuai **rubrik**.",
        aspek: [
          {
            aspek: "**Ketepatan**",
            sangatBaik: "Sangat *lengkap*.",
            baik: "Baik.",
            cukup: "Cukup.",
            perluBimbingan: "Perlu bimbingan.",
          },
        ],
      },
    },
    {
      mode: "manual",
      jenis: "latihan",
      modePengerjaan: "individu",
      identitas: {
        namaGuru: "Siti Aminah",
        instansi: "SMPN 2",
        mataPelajaran: "IPA",
        jenjang: "SMP",
        kelas: "7",
        fase: "D",
        materi: "Ekosistem",
        tahunAjaran: "2026/2027",
      },
      pengaturan: {
        jumlahAktivitas: 1,
        jumlahSoalPerAktivitas: 1,
        levelKesulitan: "sedang",
        sertakanPojokLiterasi: true,
        sertakanIstilahKunci: true,
      },
    }
  );

  assert.deepEqual(lkpd.tujuanPembelajaran, ["Peserta didik mampu menjelaskan ekosistem."]);
  assert.equal(lkpd.pojokLiterasi.judul, "Mengenal Ekosistem");
  assert.equal(lkpd.pojokLiterasi.paragraf[0], "Ekosistem tersusun atas komponen biotik dan abiotik.");
  assert.equal(lkpd.aktivitas[0].judul, "Amati Lingkungan");
  assert.equal(lkpd.aktivitas[0].pertanyaan[0].teks, "Apa arti ekosistem?");
});

test("validateBatchAiOutput membersihkan Markdown dari butir soal Asesmen", () => {
  const slots = [
    { slotIndex: 0, number: 1, kind: "pg", chapter: "Ekosistem", indicator: "Mengidentifikasi produsen", points: 10 },
  ];
  const raw = JSON.stringify({
    items: [
      {
        slotIndex: 0,
        prompt: "### Perhatikan daftar berikut. Manakah yang berperan sebagai **produsen** dalam *ekosistem*?",
        options: [
          { label: "A", text: "**Tumbuhan hijau**", isCorrect: true },
          { label: "B", text: "*Kelinci*", isCorrect: false },
          { label: "C", text: "`Elang`", isCorrect: false },
          { label: "D", text: "- Jamur pengurai", isCorrect: false },
        ],
        pairs: [],
        answerKey: "",
        rubric: [],
        sourceRefs: [],
      },
    ],
  });

  const validated = validateBatchAiOutput(raw, slots);
  assert.equal(validated.ok, true, validated.ok ? "" : validated.issues.join("; "));
  assert.equal(
    validated.data[0].prompt,
    "Perhatikan daftar berikut. Manakah yang berperan sebagai produsen dalam ekosistem?"
  );
  assert.deepEqual(
    validated.data[0].options.map((o) => o.text),
    ["Tumbuhan hijau", "Kelinci", "Elang", "Jamur pengurai"]
  );
});
