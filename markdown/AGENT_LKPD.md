# AGENT_LKPD.md — Kontrak AI Generator LKPD

> Dokumen ini mengunci **kontrak input/output** antara form guru, API route, dan Gemini.
> Implementasi acuan: `src/types/lkpd.ts`, `src/constants/template-lkpd.ts`, `src/app/api/lkpd/generate/route.ts`.
> Format visual: `markdown/LKPD.md`.

## 1. Prinsip

1. **Input-driven, bukan prompt-driven.** Guru hanya mengisi form. Tidak ada textarea "tulis prompt". Prompt disusun **di server** dari field form.
2. **Output selalu JSON valid.** Tidak ada Markdown, tidak ada code fence, tidak ada teks pembuka/penutup.
3. **Struktur tetap.** Bagian A–H wajib ada. AI tidak boleh menambah bagian baru atau menghapus bagian.
4. **Deterministik semaksimal mungkin.** Struktur bagian berasal dari konstanta (`template-lkpd.ts`), bukan dari retrieval RAG. RAG hanya menyuplai guardrail dan konteks kurikulum.
5. **Gagal dengan jelas.** Bila output tidak valid setelah 1 kali perbaikan, kembalikan error terstruktur — jangan mengembalikan JSON separuh.

---

## 2. Mode Input

| Mode | Sumber data | Kapan dipakai |
|---|---|---|
| `manual` | Form identitas + pengaturan | Guru membuat LKPD dari nol |
| `dari_modul` | Form + `structuredData` Modul Ajar yang dipilih | Guru menurunkan LKPD dari modul yang sudah dibuat |

Kedua mode memakai **endpoint yang sama** (`POST /api/lkpd/generate`). Perbedaan hanya pada ada/tidaknya `sumberModul`.

---

## 3. Kontrak Input

```ts
export type LkpdJenis =
  | "latihan"
  | "praktikum"
  | "proyek"
  | "studi_kasus"
  | "asesmen_formatif";

export type LkpdModePengerjaan = "individu" | "kelompok";
export type LkpdLevelKesulitan = "dasar" | "sedang" | "tinggi";

export interface LkpdGenerateInput {
  mode: "manual" | "dari_modul";
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;

  identitas: {
    namaGuru: string;
    instansi: string;
    mataPelajaran: string;
    jenjang: string;          // PAUD | TK | SD | SMP | SMA | SMK
    kelas: string;            // "4", "7", "10"
    fase: string;             // Fondasi | A | B | C | D | E | F
    materi: string;           // topik utama
    subMateri?: string;
    alokasiWaktu?: string;    // default "2 x 35 menit"
    tahunAjaran: string;      // "2026/2027"
  };

  pengaturan: {
    jumlahAktivitas: number;          // 2–4, default 3
    jumlahSoalPerAktivitas: number;   // 3–6, default 4
    levelKesulitan: LkpdLevelKesulitan;
    sertakanPojokLiterasi: boolean;   // default true
    sertakanIstilahKunci: boolean;    // default true
  };

  sumberModul?: {
    id?: string;
    structuredData: StructuredModulAjarData;
  };
}
```

Aturan validasi input (server menolak dengan 400):

- `identitas.materi` minimal 3 karakter.
- `fase` harus salah satu dari daftar resmi; bila kosong, server menurunkan dari `kelas` (lihat `src/constants/models.ts` atau helper fase).
- `jumlahAktivitas` di-clamp ke `2..4`; `jumlahSoalPerAktivitas` di-clamp ke `3..6`.
- `mode = "dari_modul"` wajib menyertakan `sumberModul.structuredData` dengan `informasiUmum` dan `tujuanPembelajaran`.
- `jenis` dan `modePengerjaan` wajib.

---

## 4. Kontrak Output

```ts
export type LkpdAktivitasTipe =
  | "membaca_menjawab"
  | "tabel_analisis"
  | "menulis_kreatif"
  | "praktikum"
  | "studi_kasus"
  | "diskusi"
  | "pilihan_ganda"
  | "isian_singkat";

export interface LkpdIdentitas {
  namaPenyusun: string;
  namaInstitusi: string;
  mataPelajaran: string;
  jenjang: string;
  fase: string;
  kelas: string;
  materi: string;
  subMateri?: string;
  alokasiWaktu: string;
  tahunPenyusunan: string;
  semester?: string;
}

export interface LkpdStimulus {
  judul?: string;
  paragraf: string[];
}

export interface LkpdPertanyaan {
  nomor: number;
  teks: string;
  tipeJawaban: "uraian" | "centang" | "pilihan_ganda" | "isian_singkat";
  opsi?: string[];
  barisJawaban?: number;   // 1–5
}

export interface LkpdTabel {
  kolom: string[];
  baris: string[][];            // sel kosong = "" ; baris contoh terisi
  barisKosongTambahan?: number; // ruang jawaban tambahan
}

export interface LkpdAktivitas {
  id: string;                   // "aktivitas-1", dst.
  judul: string;                // "Aktivitas 1: Mari Membaca dan Memahami"
  tipe: LkpdAktivitasTipe;
  instruksi: string;
  stimulus?: LkpdStimulus;
  pertanyaan?: LkpdPertanyaan[];
  tabel?: LkpdTabel;
  kataKunci?: Array<{ kata: string; jenisDiharapkan?: string }>;
  alatBahan?: string[];
  langkahKerja?: string[];
}

export interface LkpdRubrikAspek {
  aspek: string;
  sangatBaik: string;
  baik: string;
  cukup: string;
  perluBimbingan: string;
}

export interface StructuredLkpdData {
  id?: string;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identitas: LkpdIdentitas;
  tujuanPembelajaran: string[];
  petunjukBelajar: string[];
  pojokLiterasi: {
    judul: string;
    hook?: string;
    paragraf: string[];
    contoh: Array<{ teks: string; keterangan?: string }>;
    istilahKunci?: Array<{ istilah: string; definisi: string }>;
  };
  aktivitas: LkpdAktivitas[];
  refleksi: {
    instruksi: string;
    pernyataan: string[];
    skala: string[];
  };
  rubrik: {
    instruksi: string;
    aspek: LkpdRubrikAspek[];
    skorMaks: number;
    rumusNilai: string;
  };
  lembarPengesahan: {
    kotaTanggal?: string;
    guru: {
      nama: string;
      nip: string;
      jabatan?: string;
    };
  };
  sumberModulId?: string;
  createdAt?: string;
}
```

### 4.1 Aturan isi per field

| Field | Aturan |
|---|---|
| `tujuanPembelajaran` | 2–4 butir, diawali "Peserta didik mampu", satu kemampuan per butir |
| `petunjukBelajar` | 4–6 langkah, kalimat perintah, diakhiri titik |
| `pojokLiterasi.paragraf` | 2–4 paragraf, masing-masing ≤ 4 kalimat |
| `pojokLiterasi.contoh` | 1–3 contoh, memakai anotasi bila relevan |
| `aktivitas` | 2–4 item, urut memahami → menganalisis → mencipta |
| `aktivitas[].pertanyaan` | 3–6 soal (atau sesuai `jumlahSoalPerAktivitas`) |
| `refleksi.pernyataan` | 3–5 butir, diawali "Saya dapat" / "Saya merasa" |
| `rubrik.aspek` | 3–5 aspek, tiap aspek merujuk satu aktivitas |
| `rubrik.skorMaks` | `aspek.length × 4` (dihitung server, bukan AI) |
| `rubrik.rumusNilai` | `(Perolehan / {skorMaks}) × 100` |
| `lembarPengesahan.guru.nama` | = `identitas.namaPenyusun` |
| `lembarPengesahan.guru.nip` | `"-"` bila tidak diisi guru |

Field `skorMaks` dan `rumusNilai` **selalu dihitung ulang di server** setelah parsing, agar tidak bergantung pada kepatuhan AI.

---

## 5. Blueprint Prompt Server

Prompt disusun oleh `buildTemplateLkpdAIPrompt(input, ragContext)` di `src/constants/template-lkpd.ts`. Urutan bagian:

```text
1. PERAN
   "Kamu adalah guru berpengalaman yang menyusun LKPD untuk siswa Indonesia."

2. IDENTITAS & KONTEKS
   mapel, jenjang, kelas, fase, materi, alokasi waktu, jenis LKPD, mode pengerjaan

3. PENGATURAN
   jumlah aktivitas, jumlah soal, level kesulitan, pojok literasi on/off

4. STRUKTUR WAJIB A–H
   salinan aturan dari markdown/LKPD.md (ringkas, bukan seluruh dokumen)

5. ATURAN BAHASA
   bahasa siswa, panjang kalimat per jenjang

6. GUARDRAIL
   daftar larangan (lihat bagian 8)

7. KONTEKS KURIKULUM (RAG)
   guardrail + referensi CP; bila kosong, gunakan fallback

8. SKEMA OUTPUT
   JSON schema ringkas + "OUTPUT HANYA JSON"

9. CONTOH (few-shot)
   satu contoh mini dengan 1 aktivitas
```

Aturan teknis:

- `temperature: 0.7`, `maxOutputTokens: 8192`.
- Daftar model fallback (sama dengan Modul Ajar): `["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"]`.
- Jangan menyisipkan seluruh `markdown/LKPD.md` ke prompt — ambil aturan inti saja (hemat token, lebih patuh).
- Jangan menyisipkan seluruh `structuredData` modul sumber. Ringkas menjadi: identitas, TP, materi, model, asesmen.rubrik.

---

## 6. Mode `dari_modul` — Aturan Derivasi

Saat `mode = "dari_modul"`, server membangun blok konteks dari `sumberModul.structuredData`:

| Data modul sumber | Dipakai untuk |
|---|---|
| `informasiUmum.namaPenyusun` | `identitas.namaPenyusun` (boleh ditimpa form) |
| `informasiUmum.namaInstitusi` | `identitas.namaInstitusi` |
| `informasiUmum.mataPelajaran` | `identitas.mataPelajaran` |
| `informasiUmum.jenjang`, `fase`, `kelas` | `identitas.*` |
| `informasiUmum.alokasiWaktu` | `identitas.alokasiWaktu` |
| `informasiUmum.tahunPenyusunan` | `identitas.tahunPenyusunan` |
| `materiAlatBahan.materiUtama` | `identitas.materi` |
| `tujuanPembelajaran.tujuan[]` | dasar `tujuanPembelajaran[]` (maks 4) |
| `modelPembelajaran.kodeModel` | gaya aktivitas |
| `asesmen.rubrik[]` | inspirasi `rubrik.aspek[]` |
| `kegiatanPembelajaran.inti[]` | inspirasi langkah praktikum/diskusi |

Pemetaan gaya aktivitas berdasarkan model:

| Model | Aktivitas utama yang disarankan |
|---|---|
| PBL | `studi_kasus` + `tabel_analisis` |
| PjBL | `proyek` (via `praktikum`/`menulis_kreatif`) + `diskusi` |
| Discovery Learning | `tabel_analisis` + `studi_kasus` |
| Inquiry Learning | `praktikum` + `tabel_analisis` |
| Cooperative Learning | `diskusi` + `tabel_analisis` |
| CIRC | `membaca_menjawab` + `menulis_kreatif` |

Larangan keras:

- Jangan menyalin `kegiatanPembelajaran.inti` apa adanya. Ubah aksi guru menjadi tugas siswa.
- Jangan memakai CP untuk mengisi Pojok Literasi (CP bukan materi bacaan).
- Jangan mengubah kelas/fase dari modul sumber tanpa peringatan di UI.
- Bila field modul sumber kosong, gunakan input form. Jangan mengarang.

---

## 7. Guardrail

### Hard rules (pelanggaran = output ditolak)

1. Output harus JSON valid yang cocok dengan `StructuredLkpdData`.
2. Semua bagian A–H terisi; tidak ada array wajib yang kosong.
3. Tidak ada kunci jawaban.
4. Tidak ada placeholder (`Lorem ipsum`, `TODO`, `[isi di sini]`, `...`).
5. Tidak ada Markdown atau code fence di dalam string.
6. Tidak mengarang kutipan CP resmi.
7. `skorMaks` konsisten dengan jumlah aspek × 4.

### Soft rules (kualitas, diperiksa manual)

8. Bahasa sesuai jenjang.
9. Panjang kalimat wajar.
10. Contoh kontekstual Indonesia.
11. Tidak menyalin sumber berhak cipta > 100 kata.
12. Tidak memuat konten sensitif (SARA, politik praktis, kekerasan eksplisit).

---

## 8. Penggunaan RAG

RAG **tidak** menentukan struktur. Struktur berasal dari konstanta. RAG hanya menyuplai:

| Kategori | Isi | Pemakaian |
|---|---|---|
| `rules` | guardrail kurikulum | dicek sebelum generate |
| `lkpd` | `markdown/LKPD.md` + `markdown/AGENT_LKPD.md` | aturan format & validasi |
| `agent` | sintaks model pembelajaran | hanya untuk mode `dari_modul` |

Ketentuan:

- Panggil `getLkpdRAGContext(input)` dari `src/lib/rag/retriever.ts`.
- Setiap retrieval dibungkus `try/catch`; kegagalan RAG **tidak boleh** menggagalkan generate. Gunakan fallback string konstan.
- Jangan memakai query struktur Modul Ajar (`"3 komponen informasi umum komponen inti lampiran"`) — itu akan bocor ke output LKPD.
- `topK` maksimal 2 per kategori untuk menjaga prompt tetap ringkas.

---

## 9. Validasi & Pemulihan

Pipeline di route:

```text
1. Parse JSON longgar
   - buang code fence ```json ... ```
   - ambil substring dari '{' pertama sampai '}' terakhir

2. Validasi skema (Zod)
   - tipe, enum, panjang minimum
   - jumlah item (TP 2–4, petunjuk 4–6, aktivitas 2–4, refleksi 3–5, rubrik 3–5)

3. Normalisasi
   - hitung ulang skorMaks & rumusNilai
   - isi id aktivitas bila kosong ("aktivitas-1")
   - isi nama guru/NIP dari input
   - clamp barisJawaban ke 1..5

4. Perbaikan sekali (repair pass)
   - kirim JSON + daftar error ke model yang sama
   - instruksi: "Perbaiki HANYA field yang error, kembalikan JSON utuh"
   - validasi ulang

5. Bila masih gagal
   - coba model berikutnya (fallback list), maksimal 2 model
   - bila tetap gagal: HTTP 502
     { success: false, error: "LKPD gagal disusun. Coba lagi atau sederhanakan materi.", detail: [...] }
```

Hal yang **tidak** boleh dilakukan:

- Mengembalikan `success: true` dengan data separuh.
- Mengisi bagian yang gagal dengan teks generik.
- Menyimpan ke database sebelum validasi lolos.

---

## 10. Contoh Output (Ringkas)

```json
{
  "jenis": "latihan",
  "modePengerjaan": "individu",
  "identitas": {
    "namaPenyusun": "Ibu Sari, S.Pd.",
    "namaInstitusi": "SD Negeri 1 Bandung",
    "mataPelajaran": "Bahasa Indonesia",
    "jenjang": "SD",
    "fase": "B",
    "kelas": "4",
    "materi": "Kalimat Transitif dan Intransitif",
    "alokasiWaktu": "2 x 35 menit",
    "tahunPenyusunan": "2026"
  },
  "tujuanPembelajaran": [
    "Peserta didik mampu menyimpulkan informasi penting dari teks narasi pendek dengan tepat.",
    "Peserta didik mampu mengidentifikasi unsur S-P-O-K dalam sebuah kalimat.",
    "Peserta didik mampu membedakan kalimat transitif dan kalimat intransitif."
  ],
  "petunjukBelajar": [
    "Bacalah doa terlebih dahulu sebelum mengerjakan LKPD.",
    "Tuliskan identitasmu pada kolom yang tersedia.",
    "Bacalah Pojok Literasi dengan cermat.",
    "Kerjakan Aktivitas 1, 2, dan 3 secara berurutan.",
    "Periksa kembali jawabanmu sebelum dikumpulkan.",
    "Kumpulkan LKPD kepada gurumu."
  ],
  "pojokLiterasi": {
    "judul": "Kalimat Transitif dan Intransitif",
    "hook": "📖 TAHUKAH KAMU?",
    "paragraf": [
      "Sebuah kalimat lengkap umumnya memiliki unsur S-P-O-K, yaitu Subjek, Predikat, Objek, dan Keterangan.",
      "Berdasarkan keberadaan objeknya, kalimat dibedakan menjadi dua jenis, yaitu kalimat transitif dan kalimat intransitif.",
      "Kalimat transitif memerlukan objek agar maknanya lengkap. Kata kerjanya biasanya berimbuhan me-, mem-, men-, meng-, atau meny-.",
      "Kalimat intransitif tidak memerlukan objek. Kalimat ini sudah jelas meskipun hanya terdiri atas subjek dan predikat."
    ],
    "contoh": [
      { "teks": "Banyu (S) memetik (P) buah mangga (O) di kebun (K).", "keterangan": "Kalimat transitif" },
      { "teks": "Banyu (S) tertawa (P) dengan sangat keras (K).", "keterangan": "Kalimat intransitif" }
    ],
    "istilahKunci": [
      { "istilah": "Transitif", "definisi": "Kalimat yang memerlukan objek." },
      { "istilah": "Intransitif", "definisi": "Kalimat yang tidak memerlukan objek." }
    ]
  },
  "aktivitas": [
    {
      "id": "aktivitas-1",
      "judul": "Aktivitas 1: Mari Membaca dan Memahami",
      "tipe": "membaca_menjawab",
      "instruksi": "Bacalah cerita berikut dengan saksama, kemudian jawablah pertanyaannya!",
      "stimulus": {
        "judul": "Panen Seru di Kebun Kakek",
        "paragraf": [
          "Hari Minggu pagi, udara di desa Kakek sangat sejuk. Banyu dan Kirana berkunjung ke rumah Kakek.",
          "Di kebun, Banyu memetik buah jeruk yang sudah matang. Kakek membawa keranjang rotan besar.",
          "Setelah puas memetik buah, mereka duduk di bawah pohon rindang dan menikmati suasana kebun."
        ]
      },
      "pertanyaan": [
        { "nomor": 1, "teks": "Ke mana Banyu dan Kirana pergi pada hari Minggu?", "tipeJawaban": "uraian", "barisJawaban": 2 },
        { "nomor": 2, "teks": "Apa yang dipetik Banyu di kebun Kakek?", "tipeJawaban": "uraian", "barisJawaban": 2 },
        { "nomor": 3, "teks": "Mengapa mereka merasa gembira?", "tipeJawaban": "uraian", "barisJawaban": 3 }
      ]
    }
  ],
  "refleksi": {
    "instruksi": "Berikan tanda centang (✔) pada kolom yang paling menggambarkan pemahamanmu!",
    "pernyataan": [
      "Saya dapat memahami isi cerita narasi yang dibaca.",
      "Saya dapat membedakan kalimat transitif dan intransitif."
    ],
    "skala": ["😊 Paham / Mampu", "🤔 Masih Bingung"]
  },
  "rubrik": {
    "instruksi": "Bagian ini diisi oleh guru untuk mengevaluasi hasil kerja peserta didik.",
    "aspek": [
      {
        "aspek": "Pemahaman Isi Teks Narasi (Aktivitas 1)",
        "sangatBaik": "Menjawab 3 pertanyaan dengan tepat dan kalimat lengkap.",
        "baik": "Menjawab 2–3 pertanyaan dengan tepat namun kalimat kurang lengkap.",
        "cukup": "Menjawab 1–2 pertanyaan dengan tepat.",
        "perluBimbingan": "Belum mampu menjawab pertanyaan dengan tepat."
      }
    ],
    "skorMaks": 4,
    "rumusNilai": "(Perolehan / 4) × 100"
  },
  "lembarPengesahan": {
    "kotaTanggal": "Bandung, 7 November 2026",
    "guru": {
      "nama": "Ibu Sari, S.Pd.",
      "nip": "-",
      "jabatan": "Guru Kelas 4 / Bahasa Indonesia"
    }
  }
}
```

Catatan: contoh di atas hanya memuat 1 aktivitas agar ringkas. Output produksi wajib 2–4 aktivitas.

---

## 11. Rubrik Kualitas Output (untuk review manual)

| Dimensi | Skor 1 (buruk) | Skor 4 (baik) |
|---|---|---|
| Kesesuaian format | Bagian hilang / tidak berurutan | Semua A–H lengkap dan berurutan |
| Keselarasan TP ↔ aktivitas | Aktivitas tidak mengukur TP | Setiap TP terukur minimal satu aktivitas |
| Kualitas stimulus | Teks generik / tidak relevan | Kontekstual, sesuai jenjang, memuat konsep |
| Ruang jawaban | Seragam / tidak cukup | Proporsional dengan perkiraan jawaban |
| Rubrik | Deskriptor global ("benar") | Perilaku teramati dan terukur |
| Bahasa | Kalimat panjang, administratif | Kalimat pendek, komunikatif, sesuai jenjang |

Target: rata-rata ≥ 3.2 dari 4 sebelum dokumen dianggap siap pakai.

---

## 12. Checklist Pengujian

- [ ] Generate manual dengan jenjang SD kelas 4 menghasilkan 3 aktivitas.
- [ ] Generate manual dengan jenjang PAUD menghasilkan instruksi 1 kalimat dan rubrik capaian perkembangan.
- [ ] Generate `dari_modul` menyalin TP modul sumber (maks 4).
- [ ] Generate `dari_modul` memakai gaya aktivitas sesuai model (PBL → studi kasus).
- [ ] Input `jumlahAktivitas = 1` di-clamp menjadi 2.
- [ ] Respons tanpa RAG tetap valid (RAG dimatikan sementara).
- [ ] Respons dengan JSON rusak memicu repair pass, bukan 500.
- [ ] `skorMaks` selalu = aspek × 4.
- [ ] Tidak ada kunci jawaban pada output.
- [ ] Tidak ada placeholder pada output.
