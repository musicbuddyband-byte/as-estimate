/**
 * ภาพรวมบริษัท — รวมข้อมูลหลายโปรเจกต์
 * วางที่: lib/site-org-overview.ts
 */
import { createClient } from "@/lib/supabase";

export type DeliveryStatus =
  | "active"
  | "in_progress"
  | "delayed"
  | "delivered"
  | "on_hold";

export const DELIVERY_LABEL: Record<string, string> = {
  active: "กำลังดำเนินการ",
  in_progress: "กำลังดำเนินการ",
  delayed: "ล่าช้ากว่าแผน",
  delivered: "ส่งมอบแล้ว",
  on_hold: "พักงาน",
};

export type PeriodMode = "day" | "month" | "year" | "range";

export type OrgOverviewFilters = {
  organizationId: string;
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  /** all | active | delayed | delivered */
  projectStatus?: string;
};

export type ProjectOverviewRow = {
  id: string;
  name: string;
  site_start_date: string | null;
  target_end_date: string | null;
  delivery_status: string;
  delivered_at: string | null;
  taskTotal: number;
  taskDone: number;
  taskOverdue: number;
  taskInProgress: number;
  avgPercent: number;
  income: number;
  expense: number;
  net: number;
  stockValue: number;
  stockQty: number;
  eventsCount: number;
  /** งวดงาน + % จากงานที่ผูก */
  milestones: {
    id: string;
    name: string;
    sequence: number;
    amount: number;
    status: string;
    taskCount: number;
    avgPercent: number;
    billable: boolean; // avg >= 100 หรือ status received
  }[];
  allocations: {
    label: string;
    bucket: string;
    amount: number;
    direction: string;
    recipient: string | null;
  }[];
  boqBudgets: {
    work_category: string;
    material_amount: number;
    labor_amount: number;
  }[];
  financeKpi: {
    balance: number;
    planPay: number;
    planReceive: number;
    debtOutstanding: number;
    milestoneTotal: number;
    milestoneReceived: number;
  };
  boqCompare: {
    tag: string;
    unit: string | null;
    /** จำนวนตาม BOQ */
    boqQty: number;
    /** งบตาม BOQ (บาท) */
    boqAmount: number;
    /** สั่งเข้า / รับเข้า */
    orderedQty: number;
    /** ใช้จริง (เบิก) */
    usedQty: number;
    /** เหลือ = สั่ง − เบิก */
    remainQty: number;
    /** ต้นทุนใช้จริง (บาท) */
    actualCost: number;
    /** ใช้จริง − BOQ (จำนวน) */
    qtyDiff: number;
    /** BOQ − จริง (เงิน) บวก = กำไรต้นทุน */
    moneyDiff: number;
  }[];
  stockRows: {
    itemName: string;
    unit: string | null;
    qty: number;
    assetKind: string;
    unitPrice?: number;
    value?: number;
  }[];
};

export type ToolBoardRow = {
  toolName: string;
  unit: string | null;
  totalQty: number;
  locations: { projectName: string; qty: number }[];
};

export type PersonTaskSample = {
  taskId: string;
  title: string;
  status: string;
  projectName: string;
  percent: number;
  plannedEnd: string | null;
  overdue: boolean;
  /** วันเทียบแผน: ลบ = เร็วกว่าแผน, บวก = ช้ากว่าแผน (เมื่อ done) */
  deltaDays: number | null;
};

export type PersonStat = {
  name: string;
  memberId: string;
  daysWorked: number;
  daysLeave: number;
  daysSick: number;
  daysHalf: number;
  wageTotal: number;
  taskLinks: number;
  tasksDone: number;
  tasksInProgress: number;
  tasksOverdue: number;
  /** ค่าเฉลี่ย delta วัน (done ที่มี planned_end) — ลบ=เร็ว บวก=ช้า */
  avgDeltaDays: number | null;
  tasks: PersonTaskSample[];
};

export type OrgOverviewBundle = {
  projects: ProjectOverviewRow[];
  persons: PersonStat[];
  events: {
    id: string;
    project_id: string;
    project_name: string;
    title: string;
    event_type: string;
    event_date: string | null;
    detail: string | null;
    amount?: number;
    recorded_by_name?: string | null;
    recorded_by_email?: string | null;
  }[];
  tools: ToolBoardRow[];
  totals: {
    projectCount: number;
    activeCount: number;
    delayedCount: number;
    deliveredCount: number;
    taskTotal: number;
    taskDone: number;
    taskOverdue: number;
    income: number;
    expense: number;
    net: number;
    stockValue: number;
    avgProgress: number;
  };
};

function todayBangkok() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

export function monthRange(ym: string): { from: string; to: string } {
  // ym = YYYY-MM
  const [y, m] = ym.split("-").map(Number);
  const from = `${y}-${String(m).padStart(2, "0")}-01`;
  const last = new Date(y, m, 0).getDate();
  const to = `${y}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { from, to };
}

export function yearRange(y: number): { from: string; to: string } {
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

export function defaultMonthFilter() {
  const t = todayBangkok();
  const ym = t.slice(0, 7);
  return { ym, ...monthRange(ym) };
}

function isTaskOverdue(t: {
  status: string;
  planned_end: string | null;
}): boolean {
  if (t.status === "done" || t.status === "cancelled") return false;
  if (!t.planned_end) return false;
  return t.planned_end < todayBangkok();
}

export async function fetchOrgOverview(
  filters: OrgOverviewFilters
): Promise<OrgOverviewBundle> {
  const supabase = createClient();
  const orgId = filters.organizationId;
  const { from, to } = filters;

  const { data: projs, error: pe } = await supabase
    .from("projects")
    .select(
      "id, name, site_start_date, target_end_date, delivery_status, delivered_at, organization_id"
    )
    .eq("organization_id", orgId)
    .order("name");
  if (pe) throw pe;

  let projectList = (projs || []) as {
    id: string;
    name: string;
    site_start_date: string | null;
    target_end_date: string | null;
    delivery_status: string | null;
    delivered_at: string | null;
  }[];

  const ids = projectList.map((p) => p.id);
  if (!ids.length) {
    return {
      projects: [],
      persons: [],
      events: [],
      tools: [],
      totals: {
        projectCount: 0,
        activeCount: 0,
        delayedCount: 0,
        deliveredCount: 0,
        taskTotal: 0,
        taskDone: 0,
        taskOverdue: 0,
        income: 0,
        expense: 0,
        net: 0,
        stockValue: 0,
        avgProgress: 0,
      },
    };
  }

  const [tasksRes, cashRes, stockRes, eventsRes, timeRes, timeTaskRes] =
    await Promise.all([
      supabase
        .from("project_tasks")
        .select(
          "id, project_id, status, percent, planned_end, milestone_id, title, assignee_member_id, updated_at"
        )
        .in("project_id", ids),
      supabase
        .from("project_cash_entries")
        .select("project_id, entry_type, amount, entry_date, is_settled")
        .in("project_id", ids)
        .gte("entry_date", from)
        .lte("entry_date", to),
      supabase
        .from("project_site_stock")
        .select("project_id, item_name, unit, qty_on_hand, asset_kind")
        .in("project_id", ids),
      supabase
        .from("project_site_events")
        .select(
          "id, project_id, title, event_type, event_date, detail, amount, recorded_by_name, recorded_by_email"
        )
        .in("project_id", ids)
        .gte("event_date", from)
        .lte("event_date", to)
        .order("event_date", { ascending: false })
        .limit(200),
      supabase
        .from("crew_time_entries")
        .select("id, member_id, project_id, amount, work_date, status, note")
        .in("project_id", ids)
        .gte("work_date", from)
        .lte("work_date", to),
      supabase
        .from("crew_time_tasks")
        .select("time_entry_id, project_id, task_id")
        .limit(3000),
    ]);

  let leaveRes: { data: unknown[] | null } = { data: [] };
  try {
    leaveRes = await supabase
      .from("crew_leave_requests")
      .select("member_id, project_id, date_from, date_to, leave_type, status")
      .in("project_id", ids)
      .eq("status", "approved");
  } catch {
    leaveRes = { data: [] };
  }

  const tasks = (tasksRes.data || []) as {
    id: string;
    project_id: string;
    status: string;
    percent: number;
    planned_end: string | null;
    milestone_id: string | null;
    title?: string;
    assignee_member_id?: string | null;
    updated_at?: string | null;
  }[];
  const leaves = (leaveRes.data || []) as {
    member_id: string;
    project_id: string;
    date_from: string;
    date_to: string;
    leave_type: string;
    status: string;
  }[];

  const [msRes, allocRes, boqRes, actualsRes, movRes, entriesRes, toolsBoard] =
    await Promise.all([
      supabase
        .from("project_payment_milestones")
        .select("id, project_id, name, sequence, amount, status, percent")
        .in("project_id", ids)
        .order("sequence"),
      supabase
        .from("project_cash_allocations")
        .select("project_id, label, bucket, amount, direction, recipient")
        .in("project_id", ids),
      supabase
        .from("project_boq_budgets")
        .select("project_id, work_category, material_amount, labor_amount")
        .in("project_id", ids),
      supabase
        .from("project_boq_actuals")
        .select("project_id, boq_tag, actual_qty, actual_amount, unit_price, note")
        .in("project_id", ids),
      supabase
        .from("project_site_stock_movements")
        .select(
          "project_id, item_name, unit_price, direction, qty, boq_tag, command"
        )
        .in("project_id", ids)
        .order("movement_date", { ascending: false })
        .limit(5000),
      supabase
        .from("project_boq_entries")
        .select(
          "project_id, item_name, group_name, unit, quantity_raw, quantity_with_waste, amount_raw"
        )
        .in("project_id", ids)
        .limit(4000),
      (async () => {
        try {
          const { fetchOrgToolBoard } = await import("@/lib/site-ops");
          return await fetchOrgToolBoard(orgId);
        } catch {
          return [];
        }
      })(),
    ]);

  const milestonesAll = (msRes.data || []) as {
    id: string;
    project_id: string;
    name: string;
    sequence: number;
    amount: number;
    status: string;
    percent: number | null;
  }[];
  const allocsAll = (allocRes.data || []) as {
    project_id: string;
    label: string;
    bucket: string;
    amount: number;
    direction?: string;
    recipient?: string | null;
  }[];
  const boqAll = (boqRes.data || []) as {
    project_id: string;
    work_category: string;
    material_amount: number;
    labor_amount: number;
  }[];
  const actualsAll = (actualsRes.data || []) as {
    project_id: string;
    boq_tag: string;
    actual_qty?: number;
    actual_amount?: number;
    unit_price?: number;
    note?: string;
  }[];

  const entriesAll = (entriesRes.data || []) as {
    project_id: string;
    item_name?: string;
    group_name?: string;
    unit?: string | null;
    quantity_raw?: number;
    quantity_with_waste?: number;
    amount_raw?: number;
  }[];

  // ราคาล่าสุดต่อรายการ จากสมุดเคลื่อนไหว (สำหรับคิดมูลค่าคงเหลือ)
  const lastPriceByItem = new Map<string, number>();
  const movementsAll = (movRes.data || []) as {
    project_id: string;
    item_name?: string;
    unit_price?: number;
    direction?: string;
    qty?: number;
    boq_tag?: string | null;
    command?: string | null;
  }[];
  for (const m of movementsAll) {
    const key = `${m.project_id}::${String(m.item_name || "").trim().toLowerCase()}`;
    const pr = Number(m.unit_price) || 0;
    if (pr > 0 && !lastPriceByItem.has(key)) lastPriceByItem.set(key, pr);
  }

  // BOQ planned qty/amount ต่อ tag (item_name)
  const boqPlanByProjectTag = new Map<
    string,
    { qty: number; amount: number; unit: string | null }
  >();
  for (const e of entriesAll) {
    const tag = String(e.item_name || e.group_name || "").trim();
    if (!tag) continue;
    const key = `${e.project_id}::${tag.toLowerCase()}`;
    const qty = Number(e.quantity_with_waste ?? e.quantity_raw) || 0;
    const amount = Number(e.amount_raw) || 0;
    const cur = boqPlanByProjectTag.get(key) || {
      qty: 0,
      amount: 0,
      unit: e.unit || null,
    };
    cur.qty += qty;
    cur.amount += amount;
    if (!cur.unit && e.unit) cur.unit = e.unit;
    boqPlanByProjectTag.set(key, cur);
  }

  // สั่งเข้า (รับเข้า) ต่อ tag จากสมุด
  const orderedByProjectTag = new Map<string, number>();
  for (const m of movementsAll) {
    if (String(m.direction || "").toLowerCase() !== "in") continue;
    const tag = String(m.boq_tag || m.item_name || "").trim();
    if (!tag) continue;
    const key = `${m.project_id}::${tag.toLowerCase()}`;
    orderedByProjectTag.set(
      key,
      (orderedByProjectTag.get(key) || 0) + (Number(m.qty) || 0)
    );
  }

  const cash = (cashRes.data || []) as {
    project_id: string;
    entry_type: string;
    amount: number;
    entry_date: string;
    is_settled?: boolean;
  }[];
  const stock = (stockRes.data || []) as {
    project_id: string;
    item_name?: string;
    unit?: string | null;
    qty_on_hand?: number;
    qty?: number;
    asset_kind?: string;
    unit_cost?: number | null;
  }[];
  const eventsRaw = (eventsRes.data || []) as {
    id: string;
    project_id: string;
    title: string;
    event_type: string;
    event_date: string | null;
    detail: string | null;
    amount?: number;
    recorded_by_name?: string | null;
    recorded_by_email?: string | null;
  }[];
  const times = (timeRes.data || []) as {
    id: string;
    member_id: string;
    project_id: string;
    amount: number;
    work_date: string;
    status: string;
  }[];
  const timeTasks = (timeTaskRes.data || []) as {
    time_entry_id: string;
    project_id: string;
    task_id: string;
  }[];

  const nameMap: Record<string, string> = {};
  for (const p of projectList) nameMap[p.id] = p.name;

  // รวม member จากบันทึกเวลา + ผู้รับมอบหมายงาน
  const memberIds = Array.from(
    new Set([
      ...times.map((t) => t.member_id).filter(Boolean),
      ...tasks
        .map((t) => t.assignee_member_id)
        .filter((x): x is string => !!x),
    ])
  );

  const looksLikeId = (n: string | null | undefined) => {
    const v = String(n || "").trim();
    if (!v) return true;
    // uuid หรือเศษ uuid
    if (/^[0-9a-f]{8}(-[0-9a-f]{4}){0,4}$/i.test(v)) return true;
    if (/^[0-9a-f]{8,}$/i.test(v) && v.length <= 36) return true;
    return false;
  };

  const memberName: Record<string, string> = {};
  if (memberIds.length) {
    const { data: mems } = await supabase
      .from("crew_members")
      .select("id, name, org_person_id, user_id")
      .in("id", memberIds);

    const orgPersonIds = Array.from(
      new Set(
        (mems || [])
          .map((m) => (m as { org_person_id?: string | null }).org_person_id)
          .filter((x): x is string => !!x)
      )
    );
    const userIds = Array.from(
      new Set(
        (mems || [])
          .map((m) => (m as { user_id?: string | null }).user_id)
          .filter((x): x is string => !!x)
      )
    );

    const orgPersonName: Record<string, string> = {};
    if (orgPersonIds.length) {
      const { data: ops } = await supabase
        .from("org_people")
        .select("id, name, email")
        .in("id", orgPersonIds);
      for (const o of ops || []) {
        const row = o as { id: string; name?: string; email?: string | null };
        const nm = (row.name || "").trim();
        orgPersonName[row.id] =
          nm && !looksLikeId(nm)
            ? nm
            : (row.email || "").split("@")[0] || nm || row.id.slice(0, 8);
      }
    }

    // เผื่อ org_people ของบริษัท (ชื่อลงทะเบียน) แมปด้วย email/user ภายหลัง
    const profileName: Record<string, string> = {};
    if (userIds.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);
      for (const pr of profs || []) {
        const row = pr as {
          id: string;
          full_name?: string | null;
          email?: string | null;
        };
        const nm = (row.full_name || "").trim();
        profileName[row.id] =
          nm && !looksLikeId(nm)
            ? nm
            : (row.email || "").split("@")[0] || row.id.slice(0, 8);
      }
    }

    for (const m of mems || []) {
      const row = m as {
        id: string;
        name?: string | null;
        org_person_id?: string | null;
        user_id?: string | null;
      };
      const raw = (row.name || "").trim();
      let resolved = raw && !looksLikeId(raw) ? raw : "";
      if (!resolved && row.org_person_id && orgPersonName[row.org_person_id]) {
        resolved = orgPersonName[row.org_person_id];
      }
      if (!resolved && row.user_id && profileName[row.user_id]) {
        resolved = profileName[row.user_id];
      }
      memberName[row.id] = resolved || raw || row.id.slice(0, 8);
    }

    // member_id ใน time entry ที่หา crew ไม่เจอ — ลองไม่ทับ
    for (const id of memberIds) {
      if (!memberName[id]) memberName[id] = id.slice(0, 8);
    }
  }

  const rows: ProjectOverviewRow[] = projectList.map((p) => {
    const pt = tasks.filter((t) => t.project_id === p.id && t.status !== "cancelled");
    const done = pt.filter((t) => t.status === "done").length;
    const overdue = pt.filter(isTaskOverdue).length;
    const inProg = pt.filter((t) => t.status === "in_progress").length;
    const avg =
      pt.length === 0
        ? 0
        : pt.reduce((s, t) => s + Number(t.percent || 0), 0) / pt.length;

    const pc = cash.filter((c) => c.project_id === p.id);
    const income = pc
      .filter((c) => c.entry_type === "income" || c.entry_type === "plan_receive")
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    // รายรับจริง + แผนรับ แยก: ใช้ income จริงเป็นหลักสำหรับกำไร
    // นับเฉพาะที่กดจ่ายแล้ว / รับแล้ว (is_settled)
    const settled = (c: { is_settled?: boolean }) => c.is_settled === true;
    const incomeReal = pc
      .filter((c) => c.entry_type === "income" && settled(c))
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const expenseReal = pc
      .filter(
        (c) =>
          settled(c) &&
          (c.entry_type === "expense" ||
            c.entry_type === "debt_pay" ||
            c.entry_type === "reserve_pay")
      )
      .reduce((s, c) => s + Number(c.amount || 0), 0);

    const st = stock.filter((s) => s.project_id === p.id);
    const stockQty = st.reduce(
      (s, x) => s + Number(x.qty_on_hand ?? x.qty ?? 0),
      0
    );
    const stockValue = st.reduce((s, x) => {
      const q = Number(x.qty_on_hand ?? x.qty ?? 0);
      const key = `${p.id}::${String(x.item_name || "").trim().toLowerCase()}`;
      const pr = lastPriceByItem.get(key) || 0;
      return s + q * pr;
    }, 0);

    let delivery = p.delivery_status || "active";
    if (delivery !== "delivered" && overdue > 0) delivery = "delayed";
    else if (
      delivery !== "delivered" &&
      (inProg > 0 || done < pt.length)
    )
      delivery = "in_progress";
    if (p.delivery_status === "delivered") delivery = "delivered";
    if (p.delivery_status === "on_hold") delivery = "on_hold";

    const planPay = pc
      .filter((c) => c.entry_type === "plan_pay")
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const planReceive = pc
      .filter((c) => c.entry_type === "plan_receive")
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const loan = pc
      .filter((c) => c.entry_type === "loan" && c.is_settled === true)
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const reserve = pc
      .filter((c) => c.entry_type === "reserve_pay" && c.is_settled === true)
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const debtPay = pc
      .filter((c) => c.entry_type === "debt_pay" && c.is_settled === true)
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const msList = milestonesAll.filter((m) => m.project_id === p.id);

    return {
      id: p.id,
      name: p.name,
      site_start_date: p.site_start_date,
      target_end_date: p.target_end_date,
      delivery_status: delivery,
      delivered_at: p.delivered_at,
      taskTotal: pt.length,
      taskDone: done,
      taskOverdue: overdue,
      taskInProgress: inProg,
      avgPercent: Math.round(avg * 10) / 10,
      income: incomeReal,
      expense: expenseReal,
      net: incomeReal - expenseReal,
      stockValue: Math.round(stockValue),
      stockQty: Math.round(stockQty * 100) / 100,
      eventsCount: eventsRaw.filter((e) => e.project_id === p.id).length,
      milestones: msList.map((m) => {
        const mt = pt.filter((t) => t.milestone_id === m.id);
        const avgM =
          mt.length === 0
            ? 0
            : mt.reduce((s, t) => s + Number(t.percent || 0), 0) / mt.length;
        const avgR = Math.round(avgM * 10) / 10;
        return {
          id: m.id,
          name: m.name,
          sequence: m.sequence,
          amount: Number(m.amount) || 0,
          status: m.status,
          taskCount: mt.length,
          avgPercent: avgR,
          billable:
            m.status === "received" ||
            m.status === "invoiced" ||
            (mt.length > 0 && avgR >= 100),
        };
      }),
      allocations: allocsAll
        .filter((a) => a.project_id === p.id)
        .map((a) => ({
          label: a.label,
          bucket: a.bucket,
          amount: Number(a.amount) || 0,
          direction: a.direction || "deposit",
          recipient: a.recipient || null,
        })),
      boqBudgets: boqAll
        .filter((b) => b.project_id === p.id)
        .map((b) => ({
          work_category: b.work_category,
          material_amount: Number(b.material_amount) || 0,
          labor_amount: Number(b.labor_amount) || 0,
        })),
      financeKpi: {
        balance: incomeReal - expenseReal,
        planPay,
        planReceive,
        debtOutstanding: loan + reserve - debtPay,
        milestoneTotal: msList.reduce((s, m) => s + Number(m.amount || 0), 0),
        milestoneReceived: msList
          .filter((m) => m.status === "received")
          .reduce((s, m) => s + Number(m.amount || 0), 0),
      },
      boqCompare: (() => {
        // ใช้จริง = project_boq_actuals ตัด auto · in
        // BOQ = project_boq_entries
        // สั่งเข้า = movement direction in (หรือคงเหลือ+ใช้จริง)
        const rowsA = actualsAll.filter((a) => {
          if (a.project_id !== p.id) return false;
          const n = String(a.note || "");
          if (n.includes("auto · in")) return false;
          return true;
        });
        const map = new Map<
          string,
          {
            usedQty: number;
            actualCost: number;
            orderedQty: number;
            boqQty: number;
            boqAmount: number;
            unit: string | null;
          }
        >();

        const ensure = (tag: string) => {
          if (!map.has(tag)) {
            const plan = boqPlanByProjectTag.get(
              `${p.id}::${tag.toLowerCase()}`
            );
            map.set(tag, {
              usedQty: 0,
              actualCost: 0,
              orderedQty: orderedByProjectTag.get(
                `${p.id}::${tag.toLowerCase()}`
              ) || 0,
              boqQty: plan?.qty || 0,
              boqAmount: plan?.amount || 0,
              unit: plan?.unit || null,
            });
          }
          return map.get(tag)!;
        };

        for (const a of rowsA) {
          const tag = String(a.boq_tag || "").trim() || "ไม่ระบุ";
          const e = ensure(tag);
          const q = Number(a.actual_qty) || 0;
          const unitPrice = Number(a.unit_price) || 0;
          const amount = Number(a.actual_amount) || 0;
          const cost = amount > 0 ? amount : q * unitPrice;
          e.usedQty += q;
          e.actualCost += cost;
        }

        // เติม tag ที่มีแค่ใน BOQ หรือมีแค่สั่งเข้า
        for (const [key, plan] of boqPlanByProjectTag) {
          if (!key.startsWith(`${p.id}::`)) continue;
          const tagRaw = key.slice(`${p.id}::`.length);
          // หาชื่อ tag ต้นฉบับจาก entries
          const sample = entriesAll.find(
            (x) =>
              x.project_id === p.id &&
              String(x.item_name || x.group_name || "")
                .trim()
                .toLowerCase() === tagRaw
          );
          const tag =
            String(sample?.item_name || sample?.group_name || tagRaw).trim() ||
            tagRaw;
          ensure(tag);
          const e = map.get(tag)!;
          e.boqQty = plan.qty;
          e.boqAmount = plan.amount;
          if (!e.unit) e.unit = plan.unit;
        }
        for (const [key, oq] of orderedByProjectTag) {
          if (!key.startsWith(`${p.id}::`)) continue;
          const tagRaw = key.slice(`${p.id}::`.length);
          // ใช้ tag จาก movement
          const sample = movementsAll.find(
            (m) =>
              m.project_id === p.id &&
              String(m.boq_tag || m.item_name || "")
                .trim()
                .toLowerCase() === tagRaw
          );
          const tag =
            String(sample?.boq_tag || sample?.item_name || tagRaw).trim() ||
            tagRaw;
          const e = ensure(tag);
          if (e.orderedQty <= 0) e.orderedQty = oq;
        }

        // ถ้ายังไม่มี ordered แต่มีสต็อกชื่อเดียวกัน → สั่ง ≈ คงเหลือ + ใช้จริง
        for (const [tag, e] of map) {
          if (e.orderedQty > 0) continue;
          const stMatch = st.find(
            (s) =>
              String(s.item_name || "")
                .trim()
                .toLowerCase() === tag.toLowerCase()
          );
          if (stMatch) {
            e.orderedQty =
              Number(stMatch.qty_on_hand ?? stMatch.qty ?? 0) + e.usedQty;
          }
        }

        return Array.from(map.entries())
          .map(([tag, v]) => {
            const actualCost = Math.round(v.actualCost);
            const boqAmount = Math.round(v.boqAmount);
            return {
              tag,
              unit: v.unit,
              boqQty: v.boqQty,
              boqAmount,
              orderedQty: v.orderedQty,
              usedQty: v.usedQty,
              remainQty: v.orderedQty - v.usedQty,
              actualCost,
              qtyDiff: v.usedQty - v.boqQty,
              moneyDiff: boqAmount - actualCost,
            };
          })
          .filter(
            (r) =>
              r.boqQty > 0 ||
              r.boqAmount > 0 ||
              r.usedQty > 0 ||
              r.orderedQty > 0 ||
              r.actualCost > 0
          )
          .sort((a, b) => a.tag.localeCompare(b.tag, "th"));
      })(),
      stockRows: st.map((s) => {
        const q = Number(s.qty_on_hand ?? s.qty ?? 0);
        const key = `${p.id}::${String(s.item_name || "").trim().toLowerCase()}`;
        const unitPrice = lastPriceByItem.get(key) || 0;
        return {
          itemName: String(s.item_name || "—"),
          unit: s.unit || null,
          qty: q,
          assetKind: String(s.asset_kind || "material"),
          unitPrice,
          value: Math.round(q * unitPrice),
        };
      }),
    };
  });

  // กรองสถานะโปรเจกต์ตามที่เลือก
  const stFilter = filters.projectStatus || "all";
  const filtered =
    stFilter === "all"
      ? rows
      : stFilter === "active"
        ? rows.filter(
            (r) =>
              r.delivery_status === "active" ||
              r.delivery_status === "in_progress"
          )
        : rows.filter((r) => r.delivery_status === stFilter);

  const emptyPerson = (name: string, memberId: string): PersonStat => ({
    name,
    memberId,
    daysWorked: 0,
    daysLeave: 0,
    daysSick: 0,
    daysHalf: 0,
    wageTotal: 0,
    taskLinks: 0,
    tasksDone: 0,
    tasksInProgress: 0,
    tasksOverdue: 0,
    avgDeltaDays: null,
    tasks: [],
  });

  const personMap = new Map<string, PersonStat>(); // key = member_id
  const ensure = (memberId: string) => {
    let cur = personMap.get(memberId);
    if (!cur) {
      cur = emptyPerson(memberName[memberId] || memberId.slice(0, 8), memberId);
      personMap.set(memberId, cur);
    }
    return cur;
  };

  for (const t of times) {
    const cur = ensure(t.member_id);
    const st = String(t.status || "").toLowerCase();
    const note = String((t as { note?: string }).note || "").toLowerCase();
    if (st === "leave") {
      cur.daysLeave += 1;
      if (note.includes("ป่วย") || note.includes("sick")) cur.daysSick += 1;
      continue;
    }
    if (st === "half") {
      cur.daysHalf += 1;
      cur.daysWorked += 0.5;
    } else {
      // present / overtime
      cur.daysWorked += 1;
    }
    cur.wageTotal += Number(t.amount || 0);
  }

  // วันลาจากคำขอที่อนุมัติแล้ว (นับเฉพาะวันที่ทับช่วง from–to)
  const dayMs = 86400000;
  const fromT = new Date(from + "T00:00:00").getTime();
  const toT = new Date(to + "T00:00:00").getTime();
  for (const lv of leaves) {
    const cur = ensure(lv.member_id);
    const a = new Date(lv.date_from + "T00:00:00").getTime();
    const b = new Date(lv.date_to + "T00:00:00").getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    const start = Math.max(a, fromT);
    const end = Math.min(b, toT);
    if (end < start) continue;
    const days = Math.floor((end - start) / dayMs) + 1;
    const lt = String(lv.leave_type || "").toLowerCase();
    if (lt.includes("sick") || lt.includes("ป่วย")) {
      cur.daysSick += days;
    }
    cur.daysLeave += days;
  }

  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const today = new Date().toISOString().slice(0, 10);

  const entryIds = new Set(times.map((t) => t.id));
  const entryMember = new Map(times.map((t) => [t.id, t.member_id]));
  // งานที่ผูกผ่าน crew_time_tasks ในช่วงนี้
  const linkedTaskByMember = new Map<string, Set<string>>();
  for (const tt of timeTasks) {
    if (!entryIds.has(tt.time_entry_id)) continue;
    const mid = entryMember.get(tt.time_entry_id);
    if (!mid) continue;
    const cur = ensure(mid);
    cur.taskLinks += 1;
    if (!linkedTaskByMember.has(mid)) linkedTaskByMember.set(mid, new Set());
    linkedTaskByMember.get(mid)!.add(tt.task_id);
  }

  // รวมงานจาก assignee_member_id + งานที่ลิงก์เวลา
  for (const [mid, set] of linkedTaskByMember) {
    for (const tid of set) {
      const task = taskById.get(tid);
      if (!task) continue;
      const cur = ensure(mid);
      const st = task.status;
      const overdue =
        st !== "done" &&
        st !== "cancelled" &&
        !!task.planned_end &&
        task.planned_end < today;
      let delta: number | null = null;
      if (st === "done" && task.planned_end) {
        const doneDay = (task.updated_at || "").slice(0, 10) || today;
        const pe = new Date(task.planned_end + "T00:00:00").getTime();
        const de = new Date(doneDay + "T00:00:00").getTime();
        if (!Number.isNaN(pe) && !Number.isNaN(de)) {
          delta = Math.round((de - pe) / dayMs);
        }
      }
      if (st === "done") cur.tasksDone += 1;
      else if (st === "in_progress" || st === "todo" || st === "blocked") {
        cur.tasksInProgress += 1;
      }
      if (overdue) cur.tasksOverdue += 1;
      cur.tasks.push({
        taskId: task.id,
        title: task.title || "งานไม่มีชื่อ",
        status: st,
        projectName: nameMap[task.project_id] || task.project_id.slice(0, 8),
        percent: Number(task.percent || 0),
        plannedEnd: task.planned_end,
        overdue,
        deltaDays: delta,
      });
    }
  }

  // งานที่ assign ให้สมาชิกโดยตรง (แม้ยังไม่ลิงก์เวลา)
  for (const task of tasks) {
    const mid = task.assignee_member_id;
    if (!mid) continue;
    if (linkedTaskByMember.get(mid)?.has(task.id)) continue;
    const cur = ensure(mid);
    const st = task.status;
    if (st === "cancelled") continue;
    const overdue =
      st !== "done" && !!task.planned_end && task.planned_end < today;
    let delta: number | null = null;
    if (st === "done" && task.planned_end) {
      const doneDay = (task.updated_at || "").slice(0, 10) || today;
      const pe = new Date(task.planned_end + "T00:00:00").getTime();
      const de = new Date(doneDay + "T00:00:00").getTime();
      if (!Number.isNaN(pe) && !Number.isNaN(de)) {
        delta = Math.round((de - pe) / dayMs);
      }
    }
    if (st === "done") cur.tasksDone += 1;
    else cur.tasksInProgress += 1;
    if (overdue) cur.tasksOverdue += 1;
    cur.tasks.push({
      taskId: task.id,
      title: task.title || "งานไม่มีชื่อ",
      status: st,
      projectName: nameMap[task.project_id] || task.project_id.slice(0, 8),
      percent: Number(task.percent || 0),
      plannedEnd: task.planned_end,
      overdue,
      deltaDays: delta,
    });
  }

  for (const cur of personMap.values()) {
    const deltas = cur.tasks
      .map((x) => x.deltaDays)
      .filter((d): d is number => d != null);
    cur.avgDeltaDays =
      deltas.length === 0
        ? null
        : Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10;
    // เรียงงาน: ค้าง/ล่าช้าก่อน แล้วค่อย done
    cur.tasks.sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      if (a.status === "done" && b.status !== "done") return 1;
      if (b.status === "done" && a.status !== "done") return -1;
      return a.title.localeCompare(b.title, "th");
    });
  }

  const persons = Array.from(personMap.values()).sort(
    (a, b) => b.daysWorked - a.daysWorked || b.tasksDone - a.tasksDone
  );

  const events = eventsRaw.map((e) => ({
    ...e,
    project_name: nameMap[e.project_id] || e.project_id.slice(0, 8),
  }));

  const avgProgress =
    filtered.length === 0
      ? 0
      : filtered.reduce((s, r) => s + r.avgPercent, 0) / filtered.length;

  const totals = {
    projectCount: filtered.length,
    activeCount: filtered.filter(
      (r) =>
        r.delivery_status === "active" || r.delivery_status === "in_progress"
    ).length,
    delayedCount: filtered.filter((r) => r.delivery_status === "delayed")
      .length,
    deliveredCount: filtered.filter((r) => r.delivery_status === "delivered")
      .length,
    taskTotal: filtered.reduce((s, r) => s + r.taskTotal, 0),
    taskDone: filtered.reduce((s, r) => s + r.taskDone, 0),
    taskOverdue: filtered.reduce((s, r) => s + r.taskOverdue, 0),
    income: filtered.reduce((s, r) => s + r.income, 0),
    expense: filtered.reduce((s, r) => s + r.expense, 0),
    net: filtered.reduce((s, r) => s + r.net, 0),
    stockValue: filtered.reduce((s, r) => s + r.stockValue, 0),
    avgProgress: Math.round(avgProgress * 10) / 10,
  };

  const tools = (toolsBoard || []).map((t: {
    toolName: string;
    unit: string | null;
    totalQty: number;
    locations: { projectId: string; projectName: string; qty: number }[];
  }) => ({
    toolName: t.toolName,
    unit: t.unit,
    totalQty: t.totalQty,
    locations: t.locations.map((l) => ({
      projectName: l.projectName,
      qty: l.qty,
    })),
  }));

  return { projects: filtered, persons, events, tools, totals };
}


export async function markProjectDelivered(projectId: string, delivered = true) {
  const supabase = createClient();
  const today = todayBangkok();
  const { error } = await supabase
    .from("projects")
    .update({
      delivery_status: delivered ? "delivered" : "in_progress",
      delivered_at: delivered ? today : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", projectId);
  if (error) throw error;
}
