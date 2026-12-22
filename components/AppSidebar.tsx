"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";

type Props = {
  projectId?: string | null;
  projectName?: string | null;
};

type KpiBucket = { mat: number; lab: number; total: number };

type KpiSnapshot = {
  updatedAt: number;
  structure: KpiBucket;
  roof: KpiBucket;
  arch: KpiBucket;
  sanitary: KpiBucket;
  electrical: KpiBucket;
  all: KpiBucket;
};

const emptyBucket = (): KpiBucket => ({ mat: 0, lab: 0, total: 0 });

const emptySnapshot = (): KpiSnapshot => ({
  updatedAt: 0,
  structure: emptyBucket(),
  roof: emptyBucket(),
  arch: emptyBucket(),
  sanitary: emptyBucket(),
  electrical: emptyBucket(),
  all: emptyBucket(),
});

const MAJOR_CARDS: {
  key: keyof Omit<KpiSnapshot, "updatedAt" | "all">;
  title: string;
  href: (id: string) => string;
  match: (path: string, id: string) => boolean;
  glow: string;
  border: string;
  titleCls: string;
  bar: string;
}[] = [
  {
    key: "structure",
    title: "โครงสร้าง",
    href: (id) => `/projects/${id}/structure`,
    match: (path, id) =>
      path.startsWith(`/projects/${id}/structure`) &&
      !path.includes("/roof"),
    glow: "bg-sky-500/20",
    border: "border-sky-500/30",
    titleCls: "text-sky-200",
    bar: "from-sky-400 to-sky-600",
  },
  {
    key: "roof",
    title: "หลังคา",
    href: (id) => `/projects/${id}/roof`,
    match: (path, id) => path.startsWith(`/projects/${id}/roof`),
    glow: "bg-orange-500/20",
    border: "border-orange-500/30",
    titleCls: "text-orange-200",
    bar: "from-orange-400 to-orange-600",
  },
  {
    key: "arch",
    title: "สถาปัตยกรรม",
    href: (id) => `/projects/${id}/arch`,
    match: (path, id) => path.startsWith(`/projects/${id}/arch`),
    glow: "bg-violet-500/20",
    border: "border-violet-500/30",
    titleCls: "text-violet-200",
    bar: "from-violet-400 to-violet-600",
  },
  {
    key: "sanitary",
    title: "สุขาภิบาล",
    href: (id) => `/projects/${id}/sanitary`,
    match: (path, id) => path.startsWith(`/projects/${id}/sanitary`),
    glow: "bg-cyan-500/20",
    border: "border-cyan-500/30",
    titleCls: "text-cyan-200",
    bar: "from-cyan-400 to-cyan-600",
  },
  {
    key: "electrical",
    title: "ไฟฟ้า",
    href: (id) => `/projects/${id}/electrical`,
    match: (path, id) => path.startsWith(`/projects/${id}/electrical`),
    glow: "bg-amber-500/20",
    border: "border-amber-500/30",
    titleCls: "text-amber-200",
    bar: "from-amber-400 to-amber-600",
  },
];

function fmt(n: number) {
  if (!n || n <= 0) return "—";
  if (n >= 1_000_000)
    return (
      (n / 1_000_000).toLocaleString("th-TH", { maximumFractionDigits: 2 }) +
      "M"
    );
  if (n >= 10_000)
    return (
      (n / 1_000).toLocaleString("th-TH", { maximumFractionDigits: 1 }) + "k"
    );
  return n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
}

export default function AppSidebar({ projectId, projectName }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const [kpi, setKpi] = useState<KpiSnapshot>(emptySnapshot());

  const readKpi = useCallback(() => {
    if (!projectId) {
      setKpi(emptySnapshot());
      return;
    }
    try {
      const raw = localStorage.getItem(`boq_kpi_${projectId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as KpiSnapshot;
        setKpi({ ...emptySnapshot(), ...parsed });
      }
    } catch {
      /* ignore */
    }
  }, [projectId]);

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
    void load();
  }, []);

  useEffect(() => {
    readKpi();
    const onCustom = () => readKpi();
    const onStorage = (e: StorageEvent) => {
      if (e.key === `boq_kpi_${projectId}`) readKpi();
    };
    window.addEventListener("boq-kpi-updated", onCustom as EventListener);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("boq-kpi-updated", onCustom as EventListener);
      window.removeEventListener("storage", onStorage);
    };
  }, [projectId, readKpi]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const linkClass = (href: string) =>
    `w-full text-left px-3 py-2 rounded-lg text-sm transition ${
      isActive(href)
        ? "bg-sky-600 text-white shadow-sm shadow-sky-900/30"
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
    }`;

  const maxMajor = Math.max(
    ...MAJOR_CARDS.map((c) => kpi[c.key]?.total || 0),
    1
  );

  const SidebarBody = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <div className="border-b border-slate-800/80 bg-gradient-to-br from-slate-900 to-slate-950 p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-sky-700 text-[10px] font-bold tracking-wide text-white shadow-md shadow-sky-900/40">
            SCC
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-white">
              Smart Cost Code
            </p>
            {projectName ? (
              <p className="mt-0.5 truncate text-xs text-slate-500">{projectName}</p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-600">เลือกโปรเจกต์เพื่อเริ่ม</p>
            )}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          ทั่วไป
        </p>
        <button type="button" className={linkClass("/")} onClick={() => go("/")}>
          หน้าแรก / โปรเจกต์
        </button>
        <button
          type="button"
          className={linkClass("/org-master")}
          onClick={() => go("/org-master")}
        >
          คลังวัสดุบริษัท
        </button>

        {projectId ? (
          <>
            <p className="mb-1 mt-4 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              โปรเจกต์นี้
            </p>
            <button
              type="button"
              className={linkClass(`/projects/${projectId}`)}
              onClick={() => go(`/projects/${projectId}`)}
            >
              ภาพรวมโปรเจกต์
            </button>
            <button
              type="button"
              className={linkClass(`/projects/${projectId}/boq`)}
              onClick={() => go(`/projects/${projectId}/boq`)}
            >
              BOQ รวม
            </button>

            {/* KPI หมวดใหญ่ */}
            <div className="mt-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-2.5 shadow-inner shadow-black/20">
              <div className="mb-2 flex items-center justify-between px-1">
                <div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    มูลค่าตามหมวด
                  </p>
                  <p className="text-[9px] text-slate-600">
                    จาก BOQ · วัสดุ+แรง
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500">รวม</p>
                  <p className="text-sm font-semibold tabular-nums text-white">
                    {fmt(kpi.all?.total || 0)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {MAJOR_CARDS.map((card) => {
                  const bucket = kpi[card.key] || emptyBucket();
                  const active = card.match(pathname, projectId);
                  const pct = Math.min(
                    100,
                    Math.round((bucket.total / maxMajor) * 100)
                  );
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => go(card.href(projectId))}
                      className={`relative w-full overflow-hidden rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? `${card.border} bg-slate-900 shadow-md`
                          : "border-slate-800/70 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900/80"
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute -right-3 -top-3 h-12 w-12 rounded-full ${card.glow} blur-xl`}
                      />
                      <div className="relative">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-[11px] font-semibold ${card.titleCls}`}
                          >
                            {card.title}
                          </p>
                          <p className="text-[11px] font-semibold tabular-nums text-slate-100">
                            {fmt(bucket.total)}
                          </p>
                        </div>
                        <div className="mt-1 flex justify-between text-[9px] text-slate-500">
                          <span>
                            วัสดุ{" "}
                            <span className="tabular-nums text-emerald-400/90">
                              {fmt(bucket.mat)}
                            </span>
                          </span>
                          <span>
                            แรง{" "}
                            <span className="tabular-nums text-amber-400/90">
                              {fmt(bucket.lab)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${card.bar}`}
                            style={{
                              width: `${bucket.total > 0 ? Math.max(pct, 8) : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {!kpi.updatedAt && (
                <p className="mt-2 px-1 text-[9px] leading-relaxed text-slate-600">
                  เปิดหน้า BOQ รวม ครั้งหนึ่ง เพื่ออัปเดตตัวเลขในแถบนี้
                </p>
              )}
            </div>

            <p className="mb-1 mt-4 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              งานย่อย
            </p>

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
              onClick={() => go(`/projects/${projectId}/arch/floor-ceiling`)}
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
              className={linkClass(`/projects/${projectId}/sanitary`)}
              onClick={() => go(`/projects/${projectId}/sanitary`)}
            >
              งานสุขาภิบาล
            </button>
            <button
              type="button"
              className={linkClass(`/projects/${projectId}/sanitary`)}
              onClick={() => go(`/projects/${projectId}/sanitary`)}
            >
              · ท่อ · ประปา · สุขภัณฑ์
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/electrical`)}
              onClick={() => go(`/projects/${projectId}/electrical`)}
            >
              งานไฟฟ้า
            </button>
            <button
              type="button"
              className={linkClass(`/projects/${projectId}/electrical`)}
              onClick={() => go(`/projects/${projectId}/electrical`)}
            >
              · จุดไฟ · ท่อร้อยสาย · สาย
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/finance`)}
              onClick={() => go(`/projects/${projectId}/finance`)}
            >
              งานการเงิน
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/progress`)}
              onClick={() => go(`/projects/${projectId}/progress`)}
            >
              หน้างาน
            </button>

            <button
              type="button"
              className={linkClass(`/projects/${projectId}/site`)}
              onClick={() => go(`/projects/${projectId}/site`)}
            >
              ควบคุมหน้างาน
            </button>
          </>
        ) : null}

        {isAdmin ? (
          <>
            <p className="mb-1 mt-4 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              จัดการระบบ (แพลตฟอร์ม)
            </p>
            <button
              type="button"
              className={linkClass("/admin")}
              onClick={() => go("/admin")}
            >
              สมาชิก · บริษัท
            </button>
            <button
              type="button"
              className={linkClass("/admin/items")}
              onClick={() => go("/admin/items")}
            >
              Master วัสดุกลาง
            </button>
            <button
              type="button"
              className={linkClass("/admin/standards")}
              onClick={() => go("/admin/standards")}
            >
              Master มาตรฐานกลาง
            </button>
            <button
              type="button"
              className={linkClass("/org-master")}
              onClick={() => go("/org-master")}
            >
              คลังวัสดุบริษัท
            </button>
          </>
        ) : null}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          onClick={async () => {
            const supabase = createClient();
                        await supabase.auth.signOut();
            const sales =
              process.env.NEXT_PUBLIC_SALES_URL ||
              "https://scc-web-one.vercel.app";
            window.location.href = sales;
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
        <Button
          size="sm"
          variant="outline"
          className="border-slate-700 bg-slate-900 text-slate-200"
          onClick={() => setOpen(true)}
        >
          เมนู
        </Button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 shadow-2xl shadow-black/50">
            {SidebarBody}
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setOpen(false)}
            onKeyDown={() => setOpen(false)}
            role="button"
            tabIndex={0}
          />
        </div>
      ) : null}

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-800 lg:flex lg:flex-col">
        {SidebarBody}
      </aside>
    </>
  );
}
