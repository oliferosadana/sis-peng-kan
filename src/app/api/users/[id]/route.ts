import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";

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
    roleId: string;
    division: string;
    active: boolean;
  }>;

  const dbPatch: Record<string, unknown> = {};
  if (body.roleId !== undefined) dbPatch.role_id = body.roleId;
  if (body.division !== undefined) dbPatch.division = body.division;
  if (body.active !== undefined) dbPatch.active = body.active;

  const supabase = getServerSupabase();
  const { error } = await supabase.from("app_users").update(dbPatch).eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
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
  return NextResponse.json({ ok: true });
}
