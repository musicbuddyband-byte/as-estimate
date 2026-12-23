/**
 * วางที่: lib/boq-price-lock.ts
 *
 * บันทึก BOQ (ล็อคราคา) · อัปเดตราคาจากคลัง · ย้อนราคาก่อนหน้า
 * ทำงานบนตาราง project_boq_entries + ตารางเวอร์ชันราคา
 */
import { createClient } from "@/lib/supabase";

export type BoqPriceVersion = {
  id: string;
  project_id: string;
  action: "save" | "update" | "rollback";
  label: string | null;
  note: string | null;
  is_current: boolean;
  entry_count: number;
  total_amount: number;
  created_at: string;
};

type BoqEntryRow = {
  id: string;
  project_id: string;
  item_id: string | null;
  item_code: string | null;
  item_name: string | null;
  item_type: string | null;
  unit: string | null;
  quantity_with_waste: number | null;
  quantity_raw?: number | null;
  unit_price: number | null;
  amount_with_waste: number | null;
  amount_raw?: number | null;
};

async function getUserId() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id || null;
}

async function loadEntries(projectId: string): Promise<BoqEntryRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_boq_entries")
    .select(
      "id, project_id, item_id, item_code, item_name, item_type, unit, quantity_with_waste, quantity_raw, unit_price, amount_with_waste, amount_raw"
    )
    .eq("project_id", projectId);
  if (error) throw new Error(error.message);
  return (data as BoqEntryRow[]) || [];
}

async function snapshotVersion(opts: {
  projectId: string;
  action: "save" | "update" | "rollback";
  label: string;
  note?: string;
  entries: BoqEntryRow[];
}) {
  const supabase = createClient();
  const uid = await getUserId();

  // ปิด current เดิม
  await supabase
    .from("project_boq_price_versions")
    .update({ is_current: false })
    .eq("project_id", opts.projectId)
    .eq("is_current", true);

  const total = opts.entries.reduce(
    (s, e) => s + (Number(e.amount_with_waste) || 0),
    0
  );

  const { data: ver, error } = await supabase
    .from("project_boq_price_versions")
    .insert({
      project_id: opts.projectId,
      action: opts.action,
      label: opts.label,
      note: opts.note || null,
      is_current: true,
      entry_count: opts.entries.length,
      total_amount: total,
      created_by: uid,
    })
    .select("id")
    .single();

  if (error || !ver) throw new Error(error?.message || "สร้างเวอร์ชันไม่สำเร็จ");

  if (opts.entries.length) {
    const lines = opts.entries.map((e) => ({
      version_id: ver.id,
      boq_entry_id: e.id,
      item_id: e.item_id,
      item_code: e.item_code,
      item_name: e.item_name,
      item_type: e.item_type,
      unit: e.unit,
      quantity_with_waste: Number(e.quantity_with_waste) || 0,
      unit_price: Number(e.unit_price) || 0,
      amount_with_waste: Number(e.amount_with_waste) || 0,
    }));
    const { error: lineErr } = await supabase
      .from("project_boq_price_version_lines")
      .insert(lines);
    if (lineErr) throw new Error(lineErr.message);
  }

  return ver.id as string;
}

/** รายการเวอร์ชันล่าสุด */
export async function listBoqPriceVersions(
  projectId: string,
  limit = 20
): Promise<BoqPriceVersion[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_boq_price_versions")
    .select(
      "id, project_id, action, label, note, is_current, entry_count, total_amount, created_at"
    )
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data as BoqPriceVersion[]) || [];
}

/**
 * บันทึก BOQ / ล็อคราคาปัจจุบัน
 * — snapshot ราคาที่มีใน project_boq_entries ตอนนี้
 * — ไม่ดึงราคาจากคลังใหม่
 */
export async function saveBoqPrices(
  projectId: string,
  note?: string,
  versionLabel?: string
) {
  const entries = await loadEntries(projectId);
  if (!entries.length) {
    return {
      success: false,
      message:
        "ยังไม่มีรายการใน project_boq_entries — กด Refresh/คำนวณที่หน้างานโครงสร้างก่อน",
    };
  }

  const label =
    (versionLabel || "").trim() ||
    `บันทึก BOQ (ล็อคราคา) · ${new Date().toLocaleString("th-TH")}`;

  const versionId = await snapshotVersion({
    projectId,
    action: "save",
    label,
    note,
    entries,
  });

  const supabase = createClient();
  await supabase
    .from("projects")
    .update({
      boq_price_locked_at: new Date().toISOString(),
      boq_price_locked_version_id: versionId,
    })
    .eq("id", projectId);

  const total = entries.reduce(
    (s, e) => s + (Number(e.amount_with_waste) || 0),
    0
  );

  return {
    success: true,
    message: `ล็อคราคาแล้ว ${entries.length} รายการ · รวม ฿${total.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`,
    versionId,
    entryCount: entries.length,
    totalAmount: total,
  };
}

/**
 * อัปเดตราคาจากคลังวัสดุบริษัท (master_items org)
 * — เก็บ snapshot ก่อนอัปเดตอัตโนมัติ (สำหรับย้อนกลับ)
 * — แล้วอัปเดต unit_price + amount ใน project_boq_entries
 */
export async function updateBoqPricesFromMaster(
  projectId: string,
  note?: string
) {
  const supabase = createClient();
  const entries = await loadEntries(projectId);
  if (!entries.length) {
    return {
      success: false,
      message: "ยังไม่มีรายการ BOQ ในโปรเจกต์นี้",
    };
  }

  // snapshot ก่อนเปลี่ยน (จุดย้อนกลับ)
  await snapshotVersion({
    projectId,
    action: "save",
    label: "สำรองก่อนอัปเดตราคา",
    note: note || "auto backup ก่อนอัปเดตจากคลัง",
    entries,
  });

  // organization ของโปรเจกต์
  const { data: project } = await supabase
    .from("projects")
    .select("organization_id")
    .eq("id", projectId)
    .maybeSingle();
  const orgId = project?.organization_id as string | null;
  if (!orgId) {
    return {
      success: false,
      message: "โปรเจกต์ยังไม่มี organization_id — อัปเดตราคาจากคลังไม่ได้",
    };
  }

  const itemIds = [
    ...new Set(
      entries.map((e) => e.item_id).filter((x): x is string => !!x)
    ),
  ];

  const priceMap = new Map<string, number>();
  if (itemIds.length) {
    const { data: masters, error } = await supabase
      .from("master_items")
      .select("id, unit_price")
      .eq("scope", "org")
      .eq("organization_id", orgId)
      .in("id", itemIds);
    if (error) throw new Error(error.message);
    for (const m of masters || []) {
      priceMap.set(String(m.id), Number(m.unit_price) || 0);
    }
  }

  let updated = 0;
  let skipped = 0;
  const nextEntries: BoqEntryRow[] = [];

  for (const e of entries) {
    if (!e.item_id || !priceMap.has(e.item_id)) {
      skipped += 1;
      nextEntries.push(e);
      continue;
    }
    const newPrice = priceMap.get(e.item_id)!;
    const qty = Number(e.quantity_with_waste) || 0;
    const qtyRaw = Number(e.quantity_raw) || qty;
    const amount = qty * newPrice;
    const amountRaw = qtyRaw * newPrice;

    const { error } = await supabase
      .from("project_boq_entries")
      .update({
        unit_price: newPrice,
        amount_with_waste: amount,
        amount_raw: amountRaw,
        calculated_at: new Date().toISOString(),
      })
      .eq("id", e.id);

    if (error) throw new Error(error.message);
    updated += 1;
    nextEntries.push({
      ...e,
      unit_price: newPrice,
      amount_with_waste: amount,
      amount_raw: amountRaw,
    });
  }

  const versionId = await snapshotVersion({
    projectId,
    action: "update",
    label: "อัปเดตราคาจากคลังบริษัท",
    note,
    entries: nextEntries,
  });

  await supabase
    .from("projects")
    .update({
      boq_price_locked_at: new Date().toISOString(),
      boq_price_locked_version_id: versionId,
    })
    .eq("id", projectId);

  return {
    success: true,
    message: `อัปเดตราคาแล้ว ${updated} รายการ · ข้าม ${skipped} (ไม่มีในคลัง/ไม่มี item_id) · มีจุดสำรองให้ย้อนกลับ`,
    versionId,
    updated,
    skipped,
  };
}

/**
 * ย้อนกลับไปเวอร์ชันก่อนหน้า (หรือระบุ versionId)
 * — เขียน unit_price/amount กลับลง project_boq_entries ตาม snapshot
 */
export async function rollbackBoqPrices(
  projectId: string,
  versionId?: string
) {
  const supabase = createClient();
  const versions = await listBoqPriceVersions(projectId, 30);

  let target = versionId
    ? versions.find((v) => v.id === versionId)
    : null;

  if (!target) {
    // เวอร์ชันปัจจุบันไม่นับ — ใช้ตัวถัดไป
    const current = versions.find((v) => v.is_current);
    target =
      versions.find((v) => !v.is_current && v.id !== current?.id) ||
      versions[1] ||
      null;
  }

  if (!target) {
    return {
      success: false,
      message: "ยังไม่มีเวอร์ชันก่อนหน้าให้ย้อนกลับ",
    };
  }

  const { data: lines, error } = await supabase
    .from("project_boq_price_version_lines")
    .select(
      "boq_entry_id, unit_price, amount_with_waste, quantity_with_waste"
    )
    .eq("version_id", target.id);

  if (error) throw new Error(error.message);
  if (!lines?.length) {
    return {
      success: false,
      message: "เวอร์ชันนี้ไม่มีรายการราคา",
    };
  }

  let restored = 0;
  for (const line of lines) {
    if (!line.boq_entry_id) continue;
    const price = Number(line.unit_price) || 0;
    const amount = Number(line.amount_with_waste) || 0;
    const { error: uErr } = await supabase
      .from("project_boq_entries")
      .update({
        unit_price: price,
        amount_with_waste: amount,
        calculated_at: new Date().toISOString(),
      })
      .eq("id", line.boq_entry_id);
    if (!uErr) restored += 1;
  }

  // โหลด entries หลังย้อน แล้วสร้างเวอร์ชัน rollback
  const entries = await loadEntries(projectId);
  const newVerId = await snapshotVersion({
    projectId,
    action: "rollback",
    label: `ย้อนกลับ → ${target.label || target.id.slice(0, 8)}`,
    note: `rollback from version ${target.id}`,
    entries,
  });

  await supabase
    .from("projects")
    .update({
      boq_price_locked_at: new Date().toISOString(),
      boq_price_locked_version_id: newVerId,
    })
    .eq("id", projectId);

  return {
    success: true,
    message: `ย้อนราคาแล้ว ${restored} รายการ จาก「${target.label}」(${new Date(target.created_at).toLocaleString("th-TH")})`,
    versionId: newVerId,
    restored,
  };
}

/**
 * ลบเวอร์ชันราคา + บรรทัด snapshot
 * — ห้ามลบถ้าเป็นเวอร์ชันปัจจุบันเพียงอันเดียวโดยไม่ยืนยัน (UI จัดการ)
 * — ถ้าลบ is_current จะเลื่อน current ไปเวอร์ชันล่าสุดที่เหลือ (ถ้ามี)
 */
export async function deleteBoqPriceVersion(
  projectId: string,
  versionId: string
): Promise<{ success: boolean; message: string }> {
  const supabase = createClient();

  const { data: ver, error: vErr } = await supabase
    .from("project_boq_price_versions")
    .select("id, is_current, label, project_id")
    .eq("id", versionId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (vErr) throw new Error(vErr.message);
  if (!ver) {
    return { success: false, message: "ไม่พบเวอร์ชันนี้" };
  }

  // ลบ lines ก่อน (FK)
  const { error: lineErr } = await supabase
    .from("project_boq_price_version_lines")
    .delete()
    .eq("version_id", versionId);
  if (lineErr) throw new Error(lineErr.message);

  const { error: delErr } = await supabase
    .from("project_boq_price_versions")
    .delete()
    .eq("id", versionId)
    .eq("project_id", projectId);
  if (delErr) throw new Error(delErr.message);

  // ถ้าลบ current → ตั้งเวอร์ชันล่าสุดที่เหลือเป็น current
  if (ver.is_current) {
    const { data: rest } = await supabase
      .from("project_boq_price_versions")
      .select("id")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1);

    const nextId = rest?.[0]?.id as string | undefined;
    if (nextId) {
      await supabase
        .from("project_boq_price_versions")
        .update({ is_current: true })
        .eq("id", nextId);
      await supabase
        .from("projects")
        .update({
          boq_price_locked_version_id: nextId,
        })
        .eq("id", projectId);
    } else {
      await supabase
        .from("projects")
        .update({
          boq_price_locked_version_id: null,
          boq_price_locked_at: null,
        })
        .eq("id", projectId);
    }
  }

  const name = ver.label || versionId.slice(0, 8);
  return {
    success: true,
    message: `ลบเวอร์ชัน「${name}」แล้ว`,
  };
}
