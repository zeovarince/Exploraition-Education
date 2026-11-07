# SCHEMA_LKPD.md — Skema Data & API LKPD

> Dokumen ini mengunci tipe TypeScript, perubahan database, kontrak API, dan skema `localStorage` untuk fitur LKPD.
> Implementasi tipe: `src/types/lkpd.ts`. Skema database: `schema/modulin_schema.sql` (migrasi baru).

---

## 1. Prinsip

1. **Reuse tabel `modules`.** LKPD adalah perangkat ajar, jadi berada di tabel yang sama dengan `jenis_perangkat = 'lkpd'`. Tidak perlu tabel baru untuk v1.
2. **Satu sumber kebenaran payload:** `structured_data` (JSONB). `html_content` hanya untuk preview/cetak cepat.
3. **Tidak mengubah API Modul Ajar.** Endpoint LKPD terpisah agar tidak ada regresi pada `/api/modules`.
4. **`localStorage` dulu, cloud kemudian.** Fitur harus tetap jalan tanpa auth.
5. **Semua perubahan DB harus punya rollback** dan kompatibel dengan data lama (default `modul_ajar`).

---

## 2. TypeScript Types

File: `src/types/lkpd.ts`

```ts
import type { StructuredModulAjarData } from "@/types/modul";

export type LkpdJenis =
  | "latihan"
  | "praktikum"
  | "proyek"
  | "studi_kasus"
  | "asesmen_formatif";

export type LkpdModePengerjaan = "individu" | "kelompok";
export type LkpdLevelKesulitan = "dasar" | "sedang" | "tinggi";
export type LkpdSumberMode = "manual" | "dari_modul";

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
  barisJawaban?: number;
}

export interface LkpdTabel {
  kolom: string[];
  baris: string[][];
  barisKosongTambahan?: number;
}

export interface LkpdAktivitas {
  id: string;
  judul: string;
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
    guru: { nama: string; nip: string; jabatan?: string };
  };
  sumberModulId?: string;
  createdAt?: string;
}

export interface LkpdGenerateInput {
  mode: LkpdSumberMode;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identitas: {
    namaGuru: string;
    instansi: string;
    mataPelajaran: string;
    jenjang: string;
    kelas: string;
    fase: string;
    materi: string;
    subMateri?: string;
    alokasiWaktu?: string;
    tahunAjaran: string;
  };
  pengaturan: {
    jumlahAktivitas: number;
    jumlahSoalPerAktivitas: number;
    levelKesulitan: LkpdLevelKesulitan;
    sertakanPojokLiterasi: boolean;
    sertakanIstilahKunci: boolean;
  };
  sumberModul?: {
    id?: string;
    structuredData: StructuredModulAjarData;
  };
}
```

### 2.1 `ModuleRecord` — pembungkus riwayat

Diperlukan agar riwayat punya identitas stabil (masalah saat ini: `modulin_history` menyimpan data mentah tanpa `id` dan di-dedupe per `mapel_kelas`).

```ts
export interface ModuleRecord<T = StructuredModulAjarData | StructuredLkpdData> {
  id: string;                       // uuid
  jenis: "modul_ajar" | "lkpd";
  title: string;
  mapel: string;
  kelas: string;
  fase: string;
  materi: string;
  updatedAt: string;                // ISO 8601
  sumberModulId?: string;
  pendingSync?: boolean;             // true bila perubahan lokal menunggu cloud
  cloudOwnerEmail?: string;          // hanya penanda lokal; tidak dikirim ke API
  data: T;
}
```

---

## 3. Pilihan Penyimpanan Database

| Aspek | Opsi A: extend `modules` *(dipilih)* | Opsi B: tabel `lkpd` terpisah |
|---|---|---|
| Reuse RLS | Ya, otomatis | Perlu policy baru |
| Reuse API list/CRUD | Sebagian | Duplikasi |
| Query "semua perangkat ajar" | Satu query | UNION |
| Risiko regresi | Rendah (kolom baru nullable/default) | Sedang (tabel & route baru) |
| Fleksibilitas skema LKPD | Cukup (`structured_data` JSONB) | Tinggi |
| Kompleksitas migrasi | Rendah | Sedang |

**Keputusan: Opsi A.** LKPD dan Modul Ajar adalah dua jenis perangkat ajar dengan siklus hidup yang sama (draft → generated → edited → final → archived).

---

## 4. Migrasi Database

Tambahkan ke `schema/modulin_schema.sql` (blok baru di akhir file) dan jalankan di Supabase SQL Editor.

```sql
-- =============================================================================
-- 12. DUKUNGAN LKPD PADA TABEL MODULES
-- =============================================================================

ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS jenis_perangkat text NOT NULL DEFAULT 'modul_ajar'
    CHECK (jenis_perangkat IN ('modul_ajar', 'lkpd'));

ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS lkpd_jenis text
    CHECK (lkpd_jenis IS NULL OR lkpd_jenis IN (
      'latihan', 'praktikum', 'proyek', 'studi_kasus', 'asesmen_formatif'
    ));

ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS mode_pengerjaan text
    CHECK (mode_pengerjaan IS NULL OR mode_pengerjaan IN ('individu', 'kelompok'));

ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS source_module_id uuid
    REFERENCES modules (id) ON DELETE SET NULL;
ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS lkpd_client_updated_at timestamptz;

COMMENT ON COLUMN modules.jenis_perangkat
  IS 'Jenis perangkat ajar: modul_ajar (default) atau lkpd.';
COMMENT ON COLUMN modules.lkpd_jenis
  IS 'Sub-jenis LKPD. NULL untuk modul ajar.';
COMMENT ON COLUMN modules.mode_pengerjaan
  IS 'Individu atau kelompok. NULL untuk modul ajar.';
COMMENT ON COLUMN modules.source_module_id
  IS 'Modul ajar asal bila LKPD diturunkan dari modul. NULL bila manual.';
COMMENT ON COLUMN modules.lkpd_client_updated_at
  IS 'Waktu perubahan LKPD dari perangkat klien untuk merge lintas perangkat.';

-- Backfill data lama (idempoten)
UPDATE modules
SET jenis_perangkat = 'modul_ajar'
WHERE jenis_perangkat IS NULL;

-- Index untuk daftar perangkat per jenis
CREATE INDEX IF NOT EXISTS idx_modules_user_jenis
  ON modules (user_id, jenis_perangkat, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_modules_source_module
  ON modules (source_module_id)
  WHERE source_module_id IS NOT NULL;
```

Catatan penting saat insert LKPD:

- `judul_bab` **NOT NULL** → isi dengan `identitas.materi`.
- `tahun_ajaran` **NOT NULL** → isi `identitas.tahunPenyusunan`.
- `subject_id` dan `model_id` boleh `NULL` (opsional).
- `phase_id` diisi bila fase ditemukan di `curriculum_phases`.
- `structured_data` = `StructuredLkpdData`.
- `jenis_perangkat = 'lkpd'`.

### 4.1 `module_sections`

Untuk v1, LKPD **tidak** menulis ke `module_sections`. Alasan:

- `SECTION_DEFS` di `src/app/api/modules/route.ts` hardcoded 10 komponen Modul Ajar.
- Preview LKPD dirender langsung dari `structured_data` (deterministik).
- Per-section regenerate belum masuk scope.

Bila nanti dibutuhkan (fase lanjutan), gunakan `jenis_section` berawalan `lkpd_`:

```text
lkpd_tujuan | lkpd_petunjuk | lkpd_literasi | lkpd_aktivitas_1 | ...
lkpd_refleksi | lkpd_rubrik | lkpd_pengesahan
```

Tidak perlu ALTER TABLE karena `jenis_section` bertipe `text` tanpa `CHECK`.

---

## 5. Integritas `source_module_id`

Aturan yang **tidak** bisa dijaga RLS, harus dicek di API:

1. Modul sumber harus `jenis_perangkat = 'modul_ajar'`.
2. Modul sumber harus milik `user_id` yang sama.
3. Modul sumber tidak boleh `deleted_at IS NOT NULL` saat dibuat.
4. Bila modul sumber dihapus, `ON DELETE SET NULL` menjaga LKPD tetap valid.
5. Mapel/kelas LKPD boleh berbeda dari modul sumber, tetapi API mengembalikan `warnings[]`.

Contoh respons dengan peringatan:

```json
{
  "success": true,
  "data": { "...": "StructuredLkpdData" },
  "warnings": [
    "Kelas LKPD (5) berbeda dari modul sumber (4)."
  ]
}
```

---

## 6. RLS

Tidak ada tabel baru, sehingga policy yang ada tetap berlaku:

- `modules_select_own`
- `modules_insert_own`
- `modules_update_own`
- `modules_delete_own`

Tambahan yang disarankan agar query per jenis efisien dan aman:

```sql
-- Pastikan policy select tetap memfilter user
-- (tidak perlu policy baru, hanya verifikasi)
SELECT polname, pg_get_expr(polqual, polrelid)
FROM pg_policy
WHERE polrelid = 'modules'::regclass;
```

Verifikasi manual:

```sql
-- Sebagai user A, harus 0 baris
SELECT count(*) FROM modules
WHERE jenis_perangkat = 'lkpd'
  AND user_id <> auth.uid();
```

---

## 7. Kontrak API

### 7.1 `POST /api/lkpd/generate`

Request:

```json
{
  "mode": "manual",
  "jenis": "latihan",
  "modePengerjaan": "individu",
  "identitas": {
    "namaGuru": "Ibu Sari, S.Pd.",
    "instansi": "SD Negeri 1 Bandung",
    "mataPelajaran": "Bahasa Indonesia",
    "jenjang": "SD",
    "kelas": "4",
    "fase": "B",
    "materi": "Kalimat Transitif dan Intransitif",
    "subMateri": "",
    "alokasiWaktu": "2 x 35 menit",
    "tahunAjaran": "2026/2027"
  },
  "pengaturan": {
    "jumlahAktivitas": 3,
    "jumlahSoalPerAktivitas": 4,
    "levelKesulitan": "sedang",
    "sertakanPojokLiterasi": true,
    "sertakanIstilahKunci": true
  }
}
```

Response sukses (200):

```json
{
  "success": true,
  "structuredData": { "...": "StructuredLkpdData" },
  "htmlContent": "<h2>A. Tujuan Pembelajaran</h2>...",
  "durasiMs": 14200,
  "warnings": []
}
```

Response gagal:

| Status | Kondisi | Body |
|---|---|---|
| 400 | Input tidak valid | `{ success:false, error, fields:[...] }` |
| 429 | Rate limit | `{ success:false, error }` |
| 502 | AI gagal setelah retry | `{ success:false, error, detail:[...] }` |
| 500 | Exception server | `{ success:false, error }` |

### 7.2 `POST /api/lkpd` — simpan

Request:

```json
{
  "structuredData": { "...": "StructuredLkpdData" },
  "htmlContent": "<h2>...</h2>",
  "title": "LKPD Bahasa Indonesia — Kalimat Transitif",
  "status": "generated",
  "sourceModuleId": "uuid-atau-null"
}
```

Response (201):

```json
{ "success": true, "module": { "id": "uuid", "jenis_perangkat": "lkpd" } }
```

Endpoint memetakan sesi NextAuth ke `users.id`, memvalidasi `structuredData`, dan selalu membatasi query dengan `user_id` dari sesi. `html_content` dibuat ulang di server; nilai HTML dari browser tidak dipercaya.

### 7.3 `GET /api/lkpd` — daftar

Query: `?limit=20&offset=0&q=kalimat`. Tambahkan `includeData=1` hanya untuk sinkronisasi perangkat; daftar biasa tetap ringkas.

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "title": "LKPD Bahasa Indonesia — Kalimat Transitif",
      "mapel": "Bahasa Indonesia",
      "kelas": "4",
      "jenis": "latihan",
      "modePengerjaan": "individu",
      "sourceModuleId": null,
      "updatedAt": "2026-11-07T10:00:00Z"
    }
  ],
  "total": 1
}
```

Catatan: daftar **tidak** mengembalikan `structured_data` penuh agar ringan.

### 7.4 `GET/PUT/DELETE /api/lkpd/[id]`

- `GET` → `{ success, module }` dengan `structured_data` lengkap.
- `PUT` → update `structured_data`, `html_content`, `status`, `title`; cek `user_id`.
- `DELETE` → soft delete (`deleted_at = now()`), bukan hard delete.

### 7.5 `POST /api/lkpd/export/docx`

Request:

```json
{ "data": { "...": "StructuredLkpdData" }, "schoolLogo": null }
```

Response: `application/vnd.openxmlformats-officedocument.wordprocessingml.document`

Filename: `LKPD_{mapel}_Kelas_{kelas}.docx` (sanitasi karakter non-alfanumerik).

---

## 8. Skema `localStorage`

### 8.1 Kunci aktif

| Key | Isi | Ukuran tipikal |
|---|---|---|
| `modulin_lkpd_active_id` | uuid record aktif | < 50 B |
| `modulin_lkpd_active_structured` | `StructuredLkpdData` | 20–60 KB |
| `modulin_lkpd_active_html` | HTML pratinjau | 10–40 KB |
| `modulin_lkpd_active_title` | string | < 100 B |
| `modulin_lkpd_exported` | `"true"` / `"false"` | < 10 B |
| `modulin_lkpd_edited` | `"true"` / `"false"` | < 10 B |
| `modulin_lkpd_history` | `ModuleRecord<StructuredLkpdData>[]` | 200 KB–1.2 MB |
| `modulin_lkpd_deleted_ids` | ID lokal yang menunggu soft delete cloud | < 5 KB |
| `modulin_lkpd_draft` | state wizard | < 5 KB |

Aturan:

- Riwayat maksimal **20** record.
- `html_content` **tidak** disimpan di riwayat (hanya di active) untuk menghemat kuota.
- Setiap penulisan dibungkus `try/catch` untuk `QuotaExceededError`; bila penuh, hapus record tertua lalu coba lagi sekali.
- Semua key diberi prefix `modulin_lkpd_` agar tidak bertabrakan dengan Modul Ajar.
- `pendingSync` menandai perubahan lokal yang belum terunggah; hapus lokal disimpan sebagai tombstone sampai cloud mengonfirmasi soft delete.
- `cloudOwnerEmail` hanya metadata lokal agar riwayat dari akun lain tidak otomatis diunggah ke akun yang sedang masuk.

### 8.2 Migrasi riwayat modul

Masalah saat ini:

```ts
// src/app/(dashboard)/create/page.tsx:712-720
const currentHistory = JSON.parse(localStorage.getItem("modulin_history") || "[]");
const titleKey = `${mapel}_${kelas}`;         // rawan tabrakan
const updatedHistory = [structuredData, ...filtered].slice(0, 30);
```

Data lama tidak punya `id`, sehingga tidak bisa dirujuk oleh `sourceModuleId`.

Migrasi (jalankan sekali di `useEffect` dashboard/editor):

```ts
function migrateHistoryV2(): ModuleRecord[] {
  const legacy = JSON.parse(localStorage.getItem("modulin_history") || "[]");
  const existing = JSON.parse(localStorage.getItem("modulin_history_v2") || "[]");
  if (existing.length > 0) return existing;

  const migrated: ModuleRecord[] = legacy.map((data: any) => ({
    id: crypto.randomUUID(),
    jenis: "modul_ajar",
    title: `Modul Ajar ${data?.informasiUmum?.mataPelajaran || ""} Kelas ${data?.informasiUmum?.kelas || ""}`.trim(),
    mapel: data?.informasiUmum?.mataPelajaran || "",
    kelas: data?.informasiUmum?.kelas || "",
    fase: data?.informasiUmum?.fase || "",
    materi: data?.materiAlatBahan?.materiUtama || "",
    updatedAt: new Date().toISOString(),
    data,
  }));

  localStorage.setItem("modulin_history_v2", JSON.stringify(migrated));
  return migrated;
}
```

Ketentuan:

- `modulin_history` **tidak dihapus** (read-only fallback).
- Setelah migrasi, semua penulisan baru memakai `modulin_history_v2`.
- Dedupe berdasarkan `id`, bukan `mapel_kelas`.
- Batas 30 record untuk modul ajar.

### 8.3 Contoh `ModuleRecord` LKPD

```json
{
  "id": "8f14e45f-ceea-467f-a1c0-1b2c3d4e5f60",
  "jenis": "lkpd",
  "title": "LKPD Bahasa Indonesia — Kalimat Transitif",
  "mapel": "Bahasa Indonesia",
  "kelas": "4",
  "fase": "B",
  "materi": "Kalimat Transitif dan Intransitif",
  "updatedAt": "2026-11-07T10:00:00.000Z",
  "sumberModulId": "b3a1c2d4-...",
  "data": { "...": "StructuredLkpdData" }
}
```

---

## 9. Validasi

### 9.1 Skema Zod (server)

```ts
const lkpdSchema = z.object({
  jenis: z.enum(["latihan", "praktikum", "proyek", "studi_kasus", "asesmen_formatif"]),
  modePengerjaan: z.enum(["individu", "kelompok"]),
  identitas: z.object({
    namaPenyusun: z.string().min(3),
    namaInstitusi: z.string().min(3),
    mataPelajaran: z.string().min(2),
    jenjang: z.string().min(2),
    fase: z.string().min(1),
    kelas: z.string().min(1),
    materi: z.string().min(3),
    alokasiWaktu: z.string().min(3),
    tahunPenyusunan: z.string().min(4),
  }),
  tujuanPembelajaran: z.array(z.string().min(10)).min(2).max(4),
  petunjukBelajar: z.array(z.string().min(5)).min(4).max(6),
  pojokLiterasi: z.object({
    judul: z.string().min(3),
    paragraf: z.array(z.string().min(20)).min(2).max(4),
    contoh: z.array(z.object({ teks: z.string().min(5) })).min(1).max(3),
  }),
  aktivitas: z.array(aktivitasSchema).min(2).max(4),
  refleksi: z.object({
    pernyataan: z.array(z.string().min(10)).min(3).max(5),
    skala: z.array(z.string()).min(2).max(3),
  }),
  rubrik: z.object({
    aspek: z.array(rubrikAspekSchema).min(3).max(5),
  }),
});
```

### 9.2 Aturan semantik (setelah Zod)

| Aturan | Aksi bila gagal |
|---|---|
| `rubrik.skorMaks === aspek.length * 4` | Hitung ulang otomatis |
| `rubrik.rumusNilai` memuat `skorMaks` | Hitung ulang otomatis |
| Setiap aktivitas punya `pertanyaan` atau `tabel` | Tolak → repair |
| `praktikum` punya `alatBahan` dan `langkahKerja` | Tolak → repair |
| `pilihan_ganda` punya `opsi` 3–5 | Tolak → repair |
| Tidak ada string berisi `TODO`/`Lorem ipsum` | Tolak → repair |
| `barisJawaban` di 1..5 | Clamp otomatis |

---

## 10. Kompatibilitas & Versioning

- `StructuredLkpdData` diberi versi implisit lewat `jenis` + struktur. Bila berubah drastis, tambahkan `schemaVersion: number` (opsional, default 1).
- Data lama tanpa `jenis_perangkat` otomatis dianggap `modul_ajar`.
- API `/api/lkpd` wajib menolak payload dengan `jenis` tidak dikenal (400), bukan menyimpannya.

---

## 11. Rollback

### Database

```sql
DROP INDEX IF EXISTS idx_modules_source_module;
DROP INDEX IF EXISTS idx_modules_user_jenis;

ALTER TABLE modules DROP COLUMN IF EXISTS source_module_id;
ALTER TABLE modules DROP COLUMN IF EXISTS lkpd_client_updated_at;
ALTER TABLE modules DROP COLUMN IF EXISTS mode_pengerjaan;
ALTER TABLE modules DROP COLUMN IF EXISTS lkpd_jenis;
ALTER TABLE modules DROP COLUMN IF EXISTS jenis_perangkat;
```

Aman karena kolom baru tidak dipakai Modul Ajar. **Catatan:** data LKPD di `structured_data` tetap ada bila kolom dihapus, tetapi tidak bisa difilter.

### Aplikasi

- Set `ENABLE_LKPD = false` di `src/constants/features.ts` → nav dan section dashboard disembunyikan.
- Rute `/lkpd/*` tetap ada tetapi menampilkan halaman "Fitur belum tersedia".
- Tidak ada perubahan pada `/api/modules`, `/create`, atau `/editor`.

---

## 12. Checklist Migrasi

- [ ] Backup tabel `modules` (Supabase → Database → Backups).
- [ ] Jalankan `schema/lkpd_cloud_migration.sql` setelah backup.
- [ ] Verifikasi `SELECT jenis_perangkat, count(*) FROM modules GROUP BY 1;`
- [ ] Pastikan semua baris lama bernilai `modul_ajar`.
- [ ] Uji insert LKPD dengan `judul_bab` terisi.
- [ ] Uji RLS: user lain tidak bisa membaca LKPD.
- [ ] Uji `ON DELETE SET NULL` dengan menghapus modul sumber.
- [ ] Jalankan migrasi `localStorage` di browser dengan data lama.
- [ ] Pastikan `modulin_history` lama tetap terbaca.
