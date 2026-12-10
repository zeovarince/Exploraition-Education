"use client";

import { useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Info,
  Minus,
  Plus,
  Sparkles,
} from "lucide-react";
import type {
  LkpdLevelKesulitan,
  LkpdModePengerjaan,
  LkpdSumberMode,
} from "@/types/lkpd";
import {
  faseDariKelas,
  isFaseKonsisten,
  kelasOptions,
  labelFase,
  rentangKelasFase,
  stripFaseLabel,
} from "@/lib/lkpd/fase";
import {
  isLkpdIdentityValid,
  validateLkpdIdentity,
  type LkpdIdentityForm,
  type LkpdPengaturanForm,
} from "@/lib/lkpd/form";
import WizardStepper from "@/components/lkpd/WizardStepper";

interface StepIdentitasProps {
  mode: LkpdSumberMode | null;
  modePengerjaan: LkpdModePengerjaan;
  identity: LkpdIdentityForm;
  pengaturan: LkpdPengaturanForm;
  sumberTujuan?: string[];
  sumberJudul?: string;
  onChange: (identity: LkpdIdentityForm) => void;
  onChangePengaturan: (pengaturan: LkpdPengaturanForm) => void;
  onBack: () => void;
  onGenerate: () => void;
}

const inputClass =
  "w-full bg-white border rounded-md px-[14px] h-[40px] text-[15px] text-[#1a1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 transition-shadow";

function fieldBorder(hasError: boolean): string {
  return hasError
    ? "border-[#c4503d] focus-visible:border-[#c4503d]"
    : "border-[#e2dbd0] focus-visible:border-[#2a7d6e]";
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-start justify-between gap-4 w-full text-left rounded-lg border border-[#e2dbd0] bg-white px-4 py-3 hover:border-[#b8c9c5] transition-colors cursor-pointer"
    >
      <span>
        <span className="block text-[13px] font-medium text-[#1a1917]">
          {label}
        </span>
        <span className="block text-[11px] text-[#6b6862] mt-0.5">
          {description}
        </span>
      </span>
      <span
        className={`mt-0.5 h-6 w-11 rounded-full p-0.5 shrink-0 transition-colors ${
          checked ? "bg-[#2a7d6e]" : "bg-[#d6cfc4]"
        }`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div>
      <span className="block text-[13px] font-medium text-[#1a1917] mb-1.5">
        {label}
      </span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Kurangi ${label}`}
          className="h-9 w-9 rounded-md border border-[#e2dbd0] bg-white grid place-items-center text-[#444340] hover:border-[#2a7d6e] hover:text-[#2a7d6e] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Minus size={15} />
        </button>
        <span className="min-w-8 text-center text-[15px] font-semibold text-[#1a1917]">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Tambah ${label}`}
          className="h-9 w-9 rounded-md border border-[#e2dbd0] bg-white grid place-items-center text-[#444340] hover:border-[#2a7d6e] hover:text-[#2a7d6e] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Plus size={15} />
        </button>
        <span className="text-[11px] text-[#908c84]">
          min {min} - maks {max}
        </span>
      </div>
    </div>
  );
}

export default function StepIdentitas({
  mode,
  modePengerjaan,
  identity,
  pengaturan,
  sumberTujuan = [],
  sumberJudul,
  onChange,
  onChangePengaturan,
  onBack,
  onGenerate,
}: StepIdentitasProps) {
  const errors = useMemo(() => validateLkpdIdentity(identity), [identity]);
  const valid = isLkpdIdentityValid(identity);
  const faseKonsisten = isFaseKonsisten(
    identity.jenjang,
    identity.kelas,
    identity.fase
  );
  const isPaud = identity.jenjang === "PAUD/TK";

  const update = (patch: Partial<LkpdIdentityForm>) => {
    onChange({ ...identity, ...patch });
  };

  const handleJenjang = (jenjang: string) => {
    const options = kelasOptions(jenjang);
    const kelas = options[0] ?? "";
    onChange({
      ...identity,
      jenjang,
      kelas,
      fase: faseDariKelas(jenjang, kelas),
    });
  };

  const handleKelas = (kelas: string) => {
    onChange({
      ...identity,
      kelas,
      fase: faseDariKelas(identity.jenjang, kelas),
    });
  };

  const handlePengaturan = (patch: Partial<LkpdPengaturanForm>) => {
    onChangePengaturan({ ...pengaturan, ...patch });
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-[48px]">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 flex items-center gap-2 text-[#6b6862] hover:text-[#1a1917] transition-colors text-[14px] font-medium cursor-pointer"
      >
        <ArrowLeft size={16} />
        Kembali ke Sumber &amp; Format
      </button>

      <WizardStepper step={2} />

      <div className="text-center mb-8">
        <h1 className="font-display text-[36px] sm:text-[40px] font-bold text-[#1a1917] mb-3 tracking-[-0.8px]">
          Identitas &amp; Konteks LKPD
        </h1>
        <p className="text-[#444340] text-[15px] font-medium max-w-2xl mx-auto leading-relaxed">
          Data ini menjadi acuan penyusunan LKPD Anda. Fase terisi otomatis dari jenjang
          dan kelas, tetapi masih bisa kamu sesuaikan.
        </p>
        {sumberJudul && (
          <p className="mt-2 text-[12px] font-medium text-[#2a7d6e]">
            Sumber: {sumberJudul}
          </p>
        )}
      </div>

      <div className="w-full max-w-[720px] mx-auto bg-[#f0ebe0] rounded-[16px] p-6 sm:p-8 border border-[#e2dbd0] shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="lkpd-nama-guru"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Nama Penyusun <span className="text-[#c4503d]">*</span>
            </label>
            <input
              id="lkpd-nama-guru"
              type="text"
              value={identity.namaGuru}
              onChange={(event) => update({ namaGuru: event.target.value })}
              placeholder="Contoh: Ibu Sari, S.Pd."
              aria-invalid={Boolean(errors.namaGuru)}
              aria-describedby={
                errors.namaGuru ? "lkpd-nama-guru-error" : undefined
              }
              className={`${inputClass} ${fieldBorder(Boolean(errors.namaGuru))}`}
            />
            {errors.namaGuru && (
              <p
                id="lkpd-nama-guru-error"
                className="text-[11px] text-[#c4503d] mt-1"
              >
                {errors.namaGuru}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="lkpd-instansi"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Nama Institusi <span className="text-[#c4503d]">*</span>
            </label>
            <input
              id="lkpd-instansi"
              type="text"
              value={identity.instansi}
              onChange={(event) => update({ instansi: event.target.value })}
              placeholder="Contoh: SD Negeri 1 Bandung"
              aria-invalid={Boolean(errors.instansi)}
              aria-describedby={
                errors.instansi ? "lkpd-instansi-error" : undefined
              }
              className={`${inputClass} ${fieldBorder(Boolean(errors.instansi))}`}
            />
            {errors.instansi && (
              <p
                id="lkpd-instansi-error"
                className="text-[11px] text-[#c4503d] mt-1"
              >
                {errors.instansi}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="lkpd-mapel"
            className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
          >
            Mata Pelajaran <span className="text-[#c4503d]">*</span>
          </label>
          <input
            id="lkpd-mapel"
            type="text"
            value={identity.mataPelajaran}
            onChange={(event) => update({ mataPelajaran: event.target.value })}
            placeholder="Contoh: Bahasa Indonesia"
            aria-invalid={Boolean(errors.mataPelajaran)}
            className={`${inputClass} ${fieldBorder(Boolean(errors.mataPelajaran))}`}
          />
          {errors.mataPelajaran && (
            <p className="text-[11px] text-[#c4503d] mt-1">
              {errors.mataPelajaran}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label
              htmlFor="lkpd-jenjang"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Jenjang <span className="text-[#c4503d]">*</span>
            </label>
            <select
              id="lkpd-jenjang"
              value={identity.jenjang}
              onChange={(event) => handleJenjang(event.target.value)}
              className={`${inputClass} ${fieldBorder(Boolean(errors.jenjang))} cursor-pointer`}
            >
              <option value="PAUD/TK">PAUD / TK</option>
              <option value="SD">SD / MI</option>
              <option value="SMP">SMP / MTs</option>
              <option value="SMA/SMK">SMA / SMK / MA</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="lkpd-kelas"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Kelas <span className="text-[#c4503d]">*</span>
            </label>
            <select
              id="lkpd-kelas"
              value={identity.kelas}
              onChange={(event) => handleKelas(event.target.value)}
              className={`${inputClass} ${fieldBorder(Boolean(errors.kelas))} cursor-pointer`}
            >
              {kelasOptions(identity.jenjang).map((kelas) => (
                <option key={kelas} value={kelas}>
                  {isPaud ? `Kelompok ${kelas}` : `Kelas ${kelas}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="lkpd-fase"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Fase <span className="text-[#c4503d]">*</span>
            </label>
            <select
              id="lkpd-fase"
              value={stripFaseLabel(identity.fase)}
              onChange={(event) => update({ fase: event.target.value })}
              className={`${inputClass} ${fieldBorder(Boolean(errors.fase))} cursor-pointer`}
            >
              {["Fondasi", "A", "B", "C", "D", "E", "F"].map((fase) => (
                <option key={fase} value={fase}>
                  {labelFase(fase)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!faseKonsisten && (
          <div className="rounded-md bg-[#fef8e8] border-l-[3px] border-[#d4940a] p-3 flex gap-2.5 text-[12px] text-[#444340]">
            <Info size={15} className="text-[#d4940a] shrink-0 mt-0.5" />
            <p>
              {labelFase(identity.fase)} biasanya untuk{" "}
              {rentangKelasFase(identity.fase)}. Periksa kembali bila ini bukan
              pilihan yang disengaja.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="lkpd-materi"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Materi <span className="text-[#c4503d]">*</span>
            </label>
            <textarea
              id="lkpd-materi"
              value={identity.materi}
              onChange={(event) => update({ materi: event.target.value })}
              placeholder="Contoh: Kalimat Transitif dan Intransitif"
              aria-invalid={Boolean(errors.materi)}
              className={`w-full bg-white border rounded-md px-[14px] py-2.5 text-[15px] min-h-[92px] resize-y text-[#1a1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20 ${fieldBorder(
                Boolean(errors.materi)
              )}`}
            />
            {errors.materi && (
              <p className="text-[11px] text-[#c4503d] mt-1">{errors.materi}</p>
            )}
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="lkpd-submateri"
                className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
              >
                Sub-materi <span className="text-[#908c84]">(opsional)</span>
              </label>
              <input
                id="lkpd-submateri"
                type="text"
                value={identity.subMateri}
                onChange={(event) => update({ subMateri: event.target.value })}
                placeholder="Contoh: Ciri dan Struktur Teks"
                className={`${inputClass} ${fieldBorder(false)}`}
              />
            </div>

            <div>
              <label
                htmlFor="lkpd-alokasi"
                className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
              >
                Alokasi Waktu
              </label>
              <input
                id="lkpd-alokasi"
                type="text"
                value={identity.alokasiWaktu}
                onChange={(event) => update({ alokasiWaktu: event.target.value })}
                placeholder="Contoh: 2 x 35 menit"
                className={`${inputClass} ${fieldBorder(false)}`}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="lkpd-tahun"
              className="block text-[13px] font-medium text-[#1a1917] mb-1.5"
            >
              Tahun Ajaran <span className="text-[#c4503d]">*</span>
            </label>
            <select
              id="lkpd-tahun"
              value={identity.tahunAjaran}
              onChange={(event) => update({ tahunAjaran: event.target.value })}
              className={`${inputClass} ${fieldBorder(Boolean(errors.tahunAjaran))} cursor-pointer`}
            >
              <option value="2025/2026">2025/2026</option>
              <option value="2026/2027">2026/2027</option>
              <option value="2027/2028">2027/2028</option>
            </select>
          </div>
        </div>

        {sumberTujuan.length > 0 && (
          <div className="rounded-lg border border-[#d5ebe5] bg-white p-4">
            <p className="text-[11px] font-inter uppercase tracking-wide text-[#2a7d6e] mb-2">
              Tujuan Pembelajaran Modul Sumber
            </p>
            <ul className="space-y-1.5">
              {sumberTujuan.slice(0, 4).map((tujuan, index) => (
                <li
                  key={`${index}-${tujuan.slice(0, 12)}`}
                  className="text-[12px] text-[#444340] leading-relaxed flex gap-2"
                >
                  <span className="text-[#2a7d6e] font-semibold shrink-0">
                    {index + 1}.
                  </span>
                  <span>{tujuan}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-[#908c84] mt-2">
              LKPD akan disusun selaras dengan tujuan di atas. Penyuntingan
              chip TP tersedia pada fase berikutnya.
            </p>
          </div>
        )}

        <div className="h-px bg-[#e2dbd0]" />

        <div>
          <h2 className="font-display text-[18px] font-semibold text-[#1a1917] mb-1">
            Pengaturan Aktivitas
          </h2>
          <p className="text-[12px] text-[#6b6862] mb-4">
            Akan dibuat: {pengaturan.jumlahAktivitas} aktivitas &times;{" "}
            {pengaturan.jumlahSoalPerAktivitas} soal, mode {modePengerjaan}.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-5">
            <Stepper
              label="Jumlah aktivitas"
              value={pengaturan.jumlahAktivitas}
              min={2}
              max={4}
              onChange={(value) => handlePengaturan({ jumlahAktivitas: value })}
            />
            <Stepper
              label="Soal per aktivitas"
              value={pengaturan.jumlahSoalPerAktivitas}
              min={3}
              max={6}
              onChange={(value) =>
                handlePengaturan({ jumlahSoalPerAktivitas: value })
              }
            />
          </div>

          <span className="block text-[13px] font-medium text-[#1a1917] mb-1.5">
            Level kesulitan
          </span>
          <div
            className="inline-flex rounded-lg border border-[#e2dbd0] bg-[#faf8f4] p-1 mb-5"
            role="radiogroup"
            aria-label="Level kesulitan"
          >
            {(
              [
                { id: "dasar", label: "Dasar" },
                { id: "sedang", label: "Sedang" },
                { id: "tinggi", label: "Tinggi" },
              ] as Array<{ id: LkpdLevelKesulitan; label: string }>
            ).map((level) => {
              const selected = pengaturan.levelKesulitan === level.id;
              return (
                <button
                  key={level.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    handlePengaturan({ levelKesulitan: level.id })
                  }
                  className={`px-4 h-9 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? "bg-white text-[#1a1917] shadow-sm border border-[#e2dbd0]"
                      : "text-[#6b6862] hover:text-[#1a1917]"
                  }`}
                >
                  {level.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Toggle
              checked={pengaturan.sertakanPojokLiterasi}
              onChange={(value) =>
                handlePengaturan({ sertakanPojokLiterasi: value })
              }
              label="Pojok Literasi"
              description="Bacaan pengantar dan contoh konsep."
            />
            <Toggle
              checked={pengaturan.sertakanIstilahKunci}
              onChange={(value) =>
                handlePengaturan({ sertakanIstilahKunci: value })
              }
              label="Istilah Kunci"
              description="Daftar istilah beserta definisinya."
            />
          </div>
        </div>

        {mode === "dari_modul" && (
          <p className="text-[11px] text-[#908c84]">
            LKPD akan disusun selaras dengan modul sumber. Modul asli tidak
            berubah.
          </p>
        )}
      </div>

      <div className="max-w-[720px] mx-auto mt-6 flex justify-between items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-[44px] px-5 rounded-md border border-[#e2dbd0] bg-transparent text-[#1a1917] text-[14px] font-medium hover:bg-[#e8e1d3] transition-colors cursor-pointer flex items-center gap-2"
        >
          <ArrowLeft size={16} />
          Kembali
        </button>

        <button
          type="button"
          onClick={onGenerate}
          disabled={!valid}
          className="bg-[#2a7d6e] text-white font-medium text-[14px] px-7 h-[44px] rounded-md hover:bg-[#1f6358] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2a7d6e] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Sparkles size={16} />
          <span>Generate LKPD</span>
          <ArrowRight size={16} />
        </button>
      </div>

      {!valid && (
        <p className="max-w-[720px] mx-auto mt-3 text-[12px] text-[#c4503d] text-right">
          Lengkapi field wajib sebelum melanjutkan.
        </p>
      )}
    </div>
  );
}
