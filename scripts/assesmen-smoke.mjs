#!/usr/bin/env node
/**
 * Smoke test end-to-end API Generator Asesmen terhadap server yang sedang berjalan.
 *
 *   node scripts/assesmen-smoke.mjs                       # http://localhost:3000, validasi + generasi live
 *   node scripts/assesmen-smoke.mjs https://modulin-ai.my.id
 *   node scripts/assesmen-smoke.mjs <url> --no-live       # hanya jalur validasi (tanpa memanggil LLM)
 *   node scripts/assesmen-smoke.mjs <url> --pabp          # tambah kasus PABP (guardrail)
 *
 * Endpoint mewajibkan login. Tanpa header di bawah, skrip hanya memastikan akses anonim ditolak 401.
 * Untuk uji validasi + generasi, isi salah satu:
 *   ASSESMEN_SMOKE_AUTH="Bearer <access_token Supabase>"
 *   ASSESMEN_SMOKE_COOKIE="<cookie sesi NextAuth dari browser, mis. __Secure-authjs.session-token=...>"
 * Generasi live tercatat di ai_generation_logs dan dihitung dalam rate limit akun tersebut.
 *
 * Skrip hanya mencetak ringkasan (status, jumlah butir, provider, durasi).
 * Naskah soal dan kunci jawaban tidak dicetak.
 */

const args = process.argv.slice(2);
const baseUrl = (args.find((arg) => !arg.startsWith("--")) ?? "http://localhost:3000").replace(/\/$/, "");
const runLive = !args.includes("--no-live");
const runPabp = args.includes("--pabp");

const extraHeaders = {};
if (process.env.ASSESMEN_SMOKE_AUTH) extraHeaders.authorization = process.env.ASSESMEN_SMOKE_AUTH;
if (process.env.ASSESMEN_SMOKE_COOKIE) extraHeaders.cookie = process.env.ASSESMEN_SMOKE_COOKIE;

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function post(path, body, { raw = false, timeoutMs = 90_000 } = {}) {
  const started = Date.now();
  const response = await fetch(baseUrl + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...extraHeaders },
    body: raw ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    // respons non-JSON (mis. 404 HTML atau 504 gateway)
  }
  return { status: response.status, json, ms: Date.now() - started };
}

const zero = { pg: 0, pg_kompleks: 0, menjodohkan: 0, esai: 0 };

function manualAssessment(overrides = {}) {
  const rows = [
    {
      id: "row-1",
      chapter: "Ekosistem",
      indicator: "Peserta didik dapat menjelaskan peran produsen, konsumen, dan pengurai dalam rantai makanan.",
      counts: { ...zero, pg: 2, pg_kompleks: 1 },
    },
    {
      id: "row-2",
      chapter: "Ekosistem",
      indicator: "Peserta didik dapat menganalisis dampak hilangnya satu komponen biotik terhadap jaring-jaring makanan.",
      counts: { ...zero, menjodohkan: 1, esai: 1 },
    },
  ];
  return {
    title: "Smoke Test Asesmen Harian IPA",
    examLabel: "Penilaian Harian",
    subject: "IPA",
    level: "SMP",
    className: "VII",
    phase: "D",
    semester: "Ganjil",
    curriculum: "Kurikulum Merdeka",
    sourceMode: "manual",
    maxPoints: 100,
    complexScoring: "partial_no_negative",
    sources: [],
    counts: { pg: 2, pg_kompleks: 1, menjodohkan: 1, esai: 1 },
    rows,
    manualNotes: "Ekosistem terdiri atas komponen biotik dan abiotik. Rantai makanan menggambarkan perpindahan energi dari produsen ke konsumen dan pengurai.",
    ...overrides,
  };
}

function pabpAssessment() {
  return manualAssessment({
    title: "Smoke Test PABP",
    subject: "Pendidikan Agama Islam dan Budi Pekerti",
    rows: [
      {
        id: "row-1",
        chapter: "Akhlak Terpuji",
        indicator: "Peserta didik dapat menjelaskan contoh sikap jujur dan amanah dalam kehidupan sehari-hari.",
        counts: { ...zero, pg: 2, esai: 1 },
      },
    ],
    counts: { ...zero, pg: 2, esai: 1 },
    manualNotes: "Jujur berarti berkata dan bertindak sesuai kenyataan. Amanah berarti dapat dipercaya menjaga titipan dan tanggung jawab.",
  });
}

function checkPackage(name, assessment, res) {
  const items = res.json?.items;
  if (res.status !== 200 || !res.json?.success || !Array.isArray(items)) {
    const attempts = (res.json?.attempts ?? []).map((a) => `${a.provider}:${a.reason ?? a.status ?? "?"}`).join(", ");
    record(name, false, `HTTP ${res.status}: ${res.json?.error ?? "respons bukan JSON"}${attempts ? ` [${attempts}]` : ""}`);
    return null;
  }
  const expected = Object.values(assessment.counts).reduce((sum, n) => sum + n, 0);
  const total = items.reduce((sum, item) => sum + Number(item.points ?? 0), 0);
  const issues = [];
  if (items.length !== expected) issues.push(`jumlah butir ${items.length} ≠ ${expected}`);
  if (Math.abs(total - assessment.maxPoints) > 0.01) issues.push(`total skor ${total} ≠ ${assessment.maxPoints}`);
  if (items.some((item) => JSON.stringify(item).includes("[CONTOH]"))) issues.push("masih ada [CONTOH]");
  for (const kind of Object.keys(assessment.counts)) {
    const got = items.filter((item) => item.kind === kind).length;
    if (got !== assessment.counts[kind]) issues.push(`${kind} ${got} ≠ ${assessment.counts[kind]}`);
  }
  for (const item of items.filter((i) => i.kind === "esai")) {
    const rubricTotal = (item.rubric ?? []).reduce((sum, c) => sum + Number(c.points ?? 0), 0);
    if (Math.abs(rubricTotal - item.points) > 0.01) issues.push(`rubrik butir ${item.number} ${rubricTotal} ≠ ${item.points}`);
  }
  const prompts = new Set(items.map((item) => String(item.prompt).trim().toLowerCase()));
  if (prompts.size !== items.length) issues.push("ada naskah ganda");
  const summary = `${items.length} butir · ${res.json.provider}/${res.json.model} · ${(res.ms / 1000).toFixed(1)} dtk` +
    (res.json.warnings?.length ? ` · ${res.json.warnings.length} warning` : "");
  record(name, issues.length === 0, issues.length ? `${issues.join("; ")} (${summary})` : summary);
  return items;
}

async function main() {
  console.log(`Smoke test Generator Asesmen → ${baseUrl}${runLive ? "" : " (tanpa generasi live)"}\n`);

  // 0. Akses tanpa login wajib ditolak (endpoint tidak boleh menghabiskan kuota AI anonim).
  const anonymous = await fetch(baseUrl + "/api/assesmen/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...manualAssessment(), consentAccepted: true }),
  });
  record("Generate tanpa login ditolak 401", anonymous.status === 401, `HTTP ${anonymous.status}`);
  const anonymousRegen = await fetch(baseUrl + "/api/assesmen/regenerate-item", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  record("Regenerasi tanpa login ditolak 401", anonymousRegen.status === 401, `HTTP ${anonymousRegen.status}`);

  if (!extraHeaders.authorization && !extraHeaders.cookie) {
    console.log("\nASSESMEN_SMOKE_AUTH / ASSESMEN_SMOKE_COOKIE tidak diisi: uji validasi dan generasi (butuh login) dilewati.");
    const failedEarly = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - failedEarly}/${results.length} lulus`);
    process.exitCode = failedEarly ? 1 : 0;
    return;
  }

  // 1. Jalur validasi — tidak memanggil LLM.
  const badJson = await post("/api/assesmen/generate", "{not json", { raw: true });
  record("JSON rusak ditolak 400", badJson.status === 400, `HTTP ${badJson.status}`);

  const noConsent = await post("/api/assesmen/generate", { ...manualAssessment(), consentAccepted: false });
  record("Tanpa persetujuan privasi ditolak 400", noConsent.status === 400, `HTTP ${noConsent.status}: ${noConsent.json?.error ?? "-"}`);

  const empty = await post("/api/assesmen/generate", {
    ...manualAssessment({ counts: { ...zero }, rows: [] }),
    consentAccepted: true,
  });
  record("Tanpa butir soal ditolak 400", empty.status === 400, `HTTP ${empty.status}`);

  const tooMany = await post("/api/assesmen/generate", {
    ...manualAssessment({
      counts: { ...zero, pg: 51 },
      rows: [{ id: "r", chapter: "Bab", indicator: "Indikator", counts: { ...zero, pg: 51 } }],
    }),
    consentAccepted: true,
  });
  record("Lebih dari 50 butir ditolak 400", tooMany.status === 400, `HTTP ${tooMany.status}`);

  const badRegen = await post("/api/assesmen/regenerate-item", { assessment: manualAssessment(), target: null, consentAccepted: true });
  record("Regenerasi tanpa target ditolak 400", badRegen.status === 400, `HTTP ${badRegen.status}`);

  if (runLive) {
    // 2. Generasi live — memanggil LLM sungguhan.
    const assessment = manualAssessment();
    const generated = await post("/api/assesmen/generate", { ...assessment, consentAccepted: true });
    const items = checkPackage("Generasi paket 5 butir (4 bentuk soal)", assessment, generated);

    if (items?.length) {
      const target = items.find((item) => item.kind === "pg") ?? items[0];
      const regen = await post("/api/assesmen/regenerate-item", {
        assessment,
        consentAccepted: true,
        target: {
          id: target.id,
          number: target.number,
          kind: target.kind,
          chapter: target.chapter,
          indicator: target.indicator,
          points: target.points,
          previousPrompt: target.prompt,
        },
      });
      const item = regen.json?.item;
      const ok = regen.status === 200 && item && item.id === target.id && item.kind === target.kind &&
        Math.abs(item.points - target.points) <= 0.01 && item.prompt.trim() !== target.prompt.trim();
      record(
        "Buat ulang 1 butir (id, bentuk, skor tetap; naskah berubah)",
        Boolean(ok),
        regen.status === 200 ? `${regen.json.provider}/${regen.json.model} · ${(regen.ms / 1000).toFixed(1)} dtk` : `HTTP ${regen.status}: ${regen.json?.error ?? "-"}`,
      );
    }

    if (runPabp) {
      const pabp = pabpAssessment();
      const res = await post("/api/assesmen/generate", { ...pabp, consentAccepted: true });
      const pabpItems = checkPackage("Generasi PABP (guardrail)", pabp, res);
      if (pabpItems) {
        const hasWarning = (res.json.warnings ?? []).some((w) => /PABP|ayat|hadis/i.test(w));
        record("Peringatan verifikasi PABP muncul", hasWarning, hasWarning ? "" : "tidak ada warning PABP");
      }
    }
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} lulus`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error("Smoke test berhenti:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
