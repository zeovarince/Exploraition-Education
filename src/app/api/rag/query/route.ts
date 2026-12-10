import { NextRequest, NextResponse } from "next/server";
import { acquirePublicAiSlot } from "@/lib/ai/public-rate-limit";
import { querySAASAssistant } from "@/lib/rag/generator";
import { getAuthUserId } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_QUERY_CHARS = 2000;

export async function POST(req: NextRequest) {
  let userId: string | null = null;
  try {
    userId = await getAuthUserId(req.headers.get("authorization"));
  } catch {
    // Tamu / belum login
  }

  const slot = acquirePublicAiSlot("rag", { userId, headers: req.headers });
  if (!slot.ok) {
    return NextResponse.json(
      { success: false, error: slot.error },
      { status: slot.status, headers: { "Retry-After": String(slot.retryAfterSec) } }
    );
  }

  try {
    let body: { query?: unknown; category?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Body request bukan JSON yang valid." },
        { status: 400 }
      );
    }

    const { query, category } = body;

    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: "Query parameter wajib diisi." },
        { status: 400 }
      );
    }

    if (query.length > MAX_QUERY_CHARS) {
      return NextResponse.json(
        { success: false, error: `Pertanyaan terlalu panjang (maksimal ${MAX_QUERY_CHARS} karakter).` },
        { status: 400 }
      );
    }

    const result = await querySAASAssistant(
      query,
      typeof category === "string" ? category : undefined,
      { signal: req.signal }
    );

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: unknown) {
    console.error("API /api/rag/query error:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  } finally {
    slot.release();
  }
}
