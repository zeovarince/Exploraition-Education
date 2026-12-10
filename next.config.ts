import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDev: process.env.NODE_ENV !== "production",
        }),
      },
    ];
  },
  // RAG Lapis 1 & dokumen kurikulum dibaca dari markdown saat runtime di serverless Vercel.
  outputFileTracingIncludes: {
    "/api/assesmen/*": ["./markdown/*.md", "./markdown/assesmen/*.md"],
    "/api/modules/*": ["./markdown/*.md"],
    "/api/lkpd/*": ["./markdown/*.md"],
    "/api/rag/*": ["./markdown/*.md", "./markdown/assesmen/*.md"],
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
