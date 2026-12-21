import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
import { hashPassword } from "@/lib/security";
import {
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
} from "@/lib/userAccounts";

export async function GET(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("app_users")
    .select(
      "id, name, username, role_id, division, whatsapp_number, ai_enabled, active, created_at"
    )
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const users = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    username: row.username,
    password: "",
    roleId: row.role_id,
    division: row.division,
    whatsappNumber: row.whatsapp_number ?? null,
    aiEnabled: Boolean(row.ai_enabled),
    active: row.active,
    createdAt: row.created_at,
  }));

  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    username?: string;
    password?: string;
    roleId?: string;
    division?: string;
    whatsappNumber?: string | null;
    aiEnabled?: boolean;
  };

  const name = (body.name ?? "").trim();
  const username = (body.username ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const roleId = body.roleId ?? "PEMOHON";
  const division = body.division ?? "Operasional";
  const rawWa = (body.whatsappNumber ?? "").trim();

  if (!name || !username || !password) {
    return NextResponse.json(
      { error: "Nama, username, dan password wajib diisi." },
      { status: 400 }
    );
  }

  if (rawWa && !isValidWhatsappNumber(rawWa)) {
    return NextResponse.json(
      { error: "Format nomor WhatsApp tidak valid (contoh: 081234567890)." },
      { status: 400 }
    );
  }

  const normalizedWa = rawWa ? normalizeWhatsappNumber(rawWa) : null;
  const passwordHash = await hashPassword(password);
  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("app_users")
    .insert({
      name,
      username,
      password_hash: passwordHash,
      role_id: roleId,
      division,
      whatsapp_number: normalizedWa,
      ai_enabled: Boolean(body.aiEnabled),
      active: true,
    })
    .select(
      "id, name, username, role_id, division, whatsapp_number, ai_enabled, active, created_at"
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Gagal membuat user." },
      { status: 400 }
    );
  }

  await recordUserActivity({
    userId: user.id,
    username: user.username,
    userName: user.name,
    roleId: user.roleId,
    category: "ADMIN",
    action: "CREATE_USER",
    description: `Menambahkan akun user "${data.name}" (@${data.username}, role: ${data.role_id}).`,
    targetId: data.id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    user: {
      id: data.id,
      name: data.name,
      username: data.username,
      password: "",
      roleId: data.role_id,
      division: data.division,
      whatsappNumber: data.whatsapp_number ?? null,
      aiEnabled: Boolean(data.ai_enabled),
      active: data.active,
      createdAt: data.created_at,
    },
  });
}
