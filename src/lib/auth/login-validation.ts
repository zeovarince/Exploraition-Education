export type AuthFormMode = "masuk" | "daftar";

export interface AuthFormInput {
  mode: AuthFormMode;
  email: string;
  password: string;
  name?: string;
  agreedToTerms?: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthForm(input: AuthFormInput): string | null {
  const email = (input.email || "").trim();
  const password = input.password || "";
  const name = (input.name || "").trim();

  if (input.mode === "daftar" && !name) {
    return "Nama lengkap wajib diisi.";
  }

  if (!email && !password) {
    return "Email dan kata sandi wajib diisi.";
  }

  if (!email) {
    return "Alamat email wajib diisi.";
  }

  if (!EMAIL_PATTERN.test(email)) {
    return "Format alamat email tidak valid.";
  }

  if (!password) {
    return "Kata sandi wajib diisi.";
  }

  if (input.mode === "daftar" && password.length < 8) {
    return "Kata sandi minimal 8 karakter.";
  }

  if (input.mode === "daftar" && input.agreedToTerms === false) {
    return "Harap setujui Syarat Layanan dan Kebijakan Privasi terlebih dahulu.";
  }

  return null;
}

export function translateAuthErrorMessage(rawMessage?: string | null): string {
  const msg = (rawMessage || "").trim();
  if (!msg) return "Terjadi kesalahan saat masuk. Silakan coba lagi.";

  const lower = msg.toLowerCase();

  if (lower.includes("missing email or phone")) {
    return "Alamat email wajib diisi.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Email atau kata sandi tidak cocok.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum diverifikasi. Silakan cek kotak masuk email kamu.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan masuk dengan akun tersebut.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak_password") || lower.includes("weak password")) {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.";
  }
  if (lower.includes("invalid email") || lower.includes("unable to validate email")) {
    return "Format alamat email tidak valid.";
  }
  if (lower.includes("too many requests") || lower.includes("rate limit")) {
    return "Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Koneksi jaringan bermasalah. Periksa internet kamu lalu coba lagi.";
  }

  return msg;
}
