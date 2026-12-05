# Plan Generator Asesmen

Status: keputusan produk Tahap 0 tercatat; UI frontend pustaka dan wizard asesmen tersedia sebagai rancangan interaktif. Generasi AI, penyimpanan server, OCR, dan ekspor masih menunggu tahap implementasi berikutnya.

## Tujuan

Membantu guru menyusun paket Penilaian Harian, UTS, dan UAS dari Modul, LKPD, atau konteks yang diisi sendiri. Satu proses pembuatan menghasilkan soal, kunci jawaban, pedoman penilaian, dan kisi-kisi yang konsisten satu sama lain.

## Prinsip produk

1. **Guru memilih sumbernya.** Soal bersumber dari dokumen yang dipilih atau konteks yang ditulis guru.
2. **Metadata mengikuti sumber.** Dalam mode pustaka, mata pelajaran dan kelas berasal langsung dari Modul/LKPD terpilih. Dalam mode Buat Sendiri, guru mengisinya.
3. **Kisi-kisi menjadi dasar generasi.** Jumlah serta bentuk soal mengikuti pilihan guru dan setiap soal terhubung dengan materi dan indikator.
4. **Hasil AI adalah draf.** Guru dapat mengubah, menghapus, atau membuat ulang soal sebelum menyetujui paket.
5. **Dokumen keluaran terpisah.** Lembar soal siswa dipisahkan dari kunci dan pedoman penilaian.
6. **Template fleksibel.** Jumlah soal dan bab mengikuti asesmen; angka pada dokumen contoh bukan batas tetap.

## Batas MVP

### Termasuk

- Jenis asesmen Penilaian Harian (PH), UTS, dan UAS.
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

## Keputusan produk Tahap 0

| Topik | Keputusan |
|---|---|
| Kelas | Dalam mode pustaka, kelas mengikuti metadata Modul/LKPD terpilih; tidak ada kelas dari template yang dikunci. Dalam Buat Sendiri, guru mengisi kelas. Jika sumber UTS/UAS berbeda kelas, guru harus memilih sumber yang kompatibel. |
| Mata pelajaran | Dalam mode pustaka, nama mapel mengikuti metadata sumber apa adanya (termasuk PABP atau PAI). Dalam Buat Sendiri, guru mengisi nama mapel. Sumber dengan mapel berbeda tidak dapat digabung. |
| Istilah asesmen | Pilihan antarmuka dan judul paket: Penilaian Harian (PH), UTS, dan UAS. |
| Kurikulum | Tidak memaksakan satu format kurikulum pada semua sekolah. Mode pustaka mengambil metadata sumber; guru mengonfirmasi atau melengkapinya. Buat Sendiri meminta guru mengisi kurikulum/format sekolah. |
| Kolom kisi-kisi wajib | No, Materi, Indikator Soal, dan Bentuk Soal, mengikuti template. Sistem menyimpan pemetaan per butir; kolom opsional seperti tujuan, level kognitif, dan kesulitan tidak menggantikan empat kolom wajib. |
| Format sumber | MVP menerima DOCX dan PDF yang teksnya dapat diekstrak. PDF hasil pindai tanpa lapisan teks berstatus Perlu OCR, menampilkan tindakan untuk memakai DOCX/PDF teks, dan tidak dapat dipilih sebagai sumber sampai isi dapat dibaca. OCR ditunda dari MVP. |
| Pilihan ganda kompleks | Setiap soal memiliki minimal dua jawaban benar. Guru dapat memilih skor semua-benar atau skor parsial: max(0, (kunci benar terpilih − opsi salah terpilih) ÷ jumlah kunci benar) × skor butir. |
| Total skor | Nilai maksimum paket default 100 dan dapat diubah guru. Nilai butir dibagi rata; sistem membulatkan bobot ke dua desimal dan menyesuaikan butir terakhir agar jumlah akhir tepat sama dengan nilai maksimum. |
| AI, privasi, dan tinjauan | Hanya materi sumber yang dipilih dan konteks terkait yang boleh dikirim untuk generasi. Sumber/asesmen dibatasi pada pemilik atau pihak yang diberi akses; konten tidak digunakan untuk melatih model. Semua hasil berstatus draf dan wajib ditinjau serta disetujui guru sebelum ekspor. Penyedia AI yang memenuhi kebijakan ini dipilih sebelum integrasi backend. |
| Penempatan fitur | Asesmen merupakan modul dalam aplikasi Modulin dengan navigasi dan data asesmen sendiri. |

## Urutan pengerjaan

| Tahap | Hasil |
|---|---|
| 0. Konfirmasi kebutuhan | Keputusan kelas, mapel, istilah, kisi-kisi, sumber, skor, AI, dan privasi dicatat |
| 1. Pustaka sumber | Guru dapat menambahkan Modul/LKPD, mengisi atau memeriksa metadata, dan memilih dokumen tersimpan |
| 2. Formulir asesmen | Guru memilih jenis asesmen, sumber, kelas/topik, bentuk soal, dan jumlah |
| 3. Kisi-kisi | Sistem membangun tabel kisi-kisi dan alokasi butir berdasarkan sumber |
| 4. Generasi draf | Sistem membuat soal, kunci, dan rubrik terstruktur dari isi sumber |
| 5. Editor dan validasi | Guru meninjau, memperbaiki, dan mengesahkan semua bagian |
| 6. Ekspor DOCX | Tiga dokumen terpisah sesuai acuan template |
| 7. Uji coba | Guru menguji satu Penilaian Harian dan satu UTS/UAS dari sumber berbeda |
