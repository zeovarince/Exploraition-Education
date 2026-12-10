"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  TOUR_EVENT_NAME,
  WORKSPACE_TOUR_STEPS,
  tourStorageKey,
  type TourPageKey,
  type TourStep,
} from "@/components/tour/tour-steps";

interface WorkspaceTourProps {
  page: TourPageKey;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const POPOVER_WIDTH = 296;
const SPOTLIGHT_PAD = 5;

function findVisibleSteps(page: TourPageKey): TourStep[] {
  if (typeof document === "undefined") return [];
  return WORKSPACE_TOUR_STEPS[page].filter((step) => {
    const el = document.querySelector<HTMLElement>(step.targetSelector);
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

export default function WorkspaceTour({ page }: WorkspaceTourProps) {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const markSeen = useCallback(() => {
    try {
      window.localStorage.setItem(tourStorageKey(page), "done");
    } catch {
      // Abaikan bila penyimpanan lokal tidak tersedia
    }
  }, [page]);

  const closeTour = useCallback(() => {
    setOpen(false);
    setRect(null);
    markSeen();
  }, [markSeen]);

  const startTour = useCallback(
    (force = false) => {
      try {
        if (!force && window.localStorage.getItem(tourStorageKey(page)) === "done") {
          return;
        }
      } catch {
        // lanjutkan bila storage tidak bisa dibaca
      }
      const available = findVisibleSteps(page);
      if (available.length === 0) return;
      setSteps(available);
      setStepIndex(0);
      setOpen(true);
    },
    [page]
  );

  // Auto-mulai 1x saat kunjungan pertama ke halaman
  useEffect(() => {
    const timer = window.setTimeout(() => {
      startTour(false);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [startTour]);

  // Dengarkan pemicu ulang dari tombol ikon (i) di Navbar
  useEffect(() => {
    const onTrigger = (event: Event) => {
      const custom = event as CustomEvent<{ page?: TourPageKey }>;
      if (!custom.detail?.page || custom.detail.page === page) {
        startTour(true);
      }
    };
    window.addEventListener(TOUR_EVENT_NAME, onTrigger);
    return () => window.removeEventListener(TOUR_EVENT_NAME, onTrigger);
  }, [page, startTour]);

  const activeStep = steps[stepIndex] || null;

  const measureTarget = useCallback(() => {
    if (!open || !activeStep) return;
    const el = document.querySelector<HTMLElement>(activeStep.targetSelector);
    if (!el) {
      setRect(null);
      return;
    }
    const box = el.getBoundingClientRect();
    setRect({
      top: Math.max(8, box.top - SPOTLIGHT_PAD),
      left: Math.max(8, box.left - SPOTLIGHT_PAD),
      width: Math.min(window.innerWidth - 16, box.width + SPOTLIGHT_PAD * 2),
      height: Math.min(window.innerHeight - 16, box.height + SPOTLIGHT_PAD * 2),
    });
  }, [open, activeStep]);

  useEffect(() => {
    if (!open || !activeStep) return;
    const el = document.querySelector<HTMLElement>(activeStep.targetSelector);
    if (el) {
      const box = el.getBoundingClientRect();
      const outOfView = box.top < 72 || box.bottom > window.innerHeight - 40;
      if (outOfView) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }

    const frame = window.requestAnimationFrame(measureTarget);
    const settleTimer = window.setTimeout(measureTarget, 220);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, activeStep, measureTarget]);

  // Navigasi keyboard (Escape, Panah Kiri/Kanan)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (stepIndex < steps.length - 1) {
          setStepIndex((idx) => idx + 1);
        } else {
          closeTour();
        }
      } else if (event.key === "ArrowLeft" && stepIndex > 0) {
        event.preventDefault();
        setStepIndex((idx) => idx - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stepIndex, steps.length, closeTour]);

  if (!open || !activeStep) return null;

  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1280;
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 720;
  const cardWidth = Math.min(POPOVER_WIDTH, viewportW - 24);
  const estimatedCardHeight = 186;

  let popoverTop = Math.max(72, (viewportH - estimatedCardHeight) / 2);
  let popoverLeft = (viewportW - cardWidth) / 2;

  if (rect) {
    const gap = 12;
    const pref = activeStep.placement || "bottom";

    if (pref === "left" && rect.left - cardWidth - gap >= 12) {
      popoverLeft = rect.left - cardWidth - gap;
      popoverTop = Math.min(
        Math.max(68, rect.top),
        viewportH - estimatedCardHeight - 16
      );
    } else if (
      pref === "right" &&
      rect.left + rect.width + gap + cardWidth <= viewportW - 12
    ) {
      popoverLeft = rect.left + rect.width + gap;
      popoverTop = Math.min(
        Math.max(68, rect.top),
        viewportH - estimatedCardHeight - 16
      );
    } else if (
      pref === "top" &&
      rect.top - estimatedCardHeight - gap >= 68
    ) {
      popoverTop = rect.top - estimatedCardHeight - gap;
      popoverLeft = Math.min(
        Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
        viewportW - cardWidth - 12
      );
    } else if (rect.top + rect.height + gap + estimatedCardHeight <= viewportH - 12) {
      popoverTop = rect.top + rect.height + gap;
      popoverLeft = Math.min(
        Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
        viewportW - cardWidth - 12
      );
    } else if (rect.top - estimatedCardHeight - gap >= 68) {
      popoverTop = rect.top - estimatedCardHeight - gap;
      popoverLeft = Math.min(
        Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
        viewportW - cardWidth - 12
      );
    } else {
      popoverTop = Math.max(68, viewportH - estimatedCardHeight - 16);
      popoverLeft = Math.min(
        Math.max(12, rect.left),
        viewportW - cardWidth - 12
      );
    }
  }

  const isLast = stepIndex === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-[90] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-tour-title"
    >
      {/* Lapisan klik latar untuk menutup tur */}
      <div
        className="fixed inset-0"
        onClick={closeTour}
        aria-hidden="true"
      />

      {/* Sorotan spotlight tepat di atas elemen target */}
      {rect ? (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-md border-2 border-[#2a7d6e] transition-all duration-150 ease-out"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(26, 25, 23, 0.42)",
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none bg-[#1a1917]/42"
        />
      )}

      {/* Kartu Panduan Editorial */}
      <div
        className="fixed z-[95] rounded-md border border-[#d6cfc4] bg-white p-3.5 shadow-lg transition-all duration-150 ease-out"
        style={{
          top: popoverTop,
          left: popoverLeft,
          width: cardWidth,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-xs bg-[#e6f3f0] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#1f6358] tabular-nums">
            Langkah {stepIndex + 1} dari {steps.length}
          </span>
          <button
            type="button"
            onClick={closeTour}
            aria-label="Tutup panduan tur"
            className="inline-flex h-6 w-6 items-center justify-center rounded-sm text-[#7c776e] hover:bg-[#f2ede3] hover:text-[#1a1917] transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>

        <h3
          id="workspace-tour-title"
          className="mt-2 font-sans text-[13px] font-semibold text-[#1a1917]"
        >
          {activeStep.title}
        </h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#444340]">
          {activeStep.description}
        </p>

        <div className="mt-3.5 flex items-center justify-between gap-2 pt-2.5 border-t border-[#ebe5db]">
          <button
            type="button"
            onClick={closeTour}
            className="text-[11.5px] font-medium text-[#6b6862] hover:text-[#1a1917] transition-colors cursor-pointer"
          >
            Lewati
          </button>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((idx) => idx - 1)}
                className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#2a2926] hover:bg-[#f2ede3] transition-colors cursor-pointer"
              >
                <ChevronLeft size={12} />
                <span>Kembali</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  closeTour();
                } else {
                  setStepIndex((idx) => idx + 1);
                }
              }}
              className="inline-flex h-7 items-center gap-1 rounded-sm bg-[#2a7d6e] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.98] transition-colors cursor-pointer"
            >
              <span>{isLast ? "Selesai" : "Lanjut"}</span>
              {!isLast && <ChevronRight size={12} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
