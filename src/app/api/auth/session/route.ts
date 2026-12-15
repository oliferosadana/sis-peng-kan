import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/supabaseServer";

export async function GET(req: Request) {
  try {
    const user = await requireSessionUser(req);
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ user: null });
  }
}
