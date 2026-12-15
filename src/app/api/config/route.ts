import { NextResponse } from "next/server";
import { getServerSupabase, requireSessionUser } from "@/lib/supabaseServer";
import { AdminConfig, DEFAULT_ADMIN_CONFIG } from "@/lib/adminConfig";

export async function GET() {
  try {
    const supabase = getServerSupabase();
    const { data, error } = await supabase
      .from("admin_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ config: DEFAULT_ADMIN_CONFIG });
    }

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
    const { error } = await supabase.from("admin_settings").upsert({
      id: "default",
      default_city: config.defaultCity,
      letter_number_prefix: config.letterNumberPrefix,
      default_recipient_name: config.defaultRecipientName,
      default_recipient_title: config.defaultRecipientTitle,
      letterhead_url: config.letterheadDataUrl,
      divisions: config.divisions,
      pemohon_config: config.pemohonConfig,
      area_manager_config: config.areaManagerConfig,
      mengetahui_options: config.mengetahuiOptions,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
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
