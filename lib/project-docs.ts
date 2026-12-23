/**
 * วางที่: lib/project-docs.ts
 * เอกสาร & ข้อมูลโครงการสำคัญ
 */
import { createClient } from "@/lib/supabase";

// ──── types ────

export type HandoverChecklist = {
  id: string;
  project_id: string;
  title: string;
  round_no: number;
  status: string;
  scheduled_at: string | null;
  completed_at: string | null;
  inspector_name: string | null;
  notes: string | null;
  created_at: string;
};

export type HandoverItem = {
  id: string;
  checklist_id: string;
  project_id: string;
  sort_order: number;
  category: string;
  item_name: string;
  location_note: string | null;
  status: string;
  remark: string | null;
  fixed_note: string | null;
  checked_at: string | null;
  checked_by: string | null;
};

export type MaterialSpec = {
  id: string;
  project_id: string;
  category: string;
  name: string;
  brand: string | null;
  model_code: string | null;
  color_code: string | null;
  size_spec: string | null;
  lot_no: string | null;
  supplier_name: string | null;
  supplier_contact: string | null;
  purchase_date: string | null;
  warranty_months: number | null;
  warranty_until: string | null;
  warranty_note: string | null;
  return_policy: string | null;
  location_used: string | null;
  quantity: number | null;
  unit: string | null;
  notes: string | null;
  created_at: string;
};

export type ServicePlan = {
  id: string;
  project_id: string;
  title: string;
  interval_months: number;
  start_date: string | null;
  end_date: string | null;
  scope_note: string | null;
  is_active: boolean;
};

export type ServiceVisit = {
  id: string;
  project_id: string;
  plan_id: string | null;
  title: string;
  scheduled_at: string;
  visited_at: string | null;
  status: string;
  technician_name: string | null;
  work_done: string | null;
  notes: string | null;
};

export type ServiceTicket = {
  id: string;
  project_id: string;
  visit_id: string | null;
  ticket_no: string | null;
  reported_at: string;
  reporter_name: string | null;
  reporter_contact: string | null;
  category: string;
  subject: string;
  description: string | null;
  priority: string;
  status: string;
  resolution: string | null;
  resolved_at: string | null;
};

export type ProjectDrawing = {
  id: string;
  project_id: string;
  title: string;
  drawing_type: string;
  discipline: string | null;
  revision: string;
  revision_date: string | null;
  description: string | null;
  is_current: boolean;
  created_at: string;
};

export type DocsSummary = {
  openFails: number;
  openTickets: number;
  nextVisit: string | null;
  specsCount: number;
  drawingsCount: number;
  checklistsCount: number;
};

const DEFAULT_HANDOVER_ITEMS: { category: string; item_name: string }[] = [
  { category: "โครงสร้าง", item_name: "งานโครงสร้างโดยรวม ไม่แตกร้าวผิดปกติ" },
  { category: "หลังคา", item_name: "หลังคาไม่รั่ว · รางน้ำครบ" },
  { category: "สถาปัตย์", item_name: "ผนัง/สี ไม่เป็นคลื่น รอยต่อเรียบ" },
  { category: "สถาปัตย์", item_name: "พื้น/กระเบื้อง เรียบ ไม่หลุดล่อน" },
  { category: "ประตู-หน้าต่าง", item_name: "เปิด-ปิดได้ลื่น · อุปกรณ์ครบ" },
  { category: "สุขาภิบาล", item_name: "น้ำไม่รั่ว · สุขภัณฑ์ใช้งานได้" },
  { category: "ไฟฟ้า", item_name: "จุดไฟฟ้าครบ · เบรกเกอร์ปกติ" },
  { category: "ทั่วไป", item_name: "ทำความสะอาดส่งมอบ" },
  { category: "ทั่วไป", item_name: "กุญแจ / การ์ด / คู่มือส่งครบ" },
];

// ──── summary ────

export async function loadDocsSummary(projectId: string): Promise<DocsSummary> {
  const supabase = createClient();
  const [fails, tickets, visits, specs, drawings, checks] = await Promise.all([
    supabase
      .from("project_handover_items")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .eq("status", "fail"),
    supabase
      .from("project_service_tickets")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .in("status", ["open", "in_progress", "waiting_parts"]),
    supabase
      .from("project_service_visits")
      .select("scheduled_at")
      .eq("project_id", projectId)
      .eq("status", "scheduled")
      .gte("scheduled_at", new Date().toISOString().slice(0, 10))
      .order("scheduled_at", { ascending: true })
      .limit(1),
    supabase
      .from("project_material_specs")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
    supabase
      .from("project_drawings")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
    supabase
      .from("project_handover_checklists")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
  ]);

  return {
    openFails: fails.count || 0,
    openTickets: tickets.count || 0,
    nextVisit: visits.data?.[0]?.scheduled_at || null,
    specsCount: specs.count || 0,
    drawingsCount: drawings.count || 0,
    checklistsCount: checks.count || 0,
  };
}

// ──── handover ────

export async function listChecklists(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_handover_checklists")
    .select("*")
    .eq("project_id", projectId)
    .order("round_no", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as HandoverChecklist[];
}

export async function createChecklist(
  projectId: string,
  opts?: { title?: string; inspector_name?: string; scheduled_at?: string }
) {
  const supabase = createClient();
  const existing = await listChecklists(projectId);
  const round = (existing[0]?.round_no || 0) + 1;

  const { data: cl, error } = await supabase
    .from("project_handover_checklists")
    .insert({
      project_id: projectId,
      title: opts?.title || `ตรวจรับรอบที่ ${round}`,
      round_no: round,
      status: "in_progress",
      inspector_name: opts?.inspector_name || null,
      scheduled_at: opts?.scheduled_at || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  const items = DEFAULT_HANDOVER_ITEMS.map((it, i) => ({
    checklist_id: cl.id,
    project_id: projectId,
    sort_order: i + 1,
    category: it.category,
    item_name: it.item_name,
    status: "pending",
  }));
  await supabase.from("project_handover_items").insert(items);
  return cl as HandoverChecklist;
}

export async function listHandoverItems(checklistId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_handover_items")
    .select("*")
    .eq("checklist_id", checklistId)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as HandoverItem[];
}

export async function addHandoverItem(
  projectId: string,
  checklistId: string,
  row: { category: string; item_name: string; location_note?: string }
) {
  const supabase = createClient();
  const { data: last } = await supabase
    .from("project_handover_items")
    .select("sort_order")
    .eq("checklist_id", checklistId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("project_handover_items")
    .insert({
      project_id: projectId,
      checklist_id: checklistId,
      sort_order: (last?.sort_order || 0) + 1,
      category: row.category || "ทั่วไป",
      item_name: row.item_name,
      location_note: row.location_note || null,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as HandoverItem;
}

export async function updateHandoverItem(
  id: string,
  patch: Partial<
    Pick<
      HandoverItem,
      "status" | "remark" | "fixed_note" | "checked_by" | "item_name" | "category" | "location_note"
    >
  >
) {
  const supabase = createClient();
  const body: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };
  if (patch.status && patch.status !== "pending") {
    body.checked_at = new Date().toISOString();
  }
  const { error } = await supabase
    .from("project_handover_items")
    .update(body)
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function updateChecklist(
  id: string,
  patch: Partial<Pick<HandoverChecklist, "status" | "title" | "inspector_name" | "notes" | "completed_at" | "scheduled_at">>
) {
  const supabase = createClient();
  const { error } = await supabase
    .from("project_handover_checklists")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteHandoverItem(id: string) {
  const supabase = createClient();
  // รูปผูก item จะ cascade จาก FK
  const { error } = await supabase
    .from("project_handover_items")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteChecklist(id: string) {
  const supabase = createClient();
  // items + photos cascade
  const { error } = await supabase
    .from("project_handover_checklists")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
}

// ──── material specs ────

export async function listMaterialSpecs(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_material_specs")
    .select("*")
    .eq("project_id", projectId)
    .order("category")
    .order("name");
  if (error) throw new Error(error.message);
  return (data || []) as MaterialSpec[];
}

export async function upsertMaterialSpec(
  projectId: string,
  row: Partial<MaterialSpec> & { name: string; category?: string },
  id?: string
) {
  const supabase = createClient();
  const payload = {
    project_id: projectId,
    category: row.category || "ทั่วไป",
    name: row.name,
    brand: row.brand || null,
    model_code: row.model_code || null,
    color_code: row.color_code || null,
    size_spec: row.size_spec || null,
    lot_no: row.lot_no || null,
    supplier_name: row.supplier_name || null,
    supplier_contact: row.supplier_contact || null,
    purchase_date: row.purchase_date || null,
    warranty_months: row.warranty_months ?? null,
    warranty_until: row.warranty_until || null,
    warranty_note: row.warranty_note || null,
    return_policy: row.return_policy || null,
    location_used: row.location_used || null,
    quantity: row.quantity ?? null,
    unit: row.unit || null,
    notes: row.notes || null,
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase
      .from("project_material_specs")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as MaterialSpec;
  }
  const { data, error } = await supabase
    .from("project_material_specs")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MaterialSpec;
}

export async function deleteMaterialSpec(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("project_material_specs").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ──── service ────

export async function listServicePlans(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_service_plans")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as ServicePlan[];
}

export async function createServicePlan(
  projectId: string,
  row: { title: string; interval_months?: number; start_date?: string; scope_note?: string }
) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_service_plans")
    .insert({
      project_id: projectId,
      title: row.title,
      interval_months: row.interval_months || 3,
      start_date: row.start_date || null,
      scope_note: row.scope_note || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ServicePlan;
}

export async function listServiceVisits(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_service_visits")
    .select("*")
    .eq("project_id", projectId)
    .order("scheduled_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as ServiceVisit[];
}

export async function upsertServiceVisit(
  projectId: string,
  row: Partial<ServiceVisit> & { title: string; scheduled_at: string },
  id?: string
) {
  const supabase = createClient();
  const payload = {
    project_id: projectId,
    plan_id: row.plan_id || null,
    title: row.title,
    scheduled_at: row.scheduled_at,
    visited_at: row.visited_at || null,
    status: row.status || "scheduled",
    technician_name: row.technician_name || null,
    work_done: row.work_done || null,
    notes: row.notes || null,
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase
      .from("project_service_visits")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as ServiceVisit;
  }
  const { data, error } = await supabase
    .from("project_service_visits")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ServiceVisit;
}

export async function listServiceTickets(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_service_tickets")
    .select("*")
    .eq("project_id", projectId)
    .order("reported_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as ServiceTicket[];
}

export async function upsertServiceTicket(
  projectId: string,
  row: Partial<ServiceTicket> & { subject: string },
  id?: string
) {
  const supabase = createClient();
  const payload = {
    project_id: projectId,
    visit_id: row.visit_id || null,
    ticket_no: row.ticket_no || null,
    reported_at: row.reported_at || new Date().toISOString().slice(0, 10),
    reporter_name: row.reporter_name || null,
    reporter_contact: row.reporter_contact || null,
    category: row.category || "ทั่วไป",
    subject: row.subject,
    description: row.description || null,
    priority: row.priority || "normal",
    status: row.status || "open",
    resolution: row.resolution || null,
    resolved_at: row.resolved_at || null,
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase
      .from("project_service_tickets")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as ServiceTicket;
  }
  const { data, error } = await supabase
    .from("project_service_tickets")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ServiceTicket;
}

// ──── drawings ────

export async function listDrawings(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_drawings")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as ProjectDrawing[];
}

export async function upsertDrawing(
  projectId: string,
  row: Partial<ProjectDrawing> & { title: string },
  id?: string
) {
  const supabase = createClient();
  const payload = {
    project_id: projectId,
    title: row.title,
    drawing_type: row.drawing_type || "construction",
    discipline: row.discipline || null,
    revision: row.revision || "A",
    revision_date: row.revision_date || null,
    description: row.description || null,
    is_current: row.is_current !== false,
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase
      .from("project_drawings")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as ProjectDrawing;
  }
  const { data, error } = await supabase
    .from("project_drawings")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ProjectDrawing;
}

export async function deleteDrawing(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("project_drawings").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ──── files / photos ────

export type DocFileRow = {
  id: string;
  storage_path: string;
  public_url: string | null;
  caption?: string | null;
  file_name?: string | null;
  created_at: string;
};

export async function listHandoverPhotos(itemId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_handover_photos")
    .select("id, storage_path, public_url, caption, created_at")
    .eq("item_id", itemId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as DocFileRow[];
}

export async function addHandoverPhoto(opts: {
  projectId: string;
  itemId: string;
  storage_path: string;
  public_url: string;
  caption?: string;
}) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("project_handover_photos")
    .insert({
      project_id: opts.projectId,
      item_id: opts.itemId,
      storage_path: opts.storage_path,
      public_url: opts.public_url,
      caption: opts.caption || null,
      created_by: user?.id || null,
    })
    .select("id, storage_path, public_url, caption, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data as DocFileRow;
}

export async function deleteHandoverPhoto(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("project_handover_photos").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listSpecFiles(specId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_material_spec_files")
    .select("id, storage_path, public_url, caption, file_name, created_at")
    .eq("spec_id", specId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as DocFileRow[];
}

export async function addSpecFile(opts: {
  projectId: string;
  specId: string;
  storage_path: string;
  public_url: string;
  file_name?: string;
  file_type?: string;
  caption?: string;
}) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_material_spec_files")
    .insert({
      project_id: opts.projectId,
      spec_id: opts.specId,
      storage_path: opts.storage_path,
      public_url: opts.public_url,
      file_name: opts.file_name || null,
      file_type: opts.file_type || "image",
      caption: opts.caption || null,
    })
    .select("id, storage_path, public_url, caption, file_name, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data as DocFileRow;
}

export async function listDrawingFiles(drawingId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_drawing_files")
    .select("id, storage_path, public_url, file_name, created_at")
    .eq("drawing_id", drawingId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as DocFileRow[];
}

export async function addDrawingFile(opts: {
  projectId: string;
  drawingId: string;
  storage_path: string;
  public_url: string;
  file_name?: string;
  file_size?: number;
}) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_drawing_files")
    .insert({
      project_id: opts.projectId,
      drawing_id: opts.drawingId,
      storage_path: opts.storage_path,
      public_url: opts.public_url,
      file_name: opts.file_name || null,
      file_size: opts.file_size ?? null,
    })
    .select("id, storage_path, public_url, file_name, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data as DocFileRow;
}
