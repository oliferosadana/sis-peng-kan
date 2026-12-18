import { NextResponse } from "next/server";
import { buildClearSessionCookieHeader } from "@/lib/security";
import { requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (user) {
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "AUTH",
      action: "LOGOUT",
      description: "User keluar (logout) dari sistem.",
      ipAddress: getClientIp(req),
    });
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", buildClearSessionCookieHeader());
  return res;
}
