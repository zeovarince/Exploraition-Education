import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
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
import { parseJsonLoose } from "@/lib/ai/parse-json";
import { structuredLkpdToHtml } from "@/lib/lkpd/to-html";
import { getAuthUserId, getSupabaseAdminClient } from "@/lib/supabase/server";
import type { LkpdGenerateInput } from "@/types/lkpd";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"];

function getApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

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

async function callModel(
  ai: GoogleGenAI,
  model: string,
  contents: string,
  systemInstruction: string
): Promise<string> {
  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      temperature: 0.7,
      maxOutputTokens: 8192,
    },
  });

  return response.text?.trim() || "";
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

    const apiKey = getApiKey();
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "GEMINI_API_KEY tidak terkonfigurasi di server." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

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

    // 4. Generate dengan fallback model + satu kali repair pass
    let content: LkpdAiContent | null = null;
    let usedModel = "";
    let lastIssues: string[] = [];

    for (const model of MODELS) {
      let raw = "";

      try {
        raw = await callModel(ai, model, prompt, systemInstruction);
      } catch (error) {
        console.warn(
          `[Generate LKPD] Model ${model} gagal dipanggil:`,
          getErrorMessage(error)
        );
        lastIssues = [getErrorMessage(error)];
        continue;
      }

      if (!raw) {
        lastIssues = ["Respons AI kosong."];
        continue;
      }

      let result = validateRawOutput(raw);

      if (!result.ok) {
        try {
          const repaired = await callModel(
            ai,
            model,
            buildLkpdRepairPrompt(raw, result.issues),
            systemInstruction
          );

          if (repaired) {
            result = validateRawOutput(repaired);
          }
        } catch (error) {
          console.warn(
            `[Generate LKPD] Repair pass model ${model} gagal:`,
            getErrorMessage(error)
          );
        }
      }

      if (result.ok) {
        content = result.data;
        usedModel = model;
        break;
      }

      lastIssues = result.issues;
    }

    if (!content) {
      return NextResponse.json(
        {
          success: false,
          error:
            "LKPD gagal disusun. Coba lagi, atau sederhanakan materi dan jumlah aktivitas.",
          detail: lastIssues.slice(0, 12),
        },
        { status: 502 }
      );
    }

    // 5. Identitas, jenis, mode, dan rubrik dinormalisasi dari input guru
    const structuredData = normalizeLkpd(content, input);
    const htmlContent = structuredLkpdToHtml(structuredData);
    const durasiMs = Date.now() - startTime;
    const warnings = buildWarnings(input);

    // 6. Logging non-blocking (hanya bila sesi Supabase tersedia)
    const userId = await getAuthUserId(req.headers.get("authorization"));

    if (userId) {
      void (async () => {
        try {
          const adminClient = getSupabaseAdminClient();
          const promptHash = crypto
            .createHash("sha256")
            .update(prompt)
            .digest("hex");

          const { error } = await adminClient.from("ai_generation_logs").insert({
            user_id: userId,
            tipe: "full",
            model_name: usedModel || MODELS[0],
            prompt_hash: promptHash,
            durasi_ms: durasiMs,
            status: "success",
          });

          if (error) {
            console.warn("[Generate LKPD] Gagal menulis log:", error.message);
          }
        } catch (error) {
          console.warn("[Generate LKPD] Logging error:", getErrorMessage(error));
        }
      })();
    }

    return NextResponse.json({
      success: true,
      structuredData,
      htmlContent,
      durasiMs,
      warnings,
      model: usedModel,
    });
  } catch (error) {
    console.error("API /api/lkpd/generate error:", error);

    return NextResponse.json(
      {
        success: false,
        error: getErrorMessage(error),
      },
      { status: 500 }
    );
  }
}
