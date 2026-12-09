import { NextRequest, NextResponse } from "next/server";

import { hasAnyAssessmentProvider } from "@/lib/ai/llm-failover";
import { authorizeAssessmentRequest } from "@/lib/assesmen/access-guard";
import { validateAssessmentRequest } from "@/lib/assesmen/ai-schema";
import { scheduleAssessmentAuditLog } from "@/lib/assesmen/audit-log";
import { generateAssessmentPackage } from "@/lib/assesmen/generator";
import type { AssessmentFailoverAttempt, AssessmentGenerateResponse } from "@/types/assesmen";

export const runtime = "nodejs";
export const maxDuration = 60;
const REQUEST_BUDGET_MS = 52000;

function json(body: AssessmentGenerateResponse, status = 200, headers?: HeadersInit) {
  return NextResponse.json(body, { status, headers });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const startedAt = Date.now();

  // 1. Wajib login + rate limit per pengguna (sebelum body dibaca dan sebelum layanan AI dipanggil)
  const access = await authorizeAssessmentRequest(req.headers.get("authorization"), "full");
  if (!access.ok) {
    const headers = access.retryAfterSec ? { "Retry-After": String(access.retryAfterSec) } : undefined;
    return json({ success: false, error: access.error }, access.status, headers);
  }
  const { userId } = access;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ success: false, error: "Body request bukan JSON yang valid." }, 400);
    }

    // 2. Validasi input + persetujuan privasi (sebelum data dikirim ke layanan AI mana pun)
    const validation = validateAssessmentRequest(body);
    if (!validation.ok) {
      return json({ success: false, error: validation.errors[0] || "Input asesmen tidak valid.", detail: validation.errors }, 400);
    }

    if (!hasAnyAssessmentProvider()) {
      return json(
        { success: false, error: "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, atau OPENROUTER_API_KEY)." },
        500
      );
    }

    try {
      // 3. RAG 2 lapis + batching + failover multi-LLM + verifikasi deterministik
      const result = await generateAssessmentPackage(validation.value, {
        signal: req.signal,
        // Anggaran dihitung sejak request masuk (termasuk cek login & rate limit)
        // agar total tetap di bawah maxDuration 60 detik Vercel.
        deadlineAt: startedAt + REQUEST_BUDGET_MS,
      });

      scheduleAssessmentAuditLog(userId, {
        tipe: "full",
        sectionTarget: "assesmen",
        provider: result.provider,
        model: result.model,
        promptHash: result.promptHash,
        tokensUsed: result.tokensUsed,
        durasiMs: result.durasiMs,
        status: "success",
      });

      return json({
        success: true,
        items: result.items,
        provider: result.provider,
        model: result.model,
        durasiMs: result.durasiMs,
        warnings: result.warnings,
        ragSources: result.ragSources,
        attempts: result.attempts,
      });
    } catch (error) {
      const durasiMs = Date.now() - startedAt;
      if (error instanceof Error && error.name === "AbortError") {
        // Tetap dicatat: panggilan AI yang sudah berjalan ikut dihitung dalam rate limit.
        scheduleAssessmentAuditLog(userId, {
          tipe: "full",
          sectionTarget: "assesmen",
          durasiMs,
          status: "error",
          errorMessage: "aborted",
        });
        return json({ success: false, error: "Permintaan generasi dibatalkan." }, 499);
      }
      if (error instanceof Error && error.name === "AssessmentFailoverError") {
        const failover = error as Error & { statusCode: number; attempts: AssessmentFailoverAttempt[] };
        scheduleAssessmentAuditLog(userId, {
          tipe: "full",
          sectionTarget: "assesmen",
          durasiMs,
          status: failover.attempts.some((attempt) => attempt.reason?.startsWith("timeout")) ? "timeout" : "error",
          errorMessage: `failover:${failover.statusCode}`,
        });
        return json({ success: false, error: failover.message, attempts: failover.attempts }, failover.statusCode);
      }
      console.error("[API /api/assesmen/generate] Kesalahan tak terduga:", error instanceof Error ? error.name : "unknown");
      scheduleAssessmentAuditLog(userId, {
        tipe: "full",
        sectionTarget: "assesmen",
        durasiMs,
        status: "error",
        errorMessage: "server_error",
      });
      return json({ success: false, error: "Terjadi kesalahan server saat menyusun asesmen. Draf yang tersimpan tidak berubah." }, 500);
    }
  } finally {
    access.release();
  }
}
