/**
 * วางไฟล์นี้ในแอปคำนวณ: src/lib/features.ts  (หรือ lib/features.ts)
 *
 * ใช้ร่วมกับ:
 * - site_settings.plan_feature_defaults  (ค่าตามแพ็ก)
 * - site_settings.pricing.addons         (feature_keys ของแพ็กเสริม)
 * - member_features                      (override รายคน)
 * - member_addons                        (แพ็กเสริม + วันหมดอายุ)
 * - profiles.plan
 *
 * ลำดับสิทธิ์:
 *   1) ค่าตามแพ็ก
 *   2) member_features (ติ๊ก Admin)
 *   3) แพ็กเสริมหมดอายุ → บังคับปิด keys
 *   4) แพ็กเสริมที่ยังใช้ได้ → บังคับเปิด keys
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

type PricingAddonDef = {
  id: string;
  feature_keys?: string[];
};

/** โหลดสิทธิ์รวมของ user ปัจจุบัน */
export async function loadUserFeatures(userId: string): Promise<{
  plan: string;
  features: FeatureMap;
}> {
  const supabase = createClient();

  const [
    { data: profile },
    { data: settingsRows },
    { data: overrides },
    { data: addonRows },
  ] = await Promise.all([
    supabase.from("profiles").select("plan").eq("id", userId).maybeSingle(),
    supabase
      .from("site_settings")
      .select("key, value")
      .in("key", ["plan_feature_defaults", "pricing"]),
    supabase
      .from("member_features")
      .select("feature_key, enabled, expires_at")
      .eq("user_id", userId),
    supabase
      .from("member_addons")
      .select("id, addon_id, expires_at, status")
      .eq("user_id", userId),
  ]);

  const planRaw = (profile?.plan || "free").toLowerCase();
  const plan = PLAN_ALIAS[planRaw] || "free";

  const defaultsRow = (settingsRows || []).find(
    (r: { key: string }) => r.key === "plan_feature_defaults"
  );
  const pricingRow = (settingsRows || []).find(
    (r: { key: string }) => r.key === "pricing"
  );

  const planDefaults: FeatureMap =
    (defaultsRow?.value && defaultsRow.value[plan]) || {};

  const features: FeatureMap = { ...planDefaults };

  // แผนที่ addon_id → feature_keys จากหน้าราคา
  const addonDefs: PricingAddonDef[] = Array.isArray(pricingRow?.value?.addons)
    ? pricingRow.value.addons
    : [];
  const keysByAddonId = new Map<string, string[]>();
  for (const a of addonDefs) {
    if (!a?.id) continue;
    keysByAddonId.set(
      a.id,
      Array.isArray(a.feature_keys) ? a.feature_keys.map(String) : []
    );
  }

  const now = Date.now();

  // 2) override รายคนจาก member_features
  for (const row of overrides || []) {
    if (row.expires_at) {
      const exp = new Date(row.expires_at).getTime();
      if (!Number.isNaN(exp) && exp < now) continue;
    }
    features[row.feature_key] = !!row.enabled;
  }

  // 3–4) แพ็กเสริม: หมดอายุ = ปิด / ยังใช้ได้ = เปิด
  const addons = addonRows || [];
  const expiredIds: string[] = [];

  for (const row of addons) {
    const keys = keysByAddonId.get(row.addon_id) || [];
    if (!keys.length) continue;

    const expMs = row.expires_at
      ? new Date(row.expires_at).getTime()
      : null;
    const expired =
      row.status === "expired" ||
      (expMs !== null && !Number.isNaN(expMs) && expMs < now);

    if (expired) {
      for (const k of keys) features[k] = false;
      if (row.status === "active") expiredIds.push(row.id);
    } else if (row.status === "active") {
      for (const k of keys) features[k] = true;
    }
  }

  // อัปเดตสถานะหมดอายุใน DB (best-effort ไม่บล็อกสิทธิ์)
  if (expiredIds.length) {
    void supabase
      .from("member_addons")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .in("id", expiredIds)
      .then(() => {});
  }

  return { plan, features };
}

export function canUse(features: FeatureMap, key: string): boolean {
  const v = features[key];
  return v === true;
}

export function isHidden(features: FeatureMap, key: string): boolean {
  return features[key] === "hidden" || features[key] === false;
}

export function isLocked(features: FeatureMap, key: string): boolean {
  return features[key] === "locked";
}

/** ใช้ตอนสร้างโปรเจกต์ */
export async function canCreateProject(
  userId: string,
  features: FeatureMap
): Promise<{ ok: boolean; message?: string }> {
  if (
    !canUse(features, "project_create") &&
    features["project_create"] !== true
  ) {
    if (
      features["project_create"] === false ||
      features["project_create"] === "locked"
    ) {
      return {
        ok: false,
        message: "แพ็กเกจของคุณยังไม่สามารถสร้างโปรเจกต์ได้",
      };
    }
  }

  const limit = features["project_create_limit"];
  if (typeof limit === "number" && limit >= 0) {
    const supabase = createClient();

    const { data: profile } = await supabase
      .from("profiles")
      .select("projects_created_count")
      .eq("id", userId)
      .maybeSingle();

    let count = profile?.projects_created_count;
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
        message: `ทดลองใช้สร้างโปรเจกต์ได้ ${limit} งาน (ลบแล้วไม่คืนสิทธิ์) — อัปเกรดเพื่อสร้างเพิ่ม`,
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
  const next = (data?.projects_created_count ?? 0) + 1;
  await supabase
    .from("profiles")
    .update({ projects_created_count: next })
    .eq("id", userId);
}
