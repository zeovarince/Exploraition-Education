import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppApiUserContext } from "@/lib/auth/api-user";
import { lkpdContentSchema } from "@/lib/ai/lkpd-schema";
import { buildLkpdTitle } from "@/lib/lkpd/storage";
import { structuredLkpdToHtml } from "@/lib/lkpd/to-html";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";

const UUID_PATTERN = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const MODULE_STATUSES = ["draft", "generated", "edited", "final", "archived"] as const;
const LKPD_TYPES = ["latihan", "praktikum", "proyek", "studi_kasus", "asesmen_formatif"] as const;
const WORK_MODES = ["individu", "kelompok"] as const;

const identitySchema = z.object({
  namaPenyusun: z.string().trim().min(1),
  namaInstitusi: z.string().trim().min(1),
  mataPelajaran: z.string().trim().min(1),
  jenjang: z.string().trim().min(1),
  fase: z.string().trim().min(1),
  kelas: z.string().trim().min(1),
  materi: z.string().trim().min(1),
  subMateri: z.string().optional(),
  alokasiWaktu: z.string().trim().min(1),
  tahunPenyusunan: z.string().trim().min(1),
  semester: z.string().optional(),
});

const saveRequestSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().max(200).optional(),
  status: z.enum(MODULE_STATUSES).optional(),
  updatedAt: z.string().optional(),
  sourceModuleId: z.string().nullable().optional(),
  structuredData: z.unknown(),
});

export type LkpdCloudRequest = z.infer<typeof saveRequestSchema>;
type SupabaseServiceClient = SupabaseClient;

export class LkpdCloudError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "LkpdCloudError";
    this.status = status;
  }
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export async function requireLkpdCloudUser(): Promise<{
  supabase: SupabaseServiceClient;
  userId: string;
}> {
  let context: Awaited<ReturnType<typeof getAppApiUserContext>>;
  try {
    context = await getAppApiUserContext();
  } catch {
    throw new LkpdCloudError(503, "Layanan cloud belum dikonfigurasi di server.");
  }
  if (!context) throw new LkpdCloudError(401, "Silakan masuk untuk menyimpan LKPD ke cloud.");
  return { supabase: context.supabase, userId: context.userId };
}

function issueMessages(issues: Array<{ path: PropertyKey[]; message: string }>): string[] {
  return issues.slice(0, 12).map((issue) => {
    const path = issue.path.length ? issue.path.map(String).join(".") : "data";
    return `${path}: ${issue.message}`;
  });
}

function parseStructuredData(value: unknown): StructuredLkpdData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new LkpdCloudError(400, "structuredData wajib berupa objek LKPD.");
  }

  const candidate = value as Record<string, unknown>;
  const identity = identitySchema.safeParse(candidate.identitas);
  const jenis = z.enum(LKPD_TYPES).safeParse(candidate.jenis);
  const modePengerjaan = z.enum(WORK_MODES).safeParse(candidate.modePengerjaan);
  if (!identity.success || !jenis.success || !modePengerjaan.success) {
    const issues = [
      ...(identity.success ? [] : identity.error.issues),
      ...(jenis.success ? [] : jenis.error.issues),
      ...(modePengerjaan.success ? [] : modePengerjaan.error.issues),
    ];
    throw new LkpdCloudError(400, `Identitas LKPD tidak valid: ${issueMessages(issues).join("; ")}`);
  }

  const content = lkpdContentSchema.safeParse({
    tujuanPembelajaran: candidate.tujuanPembelajaran,
    petunjukBelajar: candidate.petunjukBelajar,
    pojokLiterasi: candidate.pojokLiterasi,
    aktivitas: candidate.aktivitas,
    refleksi: candidate.refleksi,
    rubrik: candidate.rubrik,
    lembarPengesahan: candidate.lembarPengesahan,
  });
  if (!content.success) {
    throw new LkpdCloudError(400, `Isi LKPD tidak valid: ${issueMessages(content.error.issues).join("; ")}`);
  }

  const aspek = content.data.rubrik.aspek;
  const data: StructuredLkpdData = {
    ...content.data,
    id: typeof candidate.id === "string" ? candidate.id : undefined,
    jenis: jenis.data,
    modePengerjaan: modePengerjaan.data,
    identitas: identity.data,
    aktivitas: content.data.aktivitas.map((activity, index) => ({
      ...activity,
      id: activity.id || `aktivitas-${index + 1}`,
      pertanyaan: activity.pertanyaan?.map((question, questionIndex) => ({
        ...question,
        nomor: question.nomor ?? questionIndex + 1,
        barisJawaban: question.barisJawaban ?? 2,
      })),
    })),
    rubrik: {
      ...content.data.rubrik,
      instruksi:
        content.data.rubrik.instruksi ||
        "Bagian ini diisi oleh guru untuk mengevaluasi hasil kerja peserta didik.",
      skorMaks: aspek.length * 4,
      rumusNilai: `(Perolehan / ${aspek.length * 4}) × 100`,
    },
    lembarPengesahan: {
      ...content.data.lembarPengesahan,
      guru: {
        nama: content.data.lembarPengesahan?.guru?.nama || identity.data.namaPenyusun,
        nip: content.data.lembarPengesahan?.guru?.nip || "-",
        jabatan: content.data.lembarPengesahan?.guru?.jabatan,
      },
    },
    sumberModulId:
      typeof candidate.sumberModulId === "string" ? candidate.sumberModulId : undefined,
    refleksi: {
      ...content.data.refleksi,
      instruksi:
        content.data.refleksi.instruksi ||
        "Berikan tanda centang pada pernyataan yang sesuai dengan pemahamanmu.",
    },
    createdAt: typeof candidate.createdAt === "string" ? candidate.createdAt : undefined,
  };

  return data;
}

function isoTimestamp(value: unknown): string {
  if (typeof value === "string" && Number.isFinite(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return new Date().toISOString();
}

function sameText(left: string | null | undefined, right: string | undefined): boolean {
  return (left || "").trim().toLocaleLowerCase("id-ID") === (right || "").trim().toLocaleLowerCase("id-ID");
}

export interface PreparedLkpdCloudRecord {
  id: string;
  updatedAt: string;
  status: (typeof MODULE_STATUSES)[number];
  data: StructuredLkpdData;
  row: Record<string, unknown>;
  warnings: string[];
}

export async function prepareLkpdCloudRecord(
  supabase: SupabaseServiceClient,
  userId: string,
  body: unknown,
  forcedId?: string,
): Promise<PreparedLkpdCloudRecord> {
  const parsed = saveRequestSchema.safeParse(body);
  if (!parsed.success) {
    throw new LkpdCloudError(400, `Permintaan tidak valid: ${issueMessages(parsed.error.issues).join("; ")}`);
  }

  const request = parsed.data;
  const data = parseStructuredData(request.structuredData);
  const warnings: string[] = [];
  const requestedId = forcedId || request.id || data.id;
  const id = isUuid(requestedId) ? requestedId : crypto.randomUUID();
  if (requestedId && !isUuid(requestedId)) {
    warnings.push("ID lokal diperbarui agar kompatibel dengan UUID database.");
  }
  data.id = id;

  const requestedSourceId =
    request.sourceModuleId !== undefined ? request.sourceModuleId : data.sumberModulId;
  let sourceModuleId: string | null = null;
  if (requestedSourceId) {
    if (isUuid(requestedSourceId)) {
      let source = await supabase
        .from("modules")
        .select("id, mata_pelajaran, kelas")
        .eq("id", requestedSourceId)
        .eq("user_id", userId)
        .eq("jenis_perangkat", "modul_ajar")
        .is("deleted_at", null)
        .maybeSingle();
      if (!source.error && !source.data) {
        // Modul lama menyimpan UUID lokal pada structured_data.id, bukan modules.id.
        source = await supabase
          .from("modules")
          .select("id, mata_pelajaran, kelas")
          .eq("structured_data->>id", requestedSourceId)
          .eq("user_id", userId)
          .eq("jenis_perangkat", "modul_ajar")
          .is("deleted_at", null)
          .maybeSingle();
      }
      if (source.error) {
        console.error("[LKPD cloud] Gagal memvalidasi modul sumber:", source.error.message);
        throw new LkpdCloudError(503, "Modul sumber belum dapat diverifikasi di cloud.");
      }
      if (source.data) {
        sourceModuleId = source.data.id;
        if (!sameText(source.data.mata_pelajaran, data.identitas.mataPelajaran)) {
          warnings.push("Mata pelajaran LKPD berbeda dari modul sumber.");
        }
        if (!sameText(source.data.kelas, data.identitas.kelas)) {
          warnings.push("Kelas LKPD berbeda dari modul sumber.");
        }
      } else {
        warnings.push("Modul sumber tidak ditemukan di cloud; LKPD tetap disimpan.");
      }
    } else {
      warnings.push("Modul sumber lokal belum memiliki UUID cloud; LKPD tetap disimpan.");
    }
  }

  const updatedAt = isoTimestamp(request.updatedAt);
  const title = request.title || buildLkpdTitle(data);
  return {
    id,
    updatedAt,
    status: request.status || "generated",
    data,
    warnings,
    row: {
      id,
      user_id: userId,
      jenis_perangkat: "lkpd",
      lkpd_jenis: data.jenis,
      mode_pengerjaan: data.modePengerjaan,
      source_module_id: sourceModuleId,
      lkpd_client_updated_at: updatedAt,
      mata_pelajaran: data.identitas.mataPelajaran,
      jenjang: data.identitas.jenjang,
      fase: data.identitas.fase,
      kelas: data.identitas.kelas,
      judul_bab: data.identitas.materi || title,
      topik: data.tujuanPembelajaran[0] || null,
      tahun_ajaran: data.identitas.tahunPenyusunan,
      alokasi_waktu: data.identitas.alokasiWaktu,
      status: request.status || "generated",
      structured_data: data,
      html_content: structuredLkpdToHtml(data),
    },
  };
}

export async function findLkpdCloudRecord(
  supabase: SupabaseServiceClient,
  userId: string,
  id: string,
) {
  const { data, error } = await supabase
    .from("modules")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .eq("jenis_perangkat", "lkpd")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) {
    console.error("[LKPD cloud] Gagal membaca LKPD:", error.message);
    throw new LkpdCloudError(503, "Data cloud belum tersedia. Pastikan migrasi LKPD sudah diterapkan.");
  }
  return data;
}

export async function writeLkpdCloudRecord(
  supabase: SupabaseServiceClient,
  userId: string,
  prepared: PreparedLkpdCloudRecord,
  requireExisting = false,
) {
  const existing = await findLkpdCloudRecord(supabase, userId, prepared.id);
  if (!existing && requireExisting) {
    throw new LkpdCloudError(404, "LKPD tidak ditemukan.");
  }

  if (existing) {
    const cloudTimestamp = Date.parse(existing.lkpd_client_updated_at || "") || 0;
    const incomingTimestamp = Date.parse(prepared.updatedAt) || 0;
    if (cloudTimestamp > incomingTimestamp) {
      return { row: existing, stale: true };
    }

    const { data, error } = await supabase
      .from("modules")
      .update(prepared.row)
      .eq("id", prepared.id)
      .eq("user_id", userId)
      .eq("jenis_perangkat", "lkpd")
      .is("deleted_at", null)
      .select("*")
      .single();
    if (error || !data) {
      console.error("[LKPD cloud] Gagal memperbarui LKPD:", error?.message);
      throw new LkpdCloudError(503, "LKPD belum dapat diperbarui di cloud.");
    }
    return { row: data, stale: false };
  }

  const { data, error } = await supabase
    .from("modules")
    .insert(prepared.row)
    .select("*")
    .single();
  if (error || !data) {
    console.error("[LKPD cloud] Gagal menyimpan LKPD:", error?.message);
    if (error?.code === "23505") {
      throw new LkpdCloudError(409, "ID LKPD ini sudah digunakan oleh data lain.");
    }
    throw new LkpdCloudError(503, "LKPD belum dapat disimpan di cloud. Pastikan migrasi sudah diterapkan.");
  }
  return { row: data, stale: false };
}

export function cloudRowToLkpdRecord(row: Record<string, unknown>): ModuleRecord<StructuredLkpdData> | null {
  if (!row.structured_data || typeof row.structured_data !== "object") return null;
  const raw = row.structured_data as StructuredLkpdData;
  if (!isUuid(row.id) || !raw.identitas || !Array.isArray(raw.aktivitas)) return null;

  const data: StructuredLkpdData = { ...raw, id: row.id as string };
  return {
    id: row.id as string,
    jenis: "lkpd",
    title: buildLkpdTitle(data),
    mapel: String(row.mata_pelajaran || data.identitas.mataPelajaran || ""),
    kelas: String(row.kelas || data.identitas.kelas || ""),
    fase: String(row.fase || data.identitas.fase || ""),
    materi: String(row.judul_bab || data.identitas.materi || ""),
    updatedAt: String(row.lkpd_client_updated_at || row.updated_at || row.created_at || new Date().toISOString()),
    sumberModulId: typeof data.sumberModulId === "string" ? data.sumberModulId : undefined,
    data,
  };
}
