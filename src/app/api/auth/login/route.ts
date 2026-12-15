import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabaseServer";
import {
  buildSessionCookieHeader,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      username?: string;
      password?: string;
    };
    const username = (body.username ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi." },
        { status: 400 }
      );
    }

    const supabase = getServerSupabase();
    const { data, error } = await supabase
      .from("app_users")
      .select(
        "id, name, username, password_hash, role_id, division, whatsapp_number, active, saved_signature_url, created_at"
      )
      .ilike("username", username)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: `Gagal terhubung ke database: ${error.message}` },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Username tidak ditemukan." },
        { status: 401 }
      );
    }

    if (!data.active) {
      return NextResponse.json(
        { error: "Akun ini dinonaktifkan oleh Admin." },
        { status: 403 }
      );
    }

    const check = await verifyPassword(password, data.password_hash);
    if (!check.valid) {
      return NextResponse.json({ error: "Password salah." }, { status: 401 });
    }

    // Transparently upgrade legacy plain-text password to PBKDF2-SHA256
    if (check.needsUpgrade) {
      const upgradedHash = await hashPassword(password);
      await supabase
        .from("app_users")
        .update({ password_hash: upgradedHash })
        .eq("id", data.id);
    }

    const token = await signSessionToken(data.id, data.role_id);
    const res = NextResponse.json({
      user: {
        id: data.id,
        name: data.name,
        username: data.username,
        roleId: data.role_id,
        division: data.division,
        whatsappNumber: data.whatsapp_number ?? null,
        active: data.active,
        savedSignatureUrl: data.saved_signature_url ?? null,
        createdAt: data.created_at,
      },
    });
    res.headers.set("Set-Cookie", buildSessionCookieHeader(token));
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Terjadi kesalahan saat login.",
      },
      { status: 500 }
    );
  }
}
