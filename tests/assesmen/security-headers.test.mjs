import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const { buildContentSecurityPolicy, buildSecurityHeaders } = await importTs(
  "src/lib/security/headers.ts"
);

function headerMap(headers) {
  return new Map(headers.map((h) => [h.key.toLowerCase(), h.value]));
}

test("R-03: header keamanan wajib (X-Frame-Options, nosniff, Referrer-Policy, CSP) hadir dengan nilai tepat", () => {
  const map = headerMap(buildSecurityHeaders({ isDev: false }));

  assert.equal(map.get("x-frame-options"), "DENY");
  assert.equal(map.get("x-content-type-options"), "nosniff");
  assert.equal(map.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.ok(map.get("content-security-policy"), "CSP header harus ada");
  assert.ok(map.get("permissions-policy"), "Permissions-Policy header harus ada");
});

test("R-03: CSP mengizinkan aset Next.js, Google OAuth, Supabase, serta logo data:/blob:", () => {
  const csp = buildContentSecurityPolicy({ isDev: false });

  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self' 'unsafe-inline'/);
  assert.doesNotMatch(csp, /'unsafe-eval'/);
  assert.match(csp, /style-src [^;]*'self'[^;]*'unsafe-inline'/);
  assert.match(csp, /img-src [^;]*'self'[^;]*data:[^;]*blob:/);
  assert.match(csp, /img-src [^;]*https:\/\/\*\.googleusercontent\.com/);
  assert.match(csp, /img-src [^;]*https:\/\/\*\.supabase\.co/);
  assert.match(csp, /connect-src [^;]*'self'/);
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.supabase\.co/);
  assert.match(csp, /connect-src [^;]*wss:\/\/\*\.supabase\.co/);
  assert.match(csp, /connect-src [^;]*https:\/\/accounts\.google\.com/);
  assert.match(csp, /form-action [^;]*'self'[^;]*https:\/\/accounts\.google\.com/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
});

test("R-03: mode development menyertakan unsafe-eval agar Next dev overlay tidak diblokir", () => {
  const devCsp = buildContentSecurityPolicy({ isDev: true });
  assert.match(devCsp, /script-src [^;]*'unsafe-eval'/);
});

test("R-03: CSP tidak memakai upgrade-insecure-requests agar localhost HTTP tetap berjalan", () => {
  const csp = buildContentSecurityPolicy({ isDev: false });
  assert.doesNotMatch(csp, /upgrade-insecure-requests/);
});
