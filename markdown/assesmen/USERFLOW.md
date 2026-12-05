# User Flow Generator Asesmen

## Alur utama

1. Guru membuka menu Asesmen dan memilih Buat Asesmen.
2. Guru memilih jenis: Penilaian Harian, UTS, atau UAS.
3. Guru memilih sumber: Modul dan/atau LKPD, atau Buat Sendiri.
4. Jika memakai Modul/LKPD, sistem menampilkan pustaka dokumen tersimpan di bawah pilihan sumber.
5. Guru memilih satu sumber untuk Penilaian Harian, atau beberapa sumber untuk UTS/UAS.
6. Sistem memeriksa kecocokan sumber lalu menampilkan ringkasan metadata. Mapel dan kelas diisi dari sumber dan hanya-baca; jika memilih Buat Sendiri, keduanya diisi guru.
7. Guru memeriksa identitas asesmen, bab/topik, materi, serta tujuan/indikator.
8. Guru memilih tipe soal dan jumlah masing-masing.
9. Sistem memperbarui total soal dan kisi-kisi.
10. Sistem menerima konfigurasi dan kisi-kisi lalu memulai generasi; kegagalan ditampilkan tanpa membuang draf yang sudah ada.
11. Guru meninjau setiap butir, referensi, kunci, rubrik, skor, dan indikator; guru dapat mengedit, menghapus, atau meminta pembuatan ulang per butir.
12. Guru menyetujui versi draf. Perubahan setelah persetujuan membuka versi revisi baru; riwayat versi sebelumnya tetap dapat dilihat atau dijadikan dasar draf baru.
13. Setelah semua bagian disetujui, guru memilih lembar soal siswa, kunci/pedoman penilaian, kisi-kisi, atau beberapa keluaran sekaligus.
14. Sistem membuat DOCX terpisah dari snapshot versi yang disetujui dan menampilkan tautan unduh.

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

Untuk Penilaian Harian, pemilih membatasi pilihan menjadi satu dokumen. Untuk UTS/UAS, pemilih mengizinkan beberapa dokumen. Mapel, kelas, jenjang, semester, dan kurikulum yang tersedia harus cocok; konflik memblokir lanjut sampai guru mengganti pilihan sumber. Nilai mapel dan kelas selalu mengikuti metadata sumber dan tidak dapat ditimpa pada formulir asesmen. Jika metadata sumber keliru, guru memperbaikinya di pustaka terlebih dahulu.

Setelah pemilihan, sistem menampilkan ringkasan gabungan. Konflik metadata memblokir proses lanjut; guru mengganti sumber yang tidak sesuai atau memperbaiki metadata di pustaka.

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

## Editor dan versi

- Editor menampilkan butir menurut tipe, kunci/jawaban, rubrik, skor, indikator, dan referensi sumber.
- Perubahan isi membatalkan status tinjauan butir tersebut; versi yang sudah disetujui tidak dapat diedit langsung.
- Mengedit versi yang disetujui membuat versi revisi baru dengan status perlu ditinjau.
- Setiap versi yang disetujui masuk ke riwayat dan dapat dilihat atau dijadikan dasar revisi.
- Pada pratinjau frontend, draf dan riwayat disimpan di browser. Penyimpanan akun/server menunggu backend.

## Ekspor DOCX

- Ekspor hanya tersedia untuk snapshot versi yang berstatus disetujui.
- Guru dapat memilih satu, dua, atau ketiga dokumen: lembar soal siswa, kunci dan pedoman penilaian, serta kisi-kisi.
- Lembar siswa tidak memuat kunci atau rubrik. Pada soal menjodohkan, pilihan jawaban kanan ditampilkan dengan urutan terbalik dari pasangan benar agar kunci tidak terbaca dari posisi.
- Kisi-kisi memiliki satu baris untuk setiap nomor dan memuat kolom No, Materi, Indikator Soal, dan Bentuk Soal.
- DOCX frontend dibuat lokal di browser dengan halaman US Letter, margin 1 inci, dan Times New Roman. DOCX final yang mengikuti tata letak lengkap template sekolah tetap menggunakan renderer backend.
- Tautan hasil sementara berlaku di browser tempat dokumen dibuat dan tidak tersimpan ke akun/server.

## Keadaan khusus

| Keadaan | Respons sistem |
|---|---|
| Pustaka belum berisi Modul/LKPD | Tampilkan keadaan kosong dan tombol menuju pembuatan/unggah dokumen |
| Metadata dokumen belum lengkap | Minta guru melengkapi metadata sebelum dokumen dapat dipakai |
| Sumber beda mapel/kelas/jenjang/semester/kurikulum | Blokir lanjut sampai guru memilih sumber kompatibel atau memperbaiki metadata di pustaka |
| PDF hasil pindai tanpa teks terbaca | Tampilkan status Perlu OCR, sumber belum dapat dipakai, dan arahan unggah DOCX/PDF teks |
| Jumlah soal belum diisi | Tampilkan total 0 dan nonaktifkan generasi |
| Generasi gagal | Simpan input; tampilkan alasan dan pilihan coba lagi |
| Guru meninggalkan halaman | Simpan draf otomatis atau minta simpan, sesuai keputusan produk |

## Aturan skor, OCR, dan privasi AI

- Nilai maksimum paket default 100; guru dapat mengubahnya sebelum generasi.
- Skor butir dibagi rata hingga dua desimal; butir terakhir menyerap selisih pembulatan agar jumlah tepat sama dengan maksimum.
- PG kompleks wajib memiliki minimal dua kunci benar. Aturan parsial: max(0, (kunci benar terpilih − opsi salah terpilih) ÷ jumlah kunci benar) × skor butir.
- PDF hasil pindai tanpa teks terbaca berstatus Perlu OCR, tidak dapat dipilih, dan memberi arahan untuk mengunggah DOCX/PDF teks.
- Sebelum generasi, tampilkan bahwa hanya sumber terpilih dan konteks terkait yang diproses; minta persetujuan guru.
- Sumber dibatasi pada pemilik/pihak berizin, konten tidak digunakan untuk melatih model, dan semua keluaran wajib ditinjau/disetujui guru sebelum ekspor.
