import { GoogleGenAI } from "@google/genai";
import type { AssessmentFailoverAttempt, AssessmentLlmProviderId } from "@/types/assesmen";

/**
 * Mesin failover multi-LLM bersama untuk seluruh layanan AI Modulin:
 * Gemini -> Groq -> NVIDIA -> [Microsoft Foundry jika dikonfigurasi] -> OpenRouter.
 * Provider tanpa API key dilewati otomatis.
 *
 * - Gemini via SDK `@google/genai`; Groq, NVIDIA, Microsoft Foundry & OpenRouter via `fetch` native (OpenAI-compatible).
 * - Mendukung mode JSON (`responseMode: "json"`, default) maupun teks bebas (`responseMode: "text"`, mis. RAG Assistant).
 * - 1x repair pass per provider bila output tidak lolos validasi (pada mode JSON/tervalidasi).
 * - Retry 1x tanpa `response_format` bila HTTP 400/422 menolak JSON mode.
 * - Cooldown fail-open per instance untuk mencegah badai 429/503/401 saat banyak pengguna serentak.
 * - OpenRouter selalu `provider.data_collection: "deny"` kecuali env eksplisit "allow".
 * - Pesan error disanitasi: hanya status/kode, tanpa prompt, isi soal, atau API key.
 */

export const GEMINI_ASSESSMENT_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"];
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
export const DEFAULT_GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];
export const DEFAULT_NVIDIA_MODEL = "minimaxai/minimax-m3.1-flash";
export const DEFAULT_NVIDIA_MODELS = [DEFAULT_NVIDIA_MODEL];
export const DEFAULT_FOUNDRY_MODEL = "gpt-4o-mini";
/**
 * Rantai 3 model gratis OpenRouter yang lolos `data_collection: "deny"` (diverifikasi live).
 * `openrouter/free` diletakkan terakhir agar mendapat sisa anggaran waktu penuh sebagai jaring pengaman.
 * Bisa diganti lewat `OPENROUTER_MODELS` (dipisah koma) atau didahului satu model lewat `OPENROUTER_MODEL`.
 */
export const DEFAULT_OPENROUTER_MODELS = [
  "meta/muse-ember-1.1:free",
  "recursive/flint-v1.1:free",
  "openrouter/free",
];

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const API_KEY_ENV: Record<AssessmentLlmProviderId, string> = {
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  foundry: "AZURE_FOUNDRY_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};
const MIN_ATTEMPT_MS = 2500;
/**
 * Waktu yang disisakan untuk provider cadangan berikutnya selama masih ada (Groq ±3–5 dtk,
 * NVIDIA/OpenRouter ±10–15 dtk). Dibatasi setengah sisa waktu agar provider utama tidak kelaparan
 * saat anggaran total kecil. Bisa diatur lewat `LLM_FAILOVER_RESERVE_MS`.
 */
export const DEFAULT_FAILOVER_RESERVE_MS = 18_000;

function failoverReserveMs(env: Env, override?: number): number {
  if (typeof override === "number" && Number.isFinite(override) && override >= 0) return override;
  const raw = Number(env.LLM_FAILOVER_RESERVE_MS);
  return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_FAILOVER_RESERVE_MS;
}

const COOLDOWN_MS = {
  rateLimit: 15_000,
  maxRetryAfter: 45_000,
  serviceBusy: 10_000,
  authError: 120_000,
  notFound: 300_000,
} as const;

type Env = Record<string, string | undefined>;

type CooldownEntry = { until: number; reason: string };
/** Cooldown per instance serverless (fail-open bila semua kandidat sedang jeda). */
const cooldowns = new Map<string, CooldownEntry>();

export function resetFailoverCooldowns(): void {
  cooldowns.clear();
}

export class AssessmentFailoverError extends Error {
  attempts: AssessmentFailoverAttempt[];
  statusCode: number;

  constructor(message: string, statusCode: number, attempts: AssessmentFailoverAttempt[]) {
    super(message);
    this.name = "AssessmentFailoverError";
    this.statusCode = statusCode;
    this.attempts = attempts;
  }
}

export interface FailoverCallOptions<T> {
  systemInstruction: string;
  userPrompt: string;
  repairPromptBuilder?: (rawOutput: string, issues: string[]) => string;
  validateOutput: (rawOutput: string) => { ok: true; data: T } | { ok: false; issues: string[] };
  signal?: AbortSignal;
  timeoutMsPerAttempt?: number;
  temperature?: number;
  maxTokens?: number;
  /** Batas waktu absolut (epoch ms) untuk seluruh rangkaian percobaan. */
  deadlineAt?: number;
  /** Mode respons: "json" (default) mengaktifkan JSON mode; "text" untuk jawaban bebas/markdown. */
  responseMode?: "json" | "text";
  /** Judul fitur untuk header `X-Title` OpenRouter. */
  purposeTitle?: string;
  /** Waktu (ms) yang disisakan untuk provider cadangan. Default env `LLM_FAILOVER_RESERVE_MS` atau 18 detik. */
  fallbackReserveMs?: number;
}

export interface GeminiCallArgs {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  responseMimeType?: "application/json";
  signal: AbortSignal;
}

export interface FailoverDeps {
  env?: Env;
  callGemini?: (args: GeminiCallArgs) => Promise<{ text: string; tokensUsed?: number }>;
  fetchImpl?: typeof fetch;
  /** Aktifkan cooldown lintas request. Default: aktif di produksi (tanpa mock), nonaktif saat tes memakai mock kecuali disetel true. */
  useCooldown?: boolean;
  now?: () => number;
}

export interface FailoverResult<T> {
  data: T;
  provider: AssessmentLlmProviderId;
  model: string;
  tokensUsed?: number;
  attempts: AssessmentFailoverAttempt[];
}

class ProviderHttpError extends Error {
  status: number;
  retryAfterMs?: number;
  constructor(status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "ProviderHttpError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

function readKey(env: Env, name: string): string {
  const value = env[name]?.trim() || "";
  // Nilai contoh dari .env.example tidak dihitung sebagai key yang valid.
  if (!value || /^your_.*_here$/i.test(value)) return "";
  return value;
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function parseModelChain(listValue: string | undefined, singleValue: string | undefined, defaults: string[]): string[] {
  const list = (listValue || "")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  if (list.length) return unique(list);
  return unique([singleValue?.trim() || "", ...defaults]);
}

function parseSingleOrListModels(listValue: string | undefined, singleValue: string | undefined, defaultModel: string): string[] {
  const list = (listValue || "")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  if (list.length) return unique(list);
  return [singleValue?.trim() || defaultModel];
}

function openRouterModels(env: Env): string[] {
  return parseModelChain(env.OPENROUTER_MODELS, env.OPENROUTER_MODEL, DEFAULT_OPENROUTER_MODELS);
}

function groqModels(env: Env): string[] {
  return parseModelChain(env.GROQ_MODELS, env.GROQ_MODEL, DEFAULT_GROQ_MODELS);
}

function nvidiaModels(env: Env): string[] {
  const list = (env.NVIDIA_MODELS || "")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  if (list.length) return unique(list);
  if (env.NVIDIA_MODEL?.trim()) return [env.NVIDIA_MODEL.trim()];
  return [...DEFAULT_NVIDIA_MODELS];
}

function foundryModels(env: Env): string[] {
  return parseSingleOrListModels(env.AZURE_FOUNDRY_MODELS, env.AZURE_FOUNDRY_MODEL, DEFAULT_FOUNDRY_MODEL);
}

export function resolveFoundryChatUrl(rawEndpoint: string): string {
  const trimmed = rawEndpoint.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, "");
    if (/\/chat\/completions$/i.test(pathname)) return parsed.toString();
    if (/\/(models|openai\/v1)$/i.test(pathname)) {
      parsed.pathname = `${pathname}/chat/completions`;
      return parsed.toString();
    }
    parsed.pathname = `${pathname}/models/chat/completions`;
    return parsed.toString();
  } catch {
    return "";
  }
}

export function getConfiguredProviders(env: Env = process.env): Array<{
  provider: AssessmentLlmProviderId;
  configured: boolean;
  models: string[];
}> {
  const foundryEndpoint = resolveFoundryChatUrl(env.AZURE_FOUNDRY_ENDPOINT || "");
  const foundryKey = readKey(env, "AZURE_FOUNDRY_API_KEY");
  const includeFoundry = Boolean(foundryEndpoint || foundryKey || env.AZURE_FOUNDRY_ENDPOINT?.trim());

  const providers: Array<{
    provider: AssessmentLlmProviderId;
    configured: boolean;
    models: string[];
  }> = [
    {
      provider: "gemini",
      configured: Boolean(readKey(env, "GEMINI_API_KEY")),
      models: unique([env.GEMINI_ASSESMEN_MODEL || "", ...GEMINI_ASSESSMENT_MODELS]),
    },
    {
      provider: "groq",
      configured: Boolean(readKey(env, "GROQ_API_KEY")),
      models: groqModels(env),
    },
    {
      provider: "nvidia",
      configured: Boolean(readKey(env, "NVIDIA_API_KEY")),
      models: nvidiaModels(env),
    },
  ];

  if (includeFoundry) {
    providers.push({
      provider: "foundry",
      configured: Boolean(foundryEndpoint && foundryKey),
      models: foundryModels(env),
    });
  }

  providers.push({
    provider: "openrouter",
    configured: Boolean(readKey(env, "OPENROUTER_API_KEY")),
    models: openRouterModels(env),
  });

  return providers;
}

export function hasAnyAssessmentProvider(env: Env = process.env): boolean {
  return getConfiguredProviders(env).some((provider) => provider.configured);
}

export const hasAnyConfiguredLlmProvider = hasAnyAssessmentProvider;

function abortError(): Error {
  const error = new Error("Permintaan generasi dibatalkan.");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}

/** Menggabungkan sinyal pengguna dengan timeout per percobaan. */
function attemptSignal(userSignal: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (userSignal) {
    if (userSignal.aborted) controller.abort();
    else userSignal.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      userSignal?.removeEventListener("abort", onAbort);
    },
  };
}

function statusOf(error: unknown): number | undefined {
  if (error && typeof error === "object") {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number" && status >= 100) return status;
    const code = (error as { code?: unknown }).code;
    if (typeof code === "number" && code >= 100) return code;
  }
  if (error instanceof Error) {
    const match = /\b([45]\d\d)\b/.exec(error.message);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(COOLDOWN_MS.maxRetryAfter, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(COOLDOWN_MS.maxRetryAfter, delta);
  }
  return undefined;
}

function sanitizeIssue(issue: string | undefined): string {
  return (issue || "Output tidak lolos validasi.").replace(/\s+/g, " ").slice(0, 160);
}

function keyFingerprint(apiKey: string): string {
  // Hash non-kriptografis ringan agar rotasi key/uji tidak berbagi cooldown lama tanpa menyimpan key.
  let hash = 2166136261;
  for (let i = 0; i < apiKey.length; i += 1) {
    hash ^= apiKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function cooldownKey(provider: AssessmentLlmProviderId, apiKey: string, model: string): string {
  return `${provider}:${keyFingerprint(apiKey)}:${model}`;
}

function activeCooldown(provider: AssessmentLlmProviderId, apiKey: string, model: string, nowMs: number): CooldownEntry | null {
  for (const key of [cooldownKey(provider, apiKey, "*"), cooldownKey(provider, apiKey, model)]) {
    const entry = cooldowns.get(key);
    if (!entry) continue;
    if (entry.until > nowMs) return entry;
    cooldowns.delete(key);
  }
  return null;
}

function recordCooldown(
  provider: AssessmentLlmProviderId,
  apiKey: string,
  model: string,
  error: unknown,
  nowMs: number
): void {
  const status = statusOf(error);
  if (!status) return;
  if (status === 401 || status === 403) {
    cooldowns.set(cooldownKey(provider, apiKey, "*"), {
      until: nowMs + COOLDOWN_MS.authError,
      reason: `HTTP ${status}`,
    });
    return;
  }
  if (status === 429) {
    const retryAfter = error instanceof ProviderHttpError ? error.retryAfterMs : undefined;
    cooldowns.set(cooldownKey(provider, apiKey, model), {
      until: nowMs + (retryAfter ?? COOLDOWN_MS.rateLimit),
      reason: "HTTP 429",
    });
    return;
  }
  if (status === 503) {
    cooldowns.set(cooldownKey(provider, apiKey, model), {
      until: nowMs + COOLDOWN_MS.serviceBusy,
      reason: "HTTP 503",
    });
    return;
  }
  if (status === 404 || status === 410) {
    cooldowns.set(cooldownKey(provider, apiKey, model), {
      until: nowMs + COOLDOWN_MS.notFound,
      reason: `HTTP ${status}`,
    });
  }
}

async function defaultCallGemini(args: GeminiCallArgs): Promise<{ text: string; tokensUsed?: number }> {
  const ai = new GoogleGenAI({ apiKey: args.apiKey });
  const config: Record<string, unknown> = {
    systemInstruction: args.systemInstruction,
    temperature: args.temperature,
    maxOutputTokens: args.maxOutputTokens,
    abortSignal: args.signal,
  };
  if (args.responseMimeType) config.responseMimeType = args.responseMimeType;
  const response = await ai.models.generateContent({
    model: args.model,
    contents: args.userPrompt,
    config,
  });
  return { text: response.text?.trim() || "", tokensUsed: response.usageMetadata?.totalTokenCount };
}

type ChatProvider = "groq" | "nvidia" | "foundry" | "openrouter";

type ChatRequest = {
  provider: ChatProvider;
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
  purposeTitle: string;
  signal: AbortSignal;
  env: Env;
  fetchImpl: typeof fetch;
};

function summarizeErrorBody(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: unknown; code?: unknown } | string };
    const error = parsed?.error;
    if (typeof error === "string") return error;
    if (error && typeof error.message === "string") return error.message;
  } catch {
    // body bukan JSON
  }
  return text;
}

function chatUrlFor(provider: ChatProvider, env: Env): string {
  if (provider === "groq") return GROQ_URL;
  if (provider === "nvidia") return NVIDIA_URL;
  if (provider === "foundry") return resolveFoundryChatUrl(env.AZURE_FOUNDRY_ENDPOINT || "");
  return OPENROUTER_URL;
}

async function callChatCompletion(request: ChatRequest): Promise<{ text: string; tokensUsed?: number }> {
  const url = chatUrlFor(request.provider, request.env);
  if (!url) throw new ProviderHttpError(500, "Endpoint layanan AI belum dikonfigurasi.");

  const body: Record<string, unknown> = {
    model: request.model,
    messages: [
      { role: "system", content: request.systemInstruction },
      { role: "user", content: request.userPrompt },
    ],
    temperature: request.temperature,
    max_tokens: request.maxTokens,
  };
  if (request.jsonMode) body.response_format = { type: "json_object" };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (request.provider === "foundry") {
    headers["api-key"] = request.apiKey;
  } else {
    headers.Authorization = `Bearer ${request.apiKey}`;
  }
  if (request.provider === "openrouter") {
    headers["HTTP-Referer"] = request.env.AUTH_URL?.trim() || "https://modulin-ai.my.id";
    headers["X-Title"] = request.purposeTitle;
    body.provider = {
      data_collection: request.env.OPENROUTER_DATA_COLLECTION?.trim().toLowerCase() === "allow" ? "allow" : "deny",
    };
  }

  const response = await request.fetchImpl(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: request.signal,
  });

  if (!response.ok) {
    const detail = summarizeErrorBody(await response.text().catch(() => ""));
    const retryAfterMs = response.status === 429 ? parseRetryAfterMs(response.headers.get("retry-after")) : undefined;
    throw new ProviderHttpError(response.status, detail, retryAfterMs);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { total_tokens?: number };
    error?: { code?: unknown; message?: unknown };
  };
  if (payload?.error) {
    const code = typeof payload.error.code === "number" ? payload.error.code : 502;
    throw new ProviderHttpError(code, typeof payload.error.message === "string" ? payload.error.message : "");
  }
  const content = payload?.choices?.[0]?.message?.content;
  return {
    text: typeof content === "string" ? content.trim() : "",
    tokensUsed: typeof payload?.usage?.total_tokens === "number" ? payload.usage.total_tokens : undefined,
  };
}

function isJsonModeRejection(provider: AssessmentLlmProviderId, error: unknown): boolean {
  if (!(error instanceof ProviderHttpError)) return false;
  // NIM di NVIDIA API Catalog tidak seragam mendukung `response_format` antar model dan
  // pesan errornya bervariasi; 400/422 apa pun saat JSON mode dicoba ulang 1x tanpa JSON mode.
  if (provider === "nvidia") return error.status === 400 || error.status === 422;
  return (
    (error.status === 400 || error.status === 422) &&
    /response_format|json_object|json mode|json_validate_failed/i.test(error.message)
  );
}

function describeError(provider: AssessmentLlmProviderId, error: unknown, timedOut: boolean, timeoutMs: number): string {
  if (timedOut) return `timeout setelah ${Math.round(timeoutMs / 1000)} detik`;
  const status = statusOf(error);
  if (status === 404 && provider === "openrouter" && error instanceof Error && /data policy|no endpoints/i.test(error.message)) {
    return "HTTP 404 (kebijakan data OpenRouter: tidak ada endpoint yang menolak pengumpulan data)";
  }
  if (status === 429) return "HTTP 429 (batas kuota/rate limit)";
  if (status === 503) return "HTTP 503 (layanan sedang sibuk)";
  if (status) return `HTTP ${status}`;
  return error instanceof Error && error.name && error.name !== "Error" ? `kesalahan ${error.name}` : "kesalahan jaringan/SDK";
}

export async function callAssessmentLlmWithFailover<T>(
  options: FailoverCallOptions<T>,
  deps: FailoverDeps = {}
): Promise<FailoverResult<T>> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const callGemini = deps.callGemini ?? defaultCallGemini;
  const now = deps.now ?? Date.now;
  const useCooldown = deps.useCooldown ?? (!deps.callGemini && !deps.fetchImpl);
  const timeoutMsPerAttempt = options.timeoutMsPerAttempt ?? 25000;
  const temperature = options.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 6144;
  const responseMode = options.responseMode ?? "json";
  const purposeTitle = options.purposeTitle ?? "Modulin Generator Asesmen";
  const reserveMs = failoverReserveMs(env, options.fallbackReserveMs);
  const attempts: AssessmentFailoverAttempt[] = [];
  const providers = getConfiguredProviders(env);

  const record = (attempt: AssessmentFailoverAttempt) => {
    attempts.push(attempt);
    if (attempt.status !== "ok" && attempt.status !== "skipped") {
      console.warn(`[Modulin LLM] ${attempt.provider}:${attempt.model} ${attempt.status} — ${attempt.reason || "-"}`);
    }
  };

  throwIfAborted(options.signal);

  // Fail-open: bila seluruh kandidat terkonfigurasi sedang jeda cooldown, abaikan jeda agar
  // pengguna tetap dilayani jika kuota upstream sudah pulih.
  const nowStart = now();
  const hasHealthyCandidate =
    useCooldown &&
    providers.some(
      (entry) =>
        entry.configured &&
        entry.models.some((model) => !activeCooldown(entry.provider, readKey(env, API_KEY_ENV[entry.provider]), model, nowStart))
    );

  // Kandidat terakhir yang benar-benar akan dicoba boleh memakai seluruh sisa waktu server
  // karena tidak punya cadangan lagi (model gratis bisa lebih lambat dari 25 detik).
  const runnableCandidates: Array<{ provider: AssessmentLlmProviderId; model: string }> = [];
  for (const entry of providers) {
    if (!entry.configured) continue;
    const key = readKey(env, API_KEY_ENV[entry.provider]);
    for (const model of entry.models) {
      if (hasHealthyCandidate && activeCooldown(entry.provider, key, model, nowStart)) continue;
      runnableCandidates.push({ provider: entry.provider, model });
    }
  }
  const finalCandidate = runnableCandidates[runnableCandidates.length - 1];
  const providerOrder = providers.map((entry) => entry.provider);
  /** Masih ada provider lain (bukan model lain dari provider yang sama) yang bisa dicoba sesudahnya. */
  const hasLaterProvider = (provider: AssessmentLlmProviderId) => {
    const index = providerOrder.indexOf(provider);
    return runnableCandidates.some((candidate) => providerOrder.indexOf(candidate.provider) > index);
  };

  for (const entry of providers) {
    const { provider, models } = entry;
    if (!entry.configured) {
      const reason =
        provider === "foundry" && readKey(env, "AZURE_FOUNDRY_API_KEY")
          ? "AZURE_FOUNDRY_ENDPOINT belum dikonfigurasi"
          : "API key belum dikonfigurasi";
      record({ provider, model: models[0], status: "skipped", reason, latencyMs: 0 });
      continue;
    }
    const apiKey = readKey(env, API_KEY_ENV[provider]);

    for (const model of models) {
      throwIfAborted(options.signal);

      if (hasHealthyCandidate) {
        const cooled = activeCooldown(provider, apiKey, model, now());
        if (cooled) {
          record({ provider, model, status: "skipped", reason: `jeda sementara (${cooled.reason})`, latencyMs: 0 });
          continue;
        }
      }

      const remaining = options.deadlineAt ? options.deadlineAt - now() : Infinity;
      if (remaining < MIN_ATTEMPT_MS) {
        record({ provider, model, status: "skipped", reason: "batas waktu server hampir habis", latencyMs: 0 });
        break;
      }
      const isFinalCandidate = finalCandidate?.provider === provider && finalCandidate?.model === model;
      const laterProvider = hasLaterProvider(provider);
      let timeoutMs: number;
      if (isFinalCandidate && Number.isFinite(remaining)) {
        // Tidak ada cadangan lagi: boleh memakai seluruh sisa waktu.
        timeoutMs = remaining;
      } else {
        // Selama masih ada provider cadangan, sisakan waktu untuknya agar satu provider
        // lambat (mis. 3 model Gemini) tidak menghabiskan seluruh anggaran request.
        const reserve = laterProvider && Number.isFinite(remaining) ? Math.min(reserveMs, remaining / 2) : 0;
        const usable = remaining - reserve;
        if (usable < MIN_ATTEMPT_MS) {
          record({
            provider,
            model,
            status: "skipped",
            reason: `batas waktu: sisa ±${Math.round(remaining / 1000)} detik dicadangkan untuk provider berikutnya`,
            latencyMs: 0,
          });
          break;
        }
        const effectiveAttemptCap =
          provider === "nvidia" && laterProvider ? Math.min(timeoutMsPerAttempt, 14_000) : timeoutMsPerAttempt;
        timeoutMs = Math.min(effectiveAttemptCap, usable);
        // Bila sesudah percobaan ini tidak akan tersisa cukup waktu untuk model lain di
        // provider ini, berikan seluruh waktu yang boleh dipakai daripada memotongnya sia-sia.
        if (provider !== "nvidia" && usable - timeoutMs < MIN_ATTEMPT_MS) timeoutMs = usable;
      }
      const startedAt = now();
      // Panggilan pertama + repair pass (+ ulang tanpa JSON mode) berbagi satu anggaran,
      // agar total satu percobaan tidak pernah melewati batas waktu server.
      const attemptDeadline = startedAt + timeoutMs;
      let jsonMode = responseMode === "json";

      const invoke = async (prompt: string) => {
        const guard = attemptSignal(options.signal, Math.max(1, attemptDeadline - now()));
        try {
          if (provider === "gemini") {
            return await callGemini({
              apiKey,
              model,
              systemInstruction: options.systemInstruction,
              userPrompt: prompt,
              temperature,
              maxOutputTokens: maxTokens,
              responseMimeType: responseMode === "json" ? "application/json" : undefined,
              signal: guard.signal,
            });
          }
          const request: ChatRequest = {
            provider,
            apiKey,
            model,
            systemInstruction: options.systemInstruction,
            userPrompt: prompt,
            temperature,
            maxTokens,
            jsonMode,
            purposeTitle,
            signal: guard.signal,
            env,
            fetchImpl,
          };
          try {
            return await callChatCompletion(request);
          } catch (error) {
            if (!jsonMode || !isJsonModeRejection(provider, error)) throw error;
            jsonMode = false;
            return await callChatCompletion({ ...request, jsonMode: false });
          }
        } catch (error) {
          if (options.signal?.aborted) throw abortError();
          const wrapped = error instanceof Error ? error : new Error("kesalahan tidak dikenal");
          (wrapped as { __timedOut?: boolean }).__timedOut = guard.isTimedOut();
          throw wrapped;
        } finally {
          guard.dispose();
        }
      };

      try {
        const first = await invoke(options.userPrompt);
        let tokensUsed = first.tokensUsed;
        let result = options.validateOutput(first.text);
        if (!result.ok && options.repairPromptBuilder) {
          const issues = result.issues;
          try {
            const repaired = await invoke(options.repairPromptBuilder(first.text, issues));
            tokensUsed = (tokensUsed ?? 0) + (repaired.tokensUsed ?? 0) || undefined;
            result = options.validateOutput(repaired.text);
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") throw error;
            if (useCooldown) recordCooldown(provider, apiKey, model, error, now());
            const repairTimedOut = Boolean((error as { __timedOut?: boolean }).__timedOut);
            record({
              provider,
              model,
              status: "schema_failed",
              reason: `${sanitizeIssue(issues[0])}; repair gagal (${describeError(provider, error, repairTimedOut, timeoutMs)})`,
              latencyMs: now() - startedAt,
            });
            if (provider === "gemini" || (repairTimedOut && laterProvider)) break;
            continue;
          }
        }
        if (result.ok) {
          if (useCooldown) cooldowns.delete(cooldownKey(provider, apiKey, model));
          record({ provider, model, status: "ok", latencyMs: now() - startedAt });
          return { data: result.data, provider, model, tokensUsed, attempts };
        }
        record({
          provider,
          model,
          status: "schema_failed",
          reason: sanitizeIssue(result.issues[0]),
          latencyMs: now() - startedAt,
        });
        // Output invalid setelah repair. Gemini: pindah provider (model satu keluarga).
        // Provider lain: coba model berikutnya karena keluarga modelnya berbeda.
        if (provider === "gemini") break;
        continue;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError" && options.signal?.aborted) throw error;
        if (useCooldown) recordCooldown(provider, apiKey, model, error, now());
        const timedOut = Boolean((error as { __timedOut?: boolean })?.__timedOut);
        record({
          provider,
          model,
          status: "error",
          reason: describeError(provider, error, timedOut, timeoutMs),
          latencyMs: now() - startedAt,
        });
        const status = statusOf(error);
        // Key ditolak berlaku untuk semua model provider ini.
        if (status === 401 || status === 403) break;
        // Provider lambat/hang: langsung pindah ke provider cadangan yang sehat daripada
        // membakar timeout penuh lagi pada model lain di provider yang sama.
        if (timedOut && laterProvider) break;
      }
    }
  }

  throwIfAborted(options.signal);
  const configured = providers.some((entry) => entry.configured);
  if (!configured) {
    throw new AssessmentFailoverError(
      "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, AZURE_FOUNDRY_API_KEY, atau OPENROUTER_API_KEY).",
      500,
      attempts
    );
  }
  const hadUpstreamError = attempts.some(
    (attempt) =>
      attempt.status === "error" ||
      (attempt.status === "skipped" && (attempt.reason?.startsWith("batas waktu") || attempt.reason?.startsWith("jeda sementara")))
  );
  if (!hadUpstreamError && attempts.some((attempt) => attempt.status === "schema_failed")) {
    throw new AssessmentFailoverError(
      "Semua layanan AI mengembalikan struktur output yang tidak valid. Coba lagi atau sederhanakan permintaan.",
      502,
      attempts
    );
  }
  throw new AssessmentFailoverError(
    "Semua layanan AI sedang tidak tersedia atau melewati batas kuota. Coba lagi beberapa saat lagi.",
    503,
    attempts
  );
}
