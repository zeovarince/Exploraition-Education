"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

interface FieldInfoTipProps {
  label: string;
  text: string;
  align?: "center" | "right";
}

/**
 * Ikon informasi (i) ringkas untuk membantu guru memahami fungsi kolom form
 * maupun letak cetaknya pada dokumen A4 dan Word (.docx).
 */
export default function FieldInfoTip({
  label,
  text,
  align = "center",
}: FieldInfoTipProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const tipId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span
      ref={rootRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={`Informasi tentang ${label}`}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#7c776e] hover:bg-[#ece7dc] hover:text-[#2a7d6e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] transition-colors duration-100 cursor-pointer"
      >
        <Info size={12} />
      </button>

      {open && (
        <span
          id={tipId}
          role="tooltip"
          className={`absolute bottom-full z-50 mb-1.5 w-60 rounded-md border border-[#d6cfc4] bg-white px-2.5 py-2 text-left text-[11.5px] font-normal leading-relaxed text-[#2a2926] shadow-md pointer-events-none ${
            align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
