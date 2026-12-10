export const DEMO_CLOUD_SAVE_MESSAGE =
  "Akun demo hanya menyimpan di perangkat ini. Masuk dengan Google untuk menyimpan ke cloud.";

export interface DemoIdentitySnapshot {
  role?: string | null;
  email?: string | null;
  name?: string | null;
}

export function isDemoAccountIdentity(identity: DemoIdentitySnapshot): boolean {
  const role = (identity.role || "").trim().toLowerCase();
  const email = (identity.email || "").trim().toLowerCase();
  const name = (identity.name || "").trim().toLowerCase();

  if (role.includes("akun demo") || role === "demo") return true;
  if (email === "guru.demo@modulin.id" || email.includes("demo@modulin")) return true;
  if (name === "guru demo modulin") return true;
  return false;
}

export function resolveCloudSaveErrorMessage(params: {
  status: number;
  serverError?: string | null;
  isDemoAccount: boolean;
}): string {
  if (params.status === 401 && params.isDemoAccount) {
    return DEMO_CLOUD_SAVE_MESSAGE;
  }
  const serverMsg = (params.serverError || "").trim();
  return serverMsg || "Gagal menyimpan ke cloud.";
}
