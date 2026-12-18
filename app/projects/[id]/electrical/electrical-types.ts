/**
 * หมวดงานไฟฟ้า — ชนิดข้อมูล + preset + คำนวณปริมาณ
 * major ใน BOQ = "electrical"
 *
 * หลักการเดียวกับสุขาภิบาล:
 * - ผู้ใช้กรอก: ชั้น · ห้อง/โซน · จุดไฟฟ้า · ความสูงชั้น
 * - ระบบประมาณ: ความยาวท่อร้อยสาย · สายไฟ · อุปกรณ์
 * - วัสดุ/ราคา จาก master_items
 */

export type ElectricalRunKind = "conduit" | "cable" | "tray";

export type ElectricalGroup =
  | "fixture"
  | "point"
  | "conduit"
  | "cable"
  | "fitting"
  | "accessory"
  | "panel";

export type ElectricalFixtureKind =
  | "light_ceiling"
  | "light_wall"
  | "downlight"
  | "outlet_duplex"
  | "outlet_waterproof"
  | "switch_1way"
  | "switch_2way"
  | "switch_dimmer"
  | "fan"
  | "ac_point"
  | "water_heater_point"
  | "doorbell"
  | "tv_data"
  | "other";

export type ZoneKind =
  | "bedroom"
  | "living"
  | "bathroom"
  | "kitchen"
  | "hallway"
  | "outdoor"
  | "utility"
  | "other";

export type ElectricalPointLine = {
  id: string;
  enabled: boolean;
  kind: ElectricalFixtureKind;
  label: string;
  qty: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  notes?: string;
  qty_override?: string;
};

/** ท่อร้อยสาย / ราง */
export type ElectricalConduitLine = {
  enabled: boolean;
  /** ชื่อ เช่น PVC 1/2", EMT 3/4" */
  size: string;
  label?: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  length_m: string;
  length_auto: boolean;
  qty_override?: string;
};

/** สายไฟ */
export type ElectricalCableLine = {
  enabled: boolean;
  /** เช่น VAF 2×1.5, THW 2.5 mm² */
  size: string;
  label?: string;
  mat_id: string;
  lab_id: string;
  waste: string;
  length_m: string;
  length_auto: boolean;
  qty_override?: string;
};

export type ElectricalFittingLine = {
  id: string;
  enabled: boolean;
  label: string;
  /** ผูกกับท่อ/สาย */
  run_kind: ElectricalRunKind;
  size: string;
  mat_id: string;
  lab_id: string;
  qty: string;
  qty_auto: boolean;
  waste: string;
  qty_override?: string;
};

export type ElectricalAccessoryLine = {
  id: string;
  enabled: boolean;
  label: string;
  mat_id: string;
  lab_id: string;
  qty: string;
  unit: string;
  waste: string;
  qty_auto: boolean;
  qty_override?: string;
};

export type ElectricalZone = {
  id: string;
  name: string;
  level_name: string;
  kind: ZoneKind;
  qty_sets: string;
  notes: string;
  points: ElectricalPointLine[];
  conduits: ElectricalConduitLine[];
  cables: ElectricalCableLine[];
  fittings: ElectricalFittingLine[];
  accessories: ElectricalAccessoryLine[];
};

export type ElectricalLevelSetting = {
  level_name: string;
  height_m: string;
  /** จำนวนเส้นท่อดิ่งหลัก */
  conduit_risers: string;
  /** จำนวนวงจรสายดิ่งโดยประมาณ */
  cable_risers: string;
};

export type ElectricalProjectSettings = {
  default_floor_height_m: string;
  levels: ElectricalLevelSetting[];
  riser_conduits: ElectricalConduitLine[];
  riser_cables: ElectricalCableLine[];
  riser_auto: boolean;
  /** ตู้ consumer / เมน */
  panels: ElectricalAccessoryLine[];
};

export type ElectricalProjectState = {
  settings: ElectricalProjectSettings;
  zones: ElectricalZone[];
};

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function toNum(v: unknown, fb = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fb;
}

export function emptyConduit(
  size = 'PVC 1/2"',
  partial?: Partial<ElectricalConduitLine>
): ElectricalConduitLine {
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

export function emptyCable(
  size = "VAF 2×1.5",
  partial?: Partial<ElectricalCableLine>
): ElectricalCableLine {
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

export function emptyFitting(
  partial?: Partial<ElectricalFittingLine>
): ElectricalFittingLine {
  return {
    id: uid(),
    enabled: true,
    label: "กล่องพักสาย",
    run_kind: "conduit",
    size: "",
    mat_id: "",
    lab_id: "",
    qty: "1",
    qty_auto: true,
    waste: "1.05",
    ...partial,
  };
}

export function emptyAccessory(
  partial?: Partial<ElectricalAccessoryLine>
): ElectricalAccessoryLine {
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

export type PointPreset = {
  label: string;
  /** ความยาวท่อในห้องต่อจุด (ม.) */
  conduit_m: number;
  /** ความยาวสายต่อจุด (ม.) — มักยาวกว่าท่อเล็กน้อย */
  cable_m: number;
  conduit_size: string;
  cable_size: string;
  fittings: { label: string; qty: number; size: string }[];
  accessories: { label: string; qty: number; unit: string }[];
};

export const POINT_PRESETS: Record<ElectricalFixtureKind, PointPreset> = {
  light_ceiling: {
    label: "โคมไฟเพดาน",
    conduit_m: 4,
    cable_m: 5,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [
      { label: "กล่องพัก/กล่องโคม", qty: 1, size: '1/2"' },
      { label: "ข้อโค้งท่อ", qty: 2, size: '1/2"' },
    ],
    accessories: [{ label: "ขั้ว/แพลตฟอร์มโคม", qty: 1, unit: "ชุด" }],
  },
  light_wall: {
    label: "โคมไฟผนัง",
    conduit_m: 3,
    cable_m: 4,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [{ label: "กล่องผนัง", qty: 1, size: '1/2"' }],
    accessories: [],
  },
  downlight: {
    label: "ดาวน์ไลท์",
    conduit_m: 3.5,
    cable_m: 4.5,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [{ label: "กล่อง/ขั้วดาวน์ไลท์", qty: 1, size: '1/2"' }],
    accessories: [],
  },
  outlet_duplex: {
    label: "ปลั๊กคู่",
    conduit_m: 3,
    cable_m: 4,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×2.5",
    fittings: [{ label: "กล่องปลั๊ก", qty: 1, size: '1/2"' }],
    accessories: [{ label: "หน้ากากปลั๊ก", qty: 1, unit: "ชุด" }],
  },
  outlet_waterproof: {
    label: "ปลั๊กกันน้ำ",
    conduit_m: 4,
    cable_m: 5,
    conduit_size: 'PVC 3/4"',
    cable_size: "VAF 2×2.5",
    fittings: [{ label: "กล่องกันน้ำ", qty: 1, size: '3/4"' }],
    accessories: [],
  },
  switch_1way: {
    label: "สวิตช์ 1 ทาง",
    conduit_m: 2.5,
    cable_m: 3.5,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [{ label: "กล่องสวิตช์", qty: 1, size: '1/2"' }],
    accessories: [{ label: "หน้ากากสวิตช์", qty: 1, unit: "ชุด" }],
  },
  switch_2way: {
    label: "สวิตช์ 2 ทาง",
    conduit_m: 5,
    cable_m: 6,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 3×1.5",
    fittings: [{ label: "กล่องสวิตช์", qty: 2, size: '1/2"' }],
    accessories: [{ label: "หน้ากากสวิตช์", qty: 2, unit: "ชุด" }],
  },
  switch_dimmer: {
    label: "สวิตช์ดิมเมอร์",
    conduit_m: 2.5,
    cable_m: 3.5,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [{ label: "กล่องสวิตช์", qty: 1, size: '1/2"' }],
    accessories: [],
  },
  fan: {
    label: "จุดพัดลม",
    conduit_m: 4,
    cable_m: 5,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [{ label: "กล่องพักพัดลม", qty: 1, size: '1/2"' }],
    accessories: [],
  },
  ac_point: {
    label: "จุดแอร์",
    conduit_m: 6,
    cable_m: 8,
    conduit_size: 'PVC 3/4"',
    cable_size: "THW 4 mm²",
    fittings: [{ label: "กล่องพักแอร์", qty: 1, size: '3/4"' }],
    accessories: [{ label: "เบรกเกอร์แอร์ (ถ้าแยก)", qty: 1, unit: "ชุด" }],
  },
  water_heater_point: {
    label: "จุดเครื่องทำน้ำอุ่น",
    conduit_m: 5,
    cable_m: 6,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×2.5",
    fittings: [{ label: "กล่องปลั๊ก/จุดต่อ", qty: 1, size: '1/2"' }],
    accessories: [],
  },
  doorbell: {
    label: "กริ่ง / อินเตอร์คอม",
    conduit_m: 8,
    cable_m: 10,
    conduit_size: 'PVC 1/2"',
    cable_size: "สายกริ่ง",
    fittings: [],
    accessories: [],
  },
  tv_data: {
    label: "จุดทีวี / เน็ต",
    conduit_m: 5,
    cable_m: 6,
    conduit_size: 'PVC 1/2"',
    cable_size: "สาย Coax / LAN",
    fittings: [{ label: "กล่อง outlet data", qty: 1, size: '1/2"' }],
    accessories: [{ label: "หน้ากาก TV/Data", qty: 1, unit: "ชุด" }],
  },
  other: {
    label: "อื่น ๆ",
    conduit_m: 3,
    cable_m: 4,
    conduit_size: 'PVC 1/2"',
    cable_size: "VAF 2×1.5",
    fittings: [],
    accessories: [],
  },
};

export function emptyPoint(
  kind: ElectricalFixtureKind,
  partial?: Partial<ElectricalPointLine>
): ElectricalPointLine {
  const preset = POINT_PRESETS[kind];
  return {
    id: uid(),
    enabled: true,
    kind,
    label: preset.label,
    qty: "1",
    mat_id: "",
    lab_id: "",
    waste: "1.00",
    ...partial,
  };
}

export type ZonePackage = {
  kind: ZoneKind;
  label: string;
  description: string;
  points: ElectricalFixtureKind[];
};

export const ZONE_PACKAGES: ZonePackage[] = [
  {
    kind: "bedroom",
    label: "ห้องนอน",
    description: "โคม + ดาวน์ไลท์ + ปลั๊ก + สวิตช์",
    points: ["light_ceiling", "downlight", "outlet_duplex", "switch_1way"],
  },
  {
    kind: "living",
    label: "ห้องนั่งเล่น",
    description: "โคม + ปลั๊ก + สวิตช์ + จุดทีวี",
    points: [
      "light_ceiling",
      "outlet_duplex",
      "switch_1way",
      "tv_data",
      "fan",
    ],
  },
  {
    kind: "bathroom",
    label: "ห้องน้ำ",
    description: "โคมผนัง + ปลั๊กกันน้ำ + สวิตช์",
    points: ["light_wall", "outlet_waterproof", "switch_1way"],
  },
  {
    kind: "kitchen",
    label: "ห้องครัว",
    description: "โคม + ปลั๊กหลายจุด + สวิตช์",
    points: ["light_ceiling", "outlet_duplex", "outlet_duplex", "switch_1way"],
  },
  {
    kind: "hallway",
    label: "ทางเดิน / บันได",
    description: "โคม + สวิตช์ 2 ทาง",
    points: ["light_ceiling", "switch_2way"],
  },
  {
    kind: "outdoor",
    label: "ภายนอก",
    description: "โคมผนัง + ปลั๊กกันน้ำ",
    points: ["light_wall", "outlet_waterproof"],
  },
  {
    kind: "utility",
    label: "ห้องซัก / เก็บของ",
    description: "โคม + ปลั๊ก",
    points: ["light_ceiling", "outlet_duplex", "switch_1way"],
  },
  {
    kind: "other",
    label: "โซนอื่น",
    description: "กำหนดจุดเอง",
    points: [],
  },
];

export function emptyZone(partial?: Partial<ElectricalZone>): ElectricalZone {
  return {
    id: uid(),
    name: "ห้อง 1",
    level_name: "",
    kind: "bedroom",
    qty_sets: "1",
    notes: "",
    points: [],
    conduits: [emptyConduit('PVC 1/2"'), emptyConduit('PVC 3/4"', { enabled: false })],
    cables: [
      emptyCable("VAF 2×1.5"),
      emptyCable("VAF 2×2.5", { enabled: false }),
    ],
    fittings: [],
    accessories: [],
    ...partial,
  };
}

export function zoneFromPackage(
  pkg: ZonePackage,
  level_name: string,
  name?: string
): ElectricalZone {
  const points = pkg.points.map((k) => emptyPoint(k));
  const z = emptyZone({
    name: name || pkg.label,
    level_name,
    kind: pkg.kind,
    points,
  });
  return rebuildZoneDerived(z);
}

export function emptyProjectSettings(): ElectricalProjectSettings {
  return {
    default_floor_height_m: "3.00",
    levels: [],
    riser_conduits: [emptyConduit('PVC 1"'), emptyConduit('PVC 3/4"', { enabled: false })],
    riser_cables: [
      emptyCable("VAF 2×2.5"),
      emptyCable("THW 4 mm²", { enabled: false }),
    ],
    riser_auto: true,
    panels: [
      emptyAccessory({
        label: "ตู้ consumer / เมน",
        qty: "1",
        unit: "ชุด",
        qty_auto: false,
      }),
    ],
  };
}

export function emptyElectricalState(): ElectricalProjectState {
  return { settings: emptyProjectSettings(), zones: [] };
}

function sumPointMeters(
  points: ElectricalPointLine[],
  field: "conduit_m" | "cable_m"
) {
  let s = 0;
  for (const f of points) {
    if (!f.enabled) continue;
    const q = Math.max(0, toNum(f.qty, 1));
    const preset = POINT_PRESETS[f.kind] || POINT_PRESETS.other;
    s += preset[field] * q;
  }
  return s;
}

function aggregateFittings(
  points: ElectricalPointLine[],
  sets: number
): ElectricalFittingLine[] {
  const map = new Map<string, ElectricalFittingLine>();
  for (const f of points) {
    if (!f.enabled) continue;
    const fq = Math.max(0, toNum(f.qty, 1)) * sets;
    if (fq <= 0) continue;
    const preset = POINT_PRESETS[f.kind] || POINT_PRESETS.other;
    for (const ft of preset.fittings) {
      const key = `${ft.label}|${ft.size}`;
      const prev = map.get(key);
      const add = ft.qty * fq;
      if (prev) prev.qty = String(toNum(prev.qty) + add);
      else
        map.set(
          key,
          emptyFitting({
            label: ft.label,
            size: ft.size,
            qty: String(add),
            qty_auto: true,
          })
        );
    }
  }
  return Array.from(map.values());
}

function aggregateAccessories(
  points: ElectricalPointLine[],
  sets: number
): ElectricalAccessoryLine[] {
  const map = new Map<string, ElectricalAccessoryLine>();
  for (const f of points) {
    if (!f.enabled) continue;
    const fq = Math.max(0, toNum(f.qty, 1)) * sets;
    if (fq <= 0) continue;
    const preset = POINT_PRESETS[f.kind] || POINT_PRESETS.other;
    for (const a of preset.accessories) {
      const prev = map.get(a.label);
      const add = a.qty * fq;
      if (prev) prev.qty = String(toNum(prev.qty) + add);
      else
        map.set(
          a.label,
          emptyAccessory({
            label: a.label,
            qty: String(add),
            unit: a.unit,
            qty_auto: true,
          })
        );
    }
  }
  return Array.from(map.values());
}

function patchLengthList<
  T extends { enabled: boolean; length_m: string; length_auto: boolean },
>(list: T[], totalM: number): T[] {
  if (!list.length) return list;
  let assigned = false;
  return list.map((p) => {
    if (!p.length_auto || !p.enabled) return p;
    if (assigned) return { ...p, length_m: p.length_m };
    assigned = true;
    return { ...p, length_m: totalM > 0 ? totalM.toFixed(2) : "" };
  });
}

export function rebuildZoneDerived(zone: ElectricalZone): ElectricalZone {
  const sets = Math.max(1, toNum(zone.qty_sets, 1));
  const conduitM = sumPointMeters(zone.points, "conduit_m") * sets;
  const cableM = sumPointMeters(zone.points, "cable_m") * sets;

  const autoFit = aggregateFittings(zone.points, sets);
  const autoAcc = aggregateAccessories(zone.points, sets);

  const prevFit = new Map(
    zone.fittings.map((x) => [`${x.label}|${x.size}`, x])
  );
  const fittings = autoFit.map((ft) => {
    const prev = prevFit.get(`${ft.label}|${ft.size}`);
    if (!prev) return ft;
    return {
      ...ft,
      id: prev.id || ft.id,
      mat_id: prev.mat_id || ft.mat_id,
      lab_id: prev.lab_id || ft.lab_id,
      waste: prev.waste || ft.waste,
      qty: prev.qty_auto === false ? prev.qty : ft.qty,
      qty_auto: prev.qty_auto !== false,
    };
  });
  for (const prev of zone.fittings) {
    if (prev.qty_auto !== false) continue;
    if (!fittings.some((x) => x.label === prev.label && x.size === prev.size))
      fittings.push(prev);
  }

  const prevAcc = new Map(zone.accessories.map((x) => [x.label, x]));
  const accessories = autoAcc.map((a) => {
    const prev = prevAcc.get(a.label);
    if (!prev) return a;
    return {
      ...a,
      id: prev.id || a.id,
      mat_id: prev.mat_id || a.mat_id,
      lab_id: prev.lab_id || a.lab_id,
      waste: prev.waste || a.waste,
      unit: prev.unit || a.unit,
      qty: prev.qty_auto === false ? prev.qty : a.qty,
      qty_auto: prev.qty_auto !== false,
    };
  });
  for (const prev of zone.accessories) {
    if (prev.qty_auto !== false) continue;
    if (!accessories.some((x) => x.label === prev.label)) accessories.push(prev);
  }

  return {
    ...zone,
    conduits: patchLengthList(zone.conduits, conduitM),
    cables: patchLengthList(zone.cables, cableM),
    fittings,
    accessories,
  };
}

export function calcRiserLengths(
  settings: ElectricalProjectSettings,
  zones: ElectricalZone[]
) {
  const defaultH = Math.max(0, toNum(settings.default_floor_height_m, 3));
  const levelNames = new Set(
    zones.map((z) => (z.level_name || "").trim() || "ไม่ระบุชั้น")
  );
  const levelList =
    settings.levels.length > 0
      ? settings.levels
      : Array.from(levelNames).map((level_name) => ({
          level_name,
          height_m: String(defaultH),
          conduit_risers: "1",
          cable_risers: "2",
        }));

  let conduit = 0;
  let cable = 0;
  for (const lv of levelList) {
    const h = Math.max(0, toNum(lv.height_m, defaultH));
    conduit += h * Math.max(0, toNum(lv.conduit_risers, 1));
    cable += h * Math.max(0, toNum(lv.cable_risers, 2));
  }
  return { conduit, cable };
}

export function applyRiserAuto(
  settings: ElectricalProjectSettings,
  zones: ElectricalZone[]
): ElectricalProjectSettings {
  if (!settings.riser_auto) return settings;
  const lens = calcRiserLengths(settings, zones);
  return {
    ...settings,
    riser_conduits: patchLengthList(settings.riser_conduits, lens.conduit),
    riser_cables: patchLengthList(settings.riser_cables, lens.cable),
  };
}

export type ElectricalQtyLine = {
  group: ElectricalGroup;
  subgroup: string;
  level: string;
  label: string;
  unit: string;
  qty: number;
  mat_id: string;
  lab_id: string;
  zone_name?: string;
};

function runLen(p: {
  enabled: boolean;
  length_m: string;
  waste: string;
  qty_override?: string;
}) {
  if (!p.enabled) return 0;
  if (p.qty_override != null && String(p.qty_override).trim() !== "")
    return toNum(p.qty_override);
  return Math.max(0, toNum(p.length_m)) * Math.max(1, toNum(p.waste, 1));
}

export function electricalProjectQtys(
  state: ElectricalProjectState
): ElectricalQtyLine[] {
  const lines: ElectricalQtyLine[] = [];
  const settings = applyRiserAuto(state.settings, state.zones);

  for (const zone of state.zones) {
    const z = rebuildZoneDerived(zone);
    const level = (z.level_name || "").trim() || "ไม่ระบุชั้น";
    const sets = Math.max(1, toNum(z.qty_sets, 1));

    for (const f of z.points) {
      if (!f.enabled) continue;
      let q = Math.max(0, toNum(f.qty, 1)) * sets;
      if (f.qty_override != null && String(f.qty_override).trim() !== "")
        q = toNum(f.qty_override);
      else q *= Math.max(1, toNum(f.waste, 1));
      if (q <= 0) continue;
      lines.push({
        group: "point",
        subgroup: POINT_PRESETS[f.kind]?.label || f.label,
        level,
        label: f.label,
        unit: "จุด",
        qty: q,
        mat_id: f.mat_id,
        lab_id: f.lab_id,
        zone_name: z.name,
      });
    }

    for (const c of z.conduits) {
      const q = runLen(c);
      if (q <= 0) continue;
      const name = c.label?.trim() || c.size;
      lines.push({
        group: "conduit",
        subgroup: name,
        level,
        label: `ท่อร้อยสาย ${name}`,
        unit: "ม.",
        qty: q,
        mat_id: c.mat_id,
        lab_id: c.lab_id,
        zone_name: z.name,
      });
    }
    for (const c of z.cables) {
      const q = runLen(c);
      if (q <= 0) continue;
      const name = c.label?.trim() || c.size;
      lines.push({
        group: "cable",
        subgroup: name,
        level,
        label: `สาย ${name}`,
        unit: "ม.",
        qty: q,
        mat_id: c.mat_id,
        lab_id: c.lab_id,
        zone_name: z.name,
      });
    }
    for (const ft of z.fittings) {
      if (!ft.enabled) continue;
      let q = Math.max(0, toNum(ft.qty));
      if (ft.qty_override != null && String(ft.qty_override).trim() !== "")
        q = toNum(ft.qty_override);
      else q *= Math.max(1, toNum(ft.waste, 1));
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
      if (a.qty_override != null && String(a.qty_override).trim() !== "")
        q = toNum(a.qty_override);
      else q *= Math.max(1, toNum(a.waste, 1));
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

  for (const c of settings.riser_conduits) {
    const q = runLen(c);
    if (q <= 0) continue;
    const name = c.label?.trim() || c.size;
    lines.push({
      group: "conduit",
      subgroup: `ดิ่ง · ${name}`,
      level: "ท่อ/สายดิ่งรวม",
      label: `ท่อดิ่ง ${name}`,
      unit: "ม.",
      qty: q,
      mat_id: c.mat_id,
      lab_id: c.lab_id,
    });
  }
  for (const c of settings.riser_cables) {
    const q = runLen(c);
    if (q <= 0) continue;
    const name = c.label?.trim() || c.size;
    lines.push({
      group: "cable",
      subgroup: `ดิ่ง · ${name}`,
      level: "ท่อ/สายดิ่งรวม",
      label: `สายดิ่ง ${name}`,
      unit: "ม.",
      qty: q,
      mat_id: c.mat_id,
      lab_id: c.lab_id,
    });
  }
  for (const a of settings.panels || []) {
    if (!a.enabled) continue;
    const q =
      a.qty_override != null && String(a.qty_override).trim() !== ""
        ? toNum(a.qty_override)
        : Math.max(0, toNum(a.qty)) * Math.max(1, toNum(a.waste, 1));
    if (q <= 0) continue;
    lines.push({
      group: "panel",
      subgroup: a.label,
      level: "ระบบรวม",
      label: a.label,
      unit: a.unit || "ชุด",
      qty: q,
      mat_id: a.mat_id,
      lab_id: a.lab_id,
    });
  }

  return lines;
}

export const GROUP_LABEL: Record<ElectricalGroup, string> = {
  fixture: "โคม / อุปกรณ์",
  point: "จุดไฟฟ้า",
  conduit: "ท่อร้อยสาย",
  cable: "สายไฟฟ้า",
  fitting: "กล่อง / ข้อต่อท่อ",
  accessory: "อุปกรณ์ประกอบ",
  panel: "ตู้ / เมน",
};

export const ELECTRICAL_NAV = [
  { key: "zones", title: "ห้อง / โซน", desc: "จุดไฟ ปลั๊ก สวิตช์ — กรอกหลัก" },
  { key: "risers", title: "ท่อ–สายดิ่ง / ชั้น", desc: "ความสูงชั้น · เส้นดิ่ง" },
  { key: "summary", title: "สรุปปริมาณ", desc: "ราคา · เข้า BOQ" },
] as const;
