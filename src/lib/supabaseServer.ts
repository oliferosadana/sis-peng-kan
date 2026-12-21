import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { parseSessionCookieFromRequest, verifySessionToken } from "./security";

function getRuntimeEnv(key: string): string {
  const fromProcess = process.env[key];
  if (fromProcess) return fromProcess;
  try {
    const ctx = getCloudflareContext();
    const envRecord = ctx?.env as unknown as Record<string, unknown> | undefined;
    const val = envRecord?.[key];
    return typeof val === "string" ? val : "";
  } catch {
    return "";
  }
}

function normalizeUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

function cleanVal(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "");
}

function readJwtRole(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { role?: string };
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export function getServerSupabase(): SupabaseClient {
  const url = normalizeUrl(
    getRuntimeEnv("SUPABASE_URL") || getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL")
  );
  const rawServiceKey = cleanVal(getRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY"));

  if (!url) {
    throw new Error(
      "SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL belum dikonfigurasi di server."
    );
  }

  if (!rawServiceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY tidak terbaca di runtime server. Pastikan sudah ditambahkan di Settings -> Variables and secrets lalu Deploy ulang."
    );
  }

  const jwtRole = readJwtRole(rawServiceKey);
  if (jwtRole && jwtRole !== "service_role") {
    throw new Error(
      `SUPABASE_SERVICE_ROLE_KEY yang terpasang ber-role "${jwtRole}", bukan "service_role". Salin SERVICE_ROLE_KEY dari Supabase, bukan ANON_KEY.`
    );
  }

  return createClient(url, rawServiceKey, {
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
  whatsappNumber: string | null;
  aiEnabled: boolean;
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
      "id, name, username, role_id, division, whatsapp_number, ai_enabled, active, saved_signature_url, created_at"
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
    whatsappNumber: data.whatsapp_number ?? null,
    aiEnabled: Boolean(data.ai_enabled),
    active: data.active,
    savedSignatureUrl: data.saved_signature_url ?? null,
    createdAt: data.created_at,
  };
}
