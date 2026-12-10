"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Loader2, RotateCcw, X } from "lucide-react";
import type {
  LkpdGenerateInput,
  LkpdGenerateResponse,
  StructuredLkpdData,
} from "@/types/lkpd";
import { getGenerateStatus, readGenerateError } from "@/lib/lkpd/form";
import WizardStepper from "@/components/lkpd/WizardStepper";

interface StepGenerateProps {
  payload: LkpdGenerateInput;
  ringkasan: string;
  onSuccess: (
    data: StructuredLkpdData,
    html: string | undefined,
    meta: { warnings?: string[]; model?: string; durasiMs?: number }
  ) => void;
  onCancel: () => void;
  onEditInput: () => void;
}

export default function StepGenerate({
  payload,
  ringkasan,
  onSuccess,
  onCancel,
  onEditInput,
}: StepGenerateProps) {
  const [attempt, setAttempt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef(0);

  const payloadRef = useRef(payload);
  const successRef = useRef(onSuccess);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  useEffect(() => {
    successRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (!running) return;

    const timer = window.setInterval(() => {
      setElapsed(Date.now() - startedAtRef.current);
    }, 400);

    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    let active = true;

    startedAtRef.current = Date.now();

    const run = async () => {
      try {
        const response = await fetch("/api/lkpd/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadRef.current),
          signal: controller.signal,
        });

        let result: LkpdGenerateResponse;
        try {
          result = (await response.json()) as LkpdGenerateResponse;
        } catch {
          throw new Error("Terjadi kendala saat membaca respons layanan. Silakan coba lagi.");
        }

        if (!active) return;

        if (!response.ok || !result.success || !result.structuredData) {
          throw new Error(readGenerateError(result));
        }

        setRunning(false);
        successRef.current(result.structuredData, result.htmlContent, {
          warnings: result.warnings,
          model: result.model,
          durasiMs: result.durasiMs,
        });
      } catch (caught) {
        if (!active) return;

        if (controller.signal.aborted) {
          setRunning(false);
          return;
        }

        setRunning(false);
        setError(
          caught instanceof Error
            ? caught.message
            : "LKPD gagal disusun. Coba lagi, atau sederhanakan materi."
        );
      }
    };

    void run();

    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  const handleCancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    onCancel();
  };

  const handleRetry = () => {
    setError(null);
    setElapsed(0);
    setRunning(true);
    setAttempt((value) => value + 1);
  };

  const seconds = Math.max(0, Math.floor(elapsed / 1000));

  return (
    <div className="max-w-3xl mx-auto w-full px-4 py-[80px] flex flex-col items-center">
      <WizardStepper step={3} />

      {error ? (
        <div className="bg-[#faf8f4] rounded-xl p-8 sm:p-10 border border-[#e2dbd0] w-full max-w-xl shadow-sm text-center">
          <div className="w-12 h-12 rounded-full bg-[#fef2f0] border border-[#c4503d]/20 grid place-items-center mx-auto mb-5">
            <AlertTriangle size={22} className="text-[#c4503d]" />
          </div>
          <h2 className="font-display text-[26px] font-semibold text-[#c4503d] mb-2">
            LKPD Belum Berhasil Disusun
          </h2>
          <p className="text-[#444340] mb-6 text-[14px] leading-relaxed">
            {error}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="h-[42px] px-5 rounded-md bg-[#2a7d6e] text-white text-[14px] font-medium hover:bg-[#1f6358] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw size={15} />
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={onEditInput}
              className="h-[42px] px-5 rounded-md border border-[#e2dbd0] bg-transparent text-[#1a1917] text-[14px] font-medium hover:bg-[#e8e1d3] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft size={15} />
              Ubah Input
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#f0ebe0] rounded-xl p-8 sm:p-10 border border-[#e2dbd0] w-full max-w-xl shadow-sm text-center">
          <div className="flex justify-center gap-2 mb-7">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="w-3 h-3 bg-[#2a7d6e] rounded-full animate-bounce"
                style={{ animationDelay: `${index * 0.15}s` }}
              />
            ))}
          </div>

          <h2 className="font-display text-[26px] sm:text-[28px] font-semibold text-[#1a1917] mb-3 tracking-[-0.5px]">
            Modulin sedang menyusun LKPD
          </h2>
          <p className="text-[#2a7d6e] font-medium text-[15px] mb-2">
            {getGenerateStatus(elapsed)}
          </p>
          <p className="text-[#6b6862] text-[13px]">{ringkasan}</p>

          <p className="mt-5 text-[12px] text-[#908c84] flex items-center justify-center gap-1.5">
            <Loader2 size={13} className="animate-spin" />
            {running ? `${seconds} detik berjalan` : "Menyelesaikan..."}
          </p>

          <div className="mt-7 pt-6 border-t border-[#e2dbd0] flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[12px] text-[#908c84] text-left">
              Jangan tutup halaman ini. Proses biasanya selesai dalam 30-75
              detik.
            </p>
            <button
              type="button"
              onClick={handleCancel}
              className="h-9 px-4 rounded-md border border-[#e2dbd0] bg-[#faf8f4] text-[#6b6862] text-[12px] font-medium hover:text-[#1a1917] hover:border-[#b8c9c5] transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <X size={14} />
              Batalkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
