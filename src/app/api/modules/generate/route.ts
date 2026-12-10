import { after, NextRequest, NextResponse } from "next/server";
import { getCurriculumRAGContext } from "@/lib/rag/retriever";
import { buildTemplateAcuanAIPrompt } from "@/constants/template-acuan";
import { MODEL_PEMBELAJARAN } from "@/constants/models";
import {
  AssessmentFailoverError,
  callAssessmentLlmWithFailover,
  hasAnyConfiguredLlmProvider,
} from "@/lib/ai/llm-failover";
import { acquirePublicAiSlot } from "@/lib/ai/public-rate-limit";
import { parseJsonLoose } from "@/lib/ai/parse-json";
import {
  findModulContentIssues,
  normalizeModulAjarData,
  resolveModelPembelajaranName,
} from "@/lib/ai/modul-normalize";
import { getAuthUserId, getSupabaseAdminClient } from "@/lib/supabase/server";
import { structuredModulToSections } from "@/lib/modul/to-html";
import type { StructuredModulAjarData } from "@/types/modul";
import crypto from "crypto";

export const runtime = "nodejs";
export const maxDuration = 60;
const REQUEST_BUDGET_MS = 52000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateModulOutput(
  raw: string
): { ok: true; data: StructuredModulAjarData } | { ok: false; issues: string[] } {
  try {
    const parsed = parseJsonLoose(raw);
    if (!isRecord(parsed)) {
      return { ok: false, issues: ["Output AI harus berupa objek JSON Modul Ajar."] };
    }
    const requiredSections = [
      "tujuanPembelajaran",
      "materiAlatBahan",
      "modelPembelajaran",
      "kegiatanPembelajaran",
      "asesmen",
      "refleksi",
      "pengayaanRemedial",
    ] as const;
    const missing = requiredSections.filter((key) => !isRecord(parsed[key]));
    if (missing.length > 0) {
      return { ok: false, issues: [`Bagian wajib tidak lengkap atau bukan objek: ${missing.join(", ")}.`] };
    }
    const data = normalizeModulAjarData(parsed as unknown as StructuredModulAjarData);
    const contentIssues = findModulContentIssues(data);
    if (contentIssues.length > 0) {
      return { ok: false, issues: contentIssues };
    }
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      issues: [error instanceof Error ? error.message : "Format JSON Modul Ajar tidak valid."],
    };
  }
}

function buildModulRepairPrompt(rawOutput: string, issues: string[]): string {
  return `Respons JSON Modul Ajar sebelumnya tidak valid dengan masalah berikut:
- ${issues.join("\n- ")}

Perbaiki dan kembalikan HANYA satu objek JSON murni yang lengkap sesuai skema StructuredModulAjarData tanpa markdown code block dan tanpa sintaks Markdown (**, *, #, backtick, atau bullet mentah) di dalam nilai string.

Respons sebelumnya (potongan):
${rawOutput.slice(0, 3500)}`;
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const authHeader = req.headers.get("authorization");
  let userId: string | null = null;
  try {
    userId = await getAuthUserId(authHeader);
  } catch {
    // Guest or unauthenticated
  }

  const slot = acquirePublicAiSlot("modules", { userId, headers: req.headers });
  if (!slot.ok) {
    return NextResponse.json(
      { success: false, error: slot.error },
      { status: slot.status, headers: { "Retry-After": String(slot.retryAfterSec) } }
    );
  }

  try {
    let body: { identitas?: Record<string, string>; modelPembelajaran?: { id?: string; nama?: string } };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Body request bukan JSON yang valid." },
        { status: 400 }
      );
    }

    const { identitas, modelPembelajaran } = body;

    if (!identitas || !identitas.mataPelajaran || !identitas.bab) {
      return NextResponse.json(
        { success: false, error: "Identitas modul (mata pelajaran dan bab) wajib diisi." },
        { status: 400 }
      );
    }

    if (!hasAnyConfiguredLlmProvider()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Layanan penyusunan dokumen belum aktif. Silakan hubungi tim pengelola Modulin.",
        },
        { status: 500 }
      );
    }

    // 1. Ambil Grounded RAG Context kurikulum resmi
    const ragContext = await getCurriculumRAGContext(
      identitas.fase || "D",
      identitas.mataPelajaran,
      modelPembelajaran?.id || "pbl"
    );

    // 2. Buat Prompt Terstruktur sesuai Template Acuan 10 Bagian
    // Klien /create mengirim `name`, bukan `nama`; resolver menerima keduanya + id.
    const modelName = resolveModelPembelajaranName(modelPembelajaran);
    const basePrompt = buildTemplateAcuanAIPrompt({
      namaGuru: identitas.namaGuru || "Guru Pengajar",
      nipGuru: identitas.nipGuru?.trim() || undefined,
      instansi: identitas.instansi || "Sekolah Indonesia",
      mataPelajaran: identitas.mataPelajaran,
      jenjang: identitas.jenjang || "SMP",
      kelas: identitas.kelas || "7",
      fase: identitas.fase || "D",
      semester: identitas.semester?.trim() || undefined,
      bab: identitas.bab,
      topik: identitas.topik,
      modelPembelajaran: modelName,
      alokasiWaktu: identitas.alokasiWaktu || "2 x 45 menit",
      namaKepalaSekolah: identitas.namaKepalaSekolah?.trim() || undefined,
      nipKepalaSekolah: identitas.nipKepalaSekolah?.trim() || undefined,
      kotaPengesahan: identitas.kotaPengesahan?.trim() || undefined,
      catatanKonteks: identitas.catatanKonteks?.trim() || undefined,
    });

    const tahunDefault = identitas.tahunAjaran?.split("/")[0] || String(new Date().getFullYear());
    const namaKepsekInput = identitas.namaKepalaSekolah?.trim() || "";
    const nipKepsekInput = identitas.nipKepalaSekolah?.trim() || "";
    const nipGuruInput = identitas.nipGuru?.trim() || "";
    const kotaInput = identitas.kotaPengesahan?.trim() || "";
    const semesterInput = identitas.semester?.trim() || "";

    const systemInstruction = `Kamu adalah pakar Kurikulum Merdeka dan penyusun Modul Ajar resmi untuk platform Modulin.
TUGAS: Buat Modul Ajar lengkap dalam format JSON MURNI yang mematuhi skema StructuredModulAjarData berikut.
JANGAN gunakan markdown code block (\`\`\`json). Kembalikan HANYA teks JSON valid.
LARANGAN FORMAT MARKDOWN: Semua nilai string di dalam JSON WAJIB berupa teks biasa Bahasa Indonesia baku tanpa sintaks Markdown (dilarang **tebal**, *miring*, __garis bawah__, # heading, \`kode\`, bullet - / *, atau rumus LaTeX $...$).
Setiap elemen array teks WAJIB berupa string biasa (bukan objek). "tujuan" wajib berisi minimal 3 kalimat.
Jangan menyisipkan kalimat disclaimer AI ke dalam isi modul. Jangan mengarang angka NIP fiktif.

SKEMA JSON WAJIB:
{
  "informasiUmum": { "namaPenyusun": "${identitas.namaGuru || "Guru Pengajar"}", "namaInstitusi": "${identitas.instansi || "Sekolah Indonesia"}", "mataPelajaran": "${identitas.mataPelajaran || ""}", "tahunPenyusunan": "${tahunDefault}", "semester": "${semesterInput || "Ganjil"}", "jenjangSekolah": "${identitas.jenjang || "SMP"}", "fase": "${identitas.fase || "D"}", "kelas": "${identitas.kelas || "7"}", "alokasiWaktu": "${identitas.alokasiWaktu || "2 x 45 menit"}" },
  "tujuanPembelajaran": { "faseCP": "teks CP resmi", "elemenCP": ["nama elemen CP"], "tujuan": ["Pengetahuan: ...", "Keterampilan: ...", "Sikap: ..."], "pertanyaanPemantik": ["pertanyaan?"], "lingkunganBelajar": "" },
  "profilPelajarPancasila": ["Nama Dimensi: kaitannya dengan materi"],
  "materiAlatBahan": { "materiUtama": "", "sumberBelajar": [], "fasilitas": [] },
  "modelPembelajaran": { "namaModel": "${modelName}", "kodeModel": "", "fokus": "", "metode": [] },
  "kegiatanPembelajaran": {
    "pendahuluan": [],
    "inti": [{ "tahapSintaks": "", "aktivitasGuru": "", "aktivitasSiswa": "" }],
    "penutup": []
  },
  "asesmen": {
    "targetPenilaian": "",
    "jenisAsesmen": [],
    "kriteriaKetercapaian": "",
    "caraPenilaian": "",
    "rubrik": [{ "aspek": "", "skorMaks": 25, "kriteria": "" }]
  },
  "refleksi": { "refleksiGuru": [], "refleksiSiswa": [] },
  "daftarPustaka": [],
  "pengayaanRemedial": { "pengayaan": "", "remedial": "" },
  "lembarPengesahan": {
    "kotaTanggal": "${kotaInput || `..................., ................ ${tahunDefault}`}",
    "kepalaSekolah": { "nama": "${namaKepsekInput || "Kepala Sekolah"}", "nip": "${nipKepsekInput || "-"}" },
    "guruPengajar": { "nama": "${identitas.namaGuru || "Guru Mata Pelajaran"}", "nip": "${nipGuruInput || "-"}" }
  }
}`;

    const promptText = `KONTEKS ACUAN & GUARDRAIL:
${ragContext.guardrailsPrompt}

${basePrompt}

Buat modul ajar lengkap berkualitas tinggi, faktual, dan kontekstual untuk kelas tersebut.`;

    // 3. Generate dengan failover multi-LLM (Gemini utama -> Groq -> NVIDIA -> Foundry -> OpenRouter) + repair pass
    const generated = await callAssessmentLlmWithFailover({
      systemInstruction,
      userPrompt: promptText,
      repairPromptBuilder: buildModulRepairPrompt,
      validateOutput: validateModulOutput,
      signal: req.signal,
      deadlineAt: startTime + REQUEST_BUDGET_MS,
      temperature: 0.3,
      maxTokens: 8192,
      purposeTitle: "Modulin Generator Modul Ajar",
    });

    const structuredData = generated.data;

    // Pastikan informasiUmum selalu memiliki data identitas input yang valid dan lengkap
    if (!isRecord(structuredData.informasiUmum)) {
      structuredData.informasiUmum = {} as StructuredModulAjarData["informasiUmum"];
    }
    structuredData.informasiUmum.mataPelajaran =
      structuredData.informasiUmum.mataPelajaran || identitas.mataPelajaran || "Mata Pelajaran";
    structuredData.informasiUmum.namaPenyusun =
      structuredData.informasiUmum.namaPenyusun || identitas.namaGuru || "Guru Pengajar";
    structuredData.informasiUmum.namaInstitusi =
      structuredData.informasiUmum.namaInstitusi || identitas.instansi || "Sekolah Indonesia";
    structuredData.informasiUmum.tahunPenyusunan =
      structuredData.informasiUmum.tahunPenyusunan || tahunDefault;
    if (semesterInput) {
      structuredData.informasiUmum.semester = semesterInput;
    }
    structuredData.informasiUmum.jenjangSekolah =
      structuredData.informasiUmum.jenjangSekolah || identitas.jenjang || "SMP";
    structuredData.informasiUmum.fase =
      structuredData.informasiUmum.fase || identitas.fase || "D";
    structuredData.informasiUmum.kelas =
      structuredData.informasiUmum.kelas || identitas.kelas || "7";
    structuredData.informasiUmum.alokasiWaktu =
      structuredData.informasiUmum.alokasiWaktu || identitas.alokasiWaktu || "2 x 45 menit";
    if (typeof identitas.bab === "string" && identitas.bab.trim()) {
      structuredData.informasiUmum.bab = identitas.bab.trim();
    }
    if (typeof identitas.topik === "string" && identitas.topik.trim()) {
      structuredData.informasiUmum.topik = identitas.topik.trim();
    }

    // Pastikan Lembar Pengesahan mengikuti input aktual guru (tanpa mengarang NIP fiktif).
    const todayId = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const resolvedKotaTanggal = kotaInput
      ? kotaInput.includes(",")
        ? kotaInput
        : `${kotaInput}, ${todayId}`
      : `..................., ................ ${tahunDefault}`;

    structuredData.lembarPengesahan = {
      kotaTanggal: resolvedKotaTanggal,
      kepalaSekolah: {
        nama: namaKepsekInput || "Kepala Sekolah",
        nip: nipKepsekInput || "-",
      },
      guruPengajar: {
        nama: identitas.namaGuru?.trim() || structuredData.informasiUmum.namaPenyusun || "Guru Mata Pelajaran",
        nip: nipGuruInput || "-",
      },
    };

    // Model pembelajaran mengikuti pilihan guru, bukan tebakan AI.
    const chosenModel = MODEL_PEMBELAJARAN.find((model) => model.nama === modelName);
    structuredData.modelPembelajaran = {
      ...structuredData.modelPembelajaran,
      namaModel: modelName,
      kodeModel: chosenModel?.singkatan || structuredData.modelPembelajaran?.kodeModel || "",
    };

    const sections = structuredModulToSections(structuredData);
    const durasiMs = Date.now() - startTime;
    const modelLabel =
      generated.provider === "gemini" ? generated.model : `${generated.provider}:${generated.model}`;

    // Catat ke ai_generation_logs setelah respons dikirim agar tidak dipotong saat serverless freeze
    if (userId) {
      const uid = userId;
      const promptHash = crypto.createHash("sha256").update(promptText).digest("hex");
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
          if (error) console.warn("[Generate Modul] Error logging to Supabase:", error.message);
        } catch (e) {
          console.warn("[Generate Modul] Failed logging:", e instanceof Error ? e.name : "unknown");
        }
      });
    }

    return NextResponse.json({
      success: true,
      structuredData,
      sections,
      durasiMs,
      provider: generated.provider,
      model: generated.model,
      // Jejak failover tersanitasi (provider/model/status/alasan), tanpa prompt maupun isi.
      attempts: generated.attempts,
    });
  } catch (error: unknown) {
    const durasiMs = Date.now() - startTime;
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json(
        { success: false, error: "Permintaan generasi modul dibatalkan." },
        { status: 499 }
      );
    }

    const status = error instanceof AssessmentFailoverError ? error.statusCode : 500;
    const message =
      error instanceof AssessmentFailoverError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Internal server error";

    console.error("API /api/modules/generate error:", error instanceof Error ? error.name : "unknown");

    if (userId) {
      const uid = userId;
      after(async () => {
        try {
          const adminClient = getSupabaseAdminClient();
          await adminClient.from("ai_generation_logs").insert({
            user_id: uid,
            tipe: "full",
            durasi_ms: durasiMs,
            status: "error",
            error_message: error instanceof AssessmentFailoverError ? `failover:${error.statusCode}` : "server_error",
          });
        } catch {
          // Abaikan error logging
        }
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: message,
        ...(error instanceof AssessmentFailoverError ? { attempts: error.attempts } : {}),
      },
      { status }
    );
  } finally {
    slot.release();
  }
}
