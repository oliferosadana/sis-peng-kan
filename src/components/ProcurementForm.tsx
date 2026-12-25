"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  Plus,
  Trash2,
  X,
  Send,
  Eye,
  EyeOff,
  Check,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Users,
  Paperclip,
  PenTool,
  FileText,
  SlidersHorizontal,
  Table2,
  Save,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import SignaturePad from "./SignaturePad";
import AttachmentUploader from "./AttachmentUploader";
import AiAssistantChatDrawer from "./AiAssistantChatDrawer";
import { AiProcurementSuggestion } from "@/app/api/ai/assist/route";
import { ScaledA4Preview } from "./A4DocumentPreview";
import RichTextEditable from "./RichTextEditable";
import CustomTableEditor, {
  createCustomTableFromStandard,
  CustomTableGrid,
  CustomTableToolbar,
  extractStandardFromCustomTable,
  TableSelectionState,
} from "./CustomTableEditor";
import {
  AttachmentItem,
  CustomTableData,
  ExternalSigner,
  MengetahuiSlot,
  ProcurementItem,
  ProcurementRequest,
  SignatureLayoutMode,
} from "@/types/procurement";
import { formatLongDate, formatRupiah } from "@/lib/format";
import {
  AdminConfig,
  DEFAULT_ADMIN_CONFIG,
  generateDynamicRequestNumber,
  PEMOHON_ROLE_ID,
} from "@/lib/adminConfig";
import { UserAccount } from "@/lib/userAccounts";
import { stripHtmlToText } from "@/lib/richText";
import {
  clearProcurementDraft,
  ProcurementDraft,
  saveProcurementDraft,
} from "@/lib/draftStorage";

interface ProcurementFormProps {
  onClose: () => void;
  onSubmit: (request: ProcurementRequest) => void;
  savedSignatureUrl?: string | null;
  initialRequest?: ProcurementRequest | null;
  initialDraft?: ProcurementDraft | null;
  onDraftChange?: (draft: ProcurementDraft | null) => void;
  adminConfig?: AdminConfig;
  currentUser?: UserAccount | null;
}

const A4_WIDTH_PX = 794;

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
  initialDraft,
  onDraftChange,
  adminConfig = DEFAULT_ADMIN_CONFIG,
  currentUser,
}: ProcurementFormProps) {
  const divisions =
    adminConfig.divisions.length > 0
      ? adminConfig.divisions
      : DEFAULT_ADMIN_CONFIG.divisions;

  const seedDraft = !initialRequest ? initialDraft : null;

  const [editorMode, setEditorMode] = useState<"word" | "form">("word");
  const [requestNumber, setRequestNumber] = useState(
    () =>
      initialRequest?.requestNumber ||
      seedDraft?.requestNumber ||
      generateDynamicRequestNumber(adminConfig.letterNumberPrefix)
  );
  const [city, setCity] = useState(
    initialRequest?.city ?? seedDraft?.city ?? adminConfig.defaultCity
  );
  const [letterDate, setLetterDate] = useState(
    () =>
      seedDraft?.letterDate || toInputDate(initialRequest?.letterDate)
  );
  const [recipientName, setRecipientName] = useState(
    initialRequest?.recipientName ??
      seedDraft?.recipientName ??
      adminConfig.defaultRecipientName
  );
  const [recipientTitle, setRecipientTitle] = useState(
    initialRequest?.recipientTitle ??
      seedDraft?.recipientTitle ??
      adminConfig.defaultRecipientTitle
  );
  const [requesterName, setRequesterName] = useState(
    initialRequest?.requesterName ??
      seedDraft?.requesterName ??
      currentUser?.name ??
      adminConfig.pemohonConfig.defaultName
  );
  const [division, setDivision] = useState(
    initialRequest?.division ??
      seedDraft?.division ??
      currentUser?.division ??
      divisions[0]
  );
  const [title, setTitle] = useState(
    initialRequest?.title ?? seedDraft?.title ?? ""
  );
  const [purpose, setPurpose] = useState(
    initialRequest?.purpose ?? seedDraft?.purpose ?? ""
  );
  const [showPurposeInTable] = useState(
    initialRequest?.showPurposeInTable ??
      seedDraft?.showPurposeInTable ??
      true
  );
  const [openingGreeting, setOpeningGreeting] = useState(
    initialRequest?.openingGreeting ??
      seedDraft?.openingGreeting ??
      "Dengan Hormat,"
  );
  const [introParagraph, setIntroParagraph] = useState(
    initialRequest?.introParagraph ?? seedDraft?.introParagraph ?? ""
  );
  const [closingParagraph, setClosingParagraph] = useState(
    initialRequest?.closingParagraph ??
      seedDraft?.closingParagraph ??
      "Demikian pengajuan ini kami sampaikan. Kami mohon persetujuan Bapak agar pengajuan tersebut dapat diproses. Atas perhatian dan persetujuannya, kami mengucapkan terima kasih."
  );
  const [selectedMengetahuiIds, setSelectedMengetahuiIds] = useState<string[]>(
    () => {
      if (initialRequest?.mengetahuiSlots) {
        return initialRequest.mengetahuiSlots.map((s) => s.id);
      }
      if (seedDraft?.selectedMengetahuiIds) {
        return seedDraft.selectedMengetahuiIds;
      }
      return adminConfig.mengetahuiOptions.slice(0, 2).map((o) => o.id);
    }
  );
  const [mengetahuiCategories, setMengetahuiCategories] = useState<
    Record<string, "MENGETAHUI" | "MENYETUJUI">
  >(() => {
    if (initialRequest?.mengetahuiSlots) {
      const map: Record<string, "MENGETAHUI" | "MENYETUJUI"> = {};
      for (const s of initialRequest.mengetahuiSlots) {
        if (s.category === "MENYETUJUI") {
          map[s.id] = "MENYETUJUI";
        }
      }
      return map;
    }
    return seedDraft?.mengetahuiCategories ?? {};
  });
  const [approvalMode, setApprovalMode] = useState<"SEQUENTIAL" | "PARALLEL">(
    () =>
      initialRequest?.approvalMode ?? seedDraft?.approvalMode ?? "SEQUENTIAL"
  );
  const [signatureLayout, setSignatureLayout] = useState<SignatureLayoutMode>(
    () =>
      initialRequest?.signatureLayout ?? seedDraft?.signatureLayout ?? "AUTO"
  );
  const [items, setItems] = useState<ProcurementItem[]>(() =>
    initialRequest?.items?.length
      ? initialRequest.items
      : seedDraft?.items?.length
        ? seedDraft.items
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
    () => initialRequest?.attachments ?? seedDraft?.attachments ?? []
  );
  const [signatureUrl, setSignatureUrl] = useState<string | null>(
    savedSignatureUrl ?? null
  );
  const [showA4Preview, setShowA4Preview] = useState(false);
  const [showSignersModal, setShowSignersModal] = useState(false);
  const [showAttachmentsModal, setShowAttachmentsModal] = useState(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [showAiChat, setShowAiChat] = useState(false);
  const canUseAi =
    Boolean(adminConfig.aiConfig?.enabled) &&
    Boolean(currentUser?.aiEnabled || currentUser?.roleId === "ADMIN");
  const [useCustomTable, setUseCustomTable] = useState<boolean>(
    Boolean(initialRequest?.customTable ?? seedDraft?.useCustomTable)
  );
  const [customTable, setCustomTable] = useState<CustomTableData | null>(
    () => initialRequest?.customTable ?? seedDraft?.customTable ?? null
  );
  const [tableSelection, setTableSelection] = useState<TableSelectionState>({
    anchor: { r: 0, c: 0 },
    focus: { r: 0, c: 0 },
    rangePickMode: false,
  });
  const [customTotalAmount, setCustomTotalAmount] = useState<number>(
    () => initialRequest?.totalAmount ?? seedDraft?.customTotalAmount ?? 0
  );
  const [externalSigners, setExternalSigners] = useState<ExternalSigner[]>(
    () => initialRequest?.externalSigners ?? seedDraft?.externalSigners ?? []
  );
  const [draftNotice, setDraftNotice] = useState<string | null>(() =>
    seedDraft ? "Draft terakhir dimuat otomatis" : null
  );
  const [extName, setExtName] = useState("");
  const [extSubtitle, setExtSubtitle] = useState("");
  const [extCategory, setExtCategory] = useState<"MENGETAHUI" | "MENYETUJUI">(
    "MENGETAHUI"
  );
  const [systemSigners, setSystemSigners] = useState<
    { id: string; name: string; roleId: string; division: string }[]
  >([]);
  const [savedExternalSigners, setSavedExternalSigners] = useState<
    ExternalSigner[]
  >(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(
        `sispen_saved_ext_signers_v1_${currentUser?.id || "anon"}`
      );
      return raw ? (JSON.parse(raw) as ExternalSigner[]) : [];
    } catch {
      return [];
    }
  });
  const [error, setError] = useState<string | null>(null);

  // Track whether Standard Table (items/purpose) was modified since last Custom Table sync
  const standardDirtyRef = useRef(false);

  // Responsive scaling for A4 Word sheet
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const [paperScale, setPaperScale] = useState(1);

  useEffect(() => {
    if (editorMode !== "word") return;
    const el = workspaceRef.current;
    if (!el) return;

    const updateScale = () => {
      const padding = window.innerWidth < 640 ? 16 : 48;
      const available = el.clientWidth - padding;
      if (available > 0) {
        setPaperScale(Math.min(1, available / A4_WIDTH_PX));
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
  }, [editorMode]);

  useEffect(() => {
    let active = true;
    fetch("/api/users/signers")
      .then((res) => (res.ok ? res.json() : { signers: [] }))
      .then(
        (data: {
          signers?: { id: string; name: string; roleId: string; division: string }[];
        }) => {
          if (active && Array.isArray(data.signers)) {
            setSystemSigners(data.signers);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSignatureChange = useCallback((url: string | null) => {
    setSignatureUrl(url);
  }, []);

  const execWordFormat = (command: string) => {
    try {
      document.execCommand(command, false);
    } catch {
      // ignore if unsupported
    }
  };

  const toggleMengetahui = (id: string) => {
    setSelectedMengetahuiIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const persistSavedExternal = (next: ExternalSigner[]) => {
    setSavedExternalSigners(next);
    try {
      localStorage.setItem(
        `sispen_saved_ext_signers_v1_${currentUser?.id || "anon"}`,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  const handleAddExternalSigner = () => {
    const name = extName.trim();
    const subtitle = extSubtitle.trim() || "Pihak Eksternal";
    if (!name) return;
    const entry: ExternalSigner = {
      id: crypto.randomUUID(),
      name,
      subtitle,
      category: extCategory,
    };
    setExternalSigners((prev) => [...prev, entry]);

    // Auto-save to user's saved external signers for reuse
    const alreadySaved = savedExternalSigners.some(
      (s) =>
        s.name.toLowerCase() === name.toLowerCase() &&
        s.subtitle.toLowerCase() === subtitle.toLowerCase() &&
        s.category === extCategory
    );
    if (!alreadySaved) {
      persistSavedExternal([...savedExternalSigners, entry]);
    }

    setExtName("");
    setExtSubtitle("");
  };

  const handleUseSavedExternalSigner = (saved: ExternalSigner) => {
    const alreadyAdded = externalSigners.some(
      (s) =>
        s.name.toLowerCase() === saved.name.toLowerCase() &&
        s.subtitle.toLowerCase() === saved.subtitle.toLowerCase() &&
        s.category === saved.category
    );
    if (alreadyAdded) return;
    setExternalSigners((prev) => [
      ...prev,
      { ...saved, id: crypto.randomUUID() },
    ]);
  };

  const handleDeleteSavedExternalSigner = (id: string) => {
    persistSavedExternal(savedExternalSigners.filter((s) => s.id !== id));
  };

  const handleRemoveExternalSigner = (id: string) => {
    setExternalSigners((prev) => prev.filter((s) => s.id !== id));
  };

  const addItem = () => {
    standardDirtyRef.current = true;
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
    standardDirtyRef.current = true;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItem = (
    id: string,
    field: keyof ProcurementItem,
    value: string | number
  ) => {
    standardDirtyRef.current = true;
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const totalAmount = items.reduce(
    (sum, item) => sum + item.quantity * item.estimatedPrice,
    0
  );

  const sortedMengetahuiOptions = [...adminConfig.mengetahuiOptions].sort(
    (a, b) => {
      const aSpv =
        a.id.toUpperCase().includes("SPV") ||
        a.label.toUpperCase().includes("SPV")
          ? 0
          : 1;
      const bSpv =
        b.id.toUpperCase().includes("SPV") ||
        b.label.toUpperCase().includes("SPV")
          ? 0
          : 1;
      return aSpv - bSpv;
    }
  );

  const buildMengetahuiSlots = (): MengetahuiSlot[] => {
    const slots: MengetahuiSlot[] = [];
    for (const id of selectedMengetahuiIds) {
      const opt = sortedMengetahuiOptions.find((o) => o.id === id);
      const cat = mengetahuiCategories[id] ?? "MENGETAHUI";
      if (opt) {
        slots.push({
          id: opt.id,
          roleLabel: opt.label,
          subtitle: opt.letterSubtitle,
          defaultName: opt.defaultName,
          category: cat,
        });
        continue;
      }
      if (id.startsWith("USER:")) {
        const uid = id.slice(5);
        const sysUser = systemSigners.find((u) => u.id === uid);
        if (sysUser) {
          slots.push({
            id,
            roleLabel: sysUser.name,
            subtitle: sysUser.division,
            defaultName: sysUser.name,
            category: cat,
          });
          continue;
        }
        const initialSlot = initialRequest?.mengetahuiSlots?.find(
          (s) => s.id === id
        );
        if (initialSlot) {
          slots.push({ ...initialSlot, category: cat });
        }
      }
    }
    return slots;
  };

  const effectiveTotalAmount = useCustomTable ? customTotalAmount : totalAmount;

  const handleCustomTableChange = (nextCt: CustomTableData) => {
    setCustomTable(nextCt);
    const extracted = extractStandardFromCustomTable(nextCt, items, purpose);
    if (extracted.items.length > 0) {
      setItems(extracted.items);
    }
    if (extracted.purpose !== purpose) {
      setPurpose(extracted.purpose);
    }
    if (extracted.totalAmount > 0) {
      setCustomTotalAmount(extracted.totalAmount);
    }
    standardDirtyRef.current = false;
  };

  const handleToggleCustomTable = () => {
    if (!useCustomTable) {
      setCustomTable((prev) =>
        !prev || standardDirtyRef.current
          ? createCustomTableFromStandard(
              items,
              purpose,
              showPurposeInTable,
              totalAmount,
              prev
            )
          : prev
      );
      setCustomTotalAmount(totalAmount);
      standardDirtyRef.current = false;
      setUseCustomTable(true);
    } else {
      if (customTable) {
        const extracted = extractStandardFromCustomTable(
          customTable,
          items,
          purpose
        );
        if (extracted.items.length > 0) {
          setItems(extracted.items);
        }
        if (extracted.purpose) {
          setPurpose(extracted.purpose);
        }
      }
      standardDirtyRef.current = false;
      setUseCustomTable(false);
    }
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
      introParagraph: stripHtmlToText(introParagraph)
        ? introParagraph
        : undefined,
      closingParagraph: stripHtmlToText(closingParagraph)
        ? closingParagraph
        : undefined,
      items:
        validItems.length > 0
          ? validItems
          : [
              {
                id: "preview-1",
                name: useCustomTable
                  ? title.trim() || "Sesuai tabel pengajuan"
                  : "(Belum ada item)",
                quantity: 1,
                unit: "paket",
                estimatedPrice: useCustomTable ? customTotalAmount : 0,
              },
            ],
      customTable: useCustomTable ? customTable : null,
      attachments,
      totalAmount: effectiveTotalAmount,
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
      approvalMode,
      signatureLayout,
      externalSigners,
      createdAt: initialRequest?.createdAt ?? now,
      updatedAt: now,
    };
  };

  const buildCurrentDraft = useCallback((): ProcurementDraft => {
    return {
      requestNumber,
      city,
      letterDate,
      recipientName,
      recipientTitle,
      requesterName,
      division,
      title,
      purpose,
      showPurposeInTable,
      openingGreeting,
      introParagraph,
      closingParagraph,
      selectedMengetahuiIds,
      mengetahuiCategories,
      approvalMode,
      signatureLayout,
      items,
      useCustomTable,
      customTable,
      customTotalAmount,
      externalSigners,
      attachments,
      savedAt: new Date().toISOString(),
    };
  }, [
    requestNumber,
    city,
    letterDate,
    recipientName,
    recipientTitle,
    requesterName,
    division,
    title,
    purpose,
    showPurposeInTable,
    openingGreeting,
    introParagraph,
    closingParagraph,
    selectedMengetahuiIds,
    mengetahuiCategories,
    approvalMode,
    signatureLayout,
    items,
    useCustomTable,
    customTable,
    customTotalAmount,
    externalSigners,
    attachments,
  ]);

  // Auto-save draft while creating a new request
  useEffect(() => {
    if (initialRequest) return;
    const hasMeaningfulInput =
      title.trim().length > 0 ||
      purpose.trim().length > 0 ||
      stripHtmlToText(introParagraph).length > 0 ||
      items.some((i) => i.name.trim().length > 0) ||
      Boolean(useCustomTable && customTable);

    if (!hasMeaningfulInput) return;

    const timer = setTimeout(() => {
      const draft = buildCurrentDraft();
      saveProcurementDraft(currentUser?.id, draft);
      onDraftChange?.(draft);
      setDraftNotice("Draft tersimpan otomatis");
    }, 700);

    return () => clearTimeout(timer);
  }, [
    initialRequest,
    title,
    purpose,
    introParagraph,
    items,
    useCustomTable,
    customTable,
    buildCurrentDraft,
    currentUser?.id,
    onDraftChange,
  ]);

  const handleSaveDraft = () => {
    const draft = buildCurrentDraft();
    saveProcurementDraft(currentUser?.id, draft);
    onDraftChange?.(draft);
    setDraftNotice("Draft disimpan ✓");
  };

  const handleResetDraft = () => {
    clearProcurementDraft(currentUser?.id);
    onDraftChange?.(null);
    setRequestNumber(
      generateDynamicRequestNumber(adminConfig.letterNumberPrefix)
    );
    setTitle("");
    setPurpose("");
    setIntroParagraph("");
    setUseCustomTable(false);
    setCustomTable(null);
    setCustomTotalAmount(0);
    setExternalSigners([]);
    setAttachments([]);
    setItems([
      {
        id: crypto.randomUUID(),
        name: "",
        quantity: 1,
        unit: "paket",
        estimatedPrice: 0,
      },
    ]);
    setDraftNotice(null);
  };

  const submitForm = () => {
    setError(null);

    if (!requestNumber.trim()) {
      setError("Nomor surat wajib diisi.");
      return;
    }

    if (!requesterName.trim() || !title.trim()) {
      setError("Nama pemohon dan perihal pengajuan wajib diisi di surat.");
      return;
    }

    if (useCustomTable) {
      const hasAnyCellText = customTable?.rows.some((row) =>
        row.some((cell) => !cell.hidden && cell.text.trim().length > 0)
      );
      if (!hasAnyCellText) {
        setError("Isi minimal 1 sel pada tabel custom pengajuan.");
        return;
      }
    } else {
      const validItems = items.filter((i) => i.name.trim() && i.quantity > 0);
      if (validItems.length === 0) {
        setError("Minimal isi 1 barang/jasa pada tabel pengajuan.");
        return;
      }
    }

    if (!signatureUrl) {
      setError("Silakan bubuhkan tanda tangan Pemohon pada bagian bawah surat.");
      if (editorMode === "word") setShowSignatureModal(true);
      return;
    }

    if (!initialRequest) {
      clearProcurementDraft(currentUser?.id);
      onDraftChange?.(null);
    }

    onSubmit(buildRequestObject(signatureUrl));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitForm();
  };

  const selectedMengetahui = buildMengetahuiSlots();
  const mengetahuiSystemSlots = selectedMengetahui.filter(
    (s) => s.category !== "MENYETUJUI"
  );
  const menyetujuiSystemSlots = selectedMengetahui.filter(
    (s) => s.category === "MENYETUJUI"
  );
  const externalMengetahui = externalSigners.filter(
    (s) => s.category === "MENGETAHUI"
  );
  const externalMenyetujui = externalSigners.filter(
    (s) => s.category === "MENYETUJUI"
  );
  const hasMengetahuiGroup =
    mengetahuiSystemSlots.length > 0 || externalMengetahui.length > 0;

  const minRows = Math.max(1, items.length);
  const displayRows = Array.from(
    { length: minRows },
    (_, idx) => items[idx] ?? null
  );

  // ============================================================================
  // MODE 1: WORD-LIKE DIRECT A4 DOCUMENT EDITOR
  // ============================================================================
  if (editorMode === "word") {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[#e7e2da]">
        {/* Top Word Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d8cfc2] bg-white px-3 py-2.5 shadow-xs sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#7c5843] text-white">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-stone-800 sm:text-sm">
                {initialRequest
                  ? "Perbaiki Surat Pengajuan"
                  : "Editor Surat Pengajuan (Mode Word)"}
              </h2>
              <p className="hidden text-[11px] text-stone-500 sm:block">
                Ketik &amp; format langsung di atas kertas A4, lalu pilih penanda
                tangan
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Switch between Word Mode & Classic Form */}
            <button
              type="button"
              onClick={() => setEditorMode("form")}
              className="inline-flex items-center gap-1 rounded-lg border border-[#e2d9cd] bg-[#faf7f2] px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-[#f2ece4]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mode Form Cepat</span>
              <span className="sm:hidden">Form</span>
            </button>

            {!initialRequest && (
              <>
                {draftNotice && (
                  <span className="hidden text-[11px] font-medium text-emerald-700 md:inline">
                    {draftNotice}
                  </span>
                )}
                {seedDraft && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                    title="Kosongkan draft dan mulai surat baru"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Mulai Baru</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleSaveDraft();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#d6c7b8] bg-[#faf7f2] px-2.5 py-1.5 text-xs font-semibold text-[#5c3e2e] hover:bg-[#efe5da]"
                  title="Simpan sebagai draft dan lanjutkan nanti"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Simpan Draft</span>
                  <span className="sm:hidden">Draft</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              Batal
            </button>

            <button
              type="button"
              onClick={submitForm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7c5843] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#694836]"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim Pengajuan
            </button>
          </div>
        </header>

        {/* Word Formatting & Document Ribbon */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#d8cfc2] bg-[#faf8f5] px-3 py-2 text-xs sm:px-5">
          {/* Rich Text Formatting Tools */}
          <div className="flex items-center gap-0.5 rounded-lg border border-[#e2d9cd] bg-white p-0.5">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("bold");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Tebal (Bold)"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("italic");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Miring (Italic)"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("underline");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Garis Bawah (Underline)"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-stone-200" />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("insertUnorderedList");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Bullet List"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("insertOrderedList");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Numbered List"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-stone-200" />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("justifyLeft");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Rata Kiri"
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("justifyCenter");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Rata Tengah"
            >
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("justifyRight");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Rata Kanan"
            >
              <AlignRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormat("justifyFull");
              }}
              className="rounded p-1.5 text-stone-700 hover:bg-stone-100"
              title="Rata Kanan-Kiri (Justify)"
            >
              <AlignJustify className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Division Selector */}
          <select
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            aria-label="Divisi Pemohon"
            className="max-w-[160px] truncate rounded-lg border border-[#e2d9cd] bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-700 outline-none focus:border-[#7c5843] sm:max-w-none"
          >
            {divisions.map((div) => (
              <option key={div} value={div}>
                Divisi: {div}
              </option>
            ))}
          </select>

          {/* Signers Picker */}
          <button
            type="button"
            onClick={() => setShowSignersModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5c3e2e] hover:bg-[#f7f2ec]"
          >
            <Users className="h-3.5 w-3.5 text-[#7c5843]" />
            Penanda Tangan ({selectedMengetahui.length + externalSigners.length})
          </button>

          {/* Attachments Picker */}
          <button
            type="button"
            onClick={() => setShowAttachmentsModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-[#f7f2ec]"
          >
            <Paperclip className="h-3.5 w-3.5 text-[#7c5843]" />
            Lampiran ({attachments.length})
          </button>

          {/* Pemohon Signature Trigger */}
          <button
            type="button"
            onClick={() => setShowSignatureModal(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
              signatureUrl
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-amber-300 bg-amber-50 text-amber-800"
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            {signatureUrl ? "TTD Pemohon ✓" : "Bubuhkan TTD"}
          </button>

          {canUseAi && (
            <button
              type="button"
              onClick={() => setShowAiChat(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-linear-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition hover:from-indigo-700 hover:to-violet-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Asisten AI
            </button>
          )}

          {/* Toggle Custom Full Table vs Standard Table */}
          <button
            type="button"
            onClick={handleToggleCustomTable}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              useCustomTable
                ? "border-[#7c5843] bg-[#7c5843] text-white"
                : "border-[#d6c7b8] bg-white text-[#5c3e2e] hover:bg-[#f7f2ec]"
            }`}
            title="Ubah antara Tabel Standar dan Tabel Custom Bebas (merge, warna, ukuran sel)"
          >
            <Table2 className="h-3.5 w-3.5" />
            {useCustomTable ? "Tabel Custom Aktif" : "Tabel Custom Penuh"}
          </button>

          {useCustomTable && (
            <div className="ml-auto flex items-center gap-1.5 rounded-lg border border-[#e2d9cd] bg-white px-2.5 py-1 text-[11px]">
              <span className="font-medium text-stone-600">Total Dana (Rp):</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={customTotalAmount}
                onChange={(e) =>
                  setCustomTotalAmount(Math.max(0, Number(e.target.value)))
                }
                className="w-28 rounded bg-[#faf8f5] px-1.5 py-0.5 text-right font-semibold text-stone-800 outline-none focus:ring-1 focus:ring-[#7c5843]"
              />
            </div>
          )}
        </div>

        {/* Custom Table Toolbar (shown below Word Ribbon ONLY when Custom Table is active) */}
        {useCustomTable && customTable && (
          <div className="border-b border-[#d8cfc2] bg-[#f4efe7] px-3 py-2 sm:px-5">
            <CustomTableToolbar
              value={customTable}
              onChange={handleCustomTableChange}
              selection={tableSelection}
              onSelectionChange={setTableSelection}
            />
          </div>
        )}

        {error && (
          <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Scrollable A4 Paper Workspace */}
        <div
          ref={workspaceRef}
          className="flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-6"
        >
          <div
            className="mx-auto"
            style={{ width: `${Math.round(A4_WIDTH_PX * paperScale)}px` }}
          >
            <div
              className="origin-top-left"
              style={{
                width: `${A4_WIDTH_PX}px`,
                transform: `scale(${paperScale})`,
              }}
            >
              {/* Editable A4 Paper Sheet */}
              <div
                className="relative min-h-[297mm] w-[210mm] bg-white shadow-2xl"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                {/* Full-bleed Amanda Letterhead */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={adminConfig.letterheadDataUrl || "/images/kop-surat-a4.jpg"}
                  alt="Kop Surat"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
                />

                {/* Editable Document Content */}
                <div className="relative z-10 flex min-h-[297mm] flex-col justify-between px-[16mm] pt-[41mm] pb-[22mm] text-[11.5px] leading-relaxed text-slate-900">
                  <div className="space-y-3">
                    {/* Top Left Date & City + Letter Metadata */}
                    <div className="space-y-0.5 font-bold">
                      <div className="flex items-center justify-start text-left">
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          aria-label="Kota"
                          style={{
                            width: `${Math.max(4, (city || "").length + 0.5)}ch`,
                          }}
                          className="rounded bg-transparent px-0.5 text-left font-bold outline-none hover:bg-amber-50/60 focus:bg-amber-50/80 focus:ring-1 focus:ring-amber-400"
                        />
                        <span>,&nbsp;</span>
                        <button
                          type="button"
                          onClick={() => {
                            const el = dateInputRef.current;
                            if (!el) return;
                            try {
                              if (typeof el.showPicker === "function") {
                                el.showPicker();
                              } else {
                                el.focus();
                                el.click();
                              }
                            } catch {
                              el.focus();
                              el.click();
                            }
                          }}
                          className="relative inline-flex cursor-pointer items-center rounded px-0.5 font-bold hover:bg-amber-50/70"
                          title="Klik di mana saja pada tanggal untuk mengubah"
                        >
                          <span>
                            {formatLongDate(
                              letterDate
                                ? new Date(`${letterDate}T09:00:00`).toISOString()
                                : new Date().toISOString()
                            )}
                          </span>
                          <input
                            ref={dateInputRef}
                            type="date"
                            value={letterDate}
                            onChange={(e) => setLetterDate(e.target.value)}
                            aria-label="Tanggal Surat"
                            tabIndex={-1}
                            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                          />
                        </button>
                      </div>

                      <div className="mt-1 grid grid-cols-[68px_10px_1fr] items-center">
                        <span>No</span>
                        <span>:</span>
                        <input
                          type="text"
                          value={requestNumber}
                          onChange={(e) => setRequestNumber(e.target.value)}
                          placeholder="Nomor surat..."
                          className="w-full rounded bg-transparent px-1 font-bold outline-none hover:bg-amber-50/60 focus:bg-amber-50/80 focus:ring-1 focus:ring-amber-400"
                        />
                      </div>

                      <div className="grid grid-cols-[68px_10px_1fr] items-center">
                        <span>Perihal</span>
                        <span>:</span>
                        <RichTextEditable
                          singleLine
                          value={title}
                          onChange={setTitle}
                          placeholder="Ketik perihal pengajuan di sini (wajib)..."
                          className="w-full bg-amber-50/40 font-bold"
                        />
                      </div>

                      <div className="grid grid-cols-[68px_10px_1fr] items-center">
                        <span>Lampiran</span>
                        <span>:</span>
                        <button
                          type="button"
                          onClick={() => setShowAttachmentsModal(true)}
                          className="text-left underline decoration-dotted underline-offset-2 hover:text-[#7c5843]"
                        >
                          {attachments.length > 0
                            ? `${attachments.length} file terlampir (klik untuk ubah)`
                            : "- (klik untuk tambah lampiran)"}
                        </button>
                      </div>
                    </div>

                    {/* Recipient */}
                    <div className="pt-1 leading-snug">
                      <p className="font-bold">Kepada Yth,</p>
                      <RichTextEditable
                        singleLine
                        value={recipientName}
                        onChange={setRecipientName}
                        placeholder="Nama Penerima"
                        className="font-bold italic"
                      />
                      <RichTextEditable
                        singleLine
                        value={recipientTitle}
                        onChange={setRecipientTitle}
                        placeholder="Jabatan Penerima"
                        className="font-normal"
                      />
                      <p className="font-bold">Di tempat,</p>
                    </div>

                    {/* Opening Greeting + Word Rich Text Paragraph */}
                    <div className="space-y-1.5 pt-1">
                      <RichTextEditable
                        singleLine
                        value={openingGreeting}
                        onChange={setOpeningGreeting}
                        placeholder="Dengan Hormat,"
                        className="font-bold"
                      />
                      <RichTextEditable
                        value={introParagraph}
                        onChange={setIntroParagraph}
                        placeholder="Ketik paragraf pembuka surat di sini (bisa pakai Bold/Italic/List dari toolbar atas) — atau biarkan kosong untuk teks otomatis..."
                        className="text-justify"
                      />
                    </div>

                    {/* Editable A4 Table (Standard OR Full Custom) */}
                    {useCustomTable && customTable ? (
                      <CustomTableGrid
                        value={customTable}
                        onChange={handleCustomTableChange}
                        selection={tableSelection}
                        onSelectionChange={setTableSelection}
                        paperScale={paperScale}
                      />
                    ) : (
                      <div>
                        <table className="w-full border-collapse bg-white/85 text-[11px]">
                        <thead>
                          <tr className="font-bold text-slate-900">
                            <th className="w-8 border border-slate-800 px-1.5 py-2 text-center">
                              NO
                            </th>
                            <th className="border border-slate-800 px-2 py-2 text-center">
                              Deskripsi
                            </th>
                            <th className="w-24 border border-slate-800 px-1.5 py-2 text-center">
                              QTY / SATUAN
                            </th>
                            <th className="w-24 border border-slate-800 px-1.5 py-2 text-center">
                              HARGA (Rp)
                            </th>
                            <th className="w-24 border border-slate-800 px-1.5 py-2 text-center">
                              TOTAL
                              <br />
                              HARGA
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {displayRows.map((item, idx) => (
                            <tr key={item ? item.id : `pad-${idx}`}>
                              <td className="border border-slate-800 px-1 py-1 text-center font-bold">
                                <div className="flex items-center justify-center gap-0.5">
                                  <span>{idx + 1}</span>
                                  {item && items.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeItem(item.id)}
                                      className="ml-0.5 text-rose-500 hover:text-rose-700"
                                      title="Hapus baris"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="border border-slate-800 p-1 align-top">
                                {item ? (
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "name",
                                        e.target.value
                                      )
                                    }
                                    placeholder="Nama barang / jasa..."
                                    className="w-full rounded bg-amber-50/30 px-1 py-0.5 outline-none focus:bg-amber-50/80"
                                  />
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                              <td className="border border-slate-800 p-1 text-center font-bold align-top">
                                {item ? (
                                  <div className="flex items-center gap-1">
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
                                      className="w-10 rounded bg-amber-50/30 px-1 py-0.5 text-center outline-none focus:bg-amber-50/80"
                                    />
                                    <input
                                      type="text"
                                      value={item.unit}
                                      onChange={(e) =>
                                        updateItem(
                                          item.id,
                                          "unit",
                                          e.target.value
                                        )
                                      }
                                      className="w-12 rounded bg-amber-50/30 px-1 py-0.5 text-center font-normal outline-none focus:bg-amber-50/80"
                                    />
                                  </div>
                                ) : null}
                              </td>
                              <td className="border border-slate-800 p-1 text-center font-bold align-top">
                                {item ? (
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
                                    className="w-full rounded bg-amber-50/30 px-1 py-0.5 text-center outline-none focus:bg-amber-50/80"
                                  />
                                ) : null}
                              </td>
                              <td className="border border-slate-800 px-1.5 py-1 text-center font-bold align-top">
                                {item
                                  ? formatRupiah(
                                      item.quantity * item.estimatedPrice
                                    )
                                  : ""}
                              </td>
                            </tr>
                          ))}
                          <tr className="font-bold">
                            <td
                              colSpan={4}
                              className="border border-slate-800 px-2 py-1.5 text-center"
                            >
                              TOTAL
                            </td>
                            <td className="border border-slate-800 px-1.5 py-1.5 text-center">
                              {formatRupiah(totalAmount)}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="mt-1.5 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={addItem}
                          className="inline-flex items-center gap-1 rounded border border-[#d6c7b8] bg-[#faf7f2] px-2.5 py-1 font-sans text-[11px] font-semibold text-[#6d4c3a] hover:bg-[#efe5da]"
                        >
                          <Plus className="h-3 w-3" />
                          Tambah Baris Barang/Jasa
                        </button>
                        <span className="font-sans text-[10px] text-slate-400">
                          Jika item banyak, surat otomatis pecah ke halaman A4
                          berikutnya saat pratinjau/cetak.
                        </span>
                      </div>
                    </div>
                    )}

                    {/* Closing Paragraph (Word Rich Text) */}
                    <div className="pt-1">
                      <RichTextEditable
                        value={closingParagraph}
                        onChange={setClosingParagraph}
                        placeholder="Ketik paragraf penutup surat..."
                        className="text-justify"
                      />
                    </div>
                  </div>

                  {/* Live Dynamic Signature Block */}
                  {signatureLayout === "AUTO" ? (
                    <div className="mt-6 flex flex-wrap items-start justify-evenly gap-x-4 gap-y-4 pt-2">
                      {/* 1. Pemohon Clickable Slot (Full-box AFTER style) */}
                      <div
                        onClick={() => setShowSignatureModal(true)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setShowSignatureModal(true);
                          }
                        }}
                        title="Klik untuk tanda tangan"
                        className="relative flex w-[44mm] max-w-full cursor-pointer flex-col items-center rounded-lg border border-dashed border-[#c7b39f] bg-amber-50/40 px-2 py-2 text-center text-[11px] leading-tight text-slate-900 transition hover:bg-amber-50"
                      >
                        <p className="font-bold">
                          {adminConfig.pemohonConfig.signatureHeading}
                        </p>
                        <div className="my-1.5 flex h-16 w-full items-center justify-center">
                          {!signatureUrl && (
                            <span className="font-sans text-[10px] font-semibold text-[#7c5843]">
                              + Klik untuk Tanda Tangan
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={requesterName}
                          onChange={(e) => setRequesterName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label="Nama Pemohon"
                          className="relative z-20 w-full rounded bg-transparent text-center font-bold underline underline-offset-2 outline-none hover:bg-amber-100/60 focus:bg-amber-100/80"
                        />
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                          {division}
                        </p>
                        {signatureUrl && (
                          <div className="pointer-events-none absolute inset-x-1 top-3 bottom-1 z-10 flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={signatureUrl}
                              alt="TTD Pemohon"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                        )}
                      </div>

                      {/* 2. Mengetahui Group (Single Heading) */}
                      {hasMengetahuiGroup && (
                        <div className="flex flex-col items-center text-center text-[11px] leading-tight text-slate-900">
                          <p className="font-bold">Mengetahui,</p>
                          <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                            {mengetahuiSystemSlots.map((slot) => (
                              <div
                                key={slot.id}
                                className="flex flex-col items-center text-center"
                              >
                                <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                                  <span className="font-sans text-[10px] italic text-slate-400">
                                    (Menunggu TTD)
                                  </span>
                                </div>
                                <p className="font-bold underline underline-offset-2">
                                  {slot.defaultName}
                                </p>
                                <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                  {slot.subtitle}
                                </p>
                              </div>
                            ))}
                            {externalMengetahui.map((ext) => (
                              <div
                                key={ext.id}
                                className="flex flex-col items-center text-center"
                              >
                                <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                                  <span className="font-sans text-[9.5px] italic text-slate-400">
                                    (Eksternal / TTD Basah)
                                  </span>
                                </div>
                                <p className="font-bold underline underline-offset-2">
                                  {ext.name}
                                </p>
                                <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                  {ext.subtitle}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 3. Menyetujui Group (Single Heading) */}
                      <div className="flex flex-col items-center text-center text-[11px] leading-tight text-slate-900">
                        <p className="font-bold">
                          {adminConfig.areaManagerConfig.signatureHeading}
                        </p>
                        <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                          {menyetujuiSystemSlots.map((slot) => (
                            <div
                              key={slot.id}
                              className="flex flex-col items-center text-center"
                            >
                              <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                                <span className="font-sans text-[10px] italic text-slate-400">
                                  (Menunggu Persetujuan)
                                </span>
                              </div>
                              <p className="font-bold underline underline-offset-2">
                                {slot.defaultName}
                              </p>
                              <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                {slot.subtitle}
                              </p>
                            </div>
                          ))}
                          <div className="flex flex-col items-center text-center">
                            <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                              <span className="font-sans text-[10px] italic text-slate-400">
                                (Menunggu Persetujuan)
                              </span>
                            </div>
                            <p className="font-bold underline underline-offset-2">
                              {adminConfig.areaManagerConfig.defaultName}
                            </p>
                            <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                              {adminConfig.areaManagerConfig.letterSubtitle}
                            </p>
                          </div>
                          {externalMenyetujui.map((ext) => (
                            <div
                              key={ext.id}
                              className="flex flex-col items-center text-center"
                            >
                              <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                                <span className="font-sans text-[9.5px] italic text-slate-400">
                                  (Eksternal / TTD Basah)
                                </span>
                              </div>
                              <p className="font-bold underline underline-offset-2">
                                {ext.name}
                              </p>
                              <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                {ext.subtitle}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    (() => {
                      const cols = signatureLayout.endsWith("x4")
                        ? 4
                        : signatureLayout.endsWith("x3")
                          ? 3
                          : 2;
                      type SigCat = "PEMOHON" | "MENGETAHUI" | "MENYETUJUI";
                      type LiveSigItem = {
                        key: string;
                        category: SigCat;
                        heading: string;
                        isPemohon?: boolean;
                        isExternal?: boolean;
                        isPendingApproval?: boolean;
                        name: string;
                        subtitle: string;
                      };
                      const allSigners: LiveSigItem[] = [
                        {
                          key: "pemohon",
                          category: "PEMOHON",
                          heading: adminConfig.pemohonConfig.signatureHeading,
                          isPemohon: true,
                          name: requesterName,
                          subtitle: division,
                        },
                        ...mengetahuiSystemSlots.map((slot) => ({
                          key: slot.id,
                          category: "MENGETAHUI" as const,
                          heading: "Mengetahui,",
                          name: slot.defaultName,
                          subtitle: slot.subtitle,
                        })),
                        ...externalMengetahui.map((ext) => ({
                          key: ext.id,
                          category: "MENGETAHUI" as const,
                          heading: "Mengetahui,",
                          isExternal: true,
                          name: ext.name,
                          subtitle: ext.subtitle,
                        })),
                        ...menyetujuiSystemSlots.map((slot) => ({
                          key: slot.id,
                          category: "MENYETUJUI" as const,
                          heading:
                            adminConfig.areaManagerConfig.signatureHeading,
                          isPendingApproval: true,
                          name: slot.defaultName,
                          subtitle: slot.subtitle,
                        })),
                        {
                          key: "area-manager",
                          category: "MENYETUJUI",
                          heading:
                            adminConfig.areaManagerConfig.signatureHeading,
                          isPendingApproval: true,
                          name: adminConfig.areaManagerConfig.defaultName,
                          subtitle:
                            adminConfig.areaManagerConfig.letterSubtitle,
                        },
                        ...externalMenyetujui.map((ext) => ({
                          key: ext.id,
                          category: "MENYETUJUI" as const,
                          heading:
                            adminConfig.areaManagerConfig.signatureHeading,
                          isExternal: true,
                          name: ext.name,
                          subtitle: ext.subtitle,
                        })),
                      ];

                      const rows: LiveSigItem[][] = [];
                      for (let i = 0; i < allSigners.length; i += cols) {
                        rows.push(allSigners.slice(i, i + cols));
                      }
                      const seenCats = new Set<SigCat>();

                      return (
                        <div className="mt-6 flex flex-col gap-y-5 pt-2">
                          {rows.map((row, rIdx) => {
                            const groups: {
                              category: SigCat;
                              heading: string;
                              showHeading: boolean;
                              items: LiveSigItem[];
                            }[] = [];
                            for (const item of row) {
                              const lastGroup = groups[groups.length - 1];
                              if (
                                lastGroup &&
                                lastGroup.category === item.category
                              ) {
                                lastGroup.items.push(item);
                              } else {
                                const showHeading = !seenCats.has(
                                  item.category
                                );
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
                                key={`live-sig-row-${rIdx}`}
                                className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-4"
                              >
                                {groups.map((grp, gIdx) =>
                                  grp.category === "PEMOHON" ? (
                                    <div
                                      key={`${grp.category}-${gIdx}`}
                                      onClick={() => setShowSignatureModal(true)}
                                      role="button"
                                      tabIndex={0}
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === "Enter" ||
                                          e.key === " "
                                        ) {
                                          e.preventDefault();
                                          setShowSignatureModal(true);
                                        }
                                      }}
                                      title="Klik untuk tanda tangan"
                                      className="relative flex w-[44mm] max-w-full cursor-pointer flex-col items-center rounded-lg border border-dashed border-[#c7b39f] bg-amber-50/40 px-2 py-2 text-center text-[11px] leading-tight text-slate-900 transition hover:bg-amber-50"
                                    >
                                      <p className="font-bold">{grp.heading}</p>
                                      <div className="my-1.5 flex h-16 w-full items-center justify-center">
                                        {!signatureUrl && (
                                          <span className="font-sans text-[10px] font-semibold text-[#7c5843]">
                                            + Klik untuk Tanda Tangan
                                          </span>
                                        )}
                                      </div>
                                      <input
                                        type="text"
                                        value={requesterName}
                                        onChange={(e) =>
                                          setRequesterName(e.target.value)
                                        }
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label="Nama Pemohon"
                                        className="relative z-20 w-full rounded bg-transparent text-center font-bold underline underline-offset-2 outline-none hover:bg-amber-100/60 focus:bg-amber-100/80"
                                      />
                                      <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                        {division}
                                      </p>
                                      {signatureUrl && (
                                        <div className="pointer-events-none absolute inset-x-1 top-3 bottom-1 z-10 flex items-center justify-center">
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={signatureUrl}
                                            alt="TTD Pemohon"
                                            className="max-h-full max-w-full object-contain"
                                          />
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div
                                      key={`${grp.category}-${gIdx}`}
                                      className="flex flex-col items-center text-center text-[11px] leading-tight text-slate-900"
                                    >
                                      {grp.showHeading ? (
                                        <p className="font-bold">
                                          {grp.heading}
                                        </p>
                                      ) : (
                                        <p
                                          className="invisible font-bold"
                                          aria-hidden="true"
                                        >
                                          &nbsp;
                                        </p>
                                      )}
                                      <div className="flex flex-wrap items-start justify-evenly gap-x-4 gap-y-3">
                                        {grp.items.map((item) => (
                                          <div
                                            key={item.key}
                                            className="flex flex-col items-center text-center"
                                          >
                                            <div className="my-1.5 flex h-16 w-[38mm] max-w-full items-center justify-center">
                                              <span
                                                className={`font-sans italic text-slate-400 ${
                                                  item.isExternal
                                                    ? "text-[9.5px]"
                                                    : "text-[10px]"
                                                }`}
                                              >
                                                {item.isExternal
                                                  ? "(Eksternal / TTD Basah)"
                                                  : item.isPendingApproval
                                                    ? "(Menunggu Persetujuan)"
                                                    : "(Menunggu TTD)"}
                                              </span>
                                            </div>
                                            <p className="font-bold underline underline-offset-2">
                                              {item.name}
                                            </p>
                                            <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
                                              {item.subtitle}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal: Atur Penanda Tangan */}
        {showSignersModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-stone-900/50 p-4">
            <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-800">
                    Pilih Pihak Penanda Tangan
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Urutan teratas menampilkan SPV; bisa pilih user lain secara
                    fleksibel
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignersModal(false)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                  Peran SPV / Struktural
                </p>
                {sortedMengetahuiOptions.map((opt) => {
                  const checked = selectedMengetahuiIds.includes(opt.id);
                  const cat = mengetahuiCategories[opt.id] ?? "MENGETAHUI";
                  return (
                    <div
                      key={opt.id}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                        checked
                          ? "border-[#7c5843] bg-[#faf5f0] text-[#5c3e2e]"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleMengetahui(opt.id)}
                        className="flex flex-1 items-center justify-between text-left"
                      >
                        <div>
                          <p className="font-semibold">{opt.label}</p>
                          <p className="text-[11px] text-stone-500">
                            {opt.defaultName} ({opt.letterSubtitle})
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? "border-[#7c5843] bg-[#7c5843] text-white"
                              : "border-stone-300 bg-white"
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                      {checked && (
                        <div className="flex shrink-0 items-center rounded-lg border border-stone-200 bg-white p-0.5 text-[10px] font-semibold">
                          <button
                            type="button"
                            onClick={() =>
                              setMengetahuiCategories((prev) => ({
                                ...prev,
                                [opt.id]: "MENGETAHUI",
                              }))
                            }
                            className={`rounded-md px-2 py-1 transition ${
                              cat === "MENGETAHUI"
                                ? "bg-[#7c5843] text-white"
                                : "text-stone-500 hover:text-stone-800"
                            }`}
                          >
                            Mengetahui
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMengetahuiCategories((prev) => ({
                                ...prev,
                                [opt.id]: "MENYETUJUI",
                              }))
                            }
                            className={`rounded-md px-2 py-1 transition ${
                              cat === "MENYETUJUI"
                                ? "bg-[#2e6646] text-white"
                                : "text-stone-500 hover:text-stone-800"
                            }`}
                          >
                            Menyetujui
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {systemSigners.length > 0 && (
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                    User Sistem Lainnya (Fleksibel)
                  </p>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                    {systemSigners
                      .filter(
                        (u) =>
                          u.roleId !== "AREA_MANAGER" &&
                          !sortedMengetahuiOptions.some(
                            (o) => o.id === u.roleId
                          )
                      )
                      .map((u) => {
                        const slotKey = `USER:${u.id}`;
                        const checked = selectedMengetahuiIds.includes(slotKey);
                        const cat =
                          mengetahuiCategories[slotKey] ?? "MENGETAHUI";
                        return (
                          <div
                            key={slotKey}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                              checked
                                ? "border-[#7c5843] bg-[#faf5f0] text-[#5c3e2e]"
                                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleMengetahui(slotKey)}
                              className="flex flex-1 items-center justify-between text-left"
                            >
                              <div>
                                <p className="font-semibold">{u.name}</p>
                                <p className="text-[11px] text-stone-500">
                                  {u.division}
                                </p>
                              </div>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                  checked
                                    ? "border-[#7c5843] bg-[#7c5843] text-white"
                                    : "border-stone-300 bg-white"
                                }`}
                              >
                                {checked && <Check className="h-3.5 w-3.5" />}
                              </span>
                            </button>
                            {checked && (
                              <div className="flex shrink-0 items-center rounded-lg border border-stone-200 bg-white p-0.5 text-[10px] font-semibold">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMengetahuiCategories((prev) => ({
                                      ...prev,
                                      [slotKey]: "MENGETAHUI",
                                    }))
                                  }
                                  className={`rounded-md px-2 py-1 transition ${
                                    cat === "MENGETAHUI"
                                      ? "bg-[#7c5843] text-white"
                                      : "text-stone-500 hover:text-stone-800"
                                  }`}
                                >
                                  Mengetahui
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMengetahuiCategories((prev) => ({
                                      ...prev,
                                      [slotKey]: "MENYETUJUI",
                                    }))
                                  }
                                  className={`rounded-md px-2 py-1 transition ${
                                    cat === "MENYETUJUI"
                                      ? "bg-[#2e6646] text-white"
                                      : "text-stone-500 hover:text-stone-800"
                                  }`}
                                >
                                  Menyetujui
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-[#eef6f0] px-3 py-2 text-[11px] text-[#2e6646]">
                <strong>Menyetujui (Otomatis):</strong>{" "}
                {adminConfig.areaManagerConfig.defaultName} (
                {adminConfig.areaManagerConfig.letterSubtitle})
              </div>

              {/* Alur Tanda Tangan: Berurutan vs Paralel */}
              <div className="space-y-1.5 rounded-xl border border-stone-200 bg-[#faf8f5] p-3">
                <p className="text-[11px] font-bold text-stone-700">
                  Alur Tanda Tangan Mengetahui
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setApprovalMode("SEQUENTIAL")}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${
                      approvalMode === "SEQUENTIAL"
                        ? "border-[#7c5843] bg-white font-semibold text-[#5c3e2e] shadow-2xs"
                        : "border-stone-200 bg-white/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <div>Berurutan</div>
                    <div className="text-[10px] font-normal text-stone-400">
                      Satu per satu sesuai urutan
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalMode("PARALLEL")}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${
                      approvalMode === "PARALLEL"
                        ? "border-[#2e6646] bg-white font-semibold text-[#2e6646] shadow-2xs"
                        : "border-stone-200 bg-white/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <div>Paralel (Cepat)</div>
                    <div className="text-[10px] font-normal text-stone-400">
                      Bisa TTD bersamaan tanpa saling tunggu
                    </div>
                  </button>
                </div>
              </div>

              {/* Signature Layout Position Selector */}
              <div className="space-y-2 border-t border-stone-100 pt-3">
                <div>
                  <p className="text-xs font-bold text-stone-800">
                    Layout Posisi Tanda Tangan (Baris × Kolom)
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Pilih tata letak grid tanda tangan di surat &amp; cetak A4.
                  </p>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: "AUTO", label: "Otomatis", desc: "Grup" },
                      { id: "1x2", label: "1 × 2", desc: "2 Kolom" },
                      { id: "1x3", label: "1 × 3", desc: "3 Kolom" },
                      { id: "1x4", label: "1 × 4", desc: "4 Kolom" },
                      { id: "2x2", label: "2 × 2", desc: "2 Kolom" },
                      { id: "2x3", label: "2 × 3", desc: "3 Kolom" },
                      { id: "2x4", label: "2 × 4", desc: "4 Kolom" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSignatureLayout(opt.id)}
                      className={`rounded-lg border px-2 py-1.5 text-center transition ${
                        signatureLayout === opt.id
                          ? "border-[#2e6646] bg-emerald-50 text-[#2e6646]"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] text-stone-500">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* External Signers (Non-System Users) */}
              <div className="space-y-2.5 border-t border-stone-100 pt-3">
                <div>
                  <p className="text-xs font-bold text-stone-800">
                    Penanda Tangan Eksternal (Non-Sistem)
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Otomatis tersimpan ke daftar favorit agar tidak perlu ketik
                    ulang
                  </p>
                </div>

                {savedExternalSigners.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-stone-200 bg-[#faf8f5] p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500">
                      Eksternal Tersimpan (Klik untuk Tambahkan)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {savedExternalSigners.map((saved) => (
                        <div
                          key={saved.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[#d6c7b8] bg-white px-2.5 py-1 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => handleUseSavedExternalSigner(saved)}
                            className="font-medium text-stone-800 hover:text-[#7c5843]"
                            title="Klik untuk tambahkan ke surat ini"
                          >
                            + {saved.name}{" "}
                            <span className="text-stone-400">
                              ({saved.subtitle})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteSavedExternalSigner(saved.id)
                            }
                            className="ml-0.5 text-stone-400 hover:text-rose-600"
                            title="Hapus dari daftar tersimpan"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    placeholder="Nama Lengkap"
                    className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#7c5843]"
                  />
                  <input
                    type="text"
                    value={extSubtitle}
                    onChange={(e) => setExtSubtitle(e.target.value)}
                    placeholder="Jabatan / Instansi"
                    className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#7c5843]"
                  />
                  <div className="flex gap-1.5">
                    <select
                      value={extCategory}
                      onChange={(e) =>
                        setExtCategory(
                          e.target.value as "MENGETAHUI" | "MENYETUJUI"
                        )
                      }
                      className="flex-1 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#7c5843]"
                    >
                      <option value="MENGETAHUI">Mengetahui</option>
                      <option value="MENYETUJUI">Menyetujui</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddExternalSigner}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#efe5da] px-2.5 py-1.5 text-xs font-semibold text-[#5c3e2e] hover:bg-[#e5d5c3]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {externalSigners.length > 0 && (
                  <div className="space-y-1.5">
                    {externalSigners.map((ext) => (
                      <div
                        key={ext.id}
                        className="flex items-center justify-between rounded-xl border border-stone-200 bg-[#faf8f5] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-stone-800">
                            {ext.name}
                          </span>{" "}
                          <span className="text-[11px] text-stone-500">
                            ({ext.subtitle})
                          </span>
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              ext.category === "MENYETUJUI"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {ext.category === "MENYETUJUI"
                              ? "Menyetujui"
                              : "Mengetahui"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveExternalSigner(ext.id)}
                          className="text-rose-500 hover:text-rose-700"
                          aria-label={`Hapus ${ext.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowSignersModal(false)}
                  className="rounded-xl bg-[#7c5843] px-4 py-2 text-xs font-semibold text-white hover:bg-[#694836]"
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Lampiran */}
        {showAttachmentsModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-stone-900/50 p-4">
            <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-sm font-bold text-stone-800">
                  Lampiran Dokumen (PDF / Foto / Kamera HP)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAttachmentsModal(false)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <AttachmentUploader
                attachments={attachments}
                onChange={setAttachments}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAttachmentsModal(false)}
                  className="rounded-xl bg-[#7c5843] px-4 py-2 text-xs font-semibold text-white hover:bg-[#694836]"
                >
                  Simpan Lampiran ({attachments.length})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Tanda Tangan Pemohon */}
        {showSignatureModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-stone-900/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-sm font-bold text-stone-800">
                  Tanda Tangan {adminConfig.pemohonConfig.label}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSignatureModal(false)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SignaturePad
                label={`Tanda Tangan ${requesterName}`}
                onChange={handleSignatureChange}
                savedSignatureUrl={savedSignatureUrl}
                height={170}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowSignatureModal(false)}
                  className="rounded-xl bg-[#7c5843] px-4 py-2 text-xs font-semibold text-white hover:bg-[#694836]"
                >
                  Tempelkan ke Surat
                </button>
              </div>
            </div>
          </div>
        )}

        {canUseAi && (
          <AiAssistantChatDrawer
            open={showAiChat}
            onClose={() => setShowAiChat(false)}
            attachments={attachments}
            onChangeAttachments={setAttachments}
            currentContext={{
              title,
              division,
              requesterName,
              recipientName,
              recipientTitle,
              openingGreeting,
              introParagraph,
              closingParagraph,
              items,
            }}
            onApplySuggestion={(s: AiProcurementSuggestion) => {
              if (s.title) setTitle(s.title);
              if (s.openingGreeting) setOpeningGreeting(s.openingGreeting);
              if (s.introParagraph) setIntroParagraph(s.introParagraph);
              if (s.closingParagraph) setClosingParagraph(s.closingParagraph);
              if (s.items && s.items.length > 0) {
                const mappedItems = s.items.map((it, idx) => ({
                  id: `ai-${Date.now()}-${idx}`,
                  name: it.name,
                  quantity: it.quantity,
                  unit: it.unit,
                  estimatedPrice: it.estimatedPrice,
                }));
                setItems(mappedItems);
                const nextTotal = mappedItems.reduce(
                  (sum, it) => sum + it.quantity * it.estimatedPrice,
                  0
                );
                if (useCustomTable) {
                  setCustomTable((prev) =>
                    createCustomTableFromStandard(
                      mappedItems,
                      purpose,
                      showPurposeInTable,
                      nextTotal,
                      prev
                    )
                  );
                  setCustomTotalAmount(nextTotal);
                }
                standardDirtyRef.current = true;
              }
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // MODE 2: COMPACT CLASSIC FORM (MOBILE-FRIENDLY FALLBACK)
  // ============================================================================
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
              {initialRequest
                ? "Perbaiki & Ajukan Ulang"
                : "Buat Surat Pengajuan Baru"}
            </h2>
            <p className="truncate text-xs text-slate-500">
              Lengkapi detail surat, pilih pihak mengetahui, &amp; tanda tangan
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {canUseAi && (
              <button
                type="button"
                onClick={() => setShowAiChat(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-linear-to-r from-indigo-600 to-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-2xs hover:from-indigo-700 hover:to-violet-700"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Asisten AI</span>
                <span className="sm:hidden">AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditorMode("word")}
              className="inline-flex items-center gap-1 rounded-lg border border-[#d6c7b8] bg-[#faf7f2] px-2.5 py-1.5 text-[11px] font-semibold text-[#6d4c3a] hover:bg-[#efe5da]"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Mode Word A4</span>
              <span className="sm:hidden">Word</span>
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
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-4 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4"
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
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nomor Surat *
                </label>
                <input
                  type="text"
                  value={requestNumber}
                  onChange={(e) => setRequestNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kota
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tanggal Surat
                </label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kepada Yth (Penerima)
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Jabatan Penerima
                </label>
                <input
                  type="text"
                  value={recipientTitle}
                  onChange={(e) => setRecipientTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Pemohon ({adminConfig.pemohonConfig.label}) *
                </label>
                <input
                  type="text"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Divisi / Bagian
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

          {/* Section 2: Pilih Pihak Mengetahui */}
          <div className="space-y-2.5 rounded-2xl border border-[#e6ddd2] bg-[#faf7f2] p-3.5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6d4c3a]">
                Kebutuhan Tanda Tangan Mengetahui
              </span>
              <p className="text-[11px] text-stone-500">
                Pilih siapa saja yang mengetahui.{" "}
                <strong>{adminConfig.areaManagerConfig.label}</strong> otomatis
                menjadi pihak <strong>Menyetujui</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {adminConfig.mengetahuiOptions.map((opt) => {
                const checked = selectedMengetahuiIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleMengetahui(opt.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      checked
                        ? "border-[#7c5843] bg-white text-[#5c3e2e] shadow-2xs"
                        : "border-[#e6ddd2] bg-white/60 text-stone-600 hover:bg-white"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-semibold">{opt.label}</p>
                      <p className="truncate text-[10px] text-stone-400">
                        {opt.defaultName}
                      </p>
                    </div>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "border-[#7c5843] bg-[#7c5843] text-white"
                          : "border-stone-300 bg-white"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Perihal */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Perihal Pengajuan *
              </label>
              <input
                type="text"
                value={stripHtmlToText(title)}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pengajuan Dana Website Amanda"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
          </div>

          {/* Section 4: Pembuka, Isi & Penutup Surat */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Pembuka, Isi &amp; Penutup Surat
            </span>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Salam Pembuka
              </label>
              <input
                type="text"
                value={openingGreeting}
                onChange={(e) => setOpeningGreeting(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Paragraf Pengantar / Isi Surat
              </label>
              <textarea
                rows={3}
                value={stripHtmlToText(introParagraph)}
                onChange={(e) => setIntroParagraph(e.target.value)}
                placeholder="Kosongkan untuk kalimat pengantar otomatis..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Paragraf Penutup Surat
              </label>
              <textarea
                rows={3}
                value={stripHtmlToText(closingParagraph)}
                onChange={(e) => setClosingParagraph(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
              />
            </div>
          </div>

          {/* Section 5: Rincian Barang / Jasa (Sinkron 2 Arah dengan Tabel Custom) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Rincian Barang / Jasa *
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleCustomTable}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    useCustomTable
                      ? "border-[#7c5843] bg-[#7c5843] text-white"
                      : "border-[#d6c7b8] bg-white text-[#5c3e2e] hover:bg-[#f7f2ec]"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  {useCustomTable ? "Mode Tabel Standar" : "Tabel Custom Penuh"}
                </button>
                {!useCustomTable && (
                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#efe5da] px-2.5 py-1 text-xs font-medium text-[#6d4c3a] hover:bg-[#e5d5c3]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Baris
                  </button>
                )}
              </div>
            </div>

            {useCustomTable && customTable ? (
              <div className="space-y-2.5">
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-2">
                  <div className="min-w-[620px]">
                    <CustomTableEditor
                      value={customTable}
                      onChange={handleCustomTableChange}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-stone-800 px-4 py-2.5 text-white">
                  <span className="text-xs font-medium text-stone-300">
                    Total Estimasi Dana (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={customTotalAmount}
                    onChange={(e) =>
                      setCustomTotalAmount(Math.max(0, Number(e.target.value)))
                    }
                    className="w-36 rounded-lg bg-stone-700 px-2.5 py-1 text-right text-sm font-bold text-white outline-none focus:ring-1 focus:ring-amber-400"
                  />
                </div>
              </div>
            ) : (
              <>
            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      updateItem(item.id, "name", e.target.value)
                    }
                    placeholder="Deskripsi barang/jasa"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-[#7c5843]"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] text-slate-500">
                        QTY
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
              </>
            )}
          </div>

          <AttachmentUploader
            attachments={attachments}
            onChange={setAttachments}
          />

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

          <SignaturePad
            label={`Tanda Tangan ${adminConfig.pemohonConfig.label} *`}
            onChange={handleSignatureChange}
            savedSignatureUrl={savedSignatureUrl}
            height={160}
          />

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

      {canUseAi && (
        <AiAssistantChatDrawer
          open={showAiChat}
          onClose={() => setShowAiChat(false)}
          attachments={attachments}
          onChangeAttachments={setAttachments}
          currentContext={{
            title,
            division,
            requesterName,
            recipientName,
            recipientTitle,
            openingGreeting,
            introParagraph,
            closingParagraph,
            items,
          }}
          onApplySuggestion={(s: AiProcurementSuggestion) => {
            if (s.title) setTitle(s.title);
            if (s.openingGreeting) setOpeningGreeting(s.openingGreeting);
            if (s.introParagraph) setIntroParagraph(s.introParagraph);
            if (s.closingParagraph) setClosingParagraph(s.closingParagraph);
            if (s.items && s.items.length > 0) {
              const mappedItems = s.items.map((it, idx) => ({
                id: `ai-${Date.now()}-${idx}`,
                name: it.name,
                quantity: it.quantity,
                unit: it.unit,
                estimatedPrice: it.estimatedPrice,
              }));
              setItems(mappedItems);
              const nextTotal = mappedItems.reduce(
                (sum, it) => sum + it.quantity * it.estimatedPrice,
                0
              );
              if (useCustomTable) {
                setCustomTable((prev) =>
                  createCustomTableFromStandard(
                    mappedItems,
                    purpose,
                    showPurposeInTable,
                    nextTotal,
                    prev
                  )
                );
                setCustomTotalAmount(nextTotal);
              }
              standardDirtyRef.current = true;
            }
          }}
        />
      )}
    </div>
  );
}
