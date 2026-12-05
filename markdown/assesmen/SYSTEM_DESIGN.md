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

Metadata hasil tebakan tidak boleh dipakai tanpa pemeriksaan guru. PDF pindai/OCR ditunda dari MVP kecuali sudah dipilih sebagai kebutuhan awal.

## Pemilihan sumber dan kompatibilitas

- Asesmen harian membatasi satu dokumen; UTS/UAS mendukung beberapa dokumen.
- Modul dan LKPD dapat dicampur dalam mode pustaka.
- Mata pelajaran harus sama pada semua sumber.
- Perbedaan jenjang, kelas, semester, atau kurikulum ditampilkan sebelum lanjut. Aturan apakah konflik tersebut selalu memblokir atau dapat disetujui guru perlu diputuskan.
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

Format JSON Schema final dibuat saat implementasi agar tervalidasi di server.

## Validasi sebelum disetujui

- Total dan jumlah per tipe cocok dengan pilihan guru.
- PG memiliki tepat satu opsi benar.
- PG kompleks memenuhi jumlah kunci benar yang disepakati.
- Jumlah opsi dan pasangan lengkap; tidak ada label/nomor ganda.
- Setiap butir memiliki materi dan indikator.
- Setiap esai memiliki jawaban yang diharapkan dan rubrik.
- Jumlah skor sesuai nilai maksimum paket.
- Tidak ada butir kosong atau butir berulang yang jelas.
- Referensi sumber tersedia untuk guru.
- Konflik metadata sumber sudah ditangani.

## Ekspor

DOCX dihasilkan dari satu snapshot versi asesmen agar lembar soal, kunci, dan kisi-kisi konsisten. Ekspor minimal:

1. **Lembar soal:** identitas peserta, instruksi, butir, dan ruang jawaban sesuai kebutuhan; tanpa kunci.
2. **Kunci dan pedoman penilaian:** kunci semua tipe, rubrik esai, dan skor.
3. **Kisi-kisi:** nomor soal, materi/bab, indikator, tipe, jumlah, serta metadata tambahan yang diputuskan.

Markdown ini adalah spesifikasi isi. Untuk mempertahankan tampilan Word, implementasi perlu memakai template DOCX yang disetujui sebagai sumber format dan mengisi bagian-bagiannya.

## Keamanan dan privasi

- Berkas sumber dan ekspor dibatasi untuk pemilik atau pengguna yang diberi akses.
- Kredensial AI hanya tersimpan di server.
- Log tidak mencatat isi lengkap dokumen atau kunci jawaban.
- Penghapusan dokumen menjelaskan dampaknya pada asesmen yang sudah memakai dokumen tersebut.
- Penyedia AI dan kebijakan retensi data dipilih sebelum integrasi.
