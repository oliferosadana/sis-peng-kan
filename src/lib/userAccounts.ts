import { AREA_MANAGER_ROLE_ID, PEMOHON_ROLE_ID } from "./adminConfig";

export const ADMIN_ROLE_ID = "ADMIN";

const USERS_STORAGE_KEY = "office_procurement_users_v1";
const SESSION_STORAGE_KEY = "office_procurement_session_user_id_v1";

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  password: string;
  roleId: string; // PEMOHON | AREA_MANAGER | ADMIN | mengetahuiOption.id
  division: string;
  whatsappNumber?: string | null;
  aiEnabled?: boolean;
  active: boolean;
  createdAt: string;
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

export function isValidWhatsappNumber(raw: string): boolean {
  const normalized = normalizeWhatsappNumber(raw);
  return /^62\d{8,13}$/.test(normalized) || /^\d{10,15}$/.test(normalized);
}

export const DEFAULT_USERS: UserAccount[] = [
  {
    id: "u-admin",
    name: "Administrator",
    username: "admin",
    password: "123",
    roleId: ADMIN_ROLE_ID,
    division: "IT & Sistem",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-lutfi",
    name: "Lutfi Nur Abdurahman",
    username: "lutfi",
    password: "123",
    roleId: PEMOHON_ROLE_ID,
    division: "Marketing & Promotion (A6)",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-rizky",
    name: "Rizky Maulana",
    username: "rizky",
    password: "123",
    roleId: PEMOHON_ROLE_ID,
    division: "Operasional",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-aulia",
    name: "M. Aulia Rahman",
    username: "aulia",
    password: "123",
    roleId: "SPV_MARKETING",
    division: "Marketing & Promotion (A6)",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-fahreza",
    name: "Fahreza Ramadanu",
    username: "fahreza",
    password: "123",
    roleId: "SPV_FINANCE",
    division: "Finance",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-hendrik",
    name: "Hendrik Saputra",
    username: "hendrik",
    password: "123",
    roleId: "SPV_OPERASIONAL",
    division: "Operasional",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u-eko",
    name: "Eko Agung Suprobo",
    username: "eko",
    password: "123",
    roleId: AREA_MANAGER_ROLE_ID,
    division: "Manajemen Area (A6)",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export function loadUsers(): UserAccount[] {
  if (typeof window === "undefined") return DEFAULT_USERS;
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }
    const parsed = JSON.parse(raw) as UserAccount[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_USERS;
  } catch {
    return DEFAULT_USERS;
  }
}

export function saveUsers(users: UserAccount[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore
  }
}

export function authenticateUser(
  username: string,
  password: string
): { user?: UserAccount; error?: string } {
  const users = loadUsers();
  const cleanUser = username.trim().toLowerCase();
  const found = users.find((u) => u.username.toLowerCase() === cleanUser);
  if (!found) {
    return { error: "Username tidak ditemukan." };
  }
  if (!found.active) {
    return { error: "Akun ini dinonaktifkan oleh Admin." };
  }
  if (found.password !== password) {
    return { error: "Password salah." };
  }
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, found.id);
  } catch {
    // ignore
  }
  return { user: found };
}

export function loadSessionUser(): UserAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const id = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!id) return null;
    const users = loadUsers();
    const found = users.find((u) => u.id === id && u.active);
    return found ?? null;
  } catch {
    return null;
  }
}

export function logoutSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}
