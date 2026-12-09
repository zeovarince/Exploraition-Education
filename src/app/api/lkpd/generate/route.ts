import { after, NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

import { getLkpdRAGContext } from "@/lib/rag/retriever";
import {
  buildLkpdRepairPrompt,
  buildLkpdSystemInstruction,
  buildTemplateLkpdAIPrompt,
} from "@/constants/template-lkpd";
import {
  formatLkpdIssues,
  lkpdContentSchema,
  normalizeLkpd,
  validateLkpdInput,
  type LkpdAiContent,
} from "@/lib/ai/lkpd-schema";
import {
  AssessmentFailoverError,
  callAssessmentLlmWithFailover,
  hasAnyConfiguredLlmProvider,
} from "@/lib/ai/llm-failover";
import { acquirePublicAiSlot } from "@/lib/ai/public-rate-limit";
import { parseJsonLoose } from "@/lib/ai/parse-json";
import { structuredLkpdToHtml } from "@/lib/lkpd/to-html";
import { getAuthUserId, getSupabaseAdminClient } from "@/lib/supabase/server";
import type { LkpdGenerateInput } from "@/types/lkpd";

export const runtime = "nodejs";
export const maxDuration = 60;
const REQUEST_BUDGET_MS = 52000;

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Terjadi kesalahan yang tidak diketahui.";
}

type ValidationResult =
  | { ok: true; data: LkpdAiContent }
  | { ok: false; issues: string[] };

function validateRawOutput(raw: string): ValidationResult {
  try {
    const parsed = parseJsonLoose(raw);
    const result = lkpdContentSchema.safeParse(parsed);

    if (!result.success) {
      return { ok: false, issues: formatLkpdIssues(result.error) };
    }

    return { ok: true, data: result.data };
  } catch (error) {
    return {
      ok: false,
      issues: [getErrorMessage(error)],
    };
  }
}

function buildWarnings(input: LkpdGenerateInput): string[] {
  const warnings: string[] = [];

  if (input.mode === "dari_modul" && input.sumberModul?.structuredData) {
    const info = input.sumberModul.structuredData.informasiUmum;

    if (
      info?.mataPelajaran &&
      info.mataPelajaran.toLowerCase() !==
        input.identitas.mataPelajaran.toLowerCase()
    ) {
      warnings.push(
        `Mata pelajaran LKPD (${input.identitas.mataPelajaran}) berbeda dari modul sumber (${info.mataPelajaran}).`
      );
    }

    if (info?.kelas && info.kelas !== input.identitas.kelas) {
      warnings.push(
        `Kelas LKPD (${input.identitas.kelas}) berbeda dari modul sumber (${info.kelas}).`
      );
    }
  }

  return warnings;
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  let userId: string | null = null;
  try {
    userId = await getAuthUserId(req.headers.get("authorization"));
  } catch {
    // Tamu / belum login
  }

  const slot = acquirePublicAiSlot("lkpd", { userId, headers: req.headers });
  if (!slot.ok) {
    return NextResponse.json(
      { success: false, error: slot.error },
      { status: slot.status, headers: { "Retry-After": String(slot.retryAfterSec) } }
    );
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Body request bukan JSON yang valid." },
        { status: 400 }
      );
    }

    // 1. Validasi input (form guru, bukan prompt)
    const validation = validateLkpdInput(body);

    if (!validation.ok) {
      return NextResponse.json(
        {
          success: false,
          error: "Input LKPD tidak valid.",
          fields: validation.fields,
          detail: validation.errors,
        },
        { status: 400 }
      );
    }

    const input = validation.value;

    if (!hasAnyConfiguredLlmProvider()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, AZURE_FOUNDRY_API_KEY, atau OPENROUTER_API_KEY).",
        },
        { status: 500 }
      );
    }

    // 2. RAG (opsional — kegagalan tidak boleh menggagalkan generate)
    const ragContext = await getLkpdRAGContext({
      materi: input.identitas.materi,
      fase: input.identitas.fase,
      jenis: input.jenis,
      jenjang: input.identitas.jenjang,
    });

    // 3. Prompt disusun server-side dari field form
    const prompt = buildTemplateLkpdAIPrompt(input, ragContext);
    const systemInstruction = buildLkpdSystemInstruction(input);

    // 4. Generate dengan failover multi-LLM (Gemini utama -> Groq -> NVIDIA -> Foundry -> OpenRouter) + repair pass
    const generated = await callAssessmentLlmWithFailover({
      systemInstruction,
      userPrompt: prompt,
      repairPromptBuilder: buildLkpdRepairPrompt,
      validateOutput: validateRawOutput,
      signal: req.signal,
      deadlineAt: startTime + REQUEST_BUDGET_MS,
      temperature: 0.7,
      maxTokens: 8192,
      purposeTitle: "Modulin Generator LKPD",
    });

    // 5. Identitas, jenis, mode, dan rubrik dinormalisasi dari input guru
    const structuredData = normalizeLkpd(generated.data, input);
    const htmlContent = structuredLkpdToHtml(structuredData);
    const durasiMs = Date.now() - startTime;
    const warnings = buildWarnings(input);
    const modelLabel =
      generated.provider === "gemini" ? generated.model : `${generated.provider}:${generated.model}`;

    // 6. Logging non-blocking setelah respons dikirim (hanya bila sesi Supabase tersedia)
    if (userId) {
      const uid = userId;
      const promptHash = crypto.createHash("sha256").update(prompt).digest("hex");
      after(async () => {
        try {
          const adminClient = getSupabaseAdminClient();
          const { error } = await adminClient.from("ai_generation_logs").insert({
            user_id: uid,
            tipe: "full",
            model_name: modelLabel,
            prompt_hash: promptHash,
            tokens_used: generated.tokensUsed ?? null,
            durasi_ms: durasiMs,
            status: "success",
          });

          if (error) {
            console.warn("[Generate LKPD] Gagal menulis log:", error.message);
          }
        } catch (error) {
          console.warn("[Generate LKPD] Logging error:", getErrorMessage(error));
        }
      });
    }

    return NextResponse.json({
      success: true,
      structuredData,
      htmlContent,
      durasiMs,
      warnings,
      provider: generated.provider,
      model: generated.model,
      // Jejak failover tersanitasi (provider/model/status/alasan), tanpa prompt maupun isi.
      attempts: generated.attempts,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json(
        { success: false, error: "Permintaan generasi LKPD dibatalkan." },
        { status: 499 }
      );
    }

    if (error instanceof AssessmentFailoverError) {
      return NextResponse.json(
        {
          success: false,
          error:
            error.statusCode === 502
              ? "LKPD gagal disusun. Coba lagi, atau sederhanakan materi dan jumlah aktivitas."
              : error.message,
          attempts: error.attempts,
        },
        { status: error.statusCode }
      );
    }

    console.error("API /api/lkpd/generate error:", error instanceof Error ? error.name : "unknown");

    return NextResponse.json(
      {
        success: false,
        error: getErrorMessage(error),
      },
      { status: 500 }
    );
  } finally {
    slot.release();
  }
}
