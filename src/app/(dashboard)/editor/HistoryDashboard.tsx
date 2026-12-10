"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ClipboardList,
  FileText,
  Plus,
  Search,
} from "lucide-react";
import type { StructuredModulAjarData } from "@/types/modul";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import type { AssessmentHistoryRecord } from "@/lib/assesmen/history";
import { ENABLE_LKPD } from "@/constants/features";
import { fetchCloudLkpdHistory } from "@/lib/lkpd/cloud-client";
import { loadLkpdHistory, mergeLkpdHistory } from "@/lib/lkpd/storage";
import { loadAssessmentHistory } from "@/lib/assesmen/history";
import {
  loadModuleRecords,
  mergeModuleRecords,
  moduleRecordFromCloud,
} from "@/lib/storage/history";

type HistoryKind = "semua" | "modul" | "lkpd" | "assesmen";

interface UnifiedHistoryRow {
  id: string;
  kind: Exclude<HistoryKind, "semua">;
  kindLabel: string;
  title: string;
  subtitle: string;
  meta: string;
  updatedAt: string;
  href: string;
  statusLabel?: string;
}

function dateLabel(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function timestampOf(value: string): number {
  const parsed = Date.parse(value || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

export default function HistoryDashboard() {
  const [modules, setModules] = useState<
    ModuleRecord<StructuredModulAjarData>[]
  >([]);
  const [lkpds, setLkpds] = useState<ModuleRecord<StructuredLkpdData>[]>([]);
  const [assessments, setAssessments] = useState<AssessmentHistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeFilter, setActiveFilter] = useState<HistoryKind>("semua");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    const localModules = loadModuleRecords();
    const localLkpds = loadLkpdHistory();
    const localAssessments = loadAssessmentHistory();

    const initTimer = window.setTimeout(() => {
      if (!active) return;
      setModules((prev) => mergeModuleRecords(localModules, prev));
      setLkpds((prev) => mergeLkpdHistory(localLkpds, prev));
      setAssessments(localAssessments);
      setLoaded(true);
    }, 0);

    fetch("/api/modules", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (!active || !Array.isArray(result?.data)) return;
        const cloudModules = result.data
          .map(moduleRecordFromCloud)
          .filter(
            (
              record: ModuleRecord<StructuredModulAjarData> | null
            ): record is ModuleRecord<StructuredModulAjarData> => record !== null
          );
        setModules(mergeModuleRecords(localModules, cloudModules));
      })
      .catch(() => {});

    fetchCloudLkpdHistory()
      .then((cloudLkpds) => {
        if (active) setLkpds(mergeLkpdHistory(localLkpds, cloudLkpds));
      })
      .catch(() => {});

    const refreshAssessments = () => setAssessments(loadAssessmentHistory());
    window.addEventListener(
      "modulin_assesmen_history_updated",
      refreshAssessments
    );
    window.addEventListener("storage", refreshAssessments);
    return () => {
      active = false;
      window.clearTimeout(initTimer);
      window.removeEventListener(
        "modulin_assesmen_history_updated",
        refreshAssessments
      );
      window.removeEventListener("storage", refreshAssessments);
    };
  }, []);

  const allRows = useMemo<UnifiedHistoryRow[]>(() => {
    const modulRows: UnifiedHistoryRow[] = modules.map((record) => {
      const kelasFase = [
        record.kelas ? `Kelas ${record.kelas}` : "",
        record.fase ? `Fase ${record.fase}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const penyusun = record.data?.informasiUmum?.namaPenyusun || "";
      const materi = record.materi || record.data?.informasiUmum?.bab || "";

      return {
        id: `modul:${record.id}`,
        kind: "modul",
        kindLabel: "Modul Ajar",
        title: record.mapel || record.title || "Modul tanpa judul",
        subtitle: materi || penyusun || "Perangkat Modul Ajar",
        meta: [kelasFase, penyusun].filter(Boolean).join(" · ") || "—",
        updatedAt: record.updatedAt,
        href: `/editor?moduleId=${encodeURIComponent(record.id)}`,
      };
    });

    const lkpdRows: UnifiedHistoryRow[] = lkpds.map((record) => {
      const info = record.data?.identitas;
      const kelasFase = [
        info?.kelas ? `Kelas ${info.kelas}` : "",
        info?.fase ? `Fase ${info.fase}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      return {
        id: `lkpd:${record.id}`,
        kind: "lkpd",
        kindLabel: "LKPD",
        title: info?.mataPelajaran || record.title || "LKPD tanpa judul",
        subtitle: info?.materi || "Lembar Kerja Peserta Didik",
        meta: [kelasFase, info?.namaPenyusun].filter(Boolean).join(" · ") || "—",
        updatedAt: record.updatedAt,
        href: `/lkpd/editor?recordId=${encodeURIComponent(record.id)}`,
      };
    });

    const assesmenRows: UnifiedHistoryRow[] = assessments.map((record) => ({
      id: `assesmen:${record.id}`,
      kind: "assesmen",
      kindLabel: record.examLabel || "Asesmen",
      title: record.title || "Paket Asesmen",
      subtitle:
        [record.subject, record.className ? `Kelas ${record.className}` : ""]
          .filter(Boolean)
          .join(" · ") || "Paket soal asesmen",
      meta: `${record.itemCount} butir soal`,
      updatedAt: record.updatedAt,
      href: "/assesmen/buat",
      statusLabel:
        record.status === "APPROVED"
          ? "Disetujui"
          : record.status === "NEEDS_REVIEW"
            ? "Perlu ditinjau"
            : "Draf",
    }));

    return [...modulRows, ...lkpdRows, ...assesmenRows].sort(
      (a, b) => timestampOf(b.updatedAt) - timestampOf(a.updatedAt)
    );
  }, [modules, lkpds, assessments]);

  const counts = {
    semua: allRows.length,
    modul: modules.length,
    lkpd: lkpds.length,
    assesmen: assessments.length,
  };

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (activeFilter !== "semua" && row.kind !== activeFilter) return false;
      if (!q) return true;
      return `${row.title} ${row.subtitle} ${row.meta} ${row.kindLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [allRows, activeFilter, query]);

  const tabs: Array<{ id: HistoryKind; label: string; count: number }> = [
    { id: "semua", label: "Semua", count: counts.semua },
    { id: "modul", label: "Modul Ajar", count: counts.modul },
    ...(ENABLE_LKPD
      ? [{ id: "lkpd" as const, label: "LKPD", count: counts.lkpd }]
      : []),
    { id: "assesmen", label: "Asesmen", count: counts.assesmen },
  ];

  const kindIcon = (kind: Exclude<HistoryKind, "semua">) => {
    if (kind === "modul") return <BookOpen size={15} className="text-[#2a7d6e]" />;
    if (kind === "lkpd") return <FileText size={15} className="text-[#5c5852]" />;
    return <ClipboardList size={15} className="text-[#5c5852]" />;
  };

  const emptyAction =
    activeFilter === "lkpd"
      ? { href: "/lkpd/create", label: "Buat LKPD" }
      : activeFilter === "assesmen"
        ? { href: "/assesmen/buat", label: "Buat Asesmen" }
        : { href: "/create", label: "Buat Modul Ajar" };

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6">
      {/* Header tunggal */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#e2dbd0]">
        <div>
          <h1 className="font-display text-[19px] sm:text-[21px] font-semibold tracking-tight text-[#1a1917] leading-snug">
            Riwayat Perangkat Ajar
          </h1>
          <p className="mt-0.5 text-[12px] text-[#6b6862]">
            Buka kembali dan sunting Modul Ajar, LKPD, serta paket asesmen yang tersimpan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {ENABLE_LKPD && (
            <Link
              href="/lkpd/create"
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2.5 text-[12px] font-medium text-[#1a1917] hover:bg-[#f2ede3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100"
            >
              <Plus size={12} className="text-[#5c5852]" />
              <span>LKPD</span>
            </Link>
          )}
          <Link
            href="/assesmen/buat"
            className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2.5 text-[12px] font-medium text-[#1a1917] hover:bg-[#f2ede3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100"
          >
            <Plus size={12} className="text-[#5c5852]" />
            <span>Asesmen</span>
          </Link>
          <Link
            href="/create"
            className="inline-flex h-7 items-center gap-1 rounded-sm bg-[#2a7d6e] px-2.5 text-[12px] font-medium text-white hover:bg-[#1f6358] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 active:scale-[0.98] transition-colors duration-100"
          >
            <Plus size={12} />
            <span>Buat Modul</span>
          </Link>
        </div>
      </div>

      {/* Bilah Filter & Pencarian Tingkat Halaman */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter jenis perangkat ajar"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-sm border border-[#e2dbd0] bg-[#f4f1ea] p-0.5"
        >
          {tabs.map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(tab.id)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-xs px-2.5 text-[12px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] cursor-pointer ${
                  active
                    ? "bg-white text-[#1a1917] font-semibold border border-[#e2dbd0]"
                    : "text-[#5c5852] hover:text-[#1a1917] font-medium border border-transparent"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] tabular-nums text-[#8a847a]">
                  {loaded ? tab.count : "—"}
                </span>
              </button>
            );
          })}
        </div>

        <label className="relative block w-full sm:w-64">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8a847a]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari mapel, materi, atau penyusun"
            aria-label="Cari perangkat ajar"
            className="h-8 w-full rounded-sm border border-[#e2dbd0] bg-white pl-8 pr-2.5 text-[12.5px] text-[#1a1917] placeholder:text-[#908c84] focus:border-[#2a7d6e] focus:outline-none focus:ring-2 focus:ring-[#2a7d6e]/20"
          />
        </label>
      </div>

      {/* Daftar Dokumen Terpadu */}
      <div className="mt-4">
        {!loaded ? (
          <div className="rounded-md border border-[#e2dbd0] bg-white px-5 py-8 text-center text-[13px] text-[#6b6862]">
            Memuat daftar perangkat ajar...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="rounded-md border border-[#e2dbd0] bg-white px-5 py-8 text-center">
            <p className="text-[14px] font-medium text-[#1a1917]">
              {query.trim()
                ? "Tidak ada perangkat ajar yang cocok dengan pencarian."
                : activeFilter === "semua"
                  ? "Belum ada perangkat ajar yang tersimpan."
                  : `Belum ada ${tabs.find((t) => t.id === activeFilter)?.label} yang tersimpan.`}
            </p>
            <p className="mt-1 text-[12.5px] text-[#6b6862]">
              {query.trim()
                ? "Coba ubah kata kunci atau pilih tab Semua."
                : "Dokumen yang kamu buat akan otomatis tersimpan di sini."}
            </p>
            {!query.trim() && (
              <Link
                href={emptyAction.href}
                className="mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-sm bg-[#2a7d6e] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.98] transition-colors duration-100"
              >
                <Plus size={13} />
                <span>{emptyAction.label}</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-[#e2dbd0] bg-white divide-y divide-[#ebe5db]">
            {filteredRows.map((row) => (
              <Link
                key={row.id}
                href={row.href}
                className="group flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-[#faf8f4] focus-visible:outline-none focus-visible:bg-[#f4f1ea] transition-colors duration-100"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-[#ebe5db] bg-[#faf8f4]">
                    {kindIcon(row.kind)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13.5px] font-semibold text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors truncate">
                        {row.title}
                      </span>
                      <span className="rounded-xs bg-[#f4f1ea] px-1.5 py-0.5 text-[10.5px] font-medium text-[#5c5852]">
                        {row.kindLabel}
                      </span>
                      {row.statusLabel && (
                        <span className="rounded-xs bg-[#e6f3f0] px-1.5 py-0.5 text-[10.5px] font-medium text-[#1f6358]">
                          {row.statusLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#5c5852] line-clamp-1">
                      {row.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pl-10 sm:pl-0 sm:justify-end shrink-0 text-[12px]">
                  <span className="text-[#6b6862] truncate max-w-[200px]">
                    {row.meta}
                  </span>
                  <span className="text-[#8a847a] tabular-nums whitespace-nowrap">
                    {dateLabel(row.updatedAt)}
                  </span>
                  <ArrowUpRight
                    size={14}
                    className="text-[#9c968b] group-hover:text-[#2a7d6e] transition-colors shrink-0"
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
