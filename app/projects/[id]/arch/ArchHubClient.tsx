"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { ARCH_NAV } from "./arch-types";

type Props = {
  projectId: string;
  /** base path เช่น /projects/[id]/arch */
  basePath?: string;
};

type Accent = {
  accent: string;
  glow: string;
  border: string;
  bar: string;
  icon: "door" | "window" | "wall" | "floor" | "ceiling" | "stair" | "finish" | "default";
};

/** สี/ไอคอนตาม key ของ ARCH_NAV — ถ้า key ไม่ตรงจะใช้ default */
const ACCENT_BY_KEY: Record<string, Accent> = {
  door: {
    accent: "text-sky-200",
    glow: "bg-sky-500/20",
    border: "border-sky-500/25",
    bar: "from-sky-400 to-sky-600",
    icon: "door",
  },
  doors: {
    accent: "text-sky-200",
    glow: "bg-sky-500/20",
    border: "border-sky-500/25",
    bar: "from-sky-400 to-sky-600",
    icon: "door",
  },
  window: {
    accent: "text-cyan-200",
    glow: "bg-cyan-500/20",
    border: "border-cyan-500/25",
    bar: "from-cyan-400 to-cyan-600",
    icon: "window",
  },
  windows: {
    accent: "text-cyan-200",
    glow: "bg-cyan-500/20",
    border: "border-cyan-500/25",
    bar: "from-cyan-400 to-cyan-600",
    icon: "window",
  },
  wall: {
    accent: "text-violet-200",
    glow: "bg-violet-500/20",
    border: "border-violet-500/25",
    bar: "from-violet-400 to-violet-600",
    icon: "wall",
  },
  walls: {
    accent: "text-violet-200",
    glow: "bg-violet-500/20",
    border: "border-violet-500/25",
    bar: "from-violet-400 to-violet-600",
    icon: "wall",
  },
  floor: {
    accent: "text-emerald-200",
    glow: "bg-emerald-500/20",
    border: "border-emerald-500/25",
    bar: "from-emerald-400 to-emerald-600",
    icon: "floor",
  },
  slab: {
    accent: "text-emerald-200",
    glow: "bg-emerald-500/20",
    border: "border-emerald-500/25",
    bar: "from-emerald-400 to-emerald-600",
    icon: "floor",
  },
  ceiling: {
    accent: "text-indigo-200",
    glow: "bg-indigo-500/20",
    border: "border-indigo-500/25",
    bar: "from-indigo-400 to-indigo-600",
    icon: "ceiling",
  },
  stair: {
    accent: "text-amber-200",
    glow: "bg-amber-500/20",
    border: "border-amber-500/25",
    bar: "from-amber-400 to-amber-600",
    icon: "stair",
  },
  stairs: {
    accent: "text-amber-200",
    glow: "bg-amber-500/20",
    border: "border-amber-500/25",
    bar: "from-amber-400 to-amber-600",
    icon: "stair",
  },
  finish: {
    accent: "text-rose-200",
    glow: "bg-rose-500/20",
    border: "border-rose-500/25",
    bar: "from-rose-400 to-rose-600",
    icon: "finish",
  },
  finishing: {
    accent: "text-rose-200",
    glow: "bg-rose-500/20",
    border: "border-rose-500/25",
    bar: "from-rose-400 to-rose-600",
    icon: "finish",
  },
  decoration: {
    accent: "text-rose-200",
    glow: "bg-rose-500/20",
    border: "border-rose-500/25",
    bar: "from-rose-400 to-rose-600",
    icon: "finish",
  },
};

const DEFAULT_ACCENT: Accent = {
  accent: "text-slate-200",
  glow: "bg-slate-500/15",
  border: "border-slate-600/40",
  bar: "from-slate-400 to-slate-600",
  icon: "default",
};

function pickAccent(key: string): Accent {
  const k = (key || "").toLowerCase();
  if (ACCENT_BY_KEY[k]) return ACCENT_BY_KEY[k];
  // heuristic จากชื่อ key
  if (k.includes("door") || k.includes("ประตู")) return ACCENT_BY_KEY.door;
  if (k.includes("window") || k.includes("หน้าต่าง")) return ACCENT_BY_KEY.window;
  if (k.includes("wall") || k.includes("ผนัง")) return ACCENT_BY_KEY.wall;
  if (k.includes("floor") || k.includes("พื้น") || k.includes("slab"))
    return ACCENT_BY_KEY.floor;
  if (k.includes("ceil") || k.includes("ฝ้า")) return ACCENT_BY_KEY.ceiling;
  if (k.includes("stair") || k.includes("บันได")) return ACCENT_BY_KEY.stair;
  if (k.includes("finish") || k.includes("ตกแต่ง")) return ACCENT_BY_KEY.finish;
  return DEFAULT_ACCENT;
}

function ArchIcon({ type }: { type: Accent["icon"] }) {
  const cls = "h-6 w-6";
  switch (type) {
    case "door":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M6 20V4h10v16M6 20h12M14 12h.01" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "window":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="4" y="5" width="16" height="14" rx="1" />
          <path d="M12 5v14M4 12h16" strokeLinecap="round" />
        </svg>
      );
    case "wall":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M3 7h18M3 12h18M3 17h18M8 7v10M16 7v10" strokeLinecap="round" />
        </svg>
      );
    case "floor":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="4" y="8" width="16" height="8" rx="1" />
          <path d="M4 12h16" strokeLinecap="round" />
        </svg>
      );
    case "ceiling":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 16h16M6 16V9h12v7M9 9V6h6v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "stair":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 18h4v-4h4v-4h4V6h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "finish":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3zM5 19h14" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <path d="M9 12h6" strokeLinecap="round" />
        </svg>
      );
  }
}

export default function ArchHubClient({ projectId, basePath }: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [projectName, setProjectName] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }
      const { data: project } = await supabase
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .single();
      if (project?.name) setProjectName(project.name);

      const { data: els } = await supabase
        .from("project_structure_elements")
        .select("id, name, category")
        .eq("project_id", projectId)
        .eq("category", "arch");

      setCounts({
        all: (els || []).length,
      });
      setLoading(false);
    })();
  }, [projectId, router]);

  const moduleCount = useMemo(() => ARCH_NAV.length, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm text-slate-400">กำลังโหลดงานสถาปัตยกรรม...</p>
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
                งานสถาปัตยกรรม
              </h1>
              <p className="text-xs text-slate-500">{projectName || "โปรเจกต์"}</p>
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

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-6 shadow-2xl shadow-black/30">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl" />

          <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400/80">
                Architecture takeoff
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                เลือกหมวดเพื่อถอดปริมาณ
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                ประตู–หน้าต่าง เป็นต้นทางช่องเปิด → ผนังหักพื้นที่อัตโนมัติ · พื้น / ฝ้า /
                บันได ดึงจากโครงสร้างได้หรือกรอกเอง · สรุปส่ง BOQ หมวด arch
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  {moduleCount} โมดูล
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  ซิงก์ BOQ
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  elements: {counts.all ?? 0}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 px-3 py-3">
                <p className="text-[10px] text-sky-300/90">โมดูล</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                  {moduleCount}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3">
                <p className="text-[10px] text-emerald-400/80">รายการที่บันทึก</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-100">
                  {counts.all ?? 0}
                </p>
              </div>
              <div className="rounded-2xl border border-violet-500/20 bg-violet-500/10 px-3 py-3">
                <p className="text-[10px] text-violet-300/90">หมวด</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-violet-100">
                  arch
                </p>
              </div>
            </div>
          </div>

          {/* ลำดับที่แนะนำ — แถบสั้น */}
          <div className="relative mt-6 rounded-2xl border border-slate-800/80 bg-slate-950/40 px-4 py-3">
            <p className="mb-2 text-[11px] font-medium text-slate-400">
              ลำดับที่แนะนำ
            </p>
            <ol className="grid gap-1.5 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-5">
              <li className="flex gap-2">
                <span className="font-semibold text-sky-400">1</span>
                กรอกประตู · หน้าต่าง
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-sky-400">2</span>
                กรอกผนัง → หักช่องเปิด
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-sky-400">3</span>
                พื้น & ฝ้า / บันได
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-sky-400">4</span>
                งานตกแต่ง
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-sky-400">5</span>
                ตรวจสรุป · ดู BOQ
              </li>
            </ol>
          </div>
        </section>

        {/* Category grid — สไตล์เดียวกับโครงสร้าง */}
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
            {ARCH_NAV.map((item) => {
              const a = pickAccent(item.key);
              return (
                <Link
                  key={item.key}
                  href={`${base}/${item.href}`}
                  className={`group relative overflow-hidden rounded-2xl border p-4 text-left shadow-lg shadow-black/20 transition ${a.border} bg-slate-900/70 hover:-translate-y-0.5 hover:bg-slate-900 hover:shadow-xl`}
                >
                  <div
                    className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full ${a.glow} blur-2xl transition group-hover:opacity-100`}
                  />

                  <div className="relative flex items-start justify-between gap-3">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/70 ${a.accent}`}
                    >
                      <ArchIcon type={a.icon} />
                    </div>
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                      เปิดใช้
                    </span>
                  </div>

                  <div className="relative mt-3">
                    <p className={`text-base font-semibold ${a.accent}`}>
                      {item.title}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {item.desc}
                    </p>
                  </div>

                  <div className="relative mt-4 flex items-center justify-between">
                    <div
                      className={`h-1 w-16 rounded-full bg-gradient-to-r ${a.bar} opacity-80`}
                    />
                    <span className="text-[11px] font-medium text-slate-400 transition group-hover:text-sky-300">
                      เปิด →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <p className="pb-6 text-center text-[11px] text-slate-600">
          โมดูลที่บันทึกแล้ว (elements category=arch): {counts.all ?? 0} · สรุปมูลค่าดูที่
          BOQ รวม
        </p>
      </main>
    </div>
  );
}
