"use client";

/**
 * วางที่: src/components/finance/ProjectFinanceClient.tsx
 * P1b เงินโครงการ — ประเภทขยาย · แผนรับ/จ่าย · ฟิลเตอร์ · กราฟ · งบ BOQ
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import FinanceTypePie from "@/components/finance/FinanceTypePie";
import { createClient } from "@/lib/supabase";
import { loadUserFeatures, canUse } from "@/lib/features";
import {
  type Milestone,
  type CashEntry,
  type CashAllocation,
  type BoqBudget,
  type MilestoneStatus,
  type EntryType,
  type CostGroup,
  type WorkCategory,
  WORK_CATEGORIES,
  ENTRY_TYPE_LABEL,
  COST_GROUP_LABEL,
  fetchMilestones,
  fetchCashEntries,
  fetchCashEntryWageLines,
  type WageLineDetail,
  fetchAllocations,
  fetchBoqBudgets,
  fetchProjectHead,
  summarizeFinance,
  filterAndSum,
  daysUntil,
  milestoneLabel,
  MILESTONE_STATUS_LABEL,
  BUCKET_LABEL,
  DIRECTION_LABEL,
  DEFAULT_RECIPIENTS,
  readBoqKpiFromStorage,
  syncBoqBudgetsFromKpi,
  kpiSnapshotToBudgets,
  withOverheadBudget,
  analyzeLiquidity,
  planPayRisk,
  nextPlanReceiveDate,
  type BoqKpiSnapshot,
} from "@/lib/site-finance";

type Tab = "dashboard" | "milestones" | "cash" | "alloc" | "boq";

const ENTRY_TYPES: EntryType[] = [
  "income",
  "expense",
  "plan_pay",
  "plan_receive",
  "loan",
  "reserve_pay",
  "debt_pay",
];

function formatBaht(n: number) {
  return `฿${Number(n || 0).toLocaleString("th-TH", {
    maximumFractionDigits: 0,
  })}`;
}

function CashPositionChart({
  balance,
  income,
  expense,
  planPay,
  planReceive,
  loan,
  debtOutstanding,
}: {
  balance: number;
  income: number;
  expense: number;
  planPay: number;
  planReceive: number;
  loan: number;
  debtOutstanding: number;
}) {
  const max = Math.max(balance, income, expense, planPay, planReceive, loan, debtOutstanding, 1);
  const h = (v: number) => `${Math.max(v > 0 ? 8 : 4, (Math.abs(v) / max) * 120)}px`;

  const bars: {
    key: string;
    label: string;
    value: number;
    color: string;
    hint: string;
  }[] = [
    {
      key: "balance",
      label: "ใช้ได้ตอนนี้",
      value: balance,
      color: "bg-gradient-to-t from-sky-700 to-sky-400 shadow-sky-900/30",
      hint: "เงินหมุนได้จริง",
    },
    {
      key: "income",
      label: "รับจริง",
      value: income,
      color: "bg-gradient-to-t from-blue-800 to-blue-400 shadow-blue-900/20",
      hint: "รายรับที่เข้าแล้ว",
    },
    {
      key: "expense",
      label: "จ่ายจริง",
      value: expense,
      color: "bg-gradient-to-t from-rose-800 to-rose-400 shadow-rose-900/20",
      hint: "รายจ่ายที่ออกแล้ว",
    },
    {
      key: "planPay",
      label: "แผนจ่าย",
      value: planPay,
      color: "bg-gradient-to-t from-red-800 to-red-400/90 shadow-red-900/20",
      hint: "ค้างจ่ายตามแผน (ยังไม่จ่าย)",
    },
    {
      key: "planReceive",
      label: "แผนรับ",
      value: planReceive,
      color: "bg-gradient-to-t from-emerald-800 to-emerald-400 shadow-emerald-900/20",
      hint: "รอรับตามแผน (ยังไม่เข้า)",
    },
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-5">
      <div className="mb-1 text-sm font-medium">สถานะเงิน (จริง vs แผน)</div>
      <p className="text-[11px] text-slate-400 mb-4 leading-relaxed">
        แท่งซ้ายสุดคือเงินที่ใช้ได้จริงตอนนี้ — ไม่ใช่ผลรวมแผน
        · แผนจ่าย/แผนรับแยกชัดเพื่อดูภาระข้างหน้า
      </p>
      <div className="flex items-end justify-between gap-2 sm:gap-3 h-40 px-1">
        {bars.map((b) => (
          <div key={b.key} className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
            <div
              className={`text-[10px] font-medium tabular-nums ${
                b.key === "balance"
                  ? "text-sky-300"
                  : b.key === "expense" || b.key === "planPay"
                    ? "text-red-300/90"
                    : "text-slate-300"
              }`}
            >
              {formatBaht(b.value)}
            </div>
            <div
              className={`w-full max-w-[3rem] mx-auto rounded-t-md ${b.color} shadow-lg`}
              style={{ height: h(b.value) }}
              title={`${b.hint}: ${formatBaht(b.value)}`}
            />
            <div className="text-[10px] text-slate-400 text-center leading-tight">
              {b.label}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <div className="text-slate-500">กู้ยืมสะสม</div>
          <div className="text-orange-300 font-medium">{formatBaht(loan)}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <div className="text-slate-500">หนี้สินคงเหลือ</div>
          <div
            className={`font-medium ${
              debtOutstanding > 0 ? "text-rose-300" : "text-slate-300"
            }`}
          >
            {formatBaht(debtOutstanding)}
          </div>
        </div>
      </div>
      <p className="mt-3 text-[10px] text-slate-500 leading-relaxed">
        อ่านยังไง: ดู「ใช้ได้ตอนนี้」ก่อนเสมอ ถ้าแผนจ่ายสูงกว่าใช้ได้ตอนนี้ + แผนรับที่เข้าก่อนกำหนดจ่าย
        → เสี่ยงสภาพคล่อง (ดูการ์ดเตือนด้านบน)
      </p>
    </div>
  );
}

function CategoryCompareBars({
  budgets,
  actualByCat,
}: {
  budgets: BoqBudget[];
  actualByCat: Record<string, number>;
}) {
  const rows = WORK_CATEGORIES.map((cat) => {
    const b = budgets.find((x) => x.work_category === cat);
    const budget = Number(b?.material_amount || 0) + Number(b?.labor_amount || 0);
    const actual = actualByCat[cat] || 0;
    return { cat, budget, actual };
  });
  const max = Math.max(...rows.map((r) => Math.max(r.budget, r.actual)), 1);

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.cat} className="space-y-1">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>{r.cat}</span>
            <span className="text-slate-500">
              จริง {formatBaht(r.actual)} / งบ {formatBaht(r.budget)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/5 overflow-hidden flex">
            <div
              className="h-full bg-sky-500/80 rounded-full"
              style={{ width: `${(r.budget / max) * 100}%` }}
              title="งบ BOQ"
            />
          </div>
          <div className="h-2.5 rounded-full bg-white/5 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                r.actual > r.budget && r.budget > 0
                  ? "bg-red-400/90"
                  : "bg-emerald-400/80"
              }`}
              style={{ width: `${(r.actual / max) * 100}%` }}
              title="จ่ายจริง"
            />
          </div>
        </div>
      ))}
      <div className="flex gap-4 text-[10px] text-slate-500 pt-1">
        <span className="flex items-center gap-1">
          <span className="w-3 h-1.5 rounded bg-sky-500/80" /> งบ BOQ
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-1.5 rounded bg-emerald-400/80" /> จ่ายจริง
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-1.5 rounded bg-red-400/90" /> เกินงบ
        </span>
      </div>
    </div>
  );
}

export default function ProjectFinanceClient({
  projectId,
}: {
  projectId: string;
}) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [projectName, setProjectName] = useState("โปรเจกต์");
  const [overheadPct, setOverheadPct] = useState(0);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [entries, setEntries] = useState<CashEntry[]>([]);
  const [wageOpenId, setWageOpenId] = useState<string | null>(null);
  const [wageLines, setWageLines] = useState<WageLineDetail[]>([]);
  const [wageLoading, setWageLoading] = useState(false);
  const [allocations, setAllocations] = useState<CashAllocation[]>([]);
  const [budgets, setBudgets] = useState<BoqBudget[]>([]);
  const [kpiSnap, setKpiSnap] = useState<BoqKpiSnapshot | null>(null);
  const [syncingBoq, setSyncingBoq] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<Tab>("dashboard");

  // filters
  const [fType, setFType] = useState<EntryType | "">("");
  const [fWork, setFWork] = useState("");
  const [fGroup, setFGroup] = useState<CostGroup | "">("");
  const [fMilestone, setFMilestone] = useState("");

  // milestone form
  const [editingMid, setEditingMid] = useState<string | null>(null);
  const [mName, setMName] = useState("");
  const [mAmount, setMAmount] = useState("");
  const [mPercent, setMPercent] = useState("");
  const [mDate, setMDate] = useState("");

  // cash form
  const [editingEid, setEditingEid] = useState<string | null>(null);
  const [eType, setEType] = useState<EntryType>("expense");
  const [eTitle, setETitle] = useState("");
  const [eAmount, setEAmount] = useState("");
  const [eDate, setEDate] = useState("");
  const [eDue, setEDue] = useState("");
  const [eCategory, setECategory] = useState("");
  const [eWork, setEWork] = useState("");
  const [eGroup, setEGroup] = useState<CostGroup | "">("");
  const [eMilestoneId, setEMilestoneId] = useState("");

  // alloc form
  const [editingAid, setEditingAid] = useState<string | null>(null);
  const [aLabel, setALabel] = useState("");
  const [aBucket, setABucket] =
    useState<CashAllocation["bucket"]>("reserve");
  const [aAmount, setAAmount] = useState("");
  const [aDirection, setADirection] =
    useState<"deposit" | "withdraw">("deposit");
  const [aRecipient, setARecipient] = useState("ธนาคาร");
  const [aRecipientCustom, setARecipientCustom] = useState("");

  // boq form
  const [boqCat, setBoqCat] = useState<WorkCategory>("โครงสร้าง");
  const [boqMat, setBoqMat] = useState("");
  const [boqLab, setBoqLab] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [m, e, a, b, head] = await Promise.all([
        fetchMilestones(projectId),
        fetchCashEntries(projectId),
        fetchAllocations(projectId),
        fetchBoqBudgets(projectId),
        fetchProjectHead(projectId),
      ]);
      setMilestones(m);
      setEntries(e);
      setAllocations(a);
      setBudgets(b);
      setProjectName(head.name);
      setOverheadPct(head.overhead_percent);
      setKpiSnap(readBoqKpiFromStorage(projectId));
      setMsg("");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    setEDate(new Date().toISOString().slice(0, 10));
  }, []);

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setAllowed(false);
        setLoading(false);
        return;
      }
      const { features } = await loadUserFeatures(user.id);
      const ok =
        canUse(features, "site_finance") ||
        features["site_finance"] === undefined;
      setAllowed(ok);
      if (ok) await reload();
      else setLoading(false);
    };
    void init();
  }, [reload]);

  const summary = useMemo(
    () => summarizeFinance(milestones, entries, allocations),
    [milestones, entries, allocations]
  );

  const milestoneMap = useMemo(() => {
    const map = new Map<string, Milestone>();
    milestones.forEach((m) => map.set(m.id, m));
    return map;
  }, [milestones]);

  const liq7 = useMemo(
    () => analyzeLiquidity(entries, summary.balance, 7),
    [entries, summary.balance]
  );
  const liq14 = useMemo(
    () => analyzeLiquidity(entries, summary.balance, 14),
    [entries, summary.balance]
  );
  const nextReceive = useMemo(
    () => nextPlanReceiveDate(entries),
    [entries]
  );

  const filtered = useMemo(
    () =>
      filterAndSum(entries, {
        entryType: fType,
        workCategory: fWork,
        costGroup: fGroup,
        milestoneId: fMilestone,
      }),
    [entries, fType, fWork, fGroup, fMilestone]
  );

  const actualByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      if (e.entry_type !== "expense" && e.entry_type !== "debt_pay") continue;
      if (!e.work_category) continue;
      map[e.work_category] =
        (map[e.work_category] || 0) + Number(e.amount || 0);
    }
    return map;
  }, [entries]);

  // ---------- milestones ----------
  const resetMilestoneForm = () => {
    setEditingMid(null);
    setMName("");
    setMAmount("");
    setMPercent("");
    setMDate("");
  };

  const startEditMilestone = (m: Milestone) => {
    setEditingMid(m.id);
    setMName(m.name);
    setMAmount(String(m.amount ?? ""));
    setMPercent(m.percent != null ? String(m.percent) : "");
    setMDate(m.planned_date || "");
    setTab("milestones");
  };

  const saveMilestone = async () => {
    if (!mName.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (editingMid) {
      const { error } = await supabase
        .from("project_payment_milestones")
        .update({
          name: mName.trim(),
          amount: Number(mAmount) || 0,
          percent: mPercent ? Number(mPercent) : null,
          planned_date: mDate || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingMid);
      if (error) setMsg(error.message);
      else {
        resetMilestoneForm();
        await reload();
      }
      return;
    }

    const seq =
      milestones.reduce((max, x) => Math.max(max, x.sequence), 0) + 1;
    const { error } = await supabase.from("project_payment_milestones").insert({
      project_id: projectId,
      name: mName.trim(),
      sequence: seq,
      amount: Number(mAmount) || 0,
      percent: mPercent ? Number(mPercent) : null,
      planned_date: mDate || null,
      status: "planned",
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      resetMilestoneForm();
      await reload();
    }
  };

  const setMilestoneStatus = async (id: string, status: MilestoneStatus) => {
    const supabase = createClient();
    const patch: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (status === "delivered")
      patch.delivered_at = new Date().toISOString().slice(0, 10);
    if (status === "received")
      patch.received_at = new Date().toISOString().slice(0, 10);

    const { error } = await supabase
      .from("project_payment_milestones")
      .update(patch)
      .eq("id", id);
    if (error) {
      setMsg(error.message);
      return;
    }

    if (status === "received") {
      const m = milestones.find((x) => x.id === id);
      if (m && Number(m.amount) > 0) {
        const already = entries.some(
          (e) => e.milestone_id === id && e.entry_type === "income"
        );
        if (
          !already &&
          confirm(
            `สร้างรายรับ ${formatBaht(Number(m.amount))} จากงวด「${m.name}」ไหม?`
          )
        ) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          await supabase.from("project_cash_entries").insert({
            project_id: projectId,
            entry_type: "income",
            title: `รับเงินงวด: ${m.name}`,
            amount: Number(m.amount) || 0,
            entry_date: new Date().toISOString().slice(0, 10),
            category: "งวดงาน",
            milestone_id: id,
            created_by: user?.id,
          });
        }
      }
    }
    await reload();
  };

  const deleteMilestone = async (id: string) => {
    if (!confirm("ลบงวดนี้?")) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("project_payment_milestones")
      .delete()
      .eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (editingMid === id) resetMilestoneForm();
      await reload();
    }
  };

  // ---------- cash ----------
  const resetEntryForm = () => {
    setEditingEid(null);
    setEType("expense");
    setETitle("");
    setEAmount("");
    setECategory("");
    setEWork("");
    setEGroup("");
    setEMilestoneId("");
    setEDue("");
    setEDate(new Date().toISOString().slice(0, 10));
  };

  const toggleWageDetail = async (e: CashEntry) => {
    if (wageOpenId === e.id) {
      setWageOpenId(null);
      setWageLines([]);
      return;
    }
    setWageOpenId(e.id);
    setWageLoading(true);
    try {
      const lines = await fetchCashEntryWageLines(e.id, projectId);
      setWageLines(lines);
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "โหลดรายละเอียดค่าแรงไม่สำเร็จ");
      setWageLines([]);
    } finally {
      setWageLoading(false);
    }
  };

  const startEditEntry = (e: CashEntry) => {
    setEditingEid(e.id);
    setEType(e.entry_type);
    setETitle(e.title);
    setEAmount(String(e.amount ?? ""));
    setEDate(e.entry_date || "");
    setEDue(e.due_date || "");
    setECategory(e.category || "");
    setEWork(e.work_category || "");
    setEGroup(e.cost_group || "");
    setEMilestoneId(e.milestone_id || "");
    setTab("cash");
  };

  const saveEntry = async () => {
    if (!eTitle.trim()) return;

    // เตือนเมื่อบันทึกแผนจ่ายที่อาจทำให้สภาพคล่องช่วงสั้นติดลบ
    if (eType === "plan_pay") {
      const due = eDue || eDate || null;
      const amount = Number(eAmount) || 0;
      if (due && amount > 0) {
        const ghost: CashEntry = {
          id: editingEid || "__new__",
          project_id: projectId,
          entry_type: "plan_pay",
          title: eTitle.trim(),
          amount,
          entry_date: eDate || new Date().toISOString().slice(0, 10),
          category: eCategory || null,
          milestone_id: eMilestoneId || null,
          slip_url: null,
          note: null,
          work_category: eWork || null,
          cost_group: (eGroup || null) as CashEntry["cost_group"],
          due_date: due,
          is_settled: false,
          settled_at: null,
        };
        const trial = editingEid
          ? entries.map((x) => (x.id === editingEid ? ghost : x))
          : [...entries, ghost];
        const bal = summary.balance;
        const risk = planPayRisk(ghost, trial, bal);
        const win = analyzeLiquidity(trial, bal, 7);
        if (risk === "risk" || win.gap < 0) {
          const nr = nextPlanReceiveDate(trial);
          const ok = confirm(
            [
              "แผนจ่ายนี้อาจทำให้เงินไม่พอในช่วงใกล้กำหนด",
              `ยอด ${formatBaht(amount)} ครบ ${due}`,
              `ช่องว่าง 7 วันคาดว่า ${formatBaht(win.gap)}`,
              nr
                ? `แผนรับถัดไป: ${nr}`
                : "ยังไม่มีแผนรับในช่วงนี้",
              "",
              "บันทึกอยู่ดี หรือกดยกเลิกเพื่อปรับวัน/ยอด?",
            ].join("\n")
          );
          if (!ok) return;
        }
      }
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const isPlan = eType === "plan_pay" || eType === "plan_receive";
    const payload = {
      entry_type: eType,
      title: eTitle.trim(),
      amount: Number(eAmount) || 0,
      entry_date: eDate || new Date().toISOString().slice(0, 10),
      category: eCategory || null,
      milestone_id: eMilestoneId || null,
      work_category: eWork || null,
      cost_group: eGroup || null,
      due_date: isPlan ? eDue || eDate || null : eDue || null,
    };

    if (editingEid) {
      const { error } = await supabase
        .from("project_cash_entries")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", editingEid);
      if (error) setMsg(error.message);
      else {
        resetEntryForm();
        await reload();
      }
      return;
    }

    const { error } = await supabase.from("project_cash_entries").insert({
      project_id: projectId,
      ...payload,
      is_settled: false,
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      resetEntryForm();
      await reload();
    }
  };

  const settleEntry = async (e: CashEntry) => {
    const label =
      e.entry_type === "income" ||
      e.entry_type === "plan_receive" ||
      e.entry_type === "loan"
        ? "รับแล้ว"
        : "จ่ายแล้ว";
    if (!confirm(`ยืนยัน「${label}」สำหรับรายการนี้?`)) return;
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);

    const { error } = await supabase
      .from("project_cash_entries")
      .update({
        is_settled: true,
        settled_at: today,
        updated_at: new Date().toISOString(),
      })
      .eq("id", e.id);
    if (error) {
      setMsg(error.message);
      return;
    }

    // สร้างรายการจริงคู่กัน
    if (e.entry_type === "plan_pay" || e.entry_type === "plan_receive") {
      const realType: EntryType =
        e.entry_type === "plan_pay" ? "expense" : "income";
      const {
        data: { user },
      } = await supabase.auth.getUser();
      await supabase.from("project_cash_entries").insert({
        project_id: projectId,
        entry_type: realType,
        title: e.title,
        amount: e.amount,
        entry_date: today,
        category: e.category,
        milestone_id: e.milestone_id,
        work_category: e.work_category,
        cost_group: e.cost_group,
        created_by: user?.id,
      });
    }
    await reload();
  };

  const deleteEntry = async (id: string) => {
    if (!confirm("ลบรายการนี้?")) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("project_cash_entries")
      .delete()
      .eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (editingEid === id) resetEntryForm();
      await reload();
    }
  };

  // ---------- allocations ----------
  const resetAllocForm = () => {
    setEditingAid(null);
    setALabel("");
    setABucket("reserve");
    setAAmount("");
    setADirection("deposit");
    setARecipient("ธนาคาร");
    setARecipientCustom("");
  };

  const startEditAlloc = (a: CashAllocation) => {
    setEditingAid(a.id);
    setALabel(a.label);
    setABucket(a.bucket);
    setAAmount(String(a.amount ?? ""));
    setADirection(a.direction || "deposit");
    const r = a.recipient || "ธนาคาร";
    if (DEFAULT_RECIPIENTS.includes(r)) {
      setARecipient(r);
      setARecipientCustom("");
    } else {
      setARecipient("__custom__");
      setARecipientCustom(r);
    }
    setTab("alloc");
  };

  const saveAlloc = async () => {
    if (!aLabel.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const recipient =
      aRecipient === "__custom__"
        ? aRecipientCustom.trim() || null
        : aRecipient;

    const payload = {
      label: aLabel.trim(),
      bucket: aBucket,
      amount: Number(aAmount) || 0,
      direction: aDirection,
      recipient,
    };

    if (editingAid) {
      const { error } = await supabase
        .from("project_cash_allocations")
        .update(payload)
        .eq("id", editingAid);
      if (error) setMsg(error.message);
      else {
        resetAllocForm();
        await reload();
      }
      return;
    }

    const { error } = await supabase.from("project_cash_allocations").insert({
      project_id: projectId,
      ...payload,
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      resetAllocForm();
      await reload();
    }
  };

  const deleteAlloc = async (id: string) => {
    if (!confirm("ลบรายการจัดสรร?")) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("project_cash_allocations")
      .delete()
      .eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (editingAid === id) resetAllocForm();
      await reload();
    }
  };

  // ---------- BOQ budget ----------
  /** ดึงยอดจาก snapshot ที่หน้า BOQ รวมคำนวณไว้ แล้วบันทึกลง DB */
  const syncFromBoq = async () => {
    setSyncingBoq(true);
    try {
      await syncBoqBudgetsFromKpi(projectId);
      setMsg("ซิงก์งบจาก BOQ แล้ว");
      await reload();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "ซิงก์ BOQ ไม่สำเร็จ");
    }
    setSyncingBoq(false);
  };

  /** แก้ทีละหมวดด้วยมือ (กรณีต้องการ override) */
  const saveBoqBudget = async () => {
    const supabase = createClient();
    const { error } = await supabase.from("project_boq_budgets").upsert(
      {
        project_id: projectId,
        work_category: boqCat,
        material_amount: Number(boqMat) || 0,
        labor_amount: Number(boqLab) || 0,
        note: "แก้ด้วยมือ",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,work_category" }
    );
    if (error) setMsg(error.message);
    else {
      setBoqMat("");
      setBoqLab("");
      await reload();
    }
  };

  /** แสดงงบ: ถ้า DB ว่าง ให้โชว์จาก KPI ชั่วคราว */
  const displayBudgets: BoqBudget[] = (() => {
    // ฐานจาก DB หรือจาก KPI ชั่วคราว
    const base: BoqBudget[] =
      budgets.length > 0
        ? budgets
        : kpiSnap
          ? kpiSnapshotToBudgets(projectId, kpiSnap, overheadPct).map(
              (r, i) => ({
                id: `kpi-${i}`,
                ...r,
              })
            )
          : [];

    // บังคับคำนวณค่าดำเนินการเสมอ (แม้ DB รอบเก่ายังไม่มีแถวนี้)
    const merged = withOverheadBudget(
      projectId,
      base,
      overheadPct,
      kpiSnap
    ).map((r, i) => ({
      id:
        base.find((b) => b.work_category === r.work_category)?.id ||
        `calc-${i}`,
      project_id: projectId,
      work_category: r.work_category,
      material_amount: Number(r.material_amount) || 0,
      labor_amount: Number(r.labor_amount) || 0,
      note: r.note ?? null,
    }));
    return merged;
  })();

  // ---------- render helpers ----------
  if (allowed === false) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
        แพ็กเกจนี้ยังไม่รวม「เงินโครงการ」— กรุณาอัปเกรดหรือเปิดฟีเจอร์
        site_finance
      </div>
    );
  }

  if (loading || allowed === null) {
    return (
      <div className="text-sm text-slate-400 p-4">กำลังโหลดเงินโครงการ...</div>
    );
  }

  const card =
    "rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1 backdrop-blur";
  const input =
    "w-full px-3 py-2 rounded-xl bg-[#0B0F1A] border border-white/10 text-sm focus:outline-none focus:border-sky-500/50";
  const btn =
    "px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-medium disabled:opacity-50 transition";
  const btnGhost =
    "px-3 py-2 rounded-xl border border-white/15 text-sm text-slate-300 hover:bg-white/5 transition";

  const needsDue = eType === "plan_pay" || eType === "plan_receive";

  return (
    <div className="space-y-5 text-white">
      {/* Header */}
      <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-sky-500/10 via-transparent to-violet-500/10 p-5">
        <div className="text-[11px] uppercase tracking-wider text-sky-300/80">
          รายงานบัญชีโครงการ
        </div>
        <h1 className="text-xl md:text-2xl font-semibold mt-1">{projectName}</h1>
        <p className="text-xs text-slate-400 mt-1">
          เงินโครงการ · งวด · แผนรับจ่าย · งบ BOQ
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1">
        {(
          [
            ["dashboard", "แดชบอร์ด"],
            ["milestones", "งวดงาน"],
            ["cash", "รายรับ–จ่าย"],
            ["alloc", "จัดสรร"],
            ["boq", "งบประมาณ BOQ"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 rounded-xl text-xs border transition ${
              tab === k
                ? "border-sky-500 bg-sky-500/20 text-sky-100"
                : "border-white/10 text-slate-400 hover:border-white/20"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
          {msg}
        </p>
      )}

      {/* ===== Dashboard ===== */}
      {tab === "dashboard" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={card}>
              <div className="text-[11px] text-slate-400">รายรับจริง</div>
              <div className="text-lg font-bold text-emerald-400">
                {formatBaht(summary.income)}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">รายจ่ายจริง</div>
              <div className="text-lg font-bold text-red-400">
                {formatBaht(summary.expense)}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">คงเหลือหมุนได้</div>
              <div className="text-lg font-bold text-sky-300">
                {formatBaht(summary.balance)}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">หนี้สินสะสม</div>
              <div className="text-lg font-bold text-rose-300">
                {formatBaht(summary.debtOutstanding)}
              </div>
              <div className="text-[10px] text-slate-500">
                กู้+สำรอง {formatBaht(summary.loan + summary.reservePay)} −
                ชำระ {formatBaht(summary.debtPay)}
              </div>
            </div>
          </div>

          <FinanceTypePie entries={entries} />


          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className={card}>
              <div className="text-[11px] text-slate-400">วางแผนจ่าย</div>
              <div className="text-base font-semibold text-red-300">
                {formatBaht(summary.planPay)}
              </div>
              {summary.planPayOverdue > 0 && (
                <div className="text-[10px] text-red-400 mt-1">
                  เลยกำหนด {formatBaht(summary.planPayOverdue)}
                </div>
              )}
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">วางแผนรับ</div>
              <div className="text-base font-semibold text-emerald-300">
                {formatBaht(summary.planReceive)}
              </div>
              {summary.planReceiveOverdue > 0 && (
                <div className="text-[10px] text-red-400 mt-1">
                  เลยกำหนด {formatBaht(summary.planReceiveOverdue)}
                </div>
              )}
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">กู้ยืม</div>
              <div className="text-base font-semibold text-orange-300">
                {formatBaht(summary.loan)}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">สำรองจ่าย</div>
              <div className="text-base font-semibold text-yellow-300">
                {formatBaht(summary.reservePay)}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">จัดสรรสุทธิ (ฝาก−ถอน)</div>
              <div className="text-base font-semibold text-violet-300">
                {formatBaht(summary.allocatedNet)}
              </div>
            </div>
          </div>

          {/* สภาพคล่องล่วงหน้า */}
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              liq7.gap < 0
                ? "border-red-500/40 bg-red-500/10"
                : liq7.payDue > 0 && liq7.gap < liq7.payDue * 0.15
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-emerald-500/25 bg-emerald-500/5"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">
                  {liq7.gap < 0
                    ? "⚠ 7 วันข้างหน้า เงินอาจไม่พอ"
                    : liq7.payDue > 0
                      ? "สภาพคล่อง 7 วันข้างหน้า"
                      : "ไม่มีแผนจ่ายใน 7 วัน"}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  เงินหมุนได้ตอนนี้ + แผนรับใน 7 วัน − แผนจ่ายใน 7 วัน
                </p>
              </div>
              <div
                className={`text-lg font-bold tabular-nums ${
                  liq7.gap < 0
                    ? "text-red-300"
                    : "text-emerald-300"
                }`}
              >
                {formatBaht(liq7.gap)}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl bg-black/20 border border-white/5 px-3 py-2">
                <div className="text-slate-500">เงินหมุนได้</div>
                <div className="font-medium text-sky-200">
                  {formatBaht(summary.balance)}
                </div>
              </div>
              <div className="rounded-xl bg-black/20 border border-white/5 px-3 py-2">
                <div className="text-slate-500">ต้องจ่าย ≤7 วัน</div>
                <div className="font-medium text-red-300">
                  {formatBaht(liq7.payDue)}
                </div>
              </div>
              <div className="rounded-xl bg-black/20 border border-white/5 px-3 py-2">
                <div className="text-slate-500">จะรับ ≤7 วัน</div>
                <div className="font-medium text-emerald-300">
                  {formatBaht(liq7.receiveDue)}
                </div>
              </div>
              <div className="rounded-xl bg-black/20 border border-white/5 px-3 py-2">
                <div className="text-slate-500">ช่องว่าง 14 วัน</div>
                <div
                  className={`font-medium ${
                    liq14.gap < 0 ? "text-red-300" : "text-slate-200"
                  }`}
                >
                  {formatBaht(liq14.gap)}
                </div>
              </div>
            </div>
            {liq7.gap < 0 && (
              <div className="text-xs text-red-100/90 leading-relaxed border-t border-red-500/20 pt-2">
                ต้องจ่าย {formatBaht(liq7.payDue)} ภายใน 7 วัน แต่เงินหมุนได้ +
                แผนรับในช่วงนี้ยังไม่พอ · ขาดประมาณ{" "}
                <span className="font-semibold">
                  {formatBaht(Math.abs(liq7.gap))}
                </span>
                {nextReceive ? (
                  <>
                    {" "}
                    · แผนรับถัดไปวันที่ <span className="font-medium">{nextReceive}</span>
                    {liq7.payItems.some(
                      (p) => p.due_date && nextReceive > p.due_date
                    ) && (
                      <span className="text-amber-200">
                        {" "}
                        (ช้ากว่ากำหนดจ่ายบางรายการ)
                      </span>
                    )}
                  </>
                ) : (
                  " · ยังไม่มีแผนรับที่เปิดอยู่"
                )}
                <div className="mt-1 text-red-200/80">
                  แนะนำ: เร่งเก็บงวด / เพิ่มแผนรับหรือกู้ / เลื่อนจ่าย /
                  ถอนสำรอง
                </div>
              </div>
            )}
            {liq7.payItems.length > 0 && (
              <ul className="text-[11px] text-slate-400 space-y-0.5 border-t border-white/5 pt-2">
                {liq7.payItems
                  .slice()
                  .sort((a, b) =>
                    (a.due_date || "").localeCompare(b.due_date || "")
                  )
                  .map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span>
                        {p.title}
                        <span className="text-slate-500"> · ครบ {p.due_date}</span>
                      </span>
                      <span className="text-red-300/90">
                        {formatBaht(p.amount)}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <CashPositionChart
              balance={summary.balance}
              income={summary.income}
              expense={summary.expense}
              planPay={summary.planPay}
              planReceive={summary.planReceive}
              loan={summary.loan}
              debtOutstanding={summary.debtOutstanding}
            />
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="text-sm font-medium mb-1">งบ BOQ vs จ่ายจริง</div>
              <p className="text-[11px] text-slate-400 mb-4">
                เปรียบเทียบตามหมวดงานใหญ่
              </p>
              <CategoryCompareBars
                budgets={displayBudgets}
                actualByCat={actualByCategory}
              />
            </div>
          </div>

          {/* แผนที่เลยกำหนด */}
          {(summary.planPayOverdue > 0 || summary.planReceiveOverdue > 0) && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
              <div className="text-sm font-medium text-red-200 mb-2">
                รายการเลยกำหนด
              </div>
              <ul className="space-y-1 text-sm">
                {entries
                  .filter(
                    (e) =>
                      (e.entry_type === "plan_pay" ||
                        e.entry_type === "plan_receive") &&
                      !e.is_settled &&
                      e.due_date &&
                      e.due_date < new Date().toISOString().slice(0, 10)
                  )
                  .map((e) => (
                    <li
                      key={e.id}
                      className="flex justify-between gap-2 text-red-100/90"
                    >
                      <span>
                        {ENTRY_TYPE_LABEL[e.entry_type]} · {e.title}
                        <span className="text-red-300/70 text-xs ml-2">
                          ครบ {e.due_date}
                        </span>
                      </span>
                      <span>{formatBaht(e.amount)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ===== Milestones ===== */}
      {tab === "milestones" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-4 gap-2">
            <input
              className={input}
              placeholder="ชื่องวด เช่น งวด 1 ฐานราก"
              value={mName}
              onChange={(e) => setMName(e.target.value)}
            />
            <input
              className={input}
              type="number"
              placeholder="จำนวนเงิน"
              value={mAmount}
              onChange={(e) => setMAmount(e.target.value)}
            />
            <input
              className={input}
              type="number"
              placeholder="% งาน"
              value={mPercent}
              onChange={(e) => setMPercent(e.target.value)}
            />
            <input
              className={input}
              type="date"
              value={mDate}
              onChange={(e) => setMDate(e.target.value)}
            />
            <div className="sm:col-span-4 flex gap-2">
              <button type="button" className={btn} onClick={() => void saveMilestone()}>
                {editingMid ? "บันทึกการแก้ไข" : "เพิ่มงวด"}
              </button>
              {editingMid && (
                <button type="button" className={btnGhost} onClick={resetMilestoneForm}>
                  ยกเลิก
                </button>
              )}
            </div>
          </div>
          <ul className="space-y-2">
            {milestones.map((m) => (
              <li
                key={m.id}
                className="rounded-2xl border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <div className="font-medium">
                    #{m.sequence} {m.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {formatBaht(m.amount)}
                    {m.percent != null ? ` · ${m.percent}%` : ""}
                    {m.planned_date ? ` · แผน ${m.planned_date}` : ""}
                    {" · "}
                    {MILESTONE_STATUS_LABEL[m.status]}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    ["planned", "delivered", "invoiced", "received"] as MilestoneStatus[]
                  ).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void setMilestoneStatus(m.id, s)}
                      className={`text-[10px] px-2 py-1 rounded-lg border ${
                        m.status === s
                          ? "border-sky-500 text-sky-200"
                          : "border-white/10 text-slate-400"
                      }`}
                    >
                      {MILESTONE_STATUS_LABEL[s]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => startEditMilestone(m)}
                    className="text-[10px] px-2 py-1 rounded-lg border border-white/20 text-slate-300"
                  >
                    แก้
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteMilestone(m.id)}
                    className="text-[10px] px-2 py-1 rounded-lg border border-red-500/40 text-red-300"
                  >
                    ลบ
                  </button>
                </div>
              </li>
            ))}
            {milestones.length === 0 && (
              <p className="text-sm text-slate-500">ยังไม่มีงวดงาน</p>
            )}
          </ul>
        </div>
      )}

      {/* ===== Cash ===== */}
      {tab === "cash" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-white/10 p-3 grid sm:grid-cols-5 gap-2 items-end">
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">ประเภท</label>
              <select
                className={input}
                value={fType}
                onChange={(e) => setFType(e.target.value as EntryType | "")}
              >
                <option value="">ทั้งหมด</option>
                {ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ENTRY_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">หมวดงาน</label>
              <select
                className={input}
                value={fWork}
                onChange={(e) => setFWork(e.target.value)}
              >
                <option value="">ทั้งหมด</option>
                {WORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">กลุ่ม</label>
              <select
                className={input}
                value={fGroup}
                onChange={(e) => setFGroup(e.target.value as CostGroup | "")}
              >
                <option value="">ทั้งหมด</option>
                <option value="material">ค่าวัสดุ</option>
                <option value="labor">ค่าแรง</option>
                <option value="other">อื่น ๆ</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">งวด</label>
              <select
                className={input}
                value={fMilestone}
                onChange={(e) => setFMilestone(e.target.value)}
              >
                <option value="">ทั้งหมด</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {milestoneLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 px-3 py-2 text-sm">
              <div className="text-[10px] text-sky-300/80">Sum ที่กรอง</div>
              <div className="font-semibold text-sky-100">
                {formatBaht(filtered.total)}
              </div>
              <div className="text-[10px] text-slate-500">
                {filtered.count} รายการ
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-3 lg:grid-cols-4 gap-2">
            <select
              className={input}
              value={eType}
              onChange={(e) => setEType(e.target.value as EntryType)}
            >
              {ENTRY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ENTRY_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
            <input
              className={input}
              placeholder="รายการ"
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
            />
            <input
              className={input}
              type="number"
              placeholder="จำนวน"
              value={eAmount}
              onChange={(e) => setEAmount(e.target.value)}
            />
            <input
              className={input}
              type="date"
              value={eDate}
              onChange={(e) => setEDate(e.target.value)}
            />
            {needsDue && (
              <input
                className={input}
                type="date"
                value={eDue}
                onChange={(e) => setEDue(e.target.value)}
                title="วันครบกำหนด"
                placeholder="วันครบกำหนด"
              />
            )}
            <select
              className={input}
              value={eWork}
              onChange={(e) => setEWork(e.target.value)}
            >
              <option value="">หมวดงาน (ไม่ระบุ)</option>
              {WORK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={eGroup}
              onChange={(e) => setEGroup(e.target.value as CostGroup | "")}
            >
              <option value="">กลุ่ม (ไม่ระบุ)</option>
              <option value="material">ค่าวัสดุ</option>
              <option value="labor">ค่าแรง</option>
              <option value="other">อื่น ๆ</option>
            </select>
            <select
              className={input}
              value={eMilestoneId}
              onChange={(e) => setEMilestoneId(e.target.value)}
            >
              <option value="">ไม่ผูกงวด</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {milestoneLabel(m)}
                </option>
              ))}
            </select>
            <input
              className={input}
              placeholder="หมวดย่อย / หมายเหตุสั้น"
              value={eCategory}
              onChange={(e) => setECategory(e.target.value)}
            />
            <div className="sm:col-span-3 lg:col-span-4 flex gap-2">
              <button type="button" className={btn} onClick={() => void saveEntry()}>
                {editingEid ? "บันทึกการแก้ไข" : "บันทึก"}
              </button>
              {editingEid && (
                <button type="button" className={btnGhost} onClick={resetEntryForm}>
                  ยกเลิก
                </button>
              )}
            </div>
          </div>

          <ul className="space-y-2">
            {filtered.list.map((e) => {
              const linked = e.milestone_id
                ? milestoneMap.get(e.milestone_id)
                : null;
              const dLeft = daysUntil(e.due_date);
              const overdue =
                !e.is_settled &&
                (e.entry_type === "plan_pay" ||
                  e.entry_type === "plan_receive") &&
                dLeft !== null &&
                dLeft < 0;
              const isPlan =
                e.entry_type === "plan_pay" || e.entry_type === "plan_receive";

              return (
                <li
                  key={e.id}
                  className={`rounded-2xl border p-3 flex justify-between gap-2 text-sm ${
                    overdue
                      ? "border-red-500/50 bg-red-500/10"
                      : e.is_settled && isPlan
                        ? "border-white/5 bg-white/[0.02] opacity-60"
                        : "border-white/10"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          e.entry_type === "income" ||
                          e.entry_type === "plan_receive" ||
                          e.entry_type === "loan"
                            ? "text-emerald-400"
                            : e.entry_type === "plan_pay"
                              ? "text-red-300"
                              : e.entry_type === "reserve_pay"
                                ? "text-yellow-300"
                                : e.entry_type === "debt_pay"
                                  ? "text-rose-300"
                                  : "text-red-400"
                        }
                      >
                        {ENTRY_TYPE_LABEL[e.entry_type]}
                      </span>
                      <span className="truncate">{e.title}</span>
                      {e.is_settled && isPlan && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-400">
                          ปิดแล้ว
                        </span>
                      )}
                      {overdue && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/30 text-red-200">
                          เลยกำหนด {Math.abs(dLeft!)} วัน
                        </span>
                      )}
                      {!overdue &&
                        isPlan &&
                        !e.is_settled &&
                        dLeft !== null && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200">
                            อีก {dLeft} วัน
                          </span>
                        )}
                      {e.entry_type === "plan_pay" &&
                        !e.is_settled &&
                        (() => {
                          const risk = planPayRisk(
                            e,
                            entries,
                            summary.balance
                          );
                          if (risk === "risk")
                            return (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/25 text-red-100 border border-red-500/30">
                                เสี่ยง — รับช้ากว่าจ่าย
                              </span>
                            );
                          if (risk === "tight")
                            return (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-100 border border-amber-500/25">
                                กระชั้น
                              </span>
                            );
                          return null;
                        })()}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {e.entry_date}
                      {e.due_date ? ` · ครบ ${e.due_date}` : ""}
                      {e.work_category ? ` · ${e.work_category}` : ""}
                      {e.cost_group
                        ? ` · ${COST_GROUP_LABEL[e.cost_group]}`
                        : ""}
                      {e.category ? ` · ${e.category}` : ""}
                      {linked ? ` · งวด ${milestoneLabel(linked)}` : ""}
                      {e.note ? ` · ${e.note}` : ""}
                    </div>
                    {wageOpenId === e.id && (
                      <div className="mt-2 rounded-xl border border-sky-500/20 bg-sky-500/5 p-2 text-[11px] text-slate-300 space-y-1">
                        <div className="text-sky-200/90 font-medium">
                          ที่มาของยอด {formatBaht(e.amount)}
                        </div>
                        {wageLoading ? (
                          <p className="text-slate-500">กำลังโหลด...</p>
                        ) : wageLines.length === 0 ? (
                          <p className="text-slate-500">
                            ไม่พบแถวเข้างานที่ผูกกับรายการนี้ (อาจบันทึกมือ หรือข้อมูลเก่าก่อนผูก finance_entry_id)
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {wageLines.map((w, i) => (
                              <li
                                key={`${w.work_date}-${w.member_name}-${i}`}
                                className="flex justify-between gap-2 border-b border-white/5 pb-1"
                              >
                                <span>
                                  {w.work_date} · {w.member_name}
                                  <span className="block text-[10px] text-slate-500">
                                    {w.check_in || "—"}–{w.check_out || "—"}
                                    {w.source === "shared" ? " · ส่วนแบ่งหลายไซต์" : " · เข้างานไซต์นี้"}
                                    {w.note ? ` · ${w.note}` : ""}
                                  </span>
                                </span>
                                <span className="shrink-0 font-medium text-slate-100">
                                  {formatBaht(w.amount)}
                                </span>
                              </li>
                            ))}
                            <li className="flex justify-between pt-1 text-sky-100">
                              <span>รวมตามรายละเอียด</span>
                              <span>
                                {formatBaht(
                                  wageLines.reduce((s, w) => s + w.amount, 0)
                                )}
                              </span>
                            </li>
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-medium">{formatBaht(e.amount)}</div>
                    <div className="flex gap-2 justify-end mt-0.5">
                      {(e.category === "ค่าแรง" ||
                        (e.note || "").includes("ค่าแรง") ||
                        (e.title || "").includes("ค่าแรง")) && (
                        <button
                          type="button"
                          className="text-[10px] text-sky-300"
                          onClick={() => void toggleWageDetail(e)}
                        >
                          {wageOpenId === e.id ? "ซ่อนรายละเอียด" : "รายละเอียด"}
                        </button>
                      )}
                      {!e.is_settled &&
                        (e.entry_type === "expense" ||
                          e.entry_type === "plan_pay" ||
                          e.entry_type === "debt_pay" ||
                          e.entry_type === "reserve_pay") && (
                        <button
                          type="button"
                          className="rounded border border-emerald-500/40 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/10"
                          onClick={() => void settleEntry(e)}
                        >
                          จ่ายแล้ว
                        </button>
                      )}
                      {!e.is_settled &&
                        (e.entry_type === "income" ||
                          e.entry_type === "plan_receive" ||
                          e.entry_type === "loan") && (
                        <button
                          type="button"
                          className="rounded border border-sky-500/40 px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/10"
                          onClick={() => void settleEntry(e)}
                        >
                          รับแล้ว
                        </button>
                      )}
                      {e.is_settled && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-400">
                          {e.entry_type === "income" ||
                          e.entry_type === "plan_receive" ||
                          e.entry_type === "loan"
                            ? "รับแล้ว"
                            : "จ่ายแล้ว"}
                        </span>
                      )}
                      <button
                        type="button"
                        className="text-[10px] text-slate-300"
                        onClick={() => startEditEntry(e)}
                      >
                        แก้
                      </button>
                      <button
                        type="button"
                        className="text-[10px] text-red-300"
                        onClick={() => void deleteEntry(e.id)}
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
            {filtered.list.length === 0 && (
              <p className="text-sm text-slate-500">ไม่พบรายการตามตัวกรอง</p>
            )}
          </ul>
        </div>
      )}

      {/* ===== Alloc ===== */}
      {tab === "alloc" && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            ฝาก = เก็บเงินออกจากวงเงินหมุน · ถอน = ดึงกลับมาใช้ · ผู้รับระบุได้เอง
            {summary.balance !== 0 && (
              <span className="ml-2 text-sky-300">
                (คงเหลือหมุนได้ {formatBaht(summary.balance)})
              </span>
            )}
          </p>
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input
              className={input}
              placeholder="ชื่อรายการ"
              value={aLabel}
              onChange={(e) => setALabel(e.target.value)}
            />
            <select
              className={input}
              value={aDirection}
              onChange={(e) =>
                setADirection(e.target.value as "deposit" | "withdraw")
              }
            >
              <option value="deposit">ฝาก</option>
              <option value="withdraw">ถอน</option>
            </select>
            <select
              className={input}
              value={aBucket}
              onChange={(e) =>
                setABucket(e.target.value as CashAllocation["bucket"])
              }
            >
              <option value="reserve">เก็บไว้</option>
              <option value="reinvest">หมุนต่อ</option>
              <option value="emergency">ฉุกเฉิน</option>
              <option value="other">อื่น ๆ</option>
            </select>
            <select
              className={input}
              value={aRecipient}
              onChange={(e) => setARecipient(e.target.value)}
            >
              {DEFAULT_RECIPIENTS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="__custom__">เพิ่มเอง...</option>
            </select>
            {aRecipient === "__custom__" && (
              <input
                className={input}
                placeholder="ชื่อผู้รับ"
                value={aRecipientCustom}
                onChange={(e) => setARecipientCustom(e.target.value)}
              />
            )}
            <input
              className={input}
              type="number"
              placeholder="จำนวน"
              value={aAmount}
              onChange={(e) => setAAmount(e.target.value)}
            />
            <div className="sm:col-span-3 lg:col-span-6 flex gap-2">
              <button type="button" className={btn} onClick={() => void saveAlloc()}>
                {editingAid ? "บันทึกการแก้ไข" : "บันทึกจัดสรร"}
              </button>
              {editingAid && (
                <button type="button" className={btnGhost} onClick={resetAllocForm}>
                  ยกเลิก
                </button>
              )}
            </div>
          </div>
          <ul className="space-y-2">
            {allocations.map((a) => (
              <li
                key={a.id}
                className="rounded-2xl border border-white/10 p-3 flex justify-between text-sm"
              >
                <div>
                  <span
                    className={
                      a.direction === "withdraw"
                        ? "text-amber-300"
                        : "text-violet-300"
                    }
                  >
                    {DIRECTION_LABEL[a.direction || "deposit"]}
                  </span>{" "}
                  {a.label}
                  <div className="text-xs text-slate-500">
                    {BUCKET_LABEL[a.bucket]}
                    {a.recipient ? ` · ${a.recipient}` : ""} · {a.allocated_at}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {formatBaht(a.amount)}
                  <div className="flex gap-2 justify-end mt-0.5">
                    <button
                      type="button"
                      className="text-[10px] text-slate-300"
                      onClick={() => startEditAlloc(a)}
                    >
                      แก้
                    </button>
                    <button
                      type="button"
                      className="text-[10px] text-red-300"
                      onClick={() => void deleteAlloc(a.id)}
                    >
                      ลบ
                    </button>
                  </div>
                </div>
              </li>
            ))}
            {allocations.length === 0 && (
              <p className="text-sm text-slate-500">ยังไม่มีรายการจัดสรร</p>
            )}
          </ul>
        </div>
      )}

      {/* ===== BOQ Budget ===== */}
      {tab === "boq" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-xl">
              <div className="text-sm font-medium text-sky-100">
                งบประมาณจาก BOQ รวม
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                ยอดวัสดุ / ค่าแรง ต่อหมวดใหญ่ดึงจาก KPI ที่หน้า「BOQ รวม」คำนวณไว้
                (structure → โครงสร้าง … electrical → ไฟฟ้า) และ
                ค่าดำเนินการ = Factor {overheadPct}% จากยอดวัสดุ+แรงในหัวกระดาษ BOQ
              </p>
              {kpiSnap?.updatedAt ? (
                <p className="text-[11px] text-emerald-300/90">
                  พบ snapshot BOQ ล่าสุด:{" "}
                  {new Date(kpiSnap.updatedAt).toLocaleString("th-TH")}
                  {budgets.length === 0 && " · ยังไม่บันทึกลงฐานข้อมูล — กดซิงก์ได้"}
                </p>
              ) : (
                <p className="text-[11px] text-amber-200/90">
                  ยังไม่พบ snapshot — เปิดหน้า BOQ รวม ของโปรเจกต์นี้หนึ่งครั้งให้นับยอดก่อน
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Factor ค่าดำเนินการจากโปรเจกต์:{" "}
                <span className="text-sky-300 font-medium">{overheadPct}%</span>
                {overheadPct <= 0 && (
                  <span className="text-amber-200">
                    {" "}
                    — ถ้าเป็น 0 จะไม่มียอดค่าดำเนินการ (ตั้งค่าในหัวกระดาษ BOQ แล้วบันทึก)
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              className={btn}
              disabled={syncingBoq}
              onClick={() => void syncFromBoq()}
            >
              {syncingBoq ? "กำลังซิงก์..." : "ดึงยอดจาก BOQ"}
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-slate-400 border-b border-white/10">
                  <th className="p-3">หมวด</th>
                  <th className="p-3">วัสดุ (BOQ)</th>
                  <th className="p-3">ค่าแรง (BOQ)</th>
                  <th className="p-3">รวมงบ</th>
                  <th className="p-3">จ่ายจริง</th>
                  <th className="p-3">ส่วนต่าง</th>
                </tr>
              </thead>
              <tbody>
                {WORK_CATEGORIES.map((cat) => {
                  const b = displayBudgets.find((x) => x.work_category === cat);
                  const mat = Number(b?.material_amount || 0);
                  const lab = Number(b?.labor_amount || 0);
                  const total = mat + lab;
                  const actual = actualByCategory[cat] || 0;
                  const diff = total - actual;
                  return (
                    <tr
                      key={cat}
                      className="border-b border-white/5 hover:bg-white/[0.02]"
                    >
                      <td className="p-3 font-medium">{cat}</td>
                      <td className="p-3 text-slate-300">{formatBaht(mat)}</td>
                      <td className="p-3 text-slate-300">{formatBaht(lab)}</td>
                      <td className="p-3">{formatBaht(total)}</td>
                      <td className="p-3 text-red-300/90">{formatBaht(actual)}</td>
                      <td
                        className={`p-3 ${
                          diff < 0 ? "text-red-400" : "text-emerald-400"
                        }`}
                      >
                        {formatBaht(diff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="text-sm font-medium mb-3">กราฟเทียบงบ vs จริง</div>
            <CategoryCompareBars
              budgets={displayBudgets}
              actualByCat={actualByCategory}
            />
          </div>

          <details className="rounded-2xl border border-white/10 p-4">
            <summary className="text-xs text-slate-400 cursor-pointer">
              แก้ยอดหมวดด้วยมือ (กรณีต้องการ override)
            </summary>
            <div className="mt-3 grid sm:grid-cols-4 gap-2">
              <select
                className={input}
                value={boqCat}
                onChange={(e) => setBoqCat(e.target.value as WorkCategory)}
              >
                {WORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                className={input}
                type="number"
                placeholder="ราคาวัสดุ"
                value={boqMat}
                onChange={(e) => setBoqMat(e.target.value)}
              />
              <input
                className={input}
                type="number"
                placeholder="ค่าแรง"
                value={boqLab}
                onChange={(e) => setBoqLab(e.target.value)}
              />
              <button type="button" className={btnGhost} onClick={() => void saveBoqBudget()}>
                บันทึก override
              </button>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
