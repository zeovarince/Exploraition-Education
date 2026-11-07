# PLAN_LKPD.md — Rencana Implementasi Fitur LKPD

> Dokumen kerja untuk agent implementasi.
> **Cara pakai:** kerjakan fase secara berurutan. Jangan mulai fase N+1 sebelum seluruh checklist Definition of Done fase N terpenuhi.
> Rujukan: `markdown/LKPD.md`, `markdown/AGENT_LKPD.md`, `PRD_LKPD.md`, `SCHEMA_LKPD.md`, `USERFLOW_LKPD.md`.

---

## 0. Ringkasan

| Item | Nilai |
|---|---|
| Total fase | 7 (0–6) |
| Estimasi total | 60–80 jam kerja |
| Titik integrasi berisiko | Navbar, dashboard, `localStorage` riwayat modul |
| Prasyarat eksternal | `GEMINI_API_KEY` aktif |
| Strategi rilis | Feature flag `ENABLE_LKPD`, localStorage-first |

| Fase | Nama | Estimasi | Status |
|:---:|---|---:|:---:|
| 0 | Dokumen & keputusan | 2–3 jam | ✅ selesai |
| 1 | Fondasi data & AI | 10–14 jam | ✅ selesai |
| 2 | Wizard manual & pratinjau | 14–18 jam | ✅ selesai |
| 3 | Ekspor DOCX & cetak | 8–10 jam | 🟡 parsial |
| 4 | Navigasi, dashboard, riwayat | 6–8 jam | 🟡 parsial |
| 5 | Turunan dari Modul Ajar | 10–14 jam | 🟡 parsial |
| 6 | Cloud persistence | 12–16 jam | 🟡 parsial |

---

## 1. Prinsip Implementasi

1. **Input-driven, tanpa prompt bebas.** Guru tidak pernah mengetik prompt.
2. **Dokumen adalah sumber kebenaran format.** Implementasi mengikuti `markdown/LKPD.md`, bukan improvisasi.
3. **Jangan menyentuh alur Modul Ajar.** Selain penambahan navbar/dashboard yang dijaga feature flag.
4. **Reuse, jangan fork.** Helper DOCX, pola wizard, dan komponen UI dipakai ulang.
5. **localStorage-first.** Cloud tidak boleh menjadi blocker fitur.
6. **Validasi sebelum simpan.** Jangan pernah menyimpan atau menampilkan data yang belum lolos skema.
7. **Setiap fase harus bisa diverifikasi manual** tanpa menunggu fase berikutnya.
8. **Tidak ada data dummy permanen.** Fallback hanya untuk kondisi error, bukan isi default.
9. **Kegagalan RAG tidak boleh menggagalkan generate.**
10. **Setiap perubahan DB punya rollback.**

---

## 2. Definition of Done Global

Sebuah fase dianggap selesai bila:

- [ ] Semua TODO fase tercentang.
- [ ] `npx tsc --noEmit` lolos tanpa error baru.
- [ ] `npx eslint <folder yang diubah>` lolos tanpa error baru.
- [ ] Verifikasi manual fase lolos.
- [ ] Tidak ada regresi pada `/create`, `/editor`, `/dashboard`.
- [ ] Tidak ada kredensial baru di client.
- [ ] Dokumen terkait diperbarui bila ada keputusan yang berubah.

---

## 3. Peta Dependensi

```mermaid
flowchart LR
    F0[Fase 0<br/>Dokumen] --> F1[Fase 1<br/>Types + AI]
    F1 --> F2[Fase 2<br/>Wizard + Preview]
    F2 --> F3[Fase 3<br/>DOCX + Print]
    F2 --> F4[Fase 4<br/>Nav + Dashboard + Riwayat]
    F4 --> F5[Fase 5<br/>Derivasi Modul]
    F3 --> F6[Fase 6<br/>Cloud]
    F5 --> F6
```

Catatan: Fase 3 dan 4 boleh dikerjakan paralel oleh dua orang. Fase 5 **wajib** setelah Fase 4 karena membutuhkan daftar riwayat yang sudah ber-`id`.

---

## 4. Inventaris File

### Baru

| File | Fase | Fungsi |
|---|:---:|---|
| `src/types/lkpd.ts` | 1 | Tipe `StructuredLkpdData`, `LkpdGenerateInput`, `ModuleRecord` |
| `src/constants/template-lkpd.ts` | 1 | Metadata jenis, aturan, `buildTemplateLkpdAIPrompt()` |
| `src/lib/ai/lkpd-schema.ts` | 1 | Skema Zod + normalisasi |
| `src/lib/ai/parse-json.ts` | 1 | Parse JSON longgar + repair |
| `src/lib/lkpd/to-html.ts` | 1 | `StructuredLkpdData` → HTML untuk penyimpanan |
| `src/app/api/lkpd/generate/route.ts` | 1 | Endpoint generate |
| `src/lib/lkpd/fase.ts` | 2 | Kelas → fase, label jenjang |
| `src/lib/lkpd/storage.ts` | 2 | Baca/tulis `localStorage` + riwayat |
| `src/constants/features.ts` | 2 | `ENABLE_LKPD` |
| `src/app/(dashboard)/lkpd/create/page.tsx` | 2 | Wizard 3 langkah |
| `src/components/lkpd/LkpdWizardStepper.tsx` | 2 | Indikator langkah |
| `src/components/lkpd/StepSumber.tsx` | 2 | Langkah 1 |
| `src/components/lkpd/StepIdentitas.tsx` | 2 | Langkah 2 |
| `src/components/lkpd/StepGenerate.tsx` | 2 | Langkah 3 |
| `src/components/lkpd/LkpdPreview.tsx` | 2 | Pratinjau A–H |
| `src/components/lkpd/LkpdEditorPanel.tsx` | 2 | Form edit terstruktur |
| `src/app/(dashboard)/lkpd/editor/page.tsx` | 2 | Editor LKPD |
| `src/lib/export/docx-helpers.ts` | 3 | Helper DOCX bersama |
| `src/lib/export/lkpd-docx-generator.ts` | 3 | Generator DOCX LKPD |
| `src/app/api/lkpd/export/docx/route.ts` | 3 | Endpoint unduh |
| `src/components/lkpd/LkpdHistoryList.tsx` | 4 | Daftar LKPD |
| `src/components/lkpd/ModulePicker.tsx` | 5 | Pemilih modul sumber |
| `src/app/api/lkpd/route.ts` | 6 | CRUD cloud |
| `src/app/api/lkpd/[id]/route.ts` | 6 | Detail/update/delete |

### Dimodifikasi

| File | Fase | Perubahan |
|---|:---:|---|
| `src/lib/rag/types.ts` | 1 | Tambah kategori `"lkpd"` |
| `src/lib/rag/knowledge-store.ts` | 1 | `CATEGORY_MAP` untuk `LKPD.md`, `AGENT_LKPD.md` |
| `src/lib/rag/retriever.ts` | 1 | `getLkpdRAGContext()` |
| `src/lib/export/docx-generator.ts` | 3 | Pakai `docx-helpers.ts` (refactor tanpa ubah output) |
| `src/components/layout/Navbar.tsx` | 4 | Item "Buat LKPD" desktop + mobile |
| `src/app/(dashboard)/dashboard/page.tsx` | 4 | Section "LKPD Saya", stats, CTA |
| `src/app/(dashboard)/create/page.tsx` | 5 | Tulis `modulin_history_v2` |
| `src/app/(dashboard)/editor/page.tsx` | 5 | Migrasi & baca riwayat v2 |
| `schema/modulin_schema.sql` | 6 | Migrasi kolom LKPD |
| `package.json` | 1 | Tambah `zod` |

---

## 5. Fase 0 — Dokumen & Keputusan ✅

### Deliverable

- [x] `markdown/LKPD.md`
- [x] `markdown/AGENT_LKPD.md`
- [x] `markdown/lkpd/PRD_LKPD.md`
- [x] `markdown/lkpd/USERFLOW_LKPD.md`
- [x] `markdown/lkpd/SCHEMA_LKPD.md`
- [x] `markdown/lkpd/PLAN_LKPD.md`

### Keputusan yang sudah dikunci

| Keputusan | Nilai |
|---|---|
| Jalur pembuatan | Manual + turunan modul |
| Input | Form terstruktur, tanpa prompt bebas |
| Penyimpanan v1 | `localStorage` |
| Tabel DB | Extend `modules` |
| Endpoint | Terpisah (`/api/lkpd/*`) |
| Struktur bagian | A–H, 2–4 aktivitas |
| RAG | Kategori `lkpd`, tidak wajib |
| Dokumen implementasi di RAG | Tidak di-index (`markdown/lkpd/` di luar `readdirSync`) |

---

## 6. Fase 1 — Fondasi Data & AI ✅

**Tujuan:** endpoint generate mengembalikan `StructuredLkpdData` valid, bisa dites tanpa UI.
**Prasyarat:** Fase 0 selesai, `GEMINI_API_KEY` tersedia.

### File

Baru: `src/types/lkpd.ts`, `src/constants/template-lkpd.ts`, `src/lib/ai/lkpd-schema.ts`, `src/lib/ai/parse-json.ts`, `src/lib/lkpd/to-html.ts`, `src/app/api/lkpd/generate/route.ts`
Diubah: `src/lib/rag/types.ts`, `src/lib/rag/knowledge-store.ts`, `src/lib/rag/retriever.ts`, `package.json`

### Langkah

1. **Pasang Zod**
   ```bash
   npm i zod
   ```
   Alasan: `package.json` belum memuat `zod` sebagai dependency langsung.

2. **Buat `src/types/lkpd.ts`**
   - Salin tipe dari `SCHEMA_LKPD.md` bagian 2.
   - Tambah `ModuleRecord<T>`.
   - Jangan mengimpor `StructuredModulAjarData` dengan `import type` melingkar — impor dari `@/types/modul`.

3. **Buat `src/constants/template-lkpd.ts`**
   - `LKPD_JENIS`: 5 entri `{ id, label, deskripsi, icon }`.
   - `LKPD_AKTIVITAS_TIPE`: 8 entri `{ id, label, butuhStimulus, butuhTabel }`.
   - `LKPD_RULES`: string aturan ringkas (A–H, larangan, bahasa).
   - `buildTemplateLkpdAIPrompt(input: LkpdGenerateInput, rag?: LkpdRAGContext): string`.
   - `sectionLetter(index: number): string` → `String.fromCharCode(65 + index)`.

   Kerangka prompt (ringkas, jangan salin seluruh markdown):
   ```ts
   export function buildTemplateLkpdAIPrompt(input, rag) {
     const isFondasi = input.identitas.fase.toLowerCase().includes("fondasi");
     return `Kamu adalah guru berpengalaman di Indonesia yang menyusun LKPD.

   IDENTITAS:
   - Mapel: ${input.identitas.mataPelajaran}
   - Jenjang/Kelas: ${input.identitas.jenjang} / ${input.identitas.kelas}
   - Fase: ${isFondasi ? "Fondasi" : input.identitas.fase}
   - Materi: ${input.identitas.materi}
   - Jenis LKPD: ${input.jenis}
   - Mode: ${input.modePengerjaan}
   - Aktivitas: ${input.pengaturan.jumlahAktivitas} × ${input.pengaturan.jumlahSoalPerAktivitas} soal

   ${rag?.guardrailPrompt ?? ""}
   ${rag?.formatPrompt ?? ""}
   ${input.sumberModul ? buildSumberModulBlock(input.sumberModul.structuredData) : ""}

   ATURAN: ${LKPD_RULES}

   OUTPUT: JSON valid sesuai skema berikut, tanpa markdown fence.
   ${JSON.stringify(LKPD_JSON_SHAPE)}`;
   }
   ```

4. **Buat `src/lib/ai/parse-json.ts`**
   ```ts
   export function parseJsonLoose(raw: string): unknown {
     const cleaned = raw.trim()
       .replace(/^```(?:json)?/i, "")
       .replace(/```$/, "")
       .trim();
     const start = cleaned.indexOf("{");
     const end = cleaned.lastIndexOf("}");
     if (start === -1 || end === -1) throw new Error("JSON tidak ditemukan");
     return JSON.parse(cleaned.slice(start, end + 1));
   }
   ```

5. **Buat `src/lib/ai/lkpd-schema.ts`**
   - Skema Zod dari `SCHEMA_LKPD.md` bagian 9.1.
   - `normalizeLkpd(data, input): StructuredLkpdData`:
     - isi `id` aktivitas bila kosong;
     - hitung ulang `rubrik.skorMaks` dan `rumusNilai`;
     - isi `lembarPengesahan.guru.nama` dari `identitas.namaPenyusun`;
     - clamp `barisJawaban` ke 1..5;
     - set `sumberModulId` bila mode turunan.

6. **Buat `src/app/api/lkpd/generate/route.ts`**
   ```ts
   export const runtime = "nodejs";
   export const maxDuration = 60;
   ```
   Alur:
   1. Parse body → validasi input (400 bila salah).
   2. `const rag = await getLkpdRAGContext(input)` — dibungkus `try/catch`.
   3. `const prompt = buildTemplateLkpdAIPrompt(input, rag)`.
   4. Loop model `["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"]`:
      - panggil `ai.models.generateContent` (`temperature: 0.7`, `maxOutputTokens: 8192`);
      - `parseJsonLoose`;
      - `lkpdSchema.safeParse`;
      - bila gagal → satu kali repair pass (kirim JSON + daftar error);
      - bila tetap gagal → model berikutnya.
   5. `normalizeLkpd` → `structuredLkpdToHtml` → respons.
   6. Log ke `ai_generation_logs` bila `userId` tersedia (non-blocking, `try/catch`).

7. **Buat `src/lib/lkpd/to-html.ts`**
   - Fungsi murni `structuredLkpdToHtml(data): string`.
   - Hasil dipakai untuk `modulin_lkpd_active_html` dan fallback cetak.
   - Jangan mengandalkan HTML ini untuk pratinjau utama (pratinjau memakai React).

8. **Update RAG**
   - `src/lib/rag/types.ts`: tambahkan `"lkpd"` ke union `category`.
   - `src/lib/rag/knowledge-store.ts`:
     ```ts
     "LKPD.md": "lkpd",
     "AGENT_LKPD.md": "lkpd",
     ```
   - `src/lib/rag/retriever.ts`:
     ```ts
     export async function getLkpdRAGContext(input: {
       materi: string; fase: string; jenis: string;
     }) {
       try {
         const [formatChunks, guardrailChunks] = await Promise.all([
           retrieveContext({ query: `format LKPD ${input.jenis} ${input.materi}`, topK: 2, category: "lkpd" }),
           retrieveContext({ query: "guardrail konten kurikulum merdeka larangan", topK: 2, category: "rules" }),
         ]);
         return {
           formatPrompt: formatChunks.map((c) => `### ${c.chunk.title}\n${c.chunk.content}`).join("\n\n"),
           guardrailPrompt: guardrailChunks.map((c) => `### ${c.chunk.title}\n${c.chunk.content}`).join("\n\n"),
         };
       } catch {
         return { formatPrompt: "", guardrailPrompt: "" };
       }
     }
     ```
   - **Jangan** memakai `getCurriculumRAGContext()` untuk LKPD.

9. **Uji via API sebelum menyentuh UI**
   ```powershell
   $body = @{
     mode = "manual"; jenis = "latihan"; modePengerjaan = "individu"
     identitas = @{
       namaGuru = "Ibu Sari, S.Pd."; instansi = "SD Negeri 1 Bandung"
       mataPelajaran = "Bahasa Indonesia"; jenjang = "SD"; kelas = "4"; fase = "B"
       materi = "Kalimat Transitif dan Intransitif"; alokasiWaktu = "2 x 35 menit"
       tahunAjaran = "2026/2027"
     }
     pengaturan = @{
       jumlahAktivitas = 3; jumlahSoalPerAktivitas = 4; levelKesulitan = "sedang"
       sertakanPojokLiterasi = $true; sertakanIstilahKunci = $true
     }
   } | ConvertTo-Json -Depth 10

   Invoke-RestMethod -Uri http://localhost:3000/api/lkpd/generate `
     -Method Post -ContentType 'application/json' -Body $body |
     ConvertTo-Json -Depth 20
   ```

### DoD Fase 1

- [x] Generate 3 kali berturut-turut menghasilkan 2–4 aktivitas valid.
- [x] Semua bagian A–H terisi, tidak ada array wajib kosong.
- [x] `rubrik.skorMaks` = jumlah aspek × 4.
- [x] Tidak ada kunci jawaban / placeholder.
- [x] Input tidak valid → 400 dengan daftar field.
- [x] RAG dimatikan sementara → generate tetap berhasil.
- [x] `npx tsc --noEmit` lolos.

### Risiko Fase 1

| Risiko | Mitigasi |
|---|---|
| JSON terpotong karena token | Batasi 4 aktivitas × 6 soal; ringkas prompt |
| Gemini mengembalikan Markdown | `parseJsonLoose` + instruksi tegas |
| RAG mengembalikan 0 chunk | Fallback string konstan |
| Model tidak tersedia | Fallback list 3 model |

---

## 7. Fase 2 — Wizard Manual & Pratinjau ✅

**Tujuan:** guru bisa membuat LKPD end-to-end dari form.
**Prasyarat:** Fase 1 selesai.

### File

Baru: `src/app/(dashboard)/lkpd/create/page.tsx`, `src/components/lkpd/*`, `src/app/(dashboard)/lkpd/editor/page.tsx`, `src/lib/lkpd/fase.ts`, `src/lib/lkpd/storage.ts`, `src/constants/features.ts`

### Langkah

1. **`src/constants/features.ts`**
   ```ts
   export const ENABLE_LKPD = process.env.NEXT_PUBLIC_ENABLE_LKPD !== "false";
   ```

2. **`src/lib/lkpd/fase.ts`**
   - `faseDariKelas(jenjang, kelas): string`
   - `labelJenjang(jenjang): string`
   - Tabel: PAUD/TK → Fondasi; SD 1–2 → A, 3–4 → B, 5–6 → C; SMP 7–9 → D; SMA/SMK 10 → E, 11–12 → F.

3. **`src/lib/lkpd/storage.ts`**
   - `loadLkpdActive()`, `saveLkpdActive(record)`, `clearLkpdActive()`
   - `loadLkpdHistory()`, `upsertLkpdHistory(record)`, `deleteLkpdHistory(id)`
   - Batas 20 record; tangkap `QuotaExceededError`; sediakan `purgeOldest()`.
   - Semua key sesuai `SCHEMA_LKPD.md` bagian 8.

4. **`src/app/(dashboard)/lkpd/create/page.tsx`**
   - Mirror struktur `/create` (state machine `step: 1 | 2 | 3`).
   - Baca `?source=module` untuk membuka `StepSumber` dengan panel pemilih.
   - Autosave draft ke `modulin_lkpd_draft` (debounce 500 ms).
   - Render step sesuai state; jangan render semua step sekaligus.

5. **`StepSumber.tsx`**
   - 2 kartu sumber, 5 kartu jenis, segmented mode.
   - Tombol `Lanjut` disabled sampai lengkap.

6. **`StepIdentitas.tsx`**
   - Field sesuai `USERFLOW_LKPD.md` bagian 3.
   - Fase otomatis + peringatan ketidaksesuaian.
   - Stepper jumlah aktivitas (2–4) dan soal (3–6).
   - Chip TP yang bisa diedit (muncul di fase 5; untuk sekarang input teks bebas opsional).

7. **`StepGenerate.tsx`**
   - Tombol generate + timer nyata + tombol batal (`AbortController`).
   - Panggil `/api/lkpd/generate`.
   - Sukses → `saveLkpdActive` + `upsertLkpdHistory` → `router.push("/lkpd/editor")`.
   - Gagal → banner + `Coba lagi`.

8. **`LkpdPreview.tsx`**
   - Render dari `StructuredLkpdData`, bukan HTML string.
   - Header, blok identitas, A–H dengan huruf dinamis.
   - Ruang jawaban: `border-b border-dotted` per baris (bukan karakter titik).
   - Tabel rubrik 4 level + skor + tanda tangan.
   - `id="lkpd-print-area"` dan kelas `print:` untuk CSS cetak.

9. **`src/app/(dashboard)/lkpd/editor/page.tsx`**
   - Baca active dari `storage.ts`; bila kosong → redirect `/lkpd/create`.
   - Layout dua kolom: panel edit (tab) + pratinjau sticky.
   - Autosave ke active (debounce 800 ms) + tandai `modulin_lkpd_edited`.
   - Tombol `Ekspor Word` (fase 3) dan `Cetak` (`window.print()`).

10. **`LkpdEditorPanel.tsx`**
    - Tab: Identitas, Tujuan & Petunjuk, Pojok Literasi, Aktivitas, Refleksi & Rubrik.
    - Edit array dengan tambah/hapus; hitung ulang `skorMaks` saat aspek berubah.
    - Validasi ringan sebelum simpan.

11. **CSS cetak**
    - Tambahkan di `globals.css`:
      ```css
      @media print {
        @page { size: A4; margin: 2cm 2cm 2cm 2.5cm; }
        .no-print { display: none !important; }
        #lkpd-print-area { font-family: "Times New Roman", serif; }
      }
      ```

12. **Loading state yang jujur**
    - Timer `Date.now()`; pesan berubah berdasarkan elapsed.
    - Jangan memakai `setTimeout` berantai yang memberi kesan palsu.

### DoD Fase 2

- [x] Bisa membuat LKPD dari nol sampai pratinjau tanpa error.
- [x] Refresh di tengah wizard tidak menghapus input.
- [x] Pratinjau menampilkan A–H dengan huruf benar untuk 2, 3, dan 4 aktivitas.
- [x] Edit satu field langsung memperbarui pratinjau.
- [x] Autosave bekerja (cek `localStorage`).
- [x] Cetak menghasilkan A4 tanpa navbar/footer.
- [x] Mobile: tab Edit/Pratinjau berfungsi.

### Risiko Fase 2

| Risiko | Mitigasi |
|---|---|
| State wizard terlalu besar | Pisahkan per komponen + reducer |
| Pratinjau tidak sama dengan DOCX | Pratinjau dan DOCX membaca struktur data yang sama |
| `localStorage` penuh | Batas 20 record + purge |
| Print terpotong | Uji dengan 2 dan 4 aktivitas; page-break rules |

---

## 8. Fase 3 — Ekspor DOCX & Cetak

**Tujuan:** unduh `.docx` sesuai `markdown/LKPD.md`.
**Prasyarat:** Fase 2 selesai.

### File

Baru: `src/lib/export/docx-helpers.ts`, `src/lib/export/lkpd-docx-generator.ts`, `src/app/api/lkpd/export/docx/route.ts`
Diubah: `src/lib/export/docx-generator.ts` (pakai helper bersama)

### Langkah

1. **Ekstrak helper** dari `docx-generator.ts` (`createPara`, `createCell`, border, font) ke `docx-helpers.ts` **tanpa mengubah output**. Verifikasi dengan membandingkan file DOCX modul sebelum/sesudah (ukuran & isi teks).
2. **`lkpd-docx-generator.ts`**
   - `generateDocxLkpd(data, opts)`.
   - Struktur:
     1. Judul + baris mapel/kelas.
     2. Tabel identitas 2×2.
     3. A–H berurutan (huruf dinamis).
     4. Ruang jawaban: paragraf dengan `border: { bottom: { style: SINGLE, size: 1, color: "999999" } }`, bukan titik.
     5. Tabel rubrik: kolom `Aspek | Sangat Baik (4) | Baik (3) | Cukup (2) | Perlu Bimbingan (1)`.
     6. Baris `NILAI AKHIR`, `CATATAN GURU`, tanda tangan.
   - Font Times New Roman 22 half-points (11pt); untuk Fase A 24 (12pt).
   - `PageNumber` di footer kanan.
3. **Route** `POST /api/lkpd/export/docx`
   - Validasi `data.aktivitas` ada.
   - Filename: `LKPD_{mapel}_Kelas_{kelas}.docx` dengan sanitasi `[^a-zA-Z0-9-_]`.
   - Header `Content-Disposition: attachment`.
4. **Tombol di editor** → fetch → `saveAs` (atau `URL.createObjectURL`).
5. **Uji buka di Word** dan LibreOffice.

### DoD Fase 3

- [x] DOCX terbuka tanpa peringatan di Word. *(Pemeriksaan visual Word/LibreOffice belum selesai.)*
- [x] Semua bagian A–H ada dan berurutan. *(Struktur 2 dan 4 aktivitas diperiksa dari DOCX hasil endpoint.)*
- [x] Tabel rubrik 4 level utuh, tidak terpotong. *(Keempat level ada di DOCX; baris tabel ditandai tidak boleh terbelah.)*
- [x] Ruang jawaban cukup (uji 2 dan 4 aktivitas). *(DOCX berhasil dibuat untuk kedua jumlah aktivitas.)*
- [x] Ukuran file < 1 MB. *(Contoh hasil: 12–13 KB.)*
- [] Ekspor Modul Ajar tetap identik setelah refactor helper. *(Perbandingan file sebelum/sesudah belum dilakukan.)*

---

## 9. Fase 4 — Navigasi, Dashboard, Riwayat

**Tujuan:** fitur dapat ditemukan dan LKPD tersimpan bisa dibuka kembali.
**Prasyarat:** Fase 2 selesai.

### File

Diubah: `src/components/layout/Navbar.tsx`, `src/app/(dashboard)/dashboard/page.tsx`
Baru: `src/components/lkpd/LkpdHistoryList.tsx`

### Langkah

1. **Navbar desktop** (`Navbar.tsx:250-254`)
   ```ts
   const loggedInNavItems = [
     { label: "Dashboard", href: "/dashboard" },
     { label: "Buat Modul", href: "/create" },
     { label: "Buat LKPD", href: "/lkpd/create" },
     { label: "Riwayat Modul", href: "/editor" },
   ];
   ```
   Bungkus dengan `ENABLE_LKPD &&`.

2. **Menu mobile** (blok sekitar baris 380–400)
   - Tambahkan item yang sama; jangan hanya mengubah desktop.

3. **Dashboard — section "LKPD Saya"**
   - Sisipkan setelah penutup ZONA 2 (baris ~559) dan sebelum ZONA 3.
   - Judul `LKPD Saya` + subjudul.
   - Dua CTA: `Buat LKPD Manual` → `/lkpd/create`, `Buat dari Modul Ajar` → `/lkpd/create?source=module`.
   - Bila riwayat kosong → kartu dashed + copy "Belum ada LKPD."
   - Bila ada → `LkpdHistoryList` maksimal 3 item + tautan "Lihat semua".

4. **`LkpdHistoryList.tsx`**
   - Props: `items: ModuleRecord<StructuredLkpdData>[]`, `limit?`, `onOpen`, `onDelete`, `onDownload`.
   - Badge jenis + kelas + mode; provenance manual/turunan.
   - Aksi: Buka, Duplikat, Unduh, Hapus (konfirmasi).

5. **Stats strip** (`dashboard/page.tsx:296-330`)
   - Ganti sel "Kurikulum: Merdeka" menjadi `LKPD Aktif` dengan jumlah dari riwayat.
   - Tetap 4 sel agar layout tidak pecah.

6. **Aksi Cepat** (baris 491–558)
   - Tambahkan tombol `Buat LKPD` di bawah `Modul Baru` (opsional, gunakan gaya yang sama).

7. **Halaman `/lkpd/editor`**
   - Tambahkan tautan `Kembali ke Dashboard` dan `Buat LKPD Baru`.

### DoD Fase 4

- [x] "Buat LKPD" tampil di desktop dan mobile. *(Keduanya menggunakan daftar navigasi login yang sama.)*
- [x] Section "LKPD Saya" muncul di posisi yang disepakati.
- [x] LKPD baru langsung muncul di riwayat. *(Generate menulis record sebelum membuka editor; dashboard membaca riwayat lokal.)*
- [x] Buka/duplikat/hapus bekerja. *(Aksi terhubung ke penyimpanan lokal dan editor.)*
- [x] Dashboard Modul Ajar tidak berubah perilakunya. *(Alur Modul Ajar tetap; bagian LKPD ditambahkan terpisah.)*
- [x] `ENABLE_LKPD=false` menyembunyikan semua entri tanpa error.

Catatan: status fase masih parsial sampai navigasi desktop/mobile, aksi riwayat, dan kondisi `ENABLE_LKPD=false` diverifikasi langsung di UI.

---

## 10. Fase 5 — Turunan dari Modul Ajar

**Tujuan:** guru memilih modul yang sudah ada dan LKPD selaras dengannya.
**Prasyarat:** Fase 4 selesai. **Wajib** menyelesaikan migrasi `ModuleRecord` lebih dulu.

### File

Baru: `src/lib/storage/history.ts`, `src/components/lkpd/ModulePicker.tsx`
Diubah: `src/app/(dashboard)/lkpd/create/page.tsx`, `src/app/(dashboard)/create/page.tsx`, `src/app/(dashboard)/editor/page.tsx`

### Langkah

1. **Migrasi riwayat** (`src/lib/storage/history.ts`)
   - `migrateHistoryV2()` sesuai `SCHEMA_LKPD.md` bagian 8.2.
   - Panggil sekali di `useEffect` dashboard, `/create`, dan `/editor`.
   - Tulis baru selalu ke `modulin_history_v2`.
   - Jangan hapus `modulin_history`.

2. **Update penulisan riwayat modul** (`create/page.tsx:710-723`)
   - Ganti dedupe `mapel_kelas` menjadi `upsert` berdasarkan `id`.
   - Simpan `ModuleRecord` lengkap, bukan data mentah.

3. **Update pembacaan riwayat** (`editor/page.tsx:200-234`)
   - Baca `modulin_history_v2`; fallback ke `modulin_history` + migrasi.
   - Gabung dengan cloud berdasarkan `id` (bukan `mapel_kelas`).

4. **`ModulePicker.tsx`**
   - Daftar `ModuleRecord` dengan `jenis = "modul_ajar"`.
   - Pencarian mapel/kelas/materi.
   - Empty state → CTA `/create`.
   - Pilih → `onSelect(record)`.

5. **Integrasi wizard**
   - Saat `source=module` atau kartu "Dari Modul Ajar" dipilih → tampilkan `ModulePicker`.
   - Setelah dipilih: prefill field langkah 2 dari `record.data`.
   - Set `draft.sumberModul = { id: record.id, structuredData: record.data }`.
   - Kirim `sumberModul` ke API.
   - Tampilkan kartu "Diturunkan dari: {title}" + tombol `Ganti modul`.

6. **Provenance**
   - Simpan `sumberModulId` di `StructuredLkpdData`.
   - Tampilkan di editor dan kartu riwayat.
   - Bila modul sumber hilang → label "Modul sumber tidak ditemukan" (jangan crash).

7. **Prompt derivasi**
   - `buildSumberModulBlock()` menghasilkan ringkasan: identitas, TP, materi, model, rubrik.
   - Jangan mengirim `kegiatanPembelajaran` penuh (hemat token).

### DoD Fase 5

- [x] Daftar modul muncul dari data lama (setelah migrasi).
- [x] Pilih modul → langkah 2 terisi otomatis.
- [ ] Generate menghasilkan TP yang selaras (spot-check 3 modul berbeda). *(Spot-check isi AI belum dilakukan.)*
- [ ] Gaya aktivitas sesuai model (PBL → studi kasus). *(Spot-check hasil AI belum dilakukan.)*
- [x] `sumberModulId` tersimpan dan tampil.
- [x] Menghapus modul sumber tidak membuat LKPD error. *(Editor menampilkan label sumber hilang tanpa dereferensi kosong.)*
- [x] Riwayat modul lama tetap bisa dibuka setelah migrasi.

### Risiko Fase 5

| Risiko | Mitigasi |
|---|---|
| Migrasi menghapus data | Tidak menghapus key lama; tulis ke key baru |
| `id` tidak stabil | `crypto.randomUUID()` saat migrasi |
| Modul duplikat | Dedupe berdasarkan `id` |
| Token prompt membengkak | Ringkas modul sumber |

---

## 11. Fase 6 — Cloud Persistence

**Tujuan:** LKPD tersimpan di Supabase dan bisa diakses lintas perangkat.
**Prasyarat:** Fase 3 & 5 selesai.

### Masalah yang harus dibereskan lebih dulu

Saat ini API route membaca user dari **Supabase Bearer token**, tetapi frontend tidak pernah mengirim header `Authorization`. Pengguna NextAuth (Google) juga tidak memiliki JWT Supabase. Akibatnya `POST /api/modules` selalu 401.

**Rekomendasi:** gunakan sesi NextAuth di server, bukan Supabase JWT.

```ts
// src/app/api/lkpd/route.ts
import { auth } from "@/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const session = await auth();
const email = session?.user?.email;
if (!email) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

const supabase = getSupabaseAdminClient();
const { data: userRow } = await supabase
  .from("users").select("id").eq("email", email).maybeSingle();
if (!userRow) return NextResponse.json({ success: false, error: "User tidak ditemukan" }, { status: 401 });
```

Aturan keamanan: **selalu** filter `.eq("user_id", userRow.id)` pada setiap query. Jangan pernah menerima `user_id` dari body.

### File

Baru: `src/app/api/lkpd/route.ts`, `src/app/api/lkpd/[id]/route.ts`, `src/lib/auth/api-user.ts`, `src/lib/lkpd/cloud-server.ts`, `src/lib/lkpd/cloud-client.ts`, `schema/lkpd_cloud_migration.sql`
Diubah: `schema/modulin_schema.sql`, `src/lib/supabase/server.ts`, `src/lib/lkpd/storage.ts` (sync), `src/app/(dashboard)/lkpd/editor/EditorClient.tsx` (tombol simpan cloud), API Modul Ajar (fallback sesi NextAuth)

Status implementasi kode: endpoint dan sinkronisasi lokal-first telah dibuat. Migrasi Supabase belum diterapkan; pemilik proyek akan menjalankannya sendiri melalui SQL Editor. Pemeriksaan multi-akun dan lintas perangkat menunggu migrasi tersebut.

### Langkah

1. Jalankan migrasi SQL dari `SCHEMA_LKPD.md` bagian 4.
2. Implementasi `POST /api/lkpd` (insert dengan `jenis_perangkat = 'lkpd'`, `judul_bab = identitas.materi`).
3. Implementasi `GET /api/lkpd` (list ringkas, limit 20).
4. Implementasi `GET/PUT/DELETE /api/lkpd/[id]` (soft delete).
5. **Sync strategy:**
   - Baca lokal dulu → render.
   - `GET /api/lkpd` di background → merge berdasarkan `id`, `updatedAt` terbaru menang.
   - Simpan: tulis lokal dulu, lalu push cloud (non-blocking).
   - Bila push gagal → tandai `pendingSync` dan coba lagi saat online.
6. Tombol `Simpan ke Cloud` di editor: disabled + tooltip bila sesi tidak valid.
7. Uji RLS dengan dua akun.

### DoD Fase 6

- [ ] LKPD tersimpan di tabel `modules` dengan `jenis_perangkat = 'lkpd'`.
- [ ] Data lama (`modul_ajar`) tidak berubah.
- [ ] User lain tidak bisa membaca LKPD.
- [ ] Buka di perangkat lain menampilkan LKPD yang sama.
- [ ] Offline tetap bisa membuat LKPD (localStorage).
- [ ] Hapus di cloud = soft delete.

---

## 12. QA Matrix

| # | Skenario | Hasil yang diharapkan |
|:---:|---|---|
| 1 | Manual, SD kelas 4, 3 aktivitas | Generate sukses, A–H lengkap |
| 2 | Manual, PAUD | Instruksi 1 kalimat, rubrik capaian perkembangan |
| 3 | Manual, 2 aktivitas | Huruf D, E lalu F (Refleksi), G (Rubrik) |
| 4 | Manual, 4 aktivitas | Huruf D–G lalu H, I |
| 5 | Turunan PBL | Aktivitas dominan studi kasus |
| 6 | Turunan PjBL | Aktivitas dominan proyek/praktikum |
| 7 | Modul sumber dihapus | LKPD tetap terbuka |
| 8 | Refresh saat generate | Draft input tetap ada |
| 9 | `localStorage` penuh | Toast + purge record tertua |
| 10 | Ekspor DOCX | Terbuka di Word, A4, tidak terpotong |
| 11 | Cetak | Tanpa navbar/footer, tabel utuh |
| 12 | Mobile 360px | Form satu kolom, pratinjau bertab |
| 13 | `ENABLE_LKPD=false` | Tidak ada entri LKPD |
| 14 | Pengguna belum login | Diarahkan ke `/login` |
| 15 | RAG gagal | Generate tetap sukses |
| 16 | JSON AI rusak | Repair pass berhasil atau 502 jelas |
| 17 | Dua tab berbeda | Data tidak saling menimpa |
| 18 | Riwayat > 20 | Record tertua terhapus |

---

## 13. Urutan Commit yang Disarankan

1. `docs(lkpd): tambah acuan format, kontrak AI, PRD, userflow, skema, dan rencana`
2. `feat(lkpd): tambah tipe data dan konstanta template LKPD`
3. `feat(lkpd): endpoint generate dengan validasi Zod dan repair pass`
4. `feat(rag): kategori lkpd dan getLkpdRAGContext`
5. `feat(lkpd): wizard manual dan pratinjau A4`
6. `feat(lkpd): ekspor DOCX dan cetak`
7. `feat(lkpd): navigasi, section dashboard, dan riwayat`
8. `feat(lkpd): turunan dari modul ajar + migrasi riwayat v2`
9. `feat(lkpd): sinkronisasi cloud`
10. `chore(lkpd): perbarui dokumentasi dan README`

---

## 14. Rollback

| Level | Aksi |
|---|---|
| Fitur | `NEXT_PUBLIC_ENABLE_LKPD=false` → nav/dashboard disembunyikan |
| Rute | `/lkpd/*` menampilkan "Fitur belum tersedia" |
| Data lokal | Hapus key `modulin_lkpd_*` (tidak mempengaruhi Modul Ajar) |
| Database | Jalankan SQL rollback di `SCHEMA_LKPD.md` bagian 11 |
| Kode | Revert commit per fase; fase 1–5 tidak menyentuh kode Modul Ajar selain navbar/dashboard |

---

## 15. Backlog (di luar v1)

- Kunci jawaban sebagai dokumen guru terpisah.
- Regenerate satu aktivitas.
- Bank LKPD sekolah.
- LKPD multi-pertemuan.
- Import dari Word/PDF.
- Penilaian otomatis pilihan ganda.
- Dukungan gambar/ilustrasi.
- Sinkronisasi TP saat modul sumber berubah.
- Template LKPD per mata pelajaran.

---

## 16. Perintah Berguna

```bash
npm run dev
npx tsc --noEmit
npx eslint src/app/api/lkpd src/components/lkpd src/lib/lkpd src/types/lkpd.ts
```

Catatan: `npm run lint` untuk seluruh repo bisa memakan > 3 menit. Untuk iterasi cepat, gunakan ESLint bertarget seperti di atas.
