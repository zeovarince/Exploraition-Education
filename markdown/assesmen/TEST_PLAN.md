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
