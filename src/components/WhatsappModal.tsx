"use client";

import React, { useState } from "react";
import { MessageCircle, X, CheckCircle2 } from "lucide-react";
import {
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
} from "@/lib/userAccounts";
import { saveUserWhatsappRemote } from "@/lib/dataService";

interface WhatsappModalProps {
  currentNumber?: string | null;
  onSaved: (normalizedNumber: string) => void;
  onClose: () => void;
}

export default function WhatsappModal({
  currentNumber,
  onSaved,
  onClose,
}: WhatsappModalProps) {
  const [phone, setPhone] = useState(currentNumber ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const normalizedPreview = normalizeWhatsappNumber(phone);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!phone.trim() || !isValidWhatsappNumber(phone)) {
      setError(
        "Masukkan nomor WhatsApp yang valid (contoh: 081234567890 atau 6281234567890)."
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveUserWhatsappRemote(phone);
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan nomor WhatsApp."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#ebe3d9] bg-white p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#f2ece4] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f3ec] text-[#2e6646]">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-stone-800 sm:text-base">
                Nomor WhatsApp Notifikasi
              </h2>
              <p className="text-[11px] text-stone-500">
                Digunakan untuk mengirim notifikasi pengajuan &amp; tanda tangan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700">
              Nomor WhatsApp Aktif
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890"
              autoFocus
              className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#2e6646] focus:bg-white"
            />
            <p className="mt-1.5 text-[11px] text-stone-500">
              Format otomatis dikonversi ke kode negara Indonesia (
              <span className="font-mono font-semibold text-stone-700">
                {normalizedPreview || "628xxxxxxxxxx"}
              </span>
              ).
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e6ddd2] bg-white px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              {currentNumber ? "Batal" : "Nanti Saja"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2e6646] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#245238] disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saving ? "Menyimpan..." : "Simpan Nomor WA"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
