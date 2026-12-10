import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const {
  DEMO_CLOUD_SAVE_MESSAGE,
  isDemoAccountIdentity,
  resolveCloudSaveErrorMessage,
} = await importTs("src/lib/modul/cloud-save-message.ts");

test("R-01: pesan demo sesuai spesifikasi", () => {
  assert.equal(
    DEMO_CLOUD_SAVE_MESSAGE,
    "Akun demo hanya menyimpan di perangkat ini. Masuk dengan Google untuk menyimpan ke cloud."
  );
});

test("R-01: isDemoAccountIdentity mendeteksi role, email, dan nama Akun Demo", () => {
  assert.equal(
    isDemoAccountIdentity({
      role: "Pendidik (Akun Demo)",
      email: "guru.demo@modulin.id",
      name: "Guru Demo Modulin",
    }),
    true
  );
  assert.equal(
    isDemoAccountIdentity({ role: "Pendidik (Akun Demo)" }),
    true
  );
  assert.equal(
    isDemoAccountIdentity({ email: "guru.demo@modulin.id" }),
    true
  );
  assert.equal(
    isDemoAccountIdentity({
      role: "Guru Pengajar",
      email: "guru@sekolah.sch.id",
      name: "Budi Santoso",
    }),
    false
  );
  assert.equal(isDemoAccountIdentity({}), false);
});

test("R-01: 401 pada Akun Demo mengembalikan pesan ramah Akun Demo", () => {
  const msg = resolveCloudSaveErrorMessage({
    status: 401,
    serverError: "Unauthorized. Harap login terlebih dahulu.",
    isDemoAccount: true,
  });
  assert.equal(
    msg,
    "Akun demo hanya menyimpan di perangkat ini. Masuk dengan Google untuk menyimpan ke cloud."
  );
});

test("R-01: 401 pada akun non-demo tetap mempertahankan pesan server", () => {
  const msg = resolveCloudSaveErrorMessage({
    status: 401,
    serverError: "Harap login terlebih dahulu untuk menyimpan modul ke cloud database.",
    isDemoAccount: false,
  });
  assert.equal(
    msg,
    "Harap login terlebih dahulu untuk menyimpan modul ke cloud database."
  );
});

test("R-01: error non-401 (mis. 500) pada Akun Demo tidak ditimpa pesan demo", () => {
  const msg = resolveCloudSaveErrorMessage({
    status: 500,
    serverError: "Internal server error",
    isDemoAccount: true,
  });
  assert.equal(msg, "Internal server error");
});

test("R-01: fallback default bila serverError kosong", () => {
  const msg = resolveCloudSaveErrorMessage({
    status: 500,
    serverError: "",
    isDemoAccount: false,
  });
  assert.equal(msg, "Gagal menyimpan ke cloud.");
});
