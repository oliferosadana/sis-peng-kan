import { AdminConfig, DEFAULT_ADMIN_CONFIG } from "./adminConfig";
import { UserAccount } from "./userAccounts";
import {
  AttachmentItem,
  ProcurementRequest,
  SignatureRecord,
} from "@/types/procurement";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`);
  }
  return data;
}

// ============================================================================
// ADMIN CONFIG
// ============================================================================

export async function fetchAdminConfigRemote(): Promise<AdminConfig> {
  try {
    const data = await apiJson<{ config: AdminConfig }>("/api/config");
    return data.config ?? DEFAULT_ADMIN_CONFIG;
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

export async function saveAdminConfigRemote(config: AdminConfig): Promise<void> {
  await apiJson("/api/config", {
    method: "PUT",
    body: JSON.stringify(config),
  });
}

export async function resetAdminConfigRemote(): Promise<AdminConfig> {
  const data = await apiJson<{ config: AdminConfig }>("/api/config", {
    method: "DELETE",
  });
  return data.config ?? DEFAULT_ADMIN_CONFIG;
}

// ============================================================================
// USER ACCOUNTS & SESSION
// ============================================================================

export async function fetchUsersRemote(): Promise<
  (UserAccount & { savedSignatureUrl?: string | null })[]
> {
  const data = await apiJson<{
    users: (UserAccount & { savedSignatureUrl?: string | null })[];
  }>("/api/users");
  return data.users ?? [];
}

export async function authenticateUserRemote(
  username: string,
  password: string
): Promise<{
  user?: UserAccount & { savedSignatureUrl?: string | null };
  error?: string;
}> {
  try {
    const data = await apiJson<{
      user: UserAccount & { savedSignatureUrl?: string | null };
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    return { user: data.user };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal login.",
    };
  }
}

export async function logoutRemote(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  }).catch(() => undefined);
}

export async function fetchSessionUserRemote(): Promise<{
  user: (UserAccount & { savedSignatureUrl?: string | null }) | null;
  savedSignatureUrl: string | null;
}> {
  try {
    const data = await apiJson<{
      user: (UserAccount & { savedSignatureUrl?: string | null }) | null;
    }>("/api/auth/session");
    return {
      user: data.user ?? null,
      savedSignatureUrl: data.user?.savedSignatureUrl ?? null,
    };
  } catch {
    return { user: null, savedSignatureUrl: null };
  }
}

export async function createUserRemote(input: {
  name: string;
  username: string;
  password: string;
  roleId: string;
  division: string;
  whatsappNumber?: string | null;
  aiEnabled?: boolean;
}): Promise<UserAccount> {
  const data = await apiJson<{ user: UserAccount }>("/api/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function updateUserRemote(
  id: string,
  patch: Partial<{
    name: string;
    username: string;
    password: string;
    roleId: string;
    division: string;
    whatsappNumber: string | null;
    aiEnabled: boolean;
    active: boolean;
  }>
): Promise<void> {
  await apiJson(`/api/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function saveUserWhatsappRemote(
  whatsappNumber: string
): Promise<string> {
  const data = await apiJson<{ whatsappNumber: string }>("/api/users/whatsapp", {
    method: "PUT",
    body: JSON.stringify({ whatsappNumber }),
  });
  return data.whatsappNumber;
}

export async function deleteUserRemote(id: string): Promise<void> {
  await apiJson(`/api/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function saveUserSignatureRemote(
  _userId: string,
  dataUrl: string | null
): Promise<void> {
  await apiJson("/api/users/signature", {
    method: "PUT",
    body: JSON.stringify({ dataUrl }),
  });
}

// ============================================================================
// PROCUREMENT REQUESTS
// ============================================================================

export async function fetchRequestsRemote(
  fallback: ProcurementRequest[] = []
): Promise<ProcurementRequest[]> {
  try {
    const data = await apiJson<{ requests: ProcurementRequest[] }>(
      "/api/requests"
    );
    return data.requests ?? fallback;
  } catch {
    return fallback;
  }
}

export async function fetchRequestsPagedRemote(params?: {
  limit?: number;
  offset?: number;
}): Promise<{
  requests: ProcurementRequest[];
  total: number;
  hasMore: boolean;
}> {
  const limit = params?.limit ?? 40;
  const offset = params?.offset ?? 0;
  try {
    const data = await apiJson<{
      requests?: ProcurementRequest[];
      total?: number;
      hasMore?: boolean;
    }>(`/api/requests?limit=${limit}&offset=${offset}`);
    const list = data.requests ?? [];
    return {
      requests: list,
      total: data.total ?? list.length,
      hasMore: Boolean(data.hasMore),
    };
  } catch {
    return { requests: [], total: 0, hasMore: false };
  }
}

export async function upsertRequestRemote(
  req: ProcurementRequest
): Promise<void> {
  await apiJson("/api/requests", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export async function replaceAttachmentsRemote(
  requestId: string,
  attachments: AttachmentItem[]
): Promise<void> {
  await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "ATTACHMENTS", attachments }),
  });
}

export async function signMengetahuiRemote(
  requestId: string,
  _roleId: string,
  signature: SignatureRecord
): Promise<void> {
  await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "SIGN", signature }),
  });
}

export async function signAreaManagerRemote(
  requestId: string,
  signature: SignatureRecord
): Promise<void> {
  await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "SIGN", signature }),
  });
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
  if (fields.status === "REVISION") {
    await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "REVISION", note: fields.revision_note }),
    });
  } else if (fields.status === "REJECTED") {
    await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "REJECT", note: fields.rejection_reason }),
    });
  } else if (fields.status === "CANCELLED") {
    await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "CANCEL", note: fields.cancelled_reason }),
    });
  } else if (fields.status === "PURCHASED") {
    await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "PURCHASED" }),
    });
  }
}

export async function deleteRequestRemote(requestId: string): Promise<void> {
  await apiJson(`/api/requests/${encodeURIComponent(requestId)}`, {
    method: "DELETE",
  });
}
