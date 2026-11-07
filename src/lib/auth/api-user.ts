import type { SupabaseClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import {
  getAuthUserId,
  getSupabaseServerClient,
  getSupabaseServiceRoleClient,
} from "@/lib/supabase/server";

export type AppApiUserContext = {
  userId: string;
  supabase: SupabaseClient;
  authMode: "supabase" | "nextauth";
};

/** Resolves either a Supabase bearer session or the app's NextAuth session. */
export async function getAppApiUserContext(
  authHeader?: string | null,
): Promise<AppApiUserContext | null> {
  const supabaseUserId = await getAuthUserId(authHeader);
  if (supabaseUserId && authHeader) {
    return {
      userId: supabaseUserId,
      supabase: getSupabaseServerClient(authHeader),
      authMode: "supabase",
    };
  }

  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return null;

  const supabase = getSupabaseServiceRoleClient();
  const findUser = () =>
    supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
  const existing = await findUser();
  if (existing.error) {
    console.error("[API auth] Gagal mencari profil pengguna:", existing.error.message);
    throw new Error("Profil cloud belum dapat dibaca.");
  }
  if (existing.data?.id) {
    return { userId: existing.data.id, supabase, authMode: "nextauth" };
  }

  const inserted = await supabase
    .from("users")
    .insert({
      id: crypto.randomUUID(),
      email,
      nama: session?.user?.name?.trim() || email.split("@")[0],
      avatar_url: session?.user?.image || null,
      role: "guru",
    })
    .select("id")
    .maybeSingle();
  if (inserted.data?.id) {
    return { userId: inserted.data.id, supabase, authMode: "nextauth" };
  }

  const raced = await findUser();
  if (!raced.error && raced.data?.id) {
    return { userId: raced.data.id, supabase, authMode: "nextauth" };
  }

  console.error("[API auth] Gagal membuat profil pengguna:", inserted.error?.message);
  throw new Error("Profil pengguna belum tersedia di cloud.");
}
