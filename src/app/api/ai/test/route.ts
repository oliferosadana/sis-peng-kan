import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { AiGatewayConfig, DEFAULT_AI_CONFIG } from "@/lib/adminConfig";

function buildChatCompletionsUrl(rawBase: string): string {
  const cleaned = rawBase.trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  if (cleaned.endsWith("/chat/completions")) return cleaned;
  if (cleaned.endsWith("/v1")) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

export async function POST(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  let body: Partial<AiGatewayConfig> = {};
  try {
    body = (await req.json()) as Partial<AiGatewayConfig>;
  } catch {
    body = {};
  }

  let aiConfig: AiGatewayConfig = { ...DEFAULT_AI_CONFIG };
  if (body.baseUrl !== undefined) {
    aiConfig = {
      ...DEFAULT_AI_CONFIG,
      ...body,
    };
  } else {
    const supabase = getServerSupabase();
    const { data } = await supabase
      .from("admin_settings")
      .select("ai_config")
      .eq("id", "default")
      .maybeSingle();
    if (data?.ai_config) {
      aiConfig = { ...DEFAULT_AI_CONFIG, ...(data.ai_config as AiGatewayConfig) };
    }
  }

  const endpoint = buildChatCompletionsUrl(aiConfig.baseUrl || "");
  if (!endpoint) {
    return NextResponse.json(
      { error: "URL Server 9Router AI Gateway belum diisi." },
      { status: 400 }
    );
  }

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
        messages: [
          {
            role: "user",
            content: "Balas singkat: Koneksi 9Router AI Gateway berhasil.",
          },
        ],
        max_tokens: 60,
        temperature: 0.2,
      }),
    });

    const text = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        { error: `9Router (${res.status}): ${text.slice(0, 300)}` },
        { status: 502 }
      );
    }

    let reply = "Koneksi berhasil.";
    if (text.trimStart().startsWith("data:")) {
      let combined = "";
      for (const line of text.split(/\r?\n/)) {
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
          const delta =
            chunk.choices?.[0]?.delta?.content ??
            chunk.choices?.[0]?.message?.content ??
            "";
          combined += delta;
        } catch {
          // ignore malformed SSE chunk
        }
      }
      if (combined.trim()) reply = combined.trim();
    } else {
      try {
        const json = JSON.parse(text) as {
          choices?: { message?: { content?: string } }[];
        };
        reply = json.choices?.[0]?.message?.content?.trim() || reply;
      } catch {
        // ignore non-json
      }
    }

    return NextResponse.json({
      ok: true,
      message: `Terhubung ke model "${model}": ${reply}`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal menghubungi 9Router: ${err.message}`
            : "Gagal menghubungi 9Router.",
      },
      { status: 502 }
    );
  }
}
