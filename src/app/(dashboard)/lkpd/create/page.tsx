"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const WizardClient = dynamic(() => import("./WizardClient"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-col items-center gap-3 py-24 text-[#6b6862]">
      <Loader2 size={24} className="animate-spin text-[#2a7d6e]" />
      <p className="text-[13px]">Menyiapkan wizard LKPD...</p>
    </div>
  ),
});

export default function CreateLkpdPage() {
  return (
    <Suspense fallback={null}>
      <WizardClient />
    </Suspense>
  );
}
