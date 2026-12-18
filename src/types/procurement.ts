export type UserRole = string;

export type RequestStatus =
  | "PENDING"
  | "REVISION"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "PURCHASED";

export interface ProcurementItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  estimatedPrice: number;
}

export interface SignatureRecord {
  signerName: string;
  role: string;
  label: string;
  dataUrl: string;
  signedAt: string;
}

export interface MengetahuiSlot {
  id: string;
  roleLabel: string;
  subtitle: string;
  defaultName: string;
  category?: "MENGETAHUI" | "MENYETUJUI";
  signature?: SignatureRecord;
}

export type SignatureLayoutMode =
  | "AUTO"
  | "1x2"
  | "1x3"
  | "1x4"
  | "2x2"
  | "2x3"
  | "2x4";

export interface ExternalSigner {
  id: string;
  name: string;
  subtitle: string;
  category: "MENGETAHUI" | "MENYETUJUI";
}

export interface AttachmentItem {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl: string;
  width?: number;
  height?: number;
  renderedPages?: RenderedAttachmentPage[];
  uploadedAt: string;
}

export interface RenderedAttachmentPage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface CustomTableCell {
  text: string;
  colSpan?: number;
  rowSpan?: number;
  hidden?: boolean;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  bgColor?: string;
  textColor?: string;
}

export interface CustomTableData {
  colWidths: number[]; // percentages totaling ~100
  rowHeights?: number[]; // optional min-height in px per row
  rows: CustomTableCell[][];
}

export interface ProcurementRequest {
  id: string;
  requestNumber: string;
  city: string;
  letterDate: string;
  recipientName: string;
  recipientTitle: string;
  title: string;
  requesterId?: string;
  requesterName: string;
  division: string;
  purpose: string;
  showPurposeInTable?: boolean;
  openingGreeting?: string;
  introParagraph?: string;
  closingParagraph?: string;
  items: ProcurementItem[];
  customTable?: CustomTableData | null;
  attachments?: AttachmentItem[];
  totalAmount: number;
  status: RequestStatus;
  rejectionReason?: string;
  rejectedBy?: string;
  revisionNote?: string;
  revisionBy?: string;
  cancelledReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  requesterSignature: SignatureRecord;
  mengetahuiSlots: MengetahuiSlot[];
  approvalMode?: "SEQUENTIAL" | "PARALLEL";
  signatureLayout?: SignatureLayoutMode;
  externalSigners?: ExternalSigner[];
  areaManagerSignature?: SignatureRecord;
  createdAt: string;
  updatedAt: string;
}
