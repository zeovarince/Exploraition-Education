# Hasil Verifikasi & Perbaikan QA — Modulin

- **Tanggal:** 10 Desember 2026
- **Target Production:** `https://modulin-ai.my.id`
- **Baseline `main`:** `4a15e35` (memuat commit perbaikan `46ce821` untuk `BUG-01..BUG-09`)
- **Branch Perbaikan Sisa:** `fix/sisa-temuan-testing` (belum di-push; menunggu persetujuan)
- **Total Generasi AI Terpakai:** 11 kali di production (Fase 3) + 1 kali di server lokal (verifikasi R-03) = **12 / 15** batas anggaran uji

---

## 1. Ringkasan Status

**Status Uji Coba: GO BERSYARAT (GO dengan prasyarat operasional R-06 & R-10)**

- **Kesiapan Kode & Production (`main` @ `4a15e35`):** **SIAP**. Seluruh perbaikan `BUG-01..BUG-09` (10 berkas di commit `46ce821`) sudah ter-deploy di `https://modulin-ai.my.id` dan lolos seluruh regresi:
  - Validasi negatif `VAL-01..VAL-09`: **100% lulus** (semua input kosong/JSON rusak/query >2.000 karakter membalas HTTP 400; regex RAG 200 tanpa crash).
  - Generator Modul untuk **6/6 model pembelajaran** (`pbl`, `pjbl`, `dl`, `il`, `cooperative`, `circ`): **100% lulus** HTTP 200, 10 section, `profilPelajarPancasila` bertipe `string[]`, `tujuan` berisi 3 butir, `0` kemunculan `[object Object]`.
  - Checklist browser end-to-end **`CL-01..CL-08`** (Akun Demo + login Google asli): **8/8 lulus** (Modul, LKPD "Dari Modul Ajar", normalisasi data korup, identitas navbar Google, Simpan 404→POST, Asesmen 7 soal + regenerasi 1 butir + kunci V1 + 3 DOCX, ekspor DOCX Modul & LKPD).
- **Perbaikan Temuan Sisa (`fix/sisa-temuan-testing`):** `R-01`, `R-02`, `R-11`, `R-03`, dan `R-04` sudah selesai dikerjakan dengan pola TDD (tes merah → implementasi hijau → verifikasi penuh), masing-masing 1 commit bersih, **110/110 unit test lulus**, `npx tsc --noEmit` 0 error, `npm run build` exit 0 (30/30 halaman statis termasuk `/robots.txt` dan `/sitemap.xml`), dan **0 pelanggaran CSP** di browser Chrome pada build produksi lokal (`next start`).
- **Prasyarat Operasional Sebelum Hari H (Wajib Dicek Manusia):**
  1. **R-10 (OAuth Consent Screen):** Pastikan Google Cloud Console OAuth Consent Screen berstatus **"In production"** (atau seluruh email peserta terdaftar di *Test users*).
  2. **R-06 (Kuota AI):** Selama Fase 3, Gemini free tier masih sering mengembalikan `429` dan trafik otomatis diselamatkan oleh failover **Groq** (`2,3–17,6 dtk`). Untuk sosialisasi banyak peserta serentak, siapkan kuota berbayar Gemini / Groq Dev Tier atau atur jeda antar-peserta agar tidak menekan generate bersamaan.

---

## 2. Tabel Hasil per Fase

### Fase 1 — Review Perbaikan (`46ce821`, Read-Only)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| F1-01 | Status git bersih & 10 berkas perbaikan bagian 6 sudah di-commit di `main` | Semua 10 berkas sudah di-commit pada `46ce821`, diikuti update laporan `4a15e35` | **PASS** | `git log -3`: `4a15e35`, `46ce821`, `38c092d`; `git status` hanya memuat untracked non-kode (`docs/`, `remotion/`, `notion_page.html`, 5 berkas `markdown/`) |
| F1-02 | Review diff 10 berkas terhadap akar masalah `BUG-01..BUG-09` & cek kasus tepi | Perbaikan inti tepat menutup `BUG-01..BUG-09`; ditemukan 8 kasus tepi minor/sedang (dirinci di Bagian 3) | **PASS (dengan catatan)** | Audit langsung `modul-normalize.ts`, `modules/generate/route.ts`, `editor/page.tsx`, `create/page.tsx`, `modules/[id]/route.ts`, `export/docx/route.ts`, `rag/query/route.ts`, `login/page.tsx`, `schema/modulin_schema.sql`, `lkpd/create/WizardClient.tsx` |

### Fase 2 — Verifikasi Otomatis (Baseline `main` @ `4a15e35`)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| F2-01 | `node --test tests/assesmen/*.test.mjs` ≥86 lulus, 0 gagal (tanpa key LLM) | **86/86 lulus**, 0 gagal (`1,63 dtk`) | **PASS** | Exit code `0` dengan `GEMINI/GROQ/NVIDIA/OPENROUTER_API_KEY` dikosongkan |
| F2-02 | `npx tsc --noEmit` 0 error | 0 error TypeScript | **PASS** | Exit code `0` |
| F2-03 | `npm run build` exit 0 | Build Next.js 16.3.6 (Turbopack) sukses (`28/28` halaman statis) | **PASS** | Exit code `0` (`16s`) |
| F2-04 | `npx eslint` pada 10 berkas `46ce821`: 0 masalah BARU di baris yang diubah | **0 masalah baru**; 16 temuan lama pada baris tak disentuh di 4 berkas (`create/page.tsx`, `editor/page.tsx`, `modules/export/docx/route.ts`, `login/page.tsx`); 6 berkas lain 0 error/warning | **PASS** | Output `npx eslint` pada 10 berkas |

### Fase 3 — Regresi Live Production (`https://modulin-ai.my.id`)

#### 3A. Validasi Negatif (`VAL-01..VAL-09`)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| VAL-01a/b/c | Modul generate input kosong / tanpa identitas / JSON rusak → HTTP 400 | Semua HTTP `400` (`identitas` wajib / JSON tidak valid) | **PASS** | Skrip `phase3_api_regression.mjs` ke `/api/modules/generate` |
| VAL-02a/b/c | LKPD generate input kosong / tanpa identitas / JSON rusak → HTTP 400 | Semua HTTP `400` | **PASS** | Skrip `phase3_api_regression.mjs` ke `/api/lkpd/generate` |
| VAL-03a/b/c | RAG query kosong / tanpa `query` / JSON rusak → HTTP 400 | Semua HTTP `400` | **PASS** | Skrip `phase3_api_regression.mjs` ke `/api/rag/query` |
| VAL-04 | RAG query karakter regex `( [ \ + * ?` → HTTP 200 tanpa error regex | HTTP `200` (`366ms`, 0 AI call) | **PASS** | Tidak memicu `Invalid regular expression` |
| VAL-05 | RAG query 5.000 karakter → HTTP 400 | HTTP `400` (`maksimal 2000 karakter`) | **PASS** | `/api/rag/query` menolak batas panjang |
| VAL-06 | RAG query 2 MB → HTTP 400 | HTTP `400` (`maksimal 2000 karakter`, `12,4 dtk`) | **PASS** | Tidak lagi 500/crash |
| VAL-07/08 | Ekspor DOCX Modul body kosong / JSON rusak → HTTP 400 | HTTP `400` (`Body request bukan JSON yang valid.`) | **PASS** | `/api/modules/export/docx` |
| VAL-09 | Ekspor DOCX LKPD JSON rusak → HTTP 400 | HTTP `400` (`Body request bukan JSON yang valid.`) | **PASS** | `/api/lkpd/export/docx` |

#### 3B. Uji API 6 Model Pembelajaran (`/api/modules/generate`)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| MOD-PBL | `namaModel` sesuai PBL, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Problem-Based Learning"` (`PBL`), 10 section, P3: 3 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/openai/gpt-oss-120b` (`7,3 dtk`) |
| MOD-PJBL | `namaModel` sesuai PjBL, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Project-Based Learning"` (`PjBL`), 10 section, P3: 3 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/qwen/qwen3.8-27b` (`17,6 dtk`) |
| MOD-DL | `namaModel` sesuai DL, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Discovery Learning"` (`DL`), 10 section, P3: 3 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/openai/gpt-oss-120b` (`5,0 dtk`) |
| MOD-IL | `namaModel` sesuai IL, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Inquiry Learning"` (`IL`), 10 section, P3: 2 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/openai/gpt-oss-120b` (`6,4 dtk`) |
| MOD-COOP | `namaModel` sesuai Cooperative, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Cooperative Learning"` (`CL`), 10 section, P3: 2 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/openai/gpt-oss-20b` (`3,2 dtk`) |
| MOD-CIRC | `namaModel` sesuai CIRC, P3 `string[]`, `tujuan ≥ 1`, 0 `[object Object]` | HTTP `200`, `namaModel: "Cooperative Integrated Reading & Composition"` (`CIRC`), 10 section, P3: 3 string, tujuan: 3, `[object Object]`: `false` | **PASS** | `groq/openai/gpt-oss-20b` (`3,6 dtk`) |
| MOD-DOCX | Ekspor DOCX dari hasil API Modul → ZIP OOXML valid | HTTP `200`, `143.216 byte`, `validZIP=true` (`762ms`) | **PASS** | `POST /api/modules/export/docx` |

#### 3C. Checklist Browser Production (`CL-01..CL-08`)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| CL-01 | Buat Modul PjBL IPA Kelas 7 di `/create` → buka `/editor?active=1` tanpa crash, badge PjBL, 0 `[object Object]` | Lulus penuh; badge `PROJECT-BASED LEARNING`, 0 `[object Object]`, 0 error JS/React | **PASS** | Uji browser Chrome di `https://modulin-ai.my.id/create` → `/editor?active=1` |
| CL-02 | Buat Modul Discovery Learning Matematika Kelas 7 → badge DL, tanpa crash | Lulus penuh; badge `DISCOVERY LEARNING`, 0 `[object Object]`, 0 error JS/React | **PASS** | Uji browser Chrome |
| CL-03 | Injeksi data korup `profilPelajarPancasila: [{dimensi,kaitan}]` & `tujuan: {pengetahuan}` di `localStorage` → editor merender rapi & menormalisasi | Tampil `"Beriman dan Bertakwa: Menjaga kesehatan tubuh."` & `"Pengetahuan: Menjelaskan organ pencernaan."`; otomatis tersimpan ulang sebagai `string[]`, 0 error React #31 | **PASS** | Uji browser Chrome + inspeksi `localStorage.modulin_active_structured` |
| CL-04 | `/lkpd/create` mode "Dari Modul Ajar" memilih modul CL-01 → identitas & 3 TP terisi otomatis → `/lkpd/editor` tampil utuh | Identitas + 3 TP terisi otomatis; pratinjau `8.020` karakter, 0 `[object Object]`, 0 error JS | **PASS** | Uji browser Chrome |
| CL-05 | Login Google asli (oleh manusia) → navbar & sapaan memakai nama Google, bukan sisa "Guru Demo Modulin" | Navbar: `"gemini pro · Guru Pengajar"`, sapaan `"Selamat datang kembali, gemini pro."`, `GET /api/auth/session` 200, `modulin_user_name/role` = `null` | **PASS** | Uji browser Chrome pasca login Google |
| CL-06 | `/assesmen/buat` PH Buat Sendiri (5 PG + 2 Esai) → generate, regenerasi 1 butir, review 7/7, setujui V1, ekspor 3 DOCX | Generate HTTP 200 (`groq/openai/gpt-oss-120b`, `9,18 dtk`, 7 soal, 100/100 poin); regenerasi #1 HTTP 200 (`2,38 dtk`); kunci `"V1 · Disetujui"` (9/9 textarea terkunci); 3 DOCX ZIP valid (`PK\x03\x04`: soal `9.897 B`, kunci `10.047 B`, kisi-kisi `9.324 B`) | **PASS** | Uji browser Chrome terautentikasi Google |
| CL-07 | Buka modul lokal dari `/riwayat` lalu klik `Simpan` (akun Google) → `PUT` 404 lalu fallback `POST` 200 | `PUT /api/modules/86cecd33...` → `404 NOT_FOUND` → fallback `POST /api/modules` → `200`, toast `"Modul berhasil disimpan ke cloud database."`, `modulin_active_id` diperbarui ke UUID cloud `a394addf-...` | **PASS** | Network trace & toast di Chrome |
| CL-08 | Ekspor DOCX Modul & LKPD dari editor | Modul DOCX HTTP 200 (`143.249 B`, `Modul_Ajar_IPA_Kelas_7.docx`); LKPD DOCX HTTP 200 (`14.422 B`, `LKPD_IPA_Kelas_7.docx`) | **PASS** | Network trace di Chrome |

### Fase 4 — Perbaikan Temuan Sisa (TDD di Branch `fix/sisa-temuan-testing`)

| ID Uji | Harapan | Hasil | Status | Bukti |
|---|---|---|---|---|
| F4-R01 | Pesan Simpan Akun Demo tepat: `"Akun demo hanya menyimpan di perangkat ini. Masuk dengan Google untuk menyimpan ke cloud."` | TDD RED→GREEN lulus (`6` tes baru); **92/92** tes, `tsc` 0, `build` 0, 0 lint baru; terverifikasi langsung di Chrome pada `http://localhost:3099/editor?active=1` | **PASS** | Commit `e90bff4` |
| F4-R02 | Validasi form login kosong & format email di klien + terjemahan error Supabase ke Bahasa Indonesia | TDD RED→GREEN lulus (`5` tes baru); **97/97** tes, `tsc` 0, `build` 0, 0 lint baru; terverifikasi langsung di Chrome (`"Email dan kata sandi wajib diisi."`, `"Format alamat email tidak valid."`) | **PASS** | Commit `0f98e35` |
| F4-R11 | `POST /api/modules` memetakan `judul_bab` & `topik` dari `identitas` (bukan `materiUtama`/`tujuan[0]`) | TDD RED→GREEN lulus (`5` tes baru); **102/102** tes, `tsc` 0, `build` 0, 0 lint baru; live `/api/modules/generate` lokal mengisi `informasiUmum.bab="Ekosistem"` & `topik="Rantai Makanan"` | **PASS** | Commit `5c425fa` |
| F4-R03 | Header keamanan di `next.config.ts` (CSP ramah Next.js/Google OAuth/Supabase, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`) + uji Google OAuth & generate | TDD RED→GREEN lulus (`4` tes baru); **106/106** tes, `tsc` 0, `eslint` 0, `build` 0. Uji `next start` (`localhost:3099`): 5 header hadir di `/`, `/login`, `/create`, `/api/auth/providers`; `POST /api/auth/signin/google` → 302 `accounts.google.com`; `POST /api/modules/generate` → 200 (10 section, `8,2 dtk`); Chrome mencatat **0 pelanggaran CSP** & **0 error JS** di 5 halaman termasuk klik tombol Google OAuth | **PASS** | Commit `56b430a` |
| F4-R04 | Metadata `<title>` unik per halaman, `src/app/robots.ts`, `src/app/sitemap.ts` | TDD RED→GREEN lulus (`4` tes baru); **110/110** tes, `tsc` 0, 0 lint baru, `build` 0 (`30/30` halaman statis). 14/14 file HTML statis punya `<title>` unik; `robots.txt` & `sitemap.xml` terbentuk valid | **PASS** | Commit `da154c5` |
| F4-R07 | Analisis + implementasi Opsi A setelah persetujuan user (ID kanonik tunggal, upsert aman per `user_id`, sinkronisasi `moduleRecordFromCloud` ke `row.id`, deduplikasi & `rebindModuleRecordId`) | Disetujui user lalu diimplementasikan TDD RED→GREEN (`9` tes baru); **123/123** tes, `tsc` 0, `eslint` 0, build `30/30` exit 0 | **PASS** | Commit R-07 & `19a92ac` (copy bebas AI/teknis) |

---

## 3. Temuan Baru (Berdasarkan Tingkat Keparahan)

### Sedang

1. **REV-01 (`src/lib/ai/modul-normalize.ts:78-80`) — Guard `normalizeModulAjarData` pada input `null`/non-objek & field string `informasiUmum`:**
   - **Masalah:** `const next = { ...input }` mengasumsikan `input` selalu plain object; field string pada `informasiUmum` dan `lembarPengesahan` belum dilewatkan `aiValueToText()`.
   - **Skenario gagal:** Jika `localStorage` rusak (`null`/string) atau AI mengisi objek di salah satu field `informasiUmum`, render editor bisa gagal atau melempar React #31.
   - **Saran:** Tambahkan guard `if (!isRecord(input))` dengan fallback struktur kosong, dan normalisasi seluruh field teks di `informasiUmum` & `lembarPengesahan`.

2. **REV-02 (`src/app/api/modules/generate/route.ts:403` & `src/app/api/modules/route.ts:118-125`) — Ketidakcocokan `kodeModel` untuk Cooperative Learning (`"CL"` vs `"cooperative"`):**
   - **Masalah:** `generate` mengisi `kodeModel` dari `chosenModel.singkatan` (`"CL"` untuk Cooperative Learning, terkonfirmasi live di Fase 3B `MOD-COOP`), padahal `schema/modulin_schema.sql:40,491` mendefinisikan `learning_models.kode = 'cooperative'`.
   - **Skenario gagal:** Saat modul Cooperative Learning disimpan lewat `POST /api/modules`, lookup `.eq("kode", "cl")` tidak menemukan baris sehingga kolom `model_id` menjadi `null`.
   - **Saran:** Petakan lookup `learning_models.kode` memakai `id`/alias kanonik (`cl` → `cooperative`, `dl` → `discovery`, `il` → `inquiry`), atau simpan `chosenModel.id` saat lookup DB.

3. **REV-03 (`src/app/(dashboard)/editor/page.tsx:188-199` & `src/app/(dashboard)/lkpd/create/WizardClient.tsx:69`) — Normalisasi hanya menyentuh `modulin_active_structured`, belum `modulin_history_v2`:**
   - **Masalah:** Membuka modul lama yang korup di `/editor` memperbaiki `modulin_active_structured`, tetapi salinan di `modulin_history_v2` tetap korup. Wizard LKPD "Dari Modul Ajar" membaca langsung `loadModuleRecords()` dari `modulin_history_v2`.
   - **Skenario gagal:** Modul lawas dengan `tujuan` berbentuk objek tetap gagal lolos `isStructuredModulAjar` saat dipilih di `/lkpd/create`.
   - **Saran:** Panggil `normalizeModulAjarData` saat memuat record di `loadModuleRecords()` / `moduleRecordFromCloud()`.

4. **REV-04 (`src/app/(dashboard)/editor/page.tsx:257-269` & `src/lib/storage/history.ts:184-189`) — Akar R-07 (duplikasi cloud & ID lokal ≠ ID cloud):**
   - Dibahas lengkap beserta usulan desain di Bagian 4 (R-07).

### Rendah

5. **NEW-01 (`src/app/layout.tsx:56` & `public/icons/icon-192.png`) — `GET /icons/icon-192.png` membalas HTTP 404 di production:**
   - **Masalah:** `<link rel="apple-touch-icon" href="/icons/icon-192.png" />` merujuk file yang tidak ada di `public/icons/`, menimbulkan 404 di tab Network/Console pada halaman dashboard & editor.
   - **Saran:** Sediakan aset `public/icons/icon-192.png` (dan cek path di `public/manifest.json`) atau arahkan ke `/modulin-icon-only.png` / `/icon.png`.

6. **REV-05 (`src/lib/ai/modul-normalize.ts:114-146`) — Entri kosong `{}` pada `kegiatanPembelajaran.inti` dan `asesmen.rubrik` tidak disaring:**
   - **Masalah:** `inti: [{}]` tetap memiliki `length === 1` sehingga lolos `findModulContentIssues`.
   - **Saran:** Filter elemen `inti` yang seluruh field teksnya kosong dan elemen `rubrik` tanpa `aspek` & `kriteria`.

7. **REV-06 (`src/app/api/modules/export/docx/route.ts:17-24` & `src/app/api/modules/[id]/route.ts:85`) — Validasi payload longgar:**
   - **Masalah:** `export/docx` hanya mengecek `!rawData.informasiUmum` (bukan plain object); `PUT /api/modules/[id]` belum membungkus `req.json()` dalam `try/catch` (JSON rusak membalas 500 bukan 400).
   - **Saran:** Tambah guard plain object di `export/docx` dan `try/catch` → `400` di `PUT /api/modules/[id]`.

8. **REV-07 (`src/app/login/page.tsx:222-226`) — Flag `modulin_logged_in` diset sebelum `signIn("google")` selesai:**
   - **Masalah:** Jika pengguna membatalkan popup/redirect Google OAuth, `localStorage.modulin_logged_in` tetap `"true"`.
   - **Saran:** Hapus penetapan `modulin_logged_in` sebelum redirect Google dan andalkan sesi NextAuth sebagai sumber kebenaran.

### Info

9. **NEW-02 (Prosa AI pada CL-01 PjBL):** Metadata model & badge UI sudah 100% akurat (`Project-Based Learning` / `PjBL`), namun 1 kalimat prosa di Refleksi Guru #3 sempat menyebut "PBL". Tidak berdampak fungsional; dapat diperhalus di prompt bila diperlukan.

---

## 4. Daftar Perubahan di Branch `fix/sisa-temuan-testing`

> Branch **`fix/sisa-temuan-testing`** dibuat dari `main` (`4a15e35`) dan **belum di-push** menunggu persetujuan.

| Urutan | Commit | Item | Ringkasan Perubahan & Berkas |
|---|---|---|---|
| 1 | `e90bff4` | **R-01** | Tambah helper `isDemoAccountIdentity` & `resolveCloudSaveErrorMessage` (`src/lib/modul/cloud-save-message.ts`), hubungkan ke `handleSaveToCloud` (`src/app/(dashboard)/editor/page.tsx`) + 6 tes (`tests/assesmen/cloud-save-message.test.mjs`). |
| 2 | `0f98e35` | **R-02** | Tambah validator form & penerjemah error Supabase (`src/lib/auth/login-validation.ts`), hubungkan + `noValidate` di `src/app/login/page.tsx` + 5 tes (`tests/assesmen/login-validation.test.mjs`). |
| 3 | `5c425fa` | **R-11** | Tambah `resolveModuleDbFields` (`src/lib/modul/module-db-fields.ts`), tambah `bab?`/`topik?` pada `StructuredModulAjarData["informasiUmum"]` (`src/types/modul.ts`), teruskan dari `modules/generate/route.ts` & `create/page.tsx`, pakai di `POST /api/modules` (`src/app/api/modules/route.ts`) + 5 tes (`tests/assesmen/module-db-fields.test.mjs`). |
| 4 | `56b430a` | **R-03** | Tambah `buildContentSecurityPolicy` & `buildSecurityHeaders` (`src/lib/security/headers.ts`), aktifkan `async headers()` di `next.config.ts` untuk `/:path*` + 4 tes (`tests/assesmen/security-headers.test.mjs`). |
| 5 | `da154c5` | **R-04** | Tambah `src/lib/seo/metadata.ts`, `src/app/robots.ts`, `src/app/sitemap.ts`, update `src/app/layout.tsx` (`title.template`), tambah metadata pada 3 server page (`kebijakan-privasi`, `syarat-ketentuan`, `riwayat`) + 10 layout metadata tipis untuk halaman client + 4 tes (`tests/assesmen/seo-metadata.test.mjs`). |

### Analisis & Usulan Desain R-07 (Tidak Diimplementasikan Tanpa Persetujuan)

- **Akar Masalah:**
  1. Saat modul dibuat di klien, `saveModuleRecord()` (`src/lib/storage/history.ts:59-60`) membuat UUID lokal `L` dan menyimpannya ke `record.id` sekaligus `structuredData.id` di `localStorage.modulin_history_v2`.
  2. `POST /api/modules` (`src/app/api/modules/route.ts:141-160`) membiarkan Postgres membuat UUID baru `C` untuk kolom `modules.id`, sementara payload `structured_data` di DB tetap menyimpan `structured_data.id = L`.
  3. Saat `/riwayat` memuat daftar cloud, `moduleRecordFromCloud()` (`src/lib/storage/history.ts:184-189`) memprioritaskan `data.id` (`L`) di atas `row.id` (`C`). Akibatnya, membuka modul dari `/riwayat` menetapkan `modulin_active_id = L` → menekan **Simpan** mengirim `PUT /api/modules/<L>` → `404 NOT_FOUND` → fallback `POST /api/modules` **menciptakan salinan cloud baru `C2`**. Karena `modulin_history_v2` tidak diperbarui ke `C2`, membuka ulang dari `/riwayat` akan terus membuat salinan ganda, dan modul cloud tanpa `data.id` muncul dua kali di `/riwayat`.
- **Opsi A (Direkomendasikan — ID Kanonik Tunggal + Upsert Aman per User):**
  1. `POST /api/modules` menerima UUID v4 valid opsional dari `structuredData.id` (atau `body.id`).
  2. Server memeriksa tabel `modules` untuk `id` tersebut:
     - Jika **belum ada**: `INSERT` dengan `id = clientUuid` sehingga `modules.id === structuredData.id === record.id`.
     - Jika **sudah ada milik `user_id` yang sama**: lakukan `UPDATE` idempoten (mencegah baris duplikat).
     - Jika **milik `user_id` lain**: abaikan ID klien dan biarkan DB membuat UUID baru (mencegah bentrok/IDOR).
  3. Ubah `moduleRecordFromCloud()` (`src/lib/storage/history.ts:184`) agar selalu menjadikan `row.id` sebagai `record.id` kanonik dan menyamakan `data.id = row.id`.
  4. Tambahkan `rebindModuleRecordId(oldId, cloudId)` di `history.ts` dan panggil di `editor/page.tsx` serta `create/page.tsx` begitu `POST /api/modules` mengembalikan `module.id` yang berbeda (migrasi mulus bagi modul lokal lama yang sudah terlanjur dibuat sebelum patch).
- **Opsi B (Alternatif — Properti `cloudId` Terpisah di `ModuleRecord`):**
  - Tambahkan field `cloudId?: string` pada `ModuleRecord` di `localStorage` dan cocokkan di `mergeModuleRecords` tanpa mengubah perilaku insert `POST /api/modules`. Perubahan backend minimal, tetapi tetap menyimpan dua identitas berbeda yang lebih rentan sinkronisasi terhadap referensi LKPD ("Dari Modul Ajar") dan Asesmen ("Dari Pustaka").

---

## 5. Checklist Akhir Sebelum Uji Coba

- [ ] **Verifikasi OAuth Consent Screen Google (`R-10`):** Di Google Cloud Console → *APIs & Services* → *OAuth consent screen*, pastikan Publishing status = **In production** (atau semua alamat email guru peserta telah ditambahkan ke *Test users*) agar peserta tidak terkena *"Access blocked"*.
- [ ] **Kesiapan Kuota AI (`R-06`):**
  - Pastikan billing/tier Gemini aktif atau kuota Groq ditingkatkan (Groq free tier `openai/gpt-oss-120b` punya batas ~8.000 TPM ≈ 2 modul/menit; saat Fase 3 Gemini sering 429 dan Groq menopang 100% failover).
  - Cek env `GROQ_MODELS`, `ASSESMEN_BATCH_CONCURRENCY=2`, serta bila peserta memakai 1 akun bersama pertimbangkan sementara `ASSESMEN_MAX_IN_FLIGHT_PER_USER` & `ASSESMEN_RATE_LIMIT_PER_HOUR`.
  - Koordinasikan saat sesi sosialisasi agar peserta tidak menekan tombol *Generate* secara serentak pada detik yang sama.
- [ ] **Keputusan Deploy Branch `fix/sisa-temuan-testing`:** Tinjau diff 5 commit (`R-01, R-02, R-11, R-03, R-04`) dan setujui merge/push bila ingin fitur keamanan (CSP/header), validasi login ID, pesan Akun Demo, mapping DB `judul_bab/topik`, dan SEO aktif di production sebelum sosialisasi. *(Jika di-deploy, lakukan 1 kali uji cepat login Google & generate di `https://modulin-ai.my.id` setelah Vercel Ready.)*
- [ ] **Keputusan R-07:** Konfirmasi apakah Opsi A disetujui untuk dikerjakan pada iterasi berikutnya (bukan blocker hari H karena fallback `404 → POST` sudah mencegah error 500).
- [ ] **Rotasi API Key Setelah Uji Coba:** Setelah acara sosialisasi/uji coba selesai, lakukan rotasi kunci (`GEMINI_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`) di masing-masing dashboard provider lalu perbarui di Vercel Environment Variables & `.env.local` sebagai praktik kebersihan keamanan pasca-demo.
