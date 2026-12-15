import { createClient, SupabaseClient } from "@supabase/supabase-js";

function normalizeSupabaseUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

function cleanEnvValue(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "");
}

const supabaseUrl = normalizeSupabaseUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
);
const supabaseAnonKey = cleanEnvValue(
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
);

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  if (!supabaseUrl || !supabaseAnonKey) return false;
  try {
    const parsed = new URL(supabaseUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
        },
      });
    } catch {
      return null;
    }
  }
  return cachedClient;
}

export async function uploadProcurementFile(
  path: string,
  file: Blob | File,
  contentType?: string
): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { error } = await client.storage
    .from("procurement-files")
    .upload(path, file, {
      upsert: true,
      contentType: contentType || file.type || "application/octet-stream",
    });

  if (error) {
    throw new Error(`Gagal mengunggah file ke Supabase: ${error.message}`);
  }

  const { data } = client.storage.from("procurement-files").getPublicUrl(path);
  return data.publicUrl;
}
