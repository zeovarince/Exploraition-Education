/**
 * Membersihkan sintaks Markdown dan pembungkus LaTeX dari teks hasil generasi
 * agar keluaran backend selalu berupa teks biasa terstruktur (siap tampil di
 * lembar A4 maupun ekspor Word .docx tanpa simbol **, *, #, backtick, dll.).
 */

export interface PlainTextOptions {
  /** Hapus penanda bullet Markdown di awal baris/butir (mis. "- ", "* ", "• "). */
  stripLeadingListMarker?: boolean;
  /** Pertahankan jeda baris antar-paragraf (default false: gabung ke spasi tunggal). */
  preserveNewlines?: boolean;
}

const LATEX_OPERATOR_MAP: Array<[RegExp, string]> = [
  [/\\times\b/g, "×"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\cdot\b/g, "·"],
];

function cleanInlineLatex(text: string): string {
  let out = text;
  // Ubah perintah LaTeX dasar menjadi simbol Unicode yang terbaca di Word & web.
  for (const [pattern, symbol] of LATEX_OPERATOR_MAP) {
    out = out.replace(pattern, symbol);
  }
  // Hilangkan pembungkus LaTeX \( ... \), \[ ... \], dan $$ ... $$
  out = out
    .replace(/\\\(([^]*?)\\\)/g, "$1")
    .replace(/\\\[([^]*?)\\\]/g, "$1")
    .replace(/\$\$([^$]+?)\$\$/g, "$1");
  // Hilangkan $...$ tunggal bila isinya ekspresi (bukan nominal uang seperti $100).
  out = out.replace(
    /(^|[\s([{"'“‘])\$([^\s$][^$\n]*?[^\s$]|[^\s$\d])\$(?=[\s.,;:!?)\]}"'”’]|$)/g,
    (match, prefix: string, inner: string) => {
      if (/^\d+(?:[.,]\d+)?$/.test(inner.trim())) return match;
      return `${prefix}${inner.trim()}`;
    }
  );
  return out;
}

export function stripMarkdownSyntax(
  input: string,
  options: PlainTextOptions = {}
): string {
  if (!input) return "";

  let text = input.replace(/\r\n?/g, "\n");

  // 1. Lepas fenced code block (```lang ... ```) dengan mempertahankan isinya.
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, "$1");

  // 2. Ubah gambar/tautan Markdown ![alt](url) dan [label](url) menjadi teks labelnya.
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|[^)\s]+)\)/g, "$1");

  // 3. Hapus garis horizontal Markdown (---, ***, ___) yang berdiri sendiri.
  text = text.replace(/^\s*(?:[-*_]\s*){3,}$/gm, "");

  // 4. Hapus penanda heading (# .. ######) dan blockquote (>) di awal baris.
  text = text.replace(/^\s*#{1,6}\s+/gm, "");
  text = text.replace(/^\s*>\s?/gm, "");

  // 5. Hapus penanda bullet Markdown di awal baris bila diminta (untuk item daftar).
  if (options.stripLeadingListMarker) {
    text = text.replace(/^\s*(?:[-*+•▪◦])\s+/gm, "");
  }

  // 6. Hapus inline code (`kode`), bold+italic (***teks*** / ___teks___),
  //    bold (**teks** / __teks__), dan strikethrough (~~teks~~).
  text = text.replace(/`([^`\n]+)`/g, "$1");
  text = text.replace(/\*\*\*([^*\n]+?)\*\*\*/g, "$1");
  text = text.replace(/\*\*([^*\n]+?)\*\*/g, "$1");
  text = text.replace(/(^|[^\w])___([^_\n]+?)___(?=[^\w]|$)/g, "$1$2");
  text = text.replace(/(^|[^\w])__([^_\n]+?)__(?=[^\w]|$)/g, "$1$2");
  text = text.replace(/~~([^~\n]+?)~~/g, "$1");

  // 7. Hapus italic *teks* dan _teks_ secara selektif agar operator matematika
  //    (mis. "2 * 3") atau snake_case ("pilihan_ganda") tetap utuh.
  text = text.replace(
    /(^|[\s([{"'“‘])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=[\s.,;:!?)\]}"'”’]|$)/g,
    "$1$2"
  );
  text = text.replace(
    /(^|[\s([{"'“‘])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=[\s.,;:!?)\]}"'”’]|$)/g,
    "$1$2"
  );

  // 8. Bersihkan sisa pembungkus LaTeX bila ada.
  text = cleanInlineLatex(text);

  // 9. Rapikan spasi / baris kosong.
  if (options.preserveNewlines) {
    text = text
      .split("\n")
      .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } else {
    text = text.replace(/\s+/g, " ").trim();
  }

  return text;
}
