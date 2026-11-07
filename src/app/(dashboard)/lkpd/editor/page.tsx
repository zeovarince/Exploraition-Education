"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const EditorClient = dynamic(() => import("./EditorClient"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-col items-center gap-3 py-24 text-[#6b6862]">
      <Loader2 size={24} className="animate-spin text-[#2a7d6e]" />
      <p className="text-[13px]">Memuat LKPD tersimpan...</p>
    </div>
  ),
});

export default function LkpdEditorPage() {
  return <EditorClient />;
}
