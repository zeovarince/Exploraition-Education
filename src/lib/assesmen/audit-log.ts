import { after } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Audit `ai_generation_logs` untuk Generator Asesmen.
 * Berjalan setelah respons dikirim (non-blocking) dan hanya bila pengguna dikenali.
 * Tidak pernah menyimpan isi dokumen, naskah soal, prompt mentah, atau kunci jawaban.
 */
export type AssessmentAuditEntry = {
  tipe: "full" | "partial";
  sectionTarget: "assesmen" | "assesmen_item";
  provider?: string;
  model?: string;
  promptHash?: string;
  tokensUsed?: number;
  durasiMs: number;
  status: "success" | "error" | "timeout";
  /** Ringkasan bebas rahasia, mis. "failover:503". */
  errorMessage?: string;
};

export function scheduleAssessmentAuditLog(userId: string, entry: AssessmentAuditEntry): void {
  after(async () => {
    try {
      const { error } = await getSupabaseAdminClient().from("ai_generation_logs").insert({
        user_id: userId,
        tipe: entry.tipe,
        section_target: entry.sectionTarget,
        model_name: entry.provider && entry.model ? `${entry.provider}:${entry.model}` : null,
        prompt_hash: entry.promptHash ?? null,
        tokens_used: entry.tokensUsed ?? null,
        durasi_ms: entry.durasiMs,
        status: entry.status,
        error_message: entry.errorMessage ? entry.errorMessage.slice(0, 200) : null,
      });
      if (error) console.warn("[Asesmen] Gagal menulis log audit:", error.message);
    } catch (error) {
      console.warn("[Asesmen] Log audit dilewati:", error instanceof Error ? error.name : "unknown");
    }
  });
}
