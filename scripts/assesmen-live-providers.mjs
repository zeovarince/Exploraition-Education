#!/usr/bin/env node
/**
 * Uji live Generator Asesmen langsung ke LLM sungguhan (tanpa server HTTP, tanpa login).
 * Membaca kunci dari `.env.local` (bila ada) atau environment proses.
 *
 *   node scripts/assesmen-live-providers.mjs            # tiap provider sendiri + rantai failover + PABP
 *   node scripts/assesmen-live-providers.mjs --big      # tambah paket 50 soal (ukur waktu vs budget 55 dtk)
 *   node scripts/assesmen-live-providers.mjs --only=groq   (gemini | groq | nvidia | foundry | openrouter)
 *
 * Hanya mencetak ringkasan (provider, model, durasi, jumlah butir, status percobaan).
 * Naskah soal, kunci jawaban, dan nilai kunci API tidak pernah dicetak.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";

const root = process.cwd();
if (existsSync(path.join(root, ".env.local"))) process.loadEnvFile(path.join(root, ".env.local"));

const args = process.argv.slice(2);
const runBig = args.includes("--big");
const only = args.find((arg) => arg.startsWith("--only="))?.split("=")[1];

const jiti = createJiti(path.join(root, "package.json"), { alias: { "@": path.join(root, "src") } });
const schema = await jiti.import(path.join(root, "src/lib/assesmen/ai-schema.ts"));
const generator = await jiti.import(path.join(root, "src/lib/assesmen/generator.ts"));
const failover = await jiti.import(path.join(root, "src/lib/ai/llm-failover.ts"));

const KEY_BY_PROVIDER = {
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  nvidia: "NVIDIA_API_KEY",
  foundry: "AZURE_FOUNDRY_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};
const SHARED_ENV = [
  "GEMINI_ASSESMEN_MODEL", "GROQ_MODEL", "GROQ_MODELS", "NVIDIA_MODEL", "NVIDIA_MODELS",
  "AZURE_FOUNDRY_MODEL", "AZURE_FOUNDRY_MODELS",
  "OPENROUTER_MODEL", "OPENROUTER_MODELS", "OPENROUTER_DATA_COLLECTION", "AUTH_URL", "NEXTAUTH_URL",
];
const zero = { pg: 0, pg_kompleks: 0, menjodohkan: 0, esai: 0 };

function envFor(providers) {
  const env = {};
  for (const name of SHARED_ENV) if (process.env[name]) env[name] = process.env[name];
  for (const provider of providers) {
    env[KEY_BY_PROVIDER[provider]] = process.env[KEY_BY_PROVIDER[provider]];
    if (provider === "foundry" && process.env.AZURE_FOUNDRY_ENDPOINT) {
      env.AZURE_FOUNDRY_ENDPOINT = process.env.AZURE_FOUNDRY_ENDPOINT;
    }
  }
  return env;
}

function request({ subject = "IPA", chapter = "Ekosistem", counts, notes }) {
  const rowCounts = { ...zero, ...counts };
  return {
    title: `Uji live ${subject}`,
    examLabel: "Penilaian Harian",
    subject,
    level: "SMP",
    className: "VII",
    phase: "D",
    semester: "Ganjil",
    curriculum: "Kurikulum Merdeka",
    sourceMode: "manual",
    maxPoints: 100,
    complexScoring: "partial_no_negative",
    sources: [],
    counts: rowCounts,
    rows: [{ id: "row-1", chapter, indicator: `Peserta didik dapat menjelaskan konsep utama ${chapter} dan menerapkannya pada contoh sehari-hari.`, counts: rowCounts }],
    manualNotes: notes,
    consentAccepted: true,
  };
}

const IPA_NOTES = "Ekosistem terdiri atas komponen biotik dan abiotik. Produsen membuat makanan sendiri, konsumen memakan makhluk lain, pengurai menguraikan sisa makhluk hidup.";
const PABP_NOTES = "Jujur berarti berkata dan bertindak sesuai kenyataan. Amanah berarti dapat dipercaya menjaga titipan dan tanggung jawab.";

const results = [];
function attemptsSummary(attempts = []) {
  return attempts.map((a) => `${a.provider}/${a.model}:${a.status}${a.reason ? `(${a.reason})` : ""}`).join(" → ");
}

async function runCase(name, providers, body, { regenerate = false } = {}) {
  const validation = schema.validateAssessmentRequest(body);
  if (!validation.ok) {
    results.push({ name, ok: false });
    console.log(`FAIL  ${name} — request tidak valid: ${validation.errors[0]}`);
    return;
  }
  const deps = { env: envFor(providers) };
  const started = Date.now();
  try {
    const result = await generator.generateAssessmentPackage(validation.value, { deps });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`PASS  ${name} — ${result.items.length} butir · ${result.provider}/${result.model} · ${seconds} dtk` +
      (result.warnings?.length ? ` · warning: ${result.warnings.length}` : ""));
    console.log(`      percobaan: ${attemptsSummary(result.attempts)}`);
    results.push({ name, ok: true });

    if (regenerate) {
      const target = result.items[0];
      const regenStarted = Date.now();
      const regenValidation = schema.validateRegenerateItemRequest({
        assessment: validation.value,
        consentAccepted: true,
        target: {
          id: target.id, number: target.number, kind: target.kind, chapter: target.chapter,
          indicator: target.indicator, points: target.points, previousPrompt: target.prompt,
        },
      });
      if (!regenValidation.ok) throw new Error(`request regenerasi tidak valid: ${regenValidation.errors[0]}`);
      const regen = await generator.regenerateAssessmentItem(regenValidation.value, { deps });
      const same = regen.item.id === target.id && regen.item.kind === target.kind && Math.abs(regen.item.points - target.points) <= 0.01;
      const changed = regen.item.prompt.trim() !== target.prompt.trim();
      const ok = same && changed;
      results.push({ name: `${name} · buat ulang butir`, ok });
      console.log(`${ok ? "PASS" : "FAIL"}  ${name} · buat ulang butir — ${regen.provider}/${regen.model} · ${((Date.now() - regenStarted) / 1000).toFixed(1)} dtk` +
        (ok ? "" : ` (id/bentuk/skor sama: ${same}, naskah berubah: ${changed})`));
    }
  } catch (error) {
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    results.push({ name, ok: false });
    console.log(`FAIL  ${name} — ${error?.name ?? "Error"}: ${error?.message ?? error} · ${seconds} dtk`);
    if (error?.attempts) console.log(`      percobaan: ${attemptsSummary(error.attempts)}`);
  }
}

const configured = failover.getConfiguredProviders(process.env).filter((p) => p.configured).map((p) => p.provider);
console.log(`Provider terkonfigurasi: ${configured.length ? configured.join(", ") : "(tidak ada)"}\n`);
if (!configured.length) {
  console.log("Isi GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, dan/atau OPENROUTER_API_KEY di .env.local lalu jalankan ulang.");
  process.exit(1);
}

const fourKinds = { pg: 2, pg_kompleks: 1, menjodohkan: 1, esai: 1 };
for (const provider of ["gemini", "groq", "nvidia", "foundry", "openrouter"]) {
  if (only && only !== provider) continue;
  if (!configured.includes(provider)) {
    console.log(`SKIP  ${provider} — kunci tidak ada`);
    continue;
  }
  await runCase(`${provider} sendiri: 5 butir 4 bentuk`, [provider], request({ counts: fourKinds, notes: IPA_NOTES }), { regenerate: true });
}

if (!only) {
  await runCase("rantai failover: 12 butir (2 batch)", configured, request({ counts: { pg: 6, pg_kompleks: 2, menjodohkan: 2, esai: 2 }, notes: IPA_NOTES }));
  await runCase("PABP: guardrail", configured, request({ subject: "Pendidikan Agama Islam dan Budi Pekerti", chapter: "Akhlak Terpuji", counts: { pg: 3, esai: 1 }, notes: PABP_NOTES }));
  if (runBig) {
    await runCase("paket besar: 50 butir", configured, request({ counts: { pg: 30, pg_kompleks: 8, menjodohkan: 6, esai: 6 }, notes: IPA_NOTES }));
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} lulus`);
process.exitCode = failed ? 1 : 0;
