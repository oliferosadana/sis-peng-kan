import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { hashPassword } from "@/lib/security";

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
    .select("id, name, username, role_id, division, active, created_at")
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
  };

  const name = (body.name ?? "").trim();
  const username = (body.username ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const roleId = body.roleId ?? "PEMOHON";
  const division = body.division ?? "Operasional";

  if (!name || !username || !password) {
    return NextResponse.json(
      { error: "Nama, username, dan password wajib diisi." },
      { status: 400 }
    );
  }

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
      active: true,
    })
    .select("id, name, username, role_id, division, active, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Gagal membuat user." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    user: {
      id: data.id,
      name: data.name,
      username: data.username,
      password: "",
      roleId: data.role_id,
      division: data.division,
      active: data.active,
      createdAt: data.created_at,
    },
  });
}
