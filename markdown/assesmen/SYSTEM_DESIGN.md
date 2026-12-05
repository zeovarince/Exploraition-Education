# Rancangan Sistem Generator Asesmen

## Komponen logis

1. **Antarmuka guru:** pustaka sumber, wizard asesmen, editor kisi-kisi, editor soal, dan ekspor.
2. **API aplikasi:** autentikasi, pustaka dokumen, asesmen, generasi, validasi, dan ekspor.
3. **Database:** metadata sumber, versi asesmen, kisi-kisi, butir, kunci, dan rubrik.
4. **Penyimpanan dokumen:** berkas Modul/LKPD asli dan DOCX hasil ekspor dengan kontrol akses.
5. **Layanan ekstraksi:** membaca teks serta struktur dasar DOCX/PDF teks.
6. **Layanan generasi:** mengubah kisi-kisi dan bagian materi terpilih menjadi draf terstruktur.
7. **Pembuat DOCX:** mengisi template Word dengan metadata dan konten versi yang disetujui.

## Alur pustaka dokumen

1. Guru menambahkan Modul atau LKPD.
2. Sistem menyimpan berkas dan membuat teks hasil ekstraksi.
3. Sistem menebak metadata seperti mata pelajaran, jenjang, kelas, semester, bab, dan tujuan.
4. Guru memeriksa metadata; status menjadi READY setelah dikonfirmasi.
5. Dokumen READY muncul di pemilih referensi.

Metadata hasil ekstraksi tidak boleh dipakai tanpa pemeriksaan guru. DOCX dan PDF berbasis teks didukung pada MVP. PDF hasil pindai tanpa teks berstatus Perlu OCR, tidak dapat dipakai sebagai sumber, dan menampilkan arahan untuk mengunggah DOCX/PDF teks; OCR ditunda dari MVP.

## Pemilihan sumber dan kompatibilitas

- Asesmen harian membatasi satu dokumen; UTS/UAS mendukung beberapa dokumen.
- Modul dan LKPD dapat dicampur dalam mode pustaka.
- Mata pelajaran harus sama pada semua sumber.
- Mata pelajaran, kelas, jenjang, semester, dan kurikulum yang tersedia harus seragam antar-sumber; konflik memblokir lanjut.
- Mata pelajaran dan kelas pada asesmen pustaka disalin dari sumber dan hanya-baca pada wizard; koreksi metadata dilakukan di pustaka. Buat Sendiri meminta guru mengisi nilainya.
- Metadata asesmen final disimpan pada Assessment, bukan hanya dibaca ulang dari dokumen sumber.

## Alur generasi

1. Sistem mengunci konfigurasi asesmen dan kisi-kisi sementara.
2. Materi dari sumber dipilih per bab/topik dan dipotong menjadi bagian yang relevan.
3. Generator menerima instruksi, jumlah butir, tipe soal, indikator, tingkat kognitif, materi, serta konteks yang dipilih guru.
4. Generator mengembalikan objek terstruktur: kisi-kisi, naskah soal, opsi, kunci, penjelasan, kutipan sumber, dan rubrik.
5. Validator deterministik memeriksa struktur dan aturan hitung.
6. Draf disimpan, lalu guru meninjau satu per satu.

Generator tidak menentukan sendiri jumlah soal. Jumlah per tipe dan pemetaan indikator menjadi input tetap. Untuk PABP, generator tidak boleh menambahkan kutipan ayat/hadis yang tidak terdapat pada sumber yang dipilih tanpa peninjauan dan sumber yang dapat diperiksa.

## Kontrak keluaran konseptual

Setiap butir memuat:

- nomor;
- tipe;
- materi dan indikator;
- naskah soal;
- opsi dan penanda kunci untuk PG;
- lebih dari satu penanda kunci untuk PG kompleks sesuai aturan;
- pasangan benar untuk menjodohkan;
- jawaban yang diharapkan dan kriteria skor untuk esai;
- skor;
- referensi sumber atau penanda bahwa butir berasal dari Buat Sendiri;
- status peninjauan guru.

Kontrak data layar memuat metadata asesmen, status generasi, dan daftar butir. Setiap butir membawa id, nomor, tipe, bab/materi, indikator, naskah, opsi beserta penanda benar, pasangan menjodohkan, kunci/jawaban yang diharapkan, rubrik, skor, referensi sumber, dan status tinjauan. Respons generasi juga membawa status selesai/gagal dan pesan kegagalan opsional. Kontrak API dan JSON Schema tervalidasi server ditetapkan pada tahap backend.

Implementasi UI saat ini membuat struktur contoh bertanda [CONTOH] di browser untuk meninjau alur editor. Ini bukan hasil AI dan tidak mengirim sumber ke layanan luar; backend nantinya mengganti sumber pratinjau dengan respons generasi nyata menggunakan kontrak yang sama.

## Validasi sebelum disetujui

- Total dan jumlah per tipe cocok dengan pilihan guru.
- PG memiliki tepat satu opsi benar.
- PG kompleks memiliki minimal dua kunci benar dan mengikuti ALL_OR_NOTHING atau PARTIAL_NO_NEGATIVE. Skor parsial = max(0, (benar terpilih − salah terpilih) ÷ jumlah kunci benar) × skor butir.
- Total skor butir tepat sama dengan nilai maksimum paket (default 100) setelah pembagian dan penyesuaian pembulatan.
- Jumlah opsi dan pasangan lengkap; tidak ada label/nomor ganda.
- Setiap butir memiliki materi dan indikator.
- Setiap esai memiliki jawaban yang diharapkan dan rubrik.
- Jumlah skor sesuai nilai maksimum paket.
- Tidak ada butir kosong atau butir berulang yang jelas.
- Referensi sumber tersedia untuk guru.
- Konflik metadata sumber sudah ditangani.
- Semua teks contoh/pratinjau sudah diganti dan semua butir telah ditandai ditinjau guru.

## Editor dan versi asesmen

- Draf frontend menyimpan status, butir, dan riwayat yang disetujui secara lokal sampai API backend tersedia.
- Mengubah isi butir mengembalikan tinjauan butir ke NEEDS_REVIEW.
- Butir yang dihapus atau diubah tidak mengubah butir lain; pembuatan ulang mengganti hanya butir terpilih.
- Snapshot versi hanya dibuat saat guru menyetujui paket. Penyuntingan setelah itu membuat nomor versi berikutnya dan mempertahankan snapshot sebelumnya.
- Versi terdahulu dapat ditampilkan atau disalin menjadi draf revisi.

## Ekspor

DOCX dihasilkan dari satu snapshot versi asesmen agar lembar soal, kunci, dan kisi-kisi konsisten. Ekspor minimal:

1. **Lembar soal:** identitas peserta, instruksi, butir, dan ruang jawaban sesuai kebutuhan; tanpa kunci.
2. **Kunci dan pedoman penilaian:** kunci semua tipe, rubrik esai, dan skor.
3. **Kisi-kisi:** kolom wajib No, Materi, Indikator Soal, dan Bentuk Soal. Setiap nomor soal dipetakan ke satu baris; kolom tambahan dapat dipakai tanpa menghilangkan empat kolom wajib.

Markdown ini adalah spesifikasi isi. Untuk mempertahankan tampilan Word, implementasi perlu memakai template DOCX yang disetujui sebagai sumber format dan mengisi bagian-bagiannya.

### Status implementasi frontend

Tahap UI ekspor membuat satu berkas DOCX untuk setiap keluaran yang dipilih, menggunakan snapshot versi disetujui. Keluaran siswa tidak menyertakan kunci/rubrik; pilihan menjodohkan pada lembar siswa dibalik urutannya. Kisi-kisi mempunyai kolom wajib dan satu baris per nomor. Implementasi frontend menggunakan `docx` di browser, US Letter, margin 1 inci, dan Times New Roman. Blob URL unduhan bersifat sementara dan tidak menjadi `ExportArtifact` tersimpan. Renderer server dan penerapan tata letak penuh dari template Word tetap menjadi Tahap 13.

## Keamanan dan privasi

- Berkas sumber dan ekspor dibatasi untuk pemilik atau pengguna yang diberi akses.
- Kredensial AI hanya tersimpan di server.
- Log tidak mencatat isi lengkap dokumen atau kunci jawaban.
- Penghapusan dokumen menjelaskan dampaknya pada asesmen yang sudah memakai dokumen tersebut.
- Hanya isi sumber yang dipilih guru dan konteks terkait yang dikirim ke generasi.
- Konten asesmen tidak digunakan untuk melatih model; pilih penyedia yang memenuhi kebijakan ini sebelum integrasi.
- Hasil generasi berstatus draf; guru harus meninjau dan menyetujui sebelum ekspor.
- Pemberitahuan privasi dan persetujuan ditampilkan sebelum sumber dikirim ke layanan AI.
- Kebijakan retensi dan penghapusan sumber dikonfirmasi sebelum integrasi.
