import { getServerSupabase } from "@/lib/supabaseServer";

export type ActivityCategory = "AUTH" | "REQUEST" | "SIGN" | "ADMIN";

export interface ActivityLogInput {
  userId?: string | null;
  username: string;
  userName: string;
  roleId: string;
  category: ActivityCategory;
  action: string;
  description: string;
  targetId?: string | null;
  ipAddress?: string | null;
}

export function getClientIp(req: Request): string | null {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || null;
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return null;
}

/**
 * Mencatat aktivitas user ke tabel user_activity_logs secara non-blocking.
 * Jika tabel belum dibuat di Supabase, fungsi ini tidak akan menggagalkan request utama.
 */
export async function recordUserActivity(
  input: ActivityLogInput
): Promise<void> {
  try {
    const supabase = getServerSupabase();
    await supabase.from("user_activity_logs").insert({
      user_id: input.userId ?? null,
      username: input.username,
      user_name: input.userName,
      role_id: input.roleId,
      category: input.category,
      action: input.action,
      description: input.description,
      target_id: input.targetId ?? null,
      ip_address: input.ipAddress ?? null,
    });
  } catch {
    // Abaikan error logging agar proses utama tetap berjalan lancar
  }
}
