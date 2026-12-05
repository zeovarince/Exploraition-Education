# Rancangan Schema Generator Asesmen

Schema ini adalah rancangan logis untuk menyepakati konsep data. Nama tabel, tipe kolom, dan migrasi database ditentukan saat implementasi.

## Entitas

### User

Mewakili akun guru atau pengelola.

| Field | Makna |
|---|---|
| id | ID unik |
| name | Nama tampilan |
| email | Identitas masuk, jika akun menggunakan email |
| role | Teacher atau Admin |
| created_at, updated_at | Waktu pembuatan dan perubahan |

### SourceDocument

Satu Modul atau LKPD yang tersimpan di pustaka.

| Field | Makna |
|---|---|
| id | ID unik |
| owner_id | Pemilik dokumen |
| kind | MODULE atau LKPD |
| title | Judul yang dikenali atau diisi guru |
| file_name, file_type, storage_key | Identitas dan lokasi berkas |
| subject | Mata pelajaran |
| education_level | Jenjang |
| grade | Kelas |
| semester, school_year | Semester dan tahun ajaran bila tersedia |
| curriculum | Kurikulum atau format sekolah |
| chapters | Daftar bab/topik |
| learning_objectives | CP/TP/ATP, KD, atau tujuan lain |
| extracted_text | Teks hasil ekstraksi atau referensi ke penyimpanan terpisah |
| parse_status | PENDING, REVIEW_REQUIRED, READY, FAILED |
| metadata_confirmed_at | Waktu guru menyetujui metadata |
| created_at, updated_at | Waktu pembuatan dan perubahan |

### Assessment

Satu paket Penilaian Harian, UTS, atau UAS.

| Field | Makna |
|---|---|
| id | ID unik |
| owner_id | Guru pemilik |
| title | Judul paket |
| assessment_type | DAILY, MIDTERM, atau FINAL |
| source_mode | LIBRARY atau SELF_AUTHORED |
| subject, education_level, grade | Identitas materi/kelas final |
| semester, school_year, curriculum | Konteks kurikulum |
| exam_date, duration_minutes | Jadwal dan durasi bila dibutuhkan |
| status | DRAFT, GENERATING, REVIEW, APPROVED, EXPORTED |
| total_items | Nilai turunan dari kisi-kisi/butir |
| total_points | Nilai maksimum paket, default 100 dan dapat diubah guru |
| item_scoring_method | Pembagian rata; koreksi sisa pembulatan agar jumlah tepat sama dengan total_points |
| complex_choice_scoring | ALL_OR_NOTHING atau PARTIAL_NO_NEGATIVE |
| created_at, updated_at, approved_at | Jejak waktu |

### AssessmentVersion

Snapshot asesmen yang disetujui. Penyuntingan setelah persetujuan menghasilkan nomor versi berikutnya, tanpa menimpa snapshot lama.

| Field | Makna |
|---|---|
| id, assessment_id | Identitas dan asesmen pemilik |
| version_number | Nomor versi berurutan |
| status | APPROVED atau SUPERSEDED |
| snapshot | Metadata, kisi-kisi, butir, kunci, rubrik, dan referensi versi tersebut |
| approved_by, approved_at | Guru dan waktu persetujuan |
| created_at | Waktu pembuatan snapshot |

### AssessmentSource

Relasi banyak-ke-banyak antara asesmen dan sumber. Digunakan untuk UTS/UAS yang mengambil beberapa dokumen.

| Field | Makna |
|---|---|
| assessment_id | Asesmen |
| source_document_id | Dokumen sumber |
| order_index | Urutan sumber pada ringkasan |
| selected_chapters | Bab/topik yang dipakai |

Pasangan asesmen dan dokumen harus unik. Untuk LIBRARY harus ada minimal satu sumber. Untuk SELF_AUTHORED, relasi sumber harus kosong.

### BlueprintRow

Satu alokasi kisi-kisi yang berisi materi, indikator, dan rencana jumlah butir.

| Field | Makna |
|---|---|
| id, assessment_id | Identitas dan pemilik asesmen |
| source_document_id | Dokumen sumber terkait, opsional untuk Buat Sendiri |
| chapter, material | Bab dan materi |
| learning_objective | Tujuan/kompetensi |
| indicator | Indikator soal |
| cognitive_level | Tingkat kognitif bila digunakan |
| difficulty | Mudah, sedang, atau sulit bila digunakan |
| question_type | Tipe butir |
| planned_count | Jumlah soal rencana |
| points_per_item | Skor per butir atau bobot rencana |
| order_index | Urutan tampilan |

### QuestionItem

Butir soal hasil generasi atau input manual.

| Field | Makna |
|---|---|
| id, assessment_id, blueprint_row_id | Relasi |
| item_number | Nomor soal |
| question_type | PG, PG_COMPLEX, MATCHING, atau ESSAY |
| prompt | Naskah soal |
| points | Skor butir |
| answer_key | Kunci teks untuk tipe yang sesuai |
| explanation | Penjelasan kunci, opsional |
| source_excerpt | Kutipan atau bagian sumber untuk peninjauan |
| review_status | DRAFT, NEEDS_REVIEW, APPROVED, REJECTED |
| created_at, updated_at | Waktu pembuatan dan perubahan |

### QuestionOption

Pilihan jawaban untuk pilihan ganda.

| Field | Makna |
|---|---|
| id, question_item_id | Relasi |
| label | A, B, C, D, atau label lain |
| content | Isi pilihan |
| is_correct | Apakah jawaban benar |
| order_index | Urutan pilihan |

PG harus memiliki tepat satu is_correct. PG_COMPLEX wajib memiliki minimal dua opsi is_correct; complex_choice_scoring menentukan skor semua-benar atau proporsional tanpa nilai negatif.

### MatchingPair

Pasangan pernyataan dan jawaban pada satu butir menjodohkan.

| Field | Makna |
|---|---|
| id, question_item_id | Relasi |
| prompt_side | Pernyataan/premis |
| answer_side | Jawaban pasangan |
| correct_answer_id | Referensi pasangan benar, jika pilihan jawaban dipisahkan |
| order_index | Urutan tampilan |

### RubricCriterion

Kriteria dan skor untuk jawaban uraian.

| Field | Makna |
|---|---|
| id, question_item_id | Relasi ke soal esai |
| criterion | Aspek yang dinilai |
| expected_answer | Poin jawaban yang diharapkan |
| max_points | Skor maksimum kriteria |
| score_descriptors | Deskripsi capaian/tingkat skor |

### ExportArtifact

Catatan dokumen yang dihasilkan.

| Field | Makna |
|---|---|
| id, assessment_id | Relasi |
| artifact_type | STUDENT_QUESTIONS, ANSWER_KEY, BLUEPRINT, atau COMBINED |
| version | Versi asesmen yang diekspor |
| storage_key | Lokasi berkas sementara/permanen sesuai kebijakan backend |
| created_at | Waktu ekspor |

## Relasi utama

- User memiliki banyak SourceDocument dan Assessment.
- Assessment terhubung ke banyak SourceDocument melalui AssessmentSource.
- Assessment memiliki banyak BlueprintRow dan QuestionItem.
- Assessment memiliki beberapa AssessmentVersion; setiap versi menyimpan snapshot paket yang disetujui.
- BlueprintRow merencanakan satu atau lebih QuestionItem.
- QuestionItem dapat memiliki QuestionOption, MatchingPair, dan RubricCriterion sesuai tipenya.
- Assessment dapat memiliki beberapa ExportArtifact dari versi yang berbeda.

Pada implementasi frontend sementara, berkas dibuat sebagai Blob URL di browser dan tidak dicatat sebagai `ExportArtifact`; entitas ini dipakai saat ekspor backend memiliki penyimpanan serta retensi yang disepakati.

## Invarian data

- Jumlah butir aktual per tipe harus sama dengan rencana sebelum status APPROVED.
- Setiap butir yang disetujui sudah ditinjau guru dan tidak berisi teks pratinjau.
- Setiap butir memiliki tepat satu BlueprintRow atau pemetaan yang setara.
- Pilihan ganda kompleks harus memiliki minimal dua opsi benar.
- Total skor butir harus tepat sama dengan Assessment.total_points setelah penyesuaian pembulatan.
- Skor opsi, pasangan, dan rubrik tidak boleh melebihi skor butir.
- Kunci hanya tampil di ekspor guru.
- Perubahan asesmen yang sudah disetujui membuat versi baru atau mengembalikan status ke REVIEW.
