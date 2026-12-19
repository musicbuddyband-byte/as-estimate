"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const finish = (ok: boolean) => {
      if (cancelled) return;
      setReady(ok);
      setChecking(false);
    };

    const bootstrap = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        if (code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (!exErr) {
            window.history.replaceState({}, "", "/auth/reset-password");
            finish(true);
            return;
          }
          console.log("exchangeCodeForSession error:", exErr);
        }

        const hash = window.location.hash.startsWith("#")
          ? window.location.hash.slice(1)
          : window.location.hash;
        if (hash) {
          const params = new URLSearchParams(hash);
          const access_token = params.get("access_token");
          const refresh_token = params.get("refresh_token");
          if (access_token && refresh_token) {
            const { error: sErr } = await supabase.auth.setSession({
              access_token,
              refresh_token,
            });
            if (!sErr) {
              window.history.replaceState({}, "", "/auth/reset-password");
              finish(true);
              return;
            }
            console.log("setSession error:", sErr);
          }
        }

        const { data } = await supabase.auth.getSession();
        if (data.session) {
          finish(true);
          return;
        }
        finish(false);
      } catch (e) {
        console.error(e);
        finish(false);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        session &&
        (event === "PASSWORD_RECOVERY" ||
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED")
      ) {
        finish(true);
      }
    });

    bootstrap();

    const t = setTimeout(() => {
      if (!cancelled) {
        supabase.auth.getSession().then(({ data }) => {
          if (data.session) finish(true);
          else setChecking(false);
        });
      }
    }, 2500);

    return () => {
      cancelled = true;
      clearTimeout(t);
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("รหัสผ่านควรมีอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (password !== confirm) {
      setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMessage("ตั้งรหัสผ่านใหม่สำเร็จ กำลังพาไปหน้าเข้าสู่ระบบ...");
    setTimeout(() => router.push("/login"), 1200);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <p className="text-slate-400">กำลังตรวจสอบลิงก์...</p>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center">
          <h1 className="text-xl font-semibold text-slate-100">
            ลิงก์ไม่ถูกต้องหรือหมดอายุ
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            กรุณาขอลิงก์รีเซ็ตรหัสผ่านใหม่ หรือเปิดจากลิงก์ในอีเมลโดยตรง
          </p>
          <Link
            href="/auth/forgot-password"
            className="mt-6 inline-block text-sm text-sky-400 hover:underline"
          >
            ไปหน้าลืมรหัสผ่าน
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl shadow-black/30">
        <p className="text-center text-xs font-medium uppercase tracking-widest text-sky-400/80">
          Smart Cost Code
        </p>
        <h1 className="mt-2 text-center text-2xl font-semibold text-slate-100">
          ตั้งรหัสผ่านใหม่
        </h1>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-sm text-slate-300">รหัสผ่านใหม่</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-slate-300">ยืนยันรหัสผ่าน</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-900/50 bg-rose-950/40 p-3 text-sm text-rose-300">
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-lg border border-emerald-900/40 bg-emerald-950/30 p-3 text-sm text-emerald-300">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-sky-600 py-2.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {loading ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
          </button>
        </form>
      </div>
    </div>
  );
}
