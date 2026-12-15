import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import {
  AdminConfig,
  DEFAULT_ADMIN_CONFIG,
  loadAdminConfig,
  resetAdminConfig,
  saveAdminConfig,
} from "./adminConfig";
import {
  authenticateUser,
  loadSessionUser,
  loadUsers,
  saveUsers,
  UserAccount,
} from "./userAccounts";
import {
  loadSavedSignatures,
  saveSignatureForRole,
} from "./signatureStorage";
import {
  AttachmentItem,
  MengetahuiSlot,
  ProcurementItem,
  ProcurementRequest,
  RenderedAttachmentPage,
  SignatureRecord,
} from "@/types/procurement";

const SESSION_STORAGE_KEY = "office_procurement_session_user_id_v1";
const LOCAL_REQUESTS_KEY = "office_procurement_requests_v3";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string | null): string | null {
  return value && UUID_REGEX.test(value) ? value : null;
}

// ============================================================================
// ADMIN CONFIG
// ============================================================================

export async function fetchAdminConfigRemote(): Promise<AdminConfig> {
  const client = getSupabaseClient();
  if (!client) return loadAdminConfig();

  const { data, error } = await client
    .from("admin_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (error || !data) {
    return loadAdminConfig();
  }

  return {
    defaultCity: data.default_city ?? DEFAULT_ADMIN_CONFIG.defaultCity,
    letterNumberPrefix:
      data.letter_number_prefix ?? DEFAULT_ADMIN_CONFIG.letterNumberPrefix,
    defaultRecipientName:
      data.default_recipient_name ?? DEFAULT_ADMIN_CONFIG.defaultRecipientName,
    defaultRecipientTitle:
      data.default_recipient_title ??
      DEFAULT_ADMIN_CONFIG.defaultRecipientTitle,
    letterheadDataUrl: data.letterhead_url ?? null,
    divisions: Array.isArray(data.divisions)
      ? (data.divisions as string[])
      : DEFAULT_ADMIN_CONFIG.divisions,
    pemohonConfig:
      data.pemohon_config ?? DEFAULT_ADMIN_CONFIG.pemohonConfig,
    areaManagerConfig:
      data.area_manager_config ?? DEFAULT_ADMIN_CONFIG.areaManagerConfig,
    mengetahuiOptions: Array.isArray(data.mengetahui_options)
      ? data.mengetahui_options
      : DEFAULT_ADMIN_CONFIG.mengetahuiOptions,
  };
}

export async function saveAdminConfigRemote(config: AdminConfig): Promise<void> {
  saveAdminConfig(config);
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.from("admin_settings").upsert({
    id: "default",
    default_city: config.defaultCity,
    letter_number_prefix: config.letterNumberPrefix,
    default_recipient_name: config.defaultRecipientName,
    default_recipient_title: config.defaultRecipientTitle,
    letterhead_url: config.letterheadDataUrl,
    divisions: config.divisions,
    pemohon_config: config.pemohonConfig,
    area_manager_config: config.areaManagerConfig,
    mengetahui_options: config.mengetahuiOptions,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(`Gagal menyimpan pengaturan admin: ${error.message}`);
  }
}

export async function resetAdminConfigRemote(): Promise<AdminConfig> {
  const fresh = resetAdminConfig();
  await saveAdminConfigRemote(fresh);
  return fresh;
}

// ============================================================================
// USER ACCOUNTS & SESSION
// ============================================================================

interface DbUserRow {
  id: string;
  name: string;
  username: string;
  password_hash: string;
  role_id: string;
  division: string;
  saved_signature_url: string | null;
  active: boolean;
  created_at: string;
}

function mapDbUser(row: DbUserRow): UserAccount & { savedSignatureUrl?: string | null } {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    password: row.password_hash,
    roleId: row.role_id,
    division: row.division,
    active: row.active,
    createdAt: row.created_at,
    savedSignatureUrl: row.saved_signature_url,
  };
}

export async function fetchUsersRemote(): Promise<
  (UserAccount & { savedSignatureUrl?: string | null })[]
> {
  const client = getSupabaseClient();
  if (!client) return loadUsers();

  const { data, error } = await client
    .from("app_users")
    .select("*")
    .order("created_at", { ascending: true });

  if (error || !data) {
    return loadUsers();
  }

  return (data as DbUserRow[]).map(mapDbUser);
}

export async function authenticateUserRemote(
  username: string,
  password: string
): Promise<{ user?: UserAccount; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return authenticateUser(username, password);
  }

  const cleanUser = username.trim().toLowerCase();
  const { data, error } = await client
    .from("app_users")
    .select("*")
    .ilike("username", cleanUser)
    .maybeSingle();

  if (error) {
    return { error: `Gagal terhubung ke database: ${error.message}` };
  }
  if (!data) {
    return { error: "Username tidak ditemukan." };
  }
  const row = data as DbUserRow;
  if (!row.active) {
    return { error: "Akun ini dinonaktifkan oleh Admin." };
  }
  if (row.password_hash !== password) {
    return { error: "Password salah." };
  }

  try {
    localStorage.setItem(SESSION_STORAGE_KEY, row.id);
  } catch {
    // ignore
  }
  return { user: mapDbUser(row) };
}

export async function fetchSessionUserRemote(): Promise<{
  user: UserAccount | null;
  savedSignatureUrl: string | null;
}> {
  if (typeof window === "undefined") {
    return { user: null, savedSignatureUrl: null };
  }

  const client = getSupabaseClient();
  if (!client) {
    const localUser = loadSessionUser();
    const sigs = loadSavedSignatures();
    return {
      user: localUser,
      savedSignatureUrl: localUser ? sigs[localUser.id]?.dataUrl ?? null : null,
    };
  }

  const id = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!id || !UUID_REGEX.test(id)) {
    return { user: null, savedSignatureUrl: null };
  }

  const { data, error } = await client
    .from("app_users")
    .select("*")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle();

  if (error || !data) {
    return { user: null, savedSignatureUrl: null };
  }

  const row = data as DbUserRow;
  return {
    user: mapDbUser(row),
    savedSignatureUrl: row.saved_signature_url ?? null,
  };
}

export async function createUserRemote(input: {
  name: string;
  username: string;
  password: string;
  roleId: string;
  division: string;
}): Promise<UserAccount> {
  const client = getSupabaseClient();
  if (!client) {
    const created: UserAccount = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name,
      username: input.username,
      password: input.password,
      roleId: input.roleId,
      division: input.division,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const next = [...loadUsers(), created];
    saveUsers(next);
    return created;
  }

  const { data, error } = await client
    .from("app_users")
    .insert({
      name: input.name,
      username: input.username,
      password_hash: input.password,
      role_id: input.roleId,
      division: input.division,
      active: true,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Gagal membuat akun pengguna.");
  }

  return mapDbUser(data as DbUserRow);
}

export async function updateUserRemote(
  id: string,
  patch: Partial<{ roleId: string; division: string; active: boolean }>
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    const next = loadUsers().map((u) => (u.id === id ? { ...u, ...patch } : u));
    saveUsers(next);
    return;
  }

  const dbPatch: Record<string, unknown> = {};
  if (patch.roleId !== undefined) dbPatch.role_id = patch.roleId;
  if (patch.division !== undefined) dbPatch.division = patch.division;
  if (patch.active !== undefined) dbPatch.active = patch.active;

  const { error } = await client.from("app_users").update(dbPatch).eq("id", id);
  if (error) {
    throw new Error(`Gagal memperbarui user: ${error.message}`);
  }
}

export async function deleteUserRemote(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    saveUsers(loadUsers().filter((u) => u.id !== id));
    return;
  }

  const { error } = await client.from("app_users").delete().eq("id", id);
  if (error) {
    throw new Error(`Gagal menghapus user: ${error.message}`);
  }
}

export async function saveUserSignatureRemote(
  userId: string,
  dataUrl: string | null
): Promise<void> {
  saveSignatureForRole(userId, dataUrl);
  const client = getSupabaseClient();
  if (!client || !UUID_REGEX.test(userId)) return;

  const { error } = await client
    .from("app_users")
    .update({ saved_signature_url: dataUrl })
    .eq("id", userId);

  if (error) {
    throw new Error(`Gagal menyimpan TTD Basah: ${error.message}`);
  }
}

// ============================================================================
// PROCUREMENT REQUESTS
// ============================================================================

interface DbItemRow {
  id: string;
  sort_order: number;
  name: string;
  quantity: number;
  unit: string;
  estimated_price: number;
}

interface DbMengetahuiRow {
  id: string;
  sort_order: number;
  role_id: string;
  role_label: string;
  subtitle: string;
  default_name: string;
  signature: SignatureRecord | null;
}

interface DbAttachmentRow {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  file_url: string;
  width: number | null;
  height: number | null;
  rendered_pages: RenderedAttachmentPage[] | null;
  uploaded_at: string;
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
  area_manager_signature: SignatureRecord | null;
  created_at: string;
  updated_at: string;
  procurement_items?: DbItemRow[];
  procurement_mengetahui?: DbMengetahuiRow[];
  procurement_attachments?: DbAttachmentRow[];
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
    areaManagerSignature: row.area_manager_signature ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchRequestsRemote(
  fallback: ProcurementRequest[]
): Promise<ProcurementRequest[]> {
  const client = getSupabaseClient();
  if (!client) {
    try {
      const saved = localStorage.getItem(LOCAL_REQUESTS_KEY);
      return saved ? (JSON.parse(saved) as ProcurementRequest[]) : fallback;
    } catch {
      return fallback;
    }
  }

  const { data, error } = await client
    .from("procurement_requests")
    .select(
      "*, procurement_items(*), procurement_mengetahui(*), procurement_attachments(*)"
    )
    .order("created_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  return (data as DbRequestRow[]).map(mapDbRequest);
}

export async function upsertRequestRemote(
  req: ProcurementRequest
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error: reqErr } = await client.from("procurement_requests").upsert({
    id: req.id,
    request_number: req.requestNumber,
    city: req.city,
    letter_date: req.letterDate,
    recipient_name: req.recipientName,
    recipient_title: req.recipientTitle,
    title: req.title,
    requester_id: toUuidOrNull(req.requesterId),
    requester_name: req.requesterName,
    division: req.division,
    purpose: req.purpose,
    show_purpose_in_table: req.showPurposeInTable !== false,
    opening_greeting: req.openingGreeting ?? "Dengan Hormat,",
    intro_paragraph: req.introParagraph ?? null,
    closing_paragraph: req.closingParagraph ?? null,
    total_amount: req.totalAmount,
    status: req.status,
    rejection_reason: req.rejectionReason ?? null,
    rejected_by: req.rejectedBy ?? null,
    revision_note: req.revisionNote ?? null,
    revision_by: req.revisionBy ?? null,
    cancelled_reason: req.cancelledReason ?? null,
    cancelled_by: req.cancelledBy ?? null,
    cancelled_at: req.cancelledAt ?? null,
    requester_signature: req.requesterSignature,
    area_manager_signature: req.areaManagerSignature ?? null,
    updated_at: new Date().toISOString(),
  });

  if (reqErr) {
    throw new Error(`Gagal menyimpan pengajuan: ${reqErr.message}`);
  }

  // Replace items
  await client.from("procurement_items").delete().eq("request_id", req.id);
  if (req.items.length > 0) {
    const { error: itemErr } = await client.from("procurement_items").insert(
      req.items.map((item, idx) => ({
        id: toUuidOrNull(item.id) ?? crypto.randomUUID(),
        request_id: req.id,
        sort_order: idx,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        estimated_price: item.estimatedPrice,
      }))
    );
    if (itemErr) {
      throw new Error(`Gagal menyimpan item barang: ${itemErr.message}`);
    }
  }

  // Replace mengetahui slots
  await client.from("procurement_mengetahui").delete().eq("request_id", req.id);
  if ((req.mengetahuiSlots ?? []).length > 0) {
    const { error: slotErr } = await client
      .from("procurement_mengetahui")
      .insert(
        req.mengetahuiSlots.map((slot, idx) => ({
          request_id: req.id,
          sort_order: idx,
          role_id: slot.id,
          role_label: slot.roleLabel,
          subtitle: slot.subtitle,
          default_name: slot.defaultName,
          signature: slot.signature ?? null,
        }))
      );
    if (slotErr) {
      throw new Error(`Gagal menyimpan daftar mengetahui: ${slotErr.message}`);
    }
  }

  // Replace attachments
  await replaceAttachmentsRemote(req.id, req.attachments ?? []);
}

export async function replaceAttachmentsRemote(
  requestId: string,
  attachments: AttachmentItem[]
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  await client
    .from("procurement_attachments")
    .delete()
    .eq("request_id", requestId);

  if (attachments.length === 0) return;

  const { error } = await client.from("procurement_attachments").insert(
    attachments.map((att) => ({
      id: toUuidOrNull(att.id) ?? crypto.randomUUID(),
      request_id: requestId,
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

  if (error) {
    throw new Error(`Gagal menyimpan lampiran: ${error.message}`);
  }
}

export async function signMengetahuiRemote(
  requestId: string,
  roleId: string,
  signature: SignatureRecord
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from("procurement_mengetahui")
    .update({ signature })
    .eq("request_id", requestId)
    .eq("role_id", roleId);

  if (error) {
    throw new Error(`Gagal menyimpan tanda tangan: ${error.message}`);
  }
}

export async function signAreaManagerRemote(
  requestId: string,
  signature: SignatureRecord
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from("procurement_requests")
    .update({
      area_manager_signature: signature,
      status: "APPROVED",
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (error) {
    throw new Error(`Gagal menyimpan persetujuan: ${error.message}`);
  }
}

export async function updateRequestStatusRemote(
  requestId: string,
  fields: {
    status: ProcurementRequest["status"];
    revision_note?: string | null;
    revision_by?: string | null;
    rejection_reason?: string | null;
    rejected_by?: string | null;
    cancelled_reason?: string | null;
    cancelled_by?: string | null;
    cancelled_at?: string | null;
  }
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from("procurement_requests")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (error) {
    throw new Error(`Gagal memperbarui status: ${error.message}`);
  }
}

export async function deleteRequestRemote(requestId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from("procurement_requests")
    .delete()
    .eq("id", requestId);

  if (error) {
    throw new Error(`Gagal menghapus pengajuan: ${error.message}`);
  }
}

export function isRemoteDatabaseActive(): boolean {
  return isSupabaseConfigured();
}
