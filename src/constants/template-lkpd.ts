import type { LkpdRAGContext } from "@/lib/rag/types";
import type { StructuredModulAjarData } from "@/types/modul";
import type {
  LkpdAktivitasTipe,
  LkpdGenerateInput,
  LkpdJenis,
} from "@/types/lkpd";

/* =========================================================
 * 1. Metadata untuk UI & validasi
 * ========================================================= */

export interface LkpdJenisDef {
  id: LkpdJenis;
  label: string;
  deskripsi: string;
  icon: string;
}

export const LKPD_JENIS: LkpdJenisDef[] = [
  {
    id: "latihan",
    label: "Latihan",
    deskripsi:
      "Penguatan konsep melalui bacaan, soal uraian, dan analisis sederhana.",
    icon: "✏️",
  },
  {
    id: "praktikum",
    label: "Praktikum",
    deskripsi:
      "Penyelidikan dengan alat, bahan, langkah kerja, dan tabel pengamatan.",
    icon: "🔬",
  },
  {
    id: "proyek",
    label: "Proyek",
    deskripsi:
      "Pengerjaan artefak/produk bertahap dengan perencanaan dan presentasi.",
    icon: "🛠️",
  },
  {
    id: "studi_kasus",
    label: "Studi Kasus",
    deskripsi:
      "Analisis kasus kontekstual dengan pertanyaan kritis dan solusi.",
    icon: "🧩",
  },
  {
    id: "asesmen_formatif",
    label: "Asesmen Formatif",
    deskripsi:
      "Pengukuran pemahaman melalui pilihan ganda, isian, dan uraian singkat.",
    icon: "📝",
  },
];

export interface LkpdAktivitasTipeDef {
  id: LkpdAktivitasTipe;
  label: string;
  butuhStimulus: boolean;
  butuhTabel: boolean;
}

export const LKPD_AKTIVITAS_TIPE: LkpdAktivitasTipeDef[] = [
  {
    id: "membaca_menjawab",
    label: "Membaca & Menjawab",
    butuhStimulus: true,
    butuhTabel: false,
  },
  {
    id: "tabel_analisis",
    label: "Tabel Analisis",
    butuhStimulus: false,
    butuhTabel: true,
  },
  {
    id: "menulis_kreatif",
    label: "Menulis Kreatif",
    butuhStimulus: false,
    butuhTabel: false,
  },
  {
    id: "praktikum",
    label: "Praktikum",
    butuhStimulus: false,
    butuhTabel: true,
  },
  {
    id: "studi_kasus",
    label: "Studi Kasus",
    butuhStimulus: true,
    butuhTabel: false,
  },
  {
    id: "diskusi",
    label: "Diskusi Kelompok",
    butuhStimulus: false,
    butuhTabel: true,
  },
  {
    id: "pilihan_ganda",
    label: "Pilihan Ganda",
    butuhStimulus: false,
    butuhTabel: false,
  },
  {
    id: "isian_singkat",
    label: "Isian Singkat",
    butuhStimulus: false,
    butuhTabel: false,
  },
];

/**
 * Mengubah indeks bagian menjadi huruf: 0 -> A, 1 -> B, dst.
 * Dipakai untuk menghitung kode aktivitas secara dinamis (D, E, F, ...).
 */
export function sectionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/* =========================================================
 * 2. Aturan inti (dipakai prompt & validasi)
 * ========================================================= */

export const LKPD_RULES = `STRUKTUR WAJIB (8 bagian, kode huruf dihitung otomatis):
A. Tujuan Pembelajaran — 2-4 butir, diawali "Peserta didik mampu", satu kemampuan terukur per butir, maksimal 2 baris.
B. Petunjuk Belajar — 4-6 langkah bernomor, kalimat perintah, diakhiri titik. Urutan: doa, tulis identitas, baca Pojok Literasi, kerjakan aktivitas, periksa, kumpulkan.
C. Pojok Literasi — judul topik, hook "📖 TAHUKAH KAMU?", 2-4 paragraf (masing-masing maksimal 4 kalimat), 1-3 contoh dengan awalan "📌 Contoh:", dan 3-6 istilah kunci. Wajib memuat SEMUA konsep yang dipakai di aktivitas.
D-F (atau D-G bila 4 aktivitas). Aktivitas — 2-4 aktivitas dengan urutan meningkat: memahami -> menganalisis -> mencipta. Setiap aktivitas punya instruksi, stimulus/tabel, dan ruang jawaban.
G. Refleksi Pembelajaran — 3-5 pernyataan diawali "Saya dapat" atau "Saya merasa", dengan tabel skala centang.
H. Rubrik & Catatan Penilaian Guru — 3-5 aspek, setiap aspek merujuk satu aktivitas, 4 level (Sangat Baik=4, Baik=3, Cukup=2, Perlu Bimbingan=1), deskriptor perilaku teramati, rumus nilai (Perolehan / skorMaks) x 100.

LARANGAN KERAS:
1. Jangan menampilkan kunci jawaban.
2. Jangan mengarang kutipan Capaian Pembelajaran resmi.
3. Jangan memakai placeholder: "Lorem ipsum", "TODO", "[isi di sini]", atau "...".
4. Jangan menyisipkan sintaks model pembelajaran (PBL/PjBL) secara eksplisit.
5. Jangan memakai Markdown, code fence, atau LaTeX di dalam nilai string.
6. Jangan membuat aktivitas yang tidak bisa dikerjakan dengan alat sekolah umum.
7. Jangan menyalin teks berhak cipta lebih dari 100 kata.

BAHASA:
- Gunakan kata ganti "kamu" dan kalimat perintah langsung.
- Sesuaikan panjang kalimat dengan jenjang.
- Istilah teknis wajib dijelaskan di Pojok Literasi.
- Gunakan Bahasa Indonesia, kecuali mata pelajaran bahasa asing.`;

/* =========================================================
 * 3. Skema JSON ringkas untuk prompt
 * ========================================================= */

export const LKPD_JSON_SHAPE = `{
  "tujuanPembelajaran": ["Peserta didik mampu ..."],
  "petunjukBelajar": ["Bacalah doa ...", "Tuliskan identitasmu ...", "..."],
  "pojokLiterasi": {
    "judul": "Judul topik",
    "hook": "📖 TAHUKAH KAMU?",
    "paragraf": ["Paragraf 1 ...", "Paragraf 2 ..."],
    "contoh": [{ "teks": "Contoh ...", "keterangan": "Penjelasan singkat" }],
    "istilahKunci": [{ "istilah": "Istilah", "definisi": "Definisi" }]
  },
  "aktivitas": [
    {
      "id": "aktivitas-1",
      "judul": "Aktivitas 1: Judul Aktivitas",
      "tipe": "membaca_menjawab | tabel_analisis | menulis_kreatif | praktikum | studi_kasus | diskusi | pilihan_ganda | isian_singkat",
      "instruksi": "Instruksi 1-3 kalimat.",
      "stimulus": { "judul": "Judul bacaan", "paragraf": ["..."] },
      "pertanyaan": [
        { "nomor": 1, "teks": "Pertanyaan ...", "tipeJawaban": "uraian", "barisJawaban": 2 }
      ],
      "tabel": { "kolom": ["No.", "Pernyataan", "Jawaban"], "baris": [["1.", "Contoh", ""]], "barisKosongTambahan": 4 },
      "kataKunci": [{ "kata": "membaca", "jenisDiharapkan": "transitif" }],
      "alatBahan": ["Alat ..."],
      "langkahKerja": ["Langkah 1 ..."]
    }
  ],
  "refleksi": {
    "instruksi": "Berikan tanda centang (✔) ...",
    "pernyataan": ["Saya dapat ...", "Saya dapat ...", "Saya dapat ..."],
    "skala": ["😊 Paham / Mampu", "🤔 Masih Bingung"]
  },
  "rubrik": {
    "instruksi": "Bagian ini diisi oleh guru ...",
    "aspek": [
      {
        "aspek": "Nama Aspek (Aktivitas 1)",
        "sangatBaik": "Deskriptor level 4.",
        "baik": "Deskriptor level 3.",
        "cukup": "Deskriptor level 2.",
        "perluBimbingan": "Deskriptor level 1."
      }
    ]
  },
  "lembarPengesahan": {
    "kotaTanggal": "Kota, Tanggal",
    "guru": { "nama": "Nama Guru", "nip": "-", "jabatan": "Guru Kelas X / Mapel" }
  }
}`;

/* =========================================================
 * 4. Panduan per jenjang
 * ========================================================= */

export function buildJenjangGuidance(input: LkpdGenerateInput): string {
  const jenjang = (input.identitas.jenjang || "").toLowerCase();
  const fase = (input.identitas.fase || "").toLowerCase();
  const kelas = parseInt(input.identitas.kelas, 10);

  if (jenjang.includes("paud") || jenjang.includes("tk") || fase.includes("fondasi")) {
    return `PANDUAN JENJANG (PAUD/TK, Fase Fondasi):
- Instruksi maksimal 1 kalimat pendek.
- Bahasa sangat sederhana, boleh menyebut "aku" atau "kamu".
- Ruang jawaban berupa kotak gambar/mewarnai, bukan garis titik panjang.
- 1-2 aktivitas saja.
- Rubrik memakai istilah capaian perkembangan (BB, MB, BSH, BSB), bukan angka 1-4.
- Hindari soal membaca/menulis panjang.`;
  }

  if (!Number.isNaN(kelas) && kelas >= 1 && kelas <= 3) {
    return `PANDUAN JENJANG (SD kelas awal, Fase A):
- Font besar, kalimat maksimal 8 kata.
- 2 aktivitas, soal 3-4 per aktivitas.
- Banyak contoh konkret dan gambar/ikon.
- Hindari istilah abstrak tanpa contoh.`;
  }

  if (!Number.isNaN(kelas) && kelas >= 4 && kelas <= 6) {
    return `PANDUAN JENJANG (SD kelas atas, Fase B/C):
- Kalimat pendek, maksimal 12 kata.
- 3 aktivitas dengan soal 3-5 per aktivitas.
- Gunakan konteks sehari-hari yang dekat dengan siswa.`;
  }

  if (jenjang.includes("smp") || fase === "d") {
    return `PANDUAN JENJANG (SMP, Fase D):
- 3 aktivitas dengan soal 4-6 per aktivitas.
- Sertakan minimal 1 soal analisis/HOTS.
- Gunakan konteks remaja dan isu sehari-hari.`;
  }

  return `PANDUAN JENJANG (SMA/SMK, Fase E/F):
- 3-4 aktivitas dengan soal 4-6 per aktivitas.
- Sertakan studi kasus kontekstual dan soal argumentatif.
- Dorong penalaran kritis, bukan hafalan.`;
}

/* =========================================================
 * 5. Blok konteks modul sumber (mode dari_modul)
 * ========================================================= */

export function buildSumberModulBlock(data: StructuredModulAjarData): string {
  const info = data.informasiUmum ?? ({} as StructuredModulAjarData["informasiUmum"]);
  const tujuan = data.tujuanPembelajaran?.tujuan ?? [];
  const materi = data.materiAlatBahan?.materiUtama ?? "";
  const model = data.modelPembelajaran;
  const rubrik = data.asesmen?.rubrik ?? [];

  const daftarTujuan = tujuan
    .filter((item) => typeof item === "string" && item.trim().length > 0)
    .slice(0, 6)
    .map((item, index) => `${index + 1}. ${item}`)
    .join("\n");

  const daftarRubrik = rubrik
    .slice(0, 5)
    .map(
      (aspek) =>
        `- ${aspek.aspek} (skor maks ${aspek.skorMaks}): ${aspek.kriteria}`
    )
    .join("\n");

  return `KONTEKS MODUL SUMBER (WAJIB DISELARASKAN):
- Mata pelajaran: ${info.mataPelajaran || "-"}
- Jenjang / Kelas: ${info.jenjangSekolah || "-"} / ${info.kelas || "-"}
- Fase: ${info.fase || "-"}
- Materi utama: ${materi || "-"}
- Model pembelajaran: ${model?.namaModel || "-"} (${model?.kodeModel || "-"})

TUJUAN PEMBELAJARAN MODUL SUMBER:
${daftarTujuan || "-"}

RUBRIK ASESMEN MODUL SUMBER (inspirasi, sesuaikan dengan aktivitas LKPD):
${daftarRubrik || "-"}

ATURAN DERIVASI:
1. Gunakan tujuan pembelajaran di atas sebagai dasar (maksimal 4 butir).
2. Selaraskan materi dan istilah dengan modul sumber.
3. Sesuaikan gaya aktivitas dengan model pembelajaran:
   - PBL -> studi kasus + tabel analisis
   - PjBL -> proyek/praktikum + diskusi
   - Discovery/Inquiry -> tabel analisis + praktikum
   - Cooperative/CIRC -> diskusi + membaca menjawab
4. JANGAN menyalin langkah kegiatan guru apa adanya. Ubah menjadi tugas siswa.
5. JANGAN memakai teks Capaian Pembelajaran sebagai isi Pojok Literasi.
6. Bila data modul sumber tidak lengkap, gunakan data form. Jangan mengarang.`;
}

/* =========================================================
 * 6. Prompt builder
 * ========================================================= */

export function buildTemplateLkpdAIPrompt(
  input: LkpdGenerateInput,
  rag?: LkpdRAGContext
): string {
  const isFondasi =
    input.identitas.fase.toLowerCase().includes("fondasi") ||
    input.identitas.jenjang.toLowerCase().includes("paud") ||
    input.identitas.jenjang.toLowerCase().includes("tk");

  const jenisLabel =
    LKPD_JENIS.find((jenis) => jenis.id === input.jenis)?.label || input.jenis;

  const bagianKonteks: string[] = [];

  if (rag?.guardrailPrompt?.trim()) {
    bagianKonteks.push(
      `KONTEKS GUARDRAIL KURIKULUM:\n${rag.guardrailPrompt.trim()}`
    );
  }

  if (rag?.formatPrompt?.trim()) {
    bagianKonteks.push(
      `KONTEKS FORMAT LKPD (ringkasan acuan):\n${rag.formatPrompt.trim()}`
    );
  }

  if (input.sumberModul?.structuredData) {
    bagianKonteks.push(buildSumberModulBlock(input.sumberModul.structuredData));
  }

  return `Kamu adalah guru berpengalaman di Indonesia yang menyusun LKPD (Lembar Kerja Peserta Didik) untuk siswa.

IDENTITAS:
- Nama penyusun: ${input.identitas.namaGuru}
- Institusi: ${input.identitas.instansi}
- Mata pelajaran: ${input.identitas.mataPelajaran}
- Jenjang / Kelas: ${input.identitas.jenjang} / Kelas ${input.identitas.kelas}
- Fase: ${isFondasi ? "Fase Fondasi" : `Fase ${input.identitas.fase}`}
- Materi: ${input.identitas.materi}${input.identitas.subMateri ? ` (Sub-materi: ${input.identitas.subMateri})` : ""}
- Alokasi waktu: ${input.identitas.alokasiWaktu || "2 x 35 menit"}
- Jenis LKPD: ${jenisLabel}
- Mode pengerjaan: ${input.modePengerjaan}
- Level kesulitan: ${input.pengaturan.levelKesulitan}

PENGATURAN:
- Jumlah aktivitas: ${input.pengaturan.jumlahAktivitas}
- Jumlah soal per aktivitas: ${input.pengaturan.jumlahSoalPerAktivitas}
- Pojok Literasi: wajib ada${input.pengaturan.sertakanPojokLiterasi ? "" : " (ringkas: 2 paragraf)"}
- Sertakan istilah kunci: ${input.pengaturan.sertakanIstilahKunci ? "ya" : "tidak"}

${buildJenjangGuidance(input)}

${bagianKonteks.length > 0 ? bagianKonteks.join("\n\n") : ""}

ATURAN PENYUSUNAN:
${LKPD_RULES}

CONTOH POLA AKTIVITAS:
- "Membaca & Menjawab": teks narasi 3-5 paragraf + 3-5 pertanyaan uraian.
- "Tabel Analisis": tabel dengan 1 baris contoh terisi + 4-6 baris soal kosong.
- "Menulis Kreatif": 3-4 kata kunci, siswa menyusun kalimat sendiri.
- "Praktikum": alat & bahan, langkah kerja, tabel pengamatan, pertanyaan analisis.
- "Studi Kasus": kasus 2-4 paragraf + pertanyaan analisis.
- "Diskusi": pertanyaan pemandu + format laporan kelompok.

OUTPUT:
Kembalikan HANYA satu objek JSON valid. Tanpa markdown, tanpa code fence, tanpa kalimat pembuka.

NILAI ENUM YANG VALID:
- tipe aktivitas: membaca_menjawab, tabel_analisis, menulis_kreatif, praktikum, studi_kasus, diskusi, pilihan_ganda, isian_singkat
- tipeJawaban: uraian, centang, pilihan_ganda, isian_singkat

Skema JSON:
${LKPD_JSON_SHAPE}

Pastikan setiap bagian terisi. Jangan mengembalikan array kosong.`;
}

export function buildLkpdSystemInstruction(input: LkpdGenerateInput): string {
  return `Kamu adalah AI penyusun LKPD Kurikulum Merdeka untuk platform Modulin.
TUGAS: menghasilkan SATU objek JSON valid yang mengikuti skema StructuredLkpdData.

ATURAN OUTPUT:
- Tanpa markdown, tanpa code fence, tanpa teks di luar JSON.
- Semua nilai string di dalam JSON wajib berupa teks biasa tanpa sintaks Markdown (**, *, #, backtick, bullet mentah) maupun LaTeX.
- Semua string memakai Bahasa Indonesia (kecuali mapel bahasa asing).
- Tidak ada kunci jawaban.
- Tidak ada placeholder.
- Jumlah aktivitas tepat ${input.pengaturan.jumlahAktivitas}.
- Jumlah soal per aktivitas ${input.pengaturan.jumlahSoalPerAktivitas}.

SKEMA JSON:
${LKPD_JSON_SHAPE}`;
}

/**
 * Prompt perbaikan setelah output gagal validasi.
 */
export function buildLkpdRepairPrompt(
  rawJson: string,
  issues: string[]
): string {
  return `JSON yang kamu hasilkan sebelumnya tidak lolos validasi.

DAFTAR MASALAH:
${issues.map((issue) => `- ${issue}`).join("\n")}

JSON SEBELUMNYA:
${rawJson}

Perbaiki HANYA field yang bermasalah. Pertahankan isi lain.
Kembalikan JSON utuh yang valid, tanpa markdown dan tanpa penjelasan.`;
}
