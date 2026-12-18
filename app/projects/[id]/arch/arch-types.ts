/**
 * หมวดสถาปัตยกรรม — ชนิดข้อมูลร่วม
 * major ใน BOQ = "arch"
 */

export type ArchSubCategory =
  | "wall"
  | "opening"
  | "floor_ceiling"
  | "stair_arch"
  | "finish";

export type OpeningKind = "door" | "window" | "other";

/** ชิ้นส่วนประกอบของประตู/หน้าต่าง */
export type OpeningPartKey =
  | "leaf"
  | "frame"
  | "knob"
  | "hinge"
  | "handle"
  | "stopper"
  | "lintel";

export type OpeningPart = {
  key: OpeningPartKey;
  label: string;
  enabled: boolean;
  mat_id: string;
  lab_id: string;
  qty_per: string;
  note: string;
  waste: string;
};

export type OpeningItem = {
  id: string;
  kind: OpeningKind;
  symbol: string;
  name: string;
  zone: string;
  level_name: string;
  width_m: string;
  height_m: string;
  qty: string;
  qty_auto: boolean;
  notes: string;
  parts: OpeningPart[];
  qty_override?: string;
};

export type WallQtyBase =
  | "masonry_net"
  | "gross"
  | "gross_plus_beam"
  | "custom_m2"
  | "custom_m"
  | "opening_perimeter";

export type WallFinishGroup =
  | "masonry"
  | "plaster"
  | "pointing"
  | "paint"
  | "finish"
  | "other";

export type WallSide = "int" | "ext" | "any";

export type PerimeterOpts = {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
  faces: 1 | 2;
};

/** จับเซี้ยมประตู: บน+ซ้าย+ขวา × 2 หน้า */
export const DEFAULT_PERIMETER_OPTS: PerimeterOpts = {
  top: true,
  bottom: false,
  left: true,
  right: true,
  faces: 2,
};

/** จับเซี้ยมหน้าต่าง: รอบรูปเต็ม × 2 หน้า */
export const DEFAULT_WINDOW_PERIMETER_OPTS: PerimeterOpts = {
  top: true,
  bottom: true,
  left: true,
  right: true,
  faces: 2,
};

export type PerimeterScope = "panel" | "doors" | "windows" | "selected";

export type LintelSideOpts = {
  width_top: boolean;
  width_bottom: boolean;
  height_left: boolean;
  height_right: boolean;
};

/** ทับหลังรูปตัว U: บน + ซ้าย + ขวา */
export const DEFAULT_LINTEL_SIDE_OPTS: LintelSideOpts = {
  width_top: true,
  width_bottom: false,
  height_left: true,
  height_right: true,
};

export type WallFinishLine = {
  id: string;
  enabled: boolean;
  group: WallFinishGroup;
  side: WallSide;
  label: string;
  qty_base: WallQtyBase;
  beam_extra_m: string;
  custom_qty: string;
  multiplier: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  notes: string;
  qty_override?: string;
  /**
   * ระบุช่วงกว้าง/สูงเอง (ม.) — ว่าง = ใช้ฐานปริมาณปกติ
   * - กว้างอย่างเดียว → กว้าง×สูงหยาบแผง
   * - สูงอย่างเดียว → กว้างหยาบแผง×สูง
   * - ทั้งคู่ → กว้าง×สูง ที่ระบุ (ไม่ดึงหยาบ)
   */
  region_width_m?: string;
  region_height_m?: string;
  perimeter_opts?: PerimeterOpts;
  perimeter_scope?: PerimeterScope;
  perimeter_opening_ids?: string[];
};

export type WallLintelKind =
  | "opening_lintel"
  | "horizontal"
  | "vertical"
  | "grid";

/** ขอบเขตช่องเปิดสำหรับทับหลังหลายชุดในรายการเดียว */
export type LintelOpeningScope = "panel" | "doors" | "windows" | "selected";

export type WallLintelLine = {
  id: string;
  enabled: boolean;
  kind: WallLintelKind;
  label: string;
  /** ช่องเปิดเดียว (ข้อมูลเก่า) — ยังรองรับ */
  opening_id: string;
  /** หลายช่องเปิดในรายการเดียว (โหมดใหม่) */
  opening_ids?: string[];
  /** ขอบเขต: panel / doors / windows / selected */
  opening_scope?: LintelOpeningScope;
  length_m: string;
  height_m: string;
  count: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  notes: string;
  mesh_unit?: "m2" | "roll";
  mesh_m2_per_roll?: string;
  side_opts?: LintelSideOpts;
  /**
   * เอ็นนอน: หักความกว้างประตูที่แผงเลือกหักก่อ
   * (length × count − Σ กว้างประตู×จำนวนชุด) × เผื่อ
   */
  deduct_door_widths?: boolean;
};

export type WallPanel = {
  id: string;
  symbol: string;
  name: string;
  level_name: string;
  zone: string;
  area_mode:
    | "manual"
    | "from_dims"
    | "triangle_gable"
    | "triangle_lean"
    | "rect_plus_gable"
    | "rect_plus_lean";
  length_m: string;
  height_m: string;
  triangle_height_m: string;
  area_m2: string;
  opening_ids: string[];
  deduct_extra_m2: string;
  lintels: WallLintelLine[];
  finishes: WallFinishLine[];
  notes: string;
};

export const WALL_QTY_BASE_OPTIONS: { value: WallQtyBase; label: string }[] = [
  { value: "masonry_net", label: "ก่อสุทธิ (หักช่องเปิด)" },
  { value: "gross", label: "พื้นที่หยาบ" },
  { value: "gross_plus_beam", label: "หยาบ + แถบคาน" },
  { value: "custom_m2", label: "กรอก ตร.ม. เอง" },
  { value: "custom_m", label: "กรอก เมตร เอง" },
  { value: "opening_perimeter", label: "เส้นรอบช่องเปิดที่เลือก" },
];

export const WALL_FINISH_GROUP_OPTIONS: {
  value: WallFinishGroup;
  label: string;
}[] = [
  { value: "masonry", label: "งานก่อ" },
  { value: "plaster", label: "งานฉาบ" },
  { value: "pointing", label: "จับเซี้ยม" },
  { value: "paint", label: "สี / รองพื้น / น้ำยา" },
  { value: "finish", label: "ตกแต่งผนัง (กระเบื้อง ไม้ ฯลฯ)" },
  { value: "other", label: "อื่น ๆ" },
];

export function defaultWallFinishes(): WallFinishLine[] {
  return [
    {
      id: uid(),
      enabled: true,
      group: "masonry",
      side: "any",
      label: "งานก่ออิฐ",
      qty_base: "masonry_net",
      beam_extra_m: "0",
      custom_qty: "",
      multiplier: "1",
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
    },
    {
      id: uid(),
      enabled: true,
      group: "plaster",
      side: "int",
      label: "ฉาบภายใน",
      qty_base: "masonry_net",
      beam_extra_m: "0",
      custom_qty: "",
      multiplier: "1",
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
    },
    {
      id: uid(),
      enabled: false,
      group: "plaster",
      side: "ext",
      label: "ฉาบภายนอก",
      qty_base: "gross_plus_beam",
      beam_extra_m: "0.30",
      custom_qty: "",
      multiplier: "1",
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
    },
  ];
}

export function emptyWallPanel(): WallPanel {
  return {
    id: uid(),
    symbol: "W1",
    name: "ผนัง 1",
    level_name: "",
    zone: "",
    area_mode: "from_dims",
    length_m: "4",
    height_m: "2.8",
    triangle_height_m: "1.2",
    area_m2: "",
    opening_ids: [],
    deduct_extra_m2: "0",
    lintels: [],
    finishes: defaultWallFinishes(),
    notes: "",
  };
}

/** บัวพื้น / บัวฝ้า */
export type PerimeterTrimLine = {
  enabled: boolean;
  /** manual = กรอกเมตรเอง, perimeter = รอบรูป 2*(กว้าง+ยาว)*ชุด */
  mode: "manual" | "perimeter";
  length_m: string;
  mat_id: string;
  lab_id: string;
  waste: string;
};

/** โครงฝ้าเพดาน */
export type CeilingFrameLine = {
  enabled: boolean;
  /** rate = อัตราท่อนต่อตร.ม., area = ใช้พื้นที่ฝ้าตรง ๆ */
  mode: "rate" | "area";
  rate_per_m2: string;
  mat_id: string;
  lab_id: string;
  waste: string;
};

export type FloorCeilingModule = {
  id: string;
  /** ชื่อห้อง / โซน เช่น ห้องนอน 1 */
  name: string;
  room_type: string;
  level_name: string;
  kind: "floor" | "ceiling" | "both";
  area_source: "structure" | "manual" | "structure_edit";
  /** รองรับหลายชิ้นงานโครงสร้าง */
  structure_ref_ids: string[];
  /** เดี่ยว (ข้อมูลเก่า) */
  structure_ref_id: string;
  width_m: string;
  length_m: string;
  qty_sets: string;
  area_m2: string;
  /** ค่าเดิมจากโครงสร้าง (อ้างอิง) */
  orig_width_m: string;
  orig_length_m: string;
  orig_area_m2: string;
  mat_floor_id: string;
  lab_floor_id: string;
  mat_ceiling_id: string;
  lab_ceiling_id: string;
  waste_floor: string;
  waste_ceiling: string;
  skirting: PerimeterTrimLine;
  cornice: PerimeterTrimLine;
  ceiling_frame: CeilingFrameLine;
  notes: string;
};

export const ROOM_TYPE_PRESETS = [
  "ห้องนอน",
  "ห้องน้ำ",
  "ห้องรับแขก",
  "ห้องครัว",
  "โรงรถ",
  "โถง",
  "ระเบียง",
  "ห้องทำงาน",
  "อื่น ๆ",
] as const;

export function emptyPerimeterTrim(): PerimeterTrimLine {
  return {
    enabled: false,
    mode: "perimeter",
    length_m: "",
    mat_id: "",
    lab_id: "",
    waste: "1.05",
  };
}

export function emptyCeilingFrame(): CeilingFrameLine {
  return {
    enabled: false,
    mode: "rate",
    rate_per_m2: "1.2",
    mat_id: "",
    lab_id: "",
    waste: "1.05",
  };
}

export function floorCeilingAreaM2(m: FloorCeilingModule): number {
  const w = toNum(m.width_m);
  const l = toNum(m.length_m);
  const q = Math.max(1, toNum(m.qty_sets, 1));
  const fromDims = w > 0 && l > 0 ? w * l * q : 0;
  const fromArea = toNum(m.area_m2);
  // ใช้ค่าที่มากกว่าศูนย์ — ถ้ามีทั้งคู่ ใช้จากมิติ (แหล่งหลักตอนกรอก)
  if (fromDims > 0) return fromDims;
  return fromArea;
}

export function floorCeilingPerimeterM(m: FloorCeilingModule): number {
  const w = toNum(m.width_m);
  const l = toNum(m.length_m);
  const q = Math.max(1, toNum(m.qty_sets, 1));
  if (w > 0 && l > 0) return 2 * (w + l) * q;
  return 0;
}

export function floorCeilingQtys(m: FloorCeilingModule): {
  area: number;
  floor: number;
  ceiling: number;
  skirting: number;
  cornice: number;
  frame: number;
} {
  const area = floorCeilingAreaM2(m);
  const perim = floorCeilingPerimeterM(m);
  const floor =
    (m.kind === "floor" || m.kind === "both") && area > 0
      ? area * Math.max(1, toNum(m.waste_floor, 1))
      : 0;
  const ceiling =
    (m.kind === "ceiling" || m.kind === "both") && area > 0
      ? area * Math.max(1, toNum(m.waste_ceiling, 1))
      : 0;
  let skirting = 0;
  if (m.skirting?.enabled) {
    const len =
      m.skirting.mode === "perimeter"
        ? perim
        : toNum(m.skirting.length_m);
    skirting = len * Math.max(1, toNum(m.skirting.waste, 1));
  }
  let cornice = 0;
  if (m.cornice?.enabled) {
    const len =
      m.cornice.mode === "perimeter"
        ? perim
        : toNum(m.cornice.length_m);
    cornice = len * Math.max(1, toNum(m.cornice.waste, 1));
  }
  let frame = 0;
  if (m.ceiling_frame?.enabled && (m.kind === "ceiling" || m.kind === "both")) {
    const waste = Math.max(1, toNum(m.ceiling_frame.waste, 1));
    if (m.ceiling_frame.mode === "rate") {
      frame = area * toNum(m.ceiling_frame.rate_per_m2, 0) * waste;
    } else {
      frame = area * waste;
    }
  }
  return { area, floor, ceiling, skirting, cornice, frame };
}

/**
 * โหมดปริมาณผิวขั้น / ลูกตั้ง
 * - piece = นับจำนวนขั้น (ชิ้น)
 * - m2    = พื้นที่ = จำนวนขั้น × กว้าง × (ลูกนอน|ลูกตั้ง)
 */
export type StairSurfaceQtyMode = "piece" | "m2";

/** รายการงานย่อยของบันไดสถาปัตย์ (เปิด/ปิด + วัสดุ/แรง + เผื่อ) */
export type StairArchWorkLine = {
  enabled: boolean;
  mat_id: string;
  lab_id: string;
  waste: string;
  /** โหมดปริมาณ — ใช้กับ tread / riser */
  qty_mode?: StairSurfaceQtyMode;
  /** กรอกเมตรเองเมื่อไม่ใช้ auto (ราว / จมูก / บัวข้าง) */
  length_m?: string;
  length_auto?: boolean;
  qty_override?: string;
};

export type StairArchModule = {
  id: string;
  name: string;
  level_name: string;
  area_source: "structure" | "manual" | "structure_edit";
  /** อ้างอิงบันไดโครงสร้าง (project_stair_inputs.id) — รองรับหลายชุด */
  structure_ref_ids: string[];
  /** เดี่ยว (ข้อมูลเก่า) */
  structure_ref_id: string;

  /** มิติหลัก — ดึงจากโครงสร้างได้ */
  steps: string;
  width_m: string;
  going_m: string;
  riser_m: string;
  /** จำนวนช่วง (flight) จาก soft_qty โครงสร้าง */
  flight_qty: string;

  /** ชานพัก */
  land_width_m: string;
  land_length_m: string;
  land_qty: string;

  /** ค่าเดิมจากโครงสร้าง (อ้างอิง) */
  orig_steps: string;
  orig_width_m: string;
  orig_going_m: string;
  orig_riser_m: string;
  orig_land_area_m2: string;
  orig_slope_len_m: string;

  /** งานผิว — ลูกนอน / ลูกตั้ง / ชานพัก / จมูก / ราว / บัวข้าง */
  tread: StairArchWorkLine;
  riser: StairArchWorkLine;
  landing: StairArchWorkLine;
  nosing: StairArchWorkLine;
  handrail: StairArchWorkLine;
  stringer_trim: StairArchWorkLine;

  notes: string;

  // ---- ฟิลด์เก่า (ยังอ่านได้เพื่อ migrate) ----
  area_m2?: string;
  mat_tread_id?: string;
  lab_tread_id?: string;
  mat_riser_id?: string;
  lab_riser_id?: string;
  mat_handrail_id?: string;
  lab_handrail_id?: string;
  handrail_len_m?: string;
  waste?: string;
};

export function emptyStairArchWorkLine(
  partial?: Partial<StairArchWorkLine>
): StairArchWorkLine {
  return {
    enabled: false,
    mat_id: "",
    lab_id: "",
    waste: "1.05",
    qty_mode: "piece",
    length_m: "",
    length_auto: true,
    ...partial,
  };
}

export function emptyStairArchModule(): StairArchModule {
  return {
    id: uid(),
    name: "บันได 1",
    level_name: "",
    area_source: "manual",
    structure_ref_ids: [],
    structure_ref_id: "",
    steps: "",
    width_m: "1.00",
    going_m: "0.28",
    riser_m: "0.17",
    flight_qty: "1",
    land_width_m: "",
    land_length_m: "",
    land_qty: "1",
    orig_steps: "",
    orig_width_m: "",
    orig_going_m: "",
    orig_riser_m: "",
    orig_land_area_m2: "",
    orig_slope_len_m: "",
    tread: emptyStairArchWorkLine({ enabled: true, qty_mode: "piece" }),
    riser: emptyStairArchWorkLine({ enabled: true, qty_mode: "piece" }),
    landing: emptyStairArchWorkLine({ enabled: false }),
    nosing: emptyStairArchWorkLine({
      enabled: false,
      length_auto: true,
      waste: "1.05",
    }),
    handrail: emptyStairArchWorkLine({
      enabled: true,
      length_auto: true,
      waste: "1.05",
    }),
    stringer_trim: emptyStairArchWorkLine({
      enabled: false,
      length_auto: true,
      waste: "1.05",
    }),
    notes: "",
  };
}

/** รวมข้อมูลเก่า (mat_tread_id ฯลฯ) เข้าโมดูลใหม่ */
export function normalizeStairArchModule(
  raw: Partial<StairArchModule> & Record<string, unknown>
): StairArchModule {
  const base = emptyStairArchModule();
  const ids =
    Array.isArray(raw.structure_ref_ids) && raw.structure_ref_ids.length
      ? raw.structure_ref_ids.map(String)
      : raw.structure_ref_id
        ? [String(raw.structure_ref_id)]
        : [];

  const wasteLegacy = String(raw.waste ?? "1.05");

  const mergeLine = (
    key: keyof Pick<
      StairArchModule,
      "tread" | "riser" | "landing" | "nosing" | "handrail" | "stringer_trim"
    >,
    legacyMat?: string,
    legacyLab?: string,
    legacyEnabled?: boolean
  ): StairArchWorkLine => {
    const fromRaw = (raw[key] || {}) as Partial<StairArchWorkLine>;
    const def = base[key];
    return {
      ...def,
      ...fromRaw,
      mat_id: String(fromRaw.mat_id || legacyMat || ""),
      lab_id: String(fromRaw.lab_id || legacyLab || ""),
      enabled:
        fromRaw.enabled != null
          ? !!fromRaw.enabled
          : legacyEnabled != null
            ? !!legacyEnabled
            : def.enabled,
      waste: String(fromRaw.waste || wasteLegacy || def.waste),
    };
  };

  return {
    ...base,
    ...raw,
    id: String(raw.id || base.id),
    name: String(raw.name || base.name),
    level_name: String(raw.level_name || ""),
    structure_ref_ids: ids,
    structure_ref_id: ids[0] || "",
    steps: String(raw.steps ?? ""),
    width_m: String(raw.width_m ?? base.width_m),
    going_m: String(raw.going_m ?? base.going_m),
    riser_m: String(raw.riser_m ?? base.riser_m),
    flight_qty: String(raw.flight_qty ?? "1"),
    land_width_m: String(raw.land_width_m ?? ""),
    land_length_m: String(raw.land_length_m ?? ""),
    land_qty: String(raw.land_qty ?? "1"),
    orig_steps: String(raw.orig_steps ?? ""),
    orig_width_m: String(raw.orig_width_m ?? ""),
    orig_going_m: String(raw.orig_going_m ?? ""),
    orig_riser_m: String(raw.orig_riser_m ?? ""),
    orig_land_area_m2: String(raw.orig_land_area_m2 ?? ""),
    orig_slope_len_m: String(raw.orig_slope_len_m ?? ""),
    tread: mergeLine(
      "tread",
      String(raw.mat_tread_id || ""),
      String(raw.lab_tread_id || ""),
      true
    ),
    riser: mergeLine(
      "riser",
      String(raw.mat_riser_id || ""),
      String(raw.lab_riser_id || ""),
      true
    ),
    landing: mergeLine("landing"),
    nosing: mergeLine("nosing"),
    handrail: mergeLine(
      "handrail",
      String(raw.mat_handrail_id || ""),
      String(raw.lab_handrail_id || ""),
      true
    ),
    stringer_trim: mergeLine("stringer_trim"),
    notes: String(raw.notes || ""),
  };
}

/** ความยาวลาดบันได (ม.) = √(ลูกนอน² + ลูกตั้ง²) × จำนวนขั้น × จำนวนช่วง */
export function stairArchSlopeLenM(m: StairArchModule): number {
  const going = toNum(m.going_m);
  const riser = toNum(m.riser_m);
  const steps = Math.max(0, toNum(m.steps));
  const flights = Math.max(1, toNum(m.flight_qty, 1));
  if (steps <= 0) return 0;
  const one = Math.sqrt(going * going + riser * riser);
  return one * steps * flights;
}

/** พื้นที่ชานพักรวม (ตร.ม.) */
export function stairArchLandAreaM2(m: StairArchModule): number {
  const w = toNum(m.land_width_m);
  const l = toNum(m.land_length_m);
  const q = Math.max(1, toNum(m.land_qty, 1));
  if (w > 0 && l > 0) return w * l * q;
  return 0;
}

/**
 * ปริมาณงานบันไดสถาปัตย์
 * - tread / riser: ชิ้น หรือ ตร.ม. ตาม qty_mode
 * - landing: ตร.ม.
 * - nosing: ม. (กว้างขั้น × จำนวนขั้น × ช่วง) หรือกรอกเอง
 * - handrail: ม. auto = ลาด + ขอบชาน (ประมาณ) หรือกรอกเอง
 * - stringer_trim: ม. auto ≈ 2 × ลาด (สองข้าง)
 */
export function stairArchQtys(m: StairArchModule): {
  steps: number;
  flights: number;
  slope_m: number;
  land_m2: number;
  tread: number;
  tread_unit: string;
  riser: number;
  riser_unit: string;
  landing: number;
  nosing: number;
  handrail: number;
  stringer_trim: number;
} {
  const steps = Math.max(0, toNum(m.steps));
  const flights = Math.max(1, toNum(m.flight_qty, 1));
  const width = Math.max(0, toNum(m.width_m));
  const going = Math.max(0, toNum(m.going_m));
  const riserH = Math.max(0, toNum(m.riser_m));
  const slope = stairArchSlopeLenM(m);
  const land = stairArchLandAreaM2(m);
  const totalSteps = steps * flights;

  const applyOverride = (line: StairArchWorkLine, computed: number) => {
    if (line.qty_override != null && String(line.qty_override).trim() !== "") {
      return toNum(line.qty_override);
    }
    return computed;
  };

  // ลูกนอน
  let tread = 0;
  let tread_unit = "ชิ้น";
  if (m.tread?.enabled) {
    const waste = Math.max(1, toNum(m.tread.waste, 1));
    if (m.tread.qty_mode === "m2") {
      tread_unit = "ตร.ม.";
      tread = totalSteps * width * going * waste;
    } else {
      tread = totalSteps * waste;
    }
    tread = applyOverride(m.tread, tread);
  }

  // ลูกตั้ง
  let riser = 0;
  let riser_unit = "ชิ้น";
  if (m.riser?.enabled) {
    const waste = Math.max(1, toNum(m.riser.waste, 1));
    if (m.riser.qty_mode === "m2") {
      riser_unit = "ตร.ม.";
      riser = totalSteps * width * riserH * waste;
    } else {
      riser = totalSteps * waste;
    }
    riser = applyOverride(m.riser, riser);
  }

  // ผิวชานพัก
  let landing = 0;
  if (m.landing?.enabled) {
    const waste = Math.max(1, toNum(m.landing.waste, 1));
    landing = applyOverride(m.landing, land * waste);
  }

  // จมูกบันได
  let nosing = 0;
  if (m.nosing?.enabled) {
    const waste = Math.max(1, toNum(m.nosing.waste, 1));
    const autoLen = totalSteps * width;
    const len =
      m.nosing.length_auto !== false
        ? autoLen
        : toNum(m.nosing.length_m);
    nosing = applyOverride(m.nosing, len * waste);
  }

  // ราว
  let handrail = 0;
  if (m.handrail?.enabled) {
    const waste = Math.max(1, toNum(m.handrail.waste, 1));
    // ประมาณ: ลาด + ขอบยาวชานพัก × จำนวนชาน (ฝั่งเดียว)
    const landEdge = toNum(m.land_length_m) * Math.max(1, toNum(m.land_qty, 1));
    const autoLen = slope + landEdge;
    const len =
      m.handrail.length_auto !== false
        ? autoLen || toNum(m.handrail.length_m) || toNum(m.handrail_len_m)
        : toNum(m.handrail.length_m) || toNum(m.handrail_len_m);
    handrail = applyOverride(m.handrail, Math.max(0, len) * waste);
  }

  // บัว / ตกแต่งข้างบันได (สองข้างตามลาด)
  let stringer_trim = 0;
  if (m.stringer_trim?.enabled) {
    const waste = Math.max(1, toNum(m.stringer_trim.waste, 1));
    const autoLen = slope * 2;
    const len =
      m.stringer_trim.length_auto !== false
        ? autoLen
        : toNum(m.stringer_trim.length_m);
    stringer_trim = applyOverride(m.stringer_trim, Math.max(0, len) * waste);
  }

  return {
    steps: totalSteps,
    flights,
    slope_m: slope,
    land_m2: land,
    tread,
    tread_unit,
    riser,
    riser_unit,
    landing,
    nosing,
    handrail,
    stringer_trim,
  };
}

export type FinishLine = {
  id: string;
  name: string;
  level_name: string;
  unit_mode: "m2" | "m" | "piece";
  qty: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  notes: string;
  qty_override?: string;
};

export const ARCH_NAV = [
  {
    key: "opening",
    href: "openings",
    title: "ประตู · หน้าต่าง",
    desc: "ต้นทางช่องเปิด · ใช้หักพื้นที่ผนัง",
  },
  {
    key: "wall",
    href: "walls",
    title: "ผนัง",
    desc: "ก่อ · ฉาบ · ปู · ทาสี · หักช่องเปิดอัตโนมัติ",
  },
  {
    key: "floor_ceiling",
    href: "floor-ceiling",
    title: "พื้น & ฝ้าเพดาน",
    desc: "ดึงพื้นที่จากโครงสร้างหรือกรอกเอง",
  },
  {
    key: "stair_arch",
    href: "stairs",
    title: "บันได (สถาปัตย์)",
    desc: "ผิวขั้น · ราว · ดึงจากโครงสร้างได้",
  },
  {
    key: "finish",
    href: "finishes",
    title: "งานตกแต่ง",
    desc: "บัว · วงกบ · แผ่นตกแต่ง ฯลฯ",
  },
] as const;

export const DEFAULT_OPENING_PARTS: OpeningPart[] = [
  { key: "leaf", label: "บาน", enabled: true, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.00" },
  { key: "frame", label: "วงกบ", enabled: true, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.00" },
  { key: "knob", label: "ลูกบิด", enabled: false, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.00" },
  { key: "hinge", label: "บานพับ", enabled: false, mat_id: "", lab_id: "", qty_per: "3", note: "", waste: "1.00" },
  { key: "handle", label: "มือจับ", enabled: false, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.00" },
  { key: "stopper", label: "กันชน", enabled: false, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.00" },
  { key: "lintel", label: "เอ็นทับหลัง", enabled: false, mat_id: "", lab_id: "", qty_per: "1", note: "", waste: "1.05" },
];

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function toNum(v: unknown, fb = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fb;
}

export function openingSetQty(o: OpeningItem): number {
  if (o.qty_override != null && String(o.qty_override).trim() !== "") {
    return toNum(o.qty_override);
  }
  return Math.max(0, toNum(o.qty, 1));
}

export function openingAreaM2(o: OpeningItem): number {
  return toNum(o.width_m) * toNum(o.height_m) * openingSetQty(o);
}

export function sumOpeningArea(
  openings: OpeningItem[],
  level_name: string,
  zone: string
): number {
  return openings
    .filter(
      (o) =>
        (o.level_name || "") === (level_name || "") &&
        (o.zone || "").trim() === (zone || "").trim()
    )
    .reduce((s, o) => s + openingAreaM2(o), 0);
}


/** กว้าง × สูงอ้างอิงของแผง (โหมดระบุช่วงผิว) */
export function panelRefDims(panel: WallPanel): { width: number; height: number } {
  const width = toNum(panel.length_m);
  let height = toNum(panel.height_m);
  // ถ้าเป็น manual และมีพื้นที่ แต่สูงว่าง — ประมาณสูงจากพื้นที่/กว้าง
  if (panel.area_mode === "manual" && height <= 0 && width > 0) {
    height = toNum(panel.area_m2) / width;
  }
  return { width, height };
}

/** พื้นที่หยาบของแผง — มีฟังก์ชันนี้เพียงตัวเดียว */
export function wallGrossArea(panel: WallPanel): number {
  const w = toNum(panel.length_m);
  const h = toNum(panel.height_m);
  const th = toNum(panel.triangle_height_m);

  switch (panel.area_mode) {
    case "manual":
      return toNum(panel.area_m2);
    case "from_dims":
      return w * h;
    case "triangle_gable":
    case "triangle_lean":
      return (w * h) / 2;
    case "rect_plus_gable":
    case "rect_plus_lean":
      return w * h + (w * th) / 2;
    default:
      return w * h;
  }
}

export function openingLintelLengthM(
  o: OpeningItem,
  opts?: Partial<LintelSideOpts> | null
): number {
  const raw = { ...(opts || {}) } as Partial<LintelSideOpts> & {
    width?: boolean;
  };
  const side: LintelSideOpts = {
    ...DEFAULT_LINTEL_SIDE_OPTS,
    ...raw,
    width_top:
      raw.width_top != null
        ? !!raw.width_top
        : raw.width != null
          ? !!raw.width
          : DEFAULT_LINTEL_SIDE_OPTS.width_top,
    width_bottom:
      raw.width_bottom != null
        ? !!raw.width_bottom
        : DEFAULT_LINTEL_SIDE_OPTS.width_bottom,
  };
  const w = toNum(o.width_m);
  const h = toNum(o.height_m);
  let len = 0;
  if (side.width_top) len += w;
  if (side.width_bottom) len += w;
  if (side.height_left) len += h;
  if (side.height_right) len += h;
  return len;
}

export function selectedOpeningsArea(
  openings: OpeningItem[],
  openingIds: string[]
): number {
  const set = new Set(openingIds);
  return openings
    .filter((o) => set.has(o.id))
    .reduce((s, o) => s + openingAreaM2(o), 0);
}

export function resolvePerimeterOpeningIds(
  panelOpeningIds: string[],
  openings: OpeningItem[],
  scope: PerimeterScope | undefined,
  selectedIds: string[] | undefined
): string[] {
  const panelSet = new Set(panelOpeningIds || []);
  const onPanel = openings.filter((o) => panelSet.has(o.id));
  const s = scope || "panel";
  if (s === "selected") {
    const sel = new Set(selectedIds || []);
    return onPanel.filter((o) => sel.has(o.id)).map((o) => o.id);
  }
  if (s === "doors")
    return onPanel.filter((o) => o.kind === "door").map((o) => o.id);
  if (s === "windows")
    return onPanel
      .filter((o) => o.kind === "window" || o.kind === "other")
      .map((o) => o.id);
  return onPanel.map((o) => o.id);
}


/** ช่องเปิดที่ใช้คิดทับหลัง (รองรับหลายชุด + ข้อมูลเก่า opening_id) */

/** ความกว้างรวมของประตูที่แผงเลือก (ม.) = Σ กว้าง × จำนวนชุด */
export function selectedDoorsWidthM(
  openings: OpeningItem[],
  panelOpeningIds: string[]
): number {
  const set = new Set(panelOpeningIds || []);
  return openings
    .filter((o) => set.has(o.id) && o.kind === "door")
    .reduce((s, o) => s + toNum(o.width_m) * openingSetQty(o), 0);
}

export function resolveLintelOpeningIds(
  panelOpeningIds: string[],
  openings: OpeningItem[],
  line: Pick<WallLintelLine, "opening_id" | "opening_ids" | "opening_scope">
): string[] {
  const panelSet = new Set(panelOpeningIds || []);
  const onPanel = openings.filter((o) => panelSet.has(o.id));
  const scope = line.opening_scope;

  if (scope === "doors")
    return onPanel.filter((o) => o.kind === "door").map((o) => o.id);
  if (scope === "windows")
    return onPanel
      .filter((o) => o.kind === "window" || o.kind === "other")
      .map((o) => o.id);
  if (scope === "panel") return onPanel.map((o) => o.id);
  if (scope === "selected" || (line.opening_ids && line.opening_ids.length > 0)) {
    const sel = new Set(line.opening_ids || []);
    if (sel.size > 0)
      return onPanel.filter((o) => sel.has(o.id)).map((o) => o.id);
  }
  // ข้อมูลเก่า: ช่องเดียว
  if (line.opening_id && panelSet.has(line.opening_id)) return [line.opening_id];
  if (line.opening_id)
    return openings.some((o) => o.id === line.opening_id) ? [line.opening_id] : [];
  return [];
}

/** ความยาวทับหลังรวมจากหลายช่อง (ม. ก่อนเผื่อ) */
export function openingLintelsTotalLengthM(
  openings: OpeningItem[],
  openingIds: string[],
  opts?: Partial<LintelSideOpts> | null
): number {
  const set = new Set(openingIds);
  return openings
    .filter((o) => set.has(o.id))
    .reduce(
      (s, o) => s + openingLintelLengthM(o, opts) * openingSetQty(o),
      0
    );
}

export function selectedOpeningsPerimeter(
  openings: OpeningItem[],
  openingIds: string[],
  opts?: Partial<PerimeterOpts> | null
): number {
  const set = new Set(openingIds);
  return openings
    .filter((o) => set.has(o.id))
    .reduce((s, o) => {
      const w = toNum(o.width_m);
      const h = toNum(o.height_m);
      const q = openingSetQty(o);

      const base: PerimeterOpts =
        opts != null
          ? { ...DEFAULT_PERIMETER_OPTS, ...opts }
          : o.kind === "door"
            ? { ...DEFAULT_PERIMETER_OPTS }
            : { ...DEFAULT_WINDOW_PERIMETER_OPTS };

      let oneFace = 0;
      if (base.top) oneFace += w;
      if (base.bottom) oneFace += w;
      if (base.left) oneFace += h;
      if (base.right) oneFace += h;
      const faces = base.faces === 1 ? 1 : 2;
      return s + oneFace * faces * q;
    }, 0);
}

export function wallNetArea(
  panel: WallPanel,
  openings: OpeningItem[]
): number {
  const gross = wallGrossArea(panel);
  const open = selectedOpeningsArea(openings, panel.opening_ids || []);
  const extra = toNum(panel.deduct_extra_m2);
  return Math.max(0, gross - open - extra);
}

export function wallFinishQty(
  line: WallFinishLine,
  panel: WallPanel,
  openings: OpeningItem[]
): { qty: number; unit: string } {
  if (!line.enabled) return { qty: 0, unit: "ตร.ม." };

  const gross = wallGrossArea(panel);
  const net = wallNetArea(panel, openings);
  const mult = Math.max(0, toNum(line.multiplier, 1));
  const waste = Math.max(1, toNum(line.waste, 1));

  let raw = 0;
  let unit = "ตร.ม.";

  // โหมดระบุกว้าง/สูงเอง — มีค่าอย่างน้อยหนึ่งช่อง (ไม่ใช้กับเส้นเมตร/กรอกเมตร)
  const rwStr = line.region_width_m != null ? String(line.region_width_m).trim() : "";
  const rhStr = line.region_height_m != null ? String(line.region_height_m).trim() : "";
  const hasRegionW = rwStr !== "";
  const hasRegionH = rhStr !== "";
  const useRegion =
    (hasRegionW || hasRegionH) &&
    line.qty_base !== "opening_perimeter" &&
    line.qty_base !== "custom_m";

  if (useRegion) {
    const ref = panelRefDims(panel);
    const rw = toNum(rwStr);
    const rh = toNum(rhStr);
    if (hasRegionW && hasRegionH) {
      raw = rw * rh;
    } else if (hasRegionW) {
      raw = rw * ref.height;
    } else {
      raw = ref.width * rh;
    }
    if (line.qty_override != null && String(line.qty_override).trim() !== "") {
      return { qty: toNum(line.qty_override), unit: "ตร.ม." };
    }
    return { qty: Math.max(0, raw * mult * waste), unit: "ตร.ม." };
  }

  switch (line.qty_base) {
    case "masonry_net":
      raw = net;
      break;
    case "gross":
      raw = gross;
      break;
    case "gross_plus_beam": {
      const extraH = toNum(line.beam_extra_m);
      const len = toNum(panel.length_m);
      const withBeam = gross + len * extraH;
      const open = selectedOpeningsArea(openings, panel.opening_ids || []);
      const extraDeduct = toNum(panel.deduct_extra_m2);
      raw = Math.max(0, withBeam - open - extraDeduct);
      break;
    }
    case "custom_m2":
      raw = toNum(line.custom_qty);
      break;
    case "custom_m":
      raw = toNum(line.custom_qty);
      unit = "ม.";
      break;
    case "opening_perimeter": {
      const ids = resolvePerimeterOpeningIds(
        panel.opening_ids || [],
        openings,
        line.perimeter_scope,
        line.perimeter_opening_ids
      );
      raw = selectedOpeningsPerimeter(openings, ids, line.perimeter_opts);
      unit = "ม.";
      break;
    }
    default:
      raw = net;
  }

  if (line.qty_override != null && String(line.qty_override).trim() !== "") {
    return { qty: toNum(line.qty_override), unit };
  }

  return { qty: Math.max(0, raw * mult * waste), unit };
}


/** ปริมาณเอ็น/ทับหลังหนึ่งบรรทัด */
export function wallLintelQty(
  l: WallLintelLine,
  panel: WallPanel,
  openings: OpeningItem[]
): { qty: number; unit: string; m2?: number; rolls?: number } {
  if (!l.enabled) return { qty: 0, unit: "ม." };
  const waste = Math.max(1, toNum(l.waste, 1));
  const count = Math.max(0, toNum(l.count, 1));

  if (l.kind === "grid") {
    const m2 = wallNetArea(panel, openings) * waste;
    const perRoll = toNum(l.mesh_m2_per_roll, 0);
    if (l.mesh_unit === "roll" && perRoll > 0) {
      const rolls = m2 / perRoll;
      return { qty: rolls, unit: "ม้วน", m2, rolls };
    }
    return {
      qty: m2,
      unit: "ตร.ม.",
      m2,
      rolls: perRoll > 0 ? m2 / perRoll : undefined,
    };
  }

  if (l.kind === "vertical") {
    return { qty: toNum(l.height_m) * count * waste, unit: "ม." };
  }

  if (l.kind === "opening_lintel") {
    const ids = resolveLintelOpeningIds(panel.opening_ids || [], openings, l);
    if (ids.length > 0) {
      const total = openingLintelsTotalLengthM(openings, ids, l.side_opts);
      return { qty: Math.max(0, total * count * waste), unit: "ม." };
    }
  }

  if (l.kind === "horizontal") {
    let raw = toNum(l.length_m) * count;
    if (l.deduct_door_widths) {
      raw = raw - selectedDoorsWidthM(openings, panel.opening_ids || []);
    }
    return { qty: Math.max(0, raw * waste), unit: "ม." };
  }

  return { qty: toNum(l.length_m) * count * waste, unit: "ม." };
}
