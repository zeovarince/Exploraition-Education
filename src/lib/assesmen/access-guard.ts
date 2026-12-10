/**
 * Penjaga akses endpoint Generator Asesmen (server-only).
 *
 * 1. Wajib login: sesi NextAuth (cookie) atau token Supabase (`Authorization: Bearer`).
 *    Akun demo lokal (hanya flag localStorage) tidak memiliki sesi server sehingga ditolak.
 * 2. Rate limit per pengguna per jam, dihitung dari `ai_generation_logs`
 *    (berlaku lintas instance serverless).
 * 3. Batas permintaan paralel per pengguna di instance yang sama, agar ledakan
 *    permintaan serentak tidak lolos sebelum log audit sempat tertulis.
 */

export type AssessmentAccessKind = "full" | "item";

export type AssessmentAccessResult =
  | { ok: true; userId: string; release: () => void }
  | { ok: false; status: 401 | 429 | 503; error: string; retryAfterSec?: number };

export type RecentUsage = { count: number; oldestAt: string | null };

export type AccessGuardDeps = {
  env?: Record<string, string | undefined>;
  now?: () => number;
  resolveUserId?: (authHeader: string | null) => Promise<string | null>;
  countRecentUsage?: (userId: string, sectionTarget: string, sinceIso: string) => Promise<RecentUsage>;
};

const WINDOW_MS = 60 * 60 * 1000;
const DEFAULT_LIMITS: Record<AssessmentAccessKind, number> = { full: 20, item: 60 };
const LIMIT_ENV: Record<AssessmentAccessKind, string> = {
  full: "ASSESMEN_RATE_LIMIT_PER_HOUR",
  item: "ASSESMEN_ITEM_RATE_LIMIT_PER_HOUR",
};
export const ASSESSMENT_SECTION_TARGET: Record<AssessmentAccessKind, string> = {
  full: "assesmen",
  item: "assesmen_item",
};
export const MAX_IN_FLIGHT_PER_USER = 2;

export function getAssessmentMaxInFlight(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.ASSESMEN_MAX_IN_FLIGHT_PER_USER);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 20) return raw;
  return MAX_IN_FLIGHT_PER_USER;
}

const inFlight = new Map<string, number>();
/** Cadangan per instance bila log Supabase tidak terbaca (mis. service key belum disetel). */
const localUsage = new Map<string, number[]>();

function recentLocalUsage(key: string, sinceMs: number): number[] {
  const recent = (localUsage.get(key) ?? []).filter((at) => at > sinceMs);
  if (recent.length) localUsage.set(key, recent);
  else localUsage.delete(key);
  return recent;
}

function rateLimited(kind: AssessmentAccessKind, limit: number, oldestMs: number, nowMs: number): AssessmentAccessResult {
  const retryAfterSec = Number.isFinite(oldestMs)
    ? Math.max(60, Math.ceil((oldestMs + WINDOW_MS - nowMs) / 1000))
    : 3600;
  const minutes = Math.ceil(retryAfterSec / 60);
  return {
    ok: false,
    status: 429,
    retryAfterSec,
    error: kind === "full"
      ? `Batas ${limit} generasi paket per jam tercapai. Coba lagi dalam ±${minutes} menit.`
      : `Batas ${limit} buat ulang butir per jam tercapai. Coba lagi dalam ±${minutes} menit.`,
  };
}

export function getAssessmentRateLimit(kind: AssessmentAccessKind, env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env[LIMIT_ENV[kind]]);
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_LIMITS[kind];
}

async function defaultResolveUserId(authHeader: string | null): Promise<string | null> {
  const { getAppApiUserContext } = await import("@/lib/auth/api-user");
  const context = await getAppApiUserContext(authHeader);
  return context?.userId ?? null;
}

async function defaultCountRecentUsage(userId: string, sectionTarget: string, sinceIso: string): Promise<RecentUsage> {
  const { getSupabaseAdminClient } = await import("@/lib/supabase/server");
  const { data, count, error } = await getSupabaseAdminClient()
    .from("ai_generation_logs")
    .select("created_at", { count: "exact" })
    .eq("user_id", userId)
    .eq("section_target", sectionTarget)
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(error.message);
  return { count: count ?? 0, oldestAt: (data?.[0] as { created_at?: string } | undefined)?.created_at ?? null };
}

function acquireSlot(key: string, maxInFlight: number): (() => void) | null {
  const current = inFlight.get(key) ?? 0;
  if (current >= maxInFlight) return null;
  inFlight.set(key, current + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = (inFlight.get(key) ?? 1) - 1;
    if (next <= 0) inFlight.delete(key);
    else inFlight.set(key, next);
  };
}

export async function authorizeAssessmentRequest(
  authHeader: string | null,
  kind: AssessmentAccessKind,
  deps: AccessGuardDeps = {}
): Promise<AssessmentAccessResult> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;

  let userId: string | null;
  try {
    userId = await (deps.resolveUserId ?? defaultResolveUserId)(authHeader);
  } catch {
    return { ok: false, status: 503, error: "Layanan akun sedang tidak dapat diperiksa. Coba lagi sebentar." };
  }
  if (!userId) {
    return {
      ok: false,
      status: 401,
      error: "Masuk dengan akun Google atau email untuk menyusun paket soal otomatis. Akun demo hanya dapat menyusun kisi-kisi dan mengedit draf.",
    };
  }

  const limit = getAssessmentRateLimit(kind, env);
  const nowMs = now();
  const key = `${kind}:${userId}`;
  const local = recentLocalUsage(key, nowMs - WINDOW_MS);
  try {
    const usage = await (deps.countRecentUsage ?? defaultCountRecentUsage)(
      userId,
      ASSESSMENT_SECTION_TARGET[kind],
      new Date(nowMs - WINDOW_MS).toISOString()
    );
    if (usage.count >= limit) {
      return rateLimited(kind, limit, usage.oldestAt ? Date.parse(usage.oldestAt) : NaN, nowMs);
    }
  } catch (error) {
    // Gagal membaca log tidak boleh mematikan fitur; pengguna tetap wajib login.
    // Batas tetap ditegakkan dengan hitungan lokal per instance.
    console.warn("[Asesmen] Log rate limit tidak terbaca, memakai hitungan lokal:", error instanceof Error ? error.name : "unknown");
    if (local.length >= limit) return rateLimited(kind, limit, local[0], nowMs);
  }

  const release = acquireSlot(key, getAssessmentMaxInFlight(env));
  if (!release) {
    return {
      ok: false,
      status: 429,
      retryAfterSec: 30,
      error: "Masih ada generasi yang berjalan untuk akun ini. Tunggu hingga selesai lalu coba lagi.",
    };
  }
  localUsage.set(key, [...local, nowMs]);
  return { ok: true, userId, release };
}

/** Hanya untuk tes. */
export function resetAssessmentInFlight(): void {
  inFlight.clear();
  localUsage.clear();
}
