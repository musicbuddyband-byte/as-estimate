"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";

type Props = {
  projectId?: string | null;
  projectName?: string | null;
};

export default function AppSidebar({ projectId, projectName }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      setIsAdmin(data?.role === "admin");
    };
    load();
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const linkClass = (href: string) =>
    `w-full text-left px-3 py-2 rounded-md text-sm ${
      isActive(href)
        ? "bg-blue-600 text-white"
        : "text-slate-700 hover:bg-slate-100"
    }`;

  const SidebarBody = (
    <div className="flex h-full flex-col">
      <div className="border-b p-4">
        <p className="font-semibold text-slate-800">AS Estimate</p>
        {projectName ? (
          <p className="mt-1 truncate text-xs text-slate-400">{projectName}</p>
        ) : null}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        <p className="mb-1 px-3 text-xs text-slate-400">ทั่วไป</p>
        <button
          type="button"
          className={linkClass("/")}
          onClick={() => go("/")}
        >
          หน้าแรก / โปรเจกต์
        </button>

        {projectId ? (
          <>
            <p className="mb-1 mt-4 px-3 text-xs text-slate-400">โปรเจกต์นี้</p>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}`)}
              onClick={() => go(`/projects/${projectId}`)}
            >
              ภาพรวมโปรเจกต์
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure`)}
              onClick={() => go(`/projects/${projectId}/structure`)}
            >
              งานโครงสร้าง
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/footing`)}
              onClick={() => go(`/projects/${projectId}/structure/footing`)}
            >
              · ฐานราก
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/pedestal`)}
              onClick={() => go(`/projects/${projectId}/structure/pedestal`)}
            >
              · เสาตอม่อ
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/beam`)}
              onClick={() => go(`/projects/${projectId}/structure/beam`)}
            >
              · คาน
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/column`)}
              onClick={() => go(`/projects/${projectId}/structure/column`)}
            >
              · เสา
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/slab`)}
              onClick={() => go(`/projects/${projectId}/structure/slab`)}
            >
              · พื้น
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/structure/stair`)}
              onClick={() => go(`/projects/${projectId}/structure/stair`)}
            >
              · บันได
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/roof`)}
              onClick={() => go(`/projects/${projectId}/roof`)}
            >
              · หลังคา
            </button>

            {/* ── สถาปัตยกรรม ── */}
            <button
              type="button"
              className={linkClass(`/projects/${projectId}/arch`)}
              onClick={() => go(`/projects/${projectId}/arch`)}
            >
              งานสถาปัตยกรรม
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/arch/openings`)}
              onClick={() => go(`/projects/${projectId}/arch/openings`)}
            >
              · ประตู · หน้าต่าง
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/arch/walls`)}
              onClick={() => go(`/projects/${projectId}/arch/walls`)}
            >
              · ผนัง
            </button>

            <button
              type="button"
              className={linkClass(
                `/projects/${projectId}/arch/floor-ceiling`
              )}
              onClick={() =>
                go(`/projects/${projectId}/arch/floor-ceiling`)
              }
            >
              · พื้น & ฝ้า
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/arch/stairs`)}
              onClick={() => go(`/projects/${projectId}/arch/stairs`)}
            >
              · บันได (สถาปัตย์)
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/boq`)}
              onClick={() => go(`/projects/${projectId}/boq`)}
            >
              BOQ รวม
            </button>
          </>
        ) : null}

        {isAdmin ? (
          <>
            <p className="mb-1 mt-4 px-3 text-xs text-slate-400">จัดการระบบ</p>
            <button
              type="button"
              className={linkClass("/admin")}
              onClick={() => go("/admin")}
            >
              สมาชิก / ผู้ใช้
            </button>
            <button
              type="button"
              className={linkClass("/admin/items")}
              onClick={() => go("/admin/items")}
            >
              Master วัสดุ
            </button>
            <button
              type="button"
              className={linkClass("/admin/standards")}
              onClick={() => go("/admin/standards")}
            >
              Master มาตรฐาน
            </button>
          </>
        ) : null}
      </nav>

      <div className="border-t p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={async () => {
            const supabase = createClient();
            await supabase.auth.signOut();
            router.push("/login");
          }}
        >
          ออกจากระบบ
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <div className="fixed left-3 top-3 z-40 lg:hidden">
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          เมนู
        </Button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 bg-white shadow-xl">{SidebarBody}</div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setOpen(false)}
            onKeyDown={() => setOpen(false)}
            role="button"
            tabIndex={0}
          />
        </div>
      ) : null}

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r bg-white lg:flex lg:flex-col">
        {SidebarBody}
      </aside>
    </>
  );
}
