"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  FileText,
  Paperclip,
  Trash2,
  Upload,
  ExternalLink,
} from "lucide-react";
import { AttachmentItem } from "@/types/procurement";
import { renderPdfBufferToImages } from "@/lib/pdfRenderer";

interface AttachmentUploaderProps {
  attachments: AttachmentItem[];
  onChange: (next: AttachmentItem[]) => void;
  readOnly?: boolean;
}

const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Gagal membaca ${file.name}`));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });
}

function compressImage(
  file: File
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Gagal membaca ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`Format gambar ${file.name} invalid`));
      img.onload = () => {
        const maxW = 1400;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            dataUrl: reader.result as string,
            width: img.width,
            height: img.height,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          dataUrl: canvas.toDataURL("image/jpeg", 0.82),
          width,
          height,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

async function renderPdfToImages(file: File) {
  const arrayBuffer = await file.arrayBuffer();
  return renderPdfBufferToImages(arrayBuffer);
}

export default function AttachmentUploader({
  attachments,
  onChange,
  readOnly = false,
}: AttachmentUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setProcessing(true);

    try {
      const added: AttachmentItem[] = [];
      for (const file of Array.from(fileList)) {
        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.startsWith("image/");

        if (!isPdf && !isImage) {
          setError(
            `File "${file.name}" tidak didukung. Gunakan file PDF atau gambar.`
          );
          continue;
        }

        if (isPdf && file.size > MAX_PDF_BYTES) {
          setError(`File PDF "${file.name}" melebihi batas 3 MB.`);
          continue;
        }

        if (isImage) {
          const compressed = await compressImage(file);
          added.push({
            id: crypto.randomUUID(),
            name:
              file.name ||
              `lampiran-${new Date().toISOString().slice(0, 10)}.jpg`,
            type: "image/jpeg",
            size: file.size,
            dataUrl: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
            uploadedAt: new Date().toISOString(),
          });
        } else {
          const [dataUrl, renderedPages] = await Promise.all([
            readAsDataUrl(file),
            renderPdfToImages(file),
          ]);
          added.push({
            id: crypto.randomUUID(),
            name: file.name || "lampiran.pdf",
            type: "application/pdf",
            size: file.size,
            dataUrl,
            renderedPages,
            uploadedAt: new Date().toISOString(),
          });
        }
      }

      if (added.length > 0) {
        onChange([...attachments, ...added]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses lampiran."
      );
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleRemove = (id: string) => {
    onChange(attachments.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Paperclip className="h-3.5 w-3.5" />
          Lampiran ({attachments.length})
        </label>
      </div>

      {!readOnly && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-[#4a2c1d]" />
              Upload PDF / Gambar
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-100 px-3 py-2.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-200/70 disabled:opacity-50"
            >
              <Camera className="h-4 w-4 text-[#4a2c1d]" />
              Kamera HP
            </button>
          </div>
        </>
      )}

      {processing && (
        <p className="text-xs text-blue-600">
          Memproses &amp; merender halaman lampiran...
        </p>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {attachments.length === 0 ? (
        readOnly && (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center text-xs text-slate-400">
            Tidak ada lampiran.
          </p>
        )
      ) : (
        <div className="space-y-2">
          {attachments.map((att) => {
            const isPdf = att.type === "application/pdf";
            return (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {isPdf ? (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                      <FileText className="h-5 w-5" />
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {att.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {isPdf
                        ? `PDF (${att.renderedPages?.length ?? 1} hal)`
                        : "Gambar"}{" "}
                      • {formatBytes(att.size)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={att.dataUrl}
                    download={att.name}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Buka / Unduh Lampiran"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleRemove(att.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                      title="Hapus Lampiran"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
