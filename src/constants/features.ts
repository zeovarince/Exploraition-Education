/**
 * Flag fitur yang bisa dimatikan lewat environment variable.
 * Default aktif agar LKPD bisa diuji tanpa konfigurasi tambahan.
 */
export const ENABLE_LKPD = process.env.NEXT_PUBLIC_ENABLE_LKPD !== "false";
