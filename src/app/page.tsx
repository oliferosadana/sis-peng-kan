"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  ShoppingBag,
  ChevronRight,
  Stamp,
  Upload,
  RotateCcw,
  Sliders,
  LogOut,
  User as UserIcon,
  Ban,
  Archive,
  Bell,
  MessageCircle,
  FileEdit,
  Trash2,
} from "lucide-react";
import LoginScreen from "@/components/LoginScreen";
import ProcurementForm from "@/components/ProcurementForm";
import RequestDetailModal from "@/components/RequestDetailModal";
import SavedSignatureModal from "@/components/SavedSignatureModal";
import WhatsappModal from "@/components/WhatsappModal";
import {
  AdminConfig,
  AREA_MANAGER_ROLE_ID,
  DEFAULT_ADMIN_CONFIG,
  getRoleLabel,
  PEMOHON_ROLE_ID,
} from "@/lib/adminConfig";
import {
  ADMIN_ROLE_ID,
  UserAccount,
} from "@/lib/userAccounts";
import {
  deleteRequestRemote,
  fetchAdminConfigRemote,
  fetchRequestsPagedRemote,
  fetchRequestsRemote,
  fetchSessionUserRemote,
  logoutRemote,
  replaceAttachmentsRemote,
  saveUserSignatureRemote,
  signAreaManagerRemote,
  signMengetahuiRemote,
  updateRequestStatusRemote,
  upsertRequestRemote,
} from "@/lib/dataService";
import { SavedSignaturesMap } from "@/lib/signatureStorage";
import {
  clearProcurementDraft,
  loadProcurementDraft,
  ProcurementDraft,
} from "@/lib/draftStorage";
import {
  AttachmentItem,
  ProcurementRequest,
  RequestStatus,
  UserRole,
} from "@/types/procurement";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { stripHtmlToText } from "@/lib/richText";
import { matchesSignerSlot } from "@/lib/signerMatch";

const STORAGE_KEY = "office_procurement_requests_v3";

const SAMPLE_SIGNATURE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="80" viewBox="0 0 220 80"><path d="M18,55 C35,20 55,20 60,52 C65,65 82,25 98,42 C110,55 128,30 148,46 C165,58 182,35 202,42" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/></svg>`
  );

const INITIAL_REQUESTS: ProcurementRequest[] = [
  {
    id: "sample-1",
    requestNumber: "001/MKT-A6/XII/2026",
    city: "Balikpapan",
    letterDate: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    recipientName: "Bapak Eko Agung Suprobo",
    recipientTitle: "Area Manager Kalimantan (A6)",
    title: "Pengajuan Dana Kebutuhan Website Resmi",
    requesterId: "u-lutfi",
    requesterName: "Lutfi Nur Abdurahman",
    division: "Marketing & Promotion (A6)",
    purpose:
      "Untuk memudahkan pelanggan mendapatkan informasi produk, promo, lokasi outlet, dan akses pemesanan online.",
    items: [
      {
        id: "i1",
        name: "Kebutuhan website resmi Amanda Brownies Kalimantan",
        quantity: 1,
        unit: "paket",
        estimatedPrice: 550000,
      },
    ],
    totalAmount: 550000,
    status: "PENDING",
    requesterSignature: {
      signerName: "Lutfi Nur Abdurahman",
      role: PEMOHON_ROLE_ID,
      label: "Pemohon (Marketing & Promotion (A6))",
      dataUrl: SAMPLE_SIGNATURE,
      signedAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    },
    mengetahuiSlots: [
      {
        id: "SPV_MARKETING",
        roleLabel: "SPV Marketing",
        subtitle: "Area SPV Marketing (A6)",
        defaultName: "M. Aulia Rahman",
        signature: {
          signerName: "M. Aulia Rahman",
          role: "SPV_MARKETING",
          label: "Mengetahui (SPV Marketing)",
          dataUrl: SAMPLE_SIGNATURE,
          signedAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
        },
      },
      {
        id: "SPV_FINANCE",
        roleLabel: "SPV Finance",
        subtitle: "Area SPV FA (A6)",
        defaultName: "Fahreza Ramadanu",
      },
    ],
    createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
  },
  {
    id: "sample-2",
    requestNumber: "002/OPS-A6/XII/2026",
    city: "Balikpapan",
    letterDate: new Date(Date.now() - 86400 * 1000).toISOString(),
    recipientName: "Bapak Eko Agung Suprobo",
    recipientTitle: "Area Manager Kalimantan (A6)",
    title: "Pengadaan Rak Penyimpanan Gudang",
    requesterId: "u-rizky",
    requesterName: "Rizky Maulana",
    division: "Operasional",
    purpose: "Penataan stok bahan baku di gudang utama",
    items: [
      {
        id: "i3",
        name: "Rak Besi Heavy Duty 5 Susun",
        quantity: 2,
        unit: "unit",
        estimatedPrice: 850000,
      },
    ],
    totalAmount: 1700000,
    status: "APPROVED",
    requesterSignature: {
      signerName: "Rizky Maulana",
      role: PEMOHON_ROLE_ID,
      label: "Pemohon (Operasional)",
      dataUrl: SAMPLE_SIGNATURE,
      signedAt: new Date(Date.now() - 86400 * 1000).toISOString(),
    },
    mengetahuiSlots: [
      {
        id: "SPV_OPERASIONAL",
        roleLabel: "SPV Operasional",
        subtitle: "Area SPV Operasional (A6)",
        defaultName: "Hendrik Saputra",
        signature: {
          signerName: "Hendrik Saputra",
          role: "SPV_OPERASIONAL",
          label: "Mengetahui (SPV Operasional)",
          dataUrl: SAMPLE_SIGNATURE,
          signedAt: new Date(Date.now() - 72000 * 1000).toISOString(),
        },
      },
    ],
    areaManagerSignature: {
      signerName: "Eko Agung Suprobo",
      role: AREA_MANAGER_ROLE_ID,
      label: "Menyetujui (Area Manager)",
      dataUrl: SAMPLE_SIGNATURE,
      signedAt: new Date(Date.now() - 43200 * 1000).toISOString(),
    },
    createdAt: new Date(Date.now() - 86400 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 43200 * 1000).toISOString(),
  },
];

const STATUS_META: Record<
  RequestStatus,
  {
    label: string;
    badge: string;
    cardAccent: string;
    icon: React.ReactNode;
  }
> = {
  PENDING: {
    label: "Dalam Proses",
    badge: "bg-[#fdf1e2] text-[#8a5523] border border-[#f2d6b3]",
    cardAccent: "border-l-4 border-l-[#e6b47a]",
    icon: <Clock className="h-3.5 w-3.5 text-[#a66c33]" />,
  },
  REVISION: {
    label: "Perlu Revisi",
    badge: "bg-[#fcebe0] text-[#944d25] border border-[#f2ccb3]",
    cardAccent: "border-l-4 border-l-[#e59f75]",
    icon: <RotateCcw className="h-3.5 w-3.5 text-[#b06034]" />,
  },
  APPROVED: {
    label: "Disetujui",
    badge: "bg-[#e7f3ec] text-[#2e6646] border border-[#c5e0d0]",
    cardAccent: "border-l-4 border-l-[#7eb896]",
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#3c7d57]" />,
  },
  PURCHASED: {
    label: "Selesai",
    badge: "bg-[#e6f1f4] text-[#2d5d69] border border-[#c4dce2]",
    cardAccent: "border-l-4 border-l-[#7fb3c0]",
    icon: <ShoppingBag className="h-3.5 w-3.5 text-[#3b7280]" />,
  },
  REJECTED: {
    label: "Ditolak",
    badge: "bg-[#fbe9ec] text-[#8c3b49] border border-[#efc9cf]",
    cardAccent: "border-l-4 border-l-[#df9aa6]",
    icon: <XCircle className="h-3.5 w-3.5 text-[#a64b5b]" />,
  },
  CANCELLED: {
    label: "Dibatalkan",
    badge: "bg-stone-200/80 text-stone-700 border border-stone-300",
    cardAccent: "border-l-4 border-l-stone-400",
    icon: <Ban className="h-3.5 w-3.5 text-stone-600" />,
  },
};

type ReviewerFilter = "ALL" | "NEEDS_SIGN" | "SIGNED" | "ARCHIVE";
type OwnerFilter = RequestStatus | "ALL" | "ARCHIVE";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function isArchivedRequest(req: ProcurementRequest, nowMs: number): boolean {
  if (req.status === "PURCHASED") return true;
  if (req.status === "APPROVED") {
    const approvedIso = req.areaManagerSignature?.signedAt ?? req.updatedAt;
    const approvedTime = new Date(approvedIso).getTime();
    if (!Number.isNaN(approvedTime) && nowMs - approvedTime >= TWENTY_FOUR_HOURS_MS) {
      return true;
    }
  }
  return false;
}

function needsMySignature(
  req: ProcurementRequest,
  role: UserRole,
  userId?: string
): boolean {
  if (req.status !== "PENDING") return false;
  const slots = req.mengetahuiSlots ?? [];

  if (role === AREA_MANAGER_ROLE_ID) {
    return (
      slots.every((s) => Boolean(s.signature)) && !req.areaManagerSignature
    );
  }

  const myIndex = slots.findIndex((s) =>
    matchesSignerSlot(s.id, userId, role)
  );
  if (myIndex === -1) return false;
  if (slots[myIndex].signature) return false;
  if (req.approvalMode === "PARALLEL") return true;
  return slots.slice(0, myIndex).every((prev) => Boolean(prev.signature));
}

function signedByMe(
  req: ProcurementRequest,
  role: UserRole,
  userId?: string
): boolean {
  if (role === AREA_MANAGER_ROLE_ID) return Boolean(req.areaManagerSignature);
  const slotMatch = (req.mengetahuiSlots ?? []).find((s) =>
    matchesSignerSlot(s.id, userId, role)
  );
  if (slotMatch) return Boolean(slotMatch.signature);
  if (role === PEMOHON_ROLE_ID) return Boolean(req.requesterSignature);
  return false;
}

function isCancelledRelevantToReviewer(
  req: ProcurementRequest,
  role: UserRole,
  userId?: string
): boolean {
  if (req.status !== "CANCELLED") return false;
  if (role === AREA_MANAGER_ROLE_ID) {
    // Show to Area Manager if they already signed OR all Mengetahui had signed before cancellation
    return (
      Boolean(req.areaManagerSignature) ||
      (req.mengetahuiSlots ?? []).every((s) => Boolean(s.signature))
    );
  }
  return (req.mengetahuiSlots ?? []).some((s) =>
    matchesSignerSlot(s.id, userId, role)
  );
}

export default function HomePage() {
  const [hydrated, setHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [adminConfig, setAdminConfig] =
    useState<AdminConfig>(DEFAULT_ADMIN_CONFIG);
  const [requests, setRequests] =
    useState<ProcurementRequest[]>(INITIAL_REQUESTS);
  const [hasMoreRequests, setHasMoreRequests] = useState(false);
  const [loadingMoreRequests, setLoadingMoreRequests] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [filter, setFilter] = useState<OwnerFilter>("ALL");
  const [reviewerFilter, setReviewerFilter] = useState<ReviewerFilter>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [editingRequest, setEditingRequest] =
    useState<ProcurementRequest | null>(null);
  const [showSavedSigModal, setShowSavedSigModal] = useState(false);
  const [showWhatsappModal, setShowWhatsappModal] = useState(false);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignaturesMap>(
    {}
  );
  const [selectedRequest, setSelectedRequest] =
    useState<ProcurementRequest | null>(null);
  const [savedDraft, setSavedDraft] = useState<ProcurementDraft | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const timeout = <T,>(promise: Promise<T>, fallback: T): Promise<T> =>
          Promise.race([
            promise.catch(() => fallback),
            new Promise<T>((resolve) =>
              setTimeout(() => resolve(fallback), 5000)
            ),
          ]);

        const sessionRes = await timeout(fetchSessionUserRemote(), {
          user: null,
          savedSignatureUrl: null,
        });
        if (!active) return;

        if (sessionRes.user) {
          setCurrentUser(sessionRes.user);
          setSavedDraft(loadProcurementDraft(sessionRes.user.id));
          if (!sessionRes.user.whatsappNumber) {
            setShowWhatsappModal(true);
          }
          if (sessionRes.savedSignatureUrl) {
            setSavedSignatures({
              [sessionRes.user.id]: {
                dataUrl: sessionRes.savedSignatureUrl,
                updatedAt: new Date().toISOString(),
              },
            });
          }
        }
        setNowMs(Date.now());
        setHydrated(true);

        const [loadedConfig, pagedRequests] = await Promise.all([
          timeout(fetchAdminConfigRemote(), DEFAULT_ADMIN_CONFIG),
          sessionRes.user
            ? timeout(fetchRequestsPagedRemote({ limit: 40, offset: 0 }), {
                requests: INITIAL_REQUESTS,
                total: INITIAL_REQUESTS.length,
                hasMore: false,
              })
            : Promise.resolve({ requests: [], total: 0, hasMore: false }),
        ]);
        if (!active) return;
        setAdminConfig(loadedConfig);
        if (sessionRes.user) {
          setRequests(pagedRequests.requests);
          setHasMoreRequests(pagedRequests.hasMore);
        }
      } finally {
        if (active) {
          setNowMs(Date.now());
          setHydrated(true);
        }
      }
    })();
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#faf8f5] text-xs text-stone-500">
        Memuat sistem pengadaan...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginScreen
        adminConfig={adminConfig}
        onLoginSuccess={async (u) => {
          setCurrentUser(u);
          setSavedDraft(loadProcurementDraft(u.id));
          if (!u.whatsappNumber) {
            setShowWhatsappModal(true);
          }
          if (u.savedSignatureUrl) {
            setSavedSignatures((prev) => ({
              ...prev,
              [u.id]: {
                dataUrl: u.savedSignatureUrl as string,
                updatedAt: new Date().toISOString(),
              },
            }));
          }
          setFilter("ALL");
          setReviewerFilter("ALL");
          const [loadedConfig, loadedRequests] = await Promise.all([
            fetchAdminConfigRemote(),
            fetchRequestsRemote([]),
          ]);
          setAdminConfig(loadedConfig);
          setRequests(loadedRequests);
        }}
      />
    );
  }

  const role = currentUser.roleId;
  const isPemohon = role === PEMOHON_ROLE_ID;
  const isAdmin = role === ADMIN_ROLE_ID;
  const isReviewer = !isPemohon && !isAdmin;

  const handleLogout = async () => {
    await logoutRemote();
    setCurrentUser(null);
    setShowForm(false);
    setSelectedRequest(null);
  };

  const handleSaveSignature = async (
    userId: string,
    dataUrl: string | null
  ) => {
    setSavedSignatures((prev) => {
      const next = { ...prev };
      if (dataUrl) {
        next[userId] = { dataUrl, updatedAt: new Date().toISOString() };
      } else {
        delete next[userId];
      }
      return next;
    });
    await saveUserSignatureRemote(userId, dataUrl);
  };

  const persistRequests = (next: ProcurementRequest[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      try {
        const compacted = next.map((req) => ({
          ...req,
          attachments: req.attachments?.map((att) =>
            att.type === "application/pdf" && att.renderedPages?.length
              ? { ...att, dataUrl: att.renderedPages[0].dataUrl }
              : att
          ),
        }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
      } catch {
        // ignore if still exceeding quota
      }
    }
  };

  const handleCreate = async (newReq: ProcurementRequest) => {
    setRequests((prev) => {
      const exists = prev.some((r) => r.id === newReq.id);
      const next = exists
        ? prev.map((r) => (r.id === newReq.id ? newReq : r))
        : [newReq, ...prev];
      persistRequests(next);
      return next;
    });
    setShowForm(false);
    setEditingRequest(null);
    await upsertRequestRemote(newReq);
  };

  const handleRequestRevision = async (
    id: string,
    revisionBy: string,
    note: string
  ) => {
    const now = new Date().toISOString();
    setRequests((prev) => {
      const next = prev.map((req) =>
        req.id === id
          ? {
            ...req,
            status: "REVISION" as const,
            revisionBy,
            revisionNote: note,
            updatedAt: now,
          }
          : req
      );
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    await updateRequestStatusRemote(id, {
      status: "REVISION",
      revision_by: revisionBy,
      revision_note: note,
    });
  };

  const handleSign = async (
    id: string,
    signerRole: UserRole,
    signerName: string,
    signatureUrl: string
  ) => {
    const now = new Date().toISOString();
    const roleLabel = getRoleLabel(signerRole, adminConfig);
    const record = {
      signerName,
      role: signerRole,
      label:
        signerRole === AREA_MANAGER_ROLE_ID
          ? `Menyetujui (${roleLabel})`
          : `Mengetahui (${roleLabel})`,
      dataUrl: signatureUrl,
      signedAt: now,
    };

    setRequests((prev) => {
      const next = prev.map((req) => {
        if (req.id !== id) return req;
        if (signerRole === AREA_MANAGER_ROLE_ID) {
          return {
            ...req,
            areaManagerSignature: record,
            status: "APPROVED" as const,
            updatedAt: now,
          };
        }
        return {
          ...req,
          updatedAt: now,
          mengetahuiSlots: (req.mengetahuiSlots ?? []).map((slot) =>
            slot.id === signerRole ? { ...slot, signature: record } : slot
          ),
        };
      });
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    if (signerRole === AREA_MANAGER_ROLE_ID) {
      await signAreaManagerRemote(id, record);
    } else {
      await signMengetahuiRemote(id, signerRole, record);
    }
  };

  const handleReject = async (id: string, rejectedBy: string, reason: string) => {
    const now = new Date().toISOString();
    setRequests((prev) => {
      const next = prev.map((req) =>
        req.id === id
          ? {
            ...req,
            status: "REJECTED" as const,
            rejectedBy,
            rejectionReason: reason,
            updatedAt: now,
          }
          : req
      );
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    await updateRequestStatusRemote(id, {
      status: "REJECTED",
      rejected_by: rejectedBy,
      rejection_reason: reason,
    });
  };

  const handleMarkPurchased = async (id: string) => {
    const now = new Date().toISOString();
    setRequests((prev) => {
      const next = prev.map((req) =>
        req.id === id
          ? { ...req, status: "PURCHASED" as const, updatedAt: now }
          : req
      );
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    await updateRequestStatusRemote(id, { status: "PURCHASED" });
  };

  const handleUpdateAttachments = async (
    id: string,
    attachments: AttachmentItem[]
  ) => {
    const now = new Date().toISOString();
    setRequests((prev) => {
      const next = prev.map((req) =>
        req.id === id ? { ...req, attachments, updatedAt: now } : req
      );
      persistRequests(next);
      return next;
    });
    setSelectedRequest((prev) =>
      prev && prev.id === id ? { ...prev, attachments, updatedAt: now } : prev
    );
    await replaceAttachmentsRemote(id, attachments);
  };

  const handleCancelRequest = async (
    id: string,
    cancelledBy: string,
    reason: string
  ) => {
    const now = new Date().toISOString();
    setRequests((prev) => {
      const next = prev.map((req) =>
        req.id === id
          ? {
            ...req,
            status: "CANCELLED" as const,
            cancelledBy,
            cancelledReason: reason,
            cancelledAt: now,
            updatedAt: now,
          }
          : req
      );
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    await updateRequestStatusRemote(id, {
      status: "CANCELLED",
      cancelled_by: cancelledBy,
      cancelled_reason: reason,
      cancelled_at: now,
    });
  };

  const handleDuplicateResubmit = (rejectedReq: ProcurementRequest) => {
    setSelectedRequest(null);
    setEditingRequest({
      ...rejectedReq,
      id: crypto.randomUUID(),
      requestNumber: "",
      status: "PENDING",
      rejectionReason: undefined,
      rejectedBy: undefined,
      areaManagerSignature: undefined,
      mengetahuiSlots: (rejectedReq.mengetahuiSlots ?? []).map((s) => ({
        ...s,
        signature: undefined,
      })),
    });
    setShowForm(true);
  };

  const handleDeleteRequest = async (id: string) => {
    setRequests((prev) => {
      const next = prev.filter((r) => r.id !== id);
      persistRequests(next);
      return next;
    });
    setSelectedRequest(null);
    await deleteRequestRemote(id);
  };

  // Scope requests by user account:
  // - Pemohon sees only their own requests
  // - Mengetahui & Area Manager see requests requiring or having their signature, plus cancelled ones assigned to them
  // - Admin sees all requests
  const roleScopedRequests = isPemohon
    ? requests.filter(
      (r) =>
        r.requesterId === currentUser.id ||
        (!r.requesterId && r.requesterName === currentUser.name) ||
        (r.mengetahuiSlots ?? []).some((s) =>
          matchesSignerSlot(s.id, currentUser.id, role)
        )
    )
    : isReviewer
      ? requests.filter(
        (r) =>
          needsMySignature(r, role, currentUser.id) ||
          signedByMe(r, role, currentUser.id) ||
          isCancelledRelevantToReviewer(r, role, currentUser.id)
      )
      : requests;

  const activeScopedRequests = roleScopedRequests.filter(
    (r) => !isArchivedRequest(r, nowMs)
  );
  const archivedScopedRequests = roleScopedRequests.filter((r) =>
    isArchivedRequest(r, nowMs)
  );

  const filteredRequests = isReviewer
    ? reviewerFilter === "ARCHIVE"
      ? archivedScopedRequests
      : activeScopedRequests.filter((r) => {
        if (reviewerFilter === "NEEDS_SIGN")
          return needsMySignature(r, role, currentUser.id);
        if (reviewerFilter === "SIGNED")
          return signedByMe(r, role, currentUser.id);
        return true;
      })
    : filter === "ARCHIVE"
      ? archivedScopedRequests
      : filter === "ALL"
        ? activeScopedRequests
        : activeScopedRequests.filter((r) => r.status === filter);

  const pendingCount = isReviewer
    ? activeScopedRequests.filter((r) =>
        needsMySignature(r, role, currentUser.id)
      ).length
    : activeScopedRequests.filter((r) => r.status === "PENDING").length;

  const revisionCount = activeScopedRequests.filter(
    (r) => r.status === "REVISION"
  ).length;

  const activeRoleLabel = getRoleLabel(role, adminConfig);
  const roleHintText = isAdmin
    ? `Masuk sebagai ${currentUser.name} (Admin). Kelola akun pengguna, daftar pihak Mengetahui, dan pengaturan surat di Panel Admin.`
    : isPemohon
      ? `Halo ${currentUser.name} (${currentUser.division}). Pilih pihak yang perlu Mengetahui saat membuat pengajuan; penyetuju akhir adalah ${adminConfig.areaManagerConfig.label}.`
      : role === AREA_MANAGER_ROLE_ID
        ? `Halo ${currentUser.name} (${activeRoleLabel}). Menampilkan pengajuan yang sudah ditandatangani seluruh pihak Mengetahui.`
        : `Halo ${currentUser.name} (${activeRoleLabel}). Menampilkan pengajuan yang memilih Anda sebagai pihak Mengetahui.`;

  const userSavedSignature = savedSignatures[currentUser.id]?.dataUrl ?? null;

  return (
    <div className="min-h-dvh bg-[#fafafa] pb-24 text-zinc-950 sm:pb-12">
      <div className="no-print">
        {/* Top App Bar (Amanda OS Style) */}
        <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md transition-all">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-2.5 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/amanda-logo.png"
                alt="Logo Amanda 1999"
                className="h-6 w-auto shrink-0 object-contain sm:h-8"
              />
              <span className="truncate text-xs font-bold tracking-tight text-zinc-900 sm:hidden">
                SIPRIMA
              </span>
              <div className="hidden h-6 w-px bg-zinc-200 sm:block" />
              <div className="hidden flex-col sm:flex">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-semibold tracking-tight text-zinc-950">
                    Amanda OS
                  </span>
                  <span className="font-mono text-zinc-300">/</span>
                  <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    pengadaan-kantor
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Pengajuan &amp; Tanda Tangan Digital
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Logged-in User Badge */}
              <div className="flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2 py-1.5 sm:gap-1.5 sm:px-2.5">
                <UserIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="max-w-[76px] truncate text-xs font-semibold text-zinc-800 sm:max-w-[140px] md:max-w-none">
                  {currentUser.name}
                </span>
                <span className="hidden rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700 md:inline">
                  {activeRoleLabel}
                </span>
              </div>

              {/* WhatsApp Number Quick Button */}
              <button
                type="button"
                onClick={() => setShowWhatsappModal(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition sm:px-2.5 ${currentUser.whatsappNumber
                  ? "border-[#cfe3d6] bg-[#f3faf5] text-[#2e6646] hover:bg-[#e7f3ec]"
                  : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  }`}
                title={
                  currentUser.whatsappNumber
                    ? `WhatsApp: ${currentUser.whatsappNumber} (klik untuk ubah)`
                    : "Klik untuk mengisi nomor WhatsApp notifikasi"
                }
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {currentUser.whatsappNumber
                    ? currentUser.whatsappNumber
                    : "Isi No. WA"}
                </span>
              </button>

              {/* Admin Panel Link (Admin only) */}
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 sm:px-3"
                >
                  <Sliders className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    <span className="hidden sm:inline">Panel </span>Admin
                  </span>
                </Link>
              )}

              {/* Desktop Create Button (Pemohon only) */}
              {isPemohon && (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="hidden items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 sm:inline-flex"
                >
                  <Plus className="h-4 w-4" />
                  Buat Pengajuan
                </button>
              )}

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-rose-50 hover:text-rose-700"
                title="Keluar Akun"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6 lg:px-8">
          {/* Prompt to fill WhatsApp number for notifications */}
          {!currentUser.whatsappNumber && (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 sm:items-center">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <MessageCircle className="h-4 w-4" />
                </div>
                <div className="text-xs text-amber-900">
                  <p className="font-bold">
                    Nomor WhatsApp belum diisi
                  </p>
                  <p className="text-[11px] text-amber-800/90">
                    Silakan lengkapi nomor WhatsApp aktif Anda agar dapat
                    menerima notifikasi pengajuan &amp; persetujuan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsappModal(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2e6646] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#245238]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Isi Nomor WhatsApp
              </button>
            </div>
          )}

          {/* Role Hint & Personal Wet Signature */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="ecosystem-panel flex items-center rounded-xl px-4 py-3 text-xs leading-relaxed text-zinc-600 md:col-span-7">
              {roleHintText}
            </div>

            <div className="ecosystem-panel flex items-center justify-between gap-3 rounded-xl px-4 py-3 md:col-span-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500">
                  {userSavedSignature ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={userSavedSignature}
                      alt="TTD Tersimpan"
                      className="max-h-full max-w-full object-contain p-0.5"
                    />
                  ) : (
                    <Stamp className="h-4.5 w-4.5 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-900">
                    TTD Basah • {currentUser.name}
                  </p>
                  <p className="truncate text-[11px] text-zinc-500">
                    {userSavedSignature
                      ? "Tersimpan & siap dipakai"
                      : "Belum ada TTD tersimpan"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedSigModal(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100"
              >
                <Upload className="h-3.5 w-3.5" />
                {userSavedSignature ? "Atur" : "Upload"}
              </button>
            </div>
          </div>

          {/* Unfinished Draft Banner (Pemohon only) */}
          {isPemohon && savedDraft && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#d9c8b6] bg-[#faf5ef] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 sm:items-center">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#efe5da] text-[#6d4c3a]">
                  <FileEdit className="h-4 w-4" />
                </div>
                <div className="text-xs text-stone-800">
                  <p className="font-bold">
                    Draft Surat Belum Selesai:{" "}
                    <span className="text-[#6d4c3a]">
                      {savedDraft.title || "(Belum ada perihal)"}
                    </span>
                  </p>
                  <p className="text-[11px] text-stone-500">
                    No: {savedDraft.requestNumber} • Disimpan{" "}
                    {formatDateTime(savedDraft.savedAt)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearProcurementDraft(currentUser.id);
                    setSavedDraft(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                  title="Hapus Draft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRequest(null);
                    setShowForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c5843] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#694836]"
                >
                  <FileEdit className="h-3.5 w-3.5" />
                  Lanjutkan Draft
                </button>
              </div>
            </div>
          )}

          {/* Action Notification Banner (when user action is needed) */}
          {isReviewer && pendingCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#efc9ab] bg-[#fbe8d8] px-4 py-3 text-xs text-[#7d411c]">
              <div className="flex items-center gap-2.5 font-semibold">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#944d25]">
                  <Bell className="h-4 w-4" />
                </span>
                <span>
                  Ada {pendingCount} pengajuan yang menunggu tanda tangan Anda.
                </span>
              </div>
              {reviewerFilter !== "NEEDS_SIGN" && (
                <button
                  type="button"
                  onClick={() => setReviewerFilter("NEEDS_SIGN")}
                  className="rounded-xl bg-[#944d25] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#7a3f1d]"
                >
                  Lihat Perlu TTD
                </button>
              )}
            </div>
          )}

          {isPemohon && revisionCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f2ccb3] bg-[#fcebe0] px-4 py-3 text-xs text-[#8a451f]">
              <div className="flex items-center gap-2.5 font-semibold">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#b06034]">
                  <Bell className="h-4 w-4" />
                </span>
                <span>
                  Ada {revisionCount} pengajuan yang perlu Anda revisi.
                </span>
              </div>
              {filter !== "REVISION" && (
                <button
                  type="button"
                  onClick={() => setFilter("REVISION")}
                  className="rounded-xl bg-[#b06034] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#944d25]"
                >
                  Lihat Revisi
                </button>
              )}
            </div>
          )}

          {/* Filter Tabs (Grid + Soft Pastel Badges + Arsip) */}
          {isReviewer ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  {
                    key: "ALL",
                    label: "Semua",
                    count: activeScopedRequests.length,
                    activeClass:
                      "border border-[#d8c9b9] bg-[#efe6dc] text-[#4e382b]",
                    badgeClass: "bg-stone-100 text-stone-600",
                    activeBadgeClass: "bg-white text-[#4e382b]",
                  },
                  {
                    key: "NEEDS_SIGN",
                    label: "Perlu TTD",
                    count: pendingCount,
                    activeClass:
                      "border border-[#efc9ab] bg-[#fbe8d8] text-[#8a4b23]",
                    badgeClass: "bg-[#f4d7bf] text-[#8a4b23]",
                    activeBadgeClass: "bg-white text-[#8a4b23]",
                  },
                  {
                    key: "SIGNED",
                    label: "Sudah TTD",
                    count: activeScopedRequests.filter((r) =>
                      signedByMe(r, role)
                    ).length,
                    activeClass:
                      "border border-[#c1decc] bg-[#e5f3ea] text-[#285e3f]",
                    badgeClass: "bg-[#e5f3ea] text-[#285e3f]",
                    activeBadgeClass: "bg-white text-[#285e3f]",
                  },
                  {
                    key: "ARCHIVE",
                    label: "Arsip",
                    count: archivedScopedRequests.length,
                    activeClass:
                      "border border-[#bfd9de] bg-[#e5f1f4] text-[#2d5d69]",
                    badgeClass: "bg-[#e5f1f4] text-[#2d5d69]",
                    activeBadgeClass: "bg-white text-[#2d5d69]",
                  },
                ] as const
              ).map((tab) => {
                const active = reviewerFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setReviewerFilter(tab.key)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold transition ${active
                      ? tab.activeClass
                      : "border border-[#eae2d8] bg-white text-stone-600 hover:bg-[#faf6f1]"
                      }`}
                  >
                    {tab.key === "ARCHIVE" && (
                      <Archive className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? tab.activeBadgeClass : tab.badgeClass
                          }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
              {(
                [
                  {
                    key: "ALL",
                    label: "Semua",
                    count: activeScopedRequests.length,
                    activeClass:
                      "border border-[#d8c9b9] bg-[#efe6dc] text-[#4e382b]",
                    badgeClass: "bg-stone-100 text-stone-600",
                    activeBadgeClass: "bg-white text-[#4e382b]",
                  },
                  {
                    key: "PENDING",
                    label: "Proses",
                    count: activeScopedRequests.filter(
                      (r) => r.status === "PENDING"
                    ).length,
                    activeClass:
                      "border border-[#efd2ae] bg-[#fdf0de] text-[#8a5523]",
                    badgeClass: "bg-[#f8e1c2] text-[#8a5523]",
                    activeBadgeClass: "bg-white text-[#8a5523]",
                  },
                  {
                    key: "REVISION",
                    label: "Revisi",
                    count: activeScopedRequests.filter(
                      (r) => r.status === "REVISION"
                    ).length,
                    activeClass:
                      "border border-[#efc9ab] bg-[#fbe8d8] text-[#8a4b23]",
                    badgeClass: "bg-[#f4d7bf] text-[#8a4b23]",
                    activeBadgeClass: "bg-white text-[#8a4b23]",
                  },
                  {
                    key: "APPROVED",
                    label: "Disetujui",
                    count: activeScopedRequests.filter(
                      (r) => r.status === "APPROVED"
                    ).length,
                    activeClass:
                      "border border-[#c1decc] bg-[#e5f3ea] text-[#285e3f]",
                    badgeClass: "bg-[#e5f3ea] text-[#285e3f]",
                    activeBadgeClass: "bg-white text-[#285e3f]",
                  },
                  {
                    key: "REJECTED",
                    label: "Ditolak",
                    count: activeScopedRequests.filter(
                      (r) => r.status === "REJECTED"
                    ).length,
                    activeClass:
                      "border border-[#efc4cc] bg-[#fbe9ec] text-[#8c3b49]",
                    badgeClass: "bg-[#fbe9ec] text-[#8c3b49]",
                    activeBadgeClass: "bg-white text-[#8c3b49]",
                  },
                  {
                    key: "CANCELLED",
                    label: "Batal",
                    count: activeScopedRequests.filter(
                      (r) => r.status === "CANCELLED"
                    ).length,
                    activeClass:
                      "border border-stone-300 bg-stone-200 text-stone-800",
                    badgeClass: "bg-stone-200 text-stone-700",
                    activeBadgeClass: "bg-white text-stone-800",
                  },
                  {
                    key: "ARCHIVE",
                    label: "Arsip",
                    count: archivedScopedRequests.length,
                    activeClass:
                      "border border-[#bfd9de] bg-[#e5f1f4] text-[#2d5d69]",
                    badgeClass: "bg-[#e5f1f4] text-[#2d5d69]",
                    activeBadgeClass: "bg-white text-[#2d5d69]",
                  },
                ] as const
              ).map((tab) => {
                const active = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold transition ${active
                      ? tab.activeClass
                      : "border border-[#eae2d8] bg-white text-stone-600 hover:bg-[#faf6f1]"
                      }`}
                  >
                    {tab.key === "ARCHIVE" && (
                      <Archive className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`inline-flex min-w-4.5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? tab.activeBadgeClass : tab.badgeClass
                          }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Request List (1-col mobile, 2-col tablet/desktop) */}
          {filteredRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dfd5c9] bg-white py-12 text-center">
              <p className="text-sm font-medium text-stone-500">
                Belum ada pengajuan pada kategori ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredRequests.map((req) => {
                const meta = STATUS_META[req.status];
                const steps = [
                  { label: "Pemohon", done: Boolean(req.requesterSignature) },
                  ...(req.mengetahuiSlots ?? []).map((slot) => ({
                    label: slot.roleLabel,
                    done: Boolean(slot.signature),
                  })),
                  {
                    label: adminConfig.areaManagerConfig.label,
                    done: Boolean(req.areaManagerSignature),
                  },
                ];

                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setSelectedRequest(req)}
                    className={`flex flex-col justify-between rounded-2xl border border-[#ebe3d9] bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.99] ${meta.cardAccent}`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-stone-400">
                            {req.requestNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                          >
                            {meta.icon}
                            {meta.label}
                          </span>
                        </div>
                        <h3 className="line-clamp-2 text-sm font-semibold text-stone-800">
                          {stripHtmlToText(req.title)}
                        </h3>
                        <p className="truncate text-xs text-stone-500">
                          {req.requesterName} • {req.division}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
                    </div>

                    <div className="mt-3 w-full space-y-2.5">
                      {/* Dynamic signature progress */}
                      <div className="flex flex-wrap gap-1.5">
                        {steps.map((step, idx) => (
                          <div
                            key={`${step.label}-${idx}`}
                            className={`flex-1 min-w-[70px] rounded-lg border px-1.5 py-1 text-center text-[10px] font-semibold truncate ${step.done
                              ? "border-[#c5e0d0] bg-[#eef7f1] text-[#2e6646]"
                              : "border-[#f0eae2] bg-[#faf7f3] text-stone-400"
                              }`}
                          >
                            {step.done ? "✓ " : ""}
                            {step.label}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between border-t border-[#f2ece4] pt-2.5 text-xs">
                        <span className="text-stone-400">
                          {formatDateTime(req.createdAt)}
                        </span>
                        <span className="rounded-lg bg-[#f7efe6] px-2.5 py-0.5 font-bold text-[#6d4c3a]">
                          {formatRupiah(req.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {hasMoreRequests && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreRequests}
                onClick={async () => {
                  setLoadingMoreRequests(true);
                  try {
                    const next = await fetchRequestsPagedRemote({
                      limit: 40,
                      offset: requests.length,
                    });
                    setRequests((prev) => {
                      const existingIds = new Set(prev.map((r) => r.id));
                      const uniqueNext = next.requests.filter(
                        (r) => !existingIds.has(r.id)
                      );
                      return [...prev, ...uniqueNext];
                    });
                    setHasMoreRequests(next.hasMore);
                  } finally {
                    setLoadingMoreRequests(false);
                  }
                }}
                className="rounded-xl border border-[#e6ddd2] bg-white px-5 py-2.5 text-xs font-semibold text-[#6d4c3a] shadow-2xs transition hover:bg-[#faf6f1] disabled:opacity-60"
              >
                {loadingMoreRequests
                  ? "Memuat pengajuan..."
                  : "Muat Lebih Banyak Pengajuan"}
              </button>
            </div>
          )}
        </main>

        {/* Mobile Floating Action Button (Pemohon only) */}
        {isPemohon && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 flex justify-end px-4 sm:hidden">
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#7c5843] px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#694836] active:scale-95"
            >
              <Plus className="h-5 w-5" />
              Buat Pengajuan
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {showForm && isPemohon && (
        <ProcurementForm
          onClose={() => {
            setShowForm(false);
            setEditingRequest(null);
          }}
          onSubmit={handleCreate}
          savedSignatureUrl={userSavedSignature}
          initialRequest={editingRequest}
          initialDraft={editingRequest ? null : savedDraft}
          onDraftChange={setSavedDraft}
          adminConfig={adminConfig}
          currentUser={currentUser}
        />
      )}

      {showSavedSigModal && (
        <SavedSignatureModal
          userId={currentUser.id}
          userName={currentUser.name}
          roleLabel={activeRoleLabel}
          currentSignatureUrl={userSavedSignature}
          onSave={handleSaveSignature}
          onClose={() => setShowSavedSigModal(false)}
        />
      )}

      {showWhatsappModal && (
        <WhatsappModal
          currentNumber={currentUser.whatsappNumber}
          onSaved={(normalizedNumber) => {
            setCurrentUser((prev) =>
              prev ? { ...prev, whatsappNumber: normalizedNumber } : prev
            );
            setShowWhatsappModal(false);
          }}
          onClose={() => setShowWhatsappModal(false)}
        />
      )}

      {selectedRequest && (
        <RequestDetailModal
          request={selectedRequest}
          currentRole={role}
          savedSignatureUrl={userSavedSignature}
          adminConfig={adminConfig}
          currentUser={currentUser}
          onClose={() => setSelectedRequest(null)}
          onSign={handleSign}
          onRequestRevision={handleRequestRevision}
          onReject={handleReject}
          onMarkPurchased={handleMarkPurchased}
          onCancelRequest={handleCancelRequest}
          onDuplicateResubmit={handleDuplicateResubmit}
          onDeleteRequest={handleDeleteRequest}
          onUpdateAttachments={handleUpdateAttachments}
          onEditRevision={(req) => {
            setSelectedRequest(null);
            setEditingRequest(req);
            setShowForm(true);
          }}
        />
      )}
    </div>
  );
}
