import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const limiter = await importTs("src/lib/ai/public-rate-limit.ts");
const {
  acquirePublicAiSlot,
  extractClientIp,
  getPublicAiHourlyLimit,
  getPublicAiMaxInFlight,
  resetPublicAiRateLimit,
} = limiter;

function headersOf(entries = {}) {
  const map = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]));
  return { get: (name) => map.get(name.toLowerCase()) ?? null };
}

test("extractClientIp mengambil IP pertama x-forwarded-for, lalu x-real-ip, lalu anonymous", () => {
  assert.equal(extractClientIp(headersOf({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" })), "203.0.113.5");
  assert.equal(extractClientIp(headersOf({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  assert.equal(extractClientIp(headersOf()), "anonymous");
});

test("env mengatur batas per jam & in-flight dengan fallback default aman", () => {
  assert.equal(getPublicAiHourlyLimit("modules", {}), 60);
  assert.equal(getPublicAiHourlyLimit("modules", { MODULES_RATE_LIMIT_PER_HOUR: "25" }), 25);
  assert.equal(getPublicAiHourlyLimit("lkpd", { LKPD_RATE_LIMIT_PER_HOUR: "0" }), 60);
  assert.equal(getPublicAiMaxInFlight("rag", {}), 8);
  assert.equal(getPublicAiMaxInFlight("rag", { RAG_MAX_IN_FLIGHT: "12" }), 12);
  assert.equal(getPublicAiMaxInFlight("lkpd", { LKPD_MAX_IN_FLIGHT: "999" }), 6);
});

test("batas in-flight menahan lonjakan paralel dan dilepas secara idempoten", () => {
  resetPublicAiRateLimit();
  const h = headersOf({ "x-forwarded-for": "203.0.113.9" });
  const deps = { env: { MODULES_MAX_IN_FLIGHT: "2", MODULES_RATE_LIMIT_PER_HOUR: "20" } };

  const a = acquirePublicAiSlot("modules", { headers: h }, deps);
  const b = acquirePublicAiSlot("modules", { headers: h }, deps);
  const c = acquirePublicAiSlot("modules", { headers: h }, deps);
  assert.equal(a.ok && b.ok, true);
  assert.equal(c.ok, false);
  assert.equal(c.status, 429);
  assert.equal(c.retryAfterSec, 15);

  // Endpoint lain & user login memakai bucket terpisah.
  const otherKind = acquirePublicAiSlot("lkpd", { headers: h }, deps);
  const loggedUser = acquirePublicAiSlot("modules", { userId: "guru-1", headers: h }, deps);
  assert.equal(otherKind.ok && loggedUser.ok, true);
  otherKind.release();
  loggedUser.release();

  // Release dua kali tidak boleh membebaskan slot kedua.
  a.release();
  a.release();
  const d = acquirePublicAiSlot("modules", { headers: h }, deps);
  const e = acquirePublicAiSlot("modules", { headers: h }, deps);
  assert.equal(d.ok, true);
  assert.equal(e.ok, false);
  b.release();
  d.release();
});

test("batas per jam mengembalikan 429 dengan retryAfterSec dan pulih setelah 1 jam", () => {
  resetPublicAiRateLimit();
  let clock = Date.parse("2026-12-09T10:00:00.000Z");
  const h = headersOf({ "x-forwarded-for": "198.51.100.22" });
  const deps = { env: { RAG_RATE_LIMIT_PER_HOUR: "2" }, now: () => clock };

  const r1 = acquirePublicAiSlot("rag", { headers: h }, deps);
  assert.equal(r1.ok, true);
  r1.release();

  clock += 10 * 60 * 1000;
  const r2 = acquirePublicAiSlot("rag", { headers: h }, deps);
  assert.equal(r2.ok, true);
  r2.release();

  const blocked = acquirePublicAiSlot("rag", { headers: h }, deps);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.retryAfterSec, 50 * 60);

  clock = Date.parse("2026-12-09T11:00:01.000Z");
  const r3 = acquirePublicAiSlot("rag", { headers: h }, deps);
  assert.equal(r3.ok, true);
  r3.release();
});
