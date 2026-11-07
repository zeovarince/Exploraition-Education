/**
 * Parser JSON toleran untuk output LLM.
 *
 * Model bahasa sering membungkus JSON dengan code fence, menambahkan kalimat
 * pembuka, atau menyisakan trailing comma. Fungsi ini membersihkan hal-hal
 * tersebut sebelum `JSON.parse`.
 */

function stripCodeFences(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/^\s*```[a-zA-Z0-9_-]*\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

/**
 * Perbaikan ringan yang aman:
 * - hapus trailing comma sebelum `}` atau `]`
 * - hapus karakter kontrol yang tidak valid di dalam JSON
 */
function repairCommonJson(candidate: string): string {
  return candidate
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/**
 * Mengambil objek JSON pertama yang valid dari teks bebas.
 *
 * @throws Error bila tidak ada objek JSON yang bisa diparse.
 */
export function parseJsonLoose(raw: string): unknown {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error("Respons AI kosong.");
  }

  const cleaned = stripCodeFences(raw);

  // Kasus umum: JSON valid penuh setelah fence dibersihkan.
  try {
    return JSON.parse(cleaned);
  } catch {
    // lanjut ke ekstraksi substring
  }

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Objek JSON tidak ditemukan pada respons AI.");
  }

  const candidate = cleaned.slice(start, end + 1);

  try {
    return JSON.parse(candidate);
  } catch {
    return JSON.parse(repairCommonJson(candidate));
  }
}

/**
 * Versi non-throwing untuk pemakaian opsional.
 */
export function tryParseJsonLoose(raw: string): unknown | null {
  try {
    return parseJsonLoose(raw);
  } catch {
    return null;
  }
}
