import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";

export async function PUT(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const body = (await req.json()) as { dataUrl?: string | null };
  const supabase = getServerSupabase();
  const { error } = await supabase
    .from("app_users")
    .update({ saved_signature_url: body.dataUrl ?? null })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
