import type { ModuleRecord } from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";

const HISTORY_V2_KEY = "modulin_history_v2";
const LEGACY_HISTORY_KEY = "modulin_history";
const MODULE_HISTORY_LIMIT = 30;

function hasStorage(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readJson(key: string): unknown {
  if (!hasStorage()) return null;
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function writeRecords(records: ModuleRecord<StructuredModulAjarData>[]): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(HISTORY_V2_KEY, JSON.stringify(records));
  } catch {
    // Riwayat bukan blocker untuk menyelesaikan pembuatan modul.
  }
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function isStructuredModule(value: unknown): value is StructuredModulAjarData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  const identity = data.informasiUmum;
  const goals = data.tujuanPembelajaran;
  return (
    Boolean(identity) &&
    typeof identity === "object" &&
    Boolean(goals) &&
    typeof goals === "object"
  );
}

function moduleRecord(
  data: StructuredModulAjarData,
  id?: string,
  updatedAt?: string,
): ModuleRecord<StructuredModulAjarData> {
  const recordId = id || data.id || createId();
  const withId = { ...data, id: recordId };
  const info = withId.informasiUmum;
  const mapel = info?.mataPelajaran || "";
  const kelas = info?.kelas || "";

  return {
    id: recordId,
    jenis: "modul_ajar",
    title: `Modul Ajar ${mapel} Kelas ${kelas}`.trim(),
    mapel,
    kelas,
    fase: info?.fase || "",
    materi: withId.materiAlatBahan?.materiUtama || "",
    updatedAt: updatedAt || new Date().toISOString(),
    data: withId,
  };
}

function normalizeV2Record(
  value: unknown,
): ModuleRecord<StructuredModulAjarData> | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.jenis !== "modul_ajar" ||
    !isStructuredModule(candidate.data)
  ) {
    return null;
  }

  const updatedAt =
    typeof candidate.updatedAt === "string" ? candidate.updatedAt : undefined;
  return moduleRecord(
    candidate.data,
    typeof candidate.id === "string" ? candidate.id : undefined,
    updatedAt,
  );
}

/** Migrates the raw legacy history to ModuleRecord form without deleting it. */
export function migrateHistoryV2(): ModuleRecord<StructuredModulAjarData>[] {
  if (!hasStorage()) return [];

  const existing = readJson(HISTORY_V2_KEY);
  if (Array.isArray(existing) && existing.length > 0) {
    return existing
      .map(normalizeV2Record)
      .filter(
        (record): record is ModuleRecord<StructuredModulAjarData> =>
          record !== null,
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MODULE_HISTORY_LIMIT);
  }

  const legacy = readJson(LEGACY_HISTORY_KEY);
  if (!Array.isArray(legacy) || legacy.length === 0) return [];

  const migrated = legacy
    .filter(isStructuredModule)
    .map((data) => moduleRecord(data))
    .slice(0, MODULE_HISTORY_LIMIT);

  if (migrated.length > 0) writeRecords(migrated);
  return migrated;
}

export function loadModuleRecords(): ModuleRecord<StructuredModulAjarData>[] {
  return migrateHistoryV2();
}

/** Stores every new module in v2, using the module id for upsert and source links. */
export function saveModuleRecord(
  data: StructuredModulAjarData,
): ModuleRecord<StructuredModulAjarData> {
  const record = moduleRecord(data);
  const history = migrateHistoryV2();
  const next = [record, ...history.filter((item) => item.id !== record.id)].slice(
    0,
    MODULE_HISTORY_LIMIT,
  );
  writeRecords(next);
  return record;
}

export function upsertModuleRecord(
  record: ModuleRecord<StructuredModulAjarData>,
): ModuleRecord<StructuredModulAjarData>[] {
  const history = migrateHistoryV2();
  const next = [record, ...history.filter((item) => item.id !== record.id)]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MODULE_HISTORY_LIMIT);
  writeRecords(next);
  return next;
}

export function rebindModuleRecordId(
  oldId: string,
  canonicalId: string,
  updatedData?: StructuredModulAjarData,
): ModuleRecord<StructuredModulAjarData>[] {
  const history = migrateHistoryV2();
  const matched =
    history.find((item) => item.id === oldId) ??
    history.find((item) => item.id === canonicalId);
  const sourceData = updatedData ?? matched?.data;
  if (!sourceData) return history;

  const rebound = moduleRecord(
    { ...sourceData, id: canonicalId },
    canonicalId,
    new Date().toISOString(),
  );
  const next = [
    rebound,
    ...history.filter((item) => item.id !== oldId && item.id !== canonicalId),
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MODULE_HISTORY_LIMIT);
  writeRecords(next);
  return next;
}

export function mergeModuleRecords(
  local: ModuleRecord<StructuredModulAjarData>[],
  remote: ModuleRecord<StructuredModulAjarData>[],
): ModuleRecord<StructuredModulAjarData>[] {
  const legacyToCanonical = new Map<string, string>();
  for (const record of remote) {
    if (record.legacyLocalId && record.legacyLocalId !== record.id) {
      legacyToCanonical.set(record.legacyLocalId, record.id);
    }
  }

  const byId = new Map<string, ModuleRecord<StructuredModulAjarData>>();

  for (const rawRecord of [...local, ...remote]) {
    const canonicalId = legacyToCanonical.get(rawRecord.id) || rawRecord.id;
    const record: ModuleRecord<StructuredModulAjarData> =
      canonicalId === rawRecord.id
        ? rawRecord
        : {
            ...rawRecord,
            id: canonicalId,
            data: { ...rawRecord.data, id: canonicalId },
          };
    const existing = byId.get(canonicalId);
    const existingTime = Date.parse(existing?.updatedAt || "") || 0;
    const recordTime = Date.parse(record.updatedAt || "") || 0;
    if (!existing || recordTime >= existingTime) {
      byId.set(canonicalId, record);
    }
  }

  return [...byId.values()].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  ).slice(0, MODULE_HISTORY_LIMIT);
}

export function moduleRecordFromCloud(
  value: unknown,
): ModuleRecord<StructuredModulAjarData> | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.jenis_perangkat === "lkpd" || !isStructuredModule(row.structured_data)) {
    return null;
  }

  const data = row.structured_data;
  const rowId = typeof row.id === "string" && row.id.trim() ? row.id.trim() : undefined;
  const dataId = typeof data.id === "string" && data.id.trim() ? data.id.trim() : undefined;
  const canonicalId = rowId || dataId;
  if (!canonicalId) return null;

  const record = moduleRecord(
    { ...data, id: canonicalId },
    canonicalId,
    typeof row.updated_at === "string"
      ? row.updated_at
      : typeof row.created_at === "string"
        ? row.created_at
        : undefined,
  );

  if (rowId && dataId && dataId !== rowId) {
    return { ...record, legacyLocalId: dataId };
  }
  return record;
}
