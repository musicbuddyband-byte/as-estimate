/**
 * วางทับ/สร้างใหม่ที่แอป:
 *   src/lib/features.ts
 *   (ถ้าโปรเจกต์ใช้ lib ใต้ root แบบ code-app/lib  →  lib/features.ts)
 */
import { createClient } from "@/lib/supabase";

export type FeatureValue = boolean | "hidden" | "locked" | number | null;
export type FeatureMap = Record<string, FeatureValue>;

const PLAN_ALIAS: Record<string, string> = {
  free: "free",
  trial: "free",
  basic: "basic",
  pro: "pro",
  enterprise: "enterprise",
};

/** โหลดสิทธิ์ของ user จาก profiles.plan + plan_feature_defaults + member_features */
export async function loadUserFeatures(userId: string): Promise<{
  plan: string;
  features: FeatureMap;
}> {
  const supabase = createClient();

  const [{ data: profile }, { data: settingsRows }, { data: overrides }] =
    await Promise.all([
      supabase.from("profiles").select("plan").eq("id", userId).maybeSingle(),
      supabase
        .from("site_settings")
        .select("key, value")
        .eq("key", "plan_feature_defaults"),
      supabase
        .from("member_features")
        .select("feature_key, enabled, expires_at")
        .eq("user_id", userId),
    ]);

  const planRaw = (profile?.plan || "free").toLowerCase();
  const plan = PLAN_ALIAS[planRaw] || "free";

  const defaultsRow = (settingsRows || [])[0];
  const planDefaults: FeatureMap =
    (defaultsRow?.value && defaultsRow.value[plan]) || {};

  const features: FeatureMap = { ...planDefaults };

  const now = Date.now();
  for (const row of overrides || []) {
    if (row.expires_at) {
      const exp = new Date(row.expires_at).getTime();
      if (!Number.isNaN(exp) && exp < now) continue;
    }
    features[row.feature_key] = !!row.enabled;
  }

  return { plan, features };
}

export function canUse(features: FeatureMap, key: string): boolean {
  return features[key] === true;
}

export function isLocked(features: FeatureMap, key: string): boolean {
  return features[key] === "locked";
}

export function isHidden(features: FeatureMap, key: string): boolean {
  const v = features[key];
  return v === "hidden" || v === false;
}

/** ตรวจก่อนสร้างโปรเจกต์ */
export async function canCreateProject(
  userId: string,
  features: FeatureMap
): Promise<{ ok: boolean; message?: string }> {
  if (features["project_create"] === false || features["project_create"] === "locked") {
    return { ok: false, message: "แพ็กเกจของคุณยังไม่สามารถสร้างโปรเจกต์ได้" };
  }

  const limit = features["project_create_limit"];
  if (typeof limit === "number" && limit >= 0) {
    const supabase = createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("projects_created_count")
      .eq("id", userId)
      .maybeSingle();

    let count = profile?.projects_created_count as number | null | undefined;
    if (count == null) {
      const { count: c } = await supabase
        .from("projects")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      count = c ?? 0;
    }

    if (count >= limit) {
      return {
        ok: false,
        message: `ทดลองใช้สร้างโปรเจกต์ได้ ${limit} งาน (ลบแล้วไม่คืนสิทธิ์) กรุณาอัปเกรดแพ็กเกจ`,
      };
    }
  }

  return { ok: true };
}

/** หลังสร้างโปรเจกต์สำเร็จ — เพิ่มตัวนับถาวร */
export async function bumpProjectCreateCount(userId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("profiles")
    .select("projects_created_count")
    .eq("id", userId)
    .maybeSingle();
  const next = (Number(data?.projects_created_count) || 0) + 1;
  await supabase
    .from("profiles")
    .update({ projects_created_count: next })
    .eq("id", userId);
}
