import type { StructuredModulAjarData } from "@/types/modul";

export type LkpdJenis =
  | "latihan"
  | "praktikum"
  | "proyek"
  | "studi_kasus"
  | "asesmen_formatif";

export type LkpdModePengerjaan = "individu" | "kelompok";
export type LkpdLevelKesulitan = "dasar" | "sedang" | "tinggi";
export type LkpdSumberMode = "manual" | "dari_modul";

export type LkpdAktivitasTipe =
  | "membaca_menjawab"
  | "tabel_analisis"
  | "menulis_kreatif"
  | "praktikum"
  | "studi_kasus"
  | "diskusi"
  | "pilihan_ganda"
  | "isian_singkat";

export interface LkpdIdentitas {
  namaPenyusun: string;
  namaInstitusi: string;
  mataPelajaran: string;
  jenjang: string;
  fase: string;
  kelas: string;
  materi: string;
  subMateri?: string;
  alokasiWaktu: string;
  tahunPenyusunan: string;
  semester?: string;
}

export interface LkpdStimulus {
  judul?: string;
  paragraf: string[];
}

export interface LkpdPertanyaan {
  nomor: number;
  teks: string;
  tipeJawaban: "uraian" | "centang" | "pilihan_ganda" | "isian_singkat";
  opsi?: string[];
  barisJawaban?: number;
}

export interface LkpdTabel {
  kolom: string[];
  baris: string[][];
  barisKosongTambahan?: number;
}

export interface LkpdAktivitas {
  id: string;
  judul: string;
  tipe: LkpdAktivitasTipe;
  instruksi: string;
  stimulus?: LkpdStimulus;
  pertanyaan?: LkpdPertanyaan[];
  tabel?: LkpdTabel;
  kataKunci?: Array<{ kata: string; jenisDiharapkan?: string }>;
  alatBahan?: string[];
  langkahKerja?: string[];
}

export interface LkpdRubrikAspek {
  aspek: string;
  sangatBaik: string;
  baik: string;
  cukup: string;
  perluBimbingan: string;
}

export interface StructuredLkpdData {
  id?: string;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identitas: LkpdIdentitas;
  tujuanPembelajaran: string[];
  petunjukBelajar: string[];
  pojokLiterasi: {
    judul: string;
    hook?: string;
    paragraf: string[];
    contoh: Array<{ teks: string; keterangan?: string }>;
    istilahKunci?: Array<{ istilah: string; definisi: string }>;
  };
  aktivitas: LkpdAktivitas[];
  refleksi: {
    instruksi: string;
    pernyataan: string[];
    skala: string[];
  };
  rubrik: {
    instruksi: string;
    aspek: LkpdRubrikAspek[];
    skorMaks: number;
    rumusNilai: string;
  };
  lembarPengesahan: {
    kotaTanggal?: string;
    guru: {
      nama: string;
      nip: string;
      jabatan?: string;
    };
  };
  sumberModulId?: string;
  createdAt?: string;
}

export interface LkpdGenerateInput {
  mode: LkpdSumberMode;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identitas: {
    namaGuru: string;
    instansi: string;
    mataPelajaran: string;
    jenjang: string;
    kelas: string;
    fase: string;
    materi: string;
    subMateri?: string;
    alokasiWaktu?: string;
    tahunAjaran: string;
  };
  pengaturan: {
    jumlahAktivitas: number;
    jumlahSoalPerAktivitas: number;
    levelKesulitan: LkpdLevelKesulitan;
    sertakanPojokLiterasi: boolean;
    sertakanIstilahKunci: boolean;
  };
  sumberModul?: {
    id?: string;
    structuredData: StructuredModulAjarData;
  };
}

/**
 * Pembungkus riwayat perangkat ajar.
 * Diperlukan agar setiap record punya identitas stabil yang bisa dirujuk
 * oleh `sumberModulId` saat membuat LKPD turunan.
 */
export interface ModuleRecord<
  T = StructuredModulAjarData | StructuredLkpdData,
> {
  id: string;
  jenis: "modul_ajar" | "lkpd";
  title: string;
  mapel: string;
  kelas: string;
  fase: string;
  materi: string;
  updatedAt: string;
  sumberModulId?: string;
  pendingSync?: boolean;
  cloudOwnerEmail?: string;
  legacyLocalId?: string;
  data: T;
}

export interface LkpdGenerateResponse {
  success: boolean;
  structuredData?: StructuredLkpdData;
  htmlContent?: string;
  durasiMs?: number;
  warnings?: string[];
  model?: string;
  error?: string;
  detail?: string[];
  fields?: string[];
}
