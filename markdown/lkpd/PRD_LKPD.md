# PRD_LKPD.md — Generator LKPD Modulin

> Status: Draft v1.0 · Terakhir diperbarui: November 2026
> Dokumen terkait: `markdown/LKPD.md` (format), `markdown/AGENT_LKPD.md` (kontrak AI), `markdown/lkpd/PLAN_LKPD.md` (implementasi), `markdown/lkpd/SCHEMA_LKPD.md` (data), `markdown/lkpd/USERFLOW_LKPD.md` (UX).

---

## 1. Ringkasan Eksekutif

Modulin saat ini menghasilkan **Modul Ajar** lengkap. Namun modul ajar berhenti di level rencana — guru masih harus menyusun **LKPD (Lembar Kerja Peserta Didik)** secara terpisah, dan ini memakan 1–2 jam per pertemuan.

Fitur LKPD menambahkan jalur pembuatan kedua di Modulin dengan dua cara:

1. **Manual** — guru mengisi identitas dan konteks, AI menyusun LKPD.
2. **Turunan Modul Ajar** — guru memilih modul yang sudah dibuat, AI menurunkan LKPD yang selaras dengan TP, materi, dan model pembelajaran modul tersebut.

Sama seperti Modul Ajar, **tidak ada input prompt bebas**. Semua data berasal dari form terstruktur. Ini menjaga konsistensi output dan menghindari variabilitas kualitas.

Nilai pembeda utama: **LKPD yang selaras dengan modul**, bukan LKPD generik hasil salin-tempel.

---

## 2. Latar Belakang & Masalah

| Masalah | Dampak |
|---|---|
| Guru menyusun LKPD manual | 1–2 jam per pertemuan, sering dikerjakan malam hari |
| LKPD tidak selaras dengan modul ajar | TP di modul berbeda dengan aktivitas di LKPD |
| Guru menyalin LKPD dari internet | Tidak sesuai karakteristik siswa, konteks sekolah, dan fase |
| Format tidak konsisten | Sekolah meminta format baku (identitas siswa, refleksi, rubrik) |
| Rubrik penilaian sering tidak ada | Guru kesulitan menilai secara objektif |

Peluang: data Modul Ajar sudah tersimpan dan terstruktur (TP, materi, model, asesmen). Menurunkan LKPD dari data itu jauh lebih akurat daripada membuat dari nol.

---

## 3. Tujuan Produk

1. Guru dapat menghasilkan draf LKPD lengkap (bagian A–H) dalam < 3 menit.
2. LKPD hasil turunan modul memiliki **≥ 90% TP yang selaras** dengan modul sumber.
3. Guru dapat mengekspor LKPD ke Word dan mencetaknya ke A4 tanpa penyuntingan format.
4. Guru dapat menyimpan dan membuka kembali LKPD tanpa kehilangan data.

### Metrik keberhasilan

| Metrik | Target awal |
|---|---|
| Waktu generate (p95) | ≤ 30 detik |
| Tingkat keberhasilan generate | ≥ 95% request valid |
| LKPD diekspor setelah generate | ≥ 60% |
| LKPD turunan modul dipakai ulang | ≥ 30% pengguna aktif |
| Keluhan format cetak | < 5% |

---

## 4. Persona & Jobs-to-be-Done

**Persona utama — Guru kelas/mapel**
- Mengajar 3–6 kelas, menyusun perangkat tiap minggu.
- Familiar dengan Word dan WhatsApp, tidak familiar dengan prompt AI.
- Butuh dokumen yang bisa langsung dicetak, bukan teks mentah.

**JTBD:**
> "Saat saya sudah punya modul ajar untuk pertemuan besok, saya ingin langsung punya LKPD yang nyambung dengan modul itu, supaya saya tidak menulis ulang tujuan dan aktivitas dari nol."

**Persona sekunder — Guru senior / wakil kurikulum**
- Meninjau konsistensi perangkat ajar antar guru.
- Butuh format baku dan rubrik yang jelas.

---

## 5. Scope

### In scope

- Wizard 3 langkah (sumber & format → identitas & konteks → generate).
- Dua jalur: manual dan turunan dari Modul Ajar.
- 5 jenis LKPD, mode individu/kelompok.
- Pratinjau format resmi sesuai `LKPD.md`.
- Edit data terstruktur (inline form, bukan editor HTML bebas).
- Simpan ke `localStorage`, riwayat LKPD, buka/duplikat/hapus.
- Ekspor DOCX dan cetak/PDF.
- Entri navigasi "Buat LKPD" dan section "LKPD Saya" di dashboard.

### Out of scope (v1)

- Kolaborasi antar guru.
- Bank soal / repositori LKPD publik.
- Penilaian otomatis jawaban siswa.
- Mode siswa (siswa mengisi langsung di web).
- LKPD multi-pertemuan dalam satu dokumen.
- Import LKPD dari Word/PDF.
- Integrasi LMS (Google Classroom, Moodle).

---

## 6. Konsep Produk

### 6.1 Dua jalur, satu wizard

```text
Langkah 1  Pilih sumber       [ Dari nol ]  [ Dari Modul Ajar ]
           Pilih jenis LKPD   [ latihan | praktikum | proyek | studi kasus | asesmen formatif ]
           Pilih mode         [ individu | kelompok ]
Langkah 2  Isi identitas & konteks (sebagian terisi otomatis bila dari modul)
Langkah 3  Generate → Pratinjau → Simpan → Ekspor
```

### 6.2 Mengapa bukan prompt

- Output harus konsisten dan bisa divalidasi.
- Guru tidak perlu belajar "merangkai prompt".
- Field form memetakan langsung ke `StructuredLkpdData`, sehingga preview dan DOCX deterministik.
- Prompt tetap ada, tetapi **dibangun server-side** dari field form.

### 6.3 Jenis LKPD

| Jenis | Fokus | Contoh aktivitas |
|---|---|---|
| `latihan` | Penguatan konsep | Membaca & menjawab, analisis tabel, menulis |
| `praktikum` | Penyelidikan | Alat & bahan, langkah kerja, tabel pengamatan |
| `proyek` | Produk/artefak | Perencanaan, pengerjaan bertahap, presentasi |
| `studi_kasus` | Analisis kontekstual | Kasus, pertanyaan HOTS, solusi |
| `asesmen_formatif` | Pengukuran pemahaman | Pilihan ganda, isian, uraian singkat |

Mode pengerjaan: `individu` atau `kelompok`. Mode mempengaruhi instruksi, jumlah soal, dan format refleksi.

### 6.4 Penempatan di produk

- **Navbar** (login): `Dashboard · Buat Modul · Buat LKPD · Riwayat Modul`.
- **Dashboard**: section "LKPD Saya" tepat di bawah blok "Modul Ajar Saya" (setelah ZONA 2), dengan dua CTA: "Buat LKPD Manual" dan "Buat dari Modul Ajar".
- **Stats strip dashboard**: ganti sel "Kurikulum: Merdeka" menjadi "LKPD Aktif" agar tidak menjadi 5 kolom.

---

## 7. Functional Requirements

Prioritas: **M** = Must, **S** = Should, **C** = Could.

| ID | Requirement | Prioritas | Fase |
|---|---|:---:|:---:|
| FR-01 | Navbar menampilkan "Buat LKPD" (desktop & mobile) menuju `/lkpd/create` | M | 4 |
| FR-02 | Dashboard menampilkan section "LKPD Saya" + 2 CTA jalur pembuatan | M | 4 |
| FR-03 | Wizard 3 langkah dengan state persisten saat refresh | M | 2 |
| FR-04 | Langkah 1: pilih sumber (manual/turunan), jenis LKPD, mode pengerjaan | M | 2 |
| FR-05 | Langkah 1 (turunan): daftar modul yang bisa dipilih, dengan pencarian | M | 5 |
| FR-06 | Langkah 2: form identitas + pengaturan, terisi otomatis saat turunan | M | 2 |
| FR-07 | Validasi field sebelum generate; pesan error per field | M | 2 |
| FR-08 | Generate LKPD via `POST /api/lkpd/generate` dengan status progres | M | 1–2 |
| FR-09 | Pratinjau LKPD mengikuti format A–H, siap cetak A4 | M | 2 |
| FR-10 | Edit data terstruktur (identitas, TP, petunjuk, aktivitas, refleksi, rubrik) | M | 2 |
| FR-11 | Autosave ke `localStorage` (debounce 800 ms) | M | 2 |
| FR-12 | Riwayat LKPD: buka, duplikat, hapus | M | 4 |
| FR-13 | Ekspor DOCX sesuai `LKPD.md` | M | 3 |
| FR-14 | Cetak / simpan PDF via CSS print | M | 3 |
| FR-15 | Generate ulang satu aktivitas tanpa mengubah bagian lain | C | 5 |
| FR-16 | Simpan ke cloud (Supabase) bila sesi valid | S | 6 |
| FR-17 | Menampilkan asal modul ("Diturunkan dari: …") dan menyimpan `sumberModulId` | S | 5 |
| FR-18 | Menangani modul sumber yang sudah dihapus/diubah | S | 5 |
| FR-19 | Feature flag `ENABLE_LKPD` untuk mematikan fitur tanpa rollback kode | S | 2 |
| FR-20 | Aksesibilitas: navigasi keyboard, label form, kontras ≥ 4.5:1 | S | 2 |

### Acceptance criteria kunci

**FR-01 — Navbar**
- Given pengguna login, when halaman dimuat, then item "Buat LKPD" tampil di desktop dan di menu mobile.
- Active state menyala saat path dimulai dengan `/lkpd`.

**FR-06 — Autofill turunan**
- Given modul sumber dipilih, when masuk langkah 2, then mapel, jenjang, kelas, fase, materi, dan TP terisi dari modul.
- Field tetap dapat diedit; perubahan tidak mengubah modul sumber.

**FR-08 — Generate**
- Given input valid, when generate, then respons memuat `success: true` dan `structuredData` dengan 2–4 aktivitas.
- Given input tidak valid, when generate, then HTTP 400 dengan daftar field yang salah.
- Given AI gagal 2 kali, when generate, then HTTP 502 dengan pesan yang bisa ditindaklanjuti.

**FR-09 — Pratinjau**
- Given data LKPD, when dibuka, then semua bagian A–H tampil dan jumlah aktivitas mengikuti data.
- Given dialog cetak, when dicetak, then navbar/footer tidak ikut tercetak dan tabel tidak terpotong.

**FR-11 — Autosave**
- Given pengguna mengubah satu field, when 800 ms berlalu, then `modulin_lkpd_active_structured` diperbarui.
- Given refresh halaman, then perubahan terakhir masih ada.

**FR-17 — Provenance**
- Given LKPD dibuat dari modul, when disimpan, then `sumberModulId` tersimpan dan label asal tampil di editor.

---

## 8. Non-Functional Requirements

| Aspek | Ketentuan |
|---|---|
| Performa generate | p95 ≤ 30 detik untuk 3 aktivitas × 4 soal |
| Performa render | Pratinjau tampil < 300 ms setelah data tersedia |
| Ukuran payload | `StructuredLkpdData` ≤ 80 KB |
| Penyimpanan lokal | Riwayat maksimal 20 record; `html_content` tidak disimpan di riwayat |
| Cetak | A4, margin 2–2.5 cm, font Times New Roman 11pt |
| Kompatibilitas | Chrome/Edge/Firefox/Safari versi 2 tahun terakhir |
| Responsif | Layar ≥ 360 px; pratinjau bertab pada mobile |
| Aksesibilitas | WCAG 2.1 AA untuk form dan navigasi keyboard |
| Privasi | Data LKPD tidak dikirim ke pihak ketiga selain Gemini API |
| Keamanan | API key hanya di server; tidak ada kredensial di client |

---

## 9. Data & Persistensi

### Fase awal (localStorage-first)

Alasan: autentikasi cloud saat ini belum tersambung (API membaca Supabase Bearer token, sedangkan frontend tidak mengirim `Authorization`). LKPD harus bisa dipakai tanpa menunggu perbaikan auth.

Kunci penyimpanan:

```text
modulin_lkpd_active_id
modulin_lkpd_active_structured
modulin_lkpd_active_html
modulin_lkpd_active_title
modulin_lkpd_exported
modulin_lkpd_edited
modulin_lkpd_history
modulin_lkpd_draft
```

### Fase cloud

- LKPD disimpan di tabel `modules` dengan `jenis_perangkat = 'lkpd'`.
- `source_module_id` merujuk modul asal (nullable).
- Detail ada di `markdown/lkpd/SCHEMA_LKPD.md`.

---

## 10. Dependensi

| Dependensi | Status | Dampak bila belum selesai |
|---|---|---|
| `ModuleRecord` ber-`id` pada riwayat modul | Belum ada | Fitur turunan tidak bisa merujuk modul spesifik |
| Kategori RAG `lkpd` | Belum ada | RAG tidak menemukan dokumen LKPD; generate tetap jalan dengan fallback |
| Auth token → API | Belum berfungsi | Cloud save tetap disabled; gunakan localStorage |
| Endpoint export DOCX | Belum ada | Tidak bisa unduh Word |
| Zod | Belum terpasang | Validasi output AI harus manual |

---

## 11. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| AI mengembalikan JSON tidak valid | Generate gagal | Parse longgar + Zod + repair pass + fallback model |
| Output terlalu panjang melebihi token | Terpotong | Batasi jumlah aktivitas/soal; `maxOutputTokens` 8192; ringkas prompt |
| RAG LKPD mencemari prompt Modul Ajar | Format modul berubah | Filter kategori terpisah; dokumen implementasi tidak di-index |
| Riwayat modul tanpa `id` | Salah rujuk modul | Migrasi ke `modulin_history_v2` sebelum fase 5 |
| `localStorage` penuh | Data hilang | Batasi 20 record; tangkap `QuotaExceededError`; tawarkan unduh |
| Duplikasi kode dengan Modul Ajar | Maintenance mahal | Reuse helper DOCX, preview primitives, dan pola wizard; jangan fork file |
| Guru mengira LKPD = Modul Ajar | Ekspektasi salah | Copy UI eksplisit: "dokumen untuk siswa, siap cetak" |

---

## 12. Non-Goals

- Menggantikan Modul Ajar.
- Menjadi bank soal nasional.
- Menilai jawaban siswa.
- Menyediakan LKPD interaktif (drag & drop, auto-score).
- Mendukung format selain A4.

---

## 13. Glossary

| Istilah | Arti |
|---|---|
| LKPD | Lembar Kerja Peserta Didik — dokumen tugas untuk siswa |
| TP | Tujuan Pembelajaran |
| CP | Capaian Pembelajaran |
| Pojok Literasi | Bagian bacaan singkat berisi konsep kunci |
| Stimulus | Bacaan/kasus/data yang menjadi dasar pertanyaan |
| Rubrik | Tabel kriteria penilaian 4 level |
| Provenance | Asal-usul LKPD (manual atau turunan modul) |

---

## 14. Pertanyaan Terbuka

1. Apakah LKPD perlu menyertakan logo sekolah pada header? *(Rekomendasi: tidak, agar tetap netral dan hemat tempat.)*
2. Apakah kunci jawaban perlu disediakan sebagai dokumen terpisah untuk guru? *(Rekomendasi: fase berikutnya, bukan v1.)*
3. Berapa jumlah riwayat LKPD yang wajar? *(Rekomendasi: 20.)*
4. Apakah LKPD boleh memakai gambar/ilustrasi? *(Rekomendasi: v1 teks saja; gambar manual oleh guru.)*
