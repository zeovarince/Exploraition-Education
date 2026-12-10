import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const { validateAuthForm, translateAuthErrorMessage } = await importTs(
  "src/lib/auth/login-validation.ts"
);

test("R-02: form masuk kosong ditolak di klien dengan pesan Bahasa Indonesia", () => {
  assert.equal(
    validateAuthForm({ mode: "masuk", email: "", password: "" }),
    "Email dan kata sandi wajib diisi."
  );
  assert.equal(
    validateAuthForm({ mode: "masuk", email: "   ", password: "rahasia" }),
    "Alamat email wajib diisi."
  );
  assert.equal(
    validateAuthForm({ mode: "masuk", email: "guru@sekolah.id", password: "" }),
    "Kata sandi wajib diisi."
  );
});

test("R-02: format email tidak valid ditolak di klien", () => {
  assert.equal(
    validateAuthForm({ mode: "masuk", email: "bukan-email", password: "password123" }),
    "Format alamat email tidak valid."
  );
});

test("R-02: form masuk valid mengembalikan null", () => {
  assert.equal(
    validateAuthForm({ mode: "masuk", email: "guru@sekolah.id", password: "password123" }),
    null
  );
});

test("R-02: form daftar memvalidasi nama, panjang sandi minimal 8, dan persetujuan syarat", () => {
  assert.equal(
    validateAuthForm({ mode: "daftar", name: "", email: "a@b.id", password: "password123", agreedToTerms: true }),
    "Nama lengkap wajib diisi."
  );
  assert.equal(
    validateAuthForm({ mode: "daftar", name: "Budi", email: "a@b.id", password: "123", agreedToTerms: true }),
    "Kata sandi minimal 8 karakter."
  );
  assert.equal(
    validateAuthForm({ mode: "daftar", name: "Budi", email: "a@b.id", password: "password123", agreedToTerms: false }),
    "Harap setujui Syarat Layanan dan Kebijakan Privasi terlebih dahulu."
  );
  assert.equal(
    validateAuthForm({ mode: "daftar", name: "Budi", email: "a@b.id", password: "password123", agreedToTerms: true }),
    null
  );
});

test("R-02: pesan error Supabase berbahasa Inggris diterjemahkan ke Bahasa Indonesia", () => {
  assert.equal(
    translateAuthErrorMessage("missing email or phone"),
    "Alamat email wajib diisi."
  );
  assert.equal(
    translateAuthErrorMessage("Invalid login credentials"),
    "Email atau kata sandi tidak cocok."
  );
  assert.equal(
    translateAuthErrorMessage("Email not confirmed"),
    "Email belum diverifikasi. Silakan cek kotak masuk email kamu."
  );
  assert.equal(
    translateAuthErrorMessage("User already registered"),
    "Email ini sudah terdaftar. Silakan masuk dengan akun tersebut."
  );
  assert.equal(
    translateAuthErrorMessage("Password should be at least 6 characters."),
    "Kata sandi terlalu lemah. Gunakan minimal 8 karakter."
  );
  assert.equal(
    translateAuthErrorMessage("Email rate limit exceeded"),
    "Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi."
  );
  assert.equal(
    translateAuthErrorMessage(""),
    "Terjadi kesalahan saat masuk. Silakan coba lagi."
  );
});
