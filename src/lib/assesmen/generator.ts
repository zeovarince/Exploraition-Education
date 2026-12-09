import crypto from "node:crypto";
import {
  buildAssessmentBatchPrompt,
  buildAssessmentRepairPrompt,
  buildAssessmentSingleItemPrompt,
  buildAssessmentSystemInstruction,
  type AssessmentPromptInput,
} from "@/constants/template-assesmen";
import {
  AssessmentFailoverError,
  callAssessmentLlmWithFailover,
  type FailoverDeps,
} from "@/lib/ai/llm-failover";
import {
  buildPlannedSlots,
  chunkPlannedSlots,
  isSamePrompt,
  normalizeBatchItems,
  normalizeSingleItem,
  validateBatchAiOutput,
  validateSingleItemAiOutput,
  verifyCompletedPackage,
  verifyQuestionItem,
} from "@/lib/assesmen/ai-schema";
import { getAssessmentRAGContext, isPabpSubject } from "@/lib/rag/retriever";
import type { RetrievedSourceChunk } from "@/lib/rag/source-chunker";
import type {
  AssessmentFailoverAttempt,
  AssessmentGenerateRequest,
  AssessmentLlmProviderId,
  AssessmentPlannedSlot,
  AssessmentQuestion,
  AssessmentRagCitation,
  AssessmentRegenerateItemRequest,
} from "@/types/assesmen";

/**
 * Orkestrator Generator Asesmen (dapat diuji tanpa HTTP server).
 * Paket dipecah menjadi batch maks 8 slot, tiap batch melewati RAG 2 lapis +
 * failover multi-LLM, lalu digabung ulang berdasarkan slotIndex dan diverifikasi.
 */

const DEFAULT_BATCH_CONCURRENCY = 2;
const DEFAULT_BUDGET_MS = 55000;
const MAX_DUPLICATE_REPAIRS = 3;
/** Sisa waktu minimum untuk mencoba memperbaiki satu butir ganda. */
const MIN_REPAIR_MS = 8000;

export function getAssessmentBatchConcurrency(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.ASSESMEN_BATCH_CONCURRENCY);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 4) return raw;
  return DEFAULT_BATCH_CONCURRENCY;
}

export type GenerateOptions = {
  signal?: AbortSignal;
  deps?: FailoverDeps;
  /** Batas waktu absolut (epoch ms). Default: 55 detik sejak mulai. */
  deadlineAt?: number;
};

type BatchOutcome = {
  items: AssessmentQuestion[];
  provider: AssessmentLlmProviderId;
  model: string;
  tokensUsed?: number;
  attempts: AssessmentFailoverAttempt[];
  ragSources: AssessmentRagCitation[];
  prompt: string;
  hadExcerpts: boolean;
};

type PackageInput = Omit<AssessmentGenerateRequest, "consentAccepted" | "fingerprint">;

function promptInput(input: PackageInput): AssessmentPromptInput {
  return {
    title: input.title,
    examLabel: input.examLabel,
    subject: input.subject,
    level: input.level,
    className: input.className,
    phase: input.phase || "",
    semester: input.semester,
    curriculum: input.curriculum,
    sourceMode: input.sourceMode,
    complexScoring: input.complexScoring,
    manualNotes: input.manualNotes,
  };
}

function maxTokensFor(slotCount: number): number {
  return Math.min(8192, 1024 + slotCount * 700);
}

function hashPrompts(prompts: string[]): string {
  return crypto.createHash("sha256").update(prompts.join("\n\u0000\n")).digest("hex");
}

function normalizeLabel(value: string): string {
  return value.trim().toLocaleLowerCase("id-ID");
}

/** Peta kutipan untuk normalizer: per label [S1..] dan per bab (potongan terbaik yang topiknya cocok). */
function excerptMaps(chunks: RetrievedSourceChunk[], slots: AssessmentPlannedSlot[]) {
  const byLabel = new Map<string, { sourceId: string; excerpt: string }>();
  chunks.forEach((chunk, index) => byLabel.set(`S${index + 1}`, { sourceId: chunk.sourceId, excerpt: chunk.text }));
  const byChapter = new Map<string, { sourceId: string; excerpt: string }>();
  for (const chapter of new Set(slots.map((slot) => slot.chapter))) {
    const key = normalizeLabel(chapter);
    const best = chunks.find((chunk) => {
      const topic = normalizeLabel(chunk.topic);
      return topic && (topic === key || topic.includes(key) || key.includes(topic));
    }) ?? chunks[0];
    if (best) byChapter.set(chapter, { sourceId: best.sourceId, excerpt: best.text });
  }
  return { byLabel, byChapter };
}

function mergeCitations(lists: AssessmentRagCitation[][]): AssessmentRagCitation[] {
  const merged = new Map<string, AssessmentRagCitation>();
  for (const citation of lists.flat()) {
    const key = [citation.kind, citation.doc, citation.section].join("\u0001");
    const existing = merged.get(key);
    if (!existing || citation.score > existing.score) merged.set(key, citation);
  }
  return [...merged.values()].sort((a, b) => (a.kind === b.kind ? b.score - a.score : a.kind === "rule" ? -1 : 1));
}

function retrievalInput(input: PackageInput, slots: AssessmentPlannedSlot[]) {
  return {
    examLabel: input.examLabel,
    subject: input.subject,
    level: input.level,
    className: input.className,
    phase: input.phase,
    curriculum: input.curriculum,
    sourceMode: input.sourceMode,
    sources: input.sources,
    batchSlots: slots.map((slot) => ({ chapter: slot.chapter, indicator: slot.indicator, kind: slot.kind })),
  };
}

async function generateBatch(
  input: PackageInput,
  slots: AssessmentPlannedSlot[],
  options: GenerateOptions & { deadlineAt: number }
): Promise<BatchOutcome> {
  const rag = await getAssessmentRAGContext(retrievalInput(input, slots));
  const userPrompt = buildAssessmentBatchPrompt(promptInput(input), slots, rag);
  const result = await callAssessmentLlmWithFailover(
    {
      systemInstruction: buildAssessmentSystemInstruction(rag),
      userPrompt,
      repairPromptBuilder: (raw, issues) => buildAssessmentRepairPrompt(raw, issues, slots),
      validateOutput: (raw) => validateBatchAiOutput(raw, slots),
      signal: options.signal,
      deadlineAt: options.deadlineAt,
      maxTokens: maxTokensFor(slots.length),
    },
    options.deps
  );
  const maps = excerptMaps(rag.sourceChunks, slots);
  return {
    items: normalizeBatchItems(result.data, slots, input.sources, input.sourceMode, maps.byChapter, maps.byLabel),
    provider: result.provider,
    model: result.model,
    tokensUsed: result.tokensUsed,
    attempts: result.attempts,
    ragSources: rag.retrievedSources,
    prompt: userPrompt,
    hadExcerpts: rag.sourceChunks.length > 0,
  };
}

async function generateSingle(
  input: PackageInput,
  slot: AssessmentPlannedSlot,
  target: { id: string; previousPrompt?: string; avoidPrompts?: string[] },
  options: GenerateOptions & { deadlineAt: number }
) {
  const rag = await getAssessmentRAGContext(retrievalInput(input, [slot]));
  const avoid = [target.previousPrompt, ...(target.avoidPrompts || [])].filter((value): value is string => Boolean(value?.trim()));
  const userPrompt = buildAssessmentSingleItemPrompt(
    promptInput(input),
    { ...slot, previousPrompt: target.previousPrompt },
    rag
  );
  const result = await callAssessmentLlmWithFailover(
    {
      systemInstruction: buildAssessmentSystemInstruction(rag),
      userPrompt,
      repairPromptBuilder: (raw, issues) => buildAssessmentRepairPrompt(raw, issues, [{ ...slot, slotIndex: 0 }]),
      validateOutput: (raw) => {
        const validated = validateSingleItemAiOutput(raw, { ...slot, slotIndex: 0 });
        if (validated.ok && avoid.some((prompt) => isSamePrompt(prompt, validated.data.prompt))) {
          return { ok: false, issues: ["Naskah soal sama dengan naskah lama; tulis soal yang berbeda."] };
        }
        return validated;
      },
      signal: options.signal,
      deadlineAt: options.deadlineAt,
      maxTokens: maxTokensFor(1),
    },
    options.deps
  );
  const maps = excerptMaps(rag.sourceChunks, [slot]);
  const cited = result.data.sourceRefs.map((label) => maps.byLabel.get(label)).find(Boolean);
  const item = normalizeSingleItem(
    { ...result.data, slotIndex: slot.slotIndex },
    slot,
    input.sources,
    input.sourceMode,
    target.id,
    cited ?? maps.byChapter.get(slot.chapter)
  );
  return { item, result, rag, userPrompt };
}

/** Menjalankan tugas dengan batas konkurensi; kegagalan pertama membatalkan sisanya. */
async function runPool<T>(tasks: Array<(signal: AbortSignal) => Promise<T>>, limit: number, parent?: AbortSignal): Promise<T[]> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  parent?.addEventListener("abort", onParentAbort, { once: true });
  if (parent?.aborted) controller.abort();
  const results = new Array<T>(tasks.length);
  let next = 0;
  let firstError: unknown = null;

  const worker = async () => {
    while (next < tasks.length && !firstError) {
      const index = next++;
      try {
        results[index] = await tasks[index](controller.signal);
      } catch (error) {
        if (!firstError) {
          firstError = error;
          controller.abort();
        }
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  } finally {
    parent?.removeEventListener("abort", onParentAbort);
  }
  if (firstError) throw firstError;
  return results;
}

function failoverWarnings(outcomes: Array<{ provider: AssessmentLlmProviderId; model: string }>, primary: AssessmentLlmProviderId): string[] {
  const others = outcomes
    .map((outcome, index) => ({ ...outcome, index }))
    .filter((outcome) => outcome.provider !== primary);
  return others.length
    ? [`Sebagian batch dilayani penyedia cadangan (failover): ${others.map((o) => `batch ${o.index + 1} → ${o.provider}:${o.model}`).join(", ")}.`]
    : [];
}

function contentWarnings(input: PackageInput, isPabp: boolean, missingExcerpts: boolean): string[] {
  const warnings: string[] = [];
  if (isPabp) warnings.push("Mapel PABP/PAI: periksa setiap ayat, hadis, dan terjemahan terhadap sumber sebelum menyetujui.");
  if (input.sourceMode === "library" && missingExcerpts) {
    warnings.push("Sebagian batch tidak menemukan kutipan materi yang cocok; periksa kesesuaian soal dengan sumber.");
  }
  return warnings;
}

export async function generateAssessmentPackage(input: AssessmentGenerateRequest, options: GenerateOptions = {}) {
  const startedAt = Date.now();
  const deadlineAt = options.deadlineAt ?? startedAt + DEFAULT_BUDGET_MS;
  const slots = buildPlannedSlots({ rows: input.rows, maxPoints: input.maxPoints });
  const batches = chunkPlannedSlots(slots);

  const outcomes = await runPool(
    batches.map((batch) => (signal: AbortSignal) => generateBatch(input, batch, { ...options, signal, deadlineAt })),
    getAssessmentBatchConcurrency(options.deps?.env ?? process.env),
    options.signal
  );

  const items = outcomes.flatMap((outcome) => outcome.items).sort((a, b) => a.number - b.number);
  const attempts = outcomes.flatMap((outcome) => outcome.attempts);
  const prompts = outcomes.map((outcome) => outcome.prompt);
  let tokensUsed = outcomes.reduce((sum, outcome) => sum + (outcome.tokensUsed ?? 0), 0);
  const ragLists = outcomes.map((outcome) => outcome.ragSources);

  // Naskah ganda lintas batch: buat ulang butir yang lebih belakang.
  // Bila perbaikan tidak sempat/gagal, paket tetap dikembalikan dengan peringatan
  // (guru wajib meninjau) agar butir lain yang sudah valid tidak ikut hilang.
  let repairs = 0;
  const duplicateWarnings: string[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const duplicateOf = items.slice(0, index).find((other) => isSamePrompt(other.prompt, items[index].prompt));
    if (!duplicateOf) continue;
    const keepWithWarning = () =>
      duplicateWarnings.push(`Soal ${items[index].number} mirip soal ${duplicateOf.number}; gunakan "Buat ulang butir" sebelum menyetujui.`);
    if (repairs >= MAX_DUPLICATE_REPAIRS || deadlineAt - Date.now() < MIN_REPAIR_MS) {
      keepWithWarning();
      continue;
    }
    repairs += 1;
    const slot = slots[items[index].number - 1];
    try {
      const replacement = await generateSingle(
        input,
        slot,
        { id: items[index].id, previousPrompt: items[index].prompt, avoidPrompts: items.map((item) => item.prompt) },
        { ...options, deadlineAt }
      );
      attempts.push(...replacement.result.attempts);
      prompts.push(replacement.userPrompt);
      tokensUsed += replacement.result.tokensUsed ?? 0;
      ragLists.push(replacement.rag.retrievedSources);
      if (verifyQuestionItem(replacement.item, input.sourceMode).length || isSamePrompt(replacement.item.prompt, duplicateOf.prompt)) {
        keepWithWarning();
        continue;
      }
      items[index] = replacement.item;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      const failedAttempts = (error as { attempts?: AssessmentFailoverAttempt[] })?.attempts;
      if (Array.isArray(failedAttempts)) attempts.push(...failedAttempts);
      keepWithWarning();
    }
  }

  const verified = verifyCompletedPackage(items, {
    counts: input.counts,
    maxPoints: input.maxPoints,
    sourceMode: input.sourceMode,
    rows: input.rows,
    allowDuplicatePrompts: duplicateWarnings.length > 0,
  });
  if (!verified.ok) {
    console.warn("[Asesmen] Verifikasi paket gagal:", verified.issues.length, "masalah");
    throw new AssessmentFailoverError(
      "Draf asesmen tidak lolos verifikasi akhir: " + verified.issues.slice(0, 3).join(" "),
      502,
      attempts
    );
  }

  const providerCounts = new Map<AssessmentLlmProviderId, number>();
  outcomes.forEach((outcome) => providerCounts.set(outcome.provider, (providerCounts.get(outcome.provider) || 0) + outcome.items.length));
  const primary = [...providerCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const primaryModel = outcomes.find((outcome) => outcome.provider === primary)?.model || "";

  return {
    items,
    provider: primary,
    model: primaryModel,
    tokensUsed: tokensUsed || undefined,
    durasiMs: Date.now() - startedAt,
    ragSources: mergeCitations(ragLists),
    warnings: [
      ...failoverWarnings(outcomes, primary),
      ...contentWarnings(input, isPabpSubject(input.subject), outcomes.some((outcome) => !outcome.hadExcerpts)),
      ...duplicateWarnings,
    ],
    attempts,
    promptHash: hashPrompts(prompts),
  };
}

export async function regenerateAssessmentItem(input: AssessmentRegenerateItemRequest, options: GenerateOptions = {}) {
  const startedAt = Date.now();
  const deadlineAt = options.deadlineAt ?? startedAt + DEFAULT_BUDGET_MS;
  const { assessment, target } = input;
  const slot: AssessmentPlannedSlot = {
    slotIndex: 0,
    number: target.number,
    kind: target.kind,
    chapter: target.chapter,
    indicator: target.indicator,
    points: target.points,
  };
  const generated = await generateSingle(
    assessment,
    slot,
    { id: target.id, previousPrompt: target.previousPrompt },
    { ...options, deadlineAt }
  );
  const issues = verifyQuestionItem(generated.item, assessment.sourceMode);
  if (issues.length) {
    throw new AssessmentFailoverError("Butir pengganti tidak lolos verifikasi: " + issues.slice(0, 3).join(" "), 502, generated.result.attempts);
  }
  return {
    item: generated.item,
    provider: generated.result.provider,
    model: generated.result.model,
    tokensUsed: generated.result.tokensUsed,
    durasiMs: Date.now() - startedAt,
    ragSources: mergeCitations([generated.rag.retrievedSources]),
    warnings: contentWarnings(assessment, generated.rag.isPabp, assessment.sourceMode === "library" && generated.rag.sourceChunks.length === 0),
    attempts: generated.result.attempts,
    promptHash: hashPrompts([generated.userPrompt]),
  };
}

