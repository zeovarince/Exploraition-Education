import type { ModuleRecord, StructuredLkpdData } from "@/types/lkpd";
import {
  clearLkpdDeletedId,
  deleteLkpdHistory,
  loadLkpdDeletedIds,
  loadLkpdHistory,
  mergeLkpdHistory,
  replaceLkpdHistoryRecord,
  saveLkpdHistory,
  setLkpdSyncPending,
  upsertLkpdHistory,
} from "@/lib/lkpd/storage";

export class LkpdCloudClientError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "LkpdCloudClientError";
    this.status = status;
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new LkpdCloudClientError(response.status, "Respons cloud tidak dapat dibaca.");
  }
  if (!response.ok || payload.success !== true) {
    throw new LkpdCloudClientError(
      response.status,
      typeof payload.error === "string" ? payload.error : "Sinkronisasi cloud gagal.",
    );
  }
  return payload;
}

export async function fetchCloudLkpdHistory(): Promise<ModuleRecord<StructuredLkpdData>[]> {
  const response = await fetch("/api/lkpd?includeData=1&limit=20", {
    method: "GET",
    cache: "no-store",
    credentials: "same-origin",
  });
  const payload = await readJson(response);
  if (!Array.isArray(payload.data)) return [];
  return payload.data.filter((item): item is ModuleRecord<StructuredLkpdData> => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (
      record.jenis === "lkpd" &&
      typeof record.id === "string" &&
      Boolean(record.data) &&
      typeof record.data === "object"
    );
  });
}

export async function pushCloudLkpdRecord(
  record: ModuleRecord<StructuredLkpdData>,
): Promise<{ record: ModuleRecord<StructuredLkpdData>; stale: boolean }> {
  const response = await fetch("/api/lkpd", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: record.id,
      title: record.title,
      updatedAt: record.updatedAt,
      status: "edited",
      sourceModuleId: record.data.sumberModulId || null,
      structuredData: record.data,
    }),
  });
  const payload = await readJson(response);
  const cloudRecord = payload.module as ModuleRecord<StructuredLkpdData> | null;
  if (!cloudRecord || cloudRecord.jenis !== "lkpd" || !cloudRecord.data) {
    throw new LkpdCloudClientError(502, "Cloud menyimpan LKPD tetapi tidak mengembalikan datanya.");
  }
  return { record: { ...cloudRecord, pendingSync: false }, stale: payload.stale === true };
}

export async function deleteCloudLkpdRecord(id: string): Promise<void> {
  const response = await fetch(`/api/lkpd/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (response.status === 404) return;
  await readJson(response);
}

export async function pushAndStoreCloudLkpdRecord(
  record: ModuleRecord<StructuredLkpdData>,
  email: string,
): Promise<ModuleRecord<StructuredLkpdData>> {
  const ownedRecord = { ...record, cloudOwnerEmail: email, pendingSync: true };
  upsertLkpdHistory(ownedRecord);
  try {
    const result = await pushCloudLkpdRecord(ownedRecord);
    const saved = {
      ...result.record,
      cloudOwnerEmail: email,
      pendingSync: false,
    };
    return replaceLkpdHistoryRecord(record.id, saved).find((item) => item.id === saved.id) || saved;
  } catch (error) {
    setLkpdSyncPending(record.id, true);
    throw error;
  }
}

/** Pull remote changes, preserve local-only records, and retry this user's pending writes. */
export async function synchronizeLkpdHistory(
  email: string,
): Promise<ModuleRecord<StructuredLkpdData>[]> {
  const deletedIds = loadLkpdDeletedIds();
  for (const id of deletedIds) {
    await deleteCloudLkpdRecord(id);
    clearLkpdDeletedId(id);
  }

  const local = loadLkpdHistory();
  const remote = (await fetchCloudLkpdHistory()).map((record) => ({
    ...record,
    cloudOwnerEmail: email,
    pendingSync: false,
  }));
  let merged = mergeLkpdHistory(local, remote, deletedIds);
  saveLkpdHistory(merged);

  const remoteById = new Map(remote.map((record) => [record.id, record]));
  for (const localRecord of local) {
    if (localRecord.cloudOwnerEmail?.toLowerCase() !== email.toLowerCase()) continue;
    if (deletedIds.includes(localRecord.id)) continue;

    const remoteRecord = remoteById.get(localRecord.id);
    const localTime = Date.parse(localRecord.updatedAt) || 0;
    const remoteTime = Date.parse(remoteRecord?.updatedAt || "") || 0;
    if (remoteRecord && localTime <= remoteTime && !localRecord.pendingSync) continue;

    const current = merged.find((record) => record.id === localRecord.id);
    const toPush = current && current.data === localRecord.data ? localRecord : current || localRecord;
    try {
      const saved = await pushAndStoreCloudLkpdRecord(toPush, email);
      merged = mergeLkpdHistory(loadLkpdHistory(), [saved], deletedIds);
      saveLkpdHistory(merged);
    } catch (error) {
      setLkpdSyncPending(localRecord.id, true);
      throw error;
    }
  }

  // Refresh the React caller from the canonical local-first store.
  return loadLkpdHistory();
}

export function removeLkpdLocally(id: string): void {
  deleteLkpdHistory(id);
}
