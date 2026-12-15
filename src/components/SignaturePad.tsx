"use client";

import React, { useEffect, useRef, useState } from "react";
import SignaturePadLib from "signature_pad";
import {
  Eraser,
  RotateCcw,
  PenTool,
  Upload,
  Trash2,
  Stamp,
  CheckCircle2,
} from "lucide-react";
import { processUploadedSignature } from "@/lib/signatureStorage";

interface SignaturePadProps {
  label?: string;
  onChange: (dataUrl: string | null) => void;
  savedSignatureUrl?: string | null;
  height?: number;
}

type SignMode = "SCRATCH" | "UPLOAD" | "SAVED";

export default function SignaturePad({
  label = "Tanda Tangan Digital",
  onChange,
  savedSignatureUrl,
  height = 180,
}: SignaturePadProps) {
  const [mode, setMode] = useState<SignMode>("SCRATCH");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isEmpty, setIsEmpty] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "SCRATCH") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const rect = canvas.getBoundingClientRect();
      const existingData = padRef.current?.toData();

      canvas.width = rect.width * ratio;
      canvas.height = height * ratio;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(ratio, ratio);
      }

      if (padRef.current) {
        padRef.current.clear();
        if (existingData && existingData.length > 0) {
          padRef.current.fromData(existingData);
        }
      }
    };

    const pad = new SignaturePadLib(canvas, {
      minWidth: 1.2,
      maxWidth: 2.8,
      penColor: "#0f172a",
      backgroundColor: "rgba(255, 255, 255, 0)",
    });

    pad.addEventListener("endStroke", () => {
      const empty = pad.isEmpty();
      setIsEmpty(empty);
      onChange(empty ? null : pad.toDataURL("image/png"));
    });

    padRef.current = pad;
    resizeCanvas();

    window.addEventListener("resize", resizeCanvas);
    return () => {
      window.removeEventListener("resize", resizeCanvas);
      pad.off();
    };
  }, [height, onChange, mode]);

  const handleModeSwitch = (nextMode: SignMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setUploadError(null);
    if (nextMode === "SCRATCH") {
      setIsEmpty(true);
      onChange(null);
    } else if (nextMode === "UPLOAD") {
      onChange(uploadedPreview);
    } else if (nextMode === "SAVED") {
      onChange(savedSignatureUrl ?? null);
    }
  };

  const handleClear = () => {
    padRef.current?.clear();
    setIsEmpty(true);
    onChange(null);
  };

  const handleUndo = () => {
    const pad = padRef.current;
    if (!pad) return;
    const data = pad.toData();
    if (data.length > 0) {
      data.pop();
      pad.fromData(data);
      const empty = pad.isEmpty();
      setIsEmpty(empty);
      onChange(empty ? null : pad.toDataURL("image/png"));
    }
  };

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadedFile(file);
    try {
      const dataUrl = await processUploadedSignature(file, removeWhiteBg);
      setUploadedPreview(dataUrl);
      onChange(dataUrl);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Gagal memproses gambar TTD."
      );
    }
  };

  const handleToggleWhiteBg = async (checked: boolean) => {
    setRemoveWhiteBg(checked);
    if (!uploadedFile) return;
    try {
      const dataUrl = await processUploadedSignature(uploadedFile, checked);
      setUploadedPreview(dataUrl);
      onChange(dataUrl);
    } catch {
      // ignore
    }
  };

  const handleRemoveUpload = () => {
    setUploadedFile(null);
    setUploadedPreview(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onChange(null);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-sm font-medium text-stone-700">
          <PenTool className="h-4 w-4 text-[#4a2c1d]" />
          {label}
        </label>

        {/* Mode Switcher: Scratch vs Upload vs Saved */}
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => handleModeSwitch("SCRATCH")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
              mode === "SCRATCH"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <PenTool className="h-3 w-3" />
            Gores
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch("UPLOAD")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
              mode === "UPLOAD"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Upload className="h-3 w-3" />
            Upload Baru
          </button>
          {savedSignatureUrl && (
            <button
              type="button"
              onClick={() => handleModeSwitch("SAVED")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                mode === "SAVED"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-emerald-700 hover:bg-emerald-50"
              }`}
            >
              <Stamp className="h-3 w-3" />
              TTD Tersimpan
            </button>
          )}
        </div>
      </div>

      {mode === "SAVED" && savedSignatureUrl && (
        <div className="space-y-2">
          <div
            style={{ height: `${height}px` }}
            className="flex flex-col items-center justify-center rounded-xl border-2 border-emerald-200 bg-emerald-50/30 p-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={savedSignatureUrl}
              alt="TTD Basah Tersimpan"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <p className="flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Menggunakan TTD Basah yang sudah tersimpan.
          </p>
        </div>
      )}

      {mode === "SCRATCH" && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70">
            {isEmpty && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="text-xs text-slate-400">
                  Goreskan tanda tangan di sini (jari / stylus)
                </span>
              </div>
            )}
            <canvas
              ref={canvasRef}
              style={{ height: `${height}px`, touchAction: "none" }}
              className="w-full cursor-crosshair"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={isEmpty}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Urungkan
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={isEmpty}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-100 disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>
      )}

      {mode === "UPLOAD" && (
        <div className="space-y-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileSelected}
            className="hidden"
          />

          {uploadError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
              {uploadError}
            </div>
          )}

          {!uploadedPreview ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{ height: `${height}px` }}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50/70 px-4 text-center transition hover:border-[#4a2c1d]/50 hover:bg-stone-100/60"
            >
              <Upload className="h-6 w-6 text-[#4a2c1d]" />
              <div>
                <p className="text-xs font-semibold text-slate-700">
                  Pilih Foto / Scan Tanda Tangan Basah
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Format PNG / JPG (latar putih otomatis dibuat transparan)
                </p>
              </div>
            </button>
          ) : (
            <div className="space-y-2">
              <div
                style={{ height: `${height}px` }}
                className="relative flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={uploadedPreview}
                  alt="Preview TTD Basah"
                  className="max-h-full max-w-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => handleToggleWhiteBg(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Hapus latar putih (transparan)
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Ganti File
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveUpload}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
