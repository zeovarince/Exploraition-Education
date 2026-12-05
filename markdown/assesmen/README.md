# Dokumen Perencanaan Generator Asesmen

Status: draft perencanaan. Dokumen ini mendefinisikan konsep, kebutuhan, alur guru, struktur data, dan rencana implementasi generator soal beserta kisi-kisi.

## Isi folder

| Dokumen | Kegunaan |
|---|---|
| [acuan_template.md](acuan_template.md) | Konversi isi dan susunan dokumen Word contoh ke Markdown, beserta catatan perbedaan yang perlu dikonfirmasi |
| [PLAN.md](PLAN.md) | Konsep produk, batas MVP, urutan pengerjaan, dan keputusan terbuka |
| [PRD.md](PRD.md) | Kebutuhan produk dan kriteria penerimaan |
| [USERFLOW.md](USERFLOW.md) | Langkah guru dari memilih jenis ujian sampai mengunduh dokumen |
| [SCHEMA.md](SCHEMA.md) | Rancangan entitas, relasi, dan validasi data |
| [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) | Rancangan pustaka sumber, ekstraksi dokumen, generasi, validasi, dan ekspor |
| [TASKS.md](TASKS.md) | Daftar pekerjaan implementasi per tahap |
| [TEST_PLAN.md](TEST_PLAN.md) | Skenario uji penerimaan dan kualitas hasil |

## Konsep ringkas

Guru membuat Penilaian Harian, UTS, atau UAS. Untuk sumber dari pustaka, guru memilih Modul dan/atau LKPD yang sudah tersimpan. Informasi yang dikenali dari dokumen ditampilkan untuk diperiksa. Pilihan Buat Sendiri berdiri sendiri dan meminta guru mengisi konteks materi. Setelah memilih tipe serta jumlah soal, aplikasi membuat draf soal, kunci, pedoman penilaian, dan kisi-kisi. Guru mengedit dan menyetujui hasil sebelum ekspor.

## Asumsi kerja

- Fitur berfokus pada penyusunan dan ekspor paket asesmen, bukan pelaksanaan ujian atau koreksi jawaban siswa.
- Modul dan LKPD dipilih dari pustaka dokumen yang sudah ada di aplikasi.
- Penilaian Harian memakai satu dokumen referensi; UTS dan UAS dapat menggabungkan beberapa dokumen.
- Guru selalu memeriksa metadata hasil ekstraksi serta draf soal sebelum dokumen dianggap final.
- Dokumen Word menjadi acuan tampilan; dokumen Markdown ini menjelaskan isi dan strukturnya.

## Hal yang belum diputuskan

Lihat bagian keputusan terbuka pada PLAN.md, terutama nama kelas pada template contoh, istilah mata pelajaran, kurikulum sekolah, dan pilihan layanan AI.
