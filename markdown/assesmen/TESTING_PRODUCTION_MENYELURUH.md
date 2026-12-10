# Laporan Testing Menyeluruh Production Modulin

| Item | Keterangan |
|---|---|
| Aplikasi | Modulin — https://modulin-ai.my.id |
| Tanggal uji | Kamis, 10 Desember 2026 |
| Versi production yang diuji | commit `38c092d` (main), sebelum perbaikan |
| Versi perbaikan | commit `46ce821` (main), **live di production** 10 Des 2026 dan sudah diverifikasi (bagian 10) |
| Tujuan | Memastikan uji coba Jumat, 11 Desember 2026 berjalan tanpa error atau bug |
| Penguji | Claude Code (otomatis) + pemilik proyek (login Google manual) |
| Akun uji | Akun Demo Pengujian (Juri) dan satu akun Google milik pemilik proyek |

---

## 1. Ringkasan Eksekutif

**Status: SIAP untuk uji coba, dengan 2 risiko operasional** (kuota AI dan status OAuth consent screen, lihat di bawah).

Perbaikan sudah di-push sebagai commit `46ce821` dan aktif di production ±30 detik setelah push. Smoke test pasca-deploy lulus (bagian 10).

Sebelum perbaikan, production **belum aman** dipakai uji coba.

Testing menemukan **1 bug blocker** dan **3 bug tinggi** pada alur utama Modul Ajar:

1. **BUG-01 (Blocker):** halaman editor *crash* ("This page couldn't load") setelah Modul Ajar selesai dibuat. Terjadi pada 2 dari 5 generasi (40%). Modul yang rusak juga tidak bisa dibuka lagi dari Riwayat.
2. **BUG-02 (Tinggi):** pilihan model pembelajaran **selalu diabaikan**. Apa pun pilihan guru (PjBL, Discovery, Inquiry, Cooperative, CIRC), hasilnya tetap "Problem-Based Learning" (5/5 kasus).
3. **BUG-03 (Tinggi):** sebagian modul terbentuk dengan Tujuan Pembelajaran kosong, sehingga **LKPD "Dari Modul Ajar" gagal**.
4. **BUG-04 (Tinggi):** akun Google membuka modul dari Riwayat, menekan **Simpan**, lalu gagal dengan error teknis *"Cannot coerce the result to a single JSON object"*.

Semua bug tersebut (plus 5 bug sedang/rendah lainnya) **sudah diperbaiki dan di-deploy**, lalu diverifikasi:
- Sebelum deploy: 86/86 tes lulus, TypeScript bersih, build production exit 0, tidak ada error lint baru.
- Uji live di server lokal: model pembelajaran tepat 4/4, tidak ada lagi `[object Object]`, editor tidak crash pada data lama yang rusak.
- **Setelah deploy (production):** model tepat 4/4, editor tidak crash pada data lama yang rusak, dan Simpan dari Riwayat berhasil (bagian 10).

Fitur yang **lulus** di production:
- Halaman publik, login (form, demo, Google OAuth).
- LKPD manual end-to-end.
- Asesmen end-to-end: generate, regenerate butir, persetujuan versi, ekspor 3 DOCX.
- Ekspor DOCX Modul/LKPD, RAG, validasi input API, proteksi endpoint tanpa login.
- 5 request AI paralel (5/5 lulus).

Risiko terbesar yang **bukan bug kode**:
- **Kapasitas kuota AI.** Ketiga model Gemini sering 429 dan Groq gpt-oss-120b dibatasi 8.000 token/menit. Satu permintaan LKPD sempat gagal 503 setelah 52,6 detik.
- **Status OAuth consent screen Google.** Jika masih "Testing", guru yang tidak terdaftar sebagai test user akan diblokir saat login.

---

## 2. Lingkup, Metode, dan Alat

### 2.1 Lingkup

| Area | Dicakup |
|---|---|
| Halaman publik (Beranda, Fitur, Tentang, Kebijakan Privasi, S&K, Login) | Ya |
| Halaman dashboard (Dashboard, Create, Editor, LKPD Create/Editor, Riwayat, Asesmen Sumber/Buat) | Ya |
| Autentikasi: form email, Akun Demo, Google OAuth | Ya (Google login dilakukan pemilik proyek sendiri) |
| AI: Modul Ajar, LKPD, Asesmen (generate + regenerate), RAG | Ya |
| Ekspor DOCX: Modul, LKPD, Asesmen (lembar soal, kunci, kisi-kisi) | Ya |
| Simpan lokal dan simpan cloud (Supabase) | Ya |
| Validasi input, auth 401, method salah, payload besar | Ya |
| Header keamanan dan SEO dasar | Ya |
| Uji beban berat (puluhan pengguna serentak) | Tidak (hanya 5 paralel, agar kuota AI tidak habis sebelum uji coba) |
| Cetak / PDF via dialog browser | Tidak (dialog print sistem) |

### 2.2 Alat dan skill

| Alat/skill | Status |
|---|---|
| `/using-superpowers` | Dipakai (alur kerja berbasis skill) |
| `/find-skills` | Dipakai untuk mencari skill QA/browser |
| `systematic-debugging` | Dipakai: setiap bug dicari akar masalahnya dulu sebelum diperbaiki |
| `verification-before-completion` | Dipakai: setiap klaim "lulus" disertai bukti perintah/keluaran |
| `/setup-matt-pocock-skills` | **Tidak tersedia** di daftar skill sesi ini, jadi tidak bisa dijalankan |
| `agent-browser` (vercel-labs) | Instruksi skill sudah dibaca, tetapi **tidak dipasang**. Pemasangannya butuh `npm i -g agent-browser` plus unduhan Chromium, dan skills.sh menandainya risiko keamanan *MEDIUM* (Snyk). Sebagai gantinya dipakai **browser bawaan Claude** (fungsinya setara: navigasi, klik, isi form, baca konsol & network, screenshot). |
| Skrip Node.js | Uji API production dan uji bentuk data AI. Disimpan di folder scratchpad sesi; tidak di-commit. |

---

## 3. Hasil Uji per Area

Keterangan status: ✅ lulus · ❌ gagal (bug) · ⚠️ lulus dengan catatan

### 3.1 Halaman publik, aset, dan SEO

| ID | Langkah | Harapan | Hasil | Status |
|---|---|---|---|---|
| PUB-01 | GET 14 halaman (publik + dashboard) | HTTP 200 | 14/14 → 200 | ✅ |
| PUB-02 | GET `/halaman-tidak-ada-xyz` | 404 | 404 | ✅ |
| PUB-03 | Cek semua link internal dari 6 halaman publik | Tidak ada 4xx/5xx | 10 link unik, 0 rusak | ✅ |
| PUB-04 | Cek semua gambar Beranda | Termuat | 8 URL gambar → 200 (23 gambar *lazy-load*) | ✅ |
| PUB-05 | Atribut `alt` gambar, `lang` dokumen | Ada | 0 gambar tanpa alt, `lang="id"` | ✅ |
| PUB-06 | Konsol Beranda & Login | Tanpa error | Bersih | ✅ |
| PUB-07 | `<title>` tiap halaman | Unik per halaman | Semua halaman berjudul sama "Modulin - Generator Modul Ajar AI…" | ⚠️ R-04 |
| PUB-08 | `/robots.txt`, `/sitemap.xml` | Tersedia | 404 | ⚠️ R-04 |

### 3.2 Header keamanan

| Header | Hasil | Status |
|---|---|---|
| Strict-Transport-Security | `max-age=63072000` | ✅ |
| Content-Security-Policy | Tidak ada | ⚠️ R-03 |
| X-Frame-Options / `frame-ancestors` | Tidak ada (rentan *clickjacking*) | ⚠️ R-03 |
| X-Content-Type-Options | Tidak ada | ⚠️ R-03 |
| Referrer-Policy, Permissions-Policy | Tidak ada | ⚠️ R-03 |

### 3.3 Autentikasi

| ID | Langkah | Harapan | Hasil | Status |
|---|---|---|---|---|
| AUTH-01 | Klik **Masuk** dengan form kosong | Pesan validasi jelas | Muncul pesan mentah berbahasa Inggris *"missing email or phone"* | ⚠️ R-02 |
| AUTH-02 | Klik **Gunakan Akun Demo Pengujian (Juri)** | Masuk dashboard | Masuk `/dashboard`, sapaan "Guru Demo Modulin" | ✅ |
| AUTH-03 | Klik **Masuk dengan Google** | Redirect ke Google dengan parameter benar | `redirect_uri=https://modulin-ai.my.id/api/auth/callback/google`, PKCE S256, scope `openid profile email`, tanpa `redirect_uri_mismatch` | ✅ |
| AUTH-04 | Login Google (dilakukan pemilik proyek) | Kembali ke `callbackUrl` | Kembali ke `/assesmen/buat`, sesi aktif s.d. 9 Jan 2027 | ✅ |
| AUTH-05 | Nama di navbar setelah login Google | Nama akun Google | Masih "Guru Demo Modulin · Pendidik (Akun Demo)" | ❌ BUG-07 (diperbaiki) |
| AUTH-06 | `/api/auth/providers`, `/api/auth/session` tanpa login | 200 / `null` | 200 (google), `null` | ✅ |

### 3.4 API tanpa login

| ID | Endpoint | Harapan | Hasil | Status |
|---|---|---|---|---|
| API-01 | GET `/api/curriculum` | 200 | 200 | ✅ |
| API-02 | GET `/api/rag/context?stats=true` | 200 | 200, `totalChunks=268` | ✅ |
| API-03 | GET `/api/lkpd`, POST `/api/lkpd`, DELETE `/api/lkpd/{id}` | 401 | 401 | ✅ |
| API-04 | POST `/api/modules`, GET/PUT/DELETE `/api/modules/{id}` | 401 | 401 | ✅ |
| API-05 | POST `/api/assesmen/generate`, `/api/assesmen/regenerate-item` | 401 | 401, pesan "Masuk dengan akun Google atau email…" | ✅ |
| API-06 | Bearer token palsu ke `/api/lkpd` | 401 | 401 | ✅ |
| API-07 | GET ke endpoint POST-only (`/api/modules/generate`, `/api/rag/query`) | 405 | 405 | ✅ |

### 3.5 Validasi input dan edge case (28 kasus)

Hasil production: **25/28 sesuai harapan**. Tiga kasus yang gagal sudah diperbaiki dan diverifikasi lokal (28/28).

| ID | Kasus | Harapan | Production | Setelah perbaikan (lokal) |
|---|---|---|---|---|
| VAL-01 | Modul: JSON rusak / body kosong / tanpa bab | 400 | 400 | 400 |
| VAL-02 | LKPD: JSON rusak / body kosong / mode tak dikenal | 400 | 400 | 400 |
| VAL-03 | RAG: JSON rusak / query kosong / query spasi | 400 | 400 | 400 |
| VAL-04 | RAG: query berisi karakter regex `( [ \ + * ?` | 200 | 200 | 200 |
| VAL-05 | RAG: query 5.000 karakter | 200/400 | 200 | 400 (batas 2.000) |
| VAL-06 | RAG: query 2 MB | 400/413 | **500** *Invalid regular expression* (6,6 dtk CPU) | **400** ✅ BUG-08 |
| VAL-07 | Ekspor DOCX Modul: body kosong | 400 | 400 | 400 |
| VAL-08 | Ekspor DOCX Modul: JSON rusak | 400 | **500** | **400** ✅ BUG-09 |
| VAL-09 | Ekspor DOCX LKPD: JSON rusak | 400 | **500** | **400** ✅ BUG-09 |

### 3.6 AI generator lewat API (production)

| ID | Uji | Hasil | Status |
|---|---|---|---|
| AI-01 | RAG "cara membuat asesmen PH/UTS/UAS" | 200 · 12,0 dtk · gemini-3.5-flash · 4 sumber | ✅ |
| AI-02 | Modul Ajar IPA Ekosistem | 200 · 20,5 dtk · gemini-3.5-flash · 10 section | ✅ |
| AI-03 | LKPD IPA Pencemaran Air (percobaan 1) | **503** setelah 52,6 dtk. Jejak: Gemini 429/503 ×3 → Groq gpt-oss-120b *schema_failed* → qwen 429 → gpt-oss-20b 413 → NVIDIA timeout 14 dtk → OpenRouter muse timeout 25 dtk → flint timeout → waktu habis | ❌ R-06 (kapasitas) |
| AI-04 | LKPD yang sama (percobaan 2) | 200 · 6,7 dtk · groq/qwen3.8-27b · 2 aktivitas | ✅ |
| AI-05 | RAG ulang | 200 · 5,1 dtk · Gemini 429 ×3 → groq gpt-oss-120b | ✅ (failover bekerja) |
| AI-06 | 5 request paralel (RAG, 2 Modul, 2 LKPD) | **5/5 lulus**, total 44,3 dtk, terlama 44,2 dtk (LKPD via OpenRouter setelah 7 provider gagal) | ✅ |
| AI-07 | Status key cadangan di Vercel | Jejak *attempts* tidak lagi memuat "API key belum dikonfigurasi". Groq, NVIDIA, dan OpenRouter **aktif** di production. | ✅ |

**Bentuk data Modul Ajar** (payload persis seperti UI, 5 generasi):

| Masalah | Frekuensi production | Setelah perbaikan (lokal, 4 generasi) |
|---|---|---|
| `namaModel` tidak sesuai pilihan guru | 5/5 | 0/4 |
| `profilPelajarPancasila` berisi objek | 2/5 (groq gpt-oss-120b) | 0/4 |
| `[object Object]` di HTML section | 2/5 | 0/4 |
| `tujuan` kosong | 1/5 | 0/4 |

### 3.7 UI end-to-end: Modul Ajar

| ID | Langkah | Harapan | Hasil | Status |
|---|---|---|---|---|
| MOD-01 | `/create` → pilih PjBL → Lanjut | Ke langkah Identitas | Benar; Nama Guru terisi otomatis | ✅ |
| MOD-02 | Klik Generate dengan field wajib kosong | Diblokir | Instansi, Mapel, Materi ditandai wajib | ✅ |
| MOD-03 | Pilih jenjang SMP | Kelas menyesuaikan | Kelas berubah ke 7 | ✅ |
| MOD-04 | Generate "Sistem Pencernaan Manusia" | Pindah ke editor | Selesai < 17 dtk, pindah ke `/editor?active=1` | ✅ |
| MOD-05 | Editor menampilkan modul | Tampil | **Crash "This page couldn't load"** (React error #31) | ❌ BUG-01 |
| MOD-06 | Buka modul yang sama dari Riwayat | Tampil | **Crash lagi** (data rusak tersimpan permanen) | ❌ BUG-01 |
| MOD-07 | Isi modul sesuai pilihan PjBL | "Project-Based Learning" | "Problem-Based Learning" | ❌ BUG-02 |
| MOD-08 | Tab Format Resmi / Editor Teks (TipTap) | Berfungsi | Berfungsi (setelah data diperbaiki manual di browser uji) | ✅ |
| MOD-09 | Ekspor DOCX Modul | File .docx valid | 200 · 143 KB · ZIP valid · `Modul_Ajar_IPA_Kelas_7.docx` | ✅ |
| MOD-10 | Simpan (Akun Demo) | Pesan jelas | Toast "Unauthorized. Harap login terlebih dahulu." padahal tampil sudah login | ⚠️ R-01 |
| MOD-11 | Generate baru sebagai akun Google | Tersinkron ke cloud | POST `/api/modules` 200, tetapi `modulin_active_id` masih ID modul lama ±3 dtk | ❌ BUG-05 (diperbaiki) |
| MOD-12 | Akun Google: buka modul dari Riwayat → Simpan | Tersimpan | Toast *"Cannot coerce the result to a single JSON object"* (HTTP 500) | ❌ BUG-04 (diperbaiki) |
| MOD-13 | Isi Pertanyaan Pemantik & Lingkungan Belajar | Konten bersih | Kalimat disclaimer AI ikut masuk ke isi | ❌ BUG-06 (diperbaiki) |

### 3.8 UI end-to-end: LKPD

| ID | Langkah | Harapan | Hasil | Status |
|---|---|---|---|---|
| LK-01 | Sumber "Dari Modul Ajar" tanpa memilih modul → Lanjut | Diblokir | Tidak lanjut | ✅ |
| LK-02 | Pilih modul (yang tujuannya kosong) → Identitas | Identitas terisi dari modul | Terisi otomatis | ✅ |
| LK-03 | Generate LKPD dari modul tersebut | LKPD jadi | *"Modul sumber tidak memiliki informasi umum dan tujuan pembelajaran yang valid"* | ❌ BUG-03 |
| LK-04 | LKPD manual · Praktikum · Individu · "Pemisahan Campuran" | Ke editor LKPD | 21,4 dtk → `/lkpd/editor`, 3 aktivitas | ✅ |
| LK-05 | Tab Pratinjau | Tanpa `[object Object]`/`undefined` | Bersih (10.255 karakter) | ✅ |
| LK-06 | Simpan lokal | Tersimpan | "Tersimpan 20.11" | ✅ |
| LK-07 | Simpan ke Cloud tanpa sesi Google | Dinonaktifkan | Tombol *disabled* (sesuai desain) | ✅ |
| LK-08 | Ekspor Word LKPD | .docx valid | 200 · 16 KB · ZIP valid · `LKPD_IPA_Kelas_7.docx` | ✅ |

### 3.9 UI end-to-end: Asesmen (akun Google)

| ID | Langkah | Harapan | Hasil | Status |
|---|---|---|---|---|
| AS-01 | Akun Demo memanggil generator | Ditolak dengan pesan jelas | 401 "Akun demo hanya dapat menyusun kisi-kisi dan mengedit draf" | ✅ |
| AS-02 | Pilih sumber tersimpan yang belum diperiksa | Tidak bisa dipilih | Tidak bisa ("Sumber belum diperiksa") | ✅ |
| AS-03 | Penilaian Harian · Buat Sendiri · metadata lengkap | Lanjut | Lanjut setelah centang konfirmasi metadata | ✅ |
| AS-04 | Lanjut tanpa centang konfirmasi | Diblokir | "Konfirmasi metadata sebelum melanjutkan." | ✅ |
| AS-05 | PG 5 + Esai 2 | Total otomatis | Total 7, bobot 14,29 poin/soal | ✅ |
| AS-06 | Kisi-kisi: isi indikator + Bagi otomatis | Valid | "Kisi-kisi sudah sesuai." | ✅ |
| AS-07 | Mulai generasi tanpa persetujuan privasi | Tombol nonaktif | Nonaktif | ✅ |
| AS-08 | Setuju privasi → Mulai generasi AI | 7 soal | 6,6 dtk, 7 butir, tanpa placeholder | ✅ |
| AS-09 | Total skor dan rubrik esai | 100 | 5×14,28 + 14,28 + 14,32 = 100; rubrik esai cocok | ✅ |
| AS-10 | Buat ulang butir 1 | Soal berganti | 200, ≤5,4 dtk (filtrasi → kromatografi) | ✅ |
| AS-11 | Centang "Sudah saya tinjau" ×7 → Setujui versi 1 | V1 disetujui | "V1 · Disetujui", editor terkunci | ✅ |
| AS-12 | Ekspor DOCX | 3 berkas | Lembar soal 9,9 KB, kunci 10,0 KB, kisi-kisi 9,3 KB, semua ZIP valid | ✅ |

---

## 4. Daftar Bug, Akar Masalah, dan Perbaikan

### BUG-01 · Blocker · Editor Modul Ajar crash (React error #31)

- **Gejala:** setelah generate, editor menampilkan "This page couldn't load". Membuka modul yang sama dari Riwayat juga crash, selamanya.
- **Reproduksi:** `/create` → model apa pun → generate beberapa kali (sering saat Gemini kena kuota dan Groq gpt-oss-120b yang menjawab).
- **Bukti:** konsol `Minified React error #31 … object with keys {dimensi, kaitan}`. Respons API: `profilPelajarPancasila: [{dimensi, kaitan}, …]`. HTML section berisi `<li>[object Object]</li>`.
- **Akar masalah:**
  1. Prompt meminta "dimensi P3 **dan** kaitannya" (`src/constants/template-acuan.ts:151`), tetapi skema JSON hanya `"profilPelajarPancasila": []`, jadi model memilih bentuk objek.
  2. `validateModulOutput` (`src/app/api/modules/generate/route.ts`) hanya memeriksa bagian utama berupa objek, tanpa memeriksa tipe elemen.
  3. `OfficialTablePreview.tsx:393` merender `{p}` langsung.
- **Perbaikan:**
  - Modul baru `src/lib/ai/modul-normalize.ts`: semua daftar teks diseragamkan menjadi `string[]` (objek → "Dimensi: kaitan").
  - Dipakai di validator generator, saat editor membuka data (memperbaiki data lama yang sudah tersimpan), dan di ekspor DOCX.
  - Skema prompt kini menunjukkan tipe elemen.
- **Verifikasi:** unit test + uji lokal dengan data rusak yang sama: editor tampil, data tersimpan ulang dalam bentuk benar.

### BUG-02 · Tinggi · Pilihan model pembelajaran diabaikan

- **Gejala:** memilih PjBL/Discovery/Inquiry/Cooperative tetap menghasilkan "Problem-Based Learning" (5/5).
- **Akar masalah:** `src/app/(dashboard)/create/page.tsx` mengirim objek `MODELS` berkunci **`name`**, sedangkan API membaca **`modelPembelajaran?.nama`**. Nilainya selalu `undefined`, sehingga jatuh ke default PBL.
- **Perbaikan:**
  - `resolveModelPembelajaranName()` menerima `nama`, `name`, atau `id`.
  - Nama dan kode model pada hasil dikunci sesuai pilihan guru.
  - Skema prompt mengisi `namaModel` dengan model terpilih.
- **Verifikasi:** lokal 4/4 sesuai pilihan (PjBL, Discovery, Inquiry, Cooperative).

### BUG-03 · Tinggi · Tujuan Pembelajaran kosong, LKPD "Dari Modul Ajar" gagal

- **Gejala:** modul terbentuk dengan `tujuan: []` dan `elemenCP: []`. LKPD dari modul itu ditolak.
- **Akar masalah:** validator menerima modul tanpa tujuan, padahal `isStructuredModulAjar` (`src/lib/ai/lkpd-schema.ts:130`) mensyaratkan minimal 1 tujuan.
- **Perbaikan:** `findModulContentIssues()` menolak modul tanpa tujuan, tanpa dimensi P3, atau tanpa kegiatan inti. Jalur *repair*/provider cadangan otomatis dipakai. Prompt mewajibkan minimal 3 tujuan, dan objek 3 aspek diubah menjadi daftar "Pengetahuan: …".

### BUG-04 · Tinggi · Simpan ke cloud gagal 500 dari Riwayat (akun Google)

- **Gejala:** toast *"Cannot coerce the result to a single JSON object"*.
- **Akar masalah:**
  - ID riwayat lokal (mis. `18e42694…`) berbeda dari ID cloud (mis. `f84191bd…`), karena insert DB membuat UUID baru.
  - Editor mengirim `PUT /api/modules/{idLokal}`, update mengenai 0 baris, lalu `.single()` melempar error dan API membalas 500.
- **Perbaikan:**
  - `PUT` memakai `.maybeSingle()` dan membalas **404 `NOT_FOUND`** bila modul belum ada di cloud.
  - Editor menangani 404 dengan otomatis membuat modul baru (`POST`) dan menyimpan ID cloud-nya.

### BUG-05 · Sedang · ID modul lama terbawa setelah generate (risiko menimpa modul lain)

- **Gejala:** setelah generate modul B, `modulin_active_id` masih menunjuk modul A sampai sinkronisasi latar selesai. Jika sinkronisasi gagal, tombol Simpan bisa **menimpa modul A dengan isi modul B**.
- **Perbaikan:** `modulin_active_id` dihapus begitu modul baru selesai dibuat (`create/page.tsx`).

### BUG-06 · Sedang · Disclaimer AI bocor ke isi modul

- **Gejala:** "Konten ini dihasilkan oleh AI…" muncul sebagai Pertanyaan Pemantik ke-5 dan di akhir Lingkungan Belajar.
- **Akar masalah:** chunk RAG dari `markdown/RULES.md` memuat kalimat disclaimer, lalu model menyalinnya ke field isi.
- **Perbaikan:** normalizer membuang kalimat disclaimer dari semua field teks, dan prompt melarang menyisipkannya.

### BUG-07 · Sedang · Navbar tetap "Guru Demo Modulin" setelah login Google

- **Akar masalah:** Navbar memprioritaskan `localStorage.modulin_user_name` (sisa Akun Demo) di atas nama sesi Google.
- **Perbaikan:** identitas lama dihapus tepat sebelum `signIn("google")` (`src/app/login/page.tsx`).

### BUG-08 · Rendah · RAG tanpa batas panjang query

- **Gejala:** query 2 MB → 500 *Invalid regular expression* setelah 6,6 dtk CPU.
- **Perbaikan:** batas 2.000 karakter → 400 dengan pesan jelas (`src/app/api/rag/query/route.ts`).

### BUG-09 · Rendah · Ekspor DOCX membalas 500 untuk JSON rusak

- **Perbaikan:** kedua route ekspor (Modul & LKPD) kini membalas 400 "Body request bukan JSON yang valid."

---

## 5. Temuan yang Belum Diperbaiki (rekomendasi)

| ID | Prioritas | Temuan | Rekomendasi |
|---|---|---|---|
| R-06 | **Tinggi (operasional)** | Kuota AI: tiga model Gemini sering 429/503 bersamaan; Groq gpt-oss-120b dibatasi 8.000 TPM (±2 modul/menit); qwen 429, gpt-oss-20b 413; NVIDIA sering timeout. Satu LKPD gagal 503. | Sebelum uji coba: aktifkan billing/tier berbayar Gemini atau tambah kuota; pertimbangkan Groq Dev Tier; minta peserta tidak menekan generate bersamaan; siapkan jeda antar-sesi. |
| R-10 | **Tinggi (operasional)** | Status OAuth consent screen Google belum terverifikasi dari sisi penguji. | Pastikan di Google Cloud Console statusnya **"In production"**, atau daftarkan semua email guru sebagai *test users*. Kalau tidak, guru melihat "Access blocked". |
| R-01 | Sedang | Akun Demo menekan Simpan → "Unauthorized. Harap login terlebih dahulu." padahal tampil sudah login | Ganti pesan untuk akun demo: "Akun demo hanya menyimpan di perangkat ini. Masuk dengan Google untuk menyimpan ke cloud." |
| R-07 | Sedang | ID lokal ≠ ID cloud membuat Riwayat bisa menampilkan entri ganda; fallback BUG-04 dapat membuat salinan cloud kedua | Simpan `structuredData.id` sebagai ID cloud saat insert, atau petakan ID lokal → ID cloud di riwayat. |
| R-11 | Rendah | Kolom DB `judul_bab` terisi "materi utama" dan `topik` terisi tujuan pertama, bukan bab/topik input | Petakan dari `identitas.bab`/`identitas.topik` di POST `/api/modules`. |
| R-05 | Rendah | `elemenCP` kadang berisi kode karangan AI ("3.1.1") | Isi elemen CP dari data kurikulum RAG, bukan dari tebakan model. |
| R-02 | Rendah | Login form kosong menampilkan pesan Supabase berbahasa Inggris "missing email or phone" | Validasi di klien + terjemahkan pesan. |
| R-03 | Rendah | Header keamanan (CSP, X-Frame-Options, nosniff, Referrer-Policy) belum ada | Tambahkan `headers()` di `next.config.ts`. |
| R-04 | Rendah | Judul halaman identik; `robots.txt` & `sitemap.xml` 404 | Tambahkan `metadata` per halaman, `app/robots.ts`, `app/sitemap.ts`. |
| R-08 | Info | `.env.example` mencantumkan `NEXT_PUBLIC_DEMO_PASSWORD`. Tidak dipakai di kode, sehingga tidak bocor ke bundle saat ini. | Hapus dari `.env.example` agar tidak terpakai tanpa sengaja di masa depan. |

---

## 6. Perubahan Kode (commit `46ce821`, sudah di-deploy)

| Berkas | Perubahan |
|---|---|
| `src/lib/ai/modul-normalize.ts` (baru) | `aiValueToText`, `normalizeModulAjarData`, `findModulContentIssues`, `resolveModelPembelajaranName` |
| `tests/assesmen/modul-normalize.test.mjs` (baru) | 6 tes: objek P3, tujuan 3 aspek, disclaimer, tujuan kosong, resolusi model |
| `src/app/api/modules/generate/route.ts` | Validator memakai normalizer + cek isi; nama model dari resolver; skema prompt bertipe; nama/kode model dikunci ke pilihan guru |
| `src/app/(dashboard)/editor/page.tsx` | Normalisasi data saat dibuka; Simpan: 404 → POST otomatis |
| `src/app/(dashboard)/create/page.tsx` | Hapus `modulin_active_id` lama setelah generate |
| `src/app/api/modules/[id]/route.ts` | `PUT`: `.maybeSingle()`, 404 `NOT_FOUND` bila belum ada di cloud |
| `src/app/api/modules/export/docx/route.ts` | JSON rusak → 400; normalisasi data sebelum DOCX |
| `src/app/api/lkpd/export/docx/route.ts` | JSON rusak → 400 |
| `src/app/api/rag/query/route.ts` | Batas query 2.000 karakter → 400 |
| `src/app/login/page.tsx` | Hapus identitas lama sebelum login Google |

### Bukti verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `node --test tests/assesmen/*.test.mjs` | **86/86 lulus** (termasuk 6 tes baru; tes baru terbukti merah sebelum implementasi) |
| `npx tsc --noEmit` | 0 error |
| `npm run build` | **exit 0** |
| `npx eslint` pada 9 berkas yang diubah | 0 masalah baru; 16 temuan lama di luar baris yang diubah (`any`, `set-state-in-effect`) |
| Uji live lokal (`next start` + key `.env.local`) | Model 4/4 tepat, P3 4/4 string, tujuan 4/4 terisi, 0 `[object Object]`; ekspor JSON rusak 400; RAG 3.000 karakter 400 |
| Uji editor lokal dengan data rusak | Tidak crash; P3 tampil "Dimensi: kaitan"; data tersimpan ulang dalam bentuk benar |
| Alur 404 → POST pada Simpan | Terverifikasi di production setelah deploy (CL-07, bagian 10) |

---

## 7. Checklist Sebelum Uji Coba (Jumat, 11 Desember 2026)

### 7.1 Deploy perbaikan

- [x] Commit 10 berkas kode di bagian 6 + laporan ini (tanpa `.env.local` dan tanpa berkas untracked lain), lalu push ke `main` → commit `46ce821`.
- [x] Deploy Vercel aktif → versi baru terdeteksi di production ±30 detik setelah push.

### 7.2 Smoke test setelah deploy

| ID | Langkah | Lulus jika | Status 10 Des 2026 |
|---|---|---|---|
| CL-01 | Generate Modul dengan model **PjBL** | Badge model "Project-Based Learning" | ✅ via API (payload UI) |
| CL-02 | Ulangi CL-01 dengan mapel & model berbeda | Tidak ada crash, tidak ada `[object Object]` | ✅ 4/4 via API |
| CL-03 | Buka modul lama dengan data rusak | Tampil normal | ✅ browser production |
| CL-04 | LKPD "Dari Modul Ajar" memakai modul baru | LKPD jadi | ⏳ belum diuji ulang di UI (penyebabnya, tujuan kosong, sudah 0/4) |
| CL-05 | Login Google dari browser yang sebelumnya memakai Akun Demo | Navbar menampilkan nama akun Google | ⏳ belum diuji (butuh login ulang Google oleh manusia) |
| CL-06 | Asesmen: generate 5 PG + 2 esai → setujui → ekspor | 3 DOCX terbentuk | ✅ sebelum deploy (alur asesmen tidak diubah) |
| CL-07 | Akun Google: buka modul dari Riwayat → Simpan | Toast "berhasil disimpan" | ✅ browser production |
| CL-08 | Ekspor Word Modul & LKPD | Berkas terbuka normal di Word | ✅ ZIP valid via API; ⏳ buka manual di Word |

### 7.3 Non-kode

- [ ] OAuth consent screen Google: **In production** atau semua email guru terdaftar sebagai test user (R-10).
- [ ] Kuota AI: cek dashboard Gemini (RPM/RPD), Groq (TPM), OpenRouter; naikkan tier bila memungkinkan (R-06).
- [ ] Putuskan: guru memakai akun Google masing-masing (disarankan) atau akun bersama. Untuk akun bersama, set `ASSESMEN_MAX_IN_FLIGHT_PER_USER=10` dan `ASSESMEN_RATE_LIMIT_PER_HOUR=100` di Vercel.
- [ ] Siapkan pesan cadangan untuk peserta: "Jika muncul 'layanan AI sibuk', tunggu 30 detik lalu coba lagi."
- [ ] Setelah uji coba: **rotasi semua API key** (Gemini, Groq, NVIDIA, OpenRouter) karena sempat dibagikan untuk setup.

---

## 8. Data Uji yang Tertinggal di Production

| Data | Lokasi | Tindakan |
|---|---|---|
| Modul "Modul Ajar IPA Kelas 8" (Gerak Lurus dan Gaya), **2 salinan** (satu dari generate, satu dari uji CL-07, lihat R-07) | Cloud, akun Google pemilik proyek | Boleh dihapus dari Riwayat |
| Modul "Uji data rusak (production)" | localStorage browser bawaan Claude | Tidak memengaruhi pengguna lain |
| Modul "Modul Ajar IPA Kelas 7" (Sistem Pencernaan, data rusak) | localStorage browser bawaan Claude | Akan terbaca normal setelah deploy |
| LKPD "Pemisahan Campuran", draf Asesmen V1 | localStorage browser bawaan Claude | Tidak memengaruhi pengguna lain |
| Pemakaian kuota AI | ±25 generasi hari ini | Kuota per jam pulih otomatis |

---

## 9. Lampiran: Cara Mengulang Uji

Payload Modul (persis seperti UI):

```json
{
  "identitas": {
    "namaGuru": "Guru Uji", "instansi": "SMP Uji", "mataPelajaran": "IPA",
    "jenjang": "SMP", "kelas": "7", "fase": "D", "tahunAjaran": "2026/2027",
    "bab": "Sistem Pencernaan Manusia", "alokasiWaktu": "2 x 45 menit"
  },
  "modelPembelajaran": { "id": "pjbl", "abbr": "PjBL", "name": "Project-Based Learning" }
}
```

Lulus jika: HTTP 200, `structuredData.modelPembelajaran.namaModel` = "Project-Based Learning", setiap elemen `profilPelajarPancasila` bertipe string, `tujuanPembelajaran.tujuan` tidak kosong, dan tidak ada `[object Object]` di `sections[].konten`.

Payload LKPD:

```json
{
  "mode": "manual", "jenis": "latihan", "modePengerjaan": "individu",
  "identitas": {
    "namaGuru": "Guru Uji", "instansi": "SMP Uji", "mataPelajaran": "IPA",
    "jenjang": "SMP", "kelas": "7", "fase": "D", "materi": "Pencemaran Air",
    "alokasiWaktu": "2 x 35 menit", "tahunAjaran": "2026/2027"
  },
  "pengaturan": { "jumlahAktivitas": 2, "jumlahSoalPerAktivitas": 3, "levelKesulitan": "sedang" }
}
```

Lulus jika: HTTP 200, `structuredData.aktivitas` terisi, `htmlContent` > 500 karakter. Untuk diagnosis kegagalan, baca larik `attempts` (jejak failover per provider) pada respons.

Tes otomatis lokal:

```powershell
node --test tests/assesmen/*.test.mjs
npx tsc --noEmit
npm run build
```

---

## 10. Hasil Verifikasi Setelah Deploy (commit `46ce821`)

Push `38c092d..46ce821` ke `main` pada 10 Des 2026. Versi baru terdeteksi aktif di production ±30 detik kemudian. Penanda: ekspor DOCX dengan JSON rusak berubah dari 500 menjadi 400.

### 10.1 API production (payload persis seperti UI)

| Mapel · model dipilih | HTTP · durasi · provider | `namaModel` hasil | P3 | Tujuan | `[object Object]` |
|---|---|---|---|---|---|
| IPA · Project-Based Learning | 200 · 8,2 dtk · groq/gpt-oss-120b | Project-Based Learning ✅ | 3 string ✅ | 3 ✅ | tidak ada ✅ |
| Matematika · Discovery Learning | 200 · 7,2 dtk · groq/gpt-oss-120b | Discovery Learning ✅ | 2 string ✅ | 3 ✅ | tidak ada ✅ |
| Bahasa Indonesia · Inquiry Learning | 200 · 9,0 dtk · groq/qwen3.8-27b | Inquiry Learning ✅ | 3 string ✅ | 3 ✅ | tidak ada ✅ |
| IPS · Cooperative Learning | 200 · 4,1 dtk · groq/gpt-oss-20b | Cooperative Learning ✅ | 3 string ✅ | 3 ✅ | tidak ada ✅ |

| Uji validasi | Sebelum | Sesudah deploy |
|---|---|---|
| Ekspor DOCX Modul, JSON rusak | 500 | 400 ✅ |
| Ekspor DOCX LKPD, JSON rusak | 500 | 400 ✅ |
| RAG, query 3.000 karakter | 200/500 | 400 "Pertanyaan terlalu panjang (maksimal 2000 karakter)." ✅ |
| PUT `/api/modules/{id}` tanpa login | 401 | 401 ✅ (auth tidak berubah) |

### 10.2 Browser production (akun Google)

| ID | Uji | Hasil |
|---|---|---|
| CL-03 | Data modul rusak (P3 objek `{dimensi, kaitan}`, tujuan kosong) dibuka di `/editor?active=1` | Tidak crash; P3 tampil "Beriman dan Bertaqwa: Menjaga kesehatan tubuh."; data tersimpan ulang sebagai string ✅ |
| CL-07 | Buka modul dari Riwayat (ID lokal yang tidak ada di cloud) → Simpan | Toast "berhasil disimpan ke cloud database." dan ID aktif berganti ke ID cloud baru ✅ (sebelumnya 500 "Cannot coerce…") |

### 10.3 Yang masih perlu dicek manual

- **CL-05:** login ulang Google dari browser bekas Akun Demo, lalu pastikan navbar menampilkan nama akun Google.
- **CL-04:** LKPD "Dari Modul Ajar" memakai modul yang baru dibuat.
- **CL-08:** buka satu DOCX Modul dan satu DOCX LKPD di Microsoft Word.
- **Operasional (R-06, R-10):** kuota AI dan status OAuth consent screen Google.
