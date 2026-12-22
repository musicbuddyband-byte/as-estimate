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

export type OrgItemInput = {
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

export async function listOrgItems(organizationId: string) {
  const oid = organizationId?.trim();
  if (!oid) {
    return { success: false, message: "ไม่ระบุองค์กร", data: [] as any[] };
  }
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from("master_items")
    .select(
      "id, code, name, short_name, category, sub_category, item_type, unit, unit_price, unit_weight, default_waste, standard_length, is_active, scope, organization_id, updated_at"
    )
    .eq("scope", "org")
    .eq("organization_id", oid)
    .order("category")
    .order("code");

  if (error) return { success: false, message: error.message, data: [] };
  return { success: true, message: "ok", data: data || [] };
}

export async function updateOrgItem(
  id: string,
  patch: Partial<OrgItemInput> & { is_active?: boolean }
) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("master_items")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("scope", "org");
  if (error) return { success: false, message: error.message };
  return { success: true, message: "บันทึกแล้ว" };
}

export async function deleteOrgItem(id: string) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("master_items")
    .delete()
    .eq("id", id)
    .eq("scope", "org");
  if (error) return { success: false, message: error.message };
  return { success: true, message: "ลบรายการแล้ว" };
}

export async function setOrgItemActive(id: string, is_active: boolean) {
  return updateOrgItem(id, { is_active });
}

export async function importOrgItems(formData: {
  organization_id: string;
  created_by?: string;
  items: OrgItemInput[];
  updateExisting?: boolean;
}) {
  const organizationId = formData.organization_id?.trim();
  if (!organizationId) {
    return {
      success: false,
      message: "ไม่ระบุองค์กร",
      inserted: 0,
      updated: 0,
      skipped: 0,
    };
  }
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

  const { data: org } = await supabaseAdmin
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();
  if (!org) {
    return {
      success: false,
      message: "ไม่พบองค์กร",
      inserted: 0,
      updated: 0,
      skipped: 0,
    };
  }

  const { data: existing } = await supabaseAdmin
    .from("master_items")
    .select("id, code, name, item_type")
    .eq("scope", "org")
    .eq("organization_id", organizationId);

  const byCode = new Map(
    (existing || []).map((r) => [
      String(r.code).trim().toUpperCase(),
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
        code = `${prefix}-ORG-${String(autoSeq).padStart(3, "0")}`;
        autoSeq += 1;
      } while (byCode.has(code.toUpperCase()));
    }

    const unit_price = Number(raw.unit_price ?? 0) || 0;
    const key = code.toUpperCase();
    const nameKey = `${name.toLowerCase()}|${item_type}`;
    const existingId = byCode.get(key);

    if (existingId || byNameKey.has(nameKey)) {
      if (existingId && formData.updateExisting) {
        // อัปเดตตาม code เดิม (ถ้าเปิด updateExisting)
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
          .eq("scope", "org");
        if (error) {
          errors.push(`${code}: ${error.message}`);
          skipped += 1;
        } else {
          updated += 1;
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
        default_waste: raw.default_waste ?? 1,
        standard_length: raw.standard_length ?? null,
        is_active: raw.is_active !== false,
        scope: "org",
        organization_id: organizationId,
        created_by: formData.created_by || null,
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
    message: `นำเข้าคลัง “${org.name}”: เพิ่ม ${inserted} · อัปเดต ${updated} · ข้าม ${skipped}${
      errors.length ? ` · ข้อผิดพลาด ${errors.length}` : ""
    }`,
    inserted,
    updated,
    skipped,
    errors: errors.slice(0, 20),
  };
}

export async function importFromPlatform(formData: {
  organization_id: string;
  created_by?: string;
  codes?: string[];
}) {
  const organizationId = formData.organization_id?.trim();
  if (!organizationId) {
    return { success: false, message: "ไม่ระบุองค์กร", inserted: 0 };
  }

  const supabaseAdmin = createAdminClient();

  let q = supabaseAdmin
    .from("master_items")
    .select(
      "code, name, category, sub_category, item_type, unit, unit_price, short_name, unit_weight, default_waste, standard_length, is_active"
    )
    .eq("scope", "platform")
    .eq("is_active", true);

  if (formData.codes?.length) {
    q = q.in("code", formData.codes);
  }

  const { data: platformItems, error } = await q;
  if (error) return { success: false, message: error.message, inserted: 0 };
  if (!platformItems?.length) {
    return { success: false, message: "ไม่พบรายการในคลังกลาง", inserted: 0 };
  }

  const mapped: OrgItemInput[] = platformItems.map((p) => ({
    code: p.code,
    name: p.name,
    category: p.category,
    sub_category: p.sub_category,
    item_type: p.item_type,
    unit: p.unit,
    unit_price: Number(p.unit_price) || 0,
    short_name: p.short_name,
    unit_weight: p.unit_weight,
    default_waste: p.default_waste,
    standard_length: p.standard_length,
    is_active: p.is_active !== false,
  }));

  return importOrgItems({
    organization_id: organizationId,
    created_by: formData.created_by,
    items: mapped,
    updateExisting: false,
  });
}


/** ลบหลายรายการในคลังบริษัท */
export async function deleteOrgItems(ids: string[]) {
  const list = (ids || []).map((x) => String(x).trim()).filter(Boolean);
  if (!list.length) {
    return { success: false, message: "ไม่ได้เลือกรายการ", deleted: 0 };
  }
  const supabaseAdmin = createAdminClient();
  const { error, count } = await supabaseAdmin
    .from("master_items")
    .delete({ count: "exact" })
    .eq("scope", "org")
    .in("id", list);
  if (error) return { success: false, message: error.message, deleted: 0 };
  return {
    success: true,
    message: `ลบแล้ว ${count ?? list.length} รายการ`,
    deleted: count ?? list.length,
  };
}

/** ลบหลายรายการในคลังกลาง (platform) — ใช้หน้า Admin Master */
export async function deletePlatformItems(ids: string[]) {
  const list = (ids || []).map((x) => String(x).trim()).filter(Boolean);
  if (!list.length) {
    return { success: false, message: "ไม่ได้เลือกรายการ", deleted: 0 };
  }
  const supabaseAdmin = createAdminClient();
  const { error, count } = await supabaseAdmin
    .from("master_items")
    .delete({ count: "exact" })
    .eq("scope", "platform")
    .in("id", list);
  if (error) return { success: false, message: error.message, deleted: 0 };
  return {
    success: true,
    message: `ลบจากคลังกลางแล้ว ${count ?? list.length} รายการ`,
    deleted: count ?? list.length,
  };
}
