import {
  AttachmentItem,
  CustomTableData,
  ExternalSigner,
  ProcurementItem,
  SignatureLayoutMode,
} from "@/types/procurement";

export interface ProcurementDraft {
  requestNumber: string;
  city: string;
  letterDate: string;
  recipientName: string;
  recipientTitle: string;
  requesterName: string;
  division: string;
  title: string;
  purpose: string;
  showPurposeInTable: boolean;
  openingGreeting: string;
  introParagraph: string;
  closingParagraph: string;
  selectedMengetahuiIds: string[];
  mengetahuiCategories?: Record<string, "MENGETAHUI" | "MENYETUJUI">;
  approvalMode?: "SEQUENTIAL" | "PARALLEL";
  signatureLayout?: SignatureLayoutMode;
  items: ProcurementItem[];
  useCustomTable: boolean;
  customTable: CustomTableData | null;
  customTotalAmount: number;
  externalSigners: ExternalSigner[];
  attachments: AttachmentItem[];
  savedAt: string;
}

export function getDraftStorageKey(userId?: string): string {
  return `sispen_draft_v1_${userId || "anon"}`;
}

export function loadProcurementDraft(userId?: string): ProcurementDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(getDraftStorageKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as ProcurementDraft;
  } catch {
    return null;
  }
}

export function saveProcurementDraft(
  userId: string | undefined,
  draft: ProcurementDraft
): boolean {
  if (typeof window === "undefined") return false;
  const key = getDraftStorageKey(userId);
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    // Retry without large binary attachments if localStorage quota is exceeded
    try {
      const compact: ProcurementDraft = {
        ...draft,
        attachments: [],
      };
      localStorage.setItem(key, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearProcurementDraft(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(getDraftStorageKey(userId));
  } catch {
    // ignore
  }
}
