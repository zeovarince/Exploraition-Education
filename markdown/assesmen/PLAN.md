# Plan Generator Asesmen

Status: draft. Belum ada implementasi fitur asesmen.

## Tujuan

Membantu guru menyusun paket Penilaian Harian, UTS, dan UAS dari Modul, LKPD, atau konteks yang diisi sendiri. Satu proses pembuatan menghasilkan soal, kunci jawaban, pedoman penilaian, dan kisi-kisi yang konsisten satu sama lain.

## Prinsip produk

1. **Guru memilih sumbernya.** Soal bersumber dari dokumen yang dipilih atau konteks yang ditulis guru.
2. **Metadata diperiksa sebelum generasi.** Hasil pembacaan mata pelajaran, kelas, jenjang, semester, dan bab tidak langsung dianggap benar.
3. **Kisi-kisi menjadi dasar generasi.** Jumlah serta bentuk soal mengikuti pilihan guru dan setiap soal terhubung dengan materi dan indikator.
4. **Hasil AI adalah draf.** Guru dapat mengubah, menghapus, atau membuat ulang soal sebelum menyetujui paket.
5. **Dokumen keluaran terpisah.** Lembar soal siswa dipisahkan dari kunci dan pedoman penilaian.
6. **Template fleksibel.** Jumlah soal dan bab mengikuti asesmen; angka pada dokumen contoh bukan batas tetap.

## Batas MVP

### Termasuk

- Jenis asesmen Penilaian Harian, UTS, dan UAS.
- Pustaka Modul dan LKPD dengan metadata yang dapat ditinjau.
- Pilihan sumber Modul saja, LKPD saja, atau gabungan keduanya.
- Mode Buat Sendiri tanpa dokumen referensi.
- Pilihan soal pilihan ganda, pilihan ganda kompleks, menjodohkan, dan esai.
- Jumlah soal per tipe serta hitung total otomatis.
- Draf kisi-kisi, soal, kunci, dan pedoman penilaian.
- Editor untuk meninjau draf sebelum ekspor.
- Ekspor DOCX untuk lembar soal, kunci/pedoman, dan kisi-kisi.

### Belum termasuk

- Membagikan ujian kepada siswa atau mengelola sesi ujian.
- Koreksi otomatis jawaban siswa, analisis nilai kelas, dan buku nilai.
- Mengambil materi dari web secara otomatis.
- OCR untuk PDF hasil pindai pada rilis pertama.
- Menganggap keluaran AI benar tanpa pemeriksaan guru.

## Urutan pengerjaan

| Tahap | Hasil |
|---|---|
| 0. Konfirmasi kebutuhan | Kurikulum, istilah ujian, format template final, tipe file sumber, dan kebijakan akun disepakati |
| 1. Pustaka sumber | Guru dapat menambahkan Modul/LKPD, mengisi atau memeriksa metadata, dan memilih dokumen tersimpan |
| 2. Formulir asesmen | Guru memilih jenis asesmen, sumber, kelas/topik, bentuk soal, dan jumlah |
| 3. Kisi-kisi | Sistem membangun tabel kisi-kisi dan alokasi butir berdasarkan sumber |
| 4. Generasi draf | Sistem membuat soal, kunci, dan rubrik terstruktur dari isi sumber |
| 5. Editor dan validasi | Guru meninjau, memperbaiki, dan mengesahkan semua bagian |
| 6. Ekspor DOCX | Tiga dokumen terpisah sesuai acuan template |
| 7. Uji coba | Guru menguji satu Penilaian Harian dan satu UTS/UAS dari sumber berbeda |

## Keputusan terbuka

| Topik | Yang diketahui | Perlu dikonfirmasi |
|---|---|---|
| Kelas template | Nama file dan judul kisi-kisi menyebut kelas 7, identitas lembar soal menyebut kelas VIII | Kelas mana yang menjadi acuan final |
| Mata pelajaran | Lembar soal memakai PABP, kisi-kisi memakai PAI | Nama yang dipakai di sekolah |
| Kurikulum | Template tidak cukup untuk memastikan struktur kurikulumnya | Apakah memakai CP/TP/ATP, KD, atau format sekolah sendiri |
| Istilah ujian | Pengguna meminta Harian, UTS, UAS; sekolah dapat memakai istilah lain | Label tampilan dan judul DOCX yang diinginkan |
| Sumber dokumen | Modul dan LKPD dipilih dari pustaka aplikasi | Format impor awal, misalnya DOCX saja atau DOCX dan PDF teks |
| Mata AI | Belum ditentukan | Provider, biaya, privasi data, dan batas generasi |
| Penempatan fitur | Workspace aktif berisi SilentGuard Lab untuk pemantauan kebisingan | Aplikasi asesmen terpisah atau produk baru dalam repositori yang sama |

## Rekomendasi keputusan awal

- Gunakan kelas 7 sebagai asumsi awal karena nama file dan judul kisi-kisi mengarah ke kelas 7, tetapi jangan jadikan nilai tetap sebelum dikonfirmasi.
- Simpan nama ujian sebagai label yang dapat diatur, dengan Harian, UTS, dan UAS sebagai pilihan awal.
- Jadikan kisi-kisi per butir sebagai sumber data utama; tampilan dapat dikelompokkan per bab seperti dokumen contoh.
- Perlakukan ekspor Word sebagai keluaran berdasarkan template DOCX resmi. Markdown menjelaskan strukturnya, tetapi tidak menggantikan tata letak Word.
- Pisahkan navigasi dan data asesmen dari panel pemantauan SilentGuard Lab.
