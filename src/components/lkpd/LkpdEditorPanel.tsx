"use client";

import { useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  LkpdAktivitas,
  LkpdAktivitasTipe,
  LkpdRubrikAspek,
  StructuredLkpdData,
} from "@/types/lkpd";
import {
  LKPD_AKTIVITAS_TIPE,
  LKPD_JENIS,
  sectionLetter,
} from "@/constants/template-lkpd";
import { FASE_OPTIONS } from "@/lib/lkpd/fase";

type TabId = "identitas" | "tujuan" | "literasi" | "aktivitas" | "rubrik";

interface LkpdEditorPanelProps {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
  onTabChange?: (label: string) => void;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "identitas", label: "Identitas" },
  { id: "tujuan", label: "Tujuan & Petunjuk" },
  { id: "literasi", label: "Pojok Literasi" },
  { id: "aktivitas", label: "Aktivitas" },
  { id: "rubrik", label: "Refleksi & Rubrik" },
];

const inputClass =
  "w-full bg-white border border-[#e2dbd0] rounded-md px-3 h-9 text-[13px] text-[#1a1917] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20";
const textareaClass =
  "w-full bg-white border border-[#e2dbd0] rounded-md px-3 py-2 text-[13px] text-[#1a1917] min-h-[68px] resize-y focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[12px] font-medium text-[#1a1917] mb-1">
        {label}
      </span>
      {children}
      {hint && <span className="block text-[10px] text-[#908c84] mt-1">{hint}</span>}
    </label>
  );
}

function RemoveButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="h-8 w-8 shrink-0 rounded-md border border-[#e2dbd0] bg-white grid place-items-center text-[#6b6862] hover:text-[#c4503d] hover:border-[#c4503d]/40 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
    >
      <Trash2 size={14} />
    </button>
  );
}

function AddButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-dashed border-[#b8c9c5] text-[12px] font-medium text-[#2a7d6e] hover:bg-[#e6f3f0] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
    >
      <Plus size={13} />
      {label}
    </button>
  );
}

function StringListEditor({
  items,
  onChange,
  min,
  max,
  placeholder,
  multiline = false,
  addLabel = "Tambah",
}: {
  items: string[];
  onChange: (items: string[]) => void;
  min: number;
  max: number;
  placeholder?: string;
  multiline?: boolean;
  addLabel?: string;
}) {
  const replace = (index: number, value: string) =>
    onChange(items.map((item, i) => (i === index ? value : item)));

  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-2">
          <span className="mt-2 text-[11px] text-[#908c84] w-4 shrink-0 text-right">
            {index + 1}.
          </span>
          {multiline ? (
            <textarea
              value={item}
              onChange={(event) => replace(index, event.target.value)}
              placeholder={placeholder}
              className={textareaClass}
            />
          ) : (
            <input
              type="text"
              value={item}
              onChange={(event) => replace(index, event.target.value)}
              placeholder={placeholder}
              className={inputClass}
            />
          )}
          <RemoveButton
            onClick={() => onChange(items.filter((_, i) => i !== index))}
            disabled={items.length <= min}
            label="Hapus item"
          />
        </div>
      ))}

      <AddButton
        onClick={() => onChange([...items, ""])}
        disabled={items.length >= max}
        label={addLabel}
      />
    </div>
  );
}

function replaceAt<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, i) => (i === index ? value : item));
}

function withRubrikSkor(
  data: StructuredLkpdData,
  aspek: LkpdRubrikAspek[]
): StructuredLkpdData {
  const skorMaks = aspek.length * 4;
  return {
    ...data,
    rubrik: {
      ...data.rubrik,
      aspek,
      skorMaks,
      rumusNilai: `(Perolehan / ${skorMaks}) × 100`,
    },
  };
}

/* =========================================================
 * Tab: Identitas
 * ========================================================= */

function IdentitasTab({
  data,
  onChange,
}: {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
}) {
  const identitas = data.identitas;
  const guru = data.lembarPengesahan?.guru;

  const patch = (value: Partial<typeof identitas>) =>
    onChange({ ...data, identitas: { ...identitas, ...value } });

  const patchGuru = (value: Partial<NonNullable<typeof guru>>) =>
    onChange({
      ...data,
      lembarPengesahan: {
        kotaTanggal: data.lembarPengesahan?.kotaTanggal,
        guru: {
          nama: guru?.nama ?? "",
          nip: guru?.nip ?? "-",
          jabatan: guru?.jabatan,
          ...value,
        },
      },
    });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Nama penyusun">
          <input
            value={identitas.namaPenyusun}
            onChange={(event) => patch({ namaPenyusun: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Nama institusi">
          <input
            value={identitas.namaInstitusi}
            onChange={(event) => patch({ namaInstitusi: event.target.value })}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Mata pelajaran">
          <input
            value={identitas.mataPelajaran}
            onChange={(event) => patch({ mataPelajaran: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Materi">
          <input
            value={identitas.materi}
            onChange={(event) => patch({ materi: event.target.value })}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Jenjang">
          <input
            value={identitas.jenjang}
            onChange={(event) => patch({ jenjang: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Kelas">
          <input
            value={identitas.kelas}
            onChange={(event) => patch({ kelas: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Fase">
          <select
            value={identitas.fase}
            onChange={(event) => patch({ fase: event.target.value })}
            className={`${inputClass} cursor-pointer`}
          >
            {FASE_OPTIONS.map((fase) => (
              <option key={fase} value={fase}>
                {fase}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Semester">
          <input
            value={identitas.semester ?? ""}
            onChange={(event) => patch({ semester: event.target.value })}
            placeholder="Ganjil / Genap"
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Sub-materi">
          <input
            value={identitas.subMateri ?? ""}
            onChange={(event) => patch({ subMateri: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Alokasi waktu">
          <input
            value={identitas.alokasiWaktu}
            onChange={(event) => patch({ alokasiWaktu: event.target.value })}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Jenis LKPD">
          <select
            value={data.jenis}
            onChange={(event) =>
              onChange({
                ...data,
                jenis: event.target.value as StructuredLkpdData["jenis"],
              })
            }
            className={`${inputClass} cursor-pointer`}
          >
            {LKPD_JENIS.map((jenis) => (
              <option key={jenis.id} value={jenis.id}>
                {jenis.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mode pengerjaan">
          <select
            value={data.modePengerjaan}
            onChange={(event) =>
              onChange({
                ...data,
                modePengerjaan: event.target
                  .value as StructuredLkpdData["modePengerjaan"],
              })
            }
            className={`${inputClass} cursor-pointer`}
          >
            <option value="individu">Individu</option>
            <option value="kelompok">Kelompok</option>
          </select>
        </Field>
      </div>

      <div className="h-px bg-[#e2dbd0]" />

      <h3 className="font-display text-[15px] font-semibold text-[#1a1917]">
        Lembar Pengesahan
      </h3>
      <Field label="Kota, tanggal">
        <input
          value={data.lembarPengesahan?.kotaTanggal ?? ""}
          onChange={(event) =>
            onChange({
              ...data,
              lembarPengesahan: {
                kotaTanggal: event.target.value,
                guru: {
                  nama: guru?.nama ?? "",
                  nip: guru?.nip ?? "-",
                  jabatan: guru?.jabatan,
                },
              },
            })
          }
          placeholder="Contoh: Bandung, 7 November 2026"
          className={inputClass}
        />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Nama guru (tanda tangan)">
          <input
            value={guru?.nama ?? ""}
            onChange={(event) => patchGuru({ nama: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="NIP">
          <input
            value={guru?.nip ?? ""}
            onChange={(event) => patchGuru({ nip: event.target.value })}
            className={inputClass}
          />
        </Field>
      </div>
      <Field label="Jabatan">
        <input
          value={guru?.jabatan ?? ""}
          onChange={(event) => patchGuru({ jabatan: event.target.value })}
          className={inputClass}
        />
      </Field>
    </div>
  );
}

/* =========================================================
 * Tab: Tujuan & Petunjuk
 * ========================================================= */

function TujuanTab({
  data,
  onChange,
}: {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-1">
          Tujuan Pembelajaran
        </h3>
        <p className="text-[11px] text-[#6b6862] mb-2">
          Gunakan 2-4 butir, diawali &quot;Peserta didik mampu&quot;.
        </p>
        <StringListEditor
          items={data.tujuanPembelajaran}
          onChange={(items) => onChange({ ...data, tujuanPembelajaran: items })}
          min={2}
          max={4}
          placeholder="Peserta didik mampu ..."
          multiline
          addLabel="Tambah tujuan"
        />
      </div>

      <div className="h-px bg-[#e2dbd0]" />

      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-1">
          Petunjuk Belajar
        </h3>
        <p className="text-[11px] text-[#6b6862] mb-2">
          Gunakan 4-6 langkah berurutan.
        </p>
        <StringListEditor
          items={data.petunjukBelajar}
          onChange={(items) => onChange({ ...data, petunjukBelajar: items })}
          min={4}
          max={6}
          placeholder="Bacalah doa sebelum mulai ..."
          multiline
          addLabel="Tambah petunjuk"
        />
      </div>
    </div>
  );
}

/* =========================================================
 * Tab: Pojok Literasi
 * ========================================================= */

function LiterasiTab({
  data,
  onChange,
}: {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
}) {
  const pojok = data.pojokLiterasi;
  const contoh = pojok.contoh ?? [];
  const istilah = pojok.istilahKunci ?? [];

  const patch = (value: Partial<typeof pojok>) =>
    onChange({ ...data, pojokLiterasi: { ...pojok, ...value } });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Judul">
          <input
            value={pojok.judul}
            onChange={(event) => patch({ judul: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Hook">
          <input
            value={pojok.hook ?? ""}
            onChange={(event) => patch({ hook: event.target.value })}
            placeholder="📖 TAHUKAH KAMU?"
            className={inputClass}
          />
        </Field>
      </div>

      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-2">
          Paragraf
        </h3>
        <StringListEditor
          items={pojok.paragraf}
          onChange={(items) => patch({ paragraf: items })}
          min={2}
          max={4}
          placeholder="Tulis paragraf pengantar ..."
          multiline
          addLabel="Tambah paragraf"
        />
      </div>

      <div className="h-px bg-[#e2dbd0]" />

      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-2">
          Contoh
        </h3>
        <div className="space-y-3">
          {contoh.map((item, index) => (
            <div
              key={index}
              className="rounded-lg border border-[#e2dbd0] bg-white p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#6b6862]">
                  Contoh {index + 1}
                </span>
                <RemoveButton
                  onClick={() => patch({ contoh: contoh.filter((_, i) => i !== index) })}
                  disabled={contoh.length <= 1}
                  label="Hapus contoh"
                />
              </div>
              <textarea
                value={item.teks}
                onChange={(event) =>
                  patch({
                    contoh: replaceAt(contoh, index, {
                      ...item,
                      teks: event.target.value,
                    }),
                  })
                }
                placeholder="Teks contoh"
                className={textareaClass}
              />
              <input
                value={item.keterangan ?? ""}
                onChange={(event) =>
                  patch({
                    contoh: replaceAt(contoh, index, {
                      ...item,
                      keterangan: event.target.value,
                    }),
                  })
                }
                placeholder="Keterangan (opsional)"
                className={inputClass}
              />
            </div>
          ))}
          <AddButton
            onClick={() => patch({ contoh: [...contoh, { teks: "", keterangan: "" }] })}
            disabled={contoh.length >= 3}
            label="Tambah contoh"
          />
        </div>
      </div>

      <div className="h-px bg-[#e2dbd0]" />

      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-2">
          Istilah Kunci
        </h3>
        <div className="space-y-3">
          {istilah.map((item, index) => (
            <div
              key={index}
              className="rounded-lg border border-[#e2dbd0] bg-white p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#6b6862]">
                  Istilah {index + 1}
                </span>
                <RemoveButton
                  onClick={() => patch({ istilahKunci: istilah.filter((_, i) => i !== index) })}
                  label="Hapus istilah"
                />
              </div>
              <input
                value={item.istilah}
                onChange={(event) =>
                  patch({
                    istilahKunci: replaceAt(istilah, index, {
                      ...item,
                      istilah: event.target.value,
                    }),
                  })
                }
                placeholder="Istilah"
                className={inputClass}
              />
              <textarea
                value={item.definisi}
                onChange={(event) =>
                  patch({
                    istilahKunci: replaceAt(istilah, index, {
                      ...item,
                      definisi: event.target.value,
                    }),
                  })
                }
                placeholder="Definisi"
                className={textareaClass}
              />
            </div>
          ))}
          <AddButton
            onClick={() => patch({ istilahKunci: [...istilah, { istilah: "", definisi: "" }] })}
            disabled={istilah.length >= 8}
            label="Tambah istilah"
          />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * Tab: Aktivitas
 * ========================================================= */

function PertanyaanEditor({
  aktivitas,
  aktivitasIndex,
  onChange,
}: {
  aktivitas: LkpdAktivitas;
  aktivitasIndex: number;
  onChange: (next: LkpdAktivitas) => void;
}) {
  const pertanyaan = aktivitas.pertanyaan ?? [];

  const patchList = (next: LkpdAktivitas["pertanyaan"]) =>
    onChange({ ...aktivitas, pertanyaan: next });

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[12px] font-medium text-[#1a1917]">
          Pertanyaan
        </span>
        <AddButton
          onClick={() =>
            patchList([
              ...pertanyaan,
              {
                nomor: pertanyaan.length + 1,
                teks: "",
                tipeJawaban: "uraian",
                barisJawaban: 2,
              },
            ])
          }
          disabled={pertanyaan.length >= 10}
          label="Tambah soal"
        />
      </div>

      <div className="space-y-3">
        {pertanyaan.map((item, index) => (
          <div
            key={index}
            className="rounded-lg border border-[#e2dbd0] bg-white p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#6b6862]">
                Soal {index + 1}
              </span>
              <RemoveButton
                onClick={() =>
                  patchList(pertanyaan.filter((_, i) => i !== index))
                }
                disabled={pertanyaan.length <= 1}
                label="Hapus soal"
              />
            </div>

            <textarea
              value={item.teks}
              onChange={(event) =>
                patchList(
                  replaceAt(pertanyaan, index, {
                    ...item,
                    teks: event.target.value,
                  })
                )
              }
              placeholder={`Pertanyaan untuk aktivitas ${aktivitasIndex + 1}`}
              className={textareaClass}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={item.tipeJawaban}
                onChange={(event) =>
                  patchList(
                    replaceAt(pertanyaan, index, {
                      ...item,
                      tipeJawaban: event.target
                        .value as typeof item.tipeJawaban,
                    })
                  )
                }
                className={`${inputClass} cursor-pointer`}
              >
                <option value="uraian">Uraian</option>
                <option value="isian_singkat">Isian singkat</option>
                <option value="pilihan_ganda">Pilihan ganda</option>
                <option value="centang">Centang</option>
              </select>

              <input
                type="number"
                min={1}
                max={5}
                value={item.barisJawaban ?? 2}
                onChange={(event) =>
                  patchList(
                    replaceAt(pertanyaan, index, {
                      ...item,
                      barisJawaban: Math.max(
                        1,
                        Math.min(5, Number(event.target.value) || 1)
                      ),
                    })
                  )
                }
                aria-label="Baris jawaban"
                className={inputClass}
              />
            </div>

            {item.tipeJawaban === "pilihan_ganda" && (
              <input
                value={(item.opsi ?? []).join(" | ")}
                onChange={(event) =>
                  patchList(
                    replaceAt(pertanyaan, index, {
                      ...item,
                      opsi: event.target.value
                        .split("|")
                        .map((opsi) => opsi.trim())
                        .filter(Boolean),
                    })
                  )
                }
                placeholder="Opsi A | Opsi B | Opsi C"
                className={inputClass}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AktivitasTab({
  data,
  onChange,
}: {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
}) {
  const aktivitas = data.aktivitas;

  const patchAt = (index: number, value: LkpdAktivitas) =>
    onChange({ ...data, aktivitas: replaceAt(aktivitas, index, value) });

  return (
    <div className="space-y-5">
      <div className="rounded-md bg-[#fef8e8] border-l-[3px] border-[#d4940a] px-3 py-2 text-[11px] text-[#444340]">
        Menambah atau menghapus aktivitas otomatis mengubah huruf bagian pada
        pratinjau.
      </div>

      {aktivitas.map((item, index) => {
        const letter = sectionLetter(3 + index);
        const tabel = item.tabel;
        const stimulus = item.stimulus;

        return (
          <div
            key={item.id || index}
            className="rounded-xl border border-[#e2dbd0] bg-[#faf8f4] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#2a7d6e]">
                Bagian {letter} &middot; Aktivitas {index + 1}
              </span>
              <RemoveButton
                onClick={() =>
                  onChange({
                    ...data,
                    aktivitas: aktivitas.filter((_, i) => i !== index),
                  })
                }
                disabled={aktivitas.length <= 2}
                label="Hapus aktivitas"
              />
            </div>

            <Field label="Judul aktivitas">
              <input
                value={item.judul}
                onChange={(event) =>
                  patchAt(index, { ...item, judul: event.target.value })
                }
                className={inputClass}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Tipe aktivitas">
                <select
                  value={item.tipe}
                  onChange={(event) =>
                    patchAt(index, {
                      ...item,
                      tipe: event.target.value as LkpdAktivitasTipe,
                    })
                  }
                  className={`${inputClass} cursor-pointer`}
                >
                  {LKPD_AKTIVITAS_TIPE.map((tipe) => (
                    <option key={tipe.id} value={tipe.id}>
                      {tipe.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="ID aktivitas">
                <input
                  value={item.id}
                  onChange={(event) =>
                    patchAt(index, { ...item, id: event.target.value })
                  }
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Instruksi">
              <textarea
                value={item.instruksi}
                onChange={(event) =>
                  patchAt(index, { ...item, instruksi: event.target.value })
                }
                className={textareaClass}
              />
            </Field>

            <div className="rounded-lg border border-[#e2dbd0] bg-white p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-medium text-[#1a1917]">
                  Stimulus / Bacaan
                </span>
                <AddButton
                  onClick={() =>
                    patchAt(index, {
                      ...item,
                      stimulus: stimulus ?? { judul: "", paragraf: [""] },
                    })
                  }
                  disabled={Boolean(stimulus)}
                  label="Tambah stimulus"
                />
              </div>

              {stimulus ? (
                <div className="space-y-2">
                  <input
                    value={stimulus.judul ?? ""}
                    onChange={(event) =>
                      patchAt(index, {
                        ...item,
                        stimulus: { ...stimulus, judul: event.target.value },
                      })
                    }
                    placeholder="Judul bacaan"
                    className={inputClass}
                  />
                  <StringListEditor
                    items={stimulus.paragraf}
                    onChange={(items) =>
                      patchAt(index, {
                        ...item,
                        stimulus: { ...stimulus, paragraf: items },
                      })
                    }
                    min={1}
                    max={8}
                    placeholder="Paragraf bacaan"
                    multiline
                    addLabel="Tambah paragraf"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchAt(index, { ...item, stimulus: undefined })
                    }
                    className="text-[11px] text-[#c4503d] hover:underline cursor-pointer"
                  >
                    Hapus stimulus
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[#908c84]">
                  Belum ada stimulus untuk aktivitas ini.
                </p>
              )}
            </div>

            <PertanyaanEditor
              aktivitas={item}
              aktivitasIndex={index}
              onChange={(next) => patchAt(index, next)}
            />

            <div className="rounded-lg border border-[#e2dbd0] bg-white p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-medium text-[#1a1917]">
                  Tabel
                </span>
                <AddButton
                  onClick={() =>
                    patchAt(index, {
                      ...item,
                      tabel: tabel ?? {
                        kolom: ["No.", "Pernyataan", "Jawaban"],
                        baris: [["1.", "", ""]],
                        barisKosongTambahan: 3,
                      },
                    })
                  }
                  disabled={Boolean(tabel)}
                  label="Tambah tabel"
                />
              </div>

              {tabel ? (
                <div className="space-y-2">
                  <Field label="Kolom (pisahkan dengan koma)">
                    <input
                      value={tabel.kolom.join(", ")}
                      onChange={(event) =>
                        patchAt(index, {
                          ...item,
                          tabel: {
                            ...tabel,
                            kolom: event.target.value
                              .split(",")
                              .map((kolom) => kolom.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <div className="space-y-2">
                    {tabel.baris.map((row, rowIndex) => (
                      <div key={rowIndex} className="flex items-center gap-2">
                        <input
                          value={row.join(" | ")}
                          onChange={(event) =>
                            patchAt(index, {
                              ...item,
                              tabel: {
                                ...tabel,
                                baris: replaceAt(
                                  tabel.baris,
                                  rowIndex,
                                  event.target.value.split("|").map((sel) => sel.trim())
                                ),
                              },
                            })
                          }
                          placeholder="Sel 1 | Sel 2 | Sel 3"
                          className={inputClass}
                        />
                        <RemoveButton
                          onClick={() =>
                            patchAt(index, {
                              ...item,
                              tabel: {
                                ...tabel,
                                baris: tabel.baris.filter(
                                  (_, i) => i !== rowIndex
                                ),
                              },
                            })
                          }
                          disabled={tabel.baris.length <= 1}
                          label="Hapus baris"
                        />
                      </div>
                    ))}
                    <AddButton
                      onClick={() =>
                        patchAt(index, {
                          ...item,
                          tabel: {
                            ...tabel,
                            baris: [
                              ...tabel.baris,
                              tabel.kolom.map(() => ""),
                            ],
                          },
                        })
                      }
                      disabled={tabel.baris.length >= 12}
                      label="Tambah baris"
                    />
                  </div>

                  <Field label="Baris kosong tambahan">
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={tabel.barisKosongTambahan ?? 0}
                      onChange={(event) =>
                        patchAt(index, {
                          ...item,
                          tabel: {
                            ...tabel,
                            barisKosongTambahan: Math.max(
                              0,
                              Math.min(20, Number(event.target.value) || 0)
                            ),
                          },
                        })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <button
                    type="button"
                    onClick={() => patchAt(index, { ...item, tabel: undefined })}
                    className="text-[11px] text-[#c4503d] hover:underline cursor-pointer"
                  >
                    Hapus tabel
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[#908c84]">
                  Belum ada tabel untuk aktivitas ini.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-[#e2dbd0] bg-white p-3 space-y-3">
              <div>
                <span className="text-[12px] font-medium text-[#1a1917]">
                  Alat dan Bahan
                </span>
                <div className="mt-2">
                  <StringListEditor
                    items={item.alatBahan ?? []}
                    onChange={(items) =>
                      patchAt(index, { ...item, alatBahan: items })
                    }
                    min={0}
                    max={15}
                    placeholder="Contoh: gelas plastik"
                    addLabel="Tambah alat/bahan"
                  />
                </div>
              </div>

              <div>
                <span className="text-[12px] font-medium text-[#1a1917]">
                  Langkah Kerja
                </span>
                <div className="mt-2">
                  <StringListEditor
                    items={item.langkahKerja ?? []}
                    onChange={(items) =>
                      patchAt(index, { ...item, langkahKerja: items })
                    }
                    min={0}
                    max={15}
                    placeholder="Contoh: tuangkan air ke gelas"
                    multiline
                    addLabel="Tambah langkah"
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}

      <AddButton
        onClick={() =>
          onChange({
            ...data,
            aktivitas: [
              ...aktivitas,
              {
                id: `aktivitas-${aktivitas.length + 1}`,
                judul: `Aktivitas ${aktivitas.length + 1}`,
                tipe: "membaca_menjawab",
                instruksi: "",
                pertanyaan: [
                  {
                    nomor: 1,
                    teks: "",
                    tipeJawaban: "uraian",
                    barisJawaban: 2,
                  },
                ],
              },
            ],
          })
        }
        disabled={aktivitas.length >= 4}
        label="Tambah aktivitas"
      />
    </div>
  );
}

/* =========================================================
 * Tab: Refleksi & Rubrik
 * ========================================================= */

function RubrikTab({
  data,
  onChange,
}: {
  data: StructuredLkpdData;
  onChange: (next: StructuredLkpdData) => void;
}) {
  const rubrik = data.rubrik;
  const aspek = rubrik.aspek;

  const patchAspek = (index: number, value: LkpdRubrikAspek) =>
    onChange(withRubrikSkor(data, replaceAt(aspek, index, value)));

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-[15px] font-semibold text-[#1a1917] mb-1">
          Refleksi Pembelajaran
        </h3>
        <Field label="Instruksi">
          <textarea
            value={data.refleksi.instruksi}
            onChange={(event) =>
              onChange({
                ...data,
                refleksi: { ...data.refleksi, instruksi: event.target.value },
              })
            }
            className={textareaClass}
          />
        </Field>
      </div>

      <div>
        <span className="block text-[12px] font-medium text-[#1a1917] mb-1">
          Pernyataan refleksi
        </span>
        <StringListEditor
          items={data.refleksi.pernyataan}
          onChange={(items) =>
            onChange({
              ...data,
              refleksi: { ...data.refleksi, pernyataan: items },
            })
          }
          min={3}
          max={5}
          placeholder="Saya dapat ..."
          multiline
          addLabel="Tambah pernyataan"
        />
      </div>

      <div>
        <span className="block text-[12px] font-medium text-[#1a1917] mb-1">
          Skala
        </span>
        <StringListEditor
          items={data.refleksi.skala}
          onChange={(items) =>
            onChange({
              ...data,
              refleksi: { ...data.refleksi, skala: items },
            })
          }
          min={2}
          max={3}
          placeholder="😊 Paham / Mampu"
          addLabel="Tambah skala"
        />
      </div>

      <div className="h-px bg-[#e2dbd0]" />

      <div>
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-display text-[15px] font-semibold text-[#1a1917]">
            Rubrik Penilaian
          </h3>
          <span className="text-[11px] text-[#6b6862]">
            Skor maksimum: {rubrik.skorMaks} ({aspek.length} aspek &times; 4)
          </span>
        </div>
        <Field label="Instruksi rubrik">
          <textarea
            value={rubrik.instruksi}
            onChange={(event) =>
              onChange({
                ...data,
                rubrik: { ...rubrik, instruksi: event.target.value },
              })
            }
            className={textareaClass}
          />
        </Field>
      </div>

      <div className="space-y-4">
        {aspek.map((item, index) => (
          <div
            key={index}
            className="rounded-xl border border-[#e2dbd0] bg-[#faf8f4] p-4 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#2a7d6e]">
                Aspek {index + 1}
              </span>
              <RemoveButton
                onClick={() =>
                  onChange(
                    withRubrikSkor(
                      data,
                      aspek.filter((_, i) => i !== index)
                    )
                  )
                }
                disabled={aspek.length <= 3}
                label="Hapus aspek"
              />
            </div>

            <input
              value={item.aspek}
              onChange={(event) =>
                patchAspek(index, { ...item, aspek: event.target.value })
              }
              placeholder="Nama aspek"
              className={inputClass}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  ["sangatBaik", "Sangat Baik (4)"],
                  ["baik", "Baik (3)"],
                  ["cukup", "Cukup (2)"],
                  ["perluBimbingan", "Perlu Bimbingan (1)"],
                ] as Array<[keyof LkpdRubrikAspek, string]>
              ).map(([key, label]) => (
                <div key={key}>
                  <span className="block text-[10px] font-medium text-[#6b6862] mb-0.5">
                    {label}
                  </span>
                  <textarea
                    value={item[key]}
                    onChange={(event) =>
                      patchAspek(index, {
                        ...item,
                        [key]: event.target.value,
                      })
                    }
                    className={`${textareaClass} min-h-[56px]`}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        <AddButton
          onClick={() =>
            onChange(
              withRubrikSkor(data, [
                ...aspek,
                {
                  aspek: "",
                  sangatBaik: "",
                  baik: "",
                  cukup: "",
                  perluBimbingan: "",
                },
              ])
            )
          }
          disabled={aspek.length >= 5}
          label="Tambah aspek"
        />
      </div>

      <Field label="Rumus nilai">
        <input
          value={rubrik.rumusNilai}
          readOnly
          className={`${inputClass} bg-[#f5f0e6] text-[#6b6862]`}
        />
      </Field>
    </div>
  );
}

/* =========================================================
 * Panel utama
 * ========================================================= */

export default function LkpdEditorPanel({
  data,
  onChange,
  onTabChange,
}: LkpdEditorPanelProps) {
  const [tab, setTab] = useState<TabId>("identitas");

  const selectTab = (next: TabId) => {
    setTab(next);
    onTabChange?.(TABS.find((item) => item.id === next)?.label ?? "");
  };

  return (
    <div className="rounded-xl border border-[#e2dbd0] bg-[#f5f0e6] overflow-hidden">
      <div className="flex flex-wrap gap-1 border-b border-[#e2dbd0] bg-[#f0ebe0] p-2">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              aria-pressed={active}
              className={`px-3 h-8 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-white text-[#1a1917] border border-[#e2dbd0] shadow-sm"
                  : "text-[#6b6862] hover:text-[#1a1917] hover:bg-white/60"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-5 bg-[#f5f0e6]">
        {tab === "identitas" && (
          <IdentitasTab data={data} onChange={onChange} />
        )}
        {tab === "tujuan" && <TujuanTab data={data} onChange={onChange} />}
        {tab === "literasi" && <LiterasiTab data={data} onChange={onChange} />}
        {tab === "aktivitas" && (
          <AktivitasTab data={data} onChange={onChange} />
        )}
        {tab === "rubrik" && <RubrikTab data={data} onChange={onChange} />}
      </div>
    </div>
  );
}
