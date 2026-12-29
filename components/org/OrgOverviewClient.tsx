"use client";

import FeatureGate from "@/components/FeatureGate";
import OrgFleetCrewStatus from "@/components/fleet/OrgFleetCrewStatus";
import { createClient } from "@/lib/supabase";
import { loadUserFeatures, assertFeature } from "@/lib/features";

/**
 * วางที่: components/org/OrgOverviewClient.tsx
 * ภาพรวมบริษัท — ประชุมบอร์ด / วางแผนกลยุทธ์
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  defaultMonthFilter,
  fetchOrgOverview,
  markProjectDelivered,
  monthRange,
  yearRange,
  DELIVERY_LABEL,
  type OrgOverviewBundle,
} from "@/lib/site-org-overview";
import { EVENT_TYPE_LABEL } from "@/lib/site-ops";
import { fetchMyOrganizations } from "@/lib/site-org-access";
import { isOrgMoneyAdmin, fetchMyOrgRole } from "@/lib/site-crew";

function baht(n: number) {
  return n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
}

function Bar({
  value,
  max,
  color,
}: {
  value: number;
  max: number;
  color: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function OrgOverviewClientInner() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [mode, setMode] = useState<"month" | "year" | "range">("month");
  const [ym, setYm] = useState(defaultMonthFilter().ym);
  const [year, setYear] = useState(Number(defaultMonthFilter().ym.slice(0, 4)));
  const [from, setFrom] = useState(defaultMonthFilter().from);
  const [to, setTo] = useState(defaultMonthFilter().to);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [data, setData] = useState<OrgOverviewBundle | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<
    "milestones" | "finance" | "boq" | "stock" | "events"
  >("boq");
  const [boqMsg, setBoqMsg] = useState("");
  /** กรองผลงานบุคคล: "all" | memberId */
  const [personFilter, setPersonFilter] = useState<string>("all");

  useEffect(() => {
    void (async () => {
      const orgs = await fetchMyOrganizations();
      if (orgs[0]) {
        setOrgId(orgs[0].id);
        setOrgName(orgs[0].name);
        const role = await fetchMyOrgRole(orgs[0].id);
        setIsAdmin(isOrgMoneyAdmin(role));
      } else {
        setIsAdmin(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (mode === "month") {
      const r = monthRange(ym);
      setFrom(r.from);
      setTo(r.to);
    } else if (mode === "year") {
      const r = yearRange(year);
      setFrom(r.from);
      setTo(r.to);
    }
  }, [mode, ym, year]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setMsg("");
    try {
      const bundle = await fetchOrgOverview({
        organizationId: orgId,
        from,
        to,
        projectStatus: status,
      });
      setData(bundle);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [orgId, from, to, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxIncome = useMemo(() => {
    if (!data?.projects.length) return 1;
    return Math.max(1, ...data.projects.map((p) => Math.max(p.income, p.expense)));
  }, [data]);

  const printReport = async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { features } = await loadUserFeatures(user.id);
        if (!assertFeature(features, "org_overview", "พิมพ์ภาพรวมบริษัท")) return;
      }
    } catch {}

    if (!data) return;
    const w = window.open("", "_blank");
    if (!w) {
      setMsg("อนุญาตป๊อปอัปเพื่อพิมพ์");
      return;
    }
    const rows = data.projects
      .map(
        (p) =>
          `<tr>
            <td>${p.name}</td>
            <td>${DELIVERY_LABEL[p.delivery_status] || p.delivery_status}</td>
            <td>${p.avgPercent}%</td>
            <td>${p.taskDone}/${p.taskTotal}</td>
            <td>${p.taskOverdue}</td>
            <td>${baht(p.income)}</td>
            <td>${baht(p.expense)}</td>
            <td>${baht(p.net)}</td>
            <td>${baht(p.stockValue)}</td>
          </tr>`
      )
      .join("");
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>ภาพรวมบริษัท</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#111}
        h1{font-size:18px;margin:0 0 4px}
        .sub{color:#666;font-size:12px;margin-bottom:16px}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}
        th{background:#f5f5f5}
        .kpis{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:16px}
        .kpi{border:1px solid #eee;padding:10px 14px;border-radius:8px;min-width:120px}
        .kpi b{display:block;font-size:16px}
        @media print{button{display:none}}
      </style></head><body>
      <h1>ภาพรวมบริษัท — ${orgName}</h1>
      <div class="sub">ช่วง ${from} ถึง ${to} · พิมพ์ ${new Date().toLocaleString("th-TH")}</div>
      <div class="kpis">
        <div class="kpi">โปรเจกต์<b>${data.totals.projectCount}</b></div>
        <div class="kpi">คืบหน้าเฉลี่ย<b>${data.totals.avgProgress}%</b></div>
        <div class="kpi">งานล่าช้า<b>${data.totals.taskOverdue}</b></div>
        <div class="kpi">รายรับ<b>${baht(data.totals.income)}</b></div>
        <div class="kpi">รายจ่าย<b>${baht(data.totals.expense)}</b></div>
        <div class="kpi">สุทธิ<b>${baht(data.totals.net)}</b></div>
        <div class="kpi">วัสดุคงเหลือ (มูลค่า)<b>${baht(data.totals.stockValue)}</b></div>
      </div>
      <table>
        <thead><tr>
          <th>โปรเจกต์</th><th>สถานะ</th><th>คืบหน้า</th><th>งานเสร็จ</th><th>ล่าช้า</th>
          <th>รายรับ</th><th>รายจ่าย</th><th>สุทธิ</th><th>วัสดุเหลือ</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <script>window.onload=()=>window.print()</script>
      </body></html>`);
    w.document.close();
  };

  const printPersonReport = (memberId?: string) => {
    if (!data) return;
    const list =
      memberId && memberId !== "all"
        ? data.persons.filter((pe) => pe.memberId === memberId)
        : data.persons;
    if (!list.length) {
      setMsg("ไม่มีข้อมูลผลงานบุคคลในช่วงนี้");
      return;
    }
    const w = window.open("", "_blank");
    if (!w) {
      setMsg("เบราว์เซอร์บล็อกป๊อปอัป — อนุญาตแล้วกดใหม่");
      return;
    }
    const statusTh = (st: string) =>
      st === "done"
        ? "สำเร็จ"
        : st === "in_progress"
          ? "กำลังทำ"
          : st === "blocked"
            ? "ติดขัด"
            : st === "todo"
              ? "รอทำ"
              : st;

    const blocks = list
      .map((pe) => {
        const pace =
          pe.avgDeltaDays == null
            ? "—"
            : pe.avgDeltaDays < -0.5
              ? `เร็วกว่าแผน ~${Math.abs(pe.avgDeltaDays)} วัน`
              : pe.avgDeltaDays > 0.5
                ? `ช้ากว่าแผน ~${pe.avgDeltaDays} วัน`
                : "ตามแผนโดยประมาณ";
        const tasks = (pe.tasks || [])
          .map(
            (tk) => `<tr>
              <td>${tk.title.replace(/</g, "&lt;")}</td>
              <td>${(tk.projectName || "").replace(/</g, "&lt;")}</td>
              <td>${statusTh(tk.status)}${tk.percent ? ` ${Math.round(tk.percent)}%` : ""}</td>
              <td>${tk.plannedEnd || "—"}</td>
              <td>${
                tk.overdue
                  ? "เลยแผน"
                  : tk.deltaDays != null
                    ? tk.deltaDays > 0
                      ? `ช้า ${tk.deltaDays} วัน`
                      : tk.deltaDays < 0
                        ? `เร็ว ${Math.abs(tk.deltaDays)} วัน`
                        : "ตรงแผน"
                    : "—"
              }</td>
            </tr>`
          )
          .join("");
        return `
        <section class="person">
          <h2>${pe.name.replace(/</g, "&lt;")}</h2>
          <div class="meta">เทียบแผน: ${pace}</div>
          <div class="kpis">
            <div class="kpi">วันทำงาน<b>${pe.daysWorked}</b></div>
            <div class="kpi">ครึ่งวัน<b>${pe.daysHalf || 0}</b></div>
            <div class="kpi">ลา<b>${pe.daysLeave || 0}</b></div>
            <div class="kpi">ป่วย<b>${pe.daysSick || 0}</b></div>
            <div class="kpi">สำเร็จ<b>${pe.tasksDone || 0}</b></div>
            <div class="kpi">ดำเนินการ<b>${pe.tasksInProgress || 0}</b></div>
            <div class="kpi">ล่าช้า<b>${pe.tasksOverdue || 0}</b></div>
            <div class="kpi">ลิงก์ To-do<b>${pe.taskLinks || 0}</b></div>
            ${
              isAdmin
                ? `<div class="kpi">ค่าแรงช่วงนี้<b>฿${baht(pe.wageTotal)}</b></div>`
                : ""
            }
          </div>
          ${
            tasks
              ? `<table>
            <thead><tr>
              <th>ชื่องาน</th><th>โปรเจกต์</th><th>สถานะ</th><th>แผนสิ้นสุด</th><th>เทียบแผน</th>
            </tr></thead>
            <tbody>${tasks}</tbody>
          </table>`
              : `<p class="empty">ยังไม่มีรายชื่องานผูกในช่วงนี้</p>`
          }
        </section>`;
      })
      .join("");

    const title =
      list.length === 1
        ? `ผลงานบุคคล — ${list[0].name}`
        : `ผลงานบุคคล — ทุกคน (${list.length} คน)`;

    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>${title.replace(/</g, "")}</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#111}
        h1{font-size:18px;margin:0 0 4px}
        h2{font-size:15px;margin:0 0 4px;border-bottom:1px solid #ddd;padding-bottom:4px}
        .sub{color:#666;font-size:12px;margin-bottom:16px}
        .person{margin-bottom:28px;page-break-inside:avoid}
        .meta{font-size:12px;color:#444;margin-bottom:8px}
        .kpis{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
        .kpi{border:1px solid #e5e5e5;padding:8px 10px;border-radius:8px;min-width:88px;font-size:11px;color:#555}
        .kpi b{display:block;font-size:15px;color:#111;margin-top:2px}
        table{width:100%;border-collapse:collapse;font-size:11px;margin-top:4px}
        th,td{border:1px solid #ddd;padding:5px 7px;text-align:left;vertical-align:top}
        th{background:#f5f5f5}
        .empty{font-size:12px;color:#888}
        @media print{body{padding:12px}}
      </style></head><body>
      <h1>${title.replace(/</g, "")}</h1>
      <div class="sub">${orgName || "บริษัท"} · ช่วง ${from} ถึง ${to} · พิมพ์ ${new Date().toLocaleString("th-TH")}</div>
      ${blocks}
      <script>window.onload=()=>window.print()</script>
      </body></html>`);
    w.document.close();
  };

  const handleDeliver = async (projectId: string, delivered: boolean) => {
    if (!isAdmin) return;
    try {
      await markProjectDelivered(projectId, delivered);
      setMsg(delivered ? "บันทึกส่งมอบแล้ว" : "ยกเลิกสถานะส่งมอบ");
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">ภาพรวมบริษัท</h1>
          <p className="text-xs text-slate-400 mt-1">
            {orgName || "—"} · สรุปงาน การเงิน วัสดุ ผลงานคน — สำหรับประชุมบอร์ด
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/"
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
          >
            หน้าแรก
          </a>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
          >
            รีเฟรช
          </button>
          <button
            type="button"
            onClick={printReport}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            พิมพ์ / PDF
          </button>
        </div>
      </div>

      {/* ตัวกรอง */}
      {orgId && (
        <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
          <OrgFleetCrewStatus organizationId={orgId} />
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              ["month", "รายเดือน"],
              ["year", "รายปี"],
              ["range", "กำหนดเอง"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMode(k)}
              className={`rounded-full border px-3 py-1 ${
                mode === k
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                  : "border-white/10 text-slate-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          {mode === "month" && (
            <label className="text-[11px] text-slate-400">
              เดือน
              <input
                type="month"
                className="mt-1 block rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                value={ym}
                onChange={(e) => setYm(e.target.value)}
              />
            </label>
          )}
          {mode === "year" && (
            <label className="text-[11px] text-slate-400">
              ปี ค.ศ.
              <input
                type="number"
                className="mt-1 block w-28 rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || year)}
              />
            </label>
          )}
          {mode === "range" && (
            <>
              <label className="text-[11px] text-slate-400">
                จาก
                <input
                  type="date"
                  className="mt-1 block rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="text-[11px] text-slate-400">
                ถึง
                <input
                  type="date"
                  className="mt-1 block rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </>
          )}
          <label className="text-[11px] text-slate-400">
            สถานะโปรเจกต์
            <select
              className="mt-1 block rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">ทั้งหมด</option>
              <option value="active">กำลังดำเนินการ</option>
              <option value="delayed">ล่าช้ากว่าแผน</option>
              <option value="delivered">ส่งมอบแล้ว</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-500"
          >
            โหลดข้อมูล
          </button>
        </div>
        <p className="text-[10px] text-slate-500">
          ช่วงการเงิน · เหตุการณ์ · ค่าแรง: {from} → {to} · งาน/วัสดุ = สถานะปัจจุบัน
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          {msg}
        </div>
      )}

      {loading || !data ? (
        <div className="p-8 text-center text-sm text-slate-500">
          {loading ? "กำลังรวมข้อมูลทั้งบริษัท..." : "ไม่มีข้อมูล"}
        </div>
      ) : (
        <>
          {/* KPI */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-3">
            {[
              {
                label: "โปรเจกต์",
                value: String(data.totals.projectCount),
                sub: `ดำเนินการ ${data.totals.activeCount} · ส่งมอบ ${data.totals.deliveredCount}`,
              },
              {
                label: "คืบหน้าเฉลี่ย",
                value: `${data.totals.avgProgress}%`,
                sub: `งานเสร็จ ${data.totals.taskDone}/${data.totals.taskTotal}`,
              },
              {
                label: "งานล่าช้า",
                value: String(data.totals.taskOverdue),
                sub: `โปรเจกต์ล่าช้า ${data.totals.delayedCount}`,
              },
              {
                label: "กำไร/ขาดทุน (ช่วง)",
                value: `฿${baht(data.totals.net)}`,
                sub: `รับ ${baht(data.totals.income)} · จ่าย ${baht(data.totals.expense)}`,
              },
              {
                label: "วัสดุเหลือหน้างาน",
                value: `฿${baht(data.totals.stockValue)}`,
                sub: "มูลค่าประมาณ = คงเหลือ × ราคาล่าสุดจากสมุดเข้า",
              },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 p-4"
              >
                <div className="text-[11px] text-slate-500">{k.label}</div>
                <div className="mt-1 text-xl font-semibold text-white">{k.value}</div>
                <div className="mt-1 text-[10px] text-slate-500">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* กราฟแท่งรายรับ-รายจ่ายต่อโปรเจกต์ */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3">
            <div className="text-sm font-medium text-slate-200">
              รายรับ vs รายจ่าย ต่อโปรเจกต์ (ช่วงที่เลือก)
            </div>
            {data.projects.length === 0 ? (
              <p className="text-xs text-slate-500">ไม่มีโปรเจกต์ในตัวกรอง</p>
            ) : (
              <ul className="space-y-3">
                {data.projects.map((p) => (
                  <li key={p.id} className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>{p.name}</span>
                      <span className={p.net >= 0 ? "text-emerald-400" : "text-rose-400"}>
                        สุทธิ ฿{baht(p.net)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-emerald-500/80 mb-0.5">
                          รับ ฿{baht(p.income)}
                        </div>
                        <Bar value={p.income} max={maxIncome} color="bg-emerald-500" />
                      </div>
                      <div>
                        <div className="text-[10px] text-rose-400/80 mb-0.5">
                          จ่าย ฿{baht(p.expense)}
                        </div>
                        <Bar value={p.expense} max={maxIncome} color="bg-rose-500" />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ตารางโปรเจกต์ */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-500">
                <tr>
                  <th className="p-3">โปรเจกต์</th>
                  <th className="p-3">สถานะ</th>
                  <th className="p-3">คืบหน้า</th>
                  <th className="p-3">งาน</th>
                  <th className="p-3">ล่าช้า</th>
                  <th className="p-3">รับ / จ่าย</th>
                  <th className="p-3">วัสดุเหลือ</th>
                  <th className="p-3">เหตุการณ์</th>
                  {isAdmin && <th className="p-3">ส่งมอบ</th>}
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                    <td className="p-3">
                      <button
                        type="button"
                        className="text-left text-sky-300 hover:underline"
                        onClick={() =>
                          setExpandedId((id) => (id === p.id ? null : p.id))
                        }
                      >
                        {p.name}
                      </button>
                      <a
                        href={`/projects/${p.id}/site`}
                        className="ml-2 text-[10px] text-slate-500 hover:text-slate-300"
                      >
                        เปิดไซต์
                      </a>
                      <div className="text-[10px] text-slate-600">
                        {p.site_start_date || "—"} → {p.target_end_date || "—"}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          p.delivery_status === "delivered"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : p.delivery_status === "delayed"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-slate-500/20 text-slate-300"
                        }`}
                      >
                        {DELIVERY_LABEL[p.delivery_status] || p.delivery_status}
                      </span>
                    </td>
                    <td className="p-3 w-28">
                      <div className="text-slate-200">{p.avgPercent}%</div>
                      <Bar
                        value={p.avgPercent}
                        max={100}
                        color={
                          p.avgPercent >= 80
                            ? "bg-emerald-500"
                            : p.avgPercent >= 40
                              ? "bg-amber-500"
                              : "bg-rose-500"
                        }
                      />
                    </td>
                    <td className="p-3 text-slate-300">
                      {p.taskDone}/{p.taskTotal}
                      <span className="text-slate-600"> เสร็จ</span>
                    </td>
                    <td className="p-3">
                      <span className={p.taskOverdue ? "text-rose-400" : "text-slate-500"}>
                        {p.taskOverdue}
                      </span>
                    </td>
                    <td className="p-3 text-slate-300">
                      <span className="text-emerald-400">{baht(p.income)}</span>
                      {" / "}
                      <span className="text-rose-400">{baht(p.expense)}</span>
                    </td>
                    <td className="p-3 text-slate-400">
                      <div className="text-slate-200">฿{baht(p.stockValue)}</div>
                      <div className="text-[10px] text-slate-500">
                        {p.stockRows?.filter((s) => Number(s.qty) > 0).length || 0} รายการ · qty {p.stockQty}
                      </div>
                    </td>
                    <td className="p-3 text-slate-400">{p.eventsCount}</td>
                    {isAdmin && (
                      <td className="p-3">
                        {p.delivery_status === "delivered" ? (
                          <button
                            type="button"
                            className="text-[10px] text-slate-400 underline"
                            onClick={() => void handleDeliver(p.id, false)}
                          >
                            ยกเลิกส่งมอบ
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="rounded border border-emerald-500/40 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/10"
                            onClick={() => void handleDeliver(p.id, true)}
                          >
                            ส่งมอบ
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>


          {/* รายละเอียดโปรเจกต์ที่เลือก — UI ทันสมัย */}
          {expandedId && data.projects.find((x) => x.id === expandedId) && (() => {
            const p = data.projects.find((x) => x.id === expandedId)!;
            const boqRows = p.boqCompare || [];
            const sumBoqAmt = boqRows.reduce((s, r) => s + (r.boqAmount || 0), 0);
            const sumActAmt = boqRows.reduce((s, r) => s + (r.actualCost || 0), 0);
            const sumMoneyDiff = sumBoqAmt - sumActAmt;
            const tabs: { id: typeof detailTab; label: string }[] = [
              { id: "milestones", label: "งวดงาน" },
              { id: "finance", label: "การเงิน" },
              { id: "boq", label: "BOQ & ต้นทุน" },
              { id: "stock", label: "สต็อก" },
              { id: "events", label: "เหตุการณ์" },
            ];
            return (
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 shadow-xl shadow-black/30">
                <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl" />

                <div className="relative p-5 md:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">
                      ภาพรวมโปรเจกต์
                    </p>
                    <h3 className="text-lg font-semibold text-white tracking-tight">
                      {p.name}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {p.site_start_date || "—"} → {p.target_end_date || "—"}
                      <span className="mx-2 text-slate-700">·</span>
                      {DELIVERY_LABEL[p.delivery_status] || p.delivery_status}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/projects/${p.id}/finance`}
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-sky-300 hover:bg-white/10"
                    >
                      เงินโครงการ
                    </a>
                    <a
                      href={`/projects/${p.id}/site`}
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-sky-300 hover:bg-white/10"
                    >
                      คุมไซต์
                    </a>
                    <button
                      type="button"
                      className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] text-slate-400 hover:text-white"
                      onClick={() => setExpandedId(null)}
                    >
                      ปิด
                    </button>
                  </div>
                </div>

                {/* KPI cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    {
                      lab: "คืบหน้างาน",
                      val: `${p.avgPercent}%`,
                      sub: `${p.taskDone}/${p.taskTotal} เสร็จ`,
                      tone: "from-sky-500/20 to-sky-600/5 border-sky-500/20",
                    },
                    {
                      lab: "งานล่าช้า",
                      val: String(p.taskOverdue),
                      sub: "งานเกินกำหนด",
                      tone: p.taskOverdue
                        ? "from-rose-500/20 to-rose-600/5 border-rose-500/25"
                        : "from-slate-500/10 to-slate-600/5 border-white/10",
                    },
                    {
                      lab: "คงเหลือ",
                      val: `฿${baht(p.financeKpi?.balance || 0)}`,
                      sub: `รับ ฿${baht(p.income)} · จ่าย ฿${baht(p.expense)}`,
                      tone: "from-emerald-500/15 to-emerald-600/5 border-emerald-500/20",
                    },
                    {
                      lab: "กำไร–ขาดทุนช่วงนี้",
                      val: `฿${baht(p.net)}`,
                      sub: "ตามตัวกรองวันที่",
                      tone:
                        p.net >= 0
                          ? "from-emerald-500/15 to-transparent border-emerald-500/20"
                          : "from-rose-500/15 to-transparent border-rose-500/20",
                    },
                    {
                      lab: "วัสดุเหลือ (โดยประมาณ)",
                      val: `฿${baht(p.stockValue)}`,
                      sub: `${p.stockRows?.filter((s) => s.qty > 0).length || 0} รายการ`,
                      tone: "from-amber-500/15 to-amber-600/5 border-amber-500/20",
                    },
                  ].map((k) => (
                    <div
                      key={k.lab}
                      className={`rounded-2xl border bg-gradient-to-br ${k.tone} p-3 backdrop-blur`}
                    >
                      <div className="text-[10px] text-slate-400">{k.lab}</div>
                      <div className="mt-1 text-base font-semibold text-white tabular-nums">
                        {k.val}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">{k.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-1 rounded-2xl border border-white/10 bg-black/20 p-1">
                  {tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTab(t.id)}
                      className={`rounded-xl px-3 py-1.5 text-[11px] transition ${
                        detailTab === t.id
                          ? "bg-white/10 text-white shadow"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {detailTab === "milestones" && (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-300">
                    งวดรับเงิน · % จากงานที่ผูก (ครบ 100% = เบิกได้)
                  </div>
                  {(p.milestones || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      ยังไม่มีงวด — สร้างที่เงินโครงการ · ผูกงานที่คุมไซต์
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(p.milestones || []).map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-2xl border p-3 ${
                            m.billable
                              ? "border-emerald-400/40 bg-emerald-500/10"
                              : "border-white/10 bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm text-slate-100">
                                {m.sequence}. {m.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                ฿{baht(m.amount)} · งาน {m.taskCount} · {m.avgPercent}%
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${
                                m.billable
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-500/20 text-slate-400"
                              }`}
                            >
                              {m.billable ? "เบิกได้" : m.status}
                            </span>
                          </div>
                          <div className="mt-2 h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                m.billable ? "bg-emerald-400" : "bg-sky-500"
                              }`}
                              style={{ width: `${Math.min(100, m.avgPercent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}

                {detailTab === "finance" && (
                <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                  {[
                    ["คงเหลือ", p.financeKpi?.balance],
                    ["แผนจ่าย", p.financeKpi?.planPay],
                    ["แผนรับ", p.financeKpi?.planReceive],
                    ["หนี้สะสม", p.financeKpi?.debtOutstanding],
                    ["งวดทั้งหมด", p.financeKpi?.milestoneTotal],
                    ["งวดรับแล้ว", p.financeKpi?.milestoneReceived],
                  ].map(([lab, val]) => (
                    <div
                      key={String(lab)}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"
                    >
                      <div className="text-[10px] text-slate-500">{lab}</div>
                      <div className="text-sm font-medium text-slate-100 tabular-nums">
                        ฿{baht(Number(val) || 0)}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-300 mb-2">
                    จัดสรรเงิน (เก็บที่ไหน)
                  </div>
                  {(p.allocations || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">ยังไม่มีการจัดสรร</p>
                  ) : (
                    <ul className="text-xs space-y-1">
                      {(p.allocations || []).map((a, i) => (
                        <li key={i} className="flex justify-between text-slate-300">
                          <span>
                            {a.label}
                            <span className="text-slate-500">
                              {" "}
                              · {a.bucket}
                              {a.recipient ? ` · ${a.recipient}` : ""}
                              {a.direction === "withdraw" ? " (ถอน)" : " (ฝาก)"}
                            </span>
                          </span>
                          <span>฿{baht(a.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* งบหมวด BOQ */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="text-xs font-medium text-slate-300">
                      งบประมาณ BOQ ตามหมวด
                    </div>
                    <button
                      type="button"
                      className="rounded-full border border-sky-500/40 px-3 py-1 text-[10px] text-sky-200 hover:bg-sky-500/10"
                      onClick={() => {
                        void (async () => {
                          setBoqMsg("กำลังดึง...");
                          try {
                            const mod = await import("@/lib/site-finance");
                            const fn =
                              (mod as { syncBoqBudgetsFromKpi?: (id: string) => Promise<unknown> })
                                .syncBoqBudgetsFromKpi;
                            if (typeof fn === "function") {
                              await fn(p.id);
                              setBoqMsg("ดึงงบ BOQ แล้ว");
                              await load();
                            } else {
                              setBoqMsg(
                                "เปิดหน้าเงินโครงการแล้วกด「ดึงยอดจาก BOQ」"
                              );
                            }
                          } catch (e: unknown) {
                            setBoqMsg(
                              e instanceof Error
                                ? e.message
                                : "ดึงไม่สำเร็จ — ใช้ปุ่มที่หน้าเงินโครงการ"
                            );
                          }
                        })();
                      }}
                    >
                      ดึงยอดจาก BOQ
                    </button>
                  </div>
                  {boqMsg && (
                    <p className="text-[10px] text-amber-200/90 mb-1">{boqMsg}</p>
                  )}
                  {(p.boqBudgets || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      ยังไม่มีงบ — ดึงจาก BOQ ที่หน้าเงินโครงการหรือปุ่มด้านบน
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-white/10">
                      <table className="w-full text-[11px]">
                        <thead className="bg-white/[0.04] text-slate-500">
                          <tr>
                            <th className="text-left p-2">หมวด</th>
                            <th className="text-right p-2">วัสดุ</th>
                            <th className="text-right p-2">ค่าแรง</th>
                            <th className="text-right p-2">รวม</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(p.boqBudgets || []).map((b) => (
                            <tr
                              key={b.work_category}
                              className="text-slate-300 border-t border-white/5"
                            >
                              <td className="p-2">{b.work_category}</td>
                              <td className="text-right p-2 tabular-nums">
                                {baht(b.material_amount)}
                              </td>
                              <td className="text-right p-2 tabular-nums">
                                {baht(b.labor_amount)}
                              </td>
                              <td className="text-right p-2 tabular-nums font-medium">
                                {baht(b.material_amount + b.labor_amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                </div>
                )}

                {detailTab === "boq" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-sky-500/20 bg-sky-500/10 p-3">
                      <div className="text-[10px] text-sky-200/80">รวมงบ BOQ</div>
                      <div className="text-lg font-semibold text-white tabular-nums">
                        ฿{baht(sumBoqAmt)}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3">
                      <div className="text-[10px] text-amber-200/80">
                        รวมซื้อ/ใช้จริง
                      </div>
                      <div className="text-lg font-semibold text-white tabular-nums">
                        ฿{baht(sumActAmt)}
                      </div>
                    </div>
                    <div
                      className={`rounded-2xl border p-3 ${
                        sumMoneyDiff >= 0
                          ? "border-emerald-500/25 bg-emerald-500/10"
                          : "border-rose-500/25 bg-rose-500/10"
                      }`}
                    >
                      <div className="text-[10px] text-slate-400">
                        ส่วนต่างเงิน (BOQ − จริง)
                      </div>
                      <div
                        className={`text-lg font-semibold tabular-nums ${
                          sumMoneyDiff >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {sumMoneyDiff >= 0 ? "กำไร " : "ขาดทุน "}฿
                        {baht(Math.abs(sumMoneyDiff))}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-medium text-slate-300">
                    เปรียบเทียบต้นทุน / BOQ รายแท็ก
                  </div>
                  {boqRows.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      ยังไม่มีข้อมูล — มีรายการใน BOQ หรือเบิกใช้ผูก tag จะแสดงที่นี่
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-white/10 max-h-80">
                      <table className="w-full min-w-[720px] text-[11px]">
                        <thead className="sticky top-0 bg-slate-950 text-slate-500">
                          <tr>
                            <th className="text-left p-2">แท็ก / รายการ</th>
                            <th className="text-right p-2">จำนวน BOQ</th>
                            <th className="text-right p-2">สั่งเข้า</th>
                            <th className="text-right p-2">ใช้จริง</th>
                            <th className="text-right p-2">เหลือ</th>
                            <th className="text-right p-2">งบ BOQ (฿)</th>
                            <th className="text-right p-2">ซื้อ/ใช้จริง (฿)</th>
                            <th className="text-right p-2">ส่วนต่างจำนวน</th>
                            <th className="text-right p-2">ส่วนต่างเงิน</th>
                          </tr>
                        </thead>
                        <tbody>
                          {boqRows.map((c) => {
                            const qd = c.qtyDiff ?? c.usedQty - (c.boqQty || 0);
                            const md =
                              c.moneyDiff ??
                              (c.boqAmount || 0) - (c.actualCost || 0);
                            return (
                              <tr
                                key={c.tag}
                                className="border-t border-white/5 text-slate-300 hover:bg-white/[0.03]"
                              >
                                <td className="p-2">
                                  <div className="text-slate-100">{c.tag}</div>
                                  {c.unit && (
                                    <div className="text-[10px] text-slate-600">
                                      หน่วย: {c.unit}
                                    </div>
                                  )}
                                </td>
                                <td className="text-right p-2 tabular-nums text-slate-400">
                                  {c.boqQty ?? 0}
                                </td>
                                <td className="text-right p-2 tabular-nums">
                                  {c.orderedQty}
                                </td>
                                <td className="text-right p-2 tabular-nums text-amber-200">
                                  {c.usedQty}
                                </td>
                                <td className="text-right p-2 tabular-nums">
                                  {c.remainQty}
                                </td>
                                <td className="text-right p-2 tabular-nums text-sky-200/90">
                                  {baht(c.boqAmount || 0)}
                                </td>
                                <td className="text-right p-2 tabular-nums">
                                  {baht(c.actualCost)}
                                </td>
                                <td
                                  className={`text-right p-2 tabular-nums ${
                                    qd > 0
                                      ? "text-rose-300"
                                      : qd < 0
                                        ? "text-emerald-300"
                                        : "text-slate-500"
                                  }`}
                                >
                                  {qd > 0 ? "+" : ""}
                                  {qd}
                                </td>
                                <td
                                  className={`text-right p-2 tabular-nums font-medium ${
                                    md >= 0 ? "text-emerald-300" : "text-rose-300"
                                  }`}
                                >
                                  {md >= 0 ? "กำไร " : "ขาดทุน "}
                                  {baht(Math.abs(md))}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                )}

                {detailTab === "stock" && (
                <div>
                  <div className="text-xs font-medium text-slate-300 mb-2">
                    วัสดุ / เครื่องมือ คงเหลือหน้างาน
                  </div>
                  {(p.stockRows || []).filter((s) => Number(s.qty) !== 0)
                    .length === 0 ? (
                    <p className="text-[11px] text-slate-500">ยังไม่มีสต็อก</p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-white/10 max-h-72">
                      <table className="w-full text-[11px]">
                        <thead className="sticky top-0 bg-slate-950 text-slate-500">
                          <tr>
                            <th className="text-left p-2">รายการ</th>
                            <th className="text-left p-2">ประเภท</th>
                            <th className="text-right p-2">คงเหลือ</th>
                            <th className="text-left p-2">หน่วย</th>
                            <th className="text-right p-2">ราคา/หน่วย</th>
                            <th className="text-right p-2">มูลค่าโดยประมาณ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(p.stockRows || [])
                            .filter((s) => Number(s.qty) !== 0)
                            .map((s, i) => (
                              <tr
                                key={i}
                                className="text-slate-300 border-t border-white/5"
                              >
                                <td className="p-2">{s.itemName}</td>
                                <td className="p-2 text-slate-500">
                                  {s.assetKind === "tool" ? "เครื่องมือ" : "วัสดุ"}
                                </td>
                                <td className="text-right p-2 tabular-nums">
                                  {s.qty}
                                </td>
                                <td className="p-2 text-slate-500">
                                  {s.unit || "—"}
                                </td>
                                <td className="text-right p-2 tabular-nums text-slate-500">
                                  {Number(s.unitPrice) > 0
                                    ? baht(Number(s.unitPrice))
                                    : "—"}
                                </td>
                                <td className="text-right p-2 tabular-nums font-medium">
                                  {Number(s.value) > 0
                                    ? `฿${baht(Number(s.value))}`
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                )}

                {detailTab === "events" && (
                <div>
                  <div className="text-xs font-medium text-slate-300 mb-2">
                    เหตุการณ์ในช่วงที่เลือก · โปรเจกต์นี้ (จัดกลุ่มตามประเภท)
                  </div>
                  {data.events.filter((e) => e.project_id === p.id).length ===
                  0 ? (
                    <p className="text-[11px] text-slate-500">ไม่มีเหตุการณ์</p>
                  ) : (
                    <div className="max-h-80 space-y-3 overflow-y-auto">
                      {(() => {
                        const listAll = data.events.filter((e) => e.project_id === p.id);
                        const order = Object.keys(EVENT_TYPE_LABEL);
                        const groups = new Map<string, typeof listAll>();
                        for (const ev of listAll) {
                          const k = ev.event_type || "note";
                          if (!groups.has(k)) groups.set(k, []);
                          groups.get(k)!.push(ev);
                        }
                        const keys = [
                          ...order.filter((k) => groups.has(k)),
                          ...Array.from(groups.keys()).filter((k) => !order.includes(k)),
                        ];
                        return keys.map((k) => {
                          const list = groups.get(k) || [];
                          const label = EVENT_TYPE_LABEL[k] || k;
                          return (
                            <div key={k} className="rounded-xl border border-white/10 bg-white/[0.03]">
                              <div className="flex items-center justify-between border-b border-white/5 px-3 py-1.5">
                                <span className="text-[11px] font-semibold text-slate-200">
                                  {label}
                                </span>
                                <span className="text-[10px] text-slate-500">{list.length}</span>
                              </div>
                              <ul className="divide-y divide-white/5">
                                {list.map((e) => (
                                  <li key={e.id} className="px-3 py-2 text-[11px]">
                                    <div className="flex justify-between gap-2">
                                      <span className="text-slate-100">{e.title}</span>
                                      <span className="shrink-0 text-slate-600">
                                        {e.event_date || "—"}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {e.recorded_by_name || e.recorded_by_email || ""}
                                      {e.amount && Number(e.amount) > 0
                                        ? ` · ฿${baht(Number(e.amount))}`
                                        : ""}
                                    </div>
                                    {e.detail ? (
                                      <p className="mt-1 whitespace-pre-wrap text-slate-300">
                                        {e.detail}
                                      </p>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
                )}

                </div>
              </div>
            );
          })()}

          {/* บอร์ดเครื่องมือกลาง */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-sm font-medium text-slate-200 mb-3">
              บอร์ดเครื่องมือกลาง (ทุกไซต์ในบริษัท)
            </div>
            {!data.tools?.length ? (
              <p className="text-xs text-slate-500">ยังไม่มีสต็อกเครื่องมือ</p>
            ) : (
              <ul className="space-y-2 max-h-56 overflow-y-auto text-xs">
                {data.tools.map((tool) => (
                  <li
                    key={tool.toolName}
                    className="border-b border-white/5 pb-1.5 flex flex-wrap justify-between gap-2"
                  >
                    <span className="text-slate-200">
                      {tool.toolName}
                      <span className="text-slate-500">
                        {" "}
                        · รวม {tool.totalQty} {tool.unit || ""}
                      </span>
                    </span>
                    <span className="text-slate-500">
                      {tool.locations
                        .map((l) => `${l.projectName} (${l.qty})`)
                        .join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ผลงานคน */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-200">
                    ผลงานบุคคล (ช่วงที่เลือก)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    วันทำงาน · ลา · งานที่รับ · สำเร็จ/ค้าง · เทียบแผน
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="h-8 rounded-lg border border-white/15 bg-slate-950 px-2 text-xs text-slate-200"
                    value={personFilter}
                    onChange={(e) => setPersonFilter(e.target.value)}
                    disabled={!data.persons.length}
                  >
                    <option value="all">ทุกคน ({data.persons.length})</option>
                    {data.persons.map((pe) => (
                      <option key={pe.memberId || pe.name} value={pe.memberId}>
                        {pe.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="h-8 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
                    disabled={!data.persons.length}
                    onClick={() => printPersonReport(personFilter)}
                  >
                    พิมพ์ / PDF
                    {personFilter === "all" ? " (ทุกคน)" : " (คนที่เลือก)"}
                  </button>
                </div>
              </div>
              {data.persons.length === 0 ? (
                <p className="text-xs text-slate-500">ยังไม่มีบันทึกเข้างานในช่วงนี้</p>
              ) : (
                <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
                  {(personFilter === "all"
                    ? data.persons
                    : data.persons.filter((pe) => pe.memberId === personFilter)
                  ).map((pe) => {
                    const pace =
                      pe.avgDeltaDays == null
                        ? null
                        : pe.avgDeltaDays < -0.5
                          ? { label: `เร็วกว่าแผน ~${Math.abs(pe.avgDeltaDays)} วัน`, cls: "text-emerald-300" }
                          : pe.avgDeltaDays > 0.5
                            ? { label: `ช้ากว่าแผน ~${pe.avgDeltaDays} วัน`, cls: "text-rose-300" }
                            : { label: "ตามแผนโดยประมาณ", cls: "text-sky-300" };
                    return (
                      <div
                        key={pe.memberId || pe.name}
                        className="rounded-xl border border-white/10 bg-slate-950/50 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-white">{pe.name}</p>
                            {pace && (
                              <p className={`text-[11px] ${pace.cls}`}>{pace.label}</p>
                            )}
                          </div>
                          {isAdmin && (
                            <p className="text-xs tabular-nums text-amber-200/90">
                              ฿{baht(pe.wageTotal)}
                            </p>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-200">
                            ทำงาน {pe.daysWorked} วัน
                          </span>
                          {pe.daysHalf > 0 && (
                            <span className="rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-slate-300">
                              ครึ่งวัน {pe.daysHalf}
                            </span>
                          )}
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-200">
                            ลา {pe.daysLeave} วัน
                          </span>
                          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-200">
                            ป่วย {pe.daysSick} วัน
                          </span>
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
                            สำเร็จ {pe.tasksDone}
                          </span>
                          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-violet-200">
                            ดำเนินการ {pe.tasksInProgress}
                          </span>
                          {pe.tasksOverdue > 0 && (
                            <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-300">
                              ล่าช้า {pe.tasksOverdue}
                            </span>
                          )}
                          <span className="rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-slate-400">
                            ลิงก์ To-do {pe.taskLinks}
                          </span>
                        </div>

                        {pe.tasks.length > 0 ? (
                          <ul className="mt-2 space-y-1.5 border-t border-white/5 pt-2">
                            {pe.tasks.slice(0, 12).map((tk) => (
                              <li key={tk.taskId} className="text-[11px]">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span
                                    className={
                                      tk.overdue
                                        ? "font-medium text-rose-300"
                                        : tk.status === "done"
                                          ? "text-emerald-300"
                                          : "text-slate-200"
                                    }
                                  >
                                    {tk.title}
                                  </span>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-slate-500">{tk.projectName}</span>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-slate-500">
                                    {tk.status === "done"
                                      ? "สำเร็จ"
                                      : tk.status === "in_progress"
                                        ? "กำลังทำ"
                                        : tk.status === "blocked"
                                          ? "ติดขัด"
                                          : tk.status}
                                    {tk.percent ? ` ${Math.round(tk.percent)}%` : ""}
                                  </span>
                                  {tk.overdue && (
                                    <span className="rounded bg-rose-500/20 px-1 text-[10px] text-rose-300">
                                      เลยแผน
                                    </span>
                                  )}
                                  {tk.deltaDays != null && tk.status === "done" && (
                                    <span
                                      className={
                                        tk.deltaDays > 0
                                          ? "text-rose-400"
                                          : tk.deltaDays < 0
                                            ? "text-emerald-400"
                                            : "text-slate-500"
                                      }
                                    >
                                      {tk.deltaDays > 0
                                        ? `ช้า ${tk.deltaDays} วัน`
                                        : tk.deltaDays < 0
                                          ? `เร็ว ${Math.abs(tk.deltaDays)} วัน`
                                          : "ตรงแผน"}
                                    </span>
                                  )}
                                </div>
                              </li>
                            ))}
                            {pe.tasks.length > 12 && (
                              <li className="text-[10px] text-slate-600">
                                + อีก {pe.tasks.length - 12} งาน
                              </li>
                            )}
                          </ul>
                        ) : (
                          <p className="mt-2 text-[10px] text-slate-600">
                            ยังไม่มีรายชื่องานผูกในช่วงนี้ — มีแต่บันทึกเวลา
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
              <div className="mb-3">
                <div className="text-sm font-medium text-slate-200">
                  เหตุการณ์หน้างาน (ช่วงที่เลือก)
                </div>
                <p className="text-[11px] text-slate-500">
                  จัดกลุ่มตามประเภท · แสดงเนื้อหาและผู้บันทึก
                </p>
              </div>
              {data.events.length === 0 ? (
                <p className="text-xs text-slate-500">ไม่มีเหตุการณ์ในช่วงนี้</p>
              ) : (
                <div className="max-h-[28rem] space-y-4 overflow-y-auto pr-1">
                  {(() => {
                    const order = Object.keys(EVENT_TYPE_LABEL);
                    const groups = new Map<string, typeof data.events>();
                    for (const ev of data.events) {
                      const k = ev.event_type || "note";
                      if (!groups.has(k)) groups.set(k, []);
                      groups.get(k)!.push(ev);
                    }
                    const keys = [
                      ...order.filter((k) => groups.has(k)),
                      ...Array.from(groups.keys()).filter((k) => !order.includes(k)),
                    ];
                    return keys.map((k) => {
                      const list = groups.get(k) || [];
                      const label = EVENT_TYPE_LABEL[k] || k;
                      return (
                        <div key={k} className="rounded-xl border border-white/10 bg-slate-950/40">
                          <div className="flex items-center justify-between border-b border-white/5 px-3 py-2">
                            <span className="text-xs font-semibold text-slate-100">
                              {label}
                            </span>
                            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
                              {list.length} รายการ
                            </span>
                          </div>
                          <ul className="divide-y divide-white/5">
                            {list.map((ev) => (
                              <li key={ev.id} className="px-3 py-2.5 text-[11px]">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <span className="font-medium text-slate-100">
                                    {ev.title}
                                  </span>
                                  <span className="shrink-0 tabular-nums text-slate-500">
                                    {ev.event_date || "—"}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[10px] text-slate-500">
                                  {ev.project_name}
                                  {ev.recorded_by_name
                                    ? ` · โดย ${ev.recorded_by_name}`
                                    : ev.recorded_by_email
                                      ? ` · ${ev.recorded_by_email}`
                                      : ""}
                                  {ev.amount && Number(ev.amount) > 0
                                    ? ` · ฿${baht(Number(ev.amount))}`
                                    : ""}
                                </div>
                                {ev.detail ? (
                                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
                                    {ev.detail}
                                  </p>
                                ) : (
                                  <p className="mt-1 text-[10px] text-slate-600">
                                    ไม่มีรายละเอียดเพิ่มเติม
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function OrgOverviewClient(props: any) {
  return (
    <FeatureGate featureKey="org_overview" title="ไม่มีสิทธิ์เข้าหน้านี้">
      <OrgOverviewClientInner {...props} />
    </FeatureGate>
  );
}
