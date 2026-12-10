import type { Metadata } from "next";

export const DEFAULT_SITE_TITLE =
  "Modulin - Generator Modul Ajar AI untuk Kurikulum Merdeka";
export const SITE_TITLE_TEMPLATE = "%s | Modulin";

export interface PageMetaConfig {
  title: string;
  description: string;
  indexable: boolean;
  priority?: number;
  changeFrequency?: "daily" | "weekly" | "monthly" | "yearly";
}

export const PAGE_METADATA = {
  "/": {
    title: DEFAULT_SITE_TITLE,
    description:
      "Buat modul ajar lengkap sesuai Kurikulum Merdeka dalam hitungan menit. AI yang memahami PBL, PjBL, Discovery Learning, dan model pembelajaran lainnya.",
    indexable: true,
    priority: 1,
    changeFrequency: "weekly",
  },
  "/fitur": {
    title: "Fitur",
    description:
      "Jelajahi fitur Modulin: generator Modul Ajar, LKPD, Asesmen Kurikulum Merdeka, dan ekspor DOCX siap pakai.",
    indexable: true,
    priority: 0.9,
    changeFrequency: "weekly",
  },
  "/tentang": {
    title: "Tentang & Panduan Kurikulum Merdeka",
    description:
      "Pelajari cara kerja Modulin dan panduan penyusunan Modul Ajar 10 komponen sesuai Kurikulum Merdeka.",
    indexable: true,
    priority: 0.8,
    changeFrequency: "monthly",
  },
  "/login": {
    title: "Masuk & Daftar",
    description:
      "Masuk dengan akun Google atau email untuk menyimpan Modul Ajar, LKPD, dan Asesmen ke cloud Modulin.",
    indexable: true,
    priority: 0.7,
    changeFrequency: "monthly",
  },
  "/kebijakan-privasi": {
    title: "Kebijakan Privasi",
    description:
      "Kebijakan privasi dan perlindungan data pengguna pada platform generator perangkat ajar AI Modulin.",
    indexable: true,
    priority: 0.4,
    changeFrequency: "yearly",
  },
  "/syarat-ketentuan": {
    title: "Syarat & Ketentuan",
    description:
      "Syarat layanan dan ketentuan penggunaan generator perangkat ajar AI Modulin.",
    indexable: true,
    priority: 0.4,
    changeFrequency: "yearly",
  },
  "/dashboard": {
    title: "Dashboard",
    description:
      "Ringkasan perangkat ajar, pintasan pembuatan Modul Ajar, LKPD, dan Asesmen di Modulin.",
    indexable: false,
  },
  "/create": {
    title: "Buat Modul Ajar",
    description:
      "Susun Modul Ajar Kurikulum Merdeka 10 komponen dengan pilihan model pembelajaran aktif.",
    indexable: false,
  },
  "/editor": {
    title: "Editor Modul Ajar",
    description:
      "Tinjau, sunting, simpan ke cloud, dan ekspor Modul Ajar Kurikulum Merdeka ke format Word (.docx).",
    indexable: false,
  },
  "/riwayat": {
    title: "Riwayat Perangkat Ajar",
    description:
      "Kelola riwayat Modul Ajar dan LKPD yang tersimpan di perangkat maupun cloud Modulin.",
    indexable: false,
  },
  "/lkpd/create": {
    title: "Buat LKPD",
    description:
      "Buat Lembar Kerja Peserta Didik (LKPD) dari Modul Ajar atau secara mandiri sesuai Kurikulum Merdeka.",
    indexable: false,
  },
  "/lkpd/editor": {
    title: "Editor LKPD",
    description:
      "Sunting aktivitas, soal, pratinjau dokumen, dan ekspor LKPD ke format Word (.docx).",
    indexable: false,
  },
  "/assesmen/buat": {
    title: "Buat Asesmen",
    description:
      "Susun paket asesmen PH, UTS, atau UAS lengkap dengan kisi-kisi, kunci jawaban, dan ekspor DOCX.",
    indexable: false,
  },
  "/assesmen/sumber": {
    title: "Pustaka Sumber Asesmen",
    description:
      "Kelola bahan sumber ajar untuk penyusunan soal asesmen berbasis konteks Kurikulum Merdeka.",
    indexable: false,
  },
} as const satisfies Record<string, PageMetaConfig>;

export type AppRouteKey = keyof typeof PAGE_METADATA;

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "https://modulin-ai.my.id";
  return raw.replace(/\/+$/, "");
}

export function getPageMetadata(route: AppRouteKey): Metadata {
  const config = PAGE_METADATA[route];
  return {
    title: config.title,
    description: config.description,
    ...(config.indexable ? {} : { robots: { index: false, follow: false } }),
  };
}
