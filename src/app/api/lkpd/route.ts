import { NextRequest, NextResponse } from "next/server";
import {
  cloudRowToLkpdRecord,
  LkpdCloudError,
  prepareLkpdCloudRecord,
  requireLkpdCloudUser,
  writeLkpdCloudRecord,
} from "@/lib/lkpd/cloud-server";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";

export const runtime = "nodejs";

function respondWithError(error: unknown) {
  if (error instanceof LkpdCloudError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }
  console.error("[LKPD cloud] Unexpected route error:", error);
  return NextResponse.json({ success: false, error: "Layanan cloud LKPD mengalami kendala." }, { status: 500 });
}

/** Lists the signed-in user's active LKPD records. Full payloads are opt-in for sync. */
export async function GET(request: NextRequest) {
  try {
    const { supabase, userId } = await requireLkpdCloudUser();
    const params = request.nextUrl.searchParams;
    const limit = Math.min(100, Math.max(1, Number.parseInt(params.get("limit") || "20", 10) || 20));
    const offset = Math.min(1000, Math.max(0, Number.parseInt(params.get("offset") || "0", 10) || 0));
    const includeData = params.get("includeData") === "1";
    const queryText = (params.get("q") || "").replace(/[^\p{L}\p{N}\s-]/gu, " ").trim().slice(0, 80);

    let query = supabase
      .from("modules")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .eq("jenis_perangkat", "lkpd")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (queryText) {
      const pattern = `%${queryText}%`;
      query = query.or(`mata_pelajaran.ilike.${pattern},judul_bab.ilike.${pattern}`);
    }

    const { data, error, count } = await query;
    if (error) {
      console.error("[GET /api/lkpd] Supabase error:", error.message);
      return NextResponse.json(
        { success: false, error: "Data cloud belum tersedia. Pastikan migrasi LKPD sudah diterapkan." },
        { status: 503 },
      );
    }

    const cloudRecords: ModuleRecord<StructuredLkpdData>[] = (data || []).flatMap(
      (row: unknown) => {
        const record = cloudRowToLkpdRecord(row as Record<string, unknown>);
        return record ? [record] : [];
      },
    );
    const records = includeData
      ? cloudRecords
      : cloudRecords.map((record) => {
          return {
            id: record.id,
            jenis: record.jenis,
            title: record.title,
            mapel: record.mapel,
            kelas: record.kelas,
            fase: record.fase,
            materi: record.materi,
            updatedAt: record.updatedAt,
            sumberModulId: record.sumberModulId,
          };
        });

    return NextResponse.json({ success: true, authenticated: true, data: records, count: count || 0 });
  } catch (error) {
    return respondWithError(error);
  }
}

/** Stores locally-first LKPD data in the user's modules row. */
export async function POST(request: NextRequest) {
  try {
    const { supabase, userId } = await requireLkpdCloudUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Body harus berupa JSON yang valid." }, { status: 400 });
    }

    const prepared = await prepareLkpdCloudRecord(supabase, userId, body);
    const result = await writeLkpdCloudRecord(supabase, userId, prepared);
    const savedLkpd = cloudRowToLkpdRecord(result.row as Record<string, unknown>);
    return NextResponse.json(
      { success: true, module: savedLkpd, warnings: prepared.warnings, stale: result.stale },
      { status: 201 },
    );
  } catch (error) {
    return respondWithError(error);
  }
}
