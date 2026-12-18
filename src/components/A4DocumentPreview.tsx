"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Printer, X } from "lucide-react";
import {
  AttachmentItem,
  CustomTableCell,
  ProcurementRequest,
  RenderedAttachmentPage,
  SignatureLayoutMode,
  SignatureRecord,
  UserRole,
} from "@/types/procurement";
import { formatDateTime, formatLongDate, formatRupiah } from "@/lib/format";
import { hasRichHtml, sanitizeRichHtml, stripHtmlToText } from "@/lib/richText";
import {
  AdminConfig,
  AREA_MANAGER_ROLE_ID,
  DEFAULT_ADMIN_CONFIG,
  getRoleLabel,
} from "@/lib/adminConfig";
import {
  dataUrlToUint8Array,
  renderPdfBufferToImages,
} from "@/lib/pdfRenderer";

export interface DraftSignaturePreview {
  role: UserRole;
  signerName: string;
  dataUrl: string;
}

interface A4SheetProps {
  request: ProcurementRequest;
  draftSignature?: DraftSignaturePreview | null;
  attachmentPageCount?: number;
  adminConfig?: AdminConfig;
}

interface A4DocumentPreviewProps {
  request: ProcurementRequest;
  onClose: () => void;
  adminConfig?: AdminConfig;
}

// 210mm x 297mm at 96dpi
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;
const A4_PAGE_GAP_PX = 16;

// Usable content area inside 15mm margins + 10mm page header
const USABLE_WIDTH_MM = 180;
const USABLE_HEIGHT_MM = 252;
const BLOCK_CAPTION_MM = 0;
const BLOCK_GAP_MM = 5;

interface AttachmentVisualBlock {
  id: string;
  label: string;
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

function useResolvedAttachments(attachments: AttachmentItem[]) {
  const [fallbackPages, setFallbackPages] = useState<
    Record<string, RenderedAttachmentPage[]>
  >({});

  useEffect(() => {
    let cancelled = false;
    const missingPdfs = attachments.filter(
      (att) =>
        (att.type === "application/pdf" ||
          att.name.toLowerCase().endsWith(".pdf")) &&
        (!att.renderedPages || att.renderedPages.length === 0) &&
        att.dataUrl.startsWith("data:application/pdf") &&
        !fallbackPages[att.id]
    );

    if (missingPdfs.length === 0) return;

    (async () => {
      for (const att of missingPdfs) {
        try {
          const bytes = dataUrlToUint8Array(att.dataUrl);
          const pages = await renderPdfBufferToImages(bytes);
          if (!cancelled && pages.length > 0) {
            setFallbackPages((prev) => ({ ...prev, [att.id]: pages }));
          }
        } catch {
          // ignore invalid pdf dataUrl
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachments, fallbackPages]);

  return useMemo(
    () =>
      attachments.map((att) =>
        att.renderedPages && att.renderedPages.length > 0
          ? att
          : fallbackPages[att.id]
            ? { ...att, renderedPages: fallbackPages[att.id] }
            : att
      ),
    [attachments, fallbackPages]
  );
}

function buildAttachmentBlocks(
  attachments: AttachmentItem[]
): AttachmentVisualBlock[] {
  const blocks: AttachmentVisualBlock[] = [];

  attachments.forEach((att, attIdx) => {
    const isPdf =
      att.type === "application/pdf" ||
      att.name.toLowerCase().endsWith(".pdf");

    if (isPdf && att.renderedPages && att.renderedPages.length > 0) {
      att.renderedPages.forEach((page, pageIdx) => {
        const ratio = page.height / Math.max(1, page.width);
        const maxH = USABLE_HEIGHT_MM - BLOCK_CAPTION_MM;
        let wMm = USABLE_WIDTH_MM;
        let hMm = wMm * ratio;
        if (hMm > maxH) {
          hMm = maxH;
          wMm = hMm / ratio;
        }
        blocks.push({
          id: `${att.id}-p${pageIdx}`,
          label:
            att.renderedPages && att.renderedPages.length > 1
              ? `Lampiran #${attIdx + 1}: ${att.name} (Hal ${pageIdx + 1}/${att.renderedPages.length})`
              : `Lampiran #${attIdx + 1}: ${att.name}`,
          dataUrl: page.dataUrl,
          widthMm: wMm,
          heightMm: hMm,
        });
      });
    } else if (!isPdf) {
      const pxW = att.width || 1000;
      const pxH = att.height || 750;
      const ratio = pxH / Math.max(1, pxW);
      // Scale small screenshots/images naturally (~120dpi = 4.72px/mm), cap at full usable width
      let wMm = Math.min(USABLE_WIDTH_MM, Math.max(70, pxW / 4.72));
      let hMm = wMm * ratio;
      const maxH = USABLE_HEIGHT_MM - BLOCK_CAPTION_MM;
      if (hMm > maxH) {
        hMm = maxH;
        wMm = hMm / ratio;
      }
      blocks.push({
        id: att.id,
        label: `Lampiran #${attIdx + 1}: ${att.name}`,
        dataUrl: att.dataUrl,
        widthMm: wMm,
        heightMm: hMm,
      });
    }
  });

  return blocks;
}

function packAttachmentPages(
  attachments: AttachmentItem[]
): AttachmentVisualBlock[][] {
  const blocks = buildAttachmentBlocks(attachments);
  if (blocks.length === 0) return [];

  const pages: AttachmentVisualBlock[][] = [];
  let currentPage: AttachmentVisualBlock[] = [];
  let usedHeightMm = 0;

  for (const block of blocks) {
    const neededMm =
      block.heightMm +
      BLOCK_CAPTION_MM +
      (currentPage.length > 0 ? BLOCK_GAP_MM : 0);

    if (
      currentPage.length > 0 &&
      usedHeightMm + neededMm > USABLE_HEIGHT_MM
    ) {
      pages.push(currentPage);
      currentPage = [block];
      usedHeightMm = block.heightMm + BLOCK_CAPTION_MM;
    } else {
      currentPage.push(block);
      usedHeightMm += neededMm;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

function LetterSignatureSlot({
  heading,
  defaultName,
  roleSubtitle,
  signature,
  isDraft = false,
  hideHeading = false,
  isExternal = false,
  className = "",
}: {
  heading?: string;
  defaultName: string;
  roleSubtitle: string;
  signature?: SignatureRecord;
  isDraft?: boolean;
  hideHeading?: boolean;
  isExternal?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`relative flex flex-col items-center text-center ${
        isDraft
          ? "rounded-lg border border-dashed border-blue-400 bg-blue-50/40 px-2 py-1.5"
          : ""
      } ${className}`}
    >
      {!hideHeading && heading && (
        <p className="text-[11px] font-bold text-slate-900">{heading}</p>
      )}
      <div className="my-1 flex h-[17mm] w-[38mm] max-w-full items-center justify-center px-1">
        {(!signature || !signature.dataUrl) && (
          <span className="text-[9px] italic text-slate-300">
            {isExternal ? "" : "(Belum TTD)"}
          </span>
        )}
      </div>
      <p className="text-[11px] font-bold underline text-slate-900">
        {signature ? signature.signerName : defaultName}
      </p>
      <p className="text-[10.5px] text-slate-800">{roleSubtitle}</p>
      {signature?.signedAt && (
        <p className="mt-0.5 font-sans text-[8.5px] text-slate-500/70">
          {formatDateTime(signature.signedAt)}
        </p>
      )}
      {signature && signature.dataUrl && (
        <div className="pointer-events-none absolute inset-x-0 top-2 bottom-1 z-10 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={signature.dataUrl}
            alt={`TTD ${roleSubtitle}`}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      )}
    </div>
  );
}

interface LetterPageSlice {
  startIdx: number;
  items: (ProcurementRequest["items"][number] | null)[];
  customRows?: CustomTableCell[][];
  customRowStartIdx?: number;
  isFirst: boolean;
  isLast: boolean;
}

const LETTER_USABLE_HEIGHT_PX = 878;

function getGridColsFromLayout(layout?: SignatureLayoutMode): number | null {
  switch (layout) {
    case "1x2":
    case "2x2":
      return 2;
    case "1x3":
    case "2x3":
      return 3;
    case "1x4":
    case "2x4":
      return 4;
    default:
      return null;
  }
}

function getGridClassFromLayout(layout?: SignatureLayoutMode): string | null {
  const cols = getGridColsFromLayout(layout);
  if (cols === 2) return "w-[45%] min-w-[140px]";
  if (cols === 3) return "w-[30%] min-w-[130px]";
  if (cols === 4) return "w-[22%] min-w-[120px]";
  return null;
}

function estimateItemRowHeight(
  item: ProcurementRequest["items"][number] | null,
  showPurpose: boolean
): number {
  if (!item) return 30;
  const charsPerLine = showPurpose ? 26 : 44;
  const lines = Math.max(1, Math.ceil((item.name?.length ?? 0) / charsPerLine));
  return lines * 16 + 14;
}

function paginateLetterPages(request: ProcurementRequest): LetterPageSlice[] {
  const showPurpose = false;
  const minRows = Math.max(1, request.items.length);
  const displayRows: (ProcurementRequest["items"][number] | null)[] =
    Array.from({ length: minRows }, (_, idx) => request.items[idx] ?? null);

  const introText =
    stripHtmlToText(request.introParagraph) ||
    `Sehubungan dengan ${stripHtmlToText(request.title)}, kami mengajukan dana sebesar Rp 000.000.000 untuk ${request.purpose}.`;
  const introLines = Math.max(1, Math.ceil(introText.length / 84));
  const firstPageBaseHeader = 185 + introLines * 18;
  const firstPageHeaderHeight = firstPageBaseHeader + 42;
  const continuationHeaderHeight = 24 + 42;

  const closingText =
    stripHtmlToText(request.closingParagraph) ||
    `Demikian pengajuan dana ini kami sampaikan. Kami mohon persetujuan Bapak agar ${stripHtmlToText(request.title)} dapat diproses. Atas perhatian dan persetujuannya, kami mengucapkan terima kasih.`;
  const closingLines = Math.max(1, Math.ceil(closingText.length / 84));

  const totalSigners =
    2 +
    (request.mengetahuiSlots?.length ?? 0) +
    (request.externalSigners?.length ?? 0);
  const layoutCols = getGridColsFromLayout(request.signatureLayout);
  const signatureRows = layoutCols
    ? Math.max(1, Math.ceil(totalSigners / layoutCols))
    : totalSigners >= 5
      ? 2
      : 1;
  const statusBannerHeight =
    (request.status === "REJECTED" && request.rejectionReason) ||
    request.status === "CANCELLED"
      ? 48
      : 0;

  const lastPageFooterHeight =
    34 + statusBannerHeight + 16 + closingLines * 18 + signatureRows * 118 + 16;

  // Custom Table pagination (does not have separate thead or extra TOTAL row)
  if (request.customTable) {
    const ct = request.customTable;
    const ctHeaderH = firstPageBaseHeader;
    const ctContHeaderH = 24;
    const ctFooterH =
      statusBannerHeight + 16 + closingLines * 18 + signatureRows * 118 + 16;

    const ctRowHeights = ct.rows.map((row, ri) => {
      const baseH = ct.rowHeights?.[ri] ?? 28;
      const maxTextLines = row.reduce((mx, cell, ci) => {
        if (cell.hidden) return mx;
        const span = cell.colSpan ?? 1;
        let widthPct = 0;
        for (let k = 0; k < span; k++) {
          widthPct += ct.colWidths[ci + k] ?? 15;
        }
        const charsPerLine = Math.max(10, Math.round((widthPct / 100) * 86));
        const plain = stripHtmlToText(cell.text);
        const lines = plain
          ? plain.split("\n").reduce((acc, ln) => {
              return acc + Math.max(1, Math.ceil(ln.length / charsPerLine));
            }, 0)
          : 1;
        return Math.max(mx, lines);
      }, 1);
      return Math.max(baseH, maxTextLines * 16 + 10);
    });
    const totalCtHeight = ctRowHeights.reduce((s, h) => s + h, 0);

    if (ctHeaderH + totalCtHeight + ctFooterH <= LETTER_USABLE_HEIGHT_PX) {
      return [
        {
          startIdx: 0,
          items: [],
          customRows: ct.rows,
          customRowStartIdx: 0,
          isFirst: true,
          isLast: true,
        },
      ];
    }

    // If custom table fits on page 1 without footer, put table on page 1 and footer on page 2
    if (ctHeaderH + totalCtHeight <= LETTER_USABLE_HEIGHT_PX) {
      return [
        {
          startIdx: 0,
          items: [],
          customRows: ct.rows,
          customRowStartIdx: 0,
          isFirst: true,
          isLast: false,
        },
        {
          startIdx: 0,
          items: [],
          customRows: [],
          customRowStartIdx: ct.rows.length,
          isFirst: false,
          isLast: true,
        },
      ];
    }

    // Split custom rows across pages
    const ctPages: { rows: CustomTableCell[][]; startIdx: number }[] = [];
    let cCursor = 0;
    while (cCursor < ct.rows.length) {
      const isFirst = ctPages.length === 0;
      const headerH = isFirst ? ctHeaderH : ctContHeaderH;
      const budget = Math.max(100, LETTER_USABLE_HEIGHT_PX - headerH);
      const start = cCursor;
      const sliceRows: CustomTableCell[][] = [];
      let used = 0;
      while (cCursor < ct.rows.length) {
        const h = ctRowHeights[cCursor];
        if (sliceRows.length > 0 && used + h > budget) break;
        sliceRows.push(ct.rows[cCursor]);
        used += h;
        cCursor++;
      }
      ctPages.push({ rows: sliceRows, startIdx: start });
    }

    const lastCt = ctPages[ctPages.length - 1];
    const lastCtHeader = ctPages.length === 1 ? ctHeaderH : ctContHeaderH;
    const lastCtH = lastCt.rows.reduce(
      (s, _, i) => s + (ctRowHeights[lastCt.startIdx + i] ?? 28),
      0
    );
    if (lastCtHeader + lastCtH + ctFooterH > LETTER_USABLE_HEIGHT_PX) {
      ctPages.push({ rows: [], startIdx: ct.rows.length });
    }

    return ctPages.map((p, idx) => ({
      startIdx: 0,
      items: [],
      customRows: p.rows,
      customRowStartIdx: p.startIdx,
      isFirst: idx === 0,
      isLast: idx === ctPages.length - 1,
    }));
  }

  const rowHeights = displayRows.map((row) =>
    estimateItemRowHeight(row, showPurpose)
  );
  const totalItemsHeight = rowHeights.reduce((sum, h) => sum + h, 0);

  if (
    firstPageHeaderHeight + totalItemsHeight + lastPageFooterHeight <=
    LETTER_USABLE_HEIGHT_PX
  ) {
    return [
      {
        startIdx: 0,
        items: displayRows,
        isFirst: true,
        isLast: true,
      },
    ];
  }

  // Multi-page: pack items page by page
  const rawPages: {
    startIdx: number;
    items: (ProcurementRequest["items"][number] | null)[];
    heights: number[];
  }[] = [];

  let cursor = 0;
  while (cursor < displayRows.length) {
    const isFirst = rawPages.length === 0;
    const headerH = isFirst ? firstPageHeaderHeight : continuationHeaderHeight;
    const budget = Math.max(80, LETTER_USABLE_HEIGHT_PX - headerH);

    const pageItems: (ProcurementRequest["items"][number] | null)[] = [];
    const pageHeights: number[] = [];
    let used = 0;

    while (cursor < displayRows.length) {
      const h = rowHeights[cursor];
      if (pageItems.length > 0 && used + h > budget) break;
      pageItems.push(displayRows[cursor]);
      pageHeights.push(h);
      used += h;
      cursor++;
    }

    rawPages.push({
      startIdx: cursor - pageItems.length,
      items: pageItems,
      heights: pageHeights,
    });
  }

  // Ensure last page has enough room for TOTAL + closing + signatures
  const last = rawPages[rawPages.length - 1];
  const lastHeaderH =
    rawPages.length === 1 ? firstPageHeaderHeight : continuationHeaderHeight;
  const lastItemsH = last.heights.reduce((s, h) => s + h, 0);

  if (
    lastHeaderH + lastItemsH + lastPageFooterHeight >
    LETTER_USABLE_HEIGHT_PX
  ) {
    const movedItems: (ProcurementRequest["items"][number] | null)[] = [];
    let currentItemsH = lastItemsH;

    // Move trailing rows to a new final page so footer fits cleanly
    while (
      last.items.length > 1 &&
      lastHeaderH + currentItemsH + lastPageFooterHeight >
        LETTER_USABLE_HEIGHT_PX
    ) {
      const poppedItem = last.items.pop()!;
      const poppedH = last.heights.pop()!;
      movedItems.unshift(poppedItem);
      currentItemsH -= poppedH;
    }

    // If even 1 row + footer exceeds page 1, move at least 1 row to page 2
    if (movedItems.length === 0 && last.items.length > 1) {
      movedItems.unshift(last.items.pop()!);
      last.heights.pop();
    }

    if (movedItems.length > 0) {
      rawPages.push({
        startIdx: last.startIdx + last.items.length,
        items: movedItems,
        heights: [],
      });
    } else {
      // Single item/empty table couldn't fit with footer; put footer on a dedicated final page
      rawPages.push({
        startIdx: displayRows.length,
        items: [],
        heights: [],
      });
    }
  }

  return rawPages.map((p, idx) => ({
    startIdx: p.startIdx,
    items: p.items,
    isFirst: idx === 0,
    isLast: idx === rawPages.length - 1,
  }));
}

export function A4Sheet({
  request,
  draftSignature,
  attachmentPageCount = 0,
  adminConfig = DEFAULT_ADMIN_CONFIG,
}: A4SheetProps) {
  const getSignatureForRole = (
    role: UserRole,
    existing?: SignatureRecord
  ): { record?: SignatureRecord; isDraft: boolean } => {
    if (existing) return { record: existing, isDraft: false };
    if (draftSignature && draftSignature.role === role) {
      const label = getRoleLabel(role, adminConfig);
      return {
        record: {
          signerName: draftSignature.signerName || label,
          role,
          label,
          dataUrl: draftSignature.dataUrl,
          signedAt: new Date().toISOString(),
        },
        isDraft: true,
      };
    }
    return { record: undefined, isDraft: false };
  };

  const areaMgr = getSignatureForRole(
    AREA_MANAGER_ROLE_ID,
    request.areaManagerSignature
  );

  const mengetahuiSlots = request.mengetahuiSlots ?? [];
  const mengetahuiSystemSlots = mengetahuiSlots.filter(
    (s) => s.category !== "MENYETUJUI"
  );
  const menyetujuiSystemSlots = mengetahuiSlots.filter(
    (s) => s.category === "MENYETUJUI"
  );
  const externalSigners = request.externalSigners ?? [];
  const externalMengetahui = externalSigners.filter(
    (s) => s.category === "MENGETAHUI"
  );
  const externalMenyetujui = externalSigners.filter(
    (s) => s.category === "MENYETUJUI"
  );
  const hasMengetahuiGroup =
    mengetahuiSystemSlots.length > 0 || externalMengetahui.length > 0;
  const customSigGridClass = getGridClassFromLayout(request.signatureLayout);

  const showPurposeColumn = false;
  const letterPages = paginateLetterPages(request);

  return (
    <>
      {letterPages.map((slice, pageIdx) => (
        <div
          key={`letter-page-${pageIdx}`}
          className="a4-print-sheet relative h-[297mm] w-[210mm] origin-top-left overflow-hidden bg-white shadow-2xl"
          style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
        >
          {/* Full-bleed A4 Letterhead Background */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={adminConfig.letterheadDataUrl || "/images/kop-surat-a4.jpg"}
            alt="Kop Surat"
            className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
          />

          {/* Document Content Area */}
          <div className="relative z-10 flex h-full flex-col justify-between px-[16mm] pt-[41mm] pb-[22mm] text-[11.5px] leading-relaxed text-slate-900">
            <div className="space-y-3">
              {slice.isFirst ? (
                <>
                  {/* Date (Top Left) & Letter Header */}
                  <div className="space-y-0.5 font-bold">
                    <p className="text-left">
                      {request.city || "Balikpapan"},{" "}
                      {formatLongDate(request.letterDate || request.createdAt)}
                    </p>
                    <div className="mt-1 grid grid-cols-[68px_10px_1fr]">
                      <span>No</span>
                      <span>:</span>
                      <span>{request.requestNumber}</span>
                    </div>
                    <div className="grid grid-cols-[68px_10px_1fr]">
                      <span>Perihal</span>
                      <span>:</span>
                      {hasRichHtml(request.title) ? (
                        <span
                          dangerouslySetInnerHTML={{
                            __html: sanitizeRichHtml(request.title),
                          }}
                        />
                      ) : (
                        <span>{request.title}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-[68px_10px_1fr]">
                      <span>Lampiran</span>
                      <span>:</span>
                      <span>
                        {attachmentPageCount > 0
                          ? `${attachmentPageCount} lembar`
                          : "-"}
                      </span>
                    </div>
                  </div>

                  {/* Recipient */}
                  <div className="pt-1 leading-snug">
                    <p className="font-bold">Kepada Yth,</p>
                    {hasRichHtml(request.recipientName) ? (
                      <div
                        className="font-bold italic"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeRichHtml(request.recipientName),
                        }}
                      />
                    ) : (
                      <p className="font-bold italic">
                        {request.recipientName ||
                          `Bapak ${areaMgr.record?.signerName || "Eko Agung Suprobo"}`}
                      </p>
                    )}
                    {hasRichHtml(request.recipientTitle) ? (
                      <div
                        dangerouslySetInnerHTML={{
                          __html: sanitizeRichHtml(request.recipientTitle),
                        }}
                      />
                    ) : (
                      <p>
                        {request.recipientTitle ||
                          "Area Manager Kalimantan (A6)"}
                      </p>
                    )}
                    <p className="font-bold">Di tempat,</p>
                  </div>

                  {/* Opening */}
                  <div className="space-y-2 pt-1">
                    {hasRichHtml(request.openingGreeting) ? (
                      <div
                        className="font-bold"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeRichHtml(
                            request.openingGreeting || ""
                          ),
                        }}
                      />
                    ) : (
                      <p className="font-bold">
                        {request.openingGreeting || "Dengan Hormat,"}
                      </p>
                    )}
                    {request.introParagraph ? (
                      hasRichHtml(request.introParagraph) ? (
                        <div
                          className="text-justify [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeRichHtml(request.introParagraph),
                          }}
                        />
                      ) : (
                        <p className="whitespace-pre-line indent-8 text-justify">
                          {request.introParagraph}
                        </p>
                      )
                    ) : (
                      <p className="indent-8 text-justify">
                        Sehubungan dengan{" "}
                        <span className="font-bold">{request.title}</span>, kami
                        mengajukan dana sebesar{" "}
                        <span className="font-bold">
                          {formatRupiah(request.totalAmount)}
                        </span>{" "}
                        untuk {request.purpose}.
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between border-b border-slate-300 pb-1 text-[10px] font-semibold text-slate-600">
                  <span>
                    Lanjutan Pengajuan — No: {request.requestNumber} (
                    {request.title})
                  </span>
                  <span>
                    Halaman {pageIdx + 1} dari {letterPages.length}
                  </span>
                </div>
              )}

              {/* Custom Full Table OR Standard 5/6-Column Formal Table */}
              {request.customTable ? (
                slice.customRows &&
                slice.customRows.length > 0 && (
                  <table className="w-full table-fixed border-collapse bg-white/85 text-[11px]">
                    <colgroup>
                      {request.customTable.colWidths.map((w, ci) => (
                        <col key={`ct-col-${ci}`} style={{ width: `${w}%` }} />
                      ))}
                    </colgroup>
                    <tbody>
                      {slice.customRows.map((row, localRi) => {
                        const globalRi = (slice.customRowStartIdx ?? 0) + localRi;
                        const minH =
                          request.customTable?.rowHeights?.[globalRi] ?? 28;
                        return (
                          <tr
                            key={`ct-p-row-${globalRi}`}
                            style={{ height: `${minH}px` }}
                          >
                            {row.map((cell, ci) => {
                              if (cell.hidden) return null;
                              return (
                                <td
                                  key={`ct-p-cell-${globalRi}-${ci}`}
                                  colSpan={cell.colSpan}
                                  rowSpan={cell.rowSpan}
                                  style={{
                                    backgroundColor:
                                      cell.bgColor || "transparent",
                                    color: cell.textColor || "#0f172a",
                                    textAlign: cell.align ?? "left",
                                  }}
                                  className={`whitespace-pre-line border border-slate-800 px-2 py-1.5 align-middle leading-snug [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 ${
                                    cell.bold ? "font-bold" : "font-normal"
                                  } ${cell.italic ? "italic" : ""}`}
                                >
                                  {hasRichHtml(cell.text) ? (
                                    <div
                                      dangerouslySetInnerHTML={{
                                        __html: sanitizeRichHtml(cell.text),
                                      }}
                                    />
                                  ) : (
                                    cell.text
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : (
                (slice.items.length > 0 || slice.isLast) && (
                <table className="w-full border-collapse bg-white/80 text-[11px]">
                  <thead>
                    <tr className="font-bold text-slate-900">
                      <th className="w-8 border border-slate-800 px-1.5 py-2 text-center">
                        NO
                      </th>
                      <th className="border border-slate-800 px-2 py-2 text-center">
                        Deskripsi
                      </th>
                      <th className="w-16 border border-slate-800 px-1.5 py-2 text-center">
                        QTY
                      </th>
                      <th className="w-24 border border-slate-800 px-1.5 py-2 text-center">
                        HARGA
                      </th>
                      <th className="w-24 border border-slate-800 px-1.5 py-2 text-center">
                        TOTAL
                        <br />
                        HARGA
                      </th>
                      {showPurposeColumn && (
                        <th className="w-44 border border-slate-800 px-2 py-2 text-center">
                          LATAR BELAKANG
                          <br />
                          PENGAJUAN
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {slice.items.map((item, localIdx) => {
                      const globalIdx = slice.startIdx + localIdx;
                      return (
                        <tr
                          key={item ? item.id : `empty-${globalIdx}`}
                        >
                          <td className="border border-slate-800 px-1.5 py-1.5 text-center font-bold">
                            {globalIdx + 1}
                          </td>
                          <td className="border border-slate-800 px-2 py-1.5 align-top">
                            {item ? item.name : ""}
                          </td>
                          <td className="border border-slate-800 px-1.5 py-1.5 text-center font-bold align-top">
                            {item ? `${item.quantity} ${item.unit}` : ""}
                          </td>
                          <td className="border border-slate-800 px-1.5 py-1.5 text-center font-bold align-top">
                            {item ? formatRupiah(item.estimatedPrice) : ""}
                          </td>
                          <td className="border border-slate-800 px-1.5 py-1.5 text-center font-bold align-top">
                            {item
                              ? formatRupiah(
                                  item.quantity * item.estimatedPrice
                                )
                              : ""}
                          </td>
                          {showPurposeColumn && localIdx === 0 && (
                            <td
                              rowSpan={
                                slice.items.length + (slice.isLast ? 1 : 0)
                              }
                              className="border border-slate-800 px-2.5 py-2 text-center align-middle text-[10.5px] leading-snug"
                            >
                              {request.purpose}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {slice.isLast && (
                      <tr className="font-bold">
                        <td
                          colSpan={4}
                          className="border border-slate-800 px-2 py-1.5 text-center"
                        >
                          TOTAL
                        </td>
                        <td className="border border-slate-800 px-1.5 py-1.5 text-center">
                          {formatRupiah(request.totalAmount)}
                        </td>
                        {showPurposeColumn && slice.items.length === 0 && (
                          <td className="border border-slate-800 px-2.5 py-1.5 text-center text-[10.5px] font-normal">
                            {request.purpose}
                          </td>
                        )}
                      </tr>
                    )}
                  </tbody>
                </table>
                )
              )}

              {slice.isLast &&
                request.status === "REJECTED" &&
                request.rejectionReason && (
                  <div className="rounded border border-rose-400 bg-rose-50/90 px-3 py-1.5 text-[10.5px] text-rose-800">
                    <strong>Catatan Penolakan ({request.rejectedBy}):</strong>{" "}
                    {request.rejectionReason}
                  </div>
                )}

              {slice.isLast && request.status === "CANCELLED" && (
                <div className="rounded border border-stone-400 bg-stone-100/95 px-3 py-1.5 text-[10.5px] text-stone-800">
                  <strong>
                    DIBATALKAN ({request.cancelledBy || request.requesterName}):
                  </strong>{" "}
                  {request.cancelledReason ||
                    "Pengajuan dibatalkan oleh pemohon."}
                </div>
              )}

              {/* Closing Paragraph */}
              {slice.isLast &&
                (request.closingParagraph ? (
                  hasRichHtml(request.closingParagraph) ? (
                    <div
                      className="pt-1 text-justify [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeRichHtml(request.closingParagraph),
                      }}
                    />
                  ) : (
                    <p className="whitespace-pre-line pt-1 text-justify">
                      {request.closingParagraph}
                    </p>
                  )
                ) : (
                  <p className="pt-1 text-justify">
                    Demikian pengajuan dana ini kami sampaikan. Kami mohon
                    persetujuan Bapak agar{" "}
                    <span className="font-semibold">{request.title}</span> dapat
                    diproses. Atas perhatian dan persetujuannya, kami
                    mengucapkan terima kasih.
                  </p>
                ))}
            </div>

            {slice.isLast ? (
              customSigGridClass ? (
                /* Custom Row x Column Signature Layout (Flexbox space-evenly, no repeated category headings) */
                (() => {
                  const cols = getGridColsFromLayout(request.signatureLayout) ?? 3;
                  type SigCat = "PEMOHON" | "MENGETAHUI" | "MENYETUJUI";
                  type FlatSigItem = {
                    key: string;
                    category: SigCat;
                    heading: string;
                    defaultName: string;
                    roleSubtitle: string;
                    signature?: SignatureRecord;
                    isDraft?: boolean;
                    isExternal?: boolean;
                  };
                  const allSigners: FlatSigItem[] = [
                    {
                      key: "pemohon",
                      category: "PEMOHON",
                      heading: adminConfig.pemohonConfig.signatureHeading,
                      defaultName: request.requesterName,
                      roleSubtitle: request.division,
                      signature: request.requesterSignature,
                    },
                    ...mengetahuiSystemSlots.map((slot) => {
                      const resolved = getSignatureForRole(
                        slot.id,
                        slot.signature
                      );
                      return {
                        key: slot.id,
                        category: "MENGETAHUI" as const,
                        heading: "Mengetahui,",
                        defaultName: slot.defaultName,
                        roleSubtitle: slot.subtitle,
                        signature: resolved.record,
                        isDraft: resolved.isDraft,
                      };
                    }),
                    ...externalMengetahui.map((ext) => ({
                      key: ext.id,
                      category: "MENGETAHUI" as const,
                      heading: "Mengetahui,",
                      defaultName: ext.name,
                      roleSubtitle: ext.subtitle,
                      isExternal: true,
                    })),
                    ...menyetujuiSystemSlots.map((slot) => {
                      const resolved = getSignatureForRole(
                        slot.id,
                        slot.signature
                      );
                      return {
                        key: slot.id,
                        category: "MENYETUJUI" as const,
                        heading: adminConfig.areaManagerConfig.signatureHeading,
                        defaultName: slot.defaultName,
                        roleSubtitle: slot.subtitle,
                        signature: resolved.record,
                        isDraft: resolved.isDraft,
                      };
                    }),
                    {
                      key: "area-manager",
                      category: "MENYETUJUI",
                      heading: adminConfig.areaManagerConfig.signatureHeading,
                      defaultName: adminConfig.areaManagerConfig.defaultName,
                      roleSubtitle:
                        adminConfig.areaManagerConfig.letterSubtitle,
                      signature: areaMgr.record,
                      isDraft: areaMgr.isDraft,
                    },
                    ...externalMenyetujui.map((ext) => ({
                      key: ext.id,
                      category: "MENYETUJUI" as const,
                      heading: adminConfig.areaManagerConfig.signatureHeading,
                      defaultName: ext.name,
                      roleSubtitle: ext.subtitle,
                      isExternal: true,
                    })),
                  ];

                  const rows: FlatSigItem[][] = [];
                  for (let i = 0; i < allSigners.length; i += cols) {
                    rows.push(allSigners.slice(i, i + cols));
                  }
                  const seenCats = new Set<SigCat>();

                  return (
                    <div className="mt-4 flex flex-col gap-y-4 pt-2">
                      {rows.map((row, rIdx) => {
                        const groups: {
                          category: SigCat;
                          heading: string;
                          showHeading: boolean;
                          items: FlatSigItem[];
                        }[] = [];
                        for (const item of row) {
                          const lastGroup = groups[groups.length - 1];
                          if (lastGroup && lastGroup.category === item.category) {
                            lastGroup.items.push(item);
                          } else {
                            const showHeading = !seenCats.has(item.category);
                            seenCats.add(item.category);
                            groups.push({
                              category: item.category,
                              heading: item.heading,
                              showHeading,
                              items: [item],
                            });
                          }
                        }
                        return (
                          <div
                            key={`sig-row-${rIdx}`}
                            className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3"
                          >
                            {groups.map((grp, gIdx) => (
                              <div
                                key={`${grp.category}-${gIdx}`}
                                className="flex flex-col items-center text-center"
                              >
                                {grp.showHeading ? (
                                  <p className="text-[11px] font-bold text-slate-900">
                                    {grp.heading}
                                  </p>
                                ) : (
                                  <p
                                    className="invisible text-[11px] font-bold"
                                    aria-hidden="true"
                                  >
                                    &nbsp;
                                  </p>
                                )}
                                <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                                  {grp.items.map((item) => (
                                    <LetterSignatureSlot
                                      key={item.key}
                                      hideHeading
                                      defaultName={item.defaultName}
                                      roleSubtitle={item.roleSubtitle}
                                      signature={item.signature}
                                      isDraft={item.isDraft}
                                      isExternal={item.isExternal}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                /* Grouped Signature Block (1 heading per category: Diajukan Oleh, Mengetahui, Menyetujui) */
                <div className="mt-4 flex flex-wrap items-start justify-evenly gap-x-4 gap-y-4 pt-2">
                  {/* 1. Pemohon */}
                  <div className="flex flex-col items-center text-center">
                    <p className="text-[11px] font-bold text-slate-900">
                      {adminConfig.pemohonConfig.signatureHeading}
                    </p>
                    <LetterSignatureSlot
                      hideHeading
                      defaultName={request.requesterName}
                      roleSubtitle={request.division}
                      signature={request.requesterSignature}
                    />
                  </div>

                  {/* 2. Mengetahui (Single Heading for all Mengetahui + External Mengetahui) */}
                  {hasMengetahuiGroup && (
                    <div className="flex flex-col items-center text-center">
                      <p className="text-[11px] font-bold text-slate-900">
                        Mengetahui,
                      </p>
                      <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                        {mengetahuiSystemSlots.map((slot) => {
                          const resolved = getSignatureForRole(
                            slot.id,
                            slot.signature
                          );
                          return (
                            <LetterSignatureSlot
                              key={slot.id}
                              hideHeading
                              defaultName={slot.defaultName}
                              roleSubtitle={slot.subtitle}
                              signature={resolved.record}
                              isDraft={resolved.isDraft}
                            />
                          );
                        })}
                        {externalMengetahui.map((ext) => (
                          <LetterSignatureSlot
                            key={ext.id}
                            hideHeading
                            isExternal
                            defaultName={ext.name}
                            roleSubtitle={ext.subtitle}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 3. Menyetujui (Single Heading for System Menyetujui + Area Manager + External Menyetujui) */}
                  <div className="flex flex-col items-center text-center">
                    <p className="text-[11px] font-bold text-slate-900">
                      {adminConfig.areaManagerConfig.signatureHeading}
                    </p>
                    <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                      {menyetujuiSystemSlots.map((slot) => {
                        const resolved = getSignatureForRole(
                          slot.id,
                          slot.signature
                        );
                        return (
                          <LetterSignatureSlot
                            key={slot.id}
                            hideHeading
                            defaultName={slot.defaultName}
                            roleSubtitle={slot.subtitle}
                            signature={resolved.record}
                            isDraft={resolved.isDraft}
                          />
                        );
                      })}
                      <LetterSignatureSlot
                        hideHeading
                        defaultName={adminConfig.areaManagerConfig.defaultName}
                        roleSubtitle={
                          adminConfig.areaManagerConfig.letterSubtitle
                        }
                        signature={areaMgr.record}
                        isDraft={areaMgr.isDraft}
                      />
                      {externalMenyetujui.map((ext) => (
                        <LetterSignatureSlot
                          key={ext.id}
                          hideHeading
                          isExternal
                          defaultName={ext.name}
                          roleSubtitle={ext.subtitle}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )
            ) : (
              <p className="text-right text-[10px] italic text-slate-500">
                Bersambung ke halaman {pageIdx + 2}...
              </p>
            )}
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Plain white A4 sheet (without letterhead background) holding one or more packed attachments.
 */
export function A4AttachmentPageSheet({
  blocks,
  pageIndex,
  totalAttachmentPages,
  requestNumber,
}: {
  blocks: AttachmentVisualBlock[];
  pageIndex: number;
  totalAttachmentPages: number;
  requestNumber: string;
}) {
  return (
    <div className="a4-print-sheet relative flex h-[297mm] w-[210mm] flex-col overflow-hidden bg-white p-[15mm] text-slate-900 shadow-2xl">
      {/* Minimal plain header */}
      <div className="mb-3 flex h-[7mm] items-center justify-between border-b border-slate-300 pb-1.5 text-[11px]">
        <span className="font-bold tracking-wide uppercase text-slate-700">
          Lampiran ({pageIndex + 1}/{totalAttachmentPages})
        </span>
        <span className="font-mono text-[10px] text-slate-500">
          Ref: {requestNumber}
        </span>
      </div>

      {/* Packed Attachment Blocks */}
      <div
        className="flex flex-1 flex-col items-center justify-start overflow-hidden"
        style={{ gap: `${BLOCK_GAP_MM}mm` }}
      >
        {blocks.map((block) => (
          <div
            key={block.id}
            className="flex w-full flex-col items-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={block.dataUrl}
              alt={block.label}
              style={{
                width: `${block.widthMm}mm`,
                height: `${block.heightMm}mm`,
              }}
              className="object-contain"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScaledA4Preview({
  request,
  draftSignature,
  adminConfig = DEFAULT_ADMIN_CONFIG,
}: {
  request: ProcurementRequest;
  draftSignature?: DraftSignaturePreview | null;
  adminConfig?: AdminConfig;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(Math.min(1, width / A4_WIDTH_PX));
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const resolvedAttachments = useResolvedAttachments(
    request.attachments ?? []
  );

  const attachmentPages = useMemo(
    () => packAttachmentPages(resolvedAttachments),
    [resolvedAttachments]
  );

  const letterPages = useMemo(() => paginateLetterPages(request), [request]);
  const totalPages = letterPages.length + attachmentPages.length;
  const totalUnscaledHeight =
    totalPages * A4_HEIGHT_PX + (totalPages - 1) * A4_PAGE_GAP_PX;

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-200/70"
      style={{ height: `${Math.round(totalUnscaledHeight * scale)}px` }}
    >
      <div
        className="flex flex-col"
        style={{
          width: `${A4_WIDTH_PX}px`,
          gap: `${A4_PAGE_GAP_PX}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <A4Sheet
          request={request}
          draftSignature={draftSignature}
          attachmentPageCount={attachmentPages.length}
          adminConfig={adminConfig}
        />
        {attachmentPages.map((blocks, idx) => (
          <A4AttachmentPageSheet
            key={`att-page-${idx}`}
            blocks={blocks}
            pageIndex={idx}
            totalAttachmentPages={attachmentPages.length}
            requestNumber={request.requestNumber}
          />
        ))}
      </div>
    </div>
  );
}

export default function A4DocumentPreview({
  request,
  onClose,
  adminConfig = DEFAULT_ADMIN_CONFIG,
}: A4DocumentPreviewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateScale = () => {
      const padding = window.innerWidth < 640 ? 24 : 48;
      const available = el.clientWidth - padding;
      if (available > 0) {
        setScale(Math.min(1, available / A4_WIDTH_PX));
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    window.addEventListener("resize", updateScale);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  const resolvedAttachments = useResolvedAttachments(
    request.attachments ?? []
  );

  const attachmentPages = useMemo(
    () => packAttachmentPages(resolvedAttachments),
    [resolvedAttachments]
  );

  const letterPages = useMemo(() => paginateLetterPages(request), [request]);
  const totalPages = letterPages.length + attachmentPages.length;
  const totalUnscaledHeight =
    totalPages * A4_HEIGHT_PX + (totalPages - 1) * A4_PAGE_GAP_PX;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-xs print:static print:block print:bg-transparent">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print flex items-center justify-between border-b border-slate-700 bg-slate-900 px-4 py-3 text-white">
        <div>
          <h2 className="text-sm font-semibold">
            Pratinjau Dokumen A4 ({totalPages} Halaman)
          </h2>
          <p className="text-[11px] text-slate-400">
            {request.requestNumber} • Gunakan Cetak / Simpan sebagai PDF
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Printer className="h-4 w-4" />
            Cetak / PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
            aria-label="Tutup Pratinjau"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Responsive A4 Viewport */}
      <div
        ref={viewportRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 print:overflow-visible print:p-0"
      >
        <div
          className="mx-auto print:h-auto! print:w-auto!"
          style={{
            width: `${Math.round(A4_WIDTH_PX * scale)}px`,
            height: `${Math.round(totalUnscaledHeight * scale)}px`,
          }}
        >
          <div
            className="flex flex-col print:block print:transform-none!"
            style={{
              width: `${A4_WIDTH_PX}px`,
              gap: `${A4_PAGE_GAP_PX}px`,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            <A4Sheet
              request={request}
              attachmentPageCount={attachmentPages.length}
              adminConfig={adminConfig}
            />
            {attachmentPages.map((blocks, idx) => (
              <A4AttachmentPageSheet
                key={`att-page-${idx}`}
                blocks={blocks}
                pageIndex={idx}
                totalAttachmentPages={attachmentPages.length}
                requestNumber={request.requestNumber}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
