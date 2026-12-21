"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  Users,
  FileText,
  Building2,
  Database,
  UserPlus,
  ShieldAlert,
  Pencil,
  Search,
  Check,
  X,
  MessageCircle,
  Send,
  Wifi,
  Activity,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  AdminConfig,
  AiGatewayConfig,
  AREA_MANAGER_ROLE_ID,
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_AI_CONFIG,
  DEFAULT_WAHA_CONFIG,
  getRoleLabel,
  MengetahuiOption,
  PEMOHON_ROLE_ID,
  WahaConfig,
} from "@/lib/adminConfig";
import { ADMIN_ROLE_ID, normalizeWhatsappNumber, UserAccount } from "@/lib/userAccounts";
import {
  createUserRemote,
  deleteRequestRemote,
  deleteUserRemote,
  fetchAdminConfigRemote,
  fetchRequestsRemote,
  fetchSessionUserRemote,
  fetchUsersRemote,
  resetAdminConfigRemote,
  saveAdminConfigRemote,
  updateUserRemote,
} from "@/lib/dataService";
import { ProcurementRequest } from "@/types/procurement";
import { formatDateTime, formatRupiah } from "@/lib/format";

export default function AdminPage() {
  const [hydrated, setHydrated] = useState(false);
  const [sessionUser, setSessionUser] = useState<UserAccount | null>(null);
  const [config, setConfig] = useState<AdminConfig>(DEFAULT_ADMIN_CONFIG);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [requests, setRequests] = useState<ProcurementRequest[]>([]);

  // New user form
  const [newUserName, setNewUserName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("123");
  const [newUserRole, setNewUserRole] = useState(PEMOHON_ROLE_ID);
  const [newUserDivision, setNewUserDivision] = useState(
    DEFAULT_ADMIN_CONFIG.divisions[0]
  );
  const [newWhatsapp, setNewWhatsapp] = useState("");

  // Edit & search user
  const [userSearch, setUserSearch] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");

  // Other inputs
  const [newDivision, setNewDivision] = useState("");
  const [newMengetahuiLabel, setNewMengetahuiLabel] = useState("");
  const [newMengetahuiName, setNewMengetahuiName] = useState("");
  const [newMengetahuiSubtitle, setNewMengetahuiSubtitle] = useState("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const letterheadInputRef = useRef<HTMLInputElement | null>(null);

  // WAHA Gateway state
  const [wahaTestPhone, setWahaTestPhone] = useState("");
  const [wahaTestMessage, setWahaTestMessage] = useState(
    "✅ Tes koneksi WAHA Gateway dari Sistem Pengadaan Kantor berhasil."
  );
  const [wahaStatusText, setWahaStatusText] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [wahaBusy, setWahaBusy] = useState(false);

  // 9Router AI Gateway & Per-User AI state
  const [newUserAiEnabled, setNewUserAiEnabled] = useState(false);
  const [aiStatusText, setAiStatusText] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  // User Activity Logs state
  interface AdminActivityLog {
    id: string;
    userId: string | null;
    username: string;
    userName: string;
    roleId: string;
    category: string;
    action: string;
    description: string;
    targetId: string | null;
    ipAddress: string | null;
    createdAt: string;
  }
  const [activityLogs, setActivityLogs] = useState<AdminActivityLog[]>([]);
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>("ALL");
  const [logSearch, setLogSearch] = useState("");
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const loadActivityLogs = async (categoryOverride?: string) => {
    const cat = categoryOverride ?? logCategoryFilter;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await fetch(
        `/api/logs?category=${encodeURIComponent(cat)}&limit=150`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        logs?: AdminActivityLog[];
        error?: string;
      };
      if (!res.ok) {
        setLogsError(data.error || "Gagal memuat log aktivitas user.");
        return;
      }
      setActivityLogs(data.logs ?? []);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : "Gagal memuat log aktivitas."
      );
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [sessionRes, loadedConfig, loadedUsers, loadedRequests] =
          await Promise.all([
            fetchSessionUserRemote().catch(() => ({
              user: null,
              savedSignatureUrl: null,
            })),
            fetchAdminConfigRemote().catch(() => DEFAULT_ADMIN_CONFIG),
            fetchUsersRemote().catch(() => []),
            fetchRequestsRemote([]).catch(() => []),
          ]);
        if (!active) return;
        setSessionUser(sessionRes.user);
        setConfig(loadedConfig);
        setNewUserDivision(loadedConfig.divisions[0] ?? "Operasional");
        setUsers(loadedUsers);
        setRequests(loadedRequests);
        if (sessionRes.user?.roleId === ADMIN_ROLE_ID) {
          void loadActivityLogs("ALL");
        }
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  if (hydrated && (!sessionUser || sessionUser.roleId !== ADMIN_ROLE_ID)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#faf8f5] px-4">
        <div className="w-full max-w-md rounded-2xl border border-[#ebe3d9] bg-white p-6 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-base font-bold text-stone-800">
              Akses Khusus Admin
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              Silakan masuk menggunakan akun <strong>Admin</strong> (contoh:
              username <code>admin</code>, password <code>123</code>) untuk
              mengelola user dan pengaturan sistem.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7c5843] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#694836]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Halaman Utama
          </Link>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveAdminConfigRemote(config);
      showToast("Pengaturan admin berhasil disimpan ke database.");
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan."
      );
    }
  };

  const handleReset = async () => {
    const fresh = await resetAdminConfigRemote();
    setConfig(fresh);
    showToast("Pengaturan dikembalikan ke standar awal.");
  };

  const handleAddUser = async () => {
    setUserError(null);
    const name = newUserName.trim();
    const username = newUsername.trim().toLowerCase();
    const password = newPassword.trim();

    if (!name || !username || !password) {
      setUserError("Nama, username, dan password wajib diisi.");
      return;
    }

    if (users.some((u) => u.username.toLowerCase() === username)) {
      setUserError(`Username "${username}" sudah digunakan.`);
      return;
    }

    try {
      const created = await createUserRemote({
        name,
        username,
        password,
        roleId: newUserRole,
        division: newUserDivision,
        whatsappNumber: newWhatsapp.trim() || null,
        aiEnabled: newUserAiEnabled,
      });
      setUsers((prev) => [...prev, created]);
      setNewUserName("");
      setNewUsername("");
      setNewPassword("123");
      setNewWhatsapp("");
      setNewUserAiEnabled(false);
      showToast(`Akun "${name}" (@${username}) berhasil disimpan ke database.`);
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : "Gagal membuat akun pengguna."
      );
    }
  };

  const handleToggleUserActive = async (id: string) => {
    if (sessionUser?.id === id) return;
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const nextActive = !target.active;
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, active: nextActive } : u))
    );
    await updateUserRemote(id, { active: nextActive });
  };

  const handleToggleUserAi = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const nextAi = !Boolean(target.aiEnabled);
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, aiEnabled: nextAi } : u))
    );
    await updateUserRemote(id, { aiEnabled: nextAi });
    showToast(
      `Fitur AI untuk ${target.name} ${nextAi ? "diaktifkan" : "dinonaktifkan"}.`
    );
  };

  const handleUpdateUserRole = async (id: string, roleId: string) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, roleId } : u)));
    await updateUserRemote(id, { roleId });
  };

  const handleUpdateUserDivision = async (id: string, division: string) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, division } : u)));
    await updateUserRemote(id, { division });
  };

  const handleDeleteUser = async (id: string) => {
    if (sessionUser?.id === id) return;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    await deleteUserRemote(id);
    showToast("Akun pengguna dihapus.");
  };

  const handleStartEditUser = (u: UserAccount) => {
    setUserError(null);
    setEditingUserId(u.id);
    setEditUserName(u.name);
    setEditUsername(u.username);
    setEditPassword("");
    setEditWhatsapp(u.whatsappNumber ?? "");
  };

  const handleCancelEditUser = () => {
    setEditingUserId(null);
    setEditUserName("");
    setEditUsername("");
    setEditPassword("");
    setEditWhatsapp("");
  };

  const handleSaveEditUser = async (id: string) => {
    setUserError(null);
    const name = editUserName.trim();
    const username = editUsername.trim().toLowerCase();
    const password = editPassword.trim();
    const rawWa = editWhatsapp.trim();

    if (!name || !username) {
      setUserError("Nama lengkap dan username tidak boleh kosong.");
      return;
    }

    if (
      users.some((u) => u.id !== id && u.username.toLowerCase() === username)
    ) {
      setUserError(`Username "${username}" sudah digunakan.`);
      return;
    }

    const normalizedWa = rawWa ? normalizeWhatsappNumber(rawWa) : null;

    try {
      await updateUserRemote(id, {
        name,
        username,
        whatsappNumber: rawWa || null,
        ...(password ? { password } : {}),
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? { ...u, name, username, whatsappNumber: normalizedWa }
            : u
        )
      );
      handleCancelEditUser();
      showToast(
        password
          ? `Data & password "${name}" berhasil diperbarui.`
          : `Data "${name}" berhasil diperbarui.`
      );
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : "Gagal memperbarui data pengguna."
      );
    }
  };

  const handleUpdateMengetahui = (
    id: string,
    field: keyof MengetahuiOption,
    value: string
  ) => {
    setConfig((prev) => ({
      ...prev,
      mengetahuiOptions: prev.mengetahuiOptions.map((opt) =>
        opt.id === id ? { ...opt, [field]: value } : opt
      ),
    }));
  };

  const handleAddMengetahui = () => {
    const label = newMengetahuiLabel.trim();
    if (!label) return;
    const id = label
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const uniqueId = config.mengetahuiOptions.some((o) => o.id === id)
      ? `${id}_${Date.now().toString().slice(-3)}`
      : id || `SPV_${Date.now().toString().slice(-4)}`;

    setConfig((prev) => ({
      ...prev,
      mengetahuiOptions: [
        ...prev.mengetahuiOptions,
        {
          id: uniqueId,
          label,
          defaultName: newMengetahuiName.trim() || label,
          letterSubtitle: newMengetahuiSubtitle.trim() || label,
          signatureHeading: "Mengetahui,",
        },
      ],
    }));
    setNewMengetahuiLabel("");
    setNewMengetahuiName("");
    setNewMengetahuiSubtitle("");
  };

  const handleRemoveMengetahui = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      mengetahuiOptions: prev.mengetahuiOptions.filter((o) => o.id !== id),
    }));
  };

  const handleAddDivision = async () => {
    const trimmed = newDivision.trim();
    if (!trimmed || config.divisions.includes(trimmed)) return;
    const prevConfig = config;
    const nextConfig: AdminConfig = {
      ...config,
      divisions: [...config.divisions, trimmed],
    };
    setConfig(nextConfig);
    setNewDivision("");
    try {
      await saveAdminConfigRemote(nextConfig);
      showToast(`Divisi "${trimmed}" berhasil disimpan ke database.`);
    } catch (err) {
      setConfig(prevConfig);
      setUserError(
        err instanceof Error ? err.message : "Gagal menyimpan divisi ke database."
      );
    }
  };

  const handleRemoveDivision = async (div: string) => {
    if (config.divisions.length <= 1) return;
    const prevConfig = config;
    const nextConfig: AdminConfig = {
      ...config,
      divisions: config.divisions.filter((d) => d !== div),
    };
    setConfig(nextConfig);
    try {
      await saveAdminConfigRemote(nextConfig);
      showToast(`Divisi "${div}" dihapus dari database.`);
    } catch (err) {
      setConfig(prevConfig);
      setUserError(
        err instanceof Error ? err.message : "Gagal menghapus divisi dari database."
      );
    }
  };

  const handleLetterheadUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setConfig((prev) => ({
        ...prev,
        letterheadDataUrl: reader.result as string,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteRequest = async (id: string) => {
    setRequests((prev) => prev.filter((r) => r.id !== id));
    await deleteRequestRemote(id);
    showToast("Data pengajuan dihapus dari database.");
  };

  const waha: WahaConfig = {
    ...DEFAULT_WAHA_CONFIG,
    ...(config.wahaConfig ?? {}),
  };

  const updateWahaField = <K extends keyof WahaConfig>(
    key: K,
    value: WahaConfig[K]
  ) => {
    setConfig((prev) => ({
      ...prev,
      wahaConfig: {
        ...DEFAULT_WAHA_CONFIG,
        ...(prev.wahaConfig ?? {}),
        [key]: value,
      },
    }));
  };

  const handleSaveWaha = async () => {
    try {
      await saveAdminConfigRemote(config);
      showToast("Konfigurasi WAHA Gateway berhasil disimpan.");
    } catch (err) {
      setWahaStatusText({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan WAHA config.",
      });
    }
  };

  const handleCheckWahaStatus = async () => {
    setWahaBusy(true);
    setWahaStatusText(null);
    try {
      const res = await fetch("/api/waha/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "STATUS",
          baseUrl: waha.baseUrl,
          apiKey: waha.apiKey,
          sessionName: waha.sessionName,
        }),
      });
      const data = (await res.json()) as {
        status?: string;
        me?: { id?: string; pushName?: string };
        error?: string;
      };
      if (!res.ok) {
        setWahaStatusText({
          ok: false,
          text: data.error || "Gagal mengecek status WAHA.",
        });
        return;
      }
      const meInfo = data.me?.pushName
        ? ` (${data.me.pushName}${data.me.id ? ` • ${data.me.id}` : ""})`
        : "";
      setWahaStatusText({
        ok: data.status === "WORKING",
        text: `Status Session "${waha.sessionName}": ${data.status}${meInfo}`,
      });
    } catch (err) {
      setWahaStatusText({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal terhubung ke WAHA.",
      });
    } finally {
      setWahaBusy(false);
    }
  };

  const handleSendWahaTest = async () => {
    setWahaBusy(true);
    setWahaStatusText(null);
    try {
      const res = await fetch("/api/waha/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_TEST",
          baseUrl: waha.baseUrl,
          apiKey: waha.apiKey,
          sessionName: waha.sessionName,
          phoneNumber: wahaTestPhone,
          message: wahaTestMessage,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setWahaStatusText({
          ok: false,
          text: data.error || "Gagal mengirim pesan uji coba.",
        });
        return;
      }
      setWahaStatusText({
        ok: true,
        text: `Pesan uji coba berhasil dikirim ke ${wahaTestPhone}.`,
      });
    } catch (err) {
      setWahaStatusText({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal mengirim pesan.",
      });
    } finally {
      setWahaBusy(false);
    }
  };

  const aiCfg: AiGatewayConfig = config.aiConfig ?? DEFAULT_AI_CONFIG;

  const updateAiField = <K extends keyof AiGatewayConfig>(
    key: K,
    value: AiGatewayConfig[K]
  ) => {
    setConfig((prev) => ({
      ...prev,
      aiConfig: {
        ...(prev.aiConfig ?? DEFAULT_AI_CONFIG),
        [key]: value,
      },
    }));
  };

  const handleSaveAi = async () => {
    try {
      await saveAdminConfigRemote(config);
      showToast("Pengaturan 9Router AI Gateway berhasil disimpan.");
    } catch (err) {
      setAiStatusText({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan AI Gateway.",
      });
    }
  };

  const handleTestAiConnection = async () => {
    setAiBusy(true);
    setAiStatusText(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aiCfg),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setAiStatusText({
          ok: false,
          text: data.error || "Gagal terhubung ke 9Router AI Gateway.",
        });
        return;
      }
      setAiStatusText({
        ok: true,
        text: data.message || "Koneksi 9Router AI Gateway berhasil.",
      });
    } catch (err) {
      setAiStatusText({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : "Gagal menghubungi 9Router AI Gateway.",
      });
    } finally {
      setAiBusy(false);
    }
  };

  const roleChoices = [
    { id: PEMOHON_ROLE_ID, label: config.pemohonConfig.label },
    ...config.mengetahuiOptions.map((o) => ({ id: o.id, label: o.label })),
    { id: AREA_MANAGER_ROLE_ID, label: config.areaManagerConfig.label },
    { id: ADMIN_ROLE_ID, label: "Admin" },
  ];

  return (
    <div className="min-h-dvh bg-[#fafafa] pb-16 text-zinc-950">
      {/* Top Bar (Amanda OS Style) */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali
            </Link>
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/amanda-logo.png"
                alt="Logo Amanda 1999"
                className="hidden h-7 w-auto shrink-0 object-contain sm:block"
              />
              <div>
                <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                  <span className="font-semibold tracking-tight text-zinc-950">
                    Amanda OS
                  </span>
                  <span className="font-mono text-zinc-300">/</span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                    admin-panel
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Kelola akun user, peran Mengetahui, kop surat A4, &amp; divisi
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6ddd2] bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-[#faf6f1]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-5 sm:px-6 lg:px-8">
        {savedNotice && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#c5e0d0] bg-[#eef7f1] px-4 py-3 text-xs font-semibold text-[#2e6646]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {savedNotice}
          </div>
        )}

        {/* 1. Manajemen Akun Pengguna */}
        <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
            <UserPlus className="h-4 w-4 text-[#7c5843]" />
            <div>
              <h2 className="text-sm font-bold text-stone-800">
                Manajemen Akun Pengguna ({users.length})
              </h2>
              <p className="text-[11px] text-stone-500">
                Tambah, atur peran/divisi, aktifkan/nonaktifkan, atau hapus akun user
              </p>
            </div>
          </div>

          {/* Add New User Form */}
          <div className="rounded-xl border border-dashed border-[#d6c7b8] bg-[#faf8f5] p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-[#6d4c3a]">
              + Tambah Akun User Baru
            </p>
            {userError && (
              <p className="text-xs font-medium text-rose-600">{userError}</p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              <input
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Nama Lengkap"
                className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              />
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Username"
                className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              />
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password"
                className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              />
              <input
                type="tel"
                value={newWhatsapp}
                onChange={(e) => setNewWhatsapp(e.target.value)}
                placeholder="No. WA (08xxx)"
                className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value)}
                className="rounded-lg border border-[#e6ddd2] bg-white px-2 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              >
                {roleChoices.map((rc) => (
                  <option key={rc.id} value={rc.id}>
                    {rc.label}
                  </option>
                ))}
              </select>
              <select
                value={newUserDivision}
                onChange={(e) => setNewUserDivision(e.target.value)}
                className="rounded-lg border border-[#e6ddd2] bg-white px-2 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
              >
                {config.divisions.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddUser}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#7c5843] px-3 py-2 text-xs font-semibold text-white hover:bg-[#694836]"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat User
              </button>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-stone-600">
              <input
                type="checkbox"
                checked={newUserAiEnabled}
                onChange={(e) => setNewUserAiEnabled(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#7c5843]"
              />
              Aktifkan Asisten AI untuk user ini
            </label>
          </div>

          {/* Search Users */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Cari user berdasarkan nama, username, atau divisi..."
              className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] py-2 pl-8 pr-3 text-xs text-stone-800 outline-none focus:border-[#7c5843] focus:bg-white"
            />
          </div>

          {/* Users List */}
          <div className="divide-y divide-[#f2ece4] rounded-xl border border-[#ebe3d9]">
            {users
              .filter((u) => {
                const q = userSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  u.name.toLowerCase().includes(q) ||
                  u.username.toLowerCase().includes(q) ||
                  u.division.toLowerCase().includes(q)
                );
              })
              .map((u) => {
                const isSelf = sessionUser?.id === u.id;
                const isEditing = editingUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    {isEditing ? (
                      <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-5">
                        <input
                          type="text"
                          value={editUserName}
                          onChange={(e) => setEditUserName(e.target.value)}
                          placeholder="Nama Lengkap"
                          className="rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                        />
                        <input
                          type="text"
                          value={editUsername}
                          onChange={(e) => setEditUsername(e.target.value)}
                          placeholder="Username"
                          className="rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                        />
                        <input
                          type="tel"
                          value={editWhatsapp}
                          onChange={(e) => setEditWhatsapp(e.target.value)}
                          placeholder="No. WA (08xxx)"
                          className="rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                        />
                        <input
                          type="text"
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="Password baru (opsional)"
                          className="rounded-lg border border-[#d6c7b8] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveEditUser(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#7c5843] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#694836]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelEditUser}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Batal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-stone-800">
                              {u.name}
                            </span>
                            <span className="font-mono text-[11px] text-stone-400">
                              @{u.username}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.active
                                ? "bg-[#e7f3ec] text-[#2e6646]"
                                : "bg-stone-100 text-stone-500"
                                }`}
                            >
                              {u.active ? "Aktif" : "Nonaktif"}
                            </span>
                            {u.aiEnabled && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                <Sparkles className="h-2.5 w-2.5" />
                                AI Aktif
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-stone-500">
                            Peran: {getRoleLabel(u.roleId, config)} • Divisi:{" "}
                            {u.division} • WA:{" "}
                            {u.whatsappNumber ? (
                              <span className="font-mono font-semibold text-[#2e6646]">
                                {u.whatsappNumber}
                              </span>
                            ) : (
                              <span className="text-amber-700">Belum diisi</span>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Peran ${u.name}`}
                            value={u.roleId}
                            disabled={isSelf}
                            onChange={(e) =>
                              handleUpdateUserRole(u.id, e.target.value)
                            }
                            className="rounded-lg border border-[#e6ddd2] bg-[#faf8f5] px-2 py-1 text-[11px] font-medium text-stone-700 disabled:opacity-50"
                          >
                            {roleChoices.map((rc) => (
                              <option key={rc.id} value={rc.id}>
                                {rc.label}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`Divisi ${u.name}`}
                            value={u.division}
                            onChange={(e) =>
                              handleUpdateUserDivision(u.id, e.target.value)
                            }
                            className="rounded-lg border border-[#e6ddd2] bg-[#faf8f5] px-2 py-1 text-[11px] font-medium text-stone-700"
                          >
                            {config.divisions.map((div) => (
                              <option key={div} value={div}>
                                {div}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleToggleUserAi(u.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              u.aiEnabled
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                : "border-[#e6ddd2] bg-white text-stone-500 hover:bg-stone-50"
                            }`}
                            title="Aktifkan/Nonaktifkan Fitur AI untuk user ini"
                          >
                            <Sparkles className="h-3 w-3" />
                            {u.aiEnabled ? "AI: Aktif" : "AI: Off"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStartEditUser(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                            title="Edit Nama, Username, atau Reset Password"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>

                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleUserActive(u.id)}
                                className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                              >
                                {u.active ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u.id)}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                                title="Hapus User"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </section>

        <form onSubmit={handleSave} className="space-y-6">
          {/* 2. Pemohon & Area Manager */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
              <Users className="h-4 w-4 text-[#7c5843]" />
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Pemohon &amp; Penyetuju Akhir (Area Manager)
                </h2>
                <p className="text-[11px] text-stone-500">
                  Setiap pengajuan diajukan oleh Pemohon dan selalu disetujui oleh Area Manager
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] p-3.5">
                <span className="text-xs font-bold text-[#6d4c3a]">
                  Pemohon (Semua Divisi)
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">
                      Label Peran
                    </label>
                    <input
                      type="text"
                      value={config.pemohonConfig.label}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          pemohonConfig: {
                            ...p.pemohonConfig,
                            label: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">
                      Keterangan TTD
                    </label>
                    <input
                      type="text"
                      value={config.pemohonConfig.signatureHeading}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          pemohonConfig: {
                            ...p.pemohonConfig,
                            signatureHeading: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[#cde3d5] bg-[#eef7f1]/50 p-3.5">
                <span className="text-xs font-bold text-[#2e6646]">
                  Area Manager (Menyetujui — Wajib)
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">
                      Nama Area Manager
                    </label>
                    <input
                      type="text"
                      value={config.areaManagerConfig.defaultName}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          areaManagerConfig: {
                            ...p.areaManagerConfig,
                            defaultName: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[#cde3d5] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#2e6646]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">
                      Jabatan di Surat A4
                    </label>
                    <input
                      type="text"
                      value={config.areaManagerConfig.letterSubtitle}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          areaManagerConfig: {
                            ...p.areaManagerConfig,
                            letterSubtitle: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[#cde3d5] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#2e6646]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Daftar Pilihan Pihak "Mengetahui" */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
              <Users className="h-4 w-4 text-[#7c5843]" />
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Daftar Pilihan Pihak &ldquo;Mengetahui&rdquo;
                </h2>
                <p className="text-[11px] text-stone-500">
                  Pemohon dapat memilih satu atau lebih pihak dari daftar ini sesuai kebutuhan divisinya
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.mengetahuiOptions.map((opt) => (
                <div
                  key={opt.id}
                  className="space-y-2.5 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold text-stone-400">
                      {opt.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMengetahui(opt.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      Hapus
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] text-stone-500">
                        Label Peran
                      </label>
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) =>
                          handleUpdateMengetahui(
                            opt.id,
                            "label",
                            e.target.value
                          )
                        }
                        className="w-full rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] text-stone-500">
                        Nama Default
                      </label>
                      <input
                        type="text"
                        value={opt.defaultName}
                        onChange={(e) =>
                          handleUpdateMengetahui(
                            opt.id,
                            "defaultName",
                            e.target.value
                          )
                        }
                        className="w-full rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-0.5 block text-[11px] text-stone-500">
                        Jabatan di Surat A4
                      </label>
                      <input
                        type="text"
                        value={opt.letterSubtitle}
                        onChange={(e) =>
                          handleUpdateMengetahui(
                            opt.id,
                            "letterSubtitle",
                            e.target.value
                          )
                        }
                        className="w-full rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-dashed border-[#d6c7b8] bg-[#faf8f5] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#6d4c3a]">
                + Tambah Pihak Mengetahui Baru
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  value={newMengetahuiLabel}
                  onChange={(e) => setNewMengetahuiLabel(e.target.value)}
                  placeholder="Label (mis: SPV IT)"
                  className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                />
                <input
                  type="text"
                  value={newMengetahuiName}
                  onChange={(e) => setNewMengetahuiName(e.target.value)}
                  placeholder="Nama Default"
                  className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                />
                <input
                  type="text"
                  value={newMengetahuiSubtitle}
                  onChange={(e) => setNewMengetahuiSubtitle(e.target.value)}
                  placeholder="Jabatan di Surat A4"
                  className="rounded-lg border border-[#e6ddd2] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#7c5843]"
                />
                <button
                  type="button"
                  onClick={handleAddMengetahui}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#efe5da] px-3 py-2 text-xs font-semibold text-[#5c3e2e] hover:bg-[#e4d5c4]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </div>
            </div>
          </section>

          {/* 4. Pengaturan Surat & Kop Surat A4 */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
              <FileText className="h-4 w-4 text-[#7c5843]" />
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Pengaturan Surat &amp; Kop Surat A4
                </h2>
                <p className="text-[11px] text-stone-500">
                  Atur nilai default form pengajuan dan gambar background kop surat A4
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Kota Default
                </label>
                <input
                  type="text"
                  value={config.defaultCity}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, defaultCity: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-sm text-stone-800 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Prefix Nomor Surat
                </label>
                <input
                  type="text"
                  value={config.letterNumberPrefix}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      letterNumberPrefix: e.target.value,
                    }))
                  }
                  placeholder="Contoh: REQ"
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 font-mono text-sm text-stone-800 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Tujuan Default (Kepada Yth)
                </label>
                <input
                  type="text"
                  value={config.defaultRecipientName}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      defaultRecipientName: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-sm text-stone-800 outline-none focus:border-[#7c5843]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Jabatan Tujuan Default
                </label>
                <input
                  type="text"
                  value={config.defaultRecipientTitle}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      defaultRecipientTitle: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-sm text-stone-800 outline-none focus:border-[#7c5843]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] p-3.5">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.letterheadDataUrl || "/images/kop-surat-a4.jpg"}
                  alt="Preview Kop Surat"
                  className="h-14 w-10 rounded border border-stone-200 bg-white object-cover"
                />
                <div>
                  <p className="text-xs font-semibold text-stone-800">
                    Background Kop Surat A4
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {config.letterheadDataUrl
                      ? "Menggunakan kop surat kustom"
                      : "Menggunakan kop surat bawaan Amanda"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={letterheadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLetterheadUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => letterheadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#decbb8] bg-white px-3 py-1.5 text-xs font-semibold text-[#6d4c3a] hover:bg-[#f5ede3]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Ganti Kop Surat
                </button>
                {config.letterheadDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((p) => ({ ...p, letterheadDataUrl: null }))
                    }
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Pakai Bawaan
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 5. Daftar Divisi */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
              <Building2 className="h-4 w-4 text-[#7c5843]" />
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Daftar Divisi / Bagian
                </h2>
                <p className="text-[11px] text-stone-500">
                  Pilihan divisi yang muncul di form pengajuan dan akun user
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newDivision}
                onChange={(e) => setNewDivision(e.target.value)}
                placeholder="Tambah nama divisi baru..."
                className="flex-1 rounded-xl border border-[#e6ddd2] px-3 py-2 text-sm text-stone-800 outline-none focus:border-[#7c5843]"
              />
              <button
                type="button"
                onClick={handleAddDivision}
                className="inline-flex items-center gap-1 rounded-xl bg-[#efe5da] px-4 py-2 text-xs font-semibold text-[#5c3e2e] hover:bg-[#e4d5c4]"
              >
                <Plus className="h-4 w-4" />
                Tambah
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {config.divisions.map((div) => (
                <span
                  key={div}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ddd2] bg-[#faf8f5] px-3 py-1 text-xs font-medium text-stone-700"
                >
                  {div}
                  {config.divisions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveDivision(div)}
                      className="text-stone-400 hover:text-rose-600"
                      aria-label={`Hapus ${div}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </section>

          {/* 6. Manajemen WAHA Gateway */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-2 border-b border-[#f2ece4] pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#2e6646]" />
                <div>
                  <h2 className="text-sm font-bold text-stone-800">
                    Manajemen WAHA Gateway (Notifikasi WhatsApp)
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    Hubungkan server WAHA agar notifikasi pengajuan &amp; tanda
                    tangan terkirim otomatis ke WhatsApp user
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-1.5 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={waha.enabled}
                  onChange={(e) => updateWahaField("enabled", e.target.checked)}
                  className="h-4 w-4 accent-[#2e6646]"
                />
                <span>{waha.enabled ? "Aktif" : "Nonaktif"}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  URL Server WAHA
                </label>
                <input
                  type="url"
                  value={waha.baseUrl}
                  onChange={(e) => updateWahaField("baseUrl", e.target.value)}
                  placeholder="https://waha.domainanda.com"
                  className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-2 text-xs text-stone-800 outline-none focus:border-[#2e6646] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Nama Session WAHA
                </label>
                <input
                  type="text"
                  value={waha.sessionName}
                  onChange={(e) =>
                    updateWahaField("sessionName", e.target.value)
                  }
                  placeholder="default"
                  className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-2 text-xs text-stone-800 outline-none focus:border-[#2e6646] focus:bg-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  WAHA API Key (X-Api-Key)
                </label>
                <input
                  type="password"
                  value={waha.apiKey}
                  onChange={(e) => updateWahaField("apiKey", e.target.value)}
                  placeholder="Kosongkan jika server WAHA tidak memakai API Key"
                  className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-2 text-xs text-stone-800 outline-none focus:border-[#2e6646] focus:bg-white"
                />
              </div>
            </div>

            {/* Event Toggles */}
            <div className="rounded-xl border border-[#efe7dc] bg-[#faf8f5] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-stone-700">
                Kirim Notifikasi WhatsApp Saat:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-stone-700">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnCreated}
                    onChange={(e) =>
                      updateWahaField("notifyOnCreated", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Pengajuan baru dibuat
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnMengetahuiSigned}
                    onChange={(e) =>
                      updateWahaField(
                        "notifyOnMengetahuiSigned",
                        e.target.checked
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Giliran TTD berikutnya
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnApproved}
                    onChange={(e) =>
                      updateWahaField("notifyOnApproved", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Disetujui Area Manager
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnRevision}
                    onChange={(e) =>
                      updateWahaField("notifyOnRevision", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Diminta revisi
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnRejected}
                    onChange={(e) =>
                      updateWahaField("notifyOnRejected", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Pengajuan ditolak
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waha.notifyOnCancelled}
                    onChange={(e) =>
                      updateWahaField("notifyOnCancelled", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#2e6646]"
                  />
                  Pengajuan dibatalkan
                </label>
              </div>
            </div>

            {/* Test Connection & Send Test Message */}
            <div className="rounded-xl border border-dashed border-[#cfe3d6] bg-[#f5faf7] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#2e6646]">
                  Uji Koneksi &amp; Kirim Pesan Tes
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={wahaBusy}
                    onClick={handleCheckWahaStatus}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7d9c4] bg-white px-3 py-1.5 text-xs font-semibold text-[#2e6646] hover:bg-[#e7f3ec] disabled:opacity-60"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    Cek Status Session
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveWaha}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2e6646] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#245238]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Simpan WAHA
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="tel"
                  value={wahaTestPhone}
                  onChange={(e) => setWahaTestPhone(e.target.value)}
                  placeholder="No. WA tujuan tes (08xxx)"
                  className="rounded-lg border border-[#d6e7dc] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#2e6646] sm:col-span-4"
                />
                <input
                  type="text"
                  value={wahaTestMessage}
                  onChange={(e) => setWahaTestMessage(e.target.value)}
                  placeholder="Isi pesan uji coba..."
                  className="rounded-lg border border-[#d6e7dc] bg-white px-2.5 py-2 text-xs text-stone-800 outline-none focus:border-[#2e6646] sm:col-span-6"
                />
                <button
                  type="button"
                  disabled={wahaBusy}
                  onClick={handleSendWahaTest}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2e6646] px-3 py-2 text-xs font-semibold text-white hover:bg-[#245238] disabled:opacity-60 sm:col-span-2"
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim Tes
                </button>
              </div>

              {wahaStatusText && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    wahaStatusText.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {wahaStatusText.text}
                </div>
              )}
            </div>
          </section>

          {/* 7. Manajemen 9Router AI Gateway */}
          <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-2 border-b border-[#f2ece4] pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <div>
                  <h2 className="text-sm font-bold text-stone-800">
                    Manajemen 9Router AI Gateway (Asisten Pengajuan AI)
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    Hubungkan server 9Router agar user yang diizinkan dapat
                    membuat pengajuan lewat chat &amp; baca lampiran gambar/PDF
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-1.5 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={aiCfg.enabled}
                  onChange={(e) => updateAiField("enabled", e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>{aiCfg.enabled ? "Aktif" : "Nonaktif"}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  URL Server 9Router
                </label>
                <input
                  type="url"
                  value={aiCfg.baseUrl}
                  onChange={(e) => updateAiField("baseUrl", e.target.value)}
                  placeholder="https://ai.domain-anda.id/v1"
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-xs text-stone-800 outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  API Key 9Router
                </label>
                <input
                  type="password"
                  value={aiCfg.apiKey}
                  onChange={(e) => updateAiField("apiKey", e.target.value)}
                  placeholder="sk-... / kosongkan jika tanpa key"
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-xs text-stone-800 outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  Nama Model (Disarankan Vision)
                </label>
                <input
                  type="text"
                  value={aiCfg.model}
                  onChange={(e) => updateAiField("model", e.target.value)}
                  placeholder="gemini-2.5-flash / gpt-4o-mini"
                  className="w-full rounded-xl border border-[#e6ddd2] px-3 py-2 text-xs text-stone-800 outline-none focus:border-indigo-600"
                />
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-indigo-900">
                  Gunakan tombol <strong>AI: Aktif / Off</strong> pada daftar
                  user di atas untuk mengatur user Pemohon mana saja yang boleh
                  memakai Asisten AI.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleTestAiConnection}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {aiBusy ? "Menguji..." : "Tes Koneksi AI"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAi}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Simpan AI Gateway
                  </button>
                </div>
              </div>

              {aiStatusText && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    aiStatusText.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {aiStatusText.text}
                </div>
              )}
            </div>
          </section>

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7c5843] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#694836]"
            >
              <Save className="h-4 w-4" />
              Simpan Semua Pengaturan
            </button>
          </div>
        </form>

        {/* 6. Manajemen Data Pengajuan */}
        <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#f2ece4] pb-3">
            <Database className="h-4 w-4 text-[#7c5843]" />
            <div>
              <h2 className="text-sm font-bold text-stone-800">
                Manajemen Data Pengajuan ({requests.length})
              </h2>
              <p className="text-[11px] text-stone-500">
                Daftar seluruh pengajuan tersimpan untuk keperluan audit atau penghapusan
              </p>
            </div>
          </div>

          {requests.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-400">
              Belum ada data pengajuan tersimpan di database.
            </p>
          ) : (
            <div className="divide-y divide-[#f2ece4] rounded-xl border border-[#ebe3d9]">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-stone-500">
                        {req.requestNumber}
                      </span>
                      <span className="rounded-full bg-[#f6f1ea] px-2 py-0.5 text-[10px] font-semibold text-[#6d4c3a]">
                        {req.status}
                      </span>
                    </div>
                    <p className="truncate font-semibold text-stone-800">
                      {req.title}
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {req.requesterName} • {req.division} •{" "}
                      {formatRupiah(req.totalAmount)} •{" "}
                      {formatDateTime(req.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteRequest(req.id)}
                    className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                    title="Hapus Pengajuan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7. Log Aktivitas User */}
        <section className="rounded-2xl border border-[#ebe3d9] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2ece4] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#7c5843]" />
              <div>
                <h2 className="text-sm font-bold text-stone-800">
                  Log Aktivitas User ({activityLogs.length})
                </h2>
                <p className="text-[11px] text-stone-500">
                  Rekam jejak login, pengajuan, tanda tangan, dan perubahan admin
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadActivityLogs()}
                disabled={logsLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-[#f2ece4] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${logsLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (
                    !confirm(
                      "Hapus log aktivitas yang lebih lama dari 30 hari?"
                    )
                  )
                    return;
                  const res = await fetch("/api/logs?mode=old", {
                    method: "DELETE",
                  });
                  if (res.ok) {
                    showToast("Log lebih dari 30 hari berhasil dibersihkan.");
                    void loadActivityLogs();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bersihkan &gt;30 Hari
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "Semua" },
                  { id: "AUTH", label: "Autentikasi" },
                  { id: "REQUEST", label: "Pengajuan" },
                  { id: "SIGN", label: "Tanda Tangan" },
                  { id: "ADMIN", label: "Admin" },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setLogCategoryFilter(cat.id);
                    void loadActivityLogs(cat.id);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    logCategoryFilter === cat.id
                      ? "border-[#7c5843] bg-[#7c5843] text-white"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Cari user, aksi, deskripsi, IP..."
                className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] py-1.5 pl-8 pr-3 text-xs text-stone-800 outline-none focus:border-[#7c5843] focus:bg-white"
              />
            </div>
          </div>

          {logsError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {logsError} — Pastikan SQL migrasi{" "}
              <code>supabase/add_user_logs_table.sql</code> sudah dijalankan di
              Supabase Studio.
            </div>
          )}

          {(() => {
            const q = logSearch.trim().toLowerCase();
            const filteredLogs = q
              ? activityLogs.filter(
                  (l) =>
                    l.username.toLowerCase().includes(q) ||
                    l.userName.toLowerCase().includes(q) ||
                    l.action.toLowerCase().includes(q) ||
                    l.description.toLowerCase().includes(q) ||
                    (l.ipAddress ?? "").toLowerCase().includes(q)
                )
              : activityLogs;

            if (filteredLogs.length === 0) {
              return (
                <p className="py-6 text-center text-xs text-stone-400">
                  {logsLoading
                    ? "Memuat log aktivitas user..."
                    : "Belum ada catatan log aktivitas user."}
                </p>
              );
            }

            return (
              <div className="max-h-96 overflow-auto rounded-xl border border-[#ebe3d9]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#faf8f5] text-[11px] font-semibold text-stone-600">
                    <tr className="border-b border-[#ebe3d9]">
                      <th className="px-3 py-2">Waktu</th>
                      <th className="px-3 py-2">User</th>
                      <th className="px-3 py-2">Kategori</th>
                      <th className="px-3 py-2">Aktivitas</th>
                      <th className="px-3 py-2">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2ece4]">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#faf8f5]/70">
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-stone-500">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-stone-800">
                            {log.userName}
                          </div>
                          <div className="text-[10.5px] text-stone-500">
                            @{log.username} • {log.roleId}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              log.category === "AUTH"
                                ? log.action === "LOGIN_FAILED"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-sky-100 text-sky-700"
                                : log.category === "SIGN"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : log.category === "ADMIN"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-stone-100 text-stone-700"
                            }`}
                          >
                            {log.category}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="mr-1.5 font-mono text-[10px] font-semibold text-stone-500">
                            [{log.action}]
                          </span>
                          <span className="text-stone-700">
                            {log.description}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[10.5px] text-stone-400">
                          {log.ipAddress || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      </main>
    </div>
  );
}
