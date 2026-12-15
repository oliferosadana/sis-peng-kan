import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { parseSessionCookieFromRequest, verifySessionToken } from "./security";

function normalizeUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

function cleanVal(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "");
}

export function getServerSupabase(): SupabaseClient {
  const url = normalizeUrl(
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  );
  const serviceKey = cleanVal(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      ""
  );

  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  roleId: string;
  division: string;
  active: boolean;
  savedSignatureUrl: string | null;
  createdAt: string;
}

export async function requireSessionUser(
  req: Request
): Promise<AuthenticatedUser | null> {
  const token = parseSessionCookieFromRequest(req);
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("app_users")
    .select(
      "id, name, username, role_id, division, active, saved_signature_url, created_at"
    )
    .eq("id", payload.userId)
    .eq("active", true)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    name: data.name,
    username: data.username,
    roleId: data.role_id,
    division: data.division,
    active: data.active,
    savedSignatureUrl: data.saved_signature_url ?? null,
    createdAt: data.created_at,
  };
}
