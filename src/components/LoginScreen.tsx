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
    <div className="flex min-h-dvh items-center justify-center bg-[#F7F9FC] p-4 font-sans text-[#12263A]">
      <div className="w-full max-w-md animate-fade-in space-y-4">
        {/* Brand Card (marketing-sistem.V.2 style) */}
        <div className="rounded-[18px] border border-[#E2EAF2] bg-white p-6 shadow-[0_12px_36px_rgba(18,60,110,0.08)] sm:p-7">
          <div className="mb-6 flex flex-col items-center border-b border-[#E2EAF2] pb-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/amanda-logo.png"
              alt="Logo Amanda 1999"
              className="mb-3 h-10 w-auto object-contain"
            />
            <h1 className="text-lg font-extrabold tracking-tight text-[#12263A]">
              Sistem Pengadaan <span className="text-[#0E7FE8]">Kantor</span>
            </h1>
            <p className="mt-1 text-xs font-medium text-[#5B7186]">
              Masuk dengan akun masing-masing
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#B42318]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#12263A]">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                autoComplete="username"
                className="w-full rounded-xl border border-[#E2EAF2] bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#12263A] placeholder-[#5B7186]/70 outline-none transition focus:border-[#0E7FE8] focus:bg-white focus:ring-2 focus:ring-[#EAF4FE]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#12263A]">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-[#E2EAF2] bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#12263A] placeholder-[#5B7186]/70 outline-none transition focus:border-[#0E7FE8] focus:bg-white focus:ring-2 focus:ring-[#EAF4FE]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0E7FE8] px-4 py-3 text-sm font-bold text-white shadow-[0_4px_14px_rgba(14,127,232,0.35)] transition hover:bg-[#0B63B8] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "Memeriksa..." : "Masuk"}
            </button>
          </form>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#5B7186]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#12B76A]" />
          Sesi terenkripsi &amp; dilindungi server
        </div>
      </div>
    </div>
  );
}
