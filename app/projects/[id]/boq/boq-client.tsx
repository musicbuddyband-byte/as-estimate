"use client";

import { useEffect, useState } from "react";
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
import {
  wallFinishQty,
  wallLintelQty,
  floorCeilingQtys,
  floorCeilingAreaM2,
  stairArchQtys,
  normalizeStairArchModule,
  type FloorCeilingModule,
  type OpeningItem,
  type WallPanel,
  type OpeningKind,
  type StairArchModule,
} from "../arch/arch-types";
import {
  sanitaryProjectQtys,
  GROUP_LABEL as SANITARY_GROUP_LABEL,
  type SanitaryProjectState,
} from "../sanitary/sanitary-types";
import {
  electricalProjectQtys,
  GROUP_LABEL as ELECTRICAL_GROUP_LABEL,
  type ElectricalProjectState,
} from "../electrical/electrical-types";
import { loadUserFeatures, canUse, assertFeature, isFeatureAllowed, type FeatureMap } from "@/lib/features";
import BoqPriceLockBar from "@/components/boq/BoqPriceLockBar";
import {
  saveBoqPrices,
  updateBoqPricesFromMaster,
  rollbackBoqPrices,
} from "@/lib/boq-price-lock";

type ItemRow = {
  item_code: string | null;
  item_name: string;
  item_type: string;
  unit: string;
  quantity: number;
  unit_price: number;
  amount: number;
  major: string;
  level: string;
  group: string;
  subgroup?: string;
};

type DisplayRow = {
  item_name: string;
  item_code: string | null;
  unit: string;
  quantity: number;
  material_unit_price: number;
  material_amount: number;
  labor_unit_price: number;
  labor_amount: number;
  major: string;
  level: string;
  group: string;
  subgroup?: string;
};

type MasterLite = {
  id: string;
  code?: string | null;
  name: string;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
  standard_length?: number | null;
  unit_weight?: number | null;
};

type RoofMaterialLine = {
  key: string;
  label: string;
  enabled: boolean;
  mat_id: string;
  lab_id: string;
  unit_mode?: string;
  param?: string;
  waste?: string;
  length_m?: string;
  length_auto?: boolean;
  is_custom?: boolean;
  custom_name?: string;
  qty_override?: string;
};

type RoofFrameLine = {
  key: string;
  label: string;
  enabled: boolean;
  mat_id: string;
  lab_id: string;
  unit_mode?: string;
  param?: string;
  waste?: string;
  length_m?: string;
  length_auto?: boolean;
  qty_direct?: string;
  is_custom?: boolean;
  custom_name?: string;
  qty_override?: string;
};

type RoofFrameWood = {
  sections?: unknown[];
  materials?: RoofMaterialLine[];
  frame?: RoofFrameLine[];
  wall_width_m?: string;
  wall_length_m?: string;
  planArea?: number;
  slopeArea?: number;
  ridgeLen?: number;
  hipLen?: number;
  eavesLen?: number;
  valleyLen?: number;
  bridgeLen?: number;
};

const MAJORS = [
  { key: "structure", name: "หมวดงานโครงสร้าง" },
  { key: "roof", name: "หมวดงานหลังคา" },
  { key: "arch", name: "หมวดงานสถาปัตยกรรม" },
  { key: "sanitary", name: "หมวดงานสุขาภิบาล" },
  { key: "electrical", name: "หมวดงานไฟฟ้า" },
];

const GROUP_ORDER = [
  "ฐานราก",
  "เสาตอม่อ",
  "เสา",
  "คาน",
  "พื้น",
  "บันได",
  "หลังคา",
  "วัสดุหลังคา",
  "โครงหลังคา",
  "ประตู & หน้าต่าง",
  "ผนัง",
  "พื้น",
  "ฝ้าเพดาน",
  "บันไดสถาปัตย์",
  "ตกแต่ง",
  "สุขภัณฑ์",
  "ท่อน้ำดี",
  "ท่อน้ำเสีย",
  "ท่ออากาศ",
  "ท่อน้ำทิ้ง",
  "ข้อต่อ",
  "อุปกรณ์ประกอบ",
  "จุดไฟฟ้า",
  "ท่อร้อยสาย",
  "สายไฟฟ้า",
  "กล่อง / ข้อต่อท่อ",
  "ตู้ / เมน",
];

const SANITARY_GROUP_ORDER = [
  "สุขภัณฑ์",
  "ท่อน้ำดี",
  "ท่อน้ำเสีย",
  "ท่ออากาศ",
  "ท่อน้ำทิ้ง",
  "ข้อต่อ",
  "อุปกรณ์ประกอบ",
];

const ELECTRICAL_GROUP_ORDER = [
  "จุดไฟฟ้า",
  "ท่อร้อยสาย",
  "สายไฟฟ้า",
  "กล่อง / ข้อต่อท่อ",
  "อุปกรณ์ประกอบ",
  "ตู้ / เมน",
];

const ARCH_GROUP_ORDER = [
  "ประตู & หน้าต่าง",
  "ผนัง",
  "พื้น",
  "ฝ้าเพดาน",
  "บันไดสถาปัตย์",
  "ตกแต่ง",
];

const ARCH_SUBGROUP_ORDER = ["ประตู", "หน้าต่าง", "อื่น ๆ"];

/** กลุ่มย่อยภายใต้ผนัง — เรียงตามลำดับงานจริง */
const WALL_SUBGROUP_ORDER = [
  "งานก่อ",
  "เอ็น · ทับหลัง",
  "จับเซี้ยม",
  "งานฉาบ",
  "งานทาสี",
  "ตกแต่งผนัง",
  "อื่น ๆ",
];

const WALL_FINISH_GROUP_LABEL: Record<string, string> = {
  masonry: "งานก่อ",
  plaster: "งานฉาบ",
  pointing: "จับเซี้ยม",
  paint: "งานทาสี",
  finish: "ตกแต่งผนัง",
  other: "อื่น ๆ",
};


const money = (n: number) =>
  n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const toNum = (v: unknown, fb = 0) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : fb;
};

/** ปริมาณวัสดุหลังคา จาก geometry ที่บันทึกใน frame_wood */
function calcRoofMaterialQty(
  line: RoofMaterialLine,
  geo: {
    slopeArea: number;
    eavesLen: number;
    ridgeLen: number;
    hipLen: number;
    valleyLen: number;
  }
): number {
  if (!line.enabled) return 0;
  const waste = Math.max(1, toNum(line.waste, 1));
  const param = toNum(line.param);
  if (line.key === "end_cap" || line.key === "three_way") {
    return param * waste;
  }
  if (line.key === "covering" || line.key === "insulation") {
    if (line.unit_mode === "m2" || line.unit_mode === "m") {
      return geo.slopeArea * waste;
    }
    return param * geo.slopeArea * waste;
  }
  let len = 0;
  if (line.length_auto) {
    if (
      line.key === "fascia" ||
      line.key === "bird_stop" ||
      line.key === "gutter"
    ) {
      len = geo.eavesLen;
    } else if (line.key === "ridge_cap") {
      len = geo.ridgeLen;
    } else if (line.key === "hip_cap") {
      len = geo.hipLen;
    } else if (line.key === "valley") {
      len = geo.valleyLen;
    } else {
      len = toNum(line.length_m);
    }
  } else {
    len = toNum(line.length_m);
  }
  if (line.unit_mode === "m") return len * waste;
  return param * len * waste;
}

/** ปริมาณโครงหลังคา — truss เป็นชุด, อื่น ๆ เป็นเส้นโดยประมาณ */
function calcRoofFrameQty(
  line: RoofFrameLine,
  geo: {
    slopeArea: number;
    ridgeLen: number;
    hipLen: number;
    valleyLen: number;
    wallW: number;
    wallL: number;
    width_m: number;
    length_m: number;
    pitchDeg: number;
  },
  stdLen: number
): { qty: number; unit: string } {
  if (!line.enabled) return { qty: 0, unit: "เส้น" };
  const waste = Math.max(1, toNum(line.waste, 1));
  const points = Math.max(0, toNum(line.param, 1));
  const wallPerimeter = 2 * (geo.wallW + geo.wallL);
  const rad =
    (Math.min(80, Math.max(0, geo.pitchDeg)) * Math.PI) / 180;
  const cos = Math.cos(rad) > 1e-9 ? Math.cos(rad) : 1;
  const tan = Math.tan(rad);
  const rise = (geo.width_m / 2) * tan;
  const rafterLen = geo.width_m > 0 ? geo.width_m / 2 / cos : 0;

  if (line.key === "truss_pkg") {
    return {
      qty: Math.max(0, toNum(line.param, 1)) * waste,
      unit: "ชุด",
    };
  }

  let total_m = 0;
  let bars = 0;

  switch (line.key) {
    case "ase":
      total_m =
        (line.length_auto ? wallPerimeter : toNum(line.length_m)) * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    case "khue": {
      const per = line.length_auto ? geo.wallW : toNum(line.length_m);
      total_m = per * points * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    }
    case "sao_dang": {
      const per = line.length_auto ? rise : toNum(line.length_m);
      total_m = per * points * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    }
    case "ok_kai":
      total_m =
        (line.length_auto ? geo.ridgeLen : toNum(line.length_m)) * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    case "hip_rafter":
      total_m =
        (line.length_auto ? geo.hipLen : toNum(line.length_m)) * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    case "valley":
      total_m =
        (line.length_auto ? geo.valleyLen : toNum(line.length_m)) * waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
      break;
    case "common_rafter": {
      const spacing = Math.max(0.01, toNum(line.param, 1));
      const rate = 0.19 * (1.0 / spacing);
      bars = rate * geo.slopeArea * waste;
      break;
    }
    case "pae": {
      const spacing = Math.max(0.01, toNum(line.param, 0.3));
      const rate = 0.58 * (0.3 / spacing);
      bars = rate * geo.slopeArea * waste;
      break;
    }
    case "plate":
      bars = toNum(line.qty_direct || line.param) * waste;
      return { qty: bars, unit: "ชิ้น" };
    default:
      total_m =
        toNum(line.qty_direct || line.param, 1) *
        toNum(line.length_m) *
        waste;
      bars = stdLen > 0 ? total_m / stdLen : total_m;
  }

  return { qty: bars, unit: "เส้น" };
}

export default function BoqClient({ projectId }: { projectId: string }) {
  const [packFeatures, setPackFeatures] = useState<FeatureMap>({});
  const [featuresLoaded, setFeaturesLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { features } = await loadUserFeatures(user.id);
        setPackFeatures(features);
      } catch {}
      setFeaturesLoaded(true);
    })();
  }, []);

  const router = useRouter();
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");
  const [siteAddress, setSiteAddress] = useState("");
  const [preparedBy, setPreparedBy] = useState("");
  const [estimateDate, setEstimateDate] = useState("");
  const [overheadPercent, setOverheadPercent] = useState("0");
  const [vatPercent, setVatPercent] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");

  const [waste, setWaste] = useState(false);
  const [view, setView] = useState<"summary" | "detail">("summary");
  const [loading, setLoading] = useState(true);
  const [savingHead, setSavingHead] = useState(false);
  const [rows, setRows] = useState<DisplayRow[]>([]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, waste]);

  const load = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login");
      return;
    }

    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select(
        "name, client_name, site_address, prepared_by, estimate_date, overhead_percent, vat_percent, discount_amount, organization_id"
      )
      .eq("id", projectId)
      .single();

    if (projectError || !project) {
      alert(
        "โหลดโปรเจกต์ไม่สำเร็จ: " +
          (projectError?.message || "ไม่พบโปรเจกต์")
      );
      setLoading(false);
      return;
    }

    setProjectName(project.name || "");
    setClientName(project.client_name || "");
    setSiteAddress(project.site_address || "");
    setPreparedBy(project.prepared_by || "");
    setEstimateDate(project.estimate_date || "");
    setOverheadPercent(String(project.overhead_percent ?? 0));
    setVatPercent(String(project.vat_percent ?? 0));
    setDiscountAmount(String(project.discount_amount ?? 0));

    const [
      { data: boqEntries, error: entryError },
      { data: columnData },
      { data: footingData },
      { data: beamData },
      { data: slabData },
      { data: pedestalData },
      { data: stairData },
      { data: stairInputs },
      { data: roofElements },
      { data: roofInputs },
      { data: archOpenings },
      { data: archWalls },
      { data: archFloorCeilings, error: archFcError },
      { data: archStairsData },
      { data: sanitaryRow },
      { data: electricalRow },
      { data: masterItems },
    ] = await Promise.all([
      supabase.from("project_boq_entries").select("*").eq("project_id", projectId),
      supabase
        .from("project_column_results")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_footing_results")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_beam_results")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_slab_results")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_pedestal_results")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_stair_results")
        .select("input_id, payload")
        .eq("project_id", projectId),
      supabase
        .from("project_stair_inputs")
        .select("id, floor_label, name")
        .eq("project_id", projectId),
      supabase
        .from("project_structure_elements")
        .select("id, name, sort_order")
        .eq("project_id", projectId)
        .eq("category", "roof")
        .order("sort_order", { ascending: true }),
      supabase
        .from("project_roof_inputs")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_arch_openings")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_arch_walls")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_arch_floor_ceiling")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_arch_stairs")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_sanitary")
        .select("payload")
        .eq("project_id", projectId)
        .maybeSingle(),
      supabase
        .from("project_electrical")
        .select("payload")
        .eq("project_id", projectId)
        .maybeSingle(),
      (() => {
        const oid = (project as { organization_id?: string | null }).organization_id;
        let q = supabase
          .from("master_items")
          .select(
            "id, code, name, unit, unit_price, item_type, standard_length, unit_weight"
          )
          .eq("is_active", true);
        if (oid) {
          q = q.eq("scope", "org").eq("organization_id", oid);
        } else {
          // ไม่มี org — ไม่ดึง platform (กันราคาปะปน)
          q = q.eq("id", "00000000-0000-0000-0000-000000000000");
        }
        return q;
      })(),
    ]);

    if (entryError) {
      alert("อ่าน BOQ ไม่สำเร็จ: " + entryError.message);
    }
    if (archFcError) {
      console.error("project_arch_floor_ceiling:", archFcError.message);
    }

    const masterMap = new Map<string, MasterLite>(
      (masterItems || []).map((m: MasterLite & { id: string }) => [m.id, m as MasterLite])
    );

    const map = new Map<string, ItemRow>();

    const addRow = (
      r: Record<string, unknown>,
      major: string,
      group: string,
      subgroup?: string
    ) => {
      const qty = waste
        ? Number(r.quantity_with_waste ?? r.quantity_raw) || 0
        : Number(r.quantity_raw) || 0;
      const amt = waste
        ? Number(r.amount_with_waste ?? r.amount_raw) || 0
        : Number(r.amount_raw) || 0;
      if (Math.abs(qty) < 0.00005 && Math.abs(amt) < 0.005) return;

      const level = String(r.level_name || "ไม่ระบุชั้น");
      const itemType = String(r.item_type || "material");
      const itemName = String(r.item_name || "");
      const unit = String(r.unit || "");
      const itemId = r.item_id ? String(r.item_id) : "";
      const sg = subgroup || String(r.subgroup || "") || "";
      const key = `${major}|${level}|${group}|${sg}|${itemId || itemName}|${unit}|${itemType}`;

      const found = map.get(key);
      if (!found) {
        map.set(key, {
          item_code: (r.item_code as string) || null,
          item_name: itemName,
          item_type: itemType,
          unit,
          quantity: qty,
          unit_price: Number(r.unit_price) || 0,
          amount: amt,
          major,
          level,
          group,
          subgroup: sg || undefined,
        });
      } else {
        found.quantity += qty;
        found.amount += amt;
      }
    };

    /** เพิ่มแถวจาก master + qty โดยตรง (หลังคา) */
    const addFromMaster = (
      itemId: string,
      qty: number,
      fallbackName: string,
      fallbackUnit: string,
      level: string,
      group: string,
      major = "roof",
      subgroup?: string
    ) => {
      if (!itemId || qty <= 0) return;
      const item = masterMap.get(itemId);
      const unitPrice = Number(item?.unit_price) || 0;
      const amount = qty * unitPrice;
      addRow(
        {
          item_id: itemId,
          item_code: item?.code || null,
          item_name: item?.name || fallbackName,
          item_type: item?.item_type || "material",
          unit: item?.unit || fallbackUnit,
          unit_price: unitPrice,
          quantity_raw: qty,
          quantity_with_waste: qty,
          amount_raw: amount,
          amount_with_waste: amount,
          level_name: level,
          subgroup: subgroup || "",
        },
        major,
        group,
        subgroup
      );
    };

    const normalizeArchGroup = (g: string) => {
      const t = (g || "").trim();
      if (!t) return "อื่นๆ";
      if (
        t.startsWith("ประตู") ||
        (t.includes("ประตู") && t.includes("หน้าต่าง")) ||
        t.startsWith("ประตู·")
      )
        return "ประตู & หน้าต่าง";
      if (t.startsWith("ผนัง")) return "ผนัง";
      // แยกพื้น / ฝ้าเพดาน (รองรับข้อมูลเก่าที่รวมกัน)
      if (
        t === "ฝ้าเพดาน" ||
        t.startsWith("ฝ้า") ||
        t.includes("ฝ้าเพดาน")
      )
        return "ฝ้าเพดาน";
      if (
        t === "พื้น" ||
        t.includes("พื้น &") ||
        t.includes("พื้นและฝ้า") ||
        t.includes("พื้น & ฝ้า")
      )
        return "พื้น";
      if (t.includes("บันได") && !t.includes("โครงสร้าง"))
        return "บันไดสถาปัตย์";
      return t;
    };

    for (const r of boqEntries || []) {
      const major = String((r as { major?: string }).major || "structure");
      let group = String(
        (r as { group_name?: string }).group_name || "อื่นๆ"
      );
      if (major === "arch") group = normalizeArchGroup(group);
      addRow(r as Record<string, unknown>, major, group);
    }
    for (const r of footingData || []) {
      const row = r as Record<string, unknown>;
      if (!String(row.level_name || "").trim()) continue;
      addRow(row, "structure", "ฐานราก");
    }
    for (const r of pedestalData || []) {
      const row = r as Record<string, unknown>;
      if (!String(row.level_name || "").trim()) continue;
      addRow(row, "structure", "เสาตอม่อ");
    }
    for (const r of columnData || []) {
      const row = r as Record<string, unknown>;
      if (!String(row.level_name || "").trim()) continue;
      addRow(row, "structure", "เสา");
    }
    for (const r of beamData || []) {
      const row = r as Record<string, unknown>;
      if (!String(row.level_name || "").trim()) continue;
      addRow(row, "structure", "คาน");
    }
    for (const r of slabData || []) {
      const row = r as Record<string, unknown>;
      if (!String(row.level_name || "").trim()) continue;
      addRow(row, "structure", "พื้น");
    }

    const stairInputMap = new Map(
      (stairInputs || []).map((i) => [i.id, i])
    );

    for (const res of stairData || []) {
      const row = res as {
        input_id?: string;
        payload?: {
          lines?: { key: string; label: string; qty: number; unit: string }[];
          result_rows?: Record<string, unknown>[];
        };
      };
      const inp = row.input_id ? stairInputMap.get(row.input_id) : null;
      const level = String(
        (inp as { floor_label?: string } | undefined)?.floor_label ||
          "ไม่ระบุชั้น"
      );

      const savedRows = row.payload?.result_rows;
      if (Array.isArray(savedRows) && savedRows.length > 0) {
        for (const r of savedRows) {
          addRow({ ...r, level_name: level }, "structure", "บันได");
        }
        continue;
      }

      for (const line of row.payload?.lines || []) {
        if (!line.qty) continue;
        addRow(
          {
            item_name: line.label,
            item_type: "material",
            unit: line.unit,
            quantity_raw: line.qty,
            quantity_with_waste: line.qty,
            amount_raw: 0,
            amount_with_waste: 0,
            unit_price: 0,
            level_name: level,
            item_code: null,
            item_id: null,
          },
          "structure",
          "บันได"
        );
      }
    }

    // ========== หลังคา ==========
    const roofElMap = new Map(
      (roofElements || []).map((e) => [e.id, e])
    );
    const roofByElement = new Map<string, Record<string, unknown>>();
    for (const inp of roofInputs || []) {
      const elId = String((inp as { element_id?: string }).element_id || "");
      if (elId) roofByElement.set(elId, inp as Record<string, unknown>);
    }

    // วนตาม element (ลำดับ sort) ถ้าไม่มี element ใช้ inputs ตรง ๆ
    const roofIds =
      (roofElements || []).map((e) => e.id).length > 0
        ? (roofElements || []).map((e) => e.id)
        : Array.from(roofByElement.keys());

    for (const elId of roofIds) {
      const el = roofElMap.get(elId);
      const inp = roofByElement.get(elId);
      if (!inp) continue;

      const moduleName =
        String(inp.name || el?.name || "โมดูลหลังคา").trim() ||
        "โมดูลหลังคา";
      const level = String(inp.level_name || "ไม่ระบุชั้น");
      const pitchDeg = toNum(inp.pitch_deg, 35);
      const width_m = toNum(inp.width_m);
      const length_m = toNum(inp.length_m);

      let fw: RoofFrameWood = {};
      const rawFw = inp.frame_wood;
      if (rawFw && typeof rawFw === "object") {
        fw = rawFw as RoofFrameWood;
      } else if (typeof rawFw === "string" && rawFw.startsWith("{")) {
        try {
          fw = JSON.parse(rawFw) as RoofFrameWood;
        } catch {
          fw = {};
        }
      }

      const geo = {
        slopeArea: toNum(fw.slopeArea),
        ridgeLen: toNum(fw.ridgeLen),
        hipLen: toNum(fw.hipLen),
        eavesLen: toNum(fw.eavesLen),
        valleyLen: toNum(fw.valleyLen),
        wallW: toNum(fw.wall_width_m),
        wallL: toNum(fw.wall_length_m),
        width_m,
        length_m,
        pitchDeg,
      };

      const groupMat = `${moduleName} · วัสดุหลังคา`;
      const groupFrame = `${moduleName} · โครงหลังคา`;

      for (const line of fw.materials || []) {
        if (!line?.enabled) continue;
        let qty = calcRoofMaterialQty(line, geo);
        if (
          line.qty_override != null &&
          String(line.qty_override).trim() !== "" &&
          Number.isFinite(Number(line.qty_override))
        ) {
          qty = toNum(line.qty_override);
        }
        if (qty <= 0) continue;
        const label = line.is_custom
          ? line.custom_name || line.label || "วัสดุหลังคา"
          : line.label || "วัสดุหลังคา";
        if (line.mat_id) {
          addFromMaster(
            line.mat_id,
            qty,
            label,
            "หน่วย",
            level,
            groupMat
          );
        }
        if (line.lab_id) {
          addFromMaster(
            line.lab_id,
            qty,
            `ค่าแรง · ${label}`,
            "หน่วย",
            level,
            groupMat
          );
        }
      }

      for (const line of fw.frame || []) {
        if (!line?.enabled) continue;
        const mat = line.mat_id ? masterMap.get(line.mat_id) : undefined;
        const stdLen =
          Number(mat?.standard_length) > 0
            ? Number(mat!.standard_length)
            : 6;
        let { qty, unit } = calcRoofFrameQty(line, geo, stdLen);
        if (
          line.qty_override != null &&
          String(line.qty_override).trim() !== "" &&
          Number.isFinite(Number(line.qty_override))
        ) {
          qty = toNum(line.qty_override);
        }
        if (qty <= 0) continue;
        const label =
          line.key === "truss_pkg"
            ? line.custom_name || line.label || "โครงทรัส"
            : line.is_custom
              ? line.custom_name || line.label || "โครงอื่น"
              : line.label || "โครงหลังคา";
        if (line.mat_id) {
          addFromMaster(line.mat_id, qty, label, unit, level, groupFrame);
        }
        if (line.lab_id) {
          addFromMaster(
            line.lab_id,
            qty,
            `ค่าแรง · ${label}`,
            unit,
            level,
            groupFrame
          );
        }
      }
    }

    // ========== สถาปัตยกรรม: ประตู · หน้าต่าง ==========
    for (const row of archOpenings || []) {
      const r = row as Record<string, unknown>;
      const payload = (r.payload || {}) as {
        symbol?: string;
        name?: string;
        kind?: string;
        qty?: string | number;
        qty_override?: string | number;
        parts?: {
          key?: string;
          label?: string;
          enabled?: boolean;
          mat_id?: string;
          lab_id?: string;
          qty_per?: string | number;
          waste?: string | number;
        }[];
      };
      const level = String(r.level_name || payload.name || "ไม่ระบุชั้น");
      const symbol = String(r.symbol || payload.symbol || r.name || "ช่องเปิด");
      const sets = (() => {
        if (
          payload.qty_override != null &&
          String(payload.qty_override).trim() !== ""
        ) {
          return toNum(payload.qty_override);
        }
        return Math.max(0, toNum(r.qty ?? payload.qty, 1));
      })();
      if (sets <= 0) continue;

      const group = "ประตู & หน้าต่าง";
      const kind = String(r.kind || payload.kind || "door");
      const subgroup =
        kind === "window" ? "หน้าต่าง" : kind === "other" ? "อื่น ๆ" : "ประตู";
      const parts =
        Array.isArray(payload.parts) && payload.parts.length > 0
          ? payload.parts
          : [];

      for (const p of parts) {
        if (!p?.enabled) continue;
        const per = toNum(p.qty_per, 1);
        const waste = Math.max(1, toNum(p.waste, 1));
        const qty = per * sets * waste;
        if (qty <= 0) continue;
        const partLabel = p.label || p.key || "ชิ้นส่วน";
        if (p.mat_id) {
          addFromMaster(
            p.mat_id,
            qty,
            `${partLabel} · ${symbol}`,
            "ชิ้น",
            level,
            group,
            "arch",
            subgroup
          );
        }
        if (p.lab_id) {
          addFromMaster(
            p.lab_id,
            qty,
            `ค่าแรง · ${partLabel} · ${symbol}`,
            "ชิ้น",
            level,
            group,
            "arch",
            subgroup
          );
        }
      }
    }

    
    // ========== สถาปัตยกรรม: ผนัง (ก่อ · ฉาบ · ทับหลัง · ตกแต่ง) ==========
    const archOpeningItems: OpeningItem[] = (archOpenings || []).map((row) => {
      const r = row as Record<string, unknown>;
      const payload = (r.payload || {}) as Partial<OpeningItem>;
      return {
        id: String(r.id),
        kind: (r.kind as OpeningKind) || payload.kind || "door",
        symbol: String(r.symbol || payload.symbol || ""),
        name: String(r.name || payload.name || ""),
        zone: String(r.zone || payload.zone || ""),
        level_name: String(r.level_name || payload.level_name || ""),
        width_m: String(r.width_m ?? payload.width_m ?? ""),
        height_m: String(r.height_m ?? payload.height_m ?? ""),
        qty: String(r.qty ?? payload.qty ?? "1"),
        qty_auto: payload.qty_auto !== false,
        notes: String(payload.notes || ""),
        parts: Array.isArray(payload.parts) ? payload.parts : [],
        qty_override: payload.qty_override,
      };
    });

    for (const row of archWalls || []) {
      const r = row as Record<string, unknown>;
      const payload = (r.payload || {}) as Partial<WallPanel>;
      const panel = {
        id: String(r.id),
        symbol: String(payload.symbol || "W"),
        name: String(r.name || payload.name || "ผนัง"),
        level_name: String(r.level_name || payload.level_name || "ไม่ระบุชั้น"),
        zone: String(r.zone || payload.zone || ""),
        area_mode: payload.area_mode || "from_dims",
        length_m: String(payload.length_m ?? ""),
        height_m: String(payload.height_m ?? ""),
        triangle_height_m: String(payload.triangle_height_m ?? ""),
        area_m2: String(payload.area_m2 ?? ""),
        opening_ids: Array.isArray(payload.opening_ids)
          ? payload.opening_ids
          : [],
        deduct_extra_m2: String(payload.deduct_extra_m2 ?? "0"),
        lintels: Array.isArray(payload.lintels) ? payload.lintels : [],
        finishes: Array.isArray(payload.finishes) ? payload.finishes : [],
        notes: String(payload.notes || ""),
      } as WallPanel;

      const level = panel.level_name || "ไม่ระบุชั้น";
      const panelTag = panel.symbol || panel.name || "ผนัง";
      const group = "ผนัง";

      for (const f of panel.finishes || []) {
        if (!f?.enabled) continue;
        const { qty, unit } = wallFinishQty(f, panel, archOpeningItems);
        if (qty <= 0) continue;
        const label = f.label || "ผิวผนัง";
        const subgroup =
          WALL_FINISH_GROUP_LABEL[String(f.group || "other")] || "อื่น ๆ";
        if (f.mat_id) {
          addFromMaster(
            f.mat_id,
            qty,
            `${label} · ${panelTag}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        }
        if (f.lab_id) {
          addFromMaster(
            f.lab_id,
            qty,
            `ค่าแรง · ${label} · ${panelTag}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        }
      }

      for (const l of panel.lintels || []) {
        if (!l?.enabled) continue;
        const { qty, unit } = wallLintelQty(l, panel, archOpeningItems);
        if (qty <= 0) continue;
        const label = l.label || "เอ็น/ทับหลัง";
        const subgroup = "เอ็น · ทับหลัง";
        if (l.mat_id) {
          addFromMaster(
            l.mat_id,
            qty,
            `${label} · ${panelTag}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        }
        if (l.lab_id) {
          addFromMaster(
            l.lab_id,
            qty,
            `ค่าแรง · ${label} · ${panelTag}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        }
      }
    }


    // ========== สถาปัตยกรรม: พื้น / ฝ้าเพดาน (แยกกลุ่ม) ==========
    try {
      const fcRows = archFloorCeilings || [];
      for (const row of fcRows) {
        const r = row as Record<string, unknown>;
        let payload: Partial<FloorCeilingModule> = {};
        const rawPayload = r.payload;
        if (typeof rawPayload === "string") {
          try {
            payload = JSON.parse(rawPayload) as Partial<FloorCeilingModule>;
          } catch {
            payload = {};
          }
        } else if (rawPayload && typeof rawPayload === "object") {
          payload = rawPayload as Partial<FloorCeilingModule>;
        }

        const width_m = String(payload.width_m ?? "");
        const length_m = String(payload.length_m ?? "");
        const qty_sets = String(payload.qty_sets ?? "1");
        const area_m2 = String(r.area_m2 ?? payload.area_m2 ?? "");
        const kind =
          (r.kind as FloorCeilingModule["kind"]) || payload.kind || "both";
        const waste_floor = String(payload.waste_floor ?? "1.05");
        const waste_ceiling = String(payload.waste_ceiling ?? "1.05");

        const mod = {
          ...payload,
          id: String(r.id),
          name: String(r.name || payload.name || "ห้อง"),
          level_name: String(r.level_name || payload.level_name || "ไม่ระบุชั้น"),
          kind,
          area_m2,
          waste_floor,
          waste_ceiling,
          width_m,
          length_m,
          qty_sets,
          mat_floor_id: String(payload.mat_floor_id || ""),
          lab_floor_id: String(payload.lab_floor_id || ""),
          mat_ceiling_id: String(payload.mat_ceiling_id || ""),
          lab_ceiling_id: String(payload.lab_ceiling_id || ""),
          skirting: {
            enabled: false,
            mode: "perimeter" as const,
            length_m: "",
            mat_id: "",
            lab_id: "",
            waste: "1.05",
            ...(payload.skirting || {}),
          },
          cornice: {
            enabled: false,
            mode: "perimeter" as const,
            length_m: "",
            mat_id: "",
            lab_id: "",
            waste: "1.05",
            ...(payload.cornice || {}),
          },
          ceiling_frame: {
            enabled: false,
            mode: "rate" as const,
            rate_per_m2: "1.2",
            mat_id: "",
            lab_id: "",
            waste: "1.05",
            ...(payload.ceiling_frame || {}),
          },
        } as FloorCeilingModule;

        let qtys = {
          area: 0,
          floor: 0,
          ceiling: 0,
          skirting: 0,
          cornice: 0,
          frame: 0,
        };
        try {
          qtys = floorCeilingQtys(mod);
        } catch {
          const w = toNum(width_m);
          const l = toNum(length_m);
          const qset = Math.max(1, toNum(qty_sets, 1));
          const area = w > 0 && l > 0 ? w * l * qset : toNum(area_m2);
          const perim = w > 0 && l > 0 ? 2 * (w + l) * qset : 0;
          qtys = {
            area,
            floor:
              (kind === "floor" || kind === "both") && area > 0
                ? area * Math.max(1, toNum(waste_floor, 1))
                : 0,
            ceiling:
              (kind === "ceiling" || kind === "both") && area > 0
                ? area * Math.max(1, toNum(waste_ceiling, 1))
                : 0,
            skirting: 0,
            cornice: 0,
            frame: 0,
          };
          if (mod.skirting?.enabled) {
            const len =
              mod.skirting.mode === "perimeter"
                ? perim
                : toNum(mod.skirting.length_m);
            qtys.skirting = len * Math.max(1, toNum(mod.skirting.waste, 1));
          }
          if (mod.cornice?.enabled) {
            const len =
              mod.cornice.mode === "perimeter"
                ? perim
                : toNum(mod.cornice.length_m);
            qtys.cornice = len * Math.max(1, toNum(mod.cornice.waste, 1));
          }
          if (
            mod.ceiling_frame?.enabled &&
            (kind === "ceiling" || kind === "both")
          ) {
            const waste = Math.max(1, toNum(mod.ceiling_frame.waste, 1));
            qtys.frame =
              mod.ceiling_frame.mode === "rate"
                ? area * toNum(mod.ceiling_frame.rate_per_m2, 0) * waste
                : area * waste;
          }
        }

        if (qtys.area <= 0 && toNum(r.area_m2) > 0) {
          const area = toNum(r.area_m2);
          qtys.area = area;
          if (kind === "floor" || kind === "both") {
            qtys.floor = area * Math.max(1, toNum(waste_floor, 1));
          }
          if (kind === "ceiling" || kind === "both") {
            qtys.ceiling = area * Math.max(1, toNum(waste_ceiling, 1));
          }
        }

        const level = mod.level_name || "ไม่ระบุชั้น";
        const room = mod.name || "ห้อง";

        const push = (
          itemId: string,
          qty: number,
          label: string,
          unit: string,
          group: string,
          subgroup: string
        ) => {
          const id = String(itemId || "").trim();
          if (!id || !(qty > 0)) return;
          addFromMaster(
            id,
            qty,
            `${label} · ${room}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        };

        // กลุ่ม พื้น
        if (kind === "floor" || kind === "both") {
          push(mod.mat_floor_id, qtys.floor, "พื้น", "ตร.ม.", "พื้น", "พื้น");
          push(mod.lab_floor_id, qtys.floor, "ค่าแรงพื้น", "ตร.ม.", "พื้น", "พื้น");
        }
        if (mod.skirting?.enabled) {
          push(
            mod.skirting.mat_id,
            qtys.skirting,
            "บัวพื้น",
            "ม.",
            "พื้น",
            "บัวพื้น"
          );
          push(
            mod.skirting.lab_id,
            qtys.skirting,
            "ค่าแรงบัวพื้น",
            "ม.",
            "พื้น",
            "บัวพื้น"
          );
        }

        // กลุ่ม ฝ้าเพดาน
        if (kind === "ceiling" || kind === "both") {
          push(
            mod.mat_ceiling_id,
            qtys.ceiling,
            "ฝ้า",
            "ตร.ม.",
            "ฝ้าเพดาน",
            "ฝ้า"
          );
          push(
            mod.lab_ceiling_id,
            qtys.ceiling,
            "ค่าแรงฝ้า",
            "ตร.ม.",
            "ฝ้าเพดาน",
            "ฝ้า"
          );
        }
        if (mod.cornice?.enabled) {
          push(
            mod.cornice.mat_id,
            qtys.cornice,
            "บัวฝ้า",
            "ม.",
            "ฝ้าเพดาน",
            "บัวฝ้า"
          );
          push(
            mod.cornice.lab_id,
            qtys.cornice,
            "ค่าแรงบัวฝ้า",
            "ม.",
            "ฝ้าเพดาน",
            "บัวฝ้า"
          );
        }
        if (mod.ceiling_frame?.enabled) {
          const u = mod.ceiling_frame.mode === "rate" ? "ท่อน" : "ตร.ม.";
          push(
            mod.ceiling_frame.mat_id,
            qtys.frame,
            "โครงฝ้า",
            u,
            "ฝ้าเพดาน",
            "โครงฝ้า"
          );
          push(
            mod.ceiling_frame.lab_id,
            qtys.frame,
            "ค่าแรงโครงฝ้า",
            u,
            "ฝ้าเพดาน",
            "โครงฝ้า"
          );
        }
      }
    } catch (fcErr) {
      console.error("BOQ floor/ceiling aggregate failed", fcErr);
    }

    // ========== สถาปัตยกรรม: บันได ==========
    try {
      for (const row of archStairsData || []) {
        const r = row as Record<string, unknown>;
        let payload: Partial<StairArchModule> = {};
        const rawPayload = r.payload;
        if (typeof rawPayload === "string") {
          try {
            payload = JSON.parse(rawPayload) as Partial<StairArchModule>;
          } catch {
            payload = {};
          }
        } else if (rawPayload && typeof rawPayload === "object") {
          payload = rawPayload as Partial<StairArchModule>;
        }
        const mod = normalizeStairArchModule({
          ...payload,
          id: String(r.id),
          name: String(r.name || payload.name || "บันได"),
          level_name: String(r.level_name || payload.level_name || "ไม่ระบุชั้น"),
        });
        const q = stairArchQtys(mod);
        const level = mod.level_name || "ไม่ระบุชั้น";
        const tag = mod.name || "บันได";
        const group = "บันไดสถาปัตย์";

        const push = (
          itemId: string,
          qty: number,
          label: string,
          unit: string,
          subgroup: string
        ) => {
          const id = String(itemId || "").trim();
          if (!id || !(qty > 0)) return;
          addFromMaster(
            id,
            qty,
            `${label} · ${tag}`,
            unit,
            level,
            group,
            "arch",
            subgroup
          );
        };

        if (mod.tread?.enabled) {
          push(mod.tread.mat_id, q.tread, "ลูกนอน", q.tread_unit, "ลูกนอน");
          push(mod.tread.lab_id, q.tread, "ค่าแรงลูกนอน", q.tread_unit, "ลูกนอน");
        }
        if (mod.riser?.enabled) {
          push(mod.riser.mat_id, q.riser, "ลูกตั้ง", q.riser_unit, "ลูกตั้ง");
          push(mod.riser.lab_id, q.riser, "ค่าแรงลูกตั้ง", q.riser_unit, "ลูกตั้ง");
        }
        if (mod.landing?.enabled) {
          push(mod.landing.mat_id, q.landing, "ผิวชานพัก", "ตร.ม.", "ผิวชานพัก");
          push(mod.landing.lab_id, q.landing, "ค่าแรงผิวชานพัก", "ตร.ม.", "ผิวชานพัก");
        }
        if (mod.nosing?.enabled) {
          push(mod.nosing.mat_id, q.nosing, "จมูกบันได", "ม.", "จมูกบันได");
          push(mod.nosing.lab_id, q.nosing, "ค่าแรงจมูกบันได", "ม.", "จมูกบันได");
        }
        if (mod.handrail?.enabled) {
          push(mod.handrail.mat_id, q.handrail, "ราวบันได", "ม.", "ราวบันได");
          push(mod.handrail.lab_id, q.handrail, "ค่าแรงราวบันได", "ม.", "ราวบันได");
        }
        if (mod.stringer_trim?.enabled) {
          push(
            mod.stringer_trim.mat_id,
            q.stringer_trim,
            "บัวข้างบันได",
            "ม.",
            "บัวข้างบันได"
          );
          push(
            mod.stringer_trim.lab_id,
            q.stringer_trim,
            "ค่าแรงบัวข้างบันได",
            "ม.",
            "บัวข้างบันได"
          );
        }
      }
    } catch (stErr) {
      console.error("BOQ arch stair aggregate failed", stErr);
    }

    // ========== สุขาภิบาล ==========
    try {
      const raw = (sanitaryRow as { payload?: unknown } | null)?.payload as
        | SanitaryProjectState
        | undefined;
      if (raw && (Array.isArray(raw.zones) || raw.settings)) {
        const lines = sanitaryProjectQtys({
          settings: raw.settings,
          zones: raw.zones || [],
        });
        for (const line of lines) {
          const group =
            SANITARY_GROUP_LABEL[line.group] ||
            ({
              fixture: "สุขภัณฑ์",
              supply_pipe: "ท่อน้ำดี",
              waste_pipe: "ท่อน้ำเสีย",
              vent_pipe: "ท่ออากาศ",
              drain_pipe: "ท่อน้ำทิ้ง",
              fitting: "ข้อต่อ",
              accessory: "อุปกรณ์ประกอบ",
            } as Record<string, string>)[line.group] ||
            "สุขาภิบาล";
          const level = line.level || "ไม่ระบุชั้น";
          const tag = line.zone_name ? ` · ${line.zone_name}` : "";
          if (line.mat_id) {
            addFromMaster(
              line.mat_id,
              line.qty,
              `${line.label}${tag}`,
              line.unit,
              level,
              group,
              "sanitary",
              line.subgroup
            );
          }
          if (line.lab_id) {
            addFromMaster(
              line.lab_id,
              line.qty,
              `ค่าแรง · ${line.label}${tag}`,
              line.unit,
              level,
              group,
              "sanitary",
              line.subgroup
            );
          }
        }
      }
    } catch (sanErr) {
      console.error("BOQ sanitary aggregate failed", sanErr);
    }

    // ========== ไฟฟ้า ==========
    try {
      const raw = (electricalRow as { payload?: unknown } | null)?.payload as
        | ElectricalProjectState
        | undefined;
      if (raw && (Array.isArray(raw.zones) || raw.settings)) {
        const lines = electricalProjectQtys({
          settings: raw.settings,
          zones: raw.zones || [],
        });
        for (const line of lines) {
          const group =
            ELECTRICAL_GROUP_LABEL[line.group] ||
            ({
              point: "จุดไฟฟ้า",
              conduit: "ท่อร้อยสาย",
              cable: "สายไฟฟ้า",
              fitting: "กล่อง / ข้อต่อท่อ",
              accessory: "อุปกรณ์ประกอบ",
              panel: "ตู้ / เมน",
              fixture: "โคม / อุปกรณ์",
            } as Record<string, string>)[line.group] ||
            "ไฟฟ้า";
          const level = line.level || "ไม่ระบุชั้น";
          const tag = line.zone_name ? ` · ${line.zone_name}` : "";
          if (line.mat_id) {
            addFromMaster(
              line.mat_id,
              line.qty,
              `${line.label}${tag}`,
              line.unit,
              level,
              group,
              "electrical",
              line.subgroup
            );
          }
          if (line.lab_id) {
            addFromMaster(
              line.lab_id,
              line.qty,
              `ค่าแรง · ${line.label}${tag}`,
              line.unit,
              level,
              group,
              "electrical",
              line.subgroup
            );
          }
        }
      }
    } catch (elecErr) {
      console.error("BOQ electrical aggregate failed", elecErr);
    }


        const groupMap = new Map<string, DisplayRow>();

    for (const r of map.values()) {
      const key = `${r.major}|${r.level}|${r.group}|${r.subgroup || ""}|${(r.item_name || "")
        .trim()
        .toLowerCase()}|${(r.unit || "").trim().toLowerCase()}`;

      const existing = groupMap.get(key);
      if (!existing) {
        groupMap.set(key, {
          item_name: r.item_name,
          item_code: r.item_code,
          unit: r.unit,
          quantity: r.quantity,
          material_unit_price: r.item_type === "material" ? r.unit_price : 0,
          material_amount: r.item_type === "material" ? r.amount : 0,
          labor_unit_price: r.item_type === "labor" ? r.unit_price : 0,
          labor_amount: r.item_type === "labor" ? r.amount : 0,
          major: r.major,
          level: r.level,
          group: r.group,
          subgroup: r.subgroup,
        });
      } else {
        if (r.item_type === "material") {
          existing.material_unit_price = r.unit_price;
          existing.material_amount += r.amount;
          existing.quantity = r.quantity;
        } else {
          existing.labor_unit_price = r.unit_price;
          existing.labor_amount += r.amount;
          if (!existing.quantity) existing.quantity = r.quantity;
        }
        if (!existing.item_code && r.item_code) {
          existing.item_code = r.item_code;
        }
      }
    }

    const merged = Array.from(groupMap.values()).sort((a, b) => {
      const lv = a.level.localeCompare(b.level, "th");
      if (lv !== 0) return lv;
      // หมวดสถาปัตย์ใช้ลำดับกลุ่มเฉพาะ
      if (a.major === "sanitary" || b.major === "sanitary") {
        const ia = SANITARY_GROUP_ORDER.indexOf(a.group);
        const ib = SANITARY_GROUP_ORDER.indexOf(b.group);
        if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      }
      if (a.major === "electrical" || b.major === "electrical") {
        const ia = ELECTRICAL_GROUP_ORDER.indexOf(a.group);
        const ib = ELECTRICAL_GROUP_ORDER.indexOf(b.group);
        if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      }
      if (a.major === "arch" || b.major === "arch") {
        const ia = ARCH_GROUP_ORDER.indexOf(a.group);
        const ib = ARCH_GROUP_ORDER.indexOf(b.group);
        if (ia !== -1 || ib !== -1) {
          const d = (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          if (d !== 0) return d;
        }
      }
      const ia = GROUP_ORDER.indexOf(a.group);
      const ib = GROUP_ORDER.indexOf(b.group);
      if (ia !== -1 || ib !== -1) {
        const d = (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        if (d !== 0) return d;
      }
      const gp = a.group.localeCompare(b.group, "th");
      if (gp !== 0) return gp;
      const subOrder =
        a.group === "ผนัง" || b.group === "ผนัง"
          ? WALL_SUBGROUP_ORDER
          : a.group === "พื้น" || b.group === "พื้น"
            ? ["พื้น", "บัวพื้น", "อื่น ๆ"]
            : a.group === "ฝ้าเพดาน" || b.group === "ฝ้าเพดาน"
              ? ["ฝ้า", "บัวฝ้า", "โครงฝ้า", "อื่น ๆ"]
              : ARCH_SUBGROUP_ORDER;
      const sa = subOrder.indexOf(a.subgroup || "");
      const sb = subOrder.indexOf(b.subgroup || "");
      if (sa !== -1 || sb !== -1) {
        const d = (sa === -1 ? 999 : sa) - (sb === -1 ? 999 : sb);
        if (d !== 0) return d;
      }
      return (a.item_name || "").localeCompare(b.item_name || "", "th");
    });

    setRows(merged);
    setLoading(false);

    // snapshot ให้ sidebar แสดง KPI หมวดใหญ่
    try {
      const sumMaj = (...keys: string[]) => {
        let mat = 0;
        let lab = 0;
        for (const r of merged) {
          if (!keys.includes(r.major)) continue;
          mat += Number(r.material_amount) || 0;
          lab += Number(r.labor_amount) || 0;
        }
        return { mat, lab, total: mat + lab };
      };
      const snapshot = {
        updatedAt: Date.now(),
        structure: sumMaj("structure"),
        roof: sumMaj("roof"),
        arch: sumMaj("arch"),
        sanitary: sumMaj("sanitary"),
        electrical: sumMaj("electrical"),
        all: sumMaj("structure", "roof", "arch", "sanitary", "electrical"),
      };
      localStorage.setItem(`boq_kpi_${projectId}`, JSON.stringify(snapshot));
      window.dispatchEvent(
        new CustomEvent("boq-kpi-updated", { detail: snapshot })
      );
    } catch {
      /* ignore */
    }
  };

  const saveHead = async () => {
    setSavingHead(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("projects")
      .update({
        client_name: clientName,
        site_address: siteAddress,
        prepared_by: preparedBy,
        estimate_date: estimateDate || null,
        overhead_percent: Number(overheadPercent) || 0,
        vat_percent: Number(vatPercent) || 0,
        discount_amount: Number(discountAmount) || 0,
      })
      .eq("id", projectId);
    setSavingHead(false);
    if (error) alert("บันทึกหัวกระดาษไม่สำเร็จ: " + error.message);
    else alert("บันทึกหัวกระดาษแล้ว");
  };

  const sumOf = (list: DisplayRow[], type?: "material" | "labor") =>
    list.reduce((s, r) => {
      if (type === "material") return s + (Number(r.material_amount) || 0);
      if (type === "labor") return s + (Number(r.labor_amount) || 0);
      return (
        s + (Number(r.material_amount) || 0) + (Number(r.labor_amount) || 0)
      );
    }, 0);

  const sortGroups = (list: DisplayRow[], majorKey?: string) =>
    Array.from(new Set(list.map((r) => `${r.level}|||${r.group}`))).sort(
      (a, b) => {
        const [la, ga] = a.split("|||");
        const [lb, gb] = b.split("|||");
        const lv = la.localeCompare(lb, "th");
        if (lv !== 0) return lv;
        if (majorKey === "sanitary") {
          const ia = SANITARY_GROUP_ORDER.indexOf(ga);
          const ib = SANITARY_GROUP_ORDER.indexOf(gb);
          if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
        }
        if (majorKey === "electrical") {
          const ia = ELECTRICAL_GROUP_ORDER.indexOf(ga);
          const ib = ELECTRICAL_GROUP_ORDER.indexOf(gb);
          if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
        }
        if (majorKey === "arch") {
          const ia = ARCH_GROUP_ORDER.indexOf(ga);
          const ib = ARCH_GROUP_ORDER.indexOf(gb);
          if (ia !== -1 || ib !== -1) {
            return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          }
        }
        const ia = GROUP_ORDER.indexOf(ga);
        const ib = GROUP_ORDER.indexOf(gb);
        if (ia !== -1 || ib !== -1) {
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        }
        return ga.localeCompare(gb, "th");
      }
    );

  const mat = sumOf(rows, "material");
  const lab = sumOf(rows, "labor");
  const base = mat + lab;
  const ohPct = Number(overheadPercent) || 0;
  const vatPct = Number(vatPercent) || 0;
  const discount = Number(discountAmount) || 0;
  const ohMat = (mat * ohPct) / 100;
  const ohLab = (lab * ohPct) / 100;
  const vatMat = ((mat + ohMat) * vatPct) / 100;
  const vatLab = ((lab + ohLab) * vatPct) / 100;
  const grandMat = mat + ohMat + vatMat;
  const grandLab = lab + ohLab + vatLab;
  const grand = grandMat + grandLab - discount;

  /** KPI หมวดใหญ่ — realtime จาก rows ที่โหลดแล้ว */
  const majorKpis = (() => {
    const pick = (...keys: string[]) => {
      const list = rows.filter((r) => keys.includes(r.major));
      return {
        mat: sumOf(list, "material"),
        lab: sumOf(list, "labor"),
        total: sumOf(list, "material") + sumOf(list, "labor"),
        count: list.length,
      };
    };
    return [
      {
        key: "structure",
        title: "โครงสร้าง",
        subtitle: "ฐานราก เสา คาน พื้น บันได",
        ...pick("structure"),
        accent: "sky",
        glow: "bg-sky-500/15",
        border: "border-sky-500/25",
        bar: "from-sky-400 to-sky-600",
        titleCls: "text-sky-200",
        matCls: "text-emerald-300/90",
        labCls: "text-amber-300/90",
        totalCls: "text-sky-100",
      },
      {
        key: "roof",
        title: "หลังคา",
        subtitle: "วัสดุหลังคา · โครงหลังคา",
        ...pick("roof"),
        accent: "orange",
        glow: "bg-orange-500/15",
        border: "border-orange-500/25",
        bar: "from-orange-400 to-orange-600",
        titleCls: "text-orange-200",
        matCls: "text-emerald-300/90",
        labCls: "text-amber-300/90",
        totalCls: "text-orange-100",
      },
      {
        key: "arch",
        title: "สถาปัตยกรรม",
        subtitle: "ผนัง พื้น ฝ้า ประตู-หน้าต่าง",
        ...pick("arch"),
        accent: "violet",
        glow: "bg-violet-500/15",
        border: "border-violet-500/25",
        bar: "from-violet-400 to-violet-600",
        titleCls: "text-violet-200",
        matCls: "text-emerald-300/90",
        labCls: "text-amber-300/90",
        totalCls: "text-violet-100",
      },
      {
        key: "sanitary",
        title: "สุขาภิบาล",
        subtitle: "ท่อ ประปา สุขภัณฑ์",
        ...pick("sanitary"),
        accent: "cyan",
        glow: "bg-cyan-500/15",
        border: "border-cyan-500/25",
        bar: "from-cyan-400 to-cyan-600",
        titleCls: "text-cyan-200",
        matCls: "text-emerald-300/90",
        labCls: "text-amber-300/90",
        totalCls: "text-cyan-100",
      },
      {
        key: "electrical",
        title: "ไฟฟ้า",
        subtitle: "จุดไฟ ท่อร้อยสาย สาย",
        ...pick("electrical"),
        accent: "amber",
        glow: "bg-amber-500/15",
        border: "border-amber-500/25",
        bar: "from-amber-400 to-amber-600",
        titleCls: "text-amber-200",
        matCls: "text-emerald-300/90",
        labCls: "text-amber-300/90",
        totalCls: "text-amber-100",
      },
    ];
  })();

  const fmtKpi = (n: number) =>
    n.toLocaleString("th-TH", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm">กำลังโหลด BOQ...</p>
        </div>
      </div>
    );
  }

  const thCls =
    "px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 print:px-1.5 print:py-1 print:text-[9px] print:text-black";
  const tdCls = "px-3 py-2.5 text-sm text-slate-200 print:px-1.5 print:py-0.5 print:text-[9px] print:text-black";
  const moneyCls =
    "px-3 py-2.5 text-right text-sm tabular-nums text-slate-100 print:px-1.5 print:py-0.5 print:text-[9px] print:text-black";

  /** ---------- Export Excel แบบฟอร์ม BOQ มาตรฐาน (หลายชีต) ---------- */
  const escapeXml = (s: string) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const xmlCell = (v: string | number, type: "String" | "Number" = "String") => {
    if (type === "Number" && (typeof v === "number" || (v !== "" && Number.isFinite(Number(v))))) {
      const n = typeof v === "number" ? v : Number(v);
      return `<Cell><Data ss:Type="Number">${n}</Data></Cell>`;
    }
    return `<Cell><Data ss:Type="String">${escapeXml(String(v ?? ""))}</Data></Cell>`;
  };

  const xmlRow = (cells: string) => `<Row>${cells}</Row>`;

  /** หัวเอกสารมาตรฐานเหมือนฟอร์มตัวอย่าง */
  const excelDocHeaderRows = (sheetTitle: string) => {
    const today = estimateDate || new Date().toLocaleDateString("th-TH");
    return [
      xmlRow(
        `<Cell ss:StyleID="Title" ss:MergeAcross="8"><Data ss:Type="String">${escapeXml(
          "สรุปรายการปริมาณงานและราคา"
        )}</Data></Cell>`
      ),
      xmlRow(
        `<Cell ss:StyleID="Section" ss:MergeAcross="8"><Data ss:Type="String">${escapeXml(
          sheetTitle
        )}</Data></Cell>`
      ),
      xmlRow(
        xmlCell("โครงการ") +
          `<Cell ss:MergeAcross="4"><Data ss:Type="String">${escapeXml(
            projectName || "—"
          )}</Data></Cell>` +
          xmlCell("วันที่") +
          xmlCell(today) +
          xmlCell("")
      ),
      xmlRow(
        xmlCell("เจ้าของ / ลูกค้า") +
          `<Cell ss:MergeAcross="4"><Data ss:Type="String">${escapeXml(
            clientName || "—"
          )}</Data></Cell>` +
          xmlCell("ผู้เสนอราคา") +
          xmlCell(preparedBy || "—") +
          xmlCell("")
      ),
      xmlRow(
        xmlCell("ที่ตั้ง") +
          `<Cell ss:MergeAcross="7"><Data ss:Type="String">${escapeXml(
            siteAddress || "—"
          )}</Data></Cell>`
      ),
      xmlRow(
        xmlCell("โหมดปริมาณ") +
          xmlCell(waste ? "เผื่อเสียหาย" : "ไม่เผื่อ") +
          xmlCell("ค่าดำเนินการ %") +
          xmlCell(ohPct, "Number") +
          xmlCell("ภาษี %") +
          xmlCell(vatPct, "Number") +
          xmlCell("ส่วนลด (บาท)") +
          xmlCell(discount, "Number") +
          xmlCell("")
      ),
      xmlRow(""), // blank
    ].join("\n");
  };

  /** หัวตารางคอลัมน์มาตรฐาน */
  const excelColHeader = () =>
    [
      xmlRow(
        [
          "ลำดับที่",
          "รายการ",
          "จำนวน",
          "หน่วย",
          "ค่าวัสดุ ราคา/หน่วย",
          "ค่าวัสดุ จำนวนเงิน",
          "ค่าแรง ราคา/หน่วย",
          "ค่าแรง จำนวนเงิน",
          "รวมค่าวัสดุและแรงงาน",
          "หมายเหตุ",
        ]
          .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
          .join("")
      ),
    ].join("\n");

  /** แถวรายการปกติ */
  const excelItemRow = (
    no: string,
    name: string,
    qty: number,
    unit: string,
    matPrice: number,
    matAmt: number,
    labPrice: number,
    labAmt: number,
    note = ""
  ) => {
    const total = matAmt + labAmt;
    return xmlRow(
      xmlCell(no) +
        xmlCell(name) +
        (qty ? xmlCell(qty, "Number") : xmlCell("")) +
        xmlCell(unit || "") +
        (matPrice ? xmlCell(matPrice, "Number") : xmlCell("")) +
        (matAmt ? xmlCell(matAmt, "Number") : xmlCell("")) +
        (labPrice ? xmlCell(labPrice, "Number") : xmlCell("")) +
        (labAmt ? xmlCell(labAmt, "Number") : xmlCell("")) +
        (total ? xmlCell(total, "Number") : xmlCell("")) +
        xmlCell(note)
    );
  };

  /** แถวหัวหมวด / กลุ่ม */
  const excelSectionRow = (label: string, style = "Section") =>
    xmlRow(
      `<Cell ss:StyleID="${style}" ss:MergeAcross="9"><Data ss:Type="String">${escapeXml(
        label
      )}</Data></Cell>`
    );

  /** แถวรวมย่อย / รวมหมวด */
  const excelTotalRow = (
    label: string,
    matAmt: number,
    labAmt: number,
    style = "Total"
  ) =>
    xmlRow(
      xmlCell("") +
        `<Cell ss:StyleID="${style}"><Data ss:Type="String">${escapeXml(
          label
        )}</Data></Cell>` +
        xmlCell("") +
        xmlCell("") +
        xmlCell("") +
        `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${matAmt}</Data></Cell>` +
        xmlCell("") +
        `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${labAmt}</Data></Cell>` +
        `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${
          matAmt + labAmt
        }</Data></Cell>` +
        xmlCell("")
    );

  /** สร้างชีตรายละเอียด 1 หมวด ตามฟอร์มตัวอย่าง */
  const buildMajorSheetXml = (
    majorKey: string,
    majorName: string,
    majorIndex: number
  ) => {
    const list = rows.filter((r) => r.major === majorKey);
    const parts: string[] = [];
    parts.push(excelDocHeaderRows(majorName));
    parts.push(excelColHeader());
    parts.push(excelSectionRow(`${majorIndex}. ${majorName}`, "Section"));

    // จัดกลุ่มตาม level → group → subgroup
    const levels = Array.from(new Set(list.map((r) => r.level))).sort((a, b) =>
      a.localeCompare(b, "th")
    );

    let sectionNo = 0;
    let majorMat = 0;
    let majorLab = 0;

    for (const level of levels) {
      const levelRows = list.filter((r) => r.level === level);
      const groups = Array.from(new Set(levelRows.map((r) => r.group)));
      // เรียงกลุ่มตาม GROUP_ORDER ถ้ามี
      groups.sort((a, b) => {
        const ia = GROUP_ORDER.indexOf(a);
        const ib = GROUP_ORDER.indexOf(b);
        if (ia !== -1 || ib !== -1)
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        return a.localeCompare(b, "th");
      });

      for (const group of groups) {
        sectionNo += 1;
        const gRows = levelRows.filter((r) => r.group === group);
        const sectionLabel =
          level && level !== "-"
            ? `${majorIndex}.${sectionNo}  ${level} · ${group}`
            : `${majorIndex}.${sectionNo}  ${group}`;
        parts.push(excelSectionRow(sectionLabel, "SubSection"));

        const subs = Array.from(
          new Set(gRows.map((r) => r.subgroup || ""))
        ).filter(Boolean);
        let itemIdx = 0;
        let gMat = 0;
        let gLab = 0;

        const pushItems = (items: typeof gRows, prefix: string) => {
          for (const r of items) {
            const matAmt = Number(r.material_amount) || 0;
            const labAmt = Number(r.labor_amount) || 0;
            const qty = Number(r.quantity) || 0;
            if (qty === 0 && matAmt === 0 && labAmt === 0) continue;
            itemIdx += 1;
            gMat += matAmt;
            gLab += labAmt;
            majorMat += matAmt;
            majorLab += labAmt;
            const name =
              r.item_code && r.item_code.trim()
                ? `${r.item_name} (${r.item_code})`
                : r.item_name;
            parts.push(
              excelItemRow(
                prefix || String(itemIdx),
                name,
                qty,
                r.unit || "",
                Number(r.material_unit_price) || 0,
                matAmt,
                Number(r.labor_unit_price) || 0,
                labAmt,
                ""
              )
            );
          }
        };

        if (subs.length > 0) {
          for (const sub of subs) {
            parts.push(excelSectionRow(`  — ${sub}`, "SubSection"));
            pushItems(
              gRows.filter((r) => (r.subgroup || "") === sub),
              "-"
            );
          }
          // รายการไม่มี subgroup
          const plain = gRows.filter((r) => !r.subgroup);
          if (plain.length) pushItems(plain, "-");
        } else {
          pushItems(gRows, "-");
        }

        parts.push(
          excelTotalRow(`รวมงานข้อ ${majorIndex}.${sectionNo}`, gMat, gLab, "Total")
        );
        parts.push(xmlRow("")); // ว่างคั่นหมวด
      }
    }

    parts.push(
      excelTotalRow(`รวมค่างาน${majorName} ทั้งหมด`, majorMat, majorLab, "Grand")
    );
    parts.push(xmlRow(xmlCell("บาท") + xmlCell("")));

    return parts.join("\n");
  };

  /** ชีตสรุปรวม — แบบฟอร์มตัวอย่าง */
  const buildSummarySheetXml = () => {
    const parts: string[] = [];
    parts.push(excelDocHeaderRows("สรุปรวมทุกหมวด"));
    parts.push(
      xmlRow(
        [
          "ลำดับที่",
          "รายการ",
          "จำนวน",
          "หน่วย",
          "ค่าวัสดุ ราคา/หน่วย",
          "ค่าวัสดุ จำนวนเงิน",
          "ค่าแรง ราคา/หน่วย",
          "ค่าแรง จำนวนเงิน",
          "รวมค่าวัสดุและแรงงาน",
          "หมายเหตุ",
        ]
          .map(
            (h) =>
              `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(
                h
              )}</Data></Cell>`
          )
          .join("")
      )
    );
    parts.push(excelSectionRow("หมวดงานต่างๆ", "Section"));

    let i = 0;
    for (const major of MAJORS) {
      i += 1;
      const list = rows.filter((r) => r.major === major.key);
      const mMat = sumOf(list, "material");
      const mLab = sumOf(list, "labor");
      parts.push(
        excelItemRow(
          String(i),
          `หมวด${major.name}`,
          0,
          "",
          0,
          mMat,
          0,
          mLab,
          ""
        )
      );
    }

    parts.push(xmlRow(""));
    parts.push(
      excelTotalRow("รวมงานก่อสร้าง", mat, lab, "Total")
    );
    parts.push(
      excelTotalRow(
        `ค่าดำเนินการและผลกำไร ${ohPct}%`,
        ohMat,
        ohLab,
        "Total"
      )
    );
    if (vatPct > 0) {
      parts.push(
        excelTotalRow(`ภาษี ${vatPct}%`, vatMat, vatLab, "Total")
      );
    }
    if (discount > 0) {
      parts.push(
        xmlRow(
          xmlCell("") +
            `<Cell ss:StyleID="Total"><Data ss:Type="String">ส่วนลด</Data></Cell>` +
            xmlCell("") +
            xmlCell("") +
            xmlCell("") +
            xmlCell("") +
            xmlCell("") +
            xmlCell("") +
            `<Cell ss:StyleID="Total"><Data ss:Type="Number">${-discount}</Data></Cell>` +
            xmlCell("")
        )
      );
    }
    parts.push(
      excelTotalRow("รวมราคาก่อสร้างทั้งสิ้น", grandMat, grandLab - discount, "Grand")
    );
    // grand already has discount subtracted in grand variable; show final
    parts.push(
      xmlRow(
        xmlCell("") +
          `<Cell ss:StyleID="Grand"><Data ss:Type="String">ยอดสุทธิ (หลังส่วนลด)</Data></Cell>` +
          xmlCell("") +
          xmlCell("") +
          xmlCell("") +
          xmlCell("") +
          xmlCell("") +
          xmlCell("") +
          `<Cell ss:StyleID="Grand"><Data ss:Type="Number">${grand}</Data></Cell>` +
          xmlCell("บาท")
      )
    );

    parts.push(xmlRow(""));
    parts.push(
      xmlRow(
        `<Cell ss:MergeAcross="9"><Data ss:Type="String">***หมายเหตุ***</Data></Cell>`
      )
    );
    parts.push(
      xmlRow(
        `<Cell ss:MergeAcross="9"><Data ss:Type="String">1. ราคาตาม Master ตอนคำนวณ BOQ — ควรตรวจสอบราคากับพาณิชย์ท้องถิ่นอีกครั้ง</Data></Cell>`
      )
    );
    parts.push(
      xmlRow(
        `<Cell ss:MergeAcross="9"><Data ss:Type="String">2. โหมดปริมาณ: ${
          waste ? "รวมค่าเผื่อเสียหาย" : "ไม่รวมค่าเผื่อเสียหาย"
        }</Data></Cell>`
      )
    );

    return parts.join("\n");
  };

 const handleExportExcel = async () => {
  if (rows.length === 0) {
    alert("ยังไม่มีรายการ BOQ");
    return;
  }

  // --- เช็คสิทธิ์แพ็กเกจ ---
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    alert("กรุณาเข้าสู่ระบบใหม่");
    return;
  }

  const { features } = await loadUserFeatures(user.id);
  if (!assertFeature(features, "boq_export_excel", "Export Excel (BOQ รวม)")) return;
  // --- จบเช็คสิทธิ์ ---

  const sheets: { name: string; body: string }[] = [
    { name: "สรุปรวม", body: buildSummarySheetXml() },
  ];

    const majorSheets: { key: string; name: string }[] = [
      { key: "structure", name: "งานโครงสร้าง" },
      { key: "roof", name: "งานหลังคา" },
      { key: "arch", name: "งานสถาปัตยกรรม" },
      { key: "electrical", name: "งานระบบไฟฟ้า" },
      { key: "sanitary", name: "งานระบบประปา" },
    ];

    majorSheets.forEach((m, idx) => {
      const has = rows.some((r) => r.major === m.key);
      if (!has) return;
      sheets.push({
        name: m.name,
        body: buildMajorSheetXml(m.key, m.name, idx + 1),
      });
    });

    const worksheets = sheets
      .map(
        (s) => ` <Worksheet ss:Name="${escapeXml(s.name)}">
  <Table>
   ${s.body}
  </Table>
  <WorksheetOptions><PageSetup><Layout x:Orientation="Landscape"/></PageSetup></WorksheetOptions>
 </Worksheet>`
      )
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Size="10"/>
   <Interior ss:Color="#D6E3F0" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
  </Style>
  <Style ss:ID="Title">
   <Font ss:Bold="1" ss:Size="14"/>
   <Alignment ss:Horizontal="Center"/>
  </Style>
  <Style ss:ID="Section">
   <Font ss:Bold="1" ss:Size="11"/>
   <Interior ss:Color="#BDD7EE" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="SubSection">
   <Font ss:Bold="1" ss:Size="10"/>
   <Interior ss:Color="#DEEBF7" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Total">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#E2EFDA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Grand">
   <Font ss:Bold="1" ss:Size="11"/>
   <Interior ss:Color="#FFF2CC" ss:Pattern="Solid"/>
  </Style>
 </Styles>
${worksheets}
</Workbook>`;

    const blob = new Blob([xml], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (projectName || "BOQ").replace(/[\/:*?"<>|]/g, "_");
    a.href = url;
    a.download = `BOQ_${safeName}_${waste ? "waste" : "raw"}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      alert("กรุณาเข้าสู่ระบบใหม่");
      return;
    }
    const { features } = await loadUserFeatures(user.id);
    if (!assertFeature(features, "boq_export_pdf", "ปริ้น PDF (BOQ รวม)")) return;
    window.print();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 print:bg-white print:text-black print:[color:#000]">
      {/* สไตล์พิมพ์ A4 — ซ่อน UI, ตารางกระชับ, ตัดหน้าตามแถว */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
@media print {
  @page {
    size: A4 portrait;
    margin: 10mm 8mm 12mm 8mm;
  }
  html, body {
    background: #fff !important;
    color: #111 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  /* ตัวอักษรดำทั้งหน้า — ทับ text-white / text-sky-* */
  *, *::before, *::after {
    color: #111 !important;
    -webkit-text-fill-color: #111 !important;
    text-shadow: none !important;
    box-shadow: none !important;
  }
  body { background: #fff !important; }
  /* พื้นหลังโปร่งใสเป็นค่าเริ่ม — ไฮไลท์ใส่เฉพาะแถวสำคัญ */
  body * { background-color: transparent !important; }

  table {
    width: 100% !important;
    min-width: 0 !important;
    border-collapse: collapse !important;
    font-size: 9px !important;
    color: #111 !important;
  }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tr { page-break-inside: avoid; }

  th, td {
    border: 0.5pt solid #94a3b8 !important;
    color: #111 !important;
    -webkit-text-fill-color: #111 !important;
    background-color: #fff !important;
    padding: 3px 5px !important;
  }
  /* หัวตาราง */
  thead th {
    background-color: #f1f5f9 !important;
    font-weight: 700 !important;
    border-bottom: 1pt solid #475569 !important;
  }

  /* หมวดใหญ่ */
  tr.boq-print-major td {
    background-color: #dbeafe !important;
    font-weight: 700 !important;
    border-top: 1pt solid #1e40af !important;
    border-bottom: 1pt solid #1e40af !important;
  }
  /* ชั้น / กลุ่ม */
  tr.boq-print-group td {
    background-color: #e2e8f0 !important;
    font-weight: 700 !important;
  }
  /* กลุ่มย่อย */
  tr.boq-print-sub td {
    background-color: #f8fafc !important;
    font-weight: 600 !important;
  }
  /* TOTAL กลุ่ม / ชั้น */
  tr.boq-print-total td {
    background-color: #ecfdf5 !important;
    font-weight: 700 !important;
    border-top: 0.8pt solid #059669 !important;
  }
  /* TOTAL หมวด / รวมทั้งสิ้น */
  tr.boq-print-grand td {
    background-color: #fef3c7 !important;
    font-weight: 700 !important;
    border-top: 1pt solid #b45309 !important;
    border-bottom: 1pt solid #b45309 !important;
  }

  /* แถวข้อมูลปกติ */
  tr.boq-print-item td {
    background-color: #fff !important;
    font-weight: 400 !important;
  }
}
`,
        }}
      />
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 pl-16 lg:pl-4">
          <div>
            <h1 className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-lg font-semibold tracking-tight text-transparent">
              BOQ รวม
            </h1>
            <p className="text-xs text-slate-500">{projectName || "โปรเจกต์"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="border-emerald-600/50 bg-emerald-950/40 text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
              onClick={handleExportExcel}
              disabled={rows.length === 0 || (featuresLoaded && !isFeatureAllowed(packFeatures, "boq_export_excel"))}
              title={!isFeatureAllowed(packFeatures, "boq_export_excel") ? "ไม่มีสิทธิ์ boq_export_excel" : undefined}
            >
              Export Excel
              {featuresLoaded && !isFeatureAllowed(packFeatures, "boq_export_excel") ? " 🔒" : ""}
            </Button>
            <Button
              size="sm"
              className="bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40"
              onClick={() => void handlePrint()}
              disabled={featuresLoaded && !isFeatureAllowed(packFeatures, "boq_export_pdf")}
              title={!isFeatureAllowed(packFeatures, "boq_export_pdf") ? "ไม่มีสิทธิ์ boq_export_pdf" : undefined}
            >
              ปริ้น / PDF
              {featuresLoaded && !isFeatureAllowed(packFeatures, "boq_export_pdf") ? " 🔒" : ""}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 print:max-w-none print:px-0 print:py-0">
        {/* ล็อค / อัปเดต / ย้อนราคา BOQ */}
        <div className="print:hidden">
          <BoqPriceLockBar
            projectId={projectId}
            onDone={() => {
              void load();
            }}
          />
          <p className="mt-2 text-[11px] text-slate-500">
            แนะนำ: ถอดงานครบแล้วกด「บันทึก BOQ (ล็อคราคา)」· ถ้าคลังปรับราคาภายหลังค่อยกด「อัปเดตราคาจากคลัง」· พลาดได้กดย้อนกลับ
          </p>
        </div>

        {/* KPI หมวดใหญ่ — อัปเดตตามข้อมูลล่าสุด */}
        <section className="print:hidden">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                สรุปมูลค่าตามหมวด
              </p>
              <p className="text-[11px] text-slate-500">
                ค่าวัสดุ + ค่าแรง ก่อน Factor / VAT · อัปเดตเมื่อโหลด BOQ
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/80 px-3 py-2 text-right">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">
                รวมทุกหมวด
              </p>
              <p className="text-lg font-semibold tabular-nums text-white">
                {fmtKpi(base)}
                <span className="ml-1 text-xs font-normal text-slate-500">
                  บาท
                </span>
              </p>
              <p className="text-[10px] text-slate-500">
                วัสดุ {fmtKpi(mat)} · แรง {fmtKpi(lab)}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {majorKpis.map((k) => {
              const maxTotal = Math.max(
                ...majorKpis.map((x) => x.total),
                1
              );
              const pct = Math.min(100, Math.round((k.total / maxTotal) * 100));
              return (
                <div
                  key={k.key}
                  className={`relative overflow-hidden rounded-2xl border ${k.border} bg-slate-900/70 p-4 shadow-lg shadow-black/25`}
                >
                  <div
                    className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full ${k.glow} blur-2xl`}
                  />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className={`text-sm font-semibold ${k.titleCls}`}>
                          {k.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {k.subtitle}
                        </p>
                      </div>
                      <span className="rounded-lg bg-slate-800/80 px-2 py-0.5 text-[10px] tabular-nums text-slate-400">
                        {k.count} รายการ
                      </span>
                    </div>

                    <p
                      className={`mt-3 text-2xl font-semibold tabular-nums tracking-tight ${k.totalCls}`}
                    >
                      {k.total > 0 ? fmtKpi(k.total) : "—"}
                    </p>
                    <p className="text-[10px] text-slate-500">บาท (วัสดุ+แรง)</p>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-2.5 py-2">
                        <p className="text-[10px] text-slate-500">ค่าวัสดุ</p>
                        <p
                          className={`mt-0.5 text-sm font-medium tabular-nums ${k.matCls}`}
                        >
                          {k.mat > 0 ? fmtKpi(k.mat) : "—"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-2.5 py-2">
                        <p className="text-[10px] text-slate-500">ค่าแรง</p>
                        <p
                          className={`mt-0.5 text-sm font-medium tabular-nums ${k.labCls}`}
                        >
                          {k.lab > 0 ? fmtKpi(k.lab) : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${k.bar} transition-all duration-500`}
                        style={{ width: `${k.total > 0 ? Math.max(pct, 6) : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* หัวกระดาษ */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 print:border-slate-300 print:bg-white">
          <div className="border-b border-slate-800 px-5 py-3 print:hidden">
            <p className="text-sm font-medium text-white">หัวกระดาษเสนอราคา</p>
            <p className="text-[11px] text-slate-500">
              ใช้ร่วมทุกหน้าที่ปริ้นของโปรเจกต์นี้
            </p>
          </div>
          <div className="space-y-3 p-5">
            {/* ===== Print-only: หัวเอกสารมาตรฐาน A4 ===== */}
            <div className="mb-3 hidden print:block">
              <div className="border-b-2 border-black pb-2 text-center">
                <h1 className="text-base font-bold tracking-wide text-black">
                  ใบประมาณราคาก่อสร้าง (Bill of Quantities)
                </h1>
                <p className="mt-0.5 text-[11px] text-black">
                  {waste ? "ปริมาณรวมค่าเผื่อเสียหาย" : "ปริมาณไม่รวมค่าเผื่อเสียหาย"}
                </p>
              </div>
              <table className="mt-2 w-full border-collapse text-[10px] text-black">
                <tbody>
                  <tr>
                    <td className="w-[18%] border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      โครงการ
                    </td>
                    <td className="border border-black px-1.5 py-1" colSpan={3}>
                      {projectName || "—"}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      ลูกค้า
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      {clientName || "—"}
                    </td>
                    <td className="w-[14%] border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      วันที่
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      {estimateDate || "—"}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      สถานที่
                    </td>
                    <td className="border border-black px-1.5 py-1" colSpan={3}>
                      {siteAddress || "—"}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      ผู้เสนอราคา
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      {preparedBy || "—"}
                    </td>
                    <td className="border border-black bg-slate-100 px-1.5 py-1 font-semibold">
                      Factor / VAT
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      ดำเนินการ {ohPct}% · ภาษี {vatPct}% · ส่วนลด{" "}
                      {money(discount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 print:hidden">
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">ชื่อลูกค้า</Label>
                <Input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">สถานที่</Label>
                <Input
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">ผู้เสนอราคา</Label>
                <Input
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">วันที่</Label>
                <Input
                  type="date"
                  value={estimateDate}
                  onChange={(e) => setEstimateDate(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">ค่าดำเนินการ %</Label>
                <Input
                  value={overheadPercent}
                  onChange={(e) => setOverheadPercent(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">ภาษี %</Label>
                <Input
                  value={vatPercent}
                  onChange={(e) => setVatPercent(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-400">ส่วนลด (บาท)</Label>
                <Input
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="h-9 border-slate-700 bg-slate-950 text-slate-100"
                />
              </div>
            </div>
            <Button
              size="sm"
              className="bg-slate-100 text-slate-900 hover:bg-white print:hidden"
              onClick={saveHead}
              disabled={savingHead}
            >
              {savingHead ? "กำลังบันทึก..." : "บันทึกหัวกระดาษ"}
            </Button>
          </div>
        </section>

        {/* KPI */}
        <div className="grid grid-cols-2 gap-3 print:hidden lg:grid-cols-4">
          {[
            {
              label: "ค่าวัสดุ",
              value: money(mat),
              accent: "border-sky-500/30 from-sky-500/15 to-transparent text-sky-200",
            },
            {
              label: "ค่าแรง",
              value: money(lab),
              accent:
                "border-amber-500/30 from-amber-500/15 to-transparent text-amber-200",
            },
            {
              label: "ฐาน (วัสดุ+แรง)",
              value: money(base),
              accent:
                "border-violet-500/30 from-violet-500/15 to-transparent text-violet-200",
            },
            {
              label: "รวมมูลค่าก่อสร้าง",
              value: money(grand),
              accent:
                "border-emerald-500/40 from-emerald-500/20 to-transparent text-emerald-200",
            },
          ].map((k) => (
            <div
              key={k.label}
              className={`rounded-2xl border bg-gradient-to-br px-4 py-3.5 ${k.accent}`}
            >
              <p className="text-[11px] font-medium text-slate-400">{k.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight">
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* tabs */}
        <div className="flex flex-wrap gap-2 print:hidden">
          <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            {(
              [
                ["summary", "สรุปโครงการ"],
                ["detail", "รายละเอียดตามหมวด"],
              ] as const
            ).map(([k, lab]) => (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  view === k
                    ? "bg-sky-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {lab}
              </button>
            ))}
          </div>
          <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setWaste(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                !waste
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              ไม่เผื่อ
            </button>
            <button
              type="button"
              onClick={() => setWaste(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                waste
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              เผื่อเสียหาย
            </button>
          </div>
        </div>

        {/* table card */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl shadow-black/20 print:border-slate-300 print:bg-white print:shadow-none">
          <div className="overflow-x-auto">
              {view === "summary" ? (
                <table className="w-full min-w-[720px] border-collapse text-sm print:min-w-0 print:text-[9px]">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/80 text-left">
                      <th className={`${thCls} w-20`}>ลำดับ</th>
                      <th className={thCls}>รายการ</th>
                      <th className={`${thCls} text-right`}>ค่าวัสดุ</th>
                      <th className={`${thCls} text-right`}>ค่าแรง</th>
                      <th className={`${thCls} text-right`}>รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MAJORS.flatMap((major, mi) => {
                      const list = rows.filter((r) => r.major === major.key);
                      const mMat = sumOf(list, "material");
                      const mLab = sumOf(list, "labor");

                      if (major.key === "arch") {
                        const levels = Array.from(
                          new Set(list.map((r) => r.level))
                        ).sort((a, b) => a.localeCompare(b, "th"));

                        return [
                          <tr
                            key={major.key}
                            className="boq-print-major border-b border-sky-500/20 bg-sky-500/15"
                          >
                            <td className="px-3 py-2.5 text-sm font-semibold text-sky-100">
                              {mi + 1}
                            </td>
                            <td
                              className="px-3 py-2.5 text-sm font-semibold text-sky-50"
                              colSpan={4}
                            >
                              {major.name}
                            </td>
                          </tr>,
                          levels.length === 0 ? (
                            <tr key={major.key + "-empty"}>
                              <td />
                              <td
                                className="px-3 py-3 text-sm text-slate-500"
                                colSpan={4}
                              >
                                ยังไม่มีรายการ
                              </td>
                            </tr>
                          ) : null,
                          ...levels.flatMap((level, li) => {
                            const levelRows = list.filter(
                              (r) => r.level === level
                            );
                            const groupsPresent = ARCH_GROUP_ORDER.filter((g) =>
                              levelRows.some((r) => r.group === g)
                            );
                            const extra = Array.from(
                              new Set(
                                levelRows
                                  .map((r) => r.group)
                                  .filter(
                                    (g) => !ARCH_GROUP_ORDER.includes(g)
                                  )
                              )
                            ).sort((a, b) => a.localeCompare(b, "th"));
                            const groups = [...groupsPresent, ...extra];
                            const lMat = sumOf(levelRows, "material");
                            const lLab = sumOf(levelRows, "labor");

                            return [
                              <tr
                                key={`sum-arch-lv-${level}`}
                                className="boq-print-group border-b border-slate-800 bg-slate-800/60"
                              >
                                <td className="px-3 py-2 text-xs font-medium text-slate-300">
                                  {mi + 1}.{li + 1}
                                </td>
                                <td
                                  className="px-3 py-2 text-xs font-semibold text-white"
                                  colSpan={4}
                                >
                                  ชั้น: {level}
                                </td>
                              </tr>,
                              ...groups.map((group, gi) => {
                                const glist = levelRows.filter(
                                  (r) => r.group === group
                                );
                                const gMat = sumOf(glist, "material");
                                const gLab = sumOf(glist, "labor");
                                return (
                                  <tr
                                    key={`sum-arch-${level}-${group}`}
                                    className="boq-print-item border-b border-slate-800/50 hover:bg-slate-800/30"
                                  >
                                    <td className="px-3 py-2 text-xs text-slate-500">
                                      {mi + 1}.{li + 1}.{gi + 1}
                                    </td>
                                    <td className="px-3 py-2 pl-6 text-sm text-slate-200">
                                      {group}
                                    </td>
                                    <td className={moneyCls}>{money(gMat)}</td>
                                    <td className={moneyCls}>{money(gLab)}</td>
                                    <td className={moneyCls}>
                                      {money(gMat + gLab)}
                                    </td>
                                  </tr>
                                );
                              }),
                              <tr
                                key={`sum-arch-lv-${level}-t`}
                                className="boq-print-total border-b border-emerald-500/20 bg-emerald-500/10"
                              >
                                <td
                                  className="px-3 py-2 text-xs font-semibold text-emerald-100"
                                  colSpan={2}
                                >
                                  TOTAL ชั้น {level}
                                </td>
                                <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums text-emerald-100">
                                  {money(lMat)}
                                </td>
                                <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums text-emerald-100">
                                  {money(lLab)}
                                </td>
                                <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums text-emerald-50">
                                  {money(lMat + lLab)}
                                </td>
                              </tr>,
                            ];
                          }),
                          <tr
                            key={major.key + "-total"}
                            className="boq-print-grand border-b border-emerald-500/30 bg-emerald-600/20"
                          >
                            <td
                              className="px-3 py-2.5 text-sm font-bold text-emerald-50"
                              colSpan={2}
                            >
                              TOTAL {major.name}
                            </td>
                            <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-emerald-50">
                              {money(mMat)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-emerald-50">
                              {money(mLab)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-white">
                              {money(mMat + mLab)}
                            </td>
                          </tr>,
                        ];
                      }

                      const groups = sortGroups(list, major.key);
                      return [
                        <tr
                          key={major.key}
                          className="boq-print-major border-b border-sky-500/20 bg-sky-500/15"
                        >
                          <td className="px-3 py-2.5 text-sm font-semibold text-sky-100">
                            {mi + 1}
                          </td>
                          <td
                            className="px-3 py-2.5 text-sm font-semibold text-sky-50"
                            colSpan={4}
                          >
                            {major.name}
                          </td>
                        </tr>,
                        groups.length === 0 ? (
                          <tr key={major.key + "-empty"}>
                            <td />
                            <td
                              className="px-3 py-3 text-sm text-slate-500"
                              colSpan={4}
                            >
                              ยังไม่มีรายการ
                            </td>
                          </tr>
                        ) : null,
                        ...groups.map((g, gi) => {
                          const [level, group] = g.split("|||");
                          const glist = list.filter(
                            (r) => r.level === level && r.group === group
                          );
                          const gMat = sumOf(glist, "material");
                          const gLab = sumOf(glist, "labor");
                          return (
                            <tr
                              key={major.key + "-" + g}
                              className="boq-print-group border-b border-slate-800/50 hover:bg-slate-800/30"
                            >
                              <td className="px-3 py-2 text-xs text-slate-500">
                                {mi + 1}.{gi + 1}
                              </td>
                              <td className="px-3 py-2 text-sm text-slate-200">
                                {level} · {group}
                              </td>
                              <td className={moneyCls}>{money(gMat)}</td>
                              <td className={moneyCls}>{money(gLab)}</td>
                              <td className={moneyCls}>
                                {money(gMat + gLab)}
                              </td>
                            </tr>
                          );
                        }),
                        <tr
                          key={major.key + "-total"}
                          className="boq-print-grand border-b border-emerald-500/30 bg-emerald-600/20"
                        >
                          <td
                            className="px-3 py-2.5 text-sm font-bold text-emerald-50"
                            colSpan={2}
                          >
                            TOTAL {major.name}
                          </td>
                          <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-emerald-50">
                            {money(mMat)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-emerald-50">
                            {money(mLab)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-white">
                            {money(mMat + mLab)}
                          </td>
                        </tr>,
                      ];
                    })}
                    <tr className="boq-print-total border-t border-slate-700">
                      <td
                        className="px-3 py-2.5 text-sm font-medium text-slate-300"
                        colSpan={2}
                      >
                        รวมมูลค่า ค่าวัสดุ และ ค่าแรง
                      </td>
                      <td className={moneyCls}>{money(mat)}</td>
                      <td className={moneyCls}>{money(lab)}</td>
                      <td className={moneyCls}>{money(base)}</td>
                    </tr>
                    <tr className="boq-print-sub border-b border-slate-800/60">
                      <td className="px-3 py-2 text-sm text-slate-400" colSpan={2}>
                        ค่าดำเนินการ {ohPct}%
                      </td>
                      <td className={moneyCls}>{money(ohMat)}</td>
                      <td className={moneyCls}>{money(ohLab)}</td>
                      <td className={moneyCls}>{money(ohMat + ohLab)}</td>
                    </tr>
                    <tr className="boq-print-sub border-b border-slate-800/60">
                      <td className="px-3 py-2 text-sm text-slate-400" colSpan={2}>
                        ภาษี {vatPct}%
                      </td>
                      <td className={moneyCls}>{money(vatMat)}</td>
                      <td className={moneyCls}>{money(vatLab)}</td>
                      <td className={moneyCls}>{money(vatMat + vatLab)}</td>
                    </tr>
                    <tr className="boq-print-sub border-b border-slate-800/60">
                      <td className="px-3 py-2 text-sm text-slate-400" colSpan={2}>
                        ส่วนลด
                      </td>
                      <td />
                      <td />
                      <td className={moneyCls}>{money(discount)}</td>
                    </tr>
                    <tr className="boq-print-grand bg-gradient-to-r from-amber-500/20 to-amber-500/5">
                      <td
                        className="px-3 py-3 text-sm font-bold text-amber-50"
                        colSpan={2}
                      >
                        รวมมูลค่าก่อสร้าง
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-bold tabular-nums text-amber-50">
                        {money(grandMat)}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-bold tabular-nums text-amber-50">
                        {money(grandLab)}
                      </td>
                      <td className="px-3 py-3 text-right text-base font-bold tabular-nums text-white">
                        {money(grand)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <table className="w-full min-w-[980px] border-collapse text-sm print:min-w-0 print:text-[9px]">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/80 text-left">
                      <th className={thCls}>ลำดับ</th>
                      <th className={thCls}>รายการ</th>
                      <th className={`${thCls} text-right`}>จำนวน</th>
                      <th className={thCls}>หน่วย</th>
                      <th className={`${thCls} text-right`}>วัสดุ/หน่วย</th>
                      <th className={`${thCls} text-right`}>รวมวัสดุ</th>
                      <th className={`${thCls} text-right`}>แรง/หน่วย</th>
                      <th className={`${thCls} text-right`}>รวมแรง</th>
                      <th className={`${thCls} text-right`}>รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MAJORS.flatMap((major) => {
                      const list = rows.filter((r) => r.major === major.key);

                      const renderItemRows = (
                        items: DisplayRow[],
                        keyPrefix: string
                      ) =>
                        items.map((r, i) => {
                          const materialAmount =
                            Number(r.material_amount) || 0;
                          const laborAmount = Number(r.labor_amount) || 0;
                          const total = materialAmount + laborAmount;
                          if ((Number(r.quantity) || 0) === 0 && total === 0)
                            return null;
                          return (
                            <tr
                              key={`${keyPrefix}-item-${i}`}
                              className="boq-print-item border-b border-slate-800/40 hover:bg-slate-800/25"
                            >
                              <td className="px-3 py-2 text-xs text-slate-500">
                                {i + 1}
                              </td>
                              <td className="px-3 py-2">
                                <div className="text-sm text-slate-100">
                                  {r.item_name}
                                </div>
                                {r.item_code && (
                                  <div className="text-[11px] text-slate-500">
                                    {r.item_code}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right text-sm tabular-nums text-slate-200">
                                {(Number(r.quantity) || 0).toLocaleString(
                                  "th-TH",
                                  { maximumFractionDigits: 3 }
                                )}
                              </td>
                              <td className="px-3 py-2 text-sm text-slate-400">
                                {r.unit}
                              </td>
                              <td className="px-3 py-2 text-right text-sm tabular-nums text-slate-400">
                                {r.material_unit_price > 0
                                  ? money(r.material_unit_price)
                                  : "—"}
                              </td>
                              <td className="px-3 py-2 text-right text-sm tabular-nums text-slate-100">
                                {materialAmount > 0
                                  ? money(materialAmount)
                                  : "—"}
                              </td>
                              <td className="px-3 py-2 text-right text-sm tabular-nums text-slate-400">
                                {r.labor_unit_price > 0
                                  ? money(r.labor_unit_price)
                                  : "—"}
                              </td>
                              <td className="px-3 py-2 text-right text-sm tabular-nums text-slate-100">
                                {laborAmount > 0 ? money(laborAmount) : "—"}
                              </td>
                              <td className="px-3 py-2 text-right text-sm font-medium tabular-nums text-white">
                                {money(total)}
                              </td>
                            </tr>
                          );
                        });

                      const totalRow = (
                        key: string,
                        label: string,
                        items: DisplayRow[],
                        variant: "sub" | "group" | "level" | "major"
                      ) => {
                        const gMat = sumOf(items, "material");
                        const gLab = sumOf(items, "labor");
                        const styles =
                          variant === "major"
                            ? "boq-print-grand border-b border-emerald-500/30 bg-emerald-600/25 text-emerald-50"
                            : variant === "level"
                              ? "boq-print-total border-b border-emerald-500/20 bg-emerald-500/15 text-emerald-100"
                              : variant === "group"
                                ? "boq-print-total border-b border-slate-700 bg-slate-800/80 text-slate-100"
                                : "boq-print-total border-b border-slate-800/80 bg-slate-900/90 text-slate-300";
                        return (
                          <tr key={key} className={styles}>
                            <td
                              className="px-3 py-2 text-xs font-semibold"
                              colSpan={5}
                            >
                              {label}
                            </td>
                            <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums">
                              {money(gMat)}
                            </td>
                            <td />
                            <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums">
                              {money(gLab)}
                            </td>
                            <td className="px-3 py-2 text-right text-sm font-bold tabular-nums text-white">
                              {money(gMat + gLab)}
                            </td>
                          </tr>
                        );
                      };

                      if (major.key !== "arch") {
                        const groups = sortGroups(list, major.key);
                        return [
                          <tr
                            key={major.key}
                            className="boq-print-major border-b border-sky-500/20 bg-sky-500/15"
                          >
                            <td
                              className="px-3 py-2.5 text-sm font-semibold text-sky-50"
                              colSpan={9}
                            >
                              {major.name}
                            </td>
                          </tr>,
                          groups.length === 0 ? (
                            <tr key={major.key + "-empty"}>
                              <td
                                className="px-3 py-3 text-sm text-slate-500"
                                colSpan={9}
                              >
                                ยังไม่มีรายการ
                              </td>
                            </tr>
                          ) : null,
                          ...groups.flatMap((g) => {
                            const [level, group] = g.split("|||");
                            const glist = list.filter(
                              (r) => r.level === level && r.group === group
                            );
                            return [
                              <tr
                                key={major.key + "-" + g}
                                className="boq-print-group border-b border-slate-700 bg-slate-800/50"
                              >
                                <td
                                  className="px-3 py-2 text-xs font-semibold text-white"
                                  colSpan={9}
                                >
                                  {level} · {group}
                                </td>
                              </tr>,
                              ...renderItemRows(
                                glist,
                                `${major.key}-${g}`
                              ),
                              totalRow(
                                major.key + g + "-total",
                                `TOTAL ${group}`,
                                glist,
                                "group"
                              ),
                            ];
                          }),
                        ];
                      }

                      const levels = Array.from(
                        new Set(list.map((r) => r.level))
                      ).sort((a, b) => a.localeCompare(b, "th"));

                      return [
                        <tr
                          key={major.key}
                          className="boq-print-major border-b border-sky-500/20 bg-sky-500/15"
                        >
                          <td
                            className="px-3 py-2.5 text-sm font-semibold text-sky-50"
                            colSpan={9}
                          >
                            {major.name}
                          </td>
                        </tr>,
                        levels.length === 0 ? (
                          <tr key={major.key + "-empty"}>
                            <td
                              className="px-3 py-3 text-sm text-slate-500"
                              colSpan={9}
                            >
                              ยังไม่มีรายการ
                            </td>
                          </tr>
                        ) : null,
                        ...levels.flatMap((level) => {
                          const levelRows = list.filter(
                            (r) => r.level === level
                          );
                          const groupsPresent = ARCH_GROUP_ORDER.filter((g) =>
                            levelRows.some((r) => r.group === g)
                          );
                          const extraGroups = Array.from(
                            new Set(
                              levelRows
                                .map((r) => r.group)
                                .filter((g) => !ARCH_GROUP_ORDER.includes(g))
                            )
                          ).sort((a, b) => a.localeCompare(b, "th"));
                          const groups = [...groupsPresent, ...extraGroups];

                          return [
                            <tr
                              key={`arch-lv-${level}`}
                              className="boq-print-group border-b border-slate-700 bg-slate-800/70"
                            >
                              <td
                                className="px-3 py-2 text-xs font-semibold text-white"
                                colSpan={9}
                              >
                                ชั้น: {level}
                              </td>
                            </tr>,
                            ...groups.flatMap((group) => {
                              const gRows = levelRows.filter(
                                (r) => r.group === group
                              );
                              if (gRows.length === 0) return [];

                              const useSubs =
                                group === "ประตู & หน้าต่าง" ||
                                group === "ผนัง" ||
                                group === "พื้น" ||
                                group === "ฝ้าเพดาน" ||
                                group === "บันไดสถาปัตย์";
                              const subOrder =
                                group === "ผนัง"
                                  ? WALL_SUBGROUP_ORDER
                                  : group === "พื้น"
                                    ? ["พื้น", "บัวพื้น", "อื่น ๆ"]
                                    : group === "ฝ้าเพดาน"
                                      ? ["ฝ้า", "บัวฝ้า", "โครงฝ้า", "อื่น ๆ"]
                                      : group === "บันไดสถาปัตย์"
                                        ? [
                                            "ลูกนอน",
                                            "ลูกตั้ง",
                                            "ผิวชานพัก",
                                            "จมูกบันได",
                                            "ราวบันได",
                                            "บัวข้างบันได",
                                            "อื่น ๆ",
                                          ]
                                        : ARCH_SUBGROUP_ORDER;

                              if (useSubs) {
                                const subs = subOrder.filter((s) =>
                                  gRows.some(
                                    (r) => (r.subgroup || "อื่น ๆ") === s
                                  )
                                );
                                const extraSubs = Array.from(
                                  new Set(
                                    gRows
                                      .map((r) => r.subgroup || "อื่น ๆ")
                                      .filter((s) => !subOrder.includes(s))
                                  )
                                );
                                const allSubs = [...subs, ...extraSubs];
                                return [
                                  <tr
                                    key={`arch-${level}-${group}`}
                                    className="boq-print-group border-b border-slate-700/80 bg-slate-800/40"
                                  >
                                    <td
                                      className="px-3 py-2 text-xs font-semibold text-sky-100"
                                      colSpan={9}
                                    >
                                      {group}
                                    </td>
                                  </tr>,
                                  ...allSubs.flatMap((sub) => {
                                    const sRows = gRows.filter(
                                      (r) =>
                                        (r.subgroup || "อื่น ๆ") === sub
                                    );
                                    return [
                                      <tr
                                        key={`arch-${level}-${group}-${sub}-h`}
                                        className="boq-print-sub border-b border-slate-800/60 bg-slate-950/40"
                                      >
                                        <td
                                          className="px-3 py-1.5 pl-6 text-[11px] font-medium text-slate-300"
                                          colSpan={9}
                                        >
                                          — {sub}
                                        </td>
                                      </tr>,
                                      ...renderItemRows(
                                        sRows,
                                        `arch-${level}-${group}-${sub}`
                                      ),
                                      totalRow(
                                        `arch-${level}-${group}-${sub}-t`,
                                        `TOTAL ${sub}`,
                                        sRows,
                                        "sub"
                                      ),
                                    ];
                                  }),
                                  totalRow(
                                    `arch-${level}-${group}-t`,
                                    `TOTAL ${group}`,
                                    gRows,
                                    "group"
                                  ),
                                ];
                              }

                              return [
                                <tr
                                  key={`arch-${level}-${group}`}
                                  className="boq-print-group border-b border-slate-700/80 bg-slate-800/40"
                                >
                                  <td
                                    className="px-3 py-2 text-xs font-semibold text-sky-100"
                                    colSpan={9}
                                  >
                                    {group}
                                  </td>
                                </tr>,
                                ...renderItemRows(
                                  gRows,
                                  `arch-${level}-${group}`
                                ),
                                totalRow(
                                  `arch-${level}-${group}-t`,
                                  `TOTAL ${group}`,
                                  gRows,
                                  "group"
                                ),
                              ];
                            }),
                            totalRow(
                              `arch-${level}-total`,
                              `TOTAL ชั้น ${level}`,
                              levelRows,
                              "level"
                            ),
                          ];
                        }),
                        totalRow(
                          "arch-grand",
                          `TOTAL ${major.name}`,
                          list,
                          "major"
                        ),
                      ];
                    })}
                  </tbody>
                </table>
              )}
          </div>
        </section>
      </main>
    </div>
  );
}
