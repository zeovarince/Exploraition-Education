/**
 * Penjaga rate limit & batas paralel ringan per instance untuk endpoint AI publik
 * (`/api/modules/generate`, `/api/lkpd/generate`, `/api/rag/query`).
 *
 * - Bila pengguna login, kunci menggunakan `user:<userId>` agar tiap guru mendapat kuota sendiri.
 * - Bila tamu/tanpa login, kunci menggunakan IP klien (`x-forwarded-for` / `x-real-ip`)
 *   dengan ambang cukup longgar agar beberapa guru di Wi-Fi sekolah yang sama tetap bisa mencoba,
 *   sambil tetap menahan spam/klik berulang atau bot yang dapat menguras kuota LLM.
 */

export type PublicAiEndpointKind = "modules" | "lkpd" | "rag";

export type PublicRateLimitResult =
  | { ok: true; key: string; release: () => void }
  | { ok: false; status: 429; error: string; retryAfterSec: number };

type Env = Record<string, string | undefined>;

const WINDOW_MS = 60 * 60 * 1000;

const DEFAULT_HOURLY_LIMIT: Record<PublicAiEndpointKind, number> = {
  modules: 60,
  lkpd: 60,
  rag: 100,
};

const DEFAULT_MAX_IN_FLIGHT: Record<PublicAiEndpointKind, number> = {
  modules: 6,
  lkpd: 6,
  rag: 8,
};

const LIMIT_ENV: Record<PublicAiEndpointKind, string> = {
  modules: "MODULES_RATE_LIMIT_PER_HOUR",
  lkpd: "LKPD_RATE_LIMIT_PER_HOUR",
  rag: "RAG_RATE_LIMIT_PER_HOUR",
};

const IN_FLIGHT_ENV: Record<PublicAiEndpointKind, string> = {
  modules: "MODULES_MAX_IN_FLIGHT",
  lkpd: "LKPD_MAX_IN_FLIGHT",
  rag: "RAG_MAX_IN_FLIGHT",
};

const LABELS: Record<PublicAiEndpointKind, string> = {
  modules: "generasi Modul Ajar",
  lkpd: "generasi LKPD",
  rag: "pertanyaan Asisten RAG",
};

const inFlight = new Map<string, number>();
const usageHistory = new Map<string, number[]>();

export function extractClientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous";
}

export function getPublicAiHourlyLimit(kind: PublicAiEndpointKind, env: Env = process.env): number {
  const raw = Number(env[LIMIT_ENV[kind]]);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 1000) return raw;
  return DEFAULT_HOURLY_LIMIT[kind];
}

export function getPublicAiMaxInFlight(kind: PublicAiEndpointKind, env: Env = process.env): number {
  const raw = Number(env[IN_FLIGHT_ENV[kind]]);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 50) return raw;
  return DEFAULT_MAX_IN_FLIGHT[kind];
}

function pruneUsage(key: string, sinceMs: number): number[] {
  const recent = (usageHistory.get(key) ?? []).filter((at) => at > sinceMs);
  if (recent.length) usageHistory.set(key, recent);
  else usageHistory.delete(key);
  return recent;
}

export function acquirePublicAiSlot(
  kind: PublicAiEndpointKind,
  identity: { userId?: string | null; headers: Pick<Headers, "get"> },
  deps: { env?: Env; now?: () => number } = {}
): PublicRateLimitResult {
  const env = deps.env ?? process.env;
  const nowMs = (deps.now ?? Date.now)();
  const actor = identity.userId ? `user:${identity.userId}` : `ip:${extractClientIp(identity.headers)}`;
  const key = `${kind}:${actor}`;

  const hourlyLimit = getPublicAiHourlyLimit(kind, env);
  const recent = pruneUsage(key, nowMs - WINDOW_MS);
  if (recent.length >= hourlyLimit) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(30, Math.ceil((oldest + WINDOW_MS - nowMs) / 1000));
    const minutes = Math.ceil(retryAfterSec / 60);
    return {
      ok: false,
      status: 429,
      retryAfterSec,
      error: `Batas ${hourlyLimit} ${LABELS[kind]} per jam tercapai. Coba lagi dalam ±${minutes} menit.`,
    };
  }

  const maxInFlight = getPublicAiMaxInFlight(kind, env);
  const current = inFlight.get(key) ?? 0;
  if (current >= maxInFlight) {
    return {
      ok: false,
      status: 429,
      retryAfterSec: 15,
      error: `Terlalu banyak permintaan ${LABELS[kind]} berjalan bersamaan. Tunggu beberapa detik lalu coba lagi.`,
    };
  }

  inFlight.set(key, current + 1);
  usageHistory.set(key, [...recent, nowMs]);

  let released = false;
  return {
    ok: true,
    key,
    release: () => {
      if (released) return;
      released = true;
      const next = (inFlight.get(key) ?? 1) - 1;
      if (next <= 0) inFlight.delete(key);
      else inFlight.set(key, next);
    },
  };
}

/** Hanya untuk tes. */
export function resetPublicAiRateLimit(): void {
  inFlight.clear();
  usageHistory.clear();
}
