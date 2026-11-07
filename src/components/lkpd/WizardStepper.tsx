"use client";

import { Check } from "lucide-react";

const LABELS = ["Sumber", "Identitas", "Generate"];

export default function WizardStepper({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-7">
      {LABELS.map((label, index) => {
        const number = index + 1;
        const done = number < step;
        const current = number === step;

        return (
          <div key={label} className="flex items-center gap-2">
            <span
              className={`h-6 w-6 rounded-full grid place-items-center text-[11px] font-semibold transition-colors ${
                current
                  ? "bg-[#2a7d6e] text-white"
                  : done
                    ? "bg-[#e6f3f0] text-[#2a7d6e]"
                    : "bg-[#e8e1d3] text-[#908c84]"
              }`}
              aria-current={current ? "step" : undefined}
            >
              {done ? <Check size={13} /> : number}
            </span>
            <span
              className={`text-[13px] transition-colors ${
                current ? "text-[#1a1917] font-medium" : "text-[#908c84]"
              }`}
            >
              {label}
            </span>
            {index < LABELS.length - 1 && (
              <span className="w-8 h-px bg-[#e2dbd0] mx-1" />
            )}
          </div>
        );
      })}
    </div>
  );
}
