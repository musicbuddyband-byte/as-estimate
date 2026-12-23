/**
 * วางที่: src/lib/site-finance.ts ในแอปคำนวณ
 * P1 / P1b เงินโครงการ
 */
import { createClient } from "@/lib/supabase";

export type MilestoneStatus =
  | "planned"
  | "delivered"
  | "invoiced"
  | "received"
  | "cancelled";

export type EntryType =
  | "income"
  | "expense"
  | "plan_pay"
  | "plan_receive"
  | "loan"
  | "reserve_pay"
  | "debt_pay";

export type CostGroup = "material" | "labor" | "other";

export type WorkCategory =
  | "โครงสร้าง"
  | "หลังคา"
  | "สถาปัตยกรรม"
  | "สุขาภิบาล"
  | "ไฟฟ้า"
  | "ค่าดำเนินการ";

export const WORK_CATEGORIES: WorkCategory[] = [
  "โครงสร้าง",
  "หลังคา",
  "สถาปัตยกรรม",
  "สุขาภิบาล",
  "ไฟฟ้า",
  "ค่าดำเนินการ",
];

/** key ใน BOQ client (major) → ชื่อหมวดภาษาไทย */
export const BOQ_MAJOR_TO_CATEGORY: Record<string, WorkCategory> = {
  structure: "โครงสร้าง",
  roof: "หลังคา",
  arch: "สถาปัตยกรรม",
  sanitary: "สุขาภิบาล",
  electrical: "ไฟฟ้า",
};

export type BoqKpiSlice = {
  mat: number;
  lab: number;
  total: number;
  count?: number;
};

export type BoqKpiSnapshot = {
  updatedAt?: number;
  structure?: BoqKpiSlice;
  roof?: BoqKpiSlice;
  arch?: BoqKpiSlice;
  sanitary?: BoqKpiSlice;
  electrical?: BoqKpiSlice;
  all?: BoqKpiSlice;
};

/** อ่าน snapshot ที่หน้า BOQ บันทึกไว้หลังโหลดสำเร็จ */
export function readBoqKpiFromStorage(
  projectId: string
): BoqKpiSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`boq_kpi_${projectId}`);
    if (!raw) return null;
    return JSON.parse(raw) as BoqKpiSnapshot;
  } catch {
    return null;
  }
}

/** แปลง KPI snapshot → รายการงบต่อหมวด (ยังไม่เขียน DB) */
export function kpiSnapshotToBudgets(
  projectId: string,
  snap: BoqKpiSnapshot,
  overheadPercent = 0
): Omit<BoqBudget, "id">[] {
  const out: Omit<BoqBudget, "id">[] = [];
  const note = snap.updatedAt
    ? `sync จาก BOQ @ ${new Date(snap.updatedAt).toLocaleString("th-TH")}`
    : "sync จาก BOQ";

  let matAll = 0;
  let labAll = 0;

  for (const [key, cat] of Object.entries(BOQ_MAJOR_TO_CATEGORY)) {
    const slice = (snap as Record<string, BoqKpiSlice | undefined>)[key];
    if (!slice) continue;
    const mat = Number(slice.mat) || 0;
    const lab = Number(slice.lab) || 0;
    matAll += mat;
    labAll += lab;
    out.push({
      project_id: projectId,
      work_category: cat,
      material_amount: mat,
      labor_amount: lab,
      note,
    });
  }

  // ค่าดำเนินการใน BOQ = % จากยอดวัสดุ/แรง (หัวกระดาษโปรเจกต์)
  // ใช้ all จาก snapshot ถ้ามี ไม่เช่นนั้นรวมจากหมวด
  const all = snap.all;
  const baseMat = all ? Number(all.mat) || matAll : matAll;
  const baseLab = all ? Number(all.lab) || labAll : labAll;
  const oh = Number(overheadPercent) || 0;
  if (oh > 0 && (baseMat > 0 || baseLab > 0)) {
    out.push({
      project_id: projectId,
      work_category: "ค่าดำเนินการ",
      material_amount: (baseMat * oh) / 100,
      labor_amount: (baseLab * oh) / 100,
      note: `${note} · Factor ${oh}%`,
    });
  }

  return out;
}

/** บันทึกงบจาก KPI ลง project_boq_budgets (+ ค่าดำเนินการจาก overhead_percent) */
export async function syncBoqBudgetsFromKpi(projectId: string) {
  const snap = readBoqKpiFromStorage(projectId);
  if (!snap) {
    throw new Error(
      "ยังไม่พบข้อมูล KPI จากหน้า BOQ — เปิดหน้า BOQ รวม ของโปรเจกต์นี้สักครั้งให้นับยอดก่อน"
    );
  }
  const head = await fetchProjectHead(projectId);
  let rows = kpiSnapshotToBudgets(projectId, snap, head.overhead_percent);
  // กันกรณี kpiSnapshot ยังไม่ใส่ overhead — บังคับเติมอีกชั้น
  rows = withOverheadBudget(projectId, rows, head.overhead_percent, snap).map(
    (r) => ({
      project_id: projectId,
      work_category: r.work_category,
      material_amount: r.material_amount,
      labor_amount: r.labor_amount,
      note: r.note ?? null,
    })
  );
  if (rows.length === 0) {
    throw new Error("KPI จาก BOQ ว่าง — ยังไม่มีรายการในหมวดใด");
  }
  const supabase = createClient();
  const { error } = await supabase.from("project_boq_budgets").upsert(
    rows.map((r) => ({
      ...r,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "project_id,work_category" }
  );
  if (error) throw error;
  return rows;
}

export const ENTRY_TYPE_LABEL: Record<EntryType, string> = {
  income: "รายรับ",
  expense: "รายจ่าย",
  plan_pay: "วางแผนจ่าย",
  plan_receive: "วางแผนรับ",
  loan: "กู้ยืม",
  reserve_pay: "สำรองจ่าย",
  debt_pay: "ชำระหนี้",
};

export const COST_GROUP_LABEL: Record<CostGroup, string> = {
  material: "ค่าวัสดุ",
  labor: "ค่าแรง",
  other: "อื่น ๆ",
};

export type Milestone = {
  id: string;
  project_id: string;
  name: string;
  sequence: number;
  percent: number | null;
  amount: number;
  planned_date: string | null;
  delivered_at: string | null;
  received_at: string | null;
  status: MilestoneStatus;
  note: string | null;
};

export type CashEntry = {
  id: string;
  project_id: string;
  entry_type: EntryType;
  title: string;
  amount: number;
  entry_date: string;
  category: string | null;
  milestone_id: string | null;
  slip_url: string | null;
  note: string | null;
  work_category: string | null;
  cost_group: CostGroup | null;
  due_date: string | null;
  is_settled: boolean;
  settled_at: string | null;
};

export type CashAllocation = {
  id: string;
  project_id: string;
  label: string;
  bucket: "reserve" | "reinvest" | "emergency" | "other";
  amount: number;
  allocated_at: string;
  note: string | null;
  direction: "deposit" | "withdraw";
  recipient: string | null;
};

export type BoqBudget = {
  id: string;
  project_id: string;
  work_category: string;
  material_amount: number;
  labor_amount: number;
  note: string | null;
};

export type FinanceSummary = {
  income: number;
  expense: number;
  planPay: number;
  planPayOverdue: number;
  planReceive: number;
  planReceiveOverdue: number;
  loan: number;
  reservePay: number;
  debtPay: number;
  /** หนี้สินสะสม = กู้ยืม + สำรองจ่าย − ชำระหนี้ */
  debtOutstanding: number;
  allocatedNet: number;
  balance: number;
  milestoneTotal: number;
  milestoneReceived: number;
};

export async function fetchMilestones(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_payment_milestones")
    .select("*")
    .eq("project_id", projectId)
    .order("sequence", { ascending: true });
  if (error) throw error;
  return (data || []) as Milestone[];
}

export async function fetchCashEntries(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_cash_entries")
    .select("*")
    .eq("project_id", projectId)
    .order("entry_date", { ascending: false });
  if (error) throw error;
  return (data || []) as CashEntry[];
}

export async function fetchAllocations(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_cash_allocations")
    .select("*")
    .eq("project_id", projectId)
    .order("allocated_at", { ascending: false });
  if (error) throw error;
  return (data || []) as CashAllocation[];
}

export async function fetchBoqBudgets(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_boq_budgets")
    .select("*")
    .eq("project_id", projectId)
    .order("work_category");
  if (error) throw error;
  return (data || []) as BoqBudget[];
}

export type ProjectHead = {
  name: string;
  overhead_percent: number;
};

export async function fetchProjectHead(projectId: string): Promise<ProjectHead> {
  const supabase = createClient();
  // โครงสร้างจริงของโปรเจกต์นี้มี name + overhead_percent (ไม่มี title/project_name)
  const { data, error } = await supabase
    .from("projects")
    .select("name, overhead_percent")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { name: "โปรเจกต์", overhead_percent: 0 };
  const row = data as {
    name?: string;
    overhead_percent?: number | string | null;
  };
  return {
    name: row.name || "โปรเจกต์",
    overhead_percent: Number(row.overhead_percent) || 0,
  };
}

/** @deprecated ใช้ fetchProjectHead */
export async function fetchProjectName(projectId: string): Promise<string> {
  return (await fetchProjectHead(projectId)).name;
}

function isOverdue(due: string | null | undefined, settled: boolean) {
  if (settled || !due) return false;
  const today = new Date().toISOString().slice(0, 10);
  return due < today;
}

export function summarizeFinance(
  milestones: Milestone[],
  entries: CashEntry[],
  allocations: CashAllocation[]
): FinanceSummary {
  /** onlyOpen = ยังไม่ปิด (แผน) · onlySettled = นับเฉพาะที่จ่าย/รับแล้ว */
  const sum = (type: EntryType, onlyOpen = false, onlySettled = false) =>
    entries
      .filter((e) => {
        if (e.entry_type !== type) return false;
        if (onlyOpen && e.is_settled) return false;
        if (onlySettled && !e.is_settled) return false;
        return true;
      })
      .reduce((s, e) => s + Number(e.amount || 0), 0);

  const sumOverdue = (type: EntryType) =>
    entries
      .filter(
        (e) =>
          e.entry_type === type &&
          !e.is_settled &&
          isOverdue(e.due_date, e.is_settled)
      )
      .reduce((s, e) => s + Number(e.amount || 0), 0);

  // รายรับ/รายจ่ายจริง = เฉพาะที่กดรับแล้ว / จ่ายแล้ว
  const income = sum("income", false, true);
  const expense = sum("expense", false, true);
  const loan = sum("loan", false, true);
  const reservePay = sum("reserve_pay", false, true);
  const debtPay = sum("debt_pay", false, true);

  const deposit = allocations
    .filter((a) => (a.direction || "deposit") === "deposit")
    .reduce((s, a) => s + Number(a.amount || 0), 0);
  const withdraw = allocations
    .filter((a) => a.direction === "withdraw")
    .reduce((s, a) => s + Number(a.amount || 0), 0);
  const allocatedNet = deposit - withdraw;

  // เงินหมุนได้ ≈ รายรับจริง + กู้ยืม − รายจ่ายจริง − ชำระหนี้ − สำรองจ่าย − ฝากสุทธิ
  const balance =
    income + loan - expense - debtPay - reservePay - allocatedNet;

  const milestoneTotal = milestones
    .filter((m) => m.status !== "cancelled")
    .reduce((s, m) => s + Number(m.amount || 0), 0);
  const milestoneReceived = milestones
    .filter((m) => m.status === "received")
    .reduce((s, m) => s + Number(m.amount || 0), 0);

  const debtOutstanding = Math.max(0, loan + reservePay - debtPay);

  return {
    income,
    expense,
    planPay: sum("plan_pay", true),
    planPayOverdue: sumOverdue("plan_pay"),
    planReceive: sum("plan_receive", true),
    planReceiveOverdue: sumOverdue("plan_receive"),
    loan,
    reservePay,
    debtPay,
    debtOutstanding,
    allocatedNet,
    balance,
    milestoneTotal,
    milestoneReceived,
  };
}

/** กรองรายการแล้ว sum ยอด */
export function filterAndSum(
  entries: CashEntry[],
  filters: {
    entryType?: EntryType | "";
    workCategory?: string;
    costGroup?: CostGroup | "";
    milestoneId?: string;
  }
) {
  const list = entries.filter((e) => {
    if (filters.entryType && e.entry_type !== filters.entryType) return false;
    if (filters.workCategory && e.work_category !== filters.workCategory)
      return false;
    if (filters.costGroup && e.cost_group !== filters.costGroup) return false;
    if (filters.milestoneId && e.milestone_id !== filters.milestoneId)
      return false;
    return true;
  });
  const total = list.reduce((s, e) => s + Number(e.amount || 0), 0);
  return { list, total, count: list.length };
}

export function daysUntil(due: string | null): number | null {
  if (!due) return null;
  const a = new Date(due + "T00:00:00");
  const b = new Date();
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function milestoneLabel(m: Milestone): string {
  return `#${m.sequence} ${m.name}`;
}

export const MILESTONE_STATUS_LABEL: Record<MilestoneStatus, string> = {
  planned: "วางแผน",
  delivered: "ส่งมอบแล้ว",
  invoiced: "วางบิลแล้ว",
  received: "รับเงินแล้ว",
  cancelled: "ยกเลิก",
};

export const BUCKET_LABEL: Record<CashAllocation["bucket"], string> = {
  reserve: "เก็บไว้",
  reinvest: "หมุนต่อ",
  emergency: "ฉุกเฉิน",
  other: "อื่น ๆ",
};

export const DIRECTION_LABEL = {
  deposit: "ฝาก",
  withdraw: "ถอน",
} as const;

export const DEFAULT_RECIPIENTS = [
  "ธนาคาร",
  "ผู้จัดการ",
  "บัญชีกลาง บจก.",
];

export type LiquidityWindow = {
  days: number;
  payDue: number;
  receiveDue: number;
  /** เงินหมุนได้ตอนนี้ + แผนรับในหน้าต่าง − แผนจ่ายในหน้าต่าง */
  gap: number;
  payItems: CashEntry[];
  receiveItems: CashEntry[];
};

function withinDays(due: string | null | undefined, days: number): boolean {
  if (!due) return false;
  const d = daysUntil(due);
  return d !== null && d >= 0 && d <= days;
}

/** วิเคราะห์สภาพคล่องในช่วง N วันข้างหน้า (ไม่นับรายการที่ settle แล้ว) */
export function analyzeLiquidity(
  entries: CashEntry[],
  balanceNow: number,
  days = 7
): LiquidityWindow {
  const payItems = entries.filter(
    (e) =>
      e.entry_type === "plan_pay" &&
      !e.is_settled &&
      withinDays(e.due_date, days)
  );
  const receiveItems = entries.filter(
    (e) =>
      e.entry_type === "plan_receive" &&
      !e.is_settled &&
      withinDays(e.due_date, days)
  );
  const payDue = payItems.reduce((s, e) => s + Number(e.amount || 0), 0);
  const receiveDue = receiveItems.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );
  return {
    days,
    payDue,
    receiveDue,
    gap: balanceNow + receiveDue - payDue,
    payItems,
    receiveItems,
  };
}

/**
 * แผนจ่ายรายการนี้เสี่ยงไหม:
 * - มี due
 * - ยังไม่ settle
 * - ยอดรับตามแผนที่เข้า "ก่อนหรือวันเดียวกับ due นี้" + เงินหมุน ยังไม่พอครอบจ่ายที่ครบไม่ช้ากว่ารายการนี้
 */
export function planPayRisk(
  entry: CashEntry,
  all: CashEntry[],
  balanceNow: number
): "ok" | "tight" | "risk" | "overdue" {
  if (entry.entry_type !== "plan_pay" || entry.is_settled) return "ok";
  const d = daysUntil(entry.due_date);
  if (d === null) return "ok";
  if (d < 0) return "overdue";

  // จ่ายที่ครบไม่ช้ากว่ารายการนี้
  const pays = all.filter(
    (e) =>
      e.entry_type === "plan_pay" &&
      !e.is_settled &&
      e.due_date &&
      e.due_date <= (entry.due_date as string)
  );
  const paySum = pays.reduce((s, e) => s + Number(e.amount || 0), 0);

  // รับที่จะเข้าไม่ช้ากว่ารายการนี้
  const rec = all.filter(
    (e) =>
      e.entry_type === "plan_receive" &&
      !e.is_settled &&
      e.due_date &&
      e.due_date <= (entry.due_date as string)
  );
  const recSum = rec.reduce((s, e) => s + Number(e.amount || 0), 0);

  const covered = balanceNow + recSum - paySum;
  if (covered < 0) return "risk";
  if (d <= 3) return "tight";
  return "ok";
}

/** วันรับตามแผนถัดไป (ที่ยังไม่ settle) */
export function nextPlanReceiveDate(entries: CashEntry[]): string | null {
  const dates = entries
    .filter(
      (e) =>
        e.entry_type === "plan_receive" &&
        !e.is_settled &&
        e.due_date
    )
    .map((e) => e.due_date as string)
    .sort();
  return dates[0] || null;
}

/** เติม/อัปเดตแถวค่าดำเนินการ จาก % Factor และยอดวัสดุ+แรงของหมวดอื่น */
export function withOverheadBudget(
  projectId: string,
  rows: Omit<BoqBudget, "id">[] | BoqBudget[],
  overheadPercent: number,
  snap?: BoqKpiSnapshot | null
): (Omit<BoqBudget, "id"> & { id?: string })[] {
  const oh = Number(overheadPercent) || 0;
  const others = rows.filter((r) => r.work_category !== "ค่าดำเนินการ");

  let baseMat = 0;
  let baseLab = 0;
  if (snap?.all) {
    baseMat = Number(snap.all.mat) || 0;
    baseLab = Number(snap.all.lab) || 0;
  }
  if (baseMat === 0 && baseLab === 0) {
    for (const r of others) {
      baseMat += Number(r.material_amount) || 0;
      baseLab += Number(r.labor_amount) || 0;
    }
  }

  const list = others.map((r) => ({ ...r }));
  if (oh > 0 && (baseMat > 0 || baseLab > 0)) {
    list.push({
      project_id: projectId,
      work_category: "ค่าดำเนินการ",
      material_amount: (baseMat * oh) / 100,
      labor_amount: (baseLab * oh) / 100,
      note: `Factor ${oh}% จากวัสดุ ${baseMat.toFixed(0)} + แรง ${baseLab.toFixed(0)}`,
    });
  }
  return list;
}

/** รายละเอียดค่าแรงที่ผูกกับรายจ่าย project_cash_entries */
export type WageLineDetail = {
  work_date: string;
  member_name: string;
  amount: number;
  status: string;
  check_in: string | null;
  check_out: string | null;
  source: "primary" | "shared";
  note?: string | null;
};

export async function fetchCashEntryWageLines(
  cashEntryId: string,
  projectId: string
): Promise<WageLineDetail[]> {
  const supabase = createClient();
  const lines: WageLineDetail[] = [];

  // 1) แถวที่ finance_entry_id อยู่บน time entry โดยตรง
  const { data: entries } = await supabase
    .from("crew_time_entries")
    .select("id, work_date, amount, status, check_in, check_out, member_id, note")
    .eq("finance_entry_id", cashEntryId)
    .eq("project_id", projectId);

  const memberIds = new Set<string>();
  for (const e of entries || []) {
    memberIds.add((e as { member_id: string }).member_id);
  }

  // 2) ส่วนแบ่งผ่าน crew_time_projects
  const { data: links } = await supabase
    .from("crew_time_projects")
    .select("id, time_entry_id, share_amount, member_id")
    .eq("finance_entry_id", cashEntryId)
    .eq("project_id", projectId);

  const linkEntryIds = (links || []).map(
    (l) => (l as { time_entry_id: string }).time_entry_id
  );
  for (const l of links || []) {
    const row = l as { member_id?: string };
    if (row.member_id) memberIds.add(row.member_id);
  }

  let linkedEntries: Record<string, Record<string, unknown>> = {};
  if (linkEntryIds.length) {
    const { data: ents } = await supabase
      .from("crew_time_entries")
      .select("id, work_date, amount, status, check_in, check_out, member_id, note")
      .in("id", linkEntryIds);
    for (const e of ents || []) {
      const row = e as { id: string; member_id: string };
      linkedEntries[row.id] = e as Record<string, unknown>;
      memberIds.add(row.member_id);
    }
  }

  const nameMap: Record<string, string> = {};
  if (memberIds.size) {
    const { data: mems } = await supabase
      .from("crew_members")
      .select("id, name")
      .in("id", Array.from(memberIds));
    for (const m of mems || []) {
      const row = m as { id: string; name: string };
      nameMap[row.id] = row.name;
    }
  }

  for (const e of entries || []) {
    const row = e as {
      work_date: string;
      amount: number;
      status: string;
      check_in?: string;
      check_out?: string;
      member_id: string;
      note?: string;
    };
    lines.push({
      work_date: row.work_date,
      member_name: nameMap[row.member_id] || row.member_id.slice(0, 8),
      amount: Number(row.amount) || 0,
      status: row.status,
      check_in: row.check_in || null,
      check_out: row.check_out || null,
      source: "primary",
      note: row.note || null,
    });
  }

  for (const l of links || []) {
    const link = l as {
      time_entry_id: string;
      share_amount?: number;
      member_id?: string;
    };
    const ent = linkedEntries[link.time_entry_id];
    if (!ent) continue;
    const mid = link.member_id || String(ent.member_id || "");
    const share =
      link.share_amount != null && Number(link.share_amount) > 0
        ? Number(link.share_amount)
        : Number(ent.amount) || 0;
    lines.push({
      work_date: String(ent.work_date || ""),
      member_name: nameMap[mid] || mid.slice(0, 8),
      amount: share,
      status: String(ent.status || ""),
      check_in: (ent.check_in as string) || null,
      check_out: (ent.check_out as string) || null,
      source: "shared",
      note: (ent.note as string) || null,
    });
  }

  lines.sort((a, b) => (a.work_date < b.work_date ? 1 : -1));
  return lines;
}
