/**
 * วางที่: lib/org-catalog.ts
 *
 * ดึงคลังวัสดุ + มาตรฐานต้นทุน เฉพาะของบริษัท (scope=org)
 * ห้ามใช้ของ platform/admin บนหน้าประมาณราคา / คุมไซต์
 */
import { createClient } from "@/lib/supabase";

export type OrgMasterItem = {
  id: string;
  code: string;
  name: string;
  short_name?: string | null;
  unit?: string | null;
  item_type?: string | null;
  category?: string | null;
  sub_category?: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  default_waste?: number | null;
  standard_length?: number | null;
  is_active?: boolean | null;
};

export type OrgStandard = {
  id: string;
  code: string;
  name: string;
  category?: string | null;
  input_unit?: string | null;
  waste_percent?: number | null;
  standard_type?: string | null;
  material_unit_price?: number | null;
  labor_unit_price?: number | null;
  is_active?: boolean | null;
  description?: string | null;
};

const ITEM_COLS =
  "id, code, name, short_name, unit, item_type, category, sub_category, unit_price, unit_weight, default_waste, standard_length, is_active";

const STD_COLS =
  "id, code, name, category, input_unit, waste_percent, standard_type, material_unit_price, labor_unit_price, is_active, description";

/** organization_id ของโปรเจกต์ — ว่าง = ยังไม่ผูกบริษัท */
export async function getProjectOrganizationId(
  projectId: string
): Promise<string | null> {
  if (!projectId) return null;
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("organization_id")
    .eq("id", projectId)
    .maybeSingle();
  if (error) {
    console.warn("getProjectOrganizationId", error.message);
    return null;
  }
  return (data?.organization_id as string) || null;
}

/**
 * วัสดุ/แรง ของบริษัทเท่านั้น
 * ถ้าไม่มี orgId → คืน [] (ไม่ fallback ไป platform)
 */
export async function fetchOrgMasterItems(
  organizationId: string | null | undefined,
  opts?: { itemType?: "material" | "labor" | "tool" | string }
): Promise<OrgMasterItem[]> {
  const oid = organizationId?.trim();
  if (!oid) return [];

  const supabase = createClient();
  let q = supabase
    .from("master_items")
    .select(ITEM_COLS)
    .eq("scope", "org")
    .eq("organization_id", oid)
    .eq("is_active", true)
    .order("name");

  if (opts?.itemType) {
    q = q.eq("item_type", opts.itemType);
  }

  const { data, error } = await q;
  if (error) {
    console.warn("fetchOrgMasterItems", error.message);
    return [];
  }
  return (data as OrgMasterItem[]) || [];
}

/** สะดวก: ดึงจาก projectId โดยตรง */
export async function fetchOrgMasterItemsByProject(
  projectId: string,
  opts?: { itemType?: string }
): Promise<{ organizationId: string | null; items: OrgMasterItem[] }> {
  const organizationId = await getProjectOrganizationId(projectId);
  const items = await fetchOrgMasterItems(organizationId, opts);
  return { organizationId, items };
}

/**
 * มาตรฐานต้นทุน (STD) ของบริษัทเท่านั้น
 * ใช้กับหน้าประมาณราคา / สูตรผสม — ไม่ดึง admin platform
 */
export async function fetchOrgStandards(
  organizationId: string | null | undefined,
  opts?: { category?: string }
): Promise<OrgStandard[]> {
  const oid = organizationId?.trim();
  if (!oid) return [];

  const supabase = createClient();
  let q = supabase
    .from("master_standards")
    .select(STD_COLS)
    .eq("scope", "org")
    .eq("organization_id", oid)
    .eq("is_active", true)
    .order("name");

  if (opts?.category) {
    q = q.eq("category", opts.category);
  }

  const { data, error } = await q;
  if (error) {
    console.warn("fetchOrgStandards", error.message);
    return [];
  }
  return (data as OrgStandard[]) || [];
}

export async function fetchOrgStandardsByProject(
  projectId: string,
  opts?: { category?: string }
): Promise<{ organizationId: string | null; standards: OrgStandard[] }> {
  const organizationId = await getProjectOrganizationId(projectId);
  const standards = await fetchOrgStandards(organizationId, opts);
  return { organizationId, standards };
}

/**
 * มาตรฐานพร้อมส่วนประกอบ (remap แล้วเป็น item ของ org)
 */
export async function fetchOrgStandardsWithComponents(
  organizationId: string | null | undefined
) {
  const oid = organizationId?.trim();
  if (!oid) return [];

  const supabase = createClient();
  const { data, error } = await supabase
    .from("master_standards")
    .select(
      `
      ${STD_COLS},
      standard_components (
        id, item_id, qty_per_unit, waste_factor, is_fixed, note, sort_order,
        master_items ( id, code, name, short_name, unit, item_type, unit_price, standard_length, unit_weight )
      )
    `
    )
    .eq("scope", "org")
    .eq("organization_id", oid)
    .eq("is_active", true)
    .order("category")
    .order("code");

  if (error) {
    console.warn("fetchOrgStandardsWithComponents", error.message);
    return [];
  }
  return data || [];
}
