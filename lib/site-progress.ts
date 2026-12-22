/**
 * วางที่: src/lib/site-progress.ts
 * P2 หน้างาน — หมวดงานตรงกับ BOQ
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

  // รวมหมวดที่ไม่อยู่ในลิสต์มาตรฐาน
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
