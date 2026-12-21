import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { AiGatewayConfig, DEFAULT_AI_CONFIG } from "@/lib/adminConfig";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";

function buildChatCompletionsUrl(rawBase: string): string {
  const cleaned = rawBase.trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  if (cleaned.endsWith("/chat/completions")) return cleaned;
  if (cleaned.endsWith("/v1")) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

export interface AiChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

export interface AiAttachmentInput {
  name: string;
  type: string;
  dataUrl: string;
  renderedPages?: { dataUrl: string }[];
}

export interface AiProcurementSuggestion {
  title?: string;
  openingGreeting?: string;
  introParagraph?: string;
  closingParagraph?: string;
  items?: {
    name: string;
    quantity: number;
    unit: string;
    estimatedPrice: number;
  }[];
}

function parseAiJsonResponse(rawText: string): {
  reply: string;
  suggestion?: AiProcurementSuggestion;
} {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    candidates.unshift(fenceMatch[1].trim());
  }

  const braceStart = trimmed.indexOf("{");
  const braceEnd = trimmed.lastIndexOf("}");
  if (braceStart !== -1 && braceEnd > braceStart) {
    candidates.push(trimmed.slice(braceStart, braceEnd + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as {
        reply?: string;
        suggestion?: AiProcurementSuggestion;
      };
      if (parsed && typeof parsed === "object" && (parsed.reply || parsed.suggestion)) {
        const cleanItems = Array.isArray(parsed.suggestion?.items)
          ? parsed.suggestion.items
              .filter((it) => it && typeof it.name === "string" && it.name.trim())
              .map((it) => ({
                name: String(it.name).trim(),
                quantity: Math.max(1, Number(it.quantity) || 1),
                unit: String(it.unit || "pcs").trim() || "pcs",
                estimatedPrice: Math.max(0, Number(it.estimatedPrice) || 0),
              }))
          : undefined;

        const suggestion: AiProcurementSuggestion | undefined = parsed.suggestion
          ? {
              ...(parsed.suggestion.title
                ? { title: String(parsed.suggestion.title).trim() }
                : {}),
              ...(parsed.suggestion.openingGreeting
                ? { openingGreeting: String(parsed.suggestion.openingGreeting).trim() }
                : {}),
              ...(parsed.suggestion.introParagraph
                ? { introParagraph: String(parsed.suggestion.introParagraph).trim() }
                : {}),
              ...(parsed.suggestion.closingParagraph
                ? { closingParagraph: String(parsed.suggestion.closingParagraph).trim() }
                : {}),
              ...(cleanItems && cleanItems.length > 0 ? { items: cleanItems } : {}),
            }
          : undefined;

        return {
          reply:
            typeof parsed.reply === "string" && parsed.reply.trim()
              ? parsed.reply.trim()
              : "Berikut draf pengajuan yang sudah saya siapkan berdasarkan perintah dan lampiran Anda.",
          suggestion:
            suggestion && Object.keys(suggestion).length > 0
              ? suggestion
              : undefined,
        };
      }
    } catch {
      // try next candidate
    }
  }

  return { reply: trimmed || "Maaf, tidak ada respons dari AI." };
}

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (!user.aiEnabled && user.roleId !== "ADMIN") {
    return NextResponse.json(
      { error: "Fitur AI belum diaktifkan untuk akun Anda. Hubungi Admin." },
      { status: 403 }
    );
  }

  const supabase = getServerSupabase();
  const { data: settingsData } = await supabase
    .from("admin_settings")
    .select("ai_config")
    .eq("id", "default")
    .maybeSingle();

  const aiConfig: AiGatewayConfig = {
    ...DEFAULT_AI_CONFIG,
    ...((settingsData?.ai_config as Partial<AiGatewayConfig> | null) ?? {}),
  };

  if (!aiConfig.enabled) {
    return NextResponse.json(
      { error: "9Router AI Gateway sedang dinonaktifkan oleh Admin." },
      { status: 403 }
    );
  }

  const endpoint = buildChatCompletionsUrl(aiConfig.baseUrl || "");
  if (!endpoint) {
    return NextResponse.json(
      { error: "URL Server 9Router AI Gateway belum dikonfigurasi di Admin." },
      { status: 400 }
    );
  }

  const body = (await req.json()) as {
    messages?: AiChatMessageInput[];
    attachments?: AiAttachmentInput[];
    currentContext?: {
      title?: string;
      division?: string;
      requesterName?: string;
      recipientName?: string;
      recipientTitle?: string;
      openingGreeting?: string;
      introParagraph?: string;
      closingParagraph?: string;
      items?: {
        name: string;
        quantity: number;
        unit: string;
        estimatedPrice: number;
      }[];
    };
  };

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return NextResponse.json(
      { error: "Pesan perintah untuk AI wajib diisi." },
      { status: 400 }
    );
  }

  const imageUrls: { label: string; url: string }[] = [];
  for (const att of body.attachments ?? []) {
    if (att.type.startsWith("image/") && att.dataUrl.startsWith("data:image/")) {
      imageUrls.push({ label: att.name, url: att.dataUrl });
    } else if (Array.isArray(att.renderedPages) && att.renderedPages.length > 0) {
      att.renderedPages.slice(0, 4).forEach((page, idx) => {
        if (page.dataUrl?.startsWith("data:image/")) {
          imageUrls.push({ label: `${att.name} (Hal ${idx + 1})`, url: page.dataUrl });
        }
      });
    }
    if (imageUrls.length >= 6) break;
  }

  const systemPrompt = `Anda adalah Asisten AI resmi untuk Sistem Pengajuan & Pengadaan Kantor (SIPRIMA A6).
Tugas Anda membantu user menyusun surat pengajuan pengadaan berbahasa Indonesia yang formal, rapi, jelas, dan akurat berdasarkan perintah user serta lampiran gambar/dokumen (jika ada).

Konteks surat saat ini:
- Pemohon: ${body.currentContext?.requesterName || user.name} (${body.currentContext?.division || user.division})
- Tujuan Surat: ${body.currentContext?.recipientName || "-"} (${body.currentContext?.recipientTitle || "-"})
- Perihal saat ini: ${body.currentContext?.title || "(kosong)"}
- Item saat ini: ${JSON.stringify(body.currentContext?.items ?? [])}

Aturan output WAJIB:
Selalu balas dalam format JSON murni (tanpa teks di luar JSON) dengan struktur:
{
  "reply": "Penjelasan singkat ramah dalam Bahasa Indonesia tentang apa yang Anda baca/buat.",
  "suggestion": {
    "title": "Perihal surat yang ringkas & jelas",
    "openingGreeting": "Dengan Hormat,",
    "introParagraph": "Paragraf pengantar surat dinas yang sopan & jelas (1-2 kalimat).",
    "closingParagraph": "Paragraf penutup surat dinas yang sopan.",
    "items": [
      { "name": "Nama barang/jasa", "quantity": 1, "unit": "pcs", "estimatedPrice": 100000 }
    ]
  }
}

Catatan penting:
- Jika user hanya bertanya atau meminta diskusi tanpa perlu mengubah isi surat, boleh hilangkan field "suggestion".
- Pada "items", "estimatedPrice" adalah harga SATUAN (dalam angka Rupiah bulat tanpa titik/Rp). Jika di lampiran tertera total harga untuk beberapa qty, hitung harga satuannya atau sesuaikan dengan tepat.
- Jika ada lampiran gambar/penawaran harga, baca semua item, jumlah, satuan, dan harganya dengan teliti.`;

  const openAiMessages: Record<string, unknown>[] = [
    { role: "system", content: systemPrompt },
  ];

  messages.forEach((msg, idx) => {
    const isLastUser = idx === messages.length - 1 && msg.role === "user";
    if (isLastUser && imageUrls.length > 0) {
      const contentParts: Record<string, unknown>[] = [
        {
          type: "text",
          text: `${msg.content}\n\n[Lampiran terlampir: ${imageUrls.map((i) => i.label).join(", ")}]`,
        },
        ...imageUrls.map((img) => ({
          type: "image_url",
          image_url: { url: img.url },
        })),
      ];
      openAiMessages.push({ role: "user", content: contentParts });
    } else {
      openAiMessages.push({ role: msg.role, content: msg.content });
    }
  });

  const model = (aiConfig.model || "").trim() || DEFAULT_AI_CONFIG.model;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (aiConfig.apiKey?.trim()) {
    headers["Authorization"] = `Bearer ${aiConfig.apiKey.trim()}`;
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        stream: false,
        messages: openAiMessages,
        temperature: 0.3,
        max_tokens: 1800,
      }),
    });

    const rawText = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        { error: `9Router (${res.status}): ${rawText.slice(0, 300)}` },
        { status: 502 }
      );
    }

    let aiContent = "";
    if (rawText.trimStart().startsWith("data:")) {
      for (const line of rawText.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const chunk = JSON.parse(payload) as {
            choices?: {
              delta?: { content?: string };
              message?: { content?: string };
            }[];
          };
          aiContent +=
            chunk.choices?.[0]?.delta?.content ??
            chunk.choices?.[0]?.message?.content ??
            "";
        } catch {
          // ignore partial/malformed SSE chunk
        }
      }
    } else {
      const json = JSON.parse(rawText) as {
        choices?: { message?: { content?: string } }[];
      };
      aiContent = json.choices?.[0]?.message?.content ?? "";
    }
    const parsed = parseAiJsonResponse(aiContent);

    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "REQUEST",
      action: "AI_ASSIST",
      description: `Menggunakan Asisten AI (${model}) dengan ${imageUrls.length} gambar lampiran.`,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json(parsed);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal memproses AI: ${err.message}`
            : "Gagal memproses AI.",
      },
      { status: 502 }
    );
  }
}
