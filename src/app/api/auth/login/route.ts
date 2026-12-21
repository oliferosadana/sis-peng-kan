import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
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
        "id, name, username, password_hash, role_id, division, whatsapp_number, ai_enabled, active, saved_signature_url, created_at"
      )
      .ilike("username", username)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: `Gagal terhubung ke database: ${error.message}` },
        { status: 500 }
      );
    }

    const ipAddress = getClientIp(req);
    if (!data) {
      await recordUserActivity({
        username,
        userName: username,
        roleId: "UNKNOWN",
        category: "AUTH",
        action: "LOGIN_FAILED",
        description: `Percobaan login gagal: username "${username}" tidak ditemukan.`,
        ipAddress,
      });
      return NextResponse.json(
        { error: "Username tidak ditemukan." },
        { status: 401 }
      );
    }

    if (!data.active) {
      await recordUserActivity({
        userId: data.id,
        username: data.username,
        userName: data.name,
        roleId: data.role_id,
        category: "AUTH",
        action: "LOGIN_FAILED",
        description: "Percobaan login ditolak: akun dinonaktifkan Admin.",
        ipAddress,
      });
      return NextResponse.json(
        { error: "Akun ini dinonaktifkan oleh Admin." },
        { status: 403 }
      );
    }

    const check = await verifyPassword(password, data.password_hash);
    if (!check.valid) {
      await recordUserActivity({
        userId: data.id,
        username: data.username,
        userName: data.name,
        roleId: data.role_id,
        category: "AUTH",
        action: "LOGIN_FAILED",
        description: "Percobaan login gagal: password salah.",
        ipAddress,
      });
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
    await recordUserActivity({
      userId: data.id,
      username: data.username,
      userName: data.name,
      roleId: data.role_id,
      category: "AUTH",
      action: "LOGIN_SUCCESS",
      description: `Login berhasil (${data.division}).`,
      ipAddress,
    });
    const res = NextResponse.json({
      user: {
        id: data.id,
        name: data.name,
        username: data.username,
        roleId: data.role_id,
        division: data.division,
        whatsappNumber: data.whatsapp_number ?? null,
        aiEnabled: Boolean(data.ai_enabled),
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
