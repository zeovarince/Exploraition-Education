# PRD Generator Asesmen

Versi 0.1 | Status: Draft | Platform: Web

## 1. Ringkasan

Generator Asesmen membantu guru menyusun Penilaian Harian, UTS, dan UAS dari Modul/LKPD yang sudah tersimpan atau dari konteks yang ditulis sendiri. Sistem menghasilkan draf paket yang mencakup kisi-kisi, soal, kunci, dan pedoman penskoran. Guru meninjau serta menyetujui draf sebelum mengekspor dokumen.

## 2. Masalah

Menjelang ujian, guru perlu mengumpulkan soal, kunci, dan kisi-kisi dalam format dokumen. Menyalin materi dari beberapa sumber dan menjaga konsistensi antara butir soal dengan kisi-kisi membutuhkan waktu. Generator perlu mempercepat pekerjaan itu tanpa menghilangkan kendali guru atas isi dan ketepatan soal.

## 3. Tujuan

1. Membuat paket asesmen dari sumber belajar yang dipilih guru.
2. Mengisi metadata asesmen dari Modul/LKPD dan memberi kesempatan untuk memeriksanya.
3. Menghubungkan setiap butir dengan materi dan indikator pada kisi-kisi.
4. Menghasilkan dokumen DOCX yang dapat diedit dan dicetak.
5. Mengurangi soal tanpa kunci, rubrik, atau keterkaitan kisi-kisi.

## 4. Pengguna

| Pengguna | Kebutuhan |
|---|---|
| Guru | Memilih sumber, menyusun jumlah soal, meninjau hasil, dan mengunduh paket |
| Pengelola sekolah (opsional) | Mengatur akun guru serta format dokumen sekolah |

## 5. Kebutuhan fungsional

| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-01 | Guru dapat membuat Penilaian Harian, UTS, atau UAS | Must |
| FR-02 | Guru dapat memilih Modul, LKPD, atau keduanya sebagai sumber | Must |
| FR-03 | Sistem menampilkan daftar Modul dan LKPD yang telah tersimpan untuk dipilih | Must |
| FR-04 | Penilaian Harian menerima satu dokumen referensi; UTS/UAS dapat menerima beberapa dokumen | Must |
| FR-05 | Guru dapat memilih Buat Sendiri tanpa referensi Modul/LKPD | Must |
| FR-06 | Sistem memblokir gabungan sumber yang berbeda mata pelajaran, kelas, jenjang, semester, atau kurikulum yang terisi; guru harus memilih sumber yang kompatibel | Must |
| FR-07 | Mode pustaka mengisi mata pelajaran dan kelas dari sumber secara otomatis dan menampilkannya hanya-baca; mode Buat Sendiri meminta guru memasukkannya. Metadata lain dapat diperiksa/dilengkapi sebelum lanjut | Must |
| FR-08 | Mode Buat Sendiri meminta identitas asesmen serta bab/topik dan materi secara manual | Must |
| FR-09 | Guru dapat mengaktifkan satu atau lebih tipe soal: pilihan ganda, pilihan ganda kompleks, menjodohkan, dan esai | Must |
| FR-10 | Jumlah soal untuk tipe yang dipilih dapat diisi dan total jumlah soal dihitung otomatis | Must |
| FR-11 | Sistem menghasilkan draf kisi-kisi yang memiliki pemetaan jelas ke butir soal | Must |
| FR-12 | Sistem menghasilkan kunci untuk soal objektif dan pedoman/rubrik untuk esai | Must |
| FR-13 | Guru dapat mengedit, menghapus, dan membuat ulang butir tanpa mengubah seluruh asesmen | Must |
| FR-14 | Guru dapat menyimpan draf dan melanjutkannya kemudian | Should |
| FR-15 | Sistem mengekspor DOCX soal, kunci/pedoman, dan kisi-kisi secara terpisah | Must |
| FR-16 | Sistem dapat membuat paket gabungan untuk arsip guru | Could |

## 6. Aturan bisnis

- Mode pustaka dan mode Buat Sendiri saling eksklusif.
- Mode pustaka mengizinkan pilihan Modul saja, LKPD saja, atau campuran.
- Untuk Penilaian Harian, satu sumber dipilih. Untuk UTS/UAS, sumber dapat lebih dari satu.
- Soal pilihan ganda biasa memiliki tepat satu kunci benar.
- Pilihan ganda kompleks memiliki minimal dua kunci benar. Guru memilih skor semua-benar atau skor parsial: max(0, (kunci benar terpilih − opsi salah terpilih) ÷ jumlah kunci benar) × skor butir.
- Total skor paket default 100 dan dapat diubah; skor butir dibagi rata, dibulatkan dua desimal, lalu selisih pembulatan diserap butir terakhir agar total tepat.
- Kisi-kisi ekspor wajib memuat No, Materi, Indikator Soal, dan Bentuk Soal; setiap nomor soal dipetakan ke satu baris.
- Ekspor lembar siswa tidak memuat kunci atau rubrik.
- Asesmen baru berstatus draf sampai guru menyetujui dan mengekspor versi final.
- Butir yang diubah kembali berstatus perlu ditinjau. Versi yang sudah disetujui tidak diubah langsung; revisi dimulai sebagai versi berikutnya dan snapshot sebelumnya tetap ada.
- Ketidaksesuaian mapel, kelas, jenjang, semester, atau kurikulum yang tersedia mencegah lanjut sampai sumber kompatibel dipilih.
- Sumber MVP adalah DOCX dan PDF teks. PDF pindai ditandai Perlu OCR dan belum dapat digunakan sampai tersedia versi dengan teks terbaca.
- Generasi hanya menggunakan sumber yang dipilih dan konteks terkait. Konten sumber tidak digunakan untuk melatih model; semua hasil harus ditinjau dan disetujui guru sebelum ekspor.

## 7. Kebutuhan non-fungsional

- Antarmuka berbahasa Indonesia dan responsif.
- Kunci layanan AI hanya berada di backend.
- Antarmuka menjelaskan materi apa yang diproses dan meminta persetujuan sebelum pengiriman ke layanan AI.
- Sumber yang dipakai untuk setiap butir dapat dilacak.
- Materi dan asesmen hanya terlihat oleh pemilik atau pihak yang diberi akses.
- Kegagalan generasi tidak menghapus draf yang telah disimpan.
- Guru dapat mengedit semua konten keluaran secara manual.
- Dokumen DOCX harus terbaca saat dibuka dan dicetak.

## 8. Di luar cakupan

- Distribusi soal kepada peserta didik.
- Pengawasan ujian daring.
- Koreksi otomatis hasil ujian.
- Analisis nilai dan rapor.
- Pencarian materi eksternal tanpa persetujuan guru.

## 9. Kriteria keberhasilan

- Guru dapat menyelesaikan alur dari pemilihan sumber hingga ekspor tanpa kehilangan data.
- Jumlah butir hasil sesuai dengan jumlah yang dipilih.
- Semua butir memiliki indikator dan bentuk soal pada kisi-kisi.
- Semua tipe memiliki keluaran kunci atau pedoman penilaian.
- Dokumen soal tidak membocorkan kunci.
- Guru dapat memperbaiki metadata atau soal sebelum mengesahkan paket.
