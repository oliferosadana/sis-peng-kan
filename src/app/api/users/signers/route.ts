import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";

export async function GET(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("app_users")
    .select("id, name, role_id, division")
    .eq("active", true)
    .neq("role_id", "ADMIN")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const signers = (data ?? [])
    .filter((row) => row.id !== user.id)
    .map((row) => ({
      id: row.id as string,
      name: row.name as string,
      roleId: row.role_id as string,
      division: row.division as string,
    }));

  // Sort SPV roles first, then others alphabetically
  signers.sort((a, b) => {
    const aIsSpv = a.roleId.toUpperCase().includes("SPV") ? 0 : 1;
    const bIsSpv = b.roleId.toUpperCase().includes("SPV") ? 0 : 1;
    if (aIsSpv !== bIsSpv) return aIsSpv - bIsSpv;
    return a.name.localeCompare(b.name);
  });

  return NextResponse.json({ signers });
}
