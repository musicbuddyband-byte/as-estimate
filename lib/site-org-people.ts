/**
 * รายชื่อคนระดับบริษัท + ผูกอีเมล + เปิดสิทธิ์โปรเจกต์ + บทบาท org
 * วางที่: lib/site-org-people.ts
 */
import { createClient } from "@/lib/supabase";

export type OrgRole = "owner" | "admin" | "member" | "viewer";

export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Admin บริษัท",
  member: "Member",
  viewer: "Viewer",
};

export type OrgPerson = {
  id: string;
  organization_id: string;
  name: string;
  email: string | null;
  user_id: string | null;
  phone: string | null;
  role_label: string | null;
  daily_wage: number;
  is_active: boolean;
  note: string | null;
};

export type OrgRegisteredMember = {
  userId: string;
  email: string;
  fullName: string;
  orgRole: string;
  personId: string | null;
  dailyWage: number;
  roleLabel: string | null;
  isActive: boolean;
};

export async function fetchOrgRegisteredMembers(
  organizationId: string
): Promise<OrgRegisteredMember[]> {
  const supabase = createClient();

  // อ่าน email/display_name จาก organization_members โดยตรง
  // (profiles มักโดน RLS บังคับเห็นแค่ของตัวเอง → UI เลยขึ้นไม่มีอีเมล)
  const { data: mems, error } = await supabase
    .from("organization_members")
    .select("user_id, role, created_at, email, display_name")
    .eq("organization_id", organizationId);
  if (error) throw error;

  const userIds = (mems || []).map((m) => (m as { user_id: string }).user_id);
  if (!userIds.length) return [];

  // พยายามเติมจาก profiles เท่าที่ RLS อนุญาต (อย่างน้อยได้ของตัวเอง)
  const profileMap: Record<string, { email: string; fullName: string }> = {};
  try {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);
    for (const p of profiles || []) {
      const row = p as {
        id: string;
        email?: string | null;
        full_name?: string | null;
      };
      profileMap[row.id] = {
        email: row.email || "",
        fullName:
          row.full_name || row.email?.split("@")[0] || row.id.slice(0, 8),
      };
    }
  } catch {
    /* ignore */
  }

  const { data: people } = await supabase
    .from("org_people")
    .select("*")
    .eq("organization_id", organizationId);

  const personByUser: Record<string, OrgPerson> = {};
  for (const p of people || []) {
    const row = p as OrgPerson;
    if (row.user_id) personByUser[row.user_id] = row;
  }

  return (mems || []).map((m) => {
    const row = m as {
      user_id: string;
      role: string;
      email?: string | null;
      display_name?: string | null;
    };
    const prof = profileMap[row.user_id];
    const email =
      (row.email || "").trim() ||
      (prof?.email || "").trim() ||
      "";
    const fullName =
      (row.display_name || "").trim() ||
      prof?.fullName ||
      (email ? email.split("@")[0] : row.user_id.slice(0, 8));
    const person = personByUser[row.user_id];
    return {
      userId: row.user_id,
      email,
      fullName: person?.name || fullName,
      orgRole: row.role || "member",
      personId: person?.id || null,
      dailyWage: person ? Number(person.daily_wage) || 0 : 0,
      roleLabel: person?.role_label || null,
      isActive: person ? person.is_active !== false : true,
    };
  });
}

export async function fetchOrgPeople(organizationId: string): Promise<OrgPerson[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_people")
    .select("*")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;
  return (data || []).map((r) => {
    const row = r as OrgPerson;
    return { ...row, daily_wage: Number(row.daily_wage) || 0 };
  });
}

export async function setOrganizationMemberRole(opts: {
  organizationId: string;
  userId: string;
  role: OrgRole;
}): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("organization_members")
    .update({ role: opts.role })
    .eq("organization_id", opts.organizationId)
    .eq("user_id", opts.userId);
  if (error) throw error;
}

export async function saveMemberWorkProfile(opts: {
  organizationId: string;
  userId: string;
  email: string;
  fullName: string;
  dailyWage: number;
  roleLabel: string;
  isActive: boolean;
  orgRole?: OrgRole;
}): Promise<OrgPerson> {
  const supabase = createClient();

  if (opts.orgRole) {
    await setOrganizationMemberRole({
      organizationId: opts.organizationId,
      userId: opts.userId,
      role: opts.orgRole,
    });
  }

  const { data: existing } = await supabase
    .from("org_people")
    .select("id")
    .eq("organization_id", opts.organizationId)
    .eq("user_id", opts.userId)
    .maybeSingle();

  const payload = {
    organization_id: opts.organizationId,
    name: opts.fullName.trim(),
    email: (opts.email || "").trim().toLowerCase() || null,
    user_id: opts.userId,
    role_label: opts.roleLabel || "พนักงาน",
    daily_wage: Number(opts.dailyWage) || 0,
    is_active: opts.isActive,
    updated_at: new Date().toISOString(),
  };

  let person: OrgPerson;
  if (existing?.id) {
    const { data, error } = await supabase
      .from("org_people")
      .update(payload)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw error;
    person = data as OrgPerson;
  } else {
    const { data, error } = await supabase
      .from("org_people")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw error;
    person = data as OrgPerson;
  }

  await supabase
    .from("crew_members")
    .update({
      name: person.name,
      user_id: person.user_id,
      daily_wage: person.daily_wage,
      role: person.role_label,
      is_active: person.is_active,
    })
    .eq("org_person_id", person.id);

  return person;
}

export async function upsertOrgPerson(input: {
  id?: string;
  organizationId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  roleLabel?: string | null;
  dailyWage?: number;
  isActive?: boolean;
  note?: string | null;
  userId?: string | null;
}): Promise<OrgPerson> {
  const supabase = createClient();
  const email = (input.email || "").trim().toLowerCase() || null;
  let userId = input.userId || null;

  if (!userId && email) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();
    if (prof?.id) userId = (prof as { id: string }).id;
  }

  const payload = {
    organization_id: input.organizationId,
    name: input.name.trim(),
    email,
    user_id: userId,
    phone: input.phone || null,
    role_label: input.roleLabel || "ช่าง",
    daily_wage: Number(input.dailyWage) || 0,
    is_active: input.isActive !== false,
    note: input.note || null,
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("org_people")
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw error;
    return data as OrgPerson;
  }

  const { data, error } = await supabase
    .from("org_people")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as OrgPerson;
}

export async function bindOrgPersonEmail(
  personId: string,
  email: string
): Promise<OrgPerson> {
  const supabase = createClient();
  const em = email.trim().toLowerCase();
  if (!em) throw new Error("กรอกอีเมล");

  const { data: prof } = await supabase
    .from("profiles")
    .select("id, email")
    .ilike("email", em)
    .maybeSingle();

  const userId = prof ? (prof as { id: string }).id : null;

  const { data, error } = await supabase
    .from("org_people")
    .update({
      email: em,
      user_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", personId)
    .select("*")
    .single();
  if (error) throw error;

  if (userId) {
    await supabase
      .from("crew_members")
      .update({ user_id: userId })
      .eq("org_person_id", personId);
  }

  return data as OrgPerson;
}

export async function grantPersonProjectAccess(opts: {
  personId: string;
  projectId: string;
  role?: "member" | "manager" | "viewer";
}): Promise<void> {
  const supabase = createClient();
  const { data: person, error: pErr } = await supabase
    .from("org_people")
    .select("*")
    .eq("id", opts.personId)
    .single();
  if (pErr || !person) throw new Error("ไม่พบรายชื่อ");

  const p = person as OrgPerson;

  if (p.user_id) {
    await supabase.from("project_members").upsert(
      {
        project_id: opts.projectId,
        user_id: p.user_id,
        role: opts.role || "member",
        status: "active",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,user_id" }
    );
  }

  const { data: existing } = await supabase
    .from("crew_members")
    .select("id")
    .eq("project_id", opts.projectId)
    .eq("org_person_id", opts.personId)
    .maybeSingle();

  if (existing?.id) {
    await supabase
      .from("crew_members")
      .update({
        name: p.name,
        role: p.role_label || "ช่าง",
        phone: p.phone,
        daily_wage: p.daily_wage,
        user_id: p.user_id,
        is_active: p.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
  } else {
    const { data: byName } = await supabase
      .from("crew_members")
      .select("id")
      .eq("project_id", opts.projectId)
      .eq("name", p.name)
      .maybeSingle();

    if (byName?.id) {
      await supabase
        .from("crew_members")
        .update({
          org_person_id: opts.personId,
          user_id: p.user_id,
          daily_wage: p.daily_wage,
          role: p.role_label || "ช่าง",
          is_active: true,
        })
        .eq("id", byName.id);
    } else {
      await supabase.from("crew_members").insert({
        project_id: opts.projectId,
        org_person_id: opts.personId,
        name: p.name,
        role: p.role_label || "ช่าง",
        phone: p.phone,
        daily_wage: p.daily_wage,
        user_id: p.user_id,
        is_active: p.is_active,
      });
    }
  }
}

export async function revokePersonProjectAccess(opts: {
  personId: string;
  projectId: string;
}): Promise<void> {
  const supabase = createClient();
  const { data: person } = await supabase
    .from("org_people")
    .select("user_id")
    .eq("id", opts.personId)
    .maybeSingle();

  const uid = (person as { user_id?: string } | null)?.user_id;
  if (uid) {
    // ลบสิทธิ์จริง — ไม่ใช้แค่ status=revoked (กันหลุดจาก fallback / cache)
    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("project_id", opts.projectId)
      .eq("user_id", uid);
    if (error) {
      // fallback soft revoke
      await supabase
        .from("project_members")
        .update({ status: "revoked", updated_at: new Date().toISOString() })
        .eq("project_id", opts.projectId)
        .eq("user_id", uid);
    }
  }

  // ปิดในทีมไซต์ + ตัดลิงก์ org_person (ยังเก็บแถวประวัติได้)
  await supabase
    .from("crew_members")
    .update({ is_active: false })
    .eq("project_id", opts.projectId)
    .eq("org_person_id", opts.personId);

  // กันกรณี crew ถูกสร้างซ้ำด้วยชื่อเดิมโดยไม่มี org_person_id
  if (uid) {
    await supabase
      .from("crew_members")
      .update({ is_active: false, user_id: null })
      .eq("project_id", opts.projectId)
      .eq("user_id", uid);
  }
}

export async function fetchOrgProjectsWithPersonAccess(
  organizationId: string,
  personId: string
): Promise<{ id: string; name: string; hasAccess: boolean }[]> {
  const supabase = createClient();
  const { data: projs } = await supabase
    .from("projects")
    .select("id, name")
    .eq("organization_id", organizationId)
    .order("name");

  const { data: person } = await supabase
    .from("org_people")
    .select("user_id")
    .eq("id", personId)
    .maybeSingle();
  const uid = (person as { user_id?: string } | null)?.user_id;

  // แหล่งความจริงเดียว = project_members active (ไม่ใช้ crew — กันติ๊กปิดแล้วยังติด)
  const access = new Set<string>();
  if (uid) {
    const { data: pm } = await supabase
      .from("project_members")
      .select("project_id, status")
      .eq("user_id", uid);
    for (const r of pm || []) {
      const row = r as { project_id: string; status: string };
      if (row.status === "active") access.add(row.project_id);
    }
  }

  return (projs || []).map((p) => {
    const row = p as { id: string; name: string };
    return {
      id: row.id,
      name: row.name,
      hasAccess: access.has(row.id),
    };
  });
}

export async function fetchMyOrgPeopleSeats(): Promise<
  {
    personId: string;
    memberId: string | null;
    projectId: string;
    projectName: string;
    name: string;
    dailyWage: number;
  }[]
> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: people } = await supabase
    .from("org_people")
    .select("id, name, daily_wage, organization_id")
    .eq("user_id", user.id)
    .eq("is_active", true);

  if (!people?.length) return [];

  const result: {
    personId: string;
    memberId: string | null;
    projectId: string;
    projectName: string;
    name: string;
    dailyWage: number;
  }[] = [];

  for (const person of people) {
    const p = person as {
      id: string;
      name: string;
      daily_wage: number;
    };
    const { data: crew } = await supabase
      .from("crew_members")
      .select("id, project_id, daily_wage, is_active")
      .eq("org_person_id", p.id)
      .eq("is_active", true);

    for (const c of crew || []) {
      const row = c as {
        id: string;
        project_id: string;
        daily_wage?: number;
      };
      const { data: proj } = await supabase
        .from("projects")
        .select("name")
        .eq("id", row.project_id)
        .maybeSingle();
      result.push({
        personId: p.id,
        memberId: row.id,
        projectId: row.project_id,
        projectName: (proj as { name?: string } | null)?.name || row.project_id,
        name: p.name,
        dailyWage: Number(row.daily_wage) || Number(p.daily_wage) || 0,
      });
    }
  }

  return result;
}


/** ฟีเจอร์ที่แอดมินบริษัทเปิด/ปิดให้พนักงานได้ (ชั้น org) */
export const ORG_FEATURE_TOGGLES: { key: string; label: string; group: string }[] = [
  { key: "site_ops", label: "ควบคุมหน้างาน", group: "โปรเจกต์" },
  { key: "site_finance", label: "งานการเงินโครงการ", group: "โปรเจกต์" },
  { key: "project_docs", label: "เอกสารโครงการ", group: "โปรเจกต์" },
  { key: "site_qc", label: "QC / รูปตรวจงาน", group: "โปรเจกต์" },
  { key: "site_materials", label: "แท็บของ · วัสดุ/เครื่องมือ", group: "โปรเจกต์" },
  { key: "site_boq_compare", label: "เปรียบเทียบต้นทุน / BOQ", group: "โปรเจกต์" },
  { key: "site_daily_report", label: "รายงานวัน", group: "โปรเจกต์" },
  { key: "site_summary_report", label: "สรุปรายงานโปรเจกต์", group: "โปรเจกต์" },
  { key: "attendance", label: "เข้างานวันนี้", group: "ทีม" },
  { key: "my_tasks", label: "งานของฉัน", group: "ทีม" },
  { key: "fleet_ops", label: "รถ & การเดินทาง", group: "ทีม" },
  { key: "org_overview", label: "ภาพรวมบริษัท", group: "องค์กร" },
  { key: "org_master", label: "คลังวัสดุบริษัท", group: "องค์กร" },
  { key: "org_master_std", label: "ออกแบบต้นทุนบริษัท", group: "องค์กร" },
  { key: "org_payroll", label: "การเงิน · ค่าแรง (นักบัญชี)", group: "องค์กร" },
];

export type OrgMemberFeatureRow = {
  feature_key: string;
  enabled: boolean;
  can_edit: boolean;
};

/** โหลดสิทธิ์ฟีเจอร์ในบริษัทของสมาชิก 1 คน */
export async function fetchOrgMemberFeatures(
  organizationId: string,
  userId: string
): Promise<Record<string, OrgMemberFeatureRow>> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_member_features")
    .select("feature_key, enabled, can_edit")
    .eq("organization_id", organizationId)
    .eq("user_id", userId);
  if (error) {
    // ตารางยังไม่มี — คืนค่าว่าง (fail-open ตอนใช้งาน)
    console.warn("fetchOrgMemberFeatures", error.message);
    return {};
  }
  const map: Record<string, OrgMemberFeatureRow> = {};
  for (const r of data || []) {
    const row = r as OrgMemberFeatureRow;
    map[row.feature_key] = {
      feature_key: row.feature_key,
      enabled: row.enabled !== false,
      can_edit: row.can_edit !== false,
    };
  }
  return map;
}

/** บันทึกสวิตช์ฟีเจอร์หนึ่งคีย์ */
export async function upsertOrgMemberFeature(opts: {
  organizationId: string;
  userId: string;
  featureKey: string;
  enabled: boolean;
  canEdit?: boolean;
}) {
  const supabase = createClient();
  const payload = {
    organization_id: opts.organizationId,
    user_id: opts.userId,
    feature_key: opts.featureKey,
    enabled: opts.enabled,
    can_edit: opts.canEdit !== false,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("org_member_features").upsert(payload, {
    onConflict: "organization_id,user_id,feature_key",
  });
  if (error) throw new Error(error.message);
}

/** เซ็ตหลายคีย์พร้อมกัน (เทมเพลตบทบาท) */
export async function applyOrgFeatureTemplate(opts: {
  organizationId: string;
  userId: string;
  template: "viewer" | "foreman" | "accountant" | "full";
}) {
  const presets: Record<string, { enabled: boolean; can_edit: boolean }> = {};
  const all = ORG_FEATURE_TOGGLES.map((x) => x.key);
  for (const k of all) {
    presets[k] = { enabled: true, can_edit: true };
  }
  if (opts.template === "viewer") {
    for (const k of all) presets[k] = { enabled: true, can_edit: false };
    presets["org_payroll"] = { enabled: false, can_edit: false };
    presets["org_master"] = { enabled: false, can_edit: false };
    presets["org_master_std"] = { enabled: false, can_edit: false };
  } else if (opts.template === "foreman") {
    for (const k of all) presets[k] = { enabled: false, can_edit: false };
    for (const k of [
      "site_ops",
      "site_materials",
      "site_daily_report",
      "site_qc",
      "my_tasks",
      "attendance",
      "fleet_ops",
    ]) {
      presets[k] = { enabled: true, can_edit: true };
    }
  } else if (opts.template === "accountant") {
    for (const k of all) presets[k] = { enabled: false, can_edit: false };
    for (const k of [
      "site_finance",
      "org_payroll",
      "org_overview",
      "site_boq_compare",
      "project_docs",
    ]) {
      presets[k] = { enabled: true, can_edit: true };
    }
  }
  // full = เปิดหมด แก้ได้

  for (const [featureKey, v] of Object.entries(presets)) {
    await upsertOrgMemberFeature({
      organizationId: opts.organizationId,
      userId: opts.userId,
      featureKey,
      enabled: v.enabled,
      canEdit: v.can_edit,
    });
  }
}

/**
 * สิทธิ์ฟีเจอร์ที่มีผล: แพ็กเกจระบบ ∩ สิทธิ์บริษัท
 * - แพ็กเกจ false → ปิด
 * - org แถว enabled false → ปิด
 * - ไม่มีแถว org → เปิด (จนกว่าแอดมินบริษัทจะปิด)
 */
export function mergePlatformAndOrgFeatures(
  platform: Record<string, boolean | undefined>,
  org: Record<string, OrgMemberFeatureRow>
): Record<string, boolean | undefined> {
  const keys = new Set([...Object.keys(platform), ...Object.keys(org)]);
  const out: Record<string, boolean | undefined> = { ...platform };
  for (const k of keys) {
    const p = platform[k];
    const o = org[k];
    if (p === false) {
      out[k] = false;
      continue;
    }
    if (o && o.enabled === false) {
      out[k] = false;
      continue;
    }
    if (p === true || (o && o.enabled)) out[k] = true;
  }
  return out;
}

export function orgCanEditFeature(
  org: Record<string, OrgMemberFeatureRow>,
  key: string
): boolean {
  const row = org[key];
  if (!row) return true;
  if (row.enabled === false) return false;
  return row.can_edit !== false;
}
