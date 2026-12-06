# Rencana Uji Generator Asesmen

## Pustaka sumber

| Skenario | Hasil yang diharapkan |
|---|---|
| Tambah Modul dengan metadata lengkap | Dokumen muncul di daftar Modul dengan status siap setelah guru memeriksa metadata |
| Tambah LKPD | Dokumen muncul pada daftar LKPD, tidak tercampur tanpa label |
| Metadata tidak lengkap | Sistem meminta guru melengkapi sebelum dokumen bisa dipakai |
| Ekstraksi gagal | Berkas tetap tercatat dengan status gagal dan pesan yang dapat ditindaklanjuti |
| PDF pindai tidak memiliki teks terbaca | Status Perlu OCR tampil; sumber tidak bisa dipilih dan petunjuk unggah ulang terlihat |
| Pencarian pustaka | Hasil dapat disaring menurut judul, mapel, kelas, dan bab |

## Pemilihan sumber

| Skenario | Hasil yang diharapkan |
|---|---|
| Penilaian Harian memilih satu Modul | Satu sumber tampil dan metadata terisi |
| Penilaian Harian memilih satu LKPD | Satu sumber tampil dan metadata terisi |
| Penilaian Harian mencoba memilih lebih dari satu | Pilihan kedua ditolak atau meminta mengganti sumber |
| UTS/UAS memilih beberapa Modul | Semua bab terpilih muncul pada ringkasan |
| UTS/UAS memilih Modul dan LKPD | Kedua jenis dapat dipilih bersama |
| Sumber berbeda mata pelajaran | Konflik terlihat dan guru tidak dapat melanjutkan sebelum memperbaiki pilihan |
| Sumber beda kelas/jenjang/semester/kurikulum | Sistem memblokir lanjut hingga guru memilih sumber yang kompatibel |
| Pilih Buat Sendiri | Pemilih pustaka ditutup dan mode manual tampil |
| Coba gabungkan Buat Sendiri dengan sumber pustaka | Sistem mencegah kombinasi |

## Komposisi dan generasi soal

| Skenario | Hasil yang diharapkan |
|---|---|
| Mulai generasi dari kisi-kisi valid | Jumlah, tipe, indikator, total skor, dan sumber tersedia di ringkasan generasi |
| Hasil generasi memuat tipe berbeda | Editor menampilkan PG, PG kompleks, menjodohkan, dan esai sesuai kontrak |
| Butir dari pustaka | Setiap butir menampilkan referensi Modul/LKPD dan bab terkait |
| Buat Sendiri | Setiap butir menampilkan label tanpa dokumen referensi |
| Generasi gagal setelah ada draf | Pesan gagal tampil dan draf sebelumnya tetap tersedia untuk dibuka |
| Isi 10 PG dan 5 esai | Total tampil 15 |
| Tipe dipilih tanpa jumlah | Generasi tidak dapat dimulai |
| Ubah jumlah setelah kisi-kisi dibuat | Alokasi dan total kisi-kisi ikut diperbarui atau meminta konfirmasi |
| PG tanpa kunci | Validasi menolak persetujuan |
| PG dengan dua kunci | Validasi menolak butir PG biasa |
| PG kompleks hanya punya satu kunci | Validasi menolak butir dan menampilkan syarat minimal dua kunci benar |
| PG kompleks dengan skor semua-benar | Tidak ada skor parsial jika tidak semua kunci dipilih dengan tepat |
| PG kompleks dengan skor parsial | Nilai proporsional tidak pernah di bawah nol |
| Total nilai paket diubah | Skor butir terdistribusi dan jumlah akhirnya tepat sama dengan nilai maksimum |
| Esai tanpa rubrik | Sistem meminta pedoman penilaian sebelum disetujui |
| Hasil generator tidak sesuai format | Draf tidak disimpan sebagai soal final; tampilkan kegagalan dan coba lagi |
| Referensi sumber tidak mendukung isi | Tampilkan penanda untuk ditinjau guru |

## Ekspor dan akses

| Skenario | Hasil yang diharapkan |
|---|---|
| Ekspor lembar siswa | Tidak ada kunci atau rubrik di dokumen siswa |
| Ekspor kunci dan kisi-kisi | Nomor dan jumlah butir cocok dengan lembar soal |
| Ekspor setelah edit | Semua file berasal dari versi asesmen yang sama |
| Buka DOCX hasil ekspor | Dokumen dapat dibuka dan tidak ada tabel/teks terpotong |
| Guru lain membuka draf tanpa izin | Akses ditolak |
| Sebelum generasi AI | Kebijakan pemakaian dan privasi tampil; hanya sumber terpilih yang dikirim setelah persetujuan |
| Sebelum persetujuan/ekspor | Semua soal, kunci, rubrik, skor, dan kisi-kisi berstatus perlu ditinjau guru |
| Generasi gagal di tengah proses | Input dan draf tersimpan tetap tersedia |

## Editor dan versi

| Skenario | Hasil yang diharapkan |
|---|---|
| Edit naskah atau indikator | Perubahan tersimpan lokal dan status tinjauan butir kembali perlu ditinjau |
| Hapus satu butir | Butir lain tetap utuh; jumlah tidak cocok mencegah persetujuan |
| Buat ulang satu butir | Hanya butir yang dipilih berubah |
| PG biasa tanpa tepat satu kunci | Persetujuan dinonaktifkan dan butir menampilkan validasi |
| PG kompleks dengan kurang dari dua kunci | Persetujuan dinonaktifkan |
| Esai tanpa kunci/rubrik sesuai skor | Persetujuan dinonaktifkan |
| Semua butir valid dan ditinjau | Guru dapat menyetujui versi dan status berubah menjadi disetujui |
| Edit paket yang disetujui | Versi revisi baru dibuat; snapshot versi lama tetap ada |
| Pilih riwayat versi | Snapshot dapat dilihat atau dijadikan dasar draf revisi |

## Uji penerimaan guru

- Guru dapat menyelesaikan satu asesmen harian dari satu sumber.
- Guru dapat menyelesaikan UTS/UAS dari beberapa sumber dengan mata pelajaran yang sama.
- Guru dapat membuat asesmen tanpa Modul/LKPD dengan mengisi bab dan materi.
- Guru dapat meninjau serta mengedit soal sebelum ekspor.
- Guru menilai apakah template keluaran siap dikumpulkan atau dicetak.

## Catatan eksekusi Tahap 6–7 — 5 Desember 2026

- `npx tsc --noEmit`: lulus.
- `npm run build`: lulus setelah proses build diberi `NEXT_PUBLIC_SUPABASE_URL` dummy sementara. Build tanpa override gagal saat membaca konfigurasi Supabase lokal yang bukan URL HTTP/HTTPS; file env tidak diubah.
- `npm run lint`: belum lulus; repo melaporkan 43 error dan 36 warning lint, termasuk aturan React effect pada layar asesmen yang sudah ada sebelum ekspor serta error di file lain. Tidak ada error lint yang menunjuk fungsi DOCX baru.
- Uji UI manual belum melewati halaman login lokal. Login demo tidak dijalankan secara otomatis; alur sumber Modul/LKPD dan ekspor belum diklaim lulus.
- Peninjauan isi dan tampilan DOCX oleh guru masih diperlukan sebelum paket dianggap siap dikumpulkan atau dicetak.

## Catatan eksekusi Tahap 11 — Backend AI + RAG + failover — 6 Desember 2026

Uji otomatis (`node --test tests/assesmen/*.test.mjs`): 61 tes, 61 lulus (termasuk `access-guard`, provider Groq/NVIDIA, rantai 3 model OpenRouter, dan pengacakan posisi kunci PG).

| Suite | Cakupan |
|---|---|
| `rag-knowledge` (4) | Aturan `markdown/assesmen` termuat dengan kategori `assesmen`; dari `acuan_template.md` hanya bagian Catatan Konversi yang diambil |
| `rag-source-chunker` (6) | Potongan materi ±900 karakter, top-K 6, total ≤ 4500 karakter, minimal satu potongan per sumber relevan, fallback topik/indikator |
| `llm-failover` (15) | Gemini (3 model) → Groq → NVIDIA → OpenRouter, provider tanpa key dilewati; NVIDIA retry tanpa JSON mode saat 400/422; failover saat timeout/429/503; berhenti di provider saat 401/403; retry tanpa `response_format` saat 400; OpenRouter `data_collection: "deny"`; abort pengguna tidak memicu failover; pesan error disanitasi |
| `template-assesmen` (6) | Prompt memuat RAG Lapis 1 & 2, manifest slot, guardrail PABP, mode Buat Sendiri, repair prompt |
| `ai-schema` (10) | Validasi request dan consent, manifest slot dan batch 8, validasi 4 bentuk soal, skor dan rubrik deterministik (selisih ≤ 0.01), tolak placeholder `[CONTOH]` dan duplikat |
| `access-guard` (7) | Tanpa login 401; layanan akun error 503; batas per jam dari `ai_generation_logs` → 429 + Retry-After; batas lewat env; maksimal 2 permintaan paralel per akun |
| `generator` (8) | Paket lengkap, repair 1x, batch gagal membatalkan paket, duplikat lintas batch dibuat ulang, regenerasi PABP Gemini 503 → Groq 429 → OpenRouter, regenerasi naskah identik ditolak |

- `npx tsc --noEmit`: lulus.
- `npm run build`: lulus; `/api/assesmen/generate` dan `/api/assesmen/regenerate-item` terbangun sebagai route dinamis.
- ESLint file yang dibuat atau diubah: tersisa 4 error `react-hooks/set-state-in-effect` pada efek hidrasi dan persist draf di `page.tsx` dan `GenerationReview.tsx` (pola lama, sudah ada sebelum perubahan ini) serta 1 warning lama di `retriever.ts`. Tidak ada temuan di file backend baru.
- Belum diuji: generasi nyata dengan API key Gemini/Groq/OpenRouter dan uji UI manual setelah login. Paket 50 soal berisiko melewati batas `maxDuration = 60` detik bila provider lambat.

### Uji lanjutan siap produksi — 6 Desember 2026

- Endpoint `/api/assesmen/generate` dan `/api/assesmen/regenerate-item` kini wajib login (sesi Google/NextAuth lewat cookie atau token Supabase lewat `Authorization: Bearer`) dan dibatasi per akun: 20 paket dan 60 buat ulang butir per jam (`ASSESMEN_RATE_LIMIT_PER_HOUR`, `ASSESMEN_ITEM_RATE_LIMIT_PER_HOUR`), plus maksimal 2 permintaan paralel. Akun demo lokal tidak dapat memanggil AI.
- `node scripts/assesmen-smoke.mjs http://localhost:3100` terhadap build produksi lokal: akses anonim dan token palsu ditolak 401 (2/2 lulus). Sebelum login diwajibkan, jalur validasi diuji 5/5 lulus (JSON rusak, tanpa persetujuan, tanpa butir, >50 butir, regenerasi tanpa target → 400).
- Uji UI di browser (akun demo, mode Buat Sendiri, 1 PG + 1 esai): tombol generasi nonaktif sebelum persetujuan dicentang; kegagalan generasi menampilkan pesan jelas dan draf tetap ada setelah halaman dimuat ulang.
- `node scripts/assesmen-live-providers.mjs` siap dipakai untuk uji live tiap provider; dengan kunci Groq palsu skrip benar-benar memanggil Groq dan melaporkan HTTP 401.
- Belum dijalankan: uji live dengan API key asli (tidak ada `.env.local` di mesin pengembang) dan smoke test di modulin-ai.my.id (endpoint baru belum dideploy).

### Rantai provider diperbarui — 6 Desember 2026

- Urutan failover sekarang Gemini → Groq → NVIDIA API Catalog (`NVIDIA_API_KEY`, default `meta/llama-3.3-70b-instruct`) → OpenRouter. Provider tanpa key otomatis dilewati.
- Uji live masih menunggu `.env.local` diisi oleh pemilik akun.

### Uji live dengan API key asli — 6 Desember 2026

- Key Gemini di `.env.local` ditolak Google (`ACCESS_TOKEN_TYPE_UNSUPPORTED`, bukan API key AI Studio) dan key Groq ditolak (`invalid_api_key`); NVIDIA belum diisi. Uji live memakai OpenRouter saja.
- Bench model gratis OpenRouter dengan `data_collection: deny`: `baidu/ernie-5.5-flash-preview:free` lulus (8 soal 11,7 dtk); `stealth/tinsel-alpha` lulus (34 dtk); `google/gemma-4-31b-it:free` 429 upstream; model NVIDIA Nemotron dan `particle-1` ditolak kebijakan data; `recursive/flint-v1.1` timeout; router `openrouter/free` timeout pada 8+ soal.
- Rantai default OpenRouter: ERNIE 5.5 Flash → Gemma 4 31B → Tinsel Alpha. Provider/model terakhir memakai sisa waktu penuh.
- `node scripts/assesmen-live-providers.mjs --big` (OpenRouter saja): 5/5 lulus — 5 soal 12,7 dtk; buat ulang butir 3,4 dtk; 12 soal 12,1 dtk; PABP 7,3 dtk dengan peringatan PABP; 50 soal 40,1 dtk (budget 55 dtk).
- Tinjauan isi (IPA Ekosistem, PABP Jujur & Amanah): bahasa Indonesia benar, kunci benar, rubrik sesuai skor, PABP tanpa ayat/hadis karangan. Temuan: kunci PG selalu di opsi A → diperbaiki dengan pengacakan deterministik urutan opsi.
- Build produksi: route asesmen membawa file `markdown/assesmen/*.md` dan `markdown/RULES.md` (semua ter-commit). Smoke test HTTP build lokal: anonim 401 (2/2).
- Akun OpenRouter masih `is_free_tier: true` (±50 permintaan model gratis per hari untuk seluruh akun; paket 50 soal ≈ 7 permintaan).
- Belum diuji: alur login sungguhan → generasi lewat UI (butuh env Supabase/Google di deployment Vercel).
