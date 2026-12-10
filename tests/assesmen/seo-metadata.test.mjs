import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const {
  PAGE_METADATA,
  SITE_TITLE_TEMPLATE,
  DEFAULT_SITE_TITLE,
  getPageMetadata,
} = await importTs("src/lib/seo/metadata.ts");

const robotsMod = await importTs("src/app/robots.ts");
const sitemapMod = await importTs("src/app/sitemap.ts");

const EXPECTED_ROUTES = [
  "/",
  "/fitur",
  "/tentang",
  "/login",
  "/kebijakan-privasi",
  "/syarat-ketentuan",
  "/dashboard",
  "/create",
  "/editor",
  "/riwayat",
  "/lkpd/create",
  "/lkpd/editor",
  "/assesmen/buat",
  "/assesmen/sumber",
];

test("R-04: seluruh 14 rute memiliki judul unik dan deskripsi non-kosong", () => {
  assert.equal(SITE_TITLE_TEMPLATE, "%s | Modulin");
  assert.ok(DEFAULT_SITE_TITLE.includes("Modulin"));

  const titles = new Set();
  for (const route of EXPECTED_ROUTES) {
    const entry = PAGE_METADATA[route];
    assert.ok(entry, `Metadata untuk rute ${route} harus tersedia`);
    assert.ok(entry.title.trim().length > 0, `Judul ${route} tidak boleh kosong`);
    assert.ok(entry.description.trim().length >= 20, `Deskripsi ${route} terlalu singkat`);
    assert.equal(titles.has(entry.title), false, `Judul duplikat ditemukan: ${entry.title}`);
    titles.add(entry.title);
  }
});

test("R-04: getPageMetadata menandai rute dashboard/editor sebagai noindex dan rute publik sebagai indexable", () => {
  const fiturMeta = getPageMetadata("/fitur");
  assert.equal(fiturMeta.title, "Fitur");
  assert.equal(fiturMeta.robots, undefined);

  const editorMeta = getPageMetadata("/editor");
  assert.equal(editorMeta.title, "Editor Modul Ajar");
  assert.deepEqual(editorMeta.robots, { index: false, follow: false });
});

test("R-04: robots.ts mengembalikan konfigurasi valid dengan sitemap dan disallow area privat/API", () => {
  const config = robotsMod.default();
  assert.ok(config.sitemap, "sitemap URL harus tercantum di robots.ts");
  assert.match(String(config.sitemap), /\/sitemap\.xml$/);

  const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
  assert.equal(rules.userAgent, "*");
  assert.equal(rules.allow, "/");
  assert.ok(Array.isArray(rules.disallow));
  assert.ok(rules.disallow.includes("/api/"));
  assert.ok(rules.disallow.includes("/editor"));
});

test("R-04: sitemap.ts hanya memuat rute publik indexable dengan URL absolut", () => {
  const entries = sitemapMod.default();
  assert.ok(Array.isArray(entries) && entries.length >= 6);

  const urls = entries.map((e) => e.url);
  assert.ok(urls.every((u) => u.startsWith("https://") || u.startsWith("http://")));
  assert.ok(urls.some((u) => u.endsWith("/fitur")));
  assert.ok(urls.some((u) => u.endsWith("/tentang")));
  assert.ok(urls.some((u) => u.endsWith("/login")));
  assert.ok(urls.some((u) => u.endsWith("/kebijakan-privasi")));
  assert.ok(urls.some((u) => u.endsWith("/syarat-ketentuan")));

  // Rute privat tidak boleh masuk sitemap publik
  assert.equal(urls.some((u) => u.includes("/editor") || u.includes("/dashboard") || u.includes("/api")), false);
});
