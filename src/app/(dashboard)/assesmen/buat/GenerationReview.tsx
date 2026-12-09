"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { AlertCircle, ArrowLeft, Check, ChevronRight, CircleCheck, Download, FileText, History, Plus, RefreshCw, Save, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { saveAssessmentHistory } from "@/lib/assesmen/history";
import { supabase } from "@/lib/supabase/client";
import type {
  ApprovedVersion,
  AssessmentGenerateResponse,
  AssessmentGenerationCounts,
  AssessmentGenerationInput,
  AssessmentGenerationMeta,
  AssessmentQuestion,
  AssessmentQuestionKind,
  AssessmentRegenerateItemResponse,
  StoredDraft,
} from "@/types/assesmen";

export type {
  AssessmentGenerationCounts,
  AssessmentGenerationInput,
  AssessmentGenerationRow,
  AssessmentGenerationSource,
  AssessmentQuestionKind,
} from "@/types/assesmen";

type Step = 4 | 5 | 6;
type ExportKind = "student" | "answer_key" | "blueprint";
type ExportArtifact = { kind: ExportKind; label: string; fileName: string; url: string };
type Props = {
  step: Step;
  setStep: Dispatch<SetStateAction<1 | 2 | 3 | 4 | 5 | 6>>;
  onBackToBlueprint: () => void;
  input: AssessmentGenerationInput;
};

const STORAGE_PREFIX = "modulin_assesmen_generated_draft_v1:";
const QUESTION_LABELS: Record<AssessmentQuestionKind, string> = {
  pg: "Pilihan ganda",
  pg_kompleks: "Pilihan ganda kompleks",
  menjodohkan: "Menjodohkan",
  esai: "Esai",
};
const PROVIDER_LABELS: Record<AssessmentGenerationMeta["provider"], string> = {
  gemini: "Google Gemini",
  groq: "Groq",
  nvidia: "NVIDIA",
  foundry: "Microsoft Foundry",
  openrouter: "OpenRouter",
};
const roundPoints = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const EXPORT_LABELS: Record<ExportKind, string> = {
  student: "Lembar soal siswa",
  answer_key: "Kunci dan pedoman penilaian",
  blueprint: "Kisi-kisi",
};

function docxParagraph(text: string, options: { bold?: boolean; center?: boolean; italic?: boolean } = {}) {
  return new Paragraph({
    alignment: options.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { after: 120 },
    children: [new TextRun({ text, font: "Times New Roman", size: 24, bold: options.bold, italics: options.italic })],
  });
}

function docxTableCell(text: string, header = false) {
  return new TableCell({
    children: [docxParagraph(text, { bold: header })],
    shading: header ? { fill: "E6F3F0" } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "B8C9C5" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "B8C9C5" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "B8C9C5" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "B8C9C5" },
    },
  });
}

function documentHeader(input: AssessmentGenerationInput, title: string) {
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 100 }, children: [new TextRun({ text: input.title || input.examLabel, bold: true, font: "Times New Roman", size: 30 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 220 }, children: [new TextRun({ text: title.toLocaleUpperCase("id-ID"), bold: true, font: "Times New Roman", size: 26 })] }),
    docxParagraph("Mata Pelajaran: " + (input.subject || "........................................")),
    docxParagraph("Jenjang / Kelas: " + [input.level, input.className].filter(Boolean).join(" / ")),
    docxParagraph("Semester: " + (input.semester || "........................................") + "    Tahun Ajaran: ........................................"),
    docxParagraph("Jenis Asesmen: " + input.examLabel + "    Kurikulum: " + (input.curriculum || "........................................")),
  ];
}

/**
 * Urutan kolom jawaban menjodohkan untuk lembar siswa: rotasi 1..n-1 langkah (dari id butir),
 * sehingga tidak ada pasangan yang tetap sebaris dan polanya berbeda antar-butir.
 */
function matchingAnswerOrder(item: AssessmentQuestion): number[] {
  const n = item.pairs.length;
  if (n < 2) return item.pairs.map((_, index) => index);
  let hash = 0;
  for (const char of item.id + "|" + item.number) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const shift = 1 + (hash % (n - 1));
  return item.pairs.map((_, index) => (index + shift) % n);
}

function matchingLetter(position: number) {
  return String.fromCharCode(97 + position);
}

function createAssessmentDocument(input: AssessmentGenerationInput, items: AssessmentQuestion[], kind: ExportKind) {
  const children: (Paragraph | Table)[] = documentHeader(input, EXPORT_LABELS[kind]);
  if (kind === "student") {
    children.push(docxParagraph("Nama: ........................................................    No. Absen: ............"));
    children.push(docxParagraph("Kelas: " + (input.className || "........................") + "    Hari/Tanggal: ........................................"));
    children.push(docxParagraph("Jumlah soal: " + items.length + "    Nilai maksimum: " + input.maxPoints));
    children.push(docxParagraph("Petunjuk: Bacalah setiap soal dengan teliti. Kerjakan secara mandiri dan tuliskan jawaban pada tempat yang tersedia."));
    items.forEach((item) => {
      children.push(docxParagraph(item.number + ". " + item.prompt, { bold: true }));
      if (item.kind === "pg" || item.kind === "pg_kompleks") {
        item.options.forEach((option) => children.push(docxParagraph("   " + option.label + ". " + option.text)));
      }
      if (item.kind === "menjodohkan") {
        children.push(docxParagraph("Pasangkan setiap pernyataan dengan jawaban yang tepat."));
        item.pairs.forEach((pair, index) => children.push(docxParagraph("   " + (index + 1) + ". " + pair.left + "  (....)")));
        children.push(docxParagraph("Pilihan jawaban:"));
        matchingAnswerOrder(item).forEach((pairIndex, position) => children.push(docxParagraph("   " + matchingLetter(position) + ". " + item.pairs[pairIndex].right)));
      }
      if (item.kind === "esai") {
        children.push(docxParagraph("Jawaban:"));
        for (let line = 0; line < 4; line += 1) children.push(docxParagraph("________________________________________________________________________________"));
      }
      children.push(docxParagraph(""));
    });
  } else if (kind === "answer_key") {
    children.push(docxParagraph("Jumlah soal: " + items.length + "    Nilai maksimum: " + input.maxPoints));
    children.push(docxParagraph("Aturan skor pilihan ganda kompleks: " + (input.complexScoring === "all_or_nothing" ? "semua kunci harus tepat untuk mendapat skor" : "skor parsial tanpa nilai negatif")));
    items.forEach((item) => {
      children.push(docxParagraph(item.number + ". " + kindName(item.kind) + " — " + item.points + " poin", { bold: true }));
      if (item.kind === "pg" || item.kind === "pg_kompleks") {
        const correct = item.options.filter((option) => option.isCorrect).map((option) => option.label + ". " + option.text);
        children.push(docxParagraph("Kunci: " + correct.join("; ")));
      } else if (item.kind === "menjodohkan") {
        const order = matchingAnswerOrder(item);
        item.pairs.forEach((pair, index) => children.push(docxParagraph((index + 1) + ". " + pair.left + " → " + matchingLetter(order.indexOf(index)) + ". " + pair.right)));
      } else {
        children.push(docxParagraph("Jawaban yang diharapkan: " + item.answerKey));
        children.push(docxParagraph("Pedoman penilaian:"));
        item.rubric.forEach((criterion) => children.push(docxParagraph("• " + criterion.criterion + " — " + criterion.points + " poin")));
      }
      children.push(docxParagraph(""));
    });
  } else {
    children.push(docxParagraph("Jumlah butir: " + items.length + "    Nilai maksimum: " + input.maxPoints));
    const rows = [
      new TableRow({ children: ["No", "Materi", "Indikator Soal", "Bentuk Soal"].map((label) => docxTableCell(label, true)) }),
      ...items.map((item) => new TableRow({ children: [
        docxTableCell(String(item.number)),
        docxTableCell(item.chapter),
        docxTableCell(item.indicator),
        docxTableCell(kindName(item.kind)),
      ] })),
    ];
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
  }
  return new Document({
    styles: { default: { document: { run: { font: "Times New Roman", size: 24 } } } },
    sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } }, children }],
  });
}

function safeFilePart(value: string) {
  return value.normalize("NFKD").replace(/[\\/:*?\"<>|]/g, " ").replace(/\s+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").replace(/^-|-$/g, "").slice(0, 80) || "asesmen";
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}
function kindName(kind: AssessmentQuestionKind) {
  return QUESTION_LABELS[kind];
}
function cloneItems(items: AssessmentQuestion[]) {
  return JSON.parse(JSON.stringify(items)) as AssessmentQuestion[];
}
/** Payload API tanpa fingerprint (fingerprint hanya kunci draf lokal). */
function assessmentPayload(input: AssessmentGenerationInput) {
  return { ...input, fingerprint: undefined };
}

/** Header API asesmen: sesi Google (NextAuth) terkirim lewat cookie; sesi email (Supabase) lewat Bearer token. */
async function assessmentRequestHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Tanpa sesi Supabase: server tetap memeriksa cookie NextAuth.
  }
  return headers;
}

async function readApiJson<T extends { success: boolean; error?: string }>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    const message = response.status === 504 || response.status === 408
      ? "Server tidak merespons tepat waktu. Coba lagi atau kurangi jumlah soal per generasi."
      : "Respons server tidak dapat dibaca (HTTP " + response.status + ").";
    return { success: false, error: message } as T;
  }
}

function isAbortError(error: unknown) {
  return error instanceof DOMException ? error.name === "AbortError" : error instanceof Error && error.name === "AbortError";
}

function isValidQuestionList(value: unknown): value is AssessmentQuestion[] {
  return Array.isArray(value) && value.every((item) => item && typeof item === "object" && typeof (item as AssessmentQuestion).id === "string" && typeof (item as AssessmentQuestion).number === "number");
}

function hasPreviewPlaceholder(items: AssessmentQuestion[]) {
  return items.some((item) => item.prompt.includes("[CONTOH]"));
}

function questionAnswerSummary(item: AssessmentQuestion) {
  if (item.kind === "pg" || item.kind === "pg_kompleks") {
    const keys = item.options.filter((option) => option.isCorrect).map((option) => option.label);
    return keys.length ? keys.join(", ") : "Belum ada kunci";
  }
  if (item.kind === "menjodohkan") {
    return item.pairs.map((pair, index) => (index + 1) + ". " + pair.left + " → " + pair.right).join(" · ");
  }
  return item.answerKey || "Belum ada jawaban yang diharapkan";
}

export default function AssessmentGenerationReview({ step, setStep, onBackToBlueprint, input }: Props) {
  const storageKey = STORAGE_PREFIX + stableHash(input.fingerprint);
  const [loadedKey, setLoadedKey] = useState("");
  const [items, setItems] = useState<AssessmentQuestion[]>([]);
  const [versions, setVersions] = useState<ApprovedVersion[]>([]);
  const [versionNumber, setVersionNumber] = useState(1);
  const [assessmentStatus, setAssessmentStatus] = useState<StoredDraft["assessmentStatus"]>("DRAFT");
  const [generationStatus, setGenerationStatus] = useState<StoredDraft["generationStatus"]>("idle");
  const [generationError, setGenerationError] = useState("");
  const [editorNotice, setEditorNotice] = useState("");
  const [viewingVersion, setViewingVersion] = useState<number | null>(null);
  const [selectedExports, setSelectedExports] = useState<Record<ExportKind, boolean>>({ student: true, answer_key: true, blueprint: true });
  const [exportStatus, setExportStatus] = useState<"idle" | "generating" | "success" | "failed">("idle");
  const [exportMessage, setExportMessage] = useState("");
  const [exportArtifacts, setExportArtifacts] = useState<ExportArtifact[]>([]);
  const [aiConsent, setAiConsent] = useState(false);
  const [lastGeneration, setLastGeneration] = useState<AssessmentGenerationMeta | undefined>(undefined);
  const [regeneratingItemId, setRegeneratingItemId] = useState<string | null>(null);
  const exportUrls = useRef<string[]>([]);
  const generationAbort = useRef<AbortController | null>(null);
  const regenerateAbort = useRef<AbortController | null>(null);

  useEffect(() => () => {
    // Navigasi keluar: batalkan request tanpa menandai draf gagal.
    generationAbort.current?.abort();
    regenerateAbort.current?.abort();
    exportUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    let saved: StoredDraft | null = null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) saved = JSON.parse(raw) as StoredDraft;
    } catch {
      saved = null;
    }
    if (saved && Array.isArray(saved.items) && Array.isArray(saved.versions)) {
      setItems(saved.items);
      setVersions(saved.versions);
      setVersionNumber(Math.max(1, saved.versionNumber || 1));
      setAssessmentStatus(saved.assessmentStatus || "DRAFT");
      setGenerationStatus(saved.generationStatus === "generating" ? "failed" : saved.generationStatus || "idle");
      setGenerationError(
        saved.generationStatus === "generating"
          ? "Generasi sebelumnya terhenti sebelum selesai (halaman ditutup atau dimuat ulang). Draf sebelumnya tetap tersedia."
          : saved.generationError || ""
      );
      setLastGeneration(saved.lastGeneration);
    }
    setLoadedKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (loadedKey !== storageKey) return;
    const stored: StoredDraft = {
      items,
      versions,
      versionNumber,
      assessmentStatus,
      generationStatus,
      generationError,
      lastGeneration,
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(stored));
    } catch {
      setEditorNotice("Penyimpanan lokal penuh atau tidak tersedia. Draf mungkin tidak tersimpan di browser ini.");
    }
  }, [assessmentStatus, generationError, generationStatus, items, lastGeneration, loadedKey, storageKey, versionNumber, versions]);

  const totalPlanned = Object.values(input.counts).reduce((sum, count) => sum + count, 0);
  const totalPoints = roundPoints(items.reduce((sum, item) => sum + (Number(item.points) || 0), 0));
  const actualCounts = useMemo(() => {
    const totals: AssessmentGenerationCounts = { pg: 0, pg_kompleks: 0, menjodohkan: 0, esai: 0 };
    items.forEach((item) => { totals[item.kind] += 1; });
    return totals;
  }, [items]);

  function draftIssues() {
    const issues: string[] = [];
    if (items.length !== totalPlanned) issues.push("Jumlah butir aktual harus sama dengan alokasi kisi-kisi.");
    (Object.keys(QUESTION_LABELS) as AssessmentQuestionKind[]).forEach((kind) => {
      if (actualCounts[kind] !== input.counts[kind]) {
        issues.push("Jumlah " + kindName(kind) + " " + actualCounts[kind] + " dari " + input.counts[kind] + ".");
      }
    });
    if (Math.abs(totalPoints - input.maxPoints) > 0.01) {
      issues.push("Total skor butir " + totalPoints + " harus sama dengan maksimum " + input.maxPoints + ".");
    }
    items.forEach((item) => {
      const title = "Soal " + item.number + ": ";
      if (!item.prompt.trim() || item.prompt.includes("[CONTOH]")) issues.push(title + "isi naskah soal final.");
      if (!item.indicator.trim()) issues.push(title + "indikator belum terisi.");
      if (!Number.isFinite(item.points) || item.points <= 0) issues.push(title + "skor harus lebih dari 0.");
      if (input.sourceMode === "library" && item.sourceReferences.length === 0) issues.push(title + "referensi sumber belum tersedia.");
      if (item.kind === "pg" || item.kind === "pg_kompleks") {
        if (item.options.length < 2 || item.options.some((option) => !option.text.trim() || option.text.includes("[CONTOH]"))) {
          issues.push(title + "lengkapi semua opsi jawaban.");
        }
        const keyCount = item.options.filter((option) => option.isCorrect).length;
        if (item.kind === "pg" && keyCount !== 1) issues.push(title + "PG harus memiliki tepat satu kunci benar.");
        if (item.kind === "pg_kompleks" && keyCount < 2) issues.push(title + "PG kompleks harus memiliki minimal dua kunci benar.");
      }
      if (item.kind === "menjodohkan" && (!item.pairs.length || item.pairs.some((pair) =>
        !pair.left.trim() || !pair.right.trim() || pair.left.includes("[CONTOH]") || pair.right.includes("[CONTOH]")
      ))) issues.push(title + "lengkapi seluruh pasangan.");
      if (item.kind === "esai") {
        if (!item.answerKey.trim() || item.answerKey.includes("[CONTOH]")) issues.push(title + "isi jawaban yang diharapkan.");
        if (!item.rubric.length || item.rubric.some((criterion) =>
          !criterion.criterion.trim() || criterion.criterion.includes("[CONTOH]") || criterion.points <= 0
        )) issues.push(title + "lengkapi kriteria rubrik dan skornya.");
        const rubricPoints = roundPoints(item.rubric.reduce((sum, criterion) => sum + (Number(criterion.points) || 0), 0));
        if (Math.abs(rubricPoints - item.points) > 0.01) issues.push(title + "total skor rubrik harus sama dengan skor soal.");
      }
      if (!item.reviewed) issues.push(title + "belum ditandai sudah ditinjau.");
    });
    return issues;
  }

  const issues = draftIssues();
  const canApprove = items.length > 0 && issues.length === 0 && assessmentStatus !== "APPROVED";
  const viewedSnapshot = versions.find((version) => version.number === viewingVersion);

  async function startAiGeneration() {
    if (!aiConsent || generationStatus === "generating") return;
    generationAbort.current?.abort();
    const controller = new AbortController();
    generationAbort.current = controller;
    setGenerationError("");
    setEditorNotice("");
    setGenerationStatus("generating");
    try {
      const response = await fetch("/api/assesmen/generate", {
        method: "POST",
        headers: await assessmentRequestHeaders(),
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({ ...assessmentPayload(input), consentAccepted: true }),
      });
      const data = await readApiJson<AssessmentGenerateResponse>(response);
      if (controller.signal.aborted) return;
      if (!response.ok || !data.success || !isValidQuestionList(data.items) || !data.provider) {
        // Gagal: items, versi, dan draf lokal tidak disentuh.
        setGenerationStatus("failed");
        setGenerationError(data.error || "Generasi AI gagal (HTTP " + response.status + ").");
        return;
      }
      const generated = data.items;
      setItems(generated);
      setLastGeneration({
        provider: data.provider,
        model: data.model || "",
        ragCount: data.ragSources?.length || 0,
        generatedAt: new Date().toISOString(),
        warnings: data.warnings || [],
      });
      saveAssessmentHistory({
        id: stableHash(input.fingerprint),
        title: input.title || input.examLabel,
        examLabel: input.examLabel,
        subject: input.subject,
        className: input.className,
        itemCount: generated.length,
        status: "NEEDS_REVIEW",
        updatedAt: new Date().toISOString(),
      });
      if (assessmentStatus === "APPROVED") {
        setVersionNumber((current) => Math.max(current, ...versions.map((version) => version.number), 0) + 1);
      }
      setAssessmentStatus("NEEDS_REVIEW");
      setGenerationStatus("ready");
      setStep(5);
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) return;
      setGenerationStatus("failed");
      setGenerationError("Koneksi ke server terputus. Periksa jaringan lalu coba lagi.");
    } finally {
      if (generationAbort.current === controller) generationAbort.current = null;
    }
  }

  function updateQuestion(id: string, patch: Partial<AssessmentQuestion>) {
    const contentChanged = Object.keys(patch).some((key) => key !== "reviewed");
    setItems((previous) => previous.map((item) => item.id === id
      ? { ...item, ...patch, reviewed: contentChanged ? false : (patch.reviewed ?? item.reviewed) }
      : item));
    if (contentChanged) setAssessmentStatus("NEEDS_REVIEW");
    setEditorNotice("");
  }

  function removeQuestion(id: string) {
    setItems((previous) => previous.filter((item) => item.id !== id)
      .map((item, index) => ({ ...item, number: index + 1, reviewed: false })));
    setAssessmentStatus("NEEDS_REVIEW");
    setEditorNotice("Butir dihapus. Kisi-kisi dan jumlah soal harus disesuaikan sebelum versi dapat disetujui.");
  }

  async function regenerateQuestion(item: AssessmentQuestion) {
    if (regeneratingItemId) return;
    if (!aiConsent) {
      setEditorNotice("Centang persetujuan privasi AI terlebih dahulu sebelum membuat ulang butir.");
      return;
    }
    if (!item.chapter.trim() || !item.indicator.trim() || !(item.points > 0)) {
      setEditorNotice("Soal " + item.number + ": isi materi, indikator, dan skor lebih dari 0 sebelum dibuat ulang.");
      return;
    }
    regenerateAbort.current?.abort();
    const controller = new AbortController();
    regenerateAbort.current = controller;
    setRegeneratingItemId(item.id);
    setEditorNotice("");
    try {
      const response = await fetch("/api/assesmen/regenerate-item", {
        method: "POST",
        headers: await assessmentRequestHeaders(),
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({
          assessment: assessmentPayload(input),
          target: {
            id: item.id,
            number: item.number,
            kind: item.kind,
            chapter: item.chapter,
            indicator: item.indicator,
            points: item.points,
            previousPrompt: item.prompt.slice(0, 4000),
          },
          consentAccepted: true,
        }),
      });
      const data = await readApiJson<AssessmentRegenerateItemResponse>(response);
      if (controller.signal.aborted) return;
      const replacement = data.item;
      if (!response.ok || !data.success || !replacement || !isValidQuestionList([replacement])) {
        setEditorNotice("Soal " + item.number + " gagal dibuat ulang: " + (data.error || "HTTP " + response.status) + " Butir lama tetap utuh.");
        return;
      }
      setItems((previous) => previous.map((current) => current.id === item.id
        ? { ...replacement, id: item.id, number: current.number, reviewed: false }
        : current));
      setAssessmentStatus("NEEDS_REVIEW");
      const providerLabel = data.provider ? PROVIDER_LABELS[data.provider] : "AI";
      setEditorNotice("Soal " + item.number + " dibuat ulang oleh " + providerLabel + (data.model ? " (" + data.model + ")" : "") + ". Tinjau isinya sebelum menandai sudah ditinjau." + (data.warnings?.length ? " " + data.warnings.join(" ") : ""));
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) return;
      setEditorNotice("Soal " + item.number + " gagal dibuat ulang karena koneksi terputus. Butir lama tetap utuh.");
    } finally {
      if (regenerateAbort.current === controller) {
        regenerateAbort.current = null;
        setRegeneratingItemId(null);
      }
    }
  }

  function approveVersion() {
    if (!canApprove) {
      setEditorNotice("Selesaikan validasi dan tandai semua butir sudah ditinjau sebelum menyetujui versi.");
      return;
    }
    const snapshot: ApprovedVersion = {
      number: versionNumber,
      savedAt: new Date().toISOString(),
      title: input.title,
      items: cloneItems(items),
    };
    setVersions((previous) => [...previous.filter((version) => version.number !== versionNumber), snapshot]
      .sort((left, right) => left.number - right.number));
    setAssessmentStatus("APPROVED");
    saveAssessmentHistory({
      id: stableHash(input.fingerprint),
      title: input.title || input.examLabel,
      examLabel: input.examLabel,
      subject: input.subject,
      className: input.className,
      itemCount: items.length,
      status: "APPROVED",
      updatedAt: snapshot.savedAt,
    });
    setEditorNotice("Versi " + versionNumber + " disetujui dan disimpan di browser ini.");
  }

  function beginRevision(sourceItems = items) {
    const nextVersion = Math.max(versionNumber, ...versions.map((version) => version.number), 0) + 1;
    setVersionNumber(nextVersion);
    setItems(cloneItems(sourceItems).map((item, index) => ({ ...item, number: index + 1, reviewed: false })));
    setAssessmentStatus("NEEDS_REVIEW");
    setViewingVersion(null);
    setEditorNotice("Versi " + nextVersion + " dibuat sebagai draf baru. Tinjau seluruh perubahan sebelum disetujui.");
  }

  async function generateExports() {
    const approvedVersion = versions.find((version) => version.number === versionNumber);
    const selectedKinds = (Object.keys(EXPORT_LABELS) as ExportKind[]).filter((kind) => selectedExports[kind]);
    if (assessmentStatus !== "APPROVED" || !approvedVersion) {
      setExportStatus("failed");
      setExportMessage("Setujui versi asesmen terlebih dahulu sebelum membuat DOCX.");
      return;
    }
    if (!selectedKinds.length) {
      setExportStatus("failed");
      setExportMessage("Pilih minimal satu dokumen untuk dibuat.");
      return;
    }
    setExportStatus("generating");
    setExportMessage("Membuat " + selectedKinds.length + " dokumen DOCX dari versi " + approvedVersion.number + "…");
    const baseName = safeFilePart(input.title || input.examLabel);
    const generated: { kind: ExportKind; label: string; fileName: string; blob: Blob }[] = [];
    try {
      for (const kind of selectedKinds) {
        const blob = await Packer.toBlob(createAssessmentDocument(input, approvedVersion.items, kind));
        generated.push({
          kind,
          label: EXPORT_LABELS[kind],
          fileName: baseName + "-V" + approvedVersion.number + "-" + safeFilePart(EXPORT_LABELS[kind]) + ".docx",
          blob,
        });
      }
      const nextArtifacts = generated.map((artifact) => ({ ...artifact, url: URL.createObjectURL(artifact.blob) }));
      exportUrls.current.forEach((url) => URL.revokeObjectURL(url));
      exportUrls.current = nextArtifacts.map((artifact) => artifact.url);
      setExportArtifacts(nextArtifacts);
      setExportStatus("success");
      setExportMessage(generated.length + " dokumen DOCX selesai dibuat dari versi " + approvedVersion.number + ".");
    } catch (error) {
      setExportStatus("failed");
      setExportMessage(error instanceof Error ? error.message : "DOCX gagal dibuat. Silakan coba lagi.");
    }
  }

  const exportVersion = versions.find((version) => version.number === versionNumber);

  const statusLabel = assessmentStatus === "APPROVED"
    ? "Disetujui"
    : assessmentStatus === "NEEDS_REVIEW"
      ? "Perlu ditinjau"
      : "Draf";

  return (
    <div className="space-y-5">
      {step === 4 && <section className="space-y-5 rounded-2xl border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <StepTitle number="04" title="Generasi soal dan validasi" detail="Periksa ringkasan input, berikan persetujuan, lalu minta AI menyusun draf soal, kunci, rubrik, dan kisi-kisi." />
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#c8d9d4] bg-[#f3f8f6] px-3 py-1.5 text-[11px] font-semibold text-[#246b5e]"><Sparkles size={13} />AI + RAG · Failover multi-LLM</span>
        </div>

        <div className="flex gap-3 rounded-xl border border-[#d7e7e2] bg-[#f3f8f6] p-4 text-xs leading-5 text-[#416b60]">
          <Sparkles size={17} className="mt-0.5 shrink-0" />
          <p>Server menyusun draf per kelompok maksimal 8 soal berdasarkan aturan asesmen dan {input.sourceMode === "manual" ? "materi serta indikator kisi-kisi yang Anda isi" : "potongan materi dari Modul/LKPD terpilih"}. Nomor, tipe, indikator, dan skor dikunci server sesuai kisi-kisi. Bila layanan utama sibuk, sistem otomatis beralih ke layanan cadangan. Paket besar bisa membutuhkan 20–60 detik.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Summary label="Jenis asesmen" value={input.examLabel} />
          <Summary label="Mapel / kelas" value={[input.subject, input.className].filter(Boolean).join(" · ") || "Belum diisi"} />
          <Summary label="Sumber / mode" value={input.sourceMode === "manual" ? "Buat Sendiri" : input.sources.length + " referensi"} />
          <Summary label="Soal / skor maks." value={totalPlanned + " soal · " + input.maxPoints + " poin"} />
        </div>

        <div className="rounded-xl border border-[#e2dbd8] bg-[#faf8f4] p-4">
          <h3 className="text-sm font-semibold text-[#1a1917]">Cakupan kisi-kisi</h3>
          <div className="mt-3 space-y-2">
            {input.rows.map((row) => <div key={row.id} className="flex flex-col gap-1 rounded-lg bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-xs font-semibold text-[#1a1917]">{row.chapter}</p><p className="mt-1 text-[11px] text-[#6b6862]">{row.indicator}</p></div>
              <p className="text-[10px] font-medium text-[#6b6862]">{(Object.keys(QUESTION_LABELS) as AssessmentQuestionKind[]).filter((kind) => row.counts[kind] > 0).map((kind) => kindName(kind) + ": " + row.counts[kind]).join(" · ")}</p>
            </div>)}
          </div>
        </div>

        <div className="rounded-xl border border-[#d7e7e2] bg-[#f3f8f6] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#246b5e]"><ShieldCheck size={17} />Validasi sebelum mulai</div>
          <ul className="mt-2 space-y-1 text-xs leading-5 text-[#416b60]">
            <li>• {input.rows.length} baris kisi-kisi sudah diteruskan ke kontrak generasi.</li>
            <li>• Jumlah permintaan {totalPlanned}; total skor {input.maxPoints} dan aturan PG kompleks {input.complexScoring === "all_or_nothing" ? "semua-benar" : "parsial tanpa skor negatif"}.</li>
            <li>• Setiap soal akan membawa indikator serta referensi Modul/LKPD atau label Buat Sendiri.</li>
          </ul>
        </div>

        <AiConsent checked={aiConsent} disabled={generationStatus === "generating"} sourceMode={input.sourceMode} sourceCount={input.sources.length} onChange={setAiConsent} />

        {generationError && <div role="alert" className="flex gap-3 rounded-xl border border-[#f0c9bf] bg-[#fff4f0] p-4 text-sm text-[#8c4436]"><AlertCircle size={18} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Generasi AI gagal</p><p className="mt-1 text-xs leading-5">{generationError} Draf yang sebelumnya tersimpan tidak berubah; Anda dapat mencoba lagi.</p></div></div>}
        {items.length > 0 && generationStatus === "failed" && <button type="button" onClick={() => setStep(5)} className="rounded-lg border border-[#c8d9d4] px-3 py-2 text-xs font-semibold text-[#246b5e]">Buka draf tersimpan ({items.length} soal)</button>}
        {items.length > 0 && generationStatus !== "generating" && <p className="text-[11px] leading-5 text-[#77736c]">Generasi ulang penuh akan mengganti {items.length} butir draf saat ini setelah berhasil. Versi yang sudah disetujui tetap ada di riwayat.</p>}

        <div className="flex flex-col-reverse justify-between gap-2 border-t border-[#ebe5db] pt-4 sm:flex-row">
          <button type="button" disabled={generationStatus === "generating"} onClick={onBackToBlueprint} className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862] disabled:opacity-50"><ArrowLeft size={16} />Kembali ke kisi-kisi</button>
          <button type="button" disabled={generationStatus === "generating" || !aiConsent || !input.rows.length || !totalPlanned} onClick={() => void startAiGeneration()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#2a7d6e] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{generationStatus === "generating" ? "Menyusun soal dengan AI…" : items.length ? "Ulangi generasi AI" : "Mulai generasi AI"}<ChevronRight size={16} /></button>
        </div>
      </section>}

      {step === 5 && <section className="space-y-5 rounded-2xl border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <StepTitle number="05" title="Editor dan persetujuan" detail="Edit naskah, kunci, rubrik, skor, indikator, serta cek referensi sebelum menyetujui versi." />
          <span className={"inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold " + (assessmentStatus === "APPROVED" ? "bg-[#e9f5ee] text-[#35764d]" : "bg-[#fff6df] text-[#8a650e]")}><CircleCheck size={13} />V{versionNumber} · {statusLabel}</span>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-[#d7e7e2] bg-[#f3f8f6] p-4 sm:flex-row sm:items-start">
          <Save size={17} className="mt-0.5 shrink-0 text-[#246b5e]" />
          <div className="text-xs leading-5 text-[#416b60]"><p className="font-semibold">Draf tersimpan di browser ini</p><p>Ini penyimpanan lokal, belum tersinkron ke akun/server. Draf dan riwayat versi tetap dipertahankan jika generasi AI gagal.</p></div>
        </div>
        {items.length > 0 && hasPreviewPlaceholder(items)
          ? <div className="flex gap-3 rounded-xl border border-[#f1dba9] bg-[#fef8e8] p-4 text-xs leading-5 text-[#674b16]"><AlertCircle size={17} className="mt-0.5 shrink-0" /><p>Draf ini berasal dari pratinjau struktur lama bertanda [CONTOH]. Jalankan generasi AI di tahap 4 atau ganti seluruh teks [CONTOH] sebelum menyetujui.</p></div>
          : lastGeneration && items.length > 0 && <div className="flex gap-3 rounded-xl border border-[#f1dba9] bg-[#fef8e8] p-4 text-xs leading-5 text-[#674b16]"><AlertCircle size={17} className="mt-0.5 shrink-0" /><div><p>Draf dihasilkan oleh AI ({PROVIDER_LABELS[lastGeneration.provider] || lastGeneration.provider}{lastGeneration.model ? " / " + lastGeneration.model : ""}) berbasis {lastGeneration.ragCount} rujukan RAG. Periksa setiap butir, kunci, rubrik, dan kutipan sumber sebelum menyetujui.</p>{lastGeneration.warnings && lastGeneration.warnings.length > 0 && <ul className="mt-1 space-y-0.5">{lastGeneration.warnings.map((warning, index) => <li key={index}>• {warning}</li>)}</ul>}</div></div>}
        {items.length > 0 && !aiConsent && assessmentStatus !== "APPROVED" && <AiConsent compact checked={aiConsent} disabled={Boolean(regeneratingItemId)} sourceMode={input.sourceMode} sourceCount={input.sources.length} onChange={setAiConsent} />}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Summary label="Butir saat ini" value={items.length + " / " + totalPlanned} />
          <Summary label="Skor saat ini" value={totalPoints + " / " + input.maxPoints} />
          <Summary label="Sudah ditinjau" value={items.filter((item) => item.reviewed).length + " / " + items.length} />
          <Summary label="Versi disetujui" value={versions.length.toString()} />
        </div>

        {items.length === 0 && <div className="rounded-xl border border-dashed border-[#e2dbd0] p-8 text-center"><p className="text-sm font-semibold">Belum ada draf soal.</p><button type="button" onClick={() => setStep(4)} className="mt-3 rounded-lg bg-[#2a7d6e] px-3 py-2 text-xs font-semibold text-white">Buka tahap generasi</button></div>}

        {items.length > 0 && <>
          <div className={"rounded-xl border p-4 " + (issues.length ? "border-[#f0c9bf] bg-[#fff4f0]" : "border-[#b9d2ca] bg-[#f3f8f6]")}>
            <div className="flex items-center gap-2 text-sm font-semibold">{issues.length ? <AlertCircle size={17} className="text-[#a54b3e]" /> : <ShieldCheck size={17} className="text-[#246b5e]" />}{issues.length ? "Masih ada yang perlu diperbaiki" : "Validasi struktur lolos"}</div>
            {issues.length > 0
              ? <ul className="mt-2 max-h-36 space-y-1 overflow-auto text-xs leading-5 text-[#8c4436]">{issues.map((issue, index) => <li key={index}>• {issue}</li>)}</ul>
              : <p className="mt-1 text-xs text-[#416b60]">Jumlah, skor, kunci/rubrik, dan tinjauan setiap butir sudah memenuhi aturan paket.</p>}
          </div>

          <div className="space-y-4">
            {items.map((item) => <article key={item.id} className="rounded-xl border border-[#e2dbd0] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eee8de] pb-3">
                <div><p className="text-xs font-bold uppercase tracking-wide text-[#2a7d6e]">Soal {item.number} · {kindName(item.kind)} · {item.points} poin</p><p className="mt-1 text-xs text-[#6b6862]">{item.chapter} · {item.indicator}</p></div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#444340]"><input type="checkbox" checked={item.reviewed} disabled={assessmentStatus === "APPROVED"} onChange={(event) => updateQuestion(item.id, { reviewed: event.target.checked })} className="h-4 w-4 accent-[#2a7d6e]" />Sudah saya tinjau</label>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold text-[#5c574d]">Materi / bab<input disabled={assessmentStatus === "APPROVED"} value={item.chapter} onChange={(event) => updateQuestion(item.id, { chapter: event.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" /></label>
                <label className="block text-[11px] font-semibold text-[#5c574d]">Indikator<input disabled={assessmentStatus === "APPROVED"} value={item.indicator} onChange={(event) => updateQuestion(item.id, { indicator: event.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" /></label>
              </div>

              <label className="mt-3 block text-[11px] font-semibold text-[#5c574d]">Naskah soal<textarea disabled={assessmentStatus === "APPROVED"} value={item.prompt} onChange={(event) => updateQuestion(item.id, { prompt: event.target.value })} rows={3} className="mt-1 w-full rounded-lg border border-[#e2dbd0] p-3 text-sm leading-5 disabled:bg-[#f5f0e6]" /></label>

              {(item.kind === "pg" || item.kind === "pg_kompleks") && <div className="mt-3 rounded-lg border border-[#eee8de] p-3">
                <p className="text-[11px] font-semibold text-[#5c574d]">Opsi jawaban · centang kunci yang benar</p>
                <div className="mt-2 space-y-2">{item.options.map((option, optionIndex) => <div key={option.label} className="flex items-center gap-2">
                  <label className="flex w-10 shrink-0 items-center gap-2 text-xs font-semibold text-[#5c574d]"><input type="checkbox" disabled={assessmentStatus === "APPROVED"} checked={option.isCorrect} aria-label={"Tandai opsi " + option.label + " sebagai kunci"} onChange={(event) => {
                    const options = item.options.map((current, index) => index === optionIndex ? { ...current, isCorrect: event.target.checked } : current);
                    updateQuestion(item.id, { options });
                  }} className="h-4 w-4 accent-[#2a7d6e]" />{option.label}</label>
                  <input disabled={assessmentStatus === "APPROVED"} value={option.text} onChange={(event) => {
                    const options = item.options.map((current, index) => index === optionIndex ? { ...current, text: event.target.value } : current);
                    updateQuestion(item.id, { options });
                  }} aria-label={"Teks opsi " + option.label} className="h-9 min-w-0 flex-1 rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" />
                </div>)}</div>
                <p className="mt-2 text-[10px] text-[#6b6862]">Kunci saat ini: {questionAnswerSummary(item)}{item.kind === "pg_kompleks" ? " · minimal dua jawaban benar" : " · tepat satu jawaban benar"}</p>
              </div>}

              {item.kind === "menjodohkan" && <div className="mt-3 rounded-lg border border-[#eee8de] p-3">
                <p className="text-[11px] font-semibold text-[#5c574d]">Pasangan pernyataan dan jawaban</p>
                <div className="mt-2 space-y-2">{item.pairs.map((pair, pairIndex) => <div key={pairIndex} className="grid gap-2 sm:grid-cols-2">
                  <input disabled={assessmentStatus === "APPROVED"} value={pair.left} onChange={(event) => {
                    const pairs = item.pairs.map((current, index) => index === pairIndex ? { ...current, left: event.target.value } : current);
                    updateQuestion(item.id, { pairs });
                  }} aria-label={"Pernyataan pasangan " + (pairIndex + 1)} className="h-9 rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" />
                  <input disabled={assessmentStatus === "APPROVED"} value={pair.right} onChange={(event) => {
                    const pairs = item.pairs.map((current, index) => index === pairIndex ? { ...current, right: event.target.value } : current);
                    updateQuestion(item.id, { pairs });
                  }} aria-label={"Jawaban pasangan " + (pairIndex + 1)} className="h-9 rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" />
                </div>)}</div>
                <p className="mt-2 text-[10px] text-[#6b6862]">Kunci pasangan: {questionAnswerSummary(item)}</p>
              </div>}

              {item.kind === "esai" && <div className="mt-3 space-y-3 rounded-lg border border-[#eee8de] p-3">
                <label className="block text-[11px] font-semibold text-[#5c574d]">Jawaban yang diharapkan<textarea disabled={assessmentStatus === "APPROVED"} value={item.answerKey} onChange={(event) => updateQuestion(item.id, { answerKey: event.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-[#e2dbd0] p-2 text-xs disabled:bg-[#f5f0e6]" /></label>
                <div><p className="text-[11px] font-semibold text-[#5c574d]">Rubrik esai (total saat ini {roundPoints(item.rubric.reduce((sum, criterion) => sum + criterion.points, 0))} poin)</p>
                  <div className="mt-2 space-y-2">{item.rubric.map((criterion, criterionIndex) => <div key={criterion.id} className="grid gap-2 sm:grid-cols-[1fr_100px_auto]">
                    <input disabled={assessmentStatus === "APPROVED"} value={criterion.criterion} onChange={(event) => {
                      const rubric = item.rubric.map((current, index) => index === criterionIndex ? { ...current, criterion: event.target.value } : current);
                      updateQuestion(item.id, { rubric });
                    }} aria-label="Kriteria rubrik" className="h-9 rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" />
                    <input disabled={assessmentStatus === "APPROVED"} type="number" min={0} step={0.01} value={criterion.points} onChange={(event) => {
                      const rubric = item.rubric.map((current, index) => index === criterionIndex ? { ...current, points: Number(event.target.value) || 0 } : current);
                      updateQuestion(item.id, { rubric });
                    }} aria-label="Skor kriteria" className="h-9 rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" />
                    <button type="button" disabled={assessmentStatus === "APPROVED"} onClick={() => updateQuestion(item.id, { rubric: item.rubric.filter((_, index) => index !== criterionIndex) })} className="h-9 rounded-lg border border-[#e2dbd0] px-3 text-[10px] font-semibold text-[#8a625a] disabled:opacity-40">Hapus</button>
                  </div>)}</div>
                  <button type="button" disabled={assessmentStatus === "APPROVED"} onClick={() => updateQuestion(item.id, { rubric: [...item.rubric, { id: "rubric-" + Date.now(), criterion: "", points: 0 }] })} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#c8d9d4] px-2.5 py-1.5 text-[10px] font-semibold text-[#246b5e] disabled:opacity-40"><Plus size={12} />Tambah kriteria</button>
                </div>
              </div>}

              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_150px]">
                <div className="rounded-lg bg-[#faf8f4] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#77736c]">Referensi</p>{item.sourceReferences.length
                  ? <ul className="mt-1 space-y-1 text-xs text-[#5c574d]">{item.sourceReferences.map((reference) => <li key={reference.id}>• {reference.kind}: {reference.title} · {reference.chapter}{reference.excerpt && <blockquote className="mt-1 border-l-2 border-[#c8d9d4] pl-2 text-[11px] italic leading-5 text-[#6b6862]">“{reference.excerpt}”</blockquote>}</li>)}</ul>
                  : <p className="mt-1 text-xs text-[#5c574d]">Buat Sendiri · tanpa dokumen referensi</p>}</div>
                <label className="block text-[11px] font-semibold text-[#5c574d]">Skor butir<input disabled={assessmentStatus === "APPROVED"} type="number" min={0} step={0.01} value={item.points} onChange={(event) => updateQuestion(item.id, { points: Number(event.target.value) || 0 })} className="mt-1 h-9 w-full rounded-lg border border-[#e2dbd0] px-2 text-xs disabled:bg-[#f5f0e6]" /></label>
              </div>

              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#eee8de] pt-3">
                <button type="button" disabled={assessmentStatus === "APPROVED" || Boolean(regeneratingItemId)} aria-busy={regeneratingItemId === item.id} onClick={() => void regenerateQuestion(item)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#c8d9d4] px-3 text-[11px] font-semibold text-[#246b5e] disabled:opacity-40"><RefreshCw size={13} className={regeneratingItemId === item.id ? "animate-spin" : undefined} />{regeneratingItemId === item.id ? "Membuat ulang…" : "Buat ulang butir"}</button>
                <button type="button" disabled={assessmentStatus === "APPROVED" || regeneratingItemId === item.id} onClick={() => removeQuestion(item.id)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ead2cc] px-3 text-[11px] font-semibold text-[#9b5145] disabled:opacity-40"><Trash2 size={13} />Hapus butir</button>
              </div>
            </article>)}
          </div>

          <section className="rounded-xl border border-[#e2dbd8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-semibold text-[#1a1917]"><History size={16} className="text-[#2a7d6e]" />Riwayat versi</div>{assessmentStatus === "APPROVED" && <button type="button" onClick={() => beginRevision()} className="rounded-lg bg-[#2a7d6e] px-3 py-2 text-xs font-semibold text-white">Buat versi revisi</button>}</div>
            {versions.length ? <div className="mt-3 space-y-2">{[...versions].reverse().map((version) => <div key={version.number} className="rounded-lg bg-[#faf8f4] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold text-[#1a1917]">Versi {version.number} · Disetujui</p><p className="mt-1 text-[10px] text-[#77736c]">{new Date(version.savedAt).toLocaleString("id-ID")} · {version.items.length} butir</p></div><div className="flex gap-2"><button type="button" onClick={() => setViewingVersion(viewingVersion === version.number ? null : version.number)} className="rounded-lg border border-[#e2dbd0] px-2.5 py-1.5 text-[10px] font-semibold text-[#5c574d]">{viewingVersion === version.number ? "Tutup" : "Lihat versi"}</button><button type="button" disabled={assessmentStatus === "APPROVED"} onClick={() => beginRevision(version.items)} className="rounded-lg border border-[#c8d9d4] px-2.5 py-1.5 text-[10px] font-semibold text-[#246b5e] disabled:opacity-40">Jadikan draf revisi</button></div></div>
              {viewedSnapshot?.number === version.number && <ol className="mt-3 space-y-2 border-t border-[#e2dbd0] pt-3">{viewedSnapshot.items.map((item) => <li key={item.id} className="rounded-lg bg-white p-2.5 text-xs"><p className="font-semibold">Soal {item.number} · {kindName(item.kind)} · {item.points} poin</p><p className="mt-1 text-[#5c574d]">{item.prompt}</p><p className="mt-1 text-[10px] text-[#77736c]">Kunci: {questionAnswerSummary(item)} · Indikator: {item.indicator}</p></li>)}</ol>}
            </div>)}</div> : <p className="mt-2 text-xs text-[#77736c]">Versi disetujui akan muncul di sini.</p>}
          </section>
        </>}

        {editorNotice && <div role="status" className="rounded-lg border border-[#d7e7e2] bg-[#f3f8f6] px-3 py-2.5 text-xs text-[#416b60]">{editorNotice}</div>}

        <div className="flex flex-col-reverse justify-between gap-2 border-t border-[#ebe5db] pt-4 sm:flex-row">
          <button type="button" onClick={() => setStep(4)} className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862]"><ArrowLeft size={16} />Ringkasan generasi</button>
          {assessmentStatus === "APPROVED"
            ? <button type="button" onClick={() => setStep(6)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2a7d6e] px-4 text-sm font-semibold text-white"><Check size={16} />Pilih keluaran DOCX<ChevronRight size={16} /></button>
            : <button type="button" disabled={!canApprove} onClick={approveVersion} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#2a7d6e] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"><ShieldCheck size={16} />Setujui versi {versionNumber}</button>}
        </div>
      </section>}

      {step === 6 && <section className="space-y-5 rounded-2xl border border-[#e2dbd0] bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <StepTitle number="06" title="Ekspor dokumen DOCX" detail="Pilih satu atau beberapa dokumen. Semua berkas dibuat dari snapshot versi yang disetujui." />
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#e9f5ee] px-3 py-1.5 text-[11px] font-semibold text-[#35764d]"><CircleCheck size={13} />V{versionNumber} · {statusLabel}</span>
        </div>

        {assessmentStatus !== "APPROVED" || !exportVersion ? <div role="alert" className="rounded-xl border border-[#f0c9bf] bg-[#fff4f0] p-4 text-sm text-[#8c4436]">Versi ini belum disetujui. Kembali ke editor dan setujui semua butir sebelum ekspor.</div> : <>
          <div className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(EXPORT_LABELS) as ExportKind[]).map((kind) => <label key={kind} className={"flex cursor-pointer items-start gap-3 rounded-xl border p-4 " + (selectedExports[kind] ? "border-[#2a7d6e] bg-[#f3f8f6]" : "border-[#e2dbd0] bg-white")}>
              <input type="checkbox" checked={selectedExports[kind]} onChange={(event) => { setSelectedExports((previous) => ({ ...previous, [kind]: event.target.checked })); setExportStatus("idle"); setExportMessage(""); }} className="mt-0.5 h-4 w-4 accent-[#2a7d6e]" />
              <span><span className="block text-sm font-semibold text-[#1a1917]">{EXPORT_LABELS[kind]}</span><span className="mt-1 block text-xs leading-5 text-[#6b6862]">{kind === "student" ? "Identitas, petunjuk, dan soal tanpa kunci jawaban." : kind === "answer_key" ? "Kunci semua tipe, skor, dan rubrik esai." : "Satu baris per nomor dengan kolom No, Materi, Indikator Soal, Bentuk Soal."}</span></span>
            </label>)}
          </div>

          <div className="flex gap-3 rounded-xl border border-[#f1dba9] bg-[#fef8e8] p-4 text-xs leading-5 text-[#674b16]"><AlertCircle size={17} className="mt-0.5 shrink-0" /><p>DOCX ini dibuat lokal di browser dari versi yang disetujui. Format dasar memakai kertas Letter, margin 1 inci, dan Times New Roman; penyesuaian ke template final sekolah tetap masuk pekerjaan renderer backend.</p></div>

          {exportMessage && <div role={exportStatus === "failed" ? "alert" : "status"} className={"rounded-xl border p-4 text-xs leading-5 " + (exportStatus === "failed" ? "border-[#f0c9bf] bg-[#fff4f0] text-[#8c4436]" : exportStatus === "success" ? "border-[#b9d2ca] bg-[#f3f8f6] text-[#246b5e]" : "border-[#e2dbd0] bg-[#faf8f4] text-[#6b6862]")}>{exportMessage}</div>}

          {exportArtifacts.length > 0 && assessmentStatus === "APPROVED" && <div className="space-y-2 rounded-xl border border-[#d7e7e2] bg-[#f3f8f6] p-4">
            <h3 className="text-sm font-semibold text-[#246b5e]">Hasil unduhan · versi {versionNumber}</h3>
            {exportArtifacts.map((artifact) => <div key={artifact.kind} className="flex flex-col justify-between gap-2 rounded-lg bg-white p-3 sm:flex-row sm:items-center"><div><p className="text-xs font-semibold text-[#1a1917]">{artifact.label}</p><p className="mt-1 text-[10px] text-[#77736c]">{artifact.fileName}</p></div><a href={artifact.url} download={artifact.fileName} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#c8d9d4] px-3 text-xs font-semibold text-[#246b5e]"><Download size={14} />Unduh DOCX</a></div>)}
          </div>}
        </>}

        <div className="flex flex-col-reverse justify-between gap-2 border-t border-[#ebe5db] pt-4 sm:flex-row">
          <button type="button" onClick={() => setStep(5)} className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-[#e2dbd0] px-4 text-sm font-semibold text-[#6b6862]"><ArrowLeft size={16} />Kembali ke editor</button>
          <button type="button" disabled={assessmentStatus !== "APPROVED" || exportStatus === "generating" || !Object.values(selectedExports).some(Boolean)} onClick={generateExports} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#2a7d6e] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><FileText size={16} />{exportStatus === "generating" ? "Membuat DOCX…" : exportArtifacts.length ? "Buat ulang DOCX" : "Buat DOCX"}<ChevronRight size={16} /></button>
        </div>
      </section>}
    </div>
  );
}

function StepTitle({ number, title, detail }: { number: string; title: string; detail: string }) {
  return <div className="flex items-start gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f3f0] text-xs font-bold text-[#2a7d6e]">{number}</span><div><h2 className="text-xl font-semibold text-[#1a1917]">{title}</h2><p className="mt-1 text-xs leading-5 text-[#6b6862]">{detail}</p></div></div>;
}
function AiConsent({ checked, disabled, sourceMode, sourceCount, compact = false, onChange }: { checked: boolean; disabled?: boolean; sourceMode: AssessmentGenerationInput["sourceMode"]; sourceCount: number; compact?: boolean; onChange: (value: boolean) => void }) {
  const what = sourceMode === "manual"
    ? "identitas asesmen serta bab/materi dan indikator kisi-kisi yang Anda isi"
    : "potongan materi dari " + sourceCount + " Modul/LKPD terpilih, identitas asesmen, serta kisi-kisi";
  return <label className={"flex items-start gap-3 rounded-xl border p-4 " + (checked ? "border-[#b9d2ca] bg-[#f3f8f6]" : "border-[#e2dbd0] bg-[#faf8f4]")}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#2a7d6e]" />
    <span><span className="flex items-center gap-1.5 text-sm font-semibold text-[#1a1917]"><ShieldCheck size={15} className="text-[#2a7d6e]" />{compact ? "Izinkan pengiriman ke layanan AI untuk Buat ulang butir" : "Persetujuan privasi AI"}</span>
      <span className="mt-1 block text-xs leading-5 text-[#6b6862]">Saya setuju {what} dikirim ke layanan AI (Google Gemini, dengan cadangan Groq, NVIDIA, dan OpenRouter) hanya untuk menyusun draf ini. Modulin tidak memakai konten ini untuk melatih model, dan OpenRouter dikonfigurasi menolak penyedia yang mengumpulkan data. Seluruh keluaran berstatus draf yang wajib saya tinjau sebelum disetujui.</span></span>
  </label>;
}
function Summary({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-[#e2dbd0] bg-[#faf8f4] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#77736c]">{label}</p><p className="mt-1 text-xs font-bold text-[#1a1917]">{value}</p></div>;
}
