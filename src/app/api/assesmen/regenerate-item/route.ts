import { NextRequest, NextResponse } from "next/server";

import { hasAnyAssessmentProvider } from "@/lib/ai/llm-failover";
import { authorizeAssessmentRequest } from "@/lib/assesmen/access-guard";
import { validateRegenerateItemRequest } from "@/lib/assesmen/ai-schema";
import { scheduleAssessmentAuditLog } from "@/lib/assesmen/audit-log";
import { regenerateAssessmentItem } from "@/lib/assesmen/generator";
import type { AssessmentFailoverAttempt, AssessmentRegenerateItemResponse } from "@/types/assesmen";

export const runtime = "nodejs";
export const maxDuration = 60;
const REQUEST_BUDGET_MS = 52000;

function json(body: AssessmentRegenerateItemResponse, status = 200, headers?: HeadersInit) {
  return NextResponse.json(body, { status, headers });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const startedAt = Date.now();

  const access = await authorizeAssessmentRequest(req.headers.get("authorization"), "item");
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

    const validation = validateRegenerateItemRequest(body);
    if (!validation.ok) {
      return json({ success: false, error: validation.errors[0] || "Input butir tidak valid.", detail: validation.errors }, 400);
    }

    if (!hasAnyAssessmentProvider()) {
      return json(
        { success: false, error: "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, atau OPENROUTER_API_KEY)." },
        500
      );
    }

    try {
      const result = await regenerateAssessmentItem(validation.value, {
        signal: req.signal,
        // Anggaran dihitung sejak request masuk (termasuk cek login & rate limit)
        // agar total tetap di bawah maxDuration 60 detik Vercel.
        deadlineAt: startedAt + REQUEST_BUDGET_MS,
      });

      scheduleAssessmentAuditLog(userId, {
        tipe: "partial",
        sectionTarget: "assesmen_item",
        provider: result.provider,
        model: result.model,
        promptHash: result.promptHash,
        tokensUsed: result.tokensUsed,
        durasiMs: result.durasiMs,
        status: "success",
      });

      return json({
        success: true,
        item: result.item,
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
          tipe: "partial",
          sectionTarget: "assesmen_item",
          durasiMs,
          status: "error",
          errorMessage: "aborted",
        });
        return json({ success: false, error: "Permintaan dibatalkan." }, 499);
      }
      if (error instanceof Error && error.name === "AssessmentFailoverError") {
        const failover = error as Error & { statusCode: number; attempts: AssessmentFailoverAttempt[] };
        scheduleAssessmentAuditLog(userId, {
          tipe: "partial",
          sectionTarget: "assesmen_item",
          durasiMs,
          status: failover.attempts.some((attempt) => attempt.reason?.startsWith("timeout")) ? "timeout" : "error",
          errorMessage: `failover:${failover.statusCode}`,
        });
        return json({ success: false, error: failover.message, attempts: failover.attempts }, failover.statusCode);
      }
      console.error("[API /api/assesmen/regenerate-item] Kesalahan tak terduga:", error instanceof Error ? error.name : "unknown");
      scheduleAssessmentAuditLog(userId, {
        tipe: "partial",
        sectionTarget: "assesmen_item",
        durasiMs,
        status: "error",
        errorMessage: "server_error",
      });
      return json({ success: false, error: "Terjadi kesalahan server saat membuat ulang butir. Butir lama tetap utuh." }, 500);
    }
  } finally {
    access.release();
  }
}
