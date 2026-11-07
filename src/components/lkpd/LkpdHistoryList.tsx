"use client";

import {
  Copy,
  Download,
  ExternalLink,
  FileText,
  Trash2,
} from "lucide-react";
import { LKPD_JENIS } from "@/constants/template-lkpd";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";

interface LkpdHistoryListProps {
  items: ModuleRecord<StructuredLkpdData>[];
  limit?: number;
  onOpen: (record: ModuleRecord<StructuredLkpdData>) => void;
  onDuplicate: (record: ModuleRecord<StructuredLkpdData>) => void;
  onDelete: (id: string) => void;
  onDownload: (record: ModuleRecord<StructuredLkpdData>) => void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function LkpdHistoryList({
  items,
  limit,
  onOpen,
  onDuplicate,
  onDelete,
  onDownload,
}: LkpdHistoryListProps) {
  const visibleItems = limit ? items.slice(0, limit) : items;

  if (visibleItems.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#e2dbd0] bg-white px-6 py-8 text-center">
        <FileText size={26} className="mx-auto mb-2 text-[#a09b93]" />
        <p className="text-[13px] font-medium text-[#1a1917]">Belum ada LKPD.</p>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3">
      {visibleItems.map((record) => {
        const jenis =
          LKPD_JENIS.find((item) => item.id === record.data.jenis)?.label ||
          "LKPD";
        const provenance = record.sumberModulId
          ? "Turunan dari Modul Ajar"
          : "Disusun manual";

        return (
          <li
            key={record.id}
            className="rounded-xl border border-[#e2dbd0] bg-white p-4 sm:p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#e6f3f0] px-2.5 py-1 text-[10px] font-semibold text-[#2a7d6e]">
                    {jenis}
                  </span>
                  <span className="text-[11px] text-[#6b6862]">
                    Kelas {record.kelas} · Fase {record.fase}
                  </span>
                  <span className="text-[11px] text-[#a09b93]">
                    {record.data.modePengerjaan === "kelompok"
                      ? "Kelompok"
                      : "Individu"}
                  </span>
                </div>
                <h3 className="truncate text-[15px] font-semibold text-[#1a1917]">
                  {record.title}
                </h3>
                <p className="mt-1 text-[11px] text-[#6b6862]">
                  {provenance} · {formatDate(record.updatedAt)}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(record)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2a7d6e] px-3 text-[11px] font-medium text-white transition-colors hover:bg-[#1f6358]"
                >
                  <ExternalLink size={13} />
                  Buka
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicate(record)}
                  title="Duplikat LKPD"
                  aria-label={`Duplikat ${record.title}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#e2dbd0] px-3 text-[11px] font-medium text-[#444340] transition-colors hover:bg-[#f5f0e6]"
                >
                  <Copy size={13} />
                  Duplikat
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(record)}
                  title="Unduh dokumen Word"
                  aria-label={`Unduh ${record.title}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#e2dbd0] px-3 text-[11px] font-medium text-[#444340] transition-colors hover:bg-[#f5f0e6]"
                >
                  <Download size={13} />
                  Unduh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Hapus “${record.title}” dari riwayat LKPD?`,
                      )
                    ) {
                      onDelete(record.id);
                    }
                  }}
                  title="Hapus dari riwayat"
                  aria-label={`Hapus ${record.title}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-red-200 px-3 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50"
                >
                  <Trash2 size={13} />
                  Hapus
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
