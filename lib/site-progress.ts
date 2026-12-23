/**
 * วางที่: src/lib/site-progress.ts
 * P2 หน้างาน — หมวดงานตรงกับ BOQ + งานของพนักงาน
 */
import { createClient } from "@/lib/supabase";

/** หมวดงานใหญ่ — ชุดเดียวกับ BOQ / เงินโครงการ */
export const WORK_CATEGORIES = [
  "โครงสร้าง",
  "หลังคา",
  "สถาปัตยกรรม",
  "สุขาภิบาล",
  "ไฟฟ้า",
  "ค่าดำเนินการ",
  "อื่น ๆ",
] as const;

export type WorkCategory = (typeof WORK_CATEGORIES)[number];

export type TaskStatus =
  | "todo"
  | "in_progress"
  | "done"
  | "blocked"
  | "cancelled";

export type TaskPriority = "low" | "normal" | "high" | "urgent";

export type ProjectTask = {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  work_category: string;
  work_group: string | null;
  status: TaskStatus;
  percent: number;
  priority: TaskPriority;
  planned_start: string | null;
  planned_end: string | null;
  actual_start: string | null;
  actual_end: string | null;
  assignee_name: string | null;
  ordered_by_name: string | null;
  ordered_by_member_id: string | null;
  assignee_member_id: string | null;
  note: string | null;
  sort_order: number;
  task_type?: string;
  order_status?: string | null;
  scheduled_time?: string | null;
  quantity_note?: string | null;
  submitted_at?: string | null;
  submitted_by_name?: string | null;
  submitted_by_email?: string | null;
  created_from?: string | null;
  milestone_id?: string | null;
};

export type TaskUpdate = {
  id: string;
  project_id: string;
  task_id: string;
  note: string | null;
  percent_after: number | null;
  status_after: string | null;
  created_at: string;
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "รอทำ",
  in_progress: "กำลังทำ",
  done: "เสร็จ",
  blocked: "ติดขัด",
  cancelled: "ยกเลิก",
};

export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "ต่ำ",
  normal: "ปกติ",
  high: "สูง",
  urgent: "ด่วน",
};

export async function fetchTasks(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_tasks")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .order("planned_end", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data || []) as ProjectTask[];
}

export async function fetchRecentUpdates(projectId: string, limit = 20) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_task_updates")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as TaskUpdate[];
}

export function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const a = new Date(dateStr + "T00:00:00");
  const b = new Date();
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function isTaskOverdue(t: ProjectTask): boolean {
  if (t.status === "done" || t.status === "cancelled") return false;
  const d = daysUntil(t.planned_end);
  return d !== null && d < 0;
}

export type CategoryProgress = {
  category: string;
  total: number;
  done: number;
  inProgress: number;
  overdue: number;
  /** ค่าเฉลี่ย % ของงานที่ไม่ยกเลิก */
  avgPercent: number;
};

export type ProgressSummary = {
  total: number;
  todo: number;
  inProgress: number;
  done: number;
  blocked: number;
  overdue: number;
  overallPercent: number;
  byCategory: CategoryProgress[];
};

export function summarizeProgress(tasks: ProjectTask[]): ProgressSummary {
  const active = tasks.filter((t) => t.status !== "cancelled");
  const todo = active.filter((t) => t.status === "todo").length;
  const inProgress = active.filter((t) => t.status === "in_progress").length;
  const done = active.filter((t) => t.status === "done").length;
  const blocked = active.filter((t) => t.status === "blocked").length;
  const overdue = active.filter(isTaskOverdue).length;

  const overallPercent =
    active.length === 0
      ? 0
      : active.reduce((s, t) => s + Number(t.percent || 0), 0) / active.length;

  const byCategory: CategoryProgress[] = WORK_CATEGORIES.map((category) => {
    const list = active.filter((t) => t.work_category === category);
    const avgPercent =
      list.length === 0
        ? 0
        : list.reduce((s, t) => s + Number(t.percent || 0), 0) / list.length;
    return {
      category,
      total: list.length,
      done: list.filter((t) => t.status === "done").length,
      inProgress: list.filter((t) => t.status === "in_progress").length,
      overdue: list.filter(isTaskOverdue).length,
      avgPercent,
    };
  }).filter((c) => c.total > 0);

  const known = new Set(WORK_CATEGORIES as readonly string[]);
  const extraCats = Array.from(
    new Set(active.map((t) => t.work_category).filter((c) => !known.has(c)))
  );
  for (const category of extraCats) {
    const list = active.filter((t) => t.work_category === category);
    byCategory.push({
      category,
      total: list.length,
      done: list.filter((t) => t.status === "done").length,
      inProgress: list.filter((t) => t.status === "in_progress").length,
      overdue: list.filter(isTaskOverdue).length,
      avgPercent:
        list.reduce((s, t) => s + Number(t.percent || 0), 0) / list.length,
    });
  }

  return {
    total: active.length,
    todo,
    inProgress,
    done,
    blocked,
    overdue,
    overallPercent,
    byCategory,
  };
}

/* ========== งานของพนักงาน ========== */

/**
 * งานที่เกี่ยวกับ user ปัจจุบัน:
 * - assignee / ordered_by ชื่อตรงกับโปรไฟล์
 * - หรือ assignee_member_id อยู่ใน crew_members ที่ user_id = ตัวเอง
 * - หรือสร้างจากเข้างาน (created_from = attendance) และผูก seat ของตัวเอง
 */
export async function fetchMyAssignedTasks(): Promise<ProjectTask[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  const fullName = String(
    (profile as { full_name?: string } | null)?.full_name || ""
  ).trim();
  const email = String(
    (profile as { email?: string } | null)?.email || user.email || ""
  ).trim();

  const { data: seats } = await supabase
    .from("crew_members")
    .select("id, project_id, name")
    .eq("user_id", user.id)
    .eq("is_active", true);

  const memberIds = (seats || []).map((s) => s.id as string);
  const seatNames = (seats || [])
    .map((s) => String((s as { name?: string }).name || "").trim())
    .filter(Boolean);

  // โหลดงานจากโปรเจกต์ที่นั่ง crew + โปรเจกต์ที่เข้าถึงได้
  const projectIds = Array.from(
    new Set((seats || []).map((s) => s.project_id as string))
  );
  if (!projectIds.length && !fullName && !email) return [];

  let q = supabase.from("project_tasks").select("*").neq("status", "cancelled");
  if (projectIds.length) {
    q = q.in("project_id", projectIds);
  }
  const { data, error } = await q
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const nameCandidates = new Set(
    [fullName, email, ...seatNames].map((x) => x.toLowerCase()).filter(Boolean)
  );

  const filtered = ((data || []) as ProjectTask[]).filter((t) => {
    if (t.assignee_member_id && memberIds.includes(t.assignee_member_id))
      return true;
    if (t.ordered_by_member_id && memberIds.includes(t.ordered_by_member_id))
      return true;
    const a = (t.assignee_name || "").trim().toLowerCase();
    const o = (t.ordered_by_name || "").trim().toLowerCase();
    if (a && nameCandidates.has(a)) return true;
    if (o && nameCandidates.has(o)) return true;
    if (
      t.created_from === "attendance" &&
      projectIds.includes(t.project_id)
    )
      return true;
    return false;
  });

  return filtered;
}

export async function submitMyTask(opts: {
  taskId: string;
  projectId: string;
  photoUrl?: string;
  note?: string | null;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("กรุณาเข้าสู่ระบบ");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  const name =
    String((profile as { full_name?: string } | null)?.full_name || "").trim() ||
    user.email ||
    "พนักงาน";
  const email =
    String((profile as { email?: string } | null)?.email || user.email || "").trim();

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: "done",
    percent: 100,
    submitted_at: now,
    submitted_by_name: name,
    submitted_by_email: email,
    actual_end: now.slice(0, 10),
    updated_at: now,
  };
  if (opts.note != null) patch.note = opts.note;

  const { error } = await supabase
    .from("project_tasks")
    .update(patch)
    .eq("id", opts.taskId);
  if (error) throw error;

  if (opts.photoUrl) {
    await supabase.from("project_task_attachments").insert({
      project_id: opts.projectId,
      task_id: opts.taskId,
      file_url: opts.photoUrl,
      note: "ส่งงานจากงานของฉัน",
    });
  }

  await supabase.from("project_task_updates").insert({
    project_id: opts.projectId,
    task_id: opts.taskId,
    note: `ส่งงานโดย ${name}`,
    percent_after: 100,
    status_after: "done",
  });
}

export async function updateMyTaskFields(opts: {
  taskId: string;
  percent?: number;
  note?: string | null;
  status?: TaskStatus;
}) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (opts.percent != null) {
    patch.percent = Math.max(0, Math.min(100, opts.percent));
    if (opts.percent >= 100) {
      patch.status = "done";
    } else if (opts.percent > 0) {
      patch.status = "in_progress";
    }
  }
  if (opts.note != null) patch.note = opts.note;
  if (opts.status) patch.status = opts.status;

  const { error } = await supabase
    .from("project_tasks")
    .update(patch)
    .eq("id", opts.taskId);
  if (error) throw error;
}

export async function fetchTaskAttachments(taskId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_task_attachments")
    .select("id, file_url, created_at")
    .eq("task_id", taskId)
    .order("created_at", { ascending: false });
  if (error) {
    // ตารางอาจยังไม่มี
    return [] as { id: string; file_url: string; created_at?: string }[];
  }
  return (data || []) as { id: string; file_url: string; created_at?: string }[];
}

/**
 * พนักงานสร้างงานทั่วไปจากหน้าเข้างาน (เฉพาะโปรเจกต์ที่มีสิทธิ์ seat)
 */
export async function createAttendanceTodo(opts: {
  projectId: string;
  title: string;
  memberId?: string | null;
  memberName?: string | null;
}) {
  const title = opts.title.trim();
  if (!title) throw new Error("ใส่ชื่องาน");
  if (!opts.projectId) throw new Error("เลือกโปรเจกต์");

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("กรุณาเข้าสู่ระบบ");

  // กันสร้างข้ามโปรเจกต์ที่ไม่มีสิทธิ์: ต้องมี crew seat หรือ project_members
  const { data: seat } = await supabase
    .from("crew_members")
    .select("id, name")
    .eq("project_id", opts.projectId)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!seat) {
    const { data: pm } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", opts.projectId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle();
    if (!pm) throw new Error("ไม่มีสิทธิ์สร้างงานในโปรเจกต์นี้");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const actorName =
    opts.memberName ||
    (seat as { name?: string } | null)?.name ||
    String((profile as { full_name?: string } | null)?.full_name || "").trim() ||
    user.email ||
    "พนักงาน";

  // กันชื่อซ้ำวันเดียวกัน
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Bangkok",
  });
  const { data: existing } = await supabase
    .from("project_tasks")
    .select("id, title")
    .eq("project_id", opts.projectId)
    .eq("title", title)
    .neq("status", "cancelled")
    .limit(5);

  if (existing?.length) {
    return existing[0] as { id: string; title: string };
  }

  const baseRow: Record<string, unknown> = {
    project_id: opts.projectId,
    title,
    work_category: "อื่น ๆ",
    status: "todo",
    percent: 0,
    priority: "normal",
    task_type: "normal",
    assignee_name: actorName,
    assignee_member_id:
      opts.memberId || (seat as { id?: string } | null)?.id || null,
    ordered_by_name: actorName,
    planned_start: today,
    note: "สร้างจากหน้าเข้างาน",
  };

  // ลองใส่ created_from ถ้ามีคอลัมน์ (รัน phase-site-04f-staff-tasks.sql)
  let { data, error } = await supabase
    .from("project_tasks")
    .insert({ ...baseRow, created_from: "attendance" })
    .select("id, title")
    .single();

  if (error && /created_from|column/i.test(error.message)) {
    const retry = await supabase
      .from("project_tasks")
      .insert(baseRow)
      .select("id, title")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(
      error.message ||
        "สร้าง To-do ไม่สำเร็จ (ตรวจสิทธิ์ project_members / คอลัมน์ project_tasks)"
    );
  }
  return data as { id: string; title: string };
}

export type TaskItemRow = {
  id: string;
  project_id: string;
  task_id: string;
  title: string;
  sort_order: number;
  is_done: boolean;
  done_at: string | null;
  done_by_name?: string | null;
  done_by_email?: string | null;
  photo_url?: string | null;
  note?: string | null;
};

export async function fetchItemsForTasks(taskIds: string[]) {
  if (!taskIds.length) return [] as TaskItemRow[];
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_task_items")
    .select("*")
    .in("task_id", taskIds)
    .order("sort_order");
  if (error) return [] as TaskItemRow[];
  return (data || []) as TaskItemRow[];
}

export async function toggleMyTaskItem(opts: {
  itemId: string;
  taskId: string;
  projectId: string;
  nextDone: boolean;
  photoUrl?: string | null;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("กรุณาเข้าสู่ระบบ");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();
  const doneName =
    String((profile as { full_name?: string } | null)?.full_name || "").trim() ||
    user.email ||
    null;

  const patch: Record<string, unknown> = {
    is_done: opts.nextDone,
    done_at: opts.nextDone ? new Date().toISOString() : null,
    done_by: opts.nextDone ? user.id : null,
    done_by_email: opts.nextDone ? user.email || null : null,
    done_by_name: opts.nextDone ? doneName : null,
    updated_at: new Date().toISOString(),
  };
  if (opts.photoUrl !== undefined) patch.photo_url = opts.photoUrl;

  const { error } = await supabase
    .from("project_task_items")
    .update(patch)
    .eq("id", opts.itemId);
  if (error) throw error;

  const { data: siblings } = await supabase
    .from("project_task_items")
    .select("is_done")
    .eq("task_id", opts.taskId);
  const list = siblings || [];
  const done = list.filter((x) => x.is_done).length;
  const percent =
    list.length === 0 ? 0 : Math.round((done / list.length) * 1000) / 10;
  const status =
    percent >= 100 ? "done" : percent > 0 ? "in_progress" : "todo";

  await supabase
    .from("project_tasks")
    .update({
      percent,
      status,
      actual_end: status === "done" ? new Date().toISOString().slice(0, 10) : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", opts.taskId);
}
