/**
 * Pemetaan jenjang/kelas ke fase Kurikulum Merdeka.
 * Fase disimpan tanpa awalan "Fase " agar konsisten dengan payload API.
 */

export const JENJANG_OPTIONS = [
  { value: "PAUD/TK", label: "PAUD / TK" },
  { value: "SD", label: "SD / MI" },
  { value: "SMP", label: "SMP / MTs" },
  { value: "SMA/SMK", label: "SMA / SMK / MA" },
] as const;

export const FASE_OPTIONS = [
  "Fondasi",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
] as const;

const KELAS_BY_JENJANG: Record<string, string[]> = {
  "PAUD/TK": ["A", "B"],
  SD: ["1", "2", "3", "4", "5", "6"],
  SMP: ["7", "8", "9"],
  "SMA/SMK": ["10", "11", "12"],
};

export function kelasOptions(jenjang: string): string[] {
  return KELAS_BY_JENJANG[jenjang] ?? KELAS_BY_JENJANG.SD;
}

export function labelJenjang(jenjang: string): string {
  const found = JENJANG_OPTIONS.find((item) => item.value === jenjang);
  return found?.label ?? jenjang;
}

/** Menghapus awalan "Fase " bila ada. */
export function stripFaseLabel(fase: string): string {
  return (fase || "").replace(/^fase\s+/i, "").trim();
}

/** Label tampilan: "Fase D", atau "Fase Fondasi". */
export function labelFase(fase: string): string {
  const clean = stripFaseLabel(fase);
  return clean ? `Fase ${clean}` : "";
}

/**
 * Menentukan fase dari jenjang + kelas.
 * PAUD/TK atau kelas A/B -> Fondasi.
 */
export function faseDariKelas(jenjang: string, kelas: string): string {
  const normalizedJenjang = (jenjang || "").toUpperCase();

  if (normalizedJenjang.includes("PAUD") || normalizedJenjang.includes("TK")) {
    return "Fondasi";
  }

  const cleanKelas = (kelas || "").trim();
  if (/^[AB]$/i.test(cleanKelas)) return "Fondasi";

  const angka = parseInt(cleanKelas, 10);
  if (Number.isNaN(angka)) return "A";

  if (angka >= 1 && angka <= 2) return "A";
  if (angka >= 3 && angka <= 4) return "B";
  if (angka >= 5 && angka <= 6) return "C";
  if (angka >= 7 && angka <= 9) return "D";
  if (angka === 10) return "E";
  if (angka >= 11 && angka <= 12) return "F";

  return "A";
}

/** Rentang kelas yang lazim untuk sebuah fase (untuk pesan peringatan). */
export function rentangKelasFase(fase: string): string {
  const clean = stripFaseLabel(fase).toLowerCase();

  if (clean.includes("fondasi")) return "PAUD/TK";
  if (clean === "a") return "kelas 1-2 SD";
  if (clean === "b") return "kelas 3-4 SD";
  if (clean === "c") return "kelas 5-6 SD";
  if (clean === "d") return "kelas 7-9 SMP";
  if (clean === "e") return "kelas 10 SMA/SMK";
  if (clean === "f") return "kelas 11-12 SMA/SMK";

  return "jenjang yang dipilih";
}

/** Apakah fase masih konsisten dengan jenjang/kelas yang dipilih. */
export function isFaseKonsisten(
  jenjang: string,
  kelas: string,
  fase: string
): boolean {
  const expected = faseDariKelas(jenjang, kelas);
  return stripFaseLabel(fase).toLowerCase() === expected.toLowerCase();
}

/** Menormalkan nilai jenjang dari data modul sumber. */
export function normalisasiJenjang(value: string): string {
  const upper = (value || "").toUpperCase();
  if (upper.includes("PAUD") || upper.includes("TK")) return "PAUD/TK";
  if (upper.includes("SMP") || upper.includes("MTS")) return "SMP";
  if (upper.includes("SMA") || upper.includes("SMK") || upper.includes("MA")) {
    return "SMA/SMK";
  }
  if (upper.includes("SD") || upper.includes("MI")) return "SD";
  return "SD";
}

/** Menormalkan fase dari data modul sumber. */
export function normalisasiFase(value: string): string {
  const clean = stripFaseLabel(value);
  if (/fondasi/i.test(clean)) return "Fondasi";
  const upper = clean.toUpperCase();
  if (FASE_OPTIONS.includes(upper as (typeof FASE_OPTIONS)[number])) {
    return upper;
  }
  return upper || "A";
}

/** Menormalkan tahun penyusunan menjadi format YYYY/YYYY. */
export function normalisasiTahunAjaran(value: string, fallback = "2026/2027"): string {
  const clean = (value || "").trim();
  if (/^\d{4}\/\d{4}$/.test(clean)) return clean;
  const single = /^(\d{4})$/.exec(clean);
  if (single) {
    const start = parseInt(single[1], 10);
    return `${start}/${start + 1}`;
  }
  return fallback;
}
