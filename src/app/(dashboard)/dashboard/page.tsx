"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { supabase } from "@/lib/supabase/client";
import type { StructuredModulAjarData } from "@/types/modul";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import type { AssessmentHistoryRecord } from "@/lib/assesmen/history";
import { ENABLE_LKPD } from "@/constants/features";
import { loadAssessmentHistory } from "@/lib/assesmen/history";
import {
  loadModuleRecords,
  mergeModuleRecords,
  migrateHistoryV2,
  moduleRecordFromCloud,
} from "@/lib/storage/history";
import {
  loadLkpdHistory,
  mergeLkpdHistory,
  saveLkpdActive,
} from "@/lib/lkpd/storage";
import { downloadLkpdDocx } from "@/lib/lkpd/download";
import {
  fetchCloudLkpdHistory,
  synchronizeLkpdHistory,
} from "@/lib/lkpd/cloud-client";
import WorkspaceTour from "@/components/tour/WorkspaceTour";
import FieldInfoTip from "@/components/ui/FieldInfoTip";

type DocFilter = "semua" | "modul" | "lkpd" | "assesmen";

interface DashboardBootState {
  activeModule: StructuredModulAjarData | null;
  moduleTitle: string;
}

interface RecentDocRow {
  id: string;
  rawId: string;
  kind: Exclude<DocFilter, "semua">;
  kindLabel: string;
  title: string;
  meta: string;
  updatedAt: string;
  href: string;
  modulData?: StructuredModulAjarData;
  lkpdRecord?: ModuleRecord<StructuredLkpdData>;
}

function readDashboardBootState(): DashboardBootState {
  const fallback: DashboardBootState = {
    activeModule: null,
    moduleTitle: "Modul Ajar",
  };
  if (typeof window === "undefined") return fallback;

  try {
    const rawModule = window.localStorage.getItem("modulin_active_structured");
    return {
      activeModule: rawModule
        ? (JSON.parse(rawModule) as StructuredModulAjarData)
        : null,
      moduleTitle:
        window.localStorage.getItem("modulin_active_title") || "Modul Ajar",
    };
  } catch {
    return fallback;
  }
}

function formatShortDate(value: string): string {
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

function parseTimestamp(value: string): number {
  const parsed = Date.parse(value || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

export default function DashboardPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [boot] = useState<DashboardBootState>(() => readDashboardBootState());
  const [userName, setUserName] = useState<string>("");

  const [activeModule, setActiveModule] =
    useState<StructuredModulAjarData | null>(boot.activeModule);
  const [moduleTitle, setModuleTitle] = useState<string>(boot.moduleTitle);
  const [modules, setModules] = useState<
    ModuleRecord<StructuredModulAjarData>[]
  >([]);
  const [lkpdHistory, setLkpdHistory] = useState<
    ModuleRecord<StructuredLkpdData>[]
  >([]);
  const [assessments, setAssessments] = useState<AssessmentHistoryRecord[]>([]);
  const [activeFilter, setActiveFilter] = useState<DocFilter>("semua");
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    let localModules: ModuleRecord<StructuredModulAjarData>[] = [];
    let localLkpds: ModuleRecord<StructuredLkpdData>[] = [];
    let localAssessments: AssessmentHistoryRecord[] = [];

    try {
      migrateHistoryV2();
      localModules = loadModuleRecords();
      localLkpds = ENABLE_LKPD ? loadLkpdHistory() : [];
      localAssessments = loadAssessmentHistory();

      fetch("/api/modules", { cache: "no-store" })
        .then((res) => res.json())
        .then((resData) => {
          if (!active || !resData?.success || !Array.isArray(resData?.data)) {
            return;
          }
          const cloudModules = resData.data
            .map(moduleRecordFromCloud)
            .filter(
              (
                item: ModuleRecord<StructuredModulAjarData> | null
              ): item is ModuleRecord<StructuredModulAjarData> => item !== null
            );
          const merged = mergeModuleRecords(localModules, cloudModules);
          setModules(merged);

          const first = resData.data[0];
          if (first?.structured_data) {
            setActiveModule((prev) => prev || first.structured_data);
            setModuleTitle(
              `Modul Ajar ${first.mata_pelajaran} Kelas ${first.kelas}`
            );
          }
        })
        .catch(() => {});

      if (ENABLE_LKPD) {
        fetchCloudLkpdHistory()
          .then((cloudLkpds) => {
            if (active) {
              setLkpdHistory((prev) =>
                mergeLkpdHistory(prev.length ? prev : localLkpds, cloudLkpds)
              );
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error("Error reading localStorage:", err);
    }

    const mountTimer = window.setTimeout(() => {
      if (!active) return;
      setModules((prev) => mergeModuleRecords(localModules, prev));
      setLkpdHistory((prev) => mergeLkpdHistory(localLkpds, prev));
      setAssessments(localAssessments);
      setMounted(true);
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(mountTimer);
    };
  }, []);

  useEffect(() => {
    const email = session?.user?.email?.trim().toLowerCase();
    if (!ENABLE_LKPD || !email) return;
    let cancelled = false;

    const sync = async () => {
      try {
        const records = await synchronizeLkpdHistory(email);
        if (!cancelled) setLkpdHistory(records);
      } catch {
        // Tetap tampilkan riwayat lokal bila cloud tidak terjangkau.
      }
    };

    void sync();
    return () => {
      cancelled = true;
    };
  }, [session?.user?.email]);

  useEffect(() => {
    const syncUser = () => {
      const savedName = localStorage.getItem("modulin_user_name");
      if (savedName) {
        setUserName(savedName);
        return;
      }
      if (session?.user?.name) {
        setUserName(session.user.name);
        return;
      }
      supabase.auth
        .getUser()
        .then(({ data }) => {
          const sbUser = data?.user;
          if (sbUser) {
            const isDemo = sbUser.email === "guru.demo@modulin.id";
            const metaName = sbUser.user_metadata?.full_name;
            setUserName(
              metaName ||
                (isDemo
                  ? "Guru Demo Modulin"
                  : sbUser.email?.split("@")[0] || "Pendidik")
            );
          }
        })
        .catch(() => {});
    };

    syncUser();
    window.addEventListener("modulin_user_updated", syncUser);
    return () => window.removeEventListener("modulin_user_updated", syncUser);
  }, [session]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const handleDownloadModulDocx = async (
    targetModule: StructuredModulAjarData,
    key = "active-modul"
  ) => {
    setExportingKey(key);
    try {
      let schoolLogo = targetModule.schoolLogo;
      if (!schoolLogo) {
        try {
          schoolLogo =
            sessionStorage.getItem("modulin_school_logo") || undefined;
        } catch {
          // ignore
        }
      }

      const res = await fetch("/api/modules/export/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ structuredData: targetModule, schoolLogo }),
      });

      if (!res.ok) throw new Error("Gagal mengekspor dokumen Word.");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (targetModule.informasiUmum.mataPelajaran || "Modul_Ajar")
        .replace(/[^a-zA-Z0-9]/g, "_")
        .substring(0, 30);
      a.download = `Modul_Ajar_${safeName}_Kelas_${targetModule.informasiUmum.kelas || "X"}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast("Dokumen Word (.docx) berhasil diunduh.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Gagal mengunduh dokumen.");
    } finally {
      setExportingKey(null);
    }
  };

  const handleDownloadLkpd = async (
    record: ModuleRecord<StructuredLkpdData>,
    key: string
  ) => {
    setExportingKey(key);
    try {
      await downloadLkpdDocx(record.data);
      showToast("Dokumen LKPD berhasil diunduh.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Gagal mengunduh dokumen LKPD."
      );
    } finally {
      setExportingKey(null);
    }
  };

  const handleEditorClick = (e: React.MouseEvent) => {
    if (!activeModule) {
      e.preventDefault();
      router.push("/create");
    }
  };

  const handleOpenLkpd = (record: ModuleRecord<StructuredLkpdData>) => {
    saveLkpdActive({
      id: record.id,
      title: record.title,
      structured: record.data,
    });
    router.push(`/lkpd/editor?lkpdId=${encodeURIComponent(record.id)}`);
  };

  const allRecentRows = useMemo<RecentDocRow[]>(() => {
    const modulRows: RecentDocRow[] = modules.map((record) => {
      const info = record.data?.informasiUmum;
      const kelasFase = [
        record.kelas ? `Kelas ${record.kelas}` : "",
        record.fase ? `Fase ${record.fase}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const instansi = info?.namaInstitusi || info?.namaPenyusun || "";
      const materi = record.materi || info?.bab || "";

      return {
        id: `modul:${record.id}`,
        rawId: record.id,
        kind: "modul",
        kindLabel: "Modul",
        title: record.mapel || record.title || "Modul Ajar",
        meta: [kelasFase, materi || instansi].filter(Boolean).join(" · ") || "Modul Ajar",
        updatedAt: record.updatedAt,
        href: `/editor?moduleId=${encodeURIComponent(record.id)}`,
        modulData: record.data,
      };
    });

    const lkpdRows: RecentDocRow[] = ENABLE_LKPD
      ? lkpdHistory.map((record) => {
          const info = record.data?.identitas;
          const kelasFase = [
            info?.kelas ? `Kelas ${info.kelas}` : "",
            info?.fase ? `Fase ${info.fase}` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return {
            id: `lkpd:${record.id}`,
            rawId: record.id,
            kind: "lkpd",
            kindLabel: "LKPD",
            title: record.title || info?.mataPelajaran || "LKPD",
            meta: [kelasFase, info?.materi].filter(Boolean).join(" · ") || "Lembar Kerja",
            updatedAt: record.updatedAt,
            href: `/lkpd/editor?lkpdId=${encodeURIComponent(record.id)}`,
            lkpdRecord: record,
          };
        })
      : [];

    const assessRows: RecentDocRow[] = assessments.map((record) => ({
      id: `assesmen:${record.id}`,
      rawId: record.id,
      kind: "assesmen",
      kindLabel: "Asesmen",
      title: record.title || "Paket Asesmen",
      meta:
        [
          record.examLabel,
          record.subject,
          record.className ? `Kelas ${record.className}` : "",
          `${record.itemCount} soal`,
        ]
          .filter(Boolean)
          .join(" · ") || "Paket Asesmen",
      updatedAt: record.updatedAt,
      href: `/assesmen/buat?paket=${encodeURIComponent(record.id)}`,
    }));

    return [...modulRows, ...lkpdRows, ...assessRows].sort(
      (a, b) => parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt)
    );
  }, [modules, lkpdHistory, assessments]);

  const filteredRecentRows = useMemo(() => {
    const list =
      activeFilter === "semua"
        ? allRecentRows
        : allRecentRows.filter((row) => row.kind === activeFilter);
    return list.slice(0, 8);
  }, [allRecentRows, activeFilter]);

  if (!mounted) return null;

  const todayDate = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const filterTabs: { id: DocFilter; label: string; count: number }[] = [
    { id: "semua", label: "Semua", count: allRecentRows.length },
    { id: "modul", label: "Modul", count: modules.length },
    ...(ENABLE_LKPD
      ? [{ id: "lkpd" as const, label: "LKPD", count: lkpdHistory.length }]
      : []),
    { id: "assesmen", label: "Asesmen", count: assessments.length },
  ];

  const emptyCtaByFilter: Record<DocFilter, { label: string; href: string }> = {
    semua: { label: "Buat Modul Ajar", href: "/create" },
    modul: { label: "Buat Modul Ajar", href: "/create" },
    lkpd: { label: "Buat LKPD", href: "/lkpd/create" },
    assesmen: { label: "Buat Asesmen", href: "/assesmen/buat" },
  };

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-4 sm:px-6 space-y-4">
      <WorkspaceTour page="dashboard" />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-md border border-[#c4ded8] bg-white px-3 py-1.5 text-[12px] font-medium text-[#1a1917] shadow-md"
        >
          <CheckCircle2 size={13} className="text-[#2a7d6e] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Ruang Kerja Padat — 1 baris judul + hitungan inline + 1 aksi utama */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#e2dbd0]">
        <div className="min-w-0">
          <h1 className="font-display text-[19px] sm:text-[21px] font-semibold tracking-tight text-[#1a1917] leading-snug truncate">
            {userName ? `Selamat datang, ${userName}` : "Ruang Kerja Modulin"}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#6b6862] tabular-nums">
            <span>{todayDate}</span>
            <span aria-hidden="true">·</span>
            <span>{modules.length} Modul</span>
            {ENABLE_LKPD && (
              <>
                <span aria-hidden="true">·</span>
                <span>{lkpdHistory.length} LKPD</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{assessments.length} Asesmen</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/create"
            data-tour="dashboard-create-primary"
            className="inline-flex h-7 items-center gap-1.5 rounded-sm bg-[#2a7d6e] px-2.5 text-[12px] font-medium text-white hover:bg-[#1f6358] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 active:scale-[0.98] transition-colors duration-100"
          >
            <Plus size={13} />
            <span>Buat Modul Ajar</span>
          </Link>
        </div>
      </div>

      {/* Meja Kerja 2 Kolom Padat */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_288px] gap-4 items-start">
        {/* Kolom Kiri (~70%): Daftar Dokumen Terbaru Terpadu */}
        <section
          aria-labelledby="recent-docs-heading"
          data-tour="dashboard-recent"
          className="min-w-0 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="recent-docs-heading"
                className="font-sans text-[12.5px] font-semibold text-[#1a1917]"
              >
                Perangkat ajar terbaru
              </h2>
              <div
                role="tablist"
                aria-label="Filter perangkat ajar"
                className="inline-flex items-center gap-0.5 rounded-sm border border-[#e2dbd0] bg-[#f4f1ea] p-0.5"
              >
                {filterTabs.map((tab) => {
                  const selected = activeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveFilter(tab.id)}
                      className={`inline-flex h-6 items-center gap-1 rounded-xs px-2 text-[11px] transition-colors duration-100 cursor-pointer ${
                        selected
                          ? "bg-white text-[#1a1917] font-semibold border border-[#e2dbd0]"
                          : "text-[#5c5852] hover:text-[#1a1917] font-medium border border-transparent"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="text-[10px] tabular-nums text-[#8a847a]">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Link
              href="/riwayat"
              className="text-[11.5px] font-medium text-[#2a7d6e] hover:underline"
            >
              Semua riwayat
            </Link>
          </div>

          {filteredRecentRows.length === 0 ? (
            <div className="rounded-md border border-[#e2dbd0] bg-white px-5 py-8 text-center">
              <p className="text-[13.5px] font-medium text-[#1a1917]">
                Belum ada{" "}
                {activeFilter === "semua"
                  ? "perangkat ajar"
                  : filterTabs.find((t) => t.id === activeFilter)?.label}{" "}
                yang tersimpan.
              </p>
              <p className="mt-1 text-[12px] text-[#6b6862]">
                Dokumen yang kamu susun otomatis muncul di meja kerja ini.
              </p>
              <Link
                href={emptyCtaByFilter[activeFilter].href}
                className="mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-sm bg-[#2a7d6e] px-3 text-[12.5px] font-medium text-white hover:bg-[#1f6358] transition-colors duration-100"
              >
                <Plus size={13} />
                <span>{emptyCtaByFilter[activeFilter].label}</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-[#e2dbd0] bg-white divide-y divide-[#ebe5db]">
              {filteredRecentRows.map((row) => {
                const isExportingRow = exportingKey === row.id;
                return (
                  <div
                    key={row.id}
                    className="group flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#faf8f4] transition-colors duration-100"
                  >
                    {row.lkpdRecord ? (
                      <button
                        type="button"
                        onClick={() => handleOpenLkpd(row.lkpdRecord!)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#ebe5db] bg-[#faf8f4] text-[#2a7d6e]">
                          <BookOpen size={13} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[12.5px] font-medium text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors">
                              {row.title}
                            </span>
                            <span className="shrink-0 rounded-xs bg-[#f4f1ea] px-1.5 py-0.5 text-[10px] font-medium text-[#5c5852]">
                              {row.kindLabel}
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-[#6b6862]">
                            {row.meta}
                          </span>
                        </span>
                      </button>
                    ) : (
                      <Link
                        href={row.href}
                        className="flex min-w-0 flex-1 items-center gap-2.5"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#ebe5db] bg-[#faf8f4] text-[#2a7d6e]">
                          {row.kind === "modul" ? (
                            <FileText size={13} />
                          ) : (
                            <ClipboardList size={13} />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[12.5px] font-medium text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors">
                              {row.title}
                            </span>
                            <span className="shrink-0 rounded-xs bg-[#f4f1ea] px-1.5 py-0.5 text-[10px] font-medium text-[#5c5852]">
                              {row.kindLabel}
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-[#6b6862]">
                            {row.meta}
                          </span>
                        </span>
                      </Link>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline text-[11.5px] text-[#8a847a] tabular-nums whitespace-nowrap">
                        {formatShortDate(row.updatedAt)}
                      </span>
                      {(row.modulData || row.lkpdRecord) && (
                        <button
                          type="button"
                          disabled={exportingKey !== null}
                          onClick={() => {
                            if (row.modulData) {
                              void handleDownloadModulDocx(row.modulData, row.id);
                            } else if (row.lkpdRecord) {
                              void handleDownloadLkpd(row.lkpdRecord, row.id);
                            }
                          }}
                          title="Unduh Word (.docx)"
                          aria-label={`Unduh Word ${row.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-transparent text-[#6b6862] hover:border-[#e2dbd0] hover:bg-white hover:text-[#1a1917] disabled:opacity-40 transition-colors duration-100 cursor-pointer"
                        >
                          {isExportingRow ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Download size={13} />
                          )}
                        </button>
                      )}
                      {row.lkpdRecord ? (
                        <button
                          type="button"
                          onClick={() => handleOpenLkpd(row.lkpdRecord!)}
                          aria-label={`Buka ${row.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-[#8a847a] group-hover:text-[#2a7d6e] transition-colors cursor-pointer"
                        >
                          <ArrowUpRight size={14} />
                        </button>
                      ) : (
                        <Link
                          href={row.href}
                          aria-label={`Buka ${row.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-[#8a847a] group-hover:text-[#2a7d6e] transition-colors"
                        >
                          <ArrowUpRight size={14} />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Kolom Kanan (~30%): Lanjutkan Terakhir + Pintasan Buat Cepat */}
        <aside className="space-y-3.5">
          {/* Panel 1: Lanjutkan Terakhir */}
          <section
            aria-labelledby="resume-heading"
            data-tour="dashboard-resume"
            className="rounded-md border border-[#e2dbd0] bg-white p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="resume-heading"
                className="font-sans text-[11.5px] font-semibold text-[#6b6862]"
              >
                Lanjutkan terakhir
              </h2>
              {activeModule && (
                <span className="rounded-xs bg-[#e6f3f0] px-1.5 py-0.5 text-[10px] font-medium text-[#1f6358]">
                  Aktif
                </span>
              )}
            </div>

            {activeModule ? (
              <>
                <p className="mt-1.5 font-display text-[16.5px] font-semibold leading-snug text-[#1a1917]">
                  {activeModule.informasiUmum.mataPelajaran
                    ? `Modul Ajar ${activeModule.informasiUmum.mataPelajaran}`
                    : moduleTitle}
                </p>
                <p className="mt-0.5 text-[11.5px] text-[#6b6862]">
                  {activeModule.modelPembelajaran?.namaModel ||
                    "Kurikulum Merdeka"}{" "}
                  · Kelas {activeModule.informasiUmum.kelas || "-"} · Fase{" "}
                  {activeModule.informasiUmum.fase || "-"}
                </p>

                <dl className="mt-2.5 pt-2.5 border-t border-[#ebe5db] space-y-1 text-[11.5px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#8a847a] shrink-0">Instansi</dt>
                    <dd className="text-[#2a2926] text-right truncate">
                      {activeModule.informasiUmum.namaInstitusi || "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#8a847a] shrink-0">Alokasi</dt>
                    <dd className="text-[#2a2926] text-right truncate">
                      {activeModule.informasiUmum.alokasiWaktu || "—"}
                    </dd>
                  </div>
                  {activeModule.materiAlatBahan?.materiUtama && (
                    <div className="pt-0.5">
                      <dt className="text-[#8a847a]">Materi pokok</dt>
                      <dd className="mt-0.5 text-[#2a2926] line-clamp-2 leading-relaxed">
                        {activeModule.materiAlatBahan.materiUtama}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <Link
                    href="/editor?active=1"
                    onClick={handleEditorClick}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-sm bg-[#2a7d6e] px-2 text-[11.5px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.98] transition-colors duration-100"
                  >
                    <span>Buka Editor</span>
                    <ArrowRight size={12} />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadModulDocx(activeModule, "active-modul")
                    }
                    disabled={exportingKey !== null}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#1a1917] hover:bg-[#f2ede3] active:scale-[0.98] disabled:opacity-50 transition-colors duration-100 cursor-pointer"
                  >
                    {exportingKey === "active-modul" ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Download size={12} className="text-[#5c5852]" />
                    )}
                    <span>Unduh Word</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-2.5">
                <p className="text-[12.5px] text-[#5c5852] leading-relaxed">
                  Belum ada draf modul yang sedang dibuka. Mulai susun modul
                  ajar 10 komponen dan sunting langsung di lembar A4.
                </p>
                <Link
                  href="/create"
                  className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-sm bg-[#2a7d6e] px-3 text-[12.5px] font-medium text-white hover:bg-[#1f6358] transition-colors duration-100"
                >
                  <Plus size={13} />
                  <span>Mulai Buat Modul</span>
                </Link>
              </div>
            )}
          </section>

          {/* Panel 2: Pintasan Buat Perangkat + Penjelasan Istilah untuk Guru */}
          <section
            aria-labelledby="shortcuts-heading"
            data-tour="dashboard-shortcuts"
            className="rounded-md border border-[#e2dbd0] bg-white"
          >
            <div className="flex items-center justify-between gap-2 rounded-t-md border-b border-[#ebe5db] bg-[#faf8f4] px-3.5 py-2">
              <h2
                id="shortcuts-heading"
                className="font-sans text-[11.5px] font-semibold text-[#5c5852]"
              >
                Buat perangkat baru
              </h2>
              <FieldInfoTip
                label="Jenis perangkat ajar Modulin"
                align="right"
                text="Alur disarankan: susun Modul Ajar sebagai rencana mengajar, turunkan menjadi LKPD untuk lembar tugas siswa, lalu buat Paket Asesmen untuk ulangan (PH, UTS, UAS)."
              />
            </div>

            <div className="divide-y divide-[#ebe5db]">
              <div className="group flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-[#faf8f4] transition-colors duration-100">
                <Link href="/create" className="flex items-start gap-2.5 min-w-0 flex-1">
                  <FileText size={14} className="mt-0.5 text-[#2a7d6e] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors">
                      Modul Ajar{" "}
                      <span className="font-normal text-[11px] text-[#7c776e]">
                        (RPP Kurikulum Merdeka)
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6b6862] leading-snug">
                      Rencana mengajar lengkap 10 komponen: tujuan, langkah kegiatan, rubrik, dan pengesahan.
                    </p>
                  </div>
                </Link>
                <div className="flex items-center gap-1 pt-0.5 shrink-0">
                  <FieldInfoTip
                    label="Modul Ajar"
                    align="right"
                    text="Acuan mengajar guru untuk satu bab/topik sesuai standar BSKAP Kurikulum Merdeka. Langsung dapat disunting di lembar A4 dan diekspor ke Word (.docx)."
                  />
                  <Link href="/create" aria-label="Buat Modul Ajar" className="text-[#9c968b] group-hover:text-[#2a7d6e]">
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>

              {ENABLE_LKPD && (
                <div className="group flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-[#faf8f4] transition-colors duration-100">
                  <Link href="/lkpd/create" className="flex items-start gap-2.5 min-w-0 flex-1">
                    <BookOpen size={14} className="mt-0.5 text-[#2a7d6e] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors">
                        LKPD{" "}
                        <span className="font-normal text-[11px] text-[#7c776e]">
                          (Lembar Kerja Peserta Didik)
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6b6862] leading-snug">
                        Lembar tugas, latihan, atau praktikum siswa — bisa mandiri atau diturunkan dari Modul.
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1 pt-0.5 shrink-0">
                    <FieldInfoTip
                      label="LKPD"
                      align="right"
                      text="LKPD = Lembar Kerja Peserta Didik. Dibagikan ke siswa berisi materi ringkas, langkah kerja/soal latihan, refleksi, dan rubrik penilaian."
                    />
                    <Link href="/lkpd/create" aria-label="Buat LKPD" className="text-[#9c968b] group-hover:text-[#2a7d6e]">
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              )}

              <div className="group flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-[#faf8f4] transition-colors duration-100">
                <Link href="/assesmen/buat" className="flex items-start gap-2.5 min-w-0 flex-1">
                  <ClipboardList size={14} className="mt-0.5 text-[#2a7d6e] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#1a1917] group-hover:text-[#2a7d6e] transition-colors">
                      Asesmen{" "}
                      <span className="font-normal text-[11px] text-[#7c776e]">
                        (Soal PH, UTS, UAS)
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6b6862] leading-snug">
                      Kumpulan soal evaluasi (PG, isian/jodoh, esai) lengkap dengan kisi-kisi, kunci, dan skor.
                    </p>
                  </div>
                </Link>
                <div className="flex items-center gap-1 pt-0.5 shrink-0">
                  <FieldInfoTip
                    label="Paket Asesmen"
                    align="right"
                    text="Asesmen digunakan untuk mengukur capaian belajar lewat Penilaian Harian (PH), UTS, atau UAS beserta kisi-kisi soal dan pedoman penskoran."
                  />
                  <Link href="/assesmen/buat" aria-label="Buat Paket Asesmen" className="text-[#9c968b] group-hover:text-[#2a7d6e]">
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-b-md border-t border-[#ebe5db] bg-[#faf8f4] px-3.5 py-2">
              <Link
                href="/assesmen/sumber"
                className="flex min-w-0 flex-1 items-center gap-2 text-[11.5px] font-medium text-[#5c5852] hover:text-[#1a1917] transition-colors"
              >
                <FolderOpen size={13} className="text-[#6b6862] shrink-0" />
                <span className="truncate">Bank Sumber Materi</span>
              </Link>
              <div className="flex items-center gap-1 shrink-0">
                <FieldInfoTip
                  label="Bank Sumber Materi"
                  align="right"
                  text="Kumpulan Modul Ajar, LKPD, dan dokumen acuan milikmu yang dipakai sebagai bahan dasar agar soal asesmen sesuai materi yang diajarkan."
                />
                <Link href="/assesmen/sumber" aria-label="Buka Bank Sumber Materi" className="text-[#8a847a] hover:text-[#1a1917]">
                  <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
