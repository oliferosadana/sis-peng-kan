import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/supabaseServer";
import {
  checkWahaSessionStatus,
  sendWahaTextMessage,
} from "@/lib/wahaServer";
import { isValidWhatsappNumber } from "@/lib/userAccounts";

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const body = (await req.json()) as {
    action: "STATUS" | "SEND_TEST";
    baseUrl: string;
    apiKey?: string;
    sessionName?: string;
    phoneNumber?: string;
    message?: string;
  };

  if (body.action === "STATUS") {
    const result = await checkWahaSessionStatus({
      baseUrl: body.baseUrl ?? "",
      apiKey: body.apiKey ?? "",
      sessionName: body.sessionName ?? "default",
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  }

  if (body.action === "SEND_TEST") {
    const phone = (body.phoneNumber ?? "").trim();
    if (!phone || !isValidWhatsappNumber(phone)) {
      return NextResponse.json(
        { error: "Nomor WhatsApp tujuan tidak valid." },
        { status: 400 }
      );
    }
    const text =
      (body.message ?? "").trim() ||
      "✅ Tes koneksi WAHA Gateway dari Sistem Pengadaan Kantor berhasil.";

    const result = await sendWahaTextMessage(
      {
        baseUrl: body.baseUrl ?? "",
        apiKey: body.apiKey ?? "",
        sessionName: body.sessionName ?? "default",
      },
      phone,
      text
    );
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
}
