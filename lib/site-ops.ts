/**
 * วางที่: src/lib/site-ops.ts
 * คุมไซต์ — keys + BOQ + คน + เช็คลิสต์ + เหตุการณ์
 *
 * เปลี่ยน feature key ตอนขาย: แก้ FEATURE_SITE_OPS / ALIASES จุดเดียว
 */
import { createClient } from "@/lib/supabase";
import {
  type ProjectTask,
  type TaskStatus,
  WORK_CATEGORIES,
  fetchTasks,
  isTaskOverdue,
  daysUntil,
  summarizeProgress,
} from "@/lib/site-progress";

export const FEATURE_SITE_OPS = "site_ops";
export const FEATURE_SITE_OPS_ALIASES = ["site_progress"] as const;

export function canUseSiteOps(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  features: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  _canUseFn?: (features: any, key: string) => boolean
): boolean {
  if (features == null) return true;
  if (features[FEATURE_SITE_OPS] === true) return true;
  for (const a of FEATURE_SITE_OPS_ALIASES) {
    if (features[a] === true) return true;
  }
  if (features[FEATURE_SITE_OPS] === false) return false;
  const known = [FEATURE_SITE_OPS, ...FEATURE_SITE_OPS_ALIASES];
  // ไม่มีแถวใน member_features = ยังไม่ถูกจำกัด
  return known.every((k) => features[k] === undefined);
}

export const BOQ_MAJOR_GROUPS: Record<string, string[]> = {
  โครงสร้าง: ["ฐานราก", "เสาตอม่อ", "เสา", "คาน", "พื้น", "บันได"],
  หลังคา: ["วัสดุหลังคา", "โครงหลังคา"],
  สถาปัตยกรรม: [
    "ประตู & หน้าต่าง",
    "ผนัง",
    "พื้น",
    "ฝ้าเพดาน",
    "บันไดสถาปัตย์",
    "ตกแต่ง",
  ],
  สุขาภิบาล: [
    "สุขภัณฑ์",
    "ท่อน้ำดี",
    "ท่อน้ำเสีย",
    "ท่ออากาศ",
    "ท่อน้ำทิ้ง",
    "ข้อต่อ",
    "อุปกรณ์ประกอบ",
  ],
  ไฟฟ้า: [
    "จุดไฟฟ้า",
    "ท่อร้อยสาย",
    "สายไฟฟ้า",
    "กล่อง / ข้อต่อท่อ",
    "อุปกรณ์ประกอบ",
    "ตู้ / เมน",
  ],
  ค่าดำเนินการ: ["ค่าดำเนินการ"],
  "อื่น ๆ": [],
};

export function subgroupsForMajor(major: string): string[] {
  return BOQ_MAJOR_GROUPS[major] || [];
}

export type SiteProjectMeta = {
  name: string;
  site_start_date: string | null;
  target_end_date: string | null;
};

export type CrewRoleRow = {
  id: string;
  project_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
};

export type CrewMember = {
  id: string;
  project_id: string;
  name: string;
  role: string;
  phone: string | null;
  note: string | null;
  is_active: boolean;
  daily_wage?: number;
};

export type TaskType =
  | "normal"
  | "material_order"
  | "work_plan"
  | "inspection"
  | "transfer";

export type OrderStatus =
  | "planned"
  | "confirmed"
  | "delivering"
  | "received"
  | "";

export type TransferKind = "borrow" | "return" | "move";
export type AssetKind = "material" | "tool";

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  normal: "งานทั่วไป",
  material_order: "แผนสั่งซื้อ/สั่งจอง",
  work_plan: "แผนทำงาน (เป็นขั้น)",
  inspection: "แผนตรวจงาน",
  transfer: "แผนยืม/เคลื่อนย้าย",
};

/** สถานะสั่งซื้อ/สั่งจอง */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  planned: "รอจอง/ยืนยัน",
  confirmed: "จองแล้ว · รอจัดส่ง",
  delivering: "กำลังจัดส่ง",
  received: "รับของแล้ว",
};

/** สถานะยืม / คืน / เคลื่อนย้าย (ใช้ order_status เก็บค่าเดียวกัน) */
export const TRANSFER_STATUS_BY_KIND: Record<
  TransferKind,
  { key: string; label: string }[]
> = {
  move: [
    { key: "planned", label: "แจ้งเคลื่อนย้าย" },
    { key: "confirmed", label: "อนุมัติแล้ว" },
    { key: "delivering", label: "กำลังเคลื่อนย้าย" },
    { key: "received", label: "เคลื่อนย้ายสำเร็จ" },
  ],
  borrow: [
    { key: "planned", label: "แจ้งยืม" },
    { key: "confirmed", label: "อนุมัติแล้ว" },
    { key: "received", label: "ยืนยันรับสำเร็จ" },
  ],
  return: [
    { key: "planned", label: "แจ้งคืน" },
    { key: "confirmed", label: "อนุมัติแล้ว" },
    { key: "received", label: "ตรวจรับคืนสำเร็จ" },
  ],
};

export const TRANSFER_KIND_LABEL: Record<TransferKind, string> = {
  borrow: "ยืม",
  return: "คืน",
  move: "เคลื่อนย้าย",
};

export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  material: "วัสดุ",
  tool: "เครื่องมือ",
};

export const EVENT_TYPE_LABEL: Record<string, string> = {
  extra_work: "งานเพิ่มเติม",
  rework: "งานแก้",
  cost_extra: "ค่าใช้จ่ายงานเพิ่ม",
  cost_rework: "ค่าใช้จ่ายงานแก้",
  charge_back: "บันทึกเรียกเก็บย้อนหลัง",
  shop_drawing: "ShopDrawing",
  design_change: "เปลี่ยนแปลงแบบ-หน้างาน",
  weather: "สภาพอากาศ",
  issue_report: "รายงานปัญหาของงาน",
  note: "บันทึก",
  milestone: "หมุดหมาย",
};

export type SiteStock = {
  id: string;
  project_id: string;
  asset_kind: AssetKind;
  item_name: string;
  unit: string | null;
  qty_on_hand: number;
};

export type TaskEvidence = {
  id: string;
  project_id: string;
  task_id: string;
  status_label: string | null;
  photo_url: string;
  caption: string | null;
  created_at: string;
};

export type BoqMaterialOption = {
  name: string;
  unit: string;
  qty: number;
  major: string;
  group: string;
};

/**
 * ดึงรายการวัสดุจาก BOQ entries (ถ้ามีตาราง) — fallback ว่าง
 * โครงสร้างจริงอาจมี quantity_raw / amount_raw
 */
export async function fetchBoqMaterialOptions(
  projectId: string,
  major?: string,
  group?: string
): Promise<BoqMaterialOption[]> {
  const supabase = createClient();
  let q = supabase
    .from("project_boq_entries")
    .select("item_name, unit, quantity_raw, quantity_with_waste, major, group_name, item_type")
    .eq("project_id", projectId)
    .eq("item_type", "material");
  if (major) q = q.eq("major", majorKeyFromThai(major));
  if (group) q = q.eq("group_name", group);
  const { data, error } = await q.limit(500);
  if (error) {
    // ตารางอาจยังไม่มีหรือ schema ต่าง — ไม่ throw
    console.warn("fetchBoqMaterialOptions", error.message);
    return [];
  }
  const map = new Map<string, BoqMaterialOption>();
  for (const r of data || []) {
    const row = r as {
      item_name?: string;
      unit?: string;
      quantity_raw?: number;
      quantity_with_waste?: number;
      major?: string;
      group_name?: string;
    };
    const name = String(row.item_name || "").trim();
    if (!name) continue;
    const qty = Number(row.quantity_with_waste ?? row.quantity_raw) || 0;
    const key = `${name}|${row.unit || ""}`;
    const found = map.get(key);
    if (found) found.qty += qty;
    else
      map.set(key, {
        name,
        unit: row.unit || "",
        qty,
        major: row.major || "",
        group: row.group_name || "",
      });
  }
  return Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "th")
  );
}

function majorKeyFromThai(thai: string): string {
  const m: Record<string, string> = {
    โครงสร้าง: "structure",
    หลังคา: "roof",
    สถาปัตยกรรม: "arch",
    สุขาภิบาล: "sanitary",
    ไฟฟ้า: "electrical",
  };
  return m[thai] || thai;
}

export async function fetchSiteStock(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", projectId)
    .order("item_name");
  if (error) throw error;
  return (data || []) as SiteStock[];
}

export async function fetchTaskEvidence(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_task_evidence")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as TaskEvidence[];
}

export type StockMovementInput = {
  projectId: string;
  direction: "in" | "out";
  command: string;
  assetKind: AssetKind;
  itemName: string;
  qty: number;
  unit?: string | null;
  workCategory?: string | null;
  workGroup?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  counterpartyProjectId?: string | null;
  counterpartyProjectName?: string | null;
  taskId?: string | null;
  movementDate?: string | null;
  note?: string | null;
  boqTag?: string | null;
  unitPrice?: number | null;
};

/** สะสมใช้จริงเข้า tag อัตโนมัติเมื่อเข้า/ออกสมุด */
export async function accumulateBoqActual(opts: {
  projectId: string;
  boqTag: string;
  qty: number;
  amount: number;
  workCategory?: string | null;
  workGroup?: string | null;
  unit?: string | null;
  taskId?: string | null;
  direction: "in" | "out";
}) {
  const tag = (opts.boqTag || "").trim();
  if (!tag) return;
  const qty = Math.abs(Number(opts.qty) || 0);
  const amount = Math.abs(Number(opts.amount) || 0);
  if (qty <= 0 && amount <= 0) return;
  const supabase = createClient();
  const unitPrice =
    qty > 0 ? Math.round((amount / qty) * 10000) / 10000 : 0;
  const { error } = await supabase.from("project_boq_actuals").insert({
    project_id: opts.projectId,
    work_category: opts.workCategory || null,
    work_group: opts.workGroup || null,
    boq_tag: tag,
    actual_qty: qty,
    actual_amount: amount,
    unit_price: unitPrice,
    unit: opts.unit || null,
    source_task_id: opts.taskId || null,
    note: `auto · ${opts.direction} · ${qty}×${unitPrice}=${amount}`,
  });
  if (error) console.warn("accumulateBoqActual", error.message);
}

export async function recordStockMovement(m: StockMovementInput) {
  const supabase = createClient();
  const qty = Math.abs(Number(m.qty) || 0);
  if (qty <= 0 || !m.itemName.trim()) return;
  const { error } = await supabase.from("project_site_stock_movements").insert({
    project_id: m.projectId,
    direction: m.direction,
    command: m.command,
    asset_kind: m.assetKind,
    item_name: m.itemName.trim(),
    unit: m.unit || null,
    qty,
    work_category: m.workCategory || null,
    work_group: m.workGroup || null,
    actor_name: m.actorName || null,
    actor_email: m.actorEmail || null,
    counterparty_project_id: m.counterpartyProjectId || null,
    counterparty_project_name: m.counterpartyProjectName || null,
    source_task_id: m.taskId || null,
    movement_date:
      m.movementDate ||
      new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
    note: m.note || null,
    boq_tag: m.boqTag || null,
    unit_price: Math.max(0, Number(m.unitPrice) || 0),
  });
  if (error) console.warn("recordStockMovement", error.message);
  // ใช้จริง = เฉพาะคำสั่ง「เบิกใช้」เท่านั้น (ย้าย/ยืม/คืน ไม่นับใช้จริง)
  else if (
    m.boqTag &&
    m.direction === "out" &&
    String(m.command || "").includes("เบิก")
  ) {
    let unitPrice = Math.max(0, Number(m.unitPrice) || 0);
    if (unitPrice <= 0) {
      unitPrice = await resolveUnitPrice({
        projectId: m.projectId,
        itemName: m.itemName,
        given: 0,
      });
    }
    await accumulateBoqActual({
      projectId: m.projectId,
      boqTag: m.boqTag,
      qty,
      amount: qty * unitPrice,
      workCategory: m.workCategory,
      workGroup: m.workGroup,
      unit: m.unit,
      taskId: m.taskId,
      direction: m.direction,
    });
  }
}

export async function fetchStockMovements(
  projectId: string
): Promise<StockLedgerRow[]> {
  const supabase = createClient();
  const [{ data, error }, { data: proj }] = await Promise.all([
    supabase
      .from("project_site_stock_movements")
      .select("*")
      .eq("project_id", projectId)
      .order("movement_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("projects").select("name").eq("id", projectId).maybeSingle(),
  ]);
  if (error) {
    console.warn("fetchStockMovements", error.message);
    return [];
  }
  const here = String((proj as { name?: string } | null)?.name || "ไซต์นี้");
  return (data || []).map((r) => {
    const row = r as {
      id: string;
      direction: "in" | "out";
      command: string;
      item_name: string;
      qty: number;
      unit?: string | null;
      movement_date?: string;
      actor_name?: string | null;
      actor_email?: string | null;
      counterparty_project_name?: string | null;
      work_category?: string | null;
      work_group?: string | null;
      note?: string | null;
      boq_tag?: string | null;
    };
    const who = [row.actor_name, row.actor_email].filter(Boolean).join(" · ");
    const cat = [row.work_category, row.work_group].filter(Boolean).join(" / ");
    const cp = row.counterparty_project_name || null;
    const cmd = String(row.command || "");
    const isTransfer =
      cmd.includes("ย้าย") ||
      cmd.includes("ยืม") ||
      cmd.includes("คืน") ||
      cmd.includes("เคลื่อน");
    const isIssue = cmd.includes("เบิก");
    const isOrder = cmd.includes("สั่ง") || cmd.includes("จอง");

    let fromSite: string | null = null;
    let toSite: string | null = null;
    let route: string | null = null;

    if (row.direction === "in") {
      if (isTransfer && cp) {
        fromSite = cp;
        toSite = here;
        route = `${cp} → ${here}`;
      } else if (isOrder) {
        fromSite = "สั่งซื้อ/ร้านค้า";
        toSite = here;
        route = `สั่งซื้อ → ${here}`;
      } else {
        fromSite = cp || "ภายนอก";
        toSite = here;
        route = `${fromSite} → ${here}`;
      }
    } else {
      // out
      if (isTransfer && cp) {
        fromSite = here;
        toSite = cp;
        route = `${here} → ${cp}`;
      } else if (isIssue) {
        fromSite = here;
        toSite = "ใช้หน้างาน";
        route = `${here} → เบิกใช้หน้างาน`;
      } else {
        fromSite = here;
        toSite = cp || "ภายนอก";
        route = `${here} → ${toSite}`;
      }
    }

    return {
      id: row.id,
      direction: row.direction,
      command: row.command,
      itemName: row.item_name,
      qty: Number(row.qty) || 0,
      unit: row.unit || null,
      date: row.movement_date || "",
      status: who || cat || "บันทึกแล้ว",
      note: [cat, row.boq_tag ? `tag:${row.boq_tag}` : "", row.note, who]
        .filter(Boolean)
        .join(" · "),
      fromSite,
      toSite,
      counterparty: cp,
      route,
    };
  });
}

/** ตัด/บวกสต็อกเมื่อถึงขั้นสุดท้าย + บันทึกสมุดทั้งสองฝั่ง */
export async function applyStockTransfer(opts: {
  fromProjectId: string;
  toProjectId: string;
  assetKind: AssetKind;
  itemName: string;
  qty: number;
  unit?: string | null;
  taskId?: string;
  command?: string;
  actorName?: string | null;
  actorEmail?: string | null;
  fromProjectName?: string | null;
  toProjectName?: string | null;
  boqTag?: string | null;
  unitPrice?: number | null;
  workCategory?: string | null;
  workGroup?: string | null;
}) {
  const supabase = createClient();
  const qty = Math.abs(Number(opts.qty) || 0);
  if (qty <= 0 || !opts.itemName.trim()) return;
  const name = opts.itemName.trim();
  const cmdLabel = opts.command || "เคลื่อนย้าย";

  const { data: fromRow } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", opts.fromProjectId)
    .eq("asset_kind", opts.assetKind)
    .eq("item_name", name)
    .maybeSingle();

  if (fromRow) {
    const next = Math.max(0, Number(fromRow.qty_on_hand) - qty);
    await supabase
      .from("project_site_stock")
      .update({ qty_on_hand: next, updated_at: new Date().toISOString() })
      .eq("id", fromRow.id);
  }

  const { data: toRow } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", opts.toProjectId)
    .eq("asset_kind", opts.assetKind)
    .eq("item_name", name)
    .maybeSingle();

  if (toRow) {
    await supabase
      .from("project_site_stock")
      .update({
        qty_on_hand: Number(toRow.qty_on_hand) + qty,
        updated_at: new Date().toISOString(),
        source_task_id: opts.taskId || null,
        unit: opts.unit || toRow.unit || null,
      })
      .eq("id", toRow.id);
  } else {
    await supabase.from("project_site_stock").insert({
      project_id: opts.toProjectId,
      asset_kind: opts.assetKind,
      item_name: name,
      unit: opts.unit || null,
      qty_on_hand: qty,
      source_task_id: opts.taskId || null,
    });
  }

  const tag = (opts.boqTag || "").trim() || null;
  const unitPrice = Math.max(0, Number(opts.unitPrice) || 0);
  await recordStockMovement({
    projectId: opts.fromProjectId,
    direction: "out",
    command: cmdLabel + " (ออก)",
    assetKind: opts.assetKind,
    itemName: name,
    qty,
    unit: opts.unit,
    taskId: opts.taskId,
    actorName: opts.actorName,
    actorEmail: opts.actorEmail,
    counterpartyProjectId: opts.toProjectId,
    counterpartyProjectName: opts.toProjectName,
    boqTag: tag,
    unitPrice,
    workCategory: opts.workCategory,
    workGroup: opts.workGroup,
  });
  await recordStockMovement({
    projectId: opts.toProjectId,
    direction: "in",
    command: cmdLabel + " (เข้า)",
    assetKind: opts.assetKind,
    itemName: name,
    qty,
    unit: opts.unit,
    taskId: opts.taskId,
    actorName: opts.actorName,
    actorEmail: opts.actorEmail,
    counterpartyProjectId: opts.fromProjectId,
    counterpartyProjectName: opts.fromProjectName,
    boqTag: tag,
    unitPrice,
    workCategory: opts.workCategory,
    workGroup: opts.workGroup,
  });
}

/** รับของจากสั่งซื้อ — เพิ่มสต็อก + สมุดเข้า */
/** หาราคา/หน่วย: ค่าที่ส่งมา → master คลังบริษัท → 0 */
export async function resolveUnitPrice(opts: {
  projectId: string;
  itemName: string;
  given?: number | null;
}): Promise<number> {
  const given = Number(opts.given) || 0;
  if (given > 0) return given;
  const name = (opts.itemName || "").trim();
  if (!name) return 0;
  try {
    const orgId = await fetchProjectOrgId(opts.projectId);
    if (!orgId) return 0;
    const items = await fetchOrgMasterItems(orgId, "material");
    const found = items.find(
      (i) =>
        i.name === name ||
        i.name.includes(name) ||
        name.includes(i.name)
    );
    if (found && Number(found.unit_price) > 0) return Number(found.unit_price);
  } catch {
    /* ignore */
  }
  return 0;
}


/**
 * เมื่อรับของจากคำสั่งสั่งซื้อ/จอง → สร้างรายจ่ายที่เงินโครงการ (ยังไม่จ่าย)
 * กันซ้ำด้วย note ที่มี task id
 */
export async function pushMaterialExpenseToFinance(opts: {
  projectId: string;
  taskId?: string | null;
  itemName: string;
  qty: number;
  unitPrice?: number | null;
  unit?: string | null;
  workCategory?: string | null;
  actorName?: string | null;
}) {
  const qty = Math.abs(Number(opts.qty) || 0);
  const price = Number(opts.unitPrice) || 0;
  if (qty <= 0) return;
  const amount = price > 0 ? Math.round(qty * price * 100) / 100 : 0;
  // ถ้าไม่มีราคา ยังสร้างรายการยอด 0 ให้ตามยอดทีหลังได้
  const supabase = createClient();
  const taskKey = opts.taskId ? `task:${opts.taskId}` : "";
  const title = `สั่งซื้อ/จอง · ${opts.itemName}`.slice(0, 200);

  if (opts.taskId) {
    const { data: exist } = await supabase
      .from("project_cash_entries")
      .select("id")
      .eq("project_id", opts.projectId)
      .eq("entry_type", "expense")
      .ilike("note", `%${taskKey}%${opts.itemName}%`)
      .limit(1);
    if (exist && exist.length) return;
  }

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Bangkok",
  });
  const noteParts = [
    "auto · material_order",
    taskKey,
    opts.unit ? `${qty} ${opts.unit}` : `x${qty}`,
    price ? `@${price}` : "",
    opts.actorName || "",
  ].filter(Boolean);

  await supabase.from("project_cash_entries").insert({
    project_id: opts.projectId,
    entry_type: "expense",
    title,
    amount: amount || 0,
    entry_date: today,
    category: "วัสดุ",
    work_category: opts.workCategory || null,
    cost_group: "material",
    is_settled: false,
    settled_at: null,
    note: noteParts.join(" · "),
  });
}

export async function applyStockReceive(opts: {
  projectId: string;
  assetKind?: AssetKind;
  itemName: string;
  qty: number;
  unit?: string | null;
  taskId?: string;
  actorName?: string | null;
  actorEmail?: string | null;
  workCategory?: string | null;
  workGroup?: string | null;
  boqTag?: string | null;
  unitPrice?: number | null;
}) {
  const supabase = createClient();
  const qty = Math.abs(Number(opts.qty) || 0);
  if (qty <= 0 || !opts.itemName.trim()) return;
  const kind = opts.assetKind || "material";
  const name = opts.itemName.trim();
  const unitPrice = await resolveUnitPrice({
    projectId: opts.projectId,
    itemName: name,
    given: opts.unitPrice,
  });
  const { data: row } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", opts.projectId)
    .eq("asset_kind", kind)
    .eq("item_name", name)
    .maybeSingle();
  if (row) {
    await supabase
      .from("project_site_stock")
      .update({
        qty_on_hand: Number(row.qty_on_hand) + qty,
        updated_at: new Date().toISOString(),
        source_task_id: opts.taskId || null,
        unit: opts.unit || row.unit || null,
      })
      .eq("id", row.id);
  } else {
    await supabase.from("project_site_stock").insert({
      project_id: opts.projectId,
      asset_kind: kind,
      item_name: name,
      unit: opts.unit || null,
      qty_on_hand: qty,
      source_task_id: opts.taskId || null,
    });
  }
  await recordStockMovement({
    projectId: opts.projectId,
    direction: "in",
    command: "สั่งซื้อ/จอง",
    assetKind: kind,
    itemName: name,
    qty,
    unit: opts.unit,
    taskId: opts.taskId,
    actorName: opts.actorName,
    actorEmail: opts.actorEmail,
    workCategory: opts.workCategory,
    workGroup: opts.workGroup,
    boqTag: opts.boqTag,
    unitPrice,
  });

  // ส่งรายจ่ายไปเงินโครงการทันที (สถานะยังไม่จ่าย)
  if (kind === "material") {
    try {
      await pushMaterialExpenseToFinance({
        projectId: opts.projectId,
        taskId: opts.taskId,
        itemName: name,
        qty,
        unitPrice,
        unit: opts.unit,
        workCategory: opts.workCategory,
        actorName: opts.actorName,
      });
    } catch (e) {
      console.warn("pushMaterialExpenseToFinance", e);
    }
  }
}

export type TaskItem = {
  id: string;
  project_id: string;
  task_id: string;
  title: string;
  sort_order: number;
  is_done: boolean;
  done_at: string | null;
  photo_url: string | null;
  note: string | null;
};

export type SiteEvent = {
  id: string;
  project_id: string;
  event_type: string;
  title: string;
  detail: string | null;
  amount: number;
  event_date: string;
  photo_url: string | null;
  recorded_by_name?: string | null;
  recorded_by_email?: string | null;
  created_by?: string | null;
};

export type SiteEventComment = {
  id: string;
  project_id: string;
  event_id: string;
  body: string;
  author_email: string | null;
  author_name: string | null;
  created_at: string;
};

export type SitePhoto = {
  id: string;
  project_id: string;
  task_id: string | null;
  caption: string | null;
  photo_url: string;
  taken_at: string;
};

export type PhotoMission = {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
};

export type PhotoMissionShot = {
  id: string;
  project_id: string;
  mission_id: string;
  photo_url: string;
  caption: string | null;
  taken_at: string;
  uploaded_by_email: string | null;
};

export type BoqTagOption = {
  major: string;
  group: string;
  tag: string;
  qty: number;
  amount: number;
  unit: string;
};

export async function fetchSiteProjectMeta(
  projectId: string
): Promise<SiteProjectMeta> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("name, site_start_date, target_end_date")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw error;
  const row = (data || {}) as {
    name?: string;
    site_start_date?: string | null;
    target_end_date?: string | null;
  };
  return {
    name: row.name || "โปรเจกต์",
    site_start_date: row.site_start_date || null,
    target_end_date: row.target_end_date || null,
  };
}

export async function updateSiteProjectDates(
  projectId: string,
  patch: { site_start_date?: string | null; target_end_date?: string | null }
) {
  const supabase = createClient();
  const { error } = await supabase.from("projects").update(patch).eq("id", projectId);
  if (error) throw error;
}

export async function fetchCrewRoles(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("crew_roles")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order");
  if (error) throw error;
  return (data || []) as CrewRoleRow[];
}

/** ถ้ายังไม่มีบทบาท ใส่ชุดเริ่มต้น */
export async function ensureDefaultRoles(projectId: string) {
  const existing = await fetchCrewRoles(projectId);
  if (existing.length > 0) return existing;
  const defaults = [
    "เจ้าของ/ผู้จัดการ",
    "โฟร์แมน",
    "ผู้ดูแล",
    "ช่าง/คนงาน",
    "คลังของ",
  ];
  const supabase = createClient();
  const { error } = await supabase.from("crew_roles").insert(
    defaults.map((name, i) => ({
      project_id: projectId,
      name,
      sort_order: i,
    }))
  );
  if (error) throw error;
  return fetchCrewRoles(projectId);
}

export async function fetchCrewMembers(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("crew_members")
    .select("*")
    .eq("project_id", projectId)
    .order("name");
  if (error) throw error;
  return (data || []) as CrewMember[];
}

export async function fetchTaskItems(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_task_items")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order");
  if (error) throw error;
  return (data || []) as TaskItem[];
}

export async function fetchSiteEvents(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_events")
    .select("*")
    .eq("project_id", projectId)
    .order("event_date", { ascending: false });
  if (error) throw error;
  return (data || []) as SiteEvent[];
}

export async function fetchSitePhotos(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_photos")
    .select("*")
    .eq("project_id", projectId)
    .order("taken_at", { ascending: false });
  if (error) throw error;
  return (data || []) as SitePhoto[];
}

/** % จากรายการย่อย (ติ๊กแล้ว) — ใช้กับ work_plan / inspection */
export function percentFromItems(items: TaskItem[]): number {
  if (items.length === 0) return 0;
  const done = items.filter((i) => i.is_done).length;
  return Math.round((done / items.length) * 1000) / 10;
}

export type SubgroupProgress = {
  major: string;
  subgroup: string;
  taskCount: number;
  avgPercent: number;
  done: number;
  overdue: number;
};

export type MajorProgress = {
  major: string;
  taskCount: number;
  avgPercent: number;
  fromSubgroups: SubgroupProgress[];
};

export function progressByBoqStructure(tasks: ProjectTask[]): {
  majors: MajorProgress[];
  overallPercent: number;
} {
  const active = tasks.filter((t) => t.status !== "cancelled");
  const majors: MajorProgress[] = [];

  for (const major of WORK_CATEGORIES) {
    const majorTasks = active.filter((t) => t.work_category === major);
    if (majorTasks.length === 0) continue;

    const predefined = subgroupsForMajor(major);
    const usedGroups = Array.from(
      new Set(
        majorTasks.map((t) => (t.work_group || "").trim()).filter(Boolean)
      )
    );
    const groups = Array.from(
      new Set([
        ...predefined.filter((g) =>
          majorTasks.some((t) => (t.work_group || "").trim() === g)
        ),
        ...usedGroups,
      ])
    );

    const fromSubgroups: SubgroupProgress[] = [];
    for (const subgroup of groups) {
      const list = majorTasks.filter(
        (t) => (t.work_group || "").trim() === subgroup
      );
      if (list.length === 0) continue;
      fromSubgroups.push({
        major,
        subgroup,
        taskCount: list.length,
        avgPercent:
          list.reduce((s, t) => s + Number(t.percent || 0), 0) / list.length,
        done: list.filter((t) => t.status === "done").length,
        overdue: list.filter(isTaskOverdue).length,
      });
    }
    const ungrouped = majorTasks.filter((t) => !(t.work_group || "").trim());
    if (ungrouped.length > 0) {
      fromSubgroups.push({
        major,
        subgroup: "(ไม่ระบุกลุ่ม)",
        taskCount: ungrouped.length,
        avgPercent:
          ungrouped.reduce((s, t) => s + Number(t.percent || 0), 0) /
          ungrouped.length,
        done: ungrouped.filter((t) => t.status === "done").length,
        overdue: ungrouped.filter(isTaskOverdue).length,
      });
    }

    const avgPercent =
      fromSubgroups.length > 0
        ? fromSubgroups.reduce((s, g) => s + g.avgPercent, 0) /
          fromSubgroups.length
        : majorTasks.reduce((s, t) => s + Number(t.percent || 0), 0) /
          majorTasks.length;

    majors.push({
      major,
      taskCount: majorTasks.length,
      avgPercent,
      fromSubgroups,
    });
  }

  const overallPercent =
    majors.length === 0
      ? 0
      : majors.reduce((s, m) => s + m.avgPercent, 0) / majors.length;

  return { majors, overallPercent };
}

/** งานในช่วง N วัน (อิง planned_start / planned_end) */
export function tasksInWindow(
  tasks: ProjectTask[],
  days: number
): { date: string; items: ProjectTask[] }[] {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const map = new Map<string, ProjectTask[]>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, []);
  }
  for (const t of tasks) {
    if (t.status === "cancelled") continue;
    const dates = [t.planned_start, t.planned_end].filter(Boolean) as string[];
    for (const key of dates) {
      if (map.has(key)) {
        const arr = map.get(key)!;
        if (!arr.find((x) => x.id === t.id)) arr.push(t);
      }
    }
    // งานค้างในช่วง: planned_end อยู่ในหน้าต่าง
    if (t.planned_end && map.has(t.planned_end)) {
      const arr = map.get(t.planned_end)!;
      if (!arr.find((x) => x.id === t.id)) arr.push(t);
    }
  }
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
}

export { fetchTasks, summarizeProgress, WORK_CATEGORIES, daysUntil, isTaskOverdue };
export type { ProjectTask, TaskStatus };

/** เบิกใช้หน้างาน — ตัดสต็อก + สมุดออก */
export async function applyStockIssue(opts: {
  projectId: string;
  assetKind: AssetKind;
  itemName: string;
  qty: number;
  note?: string;
  unit?: string | null;
  workCategory?: string | null;
  workGroup?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  movementDate?: string | null;
  boqTag?: string | null;
  unitPrice?: number | null;
}) {
  const supabase = createClient();
  const qty = Math.abs(Number(opts.qty) || 0);
  if (qty <= 0 || !opts.itemName.trim()) {
    throw new Error("ระบุชื่อและจำนวนให้ถูกต้อง");
  }
  const name = opts.itemName.trim();
  const { data: row, error } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", opts.projectId)
    .eq("asset_kind", opts.assetKind)
    .eq("item_name", name)
    .maybeSingle();
  if (error) throw error;
  if (!row) throw new Error("ไม่พบรายการในสต็อก");
  const onHand = Number(row.qty_on_hand) || 0;
  if (qty > onHand) {
    throw new Error(`คงเหลือไม่พอ (มี ${onHand})`);
  }
  const { error: upErr } = await supabase
    .from("project_site_stock")
    .update({
      qty_on_hand: onHand - qty,
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  if (upErr) throw upErr;

  const unitPrice = await resolveUnitPrice({
    projectId: opts.projectId,
    itemName: name,
    given: opts.unitPrice,
  });
  // tag: ที่ส่งมา → ชื่อรายการ (ให้เทียบ BOQ ได้)
  const boqTag = (opts.boqTag || "").trim() || name;

  await recordStockMovement({
    projectId: opts.projectId,
    direction: "out",
    command: "เบิกใช้",
    assetKind: opts.assetKind,
    itemName: name,
    qty,
    unit: opts.unit || row.unit || null,
    workCategory: opts.workCategory,
    workGroup: opts.workGroup,
    actorName: opts.actorName,
    actorEmail: opts.actorEmail,
    movementDate: opts.movementDate,
    note: opts.note,
    boqTag,
    unitPrice,
  });
}

/** รวมยอดสั่งเข้า (สมุดเข้า) ต่อ tag จาก movements */
export async function sumReceivedByTag(
  projectId: string
): Promise<Map<string, { qty: number; amount: number }>> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_stock_movements")
    .select("boq_tag, item_name, qty, unit_price, direction, command")
    .eq("project_id", projectId)
    .eq("direction", "in");
  const map = new Map<string, { qty: number; amount: number }>();
  if (error) {
    console.warn("sumReceivedByTag", error.message);
    return map;
  }
  for (const r of data || []) {
    const row = r as {
      boq_tag?: string;
      item_name?: string;
      qty?: number;
      unit_price?: number;
      command?: string;
    };
    // สั่งเข้า = รับจากสั่งซื้อ/จอง เท่านั้น (ไม่นับย้าย/ยืมเข้า)
    const cmd = String(row.command || "");
    if (!cmd.includes("สั่ง") && !cmd.includes("จอง") && cmd !== "สั่งซื้อ/จอง") {
      // อนุญาตคำสั่งที่ตั้งตอน receive
      if (!cmd.includes("สั่งซื้อ")) continue;
    }
    const tag = normalizeBoqTag(row.boq_tag || row.item_name || "");
    if (!tag) continue;
    const q = Number(row.qty) || 0;
    const up = Number(row.unit_price) || 0;
    const cur = map.get(tag) || { qty: 0, amount: 0 };
    cur.qty += q;
    cur.amount += q * up;
    map.set(tag, cur);
  }
  return map;
}

/** ปรับยอดมือ (รับเข้าเพิ่มโดยไม่ผ่านงานสั่งซื้อ) */
export async function applyStockAdjust(opts: {
  projectId: string;
  assetKind: AssetKind;
  itemName: string;
  qty: number;
  unit?: string | null;
  mode: "add" | "set";
}) {
  const supabase = createClient();
  const name = opts.itemName.trim();
  if (!name) throw new Error("ระบุชื่อรายการ");
  const qty = Number(opts.qty);
  if (!Number.isFinite(qty)) throw new Error("จำนวนไม่ถูกต้อง");

  const { data: row } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", opts.projectId)
    .eq("asset_kind", opts.assetKind)
    .eq("item_name", name)
    .maybeSingle();

  if (row) {
    const next =
      opts.mode === "set"
        ? Math.max(0, qty)
        : Math.max(0, Number(row.qty_on_hand) + Math.abs(qty));
    const { error } = await supabase
      .from("project_site_stock")
      .update({ qty_on_hand: next, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("project_site_stock").insert({
      project_id: opts.projectId,
      asset_kind: opts.assetKind,
      item_name: name,
      unit: opts.unit || null,
      qty_on_hand: Math.max(0, Math.abs(qty)),
    });
    if (error) throw error;
  }
}


/** รายการจาก Master คลังบริษัท (scope=org) — วัสดุ / เครื่องมือ */
export type MasterPickItem = {
  id: string;
  code: string | null;
  name: string;
  unit: string | null;
  unit_price: number;
  category: string | null;
  sub_category: string | null;
  item_type: string;
};

export async function fetchOrgMasterItems(
  organizationId: string,
  itemType?: "material" | "labor" | "tool"
): Promise<MasterPickItem[]> {
  if (!organizationId) return [];
  const supabase = createClient();
  let q = supabase
    .from("master_items")
    .select(
      "id, code, name, unit, unit_price, category, sub_category, item_type, is_active"
    )
    .eq("scope", "org")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("name");
  if (itemType) q = q.eq("item_type", itemType);
  const { data, error } = await q.limit(2000);
  if (error) {
    console.warn("fetchOrgMasterItems", error.message);
    // RLS บล็อกบ่อย — หน้า Master ใช้ service role จึงเห็น แต่ client ไม่เห็น
    return [];
  }
  return (data || []).map((r) => ({
    id: String((r as { id: string }).id),
    code: (r as { code?: string }).code || null,
    name: String((r as { name?: string }).name || ""),
    unit: (r as { unit?: string }).unit || null,
    unit_price: Number((r as { unit_price?: number }).unit_price) || 0,
    category: (r as { category?: string }).category || null,
    sub_category: (r as { sub_category?: string }).sub_category || null,
    item_type: String((r as { item_type?: string }).item_type || "material"),
  }));
}

export async function fetchProjectOrgId(
  projectId: string
): Promise<string | null> {
  const supabase = createClient();
  // เลือกเฉพาะ organization_id — ห้ามใส่ org_id ถ้าคอลัมน์ไม่มี จะ error ทั้ง query
  const { data, error } = await supabase
    .from("projects")
    .select("organization_id")
    .eq("id", projectId)
    .maybeSingle();
  if (error) {
    console.warn("fetchProjectOrgId", error.message);
    return null;
  }
  if (!data) return null;
  const row = data as { organization_id?: string | null };
  return row.organization_id || null;
}

/** โปรเจกต์ในองค์กรเดียวกัน (สำหรับย้าย/ยืม/คืน) */
export async function fetchSiblingProjects(
  projectId: string,
  organizationId: string | null
): Promise<{ id: string; name: string }[]> {
  if (!organizationId) return [];
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, organization_id")
    .eq("organization_id", organizationId)
    .neq("id", projectId)
    .order("name")
    .limit(100);
  if (error) {
    console.warn("fetchSiblingProjects", error.message);
    return [];
  }
  return (data || []).map((r) => ({
    id: String((r as { id: string }).id),
    name: String((r as { name?: string }).name || ""),
  }));
}

/**
 * สรุป ledger จากงาน
 * เข้า (inbound) = ถึงขั้นสุดท้ายแล้วเท่านั้น
 * ออก (outbound) = เบิกใช้ + ย้าย/ยืมออกจากโปรเจกต์นี้เมื่อสำเร็จ
 */
export type StockLedgerRow = {
  id: string;
  direction: "in" | "out";
  command: string;
  itemName: string;
  qty: number;
  unit?: string | null;
  date: string;
  status: string;
  note?: string;
  /** ไซต์ต้นทาง / ปลายทาง (ย้าย ยืม คืน) */
  fromSite?: string | null;
  toSite?: string | null;
  counterparty?: string | null;
  /** เส้นทางอ่านง่าย เช่น ไซต์ A → ไซต์ B */
  route?: string | null;
};

export type OrderLineStatus = "pending" | "accepted" | "rejected";
export type RejectDisposition = "office" | "destroy" | "return_supplier";

export type OrderLine = {
  name: string;
  qty: number;
  unit?: string;
  masterId?: string;
  unitPrice?: number;
  line_status?: OrderLineStatus;
  /** จำนวนปฏิเสธ (partial) — รับเข้า = qty - reject_qty */
  reject_qty?: number;
  reject_reason?: string;
  reject_disposition?: RejectDisposition;
};

/** กันตัดสต็อกซ้ำ */
export async function stockAlreadyApplied(taskId: string): Promise<boolean> {
  if (!taskId) return false;
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_stock_movements")
    .select("id")
    .eq("source_task_id", taskId)
    .limit(1);
  if (error) {
    console.warn("stockAlreadyApplied", error.message);
    return false;
  }
  return (data || []).length > 0;
}

/** ลบแถวใช้จริงใน project_boq_actuals ที่ผูกกับ movement / เบิกใช้ */
async function removeBoqActualForMovement(row: {
  project_id: string;
  direction: "in" | "out";
  command?: string | null;
  boq_tag?: string | null;
  item_name?: string | null;
  qty: number;
  source_task_id?: string | null;
  unit_price?: number | null;
}) {
  // ใช้จริงเกิดเฉพาะเบิกใช้ (สมุดออก)
  const cmd = String(row.command || "");
  if (row.direction !== "out" || !cmd.includes("เบิก")) return;

  const supabase = createClient();
  const qty = Math.abs(Number(row.qty) || 0);
  const tag = String(row.boq_tag || row.item_name || "").trim();

  // 1) ผูก task — ลบ actual ที่ source_task_id ตรง + จำนวนตรง
  if (row.source_task_id) {
    const { data: byTask } = await supabase
      .from("project_boq_actuals")
      .select("id, actual_qty, note")
      .eq("project_id", row.project_id)
      .eq("source_task_id", row.source_task_id);
    const match = (byTask || []).find(
      (a) => Math.abs(Number((a as { actual_qty?: number }).actual_qty) || 0) === qty
    );
    if (match) {
      await supabase
        .from("project_boq_actuals")
        .delete()
        .eq("id", (match as { id: string }).id);
      return;
    }
  }

  // 2) หาจาก tag + จำนวน + note auto · out
  if (!tag) return;
  const { data: acts } = await supabase
    .from("project_boq_actuals")
    .select("id, actual_qty, actual_amount, unit_price, note, boq_tag")
    .eq("project_id", row.project_id);

  const key = normalizeBoqTag(tag);
  const candidates = (acts || []).filter((a) => {
    const r = a as {
      boq_tag?: string;
      actual_qty?: number;
      note?: string;
    };
    if (normalizeBoqTag(String(r.boq_tag || "")) !== key) return false;
    if (Math.abs(Number(r.actual_qty) || 0) !== qty) return false;
    return true;
  });

  // ชอบแถว auto · out ก่อน
  const preferred =
    candidates.find((a) =>
      String((a as { note?: string }).note || "").includes("auto · out")
    ) || candidates[0];

  if (preferred) {
    await supabase
      .from("project_boq_actuals")
      .delete()
      .eq("id", (preferred as { id: string }).id);
  }
}

/** คืนยอดจาก movement แถวเดียว แล้วลบแถวนั้น + ลบใช้จริง tag ถ้าเป็นเบิกใช้ */
export async function reverseMovementById(movementId: string): Promise<void> {
  if (!movementId) return;
  const supabase = createClient();
  const { data: m, error } = await supabase
    .from("project_site_stock_movements")
    .select("*")
    .eq("id", movementId)
    .maybeSingle();
  if (error) throw error;
  if (!m) return;
  const row = m as {
    id: string;
    project_id: string;
    direction: "in" | "out";
    asset_kind: AssetKind;
    item_name: string;
    qty: number;
    unit?: string | null;
    source_task_id?: string | null;
    command?: string | null;
    boq_tag?: string | null;
    unit_price?: number | null;
  };
  const qty = Math.abs(Number(row.qty) || 0);
  if (qty > 0) {
    const { data: stock } = await supabase
      .from("project_site_stock")
      .select("*")
      .eq("project_id", row.project_id)
      .eq("asset_kind", row.asset_kind)
      .eq("item_name", row.item_name)
      .maybeSingle();
    if (stock) {
      const onHand = Number(stock.qty_on_hand) || 0;
      const next =
        row.direction === "in" ? Math.max(0, onHand - qty) : onHand + qty;
      await supabase
        .from("project_site_stock")
        .update({ qty_on_hand: next, updated_at: new Date().toISOString() })
        .eq("id", stock.id);
    } else if (row.direction === "out") {
      await supabase.from("project_site_stock").insert({
        project_id: row.project_id,
        asset_kind: row.asset_kind,
        item_name: row.item_name,
        unit: row.unit || null,
        qty_on_hand: qty,
      });
    }
  }

  // ลบค่าใช้จริงที่ tag ก่อนลบ movement
  await removeBoqActualForMovement({
    project_id: row.project_id,
    direction: row.direction,
    command: row.command,
    boq_tag: row.boq_tag,
    item_name: row.item_name,
    qty,
    source_task_id: row.source_task_id,
    unit_price: row.unit_price,
  });

  await supabase
    .from("project_site_stock_movements")
    .delete()
    .eq("id", row.id);
}

/** คืนยอดจาก movement ของงาน แล้วลบ movement */
export async function reverseStockForTask(taskId: string): Promise<void> {
  if (!taskId) return;
  const supabase = createClient();
  const { data: moves, error } = await supabase
    .from("project_site_stock_movements")
    .select("*")
    .eq("source_task_id", taskId);
  if (error) throw error;
  for (const m of moves || []) {
    const row = m as {
      id: string;
      project_id: string;
      direction: "in" | "out";
      asset_kind: AssetKind;
      item_name: string;
      qty: number;
      unit?: string | null;
    };
    const qty = Math.abs(Number(row.qty) || 0);
    if (qty <= 0) continue;
    const { data: stock } = await supabase
      .from("project_site_stock")
      .select("*")
      .eq("project_id", row.project_id)
      .eq("asset_kind", row.asset_kind)
      .eq("item_name", row.item_name)
      .maybeSingle();
    if (stock) {
      const onHand = Number(stock.qty_on_hand) || 0;
      const next =
        row.direction === "in" ? Math.max(0, onHand - qty) : onHand + qty;
      await supabase
        .from("project_site_stock")
        .update({ qty_on_hand: next, updated_at: new Date().toISOString() })
        .eq("id", stock.id);
    } else if (row.direction === "out") {
      await supabase.from("project_site_stock").insert({
        project_id: row.project_id,
        asset_kind: row.asset_kind,
        item_name: row.item_name,
        unit: row.unit || null,
        qty_on_hand: qty,
      });
    }
    await supabase
      .from("project_site_stock_movements")
      .delete()
      .eq("id", row.id);
  }
}

/**
 * สิทธิ์สถานะ ยืม/ย้าย/คืน
 * ต้นทาง = อนุมัติ/กำลังส่ง · ปลายทาง = รับสำเร็จ · ห้ามย้อนหลัง received
 */
export function transferStatusAllowed(opts: {
  kind: TransferKind;
  current: string | null | undefined;
  next: string;
  viewingProjectId: string;
  sourceProjectId: string | null | undefined;
  targetProjectId: string | null | undefined;
}): { ok: boolean; reason?: string } {
  const {
    kind,
    current,
    next,
    viewingProjectId,
    sourceProjectId,
    targetProjectId,
  } = opts;
  if (current === "received") {
    return {
      ok: false,
      reason:
        "งานสำเร็จแล้ว เปลี่ยนสถานะไม่ได้ — ถ้าผิดพลาดต้องลบ (ข้ามโปรเจกต์ต้องยืนยันสองฝั่ง)",
    };
  }
  const order =
    kind === "move"
      ? ["planned", "confirmed", "delivering", "received"]
      : ["planned", "confirmed", "received"];
  const ci = order.indexOf(current || "planned");
  const ni = order.indexOf(next);
  if (ni < 0) return { ok: false, reason: "สถานะไม่ถูกต้อง" };
  if (ni <= ci) return { ok: false, reason: "ห้ามย้อนหรือกดซ้ำสถานะเดิม" };

  const isSource = viewingProjectId === sourceProjectId;
  const isTarget = viewingProjectId === targetProjectId;

  if (next === "confirmed" || next === "delivering") {
    if (!isSource) {
      return {
        ok: false,
        reason: "เฉพาะโปรเจกต์ต้นทาง (เจ้าของของ) กดอนุมัติ / กำลังส่งได้",
      };
    }
  }
  if (next === "received") {
    if (!isTarget) {
      return {
        ok: false,
        reason: "เฉพาะโปรเจกต์ปลายทาง (ผู้รับ) กดยืนยันรับสำเร็จได้",
      };
    }
  }
  return { ok: true };
}

/** งานที่จบแล้วห้ามลบฝ่ายเดียว ถ้ามีการข้ามโปรเจกต์ */
export function isCrossProjectFinal(t: {
  task_type?: string | null;
  order_status?: string | null;
  target_project_id?: string | null;
  source_project_id?: string | null;
  linked_task_id?: string | null;
}): boolean {
  if (t.task_type !== "transfer" && t.task_type !== "material_order") return false;
  if (t.order_status !== "received") return false;
  return !!(t.target_project_id || t.source_project_id || t.linked_task_id);
}

export async function fetchProjectStock(
  projectId: string
): Promise<SiteStock[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_stock")
    .select("*")
    .eq("project_id", projectId)
    .order("item_name");
  if (error) throw error;
  return (data || []) as SiteStock[];
}

/**
 * สมุดเข้า/ออก
 * 1) จากตาราง movements (หลักหลัง 02f)
 * 2) fallback จากงาน — รวมงานที่โปรเจกต์นี้เป็นปลายทาง
 */
export function buildStockLedger(
  projectId: string,
  tasks: {
    id: string;
    title: string;
    task_type?: string;
    order_status?: string | null;
    quantity_note?: string | null;
    actual_end?: string | null;
    planned_end?: string | null;
    planned_start?: string | null;
    boq_item_name?: string | null;
    qty_actual?: number | null;
    target_project_id?: string | null;
    source_project_id?: string | null;
    transfer_kind?: string | null;
    asset_kind?: string | null;
    unit?: string | null;
  }[],
  movements?: StockLedgerRow[]
): StockLedgerRow[] {
  if (movements && movements.length > 0) {
    return [...movements].sort((a, b) =>
      (b.date || "").localeCompare(a.date || "")
    );
  }

  const rows: StockLedgerRow[] = [];
  for (const t of tasks) {
    const itemName = t.boq_item_name || t.title;
    const qty =
      Number(t.qty_actual) ||
      Number(String(t.quantity_note || "").replace(/[^0-9.]/g, "")) ||
      0;
    const date = t.actual_end || t.planned_end || t.planned_start || "";
    const status = t.order_status || "";

    if (t.task_type === "material_order" && status === "received") {
      rows.push({
        id: t.id + "-in",
        direction: "in",
        command: "สั่งซื้อ/จอง",
        itemName,
        qty: qty || 1,
        unit: t.unit || null,
        date,
        status: "รับของแล้ว",
      });
    }

    if (t.task_type === "transfer" && status === "received") {
      const kind = t.transfer_kind || "move";
      const label =
        kind === "borrow" ? "ยืม" : kind === "return" ? "คืน" : "เคลื่อนย้าย";

      // ต้นทาง = โปรเจกต์นี้ ส่งไป target
      if (t.target_project_id && t.target_project_id !== projectId) {
        rows.push({
          id: t.id + "-out",
          direction: "out",
          command: label + " (ออก)",
          itemName,
          qty: qty || 1,
          unit: t.unit || null,
          date,
          status: "สำเร็จ",
        });
      }
      // ปลายทาง = โปรเจกต์นี้ รับจาก source / หรือ task อยู่ที่นี่แต่เป็นฝั่งรับ
      if (
        t.source_project_id &&
        t.source_project_id !== projectId &&
        (!t.target_project_id || t.target_project_id === projectId)
      ) {
        rows.push({
          id: t.id + "-in",
          direction: "in",
          command: label + " (เข้า)",
          itemName,
          qty: qty || 1,
          unit: t.unit || null,
          date,
          status: "สำเร็จ",
        });
      }
    }
  }
  return rows.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export async function fetchEventComments(
  eventId: string
): Promise<SiteEventComment[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_site_event_comments")
    .select("*")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });
  if (error) {
    console.warn("fetchEventComments", error.message);
    return [];
  }
  return (data || []) as SiteEventComment[];
}

export async function fetchPhotoMissions(
  projectId: string
): Promise<{ missions: PhotoMission[]; shots: PhotoMissionShot[] }> {
  const supabase = createClient();
  const [{ data: missions, error: e1 }, { data: shots, error: e2 }] =
    await Promise.all([
      supabase
        .from("project_photo_missions")
        .select("*")
        .eq("project_id", projectId)
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("project_photo_mission_shots")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false }),
    ]);
  if (e1) console.warn(e1.message);
  if (e2) console.warn(e2.message);
  return {
    missions: (missions || []) as PhotoMission[],
    shots: (shots || []) as PhotoMissionShot[],
  };
}

/** ดึง tag จาก BOQ entries — ใช้ group_name / item_name เป็น tag */
export async function fetchBoqTags(
  projectId: string,
  majorThai?: string,
  group?: string
): Promise<BoqTagOption[]> {
  const supabase = createClient();
  let q = supabase
    .from("project_boq_entries")
    .select(
      "item_name, unit, quantity_raw, quantity_with_waste, amount_raw, major, group_name"
    )
    .eq("project_id", projectId);
  if (majorThai) q = q.eq("major", majorKeyFromThai(majorThai));
  if (group) q = q.eq("group_name", group);
  const { data, error } = await q.limit(800);
  if (error) {
    console.warn("fetchBoqTags", error.message);
    return [];
  }
  const map = new Map<string, BoqTagOption>();
  for (const r of data || []) {
    const row = r as {
      item_name?: string;
      unit?: string;
      quantity_raw?: number;
      quantity_with_waste?: number;
      amount_raw?: number;
      major?: string;
      group_name?: string;
    };
    const tag = String(row.item_name || row.group_name || "").trim();
    if (!tag) continue;
    const key = `${row.group_name || ""}|${tag}`;
    const qty = Number(row.quantity_with_waste ?? row.quantity_raw) || 0;
    const amount = Number(row.amount_raw) || 0;
    const found = map.get(key);
    if (found) {
      found.qty += qty;
      found.amount += amount;
    } else {
      map.set(key, {
        major: row.major || "",
        group: row.group_name || "",
        tag,
        qty,
        amount,
        unit: row.unit || "",
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.tag.localeCompare(b.tag, "th")
  );
}

export function normalizeBoqTag(s: string): string {
  return String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** ต้นทุนต่อแถว = amount ถ้ามี ไม่งั้น qty×unit_price */
export function lineActualCost(row: {
  actual_qty?: number | null;
  actual_amount?: number | null;
  unit_price?: number | null;
}): number {
  const qty = Number(row.actual_qty) || 0;
  const amount = Number(row.actual_amount) || 0;
  const unitPrice = Number(row.unit_price) || 0;
  if (amount > 0) return amount;
  if (qty > 0 && unitPrice > 0) return qty * unitPrice;
  return 0;
}

export async function fetchBoqActuals(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_boq_actuals")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) {
    console.warn("fetchBoqActuals", error.message);
    return [];
  }
  return data || [];
}

/** รวมใช้จริงต่อ tag — บังคับ Σ(จำนวน×ราคา) ต่อแถว */
export function sumActualsForTag(
  actuals: {
    boq_tag?: string;
    actual_qty?: number;
    actual_amount?: number;
    unit_price?: number;
  }[],
  tag: string
): { sumQty: number; sumAmt: number; lines: typeof actuals } {
  const key = normalizeBoqTag(tag);
  const lines = actuals.filter(
    (a) => normalizeBoqTag(String(a.boq_tag || "")) === key
  );
  let sumQty = 0;
  let sumAmt = 0;
  for (const a of lines) {
    const qty = Number(a.actual_qty) || 0;
    const unitPrice = Number(a.unit_price) || 0;
    const amount = Number(a.actual_amount) || 0;
    // ถ้ามีทั้ง amount และ unit_price ที่สอดคล้อง ใช้ amount
    // ถ้า amount=0 แต่มี unit_price → คูณใหม่
    // ถ้า amount>0 ใช้ amount (ควรเป็น qty×ราคาอยู่แล้ว)
    sumQty += qty;
    if (amount > 0) sumAmt += amount;
    else if (qty > 0 && unitPrice > 0) sumAmt += qty * unitPrice;
  }
  return { sumQty, sumAmt, lines };
}


/** บอร์ดเครื่องมือกลาง — รวมสต็อก tool ทุกไซต์ในองค์กร */
export async function fetchOrgToolBoard(organizationId: string): Promise<
  {
    toolName: string;
    unit: string | null;
    locations: { projectId: string; projectName: string; qty: number }[];
    totalQty: number;
  }[]
> {
  if (!organizationId) return [];
  const supabase = createClient();
  const { data: projects, error: pErr } = await supabase
    .from("projects")
    .select("id, name")
    .eq("organization_id", organizationId);
  if (pErr || !projects?.length) return [];
  const ids = projects.map((p) => (p as { id: string }).id);
  const nameMap = new Map(
    projects.map((p) => [
      (p as { id: string }).id,
      String((p as { name?: string }).name || ""),
    ])
  );
  const { data: stocks, error: sErr } = await supabase
    .from("project_site_stock")
    .select("project_id, item_name, unit, qty_on_hand, asset_kind")
    .eq("asset_kind", "tool")
    .in("project_id", ids);
  if (sErr) {
    console.warn("fetchOrgToolBoard", sErr.message);
    return [];
  }
  const map = new Map<
    string,
    {
      toolName: string;
      unit: string | null;
      locations: { projectId: string; projectName: string; qty: number }[];
      totalQty: number;
    }
  >();
  for (const s of stocks || []) {
    const row = s as {
      project_id: string;
      item_name: string;
      unit?: string | null;
      qty_on_hand?: number;
    };
    const name = row.item_name;
    const qty = Number(row.qty_on_hand) || 0;
    if (!map.has(name)) {
      map.set(name, {
        toolName: name,
        unit: row.unit || "ชิ้น",
        locations: [],
        totalQty: 0,
      });
    }
    const entry = map.get(name)!;
    entry.locations.push({
      projectId: row.project_id,
      projectName: nameMap.get(row.project_id) || row.project_id,
      qty,
    });
    entry.totalQty += qty;
  }
  return Array.from(map.values()).sort((a, b) =>
    a.toolName.localeCompare(b.toolName, "th")
  );
}
