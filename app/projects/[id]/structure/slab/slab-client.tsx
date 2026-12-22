/**
 * slab-client.with-report.tsx
 * สำเนาที่เพิ่ม UI Report แบบ footing (แก้จำนวน + บันทึก BOQ)
 * ใช้แทน slab-client.tsx เดิม + ต้องใช้ ReportByLevel.enhanced.tsx
 * import path ยังชี้ @/components/report/ReportByLevel — ให้ copy ไฟล์ enhanced ไปทับ path นั้น
 */
"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import MasterSelect from "@/components/MasterSelect";
import { filterMaster } from "@/lib/masterFilter";
import CheckResultTable from "@/components/check/CheckResultTable";
import ReportByLevel from "@/components/report/ReportByLevel";
import SlabDiagram from "@/components/slab/SlabDiagram";


type Tab = "add" | "check" | "report";

type ElementRow = {
  id: string;
  name: string;
  category: string | null;
  sort_order: number | null;
};

type MasterOpt = {
  id: string;
  name: string;
  code?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  standard_length?: number | null; // ← เพิ่ม
  item_type?: string | null;
  category?: string | null;
  sub_category?: string | null;
  default_waste?: number | null;
};

type StandardOpt = {
  id: string;
  code: string;
  name: string;
  category: string;
  input_unit: string;
  material_unit_price?: number | null;
  labor_unit_price?: number | null;
};

type SlabForm = {
  symbol: string;
  slab_type: string;
  level_name: string;
  mark_name: string;
  short_span_m: string;
  long_span_m: string;
  thickness_m: string;
  qty: string;
  note: string;

  use_concrete: boolean;
  concrete_mat_id: string;
  concrete_lab_id: string;

  use_form_side: boolean;
  form_side_mat_id: string;
  form_side_lab_id: string;
  form_side_height_m: string;
  form_side_use_width: boolean;
  form_side_use_length: boolean;
  form_side_count_w: string;
  form_side_count_l: string;

  use_form_bottom: boolean;
  form_bottom_mat_id: string;
  form_bottom_lab_id: string;

  use_prop: boolean;
  prop_mat_id: string;
  prop_lab_id: string;
  prop_per_m2: string;

  use_cleat: boolean;
  cleat_mat_id: string;
  cleat_lab_id: string;
  cleat_per_m2: string;

  use_joist: boolean;
  joist_mat_id: string;
  joist_lab_id: string;
  joist_per_m2: string;

  use_nail: boolean;
  nail_mat_id: string;

  use_sand: boolean;
  sand_mat_id: string;
  sand_lab_id: string;
  sand_thick_m: string;

  use_fill: boolean;
  fill_mat_id: string;
  fill_lab_id: string;
  fill_thick_m: string;

  use_moisture: boolean;
  moisture_mat_id: string;
  moisture_lab_id: string;

  use_topping: boolean;
  topping_mat_id: string;
  topping_lab_id: string;
  topping_thick_m: string;

  use_precast: boolean;
  precast_mat_id: string;
  precast_lab_id: string;
  precast_width_m: string;
  precast_use_width: boolean;
  precast_use_length: boolean;

  use_bearing_bar: boolean;
  bearing_bar_mat_id: string;
  bearing_bar_lab_id: string;
  bearing_bar_use_width: boolean;
  bearing_bar_use_length: boolean;
  bearing_bar_height_m: string;
  bearing_bar_points: string;

   use_mesh: boolean;
  mesh_mat_id: string;
  mesh_lab_id: string;

  // ===== เหล็กเสริม =====
  use_rebar_labor: boolean;
  rebar_labor_id: string;

  use_bot_w: boolean;
  bot_w_mat_id: string;
  bot_w_spacing_m: string;
  bot_w_hook_m: string;
  bot_w_cover_m: string;

  use_bot_l: boolean;
  bot_l_mat_id: string;
  bot_l_spacing_m: string;
  bot_l_hook_m: string;
  bot_l_cover_m: string;

  use_top_w: boolean;
  top_w_mat_id: string;
  top_w_spacing_m: string;
  top_w_hook_m: string;
  top_w_cover_m: string;
  top_w_angle: boolean;
  top_w_angle_m: string;

  use_top_l: boolean;
  top_l_mat_id: string;
  top_l_spacing_m: string;
  top_l_hook_m: string;
  top_l_cover_m: string;
  top_l_angle: boolean;
  top_l_angle_m: string;

  top_w_len_auto: boolean;
top_w_bar_len_m: string;
top_l_len_auto: boolean;
top_l_bar_len_m: string;

  use_wire: boolean;
  wire_mat_id: string;

  bot_w_len_auto: boolean;
bot_w_bar_len_m: string;
bot_l_len_auto: boolean;
bot_l_bar_len_m: string;

  // ===== คอม้า =====
  use_alt_top_w: boolean;
  alt_top_w_mat_id: string;
  alt_top_w_spacing_m: string;
  alt_top_w_hook_m: string;
  alt_top_w_cover_m: string;
  alt_top_w_angle: boolean;
  alt_top_w_angle_m: string;

  use_alt_top_l: boolean;
  alt_top_l_mat_id: string;
  alt_top_l_spacing_m: string;
  alt_top_l_hook_m: string;
  alt_top_l_cover_m: string;
  alt_top_l_angle: boolean;
  alt_top_l_angle_m: string;

  use_alt_bot_w: boolean;
  alt_bot_w_mat_id: string;
  alt_bot_w_spacing_m: string;
  alt_bot_w_hook_m: string;
  alt_bot_w_cover_m: string;
  alt_bot_w_angle: boolean;
  alt_bot_w_angle_m: string;

  use_alt_bot_l: boolean;
  alt_bot_l_mat_id: string;
  alt_bot_l_spacing_m: string;
  alt_bot_l_hook_m: string;
  alt_bot_l_cover_m: string;
  alt_bot_l_angle: boolean;
  alt_bot_l_angle_m: string;
  // ===== จบคอม้า =====
  // ===== จบเหล็กเสริม =====
    // ===== เหล็กพิเศษ =====
  use_sp_top_w: boolean;
  sp_top_w_mat_id: string;
  sp_top_w_spacing_m: string;
  sp_top_w_hook_m: string;
  sp_top_w_cover_m: string;
  sp_top_w_angle: boolean;
  sp_top_w_angle_m: string;
  sp_top_w_len_auto: boolean;
  sp_top_w_bar_len_m: string;

  use_sp_top_l: boolean;
  sp_top_l_mat_id: string;
  sp_top_l_spacing_m: string;
  sp_top_l_hook_m: string;
  sp_top_l_cover_m: string;
  sp_top_l_angle: boolean;
  sp_top_l_angle_m: string;
  sp_top_l_len_auto: boolean;
  sp_top_l_bar_len_m: string;

  use_sp_bot_w: boolean;
  sp_bot_w_mat_id: string;
  sp_bot_w_spacing_m: string;
  sp_bot_w_hook_m: string;
  sp_bot_w_cover_m: string;
  sp_bot_w_angle: boolean;
  sp_bot_w_angle_m: string;
  sp_bot_w_len_auto: boolean;
  sp_bot_w_bar_len_m: string;

  use_sp_bot_l: boolean;
  sp_bot_l_mat_id: string;
  sp_bot_l_spacing_m: string;
  sp_bot_l_hook_m: string;
  sp_bot_l_cover_m: string;
  sp_bot_l_angle: boolean;
  sp_bot_l_angle_m: string;
  sp_bot_l_len_auto: boolean;
  sp_bot_l_bar_len_m: string;
  // ===== จบเหล็กพิเศษ =====

  concrete_mode: "manual" | "standard";
  concrete_standard_id: string;

  formwork_mode: "manual" | "standard";
  formwork_standard_id: string;
};

type ResultRow = {
  item_name: string;
  item_type: string;
  unit: string;
  quantity_raw: number;
  unit_price: number;
  amount_raw: number;
  group_name: string;
  source_key: string;
  item_code?: string | null;
  item_id?: string | null;
  waste_factor?: number; // 0.05 = 5%
};

const SLAB_TYPES = [
  { value: "slab_one_way", label: "เหล็กล่าง" },
  { value: "slab_two_way", label: "เหล็กบนและเหล็กล่าง" },
  { value: "extra_koma", label: "เหล็กเสริมพิเศษและเหล็กคอม้า" },
  { value: "extra_bottom", label: "เหล็กเสริมพิเศษและเหล็กล่าง" },
  { value: "gs", label: "พื้นบนดิน" },
  { value: "ps", label: "พื้นคอนกรีตอัดแรงสำเร็จรูป" },
];

const LEVELS = [
  "ชั้นที่ 1 ( Ground floor level )",
  "ชั้นที่ 2 ( Ground level, 2nd floor )",
  "ชั้นที่ 3 ( Ground level, 3rd floor )",
  "ชั้นที่ 4 ( Ground level, 4th floor )",
  "ชั้นที่ 5 ( Ground level, 5th floor )",
  "ชั้น หลังคา ( Roof level )",
];

const emptyForm = (): SlabForm => ({
  symbol: "",
  slab_type: "slab_two_way",
  level_name: LEVELS[0],
  mark_name: "",
  short_span_m: "",
  long_span_m: "",
  thickness_m: "",
  qty: "1",
  note: "",

  use_concrete: true,
  concrete_mat_id: "",
  concrete_lab_id: "",

  use_form_side: false,
  form_side_mat_id: "",
  form_side_lab_id: "",
  form_side_height_m: "",
  form_side_use_width: true,
  form_side_use_length: true,
  form_side_count_w: "2",
  form_side_count_l: "2",

  use_form_bottom: false,
  form_bottom_mat_id: "",
  form_bottom_lab_id: "",

  use_prop: false,
  prop_mat_id: "",
  prop_lab_id: "",
  prop_per_m2: "",

  use_cleat: false,
  cleat_mat_id: "",
  cleat_lab_id: "",
  cleat_per_m2: "",

  use_joist: false,
  joist_mat_id: "",
  joist_lab_id: "",
  joist_per_m2: "",

  use_nail: false,
  nail_mat_id: "",

  use_sand: false,
  sand_mat_id: "",
  sand_lab_id: "",
  sand_thick_m: "",

  use_fill: false,
  fill_mat_id: "",
  fill_lab_id: "",
  fill_thick_m: "",

  use_moisture: false,
  moisture_mat_id: "",
  moisture_lab_id: "",

  use_topping: false,
  topping_mat_id: "",
  topping_lab_id: "",
  topping_thick_m: "",

  use_precast: false,
  precast_mat_id: "",
  precast_lab_id: "",
  precast_width_m: "",
  precast_use_width: true,
  precast_use_length: false,

  use_bearing_bar: false,
  bearing_bar_mat_id: "",
  bearing_bar_lab_id: "",
  bearing_bar_use_width: false,
  bearing_bar_use_length: true,
  bearing_bar_height_m: "",
  bearing_bar_points: "1",

    use_mesh: false,
  mesh_mat_id: "",
  mesh_lab_id: "",

  // ===== เหล็กเสริม =====
  use_rebar_labor: false,
  rebar_labor_id: "",

  use_bot_w: false,
  bot_w_mat_id: "",
  bot_w_spacing_m: "0.20",
  bot_w_hook_m: "0",
  bot_w_cover_m: "0.02",

  use_bot_l: false,
  bot_l_mat_id: "",
  bot_l_spacing_m: "0.20",
  bot_l_hook_m: "0",
  bot_l_cover_m: "0.02",

  use_top_w: false,
  top_w_mat_id: "",
  top_w_spacing_m: "0.20",
  top_w_hook_m: "0",
  top_w_cover_m: "0.02",
  top_w_angle: false,
  top_w_angle_m: "0",

  use_top_l: false,
  top_l_mat_id: "",
  top_l_spacing_m: "0.20",
  top_l_hook_m: "0",
  top_l_cover_m: "0.02",
  top_l_angle: false,
  top_l_angle_m: "0",

  
top_w_len_auto: true,
top_w_bar_len_m: "",
top_l_len_auto: true,
top_l_bar_len_m: "",

  use_wire: false,
  wire_mat_id: "",

  bot_w_len_auto: true,
bot_w_bar_len_m: "",
bot_l_len_auto: true,
bot_l_bar_len_m: "",
  // ===== จบเหล็กเสริม =====

    use_alt_top_w: false,
  alt_top_w_mat_id: "",
  alt_top_w_spacing_m: "0.20",
  alt_top_w_hook_m: "0",
  alt_top_w_cover_m: "0.02",
  alt_top_w_angle: false,
  alt_top_w_angle_m: "0",

  use_alt_top_l: false,
  alt_top_l_mat_id: "",
  alt_top_l_spacing_m: "0.20",
  alt_top_l_hook_m: "0",
  alt_top_l_cover_m: "0.02",
  alt_top_l_angle: false,
  alt_top_l_angle_m: "0",

  use_alt_bot_w: false,
  alt_bot_w_mat_id: "",
  alt_bot_w_spacing_m: "0.20",
  alt_bot_w_hook_m: "0",
  alt_bot_w_cover_m: "0.02",
  alt_bot_w_angle: false,
  alt_bot_w_angle_m: "0",

  use_alt_bot_l: false,
  alt_bot_l_mat_id: "",
  alt_bot_l_spacing_m: "0.20",
  alt_bot_l_hook_m: "0",
  alt_bot_l_cover_m: "0.02",
  alt_bot_l_angle: false,
  alt_bot_l_angle_m: "0",

    use_sp_top_w: false,
  sp_top_w_mat_id: "",
  sp_top_w_spacing_m: "0.20",
  sp_top_w_hook_m: "0",
  sp_top_w_cover_m: "0.02",
  sp_top_w_angle: false,
  sp_top_w_angle_m: "0",
  sp_top_w_len_auto: true,
  sp_top_w_bar_len_m: "",

  use_sp_top_l: false,
  sp_top_l_mat_id: "",
  sp_top_l_spacing_m: "0.20",
  sp_top_l_hook_m: "0",
  sp_top_l_cover_m: "0.02",
  sp_top_l_angle: false,
  sp_top_l_angle_m: "0",
  sp_top_l_len_auto: true,
  sp_top_l_bar_len_m: "",

  use_sp_bot_w: false,
  sp_bot_w_mat_id: "",
  sp_bot_w_spacing_m: "0.20",
  sp_bot_w_hook_m: "0",
  sp_bot_w_cover_m: "0.02",
  sp_bot_w_angle: false,
  sp_bot_w_angle_m: "0",
  sp_bot_w_len_auto: true,
  sp_bot_w_bar_len_m: "",

  use_sp_bot_l: false,
  sp_bot_l_mat_id: "",
  sp_bot_l_spacing_m: "0.20",
  sp_bot_l_hook_m: "0",
  sp_bot_l_cover_m: "0.02",
  sp_bot_l_angle: false,
  sp_bot_l_angle_m: "0",
  sp_bot_l_len_auto: true,
  sp_bot_l_bar_len_m: "",

  concrete_mode: "manual",
  concrete_standard_id: "",
  formwork_mode: "manual",
  formwork_standard_id: "",
});

const toNum = (v: string | number | null | undefined) => {
  const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
};

 function Section({
  title,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-slate-700 bg-slate-950/40 p-3 space-y-3">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={!!enabled}
          onChange={(e) => onToggle(e.target.checked)}
        />
        {title}
      </label>
      {!!enabled && <div className="space-y-3">{children}</div>}
    </div>
  );
}

  function RebarStat({
  count,
  barLen,
  meters,
}: {
  count: number;
  barLen: number;
  meters: number;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-700 bg-slate-950/60 p-2 text-xs text-slate-200">
      <div>
        <div className="text-slate-400">จำนวน/ชุด</div>
        <div className="font-medium tabular-nums">
          {count.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
        </div>
      </div>
      <div>
        <div className="text-slate-400">ความยาว/เส้น (ม.)</div>
        <div className="font-medium tabular-nums">
          {barLen.toLocaleString("th-TH", { maximumFractionDigits: 3 })}
        </div>
      </div>
      <div>
        <div className="text-slate-400">รวมยาว (ม.)</div>
        <div className="font-medium tabular-nums">
          {meters.toLocaleString("th-TH", { maximumFractionDigits: 3 })}
        </div>
      </div>
    </div>
  );
}

export default function SlabClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [projectName, setProjectName] = useState("");
  const [tab, setTab] = useState<Tab>("add");
  const [loading, setLoading] = useState(true);

  const [elements, setElements] = useState<ElementRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<SlabForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const [masterItems, setMasterItems] = useState<MasterOpt[]>([]);
  const [standards, setStandards] = useState<StandardOpt[]>([]);

  const [reportAsBar, setReportAsBar] = useState(false);
    const [cloneFromName, setCloneFromName] = useState<string | null>(null);



  /** วัสดุ: material หรือไม่ระบุประเภท · ค่าแรง: labor เท่านั้น
   *  (คลังบริษัทบางรายการ item_type ว่าง — ต้องไม่ตัดทิ้ง)
   */
  const filterItems = (type: "material" | "labor") =>
    masterItems.filter((m) => {
      const t = (m.item_type || "").trim().toLowerCase();
      if (type === "labor") return t === "labor";
      return t !== "labor";
    });

  /**
   * รายการแนะนำตามหมวดอยู่บน · ตามด้วยรายการอื่นทั้งหมด (รวมคลังบริษัท)
   * ไม่ใช้ withFallback แบบ "ว่างถึงค่อยโชว์ทั้งหมด"
   */
  const mergePreferred = (preferred: MasterOpt[], all: MasterOpt[]) => {
    const seen = new Set(preferred.map((x) => x.id));
    return [...preferred, ...all.filter((x) => !seen.has(x.id))];
  };

  const allMat = useMemo(() => filterItems("material"), [masterItems]);
  const allLab = useMemo(() => filterItems("labor"), [masterItems]);

  const optsConcreteMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["คอนกรีต"]), allMat),
    [masterItems, allMat]
  );
  const optsConcreteLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["คอนกรีต"]), allLab),
    [masterItems, allLab]
  );

  const optsFormMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ไม้แบบ"]), allMat),
    [masterItems, allMat]
  );
  const optsFormLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["ไม้แบบ"]), allLab),
    [masterItems, allLab]
  );
  // ค้ำยัน ตุ๊กตา
  const optsPropMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ไม้แบบ"]), allMat),
    [masterItems, allMat]
  );
  const optsPropLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["ไม้แบบ"]), allLab),
    [masterItems, allLab]
  );
  // คร่าว ไม้คร่าว
  const optsCleatMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ไม้แบบ"]), allMat),
    [masterItems, allMat]
  );
  const optsCleatLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["ไม้แบบ"]), allLab),
    [masterItems, allLab]
  );
  // ตง
  const optsJoistMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ไม้แบบ"]), allMat),
    [masterItems, allMat]
  );
  const optsJoistLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["ไม้แบบ"]), allLab),
    [masterItems, allLab]
  );
  // ตะปู
  const optsNailMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ลวด,ตะปู"]), allMat),
    [masterItems, allMat]
  );
  // ทราย
  const optsSandMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["งานดินและปรับระดับ"]), allMat),
    [masterItems, allMat]
  );
  const optsSandLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["งานดินและปรับระดับ"]), allLab),
    [masterItems, allLab]
  );
  // ดินถม
  const optsFillMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["งานดินและปรับระดับ"]), allMat),
    [masterItems, allMat]
  );
  const optsFillLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["งานดินและปรับระดับ"]), allLab),
    [masterItems, allLab]
  );
  // พลาสติกกันชื้น
  const optsMoistureMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["งานดินและปรับระดับ"]), allMat),
    [masterItems, allMat]
  );
  const optsMoistureLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["งานดินและปรับระดับ"]), allLab),
    [masterItems, allLab]
  );
  // คอนกรีต topping
  const optsToppingMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["คอนกรีต"]), allMat),
    [masterItems, allMat]
  );
  const optsToppingLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["คอนกรีต"]), allLab),
    [masterItems, allLab]
  );

  const optsPrecastMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["แผ่นพื้นสำเร็จรูป"]), allMat),
    [masterItems, allMat]
  );
  const optsPrecastLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["แผ่นพื้นสำเร็จรูป"]), allLab),
    [masterItems, allLab]
  );
  // เหล็ก Bearing bar
  const optsBarMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["แผ่นพื้นสำเร็จรูป"]), allMat),
    [masterItems, allMat]
  );
  const optsBarLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["แผ่นพื้นสำเร็จรูป"]), allLab),
    [masterItems, allLab]
  );
  // ตะแกรงไวเมช
  const optsMeshMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["เหล็กเส้น"]), allMat),
    [masterItems, allMat]
  );
  const optsMeshLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["เหล็กเส้น"]), allLab),
    [masterItems, allLab]
  );

  // ===== เหล็กเสริม =====
  const optsRebarMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["เหล็กเส้น"]), allMat),
    [masterItems, allMat]
  );
  const optsRebarLab = useMemo(
    () => mergePreferred(filterMaster(masterItems, "labor", ["เหล็กเส้น"]), allLab),
    [masterItems, allLab]
  );
  const optsWireMat = useMemo(
    () => mergePreferred(filterMaster(masterItems, "material", ["ลวด,ตะปู"]), allMat),
    [masterItems, allMat]
  );
  // ===== จบชุดกรอง =====

const stdConcrete = useMemo(
  () =>
    standards.filter((s) => {
      const t = `${s.category} ${s.name}`.toLowerCase();
      return t.includes("คอนกรีต") || t.includes("concrete");
    }),
  [standards]
);

const stdFormwork = useMemo(
  () =>
    standards.filter((s) => {
      const t = `${s.category} ${s.name}`.toLowerCase();
      return t.includes("ไม้แบบ") || t.includes("แบบ");
    }),
  [standards]
);


  const [checkElementId, setCheckElementId] = useState("");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
    const [reportRows, setReportRows] = useState<
    {
      level_name: string;
      item_name: string;
      unit: string;
      quantity: number;
      amount_mat: number;
      amount_lab: number;
      item_id?: string | null;
      item_code?: string | null;
      item_type?: string | null;
      unit_price?: number | null;
      quantity_raw?: number;
      quantity_with_waste?: number;
      amount_raw?: number;
      amount_with_waste?: number;
    }[]
  >([]);
  const [reportWaste, setReportWaste] = useState(true);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [savingReport, setSavingReport] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);

  const patch = (p: Partial<SlabForm>) =>
    setForm((prev) => ({ ...prev, ...p }));

    const ก = toNum(form.short_span_m);
  const ย = toNum(form.long_span_m);
  const จQty = parseInt(form.qty, 10) || 1;
  const น = toNum(form.thickness_m);

  const calcAlt = (
    dir: "w" | "l",
    sp: number,
    hk: number,
    cv: number,
    ang: number
  ) => {
    const spacing = sp || 0.2;
    const n = (dir === "w" ? ย : ก) / spacing + 1;
    const nAlt = n / 2;
    const nStr = n / 2;
    const h = Math.max(น - 2 * cv, 0);
    const span = dir === "w" ? ก : ย;
    const A1 = Math.max(span - 2 * h, 0);
    const A2 = 2 * h * Math.SQRT2; // 2 ด้านเอียง 45°
    const lenAlt = A1 + A2 + hk + ang;
    const lenStr = Math.max(span - 2 * cv + hk, 0);
    return {
      nAlt,
      nStr,
      lenAlt,
      lenStr,
      metersAlt: lenAlt * nAlt * จQty,
      metersStr: lenStr * nStr * จQty,
    };
  };

    const rebarPreview = {
    bot_w: (() => {
      const sp = toNum(form.bot_w_spacing_m) || 0.2;
      const hk = toNum(form.bot_w_hook_m);
      const cv = toNum(form.bot_w_cover_m);
      const count = ย / sp + 1;
      const autoLen = ก - 2 * cv + hk;
      return { count, autoLen };
    })(),
    bot_l: (() => {
      const sp = toNum(form.bot_l_spacing_m) || 0.2;
      const hk = toNum(form.bot_l_hook_m);
      const cv = toNum(form.bot_l_cover_m);
      const count = ก / sp + 1;
      const autoLen = ย - 2 * cv + hk;
      return { count, autoLen };
    })(),
    top_w: (() => {
      const sp = toNum(form.top_w_spacing_m) || 0.2;
      const hk = toNum(form.top_w_hook_m);
      const cv = toNum(form.top_w_cover_m);
      const ang = form.top_w_angle ? toNum(form.top_w_angle_m) : 0;
      const count = ย / sp + 1;
      const autoLen = ก - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
    top_l: (() => {
      const sp = toNum(form.top_l_spacing_m) || 0.2;
      const hk = toNum(form.top_l_hook_m);
      const cv = toNum(form.top_l_cover_m);
      const ang = form.top_l_angle ? toNum(form.top_l_angle_m) : 0;
      const count = ก / sp + 1;
      const autoLen = ย - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
        sp_top_w: (() => {
      const sp = toNum(form.sp_top_w_spacing_m) || 0.2;
      const hk = toNum(form.sp_top_w_hook_m);
      const cv = toNum(form.sp_top_w_cover_m);
      const ang = form.sp_top_w_angle ? toNum(form.sp_top_w_angle_m) : 0;
      const count = ย / sp + 1;
      const autoLen = ก - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
    sp_top_l: (() => {
      const sp = toNum(form.sp_top_l_spacing_m) || 0.2;
      const hk = toNum(form.sp_top_l_hook_m);
      const cv = toNum(form.sp_top_l_cover_m);
      const ang = form.sp_top_l_angle ? toNum(form.sp_top_l_angle_m) : 0;
      const count = ก / sp + 1;
      const autoLen = ย - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
    sp_bot_w: (() => {
      const sp = toNum(form.sp_bot_w_spacing_m) || 0.2;
      const hk = toNum(form.sp_bot_w_hook_m);
      const cv = toNum(form.sp_bot_w_cover_m);
      const ang = form.sp_bot_w_angle ? toNum(form.sp_bot_w_angle_m) : 0;
      const count = ย / sp + 1;
      const autoLen = ก - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
    sp_bot_l: (() => {
      const sp = toNum(form.sp_bot_l_spacing_m) || 0.2;
      const hk = toNum(form.sp_bot_l_hook_m);
      const cv = toNum(form.sp_bot_l_cover_m);
      const ang = form.sp_bot_l_angle ? toNum(form.sp_bot_l_angle_m) : 0;
      const count = ก / sp + 1;
      const autoLen = ย - 2 * cv + hk + ang;
      return { count, autoLen };
    })(),
  };

  useEffect(() => {
    const sync = (
      auto: boolean,
      autoLen: number,
      current: string,
      key:
        | "bot_w_bar_len_m"
        | "bot_l_bar_len_m"
        | "top_w_bar_len_m"
        | "top_l_bar_len_m"
    ) => {
      if (!auto) return;
      const v = String(Number(autoLen.toFixed(4)));
      if (current !== v) {
        setForm((prev) => ({ ...prev, [key]: v }));
      }
    };

    sync(
      form.bot_w_len_auto,
      rebarPreview.bot_w.autoLen,
      form.bot_w_bar_len_m,
      "bot_w_bar_len_m"
    );
    sync(
      form.bot_l_len_auto,
      rebarPreview.bot_l.autoLen,
      form.bot_l_bar_len_m,
      "bot_l_bar_len_m"
    );
    sync(
      form.top_w_len_auto,
      rebarPreview.top_w.autoLen,
      form.top_w_bar_len_m,
      "top_w_bar_len_m"
    );
    sync(
      form.top_l_len_auto,
      rebarPreview.top_l.autoLen,
      form.top_l_bar_len_m,
      "top_l_bar_len_m"
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    form.bot_w_len_auto,
    form.bot_l_len_auto,
    form.top_w_len_auto,
    form.top_l_len_auto,
    form.short_span_m,
    form.long_span_m,
    form.qty,
    form.bot_w_spacing_m,
    form.bot_w_hook_m,
    form.bot_w_cover_m,
    form.bot_l_spacing_m,
    form.bot_l_hook_m,
    form.bot_l_cover_m,
    form.top_w_spacing_m,
    form.top_w_hook_m,
    form.top_w_cover_m,
    form.top_w_angle,
    form.top_w_angle_m,
    form.top_l_spacing_m,
    form.top_l_hook_m,
    form.top_l_cover_m,
    form.top_l_angle,
    form.top_l_angle_m,
  ]);

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: project } = await supabase
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .single();
      setProjectName(project?.name || "");

      await Promise.all([loadElements(), loadMaster(), loadStandards()]);
      setLoading(false);
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, router]);

  
  const loadMaster = async () => {
    const supabase = createClient();

    const { data: project } = await supabase
      .from("projects")
      .select("organization_id")
      .eq("id", projectId)
      .single();

    const orgId = project?.organization_id as string | null | undefined;
    if (!orgId) {
      setMasterItems([]);
      return;
    }

    const { data } = await supabase
      .from("master_items")
      .select(
        "id, name, code, unit, unit_price, unit_weight, standard_length, item_type, is_active, category, sub_category, default_waste"
      )
      .eq("is_active", true)
      .eq("scope", "org")
      .eq("organization_id", orgId)
      .order("name");

    setMasterItems((data as MasterOpt[]) || []);
  };

  // TODO เฟสถัดไป: org มาตรฐาน
  const loadStandards = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("master_standards")
      .select(
        "id, code, name, category, input_unit, material_unit_price, labor_unit_price, is_active"
      )
      .eq("is_active", true)
      .order("name");
    setStandards((data as StandardOpt[]) || []);
  };
  
  const loadElements = async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("project_structure_elements")
      .select("id, name, category, sort_order")
      .eq("project_id", projectId)
      .eq("category", "slab")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      console.error(error);
      alert("โหลดรายการไม่สำเร็จ: " + error.message);
      return;
    }
    setElements(data || []);
  };

  const loadInput = async (elementId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("project_slab_inputs")
      .select("*")
      .eq("element_id", elementId)
      .maybeSingle();

    if (error) {
      console.error(error);
      return;
    }
    if (!data) {
      setForm(emptyForm());
      return;
    }

    const s = (v: unknown, fallback = "") =>
      v === null || v === undefined ? fallback : String(v);

    setForm({
      ...emptyForm(),
      symbol: data.symbol || "",
      slab_type: data.slab_type || "slab",
      level_name: data.level_name || LEVELS[0],
      mark_name: data.mark_name || "",
      short_span_m: s(data.short_span_m),
      long_span_m: s(data.long_span_m),
      thickness_m: s(data.thickness_m),
      qty: s(data.qty, "1"),
      note: data.note || "",

      use_concrete: data.use_concrete ?? true,
      concrete_mat_id: data.concrete_mat_id || data.concrete_item_id || "",
      concrete_lab_id: data.concrete_lab_id || "",

      use_form_side: !!data.use_form_side,
      form_side_mat_id: data.form_side_mat_id || "",
      form_side_lab_id: data.form_side_lab_id || "",
      form_side_height_m: s(data.form_side_height_m),
      form_side_use_width: data.form_side_use_width ?? true,
      form_side_use_length: data.form_side_use_length ?? true,
      form_side_count_w: s(data.form_side_count_w, "2"),
      form_side_count_l: s(data.form_side_count_l, "2"),

      use_form_bottom: !!data.use_form_bottom,
      form_bottom_mat_id: data.form_bottom_mat_id || "",
      form_bottom_lab_id: data.form_bottom_lab_id || "",

      use_prop: !!data.use_prop,
      prop_mat_id: data.prop_mat_id || "",
      prop_lab_id: data.prop_lab_id || "",
      prop_per_m2: s(data.prop_per_m2),

      use_cleat: !!data.use_cleat,
      cleat_mat_id: data.cleat_mat_id || "",
      cleat_lab_id: data.cleat_lab_id || "",
      cleat_per_m2: s(data.cleat_per_m2),

      use_joist: !!data.use_joist,
      joist_mat_id: data.joist_mat_id || "",
      joist_lab_id: data.joist_lab_id || "",
      joist_per_m2: s(data.joist_per_m2),

      use_nail: !!data.use_nail,
      nail_mat_id: data.nail_mat_id || "",

      use_sand: !!data.use_sand,
      sand_mat_id: data.sand_mat_id || "",
      sand_lab_id: data.sand_lab_id || "",
      sand_thick_m: s(data.sand_thick_m),

      use_fill: !!data.use_fill,
      fill_mat_id: data.fill_mat_id || "",
      fill_lab_id: data.fill_lab_id || "",
      fill_thick_m: s(data.fill_thick_m),

      use_moisture: !!data.use_moisture,
      moisture_mat_id: data.moisture_mat_id || "",
      moisture_lab_id: data.moisture_lab_id || "",

      use_topping: !!data.use_topping,
      topping_mat_id: data.topping_mat_id || "",
      topping_lab_id: data.topping_lab_id || "",
      topping_thick_m: s(data.topping_thick_m),

      use_precast: !!data.use_precast,
      precast_mat_id: data.precast_mat_id || "",
      precast_lab_id: data.precast_lab_id || "",
      precast_width_m: s(data.precast_width_m),
      precast_use_width: data.precast_use_width ?? true,
      precast_use_length: !!data.precast_use_length,

      use_bearing_bar: !!data.use_bearing_bar,
      bearing_bar_mat_id: data.bearing_bar_mat_id || "",
      bearing_bar_lab_id: data.bearing_bar_lab_id || "",
      bearing_bar_use_width: !!data.bearing_bar_use_width,
      bearing_bar_use_length: data.bearing_bar_use_length ?? true,
      bearing_bar_height_m: s(data.bearing_bar_height_m),
      bearing_bar_points: s(data.bearing_bar_points, "1"),

            use_mesh: !!data.use_mesh,
      mesh_mat_id: data.mesh_mat_id || "",
      mesh_lab_id: data.mesh_lab_id || "",

      // ===== เหล็กเสริม =====
      use_rebar_labor: !!data.use_rebar_labor,
      rebar_labor_id: data.rebar_labor_id || "",

      use_bot_w: !!data.use_bot_w,
      bot_w_mat_id: data.bot_w_mat_id || "",
      bot_w_spacing_m: s(data.bot_w_spacing_m, "0.20"),
      bot_w_hook_m: s(data.bot_w_hook_m, "0"),
      bot_w_cover_m: s(data.bot_w_cover_m, "0.02"),

      use_bot_l: !!data.use_bot_l,
      bot_l_mat_id: data.bot_l_mat_id || "",
      bot_l_spacing_m: s(data.bot_l_spacing_m, "0.20"),
      bot_l_hook_m: s(data.bot_l_hook_m, "0"),
      bot_l_cover_m: s(data.bot_l_cover_m, "0.02"),

      use_top_w: !!data.use_top_w,
      top_w_mat_id: data.top_w_mat_id || "",
      top_w_spacing_m: s(data.top_w_spacing_m, "0.20"),
      top_w_hook_m: s(data.top_w_hook_m, "0"),
      top_w_cover_m: s(data.top_w_cover_m, "0.02"),
      top_w_angle: !!data.top_w_angle,
      top_w_angle_m: s(data.top_w_angle_m, "0"),

      use_top_l: !!data.use_top_l,
      top_l_mat_id: data.top_l_mat_id || "",
      top_l_spacing_m: s(data.top_l_spacing_m, "0.20"),
      top_l_hook_m: s(data.top_l_hook_m, "0"),
      top_l_cover_m: s(data.top_l_cover_m, "0.02"),
      top_l_angle: !!data.top_l_angle,
      top_l_angle_m: s(data.top_l_angle_m, "0"),

      top_w_len_auto: data.top_w_len_auto ?? true,
top_w_bar_len_m: s(data.top_w_bar_len_m),
top_l_len_auto: data.top_l_len_auto ?? true,
top_l_bar_len_m: s(data.top_l_bar_len_m),

      use_wire: !!data.use_wire,
      wire_mat_id: data.wire_mat_id || "",

      bot_w_len_auto: data.bot_w_len_auto ?? true,
bot_w_bar_len_m: s(data.bot_w_bar_len_m),
bot_l_len_auto: data.bot_l_len_auto ?? true,
bot_l_bar_len_m: s(data.bot_l_bar_len_m),
      // ===== จบเหล็กเสริม =====
            use_alt_top_w: !!data.use_alt_top_w,
      alt_top_w_mat_id: data.alt_top_w_mat_id || "",
      alt_top_w_spacing_m: s(data.alt_top_w_spacing_m, "0.20"),
      alt_top_w_hook_m: s(data.alt_top_w_hook_m, "0"),
      alt_top_w_cover_m: s(data.alt_top_w_cover_m, "0.02"),
      alt_top_w_angle: !!data.alt_top_w_angle,
      alt_top_w_angle_m: s(data.alt_top_w_angle_m, "0"),

      use_alt_top_l: !!data.use_alt_top_l,
      alt_top_l_mat_id: data.alt_top_l_mat_id || "",
      alt_top_l_spacing_m: s(data.alt_top_l_spacing_m, "0.20"),
      alt_top_l_hook_m: s(data.alt_top_l_hook_m, "0"),
      alt_top_l_cover_m: s(data.alt_top_l_cover_m, "0.02"),
      alt_top_l_angle: !!data.alt_top_l_angle,
      alt_top_l_angle_m: s(data.alt_top_l_angle_m, "0"),

      use_alt_bot_w: !!data.use_alt_bot_w,
      alt_bot_w_mat_id: data.alt_bot_w_mat_id || "",
      alt_bot_w_spacing_m: s(data.alt_bot_w_spacing_m, "0.20"),
      alt_bot_w_hook_m: s(data.alt_bot_w_hook_m, "0"),
      alt_bot_w_cover_m: s(data.alt_bot_w_cover_m, "0.02"),
      alt_bot_w_angle: !!data.alt_bot_w_angle,
      alt_bot_w_angle_m: s(data.alt_bot_w_angle_m, "0"),

      use_alt_bot_l: !!data.use_alt_bot_l,
      alt_bot_l_mat_id: data.alt_bot_l_mat_id || "",
      alt_bot_l_spacing_m: s(data.alt_bot_l_spacing_m, "0.20"),
      alt_bot_l_hook_m: s(data.alt_bot_l_hook_m, "0"),
      alt_bot_l_cover_m: s(data.alt_bot_l_cover_m, "0.02"),
      alt_bot_l_angle: !!data.alt_bot_l_angle,
      alt_bot_l_angle_m: s(data.alt_bot_l_angle_m, "0"),

            use_sp_top_w: !!data.use_sp_top_w,
      sp_top_w_mat_id: data.sp_top_w_mat_id || "",
      sp_top_w_spacing_m: s(data.sp_top_w_spacing_m, "0.20"),
      sp_top_w_hook_m: s(data.sp_top_w_hook_m, "0"),
      sp_top_w_cover_m: s(data.sp_top_w_cover_m, "0.02"),
      sp_top_w_angle: !!data.sp_top_w_angle,
      sp_top_w_angle_m: s(data.sp_top_w_angle_m, "0"),
      sp_top_w_len_auto: data.sp_top_w_len_auto ?? true,
      sp_top_w_bar_len_m: s(data.sp_top_w_bar_len_m),

      use_sp_top_l: !!data.use_sp_top_l,
      sp_top_l_mat_id: data.sp_top_l_mat_id || "",
      sp_top_l_spacing_m: s(data.sp_top_l_spacing_m, "0.20"),
      sp_top_l_hook_m: s(data.sp_top_l_hook_m, "0"),
      sp_top_l_cover_m: s(data.sp_top_l_cover_m, "0.02"),
      sp_top_l_angle: !!data.sp_top_l_angle,
      sp_top_l_angle_m: s(data.sp_top_l_angle_m, "0"),
      sp_top_l_len_auto: data.sp_top_l_len_auto ?? true,
      sp_top_l_bar_len_m: s(data.sp_top_l_bar_len_m),

      use_sp_bot_w: !!data.use_sp_bot_w,
      sp_bot_w_mat_id: data.sp_bot_w_mat_id || "",
      sp_bot_w_spacing_m: s(data.sp_bot_w_spacing_m, "0.20"),
      sp_bot_w_hook_m: s(data.sp_bot_w_hook_m, "0"),
      sp_bot_w_cover_m: s(data.sp_bot_w_cover_m, "0.02"),
      sp_bot_w_angle: !!data.sp_bot_w_angle,
      sp_bot_w_angle_m: s(data.sp_bot_w_angle_m, "0"),
      sp_bot_w_len_auto: data.sp_bot_w_len_auto ?? true,
      sp_bot_w_bar_len_m: s(data.sp_bot_w_bar_len_m),

      use_sp_bot_l: !!data.use_sp_bot_l,
      sp_bot_l_mat_id: data.sp_bot_l_mat_id || "",
      sp_bot_l_spacing_m: s(data.sp_bot_l_spacing_m, "0.20"),
      sp_bot_l_hook_m: s(data.sp_bot_l_hook_m, "0"),
      sp_bot_l_cover_m: s(data.sp_bot_l_cover_m, "0.02"),
      sp_bot_l_angle: !!data.sp_bot_l_angle,
      sp_bot_l_angle_m: s(data.sp_bot_l_angle_m, "0"),
      sp_bot_l_len_auto: data.sp_bot_l_len_auto ?? true,
      sp_bot_l_bar_len_m: s(data.sp_bot_l_bar_len_m),

      concrete_mode: data.concrete_mode === "standard" ? "standard" : "manual",
      concrete_standard_id: data.concrete_standard_id || "",
      formwork_mode: data.formwork_mode === "standard" ? "standard" : "manual",
      formwork_standard_id: data.formwork_standard_id || "",
    });
  };

   const handleSelect = async (id: string) => {
    setSelectedId(id);
    setCloneFromName(null);
    await loadInput(id);
  };

    const handleNew = () => {
    setSelectedId(null);
    setCloneFromName(null);
    setForm(emptyForm());
  };

   const handleClone = async (elementId: string) => {
    const el = elements.find((e) => e.id === elementId);
    const src = String(el?.name || "").trim();

    await loadInput(elementId);

    // handleSelect ไม่ถูกเรียก — ตั้งโหมดโคลนเอง
    setSelectedId(null);
    setCloneFromName(src || null);

    setForm((prev) => {
      const base =
        prev.mark_name.trim() ||
        prev.symbol.trim() ||
        src ||
        "";
      return {
        ...prev,
        mark_name: base ? `${base} (สำเนา)` : "",
      };
    });

    setTab("add");
  };

  const buildPayload = (elementId: string) => ({
    project_id: projectId,
    element_id: elementId,
    symbol: form.symbol.trim() || null,
    slab_type: form.slab_type,
    level_name: form.level_name,
    mark_name: form.mark_name.trim() || null,
    short_span_m: toNum(form.short_span_m),
    long_span_m: toNum(form.long_span_m),
    thickness_m: toNum(form.thickness_m),
    qty: parseInt(form.qty, 10) || 1,
    note: form.note.trim() || null,

    use_concrete: form.use_concrete,
    concrete_mat_id: form.concrete_mat_id || null,
    concrete_lab_id: form.concrete_lab_id || null,

    use_form_side: form.use_form_side,
    form_side_mat_id: form.form_side_mat_id || null,
    form_side_lab_id: form.form_side_lab_id || null,
    form_side_height_m: toNum(form.form_side_height_m),
    form_side_use_width: form.form_side_use_width,
    form_side_use_length: form.form_side_use_length,
    form_side_count_w: parseInt(form.form_side_count_w, 10) || 0,
    form_side_count_l: parseInt(form.form_side_count_l, 10) || 0,

    use_form_bottom: form.use_form_bottom,
    form_bottom_mat_id: form.form_bottom_mat_id || null,
    form_bottom_lab_id: form.form_bottom_lab_id || null,

    use_prop: form.use_prop,
    prop_mat_id: form.prop_mat_id || null,
    prop_lab_id: form.prop_lab_id || null,
    prop_per_m2: toNum(form.prop_per_m2),

    use_cleat: form.use_cleat,
    cleat_mat_id: form.cleat_mat_id || null,
    cleat_lab_id: form.cleat_lab_id || null,
    cleat_per_m2: toNum(form.cleat_per_m2),

    use_joist: form.use_joist,
    joist_mat_id: form.joist_mat_id || null,
    joist_lab_id: form.joist_lab_id || null,
    joist_per_m2: toNum(form.joist_per_m2),

    use_nail: form.use_nail,
    nail_mat_id: form.nail_mat_id || null,

    use_sand: form.use_sand,
    sand_mat_id: form.sand_mat_id || null,
    sand_lab_id: form.sand_lab_id || null,
    sand_thick_m: toNum(form.sand_thick_m),

    use_fill: form.use_fill,
    fill_mat_id: form.fill_mat_id || null,
    fill_lab_id: form.fill_lab_id || null,
    fill_thick_m: toNum(form.fill_thick_m),

    use_moisture: form.use_moisture,
    moisture_mat_id: form.moisture_mat_id || null,
    moisture_lab_id: form.moisture_lab_id || null,

    use_topping: form.use_topping,
    topping_mat_id: form.topping_mat_id || null,
    topping_lab_id: form.topping_lab_id || null,
    topping_thick_m: toNum(form.topping_thick_m),

    use_precast: form.use_precast,
    precast_mat_id: form.precast_mat_id || null,
    precast_lab_id: form.precast_lab_id || null,
    precast_width_m: toNum(form.precast_width_m),
    precast_use_width: form.precast_use_width,
    precast_use_length: form.precast_use_length,

    use_bearing_bar: form.use_bearing_bar,
    bearing_bar_mat_id: form.bearing_bar_mat_id || null,
    bearing_bar_lab_id: form.bearing_bar_lab_id || null,
    bearing_bar_use_width: form.bearing_bar_use_width,
    bearing_bar_use_length: form.bearing_bar_use_length,
    bearing_bar_height_m: toNum(form.bearing_bar_height_m),
    bearing_bar_points: parseInt(form.bearing_bar_points, 10) || 0,

        use_mesh: form.use_mesh,
    mesh_mat_id: form.mesh_mat_id || null,
    mesh_lab_id: form.mesh_lab_id || null,

    // ===== เหล็กเสริม =====
    use_rebar_labor: form.use_rebar_labor,
    rebar_labor_id: form.rebar_labor_id || null,

    use_bot_w: form.use_bot_w,
    bot_w_mat_id: form.bot_w_mat_id || null,
    bot_w_spacing_m: toNum(form.bot_w_spacing_m),
    bot_w_hook_m: toNum(form.bot_w_hook_m),
    bot_w_cover_m: toNum(form.bot_w_cover_m),

    use_bot_l: form.use_bot_l,
    bot_l_mat_id: form.bot_l_mat_id || null,
    bot_l_spacing_m: toNum(form.bot_l_spacing_m),
    bot_l_hook_m: toNum(form.bot_l_hook_m),
    bot_l_cover_m: toNum(form.bot_l_cover_m),

    use_top_w: form.use_top_w,
    top_w_mat_id: form.top_w_mat_id || null,
    top_w_spacing_m: toNum(form.top_w_spacing_m),
    top_w_hook_m: toNum(form.top_w_hook_m),
    top_w_cover_m: toNum(form.top_w_cover_m),
    top_w_angle: form.top_w_angle,
    top_w_angle_m: toNum(form.top_w_angle_m),

    use_top_l: form.use_top_l,
    top_l_mat_id: form.top_l_mat_id || null,
    top_l_spacing_m: toNum(form.top_l_spacing_m),
    top_l_hook_m: toNum(form.top_l_hook_m),
    top_l_cover_m: toNum(form.top_l_cover_m),
    top_l_angle: form.top_l_angle,
    top_l_angle_m: toNum(form.top_l_angle_m),

    use_wire: form.use_wire,
    wire_mat_id: form.wire_mat_id || null,

    top_w_len_auto: form.top_w_len_auto,
top_w_bar_len_m: toNum(form.top_w_bar_len_m),
top_l_len_auto: form.top_l_len_auto,
top_l_bar_len_m: toNum(form.top_l_bar_len_m),

bot_w_len_auto: form.bot_w_len_auto,
bot_w_bar_len_m: toNum(form.bot_w_bar_len_m),
bot_l_len_auto: form.bot_l_len_auto,
bot_l_bar_len_m: toNum(form.bot_l_bar_len_m),
    // ===== จบเหล็กเสริม =====
       use_alt_top_w: form.use_alt_top_w,
    alt_top_w_mat_id: form.alt_top_w_mat_id || null,
    alt_top_w_spacing_m: toNum(form.alt_top_w_spacing_m),
    alt_top_w_hook_m: toNum(form.alt_top_w_hook_m),
    alt_top_w_cover_m: toNum(form.alt_top_w_cover_m),
    alt_top_w_angle: form.alt_top_w_angle,
    alt_top_w_angle_m: toNum(form.alt_top_w_angle_m),

    use_alt_top_l: form.use_alt_top_l,
    alt_top_l_mat_id: form.alt_top_l_mat_id || null,
    alt_top_l_spacing_m: toNum(form.alt_top_l_spacing_m),
    alt_top_l_hook_m: toNum(form.alt_top_l_hook_m),
    alt_top_l_cover_m: toNum(form.alt_top_l_cover_m),
    alt_top_l_angle: form.alt_top_l_angle,
    alt_top_l_angle_m: toNum(form.alt_top_l_angle_m),

    use_alt_bot_w: form.use_alt_bot_w,
    alt_bot_w_mat_id: form.alt_bot_w_mat_id || null,
    alt_bot_w_spacing_m: toNum(form.alt_bot_w_spacing_m),
    alt_bot_w_hook_m: toNum(form.alt_bot_w_hook_m),
    alt_bot_w_cover_m: toNum(form.alt_bot_w_cover_m),
    alt_bot_w_angle: form.alt_bot_w_angle,
    alt_bot_w_angle_m: toNum(form.alt_bot_w_angle_m),

    use_alt_bot_l: form.use_alt_bot_l,
    alt_bot_l_mat_id: form.alt_bot_l_mat_id || null,
    alt_bot_l_spacing_m: toNum(form.alt_bot_l_spacing_m),
    alt_bot_l_hook_m: toNum(form.alt_bot_l_hook_m),
    alt_bot_l_cover_m: toNum(form.alt_bot_l_cover_m),
    alt_bot_l_angle: form.alt_bot_l_angle,
    alt_bot_l_angle_m: toNum(form.alt_bot_l_angle_m), 

        use_sp_top_w: form.use_sp_top_w,
    sp_top_w_mat_id: form.sp_top_w_mat_id || null,
    sp_top_w_spacing_m: toNum(form.sp_top_w_spacing_m),
    sp_top_w_hook_m: toNum(form.sp_top_w_hook_m),
    sp_top_w_cover_m: toNum(form.sp_top_w_cover_m),
    sp_top_w_angle: form.sp_top_w_angle,
    sp_top_w_angle_m: toNum(form.sp_top_w_angle_m),
    sp_top_w_len_auto: form.sp_top_w_len_auto,
    sp_top_w_bar_len_m: toNum(form.sp_top_w_bar_len_m),

    use_sp_top_l: form.use_sp_top_l,
    sp_top_l_mat_id: form.sp_top_l_mat_id || null,
    sp_top_l_spacing_m: toNum(form.sp_top_l_spacing_m),
    sp_top_l_hook_m: toNum(form.sp_top_l_hook_m),
    sp_top_l_cover_m: toNum(form.sp_top_l_cover_m),
    sp_top_l_angle: form.sp_top_l_angle,
    sp_top_l_angle_m: toNum(form.sp_top_l_angle_m),
    sp_top_l_len_auto: form.sp_top_l_len_auto,
    sp_top_l_bar_len_m: toNum(form.sp_top_l_bar_len_m),

    use_sp_bot_w: form.use_sp_bot_w,
    sp_bot_w_mat_id: form.sp_bot_w_mat_id || null,
    sp_bot_w_spacing_m: toNum(form.sp_bot_w_spacing_m),
    sp_bot_w_hook_m: toNum(form.sp_bot_w_hook_m),
    sp_bot_w_cover_m: toNum(form.sp_bot_w_cover_m),
    sp_bot_w_angle: form.sp_bot_w_angle,
    sp_bot_w_angle_m: toNum(form.sp_bot_w_angle_m),
    sp_bot_w_len_auto: form.sp_bot_w_len_auto,
    sp_bot_w_bar_len_m: toNum(form.sp_bot_w_bar_len_m),

    use_sp_bot_l: form.use_sp_bot_l,
    sp_bot_l_mat_id: form.sp_bot_l_mat_id || null,
    sp_bot_l_spacing_m: toNum(form.sp_bot_l_spacing_m),
    sp_bot_l_hook_m: toNum(form.sp_bot_l_hook_m),
    sp_bot_l_cover_m: toNum(form.sp_bot_l_cover_m),
    sp_bot_l_angle: form.sp_bot_l_angle,
    sp_bot_l_angle_m: toNum(form.sp_bot_l_angle_m),
    sp_bot_l_len_auto: form.sp_bot_l_len_auto,
    sp_bot_l_bar_len_m: toNum(form.sp_bot_l_bar_len_m),

    concrete_mode: form.concrete_mode,
    concrete_standard_id: form.concrete_standard_id || null,
    formwork_mode: form.formwork_mode,
    formwork_standard_id: form.formwork_standard_id || null,

    updated_at: new Date().toISOString(),
  });

  const handleSave = async () => {
    if (!form.mark_name.trim() && !form.symbol.trim()) {
      alert("กรุณาใส่ชื่อชิ้นงาน หรือ สัญลักษณ์พื้น");
      return;
    }

    const displayName =
      form.mark_name.trim() || form.symbol.trim() || `พื้น ${form.slab_type}`;

    if (cloneFromName && displayName === cloneFromName) {
      alert(
        `ชื่อ「${displayName}」ซ้ำกับต้นฉบับที่โคลน — เปลี่ยนชื่อ (เช่น S2) ก่อนบันทึก`
      );
      return;
    }

    const dup = elements.find(
      (x) =>
        x.id !== selectedId &&
        String(x.name || "").trim().toLowerCase() === displayName.toLowerCase()
    );
    if (dup) {
      alert(`ชื่อ「${displayName}」มีอยู่แล้วในโปรเจกต์ — ใช้ชื่ออื่น`);
      return;
    }

    setSaving(true);
    const supabase = createClient();

    try {
      let elementId = selectedId;

      if (!elementId) {
        const { data: created, error: elError } = await supabase
          .from("project_structure_elements")
          .insert({
            project_id: projectId,
            category: "slab",
            name: displayName,
            sort_order: elements.length + 1,
          })
          .select("id")
          .single();
        if (elError) throw elError;
        if (!created?.id) throw new Error("ไม่ได้รับ id ของชิ้นงานใหม่");
        elementId = created.id as string;
      } else {
        const { error: elError } = await supabase
          .from("project_structure_elements")
          .update({
            name: displayName,
            updated_at: new Date().toISOString(),
          })
          .eq("id", elementId);
        if (elError) throw elError;
      }

      const payload = buildPayload(elementId);
      const { data: existing } = await supabase
        .from("project_slab_inputs")
        .select("id")
        .eq("element_id", elementId)
        .maybeSingle();

      if (existing?.id) {
        const { error } = await supabase
          .from("project_slab_inputs")
          .update(payload)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("project_slab_inputs")
          .insert(payload);
        if (error) throw error;
      }

           await loadElements();
      setSelectedId(elementId);
      setCloneFromName(null);
      alert("บันทึกแล้ว");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "เกิดข้อผิดพลาด";
      alert("บันทึกไม่สำเร็จ: " + msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (!confirm("ลบชิ้นงานพื้นนี้?")) return;
    const supabase = createClient();

    await supabase
      .from("project_slab_results")
      .delete()
      .eq("element_id", selectedId);
    await supabase
      .from("project_slab_rebar")
      .delete()
      .eq("element_id", selectedId);
    await supabase
      .from("project_slab_inputs")
      .delete()
      .eq("element_id", selectedId);

    const { error } = await supabase
      .from("project_structure_elements")
      .delete()
      .eq("id", selectedId);

    if (error) {
      alert("ลบไม่สำเร็จ: " + error.message);
      return;
    }
    setSelectedId(null);
    setForm(emptyForm());
    await loadElements();
    alert("ลบแล้ว");
  };

    useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isTyping =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (e.target as HTMLElement)?.isContentEditable;

      // Ctrl+S / Cmd+S → บันทึก (แท็บ Add เท่านั้น)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (tab === "add" && !saving) {
          void handleSave();
        }
        return;
      }

      // Delete → ลบชิ้นงาน (ไม่ตอนกำลังพิมพ์ในช่อง)
      if (e.key === "Delete" && !isTyping) {
        if (tab === "add" && selectedId && !saving) {
          e.preventDefault();
          void handleDelete();
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, saving, selectedId, form]); // form ถ้า handleSave อ่าน form จาก closure
  
  const findItem = (id?: string | null) => {
    if (!id) return undefined;
    return masterItems.find((m) => m.id === id);
  };

  const pushPair = (
    list: ResultRow[],
    opts: {
      group: string;
      source: string;
      name: string;
      unit: string;
      qty: number;
      matId?: string | null;
      labId?: string | null;
    }
  ) => {
    if (opts.qty <= 0) return;

    if (opts.matId) {
      const m = findItem(opts.matId);
      const price = Number(m?.unit_price || 0);
      const wasteRaw = Number(m?.default_waste ?? 0);
  const wasteMult = wasteRaw > 0 ? wasteRaw : 1;
      list.push({
        item_name: m?.name || opts.name + " (วัสดุ)",
        item_type: "material",
        unit: m?.unit || opts.unit,
        quantity_raw: opts.qty,
        unit_price: price,
        amount_raw: opts.qty * price,
        group_name: opts.group,
        source_key: opts.source,
        item_id: opts.matId,
        item_code: m?.code || null,
        waste_factor: wasteMult,
      });
    }

    if (opts.labId) {
      const m = findItem(opts.labId);
      const price = Number(m?.unit_price || 0);
      list.push({
        item_name: m?.name || opts.name + " (ค่าแรง)",
        item_type: "labor",
        unit: m?.unit || opts.unit,
        quantity_raw: opts.qty,
        unit_price: price,
        amount_raw: opts.qty * price,
        group_name: opts.group,
        source_key: opts.source + "_lab",
        item_id: opts.labId,
        item_code: m?.code || null,
      });
    }
  };

  const loadStandardComponents = async (standardId: string) => {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("standard_components")
    .select(
      `
      id,
      item_id,
      qty_per_unit,
      waste_factor,
      is_fixed,
      note,
      sort_order,
      master_items (
        id, code, name, unit, unit_price, unit_weight, item_type
      )
    `
    )
    .eq("standard_id", standardId)
    .order("sort_order");

  if (error) {
    console.error(error);
    return [];
  }
  return data || [];
};

const pushFromStandard = (
  list: ResultRow[],
  comps: any[],
  opts: {
    group: string;
    sourcePrefix: string;
    baseQty: number; // ปริมาณฐานของชิ้นงาน (ลบ.ม. หรือ ตร.ม.)
  }
) => {
  if (opts.baseQty <= 0) return;

  for (const c of comps) {
    const item = c.master_items;
    if (!item) continue;

    const per = Number(c.qty_per_unit) || 0;
    const waste = Number(c.waste_factor) || 0;
    const qty = opts.baseQty * per * (1 + waste);
    if (qty <= 0) continue;

    const price = Number(item.unit_price) || 0;
    const isLab = item.item_type === "labor";

    list.push({
      item_name: item.name || "จากมาตรฐาน",
      item_type: isLab ? "labor" : "material",
      unit: item.unit || "",
      quantity_raw: qty,
      unit_price: price,
      amount_raw: qty * price,
      group_name: opts.group,
      source_key: `${opts.sourcePrefix}_${item.id}`,
      item_id: item.id,
      item_code: item.code || null,
    });
  }
};

 const computeFromInput = async (
  input: Record<string, unknown>
): Promise<ResultRow[]> => {
  const ก = toNum(input.short_span_m as string | number);
  const ย = toNum(input.long_span_m as string | number);
  const น = toNum(input.thickness_m as string | number);
  const จ = Number(input.qty) || 1;
  const พท = ก * ย * จ;
  const ปริมาตร = ก * ย * น * จ;
  const rows: ResultRow[] = [];

  // ----- คอนกรีต -----
  if (input.use_concrete) {
    const mode = input.concrete_mode === "standard" ? "standard" : "manual";
    const stdId = (input.concrete_standard_id as string) || "";

    if (mode === "standard" && stdId) {
      const comps = await loadStandardComponents(stdId);
      pushFromStandard(rows, comps, {
        group: "คอนกรีต",
        sourcePrefix: "std_concrete",
        baseQty: ปริมาตร, // ต่อ 1 ลบ.ม. มาตรฐาน
      });
    } else {
      pushPair(rows, {
        group: "คอนกรีต",
        source: "concrete",
        name: "คอนกรีตพื้น",
        unit: "ลบ.ม.",
        qty: ปริมาตร,
        matId: input.concrete_mat_id as string,
        labId: input.concrete_lab_id as string,
      });
    }
  }

  // ----- ไม้แบบ / ค้ำ / คร่าว / ตง -----
  const fwMode = input.formwork_mode === "standard" ? "standard" : "manual";
  const fwStdId = (input.formwork_standard_id as string) || "";

  if (fwMode === "standard" && fwStdId) {
    const comps = await loadStandardComponents(fwStdId);
    pushFromStandard(rows, comps, {
      group: "ไม้แบบ",
      sourcePrefix: "std_formwork",
      baseQty: พท, // ต่อ 1 ตร.ม. มาตรฐาน
    });
  } else {
    // ของเดิมทั้งหมด: form_side, form_bottom, prop, cleat, joist
    let formArea = 0;

    if (input.use_form_side) {
      const ส = toNum(input.form_side_height_m as string | number);
      let side = 0;
      if (input.form_side_use_width) {
        side += ก * ส * (Number(input.form_side_count_w) || 0) * จ;
      }
      if (input.form_side_use_length) {
        side += ย * ส * (Number(input.form_side_count_l) || 0) * จ;
      }
      formArea += side;
      pushPair(rows, {
        group: "ไม้แบบ",
        source: "form_side",
        name: "ไม้แบบด้านข้าง",
        unit: "ตร.ม.",
        qty: side,
        matId: input.form_side_mat_id as string,
        labId: input.form_side_lab_id as string,
      });
    }

    if (input.use_form_bottom) {
      formArea += พท;
      pushPair(rows, {
        group: "ไม้แบบ",
        source: "form_bottom",
        name: "ไม้แบบท้องพื้น",
        unit: "ตร.ม.",
        qty: พท,
        matId: input.form_bottom_mat_id as string,
        labId: input.form_bottom_lab_id as string,
      });
    }

    if (input.use_prop) {
      pushPair(rows, {
        group: "ไม้ค้ำ / คร่าว / ตง",
        source: "prop",
        name: "ไม้ค้ำยัน",
        unit: "จุด",
        qty: พท * toNum(input.prop_per_m2 as string | number),
        matId: input.prop_mat_id as string,
        labId: input.prop_lab_id as string,
      });
    }

    if (input.use_cleat) {
      pushPair(rows, {
        group: "ไม้ค้ำ / คร่าว / ตง",
        source: "cleat",
        name: "ไม้คร่าว",
        unit: "ตร.ม.",
        qty: พท * toNum(input.cleat_per_m2 as string | number),
        matId: input.cleat_mat_id as string,
        labId: input.cleat_lab_id as string,
      });
    }

    if (input.use_joist) {
      pushPair(rows, {
        group: "ไม้ค้ำ / คร่าว / ตง",
        source: "joist",
        name: "ตงท้องคาน",
        unit: "ตร.ม.",
        qty: พท * toNum(input.joist_per_m2 as string | number),
        matId: input.joist_mat_id as string,
        labId: input.joist_lab_id as string,
      });
    }

    // ตะปู (คิดจากพื้นที่ไม้แบบโหมด manual)
    if (input.use_nail && formArea > 0) {
      pushPair(rows, {
        group: "อื่นๆ",
        source: "nail",
        name: "ตะปู",
        unit: "กก.",
        qty: formArea * 0.3,
        matId: input.nail_mat_id as string,
      });
    }
  }

  // ----- รายการอื่นที่ไม่เกี่ยวกับโหมด (ทราย ดิน กันชื้น Topping แผ่น ฯลฯ) คงของเดิม -----
  if (input.use_sand) {
    pushPair(rows, {
      group: "ทราย / ดิน / กันชื้น",
      source: "sand",
      name: "ทรายหยาบ",
      unit: "ลบ.ม.",
      qty: ก * ย * toNum(input.sand_thick_m as string | number) * จ,
      matId: input.sand_mat_id as string,
      labId: input.sand_lab_id as string,
    });
  }

  if (input.use_fill) {
    pushPair(rows, {
      group: "ทราย / ดิน / กันชื้น",
      source: "fill",
      name: "ดินถม",
      unit: "ลบ.ม.",
      qty: ก * ย * toNum(input.fill_thick_m as string | number) * จ,
      matId: input.fill_mat_id as string,
      labId: input.fill_lab_id as string,
    });
  }

  if (input.use_moisture) {
    pushPair(rows, {
      group: "ทราย / ดิน / กันชื้น",
      source: "moisture",
      name: "วัสดุกันชื้น",
      unit: "ตร.ม.",
      qty: พท,
      matId: input.moisture_mat_id as string,
      labId: input.moisture_lab_id as string,
    });
  }

  if (input.use_topping) {
    pushPair(rows, {
      group: "Topping / แผ่นสำเร็จ",
      source: "topping",
      name: "คอนกรีต Topping",
      unit: "ลบ.ม.",
      qty: ก * ย * toNum(input.topping_thick_m as string | number) * จ,
      matId: input.topping_mat_id as string,
      labId: input.topping_lab_id as string,
    });
  }

    if (input.use_precast) {
    const panelW = toNum(input.precast_width_m as string | number);

    // 1) พื้นที่ ตร.ม. + ราคาจาก master
    pushPair(rows, {
      group: "Topping / แผ่นสำเร็จ",
      source: "precast_area",
      name: "แผ่นพื้นสำเร็จ (ตร.ม.)",
      unit: "ตร.ม.",
      qty: พท,
      matId: input.precast_mat_id as string,
      labId: input.precast_lab_id as string,
    });

    // 2) จำนวนแผ่น ตามแนวที่ติ๊ก
    if (panelW > 0) {
      let pcs = 0;
      if (input.precast_use_width) {
        pcs += (ก / panelW) * จ;
      }
      if (input.precast_use_length) {
        pcs += (ย / panelW) * จ;
      }

      if (pcs > 0) {
        rows.push({
          item_name: "แผ่นพื้นสำเร็จ (จำนวนแผ่น)",
          item_type: "material",
          unit: "แผ่น",
          quantity_raw: pcs,
          unit_price: 0,
          amount_raw: 0,
          group_name: "Topping / แผ่นสำเร็จ",
          source_key: "precast_pcs",
        });
      }
    }
  }

  if (input.use_bearing_bar) {
    const h = toNum(input.bearing_bar_height_m as string | number);
    const pts = Number(input.bearing_bar_points) || 0;
    let len = 0;
    if (input.bearing_bar_use_width) len += ก * h * pts * จ;
    if (input.bearing_bar_use_length) len += ย * h * pts * จ;
    const bar = findItem(input.bearing_bar_mat_id as string);
    const kgPerM = Number(bar?.unit_weight || 0);
    const qty = kgPerM > 0 ? len * kgPerM : len;
    pushPair(rows, {
      group: "เหล็ก",
      source: "bearing_bar",
      name: "บาร์รับน้ำหนักแผ่นพื้น",
      unit: kgPerM > 0 ? "กก." : "ม.",
      qty,
      matId: input.bearing_bar_mat_id as string,
      labId: input.bearing_bar_lab_id as string,
    });
  }

  if (input.use_mesh) {
    pushPair(rows, {
      group: "เหล็ก",
      source: "mesh",
      name: "ตะแกรงเหล็กสำเร็จรูป",
      unit: "ตร.ม.",
      qty: พท,
      matId: input.mesh_mat_id as string,
      labId: input.mesh_lab_id as string,
    });
  }
  // ----- เหล็กเสริม -----
  let totalRebarKg = 0;

  const pushRebarKg = (
    matId: string | null | undefined,
    kg: number,
    source: string,
    label: string
  ) => {
    if (!matId || kg <= 0) return;
    totalRebarKg += kg;
    const m = findItem(matId);
    const price = Number(m?.unit_price || 0);
    const wasteRaw = Number(m?.default_waste ?? 0);
    const wasteMult = wasteRaw > 0 ? wasteRaw : 1;
    rows.push({
      item_name: m?.name || label,
      item_type: "material",
      unit: "กก.",
      quantity_raw: kg,
      unit_price: price,
      amount_raw: kg * price,
      group_name: "เหล็ก",
      source_key: source,
      item_id: matId,
      item_code: m?.code || null,
      waste_factor: wasteMult,
    });
  };

    if (input.use_bot_w) {
    const sp = toNum(input.bot_w_spacing_m as string | number) || 0.2;
    const hk = toNum(input.bot_w_hook_m as string | number);
    const cv = toNum(input.bot_w_cover_m as string | number);
    const cnt = ย / sp + 1;
    const autoLen = ก - 2 * cv + hk;
    const barLen =
      input.bot_w_len_auto === false
        ? toNum(input.bot_w_bar_len_m as string | number)
        : autoLen;
    const meters = Math.max(barLen, 0) * cnt * จ;
    const m = findItem(input.bot_w_mat_id as string);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(input.bot_w_mat_id as string, meters * wpm, "bot_w", "เหล็กล่างด้านกว้าง");
  }

    if (input.use_bot_l) {
    const sp = toNum(input.bot_l_spacing_m as string | number) || 0.2;
    const hk = toNum(input.bot_l_hook_m as string | number);
    const cv = toNum(input.bot_l_cover_m as string | number);
    const cnt = ย / sp + 1;
    const autoLen = ก - 2 * cv + hk;
    const barLen =
      input.bot_l_len_auto === false
        ? toNum(input.bot_l_bar_len_m as string | number)
        : autoLen;
    const meters = Math.max(barLen, 0) * cnt * จ;
    const m = findItem(input.bot_l_mat_id as string);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(input.bot_l_mat_id as string, meters * wpm, "bot_l", "เหล็กล่างด้านยาว");
  }

    if (input.use_top_w) {
    const sp = toNum(input.top_w_spacing_m as string | number) || 0.2;
    const hk = toNum(input.top_w_hook_m as string | number);
    const cv = toNum(input.top_w_cover_m as string | number);
    const ang = input.top_w_angle
      ? toNum(input.top_w_angle_m as string | number)
      : 0;
    const cnt = ย / sp + 1;
    const autoLen = ก - 2 * cv + hk + ang;
    const barLen =
      input.top_w_len_auto === false
        ? toNum(input.top_w_bar_len_m as string | number)
        : autoLen;
    const meters = Math.max(barLen, 0) * cnt * จ;
    const m = findItem(input.top_w_mat_id as string);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(
      input.top_w_mat_id as string,
      meters * wpm,
      "top_w",
      "เหล็กบนด้านกว้าง"
    );
  }

    if (input.use_top_l) {
    const sp = toNum(input.top_l_spacing_m as string | number) || 0.2;
    const hk = toNum(input.top_l_hook_m as string | number);
    const cv = toNum(input.top_l_cover_m as string | number);
    const ang = input.top_l_angle
      ? toNum(input.top_l_angle_m as string | number)
      : 0;
    const cnt = ก / sp + 1;
    const autoLen = ย - 2 * cv + hk + ang;
    const barLen =
      input.top_l_len_auto === false
        ? toNum(input.top_l_bar_len_m as string | number)
        : autoLen;
    const meters = Math.max(barLen, 0) * cnt * จ;
    const m = findItem(input.top_l_mat_id as string);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(
      input.top_l_mat_id as string,
      meters * wpm,
      "top_l",
      "เหล็กบนด้านยาว"
    );
  }

    const pushAltGroup = (
    enabled: unknown,
    dir: "w" | "l",
    matId: string | undefined,
    sp: unknown,
    hk: unknown,
    cv: unknown,
    useAng: unknown,
    angM: unknown,
    source: string,
    label: string
  ) => {
    if (!enabled || !matId) return;
    const spacing = toNum(sp as string | number) || 0.2;
    const hook = toNum(hk as string | number);
    const cover = toNum(cv as string | number);
    const ang = useAng ? toNum(angM as string | number) : 0;
    const n = (dir === "w" ? ย : ก) / spacing + 1;
    const nAlt = n / 2;
    const nStr = n / 2;
    const h = Math.max(น - 2 * cover, 0);
    const span = dir === "w" ? ก : ย;
    const A1 = Math.max(span - 2 * h, 0);
    const A2 = 2 * h * Math.SQRT2;
    const lenAlt = A1 + A2 + hook + ang;
    const lenStr = Math.max(span - 2 * cover + hook, 0);
    const m = findItem(matId);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(
      matId,
      lenAlt * nAlt * จ * wpm,
      source + "_alt",
      label + " (คอม้า)"
    );
    pushRebarKg(
      matId,
      lenStr * nStr * จ * wpm,
      source + "_str",
      label + " (ตรง)"
    );
  };

  pushAltGroup(
    input.use_alt_top_w,
    "w",
    input.alt_top_w_mat_id as string,
    input.alt_top_w_spacing_m,
    input.alt_top_w_hook_m,
    input.alt_top_w_cover_m,
    input.alt_top_w_angle,
    input.alt_top_w_angle_m,
    "alt_top_w",
    "คอม้าบนด้านกว้าง"
  );
  pushAltGroup(
    input.use_alt_top_l,
    "l",
    input.alt_top_l_mat_id as string,
    input.alt_top_l_spacing_m,
    input.alt_top_l_hook_m,
    input.alt_top_l_cover_m,
    input.alt_top_l_angle,
    input.alt_top_l_angle_m,
    "alt_top_l",
    "คอม้าบนด้านยาว"
  );
  pushAltGroup(
    input.use_alt_bot_w,
    "w",
    input.alt_bot_w_mat_id as string,
    input.alt_bot_w_spacing_m,
    input.alt_bot_w_hook_m,
    input.alt_bot_w_cover_m,
    input.alt_bot_w_angle,
    input.alt_bot_w_angle_m,
    "alt_bot_w",
    "คอม้าล่างด้านกว้าง"
  );
  pushAltGroup(
    input.use_alt_bot_l,
    "l",
    input.alt_bot_l_mat_id as string,
    input.alt_bot_l_spacing_m,
    input.alt_bot_l_hook_m,
    input.alt_bot_l_cover_m,
    input.alt_bot_l_angle,
    input.alt_bot_l_angle_m,
    "alt_bot_l",
    "คอม้าล่างด้านยาว"
  );

    const pushSpecial = (
    enabled: unknown,
    dir: "w" | "l",
    matId: string | undefined,
    sp: unknown,
    hk: unknown,
    cv: unknown,
    useAng: unknown,
    angM: unknown,
    lenAuto: unknown,
    barLenM: unknown,
    source: string,
    label: string
  ) => {
    if (!enabled || !matId) return;
    const spacing = toNum(sp as string | number) || 0.2;
    const hook = toNum(hk as string | number);
    const cover = toNum(cv as string | number);
    const ang = useAng ? toNum(angM as string | number) : 0;
    const cnt = (dir === "w" ? ย : ก) / spacing + 1;
    const autoLen =
      (dir === "w" ? ก : ย) - 2 * cover + hook + ang;
    const barLen =
      lenAuto === false
        ? toNum(barLenM as string | number)
        : autoLen;
    const meters = Math.max(barLen, 0) * cnt * จ;
    const m = findItem(matId);
    const wpm = Number(m?.unit_weight || 0) || 1;
    pushRebarKg(matId, meters * wpm, source, label);
  };

  pushSpecial(
    input.use_sp_top_w, "w", input.sp_top_w_mat_id as string,
    input.sp_top_w_spacing_m, input.sp_top_w_hook_m, input.sp_top_w_cover_m,
    input.sp_top_w_angle, input.sp_top_w_angle_m,
    input.sp_top_w_len_auto, input.sp_top_w_bar_len_m,
    "sp_top_w", "เหล็กพิเศษบนด้านกว้าง"
  );
  pushSpecial(
    input.use_sp_top_l, "l", input.sp_top_l_mat_id as string,
    input.sp_top_l_spacing_m, input.sp_top_l_hook_m, input.sp_top_l_cover_m,
    input.sp_top_l_angle, input.sp_top_l_angle_m,
    input.sp_top_l_len_auto, input.sp_top_l_bar_len_m,
    "sp_top_l", "เหล็กพิเศษบนด้านยาว"
  );
  pushSpecial(
    input.use_sp_bot_w, "w", input.sp_bot_w_mat_id as string,
    input.sp_bot_w_spacing_m, input.sp_bot_w_hook_m, input.sp_bot_w_cover_m,
    input.sp_bot_w_angle, input.sp_bot_w_angle_m,
    input.sp_bot_w_len_auto, input.sp_bot_w_bar_len_m,
    "sp_bot_w", "เหล็กพิเศษล่างด้านกว้าง"
  );
  pushSpecial(
    input.use_sp_bot_l, "l", input.sp_bot_l_mat_id as string,
    input.sp_bot_l_spacing_m, input.sp_bot_l_hook_m, input.sp_bot_l_cover_m,
    input.sp_bot_l_angle, input.sp_bot_l_angle_m,
    input.sp_bot_l_len_auto, input.sp_bot_l_bar_len_m,
    "sp_bot_l", "เหล็กพิเศษล่างด้านยาว"
  );

  if (input.use_rebar_labor && totalRebarKg > 0) {
    const labId = (input.rebar_labor_id as string) || "";
    const m = findItem(labId);
    const price = Number(m?.unit_price || 0);
    rows.push({
      item_name: m?.name || "ค่าแรงผูกเหล็ก",
      item_type: "labor",
      unit: "กก.",
      quantity_raw: totalRebarKg,
      unit_price: price,
      amount_raw: totalRebarKg * price,
      group_name: "เหล็ก",
      source_key: "rebar_labor",
      item_id: labId || null,
      item_code: m?.code || null,
    });
  }

   if (input.use_wire && totalRebarKg > 0) {
    const kg = totalRebarKg * 0.03;
    const matId = (input.wire_mat_id as string) || "";
    const m = findItem(matId);
    const price = Number(m?.unit_price || 0);
    const wasteRaw = Number(m?.default_waste ?? 0);
    const wasteMult = wasteRaw > 0 ? wasteRaw : 1;
    rows.push({
      item_name: m?.name || "ลวด",
      item_type: "material",
      unit: "กก.",
      quantity_raw: kg,
      unit_price: price,
      amount_raw: kg * price,
      group_name: "เหล็ก",
      source_key: "wire",
      item_id: matId || null,
      item_code: m?.code || null,
      waste_factor: wasteMult,
    });
  }

  return rows;
};

  const loadResults = async (elementId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("project_slab_results")
      .select("*")
      .eq("project_id", projectId)
      .eq("element_id", elementId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error(error);
      setResults([]);
      return;
    }

    setResults(
      (data || []).map((r: Record<string, unknown>) => ({
        item_name: String(r.item_name || ""),
        item_type: String(r.item_type || "material"),
        unit: String(r.unit || ""),
        quantity_raw: Number(r.quantity_raw) || 0,
        unit_price: Number(r.unit_price) || 0,
        amount_raw: Number(r.amount_raw) || 0,
        group_name: String(r.group_name || "อื่นๆ"),
        source_key: String(r.source_key || ""),
        item_code: (r.item_code as string) || null,
        item_id: (r.item_id as string) || null,
      }))
    );
  };

   const handleRefresh = async () => {
    if (!checkElementId) return;
    setRefreshing(true);
    const supabase = createClient();

    try {
      const { data: input, error } = await supabase
        .from("project_slab_inputs")
        .select("*")
        .eq("element_id", checkElementId)
        .maybeSingle();

      if (error) throw error;
      if (!input) {
        alert("ไม่พบข้อมูล input ของชิ้นงานนี้");
        return;
      }

      const computed = await computeFromInput(
        input as Record<string, unknown>
      );

      
      await supabase
        .from("project_slab_results")
        .delete()
        .eq("project_id", projectId)
        .eq("element_id", checkElementId);

      if (computed.length > 0) {
        const inserts = computed.map((r) => {
          const mult =
            r.waste_factor && r.waste_factor > 0 ? r.waste_factor : 1;
          const qtyW = r.quantity_raw * mult;
          return {
            project_id: projectId,
            element_id: checkElementId,
            level_name: (input.level_name as string) || "",
            group_name: r.group_name,
            major: "structure",
            item_id: r.item_id || null,
            item_code: r.item_code || null,
            item_name: r.item_name,
            item_type: r.item_type,
            unit: r.unit,
            quantity_raw: r.quantity_raw,
            quantity_with_waste: qtyW,
            unit_price: r.unit_price,
            amount_raw: r.amount_raw,
            amount_with_waste: qtyW * r.unit_price,
            source_key: r.source_key,
          };
        });

        const { error: insErr } = await supabase
          .from("project_slab_results")
          .insert(inserts);
        if (insErr) throw insErr;
      }

      await loadResults(checkElementId);
      alert("คำนวณและบันทึกผลแล้ว");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      alert("Refresh ไม่สำเร็จ: " + msg);
    } finally {
      setRefreshing(false);
    }
  };

  const checkGrouped = useMemo(() => {
    const order = [
      "คอนกรีต",
      "ไม้แบบ",
      "ไม้ค้ำ / คร่าว / ตง",
      "ทราย / ดิน / กันชื้น",
      "Topping / แผ่นสำเร็จ",
      "เหล็ก",
      "อื่นๆ",
    ];
    const map = new Map<string, ResultRow[]>();
    for (const r of results) {
      const label = r.group_name || "อื่นๆ";
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(r);
    }
    const labels = [
      ...order.filter((l) => map.has(l)),
      ...[...map.keys()].filter((k) => !order.includes(k)),
    ];
    return labels.map((label) => ({ label, rows: map.get(label)! }));
  }, [results]);

    const loadReport = async () => {
    setLoadingReport(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("project_slab_results")
      .select(
        "id, level_name, item_name, unit, quantity_raw, quantity_with_waste, amount_raw, amount_with_waste, item_type, item_id, item_code, unit_price"
      )
      .eq("project_id", projectId);

    const map = new Map<
      string,
      {
        level_name: string;
        item_name: string;
        unit: string;
        quantity: number;
        amount_mat: number;
        amount_lab: number;
        item_id?: string | null;
        item_code?: string | null;
        item_type?: string | null;
        unit_price?: number | null;
        quantity_raw: number;
        quantity_with_waste: number;
        amount_raw: number;
        amount_with_waste: number;
      }
    >();

    for (const r of data || []) {
      const key = `${r.level_name || "-"}|${r.item_id ?? ""}|${r.item_name}|${r.unit}|${r.item_type || "material"}`;
      const cur =
        map.get(key) || {
          level_name: r.level_name || "-",
          item_name: r.item_name,
          unit: r.unit,
          quantity: 0,
          amount_mat: 0,
          amount_lab: 0,
          item_id: (r.item_id as string) || null,
          item_code: (r.item_code as string) || null,
          item_type: (r.item_type as string) || "material",
          unit_price: Number(r.unit_price) || 0,
          quantity_raw: 0,
          quantity_with_waste: 0,
          amount_raw: 0,
          amount_with_waste: 0,
        };

      const qtyRaw = Number(r.quantity_raw) || 0;
      const qtyWaste = Number(r.quantity_with_waste ?? r.quantity_raw) || 0;
      const amtRaw = Number(r.amount_raw) || 0;
      const amtWaste = Number(r.amount_with_waste ?? r.amount_raw) || 0;

      cur.quantity_raw += qtyRaw;
      cur.quantity_with_waste += qtyWaste;
      cur.amount_raw += amtRaw;
      cur.amount_with_waste += amtWaste;
      cur.quantity = qtyWaste;
      if (r.item_type === "labor") {
        cur.amount_lab += amtWaste;
      } else {
        cur.amount_mat += amtWaste;
      }
      if (r.unit_price != null) cur.unit_price = Number(r.unit_price) || 0;
      map.set(key, cur);
    }

    setReportRows(
      Array.from(map.values())
        .map((r) => ({
          ...r,
          quantity_raw: Number(r.quantity_raw.toFixed(4)),
          quantity_with_waste: Number(r.quantity_with_waste.toFixed(4)),
          amount_raw: Number(r.amount_raw.toFixed(2)),
          amount_with_waste: Number(r.amount_with_waste.toFixed(2)),
          quantity: Number(r.quantity_with_waste.toFixed(4)),
        }))
        .sort((a, b) => {
          const lv = a.level_name.localeCompare(b.level_name, "th");
          if (lv !== 0) return lv;
          const ta = a.item_type === "material" ? 0 : 1;
          const tb = b.item_type === "material" ? 0 : 1;
          if (ta !== tb) return ta - tb;
          return a.item_name.localeCompare(b.item_name, "th");
        })
    );
    setLoadingReport(false);
  };

  const reportRowKey = (r: {
    level_name?: string;
    item_id?: string | null;
    item_name: string;
    unit: string;
    item_type?: string | null;
  }) =>
    `${r.level_name || "-"}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type || "material"}`;

  const setReportQty = (
    r: {
      level_name?: string;
      item_id?: string | null;
      item_name: string;
      unit: string;
      item_type?: string | null;
    },
    value: string
  ) => {
    const key = reportRowKey(r);
    setQtyOverrides((prev) => {
      const next = { ...prev };
      if (value.trim() === "") delete next[key];
      else next[key] = value;
      try {
        localStorage.setItem(
          `struct_qty_ov_${projectId}_slab`,
          JSON.stringify(next)
        );
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const clearAllReportQty = () => {
    setQtyOverrides({});
    try {
      localStorage.removeItem(`struct_qty_ov_${projectId}_slab`);
    } catch {
      /* ignore */
    }
  };

  const handleSaveReportToBoq = async () => {
    const keys = Object.keys(qtyOverrides).filter(
      (k) => qtyOverrides[k] != null && String(qtyOverrides[k]).trim() !== ""
    );
    if (keys.length === 0) {
      alert("ยังไม่ได้แก้จำนวนรายการใด");
      return;
    }
    if (
      !confirm(
        `บันทึกจำนวนที่แก้ ${keys.length} รายการกลับฐานข้อมูล?\nBOQ จะดึงค่าใหม่เมื่อเปิดหน้า BOQ`
      )
    )
      return;

    setSavingReport(true);
    try {
      const supabase = createClient();
      const { data: allRows, error } = await supabase
        .from("project_slab_results")
        .select(
          "id, level_name, item_id, item_name, unit, item_type, quantity_raw, quantity_with_waste, unit_price"
        )
        .eq("project_id", projectId);

      if (error) {
        alert("โหลดผลไม่สำเร็จ: " + error.message);
        setSavingReport(false);
        return;
      }

      type DbRow = {
        id?: string;
        level_name?: string;
        item_id?: string | null;
        item_name?: string;
        unit?: string;
        item_type?: string;
        quantity_raw?: number;
        quantity_with_waste?: number;
        unit_price?: number;
      };

      const groups = new Map<string, DbRow[]>();
      for (const r of (allRows || []) as DbRow[]) {
        const key = reportRowKey({
          level_name: r.level_name || "-",
          item_id: r.item_id,
          item_name: r.item_name || "",
          unit: r.unit || "",
          item_type: r.item_type || "material",
        });
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(r);
      }

      let updated = 0;
      for (const key of keys) {
        const targetQty = Number(qtyOverrides[key]);
        if (!Number.isFinite(targetQty) || targetQty < 0) continue;
        const rows = groups.get(key) || [];
        const sumRaw = rows.reduce(
          (s, r) => s + (Number(r.quantity_raw) || 0),
          0
        );
        for (const r of rows) {
          if (!r.id) continue;
          const price = Number(r.unit_price) || 0;
          let newRaw: number;
          let newWaste: number;
          if (sumRaw > 0) {
            const share = (Number(r.quantity_raw) || 0) / sumRaw;
            newRaw = targetQty * share;
            const wf =
              (Number(r.quantity_raw) || 0) > 0
                ? (Number(r.quantity_with_waste) || 0) /
                  (Number(r.quantity_raw) || 1)
                : 1;
            newWaste = newRaw * wf;
          } else {
            newRaw = targetQty / Math.max(rows.length, 1);
            newWaste = newRaw;
          }
          const { error: upErr } = await supabase
            .from("project_slab_results")
            .update({
              quantity_raw: Number(newRaw.toFixed(4)),
              quantity_with_waste: Number(newWaste.toFixed(4)),
              amount_raw: Number((newRaw * price).toFixed(2)),
              amount_with_waste: Number((newWaste * price).toFixed(2)),
            })
            .eq("id", r.id);
          if (!upErr) updated += 1;
        }
      }

      clearAllReportQty();
      await loadReport();
      alert(`บันทึกแล้ว ${updated} แถว — เปิด BOQ รวมเพื่อดูมูลค่าใหม่`);
    } catch (e) {
      console.error(e);
      alert("บันทึกไม่สำเร็จ");
    } finally {
      setSavingReport(false);
    }
  };

  useEffect(() => {
    if (tab === "report") {
      try {
        const raw = localStorage.getItem(`struct_qty_ov_${projectId}_slab`);
        if (raw) setQtyOverrides(JSON.parse(raw));
      } catch {
        /* ignore */
      }
      loadReport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, projectId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm text-slate-400">กำลังโหลด...</p>
        </div>
      </div>
    );
  }

     const barFromKg = (row: { item_id: string | null }, qtyKg: number) => {
    const item = masterItems.find((i) => i.id === row.item_id);
    if (!item) return null;
    const uw = item.unit_weight != null ? Number(item.unit_weight) : 0;
    const stdLen =
      item.standard_length != null ? Number(item.standard_length) : 0;
    if (uw <= 0 || stdLen <= 0 || qtyKg <= 0) return null;
    return qtyKg / (uw * stdLen);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">


      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
          <div className="mx-auto max-w-7xl space-y-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
                onClick={() => router.push(`/projects/${projectId}/structure`)}
              >
                ← โครงสร้าง
              </Button>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-white">
                  พื้น
                </h1>
                <p className="text-xs text-slate-400">{projectName}</p>
              </div>
            </div>
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
              {(
                [
                  { key: "add" as const, label: "Add Data" },
                  { key: "check" as const, label: "Check Data" },
                  { key: "report" as const, label: "Report" },
                ] as const
              ).map((t) => (
                <Button
                  key={t.key}
                  size="sm"
                  variant="ghost"
                  className={
                    tab === t.key
                      ? "bg-sky-600 text-white hover:bg-sky-500 hover:text-white"
                      : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  }
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                </Button>
              ))}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
          {tab === "add" && (
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
                            <Card className="h-fit border-slate-800 bg-slate-900/70 text-slate-100">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-slate-100">รายการพื้น</CardTitle>
                  <CardDescription>{elements.length} รายการ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      disabled={!selectedId}
                      onClick={() => {
                        if (!selectedId) return;
                        void handleClone(selectedId);
                      }}
                    >
                      สร้างซ้ำ
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={handleNew}
                    >
                      + เพิ่มพื้น
                    </Button>
                  </div>

                  {cloneFromName && (
                    <p className="rounded-md bg-amber-500/15 px-2 py-1.5 text-xs text-amber-200 ring-1 ring-amber-500/30">
                      กำลังสร้างสำเนาจาก「{cloneFromName}」— เปลี่ยนชื่อแล้วกดบันทึก
                    </p>
                  )}

                  <div className="max-h-[75vh] space-y-1 overflow-y-auto">
                    {elements.map((el) => (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => handleSelect(el.id)}
                        className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                          selectedId === el.id
                            ? "border-sky-500/50 bg-sky-500/20 text-sky-100 shadow-sm shadow-sky-900/20"
                            : "border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100"
                        }`}
                      >
                        <div className="truncate font-medium">{el.name}</div>
                        <div className="text-xs text-slate-400">พื้น</div>
                      </button>
                    ))}
                    {elements.length === 0 && (
                      <p className="py-4 text-center text-sm text-slate-400">
                        ยังไม่มีชิ้นงาน
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-4">
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">
                      {selectedId ? "แก้ไขชิ้นงานพื้น" : "เพิ่มชิ้นงานพื้นใหม่"}
                    </CardTitle>
                    <CardDescription>ข้อมูลพื้นฐาน</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>ประเภทพื้น</Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                        value={form.slab_type}
                        onChange={(e) => patch({ slab_type: e.target.value })}
                      >
                        {SLAB_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>ชั้น</Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                        value={form.level_name}
                        onChange={(e) => patch({ level_name: e.target.value })}
                      >
                        {LEVELS.map((lv) => (
                          <option key={lv} value={lv}>
                            {lv}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>สัญลักษณ์พื้น</Label>
                      <Input
                        value={form.symbol}
                        onChange={(e) => patch({ symbol: e.target.value })}
                        placeholder="S1 / GS / PS"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>ชื่อชิ้นงาน</Label>
                      <Input
                        value={form.mark_name}
                        onChange={(e) => patch({ mark_name: e.target.value })}
                        placeholder="พื้นห้องนอน"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>กว้าง (ม.)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={form.short_span_m}
                        onChange={(e) =>
                          patch({ short_span_m: e.target.value })
                        }
                        placeholder="1.50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>ยาว (ม.)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={form.long_span_m}
                        onChange={(e) =>
                          patch({ long_span_m: e.target.value })
                        }
                        placeholder="2.00"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>หนา (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={form.thickness_m}
                        onChange={(e) =>
                          patch({ thickness_m: e.target.value })
                        }
                        placeholder="0.10"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>จำนวน</Label>
                      <Input
                        type="number"
                        step="1"
                        min="1"
                        value={form.qty}
                        onChange={(e) => patch({ qty: e.target.value })}
                        placeholder="มิติ ต้องเท่ากันทุกชิ้นงาน"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>หมายเหตุ</Label>
                      <Input
                        value={form.note}
                        onChange={(e) => patch({ note: e.target.value })}
                        placeholder="ไม่บังคับ"
                      />
                    </div>
                  </CardContent>
                </Card>
                        <SlabDiagram type={form.slab_type} />
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">วัสดุและค่าแรง</CardTitle>
                    <CardDescription>
                      ติ๊กช่องเพื่อเปิดใช้รายการ
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                   <Section
  title="1. คอนกรีต"
  enabled={form.use_concrete}
  onToggle={(v) => patch({ use_concrete: v })}
>
  <div className="flex flex-wrap gap-4 text-sm mb-1">
    <label className="flex items-center gap-2">
      <input
        type="radio"
        name="concrete_mode"
        checked={form.concrete_mode === "manual"}
        onChange={() =>
          patch({ concrete_mode: "manual", concrete_standard_id: "" })
        }
      />
      รายละเอียดเอง
    </label>
    <label className="flex items-center gap-2">
      <input
        type="radio"
        name="concrete_mode"
        checked={form.concrete_mode === "standard"}
        onChange={() => patch({ concrete_mode: "standard" })}
      />
      จากมาตรฐาน
    </label>
  </div>

  {form.concrete_mode === "manual" ? (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label>วัสดุ</Label>
        <MasterSelect
          items={optsConcreteMat}
          value={form.concrete_mat_id}
          onChange={(id: string) => patch({ concrete_mat_id: id })}
          placeholder="-- คอนกรีต --"
        />
      </div>
      <div className="space-y-1">
        <Label>ค่าแรง</Label>
        <MasterSelect
          items={optsConcreteLab}
          value={form.concrete_lab_id}
          onChange={(id: string) => patch({ concrete_lab_id: id })}
          placeholder="-- ค่าแรง --"
        />
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      <Label>เลือกมาตรฐานคอนกรีต</Label>
      <select
        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
        value={form.concrete_standard_id}
        onChange={(e) =>
          patch({ concrete_standard_id: e.target.value })
        }
      >
        <option value="">-- เลือกมาตรฐาน --</option>
        {stdConcrete.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code ? `${s.code} · ` : ""}
            {s.name}
          </option>
        ))}
      </select>
      <p className="text-xs text-slate-400">
        ใช้ส่วนประกอบจากมาตรฐาน — ไม่ต้องเลือกวัสดุย่อยในกลุ่มนี้
      </p>
    </div>
  )}
</Section>

<div className="rounded-md border border-slate-700 bg-slate-950/40 p-3 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2">
    <p className="text-sm font-medium">
      กลุ่มไม้แบบ / ค้ำ / คร่าว / ตง
    </p>
    <div className="flex flex-wrap gap-4 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name="formwork_mode"
          checked={form.formwork_mode === "manual"}
          onChange={() =>
            patch({ formwork_mode: "manual", formwork_standard_id: "" })
          }
        />
        รายละเอียดเอง
      </label>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name="formwork_mode"
          checked={form.formwork_mode === "standard"}
          onChange={() => patch({ formwork_mode: "standard" })}
        />
        จากมาตรฐาน
      </label>
    </div>
  </div>

  {form.formwork_mode === "standard" ? (
    <div className="space-y-2">
      <Label>เลือกมาตรฐานงานไม้แบบ</Label>
      <select
        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
        value={form.formwork_standard_id}
        onChange={(e) =>
          patch({ formwork_standard_id: e.target.value })
        }
      >
        <option value="">-- เลือกมาตรฐาน --</option>
        {stdFormwork.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code ? `${s.code} · ` : ""}
            {s.name}
          </option>
        ))}
      </select>
      <p className="text-xs text-slate-400">
        ช่องย่อยไม้แบบถูกปิด เพื่อกันกรอกซ้ำกับมาตรฐาน
      </p>
    </div>
  ) : (
    <div className="space-y-3">
      {/* วาง Section 2.1, 2.2, 3.1, 3.2, 3.3 เดิมทั้งหมดไว้ในนี้ */}
                    
                    <Section
                      title="2.1 ไม้แบบด้านข้าง"
                      enabled={form.use_form_side}
                      onToggle={(v) => patch({ use_form_side: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsFormMat}
                          value={form.form_side_mat_id}
                          onChange={(id: string) =>
                            patch({ form_side_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsFormLab}
                          value={form.form_side_lab_id}
                          onChange={(id: string) =>
                            patch({ form_side_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>สูง (ม.)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.form_side_height_m}
                            onChange={(e) =>
                              patch({ form_side_height_m: e.target.value })}
                              placeholder="ความสูงไม้แบบด้านข้าง"
                              />                           
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm items-center">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.form_side_use_width}
                            onChange={(e) =>
                              patch({ form_side_use_width: e.target.checked })
                            }
                          />
                          ด้านกว้าง
                        </label>
                        <Input
                          className="w-30"
                          type="number"
                          value={form.form_side_count_w}
                          onChange={(e) =>
                            patch({ form_side_count_w: e.target.value })
                          }
                          placeholder="จำนวนด้าน"
                          disabled={!form.form_side_use_width}
                        />
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.form_side_use_length}
                            onChange={(e) =>
                              patch({ form_side_use_length: e.target.checked })
                            }                            
                          />
                          ด้านยาว
                        </label>
                        <Input
                          className="w-30"
                          type="number"
                          value={form.form_side_count_l}
                          onChange={(e) =>
                            patch({ form_side_count_l: e.target.value })
                          }
                          placeholder="จำนวนด้าน"
                          disabled={!form.form_side_use_length}
                        />
                      </div>
                    </Section>
                        
                    <Section
                      title="2.2 ไม้แบบท้องพื้น"
                      enabled={form.use_form_bottom}
                      onToggle={(v) => patch({ use_form_bottom: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsFormMat}
                          value={form.form_bottom_mat_id}
                          onChange={(id: string) =>
                            patch({ form_bottom_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsFormLab}
                          value={form.form_bottom_lab_id}
                          onChange={(id: string) =>
                            patch({ form_bottom_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                      </div>
                    </Section>
                         
                    <Section
                      title="3.1 ไม้ค้ำยัน"
                      enabled={form.use_prop}
                      onToggle={(v) => patch({ use_prop: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsPropMat}
                          value={form.prop_mat_id}
                          onChange={(id: string) =>
                            patch({ prop_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsPropLab}
                          value={form.prop_lab_id}
                          onChange={(id: string) =>
                            patch({ prop_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>จำนวน / ตร.ม.</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.prop_per_m2}
                            onChange={(e) =>
                              patch({ prop_per_m2: e.target.value })
                            }
                            placeholder="จำนวน ต่อ 1 ตร.ม."
                          />
                        </div>
                      </div>
                    </Section>
                           
                    <Section
                      title="3.2 ไม้คร่าว"
                      enabled={form.use_cleat}
                      onToggle={(v) => patch({ use_cleat: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsCleatMat}
                          value={form.cleat_mat_id}
                          onChange={(id: string) =>
                            patch({ cleat_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsCleatLab}
                          value={form.cleat_lab_id}
                          onChange={(id: string) =>
                            patch({ cleat_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>จำนวน / ตร.ม.</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.cleat_per_m2}
                            onChange={(e) =>
                              patch({ cleat_per_m2: e.target.value })
                            }
                            placeholder="จำนวน ต่อ 1 ตร.ม."
                          />
                        </div>
                      </div>
                    </Section>
                          
                    <Section
                      title="3.3 ตงท้องคาน"
                      enabled={form.use_joist}
                      onToggle={(v) => patch({ use_joist: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsJoistMat}
                          value={form.joist_mat_id}
                          onChange={(id: string) =>
                            patch({ joist_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsJoistLab}
                          value={form.joist_lab_id}
                          onChange={(id: string) =>
                            patch({ joist_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>จำนวน / ตร.ม.</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.joist_per_m2}
                            onChange={(e) =>
                              patch({ joist_per_m2: e.target.value })
                            }
                            placeholder="จำนวน ต่อ 1 ตร.ม."
                          />
                        </div>
                      </div>
                    </Section>
    </div>
  )}
</div>

                    <Section
                      title="4. ตะปู"
                      enabled={form.use_nail}
                      onToggle={(v) => patch({ use_nail: v })}
                    >
                      <MasterSelect
                        items={optsNailMat}
                        value={form.nail_mat_id}
                        onChange={(id: string) =>
                          patch({ nail_mat_id: id })
                        }
                        placeholder="-- ตะปู --"
                      />
                    </Section>

                    <Section
                      title="5. ทรายหยาบ"
                      enabled={form.use_sand}
                      onToggle={(v) => patch({ use_sand: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsSandMat}
                          value={form.sand_mat_id}
                          onChange={(id: string) =>
                            patch({ sand_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsSandLab}
                          value={form.sand_lab_id}
                          onChange={(id: string) =>
                            patch({ sand_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>หนา (ม.)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.sand_thick_m}
                            onChange={(e) =>
                              patch({ sand_thick_m: e.target.value })
                            }
                            placeholder="กรอกความหนา"
                          />
                        </div>
                      </div>
                    </Section>

                    <Section
                      title="6. ดินถมภายใน"
                      enabled={form.use_fill}
                      onToggle={(v) => patch({ use_fill: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsFillMat}
                          value={form.fill_mat_id}
                          onChange={(id: string) =>
                            patch({ fill_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsFillLab}
                          value={form.fill_lab_id}
                          onChange={(id: string) =>
                            patch({ fill_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>หนา (ม.)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.fill_thick_m}
                            onChange={(e) =>
                              patch({ fill_thick_m: e.target.value })
                            }
                            placeholder="กรอกความหนา"
                          />
                        </div>
                      </div>
                    </Section>

                    <Section
                      title="7. วัสดุกันชื้น"
                      enabled={form.use_moisture}
                      onToggle={(v) => patch({ use_moisture: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsMoistureMat}
                          value={form.moisture_mat_id}
                          onChange={(id: string) =>
                            patch({ moisture_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsMoistureLab}
                          value={form.moisture_lab_id}
                          onChange={(id: string) =>
                            patch({ moisture_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                      </div>
                    </Section>

                    <Section
                      title="8. คอนกรีต Topping"
                      enabled={form.use_topping}
                      onToggle={(v) => patch({ use_topping: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsToppingMat}
                          value={form.topping_mat_id}
                          onChange={(id: string) =>
                            patch({ topping_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsToppingLab}
                          value={form.topping_lab_id}
                          onChange={(id: string) =>
                            patch({ topping_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>หนา (ม.)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.topping_thick_m}
                            onChange={(e) =>
                              patch({ topping_thick_m: e.target.value })
                            }
                            placeholder="กรอกความหนา"
                          />
                        </div>
                      </div>
                    </Section>

                    <Section
  title="9. แผ่นพื้นสำเร็จรูป"
  enabled={form.use_precast}
  onToggle={(v) => patch({ use_precast: v })}
>
  <div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-1">
      <Label>วัสดุ</Label>
      <MasterSelect
        items={optsPrecastMat}
        value={form.precast_mat_id}
        onChange={(id: string) => patch({ precast_mat_id: id })}
        placeholder="-- วัสดุ --"
      />
    </div>
    <div className="space-y-1">
      <Label>ค่าแรง</Label>
      <MasterSelect
        items={optsPrecastLab}
        value={form.precast_lab_id}
        onChange={(id: string) => patch({ precast_lab_id: id })}
        placeholder="-- ค่าแรง --"
      />
    </div>
    <div className="space-y-1">
      <Label>กว้างของแผ่น (ม.)</Label>
      <Input
        type="number"
        step="0.01"
        value={form.precast_width_m}
        onChange={(e) => patch({ precast_width_m: e.target.value })}
        placeholder="เช่น 0.35"
      />
    </div>
  </div>

  <div className="space-y-2">
    <Label>แนวการวางแผ่น (ใช้คำนวณจำนวนแผ่น)</Label>
    <div className="flex flex-wrap gap-4 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={form.precast_use_width}
          onChange={(e) =>
            patch({ precast_use_width: e.target.checked })
          }
        />
        ด้านกว้าง — สูตร: ก ÷ กว้างแผ่น × จ
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={form.precast_use_length}
          onChange={(e) =>
            patch({ precast_use_length: e.target.checked })
          }
        />
        ด้านยาว — สูตร: ย ÷ กว้างแผ่น × จ
      </label>
    </div>
    <p className="text-xs text-slate-400">
      พื้นที่ (ตร.ม.) = ก × ย × จ เสมอ · จำนวนแผ่นคิดเฉพาะแนวที่ติ๊ก
    </p>
  </div>
</Section>

                    <Section
                      title="10. บาร์รับน้ำหนักแผ่นพื้น"
                      enabled={form.use_bearing_bar}
                      onToggle={(v) => patch({ use_bearing_bar: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsBarMat}
                          value={form.bearing_bar_mat_id}
                          onChange={(id: string) =>
                            patch({ bearing_bar_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsBarLab}
                          value={form.bearing_bar_lab_id}
                          onChange={(id: string) =>
                            patch({ bearing_bar_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                        <div className="space-y-1">
                          <Label>สูง (ม.)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={form.bearing_bar_height_m}
                            onChange={(e) =>
                              patch({ bearing_bar_height_m: e.target.value })
                            }
                            placeholder="ความสูงของบาร์รับน้ำหนัก"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>จำนวนจุด</Label>
                          <Input
                            type="number"
                            value={form.bearing_bar_points}
                            onChange={(e) =>
                              patch({ bearing_bar_points: e.target.value })
                            }
                            placeholder="จำนวนจุดรับน้ำหนัก"
                          />
                        </div>
                      </div>
                      <div className="flex gap-4 text-sm">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.bearing_bar_use_width}
                            onChange={(e) =>
                              patch({
                                bearing_bar_use_width: e.target.checked,
                              })
                            }
                          />
                          ด้านกว้าง
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.bearing_bar_use_length}
                            onChange={(e) =>
                              patch({
                                bearing_bar_use_length: e.target.checked,
                              })
                            }
                          />
                          ด้านยาว
                        </label>
                      </div>
                    </Section>

                    <Section
                      title="ตะแกรงเหล็กสำเร็จรูป"
                      enabled={form.use_mesh}
                      onToggle={(v) => patch({ use_mesh: v })}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MasterSelect
                          items={optsMeshMat}
                          value={form.mesh_mat_id}
                          onChange={(id: string) =>
                            patch({ mesh_mat_id: id })
                          }
                          placeholder="-- วัสดุ --"
                        />
                        <MasterSelect
                          items={optsMeshLab}
                          value={form.mesh_lab_id}
                          onChange={(id: string) =>
                            patch({ mesh_lab_id: id })
                          }
                          placeholder="-- ค่าแรง --"
                        />
                      </div>
                    </Section>

                    {/* ===== เหล็กเสริม ===== */}
                    <div className="rounded-md border border-slate-700 bg-slate-950/40 p-3 space-y-3">
                      <p className="text-sm font-medium">เหล็กเสริมพื้น</p>

                      <Section
                        title="ค่าแรงผูกเหล็ก"
                        enabled={form.use_rebar_labor}
                        onToggle={(v) => patch({ use_rebar_labor: v })}
                      >
                        <MasterSelect
                          items={optsRebarLab}
                          value={form.rebar_labor_id}
                          onChange={(id: string) =>
                            patch({ rebar_labor_id: id })
                          }
                          placeholder="-- ค่าแรงผูกเหล็ก --"
                        />
                        <p className="text-xs text-slate-400">
                          คิดจากน้ำหนักเหล็กทั้งหมด (กก.)
                        </p>
                      </Section>

                      <Section
                        title="เหล็กล่าง — ด้านกว้าง"
                        enabled={form.use_bot_w}
                        onToggle={(v) => patch({ use_bot_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.bot_w_mat_id}
                            onChange={(id: string) =>
                              patch({ bot_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_w_spacing_m}
                              onChange={(e) =>
                                patch({ bot_w_spacing_m: e.target.value })
                              }
                              placeholder="0.20"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_w_hook_m}
                              onChange={(e) =>
                                patch({ bot_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_w_cover_m}
                              onChange={(e) =>
                                patch({ bot_w_cover_m: e.target.value })
                              }
                              placeholder="0.02"
                            />
                          </div>
                        </div>
                        <p className="text-xs text-slate-400">
                          จำนวน = ย/@+1 · ยาวเส้น = ก−2×cover+งอ · ×จ · ×นน./ม.
                        </p>
                          <label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.bot_w_len_auto}
    onChange={(e) => {
      const auto = e.target.checked;
      patch({
        bot_w_len_auto: auto,
        ...(auto
          ? {
              bot_w_bar_len_m: String(
                Number(rebarPreview.bot_w.autoLen.toFixed(4))
              ),
            }
          : {}),
      });
    }}
  />
  คำนวณความยาวอัตโนมัติ
</label>
<div className="space-y-1 max-w-xs">
  <Label>ความยาว/เส้น (ม.)</Label>
  <Input
    type="number"
    step="0.001"
    value={
      form.bot_w_len_auto
        ? String(Number(rebarPreview.bot_w.autoLen.toFixed(4)))
        : form.bot_w_bar_len_m
    }
    onChange={(e) =>
      patch({ bot_w_len_auto: false, bot_w_bar_len_m: e.target.value })
    }
    disabled={form.bot_w_len_auto}
  />
</div>
{form.use_bot_w && (
  <RebarStat
    count={rebarPreview.bot_w.count}
    barLen={
      form.bot_w_len_auto
        ? rebarPreview.bot_w.autoLen
        : toNum(form.bot_w_bar_len_m)
    }
    meters={
      (form.bot_w_len_auto
        ? rebarPreview.bot_w.autoLen
        : toNum(form.bot_w_bar_len_m)) *
      rebarPreview.bot_w.count *
      จQty
    }
  />
)}
                      </Section>

                      <Section
                        title="เหล็กล่าง — ด้านยาว"
                        enabled={form.use_bot_l}
                        onToggle={(v) => patch({ use_bot_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.bot_l_mat_id}
                            onChange={(id: string) =>
                              patch({ bot_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_l_spacing_m}
                              onChange={(e) =>
                                patch({ bot_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_l_hook_m}
                              onChange={(e) =>
                                patch({ bot_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.bot_l_cover_m}
                              onChange={(e) =>
                                patch({ bot_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                           <label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.bot_l_len_auto}
    onChange={(e) => {
      const auto = e.target.checked;
      patch({
        bot_l_len_auto: auto,
        ...(auto
          ? {
              bot_l_bar_len_m: String(
                Number(rebarPreview.bot_l.autoLen.toFixed(4))
              ),
            }
          : {}),
      });
    }}
  />
  คำนวณความยาวอัตโนมัติ
</label>
<div className="space-y-1 max-w-xs">
  <Label>ความยาว/เส้น (ม.)</Label>
  <Input
    type="number"
    step="0.001"
    value={
      form.bot_l_len_auto
        ? String(Number(rebarPreview.bot_l.autoLen.toFixed(4)))
        : form.bot_l_bar_len_m
    }
    onChange={(e) =>
      patch({ bot_l_len_auto: false, bot_l_bar_len_m: e.target.value })
    }
    disabled={form.bot_l_len_auto}
  />
</div>
{form.use_bot_l && (
  <RebarStat
    count={rebarPreview.bot_l.count}
    barLen={
      form.bot_l_len_auto
        ? rebarPreview.bot_l.autoLen
        : toNum(form.bot_l_bar_len_m)
    }
    meters={
      (form.bot_l_len_auto
        ? rebarPreview.bot_l.autoLen
        : toNum(form.bot_l_bar_len_m)) *
      rebarPreview.bot_l.count *
      จQty
    }
  />
)}
                      </Section>

                      <Section
                        title="เหล็กบน — ด้านกว้าง"
                        enabled={form.use_top_w}
                        onToggle={(v) => patch({ use_top_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.top_w_mat_id}
                            onChange={(id: string) =>
                              patch({ top_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_w_spacing_m}
                              onChange={(e) =>
                                patch({ top_w_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_w_hook_m}
                              onChange={(e) =>
                                patch({ top_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_w_cover_m}
                              onChange={(e) =>
                                patch({ top_w_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.top_w_angle}
                            onChange={(e) =>
                              patch({ top_w_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.top_w_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_w_angle_m}
                              onChange={(e) =>
                                patch({ top_w_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                             <label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.top_w_len_auto}
    onChange={(e) => {
      const auto = e.target.checked;
      patch({
        top_w_len_auto: auto,
        ...(auto
          ? {
              top_w_bar_len_m: String(
                Number(rebarPreview.top_w.autoLen.toFixed(4))
              ),
            }
          : {}),
      });
    }}
  />
  คำนวณความยาวอัตโนมัติ
</label>
<div className="space-y-1 max-w-xs">
  <Label>ความยาว/เส้น (ม.)</Label>
  <Input
    type="number"
    step="0.001"
    value={
      form.top_w_len_auto
        ? String(Number(rebarPreview.top_w.autoLen.toFixed(4)))
        : form.top_w_bar_len_m
    }
    onChange={(e) =>
      patch({ top_w_len_auto: false, top_w_bar_len_m: e.target.value })
    }
    disabled={form.top_w_len_auto}
  />
</div>
{form.use_top_w && (
  <RebarStat
    count={rebarPreview.top_w.count}
    barLen={
      form.top_w_len_auto
        ? rebarPreview.top_w.autoLen
        : toNum(form.top_w_bar_len_m)
    }
    meters={
      (form.top_w_len_auto
        ? rebarPreview.top_w.autoLen
        : toNum(form.top_w_bar_len_m)) *
      rebarPreview.top_w.count *
      จQty
    }
  />
)}
                      </Section>

                      <Section
                        title="เหล็กบน — ด้านยาว"
                        enabled={form.use_top_l}
                        onToggle={(v) => patch({ use_top_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.top_l_mat_id}
                            onChange={(id: string) =>
                              patch({ top_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_l_spacing_m}
                              onChange={(e) =>
                                patch({ top_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_l_hook_m}
                              onChange={(e) =>
                                patch({ top_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_l_cover_m}
                              onChange={(e) =>
                                patch({ top_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.top_l_angle}
                            onChange={(e) =>
                              patch({ top_l_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.top_l_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.top_l_angle_m}
                              onChange={(e) =>
                                patch({ top_l_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                       <label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.top_l_len_auto}
    onChange={(e) => {
      const auto = e.target.checked;
      patch({
        top_l_len_auto: auto,
        ...(auto
          ? {
              top_l_bar_len_m: String(
                Number(rebarPreview.top_l.autoLen.toFixed(4))
              ),
            }
          : {}),
      });
    }}
  />
  คำนวณความยาวอัตโนมัติ
</label>
<div className="space-y-1 max-w-xs">
  <Label>ความยาว/เส้น (ม.) 2 ด้าน</Label>
  <Input
    type="number"
    step="0.001"
    value={
      form.top_l_len_auto
        ? String(Number(rebarPreview.top_l.autoLen.toFixed(4)))
        : form.top_l_bar_len_m
    }
    onChange={(e) =>
      patch({ top_l_len_auto: false, top_l_bar_len_m: e.target.value })
    }
    disabled={form.top_l_len_auto}
  />
</div>
{form.use_top_l && (
  <RebarStat
    count={rebarPreview.top_l.count}
    barLen={
      form.top_l_len_auto
        ? rebarPreview.top_l.autoLen
        : toNum(form.top_l_bar_len_m)
    }
    meters={
      (form.top_l_len_auto
        ? rebarPreview.top_l.autoLen
        : toNum(form.top_l_bar_len_m)) *
      rebarPreview.top_l.count *
      จQty
    }
  />
)}
                      </Section>

                    {/* ===== เหล็กคอม้า ===== */}
                    <div className="rounded-md border border-slate-700 bg-slate-950/40 p-3 space-y-3">
                      <p className="text-sm font-medium">เหล็กคอม้า (สลับตรง)</p>
                      <p className="text-xs text-slate-400">
                        ต้องกรอกความหนาพื้น · จำนวนคอม้า/ตรง = (ด้าน/@+1)/2
                      </p>

                      {/* --- คอม้า บน กว้าง --- */}
                      <Section
                        title="คอม้า — บน ด้านกว้าง"
                        enabled={form.use_alt_top_w}
                        onToggle={(v) => patch({ use_alt_top_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.alt_top_w_mat_id}
                            onChange={(id: string) =>
                              patch({ alt_top_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_w_spacing_m}
                              onChange={(e) =>
                                patch({ alt_top_w_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_w_hook_m}
                              onChange={(e) =>
                                patch({ alt_top_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_w_cover_m}
                              onChange={(e) =>
                                patch({ alt_top_w_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.alt_top_w_angle}
                            onChange={(e) =>
                              patch({ alt_top_w_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.alt_top_w_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_w_angle_m}
                              onChange={(e) =>
                                patch({ alt_top_w_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                                               {form.use_alt_top_w &&
                          (() => {
                            const p = calcAlt(
                              "w",
                              toNum(form.alt_top_w_spacing_m),
                              toNum(form.alt_top_w_hook_m),
                              toNum(form.alt_top_w_cover_m),
                              form.alt_top_w_angle
                                ? toNum(form.alt_top_w_angle_m)
                                : 0
                            );
                            return (
                              <div className="space-y-2">
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-sky-300">
                                    คอม้า
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-emerald-300">
                                    เส้นตรง
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </Section>

                      {/* --- คอม้า บน ยาว --- */}
                      <Section
                        title="คอม้า — บน ด้านยาว"
                        enabled={form.use_alt_top_l}
                        onToggle={(v) => patch({ use_alt_top_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.alt_top_l_mat_id}
                            onChange={(id: string) =>
                              patch({ alt_top_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_l_spacing_m}
                              onChange={(e) =>
                                patch({ alt_top_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_l_hook_m}
                              onChange={(e) =>
                                patch({ alt_top_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_l_cover_m}
                              onChange={(e) =>
                                patch({ alt_top_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.alt_top_l_angle}
                            onChange={(e) =>
                              patch({ alt_top_l_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.alt_top_l_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_top_l_angle_m}
                              onChange={(e) =>
                                patch({ alt_top_l_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                                               {form.use_alt_top_l &&
                          (() => {
                            const p = calcAlt(
                              "l",
                              toNum(form.alt_top_l_spacing_m),
                              toNum(form.alt_top_l_hook_m),
                              toNum(form.alt_top_l_cover_m),
                              form.alt_top_l_angle
                                ? toNum(form.alt_top_l_angle_m)
                                : 0
                            );
                            return (
                              <div className="space-y-2">
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-sky-300">
                                    คอม้า
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-emerald-300">
                                    เส้นตรง
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </Section>

                      {/* --- คอม้า ล่าง กว้าง --- */}
                      <Section
                        title="คอม้า — ล่าง ด้านกว้าง"
                        enabled={form.use_alt_bot_w}
                        onToggle={(v) => patch({ use_alt_bot_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.alt_bot_w_mat_id}
                            onChange={(id: string) =>
                              patch({ alt_bot_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_w_spacing_m}
                              onChange={(e) =>
                                patch({ alt_bot_w_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_w_hook_m}
                              onChange={(e) =>
                                patch({ alt_bot_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_w_cover_m}
                              onChange={(e) =>
                                patch({ alt_bot_w_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.alt_bot_w_angle}
                            onChange={(e) =>
                              patch({ alt_bot_w_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.alt_bot_w_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_w_angle_m}
                              onChange={(e) =>
                                patch({ alt_bot_w_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                                                {form.use_alt_bot_w &&
                          (() => {
                            const p = calcAlt(
                              "w",
                              toNum(form.alt_bot_w_spacing_m),
                              toNum(form.alt_bot_w_hook_m),
                              toNum(form.alt_bot_w_cover_m),
                              form.alt_bot_w_angle
                                ? toNum(form.alt_bot_w_angle_m)
                                : 0
                            );
                            return (
                              <div className="space-y-2">
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-sky-300">
                                    คอม้า
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-emerald-300">
                                    เส้นตรง
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </Section>

                      {/* --- คอม้า ล่าง ยาว --- */}
                      <Section
                        title="คอม้า — ล่าง ด้านยาว"
                        enabled={form.use_alt_bot_l}
                        onToggle={(v) => patch({ use_alt_bot_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.alt_bot_l_mat_id}
                            onChange={(id: string) =>
                              patch({ alt_bot_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_l_spacing_m}
                              onChange={(e) =>
                                patch({ alt_bot_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_l_hook_m}
                              onChange={(e) =>
                                patch({ alt_bot_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_l_cover_m}
                              onChange={(e) =>
                                patch({ alt_bot_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.alt_bot_l_angle}
                            onChange={(e) =>
                              patch({ alt_bot_l_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.alt_bot_l_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.alt_bot_l_angle_m}
                              onChange={(e) =>
                                patch({ alt_bot_l_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                                               {form.use_alt_bot_l &&
                          (() => {
                            const p = calcAlt(
                              "l",
                              toNum(form.alt_bot_l_spacing_m),
                              toNum(form.alt_bot_l_hook_m),
                              toNum(form.alt_bot_l_cover_m),
                              form.alt_bot_l_angle
                                ? toNum(form.alt_bot_l_angle_m)
                                : 0
                            );
                            return (
                              <div className="space-y-2">
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-sky-300">
                                    คอม้า
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersAlt.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="rounded-md border border-slate-700 bg-slate-950/60 p-2">
                                  <div className="mb-1 text-xs font-medium text-emerald-300">
                                    เส้นตรง
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div>
                                      <div className="text-slate-400">
                                        จำนวน/ชุด
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.nStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 2,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        ความยาว/เส้น (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.lenStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-slate-400">
                                        รวมยาว (ม.)
                                      </div>
                                      <div className="font-medium tabular-nums">
                                        {p.metersStr.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                      </Section>
                    </div>
                    {/* ===== จบคอม้า ===== */}

                    {/* ===== เหล็กพิเศษ ===== */}
                    <div className="rounded-md border border-slate-700 bg-slate-950/40 p-3 space-y-3">
                      <p className="text-sm font-medium">เหล็กเสริมพิเศษ</p>

                      {/* --- พิเศษ บน กว้าง --- */}
                      <Section
                        title="พิเศษ — บน ด้านกว้าง"
                        enabled={form.use_sp_top_w}
                        onToggle={(v) => patch({ use_sp_top_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.sp_top_w_mat_id}
                            onChange={(id: string) =>
                              patch({ sp_top_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_w_spacing_m}
                              onChange={(e) =>
                                patch({ sp_top_w_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_w_hook_m}
                              onChange={(e) =>
                                patch({ sp_top_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_w_cover_m}
                              onChange={(e) =>
                                patch({ sp_top_w_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_top_w_angle}
                            onChange={(e) =>
                              patch({ sp_top_w_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.sp_top_w_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_w_angle_m}
                              onChange={(e) =>
                                patch({ sp_top_w_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_top_w_len_auto}
                            onChange={(e) => {
                              const auto = e.target.checked;
                              patch({
                                sp_top_w_len_auto: auto,
                                ...(auto
                                  ? {
                                      sp_top_w_bar_len_m: String(
                                        Number(
                                          rebarPreview.sp_top_w.autoLen.toFixed(4)
                                        )
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                          />
                          คำนวณความยาวอัตโนมัติ
                        </label>
                        <div className="space-y-1 max-w-xs">
                          <Label>ความยาว/เส้น (ม.) 2 ด้าน</Label>
                          <Input
                            type="number"
                            step="0.001"
                            value={
                              form.sp_top_w_len_auto
                                ? String(
                                    Number(
                                      rebarPreview.sp_top_w.autoLen.toFixed(4)
                                    )
                                  )
                                : form.sp_top_w_bar_len_m
                            }
                            onChange={(e) =>
                              patch({
                                sp_top_w_len_auto: false,
                                sp_top_w_bar_len_m: e.target.value,
                              })
                            }
                            disabled={!!form.sp_top_w_len_auto}
                          />
                        </div>
                        {form.use_sp_top_w && (
                          <RebarStat
                            count={rebarPreview.sp_top_w.count}
                            barLen={
                              form.sp_top_w_len_auto
                                ? rebarPreview.sp_top_w.autoLen
                                : toNum(form.sp_top_w_bar_len_m)
                            }
                            meters={
                              (form.sp_top_w_len_auto
                                ? rebarPreview.sp_top_w.autoLen
                                : toNum(form.sp_top_w_bar_len_m)) *
                              rebarPreview.sp_top_w.count *
                              จQty
                            }
                          />
                        )}
                      </Section>

                      {/* --- พิเศษ บน ยาว --- */}
                      <Section
                        title="พิเศษ — บน ด้านยาว"
                        enabled={form.use_sp_top_l}
                        onToggle={(v) => patch({ use_sp_top_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.sp_top_l_mat_id}
                            onChange={(id: string) =>
                              patch({ sp_top_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_l_spacing_m}
                              onChange={(e) =>
                                patch({ sp_top_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_l_hook_m}
                              onChange={(e) =>
                                patch({ sp_top_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_l_cover_m}
                              onChange={(e) =>
                                patch({ sp_top_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_top_l_angle}
                            onChange={(e) =>
                              patch({ sp_top_l_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.sp_top_l_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_top_l_angle_m}
                              onChange={(e) =>
                                patch({ sp_top_l_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_top_l_len_auto}
                            onChange={(e) => {
                              const auto = e.target.checked;
                              patch({
                                sp_top_l_len_auto: auto,
                                ...(auto
                                  ? {
                                      sp_top_l_bar_len_m: String(
                                        Number(
                                          rebarPreview.sp_top_l.autoLen.toFixed(4)
                                        )
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                          />
                          คำนวณความยาวอัตโนมัติ
                        </label>
                        <div className="space-y-1 max-w-xs">
                          <Label>ความยาว/เส้น (ม.) 2 ด้าน</Label>
                          <Input
                            type="number"
                            step="0.001"
                            value={
                              form.sp_top_l_len_auto
                                ? String(
                                    Number(
                                      rebarPreview.sp_top_l.autoLen.toFixed(4)
                                    )
                                  )
                                : form.sp_top_l_bar_len_m
                            }
                            onChange={(e) =>
                              patch({
                                sp_top_l_len_auto: false,
                                sp_top_l_bar_len_m: e.target.value,
                              })
                            }
                            disabled={!!form.sp_top_l_len_auto}
                          />
                        </div>
                        {form.use_sp_top_l && (
                          <RebarStat
                            count={rebarPreview.sp_top_l.count}
                            barLen={
                              form.sp_top_l_len_auto
                                ? rebarPreview.sp_top_l.autoLen
                                : toNum(form.sp_top_l_bar_len_m)
                            }
                            meters={
                              (form.sp_top_l_len_auto
                                ? rebarPreview.sp_top_l.autoLen
                                : toNum(form.sp_top_l_bar_len_m)) *
                              rebarPreview.sp_top_l.count *
                              จQty
                            }
                          />
                        )}
                      </Section>

                      {/* --- พิเศษ ล่าง กว้าง --- */}
                      <Section
                        title="พิเศษ — ล่าง ด้านกว้าง"
                        enabled={form.use_sp_bot_w}
                        onToggle={(v) => patch({ use_sp_bot_w: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.sp_bot_w_mat_id}
                            onChange={(id: string) =>
                              patch({ sp_bot_w_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_w_spacing_m}
                              onChange={(e) =>
                                patch({ sp_bot_w_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_w_hook_m}
                              onChange={(e) =>
                                patch({ sp_bot_w_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_w_cover_m}
                              onChange={(e) =>
                                patch({ sp_bot_w_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_bot_w_angle}
                            onChange={(e) =>
                              patch({ sp_bot_w_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.sp_bot_w_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_w_angle_m}
                              onChange={(e) =>
                                patch({ sp_bot_w_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_bot_w_len_auto}
                            onChange={(e) => {
                              const auto = e.target.checked;
                              patch({
                                sp_bot_w_len_auto: auto,
                                ...(auto
                                  ? {
                                      sp_bot_w_bar_len_m: String(
                                        Number(
                                          rebarPreview.sp_bot_w.autoLen.toFixed(4)
                                        )
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                          />
                          คำนวณความยาวอัตโนมัติ
                        </label>
                        <div className="space-y-1 max-w-xs">
                          <Label>ความยาว/เส้น (ม.) 2 ด้าน</Label>
                          <Input
                            type="number"
                            step="0.001"
                            value={
                              form.sp_bot_w_len_auto
                                ? String(
                                    Number(
                                      rebarPreview.sp_bot_w.autoLen.toFixed(4)
                                    )
                                  )
                                : form.sp_bot_w_bar_len_m
                            }
                            onChange={(e) =>
                              patch({
                                sp_bot_w_len_auto: false,
                                sp_bot_w_bar_len_m: e.target.value,
                              })
                            }
                            disabled={!!form.sp_bot_w_len_auto}
                          />
                        </div>
                        {form.use_sp_bot_w && (
                          <RebarStat
                            count={rebarPreview.sp_bot_w.count}
                            barLen={
                              form.sp_bot_w_len_auto
                                ? rebarPreview.sp_bot_w.autoLen
                                : toNum(form.sp_bot_w_bar_len_m)
                            }
                            meters={
                              (form.sp_bot_w_len_auto
                                ? rebarPreview.sp_bot_w.autoLen
                                : toNum(form.sp_bot_w_bar_len_m)) *
                              rebarPreview.sp_bot_w.count *
                              จQty
                            }
                          />
                        )}
                      </Section>

                      {/* --- พิเศษ ล่าง ยาว --- */}
                      <Section
                        title="พิเศษ — ล่าง ด้านยาว"
                        enabled={form.use_sp_bot_l}
                        onToggle={(v) => patch({ use_sp_bot_l: v })}
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.sp_bot_l_mat_id}
                            onChange={(id: string) =>
                              patch({ sp_bot_l_mat_id: id })
                            }
                            placeholder="-- เหล็ก --"
                          />
                          <div className="space-y-1">
                            <Label>ระยะ @ (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_l_spacing_m}
                              onChange={(e) =>
                                patch({ sp_bot_l_spacing_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>งอหัว (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_l_hook_m}
                              onChange={(e) =>
                                patch({ sp_bot_l_hook_m: e.target.value })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Cover (ม.)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_l_cover_m}
                              onChange={(e) =>
                                patch({ sp_bot_l_cover_m: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_bot_l_angle}
                            onChange={(e) =>
                              patch({ sp_bot_l_angle: e.target.checked })
                            }
                          />
                          งอฉากเข้าคาน
                        </label>
                        {form.sp_bot_l_angle && (
                          <div className="space-y-1 max-w-xs">
                            <Label>ความยาวงอฉาก (ม.) 2 ด้าน</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={form.sp_bot_l_angle_m}
                              onChange={(e) =>
                                patch({ sp_bot_l_angle_m: e.target.value })
                              }
                            />
                          </div>
                        )}
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!form.sp_bot_l_len_auto}
                            onChange={(e) => {
                              const auto = e.target.checked;
                              patch({
                                sp_bot_l_len_auto: auto,
                                ...(auto
                                  ? {
                                      sp_bot_l_bar_len_m: String(
                                        Number(
                                          rebarPreview.sp_bot_l.autoLen.toFixed(4)
                                        )
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                          />
                          คำนวณความยาวอัตโนมัติ
                        </label>
                        <div className="space-y-1 max-w-xs">
                          <Label>ความยาว/เส้น (ม.) 2 ด้าน</Label>
                          <Input
                            type="number"
                            step="0.001"
                            value={
                              form.sp_bot_l_len_auto
                                ? String(
                                    Number(
                                      rebarPreview.sp_bot_l.autoLen.toFixed(4)
                                    )
                                  )
                                : form.sp_bot_l_bar_len_m
                            }
                            onChange={(e) =>
                              patch({
                                sp_bot_l_len_auto: false,
                                sp_bot_l_bar_len_m: e.target.value,
                              })
                            }
                            disabled={!!form.sp_bot_l_len_auto}
                          />
                        </div>
                        {form.use_sp_bot_l && (
                          <RebarStat
                            count={rebarPreview.sp_bot_l.count}
                            barLen={
                              form.sp_bot_l_len_auto
                                ? rebarPreview.sp_bot_l.autoLen
                                : toNum(form.sp_bot_l_bar_len_m)
                            }
                            meters={
                              (form.sp_bot_l_len_auto
                                ? rebarPreview.sp_bot_l.autoLen
                                : toNum(form.sp_bot_l_bar_len_m)) *
                              rebarPreview.sp_bot_l.count *
                              จQty
                            }
                          />
                        )}
                      </Section>
                    </div>
                    {/* ===== จบเหล็กพิเศษ ===== */}

                      <Section
                        title="ลวด"
                        enabled={form.use_wire}
                        onToggle={(v) => patch({ use_wire: v })}
                      >
                        <MasterSelect
                          items={optsWireMat}
                          value={form.wire_mat_id}
                          onChange={(id: string) =>
                            patch({ wire_mat_id: id })
                          }
                          placeholder="-- ลวด --"
                        />
                        <p className="text-xs text-slate-400">
                          น้ำหนักเหล็กทั้งหมด × 0.03
                        </p>
                      </Section>
                     
                    </div>

                  </CardContent>
                </Card>

                <div className="flex flex-wrap gap-2">
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? "กำลังบันทึก..." : "บันทึก"}
                  </Button>
                  {selectedId && (
                    <Button
                      variant="outline"
                      className="text-red-600"
                      onClick={handleDelete}
                    >
                      ลบ
                    </Button>
                  )}
                  <Button variant="outline" onClick={handleNew}>
                    ล้างฟอร์ม / ใหม่
                  </Button>
                </div>
              </div>
            </div>
          )}

         {tab === "check" && (
  <div className="space-y-4">
    <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
      <CardHeader>
        <CardTitle className="text-base text-slate-100">Check Data</CardTitle>
        <CardDescription>เลือกชิ้นงานแล้วกด Refresh</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label>ชิ้นงาน</Label>
          <select
            className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
            value={checkElementId}
            onChange={(e) => {
              setCheckElementId(e.target.value);
              if (e.target.value) loadResults(e.target.value);
              else setResults([]);
            }}
          >
            <option value="">-- เลือก --</option>
            {elements.map((el) => (
              <option key={el.id} value={el.id}>
                {el.name}
              </option>
            ))}
          </select>
        </div>
        <Button
          onClick={handleRefresh}
          disabled={refreshing || !checkElementId}
        >
          {refreshing ? "กำลังคำนวณ..." : "Refresh"}
        </Button>
      </CardContent>
    </Card>

    <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
      <CardContent className="pt-4">
        <CheckResultTable groups={checkGrouped} />
      </CardContent>
    </Card>
  </div>
)}

       {tab === "report" && (
  <ReportByLevel
    title="สรุป — พื้น"
    rows={reportRows}
    waste={reportWaste}
    onWasteChange={setReportWaste}
    onReload={() => loadReport()}
    reportAsBar={reportAsBar}
    onReportAsBarChange={setReportAsBar}
    barFromKg={barFromKg}
    loading={loadingReport}
    qtyOverrides={qtyOverrides}
    rowKey={reportRowKey}
    onQtyChange={setReportQty}
    onClearOverrides={clearAllReportQty}
    onSaveToBoq={handleSaveReportToBoq}
    saving={savingReport}
  />
)}
        </main>
      </div>
    </div>
  );
}