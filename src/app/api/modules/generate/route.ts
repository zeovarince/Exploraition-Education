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
import type { StructuredModulAjarData, ModulSection } from "@/types/modul";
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

Perbaiki dan kembalikan HANYA satu objek JSON murni yang lengkap sesuai skema StructuredModulAjarData tanpa markdown code block.

Respons sebelumnya (potongan):
${rawOutput.slice(0, 3500)}`;
}

/**
 * Mengubah StructuredModulAjarData menjadi array ModulSection untuk TipTap Editor
 */
function convertToSections(data: StructuredModulAjarData): ModulSection[] {
  return [
    {
      id: "informasi-umum",
      judul: "1. Informasi Umum Perangkat Ajar",
      urutan: 1,
      aktif: true,
      konten: `
        <div class="space-y-2">
          <p><strong>Nama Penyusun:</strong> ${data.informasiUmum.namaPenyusun}</p>
          <p><strong>Nama Institusi:</strong> ${data.informasiUmum.namaInstitusi}</p>
          <p><strong>Mata Pelajaran:</strong> ${data.informasiUmum.mataPelajaran || "-"}</p>
          <p><strong>Tahun Penyusunan:</strong> ${data.informasiUmum.tahunPenyusunan}</p>
          <p><strong>Jenjang Sekolah:</strong> ${data.informasiUmum.jenjangSekolah}</p>
          <p><strong>Fase / Kelas:</strong> Fase ${data.informasiUmum.fase} / Kelas ${data.informasiUmum.kelas}</p>
          <p><strong>Alokasi Waktu:</strong> ${data.informasiUmum.alokasiWaktu}</p>
        </div>
      `,
    },
    {
      id: "tujuan-pembelajaran",
      judul: "2. Tujuan Pembelajaran",
      urutan: 2,
      aktif: true,
      konten: `
        <div class="space-y-3">
          <p><strong>Fase Capaian Pembelajaran (CP):</strong></p>
          <p>${data.tujuanPembelajaran.faseCP || ""}</p>
          <p><strong>Elemen / Domain CP:</strong></p>
          <ul>${(data.tujuanPembelajaran.elemenCP || []).map((e) => `<li>${e}</li>`).join("")}</ul>
          <p><strong>Tujuan Pembelajaran:</strong></p>
          <ul>${(data.tujuanPembelajaran.tujuan || []).map((t) => `<li>${t}</li>`).join("")}</ul>
          <p><strong>Pertanyaan Pemantik:</strong></p>
          <ul>${(data.tujuanPembelajaran.pertanyaanPemantik || []).map((q) => `<li>${q}</li>`).join("")}</ul>
          <p><strong>Lingkungan Belajar:</strong> ${data.tujuanPembelajaran.lingkunganBelajar || ""}</p>
        </div>
      `,
    },
    {
      id: "profil-pelajar-pancasila",
      judul: "3. Profil Pelajar Pancasila",
      urutan: 3,
      aktif: true,
      konten: `
        <ul>${(data.profilPelajarPancasila || []).map((p) => `<li>${p}</li>`).join("")}</ul>
      `,
    },
    {
      id: "materi-alat-bahan",
      judul: "4. Materi Ajar, Alat, dan Bahan",
      urutan: 4,
      aktif: true,
      konten: `
        <div class="space-y-3">
          <p><strong>Materi Ajar Utama:</strong> ${data.materiAlatBahan.materiUtama || ""}</p>
          <p><strong>Sumber Belajar:</strong></p>
          <ul>${(data.materiAlatBahan.sumberBelajar || []).map((s) => `<li>${s}</li>`).join("")}</ul>
          <p><strong>Fasilitas / Sarana & Prasarana:</strong></p>
          <ul>${(data.materiAlatBahan.fasilitas || []).map((f) => `<li>${f}</li>`).join("")}</ul>
        </div>
      `,
    },
    {
      id: "model-pembelajaran",
      judul: "5. Model Pembelajaran",
      urutan: 5,
      aktif: true,
      konten: `
        <div class="space-y-2">
          <p><strong>Model:</strong> ${data.modelPembelajaran.namaModel || ""}</p>
          <p><strong>Fokus:</strong> ${data.modelPembelajaran.fokus || ""}</p>
          <p><strong>Metode:</strong> ${(data.modelPembelajaran.metode || []).join(", ")}</p>
        </div>
      `,
    },
    {
      id: "kegiatan-pembelajaran",
      judul: "6. Urutan Kegiatan Pembelajaran",
      urutan: 6,
      aktif: true,
      konten: `
        <div class="space-y-4">
          <div>
            <h4 class="font-bold text-teal-800">A. Pendahuluan</h4>
            <ul>${(data.kegiatanPembelajaran.pendahuluan || []).map((k) => `<li>${k}</li>`).join("")}</ul>
          </div>
          <div>
            <h4 class="font-bold text-teal-800">B. Kegiatan Inti (${data.modelPembelajaran.namaModel || ""})</h4>
            <div class="space-y-3 mt-2">
              ${(data.kegiatanPembelajaran.inti || []).map((t, i) => `
                <div class="p-3 bg-amber-50/50 rounded border border-amber-200">
                  <p class="font-semibold text-teal-900">${i + 1}. ${t.tahapSintaks}</p>
                  <p class="text-sm mt-1"><strong>Aktivitas Guru:</strong> ${t.aktivitasGuru}</p>
                  <p class="text-sm mt-1"><strong>Aktivitas Siswa:</strong> ${t.aktivitasSiswa}</p>
                </div>
              `).join("")}
            </div>
          </div>
          <div>
            <h4 class="font-bold text-teal-800">C. Penutup</h4>
            <ul>${(data.kegiatanPembelajaran.penutup || []).map((k) => `<li>${k}</li>`).join("")}</ul>
          </div>
        </div>
      `,
    },
    {
      id: "asesmen",
      judul: "7. Asesmen",
      urutan: 7,
      aktif: true,
      konten: `
        <div class="space-y-3">
          <p><strong>Target Penilaian:</strong> ${data.asesmen.targetPenilaian || ""}</p>
          <p><strong>Jenis Asesmen:</strong> ${(data.asesmen.jenisAsesmen || []).join(", ")}</p>
          <p><strong>Kriteria Ketercapaian TP:</strong> ${data.asesmen.kriteriaKetercapaian || ""}</p>
          <p><strong>Cara Penilaian:</strong> ${data.asesmen.caraPenilaian || ""}</p>
          <p class="font-semibold mt-2">Rubrik Penilaian:</p>
          <table class="w-full border-collapse border border-gray-300 text-sm">
            <thead>
              <tr class="bg-gray-100">
                <th class="border border-gray-300 p-2 text-left">Aspek</th>
                <th class="border border-gray-300 p-2 text-center w-20">Skor</th>
                <th class="border border-gray-300 p-2 text-left">Kriteria</th>
              </tr>
            </thead>
            <tbody>
              ${(data.asesmen.rubrik || []).map((r) => `
                <tr>
                  <td class="border border-gray-300 p-2 font-medium">${r.aspek}</td>
                  <td class="border border-gray-300 p-2 text-center">${r.skorMaks}</td>
                  <td class="border border-gray-300 p-2">${r.kriteria}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `,
    },
    {
      id: "refleksi",
      judul: "8. Refleksi Guru dan Siswa",
      urutan: 8,
      aktif: true,
      konten: `
        <div class="space-y-3">
          <p><strong>Refleksi Guru:</strong></p>
          <ul>${(data.refleksi.refleksiGuru || []).map((rg) => `<li>${rg}</li>`).join("")}</ul>
          <p><strong>Refleksi Peserta Didik:</strong></p>
          <ul>${(data.refleksi.refleksiSiswa || []).map((rs) => `<li>${rs}</li>`).join("")}</ul>
        </div>
      `,
    },
    {
      id: "daftar-pustaka",
      judul: "9. Daftar Pustaka",
      urutan: 9,
      aktif: true,
      konten: `
        <ul>${(data.daftarPustaka || []).map((dp) => `<li>${dp}</li>`).join("")}</ul>
      `,
    },
    {
      id: "pengayaan-remedial",
      judul: "10. Pengayaan dan Remedial",
      urutan: 10,
      aktif: true,
      konten: `
        <div class="space-y-2">
          <p><strong>Pengayaan:</strong> ${data.pengayaanRemedial.pengayaan || ""}</p>
          <p><strong>Remedial:</strong> ${data.pengayaanRemedial.remedial || ""}</p>
        </div>
      `,
    },
  ];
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
            "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, AZURE_FOUNDRY_API_KEY, atau OPENROUTER_API_KEY).",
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
      instansi: identitas.instansi || "Sekolah Indonesia",
      mataPelajaran: identitas.mataPelajaran,
      jenjang: identitas.jenjang || "SMP",
      kelas: identitas.kelas || "7",
      fase: identitas.fase || "D",
      bab: identitas.bab,
      topik: identitas.topik,
      modelPembelajaran: modelName,
      alokasiWaktu: identitas.alokasiWaktu || "2 x 45 menit",
    });

    const systemInstruction = `Kamu adalah pakar kurikulum Merdeka dan AI Generator Modul Ajar resmi untuk platform Modulin.
TUGAS: Buat Modul Ajar lengkap dalam format JSON MURNI yang mematuhi skema StructuredModulAjarData berikut.
JANGAN gunakan markdown code block (\`\`\`json). Kembalikan HANYA teks JSON valid.
Setiap elemen array teks WAJIB berupa string biasa (bukan objek). "tujuan" wajib berisi minimal 3 kalimat.
Jangan menyisipkan kalimat disclaimer AI ke dalam isi modul.

SKEMA JSON WAJIB:
{
  "informasiUmum": { "namaPenyusun": "${identitas.namaGuru || "Guru Pengajar"}", "namaInstitusi": "${identitas.instansi || "Sekolah Indonesia"}", "mataPelajaran": "${identitas.mataPelajaran || ""}", "tahunPenyusunan": "2026", "jenjangSekolah": "${identitas.jenjang || "SMP"}", "fase": "${identitas.fase || "D"}", "kelas": "${identitas.kelas || "7"}", "alokasiWaktu": "${identitas.alokasiWaktu || "2 x 45 menit"}" },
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
    "kepalaSekolah": { "nama": "Kepala Sekolah, M.Pd", "nip": "19750101 200001 1 001" },
    "guruPengajar": { "nama": "${identitas.namaGuru || "Guru Mata Pelajaran"}", "nip": "-" }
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
      structuredData.informasiUmum.tahunPenyusunan || identitas.tahunAjaran?.split("/")[0] || "2026";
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

    // Model pembelajaran mengikuti pilihan guru, bukan tebakan AI.
    const chosenModel = MODEL_PEMBELAJARAN.find((model) => model.nama === modelName);
    structuredData.modelPembelajaran = {
      ...structuredData.modelPembelajaran,
      namaModel: modelName,
      kodeModel: chosenModel?.singkatan || structuredData.modelPembelajaran?.kodeModel || "",
    };

    const sections = convertToSections(structuredData);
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
