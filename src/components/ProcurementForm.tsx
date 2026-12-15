"use client";

import React, { useState, useCallback } from "react";
import { Plus, Trash2, X, Send, Eye, EyeOff, Check } from "lucide-react";
import SignaturePad from "./SignaturePad";
import AttachmentUploader from "./AttachmentUploader";
import { ScaledA4Preview } from "./A4DocumentPreview";
import {
  AttachmentItem,
  MengetahuiSlot,
  ProcurementItem,
  ProcurementRequest,
} from "@/types/procurement";
import { formatRupiah } from "@/lib/format";
import {
  AdminConfig,
  DEFAULT_ADMIN_CONFIG,
  generateDynamicRequestNumber,
  PEMOHON_ROLE_ID,
} from "@/lib/adminConfig";
import { UserAccount } from "@/lib/userAccounts";

interface ProcurementFormProps {
  onClose: () => void;
  onSubmit: (request: ProcurementRequest) => void;
  savedSignatureUrl?: string | null;
  initialRequest?: ProcurementRequest | null;
  adminConfig?: AdminConfig;
  currentUser?: UserAccount | null;
}

function toInputDate(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ProcurementForm({
  onClose,
  onSubmit,
  savedSignatureUrl,
  initialRequest,
  adminConfig = DEFAULT_ADMIN_CONFIG,
  currentUser,
}: ProcurementFormProps) {
  const divisions =
    adminConfig.divisions.length > 0
      ? adminConfig.divisions
      : DEFAULT_ADMIN_CONFIG.divisions;

  const [requestNumber, setRequestNumber] = useState(
    () =>
      initialRequest?.requestNumber ||
      generateDynamicRequestNumber(adminConfig.letterNumberPrefix)
  );
  const [city, setCity] = useState(
    initialRequest?.city ?? adminConfig.defaultCity
  );
  const [letterDate, setLetterDate] = useState(() =>
    toInputDate(initialRequest?.letterDate)
  );
  const [recipientName, setRecipientName] = useState(
    initialRequest?.recipientName ?? adminConfig.defaultRecipientName
  );
  const [recipientTitle, setRecipientTitle] = useState(
    initialRequest?.recipientTitle ?? adminConfig.defaultRecipientTitle
  );
  const [requesterName, setRequesterName] = useState(
    initialRequest?.requesterName ??
      currentUser?.name ??
      adminConfig.pemohonConfig.defaultName
  );
  const [division, setDivision] = useState(
    initialRequest?.division ?? currentUser?.division ?? divisions[0]
  );
  const [title, setTitle] = useState(initialRequest?.title ?? "");
  const [purpose, setPurpose] = useState(initialRequest?.purpose ?? "");
  const [showPurposeInTable, setShowPurposeInTable] = useState(
    initialRequest?.showPurposeInTable ?? true
  );
  const [openingGreeting, setOpeningGreeting] = useState(
    initialRequest?.openingGreeting ?? "Dengan Hormat,"
  );
  const [introParagraph, setIntroParagraph] = useState(
    initialRequest?.introParagraph ?? ""
  );
  const [closingParagraph, setClosingParagraph] = useState(
    initialRequest?.closingParagraph ??
      "Demikian pengajuan ini kami sampaikan. Kami mohon persetujuan Bapak agar pengajuan tersebut dapat diproses. Atas perhatian dan persetujuannya, kami mengucapkan terima kasih."
  );
  const [selectedMengetahuiIds, setSelectedMengetahuiIds] = useState<string[]>(
    () => {
      if (initialRequest?.mengetahuiSlots) {
        return initialRequest.mengetahuiSlots.map((s) => s.id);
      }
      return adminConfig.mengetahuiOptions.slice(0, 2).map((o) => o.id);
    }
  );
  const [items, setItems] = useState<ProcurementItem[]>(() =>
    initialRequest?.items?.length
      ? initialRequest.items
      : [
          {
            id: crypto.randomUUID(),
            name: "",
            quantity: 1,
            unit: "paket",
            estimatedPrice: 0,
          },
        ]
  );
  const [attachments, setAttachments] = useState<AttachmentItem[]>(
    () => initialRequest?.attachments ?? []
  );
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [showA4Preview, setShowA4Preview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignatureChange = useCallback((url: string | null) => {
    setSignatureUrl(url);
  }, []);

  const toggleMengetahui = (id: string) => {
    setSelectedMengetahuiIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: "",
        quantity: 1,
        unit: "pcs",
        estimatedPrice: 0,
      },
    ]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItem = (
    id: string,
    field: keyof ProcurementItem,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const totalAmount = items.reduce(
    (sum, item) => sum + item.quantity * item.estimatedPrice,
    0
  );

  const buildMengetahuiSlots = (): MengetahuiSlot[] => {
    return adminConfig.mengetahuiOptions
      .filter((opt) => selectedMengetahuiIds.includes(opt.id))
      .map((opt) => ({
        id: opt.id,
        roleLabel: opt.label,
        subtitle: opt.letterSubtitle,
        defaultName: opt.defaultName,
      }));
  };

  const buildRequestObject = (sigUrl: string): ProcurementRequest => {
    const now = new Date().toISOString();
    const validItems = items.filter((i) => i.name.trim() && i.quantity > 0);
    return {
      id: initialRequest?.id ?? crypto.randomUUID(),
      requestNumber:
        requestNumber.trim() ||
        generateDynamicRequestNumber(adminConfig.letterNumberPrefix),
      city: city.trim() || "Balikpapan",
      letterDate: letterDate
        ? new Date(`${letterDate}T09:00:00`).toISOString()
        : now,
      recipientName:
        recipientName.trim() || adminConfig.defaultRecipientName,
      recipientTitle:
        recipientTitle.trim() || adminConfig.defaultRecipientTitle,
      title: title.trim() || "Pengajuan Dana Pengadaan",
      requesterId: initialRequest?.requesterId ?? currentUser?.id,
      requesterName:
        requesterName.trim() || adminConfig.pemohonConfig.defaultName,
      division,
      purpose:
        purpose.trim() || "mendukung kelancaran operasional dan promosi",
      showPurposeInTable,
      openingGreeting: openingGreeting.trim() || "Dengan Hormat,",
      introParagraph: introParagraph.trim() || undefined,
      closingParagraph: closingParagraph.trim() || undefined,
      items:
        validItems.length > 0
          ? validItems
          : [
              {
                id: "preview-1",
                name: "(Belum ada item)",
                quantity: 1,
                unit: "unit",
                estimatedPrice: 0,
              },
            ],
      attachments,
      totalAmount,
      status: "PENDING",
      requesterSignature: {
        signerName:
          requesterName.trim() || adminConfig.pemohonConfig.defaultName,
        role: PEMOHON_ROLE_ID,
        label: `Pemohon (${division})`,
        dataUrl: sigUrl,
        signedAt: now,
      },
      mengetahuiSlots: buildMengetahuiSlots(),
      createdAt: initialRequest?.createdAt ?? now,
      updatedAt: now,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!requestNumber.trim()) {
      setError("Nomor surat wajib diisi.");
      return;
    }

    if (!requesterName.trim() || !title.trim()) {
      setError("Nama pemohon dan perihal pengajuan wajib diisi.");
      return;
    }

    const validItems = items.filter((i) => i.name.trim() && i.quantity > 0);
    if (validItems.length === 0) {
      setError("Minimal isi 1 barang/jasa yang diajukan.");
      return;
    }

    if (!signatureUrl) {
      setError("Silakan bubuhkan tanda tangan digital Anda terlebih dahulu.");
      return;
    }

    onSubmit(buildRequestObject(signatureUrl));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {initialRequest
                ? "Perbaiki & Ajukan Ulang"
                : "Buat Surat Pengajuan Baru"}
            </h2>
            <p className="text-xs text-slate-500">
              Lengkapi detail surat, pilih pihak mengetahui, &amp; tanda tangan
            </p>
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
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-4"
        >
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Section 1: Informasi Surat */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Informasi Surat
            </span>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kota
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Balikpapan"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tanggal Surat *
                </label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nomor Surat *
              </label>
              <input
                type="text"
                value={requestNumber}
                onChange={(e) => setRequestNumber(e.target.value)}
                placeholder="Contoh: 012/MKT-A6/XII/2026"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Perihal / Judul Pengajuan *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pengajuan Dana Kebutuhan Website Resmi"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
          </div>

          {/* Section 2: Tujuan & Pemohon */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Tujuan &amp; Pemohon
            </span>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kepada Yth (Nama)
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Bapak Eko Agung Suprobo"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Jabatan Tujuan
                </label>
                <input
                  type="text"
                  value={recipientTitle}
                  onChange={(e) => setRecipientTitle(e.target.value)}
                  placeholder="Area Manager Kalimantan (A6)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Pemohon *
                </label>
                <input
                  type="text"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  placeholder="Nama lengkap pemohon"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Divisi / Bagian Pemohon
                </label>
                <select
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                >
                  {divisions.map((div) => (
                    <option key={div} value={div}>
                      {div}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Pilih Pihak Mengetahui (Dinamis per Divisi/Pengajuan) */}
          <div className="space-y-2.5 rounded-2xl border border-[#ebe3d9] bg-[#faf8f5] p-3.5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6d4c3a]">
                Pihak yang Mengetahui (Pilih Sesuai Divisi)
              </span>
              <p className="text-[11px] text-stone-500">
                Pilih satu atau lebih atasan/SPV yang perlu mengetahui pengajuan ini.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {adminConfig.mengetahuiOptions.map((opt) => {
                const selected = selectedMengetahuiIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleMengetahui(opt.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      selected
                        ? "border-[#7c5843] bg-[#efe5da]/60 text-[#4e382b]"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        {opt.label}
                      </p>
                      <p className="truncate text-[10px] text-stone-500">
                        {opt.defaultName}
                      </p>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        selected
                          ? "border-[#7c5843] bg-[#7c5843] text-white"
                          : "border-stone-300 bg-white"
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-[#cde3d5] bg-[#eef7f1] px-3 py-1.5 text-[11px] font-medium text-[#2e6646]">
              Menyetujui Akhir: <strong>{adminConfig.areaManagerConfig.label}</strong> ({adminConfig.areaManagerConfig.defaultName}) — Otomatis
            </div>
          </div>

          {/* Section 4: Latar Belakang Pengajuan */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Latar Belakang Pengajuan / Keperluan
            </label>
            <textarea
              rows={2}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Contoh: Untuk memudahkan pelanggan mendapatkan informasi produk, promo, lokasi outlet, dan akses pemesanan online."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#ebe3d9] bg-[#faf8f5] px-3 py-2 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={showPurposeInTable}
                onChange={(e) => setShowPurposeInTable(e.target.checked)}
                className="rounded border-stone-300 text-[#7c5843]"
              />
              Tampilkan kolom &ldquo;Latar Belakang Pengajuan&rdquo; pada tabel surat A4
            </label>
          </div>

          {/* Section 4B: Teks Pembuka, Pengantar & Penutup Surat */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Pembuka, Isi Pengantar &amp; Penutup Surat
            </span>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Salam Pembuka
              </label>
              <input
                type="text"
                value={openingGreeting}
                onChange={(e) => setOpeningGreeting(e.target.value)}
                placeholder="Dengan Hormat,"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Isi Surat / Paragraf Pengantar
              </label>
              <textarea
                rows={3}
                value={introParagraph}
                onChange={(e) => setIntroParagraph(e.target.value)}
                placeholder="Kosongkan untuk teks otomatis sesuai perihal & total biaya, atau tulis paragraf pengantar surat Anda di sini..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Paragraf Penutup Surat
              </label>
              <textarea
                rows={2}
                value={closingParagraph}
                onChange={(e) => setClosingParagraph(e.target.value)}
                placeholder="Demikian pengajuan ini kami sampaikan..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
          </div>

          {/* Section 5: Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Rincian Barang / Jasa
              </span>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      updateItem(item.id, "name", e.target.value)
                    }
                    placeholder="Deskripsi barang / jasa"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-500">
                        Qty
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(
                            item.id,
                            "quantity",
                            Math.max(1, Number(e.target.value))
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-500">
                        Satuan
                      </label>
                      <input
                        type="text"
                        value={item.unit}
                        onChange={(e) =>
                          updateItem(item.id, "unit", e.target.value)
                        }
                        placeholder="paket/pcs"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-500">
                        Harga (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={item.estimatedPrice}
                        onChange={(e) =>
                          updateItem(
                            item.id,
                            "estimatedPrice",
                            Math.max(0, Number(e.target.value))
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-stone-800 px-4 py-3 text-white">
              <span className="text-xs font-medium text-stone-300">
                Total Estimasi Biaya
              </span>
              <span className="text-base font-bold">
                {formatRupiah(totalAmount)}
              </span>
            </div>
          </div>

          {/* Section 6: Lampiran (PDF / Gambar / Kamera HP) */}
          <AttachmentUploader
            attachments={attachments}
            onChange={setAttachments}
          />

          {/* Live A4 Preview Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Pratinjau Dokumen A4
              </span>
              <button
                type="button"
                onClick={() => setShowA4Preview((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                {showA4Preview ? (
                  <>
                    <EyeOff className="h-3 w-3" />
                    Sembunyikan A4
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    Lihat Pratinjau A4
                  </>
                )}
              </button>
            </div>
            {showA4Preview && (
              <ScaledA4Preview
                request={buildRequestObject(signatureUrl || "")}
                adminConfig={adminConfig}
              />
            )}
          </div>

          {/* Signature Pad */}
          <SignaturePad
            label={`Tanda Tangan ${adminConfig.pemohonConfig.label} *`}
            onChange={handleSignatureChange}
            savedSignatureUrl={savedSignatureUrl}
            height={160}
          />

          {/* Submit */}
          <div className="pt-2 pb-2">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7c5843] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#694836] active:scale-[0.99]"
            >
              <Send className="h-4 w-4" />
              Kirim Pengajuan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
