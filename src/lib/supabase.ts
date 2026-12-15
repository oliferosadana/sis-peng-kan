import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
      },
    });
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
