"use client";

import React, { useEffect, useState } from "react";
import { FileText, LogIn, UserCheck } from "lucide-react";
import { UserAccount } from "@/lib/userAccounts";
import {
  authenticateUserRemote,
  fetchUsersRemote,
} from "@/lib/dataService";
import { AdminConfig, getRoleLabel } from "@/lib/adminConfig";

interface LoginScreenProps {
  adminConfig: AdminConfig;
  onLoginSuccess: (
    user: UserAccount & { savedSignatureUrl?: string | null }
  ) => void;
}

export default function LoginScreen({
  adminConfig,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<
    (UserAccount & { savedSignatureUrl?: string | null })[]
  >([]);

  useEffect(() => {
    let active = true;
    fetchUsersRemote().then((list) => {
      if (active) {
        setUsers(list.filter((u) => u.active));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authenticateUserRemote(username, password);
      if (res.error || !res.user) {
        setError(res.error || "Login gagal.");
        return;
      }
      onLoginSuccess(res.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghubungi server."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (
    u: UserAccount & { savedSignatureUrl?: string | null }
  ) => {
    setError(null);
    setLoading(true);
    try {
      const res = await authenticateUserRemote(u.username, u.password);
      if (res.user) {
        onLoginSuccess(res.user);
      } else if (res.error) {
        setError(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#faf8f5] px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Card */}
        <div className="rounded-2xl border border-[#ebe3d9] bg-white p-6 shadow-xs sm:p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#efe5da] text-[#6d4c3a]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-stone-800">
                Pengadaan Kantor
              </h1>
              <p className="text-xs text-stone-500">
                Masuk dengan akun masing-masing
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                autoComplete="username"
                className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#7c5843] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#7c5843] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7c5843] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#694836] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "Memeriksa..." : "Masuk"}
            </button>
          </form>
        </div>

        {/* Quick Demo Accounts */}
        {users.length > 0 && (
          <div className="rounded-2xl border border-[#ebe3d9] bg-[#f6f1ea] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5c483b]">
              <UserCheck className="h-3.5 w-3.5" />
              Akun Terdaftar (Ketuk untuk masuk cepat — password: 123)
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickLogin(u)}
                  className="flex flex-col rounded-xl border border-[#e6ddd2] bg-white px-3 py-2 text-left transition hover:border-[#7c5843]/50 hover:bg-[#faf8f5] disabled:opacity-60"
                >
                  <span className="truncate text-xs font-semibold text-stone-800">
                    {u.name}
                  </span>
                  <span className="truncate text-[10px] text-stone-500">
                    @{u.username} • {getRoleLabel(u.roleId, adminConfig)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
