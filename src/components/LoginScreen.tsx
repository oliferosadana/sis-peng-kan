"use client";

import React, { useState } from "react";
import { LogIn, ShieldCheck } from "lucide-react";
import { UserAccount } from "@/lib/userAccounts";
import { authenticateUserRemote } from "@/lib/dataService";
import { AdminConfig } from "@/lib/adminConfig";

interface LoginScreenProps {
  adminConfig?: AdminConfig;
  onLoginSuccess: (
    user: UserAccount & { savedSignatureUrl?: string | null }
  ) => void;
}

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#09090b] p-4 font-sans text-zinc-100">
      <div className="w-full max-w-md animate-fade-in space-y-4">
        {/* Brand Card (Amanda OS Style) */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl backdrop-blur-xl sm:p-7">
          <div className="mb-6 flex flex-col items-center border-b border-zinc-800 pb-5 text-center">
            <div className="mb-3 rounded-xl bg-white px-4 py-2 shadow-xs">
              <img
                src="/images/amanda-logo.png"
                alt="Logo Amanda 1999"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold tracking-tight text-white">
                Amanda OS
              </span>
              <span className="font-mono text-zinc-600">/</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                pengadaan-kantor
              </span>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              Masuk dengan akun masing-masing
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-950/50 px-3.5 py-2.5 text-xs font-medium text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                autoComplete="username"
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-zinc-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-zinc-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "Memeriksa..." : "Masuk ke Sistem"}
            </button>
          </form>
        </div>

        <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          Amanda Ecosystem • Sesi terenkripsi
        </div>
      </div>
    </div>
  );
}
