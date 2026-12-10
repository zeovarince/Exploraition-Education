export type TourPageKey = "dashboard" | "create" | "editor";

export interface TourStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
  placement?: "bottom" | "top" | "left" | "right";
}

export interface PageInfoGuide {
  title: string;
  summary: string;
  tips: string[];
  tourPage?: TourPageKey;
}

export const TOUR_EVENT_NAME = "modulin_start_tour";

export function tourStorageKey(page: TourPageKey): string {
  return `modulin_tour_seen_${page}_v1`;
}

export const WORKSPACE_TOUR_STEPS: Record<TourPageKey, TourStep[]> = {
  dashboard: [
    {
      id: "dashboard-create",
      targetSelector: '[data-tour="dashboard-create-primary"]',
      title: "Buat perangkat ajar baru",
      description:
        "Mulai menyusun Modul Ajar Kurikulum Merdeka 10 komponen langsung dari tombol utama ini.",
      placement: "bottom",
    },
    {
      id: "dashboard-recent",
      targetSelector: '[data-tour="dashboard-recent"]',
      title: "Daftar perangkat ajar terpadu",
      description:
        "Modul Ajar, LKPD, dan Asesmen terbaru muncul di satu tempat. Saring berdasarkan jenis atau unduh Word langsung dari baris dokumen.",
      placement: "bottom",
    },
    {
      id: "dashboard-resume",
      targetSelector: '[data-tour="dashboard-resume"]',
      title: "Lanjutkan draf terakhir",
      description:
        "Buka kembali modul terakhir yang sedang dikerjakan untuk disunting di lembar A4, atau langsung unduh berkas .docx.",
      placement: "left",
    },
    {
      id: "dashboard-info",
      targetSelector: '[data-tour="navbar-info-button"]',
      title: "Ikon informasi & panduan",
      description:
        "Klik ikon i di bilah atas kapan saja untuk melihat ringkasan halaman atau memutar ulang panduan interaktif ini.",
      placement: "bottom",
    },
  ],
  create: [
    {
      id: "create-stepper",
      targetSelector: '[data-tour="create-stepper"]',
      title: "Alur 3 langkah penyusunan",
      description:
        "Pilih model pembelajaran terlebih dahulu, isi identitas perangkat ajar, lalu sistem menyusun 10 komponen lengkap secara otomatis.",
      placement: "bottom",
    },
    {
      id: "create-stage",
      targetSelector: '[data-tour="create-stage"]',
      title: "Isi identitas & data opsional",
      description:
        "Pada tahap Identitas, NIP/NUPTK guru, logo sekolah, data kepala sekolah, dan catatan konteks kelas bersifat opsional. Arahkan kursor atau klik ikon i pada label untuk penjelasan singkat.",
      placement: "top",
    },
    {
      id: "create-info",
      targetSelector: '[data-tour="navbar-info-button"]',
      title: "Putar ulang panduan",
      description:
        "Gunakan ikon i di sudut kanan atas kapan pun ingin membuka catatan bantuan atau mengulang tur halaman ini.",
      placement: "bottom",
    },
  ],
  editor: [
    {
      id: "editor-paper",
      targetSelector: '[data-tour="editor-paper"]',
      title: "Sunting langsung di lembar A4",
      description:
        "Klik teks, daftar poin, sintaks kegiatan, tabel rubrik, atau blok tanda tangan langsung pada kertas A4. Perubahan tersimpan otomatis di perangkat.",
      placement: "top",
    },
    {
      id: "editor-outline",
      targetSelector: '[data-tour="editor-outline"]',
      title: "Navigasi 10 komponen",
      description:
        "Gunakan daftar susunan dokumen di sisi kiri untuk melompat cepat ke komponen tertentu hingga lembar pengesahan.",
      placement: "right",
    },
    {
      id: "editor-actions",
      targetSelector: '[data-tour="editor-actions"]',
      title: "Logo, simpan, PDF, dan Word",
      description:
        "Pasang logo instansi untuk kop surat, simpan ke akun, cetak sebagai PDF, atau unduh dokumen Word (.docx) yang rapi siap pakai.",
      placement: "bottom",
    },
  ],
};

export function resolvePageInfoGuide(pathname: string | null): PageInfoGuide {
  const path = pathname || "";

  if (path.startsWith("/dashboard")) {
    return {
      title: "Meja Kerja Modulin",
      summary:
        "Pusat pengelolaan perangkat ajar Kurikulum Merdeka milikmu dalam satu halaman.",
      tips: [
        "Modul Ajar (setara RPP): rencana pembelajaran lengkap 10 komponen untuk satu bab/pertemuan.",
        "LKPD (Lembar Kerja Peserta Didik): lembar tugas, latihan, atau praktikum yang dibagikan ke siswa.",
        "Asesmen (PH, UTS, UAS): paket soal evaluasi lengkap dengan kisi-kisi, kunci jawaban, dan pedoman skor.",
      ],
      tourPage: "dashboard",
    };
  }

  if (path.startsWith("/create")) {
    return {
      title: "Penyusun Modul Ajar",
      summary:
        "Susun Modul Ajar 10 komponen Kurikulum Merdeka dalam tiga langkah singkat.",
      tips: [
        "Fase dihitung otomatis berdasarkan Jenjang dan Kelas yang dipilih.",
        "NIP/NUPTK guru, logo sekolah, dan data pengesahan kepala sekolah bersifat opsional.",
        "Isi Catatan Konteks Kelas bila ingin menyesuaikan aktivitas dengan kondisi sarana sekolah.",
      ],
      tourPage: "create",
    };
  }

  if (path.startsWith("/editor")) {
    return {
      title: "Editor Lembar A4",
      summary:
        "Sunting isi Modul Ajar secara langsung di atas pratinjau dokumen siap cetak.",
      tips: [
        "Klik teks atau tabel mana saja pada lembar A4 untuk langsung mengubahnya.",
        "Skor total rubrik asesmen dihitung otomatis saat bobot nilai diubah.",
        "Hasil ekspor Word (.docx) dan Cetak/PDF selalu mengikuti isi terbaru di layar.",
      ],
      tourPage: "editor",
    };
  }

  if (path.startsWith("/riwayat")) {
    return {
      title: "Riwayat Perangkat Ajar",
      summary:
        "Arsip seluruh Modul Ajar, LKPD, dan Paket Asesmen yang tersimpan di perangkat maupun akun.",
      tips: [
        "Ketik nama mata pelajaran, materi, atau nama penyusun di kolom pencarian untuk menyaring cepat.",
        "Klik baris dokumen mana saja untuk membukanya kembali di editor terkait.",
      ],
    };
  }

  if (path.startsWith("/lkpd")) {
    return {
      title: "Penyusun & Editor LKPD",
      summary:
        "Buat Lembar Kerja Peserta Didik dari nol atau turunkan langsung dari Modul Ajar yang sudah ada.",
      tips: [
        "Mode Dari Modul Ajar otomatis menyelaraskan tujuan pembelajaran dan identitas kelas.",
        "Pratinjau dokumen dapat langsung dicetak atau diekspor ke format Word (.docx).",
      ],
    };
  }

  if (path.startsWith("/assesmen/sumber")) {
    return {
      title: "Bank Sumber Materi",
      summary:
        "Kelola Modul Ajar, LKPD, dan dokumen acuan yang akan dipakai untuk menyusun soal asesmen.",
      tips: [
        "Periksa dan tandai sumber sebagai sudah diperiksa agar siap dipilih saat menyusun soal.",
        "Modul Ajar dan LKPD yang kamu buat otomatis tersedia di daftar sumber ini.",
      ],
    };
  }

  if (path.startsWith("/assesmen")) {
    return {
      title: "Penyusun Paket Asesmen",
      summary:
        "Susun soal Penilaian Harian, UTS, atau UAS lengkap dengan kisi-kisi, kunci jawaban, dan rubrik.",
      tips: [
        "Kamu dapat menyusun soal dari Bank Sumber materi atau menulis konteks bab secara manual.",
        "Tinjau dan setujui setiap butir soal sebelum mengekspor paket dokumen Word (.docx).",
      ],
    };
  }

  return {
    title: "Informasi Ruang Kerja",
    summary:
      "Gunakan bilah navigasi atas untuk berpindah antara Dashboard, Buat Modul, LKPD, Asesmen, dan Riwayat.",
    tips: [
      "Seluruh dokumen dapat disunting langsung lalu diekspor ke Word (.docx) atau PDF.",
    ],
  };
}
