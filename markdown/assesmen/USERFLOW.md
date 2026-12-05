# User Flow Generator Asesmen

## Alur utama

1. Guru membuka menu Asesmen dan memilih Buat Asesmen.
2. Guru memilih jenis: Penilaian Harian, UTS, atau UAS.
3. Guru memilih sumber: Modul dan/atau LKPD, atau Buat Sendiri.
4. Jika memakai Modul/LKPD, sistem menampilkan pustaka dokumen tersimpan di bawah pilihan sumber.
5. Guru memilih satu sumber untuk Penilaian Harian, atau beberapa sumber untuk UTS/UAS.
6. Sistem memeriksa kecocokan sumber lalu menampilkan ringkasan metadata.
7. Guru memeriksa identitas asesmen, bab/topik, materi, serta tujuan/indikator.
8. Guru memilih tipe soal dan jumlah masing-masing.
9. Sistem memperbarui total soal dan kisi-kisi.
10. Guru membuat draf soal.
11. Guru meninjau, mengedit, atau membuat ulang soal, kunci, dan rubrik.
12. Setelah semua bagian disetujui, guru mengekspor DOCX.

## Pemilihan sumber

### Pustaka Modul/LKPD

Pustaka ditampilkan setelah guru memilih Modul, LKPD, atau keduanya. Setiap kartu dokumen menampilkan:

- jenis dokumen;
- judul atau nama file;
- mata pelajaran;
- jenjang dan kelas;
- semester;
- bab/topik;
- kurikulum, jika tersedia;
- status pemeriksaan metadata.

Guru dapat mencari berdasarkan judul, mata pelajaran, kelas, atau bab. Jika memilih Modul dan LKPD sekaligus, dua daftar tetap dibedakan menurut jenisnya dan dapat dipilih dalam satu asesmen.

Untuk Penilaian Harian, pemilih membatasi pilihan menjadi satu dokumen. Untuk UTS/UAS, pemilih mengizinkan beberapa dokumen. Dokumen yang berbeda mata pelajaran tidak dapat dipakai bersama. Perbedaan kelas, jenjang, semester, atau kurikulum ditandai agar guru meninjau cakupannya.

Setelah pemilihan, sistem menampilkan ringkasan gabungan. Nilai yang konflik tidak disatukan diam-diam; guru memilih nilai final atau menghapus sumber yang tidak sesuai.

### Buat Sendiri

Pilihan Buat Sendiri menonaktifkan pemilihan Modul dan LKPD. Formulir meminta:

- nama mata pelajaran;
- kurikulum atau format sekolah;
- jenjang dan kelas;
- semester dan tahun ajaran;
- bab/topik;
- materi atau ringkasan bahan ajar;
- tujuan pembelajaran/kompetensi dan indikator.

Untuk UTS/UAS, guru dapat menambah beberapa baris bab/topik. Setiap baris dapat memiliki materi, tujuan, dan alokasi butir sendiri.

## Tipe dan jumlah soal

Guru mengaktifkan tipe soal yang dibutuhkan. Kontrol jumlah muncul hanya untuk tipe yang aktif.

| Tipe | Perilaku jumlah |
|---|---|
| Pilihan ganda | Jumlah butir PG; satu jawaban benar per butir |
| Pilihan ganda kompleks | Jumlah butir; lebih dari satu jawaban benar |
| Menjodohkan | Jumlah pasangan/pernyataan sesuai definisi yang disepakati |
| Esai | Jumlah butir; keluaran mencakup kunci dan rubrik |

Total diperbarui langsung sebagai penjumlahan tipe aktif. Tombol lanjut/generasi nonaktif jika belum ada tipe atau jumlah valid.

## Peninjauan draf

- Ringkasan kisi-kisi memperlihatkan hubungan nomor soal, materi, indikator, tipe, dan jumlah.
- Editor soal memperlihatkan sumber atau bab yang mendasari butir.
- Pilihan ganda memiliki penanda kunci yang dapat diubah.
- Esai memiliki rubrik dan skor per kriteria.
- Peringatan muncul untuk soal tanpa kunci, indikator kosong, jumlah tidak cocok, opsi duplikat, atau materi sumber yang tidak mendukung isi butir.
- Guru mengesahkan versi sebelum ekspor.

## Keadaan khusus

| Keadaan | Respons sistem |
|---|---|
| Pustaka belum berisi Modul/LKPD | Tampilkan keadaan kosong dan tombol menuju pembuatan/unggah dokumen |
| Metadata dokumen belum lengkap | Minta guru melengkapi metadata sebelum dokumen dapat dipakai |
| Mata pelajaran dokumen berbeda | Tandai konflik dan minta guru menghapus atau mengganti dokumen |
| Jumlah soal belum diisi | Tampilkan total 0 dan nonaktifkan generasi |
| Generasi gagal | Simpan input; tampilkan alasan dan pilihan coba lagi |
| Guru meninggalkan halaman | Simpan draf otomatis atau minta simpan, sesuai keputusan produk |
