"use client";

/**
 * วางทับ: components/AppSidebar.tsx (หรือ path ที่โปรเจกต์ใช้)
 * เมนูจัดกลุ่ม · พับ/ขยาย · โทนทันสมัย
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { loadUserFeatures, isFeatureAllowed, type FeatureMap } from "@/lib/features";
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
  featureKey: string;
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
    featureKey: "calc_structure",
    title: "โครงสร้าง",
    href: (id) => `/projects/${id}/structure`,
    match: (path, id) =>
      path.startsWith(`/projects/${id}/structure`) && !path.includes("/roof"),
    glow: "bg-sky-500/20",
    border: "border-sky-500/30",
    titleCls: "text-sky-200",
    bar: "from-sky-400 to-sky-600",
  },
  {
    key: "roof",
    featureKey: "calc_roof",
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
    featureKey: "calc_architecture",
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
    featureKey: "calc_sanitary",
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
    featureKey: "calc_electrical",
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

function NavItem({
  active,
  label,
  onClick,
  indent = false,
  locked = false,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  indent?: boolean;
  locked?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={locked}
      title={locked ? "แพ็กเกจของคุณยังไม่เปิดฟีเจอร์นี้" : undefined}
      className={`w-full rounded-xl text-left text-[13px] transition ${
        indent ? "px-3 py-1.5 pl-3.5" : "px-3 py-2"
      } ${
        locked
          ? "text-slate-600 cursor-not-allowed opacity-50"
          : active
            ? "bg-sky-500/20 text-white shadow-sm shadow-sky-950/30 ring-1 ring-sky-500/30"
            : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
      }`}
    >
      {label}
      {locked ? <span className="ml-1 text-[10px] text-slate-600">ล็อก</span> : null}
    </button>
  );
}

function NavGroup({
  id,
  title,
  open,
  onToggle,
  active,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02]">
      <button
        type="button"
        onClick={onToggle}
        className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left text-[13px] font-medium transition ${
          active
            ? "text-white"
            : "text-slate-300 hover:bg-white/[0.03] hover:text-white"
        }`}
        aria-expanded={open}
        aria-controls={`nav-group-${id}`}
      >
        <span>{title}</span>
        <span
          className={`text-[10px] text-slate-500 transition ${
            open ? "rotate-180" : ""
          }`}
        >
          ▾
        </span>
      </button>
      {open && (
        <div
          id={`nav-group-${id}`}
          className="space-y-0.5 border-t border-white/[0.05] px-1.5 pb-2 pt-1"
        >
          {children}
        </div>
      )}
    </div>
  );
}

export default function AppSidebar({ projectId, projectName }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const [kpi, setKpi] = useState<KpiSnapshot>(emptySnapshot());
  const [groups, setGroups] = useState<Record<string, boolean>>({
    structure: false,
    arch: false,
    mep: false,
    site: true,
    admin: false,
  });
  const [feat, setFeat] = useState<FeatureMap | null>(null);
  const featOk = (key: string) =>
    feat == null || isFeatureAllowed(feat, key);
  const goFeat = (key: string, href: string) => {
    if (!featOk(key)) return;
    go(href);
  };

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
      try {
        const { features } = await loadUserFeatures(user.id);
        setFeat(features);
      } catch {
        setFeat({});
      }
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

  // auto-expand group ตาม path
  useEffect(() => {
    if (!projectId) return;
    const p = pathname;
    setGroups((g) => ({
      ...g,
      structure:
        p.includes("/structure") || p.includes("/roof")
          ? true
          : g.structure,
      arch: p.includes("/arch") ? true : g.arch,
      mep:
        p.includes("/sanitary") || p.includes("/electrical") ? true : g.mep,
      site:
        p.includes("/site") ||
        p.includes("/finance") ||
        p.includes("/docs") ||
        p.includes("/progress")
          ? true
          : g.site,
      admin: p.startsWith("/admin") ? true : g.admin,
    }));
  }, [pathname, projectId]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const toggle = (key: string) =>
    setGroups((g) => ({ ...g, [key]: !g[key] }));

  const maxMajor = Math.max(
    ...MAJOR_CARDS.map((c) => kpi[c.key]?.total || 0),
    1
  );

  const structureLinks = useMemo(() => {
    if (!projectId) return [];
    const base = `/projects/${projectId}`;
    return [
      { href: `${base}/structure`, label: "ภาพรวมโครงสร้าง" },
      { href: `${base}/structure/footing`, label: "ฐานราก" },
      { href: `${base}/structure/pedestal`, label: "เสาตอม่อ" },
      { href: `${base}/structure/beam`, label: "คาน" },
      { href: `${base}/structure/column`, label: "เสา" },
      { href: `${base}/structure/slab`, label: "พื้น" },
      { href: `${base}/structure/stair`, label: "บันได" },
      { href: `${base}/roof`, label: "หลังคา" },
    ];
  }, [projectId]);

  const archLinks = useMemo(() => {
    if (!projectId) return [];
    const base = `/projects/${projectId}/arch`;
    return [
      { href: base, label: "ภาพรวมสถาปัตย์" },
      { href: `${base}/openings`, label: "ประตู · หน้าต่าง" },
      { href: `${base}/walls`, label: "ผนัง" },
      { href: `${base}/floor-ceiling`, label: "พื้น & ฝ้า" },
      { href: `${base}/stairs`, label: "บันได (สถาปัตย์)" },
    ];
  }, [projectId]);

  const SidebarBody = (
    <div className="flex h-full flex-col bg-[#070b14] text-slate-100">
      {/* Brand */}
      <div className="relative overflow-hidden border-b border-white/[0.06] bg-gradient-to-br from-slate-900/90 to-[#070b14] p-4">
        <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-sky-500/15 blur-2xl" />
        <div className="relative flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 text-[10px] font-bold tracking-wide text-white shadow-lg shadow-sky-500/25 ring-1 ring-white/20">
            SCC
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-white">
              Smart Cost Code
            </p>
            {projectName ? (
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {projectName}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-600">
                เลือกโปรเจกต์เพื่อเริ่ม
              </p>
            )}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto p-3">
        {/* ทั่วไป */}
        <div className="space-y-0.5">
          <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
            ทั่วไป
          </p>
          <NavItem
            active={pathname === "/"}
            label="หน้าแรก / โปรเจกต์"
            onClick={() => go("/")}
          />
          <NavItem
            active={isActive("/org-master")}
            label="คลังวัสดุบริษัท"
            locked={!featOk("org_master")}
            onClick={() => goFeat("org_master", "/org-master")}
          />
          <NavItem
            active={isActive("/org-master-std")}
            label="ออกแบบต้นทุนบริษัท"
            locked={!featOk("org_master_std")}
            onClick={() => goFeat("org_master_std", "/org-master-std")}
          />
          <NavItem
            active={isActive("/guide")}
            label="ลำดับการใช้งาน"
            onClick={() => go("/guide")}
          />
          <NavItem
            active={isActive("/org-overview")}
            label="ภาพรวมบริษัท"
            locked={!featOk("org_overview")}
            onClick={() => goFeat("org_overview", "/org-overview")}
          />
          <NavItem
            active={isActive("/attendance")}
            label="เข้างานวันนี้"
            locked={!featOk("attendance")}
            onClick={() => goFeat("attendance", "/attendance")}
          />
          <NavItem
            active={isActive("/my-tasks")}
            label="งานของฉัน"
            locked={!featOk("my_tasks")}
            onClick={() => goFeat("my_tasks", "/my-tasks")}
          />
        </div>

        {projectId ? (
          <>
            {/* โปรเจกต์นี้ */}
            <div className="space-y-0.5">
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
                โปรเจกต์นี้
              </p>
              <NavItem
                active={
                  pathname === `/projects/${projectId}` ||
                  pathname === `/projects/${projectId}/`
                }
                label="ภาพรวมโปรเจกต์"
                onClick={() => go(`/projects/${projectId}`)}
              />
              <NavItem
                active={isActive(`/projects/${projectId}/boq`)}
                label="BOQ รวม"
                locked={!featOk("boq_view")}
                onClick={() => goFeat("boq_view", `/projects/${projectId}/boq`)}
              />
            </div>

            {/* KPI */}
            <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-br from-white/[0.04] to-transparent p-2.5 shadow-inner shadow-black/20">
              <div className="mb-2 flex items-center justify-between px-1">
                <div>
                  <p className="text-[11px] font-semibold text-slate-200">
                    มูลค่าตามหมวด
                  </p>
                  <p className="text-[9px] text-slate-600">จาก BOQ · วัสดุ+แรง</p>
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
                      onClick={() => goFeat(card.featureKey, card.href(projectId))}
                      className={`relative w-full overflow-hidden rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? `${card.border} bg-slate-900/80 shadow-md`
                          : "border-white/[0.05] bg-black/20 hover:border-white/10 hover:bg-white/[0.04]"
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
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-800/80">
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

            {/* กลุ่มงานย่อย */}
            <div className="space-y-2">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
                งานประมาณราคา
              </p>

              <NavGroup
                id="structure"
                title="โครงสร้าง · หลังคา"
                open={!!groups.structure}
                onToggle={() => toggle("structure")}
                active={
                  pathname.includes("/structure") || pathname.includes("/roof")
                }
              >
                {structureLinks.map((l) => (
                  <NavItem
                    key={l.href}
                    indent
                    active={isActive(l.href)}
                    label={l.label}
                    onClick={() => go(l.href)}
                  />
                ))}
              </NavGroup>

              <NavGroup
                id="arch"
                title="สถาปัตยกรรม"
                open={!!groups.arch}
                onToggle={() => toggle("arch")}
                active={pathname.includes("/arch")}
              >
                {archLinks.map((l) => (
                  <NavItem
                    key={l.href}
                    indent
                    active={isActive(l.href)}
                    label={l.label}
                    onClick={() => go(l.href)}
                  />
                ))}
              </NavGroup>

              <NavGroup
                id="mep"
                title="สุขาภิบาล · ไฟฟ้า"
                open={!!groups.mep}
                onToggle={() => toggle("mep")}
                active={
                  pathname.includes("/sanitary") ||
                  pathname.includes("/electrical")
                }
              >
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/sanitary`)}
                  label="สุขาภิบาล (ท่อ · ประปา · สุขภัณฑ์)"
                  onClick={() => goFeat("calc_sanitary", `/projects/${projectId}/sanitary`)}
                />
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/electrical`)}
                  label="ไฟฟ้า (จุดไฟ · ท่อ · สาย)"
                  onClick={() => goFeat("calc_electrical", `/projects/${projectId}/electrical`)}
                />
              </NavGroup>

              <NavGroup
                id="site"
                title="คุมไซต์ · การเงิน · เอกสาร"
                open={!!groups.site}
                onToggle={() => toggle("site")}
                active={
                  pathname.includes("/site") ||
                  pathname.includes("/finance") ||
                  pathname.includes("/docs") ||
                  pathname.includes("/progress")
                }
              >
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/site`)}
                  label="ควบคุมหน้างาน"
                  locked={!featOk("site_ops")}
                  onClick={() => goFeat("site_ops", `/projects/${projectId}/site`)}
                />
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/finance`)}
                  label="งานการเงิน"
                  locked={!featOk("site_finance")}
                  onClick={() => goFeat("site_finance", `/projects/${projectId}/finance`)}
                />
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/docs`)}
                  label="เอกสารโครงการ"
                  locked={!featOk("project_docs")}
                  onClick={() => goFeat("project_docs", `/projects/${projectId}/docs`)}
                />
                <NavItem
                  indent
                  active={isActive(`/projects/${projectId}/progress`)}
                  label="หน้างาน (progress)"
                  locked={!featOk("site_progress")}
                  onClick={() => goFeat("site_progress", `/projects/${projectId}/progress`)}
                />
              </NavGroup>
            </div>
          </>
        ) : null}

        {isAdmin ? (
          <NavGroup
            id="admin"
            title="จัดการระบบ (แพลตฟอร์ม)"
            open={!!groups.admin}
            onToggle={() => toggle("admin")}
            active={pathname.startsWith("/admin")}
          >
            <NavItem
              indent
              active={pathname === "/admin"}
              label="สมาชิก · บริษัท"
              onClick={() => go("/admin")}
            />
            <NavItem
              indent
              active={isActive("/admin/items")}
              label="Master วัสดุกลาง"
              onClick={() => go("/admin/items")}
            />
            <NavItem
              indent
              active={isActive("/admin/standards")}
              label="Master มาตรฐานกลาง"
              onClick={() => go("/admin/standards")}
            />
            <NavItem
              indent
              active={isActive("/org-master")}
              label="คลังวัสดุบริษัท"
              onClick={() => goFeat("org_master", "/org-master")}
            />
          </NavGroup>
        ) : null}
      </nav>

      <div className="border-t border-white/[0.06] p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full rounded-xl border-white/10 bg-white/[0.03] text-slate-300 hover:bg-rose-500/10 hover:text-rose-200 hover:border-rose-500/30"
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
          className="rounded-full border-white/10 bg-[#070b14]/90 text-slate-200 backdrop-blur"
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
            className="flex-1 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            onKeyDown={() => setOpen(false)}
            role="button"
            tabIndex={0}
          />
        </div>
      ) : null}

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/[0.06] lg:flex lg:flex-col">
        {SidebarBody}
      </aside>
    </>
  );
}
