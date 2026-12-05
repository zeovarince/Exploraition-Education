# Dokumen Perencanaan Generator Asesmen

Status: keputusan produk Tahap 0 serta UI frontend Tahap 1–6 telah dibuat. Generasi masih berupa pratinjau lokal; ekspor DOCX sudah dapat dibuat dari snapshot yang disetujui di browser. Generator AI, penyimpanan server, OCR, dan renderer backend yang mengikuti template final belum aktif. Uji penerimaan guru masih menunggu peninjauan langsung.

## Isi folder

| Dokumen | Kegunaan |
|---|---|
| [acuan_template.md](acuan_template.md) | Konversi isi dan susunan dokumen Word contoh ke Markdown, beserta keputusan format template |
| [PLAN.md](PLAN.md) | Konsep produk, batas MVP, tahapan, dan keputusan Tahap 0 |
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
- Dokumen Word menjadi acuan tampilan. Ekspor frontend memakai format dasar US Letter, margin 1 inci, Times New Roman, serta memisahkan lembar siswa, kunci/pedoman, dan kisi-kisi. Penyesuaian tata letak penuh terhadap dokumen contoh tetap menjadi pekerjaan renderer backend.

## Keputusan yang sudah dicatat

Kelas dan nama mapel mengikuti metadata Modul/LKPD yang dipilih; dalam Buat Sendiri, guru mengisi keduanya. Istilah ujian adalah Penilaian Harian (PH), UTS, dan UAS. DOCX dan PDF teks menjadi sumber MVP, sedangkan PDF pindai ditandai Perlu OCR. Kolom kisi-kisi wajib adalah No, Materi, Indikator Soal, dan Bentuk Soal. Rincian keputusan skor dan privasi tercatat di PLAN.md. Tahap 4–5 memakai contoh struktur hasil dan editor lokal; Tahap 6 membuat berkas DOCX lokal dari versi disetujui. Hasil contoh `[CONTOH]` tetap tidak bisa disetujui.
