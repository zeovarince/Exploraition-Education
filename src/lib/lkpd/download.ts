import type { StructuredLkpdData } from "@/types/lkpd";

function fallbackFilename(data: StructuredLkpdData): string {
  const mapel = data.identitas.mataPelajaran
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const kelas = data.identitas.kelas
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `LKPD_${mapel || "LKPD"}_Kelas_${kelas || "X"}.docx`;
}

export async function downloadLkpdDocx(data: StructuredLkpdData): Promise<void> {
  const response = await fetch("/api/lkpd/export/docx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(payload?.error || "Gagal mengunduh dokumen LKPD.");
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const disposition = response.headers.get("Content-Disposition") || "";
  anchor.href = url;
  anchor.download =
    disposition.match(/filename="?([^";]+)"?/i)?.[1] ||
    fallbackFilename(data);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
