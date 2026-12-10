"use client";

import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileSearch,
  FlaskConical,
  FolderKanban,
  PenLine,
  Users,
  UserRound,
} from "lucide-react";
import type {
  LkpdJenis,
  LkpdModePengerjaan,
  LkpdSumberMode,
  ModuleRecord,
} from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";
import { LKPD_JENIS } from "@/constants/template-lkpd";
import ModulePicker from "@/components/lkpd/ModulePicker";
import WizardStepper from "@/components/lkpd/WizardStepper";

interface StepSumberProps {
  mode: LkpdSumberMode | null;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  records: ModuleRecord<StructuredModulAjarData>[];
  selectedSourceId: string | null;
  selectedSourceTitle?: string;
  onModeChange: (mode: LkpdSumberMode) => void;
  onJenisChange: (jenis: LkpdJenis) => void;
  onModePengerjaanChange: (mode: LkpdModePengerjaan) => void;
  onSourceSelect: (record: ModuleRecord<StructuredModulAjarData>) => void;
  onNext: () => void;
}

const SUMBER_CARDS: Array<{
  id: LkpdSumberMode;
  label: string;
  deskripsi: string;
  Icon: typeof PenLine;
}> = [
  {
    id: "manual",
    label: "Mulai dari Nol",
    deskripsi:
      "Susun LKPD baru dari identitas dan materi yang kamu isi sendiri.",
    Icon: PenLine,
  },
  {
    id: "dari_modul",
    label: "Dari Modul Ajar",
    deskripsi:
      "Turunkan LKPD dari modul yang sudah ada agar tujuan pembelajaran selaras.",
    Icon: BookOpen,
  },
];

const JENIS_ICONS: Record<LkpdJenis, typeof PenLine> = {
  latihan: PenLine,
  praktikum: FlaskConical,
  proyek: FolderKanban,
  studi_kasus: FileSearch,
  asesmen_formatif: ClipboardCheck,
};

export default function StepSumber({
  mode,
  jenis,
  modePengerjaan,
  records,
  selectedSourceId,
  selectedSourceTitle,
  onModeChange,
  onJenisChange,
  onModePengerjaanChange,
  onSourceSelect,
  onNext,
}: StepSumberProps) {
  const needsSource = mode === "dari_modul" && !selectedSourceId;
  const canContinue = Boolean(mode) && Boolean(jenis) && !needsSource;

  return (
    <div className="max-w-[1100px] mx-auto w-full px-4 py-4">
      <WizardStepper step={1} />

      <div className="text-center mb-4">
        <h1 className="font-display text-[20px] sm:text-[22px] font-semibold text-[#1a1917] mb-1 tracking-tight">
          Sumber &amp; Format LKPD
        </h1>
        <p className="text-[#5c5852] text-[12px] max-w-xl mx-auto leading-relaxed">
          Pilih sumber materi, jenis lembar kerja, dan mode pengerjaan sebelum mengisi identitas.
        </p>
      </div>

      {/* Langkah 1: sumber */}
      <section aria-labelledby="sumber-heading" className="mb-6">
        <h2
          id="sumber-heading"
          className="font-sans text-[13px] font-semibold text-[#1a1917] mb-2.5"
        >
          Sumber LKPD
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SUMBER_CARDS.map(({ id, label, deskripsi, Icon }) => {
            const selected = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onModeChange(id)}
                aria-pressed={selected}
                className={`text-left rounded-md p-4 border transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 ${
                  selected
                    ? "bg-[#e6f3f0] border-[#2a7d6e] ring-1 ring-[#2a7d6e]"
                    : "bg-white border-[#e2dbd0] hover:border-[#b8c9c5] hover:bg-[#faf8f4]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <Icon
                    size={18}
                    className={selected ? "text-[#2a7d6e]" : "text-[#5c5852]"}
                  />
                  <span
                    className={`mt-0.5 h-4 w-4 rounded-full border-2 grid place-items-center shrink-0 ${
                      selected
                        ? "bg-[#2a7d6e] border-[#2a7d6e]"
                        : "border-[#c7c0b4]"
                    }`}
                  >
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="font-sans text-[14.5px] font-semibold text-[#1a1917] mt-2.5">
                  {label}
                </p>
                <p className="text-[12.5px] text-[#5c5852] leading-relaxed mt-0.5">
                  {deskripsi}
                </p>
              </button>
            );
          })}
        </div>

        {mode === "dari_modul" && (
          <>
            <ModulePicker
              records={records}
              selectedId={selectedSourceId}
              onSelect={onSourceSelect}
            />
            {selectedSourceTitle && (
              <p className="mt-3 text-[12px] text-[#2a7d6e] font-medium">
                Modul sumber terpilih: {selectedSourceTitle}
              </p>
            )}
          </>
        )}
      </section>

      {/* Langkah 2: jenis */}
      <section aria-labelledby="jenis-heading" className="mb-6">
        <h2
          id="jenis-heading"
          className="font-sans text-[13px] font-semibold text-[#1a1917] mb-2.5"
        >
          Jenis LKPD
        </h2>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
          role="radiogroup"
          aria-label="Jenis LKPD"
        >
          {LKPD_JENIS.map((item) => {
            const selected = jenis === item.id;
            const JenisIcon = JENIS_ICONS[item.id] || PenLine;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onJenisChange(item.id)}
                className={`text-left rounded-md border p-3.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 ${
                  selected
                    ? "bg-[#e6f3f0] border-[#2a7d6e] ring-1 ring-[#2a7d6e]"
                    : "bg-white border-[#e2dbd0] hover:border-[#b8c9c5] hover:bg-[#faf8f4]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <JenisIcon
                    size={15}
                    className={selected ? "text-[#2a7d6e]" : "text-[#5c5852]"}
                  />
                  <span className="text-[13.5px] font-semibold text-[#1a1917]">
                    {item.label}
                  </span>
                </div>
                <p className="text-[12px] text-[#6b6862] leading-relaxed mt-1">
                  {item.deskripsi}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Langkah 3: mode pengerjaan */}
      <section aria-labelledby="mode-heading" className="mb-7">
        <h2
          id="mode-heading"
          className="font-sans text-[13px] font-semibold text-[#1a1917] mb-2.5"
        >
          Mode Pengerjaan
        </h2>

        <div
          className="inline-flex rounded-sm border border-[#e2dbd0] bg-[#f0ebe0] p-0.5"
          role="radiogroup"
          aria-label="Mode pengerjaan"
        >
          {(
            [
              { id: "individu", label: "Individu", Icon: UserRound },
              { id: "kelompok", label: "Kelompok", Icon: Users },
            ] as const
          ).map(({ id, label, Icon }) => {
            const selected = modePengerjaan === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onModePengerjaanChange(id)}
                className={`flex items-center gap-1.5 px-4 h-8 rounded-xs text-[12.5px] font-medium transition-colors cursor-pointer ${
                  selected
                    ? "bg-white text-[#1a1917] border border-[#e2dbd0]"
                    : "text-[#6b6862] hover:text-[#1a1917] border border-transparent"
                }`}
              >
                <Icon size={14} className={selected ? "text-[#2a7d6e]" : ""} />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onNext}
          disabled={!canContinue}
          className="bg-[#2a7d6e] text-white font-medium text-[12px] px-4 h-8 rounded-sm hover:bg-[#1f6358] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#2a7d6e] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>Lanjut Isi Identitas</span>
          <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
