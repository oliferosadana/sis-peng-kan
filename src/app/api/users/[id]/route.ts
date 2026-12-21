import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
import { hashPassword } from "@/lib/security";
import {
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
} from "@/lib/userAccounts";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as Partial<{
    name: string;
    username: string;
    password: string;
    roleId: string;
    division: string;
    whatsappNumber: string | null;
    aiEnabled: boolean;
    active: boolean;
  }>;

  const dbPatch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const trimmedName = body.name.trim();
    if (!trimmedName) {
      return NextResponse.json(
        { error: "Nama lengkap tidak boleh kosong." },
        { status: 400 }
      );
    }
    dbPatch.name = trimmedName;
  }
  if (body.username !== undefined) {
    const trimmedUsername = body.username.trim().toLowerCase();
    if (!trimmedUsername) {
      return NextResponse.json(
        { error: "Username tidak boleh kosong." },
        { status: 400 }
      );
    }
    dbPatch.username = trimmedUsername;
  }
  if (body.password !== undefined && body.password.trim() !== "") {
    dbPatch.password_hash = await hashPassword(body.password.trim());
  }
  if (body.roleId !== undefined) dbPatch.role_id = body.roleId;
  if (body.division !== undefined) dbPatch.division = body.division;
  if (body.whatsappNumber !== undefined) {
    const rawWa = (body.whatsappNumber ?? "").trim();
    if (rawWa && !isValidWhatsappNumber(rawWa)) {
      return NextResponse.json(
        { error: "Format nomor WhatsApp tidak valid (contoh: 081234567890)." },
        { status: 400 }
      );
    }
    dbPatch.whatsapp_number = rawWa ? normalizeWhatsappNumber(rawWa) : null;
  }
  if (body.aiEnabled !== undefined) dbPatch.ai_enabled = Boolean(body.aiEnabled);
  if (body.active !== undefined) dbPatch.active = body.active;

  if (Object.keys(dbPatch).length === 0) {
    return NextResponse.json({ ok: true });
  }

  const supabase = getServerSupabase();
  const { error } = await supabase.from("app_users").update(dbPatch).eq("id", id);

  if (error) {
    const msg = error.message.toLowerCase().includes("unique")
      ? "Username sudah digunakan oleh user lain."
      : error.message;
    return NextResponse.json({ error: msg }, { status: 500 });
  }
  await recordUserActivity({
    userId: user.id,
    username: user.username,
    userName: user.name,
    roleId: user.roleId,
    category: "ADMIN",
    action: "UPDATE_USER",
    description: `Memperbarui data user ID ${id}.`,
    targetId: id,
    ipAddress: getClientIp(req),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const { id } = await context.params;
  if (user.id === id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun Anda sendiri." },
      { status: 400 }
    );
  }

  const supabase = getServerSupabase();
  const { error } = await supabase.from("app_users").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await recordUserActivity({
    userId: user.id,
    username: user.username,
    userName: user.name,
    roleId: user.roleId,
    category: "ADMIN",
    action: "DELETE_USER",
    description: `Menghapus akun user ID ${id}.`,
    targetId: id,
    ipAddress: getClientIp(req),
  });
  return NextResponse.json({ ok: true });
}
