import type { Metadata } from "next";
import HistoryDashboard from "../editor/HistoryDashboard";
import { getPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = getPageMetadata("/riwayat");

export default function HistoryPage() {
  return <HistoryDashboard />;
}
