import { MODEL_PEMBELAJARAN } from "@/constants/models";
import { stripMarkdownSyntax } from "@/lib/ai/sanitize-plain-text";
import type { StructuredModulAjarData } from "@/types/modul";

/**
 * Normalisasi keluaran AI Modul Ajar.
 *
 * LLM (terutama penyedia cadangan) kadang mengembalikan elemen daftar sebagai objek,
 * misalnya `profilPelajarPancasila: [{ dimensi, kaitan }]` atau `tujuan` berbentuk
 * `{ pengetahuan, keterampilan, sikap }`. Editor merender elemen itu langsung sebagai
 * teks, sehingga objek memicu React error #31 dan halaman editor gagal dimuat.
 * Semua daftar teks diseragamkan menjadi `string[]` di sini.
 */

const DEFAULT_MODEL_NAME = "Problem-Based Learning";

const AI_DISCLAIMER_PATTERN =
  /\s*Konten ini dihasilkan oleh AI[^.]*\.(?:\s*Guru bertanggung jawab[^.]*\.)?/gi;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function stripAiDisclaimer(text: string): string {
  return text.replace(AI_DISCLAIMER_PATTERN, "").trim();
}

/** Ubah satu nilai keluaran AI (string, angka, objek, array) menjadi satu baris teks. */
export function aiValueToText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map(aiValueToText).filter(Boolean).join("; ");
  }
  if (isPlainObject(value)) {
    const parts = Object.values(value).map(aiValueToText).filter(Boolean);
    if (parts.length === 0) return "";
    if (parts.length === 1) return parts[0];
    return `${parts[0]}: ${parts.slice(1).join(" — ")}`;
  }
  return "";
}

/**
 * Ubah nilai daftar keluaran AI menjadi `string[]` bersih.
 * Objek berkunci aspek (mis. `{ pengetahuan, sikap }`) dijadikan "Pengetahuan: ...".
 */
function toTextList(value: unknown): string[] {
  let items: string[];
  if (Array.isArray(value)) {
    items = value.map(aiValueToText);
  } else if (isPlainObject(value)) {
    items = Object.entries(value).map(([key, item]) => {
      const text = aiValueToText(item);
      return text ? `${capitalize(key)}: ${text}` : "";
    });
  } else if (typeof value === "string") {
    items = [value.trim()];
  } else {
    items = [];
  }
  return items
    .map((item) => stripMarkdownSyntax(stripAiDisclaimer(item), { stripLeadingListMarker: true }))
    .filter((item) => item.length > 0);
}

function toText(value: unknown): string {
  return stripMarkdownSyntax(stripAiDisclaimer(aiValueToText(value)));
}

function section(value: unknown): Record<string, unknown> {
  return isPlainObject(value) ? value : {};
}

/** Seragamkan bentuk StructuredModulAjarData; aman dipanggil berulang (idempoten). */
export function normalizeModulAjarData<T extends StructuredModulAjarData>(input: T): T {
  const safeInput = isPlainObject(input) ? input : ({} as Record<string, unknown>);
  const data = { ...safeInput } as T & Record<string, unknown>;

  const info = section(data.informasiUmum);
  data.informasiUmum = {
    ...info,
    namaPenyusun: toText(info.namaPenyusun),
    namaInstitusi: toText(info.namaInstitusi),
    mataPelajaran: info.mataPelajaran !== undefined ? toText(info.mataPelajaran) : undefined,
    tahunPenyusunan: toText(info.tahunPenyusunan),
    ...(info.semester !== undefined ? { semester: toText(info.semester) } : {}),
    jenjangSekolah: toText(info.jenjangSekolah),
    fase: toText(info.fase),
    kelas: toText(info.kelas),
    alokasiWaktu: toText(info.alokasiWaktu),
    ...(info.bab !== undefined ? { bab: toText(info.bab) } : {}),
    ...(info.topik !== undefined ? { topik: toText(info.topik) } : {}),
  } as StructuredModulAjarData["informasiUmum"];

  const tujuan = section(data.tujuanPembelajaran);
  data.tujuanPembelajaran = {
    ...tujuan,
    faseCP: toText(tujuan.faseCP),
    elemenCP: toTextList(tujuan.elemenCP),
    tujuan: toTextList(tujuan.tujuan),
    pertanyaanPemantik: toTextList(tujuan.pertanyaanPemantik),
    lingkunganBelajar: toText(tujuan.lingkunganBelajar),
  } as StructuredModulAjarData["tujuanPembelajaran"];

  data.profilPelajarPancasila = toTextList(data.profilPelajarPancasila);

  const materi = section(data.materiAlatBahan);
  data.materiAlatBahan = {
    ...materi,
    materiUtama: toText(materi.materiUtama),
    sumberBelajar: toTextList(materi.sumberBelajar),
    fasilitas: toTextList(materi.fasilitas),
  } as StructuredModulAjarData["materiAlatBahan"];

  const model = section(data.modelPembelajaran);
  data.modelPembelajaran = {
    ...model,
    namaModel: toText(model.namaModel),
    kodeModel: toText(model.kodeModel),
    fokus: toText(model.fokus),
    metode: toTextList(model.metode),
  } as StructuredModulAjarData["modelPembelajaran"];

  const kegiatan = section(data.kegiatanPembelajaran);
  data.kegiatanPembelajaran = {
    ...kegiatan,
    pendahuluan: toTextList(kegiatan.pendahuluan),
    inti: Array.isArray(kegiatan.inti)
      ? kegiatan.inti.map((step) => {
          const item = section(step);
          return {
            ...item,
            tahapSintaks: toText(item.tahapSintaks),
            aktivitasGuru: toText(item.aktivitasGuru),
            aktivitasSiswa: toText(item.aktivitasSiswa),
          };
        })
      : [],
    penutup: toTextList(kegiatan.penutup),
  } as StructuredModulAjarData["kegiatanPembelajaran"];

  const asesmen = section(data.asesmen);
  data.asesmen = {
    ...asesmen,
    targetPenilaian: toText(asesmen.targetPenilaian),
    jenisAsesmen: toTextList(asesmen.jenisAsesmen),
    kriteriaKetercapaian: toText(asesmen.kriteriaKetercapaian),
    caraPenilaian: toText(asesmen.caraPenilaian),
    rubrik: Array.isArray(asesmen.rubrik)
      ? asesmen.rubrik.map((row) => {
          const item = section(row);
          const skor = Number(item.skorMaks);
          return {
            ...item,
            aspek: toText(item.aspek),
            kriteria: toText(item.kriteria),
            skorMaks: Number.isFinite(skor) ? skor : 0,
          };
        })
      : [],
  } as StructuredModulAjarData["asesmen"];

  const refleksi = section(data.refleksi);
  data.refleksi = {
    ...refleksi,
    refleksiGuru: toTextList(refleksi.refleksiGuru),
    refleksiSiswa: toTextList(refleksi.refleksiSiswa),
  } as StructuredModulAjarData["refleksi"];

  data.daftarPustaka = toTextList(data.daftarPustaka);

  const pengayaan = section(data.pengayaanRemedial);
  data.pengayaanRemedial = {
    ...pengayaan,
    pengayaan: toText(pengayaan.pengayaan),
    remedial: toText(pengayaan.remedial),
  } as StructuredModulAjarData["pengayaanRemedial"];

  if (data.lembarPengesahan !== undefined) {
    const pengesahan = section(data.lembarPengesahan);
    const kepsek = section(pengesahan.kepalaSekolah);
    const guru = section(pengesahan.guruPengajar);
    data.lembarPengesahan = {
      ...pengesahan,
      ...(pengesahan.kotaTanggal !== undefined
        ? { kotaTanggal: toText(pengesahan.kotaTanggal) }
        : {}),
      kepalaSekolah: {
        ...kepsek,
        nama: toText(kepsek.nama),
        nip: toText(kepsek.nip),
        ...(kepsek.jabatan !== undefined ? { jabatan: toText(kepsek.jabatan) } : {}),
      },
      guruPengajar: {
        ...guru,
        nama: toText(guru.nama),
        nip: toText(guru.nip),
        ...(guru.jabatan !== undefined ? { jabatan: toText(guru.jabatan) } : {}),
      },
    } as StructuredModulAjarData["lembarPengesahan"];
  }

  return data as T;
}

/** Isu isi yang membuat Modul Ajar tidak layak dipakai (dipakai sebagai pemicu repair/failover). */
export function findModulContentIssues(data: StructuredModulAjarData): string[] {
  const issues: string[] = [];
  if (!data.tujuanPembelajaran?.tujuan?.length) {
    issues.push("tujuanPembelajaran.tujuan wajib berisi minimal 1 kalimat tujuan pembelajaran (array string).");
  }
  if (!data.profilPelajarPancasila?.length) {
    issues.push("profilPelajarPancasila wajib berisi minimal 1 dimensi (array string).");
  }
  if (!data.kegiatanPembelajaran?.inti?.length) {
    issues.push("kegiatanPembelajaran.inti wajib berisi langkah sintaks model pembelajaran.");
  }
  return issues;
}

/**
 * Nama model pembelajaran dari payload klien. Halaman /create mengirim objek berkunci
 * `name` (bukan `nama`), sehingga tanpa ini semua pilihan model jatuh ke PBL.
 */
export function resolveModelPembelajaranName(input: unknown): string {
  const model = section(input);
  const direct = aiValueToText(model.nama) || aiValueToText(model.name);
  if (direct) return direct;
  const id = aiValueToText(model.id).toLowerCase();
  const known = MODEL_PEMBELAJARAN.find((item) => item.id === id);
  return known?.nama || DEFAULT_MODEL_NAME;
}
