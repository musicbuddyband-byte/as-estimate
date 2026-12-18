/**
 * ชิ้นส่วนต่อ BOQ — วางใน boq-client.tsx
 *
 * 1) import จาก sanitary-types:
 *    import { sanitaryProjectQtys, type SanitaryProjectState } from "../sanitary/sanitary-types";
 *    (ปรับ path ให้ตรงโปรเจกต์)
 *
 * 2) ใน Promise.all เพิ่ม:
 *    supabase.from("project_sanitary").select("payload").eq("project_id", projectId).maybeSingle(),
 *
 * 3) หลังรวม arch แล้ว ใส่บล็อกประมาณนี้:
 */

/*
const { data: sanitaryRow } = ... from promise

try {
  const raw = sanitaryRow?.payload as SanitaryProjectState | undefined;
  if (raw && (raw.zones?.length || raw.settings)) {
    const lines = sanitaryProjectQtys({
      settings: raw.settings,
      zones: raw.zones || [],
    });
    for (const line of lines) {
      if (line.mat_id) {
        addFromMaster(
          line.mat_id,
          line.qty,
          line.zone_name ? `${line.label} · ${line.zone_name}` : line.label,
          line.unit,
          line.level,
          GROUP_LABEL_OR_THAI(line.group), // เช่น "สุขภัณฑ์" / "ท่อน้ำดี"
          "sanitary",
          line.subgroup
        );
      }
      if (line.lab_id) {
        addFromMaster(
          line.lab_id,
          line.qty,
          line.zone_name
            ? `ค่าแรง · ${line.label} · ${line.zone_name}`
            : `ค่าแรง · ${line.label}`,
          line.unit,
          line.level,
          GROUP_LABEL_OR_THAI(line.group),
          "sanitary",
          line.subgroup
        );
      }
    }
  }
} catch (e) {
  console.error("BOQ sanitary aggregate failed", e);
}
*/

/** แนะนำชื่อกลุ่มไทยใน BOQ */
export const SANITARY_BOQ_GROUP: Record<string, string> = {
  fixture: "สุขภัณฑ์",
  supply_pipe: "ท่อน้ำดี",
  waste_pipe: "ท่อน้ำเสีย",
  vent_pipe: "ท่ออากาศ",
  drain_pipe: "ท่อน้ำทิ้ง",
  fitting: "ข้อต่อ",
  accessory: "อุปกรณ์ประกอบ",
};
