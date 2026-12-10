"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert,
  ClipboardCheck, GraduationCap, LockKeyhole, Plus, Search,
  ShieldCheck, Trash2, X,
} from "lucide-react";
import { loadModuleRecords, mergeModuleRecords, moduleRecordFromCloud } from "@/lib/storage/history";
import { fetchCloudLkpdHistory } from "@/lib/lkpd/cloud-client";
import { loadLkpdHistory, mergeLkpdHistory } from "@/lib/lkpd/storage";
import {
  buildSourceContentText,
  extractSourceSectionsFromLkpd,
  extractSourceSectionsFromModul,
} from "@/lib/assesmen/source-extractor";
import type { StructuredModulAjarData } from "@/types/modul";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import type { AssessmentSourceSection } from "@/types/assesmen";
import AssessmentGenerationReview from "./GenerationReview";

type ExamKind = "ph" | "uts" | "uas";
type SourceKind = "modul" | "lkpd" | "dokumen";
type QuestionKind = "pg" | "pg_kompleks" | "menjodohkan" | "esai";
type Source = {
  id: string; kind: SourceKind; title: string; subject: string; level: string;
  className: string; phase: string; semester: string; curriculum: string;
  topic: string; indicators: string[]; reviewed: boolean;
  extraction: "ready" | "pending"; fileName?: string;
  sections?: AssessmentSourceSection[]; contentText?: string;
};
type Context = {
  title: string; subject: string; level: string; className: string;
  phase: string; semester: string; curriculum: string; chapters: string[];
};
type Counts = Record<QuestionKind, number>;
type Row = { id: string; chapter: string; indicator: string; counts: Counts };
type SourceLibrary = {
  hiddenIds?: string[]; overrides?: Record<string, Partial<Source>>; uploads?: Source[];
};
type WizardDraft = {
  step: 1 | 2 | 3 | 4 | 5 | 6;
  exam: ExamKind | null;
  mode: "library" | "manual";
  selectedIds: string[];
  context: Context;
  confirmed: boolean;
  counts: Counts;
  maxPointsText: string;
  complexScoring: "all_or_nothing" | "partial_no_negative";
  rows: Row[];
  rowSignature: string;
};

const LIBRARY_KEY = "modulin_assesmen_source_library_v1";
const WIZARD_DRAFT_KEY = "modulin_assesmen_wizard_draft_v1";
const CLOUD_TIMEOUT_MS = 8000;
const EMPTY_CONTEXT: Context = {
  title: "", subject: "", level: "", className: "", phase: "",
  semester: "", curriculum: "", chapters: [""],
};
const QUESTIONS: { id: QuestionKind; label: string; hint: string }[] = [
  { id: "pg", label: "Pilihan ganda", hint: "Satu jawaban benar" },
  { id: "pg_kompleks", label: "Pilihan ganda kompleks", hint: "Bisa lebih dari satu jawaban benar" },
  { id: "menjodohkan", label: "Menjodohkan", hint: "Pasangkan dua kolom" },
  { id: "esai", label: "Esai", hint: "Jawaban uraian" },
];
const INPUT = "mt-1 h-10 w-full rounded-sm border border-[#e2dbd0] bg-white px-3 text-sm outline-none focus:border-[#2a7d6e] focus:ring-2 focus:ring-[#2a7d6e]/15";

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function emptyCounts(): Counts { return { pg: 0, pg_kompleks: 0, menjodohkan: 0, esai: 0 }; }
function examLabel(kind: ExamKind) { return kind === "ph" ? "Penilaian Harian" : kind.toUpperCase(); }
function kindLabel(kind: SourceKind) { return kind === "modul" ? "Modul Ajar" : kind === "lkpd" ? "LKPD" : "Dokumen"; }

function mapModule(record: ModuleRecord<StructuredModulAjarData>): Source {
  const info = record.data.informasiUmum;
  const sections = extractSourceSectionsFromModul(record.data);
  return {
    sections, contentText: buildSourceContentText(sections),
    id: "modul:" + record.id, kind: "modul", title: record.title || "Modul Ajar",
    subject: info.mataPelajaran || record.mapel || "",
    level: info.jenjangSekolah || "", className: info.kelas || record.kelas || "",
    phase: info.fase || record.fase || "", semester: "", curriculum: "",
    topic: record.data.materiAlatBahan?.materiUtama || record.materi || "",
    indicators: record.data.tujuanPembelajaran?.tujuan || [],
    reviewed: false, extraction: "ready",
  };
}
function mapLkpd(record: ModuleRecord<StructuredLkpdData>): Source {
  const identity = record.data.identitas;
  const sections = extractSourceSectionsFromLkpd(record.data);
  return {
    sections, contentText: buildSourceContentText(sections),
    id: "lkpd:" + record.id, kind: "lkpd", title: record.title || "LKPD",
    subject: identity.mataPelajaran || record.mapel || "",
    level: identity.jenjang || "", className: identity.kelas || record.kelas || "",
    phase: identity.fase || record.fase || "", semester: identity.semester || "",
    curriculum: "", topic: identity.materi || record.materi || "",
    indicators: record.data.tujuanPembelajaran || [],
    reviewed: false, extraction: "ready",
  };
}
function readSources(
  modules: ModuleRecord<StructuredModulAjarData>[] = loadModuleRecords(),
  lkpd: ModuleRecord<StructuredLkpdData>[] = loadLkpdHistory(),
): Source[] {
  let library: SourceLibrary = {};
  try {
    library = JSON.parse(window.localStorage.getItem(LIBRARY_KEY) || "{}") as SourceLibrary;
  } catch { library = {}; }
  const hidden = new Set(library.hiddenIds || []);
  const safeMap = <T,>(records: T[], mapper: (record: T) => Source) => records.flatMap((record) => {
    try { return [mapper(record)]; } catch { return []; }
  });
  const base = [
    ...safeMap(modules, mapModule),
    ...safeMap(lkpd, mapLkpd),
    ...(library.uploads || []).map((item) => ({ ...item, indicators: [] })),
  ];
  return base.filter((item) => !hidden.has(item.id))
    .map((item) => ({ ...item, ...library.overrides?.[item.id] }))
    .sort((a, b) => a.title.localeCompare(b.title, "id"));
}
function sourceConflicts(sources: Source[]) {
  const dimensions: [keyof Source, string][] = [
    ["subject", "mata pelajaran"], ["level", "jenjang"], ["className", "kelas"],
    ["semester", "semester"], ["curriculum", "kurikulum"],
  ];
  return dimensions.flatMap(([key, label]) => {
    const values = new Set(sources.map((item) => String(item[key] || "").trim().toLocaleLowerCase("id-ID")).filter(Boolean));
    return values.size > 1 ? [label] : [];
  });
}
function buildRows(chapters: string[], sources: Source[]): Row[] {
  return chapters.flatMap((chapter) => {
    const indicators = [...new Set(sources
      .filter((item) => item.topic.trim().toLocaleLowerCase("id-ID") === chapter.trim().toLocaleLowerCase("id-ID"))
      .flatMap((item) => item.indicators)
      .filter((item) => item.trim()))];
    return (indicators.length ? indicators : [""]).map((indicator) => ({
      id: makeId(), chapter, indicator, counts: emptyCounts(),
    }));
  });
}
function distribute(rows: Row[], counts: Counts): Row[] {
  if (!rows.length) return rows;
  return rows.map((row, index) => {
    const next = { ...row, counts: emptyCounts() };
    QUESTIONS.forEach(({ id }) => {
      next.counts[id] = Math.floor(counts[id] / rows.length) + (index < counts[id] % rows.length ? 1 : 0);
    });
    return next;
  });
}

export default function AssessmentWizardPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [exam, setExam] = useState<ExamKind | null>(null);
  const [mode, setMode] = useState<"library" | "manual">("library");
  const [sources, setSources] = useState<Source[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sourcesSettled, setSourcesSettled] = useState(false);
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);
  const [filter, setFilter] = useState<"semua" | SourceKind>("semua");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [context, setContext] = useState<Context>(EMPTY_CONTEXT);
  const [confirmed, setConfirmed] = useState(false);
  const [counts, setCounts] = useState<Counts>(emptyCounts);
  const [maxPointsText, setMaxPointsText] = useState("100");
  const [complexScoring, setComplexScoring] = useState<"all_or_nothing" | "partial_no_negative">("all_or_nothing");
  const [rows, setRows] = useState<Row[]>([]);
  const [rowSignature, setRowSignature] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let cloudApplied = false;
    // 1. Tampilkan pustaka lokal secepatnya.
    const localTimer = window.setTimeout(() => {
      if (!active || cloudApplied) return;
      try { setSources(readSources()); } catch { setSources([]); }
      setLoaded(true);
    }, 0);
    // 2. Sinkron non-blocking dengan Modul/LKPD cloud (pola yang sama dengan /assesmen/sumber).
    const refreshFromCloud = async () => {
      try {
        const [moduleResponse, remoteLkpd] = await Promise.all([
          fetch("/api/modules", { cache: "no-store", signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS) })
            .then((response) => response.json())
            .catch(() => null),
          Promise.race([
            fetchCloudLkpdHistory(),
            new Promise<ModuleRecord<StructuredLkpdData>[]>((resolve) => window.setTimeout(() => resolve([]), CLOUD_TIMEOUT_MS)),
          ]).catch(() => []),
        ]);
        const remoteModules = Array.isArray(moduleResponse?.data)
          ? moduleResponse.data.map(moduleRecordFromCloud).filter((item: ModuleRecord<StructuredModulAjarData> | null): item is ModuleRecord<StructuredModulAjarData> => item !== null)
          : [];
        if (!active) return;
        const modules = mergeModuleRecords(loadModuleRecords(), remoteModules);
        const lkpd = mergeLkpdHistory(loadLkpdHistory(), remoteLkpd);
        cloudApplied = true;
        setSources(readSources(modules, lkpd));
      } catch {
        // Cloud tidak tersedia: tetap memakai pustaka lokal.
        if (active && !cloudApplied) {
          try { setSources(readSources()); } catch { setSources([]); }
        }
      } finally {
        if (active) {
          setLoaded(true);
          setSourcesSettled(true);
        }
      }
    };
    void refreshFromCloud();
    return () => {
      active = false;
      window.clearTimeout(localTimer);
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(WIZARD_DRAFT_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as WizardDraft;
        if ([1, 2, 3, 4, 5, 6].includes(saved.step) && Array.isArray(saved.selectedIds) && Array.isArray(saved.rows)) {
          setStep(saved.step);
          setExam(saved.exam);
          setMode(saved.mode);
          setSelectedIds(saved.selectedIds);
          setContext(saved.context);
          setConfirmed(saved.confirmed);
          setCounts(saved.counts);
          setMaxPointsText(saved.maxPointsText);
          setComplexScoring(saved.complexScoring);
          setRows(saved.rows);
          setRowSignature(saved.rowSignature);
        }
      }
    } catch {
      try { window.localStorage.removeItem(WIZARD_DRAFT_KEY); } catch { /* Browser storage may be blocked. */ }
    }
    setWorkspaceHydrated(true);
  }, []);

  useEffect(() => {
    if (!workspaceHydrated) return;
    const hasDraft = Boolean(exam || selectedIds.length || context.title.trim() || rows.length);
    try {
      if (!hasDraft) {
        window.localStorage.removeItem(WIZARD_DRAFT_KEY);
        return;
      }
      const snapshot: WizardDraft = {
        step, exam, mode, selectedIds, context, confirmed, counts,
        maxPointsText, complexScoring, rows, rowSignature,
      };
      window.localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(snapshot));
    } catch {
      setNotice("Draf pengaturan tidak dapat disimpan di perangkat ini.");
    }
  }, [workspaceHydrated, step, exam, mode, selectedIds, context, confirmed, counts, maxPointsText, complexScoring, rows, rowSignature]);

  const selectedSources = useMemo(() => sources.filter((item) => selectedIds.includes(item.id)), [sources, selectedIds]);
  const conflicts = useMemo(() => sourceConflicts(selectedSources), [selectedSources]);
  const filteredSources = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("id-ID");
    return sources.filter((item) => {
      const text = [item.title, item.subject, item.level, item.className, item.topic, item.fileName || ""].join(" ").toLocaleLowerCase("id-ID");
      return (filter === "semua" || item.kind === filter) && (!needle || text.includes(needle));
    });
  }, [sources, filter, query]);
  const totalQuestions = QUESTIONS.reduce((sum, item) => sum + counts[item.id], 0);
  const maxPoints = Number(maxPointsText);
  const pointsPerQuestion = totalQuestions > 0 && Number.isFinite(maxPoints) && maxPoints > 0
    ? (maxPoints / totalQuestions).toLocaleString("id-ID", { maximumFractionDigits: 2 })
    : "—";
  const activeQuestions = QUESTIONS.filter((item) => counts[item.id] > 0);
  const chapters = context.chapters.map((item) => item.trim()).filter(Boolean);
  const allocation = useMemo(() => {
    const totals = emptyCounts();
    rows.forEach((row) => QUESTIONS.forEach(({ id }) => { totals[id] += row.counts[id]; }));
    return totals;
  }, [rows]);
  const sourceReady = mode === "manual" || (
    selectedSources.length > 0 &&
    selectedSources.every((item) => item.extraction === "ready" && item.reviewed) &&
    conflicts.length === 0
  );
  const metadataReady = Boolean(
    context.title.trim() && context.subject.trim() && context.level.trim() &&
    context.className.trim() && context.semester.trim() && context.curriculum.trim() &&
    chapters.length > 0 && chapters.length === context.chapters.length
  );
  const blueprintValid = rows.length > 0 &&
    rows.every((row) => row.chapter.trim() && row.indicator.trim()) &&
    QUESTIONS.every(({ id }) => allocation[id] === counts[id]) &&
    QUESTIONS.reduce((sum, { id }) => sum + allocation[id], 0) === totalQuestions;

  function updateContext<K extends keyof Context>(key: K, value: Context[K]) {
    setContext((previous) => ({ ...previous, [key]: value }));
    setConfirmed(false);
    setNotice("");
  }
  function populateContext(chosen: Source[], examKind = exam) {
    const first = chosen[0];
    if (!first) return;
    const topics = [...new Set(chosen.map((item) => item.topic.trim()).filter(Boolean))];
    setContext((previous) => ({
      ...previous,
      title: examLabel(examKind || "ph") + (topics.length ? " — " + topics.join(", ") : ""),
      subject: first.subject, level: first.level, className: first.className,
      phase: first.phase, semester: first.semester, curriculum: first.curriculum,
      chapters: topics.length ? topics : [""],
    }));
    setConfirmed(false);
  }
  function chooseExam(kind: ExamKind) {
    setExam(kind);
    if (kind === "ph" && selectedIds.length > 1) {
      const keep = selectedIds[0];
      setSelectedIds([keep]);
      const selected = sources.find((item) => item.id === keep);
      if (selected) populateContext([selected], kind);
    } else if (context.title.trim()) {
      updateContext("title", examLabel(kind) + (chapters.length ? " — " + chapters.join(", ") : ""));
    }
  }
  function toggleSource(source: Source) {
    if (source.extraction !== "ready" || !source.reviewed) return;
    let next: string[];
    if (exam === "ph") next = selectedIds[0] === source.id ? [] : [source.id];
    else next = selectedIds.includes(source.id)
      ? selectedIds.filter((item) => item !== source.id)
      : [...selectedIds, source.id];
    setSelectedIds(next);
    populateContext(sources.filter((item) => next.includes(item.id)));
  }
  function setModeState(next: "library" | "manual") {
    setMode(next);
    setSelectedIds([]);
    setContext(EMPTY_CONTEXT);
    setConfirmed(false);
    setNotice("");
  }
  function setQuestionCount(kind: QuestionKind, value: number) {
    setCounts((previous) => ({ ...previous, [kind]: Math.max(0, Math.floor(value || 0)) }));
  }
  function nextFromSources() {
    if (!exam) { setNotice("Pilih jenis asesmen terlebih dahulu."); return; }
    if (mode === "library" && !selectedSources.length) {
      setNotice("Pilih sumber yang sudah diperiksa, atau gunakan mode Buat Sendiri."); return;
    }
    if (mode === "library" && conflicts.length) {
      setNotice("Sumber berbeda " + conflicts.join(", ") + ". Sesuaikan pilihan sebelum lanjut."); return;
    }
    setNotice("");
    setStep(2);
  }
  function nextToBlueprint() {
    if (!sourceReady) { setNotice("Pilih sumber siap yang sudah diperiksa dan memiliki metadata selaras."); return; }
    if (!metadataReady) { setNotice("Lengkapi judul, mapel, jenjang, kelas, semester, kurikulum, dan setiap bab."); return; }
    if (!totalQuestions) { setNotice("Pilih sedikitnya satu tipe soal dan jumlahnya."); return; }
    if (!Number.isFinite(maxPoints) || maxPoints <= 0) { setNotice("Isi nilai maksimum paket lebih dari 0."); return; }
    if (!confirmed) { setNotice("Konfirmasi metadata sebelum melanjutkan."); return; }
    const signature = JSON.stringify({ selectedIds, chapters });
    if (signature !== rowSignature) {
      setRows(distribute(buildRows(chapters, selectedSources), counts));
      setRowSignature(signature);
    }
    setNotice("");
    setStep(3);
  }
  function updateRow(id: string, patch: Partial<Row>) {
    setRows((previous) => previous.map((row) => row.id === id ? { ...row, ...patch } : row));
  }
  function updateRowCount(id: string, kind: QuestionKind, value: number) {
    setRows((previous) => previous.map((row) => row.id === id
      ? { ...row, counts: { ...row.counts, [kind]: Math.max(0, Math.floor(value || 0)) } }
      : row));
  }
  function startNewAssessment() {
    window.localStorage.removeItem(WIZARD_DRAFT_KEY);
    setStep(1);
    setExam(null);
    setMode("library");
    setSelectedIds([]);
    setContext(EMPTY_CONTEXT);
    setConfirmed(false);
    setCounts(emptyCounts());
    setMaxPointsText("100");
    setComplexScoring("all_or_nothing");
    setRows([]);
    setRowSignature("");
    setNotice("");
  }

  const filterOptions: { id: "semua" | SourceKind; label: string }[] = [
    { id: "semua", label: "Semua" }, { id: "modul", label: "Modul" },
    { id: "lkpd", label: "LKPD" }, { id: "dokumen", label: "Dokumen" },
  ];

  if (!workspaceHydrated) {
    return <div className="min-h-[calc(100vh-60px)] bg-[#faf8f4] px-4 py-12 text-center text-sm text-[#6b6862]">Memulihkan draf asesmen…</div>;
  }

  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#faf8f4] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3 pb-5 border-b border-[#e2dbd0]">
          <div><Link href="/assesmen/sumber" className="text-[12.5px] font-medium text-[#5c5852] hover:text-[#1a1917]">← Pustaka sumber</Link><h1 className="font-display mt-1 text-[30px] font-semibold tracking-tight text-[#1a1917]">Buat Asesmen</h1><p className="mt-1 max-w-2xl text-[14px] text-[#6b6862]">Tentukan cakupan dan jumlah soal, lalu susun kisi-kisi sebelum menyiapkan draf soal.</p></div>
          <div className="flex items-center gap-2"><span className="rounded-md border border-[#e2dbd0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#5c5852]">{step >= 4 ? "Draf tersimpan di perangkat" : context.title ? "Rancangan tersimpan" : "Rancangan baru"}</span>{step > 1 && <button type="button" onClick={startNewAssessment} className="rounded-md border border-[#e2dbd0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#5c5852] hover:bg-[#f2ede3] hover:text-[#1a1917] cursor-pointer">Mulai baru</button>}</div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {["Sumber & ujian", "Metadata & soal", "Kisi-kisi", "Penyusunan", "Editor", "Ekspor"].map((label, index) => <div key={label} className={"rounded-md border px-3 py-2 text-center text-[12.5px] font-medium " + (step === index + 1 ? "border-[#2a7d6e] bg-[#e6f3f0] text-[#1f6358] font-semibold" : step > index + 1 ? "border-[#d4e3de] bg-white text-[#2a7d6e]" : "border-[#e2dbd0] bg-white text-[#8a847a]")}><span className="mr-1.5 tabular-nums">{step > index + 1 ? "✓" : `${index + 1}.`}</span>{label}</div>)}
        </div>

        {step === 1 && <section className="space-y-5 rounded-md border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
          <div><StepTitle number="01" title="Pilih jenis asesmen" detail="Penilaian Harian menggunakan satu sumber; UTS/UAS dapat mencakup beberapa bab." /><div className="mt-4 grid gap-3 sm:grid-cols-3">{(["ph", "uts", "uas"] as ExamKind[]).map((item) => <button key={item} type="button" aria-pressed={exam === item} onClick={() => chooseExam(item)} className={"rounded-md border p-4 text-left " + (exam === item ? "border-[#2a7d6e] bg-[#e6f3f0] ring-1 ring-[#2a7d6e]" : "border-[#e2dbd0] hover:border-[#b8c9c5]")}><span className="text-sm font-bold text-[#2a7d6e]">{examLabel(item)}</span><span className="mt-1 block text-xs text-[#6b6862]">{item === "ph" ? "Satu Modul atau satu LKPD." : "Pilih beberapa sumber dengan metadata yang sama."}</span></button>)}</div></div>

          <div><StepTitle number="02" title="Pilih sumber" detail="Pilih pustaka Modul/LKPD atau isi sendiri. Mode sumber saling eksklusif." /><div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button type="button" aria-pressed={mode === "library"} onClick={() => setModeState("library")} className={"rounded-md border p-4 text-left " + (mode === "library" ? "border-[#2a7d6e] bg-[#e6f3f0]" : "border-[#e2dbd0]")}><span className="flex items-center gap-2 text-sm font-semibold"><BookOpen size={17} className="text-[#2a7d6e]" />Modul/LKPD tersimpan</span><span className="mt-1 block text-xs text-[#6b6862]">Referensi dari pustaka asesmen.</span></button>
            <button type="button" aria-pressed={mode === "manual"} onClick={() => setModeState("manual")} className={"rounded-md border p-4 text-left " + (mode === "manual" ? "border-[#2a7d6e] bg-[#e6f3f0]" : "border-[#e2dbd0]")}><span className="flex items-center gap-2 text-sm font-semibold"><GraduationCap size={17} className="text-[#2a7d6e]" />Buat Sendiri</span><span className="mt-1 block text-xs text-[#6b6862]">Tanpa mengambil sumber Modul/LKPD.</span></button>
          </div></div>

          {mode === "library" && <div className="rounded-md border border-[#e8e2d8] bg-[#faf8f4] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-base font-semibold text-[#1a1917]">Pilih referensi</h3><p className="mt-1 text-xs text-[#6b6862]">{exam === "ph" ? "Harian dibatasi satu sumber." : "UTS/UAS dapat memilih beberapa Modul dan LKPD."} Sumber belum diperiksa tidak bisa dipilih.</p></div><label className="relative block sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#908c84]" /><input aria-label="Cari referensi" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari mapel, kelas, atau bab" className="h-9 w-full rounded-sm border border-[#e2dbd0] bg-white pl-9 pr-3 text-xs outline-none focus:border-[#2a7d6e]" /></label></div>
            <div className="mt-3 flex flex-wrap gap-2">{filterOptions.map((item) => <button key={item.id} type="button" onClick={() => setFilter(item.id)} className={"rounded-full px-3 py-1.5 text-[11px] font-semibold " + (filter === item.id ? "bg-[#2a7d6e] text-white" : "border border-[#e2dbd0] text-[#6b6862]")}>{item.label}</button>)}</div>
            {!loaded ? <p className="py-8 text-center text-xs text-[#6b6862]">Memuat sumber...</p> : filteredSources.length ? <div className="mt-3 grid gap-2 md:grid-cols-2">{filteredSources.map((source) => <SourceChoice key={source.id} source={source} selected={selectedIds.includes(source.id)} onClick={() => toggleSource(source)} />)}</div> : <div className="mt-3 rounded-md border border-dashed border-[#e2dbd0] bg-white px-4 py-8 text-center"><p className="text-sm font-semibold">Belum ada sumber yang cocok.</p><p className="mt-1 text-xs text-[#6b6862]">Buat Modul/LKPD atau lanjut dengan Buat Sendiri.</p><Link href="/assesmen/sumber" className="mt-3 inline-flex items-center text-xs font-semibold text-[#2a7d6e]">Buka pustaka <ArrowRight size={13} className="ml-1" /></Link></div>}
            {conflicts.length > 0 && <Conflict conflicts={conflicts} />}
            {selectedSources.length > 0 && <p className="mt-3 text-xs font-semibold text-[#2a7d6e]">{selectedSources.length} sumber dipilih</p>}
          </div>}

          {notice && <Notice>{notice}</Notice>}
          <div className="flex justify-end border-t border-[#ebe5db] pt-4"><button type="button" onClick={nextFromSources} className="inline-flex h-10 items-center gap-2 rounded-sm bg-[#2a7d6e] px-4 text-sm font-semibold text-white">Lanjut<ChevronRight size={16} /></button></div>
        </section>}

        {step === 2 && <section className="space-y-6 rounded-md border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
          <div><StepTitle number="01" title="Periksa metadata asesmen" detail={mode === "library" ? "Metadata diisi dari sumber terpilih; periksa dan lengkapi yang belum tercatat." : "Isi seluruh konteks secara manual."} />
            {mode === "library" && <div className="mt-3 flex flex-wrap gap-2">{selectedSources.map((item) => <span key={item.id} className="rounded-xs bg-[#f5f0e6] px-3 py-1.5 text-xs text-[#625d53]">{kindLabel(item.kind)} · {item.title}</span>)}</div>}
            {conflicts.length > 0 && <Conflict conflicts={conflicts} />}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Judul asesmen" value={context.title} onChange={(value) => updateContext("title", value)} placeholder="Contoh: Penilaian Harian Bab 1" />
              <Field label="Mata pelajaran" value={context.subject} onChange={(value) => updateContext("subject", value)} placeholder="Contoh: PABP" disabled={mode === "library"} helperText={mode === "library" ? "Diambil dari sumber. Untuk mengoreksi, ubah metadata di pustaka." : undefined} />
              <Field label="Jenjang" value={context.level} onChange={(value) => updateContext("level", value)} placeholder="Contoh: SMP" />
              <Field label="Kelas" value={context.className} onChange={(value) => updateContext("className", value)} placeholder="Contoh: VII" disabled={mode === "library"} helperText={mode === "library" ? "Diambil dari sumber. Untuk mengoreksi, ubah metadata di pustaka." : undefined} />
              <Field label="Fase (opsional)" value={context.phase} onChange={(value) => updateContext("phase", value)} placeholder="Contoh: D" />
              <Field label="Semester" value={context.semester} onChange={(value) => updateContext("semester", value)} placeholder="Contoh: Ganjil" />
              <Field label="Kurikulum" value={context.curriculum} onChange={(value) => updateContext("curriculum", value)} placeholder="Contoh: Kurikulum Merdeka" />
            </div>
            <div className="mt-5 rounded-md border border-[#e8e2d8] bg-[#faf8f4] p-4">
              <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-[#1a1917]">Bab atau topik</h3><p className="mt-1 text-xs text-[#6b6862]">UTS/UAS dapat mencakup beberapa bab.</p></div><button type="button" onClick={() => updateContext("chapters", [...context.chapters, ""])} className="inline-flex h-8 items-center gap-1 rounded-sm border border-[#c8d9d4] bg-white px-2.5 text-xs font-semibold text-[#246b5e]"><Plus size={14} />Tambah bab</button></div>
              <div className="mt-3 space-y-2">{context.chapters.map((chapter, index) => <div key={index} className="flex gap-2"><input value={chapter} aria-label={"Bab " + (index + 1)} onChange={(event) => { const next = [...context.chapters]; next[index] = event.target.value; updateContext("chapters", next); }} placeholder={"Bab atau topik " + (index + 1)} className={INPUT} /><button type="button" disabled={context.chapters.length <= 1} onClick={() => updateContext("chapters", context.chapters.filter((_, current) => current !== index))} aria-label="Hapus bab" className="flex h-10 w-10 items-center justify-center rounded-sm border border-[#e2dbd0] text-[#8a625a] disabled:opacity-40"><X size={15} /></button></div>)}</div>
            </div>
            {mode === "manual" && <p className="mt-3 rounded-md border border-[#d7e7e2] bg-[#f3f8f6] px-3 py-2.5 text-xs text-[#416b60]">Mode Buat Sendiri aktif. Tidak ada sumber Modul/LKPD yang digunakan.</p>}
            <div className="mt-4 flex gap-3 rounded-md border border-[#d7e7e2] bg-[#f3f8f6] p-4 text-xs leading-5 text-[#416b60]"><ShieldCheck size={17} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Privasi data dan kendali penuh guru</p><p className="mt-1">Modulin hanya memproses materi dari sumber serta konteks yang Anda pilih. Materi ajar Anda dijaga kerahasiaannya, dibatasi hanya untuk keperluan penyusunan dokumen ini, dan seluruh soal, kunci jawaban, rubrik, serta kisi-kisi tetap berstatus draf sampai Anda tinjau dan setujui.</p><p className="mt-1 font-medium">Konfirmasi pemrosesan draf akan diminta pada tahap Penyusunan sebelum proses dimulai.</p></div></div>
          </div>

          <div className="border-t border-[#ebe5db] pt-5"><StepTitle number="02" title="Pilih tipe dan jumlah soal" detail="Centang tipe soal lalu isi jumlah; total dihitung otomatis." />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">{QUESTIONS.map((item) => {
              const active = counts[item.id] > 0;
              return <div key={item.id} className={"rounded-md border p-4 " + (active ? "border-[#2a7d6e] bg-[#f3f8f6]" : "border-[#e2dbd0]")}>
                <div className="flex items-start justify-between gap-3"><button type="button" aria-pressed={active} onClick={() => setQuestionCount(item.id, active ? 0 : 1)} className="flex items-start gap-3 text-left"><span className={"mt-0.5 flex h-5 w-5 items-center justify-center rounded border " + (active ? "border-[#2a7d6e] bg-[#2a7d6e] text-white" : "border-[#c9c3b8] bg-white")}>{active && <Check size={13} />}</span><span><span className="block text-sm font-semibold text-[#1a1917]">{item.label}</span><span className="mt-1 block text-xs text-[#6b6862]">{item.hint}</span></span></button>{active && <label className="w-24 text-[10px] font-semibold uppercase text-[#6b6862]">Jumlah<input type="number" min={1} step={1} value={counts[item.id]} onChange={(event) => setQuestionCount(item.id, Number(event.target.value))} className="mt-1 h-9 w-full rounded-sm border border-[#c8d9d4] bg-white px-2 text-center text-sm font-bold" /></label>}</div>
              </div>;
            })}</div>
            <div className="mt-4 flex items-center justify-between rounded-md bg-[#1a5c50] px-4 py-3 text-white"><span className="text-sm font-medium">Total soal</span><span className="text-xl font-bold">{totalQuestions}</span></div>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-md border border-[#e2dbd0] bg-[#faf8f4] p-4">
                <label className="block text-xs font-semibold text-[#444340]">Nilai maksimum paket
                  <input type="number" min={1} step={1} value={maxPointsText} onChange={(event) => setMaxPointsText(event.target.value)} className="mt-1 h-10 w-full rounded-sm border border-[#e2dbd0] bg-white px-3 text-sm outline-none focus:border-[#2a7d6e] focus:ring-2 focus:ring-[#2a7d6e]/15" />
                </label>
                <p className="mt-2 text-xs leading-5 text-[#6b6862]">Default 100. Perkiraan bobot rata-rata: {pointsPerQuestion} poin per soal; pembulatan dua desimal disesuaikan pada soal terakhir agar total tetap {maxPointsText || "0"}.</p>
              </div>
              <div className="rounded-md border border-[#e2dbd0] bg-[#faf8f4] p-4">
                <h3 className="text-xs font-semibold text-[#444340]">Aturan pilihan ganda kompleks</h3>
                <p className="mt-1 text-xs leading-5 text-[#6b6862]">Setiap butir wajib memiliki minimal 2 kunci benar.</p>
                <select value={complexScoring} onChange={(event) => setComplexScoring(event.target.value as "all_or_nothing" | "partial_no_negative")} className="mt-2 h-10 w-full rounded-sm border border-[#e2dbd0] bg-white px-3 text-xs outline-none focus:border-[#2a7d6e]">
                  <option value="all_or_nothing">Semua kunci harus tepat untuk mendapat skor</option>
                  <option value="partial_no_negative">Skor parsial; pilihan salah mengurangi nilai, minimum 0</option>
                </select>
                <p className="mt-2 text-[10px] leading-4 text-[#77736c]">{complexScoring === "all_or_nothing" ? "Skor penuh hanya jika semua kunci benar dipilih tanpa memilih opsi salah." : "Rumus: (kunci benar terpilih − opsi salah terpilih) ÷ jumlah kunci benar × skor soal; minimum 0."}</p>
              </div>
            </div>
          </div>

          <label className={"flex items-start gap-3 rounded-md border p-4 " + (confirmed ? "border-[#b9d2ca] bg-[#f3f8f6]" : "border-[#e2dbd0] bg-[#faf8f4]")}><input type="checkbox" checked={confirmed} onChange={(event) => { setConfirmed(event.target.checked); setNotice(""); }} className="mt-0.5 h-4 w-4 accent-[#2a7d6e]" /><span><span className="block text-sm font-semibold">Saya sudah memeriksa metadata dan cakupan bab.</span><span className="mt-1 block text-xs leading-5 text-[#6b6862]">Pastikan mapel, kelas, semester, kurikulum, dan jumlah soal sudah sesuai.</span></span></label>
          {notice && <Notice>{notice}</Notice>}
          <div className="flex justify-between border-t border-[#ebe5db] pt-4"><button type="button" onClick={() => { setNotice(""); setStep(1); }} className="inline-flex h-10 items-center gap-2 rounded-sm border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862]"><ChevronLeft size={16} />Kembali</button><button type="button" onClick={nextToBlueprint} className="inline-flex h-10 items-center gap-2 rounded-sm bg-[#2a7d6e] px-4 text-sm font-semibold text-white">Atur kisi-kisi<ChevronRight size={16} /></button></div>
        </section>}

        {step === 3 && <section className="rounded-md border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><StepTitle number="01" title="Alokasi kisi-kisi" detail="Atur jumlah butir per bab, indikator, dan tipe. Total setiap tipe harus cocok dengan jumlah soal." /><button type="button" disabled={!rows.length} onClick={() => setRows((previous) => distribute(previous, counts))} className="inline-flex h-9 items-center justify-center gap-2 rounded-sm border border-[#c8d9d4] px-3 text-xs font-semibold text-[#246b5e] disabled:opacity-40"><ClipboardCheck size={15} />Bagi otomatis</button></div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{activeQuestions.map(({ id, label }) => <div key={id} className={"rounded-md border p-3 " + (allocation[id] === counts[id] ? "border-[#c8d9d4] bg-[#f3f8f6]" : "border-[#f0c9bf] bg-[#fff4f0]")}><p className="truncate text-[10px] font-semibold text-[#6b6862]">{label}</p><p className="mt-1 text-sm font-bold">{allocation[id]} / {counts[id]} butir</p></div>)}</div>
          <div className="mt-4 overflow-x-auto rounded-md border border-[#e2dbd0]"><table className="min-w-full border-collapse text-left text-xs">
            <thead className="bg-[#f5f0e6] text-[#5c574d]"><tr><th className="min-w-40 px-3 py-3">Bab / materi</th><th className="min-w-60 px-3 py-3">Indikator</th>{activeQuestions.map(({ id, label }) => <th key={id} className="min-w-28 px-3 py-3 text-center">{label}</th>)}<th className="w-12"></th></tr></thead>
            <tbody className="divide-y divide-[#eee8de]">{rows.map((row) => <tr key={row.id} className="align-top"><td className="px-3 py-2"><select value={row.chapter} onChange={(event) => updateRow(row.id, { chapter: event.target.value })} className="h-9 w-full rounded-md border border-[#e2dbd0] bg-white px-2">{chapters.map((chapter) => <option key={chapter} value={chapter}>{chapter}</option>)}</select></td><td className="px-3 py-2"><input value={row.indicator} onChange={(event) => updateRow(row.id, { indicator: event.target.value })} placeholder="Indikator/tujuan pembelajaran" className="h-9 w-full min-w-56 rounded-md border border-[#e2dbd0] px-2" /></td>{activeQuestions.map(({ id }) => <td key={id} className="px-2 py-2"><input aria-label={"Jumlah " + id + " untuk " + row.indicator} type="number" min={0} step={1} value={row.counts[id]} onChange={(event) => updateRowCount(row.id, id, Number(event.target.value))} className="h-9 w-20 rounded-md border border-[#e2dbd0] text-center" /></td>)}<td className="px-2 py-2"><button type="button" disabled={rows.length < 2} onClick={() => setRows((previous) => previous.filter((item) => item.id !== row.id))} aria-label="Hapus indikator" className="flex h-9 w-9 items-center justify-center rounded-md text-[#9b7168] hover:bg-[#fff4f0] disabled:opacity-30"><Trash2 size={14} /></button></td></tr>)}</tbody>
            <tfoot className="border-t border-[#e2dbd0] bg-[#faf8f4]"><tr><th colSpan={2} className="px-3 py-3 text-right">Total kisi-kisi</th>{activeQuestions.map(({ id }) => <th key={id} className={"px-2 py-3 text-center " + (allocation[id] === counts[id] ? "text-[#2a7d6e]" : "text-[#c4503d]")}>{allocation[id]}</th>)}<th></th></tr></tfoot>
          </table></div>
          <button type="button" onClick={() => setRows((previous) => [...previous, { id: makeId(), chapter: chapters[0] || "", indicator: "", counts: emptyCounts() }])} className="mt-3 inline-flex h-9 items-center gap-2 rounded-sm border border-[#c8d9d4] px-3 text-xs font-semibold text-[#246b5e]"><Plus size={14} />Tambah indikator</button>
          <div className={"mt-5 flex gap-3 rounded-md border p-4 text-sm " + (blueprintValid ? "border-[#b9d2ca] bg-[#f3f8f6] text-[#246b5e]" : "border-[#f0c9bf] bg-[#fff4f0] text-[#8c4436]")}>{blueprintValid ? <ShieldCheck size={18} className="mt-0.5 shrink-0" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" />}<div><p className="font-semibold">{blueprintValid ? "Kisi-kisi sudah sesuai." : "Kisi-kisi belum sesuai."}</p><p className="mt-1 text-xs leading-5">{blueprintValid ? "Jumlah per bab, indikator, dan tipe soal sudah cocok." : "Isi semua indikator dan samakan total alokasi dengan jumlah soal."}</p></div></div>
          <div className="mt-5 flex flex-col-reverse gap-2 border-t border-[#ebe5db] pt-4 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={() => setStep(2)} className="inline-flex h-10 items-center gap-2 self-start rounded-sm border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862]"><ChevronLeft size={16} />Kembali ke detail</button><button type="button" disabled={!blueprintValid} onClick={() => { setNotice(""); setStep(4); }} className="inline-flex h-10 items-center justify-center gap-2 rounded-sm bg-[#2a7d6e] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">Lanjut ke penyusunan<ChevronRight size={16} /></button></div>
        </section>}

        {(step === 4 || step === 5 || step === 6) && mode === "library" && !sourcesSettled && <section className="rounded-md border border-[#e2dbd0] bg-white p-8 text-center text-sm text-[#6b6862] shadow-sm">Menyinkronkan sumber Modul/LKPD terpilih…</section>}

        {(step === 4 || step === 5 || step === 6) && (mode === "manual" || sourcesSettled) && <AssessmentGenerationReview
          step={step}
          setStep={setStep}
          onBackToBlueprint={() => setStep(3)}
          input={{
            fingerprint: JSON.stringify({
              title: context.title,
              exam,
              mode,
              selectedIds,
              subject: context.subject,
              className: context.className,
              level: context.level,
              semester: context.semester,
              curriculum: context.curriculum,
              counts,
              maxPoints,
              complexScoring,
              sources: selectedSources.map(({ id, title, topic }) => ({ id, title, topic })),
              rows: rows.map(({ chapter, indicator, counts: rowCounts }) => ({ chapter, indicator, counts: rowCounts })),
            }),
            title: context.title,
            examLabel: examLabel(exam || "ph"),
            subject: context.subject,
            level: context.level,
            className: context.className,
            phase: context.phase,
            semester: context.semester,
            curriculum: context.curriculum,
            sourceMode: mode,
            maxPoints,
            complexScoring,
            sources: selectedSources.map((source) => ({
              id: source.id,
              kind: kindLabel(source.kind),
              title: source.title,
              topic: source.topic,
              subject: source.subject,
              level: source.level,
              className: source.className,
              phase: source.phase,
              semester: source.semester,
              curriculum: source.curriculum,
              indicators: source.indicators.slice(0, 60),
              sections: source.sections,
              contentText: source.contentText,
            })),
            counts,
            rows,
          }}
        />}
      </div>
    </div>
  );
}

function StepTitle({ number, title, detail }: { number: string; title: string; detail: string }) {
  const cleanNum = Number(number);
  return <div><h2 className="font-sans text-[17px] font-semibold text-[#1a1917]">{Number.isFinite(cleanNum) ? `${cleanNum}. ` : ""}{title}</h2><p className="mt-0.5 text-[13px] leading-relaxed text-[#6b6862]">{detail}</p></div>;
}
function Field({ label, value, onChange, placeholder, disabled = false, helperText }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; disabled?: boolean; helperText?: string }) {
  return <label className="block text-xs font-semibold text-[#444340]">{label}<input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} disabled={disabled} className={INPUT + (disabled ? " cursor-not-allowed bg-[#f5f0e6] text-[#77736c]" : "")} />{helperText && <span className="mt-1 block text-[10px] font-normal leading-4 text-[#77736c]">{helperText}</span>}</label>;
}
function Notice({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-md border border-[#f0c9bf] bg-[#fff4f0] px-3 py-2.5 text-xs text-[#8c4436]">{children}</p>;
}
function Conflict({ conflicts }: { conflicts: string[] }) {
  return <div role="alert" className="mt-3 flex gap-2 rounded-md border border-[#f0c9bf] bg-[#fff4f0] p-3 text-xs leading-5 text-[#8c4436]"><CircleAlert size={15} className="mt-0.5 shrink-0" /><span>Referensi memiliki perbedaan {conflicts.join(", ")}. Pilih sumber dengan metadata yang sama agar bisa lanjut.</span></div>;
}
function SourceChoice({ source, selected, onClick }: { source: Source; selected: boolean; onClick: () => void }) {
  const usable = source.kind !== "dokumen" && source.extraction === "ready" && source.reviewed;
  return <button type="button" aria-pressed={selected} disabled={!usable} onClick={onClick} className={"rounded-md border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 " + (selected ? "border-[#2a7d6e] bg-[#e6f3f0] ring-1 ring-[#2a7d6e]" : "border-[#e2dbd0] bg-white hover:border-[#b8c9c5]")}>
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className="text-[10px] font-bold uppercase tracking-wide text-[#766e5f]">{kindLabel(source.kind)}</span><p className="mt-1 truncate text-sm font-semibold text-[#1a1917]">{source.title}</p><p className="mt-1 truncate text-xs text-[#2a7d6e]">{source.subject || "Mapel belum diisi"}{source.className ? " · Kelas " + source.className : ""}</p><p className="mt-1 truncate text-[11px] text-[#6b6862]">{source.topic || source.fileName || "Bab/topik belum diisi"}</p></div><span className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-xs border " + (selected ? "border-[#2a7d6e] bg-[#2a7d6e] text-white" : "border-[#d4cec3] text-[#8b857a]")}>{selected ? <Check size={14} /> : usable ? <BookOpen size={13} /> : <LockKeyhole size={13} />}</span></div>
    <div className="mt-2 flex flex-wrap gap-1.5"><span className={"rounded-full px-2 py-0.5 text-[10px] font-semibold " + (source.reviewed ? "bg-[#e9f5ee] text-[#35764d]" : "bg-[#fff6df] text-[#8a650e]")}>{source.reviewed ? "Sudah diperiksa" : "Belum diperiksa"}</span>{source.extraction === "pending" && <span className="rounded-xs bg-[#f1eee8] px-2 py-0.5 text-[10px] text-[#6b6862]">Menunggu pemrosesan</span>}</div>
    {!usable && <p className="mt-2 text-[10px] text-[#8a650e]">{source.extraction === "pending" ? "Dokumen unggahan belum siap dipilih sebagai acuan." : "Periksa metadata di pustaka sebelum memilih."}</p>}
  </button>;
}
