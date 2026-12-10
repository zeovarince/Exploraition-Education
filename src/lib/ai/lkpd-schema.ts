import { z } from "zod";
import { stripMarkdownSyntax } from "@/lib/ai/sanitize-plain-text";
import type { StructuredModulAjarData } from "@/types/modul";
import type {
  LkpdAktivitasTipe,
  LkpdGenerateInput,
  LkpdJenis,
  LkpdModePengerjaan,
  StructuredLkpdData,
} from "@/types/lkpd";

/* =========================================================
 * 1. Enum & konstanta validasi
 * ========================================================= */

const JENIS_VALUES = [
  "latihan",
  "praktikum",
  "proyek",
  "studi_kasus",
  "asesmen_formatif",
] as const;

const MODE_VALUES = ["individu", "kelompok"] as const;
const LEVEL_VALUES = ["dasar", "sedang", "tinggi"] as const;

const AKTIVITAS_TIPE_VALUES = [
  "membaca_menjawab",
  "tabel_analisis",
  "menulis_kreatif",
  "praktikum",
  "studi_kasus",
  "diskusi",
  "pilihan_ganda",
  "isian_singkat",
] as const;

const TIPE_JAWABAN_VALUES = [
  "uraian",
  "centang",
  "pilihan_ganda",
  "isian_singkat",
] as const;

const PLACEHOLDER_PATTERNS = [
  /lorem\s+ipsum/i,
  /\bTODO\b/,
  /\[isi\s+di\s+sini\]/i,
  /\[placeholder\]/i,
];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/* =========================================================
 * 2. Skema input
 * ========================================================= */

const requiredText = (min: number, label: string) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .trim()
    .min(min, `${label} minimal ${min} karakter.`);

export const lkpdInputSchema = z.object({
  mode: z.enum(["manual", "dari_modul"], {
    error: 'Mode harus "manual" atau "dari_modul".',
  }),
  jenis: z.enum(JENIS_VALUES, {
    error: "Jenis LKPD tidak dikenal.",
  }),
  modePengerjaan: z.enum(MODE_VALUES, {
    error: "Mode pengerjaan harus individu atau kelompok.",
  }),
  identitas: z.object({
    namaGuru: requiredText(3, "Nama penyusun"),
    instansi: requiredText(3, "Nama institusi"),
    mataPelajaran: requiredText(2, "Mata pelajaran"),
    jenjang: requiredText(2, "Jenjang"),
    kelas: requiredText(1, "Kelas"),
    fase: requiredText(1, "Fase"),
    materi: requiredText(3, "Materi"),
    subMateri: z.string().trim().optional(),
    alokasiWaktu: z.string().trim().optional(),
    tahunAjaran: requiredText(4, "Tahun ajaran"),
  }),
  pengaturan: z
    .object({
      jumlahAktivitas: z.number().int().optional(),
      jumlahSoalPerAktivitas: z.number().int().optional(),
      levelKesulitan: z.enum(LEVEL_VALUES).optional(),
      sertakanPojokLiterasi: z.boolean().optional(),
      sertakanIstilahKunci: z.boolean().optional(),
    })
    .optional(),
  sumberModul: z
    .object({
      id: z.string().trim().optional(),
      structuredData: z.unknown(),
    })
    .optional(),
});

export type LkpdInputValidation =
  | { ok: true; value: LkpdGenerateInput }
  | { ok: false; errors: string[]; fields: string[] };

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    return `${path}: ${issue.message}`;
  });
}

function collectFields(error: z.ZodError): string[] {
  return Array.from(
    new Set(
      error.issues.map((issue) =>
        issue.path.length > 0 ? issue.path.join(".") : "(root)"
      )
    )
  );
}

/**
 * Guard runtime untuk memastikan modul sumber benar-benar berisi data
 * terstruktur yang dibutuhkan generator LKPD.
 */
export function isStructuredModulAjar(
  value: unknown
): value is StructuredModulAjarData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;

  const info = candidate.informasiUmum;
  if (!info || typeof info !== "object") return false;

  const tujuan = candidate.tujuanPembelajaran;
  if (!tujuan || typeof tujuan !== "object") return false;

  const daftarTujuan = (tujuan as Record<string, unknown>).tujuan;
  if (!Array.isArray(daftarTujuan)) return false;

  return daftarTujuan.some(
    (item: unknown) => typeof item === "string" && item.trim().length > 0
  );
}

/**
 * Validasi + normalisasi input generator LKPD.
 * Nilai pengaturan di-clamp agar tetap dalam batas aman.
 */
export function validateLkpdInput(body: unknown): LkpdInputValidation {
  const parsed = lkpdInputSchema.safeParse(body);

  if (!parsed.success) {
    return {
      ok: false,
      errors: formatIssues(parsed.error),
      fields: collectFields(parsed.error),
    };
  }

  const data = parsed.data;

  if (data.mode === "dari_modul") {
    if (!data.sumberModul) {
      return {
        ok: false,
        errors: ["sumberModul: Modul sumber wajib disertakan untuk mode dari_modul."],
        fields: ["sumberModul"],
      };
    }

    if (!isStructuredModulAjar(data.sumberModul.structuredData)) {
      return {
        ok: false,
        errors: [
          "sumberModul.structuredData: Modul sumber tidak memiliki informasi umum dan tujuan pembelajaran yang valid.",
        ],
        fields: ["sumberModul.structuredData"],
      };
    }
  }

  const pengaturan = data.pengaturan ?? {};

  const value: LkpdGenerateInput = {
    mode: data.mode,
    jenis: data.jenis,
    modePengerjaan: data.modePengerjaan,
    identitas: {
      namaGuru: data.identitas.namaGuru,
      instansi: data.identitas.instansi,
      mataPelajaran: data.identitas.mataPelajaran,
      jenjang: data.identitas.jenjang,
      kelas: data.identitas.kelas,
      fase: data.identitas.fase,
      materi: data.identitas.materi,
      subMateri: data.identitas.subMateri || undefined,
      alokasiWaktu: data.identitas.alokasiWaktu || "2 x 35 menit",
      tahunAjaran: data.identitas.tahunAjaran,
    },
    pengaturan: {
      jumlahAktivitas: clamp(pengaturan.jumlahAktivitas ?? 3, 2, 4),
      jumlahSoalPerAktivitas: clamp(
        pengaturan.jumlahSoalPerAktivitas ?? 4,
        3,
        6
      ),
      levelKesulitan: pengaturan.levelKesulitan ?? "sedang",
      sertakanPojokLiterasi: pengaturan.sertakanPojokLiterasi ?? true,
      sertakanIstilahKunci: pengaturan.sertakanIstilahKunci ?? true,
    },
    sumberModul:
      data.mode === "dari_modul" && data.sumberModul
        ? {
            id: data.sumberModul.id,
            structuredData: data.sumberModul
              .structuredData as StructuredModulAjarData,
          }
        : undefined,
  };

  return { ok: true, value };
}

/* =========================================================
 * 3. Skema output AI
 * ========================================================= */

const outputText = (min: number) => z.string().trim().min(min);

/**
 * Model LLM non-Gemini (Groq/NVIDIA/OpenRouter) sering mengirim `null`, string kosong,
 * atau array kosong `[]` untuk field opsional yang tidak relevan dengan tipe aktivitas.
 * Normalisasi ke `undefined` agar tidak memicu schema_failed/repair pass yang memboroskan kuota,
 * sementara aturan wajib per jenis aktivitas tetap ditegakkan ketat di `superRefine`.
 */
const nullishToUndefined = (val: unknown) => (val === null || val === "" ? undefined : val);
const optionalTrimmedString = () => z.preprocess(nullishToUndefined, z.string().trim().optional());
const optionalInt = () => z.preprocess(nullishToUndefined, z.number().int().optional());
const optionalNonEmptyArray = <T extends z.ZodTypeAny>(item: T, max: number, min = 1) =>
  z.preprocess(
    (val) => (val === null || (Array.isArray(val) && val.length === 0) ? undefined : val),
    z.array(item).min(min).max(max).optional()
  );

export const lkpdPertanyaanSchema = z.object({
  nomor: optionalInt(),
  teks: outputText(5),
  tipeJawaban: z.preprocess(nullishToUndefined, z.enum(TIPE_JAWABAN_VALUES).default("uraian")),
  opsi: optionalNonEmptyArray(outputText(1), 6, 2),
  barisJawaban: optionalInt(),
});

export const lkpdTabelSchema = z.object({
  kolom: z.array(outputText(1)).min(2).max(6),
  baris: z.preprocess((val) => (val === null ? [] : val), z.array(z.array(z.string())).default([])),
  barisKosongTambahan: z.preprocess(nullishToUndefined, z.number().int().min(0).max(20).optional()),
});

export const lkpdAktivitasSchema = z.object({
  id: optionalTrimmedString(),
  judul: outputText(3),
  tipe: z.enum(AKTIVITAS_TIPE_VALUES),
  instruksi: outputText(10),
  stimulus: z.preprocess(
    nullishToUndefined,
    z
      .object({
        judul: optionalTrimmedString(),
        paragraf: z.array(outputText(20)).min(1).max(8),
      })
      .optional()
  ),
  pertanyaan: optionalNonEmptyArray(lkpdPertanyaanSchema, 10),
  tabel: z.preprocess(nullishToUndefined, lkpdTabelSchema.optional()),
  kataKunci: optionalNonEmptyArray(
    z.object({
      kata: outputText(1),
      jenisDiharapkan: optionalTrimmedString(),
    }),
    8
  ),
  alatBahan: optionalNonEmptyArray(outputText(1), 15),
  langkahKerja: optionalNonEmptyArray(outputText(3), 15),
});

export const lkpdRubrikAspekSchema = z.object({
  aspek: outputText(5),
  sangatBaik: outputText(5),
  baik: outputText(5),
  cukup: outputText(5),
  perluBimbingan: outputText(5),
});

function findPlaceholder(value: unknown, path: string): string | null {
  if (typeof value === "string") {
    const found = PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
    return found ? `${path}: mengandung placeholder yang tidak diperbolehkan.` : null;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const result = findPlaceholder(value[i], `${path}[${i}]`);
      if (result) return result;
    }
    return null;
  }

  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const result = findPlaceholder(child, path ? `${path}.${key}` : key);
      if (result) return result;
    }
  }

  return null;
}

export const lkpdContentSchema = z
  .object({
    jenis: z.preprocess(nullishToUndefined, z.enum(JENIS_VALUES).optional()),
    modePengerjaan: z.preprocess(nullishToUndefined, z.enum(MODE_VALUES).optional()),
    tujuanPembelajaran: z.array(outputText(10)).min(1).max(5),
    petunjukBelajar: z.array(outputText(5)).min(2).max(6),
    pojokLiterasi: z.object({
      judul: outputText(3),
      hook: optionalTrimmedString(),
      paragraf: z.array(outputText(20)).min(1).max(4),
      contoh: z
        .array(
          z.object({
            teks: outputText(5),
            keterangan: optionalTrimmedString(),
          })
        )
        .min(1)
        .max(3),
      istilahKunci: optionalNonEmptyArray(
        z.object({
          istilah: outputText(1),
          definisi: outputText(3),
        }),
        8
      ),
    }),
    aktivitas: z.array(lkpdAktivitasSchema).min(2).max(4),
    refleksi: z.object({
      instruksi: optionalTrimmedString(),
      pernyataan: z.array(outputText(10)).min(2).max(5),
      skala: z.array(outputText(2)).min(2).max(4),
    }),
    rubrik: z.object({
      instruksi: optionalTrimmedString(),
      aspek: z.array(lkpdRubrikAspekSchema).min(2).max(5),
      skorMaks: z.preprocess(nullishToUndefined, z.number().optional()),
      rumusNilai: optionalTrimmedString(),
    }),
    lembarPengesahan: z.preprocess(
      nullishToUndefined,
      z
        .object({
          kotaTanggal: optionalTrimmedString(),
          guru: z.preprocess(
            nullishToUndefined,
            z
              .object({
                nama: optionalTrimmedString(),
                nip: optionalTrimmedString(),
                jabatan: optionalTrimmedString(),
              })
              .optional()
          ),
        })
        .optional()
    ),
  })
  .superRefine((value, ctx) => {
    // Setiap aktivitas harus punya cara pengerjaan yang jelas.
    value.aktivitas.forEach((aktivitas, index) => {
      const punyaPertanyaan =
        Array.isArray(aktivitas.pertanyaan) && aktivitas.pertanyaan.length > 0;
      const punyaTabel = Boolean(aktivitas.tabel);
      const punyaLangkah =
        Array.isArray(aktivitas.langkahKerja) &&
        aktivitas.langkahKerja.length > 0;

      if (!punyaPertanyaan && !punyaTabel && !punyaLangkah) {
        ctx.addIssue({
          code: "custom",
          path: ["aktivitas", index],
          message:
            "Aktivitas harus memiliki pertanyaan, tabel, atau langkah kerja.",
        });
      }

      if (aktivitas.tipe === "praktikum") {
        if (!aktivitas.alatBahan?.length) {
          ctx.addIssue({
            code: "custom",
            path: ["aktivitas", index, "alatBahan"],
            message: "Aktivitas praktikum wajib memiliki alat dan bahan.",
          });
        }
        if (!aktivitas.langkahKerja?.length) {
          ctx.addIssue({
            code: "custom",
            path: ["aktivitas", index, "langkahKerja"],
            message: "Aktivitas praktikum wajib memiliki langkah kerja.",
          });
        }
      }

      if (aktivitas.tipe === "pilihan_ganda") {
        const tanpaOpsi = (aktivitas.pertanyaan ?? []).some(
          (pertanyaan) =>
            pertanyaan.tipeJawaban === "pilihan_ganda" &&
            (!pertanyaan.opsi || pertanyaan.opsi.length < 2)
        );
        if (tanpaOpsi) {
          ctx.addIssue({
            code: "custom",
            path: ["aktivitas", index, "pertanyaan"],
            message:
              "Setiap soal pilihan ganda wajib memiliki minimal 2 opsi jawaban.",
          });
        }
      }

      if (aktivitas.tipe === "menulis_kreatif" && !aktivitas.kataKunci?.length) {
        ctx.addIssue({
          code: "custom",
          path: ["aktivitas", index, "kataKunci"],
          message: "Aktivitas menulis kreatif wajib memiliki kata kunci.",
        });
      }
    });

    const placeholder = findPlaceholder(value, "");
    if (placeholder) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: placeholder,
      });
    }
  });

export type LkpdAiContent = z.infer<typeof lkpdContentSchema>;

export function formatLkpdIssues(error: z.ZodError): string[] {
  return formatIssues(error);
}

/* =========================================================
 * 4. Normalisasi hasil AI
 * ========================================================= */

/**
 * Membersihkan awalan contoh yang sering ditambahkan AI.
 * Renderer sudah menambahkan "📌 Contoh:", jadi awalan serupa harus dibuang
 * agar tidak muncul dobel ("📌 Contoh: 📌 Contoh Identifikasi: ...").
 */
function cleanText(value: string): string {
  return stripMarkdownSyntax(value);
}

function cleanListItem(value: string): string {
  return stripMarkdownSyntax(value, { stripLeadingListMarker: true });
}

function cleanContohTeks(value: string): string {
  return stripMarkdownSyntax(value, { stripLeadingListMarker: true })
    .replace(/^\s*📌\s*/u, "")
    .replace(/^\s*contoh[^:]{0,40}:\s*/iu, "")
    .trim();
}

/**
 * Menggabungkan konten hasil AI dengan data identitas dari form.
 * Identitas, jenis, dan mode SELALU diambil dari input guru — bukan dari AI.
 */
export function normalizeLkpd(
  content: LkpdAiContent,
  input: LkpdGenerateInput
): StructuredLkpdData {
  const aktivitas = content.aktivitas.map((item, index) => {
    const id =
      item.id?.trim().replace(/\s+/g, "-").toLowerCase() ||
      `aktivitas-${index + 1}`;

    return {
      id,
      judul: cleanText(item.judul),
      tipe: item.tipe as LkpdAktivitasTipe,
      instruksi: cleanText(item.instruksi),
      stimulus: item.stimulus
        ? {
            judul: item.stimulus.judul ? cleanText(item.stimulus.judul) || undefined : undefined,
            paragraf: item.stimulus.paragraf.map((p) => cleanText(p)),
          }
        : undefined,
      pertanyaan: item.pertanyaan?.map((pertanyaan, questionIndex) => ({
        nomor: pertanyaan.nomor ?? questionIndex + 1,
        teks: cleanListItem(pertanyaan.teks),
        tipeJawaban: pertanyaan.tipeJawaban,
        opsi: pertanyaan.opsi?.map((opsi) => cleanListItem(opsi)),
        barisJawaban: clamp(pertanyaan.barisJawaban ?? 2, 1, 5),
      })),
      tabel: item.tabel
        ? {
            kolom: item.tabel.kolom.map((kolom) => cleanText(kolom)),
            baris: item.tabel.baris.map((baris) =>
              baris.map((sel) => cleanText((sel ?? "").toString()))
            ),
            barisKosongTambahan: item.tabel.barisKosongTambahan ?? 0,
          }
        : undefined,
      kataKunci: item.kataKunci?.map((kata) => ({
        kata: cleanText(kata.kata),
        jenisDiharapkan: kata.jenisDiharapkan ? cleanText(kata.jenisDiharapkan) || undefined : undefined,
      })),
      alatBahan: item.alatBahan?.map((alat) => cleanListItem(alat)),
      langkahKerja: item.langkahKerja?.map((langkah) => cleanListItem(langkah)),
    };
  });

  const aspekRubrik = content.rubrik.aspek.map((aspek) => ({
    aspek: cleanText(aspek.aspek),
    sangatBaik: cleanText(aspek.sangatBaik),
    baik: cleanText(aspek.baik),
    cukup: cleanText(aspek.cukup),
    perluBimbingan: cleanText(aspek.perluBimbingan),
  }));

  const skorMaks = aspekRubrik.length * 4;

  return {
    jenis: input.jenis as LkpdJenis,
    modePengerjaan: input.modePengerjaan as LkpdModePengerjaan,
    identitas: {
      namaPenyusun: input.identitas.namaGuru,
      namaInstitusi: input.identitas.instansi,
      mataPelajaran: input.identitas.mataPelajaran,
      jenjang: input.identitas.jenjang,
      fase: input.identitas.fase,
      kelas: input.identitas.kelas,
      materi: input.identitas.materi,
      subMateri: input.identitas.subMateri,
      alokasiWaktu: input.identitas.alokasiWaktu || "2 x 35 menit",
      tahunPenyusunan:
        input.identitas.tahunAjaran.split("/")[0]?.trim() || "2026",
    },
    tujuanPembelajaran: content.tujuanPembelajaran.map((t) => cleanListItem(t)),
    petunjukBelajar: content.petunjukBelajar.map((p) => cleanListItem(p)),
    pojokLiterasi: {
      judul: cleanText(content.pojokLiterasi.judul),
      hook: content.pojokLiterasi.hook ? cleanText(content.pojokLiterasi.hook) || "📖 TAHUKAH KAMU?" : "📖 TAHUKAH KAMU?",
      paragraf: content.pojokLiterasi.paragraf.map((p) => cleanText(p)),
      contoh: content.pojokLiterasi.contoh.map((contoh) => ({
        teks: cleanContohTeks(contoh.teks),
        keterangan: contoh.keterangan ? cleanText(contoh.keterangan) || undefined : undefined,
      })),
      istilahKunci: input.pengaturan.sertakanIstilahKunci
        ? content.pojokLiterasi.istilahKunci?.map((istilah) => ({
            istilah: cleanText(istilah.istilah),
            definisi: cleanText(istilah.definisi),
          }))
        : undefined,
    },
    aktivitas,
    refleksi: {
      instruksi:
        (content.refleksi.instruksi ? cleanText(content.refleksi.instruksi) : "") ||
        "Berikan tanda centang (✔) pada kolom yang paling menggambarkan perasaan dan pemahamanmu setelah mengikuti pembelajaran hari ini!",
      pernyataan: content.refleksi.pernyataan.map((p) => cleanListItem(p)),
      skala: content.refleksi.skala.map((s) => cleanText(s)),
    },
    rubrik: {
      instruksi:
        (content.rubrik.instruksi ? cleanText(content.rubrik.instruksi) : "") ||
        "Bagian ini diisi oleh guru untuk mengevaluasi hasil kerja peserta didik.",
      aspek: aspekRubrik,
      skorMaks,
      rumusNilai: `(Perolehan / ${skorMaks}) × 100`,
    },
    lembarPengesahan: {
      // Tanggal tidak diambil dari AI agar tidak mengarang. Form belum punya
      // field kota, jadi sediakan titik-titik untuk diisi guru.
      kotaTanggal: "...................., ....................",
      guru: {
        nama: input.identitas.namaGuru,
        nip: (content.lembarPengesahan?.guru?.nip ? cleanText(content.lembarPengesahan.guru.nip) : "") || "-",
        jabatan:
          (content.lembarPengesahan?.guru?.jabatan ? cleanText(content.lembarPengesahan.guru.jabatan) : "") ||
          `Guru Kelas ${input.identitas.kelas} / ${input.identitas.mataPelajaran}`,
      },
    },
    sumberModulId: input.sumberModul?.id,
    createdAt: new Date().toISOString(),
  };
}
