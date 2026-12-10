import type {
  LkpdGenerateInput,
  LkpdJenis,
  LkpdLevelKesulitan,
  LkpdModePengerjaan,
  LkpdSumberMode,
  ModuleRecord,
} from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";
import type { LkpdGenerateResponse } from "@/types/lkpd";

/* =========================================================
 * 1. Bentuk state form
 * ========================================================= */

export interface LkpdIdentityForm {
  namaGuru: string;
  instansi: string;
  mataPelajaran: string;
  jenjang: string;
  kelas: string;
  fase: string;
  materi: string;
  subMateri: string;
  alokasiWaktu: string;
  tahunAjaran: string;
}

export interface LkpdPengaturanForm {
  jumlahAktivitas: number;
  jumlahSoalPerAktivitas: number;
  levelKesulitan: LkpdLevelKesulitan;
  sertakanPojokLiterasi: boolean;
  sertakanIstilahKunci: boolean;
}

export const DEFAULT_LKPD_IDENTITY: LkpdIdentityForm = {
  namaGuru: "",
  instansi: "",
  mataPelajaran: "",
  jenjang: "SD",
  kelas: "4",
  fase: "B",
  materi: "",
  subMateri: "",
  alokasiWaktu: "2 x 35 menit",
  tahunAjaran: "2026/2027",
};

export const DEFAULT_LKPD_PENGATURAN: LkpdPengaturanForm = {
  jumlahAktivitas: 3,
  jumlahSoalPerAktivitas: 4,
  levelKesulitan: "sedang",
  sertakanPojokLiterasi: true,
  sertakanIstilahKunci: true,
};

/* =========================================================
 * 2. Validasi ringan di klien
 * ========================================================= */

export type LkpdIdentityErrors = Partial<Record<keyof LkpdIdentityForm, string>>;

export function validateLkpdIdentity(
  identity: LkpdIdentityForm
): LkpdIdentityErrors {
  const errors: LkpdIdentityErrors = {};

  if (identity.namaGuru.trim().length < 3) {
    errors.namaGuru = "Nama penyusun minimal 3 karakter.";
  }
  if (identity.instansi.trim().length < 3) {
    errors.instansi = "Nama institusi minimal 3 karakter.";
  }
  if (identity.mataPelajaran.trim().length < 2) {
    errors.mataPelajaran = "Mata pelajaran minimal 2 karakter.";
  }
  if (!identity.jenjang) {
    errors.jenjang = "Pilih jenjang.";
  }
  if (!identity.kelas.trim()) {
    errors.kelas = "Pilih kelas.";
  }
  if (!identity.fase.trim()) {
    errors.fase = "Pilih fase.";
  }
  if (identity.materi.trim().length < 3) {
    errors.materi = "Materi minimal 3 karakter agar topik dapat disusun dengan tepat.";
  }
  if (!/^\d{4}\/\d{4}$/.test(identity.tahunAjaran.trim())) {
    errors.tahunAjaran = "Format tahun ajaran harus YYYY/YYYY.";
  }

  return errors;
}

export function isLkpdIdentityValid(identity: LkpdIdentityForm): boolean {
  return Object.keys(validateLkpdIdentity(identity)).length === 0;
}

/* =========================================================
 * 3. Payload generator
 * ========================================================= */

export interface BuildGenerateInputArgs {
  mode: LkpdSumberMode;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identitas: LkpdIdentityForm;
  pengaturan: LkpdPengaturanForm;
  sumber: ModuleRecord<StructuredModulAjarData> | null;
}

export function buildGenerateInput({
  mode,
  jenis,
  modePengerjaan,
  identitas,
  pengaturan,
  sumber,
}: BuildGenerateInputArgs): LkpdGenerateInput {
  return {
    mode,
    jenis,
    modePengerjaan,
    identitas: {
      namaGuru: identitas.namaGuru.trim(),
      instansi: identitas.instansi.trim(),
      mataPelajaran: identitas.mataPelajaran.trim(),
      jenjang: identitas.jenjang,
      kelas: identitas.kelas.trim(),
      fase: identitas.fase,
      materi: identitas.materi.trim(),
      subMateri: identitas.subMateri.trim() || undefined,
      alokasiWaktu: identitas.alokasiWaktu.trim() || "2 x 35 menit",
      tahunAjaran: identitas.tahunAjaran.trim(),
    },
    pengaturan: {
      jumlahAktivitas: pengaturan.jumlahAktivitas,
      jumlahSoalPerAktivitas: pengaturan.jumlahSoalPerAktivitas,
      levelKesulitan: pengaturan.levelKesulitan,
      sertakanPojokLiterasi: pengaturan.sertakanPojokLiterasi,
      sertakanIstilahKunci: pengaturan.sertakanIstilahKunci,
    },
    sumberModul:
      mode === "dari_modul" && sumber
        ? { id: sumber.id, structuredData: sumber.data }
        : undefined,
  };
}

/* =========================================================
 * 4. Prefill dari modul sumber
 * ========================================================= */

export function prefillIdentityFromModule(
  current: LkpdIdentityForm,
  record: ModuleRecord<StructuredModulAjarData>
): LkpdIdentityForm {
  const data = record.data;
  const info = data.informasiUmum;

  return {
    ...current,
    namaGuru: current.namaGuru || info?.namaPenyusun || "",
    instansi: current.instansi || info?.namaInstitusi || "",
    mataPelajaran: info?.mataPelajaran || current.mataPelajaran || record.mapel,
    jenjang: info?.jenjangSekolah
      ? normalizeJenjangValue(info.jenjangSekolah)
      : current.jenjang,
    kelas: info?.kelas || current.kelas || record.kelas,
    fase: normalizeFaseValue(info?.fase || record.fase || current.fase),
    materi: data.materiAlatBahan?.materiUtama || current.materi || record.materi,
    subMateri:
      current.subMateri ||
      data.tujuanPembelajaran?.elemenCP?.[0] ||
      "",
    alokasiWaktu: info?.alokasiWaktu || current.alokasiWaktu,
    tahunAjaran: normalizeTahunValue(
      info?.tahunPenyusunan || current.tahunAjaran
    ),
  };
}

function normalizeJenjangValue(value: string): string {
  const upper = (value || "").toUpperCase();
  if (upper.includes("PAUD") || upper.includes("TK")) return "PAUD/TK";
  if (upper.includes("SMP") || upper.includes("MTS")) return "SMP";
  if (upper.includes("SMA") || upper.includes("SMK") || upper.includes("MA")) {
    return "SMA/SMK";
  }
  return "SD";
}

function normalizeFaseValue(value: string): string {
  const clean = (value || "").replace(/^fase\s+/i, "").trim();
  if (/fondasi/i.test(clean)) return "Fondasi";
  return clean.toUpperCase() || "A";
}

function normalizeTahunValue(value: string): string {
  const clean = (value || "").trim();
  if (/^\d{4}\/\d{4}$/.test(clean)) return clean;
  const single = /^(\d{4})$/.exec(clean);
  if (single) {
    const start = parseInt(single[1], 10);
    return `${start}/${start + 1}`;
  }
  return "2026/2027";
}

/* =========================================================
 * 5. Status loading yang jujur (berbasis elapsed)
 * ========================================================= */

export function getGenerateStatus(elapsedMs: number): string {
  if (elapsedMs < 3_000) return "Menyiapkan konteks kurikulum...";
  if (elapsedMs < 12_000) return "Menyusun tujuan dan aktivitas...";
  if (elapsedMs < 25_000) return "Menyusun rubrik dan refleksi...";
  return "Masih memproses. Jangan tutup halaman.";
}

export function readGenerateError(response: LkpdGenerateResponse): string {
  if (Array.isArray(response.detail) && response.detail.length > 0) {
    return `${response.error || "LKPD gagal disusun."} ${response.detail[0]}`;
  }
  return response.error || "LKPD gagal disusun. Coba lagi.";
}
