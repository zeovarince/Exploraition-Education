const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeValidUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export function resolveRequestedModuleId(body: {
  id?: unknown;
  structuredData?: { id?: unknown } | null;
}): string | null {
  return (
    normalizeValidUuid(body.id) ??
    normalizeValidUuid(body.structuredData?.id) ??
    null
  );
}

export type ModuleSaveAction =
  | { mode: "update"; id: string }
  | { mode: "insert"; id?: string };

export interface ExistingModuleOwnershipRow {
  id: string;
  user_id: string;
  deleted_at?: string | null;
}

/**
 * Menentukan apakah POST /api/modules melakukan insert memakai UUID klien,
 * update idempoten (milik user sama), atau insert dengan UUID baru (mencegah IDOR/kolisi).
 */
export function decideModuleSaveAction(params: {
  requestedId: string | null;
  existingRow: ExistingModuleOwnershipRow | null;
  currentUserId: string;
}): ModuleSaveAction {
  const { requestedId, existingRow, currentUserId } = params;
  if (!requestedId) {
    return { mode: "insert" };
  }
  if (!existingRow) {
    return { mode: "insert", id: requestedId };
  }
  if (existingRow.user_id === currentUserId && !existingRow.deleted_at) {
    return { mode: "update", id: existingRow.id };
  }
  return { mode: "insert" };
}

export function withCanonicalModuleId<T extends Record<string, unknown>>(
  structuredData: T,
  canonicalId: string
): T & { id: string } {
  return {
    ...structuredData,
    id: canonicalId,
  };
}
