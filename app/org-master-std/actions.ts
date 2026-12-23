"use server";

/**
 * วางที่: app/org-master-std/actions.ts
 * มาตรฐานต้นทุนระดับบริษัท (scope = org) · โคลนจาก master_standards กลาง
 */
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

export type OrgStandardInput = {
  code?: string;
  name: string;
  category: string;
  input_unit?: string;
  waste_percent?: number;
  standard_type?: string;
  description?: string | null;
  is_active?: boolean;
  material_unit_price?: number | null;
  labor_unit_price?: number | null;
};

export type OrgStandardComponentInput = {
  item_id: string;
  qty_per_unit: number;
  waste_factor?: number;
  is_fixed?: boolean;
  note?: string | null;
  sort_order?: number;
};

const STD_SELECT = `
  id, code, name, category, input_unit, waste_percent, standard_type,
  description, is_active, material_unit_price, labor_unit_price,
  exported_item_id, last_calculated_at, scope, organization_id, updated_at,
  standard_components (
    id, item_id, qty_per_unit, waste_factor, is_fixed, note, sort_order,
    master_items ( id, code, name, short_name, unit, item_type, is_active, unit_price, standard_length, unit_weight )
  )
`;

/** มาตรฐานของบริษัท */
export async function listOrgStandards(organizationId: string) {
  const oid = organizationId?.trim();
  if (!oid) {
    return { success: false, message: "ไม่ระบุองค์กร", data: [] as any[] };
  }
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from("master_standards")
    .select(STD_SELECT)
    .eq("scope", "org")
    .eq("organization_id", oid)
    .order("category")
    .order("code");

  if (error) return { success: false, message: error.message, data: [] };
  return { success: true, message: "ok", data: data || [] };
}

/** มาตรฐานกลาง (แพลตฟอร์ม) สำหรับเลือกนำเข้า */
export async function listPlatformStandards() {
  const supabaseAdmin = createAdminClient();
  // รองรับทั้ง scope=platform และแถวเก่าที่ organization_id ว่าง
  const { data, error } = await supabaseAdmin
    .from("master_standards")
    .select(
      "id, code, name, category, input_unit, waste_percent, standard_type, is_active, scope, organization_id"
    )
    .or("scope.eq.platform,organization_id.is.null")
    .order("category")
    .order("code");

  if (error) return { success: false, message: error.message, data: [] as any[] };
  // กรองออก org เผื่อ or ดึงเกิน
  const rows = (data || []).filter(
    (r) =>
      r.scope === "platform" ||
      r.scope == null ||
      (!r.organization_id && r.scope !== "org")
  );
  return { success: true, message: "ok", data: rows };
}

export async function createOrgStandard(
  organizationId: string,
  input: OrgStandardInput
) {
  const oid = organizationId?.trim();
  if (!oid) return { success: false, message: "ไม่ระบุองค์กร" };
  const name = String(input.name || "").trim();
  if (!name) return { success: false, message: "ต้องมีชื่อมาตรฐาน" };

  const supabaseAdmin = createAdminClient();
  let code = String(input.code || "").trim();
  if (!code) {
    const cat = String(input.category || "X").slice(0, 2).toUpperCase() || "X";
    code = `${cat}-ORG-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  const { data, error } = await supabaseAdmin
    .from("master_standards")
    .insert({
      code,
      name,
      category: input.category || "อื่นๆ",
      input_unit: input.input_unit || "หน่วย",
      waste_percent: Number(input.waste_percent) || 0,
      standard_type: input.standard_type || "manual",
      description: input.description || null,
      is_active: input.is_active !== false,
      material_unit_price: input.material_unit_price ?? null,
      labor_unit_price: input.labor_unit_price ?? null,
      scope: "org",
      organization_id: oid,
      updated_at: new Date().toISOString(),
    })
    .select("id, code")
    .single();

  if (error) return { success: false, message: error.message };
  return { success: true, message: "สร้างแล้ว", data };
}

export async function updateOrgStandard(
  id: string,
  patch: Partial<OrgStandardInput> & { is_active?: boolean }
) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("master_standards")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("scope", "org");
  if (error) return { success: false, message: error.message };
  return { success: true, message: "บันทึกแล้ว" };
}

export async function deleteOrgStandard(id: string) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  await supabaseAdmin.from("standard_components").delete().eq("standard_id", id);
  const { error } = await supabaseAdmin
    .from("master_standards")
    .delete()
    .eq("id", id)
    .eq("scope", "org");
  if (error) return { success: false, message: error.message };
  return { success: true, message: "ลบแล้ว" };
}

export async function deleteOrgStandards(ids: string[]) {
  const list = (ids || []).map((x) => String(x).trim()).filter(Boolean);
  if (!list.length)
    return { success: false, message: "ไม่ได้เลือกรายการ", deleted: 0 };
  const supabaseAdmin = createAdminClient();
  await supabaseAdmin.from("standard_components").delete().in("standard_id", list);
  const { error, count } = await supabaseAdmin
    .from("master_standards")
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

export async function addOrgStandardComponent(
  standardId: string,
  input: OrgStandardComponentInput
) {
  if (!standardId || !input.item_id)
    return { success: false, message: "ข้อมูลไม่ครบ" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from("standard_components").insert({
    standard_id: standardId,
    item_id: input.item_id,
    qty_per_unit: Number(input.qty_per_unit) || 0,
    waste_factor: Number(input.waste_factor ?? 1) || 1,
    is_fixed: !!input.is_fixed,
    note: input.note || null,
    sort_order: Number(input.sort_order) || 0,
  });
  if (error) return { success: false, message: error.message };
  return { success: true, message: "เพิ่มส่วนประกอบแล้ว" };
}

export async function updateOrgStandardComponent(
  id: string,
  patch: Partial<OrgStandardComponentInput>
) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("standard_components")
    .update(patch)
    .eq("id", id);
  if (error) return { success: false, message: error.message };
  return { success: true, message: "บันทึกแล้ว" };
}

export async function deleteOrgStandardComponent(id: string) {
  if (!id) return { success: false, message: "ไม่พบ id" };
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin
    .from("standard_components")
    .delete()
    .eq("id", id);
  if (error) return { success: false, message: error.message };
  return { success: true, message: "ลบส่วนประกอบแล้ว" };
}

/**
 * โคลนมาตรฐานจากแพลตฟอร์ม → บริษัท
 * - ข้าม code ที่ org มีแล้ว
 * - ส่วนประกอบ remap item_id ด้วย code ไปยัง master_items ของ org
 * - ถ้า org ยังไม่มีวัสดุรหัสนั้น → ข้ามส่วนประกอบนั้น (และนับ warning)
 */
export async function importStandardsFromPlatform(formData: {
  organization_id: string;
  codes?: string[];
}) {
  const organizationId = formData.organization_id?.trim();
  if (!organizationId) {
    return {
      success: false,
      message: "ไม่ระบุองค์กร",
      inserted: 0,
      skipped: 0,
      warnings: [] as string[],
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
      skipped: 0,
      warnings: [],
    };
  }

  // มาตรฐานกลาง
  let q = supabaseAdmin
    .from("master_standards")
    .select(
      `
      id, code, name, category, input_unit, waste_percent, standard_type,
      description, is_active, material_unit_price, labor_unit_price,
      standard_components (
        item_id, qty_per_unit, waste_factor, is_fixed, note, sort_order,
        master_items ( id, code )
      )
    `
    )
    .or("scope.eq.platform,organization_id.is.null");

  if (formData.codes?.length) {
    q = q.in("code", formData.codes);
  }

  const { data: platformStds, error } = await q;
  if (error) {
    return {
      success: false,
      message: error.message,
      inserted: 0,
      skipped: 0,
      warnings: [],
    };
  }

  const platformList = (platformStds || []).filter(
    (r: any) =>
      r.scope === "platform" ||
      r.scope == null ||
      r.organization_id == null
  );

  if (!platformList.length) {
    return {
      success: false,
      message: "ไม่พบมาตรฐานในคลังกลาง",
      inserted: 0,
      skipped: 0,
      warnings: [],
    };
  }

  // มาตรฐาน org ที่มีแล้ว
  const { data: existingStd } = await supabaseAdmin
    .from("master_standards")
    .select("id, code")
    .eq("scope", "org")
    .eq("organization_id", organizationId);

  const byCode = new Set(
    (existingStd || []).map((r) => String(r.code).trim().toUpperCase())
  );

  // แม็พ code → id ของ master_items ฝั่ง org
  const { data: orgItems } = await supabaseAdmin
    .from("master_items")
    .select("id, code")
    .eq("scope", "org")
    .eq("organization_id", organizationId);

  const itemByCode = new Map(
    (orgItems || []).map((r) => [
      String(r.code).trim().toUpperCase(),
      r.id as string,
    ])
  );

  let inserted = 0;
  let skipped = 0;
  const warnings: string[] = [];

  for (const std of platformList as any[]) {
    const code = String(std.code || "").trim();
    const key = code.toUpperCase();
    if (!code || byCode.has(key)) {
      skipped += 1;
      continue;
    }

    const { data: newStd, error: insErr } = await supabaseAdmin
      .from("master_standards")
      .insert({
        code: std.code,
        name: std.name,
        category: std.category,
        input_unit: std.input_unit || "หน่วย",
        waste_percent: Number(std.waste_percent) || 0,
        standard_type: std.standard_type || "manual",
        description: std.description || null,
        is_active: std.is_active !== false,
        material_unit_price: std.material_unit_price ?? null,
        labor_unit_price: std.labor_unit_price ?? null,
        scope: "org",
        organization_id: organizationId,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (insErr || !newStd) {
      warnings.push(`${code}: ${insErr?.message || "สร้างไม่สำเร็จ"}`);
      skipped += 1;
      continue;
    }

    byCode.add(key);
    inserted += 1;

    const comps = std.standard_components || [];
    for (const c of comps) {
      const platCode = String(c.master_items?.code || "").trim().toUpperCase();
      const orgItemId = platCode ? itemByCode.get(platCode) : null;
      if (!orgItemId) {
        warnings.push(
          `${code}: ไม่พบวัสดุ org รหัส ${c.master_items?.code || c.item_id} — ข้ามส่วนประกอบ`
        );
        continue;
      }
      const { error: cErr } = await supabaseAdmin
        .from("standard_components")
        .insert({
          standard_id: newStd.id,
          item_id: orgItemId,
          qty_per_unit: Number(c.qty_per_unit) || 0,
          waste_factor: Number(c.waste_factor ?? 1) || 1,
          is_fixed: !!c.is_fixed,
          note: c.note || null,
          sort_order: Number(c.sort_order) || 0,
        });
      if (cErr) {
        warnings.push(`${code} component: ${cErr.message}`);
      }
    }
  }

  return {
    success: true,
    message: `นำเข้ามาตรฐาน “${org.name}”: เพิ่ม ${inserted} · ข้าม ${skipped}${
      warnings.length ? ` · คำเตือน ${warnings.length}` : ""
    }`,
    inserted,
    skipped,
    warnings,
  };
}
