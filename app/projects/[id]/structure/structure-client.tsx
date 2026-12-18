"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Project = { id: string; name: string };

type Cat = {
  key: string;
  name: string;
  nameEn: string;
  href: string;
  ready: boolean;
  desc: string;
  /** simple path icon */
  icon: "footing" | "pedestal" | "beam" | "column" | "slab" | "stair" | "machine";
  accent: string;
  glow: string;
  border: string;
  bar: string;
};

const CATEGORIES: Cat[] = [
  {
    key: "footing",
    name: "ฐานราก",
    nameEn: "Footing",
    href: "footing",
    ready: true,
    desc: "ถอดปริมาณฐานราก · คอนกรีต เหล็ก แบบ",
    icon: "footing",
    accent: "text-sky-200",
    glow: "bg-sky-500/20",
    border: "border-sky-500/25",
    bar: "from-sky-400 to-sky-600",
  },
  {
    key: "pedestal",
    name: "เสาตอม่อ",
    nameEn: "Pedestal",
    href: "pedestal",
    ready: true,
    desc: "ตอม่อรับเสา · ปริมาณวัสดุและค่าแรง",
    icon: "pedestal",
    accent: "text-cyan-200",
    glow: "bg-cyan-500/20",
    border: "border-cyan-500/25",
    bar: "from-cyan-400 to-cyan-600",
  },
  {
    key: "beam",
    name: "คาน",
    nameEn: "Beam",
    href: "beam",
    ready: true,
    desc: "คานชั้นต่าง ๆ · เหล็กเสริม แบบหล่อ",
    icon: "beam",
    accent: "text-violet-200",
    glow: "bg-violet-500/20",
    border: "border-violet-500/25",
    bar: "from-violet-400 to-violet-600",
  },
  {
    key: "column",
    name: "เสา",
    nameEn: "Column",
    href: "column",
    ready: true,
    desc: "เสาโครงสร้าง · หน้าตัดและเหล็กยืน",
    icon: "column",
    accent: "text-indigo-200",
    glow: "bg-indigo-500/20",
    border: "border-indigo-500/25",
    bar: "from-indigo-400 to-indigo-600",
  },
  {
    key: "floor",
    name: "พื้น",
    nameEn: "Slab",
    href: "slab",
    ready: true,
    desc: "พื้นคอนกรีต · แผ่นพื้นและคานซอย",
    icon: "slab",
    accent: "text-emerald-200",
    glow: "bg-emerald-500/20",
    border: "border-emerald-500/25",
    bar: "from-emerald-400 to-emerald-600",
  },
  {
    key: "stair",
    name: "บันได",
    nameEn: "Stairs",
    href: "stair",
    ready: true,
    desc: "บันไดคอนกรีต · พัก ขั้น เหล็กเสริม",
    icon: "stair",
    accent: "text-amber-200",
    glow: "bg-amber-500/20",
    border: "border-amber-500/25",
    bar: "from-amber-400 to-amber-600",
  },
  {
    key: "machine",
    name: "เครื่องจักร",
    nameEn: "Machine",
    href: "machine",
    ready: false,
    desc: "งานเครื่องจักร — เปิดใช้เร็ว ๆ นี้",
    icon: "machine",
    accent: "text-slate-400",
    glow: "bg-slate-500/10",
    border: "border-slate-700/60",
    bar: "from-slate-500 to-slate-600",
  },
];

function Icon({ type }: { type: Cat["icon"] }) {
  const cls = "h-6 w-6";
  switch (type) {
    case "footing":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 18h16M6 18V10h12v8M9 10V7h6v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "pedestal":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M8 20h8M9 20V9h6v11M7 9h10M10 9V5h4v4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "beam":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M3 12h18M5 12v3h14v-3M7 8h2M11 8h2M15 8h2" strokeLinecap="round" />
        </svg>
      );
    case "column":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M8 4h8M9 4v16h6V4M7 20h10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "slab":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="4" y="8" width="16" height="8" rx="1" />
          <path d="M4 12h16" strokeLinecap="round" />
        </svg>
      );
    case "stair":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 18h4v-4h4v-4h4V6h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 5v2M12 17v2M5 12h2M17 12h2" strokeLinecap="round" />
        </svg>
      );
  }
}

type KpiBucket = { mat: number; lab: number; total: number };

function fmt(n: number) {
  if (!n || n <= 0) return "—";
  if (n >= 1_000_000)
    return (
      (n / 1_000_000).toLocaleString("th-TH", { maximumFractionDigits: 2 }) + "M"
    );
  if (n >= 10_000)
    return (n / 1_000).toLocaleString("th-TH", { maximumFractionDigits: 1 }) + "k";
  return n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
}

export default function StructureClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [structureTotal, setStructureTotal] = useState<KpiBucket>({
    mat: 0,
    lab: 0,
    total: 0,
  });

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data, error } = await supabase
        .from("projects")
        .select("id, name")
        .eq("id", projectId)
        .single();

      if (error || !data) {
        alert("ไม่พบโปรเจกต์");
        router.push("/");
        return;
      }

      setProject(data);
      setLoading(false);

      try {
        const raw = localStorage.getItem(`boq_kpi_${projectId}`);
        if (raw) {
          const snap = JSON.parse(raw) as {
            structure?: KpiBucket;
          };
          if (snap.structure) setStructureTotal(snap.structure);
        }
      } catch {
        /* ignore */
      }
    };

    void init();
  }, [projectId, router]);

  const readyCount = useMemo(
    () => CATEGORIES.filter((c) => c.ready).length,
    []
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm text-slate-400">กำลังโหลดงานโครงสร้าง...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 pl-16 lg:pl-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
              onClick={() => router.push(`/projects/${projectId}`)}
            >
              ← กลับ
            </Button>
            <div>
              <h1 className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-lg font-semibold text-transparent">
                งานโครงสร้าง
              </h1>
              <p className="text-xs text-slate-500">{project?.name}</p>
            </div>
          </div>
          <Button
            size="sm"
            className="bg-sky-600 text-white shadow-lg shadow-sky-900/30 hover:bg-sky-500"
            onClick={() => router.push(`/projects/${projectId}/boq`)}
          >
            ดู BOQ รวม
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pl-4">
        {/* Hero + KPI */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-6 shadow-2xl shadow-black/30">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl" />

          <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400/80">
                Structure takeoff
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                เลือกหมวดเพื่อถอดปริมาณ
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                ฐานราก เสา คาน พื้น บันได — กรอกข้อมูลแล้วระบบคำนวณวัสดุและค่าแรง
                ส่งต่อไปยัง BOQ รวมอัตโนมัติ
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  {readyCount} โมดูลพร้อมใช้
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  ซิงก์ BOQ
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3">
                <p className="text-[10px] text-emerald-400/80">ค่าวัสดุ</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-100">
                  {fmt(structureTotal.mat)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-3 py-3">
                <p className="text-[10px] text-amber-400/80">ค่าแรง</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-amber-100">
                  {fmt(structureTotal.lab)}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 px-3 py-3">
                <p className="text-[10px] text-sky-300/90">รวมโครงสร้าง</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                  {fmt(structureTotal.total)}
                </p>
              </div>
            </div>
          </div>

          {/* mini bar chart relative */}
          <div className="relative mt-6">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] text-slate-500">
                สัดส่วนมูลค่าโครงสร้างจาก BOQ (ถ้ามี)
              </p>
              <p className="text-[10px] text-slate-600">
                อัปเดตเมื่อเปิดหน้า BOQ
              </p>
            </div>
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-800">
              <div
                className="bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-700"
                style={{
                  width: `${
                    structureTotal.total > 0
                      ? Math.max(
                          8,
                          Math.round(
                            (structureTotal.mat / structureTotal.total) * 100
                          )
                        )
                      : 0
                  }%`,
                }}
                title="วัสดุ"
              />
              <div
                className="bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-700"
                style={{
                  width: `${
                    structureTotal.total > 0
                      ? Math.max(
                          8,
                          Math.round(
                            (structureTotal.lab / structureTotal.total) * 100
                          )
                        )
                      : 0
                  }%`,
                }}
                title="แรง"
              />
            </div>
            <div className="mt-1.5 flex gap-4 text-[10px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> วัสดุ
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> ค่าแรง
              </span>
            </div>
          </div>
        </section>

        {/* Category grid */}
        <section>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="text-sm font-semibold text-white">หมวดย่อย</p>
              <p className="text-[11px] text-slate-500">
                คลิกการ์ดเพื่อเข้าหน้าถอดปริมาณ
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                disabled={!cat.ready}
                onClick={() => {
                  if (!cat.ready) return;
                  router.push(
                    `/projects/${projectId}/structure/${cat.href}`
                  );
                }}
                className={`group relative overflow-hidden rounded-2xl border p-4 text-left shadow-lg shadow-black/20 transition ${
                  cat.ready
                    ? `${cat.border} bg-slate-900/70 hover:-translate-y-0.5 hover:bg-slate-900 hover:shadow-xl`
                    : "cursor-not-allowed border-slate-800/50 bg-slate-900/40 opacity-55"
                }`}
              >
                <div
                  className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full ${cat.glow} blur-2xl transition group-hover:opacity-100`}
                />

                <div className="relative flex items-start justify-between gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/70 ${cat.accent}`}
                  >
                    <Icon type={cat.icon} />
                  </div>
                  {cat.ready ? (
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                      พร้อมใช้
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500">
                      เร็ว ๆ นี้
                    </span>
                  )}
                </div>

                <div className="relative mt-3">
                  <p className={`text-base font-semibold ${cat.accent}`}>
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-slate-500">{cat.nameEn}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {cat.desc}
                  </p>
                </div>

                <div className="relative mt-4 flex items-center justify-between">
                  <div
                    className={`h-1 w-16 rounded-full bg-gradient-to-r ${cat.bar} opacity-80`}
                  />
                  {cat.ready && (
                    <span className="text-[11px] font-medium text-slate-400 transition group-hover:text-sky-300">
                      เปิด →
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>

        <p className="pb-6 text-center text-[11px] text-slate-600">
          ตัวเลข KPI ดึงจาก snapshot BOQ ล่าสุด · เปิด BOQ รวมเพื่อรีเฟรชมูลค่า
        </p>
      </main>
    </div>
  );
}
