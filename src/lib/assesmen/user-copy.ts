const TECHNICAL_WARNING_PATTERN =
  /failover|penyedia cadangan|batch\s+\d+\s*(?:→|->)|gemini|groq|nvidia|openrouter|foundry|\bllm\b|\brag\b/i;

/**
 * Menyaring peringatan internal/teknis (mis. perpindahan penyedia cadangan)
 * agar hanya catatan pedagogis untuk guru yang ditampilkan di antarmuka.
 */
export function filterUserFacingWarnings(warnings?: readonly string[] | null): string[] {
  if (!Array.isArray(warnings) || warnings.length === 0) return [];
  return warnings
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => entry.length > 0 && !TECHNICAL_WARNING_PATTERN.test(entry));
}
