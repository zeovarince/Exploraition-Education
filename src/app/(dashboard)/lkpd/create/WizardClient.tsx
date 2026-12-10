"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Info } from "lucide-react";
import type {
  LkpdGenerateInput,
  LkpdJenis,
  LkpdModePengerjaan,
  LkpdSumberMode,
  ModuleRecord,
  StructuredLkpdData,
} from "@/types/lkpd";
import type { StructuredModulAjarData } from "@/types/modul";
import { LKPD_JENIS } from "@/constants/template-lkpd";
import { ENABLE_LKPD } from "@/constants/features";
import {
  buildLkpdRecord,
  clearLkpdDraft,
  loadLkpdDraft,
  loadModuleRecords,
  saveLkpdActive,
  saveLkpdDraft,
  upsertLkpdHistory,
} from "@/lib/lkpd/storage";
import {
  buildGenerateInput,
  DEFAULT_LKPD_IDENTITY,
  DEFAULT_LKPD_PENGATURAN,
  prefillIdentityFromModule,
  type LkpdIdentityForm,
  type LkpdPengaturanForm,
} from "@/lib/lkpd/form";
import StepSumber from "@/components/lkpd/StepSumber";
import StepIdentitas from "@/components/lkpd/StepIdentitas";
import StepGenerate from "@/components/lkpd/LkpdGenerate";

type WizardStep = 1 | 2 | 3;

interface LkpdDraft {
  step: 1 | 2;
  mode: LkpdSumberMode | null;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identity: LkpdIdentityForm;
  pengaturan: LkpdPengaturanForm;
  selectedSourceId: string | null;
  savedAt: string;
}

interface WizardBoot {
  sources: ModuleRecord<StructuredModulAjarData>[];
  step: 1 | 2;
  mode: LkpdSumberMode | null;
  jenis: LkpdJenis;
  modePengerjaan: LkpdModePengerjaan;
  identity: LkpdIdentityForm;
  pengaturan: LkpdPengaturanForm;
  selectedSourceId: string | null;
}

/**
 * Membaca riwayat modul dan draft wizard sekali saat komponen dimuat di klien.
 * Halaman ini tidak dirender di server (lihat `dynamic(..., { ssr: false })`),
 * sehingga `localStorage` aman dibaca langsung pada inisialisasi state.
 */
function readWizardBoot(sourceParam: string | null): WizardBoot {
  const sources = loadModuleRecords();
  const draft = loadLkpdDraft<LkpdDraft>();
  const forceModulePicker = sourceParam === "module";

  if (!draft || !draft.identity) {
    return {
      sources,
      step: 1,
      mode: forceModulePicker ? "dari_modul" : null,
      jenis: "latihan",
      modePengerjaan: "individu",
      identity: DEFAULT_LKPD_IDENTITY,
      pengaturan: DEFAULT_LKPD_PENGATURAN,
      selectedSourceId: null,
    };
  }

  return {
    sources,
    step: draft.step === 2 ? 2 : 1,
    mode: forceModulePicker ? "dari_modul" : draft.mode ?? null,
    jenis: draft.jenis || "latihan",
    modePengerjaan: draft.modePengerjaan || "individu",
    identity: { ...DEFAULT_LKPD_IDENTITY, ...draft.identity },
    pengaturan: { ...DEFAULT_LKPD_PENGATURAN, ...draft.pengaturan },
    selectedSourceId: draft.selectedSourceId ?? null,
  };
}

export default function WizardClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const sourceParam = searchParams.get("source");

  const [boot] = useState<WizardBoot>(() => readWizardBoot(sourceParam));
  const { sources } = boot;

  const [step, setStep] = useState<WizardStep>(boot.step);
  const [mode, setMode] = useState<LkpdSumberMode | null>(boot.mode);
  const [jenis, setJenis] = useState<LkpdJenis>(boot.jenis);
  const [modePengerjaan, setModePengerjaan] =
    useState<LkpdModePengerjaan>(boot.modePengerjaan);
  const [identity, setIdentity] = useState<LkpdIdentityForm>(boot.identity);
  const [pengaturan, setPengaturan] = useState<LkpdPengaturanForm>(
    boot.pengaturan
  );
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
    boot.selectedSourceId
  );
  const [payload, setPayload] = useState<LkpdGenerateInput | null>(null);

  /* -------------------------------------------------------
   * Autosave draft (debounce 500 ms)
   * ----------------------------------------------------- */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft: LkpdDraft = {
        step: step === 2 ? 2 : 1,
        mode,
        jenis,
        modePengerjaan,
        identity,
        pengaturan,
        selectedSourceId,
        savedAt: new Date().toISOString(),
      };
      saveLkpdDraft(draft);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    step,
    mode,
    jenis,
    modePengerjaan,
    identity,
    pengaturan,
    selectedSourceId,
  ]);

  const selectedSource = useMemo(
    () => sources.find((record) => record.id === selectedSourceId) ?? null,
    [sources, selectedSourceId]
  );

  const sourceTujuan = useMemo(
    () => selectedSource?.data.tujuanPembelajaran?.tujuan ?? [],
    [selectedSource]
  );

  /* -------------------------------------------------------
   * Handler
   * ----------------------------------------------------- */
  const handleModeChange = (nextMode: LkpdSumberMode) => {
    setMode(nextMode);
  };

  const handleSourceSelect = (
    record: ModuleRecord<StructuredModulAjarData>
  ) => {
    setSelectedSourceId(record.id);
    setIdentity((current) => prefillIdentityFromModule(current, record));
  };

  const handleGenerate = () => {
    if (!mode) return;

    const nextPayload = buildGenerateInput({
      mode,
      jenis,
      modePengerjaan,
      identitas: identity,
      pengaturan,
      sumber: selectedSource,
    });

    setPayload(nextPayload);
    setStep(3);
  };

  const handleSuccess = useCallback(
    (data: StructuredLkpdData, html?: string) => {
      const record = {
        ...buildLkpdRecord({
          ...data,
          sumberModulId:
            mode === "dari_modul" && selectedSource
              ? selectedSource.id
              : data.sumberModulId,
        }),
        cloudOwnerEmail: session?.user?.email?.toLowerCase(),
        pendingSync: Boolean(session?.user?.email),
      };

      saveLkpdActive({
        id: record.id,
        title: record.title,
        structured: record.data,
        html,
      });
      upsertLkpdHistory(record);
      clearLkpdDraft();

      router.push("/lkpd/editor");
    },
    [mode, selectedSource, router, session?.user?.email]
  );

  const jenisLabel =
    LKPD_JENIS.find((item) => item.id === jenis)?.label || "Latihan";

  const ringkasan = `${jenisLabel} · ${
    identity.mataPelajaran || "Mata pelajaran"
  } Kelas ${identity.kelas || "-"} · ${pengaturan.jumlahAktivitas} aktivitas × ${
    pengaturan.jumlahSoalPerAktivitas
  } soal`;

  if (!ENABLE_LKPD) {
    return (
      <div className="max-w-xl mx-auto px-4 py-[80px]">
        <div className="rounded-md border border-[#e2dbd0] bg-[#faf8f4] p-5 flex gap-3">
          <Info size={20} className="text-[#d4940a] shrink-0 mt-0.5" />
          <div>
            <p className="text-[15px] font-semibold text-[#1a1917]">
              Fitur LKPD belum diaktifkan
            </p>
            <p className="text-[13px] text-[#6b6862] mt-1">
              Setel <code>NEXT_PUBLIC_ENABLE_LKPD=true</code> untuk membuka
              pembuat LKPD.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <style>{`
        @keyframes lkpdSlideInRight {
          from { opacity: 0; transform: translateX(16px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes lkpdSlideInLeft {
          from { opacity: 0; transform: translateX(-16px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .lkpd-step-forward { animation: lkpdSlideInRight 180ms ease-out both; }
        .lkpd-step-backward { animation: lkpdSlideInLeft 180ms ease-out both; }
      `}</style>

      <div className="fixed top-[64px] left-0 right-0 z-40 h-[3px] bg-[#e2dbd0] print:hidden">
        <div
          className="h-full bg-[#2a7d6e] transition-all duration-500 ease-out"
          style={{
            width: step === 1 ? "33%" : step === 2 ? "66%" : "100%",
          }}
        />
      </div>

      <div className="pt-4">
        <div
          key={step}
          className={step === 1 ? "lkpd-step-backward" : "lkpd-step-forward"}
        >
          {step === 1 && (
            <StepSumber
              mode={mode}
              jenis={jenis}
              modePengerjaan={modePengerjaan}
              records={sources}
              selectedSourceId={selectedSourceId}
              selectedSourceTitle={selectedSource?.title}
              onModeChange={handleModeChange}
              onJenisChange={setJenis}
              onModePengerjaanChange={setModePengerjaan}
              onSourceSelect={handleSourceSelect}
              onNext={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <StepIdentitas
              mode={mode}
              modePengerjaan={modePengerjaan}
              identity={identity}
              pengaturan={pengaturan}
              sumberTujuan={sourceTujuan}
              sumberJudul={selectedSource?.title}
              onChange={setIdentity}
              onChangePengaturan={setPengaturan}
              onBack={() => setStep(1)}
              onGenerate={handleGenerate}
            />
          )}

          {step === 3 && payload && (
            <StepGenerate
              payload={payload}
              ringkasan={ringkasan}
              onSuccess={(data, html) => handleSuccess(data, html)}
              onCancel={() => setStep(2)}
              onEditInput={() => setStep(2)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
