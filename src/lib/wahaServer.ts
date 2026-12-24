import { DEFAULT_WAHA_CONFIG, WahaConfig } from "./adminConfig";
import { formatRupiah } from "./format";
import { stripHtmlToText } from "./richText";
import { getServerSupabase } from "./supabaseServer";
import { normalizeWhatsappNumber } from "./userAccounts";

function normalizeBaseUrl(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

function buildWahaHeaders(apiKey: string): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey.trim()) {
    headers["X-Api-Key"] = apiKey.trim();
  }
  return headers;
}

export async function checkWahaSessionStatus(
  waha: Pick<WahaConfig, "baseUrl" | "apiKey" | "sessionName">
): Promise<{
  ok: boolean;
  status?: string;
  me?: { id?: string; pushName?: string };
  error?: string;
}> {
  const baseUrl = normalizeBaseUrl(waha.baseUrl);
  if (!baseUrl) {
    return { ok: false, error: "URL server WAHA belum diisi." };
  }
  const session = (waha.sessionName || "default").trim();
  try {
    const res = await fetch(
      `${baseUrl}/api/sessions/${encodeURIComponent(session)}`,
      {
        method: "GET",
        headers: buildWahaHeaders(waha.apiKey || ""),
      }
    );
    const rawText = await res.text().catch(() => "");
    let data: {
      status?: string;
      me?: { id?: string; pushName?: string };
      message?: string;
      error?: string;
    } = {};
    try {
      data = rawText ? (JSON.parse(rawText) as typeof data) : {};
    } catch {
      // keep rawText fallback
    }
    if (!res.ok) {
      const detail =
        data.message ||
        data.error ||
        (rawText ? rawText.slice(0, 220) : "");
      return {
        ok: false,
        error: detail
          ? `WAHA (${res.status}): ${detail}`
          : `WAHA merespons status ${res.status}`,
      };
    }
    return {
      ok: true,
      status: data.status ?? "UNKNOWN",
      me: data.me,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server WAHA.",
    };
  }
}

export async function sendWahaTextMessage(
  waha: Pick<WahaConfig, "baseUrl" | "apiKey" | "sessionName">,
  phoneNumber: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const baseUrl = normalizeBaseUrl(waha.baseUrl);
  if (!baseUrl) {
    return { ok: false, error: "URL server WAHA belum diisi." };
  }

  const digits = normalizeWhatsappNumber(phoneNumber);
  if (!digits) {
    return { ok: false, error: "Nomor WhatsApp tujuan kosong." };
  }

  const session = (waha.sessionName || "default").trim();
  const chatId = `${digits}@c.us`;

  try {
    const res = await fetch(`${baseUrl}/api/sendText`, {
      method: "POST",
      headers: buildWahaHeaders(waha.apiKey || ""),
      body: JSON.stringify({
        session,
        chatId,
        text,
      }),
    });
    if (!res.ok) {
      const rawText = await res.text().catch(() => "");
      let errBody: { message?: string; error?: string } = {};
      try {
        errBody = rawText ? (JSON.parse(rawText) as typeof errBody) : {};
      } catch {
        // keep rawText fallback
      }
      const detail =
        errBody.message ||
        errBody.error ||
        (rawText ? rawText.slice(0, 220) : "");
      return {
        ok: false,
        error: detail
          ? `WAHA (${res.status}): ${detail}`
          : `WAHA error ${res.status}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menghubungi server WAHA.",
    };
  }
}

export type ProcurementWahaEvent =
  | "CREATED"
  | "MENGETAHUI_SIGNED"
  | "APPROVED"
  | "REVISION"
  | "REJECTED"
  | "CANCELLED"
  | "PURCHASED";

const APP_BASE_URL = "https://siprima.amandabrownies-kalimantan.store";

async function collectPhonesForSlotIds(
  supabase: ReturnType<typeof getServerSupabase>,
  slotIds: string[]
): Promise<string[]> {
  if (slotIds.length === 0) return [];
  const phones = new Set<string>();
  const directUserIds = slotIds
    .filter((id) => id.startsWith("USER:"))
    .map((id) => id.slice(5));
  const roleOnlyIds = slotIds.filter((id) => !id.startsWith("USER:"));

  if (roleOnlyIds.length > 0) {
    const { data: roleUsers } = await supabase
      .from("app_users")
      .select("whatsapp_number")
      .in("role_id", roleOnlyIds)
      .eq("active", true);
    for (const u of roleUsers ?? []) {
      if (u.whatsapp_number) phones.add(u.whatsapp_number);
    }
  }

  if (directUserIds.length > 0) {
    const { data: directUsers } = await supabase
      .from("app_users")
      .select("whatsapp_number")
      .in("id", directUserIds)
      .eq("active", true);
    for (const u of directUsers ?? []) {
      if (u.whatsapp_number) phones.add(u.whatsapp_number);
    }
  }

  return Array.from(phones);
}

interface NotifyRequestContext {
  requestId: string;
  event: ProcurementWahaEvent;
  actorName?: string;
  note?: string;
}

export async function notifyProcurementEvent(
  ctx: NotifyRequestContext
): Promise<void> {
  try {
    const supabase = getServerSupabase();
    const { data: settingsRow } = await supabase
      .from("admin_settings")
      .select("waha_config")
      .eq("id", "default")
      .maybeSingle();

    const waha: WahaConfig = {
      ...DEFAULT_WAHA_CONFIG,
      ...((settingsRow?.waha_config as Partial<WahaConfig> | null) ?? {}),
    };

    if (!waha.enabled || !waha.baseUrl.trim()) return;

    const eventAllowed =
      (ctx.event === "CREATED" && waha.notifyOnCreated) ||
      (ctx.event === "MENGETAHUI_SIGNED" && waha.notifyOnMengetahuiSigned) ||
      (ctx.event === "APPROVED" && waha.notifyOnApproved) ||
      (ctx.event === "REVISION" && waha.notifyOnRevision) ||
      (ctx.event === "REJECTED" && waha.notifyOnRejected) ||
      (ctx.event === "CANCELLED" && waha.notifyOnCancelled) ||
      (ctx.event === "PURCHASED" && waha.notifyOnApproved);

    if (!eventAllowed) return;

    const { data: reqRow } = await supabase
      .from("procurement_requests")
      .select(
        "id, request_number, title, requester_id, requester_name, division, total_amount, approval_mode, procurement_mengetahui(role_id, role_label, signature, sort_order), procurement_items(name, quantity, unit, sort_order)"
      )
      .eq("id", ctx.requestId)
      .maybeSingle();

    if (!reqRow) return;

    const slots = (
      (reqRow.procurement_mengetahui as
        | {
            role_id: string;
            role_label: string;
            signature: unknown;
            sort_order: number;
          }[]
        | null) ?? []
    ).sort((a, b) => a.sort_order - b.sort_order);

    const items = (
      (reqRow.procurement_items as
        | {
            name: string;
            quantity: number;
            unit: string;
            sort_order: number;
          }[]
        | null) ?? []
    ).sort((a, b) => a.sort_order - b.sort_order);

    const itemLines = items
      .slice(0, 4)
      .map((it) => `• ${stripHtmlToText(it.name)} (${it.quantity} ${it.unit})`);
    if (items.length > 4) {
      itemLines.push(`• ...dan ${items.length - 4} item lainnya`);
    }
    const itemsSummary =
      itemLines.length > 0 ? `\n\n*Rincian:*\n${itemLines.join("\n")}` : "";

    const targetPhones = new Set<string>();
    const headerInfo = `No: *${reqRow.request_number}*\nPerihal: *${stripHtmlToText(reqRow.title)}*\nPemohon: ${reqRow.requester_name} (${reqRow.division})\nTotal: *${formatRupiah(Number(reqRow.total_amount ?? 0))}*${itemsSummary}`;
    const footerLink = `\n\n🔗 Buka Sistem: ${APP_BASE_URL}`;

    let message = "";

    if (ctx.event === "CREATED" || ctx.event === "MENGETAHUI_SIGNED") {
      const isParallel = reqRow.approval_mode === "PARALLEL";
      const unsignedSlots = slots.filter((s) => !s.signature);
      let targetRoleIds: string[] = [];

      if (isParallel) {
        if (ctx.event === "CREATED") {
          targetRoleIds =
            unsignedSlots.length > 0
              ? unsignedSlots.map((s) => s.role_id)
              : ["AREA_MANAGER"];
        } else if (unsignedSlots.length === 0) {
          targetRoleIds = ["AREA_MANAGER"];
        }
      } else {
        const nextSlot = unsignedSlots[0];
        targetRoleIds = [nextSlot ? nextSlot.role_id : "AREA_MANAGER"];
      }

      const resolvedPhones = await collectPhonesForSlotIds(
        supabase,
        targetRoleIds
      );
      for (const p of resolvedPhones) targetPhones.add(p);

      message =
        ctx.event === "CREATED"
          ? `📄 *Pengajuan Baru Menunggu Tanda Tangan*${isParallel ? " (Paralel)" : ""}\n\n${headerInfo}\n\nMohon tinjau dan tandatangani melalui sistem pengadaan.${footerLink}`
          : `✍️ *Pengajuan Siap Ditandatangani*\n\n${headerInfo}\n\nSudah ditandatangani oleh ${ctx.actorName || "pihak Mengetahui"}. Mohon lanjutkan tanda tangan Anda.${footerLink}`;

      // Also notify Pemohon of progress when a Mengetahui signs
      if (ctx.event === "MENGETAHUI_SIGNED" && reqRow.requester_id) {
        const { data: owner } = await supabase
          .from("app_users")
          .select("whatsapp_number")
          .eq("id", reqRow.requester_id)
          .maybeSingle();
        if (owner?.whatsapp_number && !targetPhones.has(owner.whatsapp_number)) {
          const nextDesc =
            unsignedSlots.length === 0
              ? "Area Manager"
              : `${unsignedSlots.length} penanda tangan berikutnya`;
          const progressMsg = `ℹ️ *Progres Tanda Tangan Pengajuan*\n\nNo: *${reqRow.request_number}*\nPerihal: *${stripHtmlToText(reqRow.title)}*\n\nSudah ditandatangani oleh: *${ctx.actorName || "Penanda Tangan"}*.\nTahap berikutnya: menunggu ${nextDesc}.${footerLink}`;
          await sendWahaTextMessage(waha, owner.whatsapp_number, progressMsg);
        }
      }
    } else if (
      ctx.event === "APPROVED" ||
      ctx.event === "REVISION" ||
      ctx.event === "REJECTED" ||
      ctx.event === "PURCHASED"
    ) {
      if (reqRow.requester_id) {
        const { data: owner } = await supabase
          .from("app_users")
          .select("whatsapp_number")
          .eq("id", reqRow.requester_id)
          .maybeSingle();
        if (owner?.whatsapp_number) targetPhones.add(owner.whatsapp_number);
      }

      if (ctx.event === "APPROVED") {
        message = `✅ *Pengajuan Disetujui*\n\n${headerInfo}\n\nDisetujui oleh: ${ctx.actorName || "Area Manager"}.${footerLink}`;
      } else if (ctx.event === "PURCHASED") {
        message = `🛍️ *Pengajuan Selesai / Sudah Dibeli*\n\n${headerInfo}\n\nDitandai selesai oleh: ${ctx.actorName || "Finance"}.${footerLink}`;
      } else if (ctx.event === "REVISION") {
        message = `📝 *Pengajuan Perlu Revisi*\n\n${headerInfo}\n\nDiminta revisi oleh: ${ctx.actorName || "Reviewer"}${ctx.note ? `\nCatatan: ${ctx.note}` : ""}${footerLink}`;
      } else {
        message = `❌ *Pengajuan Ditolak*\n\n${headerInfo}\n\nDitolak oleh: ${ctx.actorName || "Reviewer"}${ctx.note ? `\nAlasan: ${ctx.note}` : ""}${footerLink}`;
      }
    } else if (ctx.event === "CANCELLED") {
      const slotIds = [...slots.map((s) => s.role_id), "AREA_MANAGER"];
      const resolvedPhones = await collectPhonesForSlotIds(supabase, slotIds);
      for (const p of resolvedPhones) targetPhones.add(p);
      message = `🚫 *Pengajuan Dibatalkan*\n\n${headerInfo}\n\nDibatalkan oleh: ${ctx.actorName || reqRow.requester_name}${ctx.note ? `\nAlasan: ${ctx.note}` : ""}${footerLink}`;
    }

    if (targetPhones.size === 0 || !message) return;

    await Promise.allSettled(
      Array.from(targetPhones).map((phone) =>
        sendWahaTextMessage(waha, phone, message)
      )
    );
  } catch {
    // Never let notification failure break core request workflow
  }
}
