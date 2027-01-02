/**
 * ลบโปรเจกต์แบบ Soft-delete + ช่วงกู้คืน + Hard purge
 * วางที่: lib/site-project-delete.ts
 *
 * ช่วงกู้คืน: 15 นาที (ทดสอบ 5 วิ ผ่านแล้ว)
 */
import { createClient } from "@/lib/supabase";

/** ช่วงกู้คืนก่อนลบถาวร — 15 นาที */
export const PROJECT_DELETE_GRACE_MS = 15 * 60 * 1000;

export const PROJECT_DELETE_GRACE_LABEL =
  PROJECT_DELETE_GRACE_MS < 60_000
    ? `${Math.round(PROJECT_DELETE_GRACE_MS / 1000)} วินาที`
    : `${Math.round(PROJECT_DELETE_GRACE_MS / 60_000)} นาที`;

export type SoftDeletedProject = {
  id: string;
  name: string;
  organization_id: string | null;
  deleted_at: string;
  deleted_by: string | null;
};

function isOrgAdminRole(role: string | null | undefined): boolean {
  const r = (role || "").toLowerCase().trim();
  return r === "owner" || r === "admin" || r === "admin บริษัท";
}

/** ตรวจว่า user เป็น owner/admin ของ org โปรเจกต์นี้ */
export async function assertCanDeleteProject(
  projectId: string
): Promise<{ organizationId: string; role: string }> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("ยังไม่ได้เข้าสู่ระบบ");

  const { data: proj, error } = await supabase
    .from("projects")
    .select("id, organization_id, deleted_at")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!proj) throw new Error("ไม่พบโปรเจกต์");
  const organizationId = (proj as { organization_id?: string }).organization_id;
  if (!organizationId) {
    throw new Error("โปรเจกต์ไม่มี organization_id — ลบไม่ได้");
  }

  const { data: mem } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .maybeSingle();

  const role = String((mem as { role?: string } | null)?.role || "");
  if (!isOrgAdminRole(role)) {
    throw new Error("เฉพาะ Owner / Admin บริษัท เท่านั้นที่ลบโปรเจกต์ได้");
  }
  return { organizationId, role };
}

/**
 * Soft-delete: ตั้ง deleted_at — ยังกู้คืนได้ภายใน GRACE
 * ไม่ hard-delete ทันที
 */
export async function softDeleteProject(projectId: string): Promise<{
  deleted_at: string;
  grace_ms: number;
}> {
  await assertCanDeleteProject(projectId);
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const deleted_at = new Date().toISOString();
  const { error } = await supabase
    .from("projects")
    .update({
      deleted_at,
      deleted_by: user?.id || null,
      updated_at: deleted_at,
    })
    .eq("id", projectId)
    .is("deleted_at", null);

  if (error) {
    // ถ้าคอลัมน์ยังไม่มี
    if (/deleted_at/i.test(error.message)) {
      throw new Error(
        "ยังไม่มีคอลัมน์ deleted_at — รัน SQL 006_project_soft_delete.sql ก่อน"
      );
    }
    throw new Error(error.message);
  }
  return { deleted_at, grace_ms: PROJECT_DELETE_GRACE_MS };
}

/** กู้คืนภายในช่วงเวลา */
export async function restoreProject(projectId: string): Promise<void> {
  await assertCanDeleteProject(projectId);
  const supabase = createClient();

  const { data: proj, error } = await supabase
    .from("projects")
    .select("id, deleted_at")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!proj) throw new Error("ไม่พบโปรเจกต์");

  const deletedAt = (proj as { deleted_at?: string | null }).deleted_at;
  if (!deletedAt) throw new Error("โปรเจกต์นี้ไม่ได้ถูกลบ");

  const elapsed = Date.now() - new Date(deletedAt).getTime();
  if (elapsed > PROJECT_DELETE_GRACE_MS) {
    throw new Error(
      `หมดเวลากู้คืนแล้ว (${PROJECT_DELETE_GRACE_LABEL}) — ข้อมูลอาจถูกลบถาวรแล้ว`
    );
  }

  const { error: e2 } = await supabase
    .from("projects")
    .update({
      deleted_at: null,
      deleted_by: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", projectId);

  if (e2) throw new Error(e2.message);
}

export function remainingGraceMs(deletedAt: string): number {
  const left =
    PROJECT_DELETE_GRACE_MS - (Date.now() - new Date(deletedAt).getTime());
  return Math.max(0, left);
}

/**
 * Hard-purge โปรเจกต์ที่หมดเวลากู้คืน
 * ลบแถวลูกที่รู้จักก่อน แล้วลบ projects
 * หมายเหตุ: ควรมี pg_cron / Edge Function ยิงเป็นระยะ — ฝั่ง client เป็นตัวช่วยช่วงทดสอบ
 */
export async function purgeExpiredDeletedProjects(
  organizationId?: string
): Promise<{ purged: string[]; errors: string[] }> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { purged: [], errors: ["not signed in"] };

  let q = supabase
    .from("projects")
    .select("id, name, organization_id, deleted_at")
    .not("deleted_at", "is", null);

  if (organizationId) q = q.eq("organization_id", organizationId);

  const { data, error } = await q;
  if (error) return { purged: [], errors: [error.message] };

  const cutoff = Date.now() - PROJECT_DELETE_GRACE_MS;
  const expired = (data || []).filter((p) => {
    const t = new Date((p as { deleted_at: string }).deleted_at).getTime();
    return t <= cutoff;
  }) as SoftDeletedProject[];

  const purged: string[] = [];
  const errors: string[] = [];

  for (const p of expired) {
    try {
      // เฉพาะ admin ของ org นั้น
      await assertCanDeleteProject(p.id);
      await hardDeleteProjectData(p.id);
      purged.push(p.id);
    } catch (e: unknown) {
      errors.push(
        `${p.name}: ${e instanceof Error ? e.message : "purge failed"}`
      );
    }
  }
  return { purged, errors };
}

/** ลบข้อมูลลูก + โปรเจกต์ (ถาวร) */
export async function hardDeleteProjectData(projectId: string): Promise<void> {
  const supabase = createClient();

  // ลำดับ: ลูกก่อน แม่หลัง — ตารางที่อาจไม่มีให้กลืน error
  const childTables = [
    "project_task_evidence",
    "project_task_steps",
    "project_tasks",
    "project_members",
    "project_cash_entries",
    "project_finance_entries",
    "project_qc_items",
    "project_docs_items",
    "project_doc_checklists",
    "project_service_appointments",
    "project_material_movements",
    "project_material_stock",
    "crew_time_entries",
    "crew_members",
    "org_vehicle_trips", // อาจผูก to_project_id — อัปเดต null ดีกว่า
  ];

  for (const table of childTables) {
    try {
      if (table === "org_vehicle_trips") {
        await supabase
          .from("org_vehicle_trips")
          .update({ to_project_id: null, from_project_id: null })
          .or(`to_project_id.eq.${projectId},from_project_id.eq.${projectId}`);
        continue;
      }
      await supabase.from(table).delete().eq("project_id", projectId);
    } catch {
      /* ตารางไม่มี / RLS */
    }
  }

  // ลอง RPC ถ้ามี
  try {
    await supabase.rpc("purge_project_cascade", { p_project_id: projectId });
  } catch {
    /* optional */
  }

  const { error } = await supabase.from("projects").delete().eq("id", projectId);
  if (error) throw new Error(error.message);
}

/** รายการที่อยู่ในถังขยะ (soft-deleted) ของ org */
export async function listSoftDeletedProjects(
  organizationId: string
): Promise<SoftDeletedProject[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, organization_id, deleted_at, deleted_by")
    .eq("organization_id", organizationId)
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false });
  if (error) {
    if (/deleted_at/i.test(error.message)) return [];
    throw new Error(error.message);
  }
  return (data as SoftDeletedProject[]) || [];
}
