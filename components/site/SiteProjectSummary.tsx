"use client";

/**
 * วางใน SiteOps แท็บภาพรวม:
 * import SiteProjectSummary from "@/components/site/SiteProjectSummary";
 * <SiteProjectSummary projectId={projectId} projectName={projectName} tasks={tasks} events={events} />
 */
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";

type Task = {
  id: string;
  title: string;
  status?: string | null;
  planned_end?: string | null;
  planned_start?: string | null;
  actual_end?: string | null;
  percent?: number | null;
  task_type?: string | null;
  work_category?: string | null;
};

type Ev = {
  id: string;
  title?: string;
  event_type?: string;
  event_date?: string;
  detail?: string | null;
};

function pct(n: number, d: number) {
  if (!d) return 0;
  return Math.round((n / d) * 100);
}

export default function SiteProjectSummary({
  projectId,
  projectName,
  tasks,
  events,
}: {
  projectId: string;
  projectName?: string;
  tasks: Task[];
  events: Ev[];
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openLate, setOpenLate] = useState(false);
  const [openEarly, setOpenEarly] = useState(false);
  const [openEvents, setOpenEvents] = useState(false);

  const inRange = (d?: string | null) => {
    if (!d) return true;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const list = tasks.filter((t) => inRange(t.planned_end || t.actual_end));
    const done = list.filter((t) => t.status === "done");
    const active = list.filter(
      (t) => t.status === "todo" || t.status === "in_progress"
    );
    const blocked = list.filter((t) => t.status === "blocked");
    const late = list.filter((t) => {
      if (t.status === "done" || t.status === "cancelled") return false;
      if (!t.planned_end) return false;
      return t.planned_end < today;
    });
    const early = done.filter((t) => {
      if (!t.planned_end || !t.actual_end) return false;
      return t.actual_end < t.planned_end;
    });
    const avgPct =
      list.length > 0
        ? Math.round(
            list.reduce((s, t) => s + (Number(t.percent) || 0), 0) / list.length
          )
        : 0;
    const evs = events.filter((e) => inRange(e.event_date));
    return { list, done, active, blocked, late, early, avgPct, evs };
  }, [tasks, events, from, to]);

  const health =
    stats.late.length === 0 && stats.blocked.length === 0
      ? "good"
      : stats.late.length > 3 || stats.blocked.length > 0
        ? "risk"
        : "watch";

  const healthUi = {
    good: {
      label: "สุขภาพงานดี",
      ring: "from-emerald-500/30 to-sky-500/10 border-emerald-500/30",
      badge: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
      bar: "bg-emerald-400",
    },
    watch: {
      label: "ต้องเฝ้าระวัง",
      ring: "from-amber-500/25 to-orange-500/10 border-amber-500/30",
      badge: "bg-amber-500/20 text-amber-100 border-amber-400/30",
      bar: "bg-amber-400",
    },
    risk: {
      label: "ความเสี่ยงสูง",
      ring: "from-rose-500/30 to-red-500/10 border-rose-500/40",
      badge: "bg-rose-500/20 text-rose-100 border-rose-400/30",
      bar: "bg-rose-400",
    },
  }[health];

  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const lateLi = stats.late
      .map((t) => `<li>${t.title} · กำหนด ${t.planned_end}</li>`)
      .join("");
    const earlyLi = stats.early
      .map(
        (t) =>
          `<li>${t.title} · เสร็จ ${t.actual_end} (แผน ${t.planned_end})</li>`
      )
      .join("");
    const evLi = stats.evs
      .map(
        (e) =>
          `<li>[${e.event_type}] ${e.event_date || ""} — ${e.title || ""} ${e.detail || ""}</li>`
      )
      .join("");
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>สรุปโปรเจกต์</title>
<style>
body{font-family:Sarabun,system-ui,sans-serif;padding:28px;color:#0f172a;font-size:13px;background:#f8fafc}
.hero{background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border-radius:16px;padding:20px 24px;margin-bottom:20px}
h1{font-size:20px;margin:0 0 4px} .meta{opacity:.75;font-size:12px}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
.kpi{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px}
.kpi b{display:block;font-size:22px;margin-top:4px}
h2{font-size:14px;margin:20px 0 8px;color:#334155}
ul{margin:0;padding-left:18px}
@media print{body{background:#fff}}
</style></head><body>
<div class="hero">
  <h1>สรุปโปรเจกต์ — ${projectName || projectId}</h1>
  <div class="meta">ช่วง ${from || "เริ่มต้น"} ถึง ${to || "ล่าสุด"} · พิมพ์ ${new Date().toLocaleString("th-TH")}</div>
</div>
<div class="kpis">
  <div class="kpi">งานทั้งหมด<b>${stats.list.length}</b></div>
  <div class="kpi">เสร็จแล้ว<b>${stats.done.length}</b></div>
  <div class="kpi">ความคืบหน้าเฉลี่ย<b>${stats.avgPct}%</b></div>
  <div class="kpi">กำลังทำ<b>${stats.active.length}</b></div>
  <div class="kpi">ล่าช้า<b>${stats.late.length}</b></div>
  <div class="kpi">เหตุการณ์<b>${stats.evs.length}</b></div>
</div>
<h2>บทสรุปผู้บริหาร</h2>
<p>ในช่วงที่เลือก งานเสร็จ ${stats.done.length}/${stats.list.length}
 (${pct(stats.done.length, stats.list.length)}%) · ล่าช้า ${stats.late.length}
 · เร็วกว่าแผน ${stats.early.length} · เหตุการณ์ ${stats.evs.length}
 · สถานะภาพรวม: <b>${healthUi.label}</b></p>
<h2>งานล่าช้า</h2><ul>${lateLi || "<li>—</li>"}</ul>
<h2>เสร็จเร็วกว่าแผน</h2><ul>${earlyLi || "<li>—</li>"}</ul>
<h2>เหตุการณ์</h2><ul>${evLi || "<li>—</li>"}</ul>
<p style="margin-top:36px;color:#64748b">ผู้จัดทำ ________________　　วันที่ ________</p>
<script>window.onload=()=>window.print()</script>
</body></html>`);
    w.document.close();
  };

  const Kpi = ({
    label,
    value,
    sub,
    accent,
  }: {
    label: string;
    value: string | number;
    sub?: string;
    accent?: string;
  }) => (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div
        className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${accent || "text-white"}`}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[10px] text-slate-500">{sub}</div>}
    </div>
  );

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border bg-gradient-to-br ${healthUi.ring} p-1`}
    >
      <div className="rounded-[1.35rem] bg-slate-950/90 p-5 md:p-6 space-y-5 backdrop-blur">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white tracking-tight">
                สรุปสุขภาพโปรเจกต์
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${healthUi.badge}`}
              >
                {healthUi.label}
              </span>
            </div>
            <p className="text-xs text-slate-400 max-w-md">
              มุมมองผู้บริหาร — ความคืบหน้า ความล่าช้า และเหตุการณ์
              เลือกช่วงวันที่แล้วส่ง PDF ได้ทันที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-slate-200"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <span className="text-slate-600 text-xs">→</span>
            <input
              type="date"
              className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-slate-200"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
            <Button
              size="sm"
              className="rounded-xl bg-white text-slate-900 hover:bg-slate-100"
              onClick={print}
            >
              พิมพ์ / PDF
            </Button>
          </div>
        </div>

        {/* Progress ring strip */}
        <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
            <div>
              <div className="text-[11px] text-slate-400">ความคืบหน้าเฉลี่ย</div>
              <div className="text-3xl font-bold text-white tabular-nums">
                {stats.avgPct}
                <span className="text-base font-medium text-slate-400">%</span>
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-400">
              เสร็จ {stats.done.length}/{stats.list.length} งาน
              <div className="text-slate-500">
                {pct(stats.done.length, stats.list.length)}% ของจำนวนงาน
              </div>
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full ${healthUi.bar} transition-all duration-500`}
              style={{ width: `${Math.min(100, stats.avgPct)}%` }}
            />
          </div>
        </div>

        {/* KPI grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <Kpi label="งานทั้งหมด" value={stats.list.length} />
          <Kpi
            label="เสร็จแล้ว"
            value={stats.done.length}
            accent="text-emerald-300"
            sub={`${pct(stats.done.length, stats.list.length)}%`}
          />
          <Kpi
            label="กำลังทำ"
            value={stats.active.length}
            accent="text-sky-300"
          />
          <Kpi
            label="ล่าช้า"
            value={stats.late.length}
            accent="text-rose-300"
            sub={stats.late.length ? "กดดูรายการด้านล่าง" : "ไม่มี"}
          />
          <Kpi
            label="เร็วกว่าแผน"
            value={stats.early.length}
            accent="text-teal-300"
          />
          <Kpi
            label="เหตุการณ์"
            value={stats.evs.length}
            accent="text-violet-300"
          />
        </div>

        {/* Expand panels */}
        <div className="grid gap-2 md:grid-cols-3">
          <Panel
            open={openLate}
            onToggle={() => setOpenLate((v) => !v)}
            title={`งานล่าช้า (${stats.late.length})`}
            tone="rose"
          >
            {stats.late.map((t) => (
              <li key={t.id} className="flex justify-between gap-2">
                <span className="truncate">{t.title}</span>
                <span className="shrink-0 text-rose-300/80">
                  {t.planned_end}
                </span>
              </li>
            ))}
            {!stats.late.length && (
              <li className="text-slate-500">ไม่มีงานล่าช้า</li>
            )}
          </Panel>
          <Panel
            open={openEarly}
            onToggle={() => setOpenEarly((v) => !v)}
            title={`เร็วกว่าแผน (${stats.early.length})`}
            tone="emerald"
          >
            {stats.early.map((t) => (
              <li key={t.id} className="flex justify-between gap-2">
                <span className="truncate">{t.title}</span>
                <span className="shrink-0 text-emerald-300/80">
                  {t.actual_end}
                </span>
              </li>
            ))}
            {!stats.early.length && (
              <li className="text-slate-500">—</li>
            )}
          </Panel>
          <Panel
            open={openEvents}
            onToggle={() => setOpenEvents((v) => !v)}
            title={`เหตุการณ์ (${stats.evs.length})`}
            tone="violet"
          >
            {stats.evs.map((e) => (
              <li key={e.id}>
                <span className="text-slate-500">[{e.event_type}]</span>{" "}
                {e.event_date} — {e.title}
              </li>
            ))}
            {!stats.evs.length && (
              <li className="text-slate-500">—</li>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Panel({
  open,
  onToggle,
  title,
  tone,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  tone: "rose" | "emerald" | "violet";
  children: React.ReactNode;
}) {
  const border =
    tone === "rose"
      ? "border-rose-500/20 hover:border-rose-400/40"
      : tone === "emerald"
        ? "border-emerald-500/20 hover:border-emerald-400/40"
        : "border-violet-500/20 hover:border-violet-400/40";
  return (
    <div
      className={`rounded-2xl border bg-black/25 ${border} transition-colors`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-slate-200"
      >
        <span>{title}</span>
        <span className="text-slate-500">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <ul className="border-t border-white/5 px-3.5 py-2 space-y-1.5 text-[11px] text-slate-300 max-h-40 overflow-y-auto">
          {children}
        </ul>
      )}
    </div>
  );
}
