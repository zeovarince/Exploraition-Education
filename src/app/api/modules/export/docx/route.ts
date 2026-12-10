import { NextRequest, NextResponse } from "next/server";
import { generateDocxModulAjar } from "@/lib/export/docx-generator";
import type { StructuredModulAjarData } from "@/types/modul";
import { normalizeModulAjarData } from "@/lib/ai/modul-normalize";

export async function POST(req: NextRequest) {
  try {
    let body: { data?: StructuredModulAjarData; schoolLogo?: string } & Partial<StructuredModulAjarData>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Body request bukan JSON yang valid." },
        { status: 400 }
      );
    }
    const rawData = (body?.data || body) as StructuredModulAjarData;
    const schoolLogo = body?.schoolLogo || rawData?.schoolLogo;

    if (!rawData || !rawData.informasiUmum) {
      return NextResponse.json(
        { success: false, error: "Data modul tidak valid atau informasi umum kosong." },
        { status: 400 }
      );
    }

    // Data lama dari riwayat bisa berisi objek di daftar teks; seragamkan agar tidak tercetak "[object Object]".
    const data = normalizeModulAjarData(rawData);
    const docxBuffer = await generateDocxModulAjar(data, { schoolLogo });

    const safeTitle = (data.informasiUmum.mataPelajaran || "Modul")
      .replace(/[^a-zA-Z0-9-_]/g, "_")
      .substring(0, 30);
    const filename = `Modul_Ajar_${safeTitle}_Kelas_${data.informasiUmum.kelas || "X"}.docx`;

    return new NextResponse(docxBuffer as any, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": docxBuffer.length.toString(),
      },
    });
  } catch (error: any) {
    console.error("Error generating DOCX export:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal meng-generate dokumen DOCX." },
      { status: 500 }
    );
  }
}
