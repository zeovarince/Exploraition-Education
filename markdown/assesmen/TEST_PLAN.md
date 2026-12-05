# Rencana Uji Generator Asesmen

## Pustaka sumber

| Skenario | Hasil yang diharapkan |
|---|---|
| Tambah Modul dengan metadata lengkap | Dokumen muncul di daftar Modul dengan status siap setelah guru memeriksa metadata |
| Tambah LKPD | Dokumen muncul pada daftar LKPD, tidak tercampur tanpa label |
| Metadata tidak lengkap | Sistem meminta guru melengkapi sebelum dokumen bisa dipakai |
| Ekstraksi gagal | Berkas tetap tercatat dengan status gagal dan pesan yang dapat ditindaklanjuti |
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
| Sumber beda kelas/jenjang/kurikulum | Konflik ditampilkan dan mengikuti kebijakan yang disepakati |
| Pilih Buat Sendiri | Pemilih pustaka ditutup dan mode manual tampil |
| Coba gabungkan Buat Sendiri dengan sumber pustaka | Sistem mencegah kombinasi |

## Komposisi dan generasi soal

| Skenario | Hasil yang diharapkan |
|---|---|
| Isi 10 PG dan 5 esai | Total tampil 15 |
| Tipe dipilih tanpa jumlah | Generasi tidak dapat dimulai |
| Ubah jumlah setelah kisi-kisi dibuat | Alokasi dan total kisi-kisi ikut diperbarui atau meminta konfirmasi |
| PG tanpa kunci | Validasi menolak persetujuan |
| PG dengan dua kunci | Validasi menolak butir PG biasa |
| PG kompleks dengan kunci terlalu sedikit | Mengikuti aturan minimum yang disepakati dan menampilkan pesan jelas |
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
| Generasi gagal di tengah proses | Input dan draf tersimpan tetap tersedia |

## Uji penerimaan guru

- Guru dapat menyelesaikan satu asesmen harian dari satu sumber.
- Guru dapat menyelesaikan UTS/UAS dari beberapa sumber dengan mata pelajaran yang sama.
- Guru dapat membuat asesmen tanpa Modul/LKPD dengan mengisi bab dan materi.
- Guru dapat meninjau serta mengedit soal sebelum ekspor.
- Guru menilai apakah template keluaran siap dikumpulkan atau dicetak.
