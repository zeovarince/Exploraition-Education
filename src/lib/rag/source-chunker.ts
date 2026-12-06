import type { AssessmentGenerationSource } from "@/types/assesmen";

/**
 * RAG Lapis 2 Generator Asesmen: memecah materi Modul/LKPD terpilih menjadi
 * potongan ±900 karakter dan memilih potongan paling relevan per batch soal.
 */

export interface SourceChunk {
  id: string;
  sourceId: string;
  sourceKind: string;
  sourceTitle: string;
  topic: string;
  heading: string;
  text: string;
  order: number;
}

export interface RetrievedSourceChunk extends SourceChunk {
  score: number;
}

const TARGET_CHUNK_CHARS = 900;
const MAX_CHUNK_CHARS = 1100;
const DEFAULT_TOP_K = 6;
const DEFAULT_MAX_TOTAL_CHARS = 4500;

const STOPWORDS = new Set([
  "yang", "dan", "dari", "untuk", "pada", "dengan", "dalam", "atau", "ini", "itu",
  "ke", "di", "se", "akan", "dapat", "bisa", "adalah", "ialah", "sebagai", "oleh",
  "juga", "tidak", "ada", "lebih", "secara", "tentang", "serta", "agar", "karena",
  "para", "kita", "kami", "mereka", "saat", "setiap", "peserta", "didik", "siswa",
  "menjelaskan", "memahami", "mengidentifikasi", "menentukan", "the", "and",
]);

export function tokenizeIndonesian(text: string): string[] {
  return (text || "")
    .toLocaleLowerCase("id-ID")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word));
}

function normalizeLabel(value: string): string {
  return (value || "").trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

function splitSentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function hardSplit(sentence: string): string[] {
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > TARGET_CHUNK_CHARS) {
    const cut = rest.lastIndexOf(" ", TARGET_CHUNK_CHARS);
    const index = cut > TARGET_CHUNK_CHARS * 0.5 ? cut : TARGET_CHUNK_CHARS;
    parts.push(rest.slice(0, index).trim());
    rest = rest.slice(index).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Memecah teks pada batas kalimat; potongan berikutnya membawa 1 kalimat pendek sebelumnya sebagai overlap. */
function splitIntoPieces(text: string): string[] {
  const sentences = splitSentences(text).flatMap((sentence) =>
    sentence.length > TARGET_CHUNK_CHARS ? hardSplit(sentence) : [sentence]
  );
  const pieces: string[] = [];
  let current: string[] = [];
  let length = 0;

  for (const sentence of sentences) {
    if (length > 0 && length + sentence.length + 1 > TARGET_CHUNK_CHARS) {
      pieces.push(current.join(" "));
      const overlap = current[current.length - 1];
      current = overlap && overlap.length <= 160 && overlap.length + sentence.length + 1 <= MAX_CHUNK_CHARS ? [overlap] : [];
      length = current.reduce((sum, item) => sum + item.length + 1, 0);
    }
    current.push(sentence);
    length += sentence.length + 1;
  }
  if (current.length) pieces.push(current.join(" "));
  return pieces.map((piece) => piece.slice(0, MAX_CHUNK_CHARS)).filter(Boolean);
}

function fallbackSections(source: AssessmentGenerationSource) {
  if (source.contentText?.trim()) {
    return [{ id: "ringkasan", heading: "Ringkasan sumber", content: source.contentText }];
  }
  const indicators = (source.indicators || []).filter((item) => item?.trim());
  const content = [
    source.topic?.trim() ? "Topik: " + source.topic.trim() + "." : "",
    indicators.length ? "Tujuan/indikator: " + indicators.join("; ") + "." : "",
  ].filter(Boolean).join("\n");
  return content ? [{ id: "metadata", heading: "Metadata sumber", content }] : [];
}

export function chunkAssessmentSources(sources: AssessmentGenerationSource[]): SourceChunk[] {
  const chunks: SourceChunk[] = [];
  let order = 0;
  for (const source of sources || []) {
    const sections = source.sections?.some((item) => item?.content?.trim())
      ? source.sections
      : fallbackSections(source);
    for (const section of sections) {
      const pieces = splitIntoPieces(section.content || "");
      pieces.forEach((text, index) => {
        chunks.push({
          id: `${source.id}#${section.id || "bagian"}-${index}`,
          sourceId: source.id,
          sourceKind: source.kind,
          sourceTitle: source.title,
          topic: source.topic || "",
          heading: section.heading || "Bagian",
          text,
          order: order++,
        });
      });
    }
  }
  return chunks;
}

function scoreChunk(
  chunk: SourceChunk,
  queryTokens: Map<string, number>,
  chapters: string[],
): number {
  const tokens = tokenizeIndonesian(chunk.heading + " " + chunk.text);
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);

  let score = 0;
  for (const [token, weight] of queryTokens) {
    const count = counts.get(token) || 0;
    if (count > 0) score += weight * (1 + Math.log(count));
  }

  const topic = normalizeLabel(chunk.topic);
  if (topic && chapters.some((chapter) => chapter && (chapter === topic || chapter.includes(topic) || topic.includes(chapter)))) {
    score += 4;
  }
  return Math.round(score * 100) / 100;
}

export function retrieveSourceMaterialChunks(input: {
  sources: AssessmentGenerationSource[];
  subject: string;
  queries: Array<{ chapter: string; indicator: string }>;
  topK?: number;
  maxTotalChars?: number;
}): RetrievedSourceChunk[] {
  const topK = Math.max(1, input.topK ?? DEFAULT_TOP_K);
  const maxTotalChars = Math.max(200, input.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS);
  const chunks = chunkAssessmentSources(input.sources);
  if (!chunks.length) return [];

  const queryTokens = new Map<string, number>();
  for (const query of input.queries || []) {
    for (const token of tokenizeIndonesian(query.chapter)) queryTokens.set(token, Math.max(queryTokens.get(token) || 0, 1.5));
    for (const token of tokenizeIndonesian(query.indicator)) queryTokens.set(token, Math.max(queryTokens.get(token) || 0, 1));
  }
  const chapters = (input.queries || []).map((query) => normalizeLabel(query.chapter)).filter(Boolean);

  const scored: RetrievedSourceChunk[] = chunks
    .map((chunk) => ({ ...chunk, score: scoreChunk(chunk, queryTokens, chapters) }))
    .sort((a, b) => b.score - a.score || a.order - b.order);

  const anyRelevant = scored.some((chunk) => chunk.score > 0);
  const selected: RetrievedSourceChunk[] = [];
  const selectedIds = new Set<string>();
  let used = 0;

  const trySelect = (chunk: RetrievedSourceChunk) => {
    if (selected.length >= topK || selectedIds.has(chunk.id)) return;
    if (used + chunk.text.length > maxTotalChars) return;
    selected.push(chunk);
    selectedIds.add(chunk.id);
    used += chunk.text.length;
  };

  // 1. Minimal satu potongan terbaik dari tiap sumber yang relevan (atau semua sumber bila tak ada skor).
  const seenSources = new Set<string>();
  for (const chunk of scored) {
    if (seenSources.has(chunk.sourceId)) continue;
    if (anyRelevant && chunk.score <= 0) continue;
    seenSources.add(chunk.sourceId);
    trySelect(chunk);
  }

  // 2. Isi sisa kuota berdasarkan skor.
  for (const chunk of scored) {
    if (anyRelevant && chunk.score <= 0) break;
    trySelect(chunk);
  }

  // 3. Kuota terlalu kecil untuk potongan utuh: pakai potongan teratas yang dipangkas.
  if (!selected.length) {
    const best = scored[0];
    selected.push({ ...best, text: best.text.slice(0, maxTotalChars).trim() });
  }

  return selected.sort((a, b) => b.score - a.score || a.order - b.order);
}
