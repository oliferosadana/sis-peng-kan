"use client";

import React, { useRef, useState } from "react";
import { X, Upload, Trash2, CheckCircle2, Stamp } from "lucide-react";
import { processUploadedSignature } from "@/lib/signatureStorage";

interface SavedSignatureModalProps {
  userId: string;
  userName: string;
  roleLabel: string;
  currentSignatureUrl: string | null;
  onSave: (userId: string, dataUrl: string | null) => void;
  onClose: () => void;
}

export default function SavedSignatureModal({
  userId,
  userName,
  roleLabel,
  currentSignatureUrl,
  onSave,
  onClose,
}: SavedSignatureModalProps) {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [draftPreview, setDraftPreview] = useState<string | null>(
    currentSignatureUrl
  );
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSavedNotice(false);
    setUploadedFile(file);
    try {
      const processed = await processUploadedSignature(file, removeWhiteBg);
      setDraftPreview(processed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses gambar TTD."
      );
    }
  };

  const handleToggleWhiteBg = async (checked: boolean) => {
    setRemoveWhiteBg(checked);
    setSavedNotice(false);
    if (!uploadedFile) return;
    try {
      const processed = await processUploadedSignature(uploadedFile, checked);
      setDraftPreview(processed);
    } catch {
      // ignore
    }
  };

  const handleSave = () => {
    if (!draftPreview) return;
    onSave(userId, draftPreview);
    setSavedNotice(true);
  };

  const handleDelete = () => {
    onSave(userId, null);
    setUploadedFile(null);
    setDraftPreview(null);
    setSavedNotice(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4a2c1d]/10 text-[#4a2c1d]">
              <Stamp className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                TTD Basah Saya
              </h2>
              <p className="text-[11px] text-slate-500">
                {userName} • {roleLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              TTD Basah untuk {userName} tersimpan &amp; siap dipakai berkali-kali!
            </div>
          )}

          {!draftPreview ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 text-center transition hover:border-[#7c5843] hover:bg-stone-50"
            >
              <Upload className="h-6 w-6 text-[#7c5843]" />
              <div>
                <p className="text-xs font-semibold text-slate-700">
                  Upload Foto / Scan TTD Basah
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  PNG / JPG — latar putih otomatis dibuat transparan
                </p>
              </div>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex h-40 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={draftPreview}
                  alt={`TTD Basah ${userName}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>

              {uploadedFile && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => handleToggleWhiteBg(e.target.checked)}
                    className="rounded border-slate-300 text-[#7c5843]"
                  />
                  Hapus latar putih (transparan)
                </label>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Ganti File
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="rounded-xl bg-[#4a2c1d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3a2216]"
                  >
                    Simpan TTD
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
