import { SupabaseClient } from "@supabase/supabase-js";
import { AttachmentItem, SignatureRecord } from "@/types/procurement";

export const STORAGE_BUCKET = "procurement-files";

let bucketEnsured = false;

async function ensureStorageBucket(supabase: SupabaseClient): Promise<void> {
  if (bucketEnsured) return;
  try {
    const { data } = await supabase.storage.getBucket(STORAGE_BUCKET);
    if (!data) {
      await supabase.storage.createBucket(STORAGE_BUCKET, {
        public: true,
      });
    }
    bucketEnsured = true;
  } catch {
    // Ignore; upload attempt will decide if bucket is usable
  }
}

function parseDataUrl(
  dataUrl: string
): { mime: string; bytes: Uint8Array; ext: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1].trim().toLowerCase();
  const base64 = match[2];

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  let ext = "bin";
  if (mime === "image/png") ext = "png";
  else if (mime === "image/jpeg" || mime === "image/jpg") ext = "jpg";
  else if (mime === "image/webp") ext = "webp";
  else if (mime === "image/gif") ext = "gif";
  else if (mime === "application/pdf") ext = "pdf";

  return { mime, bytes, ext };
}

/**
 * Mengunggah data URL Base64 ke Supabase Storage bucket `procurement-files`
 * dan mengembalikan URL publiknya. Jika sudah berupa URL HTTP atau gagal upload,
 * mengembalikan nilai asli sebagai fallback aman.
 */
export async function uploadDataUrlToStorage(
  supabase: SupabaseClient,
  dataUrl: string | null | undefined,
  pathPrefix: string
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:")) {
    return dataUrl ?? "";
  }

  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return dataUrl;

  try {
    await ensureStorageBucket(supabase);
    const objectPath = `${pathPrefix}.${parsed.ext}`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(objectPath, parsed.bytes, {
        contentType: parsed.mime,
        upsert: true,
      });

    if (error) {
      return dataUrl;
    }

    const { data: pub } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(objectPath);

    return pub?.publicUrl || dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function uploadSignatureToStorage(
  supabase: SupabaseClient,
  signature: SignatureRecord,
  pathPrefix: string
): Promise<SignatureRecord> {
  if (!signature?.dataUrl || !signature.dataUrl.startsWith("data:")) {
    return signature;
  }
  const url = await uploadDataUrlToStorage(
    supabase,
    signature.dataUrl,
    pathPrefix
  );
  return { ...signature, dataUrl: url };
}

export async function uploadAttachmentsToStorage(
  supabase: SupabaseClient,
  attachments: AttachmentItem[],
  requestId: string
): Promise<AttachmentItem[]> {
  if (!attachments || attachments.length === 0) return [];
  const stamp = Date.now();

  return Promise.all(
    attachments.map(async (att, idx) => {
      const uploadedDataUrl = await uploadDataUrlToStorage(
        supabase,
        att.dataUrl,
        `requests/${requestId}/att-${idx}-${stamp}`
      );

      let uploadedPages = att.renderedPages;
      if (Array.isArray(att.renderedPages) && att.renderedPages.length > 0) {
        uploadedPages = await Promise.all(
          att.renderedPages.map(async (page, pIdx) => ({
            ...page,
            dataUrl: await uploadDataUrlToStorage(
              supabase,
              page.dataUrl,
              `requests/${requestId}/att-${idx}-p${pIdx}-${stamp}`
            ),
          }))
        );
      }

      return {
        ...att,
        dataUrl: uploadedDataUrl,
        renderedPages: uploadedPages,
      };
    })
  );
}
