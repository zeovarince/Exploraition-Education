/**
 * Kontrak tipe bersama Generator Asesmen (frontend, RAG, failover LLM, API).
 *
 * Tipe draf (`AssessmentQuestion`, `ApprovedVersion`, `StoredDraft`) harus tetap
 * kompatibel dengan draf `localStorage` yang sudah tersimpan di browser guru.
 * Properti baru hanya boleh bersifat opsional.
 */

export type AssessmentQuestionKind = "pg" | "pg_kompleks" | "menjodohkan" | "esai";
export type AssessmentGenerationCounts = Record<AssessmentQuestionKind, number>;
export type AssessmentComplexScoring = "all_or_nothing" | "partial_no_negative";
export type AssessmentSourceMode = "library" | "manual";

export const ASSESSMENT_QUESTION_KINDS: readonly AssessmentQuestionKind[] = [
  "pg",
  "pg_kompleks",
  "menjodohkan",
  "esai",
];

export type AssessmentSourceSection = {
  id: string;
  heading: string;
  content: string;
};

export type AssessmentGenerationSource = {
  id: string;
  kind: string;
  title: string;
  topic: string;
  subject?: string;
  level?: string;
  className?: string;
  phase?: string;
  semester?: string;
  curriculum?: string;
  indicators?: string[];
  contentText?: string;
  sections?: AssessmentSourceSection[];
};

export type AssessmentGenerationRow = {
  id: string;
  chapter: string;
  indicator: string;
  counts: AssessmentGenerationCounts;
};

export type AssessmentGenerationInput = {
  fingerprint: string;
  title: string;
  examLabel: string;
  subject: string;
  level: string;
  className: string;
  phase: string;
  semester: string;
  curriculum: string;
  sourceMode: AssessmentSourceMode;
  maxPoints: number;
  complexScoring: AssessmentComplexScoring;
  sources: AssessmentGenerationSource[];
  counts: AssessmentGenerationCounts;
  rows: AssessmentGenerationRow[];
  manualNotes?: string;
};

export type DraftOption = { label: string; text: string; isCorrect: boolean };
export type DraftPair = { left: string; right: string };
export type DraftCriterion = { id: string; criterion: string; points: number };
export type DraftSourceReference = {
  id: string;
  kind: string;
  title: string;
  chapter: string;
  excerpt?: string;
};

export type AssessmentQuestion = {
  id: string;
  number: number;
  kind: AssessmentQuestionKind;
  chapter: string;
  indicator: string;
  prompt: string;
  points: number;
  options: DraftOption[];
  pairs: DraftPair[];
  answerKey: string;
  rubric: DraftCriterion[];
  sourceReferences: DraftSourceReference[];
  reviewed: boolean;
};

export type ApprovedVersion = {
  number: number;
  savedAt: string;
  title: string;
  items: AssessmentQuestion[];
};

export type StoredDraft = {
  items: AssessmentQuestion[];
  versions: ApprovedVersion[];
  versionNumber: number;
  assessmentStatus: "DRAFT" | "NEEDS_REVIEW" | "APPROVED";
  generationStatus: "idle" | "generating" | "ready" | "failed";
  generationError: string;
  lastGeneration?: AssessmentGenerationMeta;
};

/** Metadata ringkas generasi terakhir yang ditampilkan di editor (tanpa isi soal). */
export type AssessmentGenerationMeta = {
  provider: AssessmentLlmProviderId;
  model: string;
  ragCount: number;
  generatedAt: string;
  warnings?: string[];
};

/** Slot soal yang dikunci server: nomor, tipe, materi, indikator, dan skor tidak ditentukan LLM. */
export type AssessmentPlannedSlot = {
  slotIndex: number;
  number: number;
  kind: AssessmentQuestionKind;
  chapter: string;
  indicator: string;
  points: number;
};

export type AssessmentLlmProviderId = "gemini" | "groq" | "nvidia" | "foundry" | "openrouter";

export type AssessmentFailoverAttempt = {
  provider: AssessmentLlmProviderId;
  model: string;
  status: "ok" | "skipped" | "error" | "schema_failed";
  reason?: string;
  latencyMs: number;
};

export type AssessmentRagCitation = {
  doc: string;
  section: string;
  kind: "rule" | "source_material";
  score: number;
};

export type AssessmentGenerateRequest = Omit<AssessmentGenerationInput, "fingerprint"> & {
  fingerprint?: string;
  consentAccepted: boolean;
};

export type AssessmentGenerateResponse = {
  success: boolean;
  items?: AssessmentQuestion[];
  provider?: AssessmentLlmProviderId;
  model?: string;
  durasiMs?: number;
  warnings?: string[];
  ragSources?: AssessmentRagCitation[];
  attempts?: AssessmentFailoverAttempt[];
  error?: string;
  detail?: string[];
};

export type AssessmentRegenerateTarget = {
  id: string;
  number: number;
  kind: AssessmentQuestionKind;
  chapter: string;
  indicator: string;
  points: number;
  previousPrompt?: string;
};

export type AssessmentRegenerateItemRequest = {
  assessment: Omit<AssessmentGenerationInput, "fingerprint"> & { fingerprint?: string };
  target: AssessmentRegenerateTarget;
  consentAccepted: boolean;
};

export type AssessmentRegenerateItemResponse = {
  success: boolean;
  item?: AssessmentQuestion;
  provider?: AssessmentLlmProviderId;
  model?: string;
  durasiMs?: number;
  warnings?: string[];
  ragSources?: AssessmentRagCitation[];
  attempts?: AssessmentFailoverAttempt[];
  error?: string;
  detail?: string[];
};
