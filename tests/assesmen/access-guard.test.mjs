import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const guard = await importTs("src/lib/assesmen/access-guard.ts");

const NOW = Date.parse("2026-12-06T10:00:00.000Z");
const user = async () => "user-1";
const usage = (count, oldestAt = null) => async () => ({ count, oldestAt });

test("tanpa sesi login ditolak 401 sebelum memanggil rate limit", async () => {
  guard.resetAssessmentInFlight();
  let counted = false;
  const result = await guard.authorizeAssessmentRequest(null, "full", {
    resolveUserId: async () => null,
    countRecentUsage: async () => {
      counted = true;
      return { count: 0, oldestAt: null };
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.match(result.error, /Masuk/);
  assert.equal(counted, false);
});

test("layanan akun error → 503, bukan 401", async () => {
  guard.resetAssessmentInFlight();
  const result = await guard.authorizeAssessmentRequest("Bearer x", "full", {
    resolveUserId: async () => {
      throw new Error("supabase down");
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
});

test("pengguna login di bawah batas diizinkan dan menghitung log section yang benar", async () => {
  guard.resetAssessmentInFlight();
  const seen = [];
  const result = await guard.authorizeAssessmentRequest("Bearer x", "item", {
    now: () => NOW,
    resolveUserId: user,
    countRecentUsage: async (userId, sectionTarget, sinceIso) => {
      seen.push({ userId, sectionTarget, sinceIso });
      return { count: 59, oldestAt: null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.userId, "user-1");
  assert.deepEqual(seen, [{ userId: "user-1", sectionTarget: "assesmen_item", sinceIso: "2026-12-06T09:00:00.000Z" }]);
  result.release();
});

test("batas per jam tercapai → 429 dengan retryAfter dari log tertua", async () => {
  guard.resetAssessmentInFlight();
  const result = await guard.authorizeAssessmentRequest("Bearer x", "full", {
    now: () => NOW,
    resolveUserId: user,
    countRecentUsage: usage(20, "2026-12-06T09:30:00.000Z"),
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 429);
  assert.equal(result.retryAfterSec, 30 * 60);
  assert.match(result.error, /20 generasi paket per jam/);
});

test("batas dapat diatur lewat env; nilai tidak valid kembali ke default", () => {
  assert.equal(guard.getAssessmentRateLimit("full", { ASSESMEN_RATE_LIMIT_PER_HOUR: "5" }), 5);
  assert.equal(guard.getAssessmentRateLimit("full", { ASSESMEN_RATE_LIMIT_PER_HOUR: "abc" }), 20);
  assert.equal(guard.getAssessmentRateLimit("item", { ASSESMEN_ITEM_RATE_LIMIT_PER_HOUR: "0" }), 60);
});

test("log tidak terbaca → tetap diizinkan (fail-open) karena sudah login", async () => {
  guard.resetAssessmentInFlight();
  const result = await guard.authorizeAssessmentRequest("Bearer x", "full", {
    resolveUserId: user,
    countRecentUsage: async () => {
      throw new Error("db error");
    },
  });
  assert.equal(result.ok, true);
  result.release();
});

test("log tidak terbaca → batas tetap ditegakkan dengan hitungan lokal per instance", async () => {
  guard.resetAssessmentInFlight();
  let clock = NOW;
  const deps = {
    env: { ASSESMEN_RATE_LIMIT_PER_HOUR: "3" },
    now: () => clock,
    resolveUserId: user,
    countRecentUsage: async () => {
      throw new Error("service key belum disetel");
    },
  };
  for (let i = 0; i < 3; i += 1) {
    const ok = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
    assert.equal(ok.ok, true, `permintaan ke-${i + 1} diizinkan`);
    ok.release();
    clock += 60_000;
  }
  const blocked = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.retryAfterSec, 57 * 60, "dihitung dari permintaan lokal tertua");

  clock = NOW + 60 * 60 * 1000 + 1; // permintaan pertama keluar dari jendela 1 jam
  const later = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(later.ok, true);
  later.release();
});

test("maksimal 2 permintaan paralel per pengguna; slot dilepas setelah selesai", async () => {
  guard.resetAssessmentInFlight();
  const deps = { resolveUserId: user, countRecentUsage: usage(0) };
  const first = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  const second = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  const third = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(first.ok && second.ok, true);
  assert.equal(third.ok, false);
  assert.equal(third.status, 429);

  // Jenis lain memakai slot terpisah.
  const item = await guard.authorizeAssessmentRequest("Bearer x", "item", deps);
  assert.equal(item.ok, true);
  item.release();

  first.release();
  first.release(); // dilepas dua kali tidak boleh membebaskan slot lain
  const fourth = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(fourth.ok, true);
  const fifth = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(fifth.ok, false);
  second.release();
  fourth.release();
});

test("ASSESMEN_MAX_IN_FLIGHT_PER_USER dapat dikonfigurasi lewat env dengan batas aman 1..20", async () => {
  assert.equal(guard.getAssessmentMaxInFlight({}), 2);
  assert.equal(guard.getAssessmentMaxInFlight({ ASSESMEN_MAX_IN_FLIGHT_PER_USER: "5" }), 5);
  assert.equal(guard.getAssessmentMaxInFlight({ ASSESMEN_MAX_IN_FLIGHT_PER_USER: "0" }), 2);
  assert.equal(guard.getAssessmentMaxInFlight({ ASSESMEN_MAX_IN_FLIGHT_PER_USER: "99" }), 2);

  guard.resetAssessmentInFlight();
  const deps = { env: { ASSESMEN_MAX_IN_FLIGHT_PER_USER: "3" }, resolveUserId: user, countRecentUsage: usage(0) };
  const a = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  const b = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  const c = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  const d = await guard.authorizeAssessmentRequest("Bearer x", "full", deps);
  assert.equal(a.ok && b.ok && c.ok, true);
  assert.equal(d.ok, false);
  assert.equal(d.status, 429);
  a.release();
  b.release();
  c.release();
});
