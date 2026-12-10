"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  Check,
  Cloud,
  Download,
  Eye,
  FileText,
  Loader2,
  PenSquare,
  Plus,
  Printer,
} from "lucide-react";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import { ENABLE_LKPD } from "@/constants/features";
import {
  buildLkpdRecord,
  buildLkpdTitle,
  clearLkpdDeletedId,
  createRecordId,
  deleteLkpdHistory,
  loadLkpdActive,
  loadLkpdHistory,
  markLkpdEdited,
  saveLkpdActive,
  saveLkpdActiveStructured,
  setLkpdSyncPending,
  upsertLkpdHistory,
} from "@/lib/lkpd/storage";
import { downloadLkpdDocx } from "@/lib/lkpd/download";
import {
  deleteCloudLkpdRecord,
  pushAndStoreCloudLkpdRecord,
  synchronizeLkpdHistory,
} from "@/lib/lkpd/cloud-client";
import { loadModuleRecords } from "@/lib/storage/history";
import LkpdEditorPanel from "@/components/lkpd/LkpdEditorPanel";
import LkpdPreview from "@/components/lkpd/LkpdPreview";
import LkpdHistoryList from "@/components/lkpd/LkpdHistoryList";

type SaveStatus = "idle" | "saving" | "saved";
type CloudStatus = "idle" | "syncing" | "saved" | "offline" | "error";
type MobileView = "edit" | "preview";

function formatClock(date: Date): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function EditorClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status: sessionStatus } = useSession();
  const cloudEmail = session?.user?.email?.trim().toLowerCase() || "";
  const isCloudAuthenticated = sessionStatus === "authenticated" && Boolean(cloudEmail);
  const showHistory = searchParams.get("history") === "1";
  const requestedRecordId = searchParams.get("recordId");

  const [initial] = useState(() => loadLkpdActive());
  const [data, setData] = useState<StructuredLkpdData | null>(
    initial?.structured ?? null
  );
  const [recordId, setRecordId] = useState(initial?.id ?? "");
  const [status, setStatus] = useState<SaveStatus>(
    initial ? "saved" : "idle"
  );
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>("edit");
  const [activeTabLabel, setActiveTabLabel] = useState("Identitas");
  const [isExporting, setIsExporting] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>("idle");
  const [exportError, setExportError] = useState<string | null>(null);
  const [history, setHistory] = useState(() => loadLkpdHistory());
  const cloudSyncLockRef = useRef(false);
  const cloudSaveTimerRef = useRef<number | null>(null);

  const lastSavedRef = useRef<string>(
    initial ? JSON.stringify(initial.structured) : ""
  );

  const sourceRecord = data?.sumberModulId
    ? loadModuleRecords().find((record) => record.id === data.sumberModulId) ??
      null
    : null;

  useEffect(() => {
    if (!initial && !data && !showHistory && !requestedRecordId) {
      router.replace("/lkpd/create");
    }
  }, [data, initial, requestedRecordId, router, showHistory]);

  const uploadCloudRecord = useCallback(
    async (record: ModuleRecord<StructuredLkpdData>) => {
      if (!isCloudAuthenticated || !cloudEmail) return null;
      setCloudStatus("syncing");
      try {
        const saved = await pushAndStoreCloudLkpdRecord(record, cloudEmail);
        setHistory(loadLkpdHistory());
        setCloudStatus("saved");
        return saved;
      } catch {
        setLkpdSyncPending(record.id, true);
        setHistory(loadLkpdHistory());
        setCloudStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
        return null;
      }
    },
    [cloudEmail, isCloudAuthenticated],
  );

  const queueCloudRecord = useCallback(
    (record: ModuleRecord<StructuredLkpdData>) => {
      if (!isCloudAuthenticated) return;
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      cloudSaveTimerRef.current = window.setTimeout(() => {
        cloudSaveTimerRef.current = null;
        void uploadCloudRecord(record);
      }, 1200);
    },
    [isCloudAuthenticated, uploadCloudRecord],
  );

  const persist = useCallback(
    (next: StructuredLkpdData, id: string) => {
      const previousRecord = loadLkpdHistory().find((item) => item.id === id);
      const ownerConflict = Boolean(
        isCloudAuthenticated &&
        previousRecord?.cloudOwnerEmail &&
        previousRecord.cloudOwnerEmail.toLowerCase() !== cloudEmail,
      );
      const targetId = ownerConflict ? createRecordId() : id;
      const nextData = targetId === id ? next : { ...next, id: targetId };
      if (targetId !== id) {
        setData(nextData);
        setRecordId(targetId);
      }
      const record = {
        ...buildLkpdRecord(nextData, targetId),
        cloudOwnerEmail: cloudEmail || undefined,
        pendingSync: isCloudAuthenticated,
      };
      saveLkpdActiveStructured(nextData);
      saveLkpdActive({
        id: targetId,
        title: buildLkpdTitle(nextData),
        structured: nextData,
      });
      markLkpdEdited();
      upsertLkpdHistory(record);
      setHistory(loadLkpdHistory());
      setStatus("saved");
      setSavedAt(new Date());
      if (isCloudAuthenticated) queueCloudRecord(record);
    },
    [cloudEmail, isCloudAuthenticated, queueCloudRecord]
  );

  /* -------------------------------------------------------
   * Autosave (debounce 800 ms)
   * ----------------------------------------------------- */
  useEffect(() => {
    if (!data || !recordId) return;

    const serialized = JSON.stringify(data);
    if (serialized === lastSavedRef.current) return;

    const timer = window.setTimeout(() => {
      persist(data, recordId);
      lastSavedRef.current = serialized;
    }, 800);

    return () => window.clearTimeout(timer);
  }, [data, recordId, persist]);

  useEffect(() => {
    if (!isCloudAuthenticated || !cloudEmail) return;
    let cancelled = false;

    const sync = async () => {
      if (cloudSyncLockRef.current) return;
      cloudSyncLockRef.current = true;
      setCloudStatus("syncing");
      try {
        const records = await synchronizeLkpdHistory(cloudEmail);
        if (!cancelled) {
          setHistory(records);
          setCloudStatus("saved");
        }
      } catch {
        if (!cancelled) {
          setHistory(loadLkpdHistory());
          setCloudStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
        }
      } finally {
        cloudSyncLockRef.current = false;
      }
    };

    void sync();
    window.addEventListener("online", sync);
    return () => {
      cancelled = true;
      window.removeEventListener("online", sync);
    };
  }, [cloudEmail, isCloudAuthenticated]);

  useEffect(() => () => {
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
  }, []);

  const handleChange = (next: StructuredLkpdData) => {
    setData(next);
    const serialized = JSON.stringify(next);
    setStatus(
      serialized === lastSavedRef.current ? "saved" : "saving"
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!data || isExporting) return;

    setIsExporting(true);
    setExportError(null);

    try {
      await downloadLkpdDocx(data);
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Terjadi kendala saat mengunduh dokumen Word.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenHistory = useCallback((record: ModuleRecord<StructuredLkpdData>) => {
    saveLkpdActive({
      id: record.id,
      title: record.title,
      structured: record.data,
    });
    setData(record.data);
    setRecordId(record.id);
    setStatus("saved");
    lastSavedRef.current = JSON.stringify(record.data);
    router.replace("/lkpd/editor");
  }, [router]);

  useEffect(() => {
    if (!requestedRecordId) return;
    const record = history.find((item) => item.id === requestedRecordId) ??
      loadLkpdHistory().find((item) => item.id === requestedRecordId);
    if (record) handleOpenHistory(record);
  }, [handleOpenHistory, history, requestedRecordId]);

  const handleDuplicateHistory = (
    record: ModuleRecord<StructuredLkpdData>,
  ) => {
    const duplicate = {
      ...buildLkpdRecord({
        ...record.data,
        id: undefined,
        createdAt: new Date().toISOString(),
      }),
      cloudOwnerEmail: cloudEmail || undefined,
      pendingSync: isCloudAuthenticated,
    };
    upsertLkpdHistory(duplicate);
    setHistory(loadLkpdHistory());
    handleOpenHistory(duplicate);
    if (isCloudAuthenticated) queueCloudRecord(duplicate);
  };

  const handleDeleteHistory = async (id: string) => {
    setHistory(deleteLkpdHistory(id));
    if (!isCloudAuthenticated) return;
    try {
      await deleteCloudLkpdRecord(id);
      clearLkpdDeletedId(id);
      setCloudStatus("saved");
    } catch {
      setCloudStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
    }
  };

  const handleDownloadHistory = async (
    record: ModuleRecord<StructuredLkpdData>,
  ) => {
    setIsExporting(true);
    setExportError(null);
    try {
      await downloadLkpdDocx(record.data);
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Terjadi kendala saat mengunduh dokumen Word.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleManualSave = () => {
    if (!data || !recordId) return;
    setStatus("saving");
    persist(data, recordId);
    lastSavedRef.current = JSON.stringify(data);
  };

  const handleCloudSave = async () => {
    if (!data || !recordId || !isCloudAuthenticated || !cloudEmail) return;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }

    const previousRecord = loadLkpdHistory().find((item) => item.id === recordId);
    const targetId =
      previousRecord?.cloudOwnerEmail &&
      previousRecord.cloudOwnerEmail.toLowerCase() !== cloudEmail
        ? createRecordId()
        : recordId;
    const nextData = targetId === recordId ? data : { ...data, id: targetId };
    if (targetId !== recordId) {
      setData(nextData);
      setRecordId(targetId);
      saveLkpdActive({ id: targetId, title: buildLkpdTitle(nextData), structured: nextData });
    }
    const record = {
      ...buildLkpdRecord(nextData, targetId),
      cloudOwnerEmail: cloudEmail,
      pendingSync: true,
    };
    upsertLkpdHistory(record);
    setHistory(loadLkpdHistory());
    await uploadCloudRecord(record);
  };

  const cloudStatusLabel =
    cloudStatus === "syncing"
      ? "Menyinkronkan..."
      : cloudStatus === "saved"
        ? "Tersimpan di cloud"
        : cloudStatus === "offline"
          ? "Menunggu koneksi untuk sinkronisasi"
          : cloudStatus === "error"
            ? "Sinkronisasi tertunda"
            : "Cloud belum disinkronkan";

  if (!ENABLE_LKPD) {
    return (
      <div className="max-w-xl mx-auto px-4 py-[80px]">
        <div className="rounded-md border border-[#e2dbd0] bg-[#faf8f4] p-5 text-[13.5px] text-[#444340]">
          Fitur LKPD belum diaktifkan. Setel{" "}
          <code>NEXT_PUBLIC_ENABLE_LKPD=true</code> untuk membukanya.
        </div>
      </div>
    );
  }

  if (showHistory) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/dashboard"
              className="mb-3 inline-flex items-center gap-2 text-[13px] font-medium text-[#6b6862] hover:text-[#1a1917]"
            >
              <ArrowLeft size={15} />
              Kembali ke Dashboard
            </Link>
            <h1 className="font-display text-[28px] font-bold text-[#1a1917]">
              Semua LKPD
            </h1>
            <p className="mt-1 text-[12px] text-[#6b6862]" role="status">
              {cloudStatusLabel}
            </p>
          </div>
          <Link
            href="/lkpd/create"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#2a7d6e] px-3.5 text-[13px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.97] transition-colors duration-100"
          >
            <Plus size={14} />
            Buat LKPD Baru
          </Link>
        </div>
        {exportError ? (
          <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700" role="alert">
            {exportError}
          </p>
        ) : null}
        <LkpdHistoryList
          items={history}
          onOpen={handleOpenHistory}
          onDuplicate={handleDuplicateHistory}
          onDelete={handleDeleteHistory}
          onDownload={handleDownloadHistory}
        />
      </div>
    );
  }

  if (!data) return null;

  const title = buildLkpdTitle(data);

  return (
    <div className="max-w-[1500px] mx-auto w-full px-4 py-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 mb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-[#6b6862] hover:text-[#1a1917] transition-colors text-[13px] font-medium"
            >
              <ArrowLeft size={15} />
              Kembali ke Dashboard
            </Link>
            <Link
              href="/lkpd/editor?history=1"
              className="text-[12px] font-medium text-[#2a7d6e] hover:underline"
            >
              Semua LKPD
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#6b6862] mr-1"
              aria-live="polite"
            >
              {status === "saving" ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  Menyimpan...
                </>
              ) : status === "saved" && savedAt ? (
                <>
                  <Check size={12} className="text-[#3d8b5a]" />
                  Tersimpan {formatClock(savedAt)}
                </>
              ) : (
                "Belum ada perubahan"
              )}
            </span>

            <span className="hidden md:inline text-[11px] text-[#6b6862]" role="status">
              {cloudStatusLabel}
            </span>

            <button
              type="button"
              onClick={handleManualSave}
              className="h-9 px-3 rounded-md border border-[#e2dbd0] bg-white text-[#1a1917] text-[12px] font-medium hover:bg-[#f5f0e6] transition-colors cursor-pointer"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={handleCloudSave}
              disabled={!isCloudAuthenticated || cloudStatus === "syncing"}
              title={
                isCloudAuthenticated
                  ? "Simpan LKPD ke akun cloud Anda"
                  : sessionStatus === "loading"
                    ? "Memeriksa sesi masuk..."
                    : "Masuk untuk menyimpan LKPD ke cloud"
              }
              className="h-9 px-3 rounded-md border border-[#b8c9c5] bg-[#e6f3f0] text-[#256c60] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#d8ebe6] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {cloudStatus === "syncing" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Cloud size={14} />
              )}
              Simpan ke Cloud
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isExporting}
              className="h-9 px-3 rounded-md border border-[#e2dbd0] bg-white text-[#1a1917] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#f5f0e6] disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer"
            >
              {isExporting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              {isExporting ? "Menyiapkan..." : "Ekspor Word"}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-3 rounded-md bg-[#2a7d6e] text-white text-[12px] font-medium hover:bg-[#1f6358] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} />
              Cetak
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-[26px] sm:text-[30px] font-bold text-[#1a1917] tracking-[-0.5px]">
              {title}
            </h1>
            <p className="text-[12px] text-[#6b6862]">
              {data.identitas.mataPelajaran} · Kelas {data.identitas.kelas} ·
              Fase {data.identitas.fase} · {data.aktivitas.length} aktivitas
            </p>
            {data.sumberModulId ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[#b8c9c5] bg-[#e6f3f0] px-3 py-2 text-[11px] text-[#2a7d6e]">
                <span>
                  Diturunkan dari: {sourceRecord?.title || "Modul sumber tidak ditemukan"}
                </span>
                <Link
                  href="/lkpd/create?source=module"
                  className="font-semibold underline underline-offset-2"
                >
                  Ganti modul
                </Link>
              </div>
            ) : null}
          </div>
          <Link
            href="/lkpd/create"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#2a7d6e] hover:underline"
          >
            <Plus size={14} />
            Buat LKPD Baru
          </Link>
        </div>
      </div>

      {exportError ? (
        <p
          className="no-print mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700"
          role="alert"
        >
          {exportError}
        </p>
      ) : null}

      {/* Tab mobile */}
      <div className="no-print lg:hidden mb-4">
        <div
          className="inline-flex rounded-sm border border-[#e2dbd0] bg-[#f0ebe0] p-0.5"
          role="tablist"
          aria-label="Tampilan editor"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "edit"}
            onClick={() => setMobileView("edit")}
            className={`flex items-center gap-1.5 px-4 h-9 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
              mobileView === "edit"
                ? "bg-white text-[#1a1917] shadow-sm border border-[#e2dbd0]"
                : "text-[#6b6862]"
            }`}
          >
            <PenSquare size={14} />
            Edit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "preview"}
            onClick={() => setMobileView("preview")}
            className={`flex items-center gap-1.5 px-4 h-9 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
              mobileView === "preview"
                ? "bg-white text-[#1a1917] shadow-sm border border-[#e2dbd0]"
                : "text-[#6b6862]"
            }`}
          >
            <Eye size={14} />
            Pratinjau
          </button>
        </div>
      </div>

      <div className="lkpd-editor-layout grid grid-cols-1 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] gap-5 lg:gap-6 items-start">
        {/* Panel edit */}
        <div
          className={`${
            mobileView === "edit" ? "block" : "hidden"
          } lg:block no-print`}
        >
          <LkpdEditorPanel
            data={data}
            onChange={handleChange}
            onTabChange={setActiveTabLabel}
          />
          <div className="mt-3 rounded-md bg-[#fef8e8] border-l-[3px] border-[#d4940a] px-3 py-2 text-[11px] text-[#444340] flex gap-2">
            <FileText size={14} className="text-[#d4940a] shrink-0 mt-0.5" />
            <p>
              Perubahan tersimpan otomatis di perangkat ini. Tab aktif:{" "}
              <strong className="font-semibold">{activeTabLabel}</strong>.
            </p>
          </div>
        </div>

        {/* Pratinjau */}
        <div
          className={`${
            mobileView === "preview" ? "block" : "hidden"
          } lg:block`}
        >
          <div className="lg:sticky lg:top-[80px]">
            <div className="rounded-md border border-[#e2dbd0] bg-[#e8e1d3] p-3 sm:p-4 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto print:border-0 print:bg-white print:p-0 print:shadow-none print:max-h-none print:overflow-visible">
              <div className="mx-auto max-w-[210mm] bg-white shadow-sm print:max-w-none print:shadow-none">
                <LkpdPreview data={data} />
              </div>
            </div>
            <p className="no-print mt-2 text-[11px] text-[#908c84] text-center">
              Pratinjau A4. Hasil cetak mengikuti pengaturan margin browser.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
