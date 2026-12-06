import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // RAG Lapis 1 Generator Asesmen membaca aturan dari markdown saat runtime.
  outputFileTracingIncludes: {
    "/api/assesmen/*": ["./markdown/*.md", "./markdown/assesmen/*.md"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

export default nextConfig;
