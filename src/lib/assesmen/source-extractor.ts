import type { AssessmentSourceSection } from "@/types/assesmen";
import type { StructuredLkpdData } from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";

/**
 * Mengubah Modul Ajar / LKPD terstruktur menjadi bagian teks untuk RAG Lapis 2.
 * Aman dipakai di client maupun server (tanpa dependensi Node).
 */

const MAX_SECTION_CHARS = 4000;
const DEFAULT_CONTENT_CHARS = 6000;

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;|&gt;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[<>]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function list(values: unknown): string[] {
  return Array.isArray(values) ? values.map(cleanText).filter(Boolean) : [];
}

function bullets(values: string[]): string {
  return values.map((value) => "- " + value).join("\n");
}

function truncate(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  const cut = value.slice(0, maxChars);
  const lastBreak = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("\n"));
  return (lastBreak > maxChars * 0.6 ? cut.slice(0, lastBreak + 1) : cut).trim();
}

function section(id: string, heading: string, parts: string[]): AssessmentSourceSection | null {
  const content = truncate(parts.map((part) => part.trim()).filter(Boolean).join("\n"), MAX_SECTION_CHARS);
  return content ? { id, heading, content } : null;
}

function compact(sections: Array<AssessmentSourceSection | null>): AssessmentSourceSection[] {
  return sections.filter((item): item is AssessmentSourceSection => item !== null);
}

export function extractSourceSectionsFromModul(data: StructuredModulAjarData): AssessmentSourceSection[] {
  if (!data || typeof data !== "object") return [];
  const tujuan = data.tujuanPembelajaran;
  const materi = data.materiAlatBahan;
  const kegiatan = data.kegiatanPembelajaran;
  const asesmen = data.asesmen;
  const pengayaan = data.pengayaanRemedial;

  return compact([
    section("tujuan", "Tujuan Pembelajaran", [
      cleanText(tujuan?.faseCP) ? "Capaian: " + cleanText(tujuan?.faseCP) : "",
      bullets(list(tujuan?.tujuan)),
      list(tujuan?.pertanyaanPemantik).length ? "Pertanyaan pemantik:\n" + bullets(list(tujuan?.pertanyaanPemantik)) : "",
    ]),
    section("materi", "Materi Utama", [cleanText(materi?.materiUtama)]),
    section("kegiatan-inti", "Kegiatan Inti", Array.isArray(kegiatan?.inti)
      ? kegiatan.inti.map((tahap) => [
          cleanText(tahap?.tahapSintaks),
          cleanText(tahap?.aktivitasGuru) ? "Guru: " + cleanText(tahap?.aktivitasGuru) : "",
          cleanText(tahap?.aktivitasSiswa) ? "Peserta didik: " + cleanText(tahap?.aktivitasSiswa) : "",
        ].filter(Boolean).join(" — "))
      : []),
    section("asesmen", "Asesmen & Rubrik", [
      cleanText(asesmen?.targetPenilaian) ? "Target: " + cleanText(asesmen?.targetPenilaian) : "",
      cleanText(asesmen?.kriteriaKetercapaian) ? "Kriteria ketercapaian: " + cleanText(asesmen?.kriteriaKetercapaian) : "",
      Array.isArray(asesmen?.rubrik)
        ? bullets(asesmen.rubrik.map((row) => [cleanText(row?.aspek), cleanText(row?.kriteria)].filter(Boolean).join(": ")).filter(Boolean))
        : "",
    ]),
    section("pengayaan-remedial", "Pengayaan/Remedial", [
      cleanText(pengayaan?.pengayaan) ? "Pengayaan: " + cleanText(pengayaan?.pengayaan) : "",
      cleanText(pengayaan?.remedial) ? "Remedial: " + cleanText(pengayaan?.remedial) : "",
    ]),
  ]);
}

export function extractSourceSectionsFromLkpd(data: StructuredLkpdData): AssessmentSourceSection[] {
  if (!data || typeof data !== "object") return [];
  const literasi = data.pojokLiterasi;
  const rubrik = data.rubrik;

  return compact([
    section("tujuan", "Tujuan Pembelajaran", [bullets(list(data.tujuanPembelajaran))]),
    section("pojok-literasi", "Pojok Literasi", [
      cleanText(literasi?.judul),
      cleanText(literasi?.hook),
      ...list(literasi?.paragraf),
      Array.isArray(literasi?.contoh)
        ? bullets(literasi.contoh.map((item) => [cleanText(item?.teks), cleanText(item?.keterangan)].filter(Boolean).join(" — ")).filter(Boolean))
        : "",
      Array.isArray(literasi?.istilahKunci)
        ? bullets(literasi.istilahKunci.map((item) => [cleanText(item?.istilah), cleanText(item?.definisi)].filter(Boolean).join(": ")).filter(Boolean))
        : "",
    ]),
    section("aktivitas", "Aktivitas", Array.isArray(data.aktivitas)
      ? data.aktivitas.map((aktivitas) => [
          cleanText(aktivitas?.judul),
          cleanText(aktivitas?.instruksi),
          ...list(aktivitas?.stimulus?.paragraf),
          ...(Array.isArray(aktivitas?.pertanyaan) ? aktivitas.pertanyaan.map((q) => cleanText(q?.teks)).filter(Boolean) : []),
        ].filter(Boolean).join("\n"))
      : []),
    section("rubrik", "Rubrik", [
      Array.isArray(rubrik?.aspek)
        ? bullets(rubrik.aspek.map((row) => [cleanText(row?.aspek), cleanText(row?.sangatBaik)].filter(Boolean).join(": ")).filter(Boolean))
        : "",
    ]),
  ]);
}

export function buildSourceContentText(sections: AssessmentSourceSection[], maxChars = DEFAULT_CONTENT_CHARS): string {
  const text = sections
    .filter((item) => item && item.content?.trim())
    .map((item) => item.heading + ":\n" + item.content.trim())
    .join("\n\n");
  return truncate(text, Math.max(0, maxChars));
}
