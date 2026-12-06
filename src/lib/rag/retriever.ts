import { loadKnowledgeBase } from "./knowledge-store";
import { retrieveSourceMaterialChunks, type RetrievedSourceChunk } from "./source-chunker";
import {
  AssessmentRAGContext,
  CurriculumRAGContext,
  KnowledgeChunk,
  LkpdRAGContext,
  RetrievalQuery,
  ScoredChunk,
} from "./types";
import type {
  AssessmentGenerationSource,
  AssessmentQuestionKind,
  AssessmentRagCitation,
  AssessmentSourceMode,
} from "@/types/assesmen";

// Sinonim dan ekspansi istilah umum dalam ekosistem Modulin & Kurikulum Merdeka
const SYNONYMS: Record<string, string[]> = {
  pbl: ["problem-based learning", "masalah", "solusi", "analisis", "kegiatan_inti"],
  pjbl: ["project-based learning", "proyek", "produk", "artefak", "jadwal"],
  paud: ["fase fondasi", "tk", "bermain", "capaian perkembangan", "fondasi"],
  fondasi: ["paud", "tk", "capaian perkembangan", "bermain-belajar"],
  cp: ["capaian pembelajaran", "capaian perkembangan", "tujuan pembelajaran", "tp", "atp"],
  atp: ["alur tujuan pembelajaran", "tujuan pembelajaran", "cp", "semester"],
  export: ["ekspor", "pdf", "docx", "word", "html2pdf", "unduh", "cetak"],
  warna: ["teal", "canvas", "krem", "primary", "surface-dark", "palette", "hex"],
  desain: ["design", "cormorant garamond", "inter", "typography", "canvas krem", "teal"],
  skema: ["schema", "database", "tabel", "modules", "module_sections", "rls", "supabase"],
  keamanan: ["security", "rls", "token", "google oauth", "uu pdp", "sanitasi", "xss"],
  guru: ["user", "persona", "pak andi", "bu sari", "identitas"],
  assesmen: ["asesmen", "penilaian", "soal", "kisi-kisi", "kunci", "rubrik", "skor"],
  asesmen: ["assesmen", "penilaian", "soal", "kisi-kisi", "kunci", "rubrik", "skor"],
  kisi: ["kisi-kisi", "indikator", "materi", "bentuk soal", "nomor"],
  pg_kompleks: ["pilihan ganda kompleks", "kunci benar", "skor parsial", "all_or_nothing", "partial_no_negative"],
  menjodohkan: ["pasangan", "matching", "pernyataan", "jawaban"],
  rubrik: ["rubric", "kriteria", "skor", "pedoman penilaian", "esai", "uraian"],
  pabp: ["pai", "pendidikan agama", "ayat", "hadis", "sumber"],
  uts: ["asesmen tengah semester", "penilaian", "beberapa sumber", "bab"],
  uas: ["asesmen akhir semester", "penilaian", "beberapa sumber", "bab"],
  harian: ["penilaian harian", "satu sumber", "modul", "lkpd"],
};

/**
 * Tokenize teks menjadi array kata kunci bersih
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

/**
 * Melakukan ekspansi query dengan sinonim domain
 */
function expandQuery(queryTokens: string[]): string[] {
  const expanded = new Set<string>(queryTokens);

  for (const token of queryTokens) {
    if (SYNONYMS[token]) {
      for (const syn of SYNONYMS[token]) {
        for (const word of tokenize(syn)) {
          expanded.add(word);
        }
      }
    }
  }

  return Array.from(expanded);
}

/**
 * Menghitung skor relevansi chunk terhadap query
 */
function scoreChunk(chunk: KnowledgeChunk, query: string, queryTokens: string[], expandedTokens: string[]): ScoredChunk {
  const contentLower = chunk.content.toLowerCase();
  const titleLower = chunk.title.toLowerCase();
  const queryLower = query.toLowerCase().trim();

  let score = 0;
  const matchReasons: string[] = [];

  // 1. Exact phrase match di title
  if (titleLower.includes(queryLower) && queryLower.length > 3) {
    score += 50;
    matchReasons.push(`Judul section cocok persis dengan query ("${chunk.title}")`);
  }

  // 2. Exact phrase match di content
  if (contentLower.includes(queryLower) && queryLower.length > 3) {
    score += 35;
    matchReasons.push("Frase query ditemukan persis di dalam konten");
  }

  // 3. Title token overlap
  let titleTokenMatches = 0;
  for (const token of queryTokens) {
    if (titleLower.includes(token)) {
      titleTokenMatches++;
    }
  }
  if (titleTokenMatches > 0) {
    const boost = (titleTokenMatches / queryTokens.length) * 30;
    score += boost;
    matchReasons.push(`${titleTokenMatches} kata kunci ditemukan pada judul`);
  }

  // 4. Content token matching (TF-IDF weighted approximation)
  let contentTokenMatches = 0;
  for (const token of queryTokens) {
    const count = (contentLower.match(new RegExp(`\\b${token}`, "g")) || []).length;
    if (count > 0) {
      contentTokenMatches++;
      score += Math.min(count * 2, 16); // Diminishing return
    }
  }

  // 5. Expanded synonym matches
  let synonymMatches = 0;
  for (const exp of expandedTokens) {
    if (!queryTokens.includes(exp) && contentLower.includes(exp)) {
      synonymMatches++;
      score += 3;
    }
  }
  if (synonymMatches > 0) {
    matchReasons.push(`${synonymMatches} istilah terkait/sinonim ditemukan`);
  }

  // Normalisasi panjang chunk (penalti untuk chunk yang terlalu panjang atau terlalu pendek)
  const lengthPenalty = chunk.content.length > 2500 ? 0.85 : chunk.content.length < 80 ? 0.7 : 1.0;
  score = score * lengthPenalty;

  return {
    chunk,
    score: Math.round(score * 10) / 10,
    matchReasons,
  };
}

/**
 * Mencari chunk pengetahuan paling relevan dari markdown docs Modulin
 */
export async function retrieveContext(options: RetrievalQuery): Promise<ScoredChunk[]> {
  const { query, topK = 5, category, threshold = 8 } = options;
  const chunks = await loadKnowledgeBase();

  const queryTokens = tokenize(query);
  const expandedTokens = expandQuery(queryTokens);

  let candidateChunks = chunks;
  if (category) {
    candidateChunks = chunks.filter((c) => c.category === category);
  }

  const scored: ScoredChunk[] = [];

  for (const chunk of candidateChunks) {
    const evaluated = scoreChunk(chunk, query, queryTokens, expandedTokens);
    if (evaluated.score >= threshold) {
      scored.push(evaluated);
    }
  }

  // Sort descending by score
  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK);
}

/**
 * RAG Context builder khusus untuk pembuatan / modulasi Modul Ajar
 */
export async function getCurriculumRAGContext(
  fase: string,
  _mataPelajaran: string,
  modelKode: string
): Promise<CurriculumRAGContext> {
  const isFondasi = fase.toLowerCase().includes("fondasi") || fase.toLowerCase().includes("paud");

  // Query retrieval untuk model pembelajaran
  const modelChunks = await retrieveContext({
    query: `${modelKode} sintak tahapan model pembelajaran`,
    topK: 2,
    category: "agent",
  });

  // Query retrieval untuk guardrail kurikulum & format resmi
  const guardrailChunks = await retrieveContext({
    query: "guardrail konten ketentuan kepatuhan kurikulum merdeka",
    topK: 2,
    category: "rules",
  });

  const structureChunks = await retrieveContext({
    query: "skema output terstruktur 3 komponen informasi umum komponen inti lampiran",
    topK: 2,
    category: "agent",
  });

  // Format context prompts
  const officialStructurePrompt = structureChunks
    .map((c) => `### Referensi Struktur [${c.chunk.sourceDoc}]:\n${c.chunk.content}`)
    .join("\n\n");

  const guardrailsPrompt = guardrailChunks
    .map((c) => `### Referensi Guardrail [${c.chunk.sourceDoc}]:\n${c.chunk.content}`)
    .join("\n\n");

  return {
    phaseInfo: {
      kode: fase,
      nama: isFondasi ? "Fase Fondasi (PAUD/TK)" : `Fase ${fase}`,
      jenjang: isFondasi ? "PAUD/TK" : "SD/SMP/SMA",
      isFondasi,
      terminology: {
        capaian: isFondasi ? "Capaian Perkembangan" : "Capaian Pembelajaran (CP)",
        pendekatan: isFondasi ? "Bermain-Belajar Konkret" : "Instruksional Pedagogis Kontekstual",
      },
    },
    officialStructurePrompt: officialStructurePrompt || "Gunakan struktur 3 komponen: Informasi Umum, Komponen Inti, Lampiran.",
    guardrailsPrompt: guardrailsPrompt || "Jangan mengarang CP. Ikuti alur CP -> TP -> ATP -> Modul Ajar.",
    modelSyntax: {
      kode: modelKode,
      nama: modelKode.toUpperCase(),
      fokus: modelChunks[0]?.chunk.title || "Pembelajaran berbasis Kurikulum Merdeka",
      tahapan: [],
    },
  };
}

/**
 * Retrieval dengan ambang yang menurun.
 * Chunk LKPD sering tidak mencapai threshold default (8) karena query
 * berisi istilah yang tidak selalu muncul persis di heading.
 */
async function retrieveWithFallback(
  query: string,
  category: KnowledgeChunk["category"],
  topK: number
): Promise<ScoredChunk[]> {
  const strict = await retrieveContext({ query, category, topK, threshold: 8 });
  if (strict.length > 0) return strict;
  return retrieveContext({ query, category, topK, threshold: 4 });
}

function renderChunks(chunks: ScoredChunk[]): string {
  return chunks
    .map((c) => `### Referensi [${c.chunk.sourceDoc}] ${c.chunk.title}:\n${c.chunk.content}`)
    .join("\n\n");
}

/**
 * RAG Context builder khusus LKPD.
 *
 * Catatan penting: fungsi ini TIDAK menentukan struktur A–H. Struktur berasal
 * dari `src/constants/template-lkpd.ts`. Retrieval di sini hanya menyuplai
 * aturan format dan guardrail. Kegagalan retrieval tidak boleh menggagalkan
 * proses generate.
 */
export async function getLkpdRAGContext(input: {
  materi: string;
  fase: string;
  jenis: string;
  jenjang?: string;
}): Promise<LkpdRAGContext> {
  const isFondasi =
    input.fase.toLowerCase().includes("fondasi") ||
    (input.jenjang || "").toLowerCase().includes("paud") ||
    (input.jenjang || "").toLowerCase().includes("tk");
  const faseHint = isFondasi
    ? "fase fondasi paud capaian perkembangan bermain belajar"
    : `fase ${input.fase}`;

  try {
    const [formatChunks, guardrailChunks] = await Promise.all([
      retrieveWithFallback(
        `format LKPD ${input.jenis} ${input.materi} ${faseHint} bagian tujuan pembelajaran petunjuk belajar pojok literasi aktivitas refleksi rubrik penilaian`,
        "lkpd",
        2
      ),
      retrieveWithFallback(
        "guardrail konten ketentuan kepatuhan kurikulum merdeka larangan bahasa peserta didik",
        "rules",
        2
      ),
    ]);

    const seen = new Set<string>();
    const uniqueFormat = formatChunks.filter((c) => {
      if (seen.has(c.chunk.id)) return false;
      seen.add(c.chunk.id);
      return true;
    });

    return {
      formatPrompt: formatChunks.length > 0 ? renderChunks(uniqueFormat) : "",
      guardrailPrompt: guardrailChunks.length > 0 ? renderChunks(guardrailChunks) : "",
    };
  } catch (err) {
    console.warn("[RAG LKPD] Retrieval gagal, memakai fallback tanpa konteks:", err);
    return { formatPrompt: "", guardrailPrompt: "" };
  }
}


/* =========================================================
 * Generator Asesmen — RAG 2 Lapis
 * ========================================================= */

const PABP_PATTERN = /\b(pabp|pai|agama|aqidah|akidah|akhlak|fiqih|fikih|qur'?an|hadis|hadits|ski|budi pekerti)\b/i;

const KIND_QUERY_TERMS: Record<AssessmentQuestionKind, string> = {
  pg: "pilihan ganda tepat satu kunci",
  pg_kompleks: "pilihan ganda kompleks minimal dua kunci skor parsial",
  menjodohkan: "menjodohkan pasangan",
  esai: "esai uraian rubrik jawaban yang diharapkan",
};

const MAX_RULE_CHUNK_CHARS = 900;
const MAX_RULES_PROMPT_CHARS = 3200;
const MAX_GUARDRAIL_PROMPT_CHARS = 1600;

/** Mendeteksi mapel PABP/PAI/Pendidikan Agama untuk guardrail ayat/hadis. */
export function isPabpSubject(subject: string): boolean {
  return PABP_PATTERN.test(subject || "");
}

function clip(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : text.slice(0, maxChars).trimEnd() + " …";
}

function renderBudgeted(chunks: ScoredChunk[], maxChars: number): { text: string; used: ScoredChunk[] } {
  const parts: string[] = [];
  const used: ScoredChunk[] = [];
  let total = 0;
  for (const c of chunks) {
    const part = `### Aturan [${c.chunk.sourceDoc}] ${c.chunk.title}:\n${clip(c.chunk.content, MAX_RULE_CHUNK_CHARS)}`;
    if (total + part.length > maxChars && parts.length > 0) continue;
    parts.push(part);
    used.push(c);
    total += part.length + 2;
  }
  return { text: parts.join("\n\n"), used };
}

function renderSourceExcerpts(chunks: RetrievedSourceChunk[]): string {
  return chunks
    .map((c, index) => `[S${index + 1}] ${c.sourceKind} · ${c.sourceTitle} · ${c.topic || "-"} · ${c.heading}\n${c.text}`)
    .join("\n\n");
}

function dedupe(chunks: ScoredChunk[]): ScoredChunk[] {
  const seen = new Set<string>();
  return chunks.filter((c) => {
    if (seen.has(c.chunk.id)) return false;
    seen.add(c.chunk.id);
    return true;
  });
}

/**
 * RAG Context builder Generator Asesmen.
 * Lapis 1: aturan asesmen (`markdown/assesmen/*`) + guardrail `RULES.md`.
 * Lapis 2: potongan materi sumber terpilih (hanya mode pustaka).
 * Kegagalan retrieval tidak menggagalkan generasi; aturan inti tetap ada di template prompt.
 */
export async function getAssessmentRAGContext(input: {
  examLabel: string;
  subject: string;
  level: string;
  className: string;
  phase?: string;
  curriculum: string;
  sourceMode: AssessmentSourceMode;
  sources: AssessmentGenerationSource[];
  batchSlots: Array<{ chapter: string; indicator: string; kind: AssessmentQuestionKind }>;
}): Promise<AssessmentRAGContext & { sourceChunks: RetrievedSourceChunk[] }> {
  const isPabp = isPabpSubject(input.subject);
  const kinds = [...new Set(input.batchSlots.map((slot) => slot.kind))];
  const retrievedSources: AssessmentRagCitation[] = [];

  let rulesPrompt = "";
  let guardrailPrompt = "";
  try {
    const [ruleChunks, guardrailChunks] = await Promise.all([
      retrieveWithFallback(
        `aturan asesmen ${input.examLabel} kisi-kisi skor ${kinds.map((kind) => KIND_QUERY_TERMS[kind]).join(" ")}`,
        "assesmen",
        4
      ),
      retrieveWithFallback(
        "guardrail konten ketentuan kepatuhan kurikulum merdeka larangan bahasa peserta didik",
        "rules",
        2
      ),
    ]);
    const rules = renderBudgeted(dedupe(ruleChunks), MAX_RULES_PROMPT_CHARS);
    const guardrails = renderBudgeted(dedupe(guardrailChunks), MAX_GUARDRAIL_PROMPT_CHARS);
    rulesPrompt = rules.text;
    guardrailPrompt = guardrails.text;
    for (const c of [...rules.used, ...guardrails.used]) {
      retrievedSources.push({ doc: c.chunk.sourceDoc, section: c.chunk.title, kind: "rule", score: c.score });
    }
  } catch (err) {
    console.warn(
      "[RAG Asesmen] Retrieval aturan gagal, memakai aturan bawaan template:",
      err instanceof Error ? err.message : "unknown"
    );
  }

  let sourceChunks: RetrievedSourceChunk[] = [];
  if (input.sourceMode === "library" && input.sources.length > 0) {
    const seen = new Set<string>();
    const queries = input.batchSlots
      .map((slot) => ({ chapter: slot.chapter, indicator: slot.indicator }))
      .filter((query) => {
        const key = query.chapter + "||" + query.indicator;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    sourceChunks = retrieveSourceMaterialChunks({ sources: input.sources, subject: input.subject, queries });
    for (const c of sourceChunks) {
      retrievedSources.push({ doc: c.sourceTitle, section: c.heading, kind: "source_material", score: c.score });
    }
  }

  return {
    rulesPrompt,
    guardrailPrompt,
    sourceExcerptsPrompt: sourceChunks.length ? renderSourceExcerpts(sourceChunks) : "",
    retrievedSources,
    isPabp,
    sourceChunks,
  };
}
