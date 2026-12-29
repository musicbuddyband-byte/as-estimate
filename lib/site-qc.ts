/**
 * วางที่: lib/site-qc.ts
 */
import { createClient } from "@/lib/supabase";
import {
  DEFAULT_QC_CHECKLIST,
  type QcItem,
  type QcPhoto,
  type QcPhotoKind,
  type QcStatus,
} from "@/components/site/QcInspectionBoard";

export async function fetchQcItems(projectId: string): Promise<QcItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_qc_items")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .order("zone");
  if (error) throw new Error(error.message);
  return ((data || []) as any[]).map(rowToItem);
}

function parsePhotos(r: any): QcPhoto[] {
  const raw = r.photos_meta ?? r.photos;
  if (!raw) return [];
  let arr: any[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  return arr
    .map((p) => {
      if (typeof p === "string") return { url: p, kind: "other" as QcPhotoKind };
      if (p && p.url)
        return {
          url: String(p.url),
          kind: (p.kind || "other") as QcPhotoKind,
          caption: p.caption,
          uploaded_at: p.uploaded_at,
        };
      return null;
    })
    .filter(Boolean) as QcPhoto[];
}

function rowToItem(r: any): QcItem {
  const photos_meta = parsePhotos(r);
  return {
    id: r.id,
    zone: r.zone || "",
    category: r.category || "",
    title: r.title || "",
    standard: r.standard || undefined,
    status: (r.status || "pending") as QcStatus,
    severity: r.severity || "medium",
    photos: photos_meta.map((p) => p.url),
    photos_meta,
    inspector_name: r.inspector_name,
    inspected_at: r.inspected_at,
    assignee_name: r.assignee_name,
    rework_note: r.rework_note,
    approver_name: r.approver_name,
    approved_at: r.approved_at,
  };
}

export async function loadStandardQcChecklist(projectId: string): Promise<number> {
  const supabase = createClient();
  const existing = await fetchQcItems(projectId);
  const have = new Set(existing.map((x) => `${x.zone}||${x.title}`));
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rows = DEFAULT_QC_CHECKLIST.filter(
    (c) => !have.has(`${c.zone}||${c.title}`)
  ).map((c, i) => ({
    project_id: projectId,
    zone: c.zone,
    category: c.category,
    title: c.title,
    standard: c.standard || null,
    status: "pending",
    severity: "medium",
    photos: [],
    photos_meta: [],
    sort_order: existing.length + i,
    created_by: user?.id || null,
  }));

  if (!rows.length) return 0;
  const { error } = await supabase.from("project_qc_items").insert(rows);
  if (error) throw new Error(error.message);
  return rows.length;
}

export async function addCustomQcItem(opts: {
  projectId: string;
  zone: string;
  category: string;
  title: string;
  standard?: string;
}) {
  if (!opts.zone.trim() || !opts.title.trim()) {
    throw new Error("กรอกโซนและชื่อรายการ");
  }
  const supabase = createClient();
  const existing = await fetchQcItems(opts.projectId);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("project_qc_items")
    .insert({
      project_id: opts.projectId,
      zone: opts.zone.trim(),
      category: opts.category.trim() || "ทั่วไป",
      title: opts.title.trim(),
      standard: opts.standard?.trim() || null,
      status: "pending",
      severity: "medium",
      photos: [],
      photos_meta: [],
      sort_order: existing.length,
      created_by: user?.id || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return rowToItem(data);
}

export async function updateQcItemStatus(
  id: string,
  status: QcStatus,
  extra?: Partial<QcItem> & { actorName?: string }
) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  const now = new Date().toISOString();
  if (status === "inspecting") {
    patch.inspector_name = extra?.inspector_name || extra?.actorName || null;
    patch.inspected_at = now;
  }
  if (status === "rework") {
    patch.assignee_name = extra?.assignee_name || null;
    patch.rework_note = extra?.rework_note || null;
  }
  if (status === "passed" || status === "failed") {
    patch.approver_name = extra?.approver_name || extra?.actorName || null;
    patch.approved_at = now;
  }
  if (extra?.photos_meta) {
    patch.photos_meta = extra.photos_meta;
    patch.photos = extra.photos_meta.map((p) => p.url);
  }
  if (extra?.rework_note !== undefined) patch.rework_note = extra.rework_note;
  if (extra?.assignee_name !== undefined) patch.assignee_name = extra.assignee_name;

  const { error } = await supabase.from("project_qc_items").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

/** แนบรูปเข้า item ตามชนิด — ไม่จำกัดจำนวน ไม่บังคับ */
export async function appendQcPhoto(
  id: string,
  photo: QcPhoto
): Promise<QcItem> {
  const supabase = createClient();
  const { data: row, error: readErr } = await supabase
    .from("project_qc_items")
    .select("*")
    .eq("id", id)
    .single();
  if (readErr) throw new Error(readErr.message);
  const current = parsePhotos(row);
  const next = [...current, { ...photo, uploaded_at: photo.uploaded_at || new Date().toISOString() }];
  const { data, error } = await supabase
    .from("project_qc_items")
    .update({
      photos_meta: next,
      photos: next.map((p) => p.url),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return rowToItem(data);
}

export async function deleteQcItem(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("project_qc_items").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
