const ADMIN_CONFIG_KEY = "office_procurement_admin_config_v2";

export const PEMOHON_ROLE_ID = "PEMOHON";
export const AREA_MANAGER_ROLE_ID = "AREA_MANAGER";

export interface MengetahuiOption {
  id: string;
  label: string;
  defaultName: string;
  letterSubtitle: string;
  signatureHeading: string;
}

export interface WahaConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  sessionName: string;
  notifyOnCreated: boolean;
  notifyOnMengetahuiSigned: boolean;
  notifyOnApproved: boolean;
  notifyOnRevision: boolean;
  notifyOnRejected: boolean;
  notifyOnCancelled: boolean;
}

export const DEFAULT_WAHA_CONFIG: WahaConfig = {
  enabled: false,
  baseUrl: "",
  apiKey: "",
  sessionName: "default",
  notifyOnCreated: true,
  notifyOnMengetahuiSigned: true,
  notifyOnApproved: true,
  notifyOnRevision: true,
  notifyOnRejected: true,
  notifyOnCancelled: true,
};

export interface AiGatewayConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const DEFAULT_AI_CONFIG: AiGatewayConfig = {
  enabled: false,
  baseUrl: "",
  apiKey: "",
  model: "gemini-2.5-flash",
};

export interface AdminConfig {
  defaultCity: string;
  letterNumberPrefix: string;
  defaultRecipientName: string;
  defaultRecipientTitle: string;
  letterheadDataUrl: string | null;
  divisions: string[];
  pemohonConfig: {
    label: string;
    defaultName: string;
    signatureHeading: string;
  };
  areaManagerConfig: {
    label: string;
    defaultName: string;
    letterSubtitle: string;
    signatureHeading: string;
  };
  mengetahuiOptions: MengetahuiOption[];
  wahaConfig?: WahaConfig;
  aiConfig?: AiGatewayConfig;
}

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  defaultCity: "Balikpapan",
  letterNumberPrefix: "REQ",
  defaultRecipientName: "Bapak Eko Agung Suprobo",
  defaultRecipientTitle: "Area Manager Kalimantan (A6)",
  letterheadDataUrl: null,
  divisions: [
    "Marketing & Promotion (A6)",
    "Operasional",
    "Finance",
    "HR & GA",
    "IT & Sistem",
  ],
  pemohonConfig: {
    label: "Pemohon",
    defaultName: "Lutfi Nur Abdurahman",
    signatureHeading: "Diajukan Oleh,",
  },
  areaManagerConfig: {
    label: "Area Manager",
    defaultName: "Eko Agung Suprobo",
    letterSubtitle: "Area Manager (A6)",
    signatureHeading: "Menyetujui,",
  },
  mengetahuiOptions: [
    {
      id: "SPV_MARKETING",
      label: "SPV Marketing",
      defaultName: "M. Aulia Rahman",
      letterSubtitle: "Area SPV Marketing (A6)",
      signatureHeading: "Mengetahui,",
    },
    {
      id: "SPV_FINANCE",
      label: "SPV Finance",
      defaultName: "Fahreza Ramadanu",
      letterSubtitle: "Area SPV FA (A6)",
      signatureHeading: "Mengetahui,",
    },
    {
      id: "SPV_OPERASIONAL",
      label: "SPV Operasional",
      defaultName: "Hendrik Saputra",
      letterSubtitle: "Area SPV Operasional (A6)",
      signatureHeading: "Mengetahui,",
    },
    {
      id: "SPV_HRGA",
      label: "SPV HR & GA",
      defaultName: "Dewi Anggraini",
      letterSubtitle: "Area SPV HR & GA (A6)",
      signatureHeading: "Mengetahui,",
    },
  ],
  wahaConfig: DEFAULT_WAHA_CONFIG,
};

export function loadAdminConfig(): AdminConfig {
  if (typeof window === "undefined") return DEFAULT_ADMIN_CONFIG;
  try {
    const raw = localStorage.getItem(ADMIN_CONFIG_KEY);
    if (!raw) return DEFAULT_ADMIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdminConfig>;
    return {
      ...DEFAULT_ADMIN_CONFIG,
      ...parsed,
      divisions:
        parsed.divisions && parsed.divisions.length > 0
          ? parsed.divisions
          : DEFAULT_ADMIN_CONFIG.divisions,
      pemohonConfig: {
        ...DEFAULT_ADMIN_CONFIG.pemohonConfig,
        ...(parsed.pemohonConfig ?? {}),
      },
      areaManagerConfig: {
        ...DEFAULT_ADMIN_CONFIG.areaManagerConfig,
        ...(parsed.areaManagerConfig ?? {}),
      },
      mengetahuiOptions:
        parsed.mengetahuiOptions && parsed.mengetahuiOptions.length > 0
          ? parsed.mengetahuiOptions
          : DEFAULT_ADMIN_CONFIG.mengetahuiOptions,
    };
  } catch {
    return DEFAULT_ADMIN_CONFIG;
  }
}

export function saveAdminConfig(config: AdminConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function resetAdminConfig(): AdminConfig {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(ADMIN_CONFIG_KEY);
    } catch {
      // ignore
    }
  }
  return DEFAULT_ADMIN_CONFIG;
}

export function getRoleLabel(roleId: string, config: AdminConfig): string {
  if (roleId === "ADMIN") return "Admin";
  if (roleId === PEMOHON_ROLE_ID) return config.pemohonConfig.label;
  if (roleId === AREA_MANAGER_ROLE_ID) return config.areaManagerConfig.label;
  return (
    config.mengetahuiOptions.find((o) => o.id === roleId)?.label ?? roleId
  );
}

export function getRoleDefaultName(roleId: string, config: AdminConfig): string {
  if (roleId === PEMOHON_ROLE_ID) return config.pemohonConfig.defaultName;
  if (roleId === AREA_MANAGER_ROLE_ID)
    return config.areaManagerConfig.defaultName;
  return (
    config.mengetahuiOptions.find((o) => o.id === roleId)?.defaultName ?? ""
  );
}

export function generateDynamicRequestNumber(prefix: string): string {
  const now = new Date();
  const year = now.getFullYear();
  const romanMonths = [
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
    "XI",
    "XII",
  ];
  const monthRoman = romanMonths[now.getMonth()];
  const seq = crypto.randomUUID().slice(0, 3).toUpperCase();
  const cleanPrefix = prefix.trim() || "REQ";
  return `${seq}/${cleanPrefix}/${monthRoman}/${year}`;
}
