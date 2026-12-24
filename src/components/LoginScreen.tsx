"use client";

import React, { useState } from "react";
import Image from "next/image";
import { LogIn, ShieldCheck } from "lucide-react";
import { UserAccount } from "@/lib/userAccounts";
import { authenticateUserRemote } from "@/lib/dataService";
import { AdminConfig } from "@/lib/adminConfig";

const REMEMBER_CREDENTIALS_KEY = "siprima_remember_credentials";

function loadRememberedCredentials(): {
  username: string;
  password: string;
  rememberMe: boolean;
} {
  if (typeof window === "undefined") {
    return { username: "", password: "", rememberMe: false };
  }
  try {
    const raw = localStorage.getItem(REMEMBER_CREDENTIALS_KEY);
    if (!raw) return { username: "", password: "", rememberMe: false };
    const parsed = JSON.parse(raw) as {
      username?: string;
      password?: string;
    };
    const u = parsed.username ?? "";
    const p = parsed.password ?? "";
    return {
      username: u,
      password: p,
      rememberMe: Boolean(u || p),
    };
  } catch {
    return { username: "", password: "", rememberMe: false };
  }
}

interface LoginScreenProps {
  adminConfig?: AdminConfig;
  onLoginSuccess: (
    user: UserAccount & { savedSignatureUrl?: string | null }
  ) => void;
}

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState(
    () => loadRememberedCredentials().username
  );
  const [password, setPassword] = useState(
    () => loadRememberedCredentials().password
  );
  const [rememberMe, setRememberMe] = useState(
    () => loadRememberedCredentials().rememberMe
  );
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
      try {
        if (rememberMe) {
          localStorage.setItem(
            REMEMBER_CREDENTIALS_KEY,
            JSON.stringify({ username, password })
          );
        } else {
          localStorage.removeItem(REMEMBER_CREDENTIALS_KEY);
        }
      } catch {
        // ignore storage quota/private mode errors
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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#faf8f5] px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Card */}
        <div className="rounded-2xl border border-[#ebe3d9] bg-white p-6 shadow-xs sm:p-7">
          <div className="mb-6 flex flex-col items-center border-b border-[#f2ece4] pb-5 text-center">
            <Image
              src="/images/amanda-logo.png"
              alt="Logo Amanda 1999"
              width={180}
              height={40}
              priority
              className="mb-3 h-10 w-auto object-contain"
            />
            <h1 className="text-base font-bold text-stone-800">
              S I P R I M A (A6)
            </h1>
            <p className="mt-0.5 text-xs text-stone-500">
              Marketing Submission & Approval System
            </p>
            <p className="mt-0.5 text-xs text-stone-500">
              Smart Process. Seamless Approval
            </p>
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

            <label className="flex cursor-pointer items-center gap-2 select-none text-xs text-stone-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberMe(checked);
                  if (!checked) {
                    try {
                      localStorage.removeItem(REMEMBER_CREDENTIALS_KEY);
                    } catch {
                      // ignore
                    }
                  }
                }}
                className="h-4 w-4 rounded border-[#d8cbbd] text-[#7c5843] accent-[#7c5843] focus:ring-[#7c5843]"
              />
              Ingat username &amp; password
            </label>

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

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          Sesi terenkripsi &amp; dilindungi server
        </div>
      </div>
    </div>
  );
}
