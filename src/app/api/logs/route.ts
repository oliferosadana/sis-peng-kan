import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";

export interface UserActivityLogItem {
  id: string;
  userId: string | null;
  username: string;
  userName: string;
  roleId: string;
  category: string;
  action: string;
  description: string;
  targetId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export async function GET(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const category = (searchParams.get("category") ?? "").trim().toUpperCase();
  const search = (searchParams.get("search") ?? "").trim().toLowerCase();
  const rawLimit = Number(searchParams.get("limit") ?? 150);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(10, rawLimit), 500)
    : 150;

  try {
    const supabase = getServerSupabase();
    let query = supabase
      .from("user_activity_logs")
      .select(
        "id, user_id, username, user_name, role_id, category, action, description, target_id, ip_address, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (category && category !== "ALL") {
      query = query.eq("category", category);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        { error: error.message, logs: [] },
        { status: 500 }
      );
    }

    let logs: UserActivityLogItem[] = (data ?? []).map((row) => ({
      id: row.id as string,
      userId: (row.user_id as string | null) ?? null,
      username: (row.username as string) ?? "-",
      userName: (row.user_name as string) ?? "-",
      roleId: (row.role_id as string) ?? "-",
      category: (row.category as string) ?? "AUTH",
      action: (row.action as string) ?? "-",
      description: (row.description as string) ?? "-",
      targetId: (row.target_id as string | null) ?? null,
      ipAddress: (row.ip_address as string | null) ?? null,
      createdAt: (row.created_at as string) ?? new Date().toISOString(),
    }));

    if (search) {
      logs = logs.filter(
        (l) =>
          l.username.toLowerCase().includes(search) ||
          l.userName.toLowerCase().includes(search) ||
          l.action.toLowerCase().includes(search) ||
          l.description.toLowerCase().includes(search) ||
          (l.ipAddress ?? "").toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal memuat log user.",
        logs: [],
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") ?? "old";
  const supabase = getServerSupabase();

  if (mode === "all") {
    const { error } = await supabase
      .from("user_activity_logs")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from("user_activity_logs")
    .delete()
    .lt("created_at", cutoff);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
