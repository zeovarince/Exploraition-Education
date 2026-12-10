"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, BookOpen, Check, CircleAlert, Clock3, FileText, Info, LockKeyhole,
  Pencil, Plus, Search, ShieldCheck, Trash2, Upload, X,
} from "lucide-react";
import { loadModuleRecords, mergeModuleRecords, moduleRecordFromCloud } from "@/lib/storage/history";
import { fetchCloudLkpdHistory } from "@/lib/lkpd/cloud-client";
import { loadLkpdHistory, mergeLkpdHistory } from "@/lib/lkpd/storage";
import type { StructuredModulAjarData } from "@/types/modul";
import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";

type Kind = "modul" | "lkpd" | "dokumen";
type Filter = "semua" | Kind;
type Meta = {
  title: string; subject: string; level: string; className: string;
  phase: string; semester: string; curriculum: string; topic: string; notes: string; reviewed: boolean;
};
type Source = Meta & {
  id: string; kind: Kind; updatedAt: string; extraction: "ready" | "pending";
  fileName?: string; preview: string[];
};
type Library = {
  hiddenIds: string[]; overrides: Record<string, Partial<Meta>>; uploads: Source[];
};
type FormValues = Omit<Meta, "reviewed">;

const STORAGE_KEY = "modulin_assesmen_source_library_v1";
const EMPTY_LIBRARY: Library = { hiddenIds: [], overrides: {}, uploads: [] };
const EMPTY_FORM: FormValues = {
  title: "", subject: "", level: "", className: "", phase: "",
  semester: "", curriculum: "", topic: "", notes: "",
};

function createId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function readLibrary(): Library {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null") as Partial<Library> | null;
    if (!parsed) return EMPTY_LIBRARY;
    return {
      hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
      overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
      uploads: Array.isArray(parsed.uploads)
        ? parsed.uploads.filter((item) => item && item.kind === "dokumen" && typeof item.id === "string")
        : [],
    };
  } catch {
    return EMPTY_LIBRARY;
  }
}

function mapModule(record: ModuleRecord<StructuredModulAjarData>): Source {
  const info = record.data.informasiUmum;
  const goals = record.data.tujuanPembelajaran?.tujuan || [];
  const material = record.data.materiAlatBahan?.materiUtama || record.materi || "";
  return {
    id: "modul:" + record.id, kind: "modul",
    title: record.title || "Modul Ajar",
    subject: info.mataPelajaran || record.mapel || "",
    level: info.jenjangSekolah || "", className: info.kelas || record.kelas || "",
    phase: info.fase || record.fase || "", semester: "", curriculum: "",
    topic: material, notes: "", reviewed: false,
    updatedAt: record.updatedAt, extraction: "ready",
    preview: [
      material ? "Materi: " + material : "",
      ...goals.slice(0, 2).map((goal, index) => "TP " + (index + 1) + ": " + goal),
      (record.data.asesmen?.rubrik?.length || 0) + " aspek rubrik",
    ].filter(Boolean),
  };
}

function mapLkpd(record: ModuleRecord<StructuredLkpdData>): Source {
  const identity = record.data.identitas;
  const goals = record.data.tujuanPembelajaran || [];
  const activities = record.data.aktivitas || [];
  return {
    id: "lkpd:" + record.id, kind: "lkpd",
    title: record.title || "LKPD",
    subject: identity.mataPelajaran || record.mapel || "",
    level: identity.jenjang || "", className: identity.kelas || record.kelas || "",
    phase: identity.fase || record.fase || "", semester: identity.semester || "", curriculum: "",
    topic: identity.materi || record.materi || "", notes: "", reviewed: false,
    updatedAt: record.updatedAt, extraction: "ready",
    preview: [
      ...goals.slice(0, 2).map((goal, index) => "TP " + (index + 1) + ": " + goal),
      ...activities.slice(0, 2).map((activity) => "Aktivitas: " + activity.judul),
    ],
  };
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tanggal tidak tersedia" :
    date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function kindLabel(kind: Kind) {
  return kind === "modul" ? "Modul Ajar" : kind === "lkpd" ? "LKPD" : "Dokumen";
}

function toForm(source: Source): FormValues {
  return {
    title: source.title,
    subject: source.subject,
    level: source.level,
    className: source.className,
    phase: source.phase,
    semester: source.semester, curriculum: source.curriculum,
    topic: source.topic,
    notes: source.notes,
  };
}

export default function SourceLibraryPage() {
  const [library, setLibrary] = useState<Library>(EMPTY_LIBRARY);
  const [saved, setSaved] = useState<Source[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>("semua");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Source | null>(null);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const localModules = loadModuleRecords();
        const localLkpd = loadLkpdHistory();
        const [moduleResponse, remoteLkpd] = await Promise.all([
          fetch("/api/modules", { cache: "no-store" }).then((response) => response.json()).catch(() => null),
          fetchCloudLkpdHistory().catch(() => []),
        ]);
        const remoteModules = Array.isArray(moduleResponse?.data)
          ? moduleResponse.data.map(moduleRecordFromCloud).filter((item: ModuleRecord<StructuredModulAjarData> | null): item is ModuleRecord<StructuredModulAjarData> => item !== null)
          : [];
        const modules = mergeModuleRecords(localModules, remoteModules);
        const lkpd = mergeLkpdHistory(localLkpd, remoteLkpd);
        if (active) setSaved([...modules.map(mapModule), ...lkpd.map(mapLkpd)]);
      } catch {
        if (active) setSaved([...loadModuleRecords().map(mapModule), ...loadLkpdHistory().map(mapLkpd)]);
      }
    };
    setLibrary(readLibrary());
    void refresh();
    setLoaded(true);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === STORAGE_KEY) setLibrary(readLibrary());
      if (!event.key || event.key.startsWith("modulin_history") || event.key.includes("lkpd_history")) void refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const sources = useMemo(() => {
    const hidden = new Set(library.hiddenIds);
    const merge = (source: Source): Source => ({ ...source, ...library.overrides[source.id] });
    return [
      ...saved.filter((item) => !hidden.has(item.id)).map(merge),
      ...library.uploads.map(merge),
    ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [library, saved]);

  const counts = useMemo(() => ({
    total: sources.length,
    ready: sources.filter((item) => item.extraction === "ready" && item.reviewed).length,
    review: sources.filter((item) => item.extraction === "ready" && !item.reviewed).length,
    pending: sources.filter((item) => item.extraction === "pending").length,
  }), [sources]);

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("id-ID");
    return sources.filter((item) => {
      const terms = [item.title, item.subject, item.level, item.className, item.phase, item.semester, item.topic, item.fileName || ""].join(" ").toLocaleLowerCase("id-ID");
      return (filter === "semua" || item.kind === filter) && (!needle || terms.includes(needle));
    });
  }, [filter, query, sources]);

  function persist(next: Library, message?: string) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setLibrary(next);
      if (message) setToast(message);
      return true;
    } catch {
      setToast("Perubahan belum tersimpan. Periksa ruang penyimpanan perangkat Anda.");
      return false;
    }
  }

  function addFiles(files: FileList | File[]) {
    const selected = Array.from(files);
    const accepted = selected.filter((file) => /\.(docx|pdf)$/i.test(file.name));
    const rejected = selected.length - accepted.length;
    if (accepted.length) {
      const uploads: Source[] = accepted.map((file) => ({
        id: "dokumen:" + createId(), kind: "dokumen",
        title: file.name.replace(/\.(docx|pdf)$/i, "").replace(/[_-]+/g, " "),
        subject: "", level: "", className: "", phase: "", semester: "",
        topic: "", notes: "", curriculum: "", reviewed: false, updatedAt: new Date().toISOString(),
        extraction: "pending", fileName: file.name,
        preview: ["Berkas dipilih: " + file.name, "Menunggu pemrosesan dokumen."],
      }));
      persist({ ...library, uploads: [...uploads, ...library.uploads] },
        uploads.length + " dokumen ditambahkan ke daftar. Fitur pembacaan isi berkas unggahan akan segera hadir.");
    }
    if (rejected) setToast(rejected + " file dilewati. Format yang didukung: DOCX dan PDF.");
    if (fileRef.current) fileRef.current.value = "";
  }

  function editSource(source: Source) {
    setEditing(source);
    setForm(toForm(source));
    setDeleteId(null);
  }

  function saveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const patch: Partial<Meta> = {
      ...form, title: form.title.trim() || editing.title,
      subject: form.subject.trim(), level: form.level.trim(),
      className: form.className.trim(), phase: form.phase.trim(),
      semester: form.semester.trim(), curriculum: form.curriculum.trim(), topic: form.topic.trim(), notes: form.notes.trim(),
    };
    const next = {
      ...library,
      overrides: { ...library.overrides, [editing.id]: { ...library.overrides[editing.id], ...patch } },
    };
    if (persist(next, "Metadata sumber berhasil disimpan.")) setEditing({ ...editing, ...patch });
  }

  function toggleReviewed() {
    if (!editing || editing.extraction !== "ready") return;
    const reviewed = !editing.reviewed;
    const next = {
      ...library,
      overrides: { ...library.overrides, [editing.id]: { ...library.overrides[editing.id], reviewed } },
    };
    if (persist(next, reviewed ? "Sumber ditandai sudah diperiksa." : "Status pemeriksaan dikembalikan.")) {
      setEditing({ ...editing, reviewed });
    }
  }

  function removeSource(source: Source) {
    const overrides = Object.fromEntries(Object.entries(library.overrides).filter(([key]) => key !== source.id));
    const next = source.kind === "dokumen"
      ? { ...library, uploads: library.uploads.filter((item) => item.id !== source.id), overrides }
      : { ...library, hiddenIds: [...new Set([...library.hiddenIds, source.id])], overrides };
    if (persist(next, source.kind === "dokumen" ? "Dokumen dihapus dari antrean." : "Sumber disembunyikan; dokumen aslinya tetap tersimpan.")) setDeleteId(null);
  }

  const filters: { id: Filter; label: string }[] = [
    { id: "semua", label: "Semua sumber" }, { id: "modul", label: "Modul Ajar" },
    { id: "lkpd", label: "LKPD" }, { id: "dokumen", label: "Dokumen" },
  ];

  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#faf8f4] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-[#e2dbd0]">
          <div>
            <h1 className="font-display text-[30px] font-semibold tracking-tight text-[#1a1917] leading-tight">
              Pustaka Sumber Asesmen
            </h1>
            <p className="mt-1 max-w-2xl text-[14px] text-[#6b6862]">
              Kelola Modul Ajar, LKPD, dan dokumen acuan untuk menyusun paket soal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#e2dbd0] bg-white px-3 text-[13px] font-medium text-[#1a1917] hover:bg-[#f2ede3] active:scale-[0.97] transition-colors duration-100 cursor-pointer"
            >
              <Upload size={14} className="text-[#5c5852]" />
              <span>Tambah Dokumen</span>
            </button>
            <Link
              href="/assesmen/buat"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#2a7d6e] px-3.5 text-[13px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.97] transition-colors duration-100"
            >
              <span>Buat Asesmen</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <input ref={fileRef} type="file" accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple className="sr-only" aria-label="Pilih dokumen DOCX atau PDF" onChange={(event) => event.target.files && addFiles(event.target.files)} />

        <div className="mb-5 flex gap-2.5 rounded-md border border-[#e8d9b8] bg-[#fdfaf2] px-4 py-3 text-[13px] text-[#674b16]"><Info size={16} className="mt-0.5 shrink-0 text-[#b07a08]" /><p className="leading-relaxed">Modul Ajar dan LKPD yang kamu buat di Modulin dapat langsung dipilih sebagai acuan asesmen. Dukungan unggah dokumen DOCX dan PDF sedang dalam tahap penyempurnaan.</p></div>

        <section
          className="mb-6 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#e2dbd0] rounded-md border border-[#e2dbd0] bg-white"
          aria-label="Ringkasan pustaka"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files); }}
        >
          <Summary label="Total sumber" value={loaded ? counts.total : "—"} />
          <Summary label="Siap jadi acuan" value={loaded ? counts.ready : "—"} />
          <Summary label="Perlu ditinjau" value={loaded ? counts.review : "—"} />
          <Summary label="Menunggu proses" value={loaded ? counts.pending : "—"} />
        </section>

        <section className="rounded-md border border-[#e2dbd0] bg-white">
          <div className="border-b border-[#ebe5db] p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="inline-flex flex-wrap gap-1 rounded-md border border-[#e2dbd0] bg-[#f4f1ea] p-1" role="tablist" aria-label="Filter jenis sumber">
                {filters.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === item.id}
                    onClick={() => setFilter(item.id)}
                    className={"h-8 rounded px-3 text-[12.5px] transition-colors duration-100 cursor-pointer " + (filter === item.id ? "bg-white text-[#1a1917] font-semibold border border-[#e2dbd0]" : "text-[#5c5852] hover:text-[#1a1917] font-medium border border-transparent")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full lg:max-w-xs"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a847a]" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari mapel, kelas, atau topik" aria-label="Cari sumber asesmen" className="h-9 w-full rounded-md border border-[#e2dbd0] bg-[#faf8f4] pl-9 pr-3 text-[13.5px] outline-none placeholder:text-[#908c84] focus:bg-white focus:border-[#2a7d6e] focus:ring-2 focus:ring-[#2a7d6e]/15" /></div>
            </div>
          </div>

          {!loaded ? <div className="p-10 text-center text-[13.5px] text-[#6b6862]">Memuat sumber tersimpan...</div> :
          visible.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center"><h3 className="font-sans text-[15px] font-semibold text-[#1a1917]">{sources.length ? "Sumber tidak ditemukan" : "Belum ada sumber di pustaka"}</h3><p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#6b6862]">{sources.length ? "Coba kata kunci atau filter lain." : "Modul Ajar dan LKPD yang sudah dibuat akan tampil otomatis di sini."}</p>{!sources.length && <div className="mt-4 flex flex-wrap justify-center gap-2"><Link href="/create" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2a7d6e] px-3.5 text-[13px] font-medium text-white hover:bg-[#1f6358]"><Plus size={14} />Buat Modul Ajar</Link><Link href="/lkpd/create" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#e2dbd0] bg-white px-3.5 text-[13px] font-medium text-[#1a1917] hover:bg-[#f2ede3]"><Plus size={14} />Buat LKPD</Link></div>}</div>
          ) : <div className="grid gap-3 p-4 sm:p-5 lg:grid-cols-2">{visible.map((source) => <SourceCard key={source.id} source={source} deleting={deleteId === source.id} onEdit={() => { setEditing(source); setForm(toForm(source)); setDeleteId(null); }} onDelete={() => setDeleteId(source.id)} onCancel={() => setDeleteId(null)} onConfirm={() => removeSource(source)} />)}</div>}
        </section>
        <p className="mt-3 flex items-start gap-2 px-1 text-[12px] leading-relaxed text-[#77736c]"><Info size={14} className="mt-0.5 shrink-0" />Menghapus Modul/LKPD dari pustaka hanya menyembunyikannya dari referensi asesmen; dokumen aslinya tetap tersimpan.</p>
      </div>
      {editing && <MetadataDialog source={editing} form={form} setForm={setForm} onClose={() => setEditing(null)} onSave={saveMetadata} onToggleReviewed={toggleReviewed} />}
      {toast && <div role="status" className="fixed bottom-5 right-5 z-[70] max-w-sm rounded-md border border-[#c4ded8] bg-white px-4 py-2.5 text-[13px] font-medium text-[#1a1917] shadow-md">{toast}</div>}
    </div>
  );
}


function Summary({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-[12px] text-[#6b6862]">{label}</p>
      <p className="mt-1 text-[24px] font-semibold tracking-tight text-[#1a1917] tabular-nums">{value}</p>
    </div>
  );
}

function Pill({ tone, icon, children }: { tone: "green" | "amber"; icon: ReactNode; children: ReactNode }) {
  return <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold " + (tone === "green" ? "bg-[#e9f5ee] text-[#35764d]" : "bg-[#fff6df] text-[#8a650e]")}>{icon}{children}</span>;
}

function SourceCard({ source, deleting, onEdit, onDelete, onCancel, onConfirm }: {
  source: Source; deleting: boolean; onEdit: () => void; onDelete: () => void;
  onCancel: () => void; onConfirm: () => void;
}) {
  const ready = source.extraction === "ready" && source.reviewed;
  const Icon = source.kind === "modul" ? BookOpen : FileText;
  return (
    <article className="rounded-md border border-[#e8e2d8] bg-white p-4 transition hover:border-[#c7d8d3] hover:shadow-sm">
      <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#f5f0e6] text-[#766e5f]"><Icon size={19} /></div><div className="min-w-0"><div className="mb-1 flex flex-wrap items-center gap-2"><span className="rounded-xs bg-[#f5f0e6] px-2 py-0.5 text-[10px] font-bold uppercase text-[#70695d]">{kindLabel(source.kind)}</span><span className="text-[11px] text-[#908c84]">{formatDate(source.updatedAt)}</span></div><h3 className="truncate text-base font-semibold text-[#1a1917]" title={source.title}>{source.title}</h3><p className="mt-1 truncate text-xs font-medium text-[#2a7d6e]">{source.subject || "Mapel belum diisi"}{source.className ? " · Kelas " + source.className : ""}{source.phase ? " · Fase " + source.phase : ""}</p></div></div><button type="button" onClick={onEdit} aria-label={"Periksa atau edit " + source.title} className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#e2dbd0] text-[#6b6862] hover:border-[#2a7d6e] hover:text-[#2a7d6e]"><Pencil size={15} /></button></div>
      <div className="mt-4 flex flex-wrap gap-2"><Pill tone={source.extraction === "ready" ? "green" : "amber"} icon={source.extraction === "ready" ? <Check size={12} /> : <Clock3 size={12} />}>{source.extraction === "ready" ? "Isi tersedia" : "Menunggu pemrosesan"}</Pill><Pill tone={source.reviewed ? "green" : "amber"} icon={source.reviewed ? <ShieldCheck size={12} /> : <CircleAlert size={12} />}>{source.reviewed ? "Sudah diperiksa" : "Belum diperiksa"}</Pill></div>
      <div className="mt-3 min-h-10">{source.topic && <p className="text-sm font-medium text-[#34332f]">Topik: {source.topic}</p>}{source.fileName && <p className="mt-1 truncate text-xs text-[#6b6862]" title={source.fileName}>{source.fileName}</p>}<p className="mt-1 text-xs leading-5 text-[#77736c]">{source.preview.slice(0, 2).join(" · ")}</p></div>
      <div className="mt-4 flex flex-col gap-2 border-t border-[#f0ebe2] pt-3 sm:flex-row sm:items-center sm:justify-between">{ready ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2a7d6e]"><ShieldCheck size={14} />Siap dipilih untuk asesmen</span> : <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8a650e]" title={source.extraction === "pending" ? "Dokumen ini belum siap dipilih sebagai acuan." : "Periksa metadata sumber terlebih dahulu."}><LockKeyhole size={13} />Belum dapat dipilih untuk asesmen</span>}
        {deleting ? <div className="flex items-center gap-2"><span className="text-[11px] text-[#6b6862]">Hapus dari pustaka?</span><button type="button" onClick={onConfirm} className="rounded-md bg-[#c4503d] px-2.5 py-1.5 text-[11px] font-semibold text-white">Hapus</button><button type="button" onClick={onCancel} className="rounded-md border border-[#e2dbd0] px-2.5 py-1.5 text-[11px] font-semibold text-[#6b6862]">Batal</button></div> : <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 self-start text-xs font-medium text-[#8a625a] hover:text-[#c4503d] sm:self-auto"><Trash2 size={13} />Hapus dari pustaka</button>}
      </div>
    </article>
  );
}

function MetadataDialog({ source, form, setForm, onClose, onSave, onToggleReviewed }: {
  source: Source; form: FormValues; setForm: (value: FormValues) => void;
  onClose: () => void; onSave: (event: FormEvent<HTMLFormElement>) => void;
  onToggleReviewed: () => void;
}) {
  const input = "mt-1 h-10 w-full rounded-sm border border-[#e2dbd0] bg-white px-3 text-sm outline-none focus:border-[#2a7d6e] focus:ring-2 focus:ring-[#2a7d6e]/15";
  function update(key: keyof FormValues, value: string) { setForm({ ...form, [key]: value }); }
  function field(key: keyof FormValues, label: string, placeholder: string) {
    return <div><label htmlFor={"source-" + key} className="text-xs font-semibold text-[#444340]">{label}</label><input id={"source-" + key} value={form[key]} onChange={(event) => update(key, event.target.value)} className={input} placeholder={placeholder} /></div>;
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#171613]/55 p-0 sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="source-dialog-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-md bg-[#faf8f4] shadow-2xl sm:rounded-md">
        <header className="sticky top-0 z-10 flex items-start justify-between border-b border-[#e2dbd0] bg-[#faf8f4]/95 px-5 py-4 backdrop-blur"><div><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#2a7d6e]">{kindLabel(source.kind)} · Pemeriksaan sumber</p><h2 id="source-dialog-title" className="mt-1 text-2xl font-semibold text-[#1a1917]">Periksa metadata</h2></div><button type="button" onClick={onClose} aria-label="Tutup dialog" className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#e2dbd0] text-[#6b6862]"><X size={17} /></button></header>
        <div className="space-y-5 p-5">
          <div className="rounded-md border border-[#e2dbd0] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#1a1917]">{source.title}</p>{source.fileName && <p className="mt-1 truncate text-xs text-[#6b6862]">{source.fileName}</p>}</div><Pill tone={source.reviewed ? "green" : "amber"} icon={<ShieldCheck size={12} />}>{source.reviewed ? "Diperiksa" : "Belum diperiksa"}</Pill></div><div className="mt-3 space-y-1 border-t border-[#f0ebe2] pt-3">{source.preview.map((line) => <p key={line} className="text-xs leading-5 text-[#6b6862]">{line}</p>)}</div></div>
          {source.extraction === "pending" && <div className="flex gap-2 rounded-md border border-[#f1dba9] bg-[#fef8e8] p-3 text-xs leading-5 text-[#674b16]"><Info size={15} className="mt-0.5 shrink-0" />Isi berkas unggahan belum dapat ditinjau. Anda dapat menggunakan Modul Ajar atau LKPD dari Modulin sebagai acuan terlebih dahulu.</div>}
          <form onSubmit={onSave} className="space-y-4">
            <div><label htmlFor="source-title" className="text-xs font-semibold text-[#444340]">Judul sumber</label><input id="source-title" required value={form.title} onChange={(event) => update("title", event.target.value)} className={input} /></div>
            <div className="grid gap-3 sm:grid-cols-2">{field("subject", "Mata pelajaran", "Contoh: PABP")}{field("level", "Jenjang", "Contoh: SMP")}{field("className", "Kelas", "Contoh: VII")}{field("phase", "Fase", "Contoh: D")}{field("semester", "Semester", "Contoh: Ganjil")}{field("curriculum", "Kurikulum", "Contoh: Kurikulum Merdeka")}{field("topic", "Bab atau topik", "Contoh: Iman kepada kitab")}</div>
            <div><label htmlFor="source-notes" className="text-xs font-semibold text-[#444340]">Catatan pemeriksaan</label><textarea id="source-notes" value={form.notes} onChange={(event) => update("notes", event.target.value)} rows={3} className="mt-1 w-full resize-y rounded-sm border border-[#e2dbd0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a7d6e]" placeholder="Catat koreksi metadata atau hal yang perlu diperhatikan." /></div>
            <div className="flex flex-col-reverse gap-2 border-t border-[#e2dbd0] pt-4 sm:flex-row sm:items-center sm:justify-between"><button type="button" disabled={source.extraction !== "ready"} onClick={onToggleReviewed} className="inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-[#b9d2ca] px-3.5 text-sm font-semibold text-[#246b5e] hover:bg-[#e6f3f0] disabled:cursor-not-allowed disabled:border-[#e2dbd0] disabled:bg-[#f1eee8] disabled:text-[#908c84]" title={source.extraction !== "ready" ? "Dokumen ini belum siap diperiksa." : undefined}>{source.reviewed ? <X size={15} /> : <ShieldCheck size={15} />}{source.reviewed ? "Kembalikan ke belum diperiksa" : "Tandai sudah diperiksa"}</button><div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="h-10 rounded-sm border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862]">Tutup</button><button type="submit" className="h-10 rounded-sm bg-[#2a7d6e] px-4 text-sm font-semibold text-white hover:bg-[#1f6358]">Simpan metadata</button></div></div>
          </form>
        </div>
      </section>
    </div>
  );
}
