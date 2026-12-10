"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  GitCompareArrows,
  Image as ImageIcon,
  Info,
  Loader2,
  Upload,
} from "lucide-react";
import {
  migrateHistoryV2,
  rebindModuleRecordId,
  saveModuleRecord,
} from "@/lib/storage/history";
import type { ModulSection, StructuredModulAjarData } from "@/types/modul";
import FieldInfoTip from "@/components/ui/FieldInfoTip";
import WorkspaceTour from "@/components/tour/WorkspaceTour";

/* =========================================
 * 1. CONSTANTS & TYPES
 * ========================================= */
const MODELS = [
  {
    id: "pbl",
    abbr: "PBL",
    name: "Problem-Based Learning",
    desc: "Pembelajaran dimulai dari masalah autentik. Peserta didik menganalisis, meneliti, dan merumuskan solusi secara kritis.",
    outcome: "Berhenti di solusi atau ide, tidak menghasilkan produk fisik.",
    bestFor: "Materi yang kaya isu kontekstual: lingkungan, sosial, studi kasus.",
    syntax: [
      "Orientasi masalah",
      "Organisasi belajar",
      "Investigasi",
      "Mengembangkan solusi",
      "Analisis & evaluasi",
    ],
  },
  {
    id: "pjbl",
    abbr: "PjBL",
    name: "Project-Based Learning",
    desc: "Peserta didik merancang, membuat, dan mempresentasikan produk nyata sebagai bukti pembelajaran.",
    outcome: "Menghasilkan produk nyata: artefak, presentasi, atau prototipe.",
    bestFor:
      "Materi yang bisa diwujudkan menjadi karya: prakarya, poster, purwarupa.",
    syntax: [
      "Pertanyaan mendasar",
      "Desain proyek",
      "Menyusun jadwal",
      "Monitoring",
      "Menguji hasil",
      "Evaluasi & refleksi",
    ],
  },
  {
    id: "discovery",
    abbr: "DL",
    name: "Discovery Learning",
    desc: "Guru membimbing peserta didik menemukan konsep sendiri melalui eksplorasi terarah dan pertanyaan pemantik.",
    outcome: "Pemahaman konsep lewat penemuan terbimbing.",
    bestFor: "Konsep abstrak yang lebih bermakna bila ditemukan sendiri.",
    syntax: [
      "Stimulation",
      "Problem statement",
      "Data collection",
      "Data processing",
      "Verification",
      "Generalization",
    ],
  },
  {
    id: "inquiry",
    abbr: "IL",
    name: "Inquiry Learning",
    desc: "Peserta didik merumuskan pertanyaan sendiri, merancang investigasi, mengumpulkan data, lalu menyimpulkan.",
    outcome: "Jawaban atas pertanyaan penelitian melalui investigasi.",
    bestFor: "Materi sains dan sosial yang mendorong rasa ingin tahu.",
    syntax: [
      "Merumuskan pertanyaan",
      "Merancang investigasi",
      "Mengumpulkan data",
      "Menganalisis",
      "Menyimpulkan",
    ],
  },
  {
    id: "cooperative",
    abbr: "CL",
    name: "Cooperative Learning",
    desc: "Pembelajaran dalam kelompok kecil dengan peran dan tanggung jawab individual yang jelas.",
    outcome: "Hasil kerja kelompok dengan akuntabilitas tiap individu.",
    bestFor: "Materi yang menuntut kolaborasi dan saling ketergantungan positif.",
    syntax: [
      "Penyajian materi",
      "Pembentukan tim",
      "Kerja tim",
      "Kuis individual",
      "Rekognisi tim",
    ],
  },
  {
    id: "circ",
    abbr: "CIRC",
    name: "Cooperative Integrated Reading & Composition",
    desc: "Model kooperatif yang mengintegrasikan membaca dan menulis, umum untuk mata pelajaran bahasa.",
    outcome: "Produk literasi: ringkasan, karangan, atau analisis teks.",
    bestFor: "Bahasa Indonesia, Bahasa Inggris, dan materi berbasis teks.",
    syntax: [
      "Membaca teks",
      "Diskusi tim",
      "Menulis bersama",
      "Presentasi",
      "Refleksi literasi",
    ],
  },
];

type IdentityData = {
  namaGuru: string;
  nipGuru: string;
  sekolah: string;
  schoolLogo: string;
  mapel: string;
  jenjang: string;
  kelas: string;
  fase: string;
  semester: "Ganjil" | "Genap";
  bab: string;
  tahunAjaran: string;
  alokasiWaktu: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  kotaPengesahan: string;
  catatanKonteks: string;
};

const INITIAL_IDENTITY: IdentityData = {
  namaGuru: "",
  nipGuru: "",
  sekolah: "",
  schoolLogo: "",
  mapel: "",
  jenjang: "SD",
  kelas: "1",
  fase: "Fase A",
  semester: "Ganjil",
  bab: "",
  tahunAjaran: "2026/2027",
  alokasiWaktu: "2 x 45 menit (1 Pertemuan)",
  namaKepalaSekolah: "",
  nipKepalaSekolah: "",
  kotaPengesahan: "",
  catatanKonteks: "",
};

/* =========================================
 * 2. STEP DOTS COMPONENT
 * ========================================= */
function StepDots({ step }: { step: number }) {
  const labels = ["Model", "Identitas", "Generate"];
  return (
    <div
      data-tour="create-stepper"
      className="flex items-center justify-center gap-1.5 mb-3.5"
    >
      {labels.map((l, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <div key={l} className="flex items-center gap-1.5">
            <span
              className={`h-4.5 w-4.5 rounded-full grid place-items-center text-[10px] font-semibold transition-colors ${
                current
                  ? "bg-[#2a7d6e] text-white"
                  : done
                    ? "bg-[#e6f3f0] text-[#2a7d6e]"
                    : "bg-[#e8e1d3] text-[#8a847a]"
              }`}
            >
              {done ? <Check size={11} /> : n}
            </span>
            <span
              className={`text-[11.5px] transition-colors ${
                current ? "text-[#1a1917] font-medium" : "text-[#8a847a]"
              }`}
            >
              {l}
            </span>
            {i < labels.length - 1 && (
              <span className="w-6 h-px bg-[#e2dbd0] mx-0.5" />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* =========================================
 * 3. STEP 1: MODEL SELECT
 * ========================================= */
function ModelSelect({
  selectedModel,
  setSelectedModel,
  onNext,
}: {
  selectedModel: string | null;
  setSelectedModel: (val: string) => void;
  onNext: () => void;
}) {
  return (
    <div className="max-w-[1100px] mx-auto w-full px-4 py-4">
      <StepDots step={1} />

      <div className="text-center mb-4">
        <h1 className="font-display text-[20px] sm:text-[22px] font-semibold text-[#1a1917] mb-1 tracking-tight">
          Pilih Model Pembelajaran
        </h1>
        <p className="text-[#5c5852] text-[12px] mb-3 max-w-xl mx-auto leading-relaxed">
          Model menentukan alur sintaks kegiatan inti yang disusun Modulin. Pilih
          yang paling sesuai dengan materi bab Anda.
        </p>

        {/* PBL vs PjBL callout */}
        <div className="rounded-md bg-[#e6f3f0] border border-[#c8e0da] border-l-[3px] border-l-[#2a7d6e] px-3 py-2 flex gap-2 text-[11.5px] text-[#1a1917] max-w-2xl mx-auto text-left leading-relaxed">
          <GitCompareArrows
            size={14}
            className="text-[#2a7d6e] shrink-0 mt-0.5"
          />
          <p>
            <strong className="font-semibold">PBL vs PjBL:</strong> keduanya
            berbasis masalah, tetapi{" "}
            <strong className="font-semibold">PBL berhenti di solusi/ide</strong>,
            sedangkan{" "}
            <strong className="font-semibold">
              PjBL berlanjut hingga menghasilkan produk nyata
            </strong>{" "}
            (artefak, presentasi, prototipe).
          </p>
        </div>
      </div>

      {/* Model cards grid — 3 kolom rapat di desktop agar 6 model muat tanpa terasa zoom */}
      <div
        data-tour="create-stage"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
        role="radiogroup"
        aria-label="Model Pembelajaran"
      >
        {MODELS.map((m) => {
          const isSelected = selectedModel === m.id;
          return (
            <div
              key={m.id}
              onClick={() => setSelectedModel(m.id)}
              role="radio"
              aria-checked={isSelected}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedModel(m.id);
                }
              }}
              className={`rounded-md p-3.5 cursor-pointer transition-colors duration-100 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 ${
                isSelected
                  ? "bg-[#e6f3f0] border-[#2a7d6e] ring-1 ring-[#2a7d6e]"
                  : "bg-white border-[#e2dbd0] hover:border-[#b8c9c5] hover:bg-[#faf8f4]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-display text-[20px] font-semibold text-[#1a1917] leading-none tracking-tight">
                    {m.abbr}
                  </span>
                  <div className="text-[11.5px] font-semibold text-[#2a7d6e] mt-0.5">
                    {m.name}
                  </div>
                </div>
                <span
                  className={`mt-0.5 h-4 w-4 rounded-full border-2 grid place-items-center shrink-0 transition-colors ${
                    isSelected
                      ? "bg-[#2a7d6e] border-[#2a7d6e]"
                      : "border-[#c7c0b4] bg-transparent"
                  }`}
                >
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white block" />
                  )}
                </span>
              </div>

              <p className="text-[11.5px] text-[#2a2926] leading-relaxed mt-1.5 mb-2.5">
                {m.desc}
              </p>

              <div className="space-y-1 mb-2.5 text-[11px]">
                <div className="flex gap-2">
                  <span className="font-semibold text-[#1a1917] shrink-0 w-[60px]">
                    Hasil
                  </span>
                  <span className="text-[#444340] leading-snug">
                    {m.outcome}
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="font-semibold text-[#1a1917] shrink-0 w-[60px]">
                    Cocok
                  </span>
                  <span className="text-[#444340] leading-snug">
                    {m.bestFor}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {m.syntax.map((s, i) => (
                  <span
                    key={i}
                    className="text-[10px] text-[#5c5852] bg-[#faf8f4] border border-[#e2dbd0] rounded-xs px-1.5 py-0.5"
                  >
                    {i + 1}. {s}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Navigation */}
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onNext}
          disabled={!selectedModel}
          className="bg-[#2a7d6e] text-white font-medium text-[12px] px-4 h-8 rounded-sm hover:bg-[#1f6358] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#2a7d6e] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>Lanjut Isi Identitas</span>
          <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}

/* =========================================
 * 4. STEP 2: IDENTITY FORM
 * ========================================= */
function IdentityForm({
  identityData,
  setIdentityData,
  selectedModel,
  onBack,
  onGenerate,
}: {
  identityData: IdentityData;
  setIdentityData: (data: IdentityData) => void;
  selectedModel: string | null;
  onBack: () => void;
  onGenerate: (data: IdentityData) => void;
}) {
  const [showOptionalDetails, setShowOptionalDetails] = useState<boolean>(
    Boolean(
      identityData.namaKepalaSekolah ||
        identityData.nipKepalaSekolah ||
        identityData.kotaPengesahan ||
        identityData.catatanKonteks
    )
  );
  const modelName = MODELS.find((m) => m.id === selectedModel)?.name || "Model";
  const isPaud = identityData.jenjang === "PAUD/TK";

  const getFase = (kls: string): string => {
    if (!kls) return "Fase Fondasi";
    const k = parseInt(kls, 10);
    if (k === 1 || k === 2) return "Fase A";
    if (k === 3 || k === 4) return "Fase B";
    if (k === 5 || k === 6) return "Fase C";
    if (k >= 7 && k <= 9) return "Fase D";
    if (k === 10) return "Fase E";
    if (k === 11 || k === 12) return "Fase F";
    return "Fase A";
  };

  const handleChange = <K extends keyof IdentityData>(
    field: K,
    value: IdentityData[K]
  ) => {
    const newData: IdentityData = { ...identityData, [field]: value };
    if (field === "jenjang") {
      if (value === "PAUD/TK") {
        newData.kelas = "";
        newData.fase = "Fase Fondasi";
      } else {
        if (value === "SD") newData.kelas = "1";
        if (value === "SMP") newData.kelas = "7";
        if (value === "SMA/SMK") newData.kelas = "10";
        newData.fase = getFase(newData.kelas);
      }
    } else if (field === "kelas") {
      newData.fase = getFase(String(value));
    }
    setIdentityData(newData);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate(identityData);
  };

  const inputClass =
    "w-full bg-white border border-[#e2dbd0] rounded-sm px-2.5 h-8 text-[12.5px] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 text-[#1a1917] placeholder:text-[#9c968b] transition-shadow";
  const selectClass =
    "w-full bg-white border border-[#e2dbd0] rounded-sm px-2 h-8 text-[12.5px] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 text-[#1a1917] cursor-pointer";
  const labelClass =
    "flex items-center gap-1.5 text-[11.5px] font-medium text-[#1a1917] mb-1";

  const optionalFilledCount = [
    identityData.namaKepalaSekolah,
    identityData.nipKepalaSekolah,
    identityData.kotaPengesahan,
    identityData.catatanKonteks,
  ].filter((v) => v.trim().length > 0).length;

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-4">
      {/* Back button */}
      <button
        type="button"
        onClick={onBack}
        className="mb-3 flex items-center gap-1.5 text-[#6b6862] hover:text-[#1a1917] transition-colors text-[12px] font-medium cursor-pointer"
      >
        <ArrowLeft size={13} />
        <span>Kembali ke Model</span>
      </button>

      <StepDots step={2} />

      <div className="text-center mb-4">
        <h1 className="font-display text-[20px] sm:text-[22px] font-semibold text-[#1a1917] mb-0.5 tracking-tight">
          Identitas Perangkat Ajar
        </h1>
        <p className="text-[#5c5852] text-[12px] leading-relaxed max-w-xl mx-auto">
          Fase terisi otomatis dari jenjang dan kelas.{" "}
          <span className="text-[#2a7d6e] font-semibold">
            Model: {modelName}
          </span>
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex justify-center w-full">
        <div
          data-tour="create-stage"
          className="w-full max-w-[660px] bg-white rounded-md p-4 sm:p-5 border border-[#e2dbd0] space-y-3"
        >
          {/* Baris 1: Nama Guru + NIP/NUPTK Opsional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="namaGuru" className={labelClass}>
                <span>
                  Nama Guru <span className="text-[#c4503d]">*</span>
                </span>
              </label>
              <input
                id="namaGuru"
                type="text"
                required
                value={identityData.namaGuru}
                onChange={(e) => handleChange("namaGuru", e.target.value)}
                placeholder="Contoh: Zakaria Mujur, S.Pd."
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="nipGuru" className={labelClass}>
                <span>NIP / NUPTK Guru</span>
                <span className="text-[11px] font-normal text-[#8a847a]">
                  (opsional)
                </span>
                <FieldInfoTip
                  label="NIP atau NUPTK Guru"
                  text="Opsional. Isi NIP untuk PNS/PPPK, atau tulis awalan NUPTK / NIY bagi guru non-ASN. Otomatis tercetak di Lembar Pengesahan A4 dan Word (.docx)."
                />
              </label>
              <input
                id="nipGuru"
                type="text"
                value={identityData.nipGuru}
                onChange={(e) => handleChange("nipGuru", e.target.value)}
                placeholder="Contoh: 19900412 201903 1 004"
                className={inputClass}
              />
            </div>
          </div>

          {/* Baris 2: Nama Instansi + Mata Pelajaran */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sekolah" className={labelClass}>
                <span>
                  Nama Instansi <span className="text-[#c4503d]">*</span>
                </span>
              </label>
              <input
                id="sekolah"
                type="text"
                required
                value={identityData.sekolah}
                onChange={(e) => handleChange("sekolah", e.target.value)}
                placeholder="Contoh: SDN 1 Bangkalan"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="mapel" className={labelClass}>
                <span>
                  Mata Pelajaran <span className="text-[#c4503d]">*</span>
                </span>
              </label>
              <input
                id="mapel"
                type="text"
                required
                value={identityData.mapel}
                onChange={(e) => handleChange("mapel", e.target.value)}
                placeholder="Contoh: Matematika"
                className={inputClass}
              />
            </div>
          </div>

          {/* Logo Sekolah (Opsional, Maks 5 MB) */}
          <div className="bg-[#faf8f4] border border-[#e2dbd0] rounded-md p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[12.5px] font-medium text-[#1a1917] flex items-center gap-1.5">
                <ImageIcon size={14} className="text-[#2a7d6e]" />
                <span>Logo Sekolah</span>
                <span className="text-[11px] font-normal text-[#8a847a]">
                  (opsional)
                </span>
                <FieldInfoTip
                  label="Logo Sekolah"
                  text="Tercetak otomatis di kop atas lembar A4 dan berkas Word (.docx). Maksimal 5 MB (PNG, JPG, atau WEBP)."
                />
              </span>
              <span className="text-[11px] text-[#8a847a]">Maks 5 MB</span>
            </div>

            {identityData.schoolLogo ? (
              <div className="flex items-center justify-between gap-3 p-2.5 bg-white rounded-sm border border-[#e2dbd0]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 bg-[#faf8f4] rounded-xs border border-[#e2dbd0] flex items-center justify-center p-1 overflow-hidden shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={identityData.schoolLogo}
                      alt="Logo Sekolah"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[#1a1917] truncate">
                      Logo sekolah terpasang
                    </p>
                    <p className="text-[11px] text-[#7c776e] truncate">
                      Otomatis muncul di kop dokumen &amp; Word
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleChange("schoolLogo", "");
                    try {
                      sessionStorage.removeItem("modulin_school_logo");
                    } catch {
                      // Abaikan
                    }
                  }}
                  className="px-2.5 py-1 text-[11.5px] text-[#b44332] hover:bg-[#fff5f3] rounded-sm transition-colors font-medium cursor-pointer shrink-0"
                >
                  Hapus
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  id="schoolLogoInput"
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 5 * 1024 * 1024) {
                      alert("Ukuran file logo terlalu besar. Maksimal 5 MB.");
                      e.target.value = "";
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const base64 = event.target?.result as string;
                      if (base64) {
                        handleChange("schoolLogo", base64);
                        try {
                          sessionStorage.setItem("modulin_school_logo", base64);
                        } catch {
                          // Abaikan
                        }
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="schoolLogoInput"
                  className="w-full flex items-center justify-center gap-2 h-9 px-3 border border-dashed border-[#2a7d6e]/50 hover:border-[#2a7d6e] bg-white hover:bg-[#eef5f3] rounded-sm cursor-pointer transition-colors text-center"
                >
                  <Upload size={14} className="text-[#2a7d6e]" />
                  <span className="text-[12.5px] text-[#2a7d6e] font-medium">
                    Unggah Logo Sekolah (PNG / JPG / WEBP)
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Baris 3: Jenjang + Kelas + Fase */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="jenjang" className={labelClass}>
                <span>Jenjang</span>
              </label>
              <select
                id="jenjang"
                value={identityData.jenjang}
                onChange={(e) => handleChange("jenjang", e.target.value)}
                className={selectClass}
              >
                <option value="PAUD/TK">PAUD / TK</option>
                <option value="SD">SD / MI</option>
                <option value="SMP">SMP / MTs</option>
                <option value="SMA/SMK">SMA / SMK / MA</option>
              </select>
            </div>
            <div>
              <label htmlFor="kelas" className={labelClass}>
                <span>Kelas</span>
              </label>
              <select
                id="kelas"
                disabled={isPaud}
                value={identityData.kelas}
                onChange={(e) => handleChange("kelas", e.target.value)}
                className={`${selectClass} disabled:opacity-50 disabled:bg-[#f0ebe0] disabled:cursor-not-allowed`}
              >
                {isPaud && <option value="">-</option>}
                {identityData.jenjang === "SD" &&
                  [1, 2, 3, 4, 5, 6].map((k) => (
                    <option key={k} value={String(k)}>
                      Kelas {k}
                    </option>
                  ))}
                {identityData.jenjang === "SMP" &&
                  [7, 8, 9].map((k) => (
                    <option key={k} value={String(k)}>
                      Kelas {k}
                    </option>
                  ))}
                {identityData.jenjang === "SMA/SMK" &&
                  [10, 11, 12].map((k) => (
                    <option key={k} value={String(k)}>
                      Kelas {k}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <span className={labelClass}>
                <span>Fase</span>
                <FieldInfoTip
                  label="Fase Kurikulum Merdeka"
                  text="Ditentukan otomatis sesuai standar BSKAP: PAUD (Fondasi), Kelas 1-2 (A), 3-4 (B), 5-6 (C), 7-9 (D), 10 (E), dan 11-12 (F)."
                />
              </span>
              <div className="w-full bg-[#f4f1ea] border border-[#e2dbd0] rounded-sm px-2.5 h-8 text-[12.5px] font-semibold text-[#1a1917] flex items-center justify-between">
                <span>{identityData.fase}</span>
                <span className="text-[10px] font-normal text-[#7c776e] bg-white border border-[#e2dbd0] px-1.5 py-0.5 rounded-xs">
                  Otomatis
                </span>
              </div>
            </div>
          </div>

          {/* Baris 4: Semester + Tahun Ajaran + Alokasi Waktu */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="semester" className={labelClass}>
                <span>Semester</span>
                <FieldInfoTip
                  label="Semester"
                  text="Tercantum di bagian Informasi Umum dan membantu penyelarasan ketika modul diturunkan menjadi LKPD atau Asesmen."
                />
              </label>
              <select
                id="semester"
                value={identityData.semester}
                onChange={(e) =>
                  handleChange(
                    "semester",
                    e.target.value as "Ganjil" | "Genap"
                  )
                }
                className={selectClass}
              >
                <option value="Ganjil">Semester 1 (Ganjil)</option>
                <option value="Genap">Semester 2 (Genap)</option>
              </select>
            </div>

            <div>
              <label htmlFor="tahunAjaran" className={labelClass}>
                <span>Tahun Ajaran</span>
              </label>
              <select
                id="tahunAjaran"
                value={identityData.tahunAjaran}
                onChange={(e) => handleChange("tahunAjaran", e.target.value)}
                className={selectClass}
              >
                <option value="2025/2026">2025/2026</option>
                <option value="2026/2027">2026/2027</option>
                <option value="2027/2028">2027/2028</option>
              </select>
            </div>

            <div>
              <label htmlFor="alokasiWaktu" className={labelClass}>
                <span>Alokasi Waktu</span>
              </label>
              <input
                id="alokasiWaktu"
                type="text"
                value={identityData.alokasiWaktu}
                onChange={(e) => handleChange("alokasiWaktu", e.target.value)}
                placeholder="2 x 45 menit (1 Pertemuan)"
                className={inputClass}
              />
            </div>
          </div>

          {/* Baris 5: Materi Pokok / Bab */}
          <div>
            <label htmlFor="bab" className={labelClass}>
              <span>
                {isPaud ? "Topik / Tema Bermain" : "Materi Pokok / Bab"}{" "}
                <span className="text-[#c4503d]">*</span>
              </span>
            </label>
            <textarea
              id="bab"
              required
              value={identityData.bab}
              onChange={(e) => handleChange("bab", e.target.value)}
              placeholder={
                isPaud
                  ? "Contoh: Mengenal tanaman di sekitarku"
                  : "Contoh: Penjumlahan dan Pengurangan Bilangan 1 sampai 20"
              }
              className="w-full bg-white border border-[#e2dbd0] rounded-sm px-2.5 py-1.5 text-[12.5px] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 text-[#1a1917] placeholder:text-[#9c968b] min-h-[68px] resize-y transition-shadow"
            />
          </div>

          {/* Grup Lipat Opsional: Pengesahan & Konteks Kelas */}
          <div className="rounded-md border border-[#e2dbd0] bg-[#faf8f4]">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((prev) => !prev)}
              aria-expanded={showOptionalDetails}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left cursor-pointer hover:bg-[#f2ede3]/70 transition-colors rounded-md"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[12.5px] font-semibold text-[#1a1917]">
                  Detail Pengesahan &amp; Konteks Kelas
                </span>
                <span className="rounded-xs bg-white border border-[#e2dbd0] px-1.5 py-0.5 text-[10.5px] font-medium text-[#6b6862]">
                  {optionalFilledCount > 0
                    ? `${optionalFilledCount} terisi`
                    : "Opsional"}
                </span>
              </div>
              <ChevronDown
                size={15}
                className={`text-[#6b6862] shrink-0 transition-transform duration-150 ${
                  showOptionalDetails ? "rotate-180" : ""
                }`}
              />
            </button>

            {showOptionalDetails && (
              <div className="border-t border-[#e2dbd0] px-3.5 py-3.5 space-y-3.5 bg-white rounded-b-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="namaKepalaSekolah" className={labelClass}>
                      <span>Nama Kepala Sekolah</span>
                      <FieldInfoTip
                        label="Nama Kepala Sekolah"
                        text="Opsional. Dicetak pada kolom Mengetahui di Lembar Pengesahan. Jika kosong, tetap bisa diisi langsung di Editor A4."
                      />
                    </label>
                    <input
                      id="namaKepalaSekolah"
                      type="text"
                      value={identityData.namaKepalaSekolah}
                      onChange={(e) =>
                        handleChange("namaKepalaSekolah", e.target.value)
                      }
                      placeholder="Contoh: Dra. Siti Aminah, M.Pd."
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="nipKepalaSekolah" className={labelClass}>
                      <span>NIP / NUPTK Kepala Sekolah</span>
                    </label>
                    <input
                      id="nipKepalaSekolah"
                      type="text"
                      value={identityData.nipKepalaSekolah}
                      onChange={(e) =>
                        handleChange("nipKepalaSekolah", e.target.value)
                      }
                      placeholder="Contoh: 19740510 199903 2 002"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="kotaPengesahan" className={labelClass}>
                    <span>Kota / Lokasi Pengesahan</span>
                    <FieldInfoTip
                      label="Kota Pengesahan"
                      text="Opsional. Ditampilkan di atas tanda tangan Guru Mata Pelajaran, misalnya: Bangkalan, 10 Desember 2026."
                    />
                  </label>
                  <input
                    id="kotaPengesahan"
                    type="text"
                    value={identityData.kotaPengesahan}
                    onChange={(e) =>
                      handleChange("kotaPengesahan", e.target.value)
                    }
                    placeholder="Contoh: Bangkalan (tanggal ditambahkan otomatis)"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="catatanKonteks" className={labelClass}>
                    <span>Catatan Konteks Kelas / Fokus Materi</span>
                    <FieldInfoTip
                      label="Catatan Konteks Kelas"
                      text="Opsional. Jelaskan kondisi nyata kelas (mis. tanpa proyektor, ada siswa berkebutuhan khusus, atau sub-topik tertentu) agar langkah belajar & sarana prasarana lebih relevan."
                    />
                  </label>
                  <textarea
                    id="catatanKonteks"
                    value={identityData.catatanKonteks}
                    onChange={(e) =>
                      handleChange("catatanKonteks", e.target.value)
                    }
                    placeholder="Contoh: Kelas tidak memiliki proyektor, gunakan alat peraga sederhana dari benda sekitar."
                    className="w-full bg-white border border-[#e2dbd0] rounded-sm px-3 py-2 text-[13px] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 text-[#1a1917] placeholder:text-[#9c968b] min-h-[70px] resize-y"
                  />
                </div>
              </div>
            )}
          </div>

          {/* PAUD notice */}
          {isPaud && (
            <div className="rounded-md bg-[#fef8e8] border border-[#f0dfb2] border-l-[3px] border-l-[#d4940a] p-3 flex gap-2.5 text-[12.5px] text-[#444340]">
              <Info size={15} className="text-[#d4940a] shrink-0 mt-0.5" />
              <p>
                Jenjang PAUD/TK terdeteksi. Modul akan menggunakan terminologi{" "}
                <strong className="font-semibold text-[#1a1917]">
                  Capaian Perkembangan
                </strong>{" "}
                dan pendekatan bermain-belajar sesuai Fase Fondasi.
              </p>
            </div>
          )}

          {/* Submit */}
          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              className="bg-[#2a7d6e] text-white font-medium text-[12px] px-4 h-8 rounded-sm hover:bg-[#1f6358] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#2a7d6e] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen size={14} />
              <span>Susun Modul Ajar</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* =========================================
 * 5. STEP 3: GENERATE
 * ========================================= */
function Generate({
  selectedModel,
  identityData,
  onBack,
  onDone,
}: {
  selectedModel: string | null;
  identityData: IdentityData;
  onBack: () => void;
  onDone: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [loadingStep, setLoadingStep] = useState<string>(
    "Menyelaraskan Capaian Pembelajaran resmi..."
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const modelAbbr =
    MODELS.find((m) => m.id === selectedModel)?.abbr ||
    selectedModel?.toUpperCase();

  const identityRef = useRef(identityData);
  const modelRef = useRef(selectedModel);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    identityRef.current = identityData;
  }, [identityData]);

  useEffect(() => {
    modelRef.current = selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const currentIdentity = identityRef.current;
    const currentModel = modelRef.current;

    const runGeneration = async () => {
      try {
        const t1 = setTimeout(() => {
          if (active) setLoadingStep("Menyusun komponen perangkat ajar...");
        }, 2500);
        const t2 = setTimeout(() => {
          if (active)
            setLoadingStep(
              "Menyusun rubrik asesmen dan langkah pembelajaran..."
            );
        }, 5500);

        const res = await fetch("/api/modules/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            identitas: {
              namaGuru: currentIdentity.namaGuru,
              nipGuru: currentIdentity.nipGuru,
              instansi: currentIdentity.sekolah,
              mataPelajaran: currentIdentity.mapel,
              jenjang: currentIdentity.jenjang,
              kelas: currentIdentity.kelas,
              fase: currentIdentity.fase.replace("Fase ", ""),
              semester: currentIdentity.semester,
              tahunAjaran: currentIdentity.tahunAjaran,
              bab: currentIdentity.bab,
              alokasiWaktu: currentIdentity.alokasiWaktu,
              namaKepalaSekolah: currentIdentity.namaKepalaSekolah,
              nipKepalaSekolah: currentIdentity.nipKepalaSekolah,
              kotaPengesahan: currentIdentity.kotaPengesahan,
              catatanKonteks: currentIdentity.catatanKonteks,
            },
            modelPembelajaran: MODELS.find((m) => m.id === currentModel),
          }),
        });

        clearTimeout(t1);
        clearTimeout(t2);
        if (!active || controller.signal.aborted) return;

        let result: {
          success?: boolean;
          error?: string;
          structuredData?: StructuredModulAjarData;
          sections?: ModulSection[];
        } = {};
        try {
          result = (await res.json()) as typeof result;
        } catch {
          result = {
            success: false,
            error: "Respons layanan tidak dapat dibaca. Silakan coba lagi.",
          };
        }

        if (!res.ok || !result.success || !result.structuredData) {
          setErrorMsg(result.error || "Gagal menyusun modul ajar.");
          return;
        }

        const generatedData = result.structuredData;
        if (!generatedData.informasiUmum.mataPelajaran) {
          generatedData.informasiUmum.mataPelajaran = currentIdentity.mapel;
        }
        if (!generatedData.informasiUmum.bab && currentIdentity.bab) {
          generatedData.informasiUmum.bab = currentIdentity.bab;
        }

        const sessionLogo =
          currentIdentity.schoolLogo ||
          (typeof window !== "undefined"
            ? sessionStorage.getItem("modulin_school_logo")
            : null);
        if (sessionLogo) {
          generatedData.schoolLogo = sessionLogo;
        }

        localStorage.removeItem("modulin_active_id");
        const moduleRecord = saveModuleRecord(generatedData);
        const structuredData = moduleRecord.data;

        localStorage.setItem(
          "modulin_active_structured",
          JSON.stringify(structuredData)
        );

        const fullHtml = (result.sections || [])
          .map((s) => `<h2>${s.judul}</h2>${s.konten}<br/>`)
          .join("\n<hr/>\n");

        localStorage.setItem("modulin_active_html", fullHtml);
        localStorage.setItem("modulin_active_title", moduleRecord.title);
        localStorage.setItem("modulin_exported", "false");
        localStorage.setItem("modulin_edited", "false");

        // Sinkronisasi ke akun bila masuk (non-blocking)
        fetch("/api/modules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: moduleRecord.id,
            identitas: {
              bab: currentIdentity.bab,
            },
            structuredData,
            htmlContent: fullHtml,
            status: "generated",
          }),
        })
          .then((r) => r.json())
          .then((saveRes: { module?: { id?: string } }) => {
            const cloudId = saveRes?.module?.id;
            if (cloudId) {
              localStorage.setItem("modulin_active_id", cloudId);
              if (cloudId !== moduleRecord.id) {
                const synced = { ...structuredData, id: cloudId };
                localStorage.setItem(
                  "modulin_active_structured",
                  JSON.stringify(synced)
                );
                rebindModuleRecordId(moduleRecord.id, cloudId, synced);
              }
            }
          })
          .catch(() => {});

        onDoneRef.current();
      } catch (err: unknown) {
        if (!active || controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Layanan pembuatan modul sedang tidak dapat diakses."
        );
      }
    };

    void runGeneration();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  const handleRetry = () => {
    setErrorMsg(null);
    setLoadingStep("Menyelaraskan Capaian Pembelajaran resmi...");
    setAttempt((n) => n + 1);
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-4 py-14 flex flex-col items-center justify-center text-center">
      <StepDots step={3} />

      {errorMsg ? (
        <div className="bg-white rounded-md p-6 border border-[#e2dbd0] w-full max-w-md">
          <div className="w-9 h-9 rounded-full bg-[#fef2f0] border border-[#c4503d]/20 flex items-center justify-center mx-auto mb-3">
            <span className="text-[#c4503d] text-sm font-bold">!</span>
          </div>
          <h2 className="font-display text-[19px] font-semibold text-[#c4503d] mb-1">
            Penyusunan Belum Berhasil
          </h2>
          <p className="text-[#444340] mb-4 text-[12.5px] leading-relaxed">
            {errorMsg}
          </p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="border border-[#e2dbd0] bg-white text-[#2a2926] px-3.5 h-8 rounded-sm hover:bg-[#f2ede3] transition-colors text-[12px] font-medium cursor-pointer"
            >
              Ubah Identitas
            </button>
            <button
              type="button"
              onClick={handleRetry}
              className="bg-[#2a7d6e] text-white px-4 h-8 rounded-sm hover:bg-[#1f6358] transition-colors text-[12px] font-medium cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-md p-6 border border-[#e2dbd0] w-full max-w-md">
          <div className="flex justify-center mb-3.5">
            <Loader2 size={20} className="animate-spin text-[#2a7d6e]" />
          </div>

          <h2 className="font-display text-[19px] font-semibold text-[#1a1917] mb-1 tracking-tight">
            Menyusun draf modul ajar
          </h2>
          <p className="text-[#2a7d6e] font-medium text-[12.5px] mb-1">
            {loadingStep}
          </p>
          <p className="text-[#6b6862] text-[11.5px]">
            {identityData.mapel || "Mata Pelajaran"} &middot;{" "}
            {identityData.fase} &middot; Semester {identityData.semester}{" "}
            &middot; Model {modelAbbr}
          </p>

          <div className="mt-4 pt-3.5 border-t border-[#ebe5db]">
            <p className="text-[11px] text-[#7c776e]">
              Jangan tutup halaman ini. Proses biasanya selesai dalam 15-30
              detik.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================
 * 6. MAIN PAGE (ORCHESTRATOR)
 * ========================================= */
function CreatePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [selectedModel, setSelectedModel] = useState<string | null>(() => {
    const qModel = searchParams.get("model");
    return qModel && MODELS.some((m) => m.id === qModel) ? qModel : null;
  });
  const [identityData, setIdentityData] = useState<IdentityData>(() => {
    if (typeof window === "undefined") return INITIAL_IDENTITY;
    try {
      const savedName = window.localStorage.getItem("modulin_user_name") || "";
      const savedLogo =
        window.sessionStorage.getItem("modulin_school_logo") || "";
      return {
        ...INITIAL_IDENTITY,
        namaGuru: savedName,
        schoolLogo: savedLogo,
      };
    } catch {
      return INITIAL_IDENTITY;
    }
  });
  const [animating, setAnimating] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    migrateHistoryV2();
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const goTo = (nextStep: 1 | 2 | 3, dir: "forward" | "backward") => {
    if (animating) return;
    setAnimating(true);
    setDirection(dir);
    setTimeout(() => {
      setStep(nextStep);
      setAnimating(false);
    }, 220);
  };

  const animClass = animating
    ? direction === "forward"
      ? "animate-slide-out-left"
      : "animate-slide-out-right"
    : direction === "forward"
      ? "animate-slide-in-right"
      : "animate-slide-in-left";

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-[#faf8f4] overflow-x-hidden relative">
      <WorkspaceTour page="create" />

      <style>{`
        @keyframes slideInFromRight {
          from { transform: translateX(32px); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes slideInFromLeft {
          from { transform: translateX(-32px); opacity: 0; }
          to   { transform: translateX(0);     opacity: 1; }
        }
        @keyframes slideOutToLeft {
          from { transform: translateX(0);     opacity: 1; }
          to   { transform: translateX(-32px); opacity: 0; }
        }
        @keyframes slideOutToRight {
          from { transform: translateX(0);    opacity: 1; }
          to   { transform: translateX(32px); opacity: 0; }
        }

        .animate-slide-in-right  { animation: slideInFromRight  220ms cubic-bezier(0.22,1,0.36,1) both; }
        .animate-slide-in-left   { animation: slideInFromLeft   220ms cubic-bezier(0.22,1,0.36,1) both; }
        .animate-slide-out-left  { animation: slideOutToLeft    180ms cubic-bezier(0.4,0,0.2,1) both; }
        .animate-slide-out-right { animation: slideOutToRight   180ms cubic-bezier(0.4,0,0.2,1) both; }

        @media (prefers-reduced-motion: reduce) {
          .animate-slide-in-right,
          .animate-slide-in-left {
            animation: fadeIn 120ms ease-out both;
          }
          .animate-slide-out-left,
          .animate-slide-out-right {
            animation: fadeOut 120ms ease-out both;
          }
        }
        @keyframes fadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
      `}</style>

      {/* Global Progress Bar */}
      <div className="fixed top-[48px] left-0 right-0 z-40 h-[2px] bg-[#e2dbd0]">
        <div
          className="h-full bg-[#2a7d6e] transition-all duration-300 ease-out"
          style={{
            width: step === 1 ? "33%" : step === 2 ? "66%" : "100%",
          }}
        />
      </div>

      {/* Step content */}
      <div className="pt-2 relative w-full">
        <div key={step} className={animClass}>
          {step === 1 && (
            <ModelSelect
              selectedModel={selectedModel}
              setSelectedModel={setSelectedModel}
              onNext={() => {
                if (selectedModel) goTo(2, "forward");
              }}
            />
          )}
          {step === 2 && (
            <IdentityForm
              identityData={identityData}
              setIdentityData={setIdentityData}
              selectedModel={selectedModel}
              onBack={() => goTo(1, "backward")}
              onGenerate={(data) => {
                setIdentityData(data);
                goTo(3, "forward");
              }}
            />
          )}
          {step === 3 && (
            <Generate
              selectedModel={selectedModel}
              identityData={identityData}
              onBack={() => goTo(2, "backward")}
              onDone={() => {
                router.push("/editor?active=1");
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={null}>
      <CreatePageContent />
    </Suspense>
  );
}
