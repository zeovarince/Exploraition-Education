import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
export { loadModuleRecords, saveModuleRecord } from "@/lib/storage/history";

/* =========================================================
 * 1. Kunci penyimpanan
 * ========================================================= */

export const LKPD_KEYS = {
  activeId: "modulin_lkpd_active_id",
  activeStructured: "modulin_lkpd_active_structured",
  activeHtml: "modulin_lkpd_active_html",
  activeTitle: "modulin_lkpd_active_title",
  exported: "modulin_lkpd_exported",
  edited: "modulin_lkpd_edited",
  history: "modulin_lkpd_history",
  deletedIds: "modulin_lkpd_deleted_ids",
  draft: "modulin_lkpd_draft",
} as const;

export const LKPD_HISTORY_LIMIT = 20;


/* =========================================================
 * 2. Helper dasar (aman terhadap SSR & kuota penuh)
 * ========================================================= */

function canUseStorage(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readJson<T>(key: string, fallback: T): T {
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeRaw(key: string, value: string): boolean {
  if (!canUseStorage()) return false;

  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Kuota penuh: buang record riwayat tertua lalu coba sekali lagi.
    purgeOldestLkpdHistory();
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

function writeJson(key: string, value: unknown): boolean {
  return writeRaw(key, JSON.stringify(value));
}

/* =========================================================
 * 3. Identitas record
 * ========================================================= */

export function createRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export function buildLkpdTitle(data: StructuredLkpdData): string {
  const mapel = data.identitas?.mataPelajaran || "LKPD";
  const materi = data.identitas?.materi || "";
  return materi ? `LKPD ${mapel} - ${materi}` : `LKPD ${mapel}`;
}

export function buildLkpdRecord(
  data: StructuredLkpdData,
  id?: string
): ModuleRecord<StructuredLkpdData> {
  const recordId = id || data.id || createRecordId();
  const withId: StructuredLkpdData = { ...data, id: recordId };

  return {
    id: recordId,
    jenis: "lkpd",
    title: buildLkpdTitle(withId),
    mapel: withId.identitas?.mataPelajaran || "",
    kelas: withId.identitas?.kelas || "",
    fase: withId.identitas?.fase || "",
    materi: withId.identitas?.materi || "",
    updatedAt: new Date().toISOString(),
    sumberModulId: withId.sumberModulId,
    data: withId,
  };
}

function isLkpdRecord(value: unknown): value is ModuleRecord<StructuredLkpdData> {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    record.jenis === "lkpd" &&
    Boolean(record.data) &&
    typeof record.data === "object"
  );
}

/* =========================================================
 * 4. Record aktif
 * ========================================================= */

export interface LkpdActiveRecord {
  id: string;
  title: string;
  structured: StructuredLkpdData;
  html?: string;
}

export function saveLkpdActive(record: LkpdActiveRecord): void {
  writeRaw(LKPD_KEYS.activeId, record.id);
  writeRaw(LKPD_KEYS.activeTitle, record.title);
  writeJson(LKPD_KEYS.activeStructured, record.structured);
  if (typeof record.html === "string") {
    writeRaw(LKPD_KEYS.activeHtml, record.html);
  }
}

export function saveLkpdActiveStructured(data: StructuredLkpdData): void {
  writeJson(LKPD_KEYS.activeStructured, data);
}

export function loadLkpdActive(): LkpdActiveRecord | null {
  const structured = readJson<StructuredLkpdData | null>(
    LKPD_KEYS.activeStructured,
    null
  );

  if (!structured || typeof structured !== "object" || !structured.identitas) {
    return null;
  }

  const storedId = canUseStorage()
    ? window.localStorage.getItem(LKPD_KEYS.activeId) || ""
    : "";
  const storedTitle = canUseStorage()
    ? window.localStorage.getItem(LKPD_KEYS.activeTitle) || ""
    : "";

  const id = storedId || structured.id || createRecordId();
  const title = storedTitle || buildLkpdTitle(structured);

  return { id, title, structured };
}

export function clearLkpdActive(): void {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(LKPD_KEYS.activeId);
  window.localStorage.removeItem(LKPD_KEYS.activeStructured);
  window.localStorage.removeItem(LKPD_KEYS.activeHtml);
  window.localStorage.removeItem(LKPD_KEYS.activeTitle);
  window.localStorage.removeItem(LKPD_KEYS.exported);
  window.localStorage.removeItem(LKPD_KEYS.edited);
}

export function markLkpdEdited(): void {
  writeRaw(LKPD_KEYS.edited, "true");
}

export function markLkpdExported(): void {
  writeRaw(LKPD_KEYS.exported, "true");
}

/* =========================================================
 * 5. Riwayat LKPD
 * ========================================================= */

export function loadLkpdHistory(): ModuleRecord<StructuredLkpdData>[] {
  const raw = readJson<unknown>(LKPD_KEYS.history, []);
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(isLkpdRecord)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, LKPD_HISTORY_LIMIT);
}

export function upsertLkpdHistory(
  record: ModuleRecord<StructuredLkpdData>
): void {
  const others = loadLkpdHistory().filter((item) => item.id !== record.id);
  const next = [record, ...others].slice(0, LKPD_HISTORY_LIMIT);
  writeJson(LKPD_KEYS.history, next);
}

export function saveLkpdHistory(
  records: ModuleRecord<StructuredLkpdData>[],
): void {
  const byId = new Map<string, ModuleRecord<StructuredLkpdData>>();
  for (const record of records) {
    const current = byId.get(record.id);
    if (!current || Date.parse(record.updatedAt) >= Date.parse(current.updatedAt)) {
      byId.set(record.id, record);
    }
  }
  const next = [...byId.values()]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, LKPD_HISTORY_LIMIT);
  writeJson(LKPD_KEYS.history, next);
}

export function mergeLkpdHistory(
  local: ModuleRecord<StructuredLkpdData>[],
  remote: ModuleRecord<StructuredLkpdData>[],
  deletedIds: string[] = [],
): ModuleRecord<StructuredLkpdData>[] {
  const deleted = new Set(deletedIds);
  const byId = new Map<string, ModuleRecord<StructuredLkpdData>>();
  for (const record of [...remote, ...local]) {
    if (deleted.has(record.id)) continue;
    const current = byId.get(record.id);
    const currentTime = Date.parse(current?.updatedAt || "") || 0;
    const recordTime = Date.parse(record.updatedAt || "") || 0;
    if (!current || recordTime > currentTime || (recordTime === currentTime && record.pendingSync)) {
      byId.set(record.id, record);
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, LKPD_HISTORY_LIMIT);
}

export function setLkpdSyncPending(id: string, pendingSync: boolean): ModuleRecord<StructuredLkpdData>[] {
  const records = loadLkpdHistory().map((record) =>
    record.id === id ? { ...record, pendingSync } : record,
  );
  saveLkpdHistory(records);
  return loadLkpdHistory();
}

export function replaceLkpdHistoryRecord(
  previousId: string,
  record: ModuleRecord<StructuredLkpdData>,
): ModuleRecord<StructuredLkpdData>[] {
  const records = loadLkpdHistory().filter(
    (item) => item.id !== previousId && item.id !== record.id,
  );
  saveLkpdHistory([record, ...records]);
  return loadLkpdHistory();
}

export function loadLkpdDeletedIds(): string[] {
  const raw = readJson<unknown>(LKPD_KEYS.deletedIds, []);
  return Array.isArray(raw)
    ? raw.filter((id): id is string => typeof id === "string")
    : [];
}

function saveLkpdDeletedIds(ids: string[]): void {
  writeJson(LKPD_KEYS.deletedIds, Array.from(new Set(ids)).slice(-100));
}

export function clearLkpdDeletedId(id: string): void {
  saveLkpdDeletedIds(loadLkpdDeletedIds().filter((item) => item !== id));
}

export function deleteLkpdHistory(id: string): ModuleRecord<StructuredLkpdData>[] {
  saveLkpdDeletedIds([...loadLkpdDeletedIds(), id]);
  const next = loadLkpdHistory().filter((item) => item.id !== id);
  saveLkpdHistory(next);
  return next;
}

export function purgeOldestLkpdHistory(): void {
  if (!canUseStorage()) return;
  try {
    const raw = window.localStorage.getItem(LKPD_KEYS.history);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    const trimmed = parsed.slice(0, Math.max(0, parsed.length - 1));
    window.localStorage.setItem(LKPD_KEYS.history, JSON.stringify(trimmed));
  } catch {
    // Abaikan: tidak ada yang bisa dilakukan bila storage diblokir.
  }
}

/* =========================================================
 * 6. Draft wizard
 * ========================================================= */

export function loadLkpdDraft<T>(): T | null {
  return readJson<T | null>(LKPD_KEYS.draft, null);
}

export function saveLkpdDraft(value: unknown): void {
  writeJson(LKPD_KEYS.draft, value);
}

export function clearLkpdDraft(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(LKPD_KEYS.draft);
  } catch {
    // Abaikan.
  }
}

