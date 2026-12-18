"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Project = {
  id: string;
  name: string;
  client_name: string | null;
  location: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
};

type KpiSnap = {
  structure?: { mat: number; lab: number; total: number };
  arch?: { mat: number; lab: number; total: number };
  electrical?: { mat: number; lab: number; total: number };
  sanitary?: { mat: number; lab: number; total: number };
  grand?: number;
};

type ModuleCard = {
  key: string;
  name: string;
  nameEn: string;
  desc: string;
  path: string;
  ready: boolean;
  accent: string;
  glow: string;
  border: string;
  bar: string;
  icon: "structure" | "roof" | "arch" | "elec" | "san" | "boq" | "soon";
};

const MODULES: ModuleCard[] = [
  {
    key: "structure",
    name: "งานโครงสร้าง",
    nameEn: "Structure",
    desc: "ฐานราก · เสา · คาน · พื้น · บันได — ถอดปริมาณส่ง BOQ",
    path: "structure",
    ready: true,
    accent: "text-sky-200",
    glow: "bg-sky-500/20",
    border: "border-sky-500/25",
    bar: "from-sky-400 to-sky-600",
    icon: "structure",
  },
  {
    key: "roof",
    name: "งานหลังคา",
    nameEn: "Roof",
    desc: "โครงหลังคา · วัสดุมุง · งานประกอบ",
    path: "roof",
    ready: true,
    accent: "text-cyan-200",
    glow: "bg-cyan-500/20",
    border: "border-cyan-500/25",
    bar: "from-cyan-400 to-cyan-600",
    icon: "roof",
  },
  {
    key: "arch",
    name: "งานสถาปัตยกรรม",
    nameEn: "Architecture",
    desc: "ประตู–หน้าต่าง · ผนัง · พื้น&ฝ้า · บันได",
    path: "arch",
    ready: true,
    accent: "text-violet-200",
    glow: "bg-violet-500/20",
    border: "border-violet-500/25",
    bar: "from-violet-400 to-violet-600",
    icon: "arch",
  },
  {
    key: "electrical",
    name: "งานไฟฟ้า",
    nameEn: "Electrical",
    desc: "จุดไฟ · ท่อร้อยสาย · สาย · ตู้เมน",
    path: "electrical",
    ready: true,
    accent: "text-amber-200",
    glow: "bg-amber-500/20",
    border: "border-amber-500/25",
    bar: "from-amber-400 to-amber-600",
    icon: "elec",
  },
  {
    key: "sanitary",
    name: "งานประปา–สุขาภิบาล",
    nameEn: "Sanitary",
    desc: "สุขภัณฑ์ · ท่อน้ำดี/เสีย · ข้อต่อ · ดิ่ง",
    path: "sanitary",
    ready: true,
    accent: "text-emerald-200",
    glow: "bg-emerald-500/20",
    border: "border-emerald-500/25",
    bar: "from-emerald-400 to-emerald-600",
    icon: "san",
  },
  {
    key: "boq",
    name: "สรุป BOQ",
    nameEn: "Bill of Quantities",
    desc: "รวมทุกหมวด · วัสดุ · ค่าแรง · ส่งออก",
    path: "boq",
    ready: true,
    accent: "text-rose-200",
    glow: "bg-rose-500/20",
    border: "border-rose-500/30",
    bar: "from-rose-400 to-rose-600",
    icon: "boq",
  },
];

const ROADMAP = [
  {
    title: "Cash Flow & งวดงาน",
    desc: "วางแผนเบิกงวดจาก BOQ · เงินสดที่ต้องเรียก · วันสั่งของเข้าไซต์",
    tag: "การเงิน",
  },
  {
    title: "ความคืบหน้าโปรเจกต์",
    desc: "ติดตาม % งานจริง เทียบ BOQ · รายงานสถานะแบบเรียลไทม์",
    tag: "Progress",
  },
  {
    title: "ควบคุมเบิกจ่ายวัสดุ",
    desc: "เทียบเบิกใช้กับ BOQ · เก็บบิล/สลิป · กำไร–ขาดทุนสด",
    tag: "Cost control",
  },
  {
    title: "สต็อกเครื่องมือ · ไซต์",
    desc: "นำเข้า · เบิก · คืน · ค่าเดินทาง · น้ำมัน · ของเสียหน้างาน",
    tag: "Inventory",
  },
  {
    title: "แรงงาน & Work log",
    desc: "บันทึกงานตรง BOQ · ค่าแรงต่องวด · รายงานไลน์ผู้เกี่ยวข้อง",
    tag: "Labor",
  },
  {
    title: "เอกสาร · สัญญา · รูป",
    desc: "สัญญา · แบบ · แก้แบบ · ภาพส่งงาน ประมวลผลท้ายโปรเจกต์",
    tag: "Docs",
  },
  {
    title: "คลัง Master แยกบริษัท",
    desc: "สมาชิกกำหนดวัสดุขององค์กรเอง · ส่วนกลางแก้ได้เฉพาะแอดมิน",
    tag: "Master",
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
    return (n / 1_000).toLocaleString("th-TH", { maximumFractionDigits: 1 }) + "k";
  return n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
}

function ModuleIcon({ type }: { type: ModuleCard["icon"] }) {
  const cls = "h-6 w-6";
  switch (type) {
    case "structure":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 18h16M6 18V10h12v8M9 10V7h6v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "roof":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M3 12l9-8 9 8M5 10v10h14V10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "arch":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 20V10l8-6 8 6v10M9 20v-6h6v6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "elec":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "san":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M12 3v6M8 9h8M7 9v3a5 5 0 0010 0V9M9 21h6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "boq":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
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

export default function ProjectClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [kpi, setKpi] = useState<KpiSnap>({});

  useEffect(() => {
    const loadProject = async () => {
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
        .select("*")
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
        if (raw) setKpi(JSON.parse(raw) as KpiSnap);
      } catch {
        /* ignore */
      }
    };

    void loadProject();
  }, [projectId, router]);

  const totals = useMemo(() => {
    const s = kpi.structure?.total || 0;
    const a = kpi.arch?.total || 0;
    const e = kpi.electrical?.total || 0;
    const san = kpi.sanitary?.total || 0;
    const mat =
      (kpi.structure?.mat || 0) +
      (kpi.arch?.mat || 0) +
      (kpi.electrical?.mat || 0) +
      (kpi.sanitary?.mat || 0);
    const lab =
      (kpi.structure?.lab || 0) +
      (kpi.arch?.lab || 0) +
      (kpi.electrical?.lab || 0) +
      (kpi.sanitary?.lab || 0);
    const grand = kpi.grand || s + a + e + san || mat + lab;
    return { mat, lab, grand, modules: MODULES.filter((m) => m.ready).length };
  }, [kpi]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm text-slate-400">กำลังโหลดโปรเจกต์...</p>
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 pl-16 lg:pl-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
              onClick={() => router.push("/")}
            >
              ← โปรเจกต์ทั้งหมด
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-sky-300">
                  SCC
                </span>
                <h1 className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-lg font-semibold text-transparent">
                  {project.name}
                </h1>
              </div>
              <p className="text-xs text-slate-500">
                {project.client_name || "ไม่ระบุลูกค้า"}
                {project.location ? ` · ${project.location}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              onClick={() => router.push(`/projects/${projectId}/boq`)}
            >
              เปิด BOQ
            </Button>
            <Button
              size="sm"
              className="bg-sky-600 text-white shadow-lg shadow-sky-900/30 hover:bg-sky-500"
              onClick={() => router.push(`/projects/${projectId}/structure`)}
            >
              เริ่มถอดปริมาณ
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-6 shadow-2xl shadow-black/30">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/4 h-48 w-48 rounded-full bg-violet-500/10 blur-3xl" />
          <div className="pointer-events-none absolute right-1/3 top-1/2 h-32 w-32 rounded-full bg-emerald-500/10 blur-3xl" />

          <div className="relative grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400/90">
                Smart Cost Code · SCC App
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                ศูนย์ควบคุมประมาณราคา
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                ถอดปริมาณโครงสร้าง สถาปัตย์ ไฟฟ้า สุขาภิบาล แล้วส่งเข้า BOQ รวม
                — พื้นฐานสำหรับ Cash Flow ควบคุมต้นทุน และติดตามไซต์งานในอนาคต
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  {totals.modules} โมดูลพร้อมใช้
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  ซิงก์ BOQ
                </span>
                <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-[11px] text-sky-300">
                  Professional takeoff
                </span>
              </div>
            </div>

            {/* KPI */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3">
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3">
                <p className="text-[10px] text-emerald-400/80">ค่าวัสดุ (ประมาณ)</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-100">
                  {fmt(totals.mat)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-3 py-3">
                <p className="text-[10px] text-amber-400/80">ค่าแรง (ประมาณ)</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-amber-100">
                  {fmt(totals.lab)}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-3 py-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] text-sky-300/90">มูลค่ารวมจาก snapshot BOQ</p>
                  <span className="text-[10px] text-slate-500">อัปเดตเมื่อเปิด BOQ</span>
                </div>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                  {fmt(totals.grand)}
                </p>
                {/* mini bar */}
                <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-700"
                    style={{
                      width: `${
                        totals.grand > 0
                          ? Math.max(8, Math.round((totals.mat / totals.grand) * 100))
                          : 0
                      }%`,
                    }}
                  />
                  <div
                    className="bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-700"
                    style={{
                      width: `${
                        totals.grand > 0
                          ? Math.max(8, Math.round((totals.lab / totals.grand) * 100))
                          : 0
                      }%`,
                    }}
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
            </div>
          </div>
        </section>

        {/* Project meta */}
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">ลูกค้า</p>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {project.client_name || "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">สถานที่</p>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {project.location || "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">สร้างเมื่อ</p>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {new Date(project.created_at).toLocaleDateString("th-TH", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </p>
          </div>
        </section>

        {project.description && (
          <p className="rounded-2xl border border-slate-800/60 bg-slate-900/40 px-4 py-3 text-sm text-slate-400">
            {project.description}
          </p>
        )}

        {/* Modules */}
        <section>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="text-sm font-semibold text-white">หมวดงานประมาณราคา</p>
              <p className="text-[11px] text-slate-500">
                เลือกหมวดเพื่อถอดปริมาณ — ข้อมูลไหลเข้า BOQ อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <button
                key={m.key}
                type="button"
                disabled={!m.ready}
                onClick={() => {
                  if (!m.ready) return;
                  router.push(`/projects/${projectId}/${m.path}`);
                }}
                className={`group relative overflow-hidden rounded-2xl border p-4 text-left shadow-lg shadow-black/20 transition ${
                  m.ready
                    ? `${m.border} bg-slate-900/70 hover:-translate-y-0.5 hover:bg-slate-900 hover:shadow-xl`
                    : "cursor-not-allowed border-slate-800/50 bg-slate-900/40 opacity-55"
                }`}
              >
                <div
                  className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full ${m.glow} blur-2xl`}
                />
                <div className="relative flex items-start justify-between gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/70 ${m.accent}`}
                  >
                    <ModuleIcon type={m.icon} />
                  </div>
                  {m.ready ? (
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
                  <p className={`text-base font-semibold ${m.accent}`}>{m.name}</p>
                  <p className="text-[11px] text-slate-500">{m.nameEn}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{m.desc}</p>
                </div>
                <div className="relative mt-4 flex items-center justify-between">
                  <div className={`h-1 w-16 rounded-full bg-gradient-to-r ${m.bar} opacity-80`} />
                  {m.ready && (
                    <span className="text-[11px] font-medium text-slate-400 transition group-hover:text-sky-300">
                      เปิด →
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Roadmap */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-900/50 p-6">
          <div className="pointer-events-none absolute -right-10 top-0 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl" />
          <div className="relative mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300/80">
                Roadmap
              </p>
              <h3 className="text-lg font-semibold text-white">
                ฟีเจอร์ถัดไป · จาก BOQ สู่ไซต์งานจริง
              </h3>
              <p className="mt-1 max-w-2xl text-xs text-slate-500">
                เมื่อมี BOQ ครบ จะต่อยอดเป็นระบบบริหารเงิน วัสดุ แรงงาน
                และรายงานหน้างานแบบมืออาชีพ
              </p>
            </div>
          </div>
          <div className="relative grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROADMAP.map((r) => (
              <div
                key={r.title}
                className="rounded-2xl border border-slate-800/80 bg-slate-950/50 p-4 transition hover:border-slate-700"
              >
                <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                  {r.tag}
                </span>
                <p className="mt-2 text-sm font-medium text-slate-100">{r.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{r.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="pb-8 text-center text-[11px] text-slate-600">
          Smart Cost Code (SCC) · ตัวเลข KPI จาก snapshot BOQ ล่าสุด · เปิดหน้า BOQ
          เพื่อรีเฟรชมูลค่า
        </p>
      </main>
    </div>
  );
}
