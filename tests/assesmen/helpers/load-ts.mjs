// Helper agar `node --test` dapat mengimpor file .ts ber-alias `@/*` tanpa dependensi baru.
import { createJiti } from "jiti";
import path from "node:path";

const jiti = createJiti(path.resolve(process.cwd(), "package.json"), {
  alias: {
    "@": path.resolve(process.cwd(), "src"),
  },
});

export function importTs(relativePath) {
  return jiti.import(path.resolve(process.cwd(), relativePath));
}
