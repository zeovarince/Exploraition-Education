# TEMPLATE ACUAN RESMI LKPD (LEMBAR KERJA PESERTA DIDIK)

> Sumber Acuan: `LKPD.docx` (root repo)
> Format Standar: dokumen siswa A4, 8 bagian (A–H), tanpa lembar pengesahan kepala sekolah
> Dokumen ini adalah cetak biru (blueprint) yang dipakai oleh `src/constants/template-lkpd.ts`, `/api/lkpd/generate`, `LkpdPreview`, dan `lkpd-docx-generator`.

Dokumen ini mendefinisikan format LKPD yang **wajib** diikuti oleh output AI, preview, dan ekspor Word. Berbeda dari Modul Ajar, LKPD adalah **dokumen yang dipegang siswa**, bukan dokumen administrasi guru. Karena itu isinya tidak memuat CP lengkap, model pembelajaran, atau lembar pengesahan kepala sekolah.

---

## 1. Prinsip Dokumen

1. **Satu LKPD = satu pertemuan / satu topik.** Jangan menggabungkan dua materi berbeda.
2. **Berbahasa siswa.** Gunakan kata ganti "kamu" dan kalimat perintah langsung. Hindari bahasa administratif ("peserta didik diharapkan mampu menunjukkan...").
3. **Bisa dikerjakan mandiri.** Setiap aktivitas harus punya instruksi, stimulus, dan ruang jawaban yang cukup — tanpa perlu penjelasan lisan tambahan.
4. **Tidak ada kunci jawaban** di dokumen siswa.
5. **Selaras dengan Modul Ajar** (bila diturunkan dari modul): TP, materi, dan gaya aktivitas harus konsisten dengan modul sumber.
6. **Tidak menduplikasi Modul Ajar.** LKPD tidak memuat Capaian Pembelajaran lengkap, sintaks model, atau pengayaan/remedial.
7. **Ruang jawaban proporsional.** Jumlah baris harus sesuai perkiraan panjang jawaban, bukan seragam.

---

## 2. Header Dokumen

```text
LEMBAR KERJA PESERTA DIDIK (LKPD)
Mata Pelajaran: {mataPelajaran} • Kelas {kelas} • Kurikulum Merdeka
```

Aturan:

- Judul memakai huruf kapital semua, bold, ukuran 14–16pt, rata tengah.
- Baris kedua memakai 10–11pt, rata tengah, pemisah `•`.
- Untuk PAUD/TK, tulis `Kelas {kelas} {jenjang}` (contoh: `Kelas B TK`). Untuk SD/SMP/SMA/SMK cukup `Kelas {kelas}`.
- Header hanya muncul di halaman pertama. Tidak ada kop sekolah, logo, atau banner Kurikulum Merdeka di LKPD siswa (berbeda dari Modul Ajar).

---

## 3. Blok Identitas Peserta Didik

Tabel 2 kolom × 2 baris, diletakkan tepat di bawah header:

| Kolom Kiri | Kolom Kanan |
|---|---|
| Nama Lengkap : .................................................. | Kelas / Fase : .................................................. |
| No. Presensi : .................................................. | Hari, Tanggal : .................................................. |

Aturan:

- Border tipis 0.5pt warna abu-abu (`#CCCCCC`), atau tanpa border dengan garis bawah titik.
- Tinggi baris minimal 0.9 cm agar siswa cukup menulis.
- Titik minimal 50 karakter per field.
- Blok ini **statis** — tidak berasal dari data AI, tidak perlu field di `StructuredLkpdData`.
- Untuk PAUD/TK, ganti `No. Presensi` menjadi `Kelompok :`.

---

## 4. Struktur Wajib Bagian A–H

| Kode | Bagian | Wajib | Jumlah Item | Field Data |
|:---:|---|:---:|---|---|
| **A** | Tujuan Pembelajaran | Ya | 2–4 butir | `tujuanPembelajaran[]` |
| **B** | Petunjuk Belajar | Ya | 4–6 langkah | `petunjukBelajar[]` |
| **C** | Pojok Literasi: {judul topik} | Ya | 2–4 paragraf + 1–3 contoh | `pojokLiterasi` |
| **D** | Aktivitas 1 | Ya | 1 aktivitas | `aktivitas[0]` |
| **E** | Aktivitas 2 | Ya | 1 aktivitas | `aktivitas[1]` |
| **F** | Aktivitas 3 | Ya | 1 aktivitas | `aktivitas[2]` |
| **G** | Refleksi Pembelajaran | Ya | 3–5 pernyataan | `refleksi` |
| **H** | Rubrik & Catatan Penilaian Guru | Ya | 3–5 aspek | `rubrik` |
| — | Tanda tangan guru | Ya | 1 blok | `lembarPengesahan.guru` |

Jumlah aktivitas boleh 2–4 (default 3). Bila 4, kode menjadi D, E, F, G dan bagian Refleksi bergeser menjadi H, Rubrik menjadi I. **Kode huruf dihitung otomatis**, jangan di-hardcode di UI.

---

## 5. Ketentuan Tiap Bagian

### A. Tujuan Pembelajaran

- Setiap butir diawali `Peserta didik mampu ...` (bukan "siswa dapat").
- Satu butir = satu kemampuan terukur. Jangan gabungkan 3 kemampuan dalam satu kalimat.
- Maksimal 2 baris per butir.
- Gunakan kata kerja operasional yang bisa diamati: *mengidentifikasi, membedakan, menyusun, menyimpulkan, membandingkan, menjelaskan*.
- Hindari kata kerja tak terukur: *memahami, mengetahui, mengerti* (kecuali diikuti objek spesifik).
- Harus selaras dengan CP fase. Untuk LKPD turunan modul, ambil dari `tujuanPembelajaran.tujuan` modul sumber.

Contoh:

```text
1. Peserta didik mampu menyimpulkan informasi penting dari teks narasi pendek dengan tepat.
2. Peserta didik mampu mengidentifikasi unsur S-P-O-K dalam sebuah kalimat.
3. Peserta didik mampu membedakan kalimat transitif dan kalimat intransitif.
```

### B. Petunjuk Belajar

- 4–6 langkah, bernomor, kalimat perintah, diakhiri titik.
- Urutan baku:
  1. Doa sebelum mengerjakan.
  2. Tulis identitas pada kolom yang tersedia.
  3. Baca Pojok Literasi dengan cermat.
  4. Kerjakan aktivitas secara berurutan.
  5. Periksa kembali jawaban.
  6. Kumpulkan kepada guru.
- Jangan menyebut nomor halaman atau nama file.
- Untuk mode kelompok, tambahkan langkah pembagian peran.

### C. Pojok Literasi

Bacaan pendek sebagai bekal konsep sebelum aktivitas.

| Elemen | Aturan |
|---|---|
| `judul` | Nama topik, sama dengan materi. Contoh: `Kalimat Transitif dan Intransitif`. |
| `hook` | Default `📖 TAHUKAH KAMU?`. Boleh variasi satu kalimat pemicu rasa ingin tahu. |
| `paragraf` | 2–4 paragraf. Masing-masing maksimal 4 kalimat. Wajib memuat **semua konsep** yang dipakai di aktivitas D–F. |
| `contoh` | 1–3 contoh. Render dengan awalan `📌 Contoh:`. Sertakan anotasi unsur bila relevan, mis. `Banyu (S) memetik (P) buah mangga (O) di kebun (K).` |
| `istilahKunci` | Opsional. Tabel `Istilah` / `Definisi`, 3–6 baris. |

Larangan:

- Tidak boleh ada pertanyaan di dalam Pojok Literasi.
- Tidak boleh menyalin lebih dari 100 kata dari sumber berhak cipta. Parafrase.
- Tidak boleh memuat rumus yang belum dijelaskan.

### D–F. Aktivitas

Setiap aktivitas punya struktur umum:

```text
{Judul}: Aktivitas {N}: {Nama Aktivitas}
{instruksi: 1–3 kalimat}
[stimulus: bacaan / kasus / data — opsional]
[pertanyaan ATAU tabel ATAU langkah kerja]
```

Tipe aktivitas yang didukung beserta aturan render:

| Tipe | Stimulus | Isi | Ruang Jawaban |
|---|---|---|---|
| `membaca_menjawab` | Teks narasi/informasi 3–5 paragraf, berjudul | 3–5 pertanyaan uraian | 2–3 baris titik per soal |
| `tabel_analisis` | 1 kalimat perintah | Tabel 3–4 kolom, 1 baris contoh terisi, 4–6 baris soal kosong | Sel kosong berisi titiktitik |
| `menulis_kreatif` | Daftar kata kunci/predikat | 3–4 item: "Kalimat saya" + pilihan jenis | 1 baris panjang + kotak centang |
| `praktikum` | Alat & bahan + langkah kerja | Tabel pengamatan + 2–4 pertanyaan analisis | Tabel + 2 baris |
| `studi_kasus` | Kasus 2–4 paragraf | 3–5 pertanyaan analisis (HOTS) | 2–4 baris |
| `diskusi` | Pertanyaan pemandu | Format laporan kelompok (kolom: pendapat, alasan, kesimpulan) | Tabel |
| `pilihan_ganda` | — | 5–10 soal, 4 opsi (A–D) | Lingkaran pilihan |
| `isian_singkat` | — | 5–10 soal | 1 garis pendek |

Ketentuan tambahan:

- Minimal **satu** aktivitas bertipe observasi/pemahaman (`membaca_menjawab` atau `studi_kasus`).
- Minimal **satu** aktivitas bertipe penerapan (`tabel_analisis`, `menulis_kreatif`, atau `praktikum`).
- Urutan aktivitas harus meningkat: memahami → menganalisis → mencipta.
- Setiap pertanyaan harus bisa dijawab hanya dengan stimulus + Pojok Literasi.
- Untuk mode kelompok, instruksi menyebut pembagian peran (mis. ketua, pencatat, penyaji).

### G. Refleksi Pembelajaran

- Instruksi default: `Berikan tanda centang (✔) pada kolom yang paling menggambarkan perasaan dan pemahamanmu setelah mengikuti pembelajaran hari ini!`
- 3–5 pernyataan, diawali `Saya dapat ...` atau `Saya merasa ...`.
- Skala default: `[" Paham / Mampu", " Masih Bingung"]`. Bila `levelKesulitan = tinggi`, boleh 3 kolom dengan tambahan ` Cukup`.
- Satu pernyataan harus mengacu ke setiap tujuan pembelajaran utama.
- Render sebagai tabel: `No. | Pernyataan Pemahaman | {skala...}` dengan kotak `[    ]` di kolom skala.

### H. Rubrik & Catatan Penilaian Guru

- Instruksi default: `Bagian ini diisi oleh guru untuk mengevaluasi hasil kerja peserta didik.`
- 3–5 aspek. Setiap aspek harus merujuk ke satu aktivitas (contoh: `Pemahaman Isi Teks Narasi (Aktivitas 1)`).
- 4 level dengan skor tetap:

| Level | Skor |
|---|:---:|
| Sangat Baik | 4 |
| Baik | 3 |
| Cukup | 2 |
| Perlu Bimbingan | 1 |

- Deskriptor harus **perilaku teramati**, bukan penilaian global ("benar/salah"). Contoh: `Menganalisis unsur S-P-O-K pada 4 soal dengan tepat tanpa kesalahan.`
- `skorMaks = jumlah aspek × 4`.
- `rumusNilai = (Perolehan / {skorMaks}) × 100`.
- Setelah tabel: baris `NILAI AKHIR` dengan ruang kosong, lalu kotak `CATATAN GURU :` (3–4 baris titik).
- Tanda tangan: `Mengetahui, Guru Kelas {kelas} / {mataPelajaran}` + nama + `NIP. ...`.
- **Tidak ada** kolom tanda tangan kepala sekolah.

---

## 6. Aturan Ruang Jawaban

| Jenis | Render |
|---|---|
| Uraian 2 baris | 2 baris titik, panjang ±120 karakter |
| Uraian 3 baris | 3 baris titik |
| Uraian 4 baris | 4 baris titik |
| Tabel | Border 0.5pt, tinggi baris minimal 0.8 cm |
| Centang | `[    ]` atau kotak 0.5 × 0.5 cm |
| Isian singkat | 1 garis titik ±60 karakter |
| Menulis kreatif | 1 baris titik ±150 karakter |

Jangan memakai placeholder `....................` dengan jumlah titik acak. Panjang titik harus konsisten dalam satu dokumen. Di DOCX, lebih baik memakai paragraf dengan `border.bottom` daripada karakter titik.

---

## 7. Tipografi & Cetak

| Aspek | Nilai |
|---|---|
| Ukuran kertas | A4 (21 × 29.7 cm) |
| Margin | atas 2.5 cm, kanan 2 cm, bawah 2 cm, kiri 2.5 cm |
| Font | Times New Roman |
| Ukuran body | 11pt (PAUD/TK & SD kelas 1–3: 12pt) |
| Judul bagian | 12pt bold |
| Spasi baris | 1.15 |
| Spasi setelah paragraf | 4pt |
| Nomor halaman | Opsional, footer kanan: `Halaman X dari Y` |

Aturan pemenggalan halaman:

- Judul aktivitas tidak boleh terpisah dari instruksinya.
- Tabel rubrik tidak boleh terpotong di tengah baris.
- Blok tanda tangan harus utuh dalam satu halaman.
- Setiap aktivitas baru sebaiknya dimulai di halaman baru bila sisa ruang < 6 cm.

---

## 8. Penyesuaian per Jenjang

| Jenjang | Penyesuaian |
|---|---|
| PAUD/TK (Fase Fondasi) | Instruksi maksimal 1 kalimat. Ruang jawaban berupa kotak gambar/mewarnai. Tanpa tabel rubrik angka — gunakan capaian `BB/MB/BSH/BSB`. |
| SD kelas 1–3 (Fase A) | Font 12pt, kalimat maksimal 8 kata, 1–2 aktivitas, gambar/ikon dominan. |
| SD kelas 4–6 (Fase B/C) | Format default dokumen ini. |
| SMP (Fase D) | Aktivitas analisis boleh 4–6 soal, tambahkan 1 soal HOTS. |
| SMA/SMK (Fase E/F) | Tambahkan studi kasus kontekstual, soal evaluasi argumentatif. |

> Catatan: untuk PAUD, `rubrik` tetap diisi tetapi deskriptornya memakai istilah capaian perkembangan, bukan skor 1–4.

---

## 9. Mapping ke `StructuredLkpdData`

| Bagian Dokumen | Field |
|---|---|
| Header | `identitas.mataPelajaran`, `identitas.kelas`, `identitas.jenjang` |
| Blok identitas siswa | *(statis, tidak ada field)* |
| A. Tujuan Pembelajaran | `tujuanPembelajaran[]` |
| B. Petunjuk Belajar | `petunjukBelajar[]` |
| C. Pojok Literasi | `pojokLiterasi.{judul, hook, paragraf, contoh, istilahKunci}` |
| D–F. Aktivitas | `aktivitas[]` (lihat tipe di `AGENT_LKPD.md`) |
| G. Refleksi | `refleksi.{instruksi, pernyataan, skala}` |
| H. Rubrik | `rubrik.{instruksi, aspek, skorMaks, rumusNilai}` |
| Tanda tangan | `lembarPengesahan.{kotaTanggal, guru}` |
| — | `jenis`, `modePengerjaan`, `sumberModulId`, `createdAt` |

Setiap bagian wajib terisi. Validasi menolak output bila ada array kosong pada A, B, C.paragraf, aktivitas, refleksi.pernyataan, atau rubrik.aspek.

---

## 10. Larangan

1. Mengarang kutipan Capaian Pembelajaran resmi.
2. Menyalin soal dari buku berhak cipta lebih dari 100 kata.
3. Menampilkan kunci jawaban pada dokumen siswa.
4. Menyisipkan sintaks model pembelajaran (PBL/PjBL) secara eksplisit — itu milik Modul Ajar.
5. Memakai istilah teknis tanpa penjelasan di Pojok Literasi.
6. Membuat aktivitas yang tidak bisa dikerjakan dengan alat/bahan yang tersedia di sekolah umum.
7. Menghasilkan bagian kosong dengan placeholder `Lorem ipsum`, `TODO`, atau `[isi di sini]`.

---

## 11. Checklist Validasi Dokumen

Sebelum LKPD dianggap layak ekspor:

- [ ] Header memuat mapel, kelas, dan "Kurikulum Merdeka".
- [ ] Blok identitas siswa lengkap 4 field.
- [ ] Bagian A berisi 2–4 TP, diawali "Peserta didik mampu".
- [ ] Bagian B berisi 4–6 langkah berurutan dan menyebut identitas + doa.
- [ ] Bagian C memuat semua konsep yang dipakai di aktivitas.
- [ ] Ada 2–4 aktivitas dengan urutan memahami → menganalisis → mencipta.
- [ ] Setiap pertanyaan punya ruang jawaban yang memadai.
- [ ] Bagian G berisi 3–5 pernyataan dan tabel skala.
- [ ] Bagian H berisi 3–5 aspek dan 4 level konsisten.
- [ ] `skorMaks` = jumlah aspek × 4.
- [ ] Tidak ada kunci jawaban.
- [ ] Tanda tangan guru ada, tanpa kepala sekolah.
- [ ] Tidak ada placeholder atau bagian kosong.
- [ ] Dokumen muat A4 tanpa teks terpotong.
