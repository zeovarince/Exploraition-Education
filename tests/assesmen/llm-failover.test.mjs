import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const failover = await importTs("src/lib/ai/llm-failover.ts");
const {
  callAssessmentLlmWithFailover,
  AssessmentFailoverError,
  getConfiguredProviders,
  resetFailoverCooldowns,
  resolveFoundryChatUrl,
} = failover;

const ALL_KEYS = {
  GEMINI_API_KEY: "test-gemini",
  NVIDIA_API_KEY: "test-nvidia",
  OPENROUTER_API_KEY: "test-openrouter",
};

function baseOptions(overrides = {}) {
  return {
    systemInstruction: "SYSTEM",
    userPrompt: "PROMPT JSON",
    repairPromptBuilder: (raw, issues) => "REPAIR::" + issues.join("|"),
    validateOutput: (raw) => {
      try {
        const parsed = JSON.parse(raw);
        return parsed && parsed.ok === true ? { ok: true, data: parsed } : { ok: false, issues: ["field ok wajib true"] };
      } catch {
        return { ok: false, issues: ["JSON tidak valid"] };
      }
    },
    timeoutMsPerAttempt: 2000,
    ...overrides,
  };
}

function httpError(status) {
  const error = new Error("upstream error " + status);
  error.status = status;
  return error;
}

function jsonResponse(status, body) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function chatCompletion(content) {
  return jsonResponse(200, { choices: [{ message: { content } }], usage: { total_tokens: 42 } });
}

function recordingFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), body, headers: init.headers });
    return handler({ url: String(url), body, count: calls.length });
  };
  return { calls, fetchImpl };
}

test("1. sukses langsung pada Gemini percobaan pertama", async () => {
  const geminiCalls = [];
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: ALL_KEYS,
    callGemini: async (args) => {
      geminiCalls.push(args);
      return { text: '{"ok":true}', tokensUsed: 10 };
    },
    fetchImpl: async () => assert.fail("fetch tidak boleh dipanggil"),
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.5-flash");
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0].status, "ok");
  assert.equal(geminiCalls[0].systemInstruction, "SYSTEM");
  assert.equal(geminiCalls[0].responseMimeType, "application/json");
});

test("model Gemini memakai GEMINI_ASSESMEN_MODEL lalu chain eksisting tanpa duplikat", () => {
  const providers = getConfiguredProviders({ ...ALL_KEYS, GEMINI_ASSESMEN_MODEL: "gemini-3.8-flash" });
  assert.deepEqual(providers[0].models, ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-flash-latest"]);
  assert.deepEqual(providers.map((p) => p.provider), ["gemini", "groq", "nvidia", "openrouter"]);
  assert.deepEqual(providers[1].models, ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]);
  assert.deepEqual(providers[2].models, ["minimaxai/minimax-m3.1-flash"]);
  assert.deepEqual(providers[3].models, ["meta/muse-ember-1.1:free", "recursive/flint-v1.1:free", "openrouter/free"]);
  const placeholders = getConfiguredProviders({ GROQ_API_KEY: "your_groq_api_key_here", NVIDIA_API_KEY: "your_nvidia_api_key_here" });
  assert.equal(placeholders[1].configured, false);
  assert.equal(placeholders[2].configured, false);
});

test("2. JSON Gemini melanggar skema -> repair pass Gemini -> sukses", async () => {
  const prompts = [];
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: ALL_KEYS,
    callGemini: async (args) => {
      prompts.push(args.userPrompt);
      return { text: prompts.length === 1 ? '{"ok":false}' : '{"ok":true}' };
    },
    fetchImpl: async () => assert.fail("fetch tidak boleh dipanggil"),
  });
  assert.equal(result.provider, "gemini");
  assert.equal(prompts.length, 2);
  assert.equal(prompts[1], "REPAIR::field ok wajib true");
});

test("3. Gemini 429 di semua model -> failover ke NVIDIA -> sukses", async () => {
  const geminiModels = [];
  const { calls, fetchImpl } = recordingFetch(() => chatCompletion('{"ok":true}'));
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: ALL_KEYS,
    callGemini: async (args) => {
      geminiModels.push(args.model);
      throw httpError(429);
    },
    fetchImpl,
  });
  assert.deepEqual(geminiModels, ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest"]);
  assert.equal(result.provider, "nvidia");
  assert.equal(result.model, "minimaxai/minimax-m3.1-flash");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.deepEqual(calls[0].body.response_format, { type: "json_object" });
  assert.equal(calls[0].headers.Authorization, "Bearer test-nvidia");
  assert.deepEqual(result.attempts.map((a) => [a.provider, a.status]), [
    ["gemini", "error"], ["gemini", "error"], ["gemini", "error"], ["groq", "skipped"], ["nvidia", "ok"],
  ]);
  assert.match(result.attempts[0].reason, /429/);
});

test("4. Gemini tanpa key (skipped) + NVIDIA 503 -> OpenRouter sukses", async () => {
  const { calls, fetchImpl } = recordingFetch(({ url }) =>
    url.includes("nvidia") ? jsonResponse(503, { error: { message: "unavailable" } }) : chatCompletion('{"ok":true}')
  );
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: { NVIDIA_API_KEY: "g", OPENROUTER_API_KEY: "o" },
    callGemini: async () => assert.fail("Gemini tanpa key tidak boleh dipanggil"),
    fetchImpl,
  });
  assert.equal(result.provider, "openrouter");
  assert.equal(calls.length, 2);
  assert.deepEqual(result.attempts.map((a) => [a.provider, a.status]), [
    ["gemini", "skipped"], ["groq", "skipped"], ["nvidia", "error"], ["openrouter", "ok"],
  ]);
});

test("4b. NVIDIA timeout -> OpenRouter sukses", async () => {
  const fetchImpl = async (url, init) => {
    if (String(url).includes("nvidia")) {
      return new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
      });
    }
    return chatCompletion('{"ok":true}');
  };
  const result = await callAssessmentLlmWithFailover(baseOptions({ timeoutMsPerAttempt: 50 }), {
    env: { NVIDIA_API_KEY: "g", OPENROUTER_API_KEY: "o" },
    fetchImpl,
  });
  assert.equal(result.provider, "openrouter");
  const nvidia = result.attempts.find((a) => a.provider === "nvidia");
  assert.equal(nvidia.status, "error");
  assert.match(nvidia.reason, /timeout/i);
});

test("5. OpenRouter 400 response_format -> retry tanpa response_format -> sukses", async () => {
  const { calls, fetchImpl } = recordingFetch(({ body }) =>
    body.response_format
      ? jsonResponse(400, { error: { message: "response_format is not supported by this model" } })
      : chatCompletion('```json\n{"ok":true}\n```')
  );
  const result = await callAssessmentLlmWithFailover(
    baseOptions({ validateOutput: (raw) => (/"ok":true/.test(raw) ? { ok: true, data: { ok: true } } : { ok: false, issues: ["x"] }) }),
    { env: { OPENROUTER_API_KEY: "o" }, fetchImpl }
  );
  assert.equal(result.provider, "openrouter");
  assert.equal(calls.length, 2);
  assert.ok(calls[0].body.response_format);
  assert.equal(calls[1].body.response_format, undefined);
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(calls[0].headers["X-Title"], "Modulin Generator Asesmen");
});

test("6. OpenRouter selalu deny data_collection dan tidak melonggarkan saat 404", async () => {
  const { calls, fetchImpl } = recordingFetch(() =>
    jsonResponse(404, { error: { message: "No endpoints found matching your data policy" } })
  );
  await assert.rejects(
    () => callAssessmentLlmWithFailover(baseOptions(), { env: { OPENROUTER_API_KEY: "o" }, fetchImpl }),
    (error) => {
      assert.ok(error instanceof AssessmentFailoverError);
      assert.equal(error.statusCode, 503);
      const attempt = error.attempts.find((a) => a.provider === "openrouter");
      assert.equal(attempt.status, "error");
      assert.match(attempt.reason, /404/);
      assert.match(attempt.reason, /kebijakan data/i);
      return true;
    }
  );
  // Satu percobaan per model rantai; tidak ada yang dikirim ulang dengan allow.
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map((c) => c.body.model), ["meta/muse-ember-1.1:free", "recursive/flint-v1.1:free", "openrouter/free"]);
  assert.ok(calls.every((c) => c.body.provider.data_collection === "deny"));

  const allowed = recordingFetch(() => chatCompletion('{"ok":true}'));
  await callAssessmentLlmWithFailover(baseOptions(), {
    env: { OPENROUTER_API_KEY: "o", OPENROUTER_DATA_COLLECTION: "allow" },
    fetchImpl: allowed.fetchImpl,
  });
  assert.deepEqual(allowed.calls[0].body.provider, { data_collection: "allow" });
});

test("7. semua provider tanpa API key -> AssessmentFailoverError 500", async () => {
  await assert.rejects(
    () => callAssessmentLlmWithFailover(baseOptions(), { env: {} }),
    (error) => {
      assert.ok(error instanceof AssessmentFailoverError);
      assert.equal(error.statusCode, 500);
      assert.equal(error.attempts.length, 4);
      assert.ok(error.attempts.every((a) => a.status === "skipped"));
      return true;
    }
  );
});

test("semua provider merespons JSON rusak -> 502 dengan schema_failed", async () => {
  const { fetchImpl } = recordingFetch(() => chatCompletion("bukan json"));
  await assert.rejects(
    () => callAssessmentLlmWithFailover(baseOptions(), {
      env: ALL_KEYS,
      callGemini: async () => ({ text: "bukan json" }),
      fetchImpl,
    }),
    (error) => {
      assert.equal(error.statusCode, 502);
      assert.ok(error.attempts.some((a) => a.status === "schema_failed"));
      assert.ok(error.attempts.every((a) => !/bukan json|test-|PROMPT/.test(a.reason || "")));
      return true;
    }
  );
});

test("8. signal dibatalkan saat Gemini berjalan -> berhenti tanpa NVIDIA/OpenRouter", async () => {
  const controller = new AbortController();
  let fetchCalled = false;
  await assert.rejects(
    () => callAssessmentLlmWithFailover(baseOptions({ signal: controller.signal }), {
      env: ALL_KEYS,
      callGemini: async () => {
        controller.abort();
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
      },
      fetchImpl: async () => {
        fetchCalled = true;
        return chatCompletion('{"ok":true}');
      },
    }),
    (error) => error.name === "AbortError"
  );
  assert.equal(fetchCalled, false);
});

test("NVIDIA 400 apa pun saat JSON mode -> retry 1x tanpa response_format, tanpa header OpenRouter", async () => {
  const { calls, fetchImpl } = recordingFetch(({ body }) =>
    body.response_format
      ? jsonResponse(400, { detail: "Invalid request: unsupported parameter" })
      : chatCompletion('{"ok":true}')
  );
  const result = await callAssessmentLlmWithFailover(baseOptions(), { env: { NVIDIA_API_KEY: "n" }, fetchImpl });
  assert.equal(result.provider, "nvidia");
  assert.equal(result.model, "minimaxai/minimax-m3.1-flash");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, "Bearer n");
  assert.equal(calls[0].headers["X-Title"], undefined);
  assert.equal(calls[0].body.provider, undefined);
  assert.equal(calls[1].body.response_format, undefined);
});

test("NVIDIA_MODEL dapat menimpa model default", () => {
  const nvidia = getConfiguredProviders({ NVIDIA_API_KEY: "n", NVIDIA_MODEL: "deepseek-ai/deepseek-v3.1" }).find((p) => p.provider === "nvidia");
  assert.deepEqual(nvidia.models, ["deepseek-ai/deepseek-v3.1"]);
});

test("Groq: Gemini 503 -> Groq sukses dengan URL, model, dan header yang benar", async () => {
  const { calls, fetchImpl } = recordingFetch(() => chatCompletion('{"ok":true}'));
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: { ...ALL_KEYS, GROQ_API_KEY: "test-groq" },
    callGemini: async () => {
      throw httpError(503);
    },
    fetchImpl,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.model, "openai/gpt-oss-120b");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, "Bearer test-groq");
  assert.deepEqual(calls[0].body.response_format, { type: "json_object" });
});

test("urutan 4 provider: Gemini 429 -> Groq 429 -> NVIDIA 503 -> OpenRouter sukses", async () => {
  const { calls, fetchImpl } = recordingFetch(({ url }) => {
    if (url.includes("groq")) return jsonResponse(429, { error: { message: "rate limit" } });
    if (url.includes("nvidia")) return jsonResponse(503, { error: { message: "busy" } });
    return chatCompletion('{"ok":true}');
  });
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env: { ...ALL_KEYS, GROQ_API_KEY: "test-groq" },
    callGemini: async () => {
      throw httpError(429);
    },
    fetchImpl,
  });
  assert.equal(result.provider, "openrouter");
  assert.deepEqual(calls.map((c) => new URL(c.url).hostname), [
    "api.groq.com", "api.groq.com", "api.groq.com",
    "integrate.api.nvidia.com",
    "openrouter.ai",
  ]);
  assert.deepEqual(result.attempts.map((a) => [a.provider, a.status]), [
    ["gemini", "error"], ["gemini", "error"], ["gemini", "error"],
    ["groq", "error"], ["groq", "error"], ["groq", "error"],
    ["nvidia", "error"],
    ["openrouter", "ok"],
  ]);
});

test("provider terakhir yang terkonfigurasi memakai sisa waktu penuh, bukan batas per percobaan", async () => {
  const slow = (ms) => (url, init) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(chatCompletion('{"ok":true}')), ms);
      init.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      });
    });
  // NVIDIA bukan provider terakhir -> tetap dibatasi 60 ms dan timeout; OpenRouter terakhir -> boleh 200 ms.
  const result = await callAssessmentLlmWithFailover(
    baseOptions({ timeoutMsPerAttempt: 60, deadlineAt: Date.now() + 10000 }),
    { env: { NVIDIA_API_KEY: "n", OPENROUTER_API_KEY: "o" }, fetchImpl: slow(200) }
  );
  assert.equal(result.provider, "openrouter");
  const nvidia = result.attempts.find((a) => a.provider === "nvidia");
  assert.equal(nvidia.status, "error");
  assert.match(nvidia.reason, /timeout/);
});

test("repair pass berbagi anggaran waktu percobaan yang sama (tidak mendapat timeout baru)", async () => {
  const fetchImpl = (url, init) => {
    const body = JSON.parse(init.body);
    if (String(url).includes("openrouter")) return Promise.resolve(chatCompletion('{"ok":true}'));
    const isRepair = body.messages.some((m) => String(m.content).startsWith("REPAIR::"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(chatCompletion(isRepair ? '{"ok":true}' : "bukan json")), 200);
      init.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      });
    });
  };
  // Anggaran NVIDIA 300 ms: panggilan pertama 200 ms, repair 200 ms -> total 400 ms harus terpotong.
  const result = await callAssessmentLlmWithFailover(
    baseOptions({ timeoutMsPerAttempt: 300, deadlineAt: Date.now() + 10000 }),
    { env: { NVIDIA_API_KEY: "n", NVIDIA_MODEL: "nvidia/nemotron-3.5-super-vl-120b-a12b", OPENROUTER_API_KEY: "o" }, fetchImpl }
  );
  assert.equal(result.provider, "openrouter");
  const nvidia = result.attempts.find((a) => a.provider === "nvidia");
  assert.equal(nvidia.status, "error");
  assert.match(nvidia.reason, /timeout/);
  assert.ok(nvidia.latencyMs < 380, `latensi NVIDIA ${nvidia.latencyMs} ms melewati anggaran percobaan`);
});

test("OpenRouter 3 model aktif: Muse rate limit, Flint JSON rusak 2x, openrouter/free sukses", async () => {
  const { calls, fetchImpl } = recordingFetch(({ body }) => {
    if (body.model === "meta/muse-ember-1.1:free") return jsonResponse(429, { error: { message: "rate limited" } });
    if (body.model === "recursive/flint-v1.1:free") return chatCompletion("bukan json");
    return chatCompletion('{"ok":true}');
  });
  const result = await callAssessmentLlmWithFailover(baseOptions(), { env: { OPENROUTER_API_KEY: "o" }, fetchImpl });
  assert.equal(result.provider, "openrouter");
  assert.equal(result.model, "openrouter/free");
  assert.deepEqual(calls.map((c) => c.body.model), [
    "meta/muse-ember-1.1:free",
    "recursive/flint-v1.1:free",
    "recursive/flint-v1.1:free",
    "openrouter/free",
  ]);
  assert.deepEqual(result.attempts.filter((a) => a.provider === "openrouter").map((a) => a.status), ["error", "schema_failed", "ok"]);
});

test("OpenRouter 401 menghentikan seluruh rantai model (key ditolak)", async () => {
  const { calls, fetchImpl } = recordingFetch(() => jsonResponse(401, { error: { message: "No auth credentials found" } }));
  await assert.rejects(() => callAssessmentLlmWithFailover(baseOptions(), { env: { OPENROUTER_API_KEY: "o" }, fetchImpl }));
  assert.equal(calls.length, 1);
});

test("OPENROUTER_MODELS menimpa rantai; OPENROUTER_MODEL didahulukan tanpa duplikat", () => {
  const custom = getConfiguredProviders({ OPENROUTER_API_KEY: "o", OPENROUTER_MODELS: " a/x:free , b/y:free ,a/x:free" });
  assert.deepEqual(custom[3].models, ["a/x:free", "b/y:free"]);
  const single = getConfiguredProviders({ OPENROUTER_API_KEY: "o", OPENROUTER_MODEL: "google/gemma-4-31b-it:free" });
  assert.deepEqual(single[3].models, ["google/gemma-4-31b-it:free", "meta/muse-ember-1.1:free", "recursive/flint-v1.1:free", "openrouter/free"]);
});

test("GROQ_MODELS dan NVIDIA_MODELS mendukung rantai banyak model", () => {
  const providers = getConfiguredProviders({
    GROQ_API_KEY: "g",
    GROQ_MODELS: "openai/gpt-oss-120b, qwen/qwen3.8-27b, openai/gpt-oss-120b",
    NVIDIA_API_KEY: "n",
    NVIDIA_MODELS: "meta/llama-3.3-70b-instruct, deepseek-ai/deepseek-v3.1",
  });
  assert.deepEqual(providers[1].models, ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]);
  assert.deepEqual(providers[2].models, ["meta/llama-3.3-70b-instruct", "deepseek-ai/deepseek-v3.1"]);
});

test("Microsoft Foundry opsional: tidak muncul tanpa env, aktif sebelum OpenRouter saat dikonfigurasi", async () => {
  assert.equal(resolveFoundryChatUrl("https://demo.services.ai.azure.com"), "https://demo.services.ai.azure.com/models/chat/completions");
  assert.equal(resolveFoundryChatUrl("https://demo.services.ai.azure.com/openai/v1"), "https://demo.services.ai.azure.com/openai/v1/chat/completions");
  assert.equal(
    resolveFoundryChatUrl("https://demo.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21"),
    "https://demo.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21"
  );

  const env = {
    GEMINI_API_KEY: "test-gemini",
    AZURE_FOUNDRY_ENDPOINT: "https://modulin.services.ai.azure.com",
    AZURE_FOUNDRY_API_KEY: "test-foundry-key",
    AZURE_FOUNDRY_MODEL: "gpt-4o-mini",
    OPENROUTER_API_KEY: "test-openrouter",
  };
  assert.deepEqual(getConfiguredProviders(env).map((p) => p.provider), ["gemini", "groq", "nvidia", "foundry", "openrouter"]);

  const { calls, fetchImpl } = recordingFetch(() => chatCompletion('{"ok":true}'));
  const result = await callAssessmentLlmWithFailover(baseOptions(), {
    env,
    callGemini: async () => {
      throw httpError(429);
    },
    fetchImpl,
  });
  assert.equal(result.provider, "foundry");
  assert.equal(result.model, "gpt-4o-mini");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://modulin.services.ai.azure.com/models/chat/completions");
  assert.equal(calls[0].headers["api-key"], "test-foundry-key");
  assert.equal(calls[0].headers.Authorization, undefined);
});

test("cooldown fail-open: 429 melewati model yang jeda saat ada kandidat sehat, namun tetap dicoba bila semua jeda", async () => {
  resetFailoverCooldowns();
  let clock = 1_000_000;
  const env = {
    GROQ_API_KEY: "cool-groq",
    GROQ_MODELS: "openai/gpt-oss-120b",
    NVIDIA_API_KEY: "cool-nvidia",
    NVIDIA_MODEL: "nvidia/nemotron-3.5-super-vl-120b-a12b",
  };

  // Request 1: Groq 429 dengan Retry-After 20 detik -> NVIDIA sukses.
  const req1 = recordingFetch(({ url }) =>
    url.includes("groq")
      ? new Response(JSON.stringify({ error: { message: "rate limit" } }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "20" },
        })
      : chatCompletion('{"ok":true}')
  );
  const first = await callAssessmentLlmWithFailover(baseOptions(), {
    env,
    fetchImpl: req1.fetchImpl,
    useCooldown: true,
    now: () => clock,
  });
  assert.equal(first.provider, "nvidia");
  assert.equal(req1.calls.length, 2);

  // Request 2 (5 detik kemudian): Groq dilewati instan karena jeda 429, langsung ke NVIDIA.
  clock += 5_000;
  const req2 = recordingFetch(() => chatCompletion('{"ok":true}'));
  const second = await callAssessmentLlmWithFailover(baseOptions(), {
    env,
    fetchImpl: req2.fetchImpl,
    useCooldown: true,
    now: () => clock,
  });
  assert.equal(second.provider, "nvidia");
  assert.equal(req2.calls.length, 1);
  assert.ok(req2.calls[0].url.includes("nvidia"));
  assert.match(second.attempts.find((a) => a.provider === "groq").reason, /jeda sementara/);

  // Request 3 (NVIDIA juga 429 -> semua kandidat masuk jeda): request berikutnya harus fail-open tetap mencoba!
  const req3 = recordingFetch(() => jsonResponse(429, { error: { message: "limit" } }));
  await assert.rejects(() =>
    callAssessmentLlmWithFailover(baseOptions(), { env, fetchImpl: req3.fetchImpl, useCooldown: true, now: () => clock })
  );

  clock += 1_000;
  const req4 = recordingFetch(() => chatCompletion('{"ok":true}'));
  const recovered = await callAssessmentLlmWithFailover(baseOptions(), {
    env,
    fetchImpl: req4.fetchImpl,
    useCooldown: true,
    now: () => clock,
  });
  assert.equal(recovered.provider, "groq");
  assert.equal(req4.calls.length, 1);
  resetFailoverCooldowns();
});

test("responseMode text tidak mengirim responseMimeType/response_format", async () => {
  const geminiArgs = [];
  const { calls, fetchImpl } = recordingFetch(() => chatCompletion("Jawaban teks markdown."));
  const result = await callAssessmentLlmWithFailover(
    {
      systemInstruction: "SYS",
      userPrompt: "Halo",
      responseMode: "text",
      purposeTitle: "Modulin RAG Assistant",
      validateOutput: (raw) => (raw ? { ok: true, data: raw } : { ok: false, issues: ["kosong"] }),
    },
    {
      env: { GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o" },
      callGemini: async (args) => {
        geminiArgs.push(args);
        throw httpError(429);
      },
      fetchImpl,
    }
  );
  assert.equal(geminiArgs[0].responseMimeType, undefined);
  assert.equal(result.provider, "openrouter");
  assert.equal(result.data, "Jawaban teks markdown.");
  assert.equal(calls[0].body.response_format, undefined);
  assert.equal(calls[0].headers["X-Title"], "Modulin RAG Assistant");
});

test("Gemini 3 model hang dalam anggaran 52 dtk -> masih sempat failover ke Groq sebelum deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const startedAt = Date.now();
  const deadlineAt = startedAt + 52_000;
  const geminiCalls = [];
  let groqStartedAt = null;

  const hang = ({ model, signal }) => {
    geminiCalls.push({ model, at: Date.now() });
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
    });
  };
  const fetchImpl = async (url) => {
    assert.match(String(url), /api\.groq\.com/);
    groqStartedAt = Date.now();
    return chatCompletion('{"ok":true}');
  };

  let settled = false;
  const promise = callAssessmentLlmWithFailover(
    baseOptions({ timeoutMsPerAttempt: 25_000, deadlineAt }),
    { env: { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }, callGemini: hang, fetchImpl }
  ).finally(() => {
    settled = true;
  });

  // Majukan jam tiruan per 1 detik sampai selesai (maks. 60 detik).
  for (let second = 0; second < 60 && !settled; second += 1) {
    t.mock.timers.tick(1_000);
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(settled, true, "failover tidak selesai dalam 60 detik");
  const result = await promise;

  assert.equal(result.provider, "groq");
  assert.ok(groqStartedAt !== null, "Groq harus sempat dicoba");
  assert.ok(groqStartedAt - startedAt <= 52_000 - 18_000, `Groq baru dicoba di detik ${(groqStartedAt - startedAt) / 1000}`);
  assert.ok(Date.now() < deadlineAt, "selesai sebelum deadline");
  // Gemini timeout sekali lalu langsung pindah provider (tidak membakar 2x25 dtk).
  assert.equal(geminiCalls.length, 1);
  const gemini = result.attempts.filter((attempt) => attempt.provider === "gemini");
  assert.equal(gemini[0].status, "error");
  assert.match(gemini[0].reason, /timeout/);
});

test("Gemini gagal cepat lalu model berikutnya hang -> timeout dipotong agar cadangan 18 dtk tetap tersisa", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 2_000_000 });
  const startedAt = Date.now();
  const deadlineAt = startedAt + 52_000;
  let groqStartedAt = null;

  const callGemini = ({ model, signal }) => {
    if (model === "gemini-3.5-flash") {
      // Model pertama gagal cepat (HTTP 500), model berikutnya hang.
      return Promise.reject(httpError(500));
    }
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
    });
  };
  const fetchImpl = async () => {
    groqStartedAt = Date.now();
    return chatCompletion('{"ok":true}');
  };

  let settled = false;
  const promise = callAssessmentLlmWithFailover(
    baseOptions({ timeoutMsPerAttempt: 40_000, deadlineAt }),
    { env: { GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }, callGemini, fetchImpl }
  ).finally(() => {
    settled = true;
  });
  for (let second = 0; second < 60 && !settled; second += 1) {
    t.mock.timers.tick(1_000);
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  }
  const result = await promise;
  assert.equal(result.provider, "groq");
  // Model kedua dibatasi 52 - 18 = 34 dtk walau timeoutMsPerAttempt 40 dtk.
  assert.ok(groqStartedAt - startedAt <= 35_000, `Groq baru dicoba di detik ${(groqStartedAt - startedAt) / 1000}`);
  assert.ok(deadlineAt - groqStartedAt >= 17_000, "cadangan waktu untuk Groq minimal ±18 dtk");
});

test("hanya Gemini: model pertama timeout -> model kedua mendapat seluruh sisa waktu (bukan dipotong 25 dtk)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 3_000_000 });
  const startedAt = Date.now();
  const deadlineAt = startedAt + 52_000;
  const calls = [];
  const callGemini = ({ model, signal }) => {
    calls.push(model);
    return new Promise((resolve, reject) => {
      // Model pertama hang; model kedua butuh 26 dtk (lebih dari 25 dtk per percobaan).
      const timer = model === "gemini-3.8-flash" ? setTimeout(() => resolve({ text: '{"ok":true}' }), 26_000) : null;
      signal.addEventListener("abort", () => {
        if (timer) clearTimeout(timer);
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      }, { once: true });
    });
  };
  let settled = false;
  const promise = callAssessmentLlmWithFailover(
    baseOptions({ timeoutMsPerAttempt: 25_000, deadlineAt }),
    { env: { GEMINI_API_KEY: "g" }, callGemini }
  ).finally(() => {
    settled = true;
  });
  for (let second = 0; second < 60 && !settled; second += 1) {
    t.mock.timers.tick(1_000);
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  }
  const result = await promise;
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.8-flash");
  assert.deepEqual(calls, ["gemini-3.5-flash", "gemini-3.8-flash"]);
  assert.ok(Date.now() <= deadlineAt, "tetap selesai sebelum deadline");
});
