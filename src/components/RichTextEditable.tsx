"use client";

import React, { useEffect, useRef } from "react";
import { hasRichHtml, sanitizeRichHtml } from "@/lib/richText";

interface RichTextEditableProps {
  value: string;
  placeholder?: string;
  onChange: (html: string) => void;
  onFocus?: () => void;
  singleLine?: boolean;
  className?: string;
}

export default function RichTextEditable({
  value,
  placeholder,
  onChange,
  onFocus,
  singleLine = false,
  className = "",
}: RichTextEditableProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const lastHtmlRef = useRef<string>("");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value !== lastHtmlRef.current) {
      if (hasRichHtml(value)) {
        el.innerHTML = sanitizeRichHtml(value);
      } else {
        el.textContent = value;
      }
      lastHtmlRef.current = value;
    }
  }, [value]);

  const handleInput = () => {
    const el = ref.current;
    if (!el) return;
    const html = sanitizeRichHtml(el.innerHTML);
    lastHtmlRef.current = html;
    onChange(html);
  };

  return (
    <div className="relative">
      {!value && placeholder && (
        <span className="pointer-events-none absolute inset-0 text-slate-400 italic">
          {placeholder}
        </span>
      )}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onFocus={onFocus}
        onKeyDown={(e) => {
          if (singleLine && e.key === "Enter") {
            e.preventDefault();
          }
        }}
        onInput={handleInput}
        onBlur={handleInput}
        className={`${singleLine ? "min-h-[1.4em]" : "min-h-[2.4em]"} rounded px-1 py-0.5 outline-none transition hover:bg-amber-50/40 focus:bg-amber-50/60 focus:ring-1 focus:ring-amber-400/70 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 ${className}`}
      />
    </div>
  );
}
