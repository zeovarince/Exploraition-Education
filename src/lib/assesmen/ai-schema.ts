import { z } from "zod";
import { parseJsonLoose } from "@/lib/ai/parse-json";
import { stripMarkdownSyntax } from "@/lib/ai/sanitize-plain-text";
import {
  ASSESSMENT_QUESTION_KINDS,
  type AssessmentGenerateRequest,
  type AssessmentGenerationCounts,
  type AssessmentGenerationRow,
  type AssessmentGenerationSource,
  type AssessmentPlannedSlot,
  type AssessmentQuestion,
  type AssessmentQuestionKind,
  type AssessmentRegenerateItemRequest,
  type AssessmentSourceMode,
  type DraftOption,
  type DraftSourceReference,
} from "@/types/assesmen";

/**
 * Validasi ketat & normalisasi deterministik Generator Asesmen.
 *
 * Server mengunci nomor, tipe, materi, indikator, dan skor lewat manifest slot.
 * Output LLM hanya dipercaya untuk isi soal setelah lolos aturan di bawah.
 */

export const MAX_ASSESSMENT_ITEMS = 50;
export const ASSESSMENT_BATCH_SIZE = 8;
const MAX_POINTS_LIMIT = 10000;
const OPTION_LABELS = ["A", "B", "C", "D"] as const;
const EXCERPT_CHARS = 280;

export const roundPoints = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/* =========================================================
 * 1. Validasi request
 * ========================================================= */

const shortText = (max: number) => z.string().trim().max(max);
const countValue = z.number().int().min(0).max(MAX_ASSESSMENT_ITEMS);
const countsSchema = z.object({
  pg: countValue,
  pg_kompleks: countValue,
  menjodohkan: countValue,
  esai: countValue,
});

const sectionSchema = z.object({
  id: shortText(120),
  heading: shortText(200),
  content: z.string().max(8000),
});

const sourceSchema = z.object({
  id: shortText(200).min(1),
  kind: shortText(60),
  title: shortText(500),
  topic: shortText(2000),
  subject: shortText(200).optional(),
  level: shortText(100).optional(),
  className: shortText(100).optional(),
  phase: shortText(50).optional(),
  semester: shortText(50).optional(),
  curriculum: shortText(200).optional(),
  indicators: z.array(shortText(2000)).max(60).optional(),
  contentText: z.string().max(12000).optional(),
  sections: z.array(sectionSchema).max(20).optional(),
});

const rowSchema = z.object({
  id: shortText(200),
  chapter: shortText(2000).min(1, { error: "Bab/materi kisi-kisi wajib diisi." }),
  indicator: shortText(2000).min(1, { error: "Indikator kisi-kisi wajib diisi." }),
  counts: countsSchema,
});

const assessmentBaseSchema = z.object({
  fingerprint: z.string().max(40000).optional(),
  title: shortText(500),
  examLabel: shortText(100).min(1, { error: "Jenis asesmen wajib diisi." }),
  subject: shortText(200).min(1, { error: "Mata pelajaran wajib diisi." }),
  level: shortText(100),
  className: shortText(100),
  phase: shortText(50).optional().default(""),
  semester: shortText(50),
  curriculum: shortText(200),
  sourceMode: z.enum(["library", "manual"], { error: "Mode sumber tidak dikenal." }),
  maxPoints: z.number({ error: "Nilai maksimum wajib angka." }).finite().gt(0, { error: "Nilai maksimum harus lebih dari 0." }).max(MAX_POINTS_LIMIT),
  complexScoring: z.enum(["all_or_nothing", "partial_no_negative"]),
  sources: z.array(sourceSchema).max(20),
  counts: countsSchema,
  rows: z.array(rowSchema).min(1, { error: "Kisi-kisi belum memiliki baris." }).max(200),
  manualNotes: z.string().max(4000).optional(),
});

const targetSchema = z.object({
  id: shortText(200).min(1),
  number: z.number().int().min(1).max(500),
  kind: z.enum(["pg", "pg_kompleks", "menjodohkan", "esai"], { error: "Tipe soal tidak dikenal." }),
  chapter: shortText(2000).min(1),
  indicator: shortText(2000).min(1),
  points: z.number().finite().gt(0, { error: "Skor butir harus lebih dari 0." }).max(MAX_POINTS_LIMIT),
  previousPrompt: z.string().max(4000).optional(),
});

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 20).map((issue) => {
    const path = issue.path.map(String).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

const CONSENT_ERROR = "Persetujuan privasi penyusunan asesmen wajib dicentang.";

function sumCounts(counts: AssessmentGenerationCounts): number {
  return ASSESSMENT_QUESTION_KINDS.reduce((total, kind) => total + counts[kind], 0);
}

type AssessmentBase = z.infer<typeof assessmentBaseSchema>;

function checkAssessmentSemantics(value: AssessmentBase, options: { checkBlueprint: boolean }): string[] {
  const errors: string[] = [];
  if (value.sourceMode === "library" && value.sources.length < 1) {
    errors.push("Mode pustaka membutuhkan minimal 1 sumber Modul/LKPD.");
  }
  if (!options.checkBlueprint) return errors;
  const total = sumCounts(value.counts);
  if (total < 1 || total > MAX_ASSESSMENT_ITEMS) {
    errors.push(`Total soal harus antara 1 dan ${MAX_ASSESSMENT_ITEMS}.`);
  }
  for (const kind of ASSESSMENT_QUESTION_KINDS) {
    const allocated = value.rows.reduce((sum, row) => sum + row.counts[kind], 0);
    if (allocated !== value.counts[kind]) {
      errors.push(`Alokasi kisi-kisi ${kind} (${allocated}) tidak sama dengan jumlah soal (${value.counts[kind]}).`);
    }
  }
  if (total > 0 && Math.floor((value.maxPoints / total) * 100) / 100 < 0.01) {
    errors.push("Nilai maksimum terlalu kecil untuk jumlah soal ini (minimal 0,01 poin per butir).");
  }
  return errors;
}

function normalizeAssessment<T extends AssessmentBase>(value: T): T {
  return {
    ...value,
    phase: value.phase ?? "",
    maxPoints: roundPoints(value.maxPoints),
    sources: value.sourceMode === "manual" ? [] : value.sources,
  };
}

export function validateAssessmentRequest(
  body: unknown
): { ok: true; value: AssessmentGenerateRequest } | { ok: false; errors: string[] } {
  if (!body || typeof body !== "object") return { ok: false, errors: ["Body request tidak valid."] };
  if ((body as { consentAccepted?: unknown }).consentAccepted !== true) return { ok: false, errors: [CONSENT_ERROR] };
  const parsed = assessmentBaseSchema.safeParse(body);
  if (!parsed.success) return { ok: false, errors: formatZodIssues(parsed.error) };
  const errors = checkAssessmentSemantics(parsed.data, { checkBlueprint: true });
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { ...normalizeAssessment(parsed.data), consentAccepted: true } };
}

export function validateRegenerateItemRequest(
  body: unknown
): { ok: true; value: AssessmentRegenerateItemRequest } | { ok: false; errors: string[] } {
  if (!body || typeof body !== "object") return { ok: false, errors: ["Body request tidak valid."] };
  const record = body as { consentAccepted?: unknown; assessment?: unknown; target?: unknown };
  if (record.consentAccepted !== true) return { ok: false, errors: [CONSENT_ERROR] };
  const assessment = assessmentBaseSchema.safeParse(record.assessment);
  const target = targetSchema.safeParse(record.target);
  const errors = [
    ...(assessment.success ? checkAssessmentSemantics(assessment.data, { checkBlueprint: false }) : formatZodIssues(assessment.error).map((e) => "assessment." + e)),
    ...(target.success ? [] : formatZodIssues(target.error).map((e) => "target." + e)),
  ];
  if (errors.length || !assessment.success || !target.success) return { ok: false, errors };
  return {
    ok: true,
    value: {
      assessment: normalizeAssessment(assessment.data),
      target: { ...target.data, points: roundPoints(target.data.points) },
      consentAccepted: true,
    },
  };
}

/* =========================================================
 * 2. Manifest slot & batching
 * ========================================================= */

export function buildPlannedSlots(input: { rows: AssessmentGenerationRow[]; maxPoints: number }): AssessmentPlannedSlot[] {
  const plan = input.rows.flatMap((row) =>
    ASSESSMENT_QUESTION_KINDS.flatMap((kind) => Array.from({ length: Math.max(0, row.counts[kind] || 0) }, () => ({ row, kind })))
  );
  if (!plan.length) return [];
  const basePoints = Math.floor((input.maxPoints / plan.length) * 100) / 100;
  let allocated = 0;
  return plan.map(({ row, kind }, index) => {
    const points = index === plan.length - 1 ? roundPoints(input.maxPoints - allocated) : basePoints;
    allocated = roundPoints(allocated + points);
    return {
      slotIndex: index,
      number: index + 1,
      kind,
      chapter: row.chapter.trim(),
      indicator: row.indicator.trim(),
      points,
    };
  });
}

export function chunkPlannedSlots(slots: AssessmentPlannedSlot[], batchSize = ASSESSMENT_BATCH_SIZE): AssessmentPlannedSlot[][] {
  const size = Math.max(1, Math.floor(batchSize));
  const batches: AssessmentPlannedSlot[][] = [];
  for (let index = 0; index < slots.length; index += size) batches.push(slots.slice(index, index + size));
  return batches;
}

/* =========================================================
 * 3. Validasi output AI
 * ========================================================= */

const looseString = z.preprocess((value) => (value === null || value === undefined ? "" : typeof value === "number" ? String(value) : value), z.string());
const looseBoolean = z.preprocess((value) => (value === "true" ? true : value === "false" ? false : value), z.boolean());
const looseNumber = z.preprocess((value) => (typeof value === "string" && value.trim() !== "" ? Number(value.replace(",", ".")) : value), z.number());

const rawItemSchema = z.object({
  slotIndex: looseNumber.optional(),
  prompt: looseString,
  options: z.array(z.object({ label: looseString, text: looseString, isCorrect: looseBoolean.default(false) })).nullish().transform((v) => v ?? []),
  pairs: z.array(z.object({ left: looseString, right: looseString })).nullish().transform((v) => v ?? []),
  answerKey: looseString.optional().default(""),
  rubric: z.array(z.object({ criterion: looseString, points: looseNumber })).nullish().transform((v) => v ?? []),
  sourceRefs: z.array(looseString).nullish().transform((v) => v ?? []),
});

export type RawAiItem = {
  slotIndex: number;
  prompt: string;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
  pairs: Array<{ left: string; right: string }>;
  answerKey: string;
  rubric: Array<{ criterion: string; points: number }>;
  sourceRefs: string[];
};

const PLACEHOLDER_PATTERNS = [/\[\s*contoh\s*\]/i, /lorem ipsum/i, /\bTODO\b/, /\[\s*isi di sini\s*\]/i, /\[\s*placeholder\s*\]/i];

function hasPlaceholder(value: unknown): boolean {
  if (typeof value === "string") return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
  if (Array.isArray(value)) return value.some(hasPlaceholder);
  if (value && typeof value === "object") return Object.values(value).some(hasPlaceholder);
  return false;
}

function normalizeKey(value: string): string {
  return value.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

function normalizeLabel(label: string): string {
  return label.trim().toUpperCase().replace(/^\(?([A-Z])[.)]?$/, "$1");
}

function stripOptionPrefix(text: string, label: string): string {
  return text.trim().replace(new RegExp(`^\\(?${label}[.)]\\s+`, "i"), "").trim();
}

function cleanRawItem(item: z.infer<typeof rawItemSchema>, slotIndex: number): RawAiItem {
  return {
    slotIndex,
    prompt: stripMarkdownSyntax(item.prompt, { preserveNewlines: true }),
    options: item.options.map((option) => {
      const label = normalizeLabel(option.label);
      return {
        label,
        text: stripOptionPrefix(stripMarkdownSyntax(option.text, { stripLeadingListMarker: true }), label),
        isCorrect: option.isCorrect,
      };
    }),
    pairs: item.pairs.map((pair) => ({
      left: stripMarkdownSyntax(pair.left, { stripLeadingListMarker: true }),
      right: stripMarkdownSyntax(pair.right, { stripLeadingListMarker: true }),
    })),
    answerKey: stripMarkdownSyntax(item.answerKey, { preserveNewlines: true }),
    rubric: item.rubric.map((criterion) => ({
      criterion: stripMarkdownSyntax(criterion.criterion, { stripLeadingListMarker: true }),
      points: criterion.points,
    })),
    sourceRefs: item.sourceRefs.map((ref) => ref.trim().replace(/^\[|\]$/g, "").toUpperCase()).filter(Boolean),
  };
}

/** Aturan per bentuk soal. Mengembalikan daftar masalah untuk satu butir. */
function itemRuleIssues(
  item: Pick<RawAiItem, "prompt" | "options" | "pairs" | "answerKey" | "rubric">,
  kind: AssessmentQuestionKind,
  label: string
): string[] {
  const issues: string[] = [];
  if (item.prompt.trim().length < 8) issues.push(`${label}: naskah soal kosong atau terlalu pendek.`);

  if (kind === "pg" || kind === "pg_kompleks") {
    const labels = item.options.map((option) => option.label);
    if (item.options.length !== 4) issues.push(`${label}: wajib tepat 4 opsi (A, B, C, D), ditemukan ${item.options.length}.`);
    else if ([...OPTION_LABELS].some((expected) => !labels.includes(expected)) || new Set(labels).size !== 4) {
      issues.push(`${label}: label opsi wajib A, B, C, D unik.`);
    }
    if (item.options.some((option) => !option.text.trim())) issues.push(`${label}: teks opsi tidak boleh kosong.`);
    const texts = item.options.map((option) => normalizeKey(option.text)).filter(Boolean);
    if (new Set(texts).size !== texts.length) issues.push(`${label}: teks opsi duplikat/sama.`);
    const correct = item.options.filter((option) => option.isCorrect).length;
    if (kind === "pg" && correct !== 1) issues.push(`${label}: pilihan ganda wajib tepat 1 kunci benar (isCorrect true), ditemukan ${correct}.`);
    if (kind === "pg_kompleks" && (correct < 2 || correct > 3)) {
      issues.push(`${label}: pilihan ganda kompleks wajib 2 sampai 3 kunci benar dan minimal 1 pengecoh, ditemukan ${correct}.`);
    }
  }

  if (kind === "menjodohkan") {
    if (item.pairs.length < 2 || item.pairs.length > 5) issues.push(`${label}: menjodohkan wajib 2 sampai 5 pasangan, ditemukan ${item.pairs.length}.`);
    if (item.pairs.some((pair) => !pair.left.trim() || !pair.right.trim())) issues.push(`${label}: left/right pasangan tidak boleh kosong.`);
    const lefts = item.pairs.map((pair) => normalizeKey(pair.left)).filter(Boolean);
    const rights = item.pairs.map((pair) => normalizeKey(pair.right)).filter(Boolean);
    if (new Set(lefts).size !== lefts.length) issues.push(`${label}: setiap left pasangan wajib unik.`);
    if (new Set(rights).size !== rights.length) issues.push(`${label}: setiap right pasangan wajib unik.`);
  }

  if (kind === "esai") {
    if (!item.answerKey.trim()) issues.push(`${label}: esai wajib memiliki answerKey (jawaban yang diharapkan).`);
    if (item.rubric.length < 1 || item.rubric.length > 5) issues.push(`${label}: rubrik esai wajib 1 sampai 5 kriteria, ditemukan ${item.rubric.length}.`);
    if (item.rubric.some((criterion) => !criterion.criterion.trim())) issues.push(`${label}: criterion rubrik tidak boleh kosong.`);
    if (item.rubric.some((criterion) => !Number.isFinite(criterion.points) || criterion.points <= 0)) {
      issues.push(`${label}: points setiap kriteria rubrik wajib > 0.`);
    }
  }

  if (hasPlaceholder(item)) issues.push(`${label}: mengandung teks placeholder/contoh ([CONTOH], lorem ipsum, TODO, [isi di sini], [placeholder]).`);
  return issues;
}

function extractItems(raw: string): { items: unknown[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = parseJsonLoose(raw);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "JSON tidak dapat diparse." };
  }
  if (Array.isArray(parsed)) return { items: parsed };
  if (parsed && typeof parsed === "object") {
    const record = parsed as { items?: unknown; item?: unknown };
    if (Array.isArray(record.items)) return { items: record.items };
    if (record.item && typeof record.item === "object") return { items: [record.item] };
  }
  return { error: 'Output wajib berbentuk objek { "items": [...] }.' };
}

function slotLabel(slot: AssessmentPlannedSlot): string {
  return `slotIndex ${slot.slotIndex} (soal ${slot.number}, ${slot.kind})`;
}

export function validateBatchAiOutput(
  raw: string,
  expectedSlots: AssessmentPlannedSlot[]
): { ok: true; data: RawAiItem[] } | { ok: false; issues: string[] } {
  const extracted = extractItems(raw);
  if ("error" in extracted) return { ok: false, issues: [extracted.error] };

  const issues: string[] = [];
  const bySlot = new Map<number, RawAiItem>();
  const expectedIndexes = new Set(expectedSlots.map((slot) => slot.slotIndex));
  const singleSlot = expectedSlots.length === 1 ? expectedSlots[0] : null;

  extracted.items.forEach((value, position) => {
    const parsed = rawItemSchema.safeParse(value);
    if (!parsed.success) {
      issues.push(`items[${position}]: struktur tidak valid (${formatZodIssues(parsed.error).slice(0, 3).join("; ")}).`);
      return;
    }
    const slotIndex = singleSlot ? singleSlot.slotIndex : parsed.data.slotIndex;
    if (typeof slotIndex !== "number" || !Number.isInteger(slotIndex)) {
      issues.push(`items[${position}]: slotIndex wajib angka dari manifest.`);
      return;
    }
    if (!expectedIndexes.has(slotIndex)) {
      issues.push(`items[${position}]: slotIndex ${slotIndex} tidak ada di manifest.`);
      return;
    }
    if (bySlot.has(slotIndex)) {
      if (!singleSlot) issues.push(`slotIndex ${slotIndex} duplikat; setiap slot wajib tepat satu item.`);
      return;
    }
    bySlot.set(slotIndex, cleanRawItem(parsed.data, slotIndex));
  });

  for (const slot of expectedSlots) {
    const item = bySlot.get(slot.slotIndex);
    if (!item) {
      issues.push(`slotIndex ${slot.slotIndex} hilang (soal ${slot.number}, ${slot.kind}).`);
      continue;
    }
    issues.push(...itemRuleIssues(item, slot.kind, slotLabel(slot)));
  }

  const seenPrompts = new Map<string, number>();
  for (const slot of expectedSlots) {
    const item = bySlot.get(slot.slotIndex);
    if (!item) continue;
    const key = normalizeKey(item.prompt);
    const previous = seenPrompts.get(key);
    if (key && previous !== undefined) issues.push(`slotIndex ${slot.slotIndex}: naskah soal sama dengan slotIndex ${previous}.`);
    else seenPrompts.set(key, slot.slotIndex);
  }

  if (issues.length) return { ok: false, issues };
  return { ok: true, data: expectedSlots.map((slot) => bySlot.get(slot.slotIndex) as RawAiItem) };
}

export function validateSingleItemAiOutput(
  raw: string,
  expectedSlot: AssessmentPlannedSlot
): { ok: true; data: RawAiItem } | { ok: false; issues: string[] } {
  const result = validateBatchAiOutput(raw, [expectedSlot]);
  return result.ok ? { ok: true, data: result.data[0] } : result;
}

/* =========================================================
 * 4. Normalisasi deterministik
 * ========================================================= */

function newId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Skala proporsional poin rubrik ke skor butir; sisa pembulatan diserap kriteria terakhir. */
export function rebalanceRubricPoints(points: number[], target: number): number[] {
  if (!points.length) return [];
  const cents = Math.round(target * 100);
  const count = Math.max(1, Math.min(points.length, cents));
  const used = points.slice(0, count).map((value) => (Number.isFinite(value) && value > 0 ? value : 1));
  const totalRaw = used.reduce((sum, value) => sum + value, 0);
  const result: number[] = [];
  let sumBefore = 0;
  for (let index = 0; index < count - 1; index += 1) {
    const value = Math.max(0.01, roundPoints((used[index] / totalRaw) * target));
    result.push(value);
    sumBefore = roundPoints(sumBefore + value);
  }
  const last = roundPoints(target - sumBefore);
  if (last >= 0.01) return [...result, last];
  // Fallback: bagi rata per sen agar setiap kriteria >= 0.01.
  const base = Math.floor(cents / count);
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? cents - base * (count - 1) : base) / 100);
}

function matchSources(chapter: string, sources: AssessmentGenerationSource[]): AssessmentGenerationSource[] {
  const key = normalizeKey(chapter);
  const exact = sources.filter((source) => normalizeKey(source.topic) === key);
  if (exact.length) return exact;
  const partial = sources.filter((source) => {
    const topic = normalizeKey(source.topic);
    return topic && key && (topic.includes(key) || key.includes(topic));
  });
  return partial.length ? partial : sources;
}

function clipExcerpt(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= EXCERPT_CHARS ? clean : clean.slice(0, EXCERPT_CHARS).trimEnd() + "…";
}

type ExcerptRef = { sourceId?: string; excerpt: string };

function buildReferences(
  slot: AssessmentPlannedSlot,
  sources: AssessmentGenerationSource[],
  sourceMode: AssessmentSourceMode,
  excerpt?: ExcerptRef
): DraftSourceReference[] {
  if (sourceMode === "manual" || !sources.length) return [];
  let matched = matchSources(slot.chapter, sources);
  if (excerpt?.sourceId && !matched.some((source) => source.id === excerpt.sourceId)) {
    const cited = sources.find((source) => source.id === excerpt.sourceId);
    if (cited) matched = [cited, ...matched];
  }
  const excerptOwner = excerpt?.excerpt
    ? matched.find((source) => source.id === excerpt.sourceId) ?? matched[0]
    : undefined;
  return matched.map((source) => ({
    id: source.id,
    kind: source.kind,
    title: source.title,
    chapter: slot.chapter,
    ...(excerptOwner && source.id === excerptOwner.id && excerpt ? { excerpt: clipExcerpt(excerpt.excerpt) } : {}),
  }));
}

/** Hash FNV-1a 32-bit untuk seed acak deterministik. */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Opsi yang merujuk huruf/posisi opsi lain tidak boleh diacak. */
// Huruf opsi sengaja case-sensitive dan harus berdiri sebagai rujukan ("A dan C benar",
// "B, C", "opsi A") agar isi materi seperti "Vitamin A dan C" tetap boleh diacak.
const POSITION_DEPENDENT_OPTION = [
  /\b(semua|tidak ada)\b[^.]*\b(benar|salah|jawaban|pilihan|di atas)\b/i,
  /^\s*[A-D]\s*(,|dan|&)\s*[A-D]\b/,
  /\b[A-D]\s*(,|dan|&)\s*[A-D]\s+(benar|salah)\b/,
  /\b([Oo]psi|[Pp]ilihan|[Jj]awaban)\s+[A-D]\b/,
];

function isPositionDependent(text: string): boolean {
  return POSITION_DEPENDENT_OPTION.some((pattern) => pattern.test(text));
}

/**
 * LLM cenderung menaruh kunci di opsi A. Urutan opsi diacak secara deterministik
 * (seed = nomor + naskah) lalu label A-D ditulis ulang, sehingga posisi kunci tersebar
 * dan hasil tetap sama untuk input yang sama.
 */
export function shuffleChoiceOptions(options: DraftOption[], seedText: string): DraftOption[] {
  if (options.some((option) => isPositionDependent(option.text))) return options;
  let state = hashSeed(seedText) || 1;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const shuffled = [...options];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled.map((option, index) => ({ ...option, label: OPTION_LABELS[index] ?? option.label }));
}

export function normalizeSingleItem(
  rawItem: RawAiItem,
  slot: AssessmentPlannedSlot,
  sources: AssessmentGenerationSource[],
  sourceMode: AssessmentSourceMode,
  idOverride?: string,
  excerpt?: string | ExcerptRef
): AssessmentQuestion {
  const id = idOverride || newId();
  const isChoice = slot.kind === "pg" || slot.kind === "pg_kompleks";
  const excerptRef = typeof excerpt === "string" ? { excerpt } : excerpt;
  const rubricPoints = slot.kind === "esai" ? rebalanceRubricPoints(rawItem.rubric.map((criterion) => criterion.points), slot.points) : [];
  return {
    id,
    number: slot.number,
    kind: slot.kind,
    chapter: slot.chapter,
    indicator: slot.indicator,
    prompt: rawItem.prompt.trim(),
    points: slot.points,
    options: isChoice
      ? shuffleChoiceOptions(
          OPTION_LABELS.map((label) => {
            const option = rawItem.options.find((candidate) => candidate.label === label);
            return { label, text: option?.text.trim() || "", isCorrect: Boolean(option?.isCorrect) };
          }),
          `${slot.number}|${rawItem.prompt.trim()}`
        )
      : [],
    pairs: slot.kind === "menjodohkan" ? rawItem.pairs.map((pair) => ({ left: pair.left.trim(), right: pair.right.trim() })) : [],
    answerKey: slot.kind === "esai" ? rawItem.answerKey.trim() : "",
    rubric: rubricPoints.map((points, index) => ({
      id: `${id}-r${index + 1}`,
      criterion: rawItem.rubric[index].criterion.trim(),
      points,
    })),
    sourceReferences: buildReferences(slot, sources, sourceMode, excerptRef?.excerpt ? excerptRef : undefined),
    reviewed: false,
  };
}

export function normalizeBatchItems(
  rawItems: RawAiItem[],
  expectedSlots: AssessmentPlannedSlot[],
  sources: AssessmentGenerationSource[],
  sourceMode: AssessmentSourceMode,
  matchedExcerptByChapter?: Map<string, ExcerptRef>,
  excerptByLabel?: Map<string, ExcerptRef>
): AssessmentQuestion[] {
  const bySlot = new Map(rawItems.map((item) => [item.slotIndex, item]));
  return expectedSlots.map((slot) => {
    const raw = bySlot.get(slot.slotIndex);
    if (!raw) throw new Error(`Item untuk slotIndex ${slot.slotIndex} tidak tersedia.`);
    const cited = raw.sourceRefs.map((label) => excerptByLabel?.get(label)).find(Boolean);
    const excerpt = cited ?? matchedExcerptByChapter?.get(slot.chapter);
    return normalizeSingleItem(raw, slot, sources, sourceMode, undefined, excerpt);
  });
}

/* =========================================================
 * 5. Verifikasi akhir paket
 * ========================================================= */

export function verifyCompletedPackage(
  items: AssessmentQuestion[],
  input: {
    counts: AssessmentGenerationCounts;
    maxPoints: number;
    sourceMode: AssessmentSourceMode;
    rows?: AssessmentGenerationRow[];
    /** Naskah ganda sudah dilaporkan sebagai peringatan oleh orkestrator. */
    allowDuplicatePrompts?: boolean;
  }
): { ok: true } | { ok: false; issues: string[] } {
  const issues: string[] = [];
  const expectedTotal = sumCounts(input.counts);
  if (items.length !== expectedTotal) issues.push(`Jumlah butir ${items.length} tidak sama dengan rencana ${expectedTotal}.`);

  for (const kind of ASSESSMENT_QUESTION_KINDS) {
    const actual = items.filter((item) => item.kind === kind).length;
    if (actual !== input.counts[kind]) issues.push(`Jumlah ${kind} ${actual} tidak sama dengan rencana ${input.counts[kind]}.`);
  }

  if (input.rows) {
    const planned = new Map<string, number>();
    for (const row of input.rows) {
      for (const kind of ASSESSMENT_QUESTION_KINDS) {
        if (!row.counts[kind]) continue;
        const key = [row.chapter.trim(), row.indicator.trim(), kind].join("\u0001");
        planned.set(key, (planned.get(key) || 0) + row.counts[kind]);
      }
    }
    const actual = new Map<string, number>();
    for (const item of items) {
      const key = [item.chapter.trim(), item.indicator.trim(), item.kind].join("\u0001");
      actual.set(key, (actual.get(key) || 0) + 1);
    }
    const keys = new Set([...planned.keys(), ...actual.keys()]);
    for (const key of keys) {
      if ((planned.get(key) || 0) !== (actual.get(key) || 0)) {
        const [chapter, indicator, kind] = key.split("\u0001");
        issues.push(`Pemetaan kisi-kisi tidak cocok untuk ${chapter} / ${indicator} / ${kind}.`);
      }
    }
  }

  const total = roundPoints(items.reduce((sum, item) => sum + item.points, 0));
  if (Math.abs(total - input.maxPoints) > 0.01) issues.push(`Total skor ${total} tidak sama dengan nilai maksimum ${input.maxPoints}.`);

  const numbers = items.map((item) => item.number);
  if (numbers.some((number, index) => number !== index + 1)) issues.push("Nomor soal wajib berurutan 1..N tanpa duplikat.");
  if (new Set(items.map((item) => item.id)).size !== items.length) issues.push("ID butir duplikat.");

  const prompts = new Set<string>();
  for (const item of items) {
    issues.push(...verifyQuestionItem(item, input.sourceMode));
    const key = normalizeKey(item.prompt);
    if (prompts.has(key) && !input.allowDuplicatePrompts) issues.push(`Soal ${item.number}: naskah soal berulang.`);
    prompts.add(key);
  }

  return issues.length ? { ok: false, issues } : { ok: true };
}

/** Verifikasi satu butir ternormalisasi (dipakai paket penuh dan regenerasi butir). */
export function verifyQuestionItem(item: AssessmentQuestion, sourceMode: AssessmentSourceMode): string[] {
  const label = `Soal ${item.number}`;
  const issues = itemRuleIssues(item, item.kind, label);
  if (!item.chapter.trim() || !item.indicator.trim()) issues.push(`${label}: materi dan indikator wajib terisi.`);
  if (!Number.isFinite(item.points) || item.points <= 0) issues.push(`${label}: skor harus > 0.`);
  if (item.kind === "esai") {
    const rubricTotal = roundPoints(item.rubric.reduce((sum, criterion) => sum + criterion.points, 0));
    if (Math.abs(rubricTotal - item.points) > 0.01) issues.push(`${label}: total rubrik ${rubricTotal} tidak sama dengan skor ${item.points}.`);
  }
  if (sourceMode === "library" && item.sourceReferences.length === 0) issues.push(`${label}: referensi sumber belum tersedia.`);
  if (sourceMode === "manual" && item.sourceReferences.length > 0) issues.push(`${label}: mode Buat Sendiri tidak boleh memiliki referensi sumber.`);
  if (item.reviewed !== false) issues.push(`${label}: hasil AI wajib berstatus belum ditinjau.`);
  return issues;
}

export function isSamePrompt(left: string, right: string): boolean {
  return normalizeKey(left) === normalizeKey(right);
}
