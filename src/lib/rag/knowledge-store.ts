import fs from "fs";
import path from "path";
import { KnowledgeChunk } from "./types";

let cachedChunks: KnowledgeChunk[] | null = null;

const CATEGORY_MAP: Record<string, KnowledgeChunk["category"]> = {
  "AGENT.md": "agent",
  "AGENT_LKPD.md": "lkpd",
  "ARSITEKTUR.md": "architecture",
  "DESIGN.md": "design",
  "LKPD.md": "lkpd",
  "PRD.md": "prd",
  "RULES.md": "rules",
  "SCHEMA.md": "schema",
  "SECURITY.md": "security",
  "USERFLOW.md": "userflow",
};

/**
 * Memecah konten markdown menjadi chunk-chunk logis berdasarkan heading (## dan ###)
 * Menangani baris CRLF Windows maupun LF Unix secara sempurna.
 */
function parseMarkdownToChunks(
  filename: string,
  content: string,
  options: { category?: KnowledgeChunk["category"]; sourceDoc?: string } = {}
): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  const category = options.category || CATEGORY_MAP[filename] || "general";
  const sourceDoc = options.sourceDoc || filename;
  const lines = content.split(/\r?\n/);

  let currentTitle = filename.replace(".md", "");
  let currentLevel = 1;
  let currentLines: string[] = [];
  let chunkIndex = 0;

  const flush = () => {
    const rawContent = currentLines.join("\n").trim();
    if (rawContent.length > 20) {
      // Ekstrak keywords dari title dan isi
      const words = (currentTitle + " " + rawContent)
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2);

      const uniqueKeywords = Array.from(new Set(words)).slice(0, 50);

      chunks.push({
        id: `${sourceDoc}-${chunkIndex++}`,
        sourceDoc,
        title: currentTitle,
        headingLevel: currentLevel,
        content: rawContent,
        category,
        keywords: uniqueKeywords,
      });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const headerMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headerMatch) {
      flush();
      currentLevel = headerMatch[1].length;
      currentTitle = headerMatch[2].trim();
    } else {
      currentLines.push(line);
    }
  }
  flush();

  return chunks;
}

/**
 * Dokumen aturan/spesifikasi Generator Asesmen yang boleh diindeks.
 * TASKS.md, TEST_PLAN.md, dan rencana implementasi sengaja tidak diindeks
 * agar konteks AI fokus pada aturan produk dan desain.
 */
const ASSESMEN_RULE_FILES = new Set([
  "PLAN.md",
  "PRD.md",
  "SYSTEM_DESIGN.md",
  "SCHEMA.md",
  "USERFLOW.md",
  "README.md",
  "acuan_template.md",
]);

/**
 * `acuan_template.md` berisi 50 contoh soal PABP. Hanya bagian catatan
 * keputusan template yang diindeks agar contoh soal tidak bocor ke mapel lain.
 */
const ACUAN_TEMPLATE_SECTION = /^##\s+Catatan Konversi dan Keputusan Template\s*$/m;

function selectAssesmenContent(file: string, content: string): string {
  if (file !== "acuan_template.md") return content;
  const match = ACUAN_TEMPLATE_SECTION.exec(content);
  return match ? content.slice(match.index) : "";
}

/**
 * Mengambil path direktori markdown secara aman dan statically-scoped
 */
function getMarkdownDirectory(): string {
  return path.join(process.cwd(), "markdown");
}

/**
 * Memuat dan meng-index seluruh dokumen markdown SAAS Modulin
 */
export async function loadKnowledgeBase(): Promise<KnowledgeChunk[]> {
  if (cachedChunks && cachedChunks.length > 0) {
    return cachedChunks;
  }

  const chunks: KnowledgeChunk[] = [];
  const markdownDir = getMarkdownDirectory();

  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ markdownDir)) {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ markdownDir).filter((f) => f.endsWith(".md"));

      for (const file of files) {
        const fullPath = path.join(markdownDir, file);
        const fileContent = fs.readFileSync(/*turbopackIgnore: true*/ fullPath, "utf-8");
        const docChunks = parseMarkdownToChunks(file, fileContent);
        chunks.push(...docChunks);
      }
    }
  } catch (err) {
    console.error("Error reading markdown directory for RAG:", err);
  }

  try {
    const assesmenDir = path.join(markdownDir, "assesmen");
    if (fs.existsSync(/*turbopackIgnore: true*/ assesmenDir)) {
      const files = fs
        .readdirSync(/*turbopackIgnore: true*/ assesmenDir)
        .filter((f) => ASSESMEN_RULE_FILES.has(f))
        .sort();

      for (const file of files) {
        const fullPath = path.join(assesmenDir, file);
        const fileContent = selectAssesmenContent(
          file,
          fs.readFileSync(/*turbopackIgnore: true*/ fullPath, "utf-8")
        );
        if (!fileContent.trim()) continue;
        chunks.push(
          ...parseMarkdownToChunks(file, fileContent, {
            category: "assesmen",
            sourceDoc: `assesmen/${file}`,
          })
        );
      }
    }
  } catch (err) {
    console.error("Error reading markdown/assesmen directory for RAG:", err);
  }

  cachedChunks = chunks;
  return chunks;
}

/**
 * Mendapatkan ringkasan metadata dokumen yang telah di-index
 */
export async function getKnowledgeStats() {
  const chunks = await loadKnowledgeBase();
  const docCounts: Record<string, number> = {};

  for (const chunk of chunks) {
    docCounts[chunk.sourceDoc] = (docCounts[chunk.sourceDoc] || 0) + 1;
  }

  return {
    totalChunks: chunks.length,
    documents: docCounts,
  };
}
