import { GoogleGenAI } from "@google/genai";
import type { AssessmentFailoverAttempt, AssessmentLlmProviderId } from "@/types/assesmen";

/**
 * Mesin failover multi-LLM untuk Generator Asesmen: Gemini -> Groq -> NVIDIA -> OpenRouter.
 * Provider tanpa API key dilewati otomatis.
 *
 * - Gemini via SDK `@google/genai`; Groq, NVIDIA & OpenRouter via `fetch` native (OpenAI-compatible).
 * - 1x repair pass per provider bila output tidak lolos validasi.
 * - Retry 1x tanpa `response_format` bila HTTP 400 menolak JSON mode.
 * - OpenRouter selalu `provider.data_collection: "deny"` kecuali env eksplisit "allow".
 * - Pesan error disanitasi: hanya status/kode, tanpa prompt, isi soal, atau API key.
 */

export const GEMINI_ASSESSMENT_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"];
export const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
export const DEFAULT_NVIDIA_MODEL = "meta/llama-3.3-70b-instruct";
/**
 * Rantai 3 model gratis OpenRouter (dicek tersedia 6 Desember 2026). Bisa diganti lewat
 * `OPENROUTER_MODELS` (dipisah koma) atau didahului satu model lewat `OPENROUTER_MODEL`.
 * Hanya model yang lolos `data_collection: "deny"` (model gratis lain mengumpulkan data).
 */
export const DEFAULT_OPENROUTER_MODELS = [
  "baidu/ernie-5.5-flash-preview:free",
  "google/gemma-4-31b-it:free",
  "stealth/tinsel-alpha",
];

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const CHAT_URLS = { groq: GROQ_URL, nvidia: NVIDIA_URL, openrouter: OPENROUTER_URL } as const;
const API_KEY_ENV: Record<AssessmentLlmProviderId, string> = {
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};
const MIN_ATTEMPT_MS = 2500;

type Env = Record<string, string | undefined>;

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
  repairPromptBuilder: (rawOutput: string, issues: string[]) => string;
  validateOutput: (rawOutput: string) => { ok: true; data: T } | { ok: false; issues: string[] };
  signal?: AbortSignal;
  timeoutMsPerAttempt?: number;
  temperature?: number;
  maxTokens?: number;
  /** Batas waktu absolut (epoch ms) untuk seluruh rangkaian percobaan. */
  deadlineAt?: number;
}

export interface GeminiCallArgs {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  responseMimeType: "application/json";
  signal: AbortSignal;
}

export interface FailoverDeps {
  env?: Env;
  callGemini?: (args: GeminiCallArgs) => Promise<{ text: string; tokensUsed?: number }>;
  fetchImpl?: typeof fetch;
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
  constructor(status: number, message: string) {
    super(message);
    this.name = "ProviderHttpError";
    this.status = status;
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

function openRouterModels(env: Env): string[] {
  const list = (env.OPENROUTER_MODELS || "")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  if (list.length) return unique(list);
  return unique([env.OPENROUTER_MODEL?.trim() || "", ...DEFAULT_OPENROUTER_MODELS]);
}

export function getConfiguredProviders(env: Env = process.env): Array<{
  provider: AssessmentLlmProviderId;
  configured: boolean;
  models: string[];
}> {
  return [
    {
      provider: "gemini",
      configured: Boolean(readKey(env, "GEMINI_API_KEY")),
      models: unique([env.GEMINI_ASSESMEN_MODEL || "", ...GEMINI_ASSESSMENT_MODELS]),
    },
    {
      provider: "groq",
      configured: Boolean(readKey(env, "GROQ_API_KEY")),
      models: [env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL],
    },
    {
      provider: "nvidia",
      configured: Boolean(readKey(env, "NVIDIA_API_KEY")),
      models: [env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL],
    },
    {
      provider: "openrouter",
      configured: Boolean(readKey(env, "OPENROUTER_API_KEY")),
      models: openRouterModels(env),
    },
  ];
}

export function hasAnyAssessmentProvider(env: Env = process.env): boolean {
  return getConfiguredProviders(env).some((provider) => provider.configured);
}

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

function sanitizeIssue(issue: string | undefined): string {
  return (issue || "Output tidak lolos validasi.").replace(/\s+/g, " ").slice(0, 160);
}

async function defaultCallGemini(args: GeminiCallArgs): Promise<{ text: string; tokensUsed?: number }> {
  const ai = new GoogleGenAI({ apiKey: args.apiKey });
  const response = await ai.models.generateContent({
    model: args.model,
    contents: args.userPrompt,
    config: {
      systemInstruction: args.systemInstruction,
      temperature: args.temperature,
      maxOutputTokens: args.maxOutputTokens,
      responseMimeType: args.responseMimeType,
      abortSignal: args.signal,
    },
  });
  return { text: response.text?.trim() || "", tokensUsed: response.usageMetadata?.totalTokenCount };
}

type ChatRequest = {
  provider: "groq" | "nvidia" | "openrouter";
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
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

async function callChatCompletion(request: ChatRequest): Promise<{ text: string; tokensUsed?: number }> {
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
    Authorization: `Bearer ${request.apiKey}`,
    "Content-Type": "application/json",
  };
  if (request.provider === "openrouter") {
    headers["HTTP-Referer"] = request.env.AUTH_URL?.trim() || "https://modulin-ai.my.id";
    headers["X-Title"] = "Modulin Generator Asesmen";
    body.provider = {
      data_collection: request.env.OPENROUTER_DATA_COLLECTION?.trim().toLowerCase() === "allow" ? "allow" : "deny",
    };
  }

  const response = await request.fetchImpl(CHAT_URLS[request.provider], {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: request.signal,
  });

  if (!response.ok) {
    const detail = summarizeErrorBody(await response.text().catch(() => ""));
    throw new ProviderHttpError(response.status, detail);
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
  return error.status === 400 && /response_format|json_object|json mode|json_validate_failed/i.test(error.message);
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
  const timeoutMsPerAttempt = options.timeoutMsPerAttempt ?? 25000;
  const temperature = options.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 6144;
  const attempts: AssessmentFailoverAttempt[] = [];
  const providers = getConfiguredProviders(env);

  const record = (attempt: AssessmentFailoverAttempt) => {
    attempts.push(attempt);
    if (attempt.status !== "ok" && attempt.status !== "skipped") {
      console.warn(`[Asesmen LLM] ${attempt.provider}:${attempt.model} ${attempt.status} — ${attempt.reason || "-"}`);
    }
  };

  throwIfAborted(options.signal);

  // Provider terakhir yang terkonfigurasi tidak punya cadangan lagi, jadi model terakhirnya
  // boleh memakai seluruh sisa waktu server (model gratis bisa lebih lambat dari 25 detik).
  const lastConfigured = [...providers].reverse().find((candidate) => candidate.configured);

  for (const entry of providers) {
    const { provider, models } = entry;
    if (!entry.configured) {
      record({ provider, model: models[0], status: "skipped", reason: "API key belum dikonfigurasi", latencyMs: 0 });
      continue;
    }
    const apiKey = readKey(env, API_KEY_ENV[provider]);

    for (const model of models) {
      throwIfAborted(options.signal);
      const remaining = options.deadlineAt ? options.deadlineAt - Date.now() : Infinity;
      if (remaining < MIN_ATTEMPT_MS) {
        record({ provider, model, status: "skipped", reason: "batas waktu server hampir habis", latencyMs: 0 });
        break;
      }
      const isFinalCandidate = entry === lastConfigured && model === models[models.length - 1];
      const timeoutMs = isFinalCandidate && Number.isFinite(remaining) ? remaining : Math.min(timeoutMsPerAttempt, remaining);
      const startedAt = Date.now();
      let jsonMode = true;

      const invoke = async (prompt: string) => {
        const guard = attemptSignal(options.signal, timeoutMs);
        try {
          if (provider === "gemini") {
            return await callGemini({
              apiKey,
              model,
              systemInstruction: options.systemInstruction,
              userPrompt: prompt,
              temperature,
              maxOutputTokens: maxTokens,
              responseMimeType: "application/json",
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
        if (!result.ok) {
          const issues = result.issues;
          try {
            const repaired = await invoke(options.repairPromptBuilder(first.text, issues));
            tokensUsed = (tokensUsed ?? 0) + (repaired.tokensUsed ?? 0) || undefined;
            result = options.validateOutput(repaired.text);
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") throw error;
            record({
              provider,
              model,
              status: "schema_failed",
              reason: `${sanitizeIssue(issues[0])}; repair gagal (${describeError(provider, error, Boolean((error as { __timedOut?: boolean }).__timedOut), timeoutMs)})`,
              latencyMs: Date.now() - startedAt,
            });
            if (provider === "gemini") break;
            continue;
          }
        }
        if (result.ok) {
          record({ provider, model, status: "ok", latencyMs: Date.now() - startedAt });
          return { data: result.data, provider, model, tokensUsed, attempts };
        }
        record({
          provider,
          model,
          status: "schema_failed",
          reason: sanitizeIssue(result.issues[0]),
          latencyMs: Date.now() - startedAt,
        });
        // Output invalid setelah repair. Gemini: pindah provider (model satu keluarga).
        // OpenRouter dkk.: coba model berikutnya karena keluarga modelnya berbeda.
        if (provider === "gemini") break;
        continue;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError" && options.signal?.aborted) throw error;
        const timedOut = Boolean((error as { __timedOut?: boolean })?.__timedOut);
        record({
          provider,
          model,
          status: "error",
          reason: describeError(provider, error, timedOut, timeoutMs),
          latencyMs: Date.now() - startedAt,
        });
        const status = statusOf(error);
        // Key ditolak berlaku untuk semua model provider ini.
        if (status === 401 || status === 403) break;
      }
    }
  }

  throwIfAborted(options.signal);
  const configured = providers.some((entry) => entry.configured);
  if (!configured) {
    throw new AssessmentFailoverError(
      "Layanan AI belum dikonfigurasi di server (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, atau OPENROUTER_API_KEY).",
      500,
      attempts
    );
  }
  const hadUpstreamError = attempts.some((attempt) => attempt.status === "error" || (attempt.status === "skipped" && attempt.reason?.startsWith("batas waktu")));
  if (!hadUpstreamError && attempts.some((attempt) => attempt.status === "schema_failed")) {
    throw new AssessmentFailoverError(
      "Semua layanan AI mengembalikan struktur soal yang tidak valid. Coba lagi atau kurangi jumlah soal.",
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
