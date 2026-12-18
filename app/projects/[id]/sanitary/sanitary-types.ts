/**
 * หมวดสุขาภิบาล — ชนิดข้อมูล + preset + คำนวณปริมาณ
 * major ใน BOQ = "sanitary"
 *
 * หลักการ:
 * - ผู้ใช้กรอก: ชั้น · โซน/ห้อง · สุขภัณฑ์ · ความสูงชั้น (ครั้งเดียว)
 * - ระบบคำนวณ: ความยาวท่อ (ราบ/ดิ่ง) · ขนาดท่อแนะนำ · ข้อต่อ · เข้า BOQ
 * - วัสดุ/ราคา ดึงจาก master_items
 * - รอบแรก: น้ำเย็นอย่างเดียว (ไม่มีน้ำร้อน/ฮีตเตอร์)
 */

export type SanitaryPipeKind = "supply" | "waste" | "vent" | "drain";

export type SanitaryGroup =
  | "fixture"
  | "supply_pipe"
  | "waste_pipe"
  | "vent_pipe"
  | "drain_pipe"
  | "fitting"
  | "accessory";

/** ขนาดท่อที่พบบ่อยในบ้านไทย (นิ้ว) — ใช้เป็น key จับคู่ master */
export type PipeSizeInch =
  | "1/2"
  | "3/4"
  | "1"
  | "1-1/4"
  | "1-1/2"
  | "2"
  | "3"
  | "4";

export type FittingKind =
  | "elbow_90"
  | "elbow_45"
  | "tee"
  | "reducer"
  | "coupling"
  | "union"
  | "valve"
  | "cleanout"
  | "trap"
  | "clamp"
  | "other";

export type FixtureKind =
  | "toilet"
  | "lavatory"
  | "shower"
  | "bathtub"
  | "kitchen_sink"
  | "laundry"
  | "floor_drain"
  | "service_sink"
  | "urinal"
  | "bidet"
  | "other";

export type ZoneKind =
  | "bathroom"
  | "kitchen"
  | "laundry"
  | "toilet_only"
  | "service"
  | "other";

// ---------------------------------------------------------------------------
// รายการย่อย
// ---------------------------------------------------------------------------

export type SanitaryFixtureLine = {
  id: string;
  enabled: boolean;
  kind: FixtureKind;
  label: string;
  qty: string;
  /** วัสดุตัวเครื่อง / ชุด */
  mat_id: string;
  lab_id: string;
  waste: string;
  /**
   * จุดต่อท่อที่ fixture นี้สร้าง (ใช้คำนวณข้อต่อ + ความยาวย่อย)
   * ถ้าไม่ใส่ ใช้ค่าจาก FIXTURE_PRESETS
   */
  supply_points?: string;
  waste_points?: string;
  drain_points?: string;
  notes?: string;
  qty_override?: string;
};

/** วัสดุท่อหนึ่งขนาด/ชนิด */
export type SanitaryPipeMaterial = {
  /** เปิดใช้ขนาดนี้ */
  enabled: boolean;
  /** ขนาดหรือชื่อที่แสดง เช่น 1/2, 3/4, PVC 1" ชั้น 8.5 */
  size: string;
  /** ชื่อที่ผู้ใช้ตั้งเอง (ว่าง = ใช้ size) */
  label?: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  /**
   * ความยาวรวม (ม.) — auto จากโซน+ดิ่ง หรือกรอกเอง
   * ว่าง + length_auto = ใช้ค่าคำนวณ
   */
  length_m: string;
  length_auto: boolean;
  qty_override?: string;
};

/** ข้อต่อหนึ่งชนิด */
export type SanitaryFittingLine = {
  id: string;
  enabled: boolean;
  kind: FittingKind;
  label: string;
  pipe_kind: SanitaryPipeKind;
  /** ขนาด/ชื่อ เช่น 1/2" */
  size: string;
  mat_id: string;
  lab_id: string;
  /** จำนวนชิ้น — auto หรือกรอก */
  qty: string;
  qty_auto: boolean;
  waste: string;
  notes?: string;
  qty_override?: string;
};

/** อุปกรณ์ประกอบ (วาล์วหยุดน้ำ, สายฝักบัว, สะดือ ฯลฯ) */
export type SanitaryAccessoryLine = {
  id: string;
  enabled: boolean;
  label: string;
  mat_id: string;
  lab_id: string;
  qty: string;
  unit: string;
  waste: string;
  qty_auto: boolean;
  notes?: string;
  qty_override?: string;
};

// ---------------------------------------------------------------------------
// โซน / ห้อง
// ---------------------------------------------------------------------------

export type SanitaryZone = {
  id: string;
  name: string;
  level_name: string;
  kind: ZoneKind;
  /** จำนวนชุดห้องแบบเดียวกันบนชั้นนี้ */
  qty_sets: string;
  notes: string;

  fixtures: SanitaryFixtureLine[];

  /**
   * ความยาวท่อในโซน (แนวราบในห้อง + ออกจากห้องเล็กน้อย)
   * แยกตามชนิด — auto จาก preset × จำนวนจุด
   */
  pipes: {
    supply: SanitaryPipeMaterial[];
    waste: SanitaryPipeMaterial[];
    vent: SanitaryPipeMaterial[];
    drain: SanitaryPipeMaterial[];
  };

  fittings: SanitaryFittingLine[];
  accessories: SanitaryAccessoryLine[];
};

// ---------------------------------------------------------------------------
// ตั้งค่าระดับโปรเจกต์ (ดิ่ง / ความสูง)
// ---------------------------------------------------------------------------

export type SanitaryLevelSetting = {
  level_name: string;
  /** ความสูงชั้นนี้ (ม.) — ใช้คูณท่อดิ่ง */
  height_m: string;
  /**
   * จำนวนสายน้ำดีดิ่งที่ขึ้นมาชั้นนี้ (default 1)
   * บ้านทั่วไปมัก 1 สายหลัก แล้วแยกในชั้น
   */
  supply_risers: string;
  /** จำนวน stack น้ำเสีย/อากาศ */
  waste_stacks: string;
  vent_stacks: string;
};

export type SanitaryProjectSettings = {
  /** ค่าเริ่มความสูงชั้น ถ้ายังไม่ระบุรายชั้น */
  default_floor_height_m: string;
  levels: SanitaryLevelSetting[];
  /**
   * ท่อดิ่งรวมทั้งหลัง (คำนวณจาก levels หรือกรอกทับ)
   * เก็บเป็น pipe materials ระดับโปรเจกต์
   */
  riser_pipes: {
    supply: SanitaryPipeMaterial[];
    waste: SanitaryPipeMaterial[];
    vent: SanitaryPipeMaterial[];
  };
  /** ใช้ค่า auto ของ riser */
  riser_auto: boolean;
};

export type SanitaryProjectState = {
  settings: SanitaryProjectSettings;
  zones: SanitaryZone[];
};

// ---------------------------------------------------------------------------
// utils
// ---------------------------------------------------------------------------

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function toNum(v: unknown, fb = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fb;
}

export function emptyPipeMaterial(
  size: string = "1/2",
  partial?: Partial<SanitaryPipeMaterial>
): SanitaryPipeMaterial {
  return {
    enabled: true,
    size,
    label: "",
    mat_id: "",
    lab_id: "",
    waste: "1.05",
    length_m: "",
    length_auto: true,
    ...partial,
  };
}

export function emptyFittingLine(
  partial?: Partial<SanitaryFittingLine>
): SanitaryFittingLine {
  return {
    id: uid(),
    enabled: true,
    kind: "elbow_90",
    label: "ข้อโค้ง 90°",
    pipe_kind: "supply",
    size: "1/2",
    mat_id: "",
    lab_id: "",
    qty: "0",
    qty_auto: true,
    waste: "1.05",
    ...partial,
  };
}

export function emptyAccessory(
  partial?: Partial<SanitaryAccessoryLine>
): SanitaryAccessoryLine {
  return {
    id: uid(),
    enabled: true,
    label: "อุปกรณ์",
    mat_id: "",
    lab_id: "",
    qty: "1",
    unit: "ชิ้น",
    waste: "1.00",
    qty_auto: true,
    ...partial,
  };
}

export function emptyFixture(
  kind: FixtureKind,
  partial?: Partial<SanitaryFixtureLine>
): SanitaryFixtureLine {
  const preset = FIXTURE_PRESETS[kind];
  return {
    id: uid(),
    enabled: true,
    kind,
    label: preset.label,
    qty: "1",
    mat_id: "",
    lab_id: "",
    waste: "1.00",
    supply_points: String(preset.supply_points),
    waste_points: String(preset.waste_points),
    drain_points: String(preset.drain_points),
    ...partial,
  };
}

// ---------------------------------------------------------------------------
// Preset สุขภัณฑ์ — จุดต่อ + ข้อต่อโดยประมาณต่อ 1 ชุด
// ---------------------------------------------------------------------------

export type FixturePreset = {
  label: string;
  supply_points: number;
  waste_points: number;
  drain_points: number;
  /** ความยาวท่อน้ำดีเพิ่มในห้อง ต่อชุด (ม.) */
  supply_m: number;
  waste_m: number;
  vent_m: number;
  drain_m: number;
  /** ขนาดท่อแนะนำ */
  supply_size: PipeSizeInch;
  waste_size: PipeSizeInch;
  /** ข้อต่อประมาณต่อชุด */
  fittings: { kind: FittingKind; pipe_kind: SanitaryPipeKind; size: PipeSizeInch; qty: number; label: string }[];
  accessories: { label: string; qty: number; unit: string }[];
};

export const FIXTURE_PRESETS: Record<FixtureKind, FixturePreset> = {
  toilet: {
    label: "โถส้วม",
    supply_points: 1,
    waste_points: 1,
    drain_points: 0,
    supply_m: 1.5,
    waste_m: 1.2,
    vent_m: 0.8,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "3",
    fittings: [
      { kind: "elbow_90", pipe_kind: "supply", size: "1/2", qty: 2, label: "ข้อโค้ง 90° น้ำดี 1/2\"" },
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 1, label: "วาล์วหยุดน้ำ 1/2\"" },
      { kind: "elbow_90", pipe_kind: "waste", size: "3", qty: 1, label: "ข้อโค้ง 90° น้ำเสีย 3\"" },
    ],
    accessories: [
      { label: "สายน้ำดีเข้าโถ", qty: 1, unit: "เส้น" },
      { label: "สกรูยึดโถ / อะแดปเตอร์", qty: 1, unit: "ชุด" },
    ],
  },
  lavatory: {
    label: "อ่างล้างหน้า",
    supply_points: 2,
    waste_points: 1,
    drain_points: 0,
    supply_m: 2.0,
    waste_m: 1.0,
    vent_m: 0.5,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "1-1/4",
    fittings: [
      { kind: "elbow_90", pipe_kind: "supply", size: "1/2", qty: 4, label: "ข้อโค้ง 90° น้ำดี 1/2\"" },
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 2, label: "วาล์วหยุดน้ำ 1/2\"" },
      { kind: "trap", pipe_kind: "waste", size: "1-1/4", qty: 1, label: "สายน้ำทิ้ง / ฟลอร์แทรป อ่าง" },
    ],
    accessories: [
      { label: "สะดืออ่าง + สายน้ำทิ้ง", qty: 1, unit: "ชุด" },
      { label: "ก๊อกอ่าง (ถ้าไม่รวมในอ่าง)", qty: 1, unit: "ชุด" },
    ],
  },
  shower: {
    label: "ฝักบัว",
    supply_points: 2,
    waste_points: 0,
    drain_points: 1,
    supply_m: 3.0,
    waste_m: 0,
    vent_m: 0,
    drain_m: 1.5,
    supply_size: "1/2",
    waste_size: "2",
    fittings: [
      { kind: "elbow_90", pipe_kind: "supply", size: "1/2", qty: 4, label: "ข้อโค้ง 90° น้ำดี 1/2\"" },
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 1, label: "วาล์ว/ก๊อกผสมฝักบัว" },
      { kind: "elbow_90", pipe_kind: "drain", size: "2", qty: 2, label: "ข้อโค้ง ท่อระบาย 2\"" },
    ],
    accessories: [
      { label: "ชุดฝักบัว (สาย + หัว)", qty: 1, unit: "ชุด" },
      { label: "ฟลอร์เดรนห้องอาบน้ำ", qty: 1, unit: "ชุด" },
    ],
  },
  bathtub: {
    label: "อ่างอาบน้ำ",
    supply_points: 2,
    waste_points: 1,
    drain_points: 1,
    supply_m: 3.5,
    waste_m: 1.5,
    vent_m: 0.5,
    drain_m: 1.0,
    supply_size: "1/2",
    waste_size: "1-1/2",
    fittings: [
      { kind: "elbow_90", pipe_kind: "supply", size: "1/2", qty: 4, label: "ข้อโค้ง 90° น้ำดี 1/2\"" },
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 2, label: "วาล์วหยุดน้ำ" },
      { kind: "trap", pipe_kind: "waste", size: "1-1/2", qty: 1, label: "แทรปอ่างอาบน้ำ" },
    ],
    accessories: [{ label: "สะดืออ่างอาบน้ำ", qty: 1, unit: "ชุด" }],
  },
  kitchen_sink: {
    label: "อ่างล้างจาน",
    supply_points: 2,
    waste_points: 1,
    drain_points: 0,
    supply_m: 2.5,
    waste_m: 1.5,
    vent_m: 0.8,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "1-1/2",
    fittings: [
      { kind: "elbow_90", pipe_kind: "supply", size: "1/2", qty: 4, label: "ข้อโค้ง 90° น้ำดี 1/2\"" },
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 2, label: "วาล์วหยุดน้ำ" },
      { kind: "trap", pipe_kind: "waste", size: "1-1/2", qty: 1, label: "แทรปอ่างล้างจาน" },
    ],
    accessories: [
      { label: "สะดืออ่างล้างจาน", qty: 1, unit: "ชุด" },
      { label: "ก๊อกซิงค์", qty: 1, unit: "ชุด" },
    ],
  },
  laundry: {
    label: "จุดเครื่องซักผ้า",
    supply_points: 1,
    waste_points: 1,
    drain_points: 0,
    supply_m: 2.0,
    waste_m: 1.5,
    vent_m: 0.5,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "1-1/2",
    fittings: [
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 1, label: "วาล์วซักผ้า" },
      { kind: "elbow_90", pipe_kind: "waste", size: "1-1/2", qty: 2, label: "ข้อโค้ง น้ำทิ้งซักผ้า" },
    ],
    accessories: [{ label: "สายน้ำเข้าเครื่องซักผ้า", qty: 1, unit: "เส้น" }],
  },
  floor_drain: {
    label: "ฟลอร์เดรน",
    supply_points: 0,
    waste_points: 0,
    drain_points: 1,
    supply_m: 0,
    waste_m: 0,
    vent_m: 0,
    drain_m: 1.5,
    supply_size: "1/2",
    waste_size: "2",
    fittings: [
      { kind: "elbow_90", pipe_kind: "drain", size: "2", qty: 1, label: "ข้อโค้ง ท่อระบาย 2\"" },
    ],
    accessories: [{ label: "ตัวฟลอร์เดรน", qty: 1, unit: "ชุด" }],
  },
  service_sink: {
    label: "อ่างบริการ / ซักล้าง",
    supply_points: 2,
    waste_points: 1,
    drain_points: 0,
    supply_m: 2.0,
    waste_m: 1.2,
    vent_m: 0.4,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "1-1/2",
    fittings: [
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 2, label: "วาล์วหยุดน้ำ" },
      { kind: "trap", pipe_kind: "waste", size: "1-1/2", qty: 1, label: "แทรป" },
    ],
    accessories: [],
  },
  urinal: {
    label: "โถปัสสาวะ",
    supply_points: 1,
    waste_points: 1,
    drain_points: 0,
    supply_m: 1.5,
    waste_m: 1.0,
    vent_m: 0.5,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "2",
    fittings: [
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 1, label: "ฟลัชวาล์ว / วาล์ว" },
      { kind: "elbow_90", pipe_kind: "waste", size: "2", qty: 1, label: "ข้อโค้ง น้ำเสีย 2\"" },
    ],
    accessories: [],
  },
  bidet: {
    label: "สายฉีดชำระ",
    supply_points: 1,
    waste_points: 1,
    drain_points: 0,
    supply_m: 1.5,
    waste_m: 1.0,
    vent_m: 0.4,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "1-1/2",
    fittings: [
      { kind: "valve", pipe_kind: "supply", size: "1/2", qty: 1, label: "วาล์วหยุดน้ำ" },
    ],
    accessories: [],
  },
  other: {
    label: "อื่น ๆ",
    supply_points: 1,
    waste_points: 0,
    drain_points: 0,
    supply_m: 1.0,
    waste_m: 0,
    vent_m: 0,
    drain_m: 0,
    supply_size: "1/2",
    waste_size: "2",
    fittings: [],
    accessories: [],
  },
};

/** แพ็กห้องสำเร็จรูป — ผู้ใช้กดครั้งเดียวได้ทั้งชุด */
export type ZonePackage = {
  kind: ZoneKind;
  label: string;
  description: string;
  fixtures: FixtureKind[];
};

export const ZONE_PACKAGES: ZonePackage[] = [
  {
    kind: "bathroom",
    label: "ห้องน้ำมาตรฐาน",
    description: "โถส้วม + อ่างล้างหน้า + ฝักบัว + ฟลอร์เดรน",
    fixtures: ["toilet", "lavatory", "shower", "floor_drain"],
  },
  {
    kind: "toilet_only",
    label: "ห้องส้วมอย่างเดียว",
    description: "โถส้วม + อ่างล้างหน้าเล็ก",
    fixtures: ["toilet", "lavatory"],
  },
  {
    kind: "kitchen",
    label: "ห้องครัว",
    description: "อ่างล้างจาน",
    fixtures: ["kitchen_sink"],
  },
  {
    kind: "laundry",
    label: "จุดซักล้าง",
    description: "จุดเครื่องซักผ้า + ฟลอร์เดรน",
    fixtures: ["laundry", "floor_drain"],
  },
  {
    kind: "service",
    label: "ห้องบริการ",
    description: "อ่างบริการ",
    fixtures: ["service_sink"],
  },
  {
    kind: "other",
    label: "โซนอื่น",
    description: "กำหนดสุขภัณฑ์เอง",
    fixtures: [],
  },
];

export function emptyZone(partial?: Partial<SanitaryZone>): SanitaryZone {
  return {
    id: uid(),
    name: "ห้องน้ำ 1",
    level_name: "",
    kind: "bathroom",
    qty_sets: "1",
    notes: "",
    fixtures: [],
    pipes: {
      supply: [emptyPipeMaterial("1/2"), emptyPipeMaterial("3/4", { enabled: false })],
      waste: [
        emptyPipeMaterial("2", { enabled: false }),
        emptyPipeMaterial("3"),
        emptyPipeMaterial("4", { enabled: false }),
      ],
      vent: [emptyPipeMaterial("1-1/2"), emptyPipeMaterial("2", { enabled: false })],
      drain: [emptyPipeMaterial("2"), emptyPipeMaterial("3", { enabled: false })],
    },
    fittings: [],
    accessories: [],
    ...partial,
  };
}

/** สร้างโซนจากแพ็กสำเร็จรูป */
export function zoneFromPackage(
  pkg: ZonePackage,
  level_name: string,
  name?: string
): SanitaryZone {
  const fixtures = pkg.fixtures.map((k) => emptyFixture(k));
  const z = emptyZone({
    name: name || pkg.label,
    level_name,
    kind: pkg.kind,
    fixtures,
  });
  return rebuildZoneDerived(z);
}

export function emptyProjectSettings(): SanitaryProjectSettings {
  return {
    default_floor_height_m: "3.00",
    levels: [],
    riser_pipes: {
      supply: [emptyPipeMaterial("3/4"), emptyPipeMaterial("1", { enabled: false })],
      waste: [emptyPipeMaterial("3"), emptyPipeMaterial("4", { enabled: false })],
      vent: [emptyPipeMaterial("2")],
    },
    riser_auto: true,
  };
}

export function emptySanitaryState(): SanitaryProjectState {
  return {
    settings: emptyProjectSettings(),
    zones: [],
  };
}

// ---------------------------------------------------------------------------
// คำนวณ
// ---------------------------------------------------------------------------

function sumFixtureMeters(fixtures: SanitaryFixtureLine[], field: "supply_m" | "waste_m" | "vent_m" | "drain_m") {
  let s = 0;
  for (const f of fixtures) {
    if (!f.enabled) continue;
    const q = Math.max(0, toNum(f.qty, 1));
    const preset = FIXTURE_PRESETS[f.kind] || FIXTURE_PRESETS.other;
    s += preset[field] * q;
  }
  return s;
}

function aggregateFittingsFromFixtures(
  fixtures: SanitaryFixtureLine[],
  sets: number
): SanitaryFittingLine[] {
  const map = new Map<string, SanitaryFittingLine>();
  for (const f of fixtures) {
    if (!f.enabled) continue;
    const fq = Math.max(0, toNum(f.qty, 1)) * sets;
    if (fq <= 0) continue;
    const preset = FIXTURE_PRESETS[f.kind] || FIXTURE_PRESETS.other;
    for (const ft of preset.fittings) {
      const key = `${ft.kind}|${ft.pipe_kind}|${ft.size}|${ft.label}`;
      const prev = map.get(key);
      const add = ft.qty * fq;
      if (prev) {
        prev.qty = String(toNum(prev.qty) + add);
      } else {
        map.set(
          key,
          emptyFittingLine({
            kind: ft.kind,
            label: ft.label,
            pipe_kind: ft.pipe_kind,
            size: ft.size,
            qty: String(add),
            qty_auto: true,
          })
        );
      }
    }
  }
  return Array.from(map.values());
}

function aggregateAccessoriesFromFixtures(
  fixtures: SanitaryFixtureLine[],
  sets: number
): SanitaryAccessoryLine[] {
  const map = new Map<string, SanitaryAccessoryLine>();
  for (const f of fixtures) {
    if (!f.enabled) continue;
    const fq = Math.max(0, toNum(f.qty, 1)) * sets;
    if (fq <= 0) continue;
    const preset = FIXTURE_PRESETS[f.kind] || FIXTURE_PRESETS.other;
    for (const a of preset.accessories) {
      const key = a.label;
      const prev = map.get(key);
      const add = a.qty * fq;
      if (prev) {
        prev.qty = String(toNum(prev.qty) + add);
      } else {
        map.set(
          key,
          emptyAccessory({
            label: a.label,
            qty: String(add),
            unit: a.unit,
            qty_auto: true,
          })
        );
      }
    }
  }
  return Array.from(map.values());
}

/**
 * สร้างความยาวท่อ auto + ข้อต่อ/อุปกรณ์จากสุขภัณฑ์
 * เก็บของที่ผู้ใช้แก้เอง (length_auto=false / qty_auto=false) ไว้
 */
export function rebuildZoneDerived(zone: SanitaryZone): SanitaryZone {
  const sets = Math.max(1, toNum(zone.qty_sets, 1));
  const supplyM = sumFixtureMeters(zone.fixtures, "supply_m") * sets;
  const wasteM = sumFixtureMeters(zone.fixtures, "waste_m") * sets;
  const ventM = sumFixtureMeters(zone.fixtures, "vent_m") * sets;
  const drainM = sumFixtureMeters(zone.fixtures, "drain_m") * sets;

  const patchPipes = (
    list: SanitaryPipeMaterial[],
    totalM: number,
    preferredSize: PipeSizeInch
  ): SanitaryPipeMaterial[] => {
    if (!list.length) {
      return [emptyPipeMaterial(preferredSize, { length_m: totalM > 0 ? totalM.toFixed(2) : "" })];
    }
    return list.map((p) => {
      if (!p.length_auto) return p;
      // ใส่ความยาวให้ขนาดหลักที่ enabled ชิ้นแรก — หรือที่ตรง preferred
      return p;
    }).map((p, idx, arr) => {
      if (!p.length_auto) return p;
      const primary =
        arr.find((x) => x.enabled && x.size === preferredSize) ||
        arr.find((x) => x.enabled) ||
        arr[0];
      if (p !== primary) {
        return { ...p, length_m: p.enabled ? p.length_m : "" };
      }
      return { ...p, length_m: totalM > 0 ? totalM.toFixed(2) : "" };
    });
  };

  // preferred sizes from first enabled fixture or defaults
  let prefSupply: PipeSizeInch = "1/2";
  let prefWaste: PipeSizeInch = "3";
  for (const f of zone.fixtures) {
    if (!f.enabled) continue;
    const pr = FIXTURE_PRESETS[f.kind];
    if (pr) {
      prefSupply = pr.supply_size;
      prefWaste = pr.waste_size;
      break;
    }
  }

  const autoFittings = aggregateFittingsFromFixtures(zone.fixtures, sets);
  const autoAcc = aggregateAccessoriesFromFixtures(zone.fixtures, sets);

  // merge fittings: คง mat/lab และจำนวนที่ผู้ใช้แก้ (qty_auto=false)
  const prevFitByKey = new Map(
    zone.fittings.map((x) => [
      `${x.kind}|${x.pipe_kind}|${x.size}|${x.label}`,
      x,
    ])
  );
  const fittings = autoFittings.map((ft) => {
    const key = `${ft.kind}|${ft.pipe_kind}|${ft.size}|${ft.label}`;
    const prev = prevFitByKey.get(key);
    if (!prev) return ft;
    return {
      ...ft,
      id: prev.id || ft.id,
      mat_id: prev.mat_id || ft.mat_id,
      lab_id: prev.lab_id || ft.lab_id,
      waste: prev.waste || ft.waste,
      qty: prev.qty_auto === false ? prev.qty : ft.qty,
      qty_auto: prev.qty_auto !== false,
      qty_override: prev.qty_override,
    };
  });
  for (const prev of zone.fittings) {
    if (prev.qty_auto !== false) continue;
    const key = `${prev.kind}|${prev.pipe_kind}|${prev.size}|${prev.label}`;
    if (!fittings.some((x) => `${x.kind}|${x.pipe_kind}|${x.size}|${x.label}` === key)) {
      fittings.push(prev);
    }
  }

  const prevAccByLabel = new Map(zone.accessories.map((x) => [x.label, x]));
  const accessories = autoAcc.map((a) => {
    const prev = prevAccByLabel.get(a.label);
    if (!prev) return a;
    return {
      ...a,
      id: prev.id || a.id,
      mat_id: prev.mat_id || a.mat_id,
      lab_id: prev.lab_id || a.lab_id,
      waste: prev.waste || a.waste,
      qty: prev.qty_auto === false ? prev.qty : a.qty,
      qty_auto: prev.qty_auto !== false,
      unit: prev.unit || a.unit,
    };
  });
  for (const prev of zone.accessories) {
    if (prev.qty_auto !== false) continue;
    if (!accessories.some((x) => x.label === prev.label)) {
      accessories.push(prev);
    }
  }

  return {
    ...zone,
    pipes: {
      supply: patchPipes(zone.pipes.supply, supplyM, prefSupply),
      waste: patchPipes(zone.pipes.waste, wasteM, prefWaste),
      vent: patchPipes(zone.pipes.vent, ventM, "1-1/2"),
      drain: patchPipes(zone.pipes.drain, drainM, "2"),
    },
    fittings,
    accessories,
  };
}

/** ความยาวท่อดิ่งต่อชนิด จากตั้งค่าชั้น */
export function calcRiserLengths(
  settings: SanitaryProjectSettings,
  zones: SanitaryZone[]
): { supply: number; waste: number; vent: number } {
  const levels = new Set(
    zones.map((z) => (z.level_name || "").trim() || "ไม่ระบุชั้น")
  );
  // ถ้ามี settings.levels ใช้ตามนั้น ไม่ครบก็ใช้ default height
  const defaultH = Math.max(0, toNum(settings.default_floor_height_m, 3));
  let supply = 0;
  let waste = 0;
  let vent = 0;

  const levelList =
    settings.levels.length > 0
      ? settings.levels
      : Array.from(levels).map(
          (level_name) =>
            ({
              level_name,
              height_m: String(defaultH),
              supply_risers: "1",
              waste_stacks: "1",
              vent_stacks: "1",
            }) satisfies SanitaryLevelSetting
        );

  for (const lv of levelList) {
    const h = Math.max(0, toNum(lv.height_m, defaultH));
    supply += h * Math.max(0, toNum(lv.supply_risers, 1));
    waste += h * Math.max(0, toNum(lv.waste_stacks, 1));
    vent += h * Math.max(0, toNum(lv.vent_stacks, 1));
  }
  return { supply, waste, vent };
}

export function applyRiserAuto(
  settings: SanitaryProjectSettings,
  zones: SanitaryZone[]
): SanitaryProjectSettings {
  if (!settings.riser_auto) return settings;
  const lens = calcRiserLengths(settings, zones);
  const patch = (
    list: SanitaryPipeMaterial[],
    total: number
  ): SanitaryPipeMaterial[] => {
    if (!list.length) return list;
    let assigned = false;
    return list.map((p) => {
      if (!p.length_auto) return p;
      if (!p.enabled) return p;
      if (assigned) return { ...p, length_m: "" };
      assigned = true;
      return { ...p, length_m: total > 0 ? total.toFixed(2) : "" };
    });
  };
  return {
    ...settings,
    riser_pipes: {
      supply: patch(settings.riser_pipes.supply, lens.supply),
      waste: patch(settings.riser_pipes.waste, lens.waste),
      vent: patch(settings.riser_pipes.vent, lens.vent),
    },
  };
}

export type SanitaryQtyLine = {
  group: SanitaryGroup;
  subgroup: string;
  level: string;
  label: string;
  unit: string;
  qty: number;
  mat_id: string;
  lab_id: string;
  zone_name?: string;
};

function pipeLen(p: SanitaryPipeMaterial): number {
  if (!p.enabled) return 0;
  if (p.qty_override != null && String(p.qty_override).trim() !== "") {
    return toNum(p.qty_override);
  }
  const waste = Math.max(1, toNum(p.waste, 1));
  return Math.max(0, toNum(p.length_m)) * waste;
}

/** รวมปริมาณทั้งโปรเจกต์สำหรับสรุป / BOQ */
export function sanitaryProjectQtys(state: SanitaryProjectState): SanitaryQtyLine[] {
  const lines: SanitaryQtyLine[] = [];
  const settings = applyRiserAuto(state.settings, state.zones);

  for (const zone of state.zones) {
    const z = rebuildZoneDerived(zone);
    const level = (z.level_name || "").trim() || "ไม่ระบุชั้น";
    const sets = Math.max(1, toNum(z.qty_sets, 1));

    for (const f of z.fixtures) {
      if (!f.enabled) continue;
      let q = Math.max(0, toNum(f.qty, 1)) * sets;
      if (f.qty_override != null && String(f.qty_override).trim() !== "") {
        q = toNum(f.qty_override);
      } else {
        q *= Math.max(1, toNum(f.waste, 1));
      }
      if (q <= 0) continue;
      lines.push({
        group: "fixture",
        subgroup: FIXTURE_PRESETS[f.kind]?.label || f.label,
        level,
        label: f.label,
        unit: "ชุด",
        qty: q,
        mat_id: f.mat_id,
        lab_id: f.lab_id,
        zone_name: z.name,
      });
    }

    const pushPipes = (
      list: SanitaryPipeMaterial[],
      group: SanitaryGroup,
      subgroup: string
    ) => {
      for (const p of list) {
        const q = pipeLen(p);
        if (q <= 0) continue;
        lines.push({
          group,
          subgroup: p.label?.trim() || `${subgroup} ${p.size}`,
          level,
          label: p.label?.trim() ? p.label : `ท่อ ${subgroup} ${p.size}`,
          unit: "ม.",
          qty: q,
          mat_id: p.mat_id,
          lab_id: p.lab_id,
          zone_name: z.name,
        });
      }
    };

    pushPipes(z.pipes.supply, "supply_pipe", "น้ำดี");
    pushPipes(z.pipes.waste, "waste_pipe", "น้ำเสีย");
    pushPipes(z.pipes.vent, "vent_pipe", "อากาศ");
    pushPipes(z.pipes.drain, "drain_pipe", "น้ำทิ้ง");

    for (const ft of z.fittings) {
      if (!ft.enabled) continue;
      let q = Math.max(0, toNum(ft.qty));
      if (ft.qty_override != null && String(ft.qty_override).trim() !== "") {
        q = toNum(ft.qty_override);
      } else {
        q *= Math.max(1, toNum(ft.waste, 1));
      }
      if (q <= 0) continue;
      lines.push({
        group: "fitting",
        subgroup: ft.label,
        level,
        label: ft.label,
        unit: "ชิ้น",
        qty: q,
        mat_id: ft.mat_id,
        lab_id: ft.lab_id,
        zone_name: z.name,
      });
    }

    for (const a of z.accessories) {
      if (!a.enabled) continue;
      let q = Math.max(0, toNum(a.qty));
      if (a.qty_override != null && String(a.qty_override).trim() !== "") {
        q = toNum(a.qty_override);
      } else {
        q *= Math.max(1, toNum(a.waste, 1));
      }
      if (q <= 0) continue;
      lines.push({
        group: "accessory",
        subgroup: a.label,
        level,
        label: a.label,
        unit: a.unit || "ชิ้น",
        qty: q,
        mat_id: a.mat_id,
        lab_id: a.lab_id,
        zone_name: z.name,
      });
    }
  }

  // ท่อดิ่งระดับโปรเจกต์
  const pushRiser = (
    list: SanitaryPipeMaterial[],
    group: SanitaryGroup,
    subgroup: string
  ) => {
    for (const p of list) {
      const q = pipeLen(p);
      if (q <= 0) continue;
      lines.push({
        group,
        subgroup: p.label?.trim() || `ดิ่ง · ${subgroup} ${p.size}`,
        level: "ท่อดิ่งรวม",
        label: p.label?.trim() ? p.label : `ท่อดิ่ง ${subgroup} ${p.size}`,
        unit: "ม.",
        qty: q,
        mat_id: p.mat_id,
        lab_id: p.lab_id,
      });
    }
  };
  pushRiser(settings.riser_pipes.supply, "supply_pipe", "น้ำดี");
  pushRiser(settings.riser_pipes.waste, "waste_pipe", "น้ำเสีย");
  pushRiser(settings.riser_pipes.vent, "vent_pipe", "อากาศ");

  return lines;
}

export const SANITARY_NAV = [
  {
    key: "zones",
    href: "zones",
    title: "ห้อง / โซน",
    desc: "เพิ่มห้องน้ำ ครัว จุดน้ำ — กรอกหลักอยู่ที่นี่",
  },
  {
    key: "risers",
    href: "risers",
    title: "ท่อดิ่ง / ความสูงชั้น",
    desc: "ความสูงชั้น · สายดิ่งน้ำดี–น้ำเสีย–อากาศ",
  },
  {
    key: "summary",
    href: "summary",
    title: "สรุปปริมาณ",
    desc: "ท่อ ข้อต่อ สุขภัณฑ์ · เข้า BOQ",
  },
] as const;

export const PIPE_KIND_LABEL: Record<SanitaryPipeKind, string> = {
  supply: "น้ำดี",
  waste: "น้ำเสีย",
  vent: "ท่ออากาศ",
  drain: "น้ำทิ้ง / ระบาย",
};

export const GROUP_LABEL: Record<SanitaryGroup, string> = {
  fixture: "สุขภัณฑ์",
  supply_pipe: "ท่อน้ำดี",
  waste_pipe: "ท่อน้ำเสีย",
  vent_pipe: "ท่ออากาศ",
  drain_pipe: "ท่อน้ำทิ้ง",
  fitting: "ข้อต่อ / อุปกรณ์ท่อ",
  accessory: "อุปกรณ์ประกอบ",
};
