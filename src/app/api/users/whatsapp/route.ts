import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import {
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
} from "@/lib/userAccounts";

export async function PUT(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const body = (await req.json()) as { whatsappNumber?: string };
  const raw = (body.whatsappNumber ?? "").trim();

  if (!raw || !isValidWhatsappNumber(raw)) {
    return NextResponse.json(
      {
        error:
          "Nomor WhatsApp tidak valid. Gunakan format 08xxx atau 628xxx (10–15 digit).",
      },
      { status: 400 }
    );
  }

  const normalized = normalizeWhatsappNumber(raw);
  const supabase = getServerSupabase();
  const { error } = await supabase
    .from("app_users")
    .update({ whatsapp_number: normalized })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ whatsappNumber: normalized });
}
