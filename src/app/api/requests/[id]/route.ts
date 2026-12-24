import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
import { notifyProcurementEvent } from "@/lib/wahaServer";
import {
  uploadAttachmentsToStorage,
  uploadSignatureToStorage,
} from "@/lib/storageServer";
import { AttachmentItem, SignatureRecord } from "@/types/procurement";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string | null): string | null {
  return value && UUID_REGEX.test(value) ? value : null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    action:
      | "SIGN"
      | "REVISION"
      | "REJECT"
      | "CANCEL"
      | "PURCHASED"
      | "ATTACHMENTS";
    signature?: SignatureRecord;
    note?: string;
    attachments?: AttachmentItem[];
  };

  const supabase = getServerSupabase();
  const { data: existing, error: fetchErr } = await supabase
    .from("procurement_requests")
    .select("id, request_number, title, requester_id, requester_name, status")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json(
      { error: "Pengajuan tidak ditemukan." },
      { status: 404 }
    );
  }
  const ipAddress = getClientIp(req);
  const reqLabel = `${existing.request_number} ("${existing.title}")`;

  if (body.action === "SIGN" && body.signature) {
    if (user.roleId === "ADMIN") {
      return NextResponse.json(
        { error: "Peran Anda tidak berhak menandatangani tahap ini." },
        { status: 403 }
      );
    }

    if (user.roleId === "AREA_MANAGER") {
      const storedSig = await uploadSignatureToStorage(
        supabase,
        body.signature,
        `requests/${id}/sig-am-${Date.now()}`
      );
      const { error } = await supabase
        .from("procurement_requests")
        .update({
          area_manager_signature: storedSig,
          status: "APPROVED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      await notifyProcurementEvent({
        requestId: id,
        event: "APPROVED",
        actorName: user.name,
      });
      await recordUserActivity({
        userId: user.id,
        username: user.username,
        userName: user.name,
        roleId: user.roleId,
        category: "SIGN",
        action: "APPROVE_REQUEST",
        description: `Menyetujui & menandatangani pengajuan ${reqLabel}.`,
        targetId: id,
        ipAddress,
      });
      return NextResponse.json({ ok: true });
    }

    // Match either USER:<id> (flexible user signer) or role_id (structural SPV)
    const userSlotId = `USER:${user.id}`;
    const { data: matchingSlot } = await supabase
      .from("procurement_mengetahui")
      .select("id, role_id")
      .eq("request_id", id)
      .in("role_id", [userSlotId, user.roleId])
      .limit(1)
      .maybeSingle();

    if (!matchingSlot) {
      return NextResponse.json(
        { error: "Anda tidak terdaftar sebagai penanda tangan pada pengajuan ini." },
        { status: 403 }
      );
    }

    const storedSig = await uploadSignatureToStorage(
      supabase,
      body.signature,
      `requests/${id}/sig-${user.id}-${Date.now()}`
    );
    const { error } = await supabase
      .from("procurement_mengetahui")
      .update({ signature: storedSig })
      .eq("id", matchingSlot.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await notifyProcurementEvent({
      requestId: id,
      event: "MENGETAHUI_SIGNED",
      actorName: user.name,
    });
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "SIGN",
      action: "SIGN_MENGETAHUI",
      description: `Menandatangani pengajuan ${reqLabel}.`,
      targetId: id,
      ipAddress,
    });
    return NextResponse.json({ ok: true });
  }

  const canReviewThisRequest = async (): Promise<boolean> => {
    if (user.roleId === "ADMIN") return false;
    if (user.roleId === "AREA_MANAGER") return true;
    const { data: slot } = await supabase
      .from("procurement_mengetahui")
      .select("id")
      .eq("request_id", id)
      .in("role_id", [`USER:${user.id}`, user.roleId])
      .limit(1)
      .maybeSingle();
    return Boolean(slot);
  };

  if (body.action === "REVISION") {
    if (!(await canReviewThisRequest())) {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    const { error } = await supabase
      .from("procurement_requests")
      .update({
        status: "REVISION",
        revision_by: user.name,
        revision_note: body.note ?? "",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await notifyProcurementEvent({
      requestId: id,
      event: "REVISION",
      actorName: user.name,
      note: body.note ?? "",
    });
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "REQUEST",
      action: "REVISION_REQUEST",
      description: `Meminta revisi pengajuan ${reqLabel}${body.note ? `: ${body.note}` : "."}`,
      targetId: id,
      ipAddress,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "REJECT") {
    if (!(await canReviewThisRequest())) {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    const { error } = await supabase
      .from("procurement_requests")
      .update({
        status: "REJECTED",
        rejected_by: user.name,
        rejection_reason: body.note ?? "",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await notifyProcurementEvent({
      requestId: id,
      event: "REJECTED",
      actorName: user.name,
      note: body.note ?? "",
    });
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "REQUEST",
      action: "REJECT_REQUEST",
      description: `Menolak pengajuan ${reqLabel}${body.note ? `: ${body.note}` : "."}`,
      targetId: id,
      ipAddress,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "CANCEL") {
    if (user.roleId !== "PEMOHON" || existing.requester_id !== user.id) {
      return NextResponse.json(
        { error: "Hanya Pemohon pemilik yang dapat membatalkan." },
        { status: 403 }
      );
    }
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("procurement_requests")
      .update({
        status: "CANCELLED",
        cancelled_by: user.name,
        cancelled_reason: body.note ?? "",
        cancelled_at: now,
        updated_at: now,
      })
      .eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await notifyProcurementEvent({
      requestId: id,
      event: "CANCELLED",
      actorName: user.name,
      note: body.note ?? "",
    });
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "REQUEST",
      action: "CANCEL_REQUEST",
      description: `Membatalkan pengajuan ${reqLabel}${body.note ? `: ${body.note}` : "."}`,
      targetId: id,
      ipAddress,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "PURCHASED") {
    if (user.roleId !== "SPV_FINANCE" && user.roleId !== "AREA_MANAGER") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    const { error } = await supabase
      .from("procurement_requests")
      .update({
        status: "PURCHASED",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await notifyProcurementEvent({
      requestId: id,
      event: "PURCHASED",
      actorName: user.name,
    });
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "REQUEST",
      action: "PURCHASED_REQUEST",
      description: `Menandai selesai/dibeli pada pengajuan ${reqLabel}.`,
      targetId: id,
      ipAddress,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "ATTACHMENTS") {
    if (user.roleId !== "PEMOHON" || existing.requester_id !== user.id) {
      return NextResponse.json(
        { error: "Hanya Pemohon pemilik yang dapat mengubah lampiran." },
        { status: 403 }
      );
    }
    const list = await uploadAttachmentsToStorage(
      supabase,
      body.attachments ?? [],
      id
    );
    await supabase
      .from("procurement_attachments")
      .delete()
      .eq("request_id", id);

    if (list.length > 0) {
      const { error } = await supabase.from("procurement_attachments").insert(
        list.map((att) => ({
          id: toUuidOrNull(att.id) ?? crypto.randomUUID(),
          request_id: id,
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
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = getServerSupabase();
  const { data: existing } = await supabase
    .from("procurement_requests")
    .select("id, request_number, title, requester_id, status")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });
  }

  const isOwnerRejected =
    user.roleId === "PEMOHON" &&
    existing.requester_id === user.id &&
    existing.status === "REJECTED";

  if (user.roleId !== "ADMIN" && !isOwnerRejected) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
  }

  const { error } = await supabase
    .from("procurement_requests")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await recordUserActivity({
    userId: user.id,
    username: user.username,
    userName: user.name,
    roleId: user.roleId,
    category: "REQUEST",
    action: "DELETE_REQUEST",
    description: `Menghapus pengajuan ${existing.request_number} ("${existing.title}").`,
    targetId: id,
    ipAddress: getClientIp(req),
  });
  return NextResponse.json({ ok: true });
}
