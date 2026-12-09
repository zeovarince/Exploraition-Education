import type { AssessmentFailoverAttempt, AssessmentRagCitation } from "@/types/assesmen";

export interface KnowledgeChunk {
  id: string;
  sourceDoc: string; // e.g. "AGENT.md", "PRD.md"
  title: string;
  headingLevel: number;
  content: string;
  category: "agent" | "architecture" | "design" | "prd" | "rules" | "schema" | "security" | "userflow" | "lkpd" | "assesmen" | "general";
  keywords: string[];
}

export interface RetrievalQuery {
  query: string;
  topK?: number;
  category?: KnowledgeChunk["category"];
  threshold?: number;
}

export interface ScoredChunk {
  chunk: KnowledgeChunk;
  score: number;
  matchReasons: string[];
}

export interface RAGAnswer {
  query: string;
  answer: string;
  sources: {
    doc: string;
    section: string;
    relevanceScore: number;
  }[];
  tokensUsed?: number;
  model: string;
  attempts?: AssessmentFailoverAttempt[];
}

export interface CurriculumRAGContext {
  modelSyntax?: {
    kode: string;
    nama: string;
    fokus: string;
    tahapan: { fase: number; nama: string; deskripsi: string }[];
  };
  phaseInfo?: {
    kode: string;
    nama: string;
    jenjang: string;
    isFondasi: boolean;
    terminology: {
      capaian: string; // "Capaian Perkembangan" vs "Capaian Pembelajaran"
      pendekatan: string;
    };
  };
  officialStructurePrompt: string;
  guardrailsPrompt: string;
}

/**
 * Konteks RAG khusus generator LKPD.
 * Struktur A–H berasal dari konstanta (template-lkpd.ts), bukan dari sini.
 * RAG hanya menyuplai aturan format dan guardrail kurikulum.
 */
export interface LkpdRAGContext {
  formatPrompt: string;
  guardrailPrompt: string;
}

/**
 * Konteks RAG Generator Asesmen.
 * Lapis 1: aturan produk asesmen (`markdown/assesmen/*`) + `RULES.md`.
 * Lapis 2: potongan materi dari Modul/LKPD yang dipilih guru (mode pustaka).
 */
export interface AssessmentRAGContext {
  rulesPrompt: string;
  guardrailPrompt: string;
  sourceExcerptsPrompt: string;
  retrievedSources: AssessmentRagCitation[];
  isPabp: boolean;
}
