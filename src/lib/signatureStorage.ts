const SAVED_SIGNATURES_KEY = "office_procurement_saved_signatures_v1";

export interface SavedSignatureEntry {
  dataUrl: string;
  updatedAt: string;
}

export type SavedSignaturesMap = Record<string, SavedSignatureEntry>;

export function loadSavedSignatures(): SavedSignaturesMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SAVED_SIGNATURES_KEY);
    return raw ? (JSON.parse(raw) as SavedSignaturesMap) : {};
  } catch {
    return {};
  }
}

export function saveSignatureForRole(
  role: string,
  dataUrl: string | null
): SavedSignaturesMap {
  const current = loadSavedSignatures();
  const next: SavedSignaturesMap = { ...current };
  if (dataUrl) {
    next[role] = {
      dataUrl,
      updatedAt: new Date().toISOString(),
    };
  } else {
    delete next[role];
  }
  try {
    localStorage.setItem(SAVED_SIGNATURES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function processUploadedSignature(
  file: File,
  removeWhiteBg: boolean
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak valid."));
      img.onload = () => {
        const maxW = 600;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        if (removeWhiteBg) {
          const imageData = ctx.getImageData(0, 0, width, height);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r > 215 && g > 215 && b > 215) {
              data[i + 3] = 0;
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas.toDataURL("image/png"));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
