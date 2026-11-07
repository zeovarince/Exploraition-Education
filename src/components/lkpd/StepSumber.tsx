"use client";

import { ArrowRight, BookOpen, PenLine, Users, UserRound } from "lucide-react";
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
    <div className="max-w-5xl mx-auto w-full px-4 py-[48px]">
      <WizardStepper step={1} />

      <div className="text-center mb-8">
        <h1 className="font-display text-[36px] sm:text-[40px] font-bold text-[#1a1917] mb-3 tracking-[-0.8px]">
          Sumber &amp; Format LKPD
        </h1>
        <p className="text-[#444340] text-[15px] font-medium max-w-2xl mx-auto leading-relaxed">
          Pilih dari mana LKPD disusun, jenis lembar kerja, dan cara
          pengerjaannya. Semua pilihan bisa diubah sebelum generate.
        </p>
      </div>

      {/* Langkah 1: sumber */}
      <section aria-labelledby="sumber-heading" className="mb-8">
        <h2
          id="sumber-heading"
          className="text-[11px] font-inter uppercase tracking-wide text-[#6b6862] mb-3"
        >
          1. Sumber LKPD
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SUMBER_CARDS.map(({ id, label, deskripsi, Icon }) => {
            const selected = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onModeChange(id)}
                aria-pressed={selected}
                className={`text-left rounded-xl p-6 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-2 ${
                  selected
                    ? "bg-[#e6f3f0] border-[#2a7d6e] ring-1 ring-[#2a7d6e]"
                    : "bg-[#f0ebe0] border-transparent hover:border-[#b8c9c5] hover:-translate-y-0.5"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`h-10 w-10 rounded-lg grid place-items-center ${
                      selected
                        ? "bg-[#2a7d6e] text-white"
                        : "bg-[#e8e1d3] text-[#2a7d6e]"
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                  <span
                    className={`mt-1 h-5 w-5 rounded-full border-2 grid place-items-center shrink-0 ${
                      selected
                        ? "bg-[#2a7d6e] border-[#2a7d6e]"
                        : "border-[#b8c9c5]"
                    }`}
                  >
                    {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="font-display text-[20px] font-semibold text-[#1a1917] mt-4">
                  {label}
                </p>
                <p className="text-[13px] text-[#444340] leading-relaxed mt-1">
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
      <section aria-labelledby="jenis-heading" className="mb-8">
        <h2
          id="jenis-heading"
          className="text-[11px] font-inter uppercase tracking-wide text-[#6b6862] mb-3"
        >
          2. Jenis LKPD
        </h2>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="Jenis LKPD"
        >
          {LKPD_JENIS.map((item) => {
            const selected = jenis === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onJenisChange(item.id)}
                className={`text-left rounded-lg border p-4 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-2 ${
                  selected
                    ? "bg-[#e6f3f0] border-[#2a7d6e] ring-1 ring-[#2a7d6e]"
                    : "bg-[#faf8f4] border-[#e2dbd0] hover:border-[#b8c9c5] hover:bg-[#f5f0e6]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-[18px]">
                    {item.icon}
                  </span>
                  <span className="text-[14px] font-semibold text-[#1a1917]">
                    {item.label}
                  </span>
                </div>
                <p className="text-[12px] text-[#6b6862] leading-relaxed mt-2">
                  {item.deskripsi}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Langkah 3: mode pengerjaan */}
      <section aria-labelledby="mode-heading" className="mb-10">
        <h2
          id="mode-heading"
          className="text-[11px] font-inter uppercase tracking-wide text-[#6b6862] mb-3"
        >
          3. Mode Pengerjaan
        </h2>

        <div
          className="inline-flex rounded-lg border border-[#e2dbd0] bg-[#f0ebe0] p-1"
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
                className={`flex items-center gap-2 px-5 h-10 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                  selected
                    ? "bg-white text-[#1a1917] shadow-sm border border-[#e2dbd0]"
                    : "text-[#6b6862] hover:text-[#1a1917]"
                }`}
              >
                <Icon size={15} className={selected ? "text-[#2a7d6e]" : ""} />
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
          className="bg-[#2a7d6e] text-white font-medium text-[14px] px-7 h-[44px] rounded-md hover:bg-[#1f6358] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2a7d6e] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>Lanjut Isi Identitas</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
