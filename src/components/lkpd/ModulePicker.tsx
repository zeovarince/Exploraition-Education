"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Search, ArrowRight, FileText } from "lucide-react";
import type { ModuleRecord } from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";

interface ModulePickerProps {
  records: ModuleRecord<StructuredModulAjarData>[];
  selectedId: string | null;
  onSelect: (record: ModuleRecord<StructuredModulAjarData>) => void;
}

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ModulePicker({
  records,
  selectedId,
  onSelect,
}: ModulePickerProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return records;

    return records.filter((record) => {
      const haystack = [
        record.mapel,
        record.kelas,
        record.materi,
        record.title,
        record.fase,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [records, query]);

  return (
    <div className="mt-4 rounded-md border border-[#e2dbd0] bg-[#faf8f4] p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-display text-[18px] font-semibold text-[#1a1917]">
            Pilih Modul Ajar Sumber
          </h3>
          <p className="text-[12px] text-[#6b6862]">
            LKPD akan disusun selaras dengan modul ini. Modul asli tidak berubah.
          </p>
        </div>

        {records.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a09b93]"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari mapel, kelas, atau materi"
              className="w-full h-8 pl-8 pr-2.5 bg-white border border-[#e2dbd0] rounded-sm text-[12.5px] text-[#1a1917] focus-visible:outline-none focus-visible:border-[#2a7d6e] focus-visible:ring-2 focus-visible:ring-[#2a7d6e]/20"
              aria-label="Cari modul ajar"
            />
          </div>
        )}
      </div>

      {records.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#e2dbd0] bg-white p-6 text-center flex flex-col items-center">
          <FileText size={32} className="text-[#a09b93] mb-3" />
          <p className="text-[14px] font-medium text-[#1a1917] mb-1">
            Belum ada modul ajar tersimpan.
          </p>
          <p className="text-[12px] text-[#6b6862] mb-4 max-w-sm">
            Buat modul ajar dulu, lalu kembali ke sini untuk menurunkan LKPD.
          </p>
          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-sm bg-[#2a7d6e] text-white text-[12.5px] font-medium hover:bg-[#1f6358] transition-colors"
          >
            <BookOpen size={15} />
            Buat Modul Dulu
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-[13px] text-[#6b6862] py-6 text-center">
          Tidak ada modul yang cocok dengan pencarian.
        </p>
      ) : (
        <ul className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {filtered.map((record) => {
            const selected = selectedId === record.id;
            const tpCount = record.data.tujuanPembelajaran?.tujuan?.length ?? 0;
            const model = record.data.modelPembelajaran?.namaModel || "-";

            return (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => onSelect(record)}
                  aria-pressed={selected}
                  className={`w-full text-left rounded-md border p-3.5 transition-all cursor-pointer ${
                    selected
                      ? "border-[#2a7d6e] bg-[#e6f3f0] ring-1 ring-[#2a7d6e]"
                      : "border-[#e2dbd0] bg-white hover:border-[#b8c9c5] hover:bg-[#f5f0e6]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#2a7d6e]">
                        {record.mapel || "Mata Pelajaran"} &middot; Kelas{" "}
                        {record.kelas || "-"} &middot; Fase{" "}
                        {record.fase || "-"}
                      </p>
                      <p className="text-[14px] font-medium text-[#1a1917] truncate">
                        {record.materi || record.title}
                      </p>
                      <p className="text-[11px] text-[#6b6862] mt-1">
                        {tpCount} TP &middot; {model} &middot; diperbarui{" "}
                        {formatDate(record.updatedAt)}
                      </p>
                    </div>
                    {selected ? (
                      <span className="text-[11px] font-semibold text-[#2a7d6e] bg-white border border-[#2a7d6e]/30 rounded-full px-2 py-0.5 shrink-0">
                        Dipilih
                      </span>
                    ) : (
                      <ArrowRight size={16} className="text-[#a09b93] shrink-0 mt-1" />
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
