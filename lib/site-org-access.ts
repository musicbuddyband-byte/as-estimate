/**
 * สิทธิ์องค์กร / โปรเจกต์
 * วางที่: lib/site-org-access.ts
 *
 * หลักการ:
 * - รายการโปรเจกต์ = โปรเจกต์ที่ user เป็น project_members (active)
 *   หรือ (ทางเลือก) ทุกโปรเจกต์ใน organization_id ที่เป็นสมาชิก
 * - เข้าโปรเจกต์อื่นที่ไม่ใช่ของตน ต้องถูกเชิญ/อนุมัติ
 */
import { createClient } from "@/lib/supabase";
import { isOrgMoneyAdmin, fetchMyOrgRole } from "@/lib/site-crew";

export type ProjectAccessRole = "owner" | "manager" | "member" | "viewer";
export type ProjectAccessStatus = "pending" | "active" | "revoked";

export type ProjectListItem = {
  id: string;
  name: string;
  organization_id: string | null;
  user_id?: string | null;
  access_role?: ProjectAccessRole;
};

/** องค์กรทั้งหมดที่ user เป็นสมาชิก */
export async function fetchMyOrganizations(): Promise<
  { id: string; name: string; role: string }[]
> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: mems, error } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id);
  if (error || !mems?.length) return [];

  const ids = mems.map((m) => (m as { organization_id: string }).organization_id);
  const { data: orgs } = await supabase
    .from("organizations")
    .select("id, name")
    .in("id", ids);

  const nameMap: Record<string, string> = {};
  for (const o of orgs || []) {
    const row = o as { id: string; name: string };
    nameMap[row.id] = row.name;
  }

  return mems.map((m) => {
    const row = m as { organization_id: string; role: string };
    return {
      id: row.organization_id,
      name: nameMap[row.organization_id] || row.organization_id,
      role: row.role,
    };
  });
}

/**
 * รายการโปรเจกต์ที่ user เข้าได้
 * - เฉพาะ project_members status=active
 * - โปรเจกต์ที่ตัวเองเป็นเจ้าของ (projects.user_id) เฉพาะเมื่อไม่ถูกถอดสิทธิ์ชัดเจน
 */
export async function fetchAccessibleProjects(): Promise<ProjectListItem[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  // แหล่งเดียว: project_members status=active
  // ไม่ดึงจาก projects.user_id อีก — กันเคสปิดสิทธิ์แล้วโปรเจกต์ที่เคยสร้างยังโผล่
  const { data: access, error } = await supabase
    .from("project_members")
    .select("project_id, role, status")
    .eq("user_id", user.id)
    .eq("status", "active");
  if (error) {
    console.warn("fetchAccessibleProjects", error.message);
    return [];
  }

  const accessIds = (access || []).map(
    (a) => (a as { project_id: string }).project_id
  );
  if (!accessIds.length) return [];

  const roleByProject: Record<string, ProjectAccessRole> = {};
  for (const a of access || []) {
    const row = a as { project_id: string; role: ProjectAccessRole };
    roleByProject[row.project_id] = row.role;
  }

  const { data: projs } = await supabase
    .from("projects")
    .select("id, name, organization_id, user_id")
    .in("id", accessIds)
    .order("created_at", { ascending: false });

  return (projs || []).map((p) => {
    const row = p as ProjectListItem;
    return {
      ...row,
      access_role: roleByProject[row.id] || "member",
    };
  });
}

/** ตรวจสิทธิ์เข้าโปรเจกต์ (ใช้กั้นหน้า /projects/[id]/*) */
export async function canAccessProject(projectId: string): Promise<{
  ok: boolean;
  role?: ProjectAccessRole;
  reason?: string;
}> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "not_logged_in" };

  const { data: mem } = await supabase
    .from("project_members")
    .select("role, status")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (mem) {
    const row = mem as { role: ProjectAccessRole; status: string };
    if (row.status === "active") return { ok: true, role: row.role };
    return { ok: false, reason: row.status || "no_access", role: row.role };
  }

  return { ok: false, reason: "no_access" };
}


export async function requestProjectAccess(projectId: string): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("ยังไม่ได้เข้าสู่ระบบ");

  const { error } = await supabase.from("project_members").upsert(
    {
      project_id: projectId,
      user_id: user.id,
      role: "member",
      status: "pending",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "project_id,user_id" }
  );
  if (error) throw error;
}

/** Admin เชิญ/อนุมัติเข้าโปรเจกต์ */
export async function setProjectMemberAccess(opts: {
  projectId: string;
  userId: string;
  role?: ProjectAccessRole;
  status: ProjectAccessStatus;
}): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("project_members").upsert(
    {
      project_id: opts.projectId,
      user_id: opts.userId,
      role: opts.role || "member",
      status: opts.status,
      invited_by: user?.id || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "project_id,user_id" }
  );
  if (error) throw error;
}

/** สมาชิก org ทั้งหมด (สำหรับ admin เลือกเชิญเข้าโปรเจกต์) */
export async function fetchOrgMembers(organizationId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, role, created_at")
    .eq("organization_id", organizationId);
  if (error) throw error;

  const userIds = (data || []).map((d) => (d as { user_id: string }).user_id);
  const emailMap: Record<string, string> = {};
  if (userIds.length) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);
    for (const p of profiles || []) {
      const row = p as { id: string; email?: string; full_name?: string };
      emailMap[row.id] = row.full_name
        ? `${row.full_name} (${row.email || ""})`
        : row.email || row.id;
    }
  }

  return (data || []).map((d) => {
    const row = d as { user_id: string; role: string; created_at?: string };
    return {
      userId: row.user_id,
      role: row.role,
      label: emailMap[row.user_id] || row.user_id,
      createdAt: row.created_at,
    };
  });
}

export async function fetchProjectMembers(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_members")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at");
  if (error) throw error;
  return data || [];
}

/**
 * เพิ่มสมาชิกเข้า organization (admin)
 * ใช้เมื่อสมัครแล้วแต่ยังไม่ถูกผูกบริษัท หรือพิมพ์ชื่อบริษัทซ้ำจนได้ org ใหม่
 */
export async function addUserToOrganization(opts: {
  organizationId: string;
  userId: string;
  role?: string;
}): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("organization_members").upsert(
    {
      organization_id: opts.organizationId,
      user_id: opts.userId,
      role: opts.role || "member",
    },
    { onConflict: "organization_id,user_id" }
  );
  if (error) {
    const { error: e2 } = await supabase.from("organization_members").insert({
      organization_id: opts.organizationId,
      user_id: opts.userId,
      role: opts.role || "member",
    });
    if (e2 && !e2.message.includes("duplicate")) throw e2;
  }
  // trigger DB จะกระจายสิทธิ์ — fallback ในแอปกันกรณียังไม่มี trigger
  await shareAllOrgProjectsToUser(opts.organizationId, opts.userId);
}

/** เปิดสิทธิ์ทุกโปรเจกต์ของบริษัทให้ user คนหนึ่ง */
export async function shareAllOrgProjectsToUser(
  organizationId: string,
  userId: string
): Promise<number> {
  const supabase = createClient();
  const { data: projs, error } = await supabase
    .from("projects")
    .select("id")
    .eq("organization_id", organizationId);
  if (error) throw error;
  if (!projs?.length) return 0;

  const rows = projs.map((p) => ({
    project_id: (p as { id: string }).id,
    user_id: userId,
    role: "member" as const,
    status: "active" as const,
    updated_at: new Date().toISOString(),
  }));

  const { error: upErr } = await supabase
    .from("project_members")
    .upsert(rows, { onConflict: "project_id,user_id" });
  if (upErr) throw upErr;
  return rows.length;
}

/**
 * Admin ปุ่ม「ซิงก์สิทธิ์ทั้งบริษัท」
 * ใส่สมาชิกทุกคน → ทุกโปรเจกต์ของ org
 */
export async function syncOrgProjectAccess(
  organizationId: string
): Promise<{ members: number; projects: number }> {
  const supabase = createClient();
  const [{ data: mems, error: mErr }, { data: projs, error: pErr }] =
    await Promise.all([
      supabase
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", organizationId),
      supabase
        .from("projects")
        .select("id")
        .eq("organization_id", organizationId),
    ]);
  if (mErr) throw mErr;
  if (pErr) throw pErr;

  const members = mems || [];
  const projects = projs || [];
  if (!members.length || !projects.length) {
    return { members: members.length, projects: projects.length };
  }

  const rows: {
    project_id: string;
    user_id: string;
    role: "member";
    status: "active";
  }[] = [];
  for (const m of members) {
    const uid = (m as { user_id: string }).user_id;
    for (const p of projects) {
      rows.push({
        project_id: (p as { id: string }).id,
        user_id: uid,
        role: "member",
        status: "active",
      });
    }
  }

  const chunk = 200;
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    const { error } = await supabase
      .from("project_members")
      .upsert(slice, { onConflict: "project_id,user_id" });
    if (error) throw error;
  }

  return { members: members.length, projects: projects.length };
}

/** หลังสร้างโปรเจกต์ — สำรองถ้า trigger ยังไม่รัน */
export async function ensureProjectAccessAfterCreate(opts: {
  projectId: string;
  organizationId: string | null;
  ownerUserId: string;
}): Promise<void> {
  const supabase = createClient();
  await supabase.from("project_members").upsert(
    {
      project_id: opts.projectId,
      user_id: opts.ownerUserId,
      role: "owner",
      status: "active",
    },
    { onConflict: "project_id,user_id" }
  );
  if (!opts.organizationId) return;

  const { data: mems } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", opts.organizationId);
  if (!mems?.length) return;

  await supabase.from("project_members").upsert(
    mems.map((m) => ({
      project_id: opts.projectId,
      user_id: (m as { user_id: string }).user_id,
      role: "member" as const,
      status: "active" as const,
    })),
    { onConflict: "project_id,user_id" }
  );
}

export { isOrgMoneyAdmin, fetchMyOrgRole };
