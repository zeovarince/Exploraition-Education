export type AssessmentHistoryStatus = "DRAFT" | "NEEDS_REVIEW" | "APPROVED";

export type AssessmentHistoryRecord = {
  id: string;
  title: string;
  examLabel: string;
  subject: string;
  className: string;
  itemCount: number;
  status: AssessmentHistoryStatus;
  updatedAt: string;
};

const HISTORY_KEY = "modulin_assesmen_history_v1";
const DRAFT_PREFIX = "modulin_assesmen_generated_draft_v1:";

function isStatus(value: unknown): value is AssessmentHistoryStatus {
  return value === "DRAFT" || value === "NEEDS_REVIEW" || value === "APPROVED";
}

function readSavedHistory(): AssessmentHistoryRecord[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is AssessmentHistoryRecord =>
      Boolean(item) && typeof item === "object" &&
      typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.examLabel === "string" && typeof item.subject === "string" &&
      typeof item.className === "string" && typeof item.itemCount === "number" &&
      typeof item.updatedAt === "string" && isStatus(item.status)
    );
  } catch {
    return [];
  }
}

export function loadAssessmentHistory(): AssessmentHistoryRecord[] {
  if (typeof window === "undefined") return [];

  const byId = new Map(readSavedHistory().map((item) => [item.id, item]));
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(DRAFT_PREFIX)) continue;
    const id = key.slice(DRAFT_PREFIX.length);
    if (byId.has(id)) continue;

    try {
      const value = JSON.parse(window.localStorage.getItem(key) || "null") as {
        items?: unknown[];
        versions?: { title?: string; savedAt?: string; items?: unknown[] }[];
        assessmentStatus?: AssessmentHistoryStatus;
      } | null;
      if (!value) continue;
      const versions = value.versions || [];
      const latestVersion = versions[versions.length - 1];
      byId.set(id, {
        id,
        title: latestVersion?.title || "Draf asesmen tersimpan",
        examLabel: "Asesmen",
        subject: "",
        className: "",
        itemCount: value.items?.length || latestVersion?.items?.length || 0,
        status: isStatus(value.assessmentStatus) ? value.assessmentStatus : "DRAFT",
        updatedAt: latestVersion?.savedAt || "",
      });
    } catch {
      // Abaikan draf lokal yang tidak terbaca.
    }
  }

  return [...byId.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function saveAssessmentHistory(record: AssessmentHistoryRecord): void {
  if (typeof window === "undefined") return;
  try {
    const records = readSavedHistory().filter((item) => item.id !== record.id);
    records.unshift(record);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, 50)));
    window.dispatchEvent(new Event("modulin_assesmen_history_updated"));
  } catch {
    // Draf asesmen tetap bisa dipakai walau riwayat tidak dapat ditulis.
  }
}
