"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";

/**
 * วางที่: src/app/auth/handoff/page.tsx
 *
 * รองรับทั้ง
 *   /auth/handoff#access_token=...&refresh_token=...
 *   /auth/handoff?access_token=...&refresh_token=...
 */
export default function AuthHandoffPage() {
  const router = useRouter();
  const [message, setMessage] = useState("กำลังเชื่อมต่อบัญชี...");

  useEffect(() => {
    const run = async () => {
      try {
        // รอ 1 tick กัน hash ยังไม่พร้อมในบาง browser
        await new Promise((r) => setTimeout(r, 50));

        const hash = window.location.hash.replace(/^#/, "");
        const query = window.location.search.replace(/^\?/, "");

        const fromHash = new URLSearchParams(hash);
        const fromQuery = new URLSearchParams(query);

        const access_token =
          fromHash.get("access_token") || fromQuery.get("access_token");
        const refresh_token =
          fromHash.get("refresh_token") || fromQuery.get("refresh_token");

        if (!access_token || !refresh_token) {
          setMessage(
            "ไม่พบข้อมูลเข้าสู่ระบบ กรุณากดปุ่ม «เปิดแอป» จากเว็บขายอีกครั้ง (ต้อง login อยู่)"
          );
          return;
        }

        const supabase = createClient();
        const { error } = await supabase.auth.setSession({
          access_token,
          refresh_token,
        });

        if (error) {
          setMessage("เชื่อมต่อไม่สำเร็จ: " + error.message);
          return;
        }

        // ล้าง token ออกจาก URL ทันที
        window.history.replaceState(null, "", "/auth/handoff");

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("expiry_date")
            .eq("id", user.id)
            .maybeSingle();

          if (profile?.expiry_date) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const expiry = new Date(profile.expiry_date);
            expiry.setHours(0, 0, 0, 0);
            if (expiry < today) {
              await supabase.auth.signOut();
              setMessage("บัญชีหมดอายุแล้ว กรุณาต่ออายุที่เว็บขาย");
              return;
            }
          }
        }

        setMessage("เข้าสู่ระบบสำเร็จ กำลังเปิดแอป...");
        router.replace("/");
      } catch (e) {
        console.error(e);
        setMessage("เกิดข้อผิดพลาด กรุณาลองใหม่");
      }
    };

    run();
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="bg-white p-8 rounded-lg shadow-md text-center max-w-md">
        <p className="text-gray-700">{message}</p>
      </div>
    </div>
  );
}
