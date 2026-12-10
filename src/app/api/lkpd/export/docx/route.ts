import { NextRequest, NextResponse } from "next/server";
import { generateDocxLkpd } from "@/lib/export/lkpd-docx-generator";
import type { StructuredLkpdData } from "@/types/lkpd";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStructuredLkpdData(value: unknown): value is StructuredLkpdData {
  if (!isRecord(value) || !Array.isArray(value.aktivitas) || !value.aktivitas.length) {
    return false;
  }

  const identitas = value.identitas;
  const rubrik = value.rubrik;
  const refleksi = value.refleksi;
  const literasi = value.pojokLiterasi;
  const guru = isRecord(value.lembarPengesahan)
    ? value.lembarPengesahan.guru
    : undefined;

  return (
    isRecord(identitas) &&
    typeof identitas.mataPelajaran === "string" &&
    typeof identitas.jenjang === "string" &&
    typeof identitas.kelas === "string" &&
    typeof identitas.fase === "string" &&
    typeof identitas.materi === "string" &&
    Array.isArray(value.tujuanPembelajaran) &&
    Array.isArray(value.petunjukBelajar) &&
    isRecord(literasi) &&
    typeof literasi.judul === "string" &&
    Array.isArray(literasi.paragraf) &&
    Array.isArray(literasi.contoh) &&
    isRecord(refleksi) &&
    typeof refleksi.instruksi === "string" &&
    Array.isArray(refleksi.pernyataan) &&
    Array.isArray(refleksi.skala) &&
    isRecord(rubrik) &&
    typeof rubrik.instruksi === "string" &&
    Array.isArray(rubrik.aspek) &&
    typeof rubrik.skorMaks === "number" &&
    isRecord(guru)
  );
}

function safeFilenamePart(value: string, fallback: string): string {
  const sanitized = value
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return sanitized || fallback;
}

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Body request bukan JSON yang valid." },
        { status: 400 }
      );
    }
    const data = isRecord(body) && "data" in body ? body.data : body;

    if (!isStructuredLkpdData(data)) {
      return NextResponse.json(
        {
          success: false,
          error: "Data LKPD tidak valid atau bagian aktivitas belum tersedia.",
        },
        { status: 400 },
      );
    }

    const docxBuffer = await generateDocxLkpd(data);
    const mapel = safeFilenamePart(data.identitas.mataPelajaran, "LKPD");
    const kelas = safeFilenamePart(data.identitas.kelas, "X");
    const filename = `LKPD_${mapel}_Kelas_${kelas}.docx`;

    return new NextResponse(new Uint8Array(docxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": docxBuffer.length.toString(),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error generating LKPD DOCX:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyiapkan dokumen Word LKPD.",
      },
      { status: 500 },
    );
  }
}
