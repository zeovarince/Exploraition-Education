"use client";

import { useLayoutEffect, useRef } from "react";
import { Plus, X } from "lucide-react";

interface InlineAutoTextProps {
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  singleLine?: boolean;
  align?: "left" | "center";
}

/**
 * Teks sunting-langsung yang tampil menyatu seperti naskah cetak (PDF/Word) saat
 * diam, dan langsung dapat diketik ketika diklik tanpa kotak input yang mengganggu.
 * Pada mode cetak (@media print), elemen span statis ditampilkan agar pagination A4
 * tidak pernah terpotong.
 */
export function InlineAutoText({
  value,
  onChange,
  ariaLabel,
  placeholder = "Ketik di sini...",
  className = "",
  singleLine = false,
  align = "left",
}: InlineAutoTextProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(el.scrollHeight, 20)}px`;
  }, [value]);

  const alignClass = align === "center" ? "text-center" : "text-left";

  if (singleLine) {
    return (
      <>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={ariaLabel}
          placeholder={placeholder}
          className={`w-full bg-transparent border-0 p-0 -mx-1 px-1 rounded-[3px] text-inherit font-inherit leading-inherit ${alignClass} placeholder:text-[#9c968b] placeholder:italic hover:bg-[#f4f1ea]/80 focus:bg-[#faf8f4] focus:outline-none focus:ring-1 focus:ring-[#2a7d6e]/45 print:hidden ${className}`}
        />
        <span className={`hidden print:inline ${alignClass} ${className}`}>
          {value || "-"}
        </span>
      </>
    );
  }

  return (
    <>
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        placeholder={placeholder}
        className={`block w-full resize-none overflow-hidden bg-transparent border-0 p-0 -mx-1 px-1 rounded-[3px] text-inherit font-inherit leading-inherit ${alignClass} placeholder:text-[#9c968b] placeholder:italic hover:bg-[#f4f1ea]/80 focus:bg-[#faf8f4] focus:outline-none focus:ring-1 focus:ring-[#2a7d6e]/45 print:hidden ${className}`}
      />
      <span
        className={`hidden print:block whitespace-pre-wrap ${alignClass} ${className}`}
      >
        {value || "-"}
      </span>
    </>
  );
}

interface InlineFieldRowProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

export function InlineFieldRow({
  label,
  value,
  onChange,
  placeholder,
}: InlineFieldRowProps) {
  return (
    <div className="grid grid-cols-[132px_10px_1fr] items-baseline gap-y-0.5 leading-relaxed">
      <span className="font-semibold text-[#1a1917]">{label}</span>
      <span className="text-[#1a1917]">:</span>
      <InlineAutoText
        value={value}
        onChange={onChange}
        ariaLabel={label}
        placeholder={placeholder || `Isi ${label.toLowerCase()}`}
        singleLine
      />
    </div>
  );
}

interface InlineBulletListProps {
  items: string[];
  onChange: (next: string[]) => void;
  ariaLabelPrefix: string;
  addLabel?: string;
  placeholder?: string;
  itemClassName?: string;
}

export function InlineBulletList({
  items,
  onChange,
  ariaLabelPrefix,
  addLabel = "Tambah butir",
  placeholder = "Tulis butir baru...",
  itemClassName = "",
}: InlineBulletListProps) {
  const safeItems = items || [];

  const handleUpdate = (index: number, nextValue: string) => {
    const next = [...safeItems];
    next[index] = nextValue;
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(safeItems.filter((_, i) => i !== index));
  };

  const handleAdd = () => {
    onChange([...safeItems, ""]);
  };

  return (
    <div>
      <ul className="list-disc pl-5 space-y-1">
        {safeItems.map((item, idx) => (
          <li key={idx} className={`group/item relative pr-6 ${itemClassName}`}>
            <InlineAutoText
              value={item}
              onChange={(val) => handleUpdate(idx, val)}
              ariaLabel={`${ariaLabelPrefix} ${idx + 1}`}
              placeholder={placeholder}
            />
            {safeItems.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Hapus ${ariaLabelPrefix} ${idx + 1}`}
                title="Hapus butir"
                className="absolute right-0 top-0.5 flex h-5 w-5 items-center justify-center rounded text-[#8d877c] opacity-0 hover:bg-[#f2ebe0] hover:text-[#b44332] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] group-hover/item:opacity-100 group-focus-within/item:opacity-100 print:hidden cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={handleAdd}
        className="mt-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#6b6862] hover:bg-[#f4f1ea] hover:text-[#2a7d6e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 print:hidden cursor-pointer"
      >
        <Plus size={12} />
        <span>{addLabel}</span>
      </button>
    </div>
  );
}
