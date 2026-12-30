/**
 * วางที่: src/lib/features.ts
 * สิทธิ์ฟีเจอร์ละเอียด — member_features
 * true=เปิด | false=บล็อก | ไม่มีแถว=เปิด (fail-open)
 */
export type FeatureMap = Record<string, boolean | undefined>;

export const FEATURE_CATALOG = [
  { key: "project_create", label: "สร้างโปรเจกต์" },
  { key: "calc_structure", label: "งานโครงสร้าง" },
  { key: "calc_roof", label: "หลังคา" },
  { key: "calc_architecture", label: "งานสถาปัตยกรรม" },
  { key: "calc_sanitary", label: "งานสุขาภิบาล" },
  { key: "calc_electrical", label: "งานไฟฟ้า" },
  { key: "boq_view", label: "ดู BOQ รวม" },
  { key: "boq_export_excel", label: "Export Excel (BOQ รวม)" },
  { key: "boq_export_pdf", label: "ปริ้น PDF (BOQ รวม)" },
  { key: "boq_price_lock", label: "ล็อค / อัปเดตราคา BOQ" },
  { key: "site_ops", label: "ควบคุมหน้างาน" },
  { key: "site_progress", label: "ความคืบหน้า / งานหน้างาน" },
  { key: "site_finance", label: "งานการเงินโครงการ" },
  { key: "project_docs", label: "เอกสารโครงการ" },
  { key: "site_qc", label: "QC / รูปตรวจงานก่อสร้าง" },
  { key: "site_summary_report", label: "สรุปรายงานโปรเจกต์" },
  { key: "site_boq_compare", label: "เปรียบเทียบต้นทุน / BOQ" },
  { key: "site_daily_report", label: "รายงานวัน + พิมพ์ PDF" },
  { key: "site_calendar", label: "ปฏิทินงาน / ไทม์ไลน์" },
  { key: "site_materials", label: "แท็บของ (วัสดุ · เครื่องมือ)" },
  { key: "site_tools_board", label: "บอร์ดเครื่องมือกลาง" },
  { key: "org_master", label: "คลังวัสดุบริษัท" },
  { key: "org_master_std", label: "ออกแบบต้นทุนบริษัท" },
  { key: "org_overview", label: "ภาพรวมบริษัท" },
  { key: "org_payroll", label: "การเงิน · ค่าแรง (นักบัญชี)" },
  { key: "org_people", label: "จัดการสมาชิกบริษัท" },
  { key: "attendance", label: "เข้างานวันนี้" },
  { key: "my_tasks", label: "งานของฉัน" },
  { key: "labor_worklog", label: "แรงงาน & Work log" },
  { key: "workflow_guide", label: "ลำดับการใช้งาน" },
  { key: "fleet_ops", label: "รถ & การเดินทาง" },
  { key: "fleet_vehicles", label: "ข้อมูลรถ / ทะเบียน" },
  { key: "fleet_inspect", label: "ตรวจสภาพรถ" },
  { key: "fleet_fuel", label: "เติมน้ำมัน · กระเป๋าน้ำมัน" },
  { key: "fleet_live_board", label: "บอร์ดสถานะรถ/พนักงาน" },
  { key: "material_csv_import", label: "นำเข้า CSV คลังวัสดุ" },
  { key: "material_excel_template", label: "ดาวน์โหลดแม่แบบ Excel" },
  { key: "material_csv_template", label: "แม่แบบ CSV" },
  { key: "material_from_central", label: "นำเข้าจากคลังกลาง" },
  { key: "material_add_item", label: "เพิ่มรายการวัสดุใหม่" },
  { key: "material_costing", label: "คำนวณต้นทุนวัสดุ" },
  { key: "material_issue", label: "ควบคุมเบิกจ่ายวัสดุ" },
  { key: "tool_stock", label: "สต็อกเครื่องมือ · ไซต์" },
] as const;

export const FEATURE_ALIASES: Record<string, string[]> = {
  site_ops: ["site_progress", "site_materials", "site_calendar", "site_daily_report"],
  site_progress: ["site_ops"],
  project_docs: ["docs", "site_docs"],
  org_overview: ["org_dashboard"],
  attendance: ["labor_worklog"],
  boq_view: ["boq_export_excel", "boq_export_pdf"],
  calc_architecture: ["calc_arch"],
  fleet_ops: ["fleet_vehicles", "fleet_inspect", "fleet_fuel", "fleet_live_board"],
  site_qc: ["project_docs"],
};

export const ROUTE_FEATURE_RULES: { match: RegExp; key: string }[] = [
  { match: /^\/org-master-std/, key: "org_master_std" },
  { match: /^\/org-master/, key: "org_master" },
  { match: /^\/org-overview/, key: "org_overview" },
  { match: /^\/attendance/, key: "attendance" },
  { match: /^\/my-tasks/, key: "my_tasks" },
  { match: /^\/guide/, key: "workflow_guide" },
  { match: /^\/fleet/, key: "fleet_ops" },
  { match: /^\/org-fleet/, key: "fleet_ops" },
  { match: /\/projects\/[^/]+\/site/, key: "site_ops" },
  { match: /\/projects\/[^/]+\/finance/, key: "site_finance" },
  { match: /\/projects\/[^/]+\/docs/, key: "project_docs" },
  { match: /\/projects\/[^/]+\/progress/, key: "site_progress" },
  { match: /\/projects\/[^/]+\/boq/, key: "boq_view" },
  { match: /\/projects\/[^/]+\/structure/, key: "calc_structure" },
  { match: /\/projects\/[^/]+\/roof/, key: "calc_roof" },
  { match: /\/projects\/[^/]+\/arch/, key: "calc_architecture" },
  { match: /\/projects\/[^/]+\/sanitary/, key: "calc_sanitary" },
  { match: /\/projects\/[^/]+\/electrical/, key: "calc_electrical" },
];

export const ACTION_FEATURE: Record<string, string> = {
  create_project: "project_create",
  boq_lock_price: "boq_price_lock",
  boq_update_price: "boq_price_lock",
  boq_revert_price: "boq_price_lock",
  boq_export_excel: "boq_export_excel",
  boq_export_pdf: "boq_export_pdf",
  org_import_csv: "material_csv_import",
  org_import_central: "material_from_central",
  org_add_item: "material_add_item",
  open_org_payroll: "org_payroll",
  open_org_people: "org_people",
};

export function featureLabel(key: string): string {
  const hit = FEATURE_CATALOG.find((x) => x.key === key);
  return hit?.label || key;
}


export function isFeatureAllowed(
  features: FeatureMap | null | undefined,
  key: string,
  extraAliases: string[] = []
): boolean {
  if (features == null) return true;
  const keys = [key, ...(FEATURE_ALIASES[key] || []), ...extraAliases];
  const vals = keys.map((k) => features[k]);
  if (vals.some((v) => v === true)) return true;
  if (features[key] === false) return false;
  const defined = vals.filter((v) => v !== undefined);
  if (defined.length > 0 && defined.every((v) => v === false)) return false;
  return true;
}

export function canUse(
  features: FeatureMap | null | undefined,
  key: string
): boolean {
  return isFeatureAllowed(features, key);
}

export function isFeatureBlocked(
  features: FeatureMap | null | undefined,
  key: string,
  extraAliases: string[] = []
): boolean {
  return !isFeatureAllowed(features, key, extraAliases);
}

/** ใช้ใน onClick — บล็อกถ้าไม่ผ่าน แล้ว alert */
export function assertFeature(
  features: FeatureMap | null | undefined,
  key: string,
  label?: string
): boolean {
  if (isFeatureAllowed(features, key)) return true;
  const name = label || featureLabel(key);
  if (typeof window !== "undefined") {
    alert(`แพ็กเกจยังไม่เปิด: ${name} (${key})`);
  }
  return false;
}

/**
 * canUse — ใช้ isFeatureAllowed
 * ปิดชัดเจน (false) = ใช้ไม่ได้
 * ไม่มีแถว = ใช้ได้จนกว่าแอดมินจะปิด
 * เปิด (true) = ใช้ได้
 */

export function featureKeyForPath(pathname: string): string | null {
  for (const rule of ROUTE_FEATURE_RULES) {
    if (rule.match.test(pathname)) return rule.key;
  }
  return null;
}

export async function loadUserFeatures(
  userId: string
): Promise<{ features: FeatureMap }> {
  try {
    const { createClient } = await import("@/lib/supabase");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("member_features")
      .select("feature_key, enabled")
      .eq("user_id", userId);
    if (error) {
      console.warn("loadUserFeatures", error.message);
      return { features: {} };
    }
    const features: FeatureMap = {};
    for (const row of data || []) {
      const r = row as { feature_key: string; enabled: boolean };
      features[r.feature_key] = !!r.enabled;
    }
    return { features };
  } catch (e) {
    console.warn("loadUserFeatures failed", e);
    return { features: {} };
  }
}

/** ตรวจสิทธิ์สร้างโปรเจกต์ + โควต้า (ถ้ามี) */

/**
 * โหลดสิทธิ์ที่มีผล = แพ็กเกจระบบ ∩ สิทธิ์บริษัท (org_member_features)
 * ใช้เมื่อรู้ organizationId
 */
export async function loadEffectiveFeatures(
  userId: string,
  organizationId?: string | null
): Promise<{ features: FeatureMap }> {
  const base = await loadUserFeatures(userId);
  if (!organizationId) return base;
  try {
    const { createClient } = await import("@/lib/supabase");
    const supabase = createClient();
    const { data } = await supabase
      .from("org_member_features")
      .select("feature_key, enabled")
      .eq("organization_id", organizationId)
      .eq("user_id", userId);
    if (!data?.length) return base;
    const features: FeatureMap = { ...base.features };
    for (const row of data) {
      const r = row as { feature_key: string; enabled: boolean };
      if (r.enabled === false) {
        features[r.feature_key] = false;
      }
    }
    return { features };
  } catch (e) {
    console.warn("loadEffectiveFeatures org merge", e);
    return base;
  }
}

export async function canCreateProject(
  userId: string,
  features?: FeatureMap | null
): Promise<{ ok: boolean; message?: string }> {
  const f = features ?? (await loadUserFeatures(userId)).features;

  if (!isFeatureAllowed(f, "project_create")) {
    return {
      ok: false,
      message: "แพ็กเกจของคุณยังไม่เปิดสิทธิ์สร้างโปรเจกต์ (project_create)",
    };
  }

  try {
    const { createClient } = await import("@/lib/supabase");
    const supabase = createClient();

    // โควต้าจาก profiles (ถ้ามีคอลัมน์)
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    const row = (profile || {}) as Record<string, unknown>;
    const maxRaw = row.max_projects ?? row.project_limit ?? row.projects_limit;
    const max =
      maxRaw === null || maxRaw === undefined || maxRaw === ""
        ? null
        : Number(maxRaw);

    if (max != null && !Number.isNaN(max) && max >= 0) {
      // นับโปรเจกต์ที่ user เป็นเจ้าของ / สร้าง
      const { count, error } = await supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if (!error && count != null && count >= max) {
        return {
          ok: false,
          message: `ครบโควต้าโปรเจกต์แล้ว (${count}/${max}) — ติดต่อแอดมินเพื่อเพิ่มโควต้าหรืออัปเกรดแพ็ก`,
        };
      }
    }
  } catch (e) {
    console.warn("canCreateProject quota check", e);
  }

  return { ok: true };
}

/** นับจำนวนครั้งที่สร้างโปรเจกต์ (เก็บใน profiles ถ้ามีคอลัมน์) */
export async function bumpProjectCreateCount(userId: string): Promise<void> {
  try {
    const { createClient } = await import("@/lib/supabase");
    const supabase = createClient();
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (!data) return;
    const row = data as Record<string, unknown>;
    // รองรับชื่อคอลัมน์ที่เป็นไปได้
    const key = ["projects_created_count", "project_create_count", "created_projects_count"].find(
      (k) => k in row
    );
    if (!key) return;
    const next = (Number(row[key]) || 0) + 1;
    await supabase.from("profiles").update({ [key]: next }).eq("id", userId);
  } catch (e) {
    console.warn("bumpProjectCreateCount", e);
  }
}
