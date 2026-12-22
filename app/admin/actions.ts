"use server";

import { createClient } from "@supabase/supabase-js";

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

function siteOrigin() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  );
}

const ORG_ROLES = ["owner", "admin", "member", "viewer"] as const;
type OrgRole = (typeof ORG_ROLES)[number];

function isOrgRole(v: string): v is OrgRole {
  return (ORG_ROLES as readonly string[]).includes(v);
}

/** สร้างสมาชิกใหม่ใน Auth + profiles + ผูกองค์กร */
export async function createUser(formData: {
  email: string;
  password: string;
  full_name: string;
  expiry_date: string;
  organization_id: string;
  org_role?: string;
  platform_role?: string;
}) {
  const email = formData.email?.trim();
  const password = formData.password;
  const organizationId = formData.organization_id?.trim();
  const orgRole: OrgRole = isOrgRole(formData.org_role || "")
    ? (formData.org_role as OrgRole)
    : "member";
  const platformRole =
    formData.platform_role === "admin" ? "admin" : "user";

  if (!email) {
    return { success: false, message: "กรุณาระบุอีเมล" };
  }
  if (!password || password.length < 8) {
    return { success: false, message: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" };
  }
  if (!organizationId) {
    return { success: false, message: "กรุณาเลือกบริษัท/องค์กร" };
  }

  const supabaseAdmin = createAdminClient();

  // ตรวจว่า org มีจริง
  const { data: orgRow, error: orgErr } = await supabaseAdmin
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();

  if (orgErr) {
    return { success: false, message: orgErr.message };
  }
  if (!orgRow) {
    return { success: false, message: "ไม่พบองค์กรที่เลือก" };
  }

  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

  if (authError) {
    return { success: false, message: authError.message };
  }

  if (!authData.user) {
    return { success: false, message: "ไม่สามารถสร้างผู้ใช้ได้" };
  }

  const userId = authData.user.id;

  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: userId,
    email,
    full_name: formData.full_name?.trim() || null,
    expiry_date: formData.expiry_date || null,
    role: platformRole,
  });

  if (profileError) {
    // พยายามลบ auth user ถ้า profiles พัง (กันข้อมูลค้าง)
    try {
      await supabaseAdmin.auth.admin.deleteUser(userId);
    } catch {
      /* ignore */
    }
    return { success: false, message: profileError.message };
  }

  const { error: memberError } = await supabaseAdmin
    .from("organization_members")
    .insert({
      organization_id: organizationId,
      user_id: userId,
      role: orgRole,
    });

  if (memberError) {
    return {
      success: false,
      message: `สร้างบัญชีแล้ว แต่ผูกองค์กรไม่สำเร็จ: ${memberError.message}`,
    };
  }

  return {
    success: true,
    message: `สร้างผู้ใช้สำเร็จ · สังกัด ${orgRow.name} (${orgRole})`,
  };
}

/** ส่งอีเมลลิงก์รีเซ็ตรหัสผ่าน */
export async function sendPasswordReset(email: string) {
  const trimmed = email?.trim();
  if (!trimmed) {
    return { success: false, message: "ไม่พบอีเมล" };
  }

  const supabaseAdmin = createAdminClient();
  const redirectTo = `${siteOrigin()}/auth/reset-password`;

  const { error } = await supabaseAdmin.auth.resetPasswordForEmail(trimmed, {
    redirectTo,
  });

  if (error) {
    return { success: false, message: error.message };
  }

  return {
    success: true,
    message: `ส่งลิงก์รีเซ็ตรหัสไปที่ ${trimmed} แล้ว (ตรวจ Inbox และ Spam)`,
  };
}

/** แอดมินตั้งรหัสชั่วคราวให้สมาชิก (โชว์ครั้งเดียวฝั่ง UI) */
export async function setTempPassword(userId: string, newPassword: string) {
  if (!userId) {
    return { success: false, message: "ไม่พบ user id" };
  }
  if (!newPassword || newPassword.length < 8) {
    return {
      success: false,
      message: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
    };
  }

  const supabaseAdmin = createAdminClient();

  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (error) {
    return { success: false, message: error.message };
  }

  return {
    success: true,
    message:
      "ตั้งรหัสชั่วคราวสำเร็จ — แจ้งสมาชิกทันที ระบบไม่เก็บรหัสนี้ไว้ให้ดูซ้ำ",
  };
}

/** เปลี่ยน/เพิ่มสังกัดองค์กรของสมาชิกที่มีอยู่ */
export async function setUserOrganization(formData: {
  user_id: string;
  organization_id: string;
  org_role?: string;
}) {
  const userId = formData.user_id?.trim();
  const organizationId = formData.organization_id?.trim();
  const orgRole: OrgRole = isOrgRole(formData.org_role || "")
    ? (formData.org_role as OrgRole)
    : "member";

  if (!userId || !organizationId) {
    return { success: false, message: "ข้อมูลไม่ครบ" };
  }

  const supabaseAdmin = createAdminClient();

  const { data: existing } = await supabaseAdmin
    .from("organization_members")
    .select("id")
    .eq("user_id", userId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabaseAdmin
      .from("organization_members")
      .update({ role: orgRole })
      .eq("id", existing.id);
    if (error) return { success: false, message: error.message };
    return { success: true, message: "อัปเดตบทบาทในองค์กรแล้ว" };
  }

  const { error } = await supabaseAdmin.from("organization_members").insert({
    user_id: userId,
    organization_id: organizationId,
    role: orgRole,
  });

  if (error) return { success: false, message: error.message };
  return { success: true, message: "เพิ่มสังกัดองค์กรแล้ว" };
}

/** รายชื่อองค์กรทั้งหมด (service role) */
export async function listOrganizations() {
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from("organizations")
    .select("id, name, slug, created_at")
    .order("name");
  if (error) return { success: false as const, message: error.message, data: [] as Array<{ id: string; name: string; slug: string | null; created_at?: string }> };
  return { success: true as const, message: "ok", data: data || [] };
}

/** สร้างองค์กรใหม่ */
export async function createOrganization(formData: {
  name: string;
  slug?: string;
}) {
  const name = formData.name?.trim();
  if (!name) return { success: false, message: "กรุณาระบุชื่อบริษัท" };

  let slug = (formData.slug || name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\u0e00-\u0e7f\-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!slug) {
    slug = `org-${Date.now().toString(36)}`;
  }

  const supabaseAdmin = createAdminClient();

  const { data, error } = await supabaseAdmin
    .from("organizations")
    .insert({ name, slug })
    .select("id, name, slug")
    .single();

  if (error) {
    if (error.message.includes("duplicate") || error.code === "23505") {
      return { success: false, message: "slug ซ้ำ — ลองชื่อหรือ slug อื่น" };
    }
    return { success: false, message: error.message };
  }

  return {
    success: true,
    message: `สร้างบริษัท “${data.name}” แล้ว`,
    data,
  };
}

/** เปลี่ยนชื่อ / slug องค์กร */
export async function updateOrganization(formData: {
  id: string;
  name: string;
  slug?: string;
}) {
  const id = formData.id?.trim();
  const name = formData.name?.trim();
  if (!id || !name) {
    return { success: false, message: "ข้อมูลไม่ครบ" };
  }

  const patch: { name: string; slug?: string } = { name };
  if (formData.slug !== undefined) {
    const slug = formData.slug
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9\u0e00-\u0e7f\-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    if (slug) patch.slug = slug;
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("organizations")
    .update(patch)
    .eq("id", id);

  if (error) {
    if (error.message.includes("duplicate") || error.code === "23505") {
      return { success: false, message: "slug ซ้ำ — ใช้ค่าอื่น" };
    }
    return { success: false, message: error.message };
  }

  return { success: true, message: "บันทึกชื่อบริษัทแล้ว" };
}

/** ตรวจการอ้างอิงก่อนลบบริษัท */
export async function getOrganizationUsage(organizationId: string) {
  const id = organizationId?.trim();
  if (!id) return { success: false as const, message: "ไม่พบ id", usage: null };

  const supabaseAdmin = createAdminClient();

  const [members, projects, items, standards] = await Promise.all([
    supabaseAdmin
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id),
    supabaseAdmin
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id),
    supabaseAdmin
      .from("master_items")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id)
      .eq("scope", "org"),
    supabaseAdmin
      .from("master_standards")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id)
      .eq("scope", "org"),
  ]);

  return {
    success: true as const,
    message: "ok",
    usage: {
      members: members.count ?? 0,
      projects: projects.count ?? 0,
      items: items.count ?? 0,
      standards: standards.count ?? 0,
    },
  };
}

/**
 * ลบบริษัท
 * - ปกติ: ลบได้เมื่อไม่มีโปรเจกต์ (สมาชิก/คลัง org จะเคลียร์ตาม forceMembers)
 * - confirmName ต้องพิมพ์ชื่อบริษัทตรงๆ
 */
export async function deleteOrganization(formData: {
  id: string;
  confirmName: string;
  /** ลบ membership ของ org นี้ด้วย (ค่าเริ่มต้น true) */
  removeMembers?: boolean;
  /** ลบคลังวัสดุ/มาตรฐานของ org นี้ด้วย (ค่าเริ่มต้น false — ต้องยืนยัน) */
  removeCatalog?: boolean;
}) {
  const id = formData.id?.trim();
  const confirmName = formData.confirmName?.trim();
  if (!id || !confirmName) {
    return { success: false, message: "กรุณายืนยันชื่อบริษัท" };
  }

  const supabaseAdmin = createAdminClient();

  const { data: org, error: orgErr } = await supabaseAdmin
    .from("organizations")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();

  if (orgErr) return { success: false, message: orgErr.message };
  if (!org) return { success: false, message: "ไม่พบบริษัท" };
  if (org.name !== confirmName) {
    return {
      success: false,
      message: "ชื่อที่ยืนยันไม่ตรงกับชื่อบริษัท — ยกเลิกการลบ",
    };
  }

  const usageRes = await getOrganizationUsage(id);
  const usage = usageRes.usage;
  if (!usage) {
    return { success: false, message: usageRes.message || "ตรวจการใช้งานไม่สำเร็จ" };
  }

  if (usage.projects > 0) {
    return {
      success: false,
      message: `ลบไม่ได้: ยังมีโปรเจกต์ ${usage.projects} รายการในบริษัทนี้ — ย้ายหรือลบโปรเจกต์ก่อน`,
    };
  }

  if (usage.items > 0 || usage.standards > 0) {
    if (!formData.removeCatalog) {
      return {
        success: false,
        message: `ลบไม่ได้: คลัง org ยังมีวัสดุ ${usage.items} / มาตรฐาน ${usage.standards} — ติ๊ก “ลบคลังด้วย” หรือย้ายข้อมูลก่อน`,
      };
    }
    // ลบ components ของ standards org ก่อน (cascade จาก standard ก็ได้ แต่ลบ standard พอ)
    const { data: stdIds } = await supabaseAdmin
      .from("master_standards")
      .select("id")
      .eq("organization_id", id)
      .eq("scope", "org");
    const ids = (stdIds || []).map((s) => s.id);
    if (ids.length > 0) {
      await supabaseAdmin.from("standard_components").delete().in("standard_id", ids);
    }
    const { error: stdDelErr } = await supabaseAdmin
      .from("master_standards")
      .delete()
      .eq("organization_id", id)
      .eq("scope", "org");
    if (stdDelErr) {
      return { success: false, message: `ลบมาตรฐานไม่สำเร็จ: ${stdDelErr.message}` };
    }
    const { error: itemDelErr } = await supabaseAdmin
      .from("master_items")
      .delete()
      .eq("organization_id", id)
      .eq("scope", "org");
    if (itemDelErr) {
      return { success: false, message: `ลบคลังวัสดุไม่สำเร็จ: ${itemDelErr.message}` };
    }
  }

  if (formData.removeMembers !== false && usage.members > 0) {
    const { error: memErr } = await supabaseAdmin
      .from("organization_members")
      .delete()
      .eq("organization_id", id);
    if (memErr) {
      return { success: false, message: `ลบสมาชิกใน org ไม่สำเร็จ: ${memErr.message}` };
    }
  }

  const { error: delErr } = await supabaseAdmin
    .from("organizations")
    .delete()
    .eq("id", id);

  if (delErr) {
    return { success: false, message: delErr.message };
  }

  return { success: true, message: `ลบบริษัท “${org.name}” แล้ว` };
}

/** ถอนสมาชิกออกจากองค์กรหนึ่ง */
export async function removeUserOrganization(formData: {
  user_id: string;
  organization_id: string;
}) {
  const userId = formData.user_id?.trim();
  const organizationId = formData.organization_id?.trim();
  if (!userId || !organizationId) {
    return { success: false, message: "ข้อมูลไม่ครบ" };
  }

  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("organization_members")
    .delete()
    .eq("user_id", userId)
    .eq("organization_id", organizationId);

  if (error) return { success: false, message: error.message };
  return { success: true, message: "ถอนสังกัดบริษัทแล้ว" };
}

/**
 * รายชื่อองค์กร
 * - platform admin: ทั้งหมด
 * - ทั่วไป: เฉพาะ org ที่ user เป็นสมาชิก
 */
export async function listOrganizationsForUser(formData: {
  user_id: string;
  is_platform_admin?: boolean;
}) {
  const userId = formData.user_id?.trim();
  if (!userId) {
    return { success: false as const, message: "ไม่พบ user", data: [] as Array<{ id: string; name: string; slug: string | null }> };
  }

  const supabaseAdmin = createAdminClient();

  if (formData.is_platform_admin) {
    const { data, error } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug")
      .order("name");
    if (error) return { success: false as const, message: error.message, data: [] };
    return { success: true as const, message: "ok", data: data || [] };
  }

  const { data: mems, error: mErr } = await supabaseAdmin
    .from("organization_members")
    .select("organization_id, organizations(id, name, slug)")
    .eq("user_id", userId);

  if (mErr) return { success: false as const, message: mErr.message, data: [] };

  const data = (mems || [])
    .map((m: any) => {
      const o = Array.isArray(m.organizations) ? m.organizations[0] : m.organizations;
      return o ? { id: o.id as string, name: o.name as string, slug: o.slug as string | null } : null;
    })
    .filter(Boolean) as Array<{ id: string; name: string; slug: string | null }>;

  // unique by id
  const seen = new Set<string>();
  const unique = data.filter((o) => {
    if (seen.has(o.id)) return false;
    seen.add(o.id);
    return true;
  });

  unique.sort((a, b) => a.name.localeCompare(b.name, "th"));
  return { success: true as const, message: "ok", data: unique };
}
/* ========== Master คลังกลาง (platform) — นำเข้า CSV ========== */

export type PlatformItemInput = {
  code?: string;
  name: string;
  category: string;
  sub_category?: string | null;
  item_type: "material" | "labor" | string;
  unit: string;
  unit_price?: number;
  short_name?: string | null;
  unit_weight?: number | null;
  default_waste?: number | null;
  standard_length?: number | null;
  is_active?: boolean;
};

/**
 * นำเข้าคลังกลาง (scope = platform)
 * - ข้ามเมื่อมี code เดียวกันแล้ว
 * - ข้ามเมื่อมี name + item_type เดียวกันแล้ว (กันซ้ำชื่อ)
 * - updateExisting = true → อัปเดตแถวที่ code ตรง
 */
export async function importPlatformItems(formData: {
  items: PlatformItemInput[];
  updateExisting?: boolean;
  created_by?: string;
}) {
  if (!formData.items?.length) {
    return {
      success: false,
      message: "ไม่มีรายการให้นำเข้า",
      inserted: 0,
      updated: 0,
      skipped: 0,
    };
  }

  const supabaseAdmin = createAdminClient();

  const { data: existing, error: existErr } = await supabaseAdmin
    .from("master_items")
    .select("id, code, name, item_type")
    .eq("scope", "platform");

  if (existErr) {
    return {
      success: false,
      message: existErr.message,
      inserted: 0,
      updated: 0,
      skipped: 0,
    };
  }

  const byCode = new Map(
    (existing || []).map((r) => [
      String(r.code || "").trim().toUpperCase(),
      r.id as string,
    ])
  );

  const byNameKey = new Map(
    (existing || []).map((r) => [
      `${String(r.name || "")
        .trim()
        .toLowerCase()}|${String(r.item_type || "")
        .trim()
        .toLowerCase()}`,
      r.id as string,
    ])
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];
  let autoSeq = 1;

  for (const raw of formData.items) {
    let code = String(raw.code || "").trim();
    const name = String(raw.name || "").trim();
    const category = String(raw.category || "").trim() || "ทั่วไป";
    let item_type = String(raw.item_type || "material").trim().toLowerCase();
    const unit = String(raw.unit || "").trim() || "หน่วย";

    if (item_type === "วัสดุ") item_type = "material";
    if (item_type === "แรง" || item_type === "ค่าแรง") item_type = "labor";

    if (
      !name ||
      name === "name" ||
      name.includes("ชื่อรายการ") ||
      name === "ชื่อ"
    ) {
      skipped += 1;
      continue;
    }

    if (item_type !== "material" && item_type !== "labor") {
      skipped += 1;
      errors.push(`${name}: item_type ต้องเป็น material หรือ labor`);
      continue;
    }

    if (!code || code === "code" || code.includes("รหัส")) {
      const prefix = item_type === "labor" ? "L" : "M";
      do {
        code = `${prefix}-PLAT-${String(autoSeq).padStart(3, "0")}`;
        autoSeq += 1;
      } while (byCode.has(code.toUpperCase()));
    }

    const unit_price = Number(raw.unit_price ?? 0) || 0;
    const key = code.toUpperCase();
    const nameKey = `${name.toLowerCase()}|${item_type}`;
    const existingId = byCode.get(key);

    // มี code หรือชื่อซ้ำแล้ว
    if (existingId || byNameKey.has(nameKey)) {
      if (existingId && formData.updateExisting) {
        const { error } = await supabaseAdmin
          .from("master_items")
          .update({
            name,
            category,
            sub_category: raw.sub_category || null,
            item_type,
            unit,
            unit_price,
            short_name: raw.short_name || null,
            unit_weight: raw.unit_weight ?? null,
            default_waste: raw.default_waste ?? null,
            standard_length: raw.standard_length ?? null,
            is_active: raw.is_active !== false,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingId)
          .eq("scope", "platform");

        if (error) {
          errors.push(`${code}: ${error.message}`);
          skipped += 1;
        } else {
          updated += 1;
          byNameKey.set(nameKey, existingId);
        }
      } else {
        skipped += 1;
      }
      continue;
    }

    const { data: insertedRow, error } = await supabaseAdmin
      .from("master_items")
      .insert({
        code,
        name,
        category,
        sub_category: raw.sub_category || null,
        item_type,
        unit,
        unit_price,
        short_name: raw.short_name || null,
        unit_weight: raw.unit_weight ?? null,
        default_waste: raw.default_waste ?? null,
        standard_length: raw.standard_length ?? null,
        is_active: raw.is_active !== false,
        scope: "platform",
        organization_id: null,
        created_by: formData.created_by || null,
        updated_at: new Date().toISOString(),
      })
      .select("id, code")
      .single();

    if (error) {
      errors.push(`${code}: ${error.message}`);
      skipped += 1;
    } else {
      inserted += 1;
      if (insertedRow?.code) {
        byCode.set(String(insertedRow.code).toUpperCase(), insertedRow.id);
      }
      byNameKey.set(nameKey, insertedRow.id);
    }
  }

  return {
    success: errors.length === 0,
    message: `นำเข้าคลังกลาง: เพิ่ม ${inserted} · อัปเดต ${updated} · ข้าม ${skipped}${
      errors.length ? ` · ข้อผิดพลาด ${errors.length}` : ""
    }`,
    inserted,
    updated,
    skipped,
    errors: errors.slice(0, 20),
  };
}