"use client";

import React, { useState, useCallback } from "react";
import {
  X,
  CheckCircle2,
  XCircle,
  ShoppingBag,
  FileCheck2,
  Clock,
  PenLine,
  Printer,
  Eye,
  EyeOff,
  RotateCcw,
  Ban,
  CopyPlus,
  Trash2,
} from "lucide-react";
import SignaturePad from "./SignaturePad";
import AttachmentUploader from "./AttachmentUploader";
import A4DocumentPreview, { ScaledA4Preview } from "./A4DocumentPreview";
import {
  AdminConfig,
  AREA_MANAGER_ROLE_ID,
  DEFAULT_ADMIN_CONFIG,
  getRoleDefaultName,
  getRoleLabel,
  PEMOHON_ROLE_ID,
} from "@/lib/adminConfig";
import { UserAccount } from "@/lib/userAccounts";
import {
  AttachmentItem,
  ProcurementRequest,
  RequestStatus,
  SignatureRecord,
  UserRole,
} from "@/types/procurement";
import { formatDateTime, formatRupiah } from "@/lib/format";

interface RequestDetailModalProps {
  request: ProcurementRequest;
  currentRole: UserRole;
  savedSignatureUrl?: string | null;
  onClose: () => void;
  onSign: (
    id: string,
    role: UserRole,
    signerName: string,
    signatureUrl: string
  ) => void;
  onRequestRevision: (id: string, revisionBy: string, note: string) => void;
  onReject: (id: string, rejectedBy: string, reason: string) => void;
  onMarkPurchased: (id: string) => void;
  onEditRevision?: (request: ProcurementRequest) => void;
  onCancelRequest?: (id: string, cancelledBy: string, reason: string) => void;
  onDuplicateResubmit?: (request: ProcurementRequest) => void;
  onDeleteRequest?: (id: string) => void;
  onUpdateAttachments?: (id: string, attachments: AttachmentItem[]) => void;
  adminConfig?: AdminConfig;
  currentUser?: UserAccount | null;
}

const STATUS_BADGE: Record<
  RequestStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Dalam Proses",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  REVISION: {
    label: "Perlu Revisi",
    className: "bg-orange-100 text-orange-800 border-orange-200",
  },
  APPROVED: {
    label: "Disetujui Area Manager",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  REJECTED: {
    label: "Ditolak",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
  CANCELLED: {
    label: "Dibatalkan",
    className: "bg-stone-200 text-stone-700 border-stone-300",
  },
  PURCHASED: {
    label: "Sudah Dibeli",
    className: "bg-teal-100 text-teal-800 border-teal-200",
  },
};

function SignatureCard({
  title,
  signature,
}: {
  title: string;
  signature?: SignatureRecord;
}) {
  if (!signature) {
    return (
      <div className="flex flex-col justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-500">{title}</span>
          <Clock className="h-3.5 w-3.5 text-slate-400" />
        </div>
        <div className="flex h-20 items-center justify-center text-[11px] text-slate-400">
          Belum ditandatangani
        </div>
        <p className="text-[11px] text-slate-400">Menunggu tanda tangan</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-emerald-800">{title}</span>
        <FileCheck2 className="h-4 w-4 text-emerald-600" />
      </div>
      <div className="flex h-20 items-center justify-center rounded-lg bg-white p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={signature.dataUrl}
          alt={`Tanda tangan ${title}`}
          className="max-h-full object-contain"
        />
      </div>
      <p className="mt-2 text-xs font-medium text-slate-800">
        {signature.signerName}
      </p>
      <p className="text-[11px] text-slate-400">
        {formatDateTime(signature.signedAt)}
      </p>
    </div>
  );
}

export default function RequestDetailModal({
  request,
  currentRole,
  savedSignatureUrl,
  onClose,
  onSign,
  onRequestRevision,
  onReject,
  onMarkPurchased,
  onEditRevision,
  onCancelRequest,
  onDuplicateResubmit,
  onDeleteRequest,
  onUpdateAttachments,
  adminConfig = DEFAULT_ADMIN_CONFIG,
  currentUser,
}: RequestDetailModalProps) {
  const [signerName, setSignerName] = useState(
    () => currentUser?.name || getRoleDefaultName(currentRole, adminConfig)
  );
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [activeAction, setActiveAction] = useState<
    "SIGN" | "REVISION" | "DECLINE"
  >("SIGN");
  const [showA4Preview, setShowA4Preview] = useState(false);
  const [showInlineA4, setShowInlineA4] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSigChange = useCallback((url: string | null) => {
    setSignatureUrl(url);
  }, []);

  const badge = STATUS_BADGE[request.status];
  const mengetahuiSlots = request.mengetahuiSlots ?? [];

  const myMengetahuiIndex = mengetahuiSlots.findIndex(
    (s) => s.id === currentRole
  );
  const canSignAsMengetahui =
    myMengetahuiIndex !== -1 &&
    request.status === "PENDING" &&
    !mengetahuiSlots[myMengetahuiIndex].signature &&
    mengetahuiSlots
      .slice(0, myMengetahuiIndex)
      .every((prev) => Boolean(prev.signature));

  const allMengetahuiSigned = mengetahuiSlots.every((s) =>
    Boolean(s.signature)
  );
  const canSignAsAreaManager =
    currentRole === AREA_MANAGER_ROLE_ID &&
    request.status === "PENDING" &&
    allMengetahuiSigned &&
    !request.areaManagerSignature;

  const showSigningPanel = canSignAsMengetahui || canSignAsAreaManager;

  const currentRoleLabel = getRoleLabel(currentRole, adminConfig);
  const actionTitle =
    currentRole === AREA_MANAGER_ROLE_ID
      ? `Persetujuan ${currentRoleLabel} (Menyetujui)`
      : `Konfirmasi ${currentRoleLabel} (Mengetahui)`;

  const actionButtonLabel =
    currentRole === AREA_MANAGER_ROLE_ID
      ? "Setujui & TTD"
      : "Mengetahui & TTD";

  const handleConfirmSign = () => {
    setError(null);
    if (!signerName.trim()) {
      setError("Masukkan nama penanda tangan terlebih dahulu.");
      return;
    }
    if (!signatureUrl) {
      setError("Silakan bubuhkan tanda tangan digital Anda di bawah.");
      return;
    }
    onSign(request.id, currentRole, signerName.trim(), signatureUrl);
  };

  const handleConfirmRevision = () => {
    setError(null);
    if (!noteInput.trim()) {
      setError("Mohon isi catatan revisi untuk Pemohon.");
      return;
    }
    onRequestRevision(
      request.id,
      signerName.trim() || currentRoleLabel,
      noteInput.trim()
    );
  };

  const handleConfirmReject = () => {
    setError(null);
    if (!noteInput.trim()) {
      setError("Mohon isi alasan penolakan.");
      return;
    }
    onReject(
      request.id,
      signerName.trim() || currentRoleLabel,
      noteInput.trim()
    );
  };

  const canMarkPurchased =
    request.status === "APPROVED" &&
    (currentRole === "SPV_FINANCE" || currentRole === AREA_MANAGER_ROLE_ID);

  const canCancel =
    currentRole === PEMOHON_ROLE_ID &&
    (request.status === "PENDING" || request.status === "REVISION") &&
    Boolean(onCancelRequest);

  const handleConfirmCancel = () => {
    setError(null);
    if (!cancelReason.trim()) {
      setError("Mohon isi alasan pembatalan pengajuan.");
      return;
    }
    onCancelRequest?.(
      request.id,
      currentUser?.name || request.requesterName,
      cancelReason.trim()
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4 print:static print:block print:bg-transparent print:p-0">
      <div className="no-print flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-slate-500">
                {request.requestNumber}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              {request.title}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowA4Preview(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              <Printer className="h-3.5 w-3.5 text-[#4a2c1d]" />
              Dokumen A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Meta Info */}
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
            <div>
              <span className="text-slate-400">Pemohon</span>
              <p className="font-semibold text-slate-800">
                {request.requesterName}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Divisi</span>
              <p className="font-semibold text-slate-800">{request.division}</p>
            </div>
            <div className="col-span-2">
              <span className="text-slate-400">Latar Belakang / Keperluan</span>
              <p className="font-medium text-slate-700">{request.purpose}</p>
            </div>
            <div className="col-span-2 flex items-center gap-1 text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              Diajukan pada {formatDateTime(request.createdAt)}
            </div>
          </div>

          {/* Items */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Rincian Barang ({request.items.length})
            </h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {request.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-800">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.quantity} {item.unit} ×{" "}
                      {formatRupiah(item.estimatedPrice)}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(item.quantity * item.estimatedPrice)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between bg-slate-50 px-3.5 py-3 text-sm font-bold text-slate-900">
                <span>Total Estimasi</span>
                <span>{formatRupiah(request.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Cancellation Notice (visible to all signers & awaiting signers) */}
          {request.status === "CANCELLED" && (
            <div className="rounded-xl border border-stone-300 bg-stone-100 p-3.5 text-xs text-stone-800 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                <Ban className="h-4 w-4 text-stone-600" />
                Pengajuan Dibatalkan oleh {request.cancelledBy || request.requesterName}
              </div>
              {request.cancelledReason && (
                <p className="text-stone-700">
                  <strong>Alasan:</strong> {request.cancelledReason}
                </p>
              )}
              {request.cancelledAt && (
                <p className="text-[11px] text-stone-500">
                  Dibatalkan pada {formatDateTime(request.cancelledAt)}
                </p>
              )}
            </div>
          )}

          {/* Revision Note if revision requested */}
          {request.status === "REVISION" && request.revisionNote && (
            <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-900">
              <div>
                <span className="font-semibold">
                  Perlu Revisi (oleh {request.revisionBy || "Peninjau"}):{" "}
                </span>
                {request.revisionNote}
              </div>
              {currentRole === PEMOHON_ROLE_ID && onEditRevision && (
                <button
                  type="button"
                  onClick={() => onEditRevision(request)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Perbaiki &amp; Ajukan Ulang
                </button>
              )}
            </div>
          )}

          {/* Rejection Reason if rejected + User Follow-up Actions */}
          {request.status === "REJECTED" && (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <div>
                <span className="font-semibold">
                  Ditolak oleh {request.rejectedBy || "Peninjau"}:{" "}
                </span>
                {request.rejectionReason || "Pengajuan ditolak."}
              </div>
              {currentRole === PEMOHON_ROLE_ID && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {onDuplicateResubmit && (
                    <button
                      type="button"
                      onClick={() => onDuplicateResubmit(request)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c5843] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#694836]"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                      Buat Pengajuan Baru dari Data Ini
                    </button>
                  )}
                  {onDeleteRequest && (
                    <button
                      type="button"
                      onClick={() => onDeleteRequest(request.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Attachments (only Pemohon can add/remove) */}
          <AttachmentUploader
            attachments={request.attachments ?? []}
            onChange={(next) => onUpdateAttachments?.(request.id, next)}
            readOnly={
              currentRole !== PEMOHON_ROLE_ID ||
              request.status === "REJECTED" ||
              request.status === "CANCELLED" ||
              request.status === "PURCHASED"
            }
          />

          {/* Dynamic Signatures */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Lembar Pengesahan &amp; Tanda Tangan Digital
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SignatureCard
                title={`Pemohon • ${request.division}`}
                signature={request.requesterSignature}
              />
              {mengetahuiSlots.map((slot) => (
                <SignatureCard
                  key={slot.id}
                  title={`Mengetahui • ${slot.roleLabel}`}
                  signature={slot.signature}
                />
              ))}
              <SignatureCard
                title={`Menyetujui • ${adminConfig.areaManagerConfig.label}`}
                signature={request.areaManagerSignature}
              />
            </div>
          </div>

          {/* Signing Action Panel */}
          {showSigningPanel && (
            <div className="space-y-4 rounded-xl border border-stone-200 bg-stone-50/60 p-4">
              <div className="flex items-center gap-2">
                <PenLine className="h-4 w-4 text-[#4a2c1d]" />
                <h3 className="text-sm font-semibold text-stone-900">
                  {actionTitle}
                </h3>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Lengkap Penanda Tangan
                </label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>

              {activeAction === "SIGN" ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        Pratinjau Halaman A4
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowInlineA4((prev) => !prev)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        {showInlineA4 ? (
                          <>
                            <EyeOff className="h-3 w-3" />
                            Sembunyikan
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" />
                            Tampilkan A4
                          </>
                        )}
                      </button>
                    </div>
                    {showInlineA4 && (
                      <ScaledA4Preview
                        request={request}
                        adminConfig={adminConfig}
                        draftSignature={
                          signatureUrl
                            ? {
                                role: currentRole,
                                signerName,
                                dataUrl: signatureUrl,
                              }
                            : null
                        }
                      />
                    )}
                  </div>

                  <SignaturePad
                    label={`Tanda Tangan ${currentRoleLabel}`}
                    onChange={handleSigChange}
                    savedSignatureUrl={savedSignatureUrl}
                    height={150}
                  />
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNoteInput("");
                        setActiveAction("DECLINE");
                      }}
                      className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Tolak
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNoteInput("");
                        setActiveAction("REVISION");
                      }}
                      className="flex items-center justify-center gap-1 rounded-xl border border-orange-200 bg-white px-2.5 py-2.5 text-xs font-semibold text-orange-600 hover:bg-orange-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Revisi
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSign}
                      className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {actionButtonLabel}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={
                      activeAction === "REVISION"
                        ? "Tulis catatan bagian yang perlu direvisi oleh Pemohon..."
                        : "Tulis alasan penolakan..."
                    }
                    className={`w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 outline-none ${
                      activeAction === "REVISION"
                        ? "border-orange-200 focus:border-orange-500"
                        : "border-rose-200 focus:border-rose-500"
                    }`}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setActiveAction("SIGN");
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                    >
                      Batal
                    </button>
                    {activeAction === "REVISION" ? (
                      <button
                        type="button"
                        onClick={handleConfirmRevision}
                        className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        Kirim Permintaan Revisi
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleConfirmReject}
                        className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Konfirmasi Tolak
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Cancel Request Option (Pemohon only while PENDING / REVISION) */}
          {canCancel && (
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-3">
              {!showCancelBox ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-stone-600">
                    Ingin membatalkan pengajuan ini?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setShowCancelBox(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Batalkan Pengajuan
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-stone-800">
                    Konfirmasi Pembatalan Pengajuan
                  </p>
                  {error && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                      {error}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Tulis alasan pembatalan (akan terlihat oleh pihak yang sudah/akan tanda tangan)..."
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelBox(false)}
                      className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCancel}
                      className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Ya, Batalkan Pengajuan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Purchase Completion */}
          {canMarkPurchased && (
            <button
              type="button"
              onClick={() => onMarkPurchased(request.id)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4a2c1d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#3a2216]"
            >
              <ShoppingBag className="h-4 w-4" />
              Tandai Sudah Dibeli / Selesai
            </button>
          )}
        </div>
      </div>

      {showA4Preview && (
        <A4DocumentPreview
          request={request}
          adminConfig={adminConfig}
          onClose={() => setShowA4Preview(false)}
        />
      )}
    </div>
  );
}
