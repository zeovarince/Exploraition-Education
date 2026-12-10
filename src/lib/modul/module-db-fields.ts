export interface ResolveModuleDbFieldsInput {
  identitas?: {
    bab?: string | null;
    topik?: string | null;
  } | null;
  judulBab?: string | null;
  bab?: string | null;
  topik?: string | null;
  title?: string | null;
  structuredData: {
    informasiUmum?: {
      bab?: string | null;
      topik?: string | null;
      kelas?: string | null;
    } | null;
  };
}

export interface ModuleDbBabTopik {
  judul_bab: string;
  topik: string | null;
}

function cleanText(value?: string | null): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Memetakan kolom `judul_bab` dan `topik` untuk tabel `modules` dari data identitas
 * (bukan dari `materiAlatBahan.materiUtama` atau `tujuanPembelajaran.tujuan[0]`).
 */
export function resolveModuleDbFields(
  input: ResolveModuleDbFieldsInput
): ModuleDbBabTopik {
  const info = input.structuredData?.informasiUmum;
  const kelas = cleanText(info?.kelas) || "1";

  const judul_bab =
    cleanText(input.identitas?.bab) ||
    cleanText(input.judulBab) ||
    cleanText(input.bab) ||
    cleanText(info?.bab) ||
    cleanText(input.title) ||
    `Bab ${kelas}`;

  const resolvedTopik =
    cleanText(input.identitas?.topik) ||
    cleanText(input.topik) ||
    cleanText(info?.topik);

  return {
    judul_bab,
    topik: resolvedTopik || null,
  };
}
