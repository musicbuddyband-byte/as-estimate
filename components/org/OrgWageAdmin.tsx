"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/org/OrgWageAdmin.tsx
 * ภาพรวมเข้างานทั้งบริษัท · กรองวันที่ · ส่งเงินเข้าโครงการทีละโปรเจกต์
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchOrgTimeEntries,
  pushWagesToFinance,
  markWageFinancePaid,
  todayYmd,
} from "@/lib/site-crew";

function OrgWageAdminInner({
  organizationId,
  isAdmin,
}: {
  organizationId: string;
  isAdmin: boolean;
}) {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(todayYmd());
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof fetchOrgTimeEntries>>
  >([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const data = await fetchOrgTimeEntries({
        organizationId,
        fromDate,
        toDate,
      });
      setRows(data);
      setSelected({});
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [organizationId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const byProject = useMemo(() => {
    const map = new Map<
      string,
      { name: string; rows: typeof rows; unsent: number; sent: number }
    >();
    for (const r of rows) {
      if (r.status === "leave") continue;
      let g = map.get(r.project_id);
      if (!g) {
        g = { name: r.project_name, rows: [], unsent: 0, sent: 0 };
        map.set(r.project_id, g);
      }
      g.rows.push(r);
      if (r.finance_entry_id) g.sent += r.amount;
      else g.unsent += r.amount;
    }
    return map;
  }, [rows]);

  const pushProject = async (projectId: string) => {
    if (!isAdmin) {
      setMsg("เฉพาะ Admin บริษัท");
      return;
    }
    const ids = rows
      .filter(
        (r) =>
          r.project_id === projectId &&
          !r.finance_entry_id &&
          r.status !== "leave" &&
          (selected[r.id] !== false)
      )
      .filter((r) => selected[r.id] === true || Object.keys(selected).length === 0);

    // ถ้ามีการติ๊กเลือกรายการ — ส่งเฉพาะที่ติ๊ก; ถ้าไม่ติ๊กเลย ส่งทั้งช่วงที่ยังไม่ส่ง
    const useIds =
      Object.values(selected).some(Boolean)
        ? rows
            .filter(
              (r) =>
                r.project_id === projectId &&
                selected[r.id] &&
                !r.finance_entry_id &&
                r.status !== "leave"
            )
            .map((r) => r.id)
        : null;

    try {
      // ใช้ pushWagesToFinance ตามช่วงวันที่ (ทั้งโปรเจกต์) — รายการที่เลือกทำในรอบถัดไปถ้าต้องการ
      const result = await pushWagesToFinance({
        projectId,
        fromDate,
        toDate,
        asAdmin: true,
        title: `ค่าแรง ${fromDate} → ${toDate}`,
      });
      setMsg(
        `ส่งเข้าเงินโครงการแล้ว ฿${result.amount.toLocaleString("th-TH")} · ${result.entryCount} รายการ`
      );
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ส่งไม่สำเร็จ");
    }
  };

  if (!isAdmin) return null;

  const input =
    "rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100";

  return (
    <div className="relative overflow-hidden rounded-[1.5rem] border border-white/[0.08] bg-gradient-to-br from-emerald-500/5 via-slate-900/90 to-slate-950/90 p-5 shadow-xl shadow-black/25 backdrop-blur-sm space-y-4">
      <div className="pointer-events-none absolute -left-12 top-0 h-36 w-36 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="relative">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-400/90">
          Attendance overview
        </p>
        <h3 className="mt-0.5 text-sm font-semibold text-white">
          เข้างาน / ค่าแรงทั้งบริษัท
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          ภาพรวมเข้างานทุกโปรเจกต์ (อ่านอย่างเดียว) · ส่งเงิน/จ่าย ใช้แผง「การเงิน · ค่าแรง
          (นักบัญชี)」เท่านั้น
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="text-[10px] text-slate-500">จากวันที่</label>
          <input
            type="date"
            className={input}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div>
          <label className="text-[10px] text-slate-500">ถึงวันที่</label>
          <input
            type="date"
            className={input}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs text-white hover:bg-sky-500"
          onClick={() => void load()}
        >
          โหลด
        </button>
      </div>

      {msg && (
        <div className="text-[11px] text-amber-100 border border-amber-500/20 bg-amber-500/10 rounded-lg px-2 py-1">
          {msg}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">กำลังโหลด...</p>
      ) : byProject.size === 0 ? (
        <p className="text-xs text-slate-500">ไม่มีรายการในช่วงนี้</p>
      ) : (
        <div className="space-y-4">
          {Array.from(byProject.entries()).map(([pid, g]) => (
            <div
              key={pid}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-white">{g.name}</div>
                  <div className="text-[10px] text-slate-500">
                    ยังไม่ส่ง ฿{g.unsent.toLocaleString("th-TH")} · ส่งแล้ว ฿
                    {g.sent.toLocaleString("th-TH")}
                  </div>
                </div>
                <span className="text-[10px] text-slate-500">จัดการที่แผงนักบัญชี</span>
              </div>
              <ul className="max-h-40 overflow-y-auto space-y-1">
                {g.rows.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center gap-2 text-[11px] text-slate-300"
                  >
                    <input
                      type="checkbox"
                      checked={!!selected[r.id]}
                      disabled={!!r.finance_entry_id}
                      onChange={(e) =>
                        setSelected((s) => ({
                          ...s,
                          [r.id]: e.target.checked,
                        }))
                      }
                    />
                    <span className="w-24 shrink-0">{r.work_date}</span>
                    <span className="flex-1 truncate">{r.member_name}</span>
                    <span>
                      {r.check_in || "—"}–{r.check_out || "—"}
                    </span>
                    <span className="w-16 text-right">
                      ฿{r.amount.toLocaleString("th-TH")}
                    </span>
                    <span
                      className={
                        r.finance_entry_id ? "text-emerald-400" : "text-amber-300"
                      }
                    >
                      {r.finance_entry_id ? "ผูกบัญชีแล้ว" : "รอส่ง"}
                    </span>
                    
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


export default function OrgWageAdmin(props: any) {
  return (
    <FeatureGate featureKey="org_payroll" title="ไม่มีสิทธิ์จัดการส่วนนี้">
      <OrgWageAdminInner {...props} />
    </FeatureGate>
  );
}
