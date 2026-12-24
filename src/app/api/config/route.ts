import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { getClientIp, recordUserActivity } from "@/lib/activityLogger";
import { uploadDataUrlToStorage } from "@/lib/storageServer";
import {
  AdminConfig,
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_AI_CONFIG,
  DEFAULT_WAHA_CONFIG,
} from "@/lib/adminConfig";

export async function GET(req: Request) {
  try {
    const sessionUser = await requireSessionUser(req);
    const isAdmin = sessionUser?.roleId === "ADMIN";

    const supabase = getServerSupabase();
    const { data, error } = await supabase
      .from("admin_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ config: DEFAULT_ADMIN_CONFIG });
    }

    const rawWaha = data.waha_config ?? DEFAULT_WAHA_CONFIG;
    const rawAi = data.ai_config ?? DEFAULT_AI_CONFIG;
    const config: AdminConfig = {
      defaultCity: data.default_city ?? DEFAULT_ADMIN_CONFIG.defaultCity,
      letterNumberPrefix:
        data.letter_number_prefix ?? DEFAULT_ADMIN_CONFIG.letterNumberPrefix,
      defaultRecipientName:
        data.default_recipient_name ??
        DEFAULT_ADMIN_CONFIG.defaultRecipientName,
      defaultRecipientTitle:
        data.default_recipient_title ??
        DEFAULT_ADMIN_CONFIG.defaultRecipientTitle,
      letterheadDataUrl: data.letterhead_url ?? null,
      divisions: Array.isArray(data.divisions)
        ? (data.divisions as string[])
        : DEFAULT_ADMIN_CONFIG.divisions,
      pemohonConfig: data.pemohon_config ?? DEFAULT_ADMIN_CONFIG.pemohonConfig,
      areaManagerConfig:
        data.area_manager_config ?? DEFAULT_ADMIN_CONFIG.areaManagerConfig,
      mengetahuiOptions: Array.isArray(data.mengetahui_options)
        ? data.mengetahui_options
        : DEFAULT_ADMIN_CONFIG.mengetahuiOptions,
      wahaConfig: isAdmin
        ? { ...DEFAULT_WAHA_CONFIG, ...rawWaha }
        : { ...DEFAULT_WAHA_CONFIG, enabled: Boolean(rawWaha?.enabled), apiKey: "", baseUrl: "" },
      aiConfig: isAdmin
        ? { ...DEFAULT_AI_CONFIG, ...rawAi }
        : { ...DEFAULT_AI_CONFIG, enabled: Boolean(rawAi?.enabled), apiKey: "", baseUrl: "", model: "" },
    };
    return NextResponse.json({ config });
  } catch {
    return NextResponse.json({ config: DEFAULT_ADMIN_CONFIG });
  }
}

export async function PUT(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  try {
    const config = (await req.json()) as AdminConfig;
    const supabase = getServerSupabase();
    const storedLetterhead = config.letterheadDataUrl
      ? await uploadDataUrlToStorage(
          supabase,
          config.letterheadDataUrl,
          `config/letterhead-${Date.now()}`
        )
      : null;

    const { error } = await supabase.from("admin_settings").upsert({
      id: "default",
      default_city: config.defaultCity,
      letter_number_prefix: config.letterNumberPrefix,
      default_recipient_name: config.defaultRecipientName,
      default_recipient_title: config.defaultRecipientTitle,
      letterhead_url: storedLetterhead,
      divisions: config.divisions,
      pemohon_config: config.pemohonConfig,
      area_manager_config: config.areaManagerConfig,
      mengetahui_options: config.mengetahuiOptions,
      ...(config.wahaConfig
        ? {
            waha_config: {
              ...DEFAULT_WAHA_CONFIG,
              ...config.wahaConfig,
              baseUrl: (config.wahaConfig.baseUrl ?? "").trim().replace(/\/+$/, ""),
              apiKey: (config.wahaConfig.apiKey ?? "").trim(),
              sessionName: (config.wahaConfig.sessionName ?? "default").trim() || "default",
            },
          }
        : {}),
      ...(config.aiConfig
        ? {
            ai_config: {
              ...DEFAULT_AI_CONFIG,
              ...config.aiConfig,
              baseUrl: (config.aiConfig.baseUrl ?? "").trim().replace(/\/+$/, ""),
              apiKey: (config.aiConfig.apiKey ?? "").trim(),
              model: (config.aiConfig.model ?? "").trim() || DEFAULT_AI_CONFIG.model,
            },
          }
        : {}),
      updated_at: new Date().toISOString(),
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await recordUserActivity({
      userId: user.id,
      username: user.username,
      userName: user.name,
      roleId: user.roleId,
      category: "ADMIN",
      action: "UPDATE_CONFIG",
      description: "Memperbarui pengaturan sistem / WAHA Gateway.",
      ipAddress: getClientIp(req),
    });
    return NextResponse.json({ config });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan config." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await requireSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  if (user.roleId !== "ADMIN") {
    return NextResponse.json({ error: "Khusus Admin." }, { status: 403 });
  }

  const supabase = getServerSupabase();
  await supabase.from("admin_settings").upsert({
    id: "default",
    default_city: DEFAULT_ADMIN_CONFIG.defaultCity,
    letter_number_prefix: DEFAULT_ADMIN_CONFIG.letterNumberPrefix,
    default_recipient_name: DEFAULT_ADMIN_CONFIG.defaultRecipientName,
    default_recipient_title: DEFAULT_ADMIN_CONFIG.defaultRecipientTitle,
    letterhead_url: DEFAULT_ADMIN_CONFIG.letterheadDataUrl,
    divisions: DEFAULT_ADMIN_CONFIG.divisions,
    pemohon_config: DEFAULT_ADMIN_CONFIG.pemohonConfig,
    area_manager_config: DEFAULT_ADMIN_CONFIG.areaManagerConfig,
    mengetahui_options: DEFAULT_ADMIN_CONFIG.mengetahuiOptions,
    updated_at: new Date().toISOString(),
  });
  return NextResponse.json({ config: DEFAULT_ADMIN_CONFIG });
}
