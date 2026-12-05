"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, ClipboardList, Plus } from "lucide-react";
import type { StructuredModulAjarData } from "@/types/modul";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import type { AssessmentHistoryRecord } from "@/lib/assesmen/history";
import { fetchCloudLkpdHistory } from "@/lib/lkpd/cloud-client";
import { loadLkpdHistory, mergeLkpdHistory } from "@/lib/lkpd/storage";
import { loadAssessmentHistory } from "@/lib/assesmen/history";
import { loadModuleRecords, mergeModuleRecords, moduleRecordFromCloud } from "@/lib/storage/history";

function dateLabel(value: string) {
  if (!value) return "Tanggal belum tersedia";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tanggal belum tersedia" :
    date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function EmptyCard({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="group flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-surface-dark-soft bg-surface-dark-elevated px-5 py-8 text-center transition hover:border-primary hover:bg-surface-dark-soft/40">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-dark-soft bg-surface-dark text-primary transition group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
        <Plus size={23} />
      </span>
      <span className="text-sm font-semibold text-on-dark group-hover:text-primary">{label}</span>
    </Link>
  );
}

export default function HistoryDashboard() {
  const [modules, setModules] = useState<ModuleRecord<StructuredModulAjarData>[]>([]);
  const [lkpds, setLkpds] = useState<ModuleRecord<StructuredLkpdData>[]>([]);
  const [assessments, setAssessments] = useState<AssessmentHistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const localModules = loadModuleRecords();
    const localLkpds = loadLkpdHistory();
    setModules(localModules);
    setLkpds(localLkpds);
    setAssessments(loadAssessmentHistory());
    setLoaded(true);

    fetch("/api/modules", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (!active || !Array.isArray(result?.data)) return;
        const cloudModules = result.data
          .map(moduleRecordFromCloud)
          .filter((record: ModuleRecord<StructuredModulAjarData> | null): record is ModuleRecord<StructuredModulAjarData> => record !== null);
        setModules(mergeModuleRecords(localModules, cloudModules));
      })
      .catch(() => {});

    fetchCloudLkpdHistory()
      .then((cloudLkpds) => {
        if (active) setLkpds(mergeLkpdHistory(localLkpds, cloudLkpds));
      })
      .catch(() => {});

    const refreshAssessments = () => setAssessments(loadAssessmentHistory());
    window.addEventListener("modulin_assesmen_history_updated", refreshAssessments);
    window.addEventListener("storage", refreshAssessments);
    return () => {
      active = false;
      window.removeEventListener("modulin_assesmen_history_updated", refreshAssessments);
      window.removeEventListener("storage", refreshAssessments);
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-9 px-4 py-8 sm:px-6">
      <header className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">Modulin</p>
          <h1 className="text-3xl font-bold text-on-dark">Riwayat anda</h1>
          <p className="mt-2 text-sm text-on-dark-soft">Semua Modul, LKPD, dan asesmen yang pernah kamu buat.</p>
        </div>
      </header>

      <section aria-labelledby="module-history-title" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="module-history-title" className="flex items-center gap-2 text-xl font-semibold text-on-dark"><BookOpen size={19} className="text-primary" />Riwayat Modul</h2>
          {modules.length > 0 && <Link href="/create" className="text-xs font-semibold text-primary hover:underline">+ Buat Modul</Link>}
        </div>
        {!loaded ? <p className="rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-6 text-sm text-on-dark-soft">Memuat riwayat Modul...</p> : modules.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((record) => <Link key={record.id} href={`/editor?moduleId=${encodeURIComponent(record.id)}`} className="group rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-5 text-left transition hover:border-primary hover:shadow-lg">
            <span className="text-xs font-medium text-primary">{record.kelas ? `Kelas ${record.kelas}` : "Semua Kelas"}{record.fase ? ` · Fase ${record.fase}` : ""}</span>
            <span className="mt-1 block text-lg font-semibold text-on-dark group-hover:text-primary">{record.mapel || record.title || "Modul tanpa judul"}</span>
            <span className="mt-2 block text-sm text-on-dark-soft">{record.data?.informasiUmum?.namaPenyusun || "Modul Ajar"}</span>
            <span className="mt-3 block text-[11px] text-muted-soft">Diperbarui {dateLabel(record.updatedAt)}</span>
          </Link>)}
        </div> : <EmptyCard href="/create" label="Buat Modul" />}
      </section>

      <section aria-labelledby="lkpd-history-title" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="lkpd-history-title" className="flex items-center gap-2 text-xl font-semibold text-on-dark"><BookOpen size={19} className="text-primary" />Riwayat LKPD</h2>
          {lkpds.length > 0 && <Link href="/lkpd/create" className="text-xs font-semibold text-primary hover:underline">+ Buat LKPD</Link>}
        </div>
        {!loaded ? <p className="rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-6 text-sm text-on-dark-soft">Memuat riwayat LKPD...</p> : lkpds.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lkpds.map((record) => <Link key={record.id} href={`/lkpd/editor?recordId=${encodeURIComponent(record.id)}`} className="group rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-5 transition hover:border-primary hover:shadow-lg">
            <span className="text-xs font-medium text-primary">{record.data.identitas.kelas ? `Kelas ${record.data.identitas.kelas}` : "Semua Kelas"}{record.data.identitas.fase ? ` · Fase ${record.data.identitas.fase}` : ""}</span>
            <span className="mt-1 block text-lg font-semibold text-on-dark group-hover:text-primary">{record.data.identitas.mataPelajaran || record.title || "LKPD tanpa judul"}</span>
            <span className="mt-2 block text-sm text-on-dark-soft line-clamp-2">{record.data.identitas.materi || "Lembar Kerja Peserta Didik"}</span>
            <span className="mt-3 block text-[11px] text-muted-soft">Diperbarui {dateLabel(record.updatedAt)}</span>
          </Link>)}
        </div> : <EmptyCard href="/lkpd/create" label="Buat LKPD" />}
      </section>

      <section aria-labelledby="assessment-history-title" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="assessment-history-title" className="flex items-center gap-2 text-xl font-semibold text-on-dark"><ClipboardList size={19} className="text-primary" />Riwayat Asesmen</h2>
          {assessments.length > 0 && <Link href="/assesmen/buat" className="text-xs font-semibold text-primary hover:underline">+ Buat Asesmen</Link>}
        </div>
        {!loaded ? <p className="rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-6 text-sm text-on-dark-soft">Memuat riwayat asesmen...</p> : assessments.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assessments.map((record) => <article key={record.id} className="rounded-xl border border-surface-dark-soft bg-surface-dark-elevated p-5">
            <div className="flex items-start justify-between gap-3"><span className="text-xs font-medium text-primary">{record.examLabel || "Asesmen"}</span><span className="rounded-full bg-surface-dark px-2 py-1 text-[10px] font-semibold text-on-dark-soft">{record.status === "APPROVED" ? "Disetujui" : record.status === "NEEDS_REVIEW" ? "Perlu ditinjau" : "Draf"}</span></div>
            <h3 className="mt-2 text-lg font-semibold text-on-dark">{record.title}</h3>
            <p className="mt-2 text-sm text-on-dark-soft">{[record.subject, record.className ? `Kelas ${record.className}` : ""].filter(Boolean).join(" · ") || "Mata pelajaran belum dicatat"}</p>
            <p className="mt-3 text-[11px] text-muted-soft">{record.itemCount} soal · {dateLabel(record.updatedAt)}</p>
          </article>)}
        </div> : <EmptyCard href="/assesmen/buat" label="Buat Asesmen" />}
      </section>
    </div>
  );
}
