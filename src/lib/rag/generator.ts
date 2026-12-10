import fs from "fs";
import path from "path";
import {
  AssessmentFailoverError,
  callAssessmentLlmWithFailover,
  GEMINI_ASSESSMENT_MODELS,
  hasAnyConfiguredLlmProvider,
} from "@/lib/ai/llm-failover";
import { retrieveContext } from "./retriever";
import { RAGAnswer } from "./types";

const REQUEST_BUDGET_MS = 45000;
const ENV_KEYS = [
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "NVIDIA_API_KEY",
  "AZURE_FOUNDRY_ENDPOINT",
  "AZURE_FOUNDRY_API_KEY",
  "OPENROUTER_API_KEY",
] as const;

/** Fallback membaca .env.local jika dijalankan dari standalone script di luar Next.js. */
function hydrateEnvFromDotEnvLocal(): void {
  if (hasAnyConfiguredLlmProvider(process.env)) return;
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const key of ENV_KEYS) {
    if (process.env[key]?.trim()) continue;
    const match = content.match(new RegExp(`^${key}=([^\\r\\n]+)`, "m"));
    if (match?.[1]?.trim()) {
      process.env[key] = match[1].trim();
    }
  }
}

/**
 * Tanya jawab AI RAG berbasis seluruh dokumen spesifikasi SAAS Modulin (markdown/*.md)
 * dengan failover multi-LLM (Gemini utama -> Groq -> NVIDIA -> Foundry -> OpenRouter).
 */
export async function querySAASAssistant(
  query: string,
  category?: string,
  options: { signal?: AbortSignal } = {}
): Promise<RAGAnswer> {
  hydrateEnvFromDotEnvLocal();

  const scoredChunks = await retrieveContext({
    query,
    topK: 4,
    category: category as Parameters<typeof retrieveContext>[0]["category"],
    threshold: 8,
  });

  if (scoredChunks.length === 0) {
    return {
      query,
      answer:
        "Maaf, konteks mengenai pertanyaan tersebut tidak ditemukan di dalam dokumentasi spesifikasi SAAS Modulin. Silakan coba gunakan kata kunci yang lebih spesifik seperti nama model (PBL, PjBL, Discovery, CIRC), alur kurikulum (CP, TP, ATP, Fase Fondasi), desain (canvas krem, teal), atau arsitektur/keamanan (RLS, Supabase).",
      sources: [],
      model: GEMINI_ASSESSMENT_MODELS[0],
    };
  }

  // Format context dari chunk yang relevan
  const contextBlock = scoredChunks
    .map((sc, index) => {
      return `--- DOKUMEN [${index + 1}]: ${sc.chunk.sourceDoc} (Section: ${sc.chunk.title}) ---
${sc.chunk.content}`;
    })
    .join("\n\n");

  const systemInstruction = `Kamu adalah "Modulin Assistant" — asisten AI ahli untuk platform SaaS Modulin (web app pembuat Modul Ajar Kurikulum Merdeka bagi guru Indonesia).
Tugasmu adalah menjawab pertanyaan pengguna atau tim pengembang DENGAN TEPAT dan HANYA BERDASARKAN DOKUMENTASI RESMI MODULIN yang disediakan di bagian Konteks Dokumentasi.

ATURAN WAJIB:
1. Jawab dalam Bahasa Indonesia yang profesional, ramah, dan terstruktur (gunakan bullet point atau tabel jika membantu).
2. Grounding ketat: Jawab berdasarkan konteks dokumen yang diberikan. JANGAN mengarang fitur atau informasi yang bertentangan dengan dokumen.
3. Sebutkan nama dokumen sumber (misalnya AGENT.md, PRD.md, RULES.md, DESIGN.md, ARSITEKTUR.md, SCHEMA.md, SECURITY.md, atau USERFLOW.md) di dalam jawaban sebagai rujukan.
4. Jika konteks tidak cukup menjawab seluruh pertanyaan, nyatakan keterbatasan tersebut dengan jujur (sesuai prinsip guardrail Modulin).`;

  const userPrompt = `KONTEKS DOKUMENTASI SAAS MODULIN:
${contextBlock}

PERTANYAAN PENGGUNA:
${query}

Silakan berikan jawaban komprehensif, faktual, dan sertakan rujukan dokumen yang relevan.`;

  const sources = scoredChunks.map((sc) => ({
    doc: sc.chunk.sourceDoc,
    section: sc.chunk.title,
    relevanceScore: sc.score,
  }));

  try {
    const result = await callAssessmentLlmWithFailover({
      systemInstruction,
      userPrompt,
      responseMode: "text",
      purposeTitle: "Modulin RAG Assistant",
      temperature: 0.2,
      maxTokens: 2048,
      timeoutMsPerAttempt: 15000,
      fallbackReserveMs: 15000,
      deadlineAt: Date.now() + REQUEST_BUDGET_MS,
      signal: options.signal,
      validateOutput: (raw) => {
        const text = raw.trim();
        return text.length > 0
          ? { ok: true, data: text }
          : { ok: false, issues: ["Respons AI kosong."] };
      },
    });

    return {
      query,
      answer: result.data,
      sources,
      tokensUsed: result.tokensUsed,
      model: result.provider === "gemini" ? result.model : `${result.provider}:${result.model}`,
      attempts: result.attempts,
    };
  } catch (error: unknown) {
    console.error("Error in querySAASAssistant:", error instanceof Error ? error.name : "unknown");
    return {
      query,
      answer: `Terjadi kendala saat memproses pertanyaan: ${error instanceof Error ? error.message : "Silakan coba lagi."}`,
      sources,
      model: GEMINI_ASSESSMENT_MODELS[0],
      attempts: error instanceof AssessmentFailoverError ? error.attempts : undefined,
    };
  }
}
