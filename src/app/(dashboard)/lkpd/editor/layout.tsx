import type { Metadata } from "next";
import { getPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = getPageMetadata("/lkpd/editor");

export default function LkpdEditorLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
