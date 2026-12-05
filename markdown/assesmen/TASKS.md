# Daftar Pekerjaan Generator Asesmen

Status checkbox mencerminkan pekerjaan yang sudah selesai berdasarkan kriteria penerimaan setiap tahap.

## Urutan pengerjaan

1. Riel menyelesaikan seluruh tahap frontend terlebih dahulu.
2. Setelah tahap frontend selesai, Reno mengerjakan seluruh tahap backend.
3. Setiap tahap hanya memiliki satu penanggung jawab. Tidak ada tahap yang dikerjakan bersama Riel dan Reno.

## Tahap Frontend — Riel

### Tahap 0 — Konfirmasi produk dan rancangan UI
**Penanggung jawab: Riel**

- [x] Pastikan asesmen ditampilkan sebagai modul dengan navigasi yang jelas.
- [x] Tetapkan kelas asesmen mengikuti metadata Modul/LKPD yang dipilih; pada Buat Sendiri, guru mengisi kelas.
- [x] Tetapkan mapel mengikuti metadata Modul/LKPD atau input Buat Sendiri; gunakan label Penilaian Harian (PH), UTS, dan UAS.
- [x] Tetapkan kurikulum mengikuti sumber atau input manual; kisi-kisi wajib memuat No, Materi, Indikator Soal, dan Bentuk Soal.
- [x] Tetapkan DOCX dan PDF berbasis teks sebagai sumber MVP; PDF pindai ditandai Perlu OCR dan belum bisa dipakai sampai teks tersedia.
- [x] Rancang aturan UI PG kompleks (minimal 2 kunci, skor semua-benar/parsial) dan skor paket (default 100, dapat diubah).
- [x] Rancang pemberitahuan pemakaian AI, batas materi yang dikirim, privasi sumber, serta kewajiban tinjauan guru sebelum persetujuan/ekspor.

### Tahap 1 — UI pustaka Modul/LKPD
**Penanggung jawab: Riel**

- [x] Buat UI unggah, daftar, cari, dan hapus sumber.
- [x] Buat formulir untuk mengisi serta mengedit metadata sumber.
- [x] Tampilkan status ekstraksi dan pemeriksaan guru.
- [x] Tampilkan alasan dan keadaan nonaktif jika sumber belum diperiksa.

### Tahap 2 — UI wizard asesmen
**Penanggung jawab: Riel**

- [x] Buat pilihan Penilaian Harian, UTS, atau UAS.
- [x] Buat pilihan mode pustaka Modul/LKPD atau Buat Sendiri yang saling eksklusif.
- [x] Tampilkan dan sediakan pemilihan referensi tersimpan.
- [x] Batasi pilihan satu sumber untuk Harian dan banyak sumber untuk UTS/UAS.
- [x] Tampilkan peringatan jika mapel, jenjang, kelas, semester, atau kurikulum sumber berbeda.
- [x] Tampilkan metadata otomatis agar guru dapat memeriksa dan mengonfirmasinya.
- [x] Buat formulir konteks manual, termasuk beberapa bab untuk UTS/UAS.
- [x] Buat pilihan tipe soal dan input jumlah tiap tipe.
- [x] Hitung dan tampilkan total soal secara otomatis.

### Tahap 3 — UI kisi-kisi
**Penanggung jawab: Riel**

- [x] Buat editor alokasi butir per materi, indikator, dan tipe soal.
- [x] Tampilkan validasi jika jumlah kisi-kisi tidak cocok dengan jumlah soal.
- [x] Izinkan guru mengubah alokasi tiap bab sebelum generasi.

### Tahap 4 — UI generasi dan validasi
**Penanggung jawab: Riel**

- [x] Tentukan bentuk data yang dibutuhkan layar untuk hasil generasi.
- [x] Buat alur mulai generasi berdasarkan sumber dan kisi-kisi yang dipilih.
- [x] Tampilkan soal dan kunci PG, PG kompleks, menjodohkan, serta rubrik esai.
- [x] Tampilkan referensi sumber pada setiap butir.
- [x] Tampilkan kegagalan generasi tanpa menghilangkan draf yang sedang dibuka.

### Tahap 5 — UI editor dan versi
**Penanggung jawab: Riel**

- [x] Buat UI untuk mengedit dan menghapus butir.
- [x] Buat aksi untuk meminta pembuatan ulang butir terpilih tanpa mengganti butir lain.
- [x] Buat tampilan tinjauan kunci, rubrik, skor, indikator, dan referensi.
- [x] Tampilkan status draf, tinjauan, dan persetujuan.
- [x] Tampilkan riwayat versi serta aksi melihat atau menjadikannya draf revisi.

### Tahap 6 — UI ekspor
**Penanggung jawab: Riel**

- [x] Buat UI untuk memilih satu atau beberapa keluaran DOCX.
- [x] Sediakan ekspor lembar soal siswa tanpa kunci dan rubrik.
- [x] Sediakan ekspor kunci dan pedoman penilaian.
- [x] Sediakan ekspor kisi-kisi dengan kolom wajib dan satu baris per nomor.
- [x] Tampilkan status proses dan tautan hasil unduhan dari versi yang disetujui.

### Tahap 7 — Uji alur frontend
**Penanggung jawab: Riel**

- [x] Jalankan pemeriksaan TypeScript dan build produksi dengan URL Supabase dummy sementara; konfigurasi env project tidak diubah.
- [ ] Uji alur Penilaian Harian dengan data contoh satu Modul.
- [ ] Uji alur Penilaian Harian dengan data contoh satu LKPD.
- [ ] Uji alur UTS/UAS dengan beberapa sumber yang mapelnya sama.
- [ ] Uji alur Buat Sendiri dengan beberapa bab.
- [ ] Minta guru meninjau kemudahan alur dan tampilan menggunakan data contoh.

## Tahap Backend — Reno
*Dikerjakan setelah seluruh tahap frontend Riel selesai.*

### Tahap 8 — Backend pustaka Modul/LKPD
**Penanggung jawab: Reno**

- [ ] Buat API unggah, daftar, cari, dan hapus sumber.
- [ ] Ekstrak teks DOCX/PDF sesuai format yang disepakati.
- [ ] Simpan dan perbarui metadata sumber.
- [ ] Simpan status ekstraksi dan pemeriksaan guru.
- [ ] Tolak sumber yang belum diperiksa saat diminta untuk generasi.

### Tahap 9 — Backend wizard asesmen
**Penanggung jawab: Reno**

- [ ] Sediakan data dan API untuk jenis Penilaian Harian, UTS, dan UAS.
- [ ] Validasi mode pustaka Modul/LKPD dan Buat Sendiri agar saling eksklusif.
- [ ] Sediakan API daftar referensi tersimpan.
- [ ] Tegakkan batas satu sumber untuk Harian dan banyak sumber untuk UTS/UAS.
- [ ] Validasi konflik mapel, jenjang, kelas, semester, dan kurikulum.
- [ ] Ambil metadata dari sumber terpilih.
- [ ] Validasi dan simpan konteks manual, termasuk beberapa bab untuk UTS/UAS.
- [ ] Validasi tipe soal dan jumlah soal yang diminta.

### Tahap 10 — Backend kisi-kisi
**Penanggung jawab: Reno**

- [ ] Buat alokasi butir per materi, indikator, dan tipe soal.
- [ ] Validasi jumlah kisi-kisi agar cocok dengan jumlah soal.
- [ ] Simpan perubahan alokasi tiap bab sebelum generasi.

### Tahap 11 — Backend generasi dan validasi
**Penanggung jawab: Reno**

- [ ] Tetapkan kontrak keluaran terstruktur untuk hasil generasi.
- [ ] Buat generator berdasarkan sumber terpilih dan kisi-kisi.
- [ ] Validasi kunci PG, PG kompleks, menjodohkan, dan rubrik esai.
- [ ] Simpan referensi sumber pada setiap butir.
- [ ] Tangani kegagalan generasi tanpa menghapus draf.

### Tahap 12 — Backend editor dan versi
**Penanggung jawab: Reno**

- [ ] Sediakan API untuk mengedit dan menghapus butir.
- [ ] Buat ulang butir terpilih tanpa mengganti butir lain.
- [ ] Validasi perubahan kunci, rubrik, skor, dan indikator.
- [ ] Simpan draf dan status persetujuan.
- [ ] Buat versi baru setelah perubahan pada paket yang sudah disetujui.

### Tahap 13 — Backend ekspor
**Penanggung jawab: Reno**

- [ ] Siapkan renderer dan template DOCX final.
- [ ] Ekspor lembar soal siswa tanpa kunci.
- [ ] Ekspor kunci dan pedoman penilaian.
- [ ] Ekspor kisi-kisi.
- [ ] Periksa hasil DOCX: halaman, tabel, nomor soal, dan pemisahan kunci.

### Tahap 14 — Uji backend
**Penanggung jawab: Reno**

- [ ] Uji API dan aturan untuk Penilaian Harian dari satu Modul.
- [ ] Uji API dan aturan untuk Penilaian Harian dari satu LKPD.
- [ ] Uji UTS/UAS dengan beberapa Modul dan LKPD yang mapelnya sama.
- [ ] Uji Buat Sendiri dengan beberapa bab.
- [ ] Periksa validitas data soal, kunci, rubrik, kisi-kisi, versi, dan berkas DOCX.
