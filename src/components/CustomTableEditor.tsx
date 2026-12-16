"use client";

import React, { useState } from "react";
import {
  Plus,
  Minus,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Combine,
  Split,
  ArrowRightToLine,
  ArrowDownToLine,
  Palette,
  Type,
  SquareDashedMousePointer,
} from "lucide-react";
import {
  CustomTableCell,
  CustomTableData,
  ProcurementItem,
} from "@/types/procurement";
import { formatRupiah } from "@/lib/format";
import { stripHtmlToText } from "@/lib/richText";
import RichTextEditable from "./RichTextEditable";

export interface TableSelectionState {
  anchor: { r: number; c: number };
  focus: { r: number; c: number };
  rangePickMode: boolean;
}

interface CustomTableSharedProps {
  value: CustomTableData;
  onChange: (next: CustomTableData) => void;
  selection: TableSelectionState;
  onSelectionChange: React.Dispatch<React.SetStateAction<TableSelectionState>>;
}

interface CustomTableEditorProps {
  value: CustomTableData;
  onChange: (next: CustomTableData) => void;
  paperScale?: number;
}

const BG_PRESETS = [
  { label: "Putih", color: "#ffffff" },
  { label: "Krem", color: "#f5efe6" },
  { label: "Abu", color: "#f1f5f9" },
  { label: "Hijau", color: "#e7f3ec" },
  { label: "Biru", color: "#e8f1fb" },
  { label: "Kuning", color: "#fef7dc" },
  { label: "Merah", color: "#fde8e8" },
];

const TEXT_PRESETS = [
  { label: "Hitam", color: "#0f172a" },
  { label: "Coklat", color: "#5c3e2e" },
  { label: "Hijau", color: "#166534" },
  { label: "Biru", color: "#1d4ed8" },
  { label: "Merah", color: "#b91c1c" },
  { label: "Putih", color: "#ffffff" },
];

export function createCustomTableFromStandard(
  items: ProcurementItem[],
  _purpose: string,
  _showPurpose: boolean,
  totalAmount: number,
  existingCustom?: CustomTableData | null
): CustomTableData {
  const validItems =
    items.length > 0
      ? items
      : [
          {
            id: "1",
            name: "",
            quantity: 1,
            unit: "paket",
            estimatedPrice: 0,
          },
        ];

  const colWidths = [8, 42, 14, 18, 18];

  const headerRow: CustomTableCell[] = [
    { text: "NO", bold: true, align: "center", bgColor: "#f8fafc" },
    { text: "Deskripsi", bold: true, align: "center", bgColor: "#f8fafc" },
    { text: "QTY", bold: true, align: "center", bgColor: "#f8fafc" },
    { text: "HARGA", bold: true, align: "center", bgColor: "#f8fafc" },
    { text: "TOTAL HARGA", bold: true, align: "center", bgColor: "#f8fafc" },
  ];

  const itemRows: CustomTableCell[][] = validItems.map((item, idx) => [
    { text: String(idx + 1), bold: true, align: "center" },
    { text: item.name || "", align: "left" },
    {
      text: `${item.quantity} ${item.unit}`,
      bold: true,
      align: "center",
    },
    { text: formatRupiah(item.estimatedPrice), bold: true, align: "center" },
    {
      text: formatRupiah(item.quantity * item.estimatedPrice),
      bold: true,
      align: "center",
    },
  ]);

  const totalRow: CustomTableCell[] = [
    { text: "TOTAL", bold: true, align: "center", colSpan: 4 },
    { text: "", hidden: true },
    { text: "", hidden: true },
    { text: "", hidden: true },
    { text: formatRupiah(totalAmount), bold: true, align: "center" },
  ];

  const rows = [headerRow, ...itemRows, totalRow];
  const preservedWidths =
    existingCustom && existingCustom.colWidths.length === colWidths.length
      ? existingCustom.colWidths
      : colWidths;
  return {
    colWidths: preservedWidths,
    rowHeights: rows.map((_, i) => (i === 0 ? 34 : 28)),
    rows,
  };
}

export function extractStandardFromCustomTable(
  ct: CustomTableData,
  existingItems: ProcurementItem[],
  fallbackPurpose: string
): {
  items: ProcurementItem[];
  purpose: string;
  totalAmount: number;
} {
  const rows = ct.rows ?? [];
  const parsedItems: ProcurementItem[] = [];
  let extractedPurpose = fallbackPurpose;
  let explicitTotal = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;

    const col0 = stripHtmlToText(row[0]?.text ?? "");
    if (/^total$/i.test(col0)) {
      // Check col 4 or last non-hidden numeric cell for explicit total
      const totalCandidate = stripHtmlToText(
        row[4]?.text ?? row[row.length - 1]?.text ?? ""
      );
      const digits = totalCandidate.replace(/[^\d]/g, "");
      if (digits) explicitTotal = Number(digits);
      continue;
    }

    // Standard-like row mapping: col1=name, col2=qty+unit, col3=price, col5=purpose
    if (row.length >= 4 && !row[1]?.hidden) {
      const name = stripHtmlToText(row[1]?.text ?? "");
      const qtyRaw = stripHtmlToText(row[2]?.text ?? "");
      const qtyMatch = qtyRaw.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
      const quantity = qtyMatch
        ? Math.max(1, Math.round(Number(qtyMatch[1].replace(",", "."))))
        : 1;
      const unit = qtyMatch && qtyMatch[2].trim() ? qtyMatch[2].trim() : "pcs";

      const priceDigits = stripHtmlToText(row[3]?.text ?? "").replace(
        /[^\d]/g,
        ""
      );
      const estimatedPrice = priceDigits ? Number(priceDigits) : 0;

      if (row[5] && !row[5].hidden && stripHtmlToText(row[5].text)) {
        extractedPurpose = stripHtmlToText(row[5].text);
      }

      if (name || estimatedPrice > 0) {
        parsedItems.push({
          id: existingItems[parsedItems.length]?.id ?? crypto.randomUUID(),
          name,
          quantity,
          unit,
          estimatedPrice,
        });
      }
    }
  }

  const computedTotal = parsedItems.reduce(
    (sum, item) => sum + item.quantity * item.estimatedPrice,
    0
  );

  return {
    items: parsedItems,
    purpose: extractedPurpose,
    totalAmount: computedTotal > 0 ? computedTotal : explicitTotal,
  };
}

function normalizeWidths(widths: number[]): number[] {
  const sum = widths.reduce((a, b) => a + b, 0);
  if (sum <= 0) return widths.map(() => Number((100 / widths.length).toFixed(2)));
  return widths.map((w) => Number(((w / sum) * 100).toFixed(2)));
}

export function CustomTableToolbar({
  value,
  onChange,
  selection,
  onSelectionChange,
}: CustomTableSharedProps) {
  const { anchor, focus, rangePickMode } = selection;

  const rowCount = value.rows.length;
  const colCount = value.colWidths.length;

  const safeAnchor = {
    r: Math.min(anchor.r, rowCount - 1),
    c: Math.min(anchor.c, colCount - 1),
  };
  const safeFocus = {
    r: Math.min(focus.r, rowCount - 1),
    c: Math.min(focus.c, colCount - 1),
  };

  const minR = Math.min(safeAnchor.r, safeFocus.r);
  const maxR = Math.max(safeAnchor.r, safeFocus.r);
  const minC = Math.min(safeAnchor.c, safeFocus.c);
  const maxC = Math.max(safeAnchor.c, safeFocus.c);

  const activeCell =
    value.rows[safeAnchor.r]?.[safeAnchor.c] ?? { text: "" };

  const setAnchor = (next: { r: number; c: number }) =>
    onSelectionChange((prev) => ({ ...prev, anchor: next }));
  const setFocus = (next: { r: number; c: number }) =>
    onSelectionChange((prev) => ({ ...prev, focus: next }));
  const setRangePickMode = (updater: boolean | ((p: boolean) => boolean)) =>
    onSelectionChange((prev) => ({
      ...prev,
      rangePickMode:
        typeof updater === "function" ? updater(prev.rangePickMode) : updater,
    }));

  const applyToSelected = (
    updater: (cell: CustomTableCell) => CustomTableCell
  ) => {
    const nextRows = value.rows.map((row, ri) =>
      row.map((cell, ci) => {
        if (ri >= minR && ri <= maxR && ci >= minC && ci <= maxC && !cell.hidden) {
          return updater(cell);
        }
        return cell;
      })
    );
    onChange({ ...value, rows: nextRows });
  };

  const unmergeAllOverlapping = (rows: CustomTableCell[][]): CustomTableCell[][] => {
    return rows.map((row) =>
      row.map((cell) => ({
        ...cell,
        colSpan: undefined,
        rowSpan: undefined,
        hidden: false,
      }))
    );
  };

  const mergeRange = (r1: number, c1: number, r2: number, c2: number) => {
    if (r1 === r2 && c1 === c2) return;
    if (r2 >= rowCount || c2 >= colCount) return;

    const mergedTexts: string[] = [];
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const cell = value.rows[r]?.[c];
        if (cell && !cell.hidden && cell.text.trim()) {
          mergedTexts.push(cell.text.trim());
        }
      }
    }

    const nextRows = value.rows.map((row, r) =>
      row.map((cell, c) => {
        if (r < r1 || r > r2 || c < c1 || c > c2) return cell;
        if (r === r1 && c === c1) {
          return {
            ...cell,
            text: mergedTexts.join(" "),
            colSpan: c2 - c1 + 1,
            rowSpan: r2 - r1 + 1,
            hidden: false,
          };
        }
        return {
          ...cell,
          text: "",
          colSpan: undefined,
          rowSpan: undefined,
          hidden: true,
        };
      })
    );

    onChange({ ...value, rows: nextRows });
    setAnchor({ r: r1, c: c1 });
    setFocus({ r: r1, c: c1 });
  };

  const handleUnmerge = () => {
    const cs = activeCell.colSpan ?? 1;
    const rs = activeCell.rowSpan ?? 1;
    if (cs <= 1 && rs <= 1) return;

    const nextRows = value.rows.map((row, r) =>
      row.map((cell, c) => {
        if (
          r >= safeAnchor.r &&
          r < safeAnchor.r + rs &&
          c >= safeAnchor.c &&
          c < safeAnchor.c + cs
        ) {
          return {
            ...cell,
            colSpan: undefined,
            rowSpan: undefined,
            hidden: false,
          };
        }
        return cell;
      })
    );
    onChange({ ...value, rows: nextRows });
  };

  const handleAddRow = () => {
    const insertAt = maxR + 1;
    const newRow: CustomTableCell[] = Array.from({ length: colCount }, () => ({
      text: "",
      align: "left",
    }));
    const nextRows = [...value.rows];
    nextRows.splice(insertAt, 0, newRow);
    const nextHeights = [...(value.rowHeights ?? value.rows.map(() => 28))];
    nextHeights.splice(insertAt, 0, 28);
    onChange({ ...value, rows: nextRows, rowHeights: nextHeights });
  };

  const handleDeleteRow = () => {
    if (rowCount <= 1) return;
    // Reset merges safely if deleting a row that participates in rowSpan
    const hasMerge = value.rows.some((row) =>
      row.some((c) => (c.rowSpan ?? 1) > 1 || c.hidden)
    );
    const baseRows = hasMerge ? unmergeAllOverlapping(value.rows) : value.rows;
    const nextRows = baseRows.filter((_, idx) => idx !== safeAnchor.r);
    const nextHeights = (value.rowHeights ?? baseRows.map(() => 28)).filter(
      (_, idx) => idx !== safeAnchor.r
    );
    onChange({ ...value, rows: nextRows, rowHeights: nextHeights });
    setAnchor({ r: Math.max(0, safeAnchor.r - 1), c: safeAnchor.c });
    setFocus({ r: Math.max(0, safeAnchor.r - 1), c: safeAnchor.c });
  };

  const handleAddCol = () => {
    const insertAt = maxC + 1;
    const nextRows = value.rows.map((row, ri) => {
      const nextRow = [...row];
      nextRow.splice(insertAt, 0, {
        text: ri === 0 ? `Kolom ${colCount + 1}` : "",
        bold: ri === 0,
        align: "center",
        bgColor: ri === 0 ? "#f8fafc" : undefined,
      });
      return nextRow;
    });
    const nextWidths = [...value.colWidths];
    nextWidths.splice(insertAt, 0, 14);
    onChange({
      ...value,
      colWidths: normalizeWidths(nextWidths),
      rows: nextRows,
    });
  };

  const handleDeleteCol = () => {
    if (colCount <= 1) return;
    const hasMerge = value.rows.some((row) =>
      row.some((c) => (c.colSpan ?? 1) > 1 || c.hidden)
    );
    const baseRows = hasMerge ? unmergeAllOverlapping(value.rows) : value.rows;
    const nextRows = baseRows.map((row) =>
      row.filter((_, ci) => ci !== safeAnchor.c)
    );
    const nextWidths = normalizeWidths(
      value.colWidths.filter((_, ci) => ci !== safeAnchor.c)
    );
    onChange({ ...value, colWidths: nextWidths, rows: nextRows });
    setAnchor({ r: safeAnchor.r, c: Math.max(0, safeAnchor.c - 1) });
    setFocus({ r: safeAnchor.r, c: Math.max(0, safeAnchor.c - 1) });
  };

  const adjustColWidth = (colIdx: number, deltaPct: number) => {
    if (colCount < 2) return;
    const neighborIdx = colIdx < colCount - 1 ? colIdx + 1 : colIdx - 1;
    const next = [...value.colWidths];
    const proposed = next[colIdx] + deltaPct;
    const neighbor = next[neighborIdx] - deltaPct;
    if (proposed < 5 || neighbor < 5) return;
    next[colIdx] = Number(proposed.toFixed(1));
    next[neighborIdx] = Number(neighbor.toFixed(1));
    onChange({ ...value, colWidths: next });
  };

  const adjustRowHeight = (rowIdx: number, deltaPx: number) => {
    const currentHeights = value.rowHeights ?? value.rows.map(() => 28);
    const next = currentHeights.map((h, i) =>
      i === rowIdx ? Math.max(20, Math.min(240, h + deltaPx)) : h
    );
    onChange({ ...value, rowHeights: next });
  };

  const activeColWidth = value.colWidths[safeAnchor.c] ?? 20;
  const activeRowHeight = value.rowHeights?.[safeAnchor.r] ?? 28;
  const canMergeRange = maxR > minR || maxC > minC;
  const canUnmerge =
    (activeCell.colSpan ?? 1) > 1 || (activeCell.rowSpan ?? 1) > 1;

  return (
    <div className="flex flex-wrap items-center gap-1.5 font-sans text-[11px] text-stone-700">
        {/* Rows & Columns */}
        <div className="flex items-center gap-1 rounded-lg border border-[#e5dccf] bg-white px-1.5 py-1">
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-50"
            title="Tambah Baris di Bawah"
          >
            <Plus className="h-3 w-3" />
            Baris
          </button>
          <button
            type="button"
            onClick={handleDeleteRow}
            disabled={rowCount <= 1}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
            title="Hapus Baris Terpilih"
          >
            <Minus className="h-3 w-3" />
            Baris
          </button>
          <div className="mx-0.5 h-3.5 w-px bg-stone-200" />
          <button
            type="button"
            onClick={handleAddCol}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-50"
            title="Tambah Kolom di Kanan"
          >
            <Plus className="h-3 w-3" />
            Kolom
          </button>
          <button
            type="button"
            onClick={handleDeleteCol}
            disabled={colCount <= 1}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
            title="Hapus Kolom Terpilih"
          >
            <Minus className="h-3 w-3" />
            Kolom
          </button>
        </div>

        {/* Merge / Unmerge */}
        <div className="flex items-center gap-1 rounded-lg border border-[#e5dccf] bg-white px-1.5 py-1">
          <button
            type="button"
            onClick={() => setRangePickMode((p) => !p)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${
              rangePickMode
                ? "bg-amber-100 text-amber-900"
                : "text-stone-700 hover:bg-stone-100"
            }`}
            title="Klik lalu klik sel tujuan untuk memilih rentang (atau gunakan Shift+Klik)"
          >
            <SquareDashedMousePointer className="h-3 w-3" />
            {rangePickMode ? "Klik Sel Tujuan..." : "Pilih Rentang"}
          </button>
          <button
            type="button"
            disabled={!canMergeRange}
            onClick={() => mergeRange(minR, minC, maxR, maxC)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-[#5c3e2e] hover:bg-[#f2ece4] disabled:opacity-40"
            title="Gabungkan sel yang dipilih"
          >
            <Combine className="h-3 w-3" />
            Merge
          </button>
          <button
            type="button"
            disabled={safeAnchor.c + (activeCell.colSpan ?? 1) >= colCount}
            onClick={() =>
              mergeRange(
                safeAnchor.r,
                safeAnchor.c,
                safeAnchor.r + (activeCell.rowSpan ?? 1) - 1,
                safeAnchor.c + (activeCell.colSpan ?? 1)
              )
            }
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
            title="Gabung 1 sel ke kanan"
          >
            <ArrowRightToLine className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={safeAnchor.r + (activeCell.rowSpan ?? 1) >= rowCount}
            onClick={() =>
              mergeRange(
                safeAnchor.r,
                safeAnchor.c,
                safeAnchor.r + (activeCell.rowSpan ?? 1),
                safeAnchor.c + (activeCell.colSpan ?? 1) - 1
              )
            }
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
            title="Gabung 1 sel ke bawah"
          >
            <ArrowDownToLine className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={!canUnmerge}
            onClick={handleUnmerge}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
            title="Pisah Sel (Unmerge)"
          >
            <Split className="h-3 w-3" />
            Pisah
          </button>
        </div>

        {/* Bold / Italic / Align */}
        <div className="flex items-center gap-0.5 rounded-lg border border-[#e5dccf] bg-white px-1 py-1">
          <button
            type="button"
            onClick={() =>
              applyToSelected((c) => ({ ...c, bold: !activeCell.bold }))
            }
            className={`rounded p-1 ${
              activeCell.bold
                ? "bg-[#7c5843] text-white"
                : "text-stone-700 hover:bg-stone-100"
            }`}
            title="Tebal"
          >
            <Bold className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() =>
              applyToSelected((c) => ({ ...c, italic: !activeCell.italic }))
            }
            className={`rounded p-1 ${
              activeCell.italic
                ? "bg-[#7c5843] text-white"
                : "text-stone-700 hover:bg-stone-100"
            }`}
            title="Miring"
          >
            <Italic className="h-3 w-3" />
          </button>
          <div className="mx-0.5 h-3.5 w-px bg-stone-200" />
          <button
            type="button"
            onClick={() => applyToSelected((c) => ({ ...c, align: "left" }))}
            className={`rounded p-1 ${
              (activeCell.align ?? "left") === "left"
                ? "bg-stone-200 text-stone-900"
                : "text-stone-600 hover:bg-stone-100"
            }`}
            title="Rata Kiri"
          >
            <AlignLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => applyToSelected((c) => ({ ...c, align: "center" }))}
            className={`rounded p-1 ${
              activeCell.align === "center"
                ? "bg-stone-200 text-stone-900"
                : "text-stone-600 hover:bg-stone-100"
            }`}
            title="Rata Tengah"
          >
            <AlignCenter className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => applyToSelected((c) => ({ ...c, align: "right" }))}
            className={`rounded p-1 ${
              activeCell.align === "right"
                ? "bg-stone-200 text-stone-900"
                : "text-stone-600 hover:bg-stone-100"
            }`}
            title="Rata Kanan"
          >
            <AlignRight className="h-3 w-3" />
          </button>
        </div>

        {/* Cell Size Controls */}
        <div className="flex items-center gap-1.5 rounded-lg border border-[#e5dccf] bg-white px-2 py-1">
          <span className="text-[10px] font-semibold text-stone-500">
            Lebar K{safeAnchor.c + 1}:
          </span>
          <button
            type="button"
            onClick={() => adjustColWidth(safeAnchor.c, -2)}
            className="rounded bg-stone-100 px-1.5 font-bold hover:bg-stone-200"
          >
            -
          </button>
          <span className="min-w-[32px] text-center font-mono text-[10px]">
            {Math.round(activeColWidth)}%
          </span>
          <button
            type="button"
            onClick={() => adjustColWidth(safeAnchor.c, 2)}
            className="rounded bg-stone-100 px-1.5 font-bold hover:bg-stone-200"
          >
            +
          </button>

          <div className="mx-0.5 h-3.5 w-px bg-stone-200" />
          <span className="text-[10px] font-semibold text-stone-500">
            Tinggi B{safeAnchor.r + 1}:
          </span>
          <button
            type="button"
            onClick={() => adjustRowHeight(safeAnchor.r, -6)}
            className="rounded bg-stone-100 px-1.5 font-bold hover:bg-stone-200"
          >
            -
          </button>
          <span className="min-w-[34px] text-center font-mono text-[10px]">
            {activeRowHeight}px
          </span>
          <button
            type="button"
            onClick={() => adjustRowHeight(safeAnchor.r, 6)}
            className="rounded bg-stone-100 px-1.5 font-bold hover:bg-stone-200"
          >
            +
          </button>
        </div>

        {/* Background & Text Colors */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#e5dccf] bg-white px-2 py-1">
          <div className="flex items-center gap-1" title="Warna Latar Sel">
            <Palette className="h-3 w-3 text-stone-500" />
            {BG_PRESETS.map((p) => (
              <button
                key={p.color}
                type="button"
                onClick={() =>
                  applyToSelected((c) => ({ ...c, bgColor: p.color }))
                }
                className="h-4 w-4 rounded-full border border-stone-300 transition hover:scale-110"
                style={{ backgroundColor: p.color }}
                title={`Latar ${p.label}`}
              />
            ))}
            <input
              type="color"
              value={activeCell.bgColor || "#ffffff"}
              onChange={(e) =>
                applyToSelected((c) => ({ ...c, bgColor: e.target.value }))
              }
              className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
              title="Pilih Warna Latar Bebas"
            />
          </div>

          <div className="h-3.5 w-px bg-stone-200" />

          <div className="flex items-center gap-1" title="Warna Teks Sel">
            <Type className="h-3 w-3 text-stone-500" />
            {TEXT_PRESETS.map((p) => (
              <button
                key={p.color}
                type="button"
                onClick={() =>
                  applyToSelected((c) => ({ ...c, textColor: p.color }))
                }
                className="h-4 w-4 rounded-full border border-stone-300 transition hover:scale-110"
                style={{ backgroundColor: p.color }}
                title={`Teks ${p.label}`}
              />
            ))}
            <input
              type="color"
              value={activeCell.textColor || "#0f172a"}
              onChange={(e) =>
                applyToSelected((c) => ({ ...c, textColor: e.target.value }))
              }
              className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
              title="Pilih Warna Teks Bebas"
            />
          </div>
        </div>
    </div>
  );
}

export function CustomTableGrid({
  value,
  onChange,
  selection,
  onSelectionChange,
  paperScale = 1,
}: CustomTableSharedProps & { paperScale?: number }) {
  const { anchor, focus, rangePickMode } = selection;
  const rowCount = value.rows.length;
  const colCount = value.colWidths.length;

  const safeAnchor = {
    r: Math.min(anchor.r, rowCount - 1),
    c: Math.min(anchor.c, colCount - 1),
  };
  const safeFocus = {
    r: Math.min(focus.r, rowCount - 1),
    c: Math.min(focus.c, colCount - 1),
  };

  const minR = Math.min(safeAnchor.r, safeFocus.r);
  const maxR = Math.max(safeAnchor.r, safeFocus.r);
  const minC = Math.min(safeAnchor.c, safeFocus.c);
  const maxC = Math.max(safeAnchor.c, safeFocus.c);

  const handleCellSelect = (r: number, c: number, shiftKey: boolean) => {
    if (shiftKey || rangePickMode) {
      onSelectionChange((prev) => ({
        ...prev,
        focus: { r, c },
        rangePickMode: false,
      }));
    } else {
      onSelectionChange({
        anchor: { r, c },
        focus: { r, c },
        rangePickMode: false,
      });
    }
  };

  const updateCellText = (r: number, c: number, text: string) => {
    const nextRows = value.rows.map((row, ri) =>
      ri === r
        ? row.map((cell, ci) => (ci === c ? { ...cell, text } : cell))
        : row
    );
    onChange({ ...value, rows: nextRows });
  };

  const startColumnDrag = (colIdx: number, startX: number) => {
    if (colIdx >= colCount - 1) return;
    const initialWidths = [...value.colWidths];
    const tablePxWidth = 670 * paperScale;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const deltaPct = (dx / tablePxWidth) * 100;
      const wA = initialWidths[colIdx] + deltaPct;
      const wB = initialWidths[colIdx + 1] - deltaPct;
      if (wA < 5 || wB < 5) return;
      const next = [...initialWidths];
      next[colIdx] = Number(wA.toFixed(1));
      next[colIdx + 1] = Number(wB.toFixed(1));
      onChange({ ...value, colWidths: next });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <table
      className="w-full table-fixed border-collapse bg-white/90 text-[11px]"
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      <colgroup>
        {value.colWidths.map((w, ci) => (
          <col key={`colgroup-${ci}`} style={{ width: `${w}%` }} />
        ))}
      </colgroup>
      <tbody>
        {value.rows.map((row, ri) => {
          const minH = value.rowHeights?.[ri] ?? 28;
          return (
            <tr key={`ct-row-${ri}`} style={{ height: `${minH}px` }}>
              {row.map((cell, ci) => {
                if (cell.hidden) return null;
                const isSelected =
                  ri >= minR && ri <= maxR && ci >= minC && ci <= maxC;
                const textAlign = cell.align ?? "left";
                const colSpan = cell.colSpan ?? 1;
                const canResizeRight =
                  ri === 0 && ci + colSpan - 1 < colCount - 1;
                return (
                  <td
                    key={`ct-cell-${ri}-${ci}`}
                    colSpan={cell.colSpan}
                    rowSpan={cell.rowSpan}
                    onClick={(e) => handleCellSelect(ri, ci, e.shiftKey)}
                    style={{
                      backgroundColor: cell.bgColor || "transparent",
                      color: cell.textColor || "#0f172a",
                      textAlign,
                    }}
                    className={`relative border border-slate-800 p-1 align-middle transition ${
                      isSelected
                        ? "ring-2 ring-inset ring-amber-500"
                        : "hover:ring-1 hover:ring-inset hover:ring-amber-300"
                    }`}
                  >
                    <RichTextEditable
                      value={cell.text}
                      onFocus={() => {
                        if (!rangePickMode) {
                          handleCellSelect(ri, ci, false);
                        }
                      }}
                      onChange={(html) => updateCellText(ri, ci, html)}
                      className={`min-h-[1.3em]! px-0.5! py-0.5! leading-snug ${
                        cell.bold ? "font-bold" : "font-normal"
                      } ${cell.italic ? "italic" : ""}`}
                    />
                    {canResizeRight && (
                      <div
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startColumnDrag(ci + colSpan - 1, e.clientX);
                        }}
                        className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize hover:bg-amber-400/60"
                        title="Geser untuk ubah lebar kolom"
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function CustomTableEditor({
  value,
  onChange,
  paperScale = 1,
}: CustomTableEditorProps) {
  const [selection, setSelection] = useState<TableSelectionState>({
    anchor: { r: 0, c: 0 },
    focus: { r: 0, c: 0 },
    rangePickMode: false,
  });

  return (
    <div className="space-y-2 font-sans">
      <div className="rounded-xl border border-[#d9cfc2] bg-[#faf7f2] p-2">
        <CustomTableToolbar
          value={value}
          onChange={onChange}
          selection={selection}
          onSelectionChange={setSelection}
        />
      </div>
      <CustomTableGrid
        value={value}
        onChange={onChange}
        selection={selection}
        onSelectionChange={setSelection}
        paperScale={paperScale}
      />
    </div>
  );
}
