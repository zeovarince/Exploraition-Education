# USERFLOW_LKPD.md — Alur Penggunaan Fitur LKPD

> Dokumen ini menjelaskan alur dari sudut pandang guru. Rujukan requirement: `PRD_LKPD.md`. Rujukan format: `markdown/LKPD.md`.

---

## 1. Aktor & Titik Masuk

| Aktor | Titik masuk | Hasil |
|---|---|---|
| Guru | Navbar → **Buat LKPD** | Wizard LKPD |
| Guru | Dashboard → **LKPD Saya** → Buat LKPD Manual | Wizard langkah 1 |
| Guru | Dashboard → **Buat dari Modul Ajar** | Wizard langkah 1 dengan pemilih modul terbuka |
| Guru | Navbar → Riwayat → tab LKPD | Daftar LKPD tersimpan |

Semua rute berada di grup `(dashboard)` sehingga dilindungi `DashboardAuthGuard`.

---

## 2. Diagram Alur

### 2.1 Alur besar

```mermaid
flowchart TD
    A[Buka Modulin] --> B{Sudah login?}
    B -->|Tidak| C[Login]
    C --> D[Dashboard]
    B -->|Ya| D
    D --> E{Buat LKPD}
    E -->|Manual| F[Wizard Langkah 1: Sumber & Format]
    E -->|Dari Modul| G[Pilih Modul Ajar]
    G --> F
    F --> H[Wizard Langkah 2: Identitas & Konteks]
    H --> I[Wizard Langkah 3: Generate]
    I --> J{Berhasil?}
    J -->|Tidak| K[Pesan error + Coba lagi]
    K --> I
    J -->|Ya| L[Simpan ke localStorage]
    L --> M[Editor & Pratinjau LKPD]
    M --> N{ Aksi }
    N -->|Edit| M
    N -->|Ekspor Word| O[Unduh .docx]
    N -->|Cetak / PDF| P[Print dialog]
    N -->|Riwayat| Q[Daftar LKPD]
    Q --> M
```

### 2.2 Alur turunan modul

```mermaid
sequenceDiagram
    participant G as Guru
    participant FE as Wizard LKPD
    participant LS as localStorage / API
    participant API as /api/lkpd/generate
    participant AI as Gemini

    G->>FE: Pilih "Dari Modul Ajar"
    FE->>LS: Ambil daftar ModuleRecord (jenis=modul_ajar)
    LS-->>FE: Daftar modul (judul, mapel, kelas, tanggal)
    G->>FE: Pilih satu modul
    FE->>FE: Prefill mapel, jenjang, kelas, fase, materi, TP
    G->>FE: Periksa & sesuaikan, lalu Generate
    FE->>API: POST { mode:"dari_modul", identitas, pengaturan, sumberModul }
    API->>AI: Prompt + ringkasan modul sumber
    AI-->>API: StructuredLkpdData (JSON)
    API-->>FE: success + structuredData
    FE->>LS: Simpan active + history (sumberModulId)
    FE-->>G: Redirect ke editor & pratinjau
```

---

## 3. Flow A — Manual

### Langkah 1: Sumber & Format

**Tujuan:** menentukan bentuk LKPD sebelum mengisi data.

| Elemen | Kontrol | Wajib | Default |
|---|---|:---:|---|
| Sumber | 2 kartu: `Mulai dari nol` / `Dari Modul Ajar` | Ya | — |
| Jenis LKPD | 5 kartu: Latihan, Praktikum, Proyek, Studi Kasus, Asesmen Formatif | Ya | `latihan` |
| Mode pengerjaan | Segmented: Individu / Kelompok | Ya | `individu` |

Perilaku:

- Tombol `Lanjut` disabled sampai sumber dan jenis dipilih.
- Kartu menampilkan 1 baris deskripsi agar guru memahami perbedaan.
- Memilih `Dari Modul Ajar` membuka panel pemilih modul (lihat Flow B).
- Pilihan disimpan di `modulin_lkpd_draft` sehingga refresh tidak menghapus.

### Langkah 2: Identitas & Konteks

**Tujuan:** mengumpulkan data yang dipakai AI.

| Field | Tipe | Wajib | Validasi | Autofill (turunan) |
|---|---|:---:|---|---|
| Nama penyusun | text | Ya | ≥ 3 karakter | `informasiUmum.namaPenyusun` |
| Nama institusi | text | Ya | ≥ 3 karakter | `informasiUmum.namaInstitusi` |
| Mata pelajaran | text | Ya | ≥ 2 karakter | `informasiUmum.mataPelajaran` |
| Jenjang | select | Ya | PAUD/TK/SD/SMP/SMA/SMK | `informasiUmum.jenjangSekolah` |
| Kelas | text/select | Ya | 1–12 atau A/B (PAUD) | `informasiUmum.kelas` |
| Fase | select | Ya | Fondasi/A–F | `informasiUmum.fase` |
| Materi | text | Ya | ≥ 3 karakter | `materiAlatBahan.materiUtama` |
| Sub-materi | text | Tidak | — | `topik` |
| Alokasi waktu | text | Tidak | default `2 x 35 menit` | `informasiUmum.alokasiWaktu` |
| Tahun ajaran | text | Ya | format `YYYY/YYYY` | `informasiUmum.tahunPenyusunan` |
| Jumlah aktivitas | number/stepper | Ya | 2–4 | 3 |
| Jumlah soal per aktivitas | number/stepper | Ya | 3–6 | 4 |
| Level kesulitan | segmented | Ya | dasar/sedang/tinggi | sedang |
| Pojok Literasi | toggle | Ya | — | aktif |
| Istilah kunci | toggle | Ya | — | aktif |

Perilaku penting:

- **Fase terisi otomatis** saat kelas dipilih. Guru boleh menimpa, tetapi muncul peringatan halus bila tidak konsisten (mis. Kelas 4 + Fase D).
- Bila turunan modul, tampilkan **chip TP** yang bisa dihapus/ditambah (maks 4). Ini mencegah AI memakai TP yang tidak relevan.
- Menampilkan ringkasan kecil: "Akan dibuat: 3 aktivitas × 4 soal, mode individu".
- Tombol `Kembali` menyimpan draft; `Generate` disabled saat ada field wajib kosong.

### Langkah 3: Generate

**Tujuan:** membuat dan menyimpan draf.

Status yang ditampilkan (jujur, berbasis event):

| Fase | Teks | Sumber status |
|---|---|---|
| 0–3 s | "Menyiapkan konteks kurikulum…" | request terkirim |
| 3–12 s | "Menyusun tujuan dan aktivitas…" | estimasi |
| 12–25 s | "Menyusun rubrik dan refleksi…" | estimasi |
| > 25 s | "Masih memproses. Jangan tutup halaman." | estimasi |
| selesai | "LKPD siap ditinjau." | respons sukses |

Aturan:

- Timer berjalan nyata (bukan animasi palsu), dan tombol `Batalkan` tersedia.
- Bila guru menutup halaman saat proses, tidak ada data yang tersimpan separuh.
- Setelah sukses: simpan `modulin_lkpd_active_*`, tambahkan ke `modulin_lkpd_history`, lalu `router.push("/lkpd/editor")`.
- Setelah gagal: tetap di langkah 3, tampilkan pesan + tombol `Coba lagi` dan `Ubah input`.

---

## 4. Flow B — Turunan dari Modul Ajar

### 4.1 Pemilih modul

Ditampilkan sebagai panel di langkah 1 setelah memilih `Dari Modul Ajar`.

Isi setiap item:

```text
{mapel} · Kelas {kelas} · Fase {fase}
{materiUtama}
{jumlah TP} TP · {model} · diperbarui {tanggal}
```

Kontrol:

- Pencarian berdasarkan mapel, kelas, atau materi.
- Filter jenjang/kelas (opsional).
- Urut terbaru.
- Tombol `Buat modul dulu` menuju `/create` bila daftar kosong.

Sumber data:

1. `modulin_history_v2` (lokal) — diutamakan agar tetap jalan tanpa auth.
2. `GET /api/modules` (cloud) — hanya bila sesi valid; hasil digabung dan dedupe berdasarkan `id`.

### 4.2 Setelah modul dipilih

- Langkah 1 menampilkan kartu ringkas modul sumber + tombol `Ganti modul`.
- Langkah 2 terisi otomatis (lihat kolom Autofill).
- Muncul catatan: "LKPD akan disusun selaras dengan modul ini. Modul asli tidak berubah."
- Bila mapel/kelas diubah manual, tampilkan peringatan: "LKPD akan berbeda dari modul sumber."

### 4.3 Aturan konflik

| Situasi | Perilaku |
|---|---|
| Modul sumber tidak punya TP | Blok TP kosong + peringatan; guru wajib mengisi manual |
| Modul sumber beda kelas dengan form | Peringatan kuning, tidak memblokir |
| Modul sumber sudah dihapus | Tetap bisa membuka LKPD lama; label "Modul sumber tidak ditemukan" |
| Modul sumber diedit setelah LKPD dibuat | LKPD tidak berubah otomatis; tampilkan tombol `Sinkronkan TP` (fase lanjutan) |

---

## 5. Editor & Pratinjau

Rute: `/lkpd/editor`

### 5.1 Tata letak

```text
Desktop (≥ 1024px)
┌───────────────────────────────┬──────────────────────────┐
│ Panel Edit (60%)              │ Pratinjau LKPD (40%)     │
│ - Tab: Identitas              │ - Render A4              │
│ - Tab: Tujuan & Petunjuk      │ - Tombol Cetak           │
│ - Tab: Pojok Literasi         │                          │
│ - Tab: Aktivitas              │                          │
│ - Tab: Refleksi & Rubrik      │                          │
└───────────────────────────────┴──────────────────────────┘

Mobile (< 1024px): Tab "Edit" / "Pratinjau"
```

### 5.2 Aksi

| Aksi | Perilaku |
|---|---|
| Autosave | Debounce 800 ms ke `modulin_lkpd_active_structured` |
| `Simpan` | Simpan ke cloud bila sesi valid; jika tidak, tampilkan toast "Tersimpan di perangkat ini" |
| `Ekspor Word` | POST `/api/lkpd/export/docx` → unduh `.docx` |
| `Cetak / PDF` | `window.print()` dengan CSS `@media print` |
| `Duplikat` | Salin menjadi record baru dengan `id` baru |
| `Hapus` | Konfirmasi, hapus dari riwayat + `active`, arahkan ke dashboard |
| `Kembali ke wizard` | Buat LKPD baru (dengan konfirmasi bila ada perubahan) |

### 5.3 Perilaku edit

- Perubahan di panel edit langsung memperbarui pratinjau (satu sumber data).
- Menambah/menghapus aktivitas mengubah kode huruf bagian secara otomatis.
- Menghapus aspek rubrik menghitung ulang `skorMaks` dan `rumusNilai`.
- Validasi ringan: tidak boleh menyimpan aktivitas tanpa judul/instruksi.

---

## 6. Riwayat LKPD

Lokasi: section "LKPD Saya" di dashboard, dan tab `LKPD` di `/editor` (fase 4).

Setiap kartu menampilkan:

- Judul: `LKPD {mataPelajaran} — {materi}`
- Badge: jenis LKPD, kelas, mode pengerjaan
- Provenance: `Manual` atau `Dari modul: {judul modul}`
- Tanggal diperbarui
- Aksi: `Buka`, `Duplikat`, `Unduh`, `Hapus`

Aturan:

- Maksimal 20 record; yang tertua dilepas saat melebihi.
- Hapus meminta konfirmasi dan tidak bisa dibatalkan.
- Item tanpa `id` (data lama) dimigrasi otomatis saat pertama dibuka.

---

## 7. State Matrix

| State | Tampilan | Aksi tersedia |
|---|---|---|
| Empty (belum ada LKPD) | Kartu dashed + CTA ganda | Buat manual / dari modul |
| Draft (wizard belum lengkap) | Form + badge "Draf tersimpan" | Lanjut, reset |
| Loading generate | Progress + elapsed + Batalkan | Batalkan |
| Error validasi | Pesan per field | Perbaiki |
| Error jaringan | Banner + Coba lagi | Coba lagi |
| Error AI (502) | Banner + saran menyederhanakan materi | Coba lagi / Ubah input |
| Sukses | Pratinjau penuh | Edit, ekspor, cetak |
| Offline | Banner "Mode offline — data tersimpan di perangkat" | Edit, cetak; cloud disabled |
| Modul sumber hilang | Label peringatan di editor | Tetap edit/ekspor |

---

## 8. Pesan Error (copy)

| Kondisi | Pesan |
|---|---|
| Field wajib kosong | "Lengkapi {nama field} sebelum melanjutkan." |
| Materi terlalu pendek | "Materi minimal 3 karakter agar AI memahami topik." |
| Fase tidak konsisten | "Fase {fase} biasanya untuk kelas {rentang}. Periksa kembali." |
| Generate gagal (jaringan) | "Koneksi terputus. Periksa internet lalu coba lagi." |
| Generate gagal (AI) | "LKPD gagal disusun. Coba lagi, atau sederhanakan materi." |
| Kuota localStorage | "Penyimpanan perangkat penuh. Hapus beberapa riwayat LKPD lama." |
| Cloud tanpa sesi | "Masuk dengan akun untuk menyimpan ke cloud. Sementara ini tersimpan di perangkat." |
| Modul sumber hilang | "Modul sumber tidak ditemukan. LKPD tetap bisa diedit dan diekspor." |

---

## 9. Edge Cases

1. **Modul sumber dihapus saat wizard terbuka** → generate tetap jalan memakai data yang sudah dimuat; `sumberModulId` disimpan sebagai referensi lepas.
2. **Guru mengganti kelas setelah autofill** → TP tidak berubah otomatis; tampilkan saran "Tinjau TP".
3. **Dua tab membuka LKPD berbeda** → gunakan `storage` event; tab terakhir menang, tampilkan toast.
4. **Generate ditekan dua kali** → tombol disabled setelah klik pertama; server tetap idempoten per request.
5. **Refresh saat generate** → proses hilang; draft input tetap ada; tampilkan "Proses sebelumnya terhenti."
6. **Riwayat > 20** → record tertua dihapus, bukan yang sedang aktif.
7. **`localStorage` diblokir (mode privat)** → fallback ke state memori + banner peringatan.
8. **Cetak di mobile** → gunakan tampilan pratinjau penuh, sembunyikan panel edit.
9. **PAUD dipilih** → sembunyikan field "No. Presensi" pada pratinjau, ganti "Kelompok".
10. **Jenis `praktikum` tanpa alat/bahan** → validasi meminta minimal 1 alat dan 1 langkah kerja.

---

## 10. Mobile & Aksesibilitas

- Wizard satu kolom; stepper ringkas di atas.
- Target sentuh minimal 44 × 44 px.
- Semua input punya `<label>` eksplisit; error dihubungkan via `aria-describedby`.
- Fokus berpindah ke heading langkah saat pindah langkah.
- Pratinjau memakai skala 0.6–0.8 pada mobile, dengan tombol "Perbesar".
- Modal konfirmasi dapat ditutup dengan `Esc`.

---

## 11. Event Analitik (opsional, fase 6)

| Event | Properti |
|---|---|
| `lkpd_wizard_started` | `source`, `jenis`, `mode` |
| `lkpd_module_selected` | `module_id`, `mapel`, `kelas` |
| `lkpd_generate_success` | `durasi_ms`, `jumlah_aktivitas` |
| `lkpd_generate_failed` | `status_code`, `alasan` |
| `lkpd_exported` | `format` (docx/pdf), `jenis` |
| `lkpd_edited` | `field` |
| `lkpd_history_opened` | `record_id` |

Jangan mengirim isi LKPD atau data pribadi guru ke analitik.
