import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
import { notifyProcurementEvent } from "@/lib/wahaServer";
import { matchesSignerSlot } from "@/lib/signerMatch";
import {
  uploadAttachmentsToStorage,
  uploadSignatureToStorage,
} from "@/lib/storageServer";
import {
  AttachmentItem,
  CustomTableData,
  ExternalSigner,
  MengetahuiSlot,
  ProcurementItem,
  ProcurementRequest,
  RenderedAttachmentPage,
  SignatureLayoutMode,
  SignatureRecord,
} from "@/types/procurement";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string | null): string | null {
  return value && UUID_REGEX.test(value) ? value : null;
}

interface DbRequestRow {
  id: string;
  request_number: string;
  city: string;
  letter_date: string;
  recipient_name: string;
  recipient_title: string;
  title: string;
  requester_id: string | null;
  requester_name: string;
  division: string;
  purpose: string;
  show_purpose_in_table: boolean;
  opening_greeting: string | null;
  intro_paragraph: string | null;
  closing_paragraph: string | null;
  custom_table: CustomTableData | null;
  total_amount: number;
  status: ProcurementRequest["status"];
  rejection_reason: string | null;
  rejected_by: string | null;
  revision_note: string | null;
  revision_by: string | null;
  cancelled_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  requester_signature: SignatureRecord;
  approval_mode: "SEQUENTIAL" | "PARALLEL" | null;
  signature_layout: SignatureLayoutMode | null;
  external_signers: ExternalSigner[] | null;
  area_manager_signature: SignatureRecord | null;
  created_at: string;
  updated_at: string;
  procurement_items?: {
    id: string;
    sort_order: number;
    name: string;
    quantity: number;
    unit: string;
    estimated_price: number;
  }[];
  procurement_mengetahui?: {
    id: string;
    sort_order: number;
    role_id: string;
    role_label: string;
    subtitle: string;
    default_name: string;
    category?: "MENGETAHUI" | "MENYETUJUI" | null;
    signature: SignatureRecord | null;
  }[];
  procurement_attachments?: {
    id: string;
    name: string;
    mime_type: string;
    size_bytes: number;
    file_url: string;
    width: number | null;
    height: number | null;
    rendered_pages: RenderedAttachmentPage[] | null;
    uploaded_at: string;
  }[];
}

function mapDbRequest(row: DbRequestRow): ProcurementRequest {
  const items: ProcurementItem[] = [...(row.procurement_items ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => ({
      id: item.id,
      name: item.name,
      quantity: Number(item.quantity),
      unit: item.unit,
      estimatedPrice: Number(item.estimated_price),
    }));

  const mengetahuiSlots: MengetahuiSlot[] = [
    ...(row.procurement_mengetahui ?? []),
  ]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((slot) => ({
      id: slot.role_id,
      roleLabel: slot.role_label,
      subtitle: slot.subtitle,
      defaultName: slot.default_name,
      category: slot.category === "MENYETUJUI" ? "MENYETUJUI" : "MENGETAHUI",
      signature: slot.signature ?? undefined,
    }));

  const attachments: AttachmentItem[] = (row.procurement_attachments ?? []).map(
    (att) => ({
      id: att.id,
      name: att.name,
      type: att.mime_type,
      size: att.size_bytes,
      dataUrl: att.file_url,
      width: att.width ?? undefined,
      height: att.height ?? undefined,
      renderedPages: att.rendered_pages ?? undefined,
      uploadedAt: att.uploaded_at,
    })
  );

  return {
    id: row.id,
    requestNumber: row.request_number,
    city: row.city,
    letterDate: row.letter_date,
    recipientName: row.recipient_name,
    recipientTitle: row.recipient_title,
    title: row.title,
    requesterId: row.requester_id ?? undefined,
    requesterName: row.requester_name,
    division: row.division,
    purpose: row.purpose,
    showPurposeInTable: row.show_purpose_in_table,
    openingGreeting: row.opening_greeting ?? undefined,
    introParagraph: row.intro_paragraph ?? undefined,
    closingParagraph: row.closing_paragraph ?? undefined,
    items,
    customTable: row.custom_table ?? null,
    attachments,
    totalAmount: Number(row.total_amount),
    status: row.status,
    rejectionReason: row.rejection_reason ?? undefined,
    rejectedBy: row.rejected_by ?? undefined,
    revisionNote: row.revision_note ?? undefined,
    revisionBy: row.revision_by ?? undefined,
    cancelledReason: row.cancelled_reason ?? undefined,
    cancelledBy: row.cancelled_by ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    requesterSignature: row.requester_signature,
    mengetahuiSlots,
    approvalMode: row.approval_mode ?? "SEQUENTIAL",
    signatureLayout: row.signature_layout ?? "AUTO",
    externalSigners: Array.isArray(row.external_signers)
      ? row.external_signers
      : [],
    areaManagerSignature: row.area_manager_signature ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("procurement_requests")
    .select(
      "*, procurement_items(*), procurement_mengetahui(*), procurement_attachments(*)"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let requests = (data as DbRequestRow[]).map(mapDbRequest);

  // Server-side scoping for Pemohon, Mengetahui & Area Manager
  if (user.roleId !== "ADMIN") {
    requests = requests.filter((r) => {
      const slots = r.mengetahuiSlots ?? [];
      if (user.roleId === "AREA_MANAGER") {
        const allSigned = slots.every((s) => Boolean(s.signature));
        return (
          Boolean(r.areaManagerSignature) ||
          (allSigned && r.status === "PENDING") ||
          (r.status === "CANCELLED" && allSigned)
        );
      }

      const isOwner =
        user.roleId === "PEMOHON" &&
        (r.requesterId === user.id ||
          (!r.requesterId && r.requesterName === user.name));
      if (isOwner) return true;

      const myIdx = slots.findIndex((s) =>
        matchesSignerSlot(s.id, user.id, user.roleId)
      );
      if (myIdx === -1) return false;
      if (slots[myIdx].signature) return true;
      if (r.status === "CANCELLED") return true;
      return (
        r.status === "PENDING" &&
        (r.approvalMode === "PARALLEL" ||
          slots.slice(0, myIdx).every((prev) => Boolean(prev.signature)))
      );
    });
  }

  const { searchParams } = new URL(req.url);
  const rawLimit = Number(searchParams.get("limit") ?? 200);
  const rawOffset = Number(searchParams.get("offset") ?? 0);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(1, rawLimit), 500)
    : 200;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

  const total = requests.length;
  const paged = requests.slice(offset, offset + limit);
  const hasMore = offset + paged.length < total;

  return NextResponse.json({ requests: paged, total, hasMore });
}

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "PEMOHON") {
    return NextResponse.json(
      { error: "Hanya Pemohon yang dapat membuat pengajuan." },
      { status: 403 }
    );
  }

  const body = (await req.json()) as ProcurementRequest;
  const supabase = getServerSupabase();
  const storedRequesterSig = await uploadSignatureToStorage(
    supabase,
    body.requesterSignature,
    `requests/${body.id}/sig-pemohon-${Date.now()}`
  );
  const storedAttachments = await uploadAttachmentsToStorage(
    supabase,
    body.attachments ?? [],
    body.id
  );

  const { error: reqErr } = await supabase.from("procurement_requests").upsert({
    id: body.id,
    request_number: body.requestNumber,
    city: body.city,
    letter_date: body.letterDate,
    recipient_name: body.recipientName,
    recipient_title: body.recipientTitle,
    title: body.title,
    requester_id: user.id,
    requester_name: body.requesterName,
    division: body.division,
    purpose: body.purpose,
    show_purpose_in_table: body.showPurposeInTable !== false,
    opening_greeting: body.openingGreeting ?? "Dengan Hormat,",
    intro_paragraph: body.introParagraph ?? null,
    closing_paragraph: body.closingParagraph ?? null,
    custom_table: body.customTable ?? null,
    total_amount: body.totalAmount,
    status: "PENDING",
    rejection_reason: null,
    rejected_by: null,
    revision_note: null,
    revision_by: null,
    cancelled_reason: null,
    cancelled_by: null,
    cancelled_at: null,
    requester_signature: storedRequesterSig,
    approval_mode: body.approvalMode ?? "SEQUENTIAL",
    signature_layout: body.signatureLayout ?? "AUTO",
    external_signers: body.externalSigners ?? [],
    area_manager_signature: null,
    updated_at: new Date().toISOString(),
  });

  if (reqErr) {
    return NextResponse.json({ error: reqErr.message }, { status: 500 });
  }

  await supabase.from("procurement_items").delete().eq("request_id", body.id);
  if (body.items.length > 0) {
    await supabase.from("procurement_items").insert(
      body.items.map((item, idx) => ({
        id: toUuidOrNull(item.id) ?? crypto.randomUUID(),
        request_id: body.id,
        sort_order: idx,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        estimated_price: item.estimatedPrice,
      }))
    );
  }

  await supabase
    .from("procurement_mengetahui")
    .delete()
    .eq("request_id", body.id);
  if ((body.mengetahuiSlots ?? []).length > 0) {
    await supabase.from("procurement_mengetahui").insert(
      body.mengetahuiSlots.map((slot, idx) => ({
        request_id: body.id,
        sort_order: idx,
        role_id: slot.id,
        role_label: slot.roleLabel,
        subtitle: slot.subtitle,
        default_name: slot.defaultName,
        category: slot.category === "MENYETUJUI" ? "MENYETUJUI" : "MENGETAHUI",
        signature: null,
      }))
    );
  }

  await supabase
    .from("procurement_attachments")
    .delete()
    .eq("request_id", body.id);
  if (storedAttachments.length > 0) {
    await supabase.from("procurement_attachments").insert(
      storedAttachments.map((att) => ({
        id: toUuidOrNull(att.id) ?? crypto.randomUUID(),
        request_id: body.id,
        name: att.name,
        mime_type: att.type,
        size_bytes: att.size,
        file_url: att.dataUrl,
        width: att.width ?? null,
        height: att.height ?? null,
        rendered_pages: att.renderedPages ?? null,
        uploaded_at: att.uploadedAt,
      }))
    );
  }

  await notifyProcurementEvent({
    requestId: body.id,
    event: "CREATED",
    actorName: user.name,
  });

  await recordUserActivity({
    userId: user.id,
    username: user.username,
    userName: user.name,
    roleId: user.roleId,
    category: "REQUEST",
    action: "CREATE_REQUEST",
    description: `Mengajukan pengadaan ${body.requestNumber}: "${body.title}".`,
    targetId: body.id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
