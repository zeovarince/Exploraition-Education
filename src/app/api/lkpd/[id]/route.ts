import { NextRequest, NextResponse } from "next/server";
import {
  cloudRowToLkpdRecord,
  findLkpdCloudRecord,
  isUuid,
  LkpdCloudError,
  prepareLkpdCloudRecord,
  requireLkpdCloudUser,
  writeLkpdCloudRecord,
} from "@/lib/lkpd/cloud-server";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function respondWithError(error: unknown) {
  if (error instanceof LkpdCloudError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }
  console.error("[LKPD cloud detail] Unexpected route error:", error);
  return NextResponse.json({ success: false, error: "Layanan cloud LKPD mengalami kendala." }, { status: 500 });
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ success: false, error: "LKPD tidak ditemukan." }, { status: 404 });
    const { supabase, userId } = await requireLkpdCloudUser();
    const row = await findLkpdCloudRecord(supabase, userId, id);
    if (!row) return NextResponse.json({ success: false, error: "LKPD tidak ditemukan." }, { status: 404 });

    return NextResponse.json({
      success: true,
      module: {
        ...cloudRowToLkpdRecord(row as Record<string, unknown>),
        htmlContent: row.html_content,
        status: row.status,
      },
    });
  } catch (error) {
    return respondWithError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ success: false, error: "LKPD tidak ditemukan." }, { status: 404 });
    const { supabase, userId } = await requireLkpdCloudUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Body harus berupa JSON yang valid." }, { status: 400 });
    }

    const prepared = await prepareLkpdCloudRecord(supabase, userId, body, id);
    const result = await writeLkpdCloudRecord(supabase, userId, prepared, true);
    return NextResponse.json({
      success: true,
      module: cloudRowToLkpdRecord(result.row as Record<string, unknown>),
      warnings: prepared.warnings,
      stale: result.stale,
    });
  } catch (error) {
    return respondWithError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ success: true, deleted: false });
    const { supabase, userId } = await requireLkpdCloudUser();
    const { data, error } = await supabase
      .from("modules")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("jenis_perangkat", "lkpd")
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[DELETE /api/lkpd/[id]] Supabase error:", error.message);
      return NextResponse.json({ success: false, error: "LKPD belum dapat dihapus dari cloud." }, { status: 503 });
    }
    return NextResponse.json({ success: true, deleted: Boolean(data) });
  } catch (error) {
    return respondWithError(error);
  }
}
