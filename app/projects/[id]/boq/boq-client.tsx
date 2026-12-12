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
];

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
        "name, client_name, site_address, prepared_by, estimate_date, overhead_percent, vat_percent, discount_amount"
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
        .from("master_items")
        .select(
          "id, code, name, unit, unit_price, item_type, standard_length, unit_weight"
        )
        .eq("is_active", true),
    ]);

    if (entryError) {
      alert("อ่าน BOQ ไม่สำเร็จ: " + entryError.message);
    }

    const masterMap = new Map<string, MasterLite>(
      (masterItems || []).map((m) => [m.id, m as MasterLite])
    );

    const map = new Map<string, ItemRow>();

    const addRow = (
      r: Record<string, unknown>,
      major: string,
      group: string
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
      const key = `${major}|${level}|${group}|${itemId || itemName}|${unit}|${itemType}`;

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
      major = "roof"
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
        },
        major,
        group
      );
    };

    for (const r of boqEntries || []) {
      addRow(
        r as Record<string, unknown>,
        String((r as { major?: string }).major || "structure"),
        String((r as { group_name?: string }).group_name || "อื่นๆ")
      );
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

    const groupMap = new Map<string, DisplayRow>();

    for (const r of map.values()) {
      const key = `${r.major}|${r.level}|${r.group}|${(r.item_name || "")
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
      const ia = GROUP_ORDER.indexOf(a.group);
      const ib = GROUP_ORDER.indexOf(b.group);
      if (ia !== -1 || ib !== -1) {
        const d = (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        if (d !== 0) return d;
      }
      const gp = a.group.localeCompare(b.group, "th");
      if (gp !== 0) return gp;
      return (a.item_name || "").localeCompare(b.item_name || "", "th");
    });

    setRows(merged);
    setLoading(false);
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

  const sortGroups = (list: DisplayRow[]) =>
    Array.from(new Set(list.map((r) => `${r.level}|||${r.group}`))).sort(
      (a, b) => {
        const [la, ga] = a.split("|||");
        const [lb, gb] = b.split("|||");
        const lv = la.localeCompare(lb, "th");
        if (lv !== 0) return lv;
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex print:block print:bg-white">
      <div className="print:hidden" />
      <div className="flex-1 min-w-0 print:w-full">
        <header className="bg-white border-b sticky top-0 z-10 print:hidden">
          <div className="max-w-5xl mx-auto px-4 py-3 pl-16 lg:pl-4 flex justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-slate-800">BOQ รวม</h1>
              <p className="text-xs text-slate-400">{projectName}</p>
            </div>
            <Button size="sm" onClick={() => window.print()}>
              ปริ้น / PDF
            </Button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 py-6 space-y-4 print:max-w-none print:px-0 print:py-0">
          <Card className="print:shadow-none print:border-0">
            <CardHeader className="print:hidden">
              <CardTitle className="text-base">หัวกระดาษเสนอราคา</CardTitle>
              <CardDescription>
                ใช้ร่วมทุกหน้าที่ปริ้นของโปรเจกต์นี้
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="hidden print:block text-center space-y-1 mb-4">
                <h1 className="text-lg font-semibold">รายการประมาณราคา BOQ</h1>
                <p>โครงการ: {projectName || "-"}</p>
                <p>ลูกค้า: {clientName || "-"}</p>
                <p>สถานที่: {siteAddress || "-"}</p>
                <p>
                  ผู้เสนอราคา: {preparedBy || "-"} · วันที่:{" "}
                  {estimateDate || "-"}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 print:hidden">
                <div className="space-y-1">
                  <Label>ชื่อลูกค้า</Label>
                  <Input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>สถานที่</Label>
                  <Input
                    value={siteAddress}
                    onChange={(e) => setSiteAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>ผู้เสนอราคา</Label>
                  <Input
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>วันที่</Label>
                  <Input
                    type="date"
                    value={estimateDate}
                    onChange={(e) => setEstimateDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>ค่าดำเนินการ %</Label>
                  <Input
                    value={overheadPercent}
                    onChange={(e) => setOverheadPercent(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>ภาษี %</Label>
                  <Input
                    value={vatPercent}
                    onChange={(e) => setVatPercent(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>ส่วนลด (บาท)</Label>
                  <Input
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                  />
                </div>
              </div>
              <Button
                size="sm"
                className="print:hidden"
                onClick={saveHead}
                disabled={savingHead}
              >
                {savingHead ? "กำลังบันทึก..." : "บันทึกหัวกระดาษ"}
              </Button>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              size="sm"
              variant={view === "summary" ? "default" : "outline"}
              onClick={() => setView("summary")}
            >
              สรุปโครงการ
            </Button>
            <Button
              size="sm"
              variant={view === "detail" ? "default" : "outline"}
              onClick={() => setView("detail")}
            >
              รายละเอียดตามหมวด
            </Button>
            <Button
              size="sm"
              variant={waste ? "outline" : "default"}
              onClick={() => setWaste(false)}
            >
              ไม่เผื่อ
            </Button>
            <Button
              size="sm"
              variant={waste ? "default" : "outline"}
              onClick={() => setWaste(true)}
            >
              เผื่อเสียหาย
            </Button>
          </div>

          <Card className="print:shadow-none print:border-0">
            <CardContent className="pt-4 overflow-x-auto">
              {view === "summary" ? (
                <table className="w-full text-sm min-w-[720px]">
                  <thead>
                    <tr className="border-b bg-slate-100 text-left">
                      <th className="py-2 px-2 w-20">ลำดับ</th>
                      <th className="py-2 px-2">รายการ</th>
                      <th className="py-2 px-2 text-right">ค่าวัสดุ</th>
                      <th className="py-2 px-2 text-right">ค่าแรง</th>
                      <th className="py-2 px-2 text-right">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MAJORS.flatMap((major, mi) => {
                      const list = rows.filter((r) => r.major === major.key);
                      const groups = sortGroups(list);
                      const mMat = sumOf(list, "material");
                      const mLab = sumOf(list, "labor");
                      return [
                        <tr key={major.key} className="bg-blue-100 font-medium">
                          <td className="py-2 px-2">{mi + 1}</td>
                          <td className="py-2 px-2" colSpan={4}>
                            {major.name}
                          </td>
                        </tr>,
                        groups.length === 0 ? (
                          <tr key={major.key + "-empty"}>
                            <td />
                            <td className="py-2 px-2 text-slate-400" colSpan={4}>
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
                            <tr key={major.key + "-" + g}>
                              <td className="py-2 px-2">
                                {mi + 1}.{gi + 1}
                              </td>
                              <td className="py-2 px-2">
                                {level} · {group}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {money(gMat)}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {money(gLab)}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {money(gMat + gLab)}
                              </td>
                            </tr>
                          );
                        }),
                        <tr
                          key={major.key + "-total"}
                          className="bg-green-100 font-medium"
                        >
                          <td className="py-2 px-2" colSpan={2}>
                            TOTAL {major.name}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {money(mMat)}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {money(mLab)}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {money(mMat + mLab)}
                          </td>
                        </tr>,
                      ];
                    })}
                    <tr className="font-medium border-t">
                      <td className="py-2 px-2" colSpan={2}>
                        รวมมูลค่า ค่าวัสดุ และ ค่าแรง
                      </td>
                      <td className="py-2 px-2 text-right">{money(mat)}</td>
                      <td className="py-2 px-2 text-right">{money(lab)}</td>
                      <td className="py-2 px-2 text-right">{money(base)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2" colSpan={2}>
                        ค่าดำเนินการ {ohPct}%
                      </td>
                      <td className="py-2 px-2 text-right">{money(ohMat)}</td>
                      <td className="py-2 px-2 text-right">{money(ohLab)}</td>
                      <td className="py-2 px-2 text-right">
                        {money(ohMat + ohLab)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2" colSpan={2}>
                        ภาษี {vatPct}%
                      </td>
                      <td className="py-2 px-2 text-right">{money(vatMat)}</td>
                      <td className="py-2 px-2 text-right">{money(vatLab)}</td>
                      <td className="py-2 px-2 text-right">
                        {money(vatMat + vatLab)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2" colSpan={2}>
                        ส่วนลด
                      </td>
                      <td />
                      <td />
                      <td className="py-2 px-2 text-right">
                        {money(discount)}
                      </td>
                    </tr>
                    <tr className="font-semibold bg-amber-50">
                      <td className="py-2 px-2" colSpan={2}>
                        รวมมูลค่าก่อสร้าง
                      </td>
                      <td className="py-2 px-2 text-right">
                        {money(grandMat)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        {money(grandLab)}
                      </td>
                      <td className="py-2 px-2 text-right">{money(grand)}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-sm min-w-[980px]">
                  <thead>
                    <tr className="border-b bg-slate-100 text-left">
                      <th className="py-2 px-2">ลำดับ</th>
                      <th className="py-2 px-2">รายการ</th>
                      <th className="py-2 px-2 text-right">จำนวน</th>
                      <th className="py-2 px-2">หน่วย</th>
                      <th className="py-2 px-2 text-right">วัสดุ/หน่วย</th>
                      <th className="py-2 px-2 text-right">รวมวัสดุ</th>
                      <th className="py-2 px-2 text-right">แรง/หน่วย</th>
                      <th className="py-2 px-2 text-right">รวมแรง</th>
                      <th className="py-2 px-2 text-right">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MAJORS.flatMap((major) => {
                      const list = rows.filter((r) => r.major === major.key);
                      const groups = sortGroups(list);
                      return [
                        <tr key={major.key} className="bg-blue-100 font-medium">
                          <td className="py-2 px-2" colSpan={9}>
                            {major.name}
                          </td>
                        </tr>,
                        groups.length === 0 ? (
                          <tr key={major.key + "-empty"}>
                            <td
                              className="py-2 px-2 text-slate-400"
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
                          const gMat = sumOf(glist, "material");
                          const gLab = sumOf(glist, "labor");
                          return [
                            <tr
                              key={major.key + "-" + g}
                              className="bg-amber-50 font-medium"
                            >
                              <td className="py-2 px-2" colSpan={9}>
                                {level} · {group}
                              </td>
                            </tr>,
                            ...glist.map((r, i) => {
                              const materialAmount =
                                Number(r.material_amount) || 0;
                              const laborAmount = Number(r.labor_amount) || 0;
                              const total = materialAmount + laborAmount;
                              if (
                                (Number(r.quantity) || 0) === 0 &&
                                total === 0
                              )
                                return null;
                              return (
                                <tr
                                  key={`${major.key}-${g}-${i}`}
                                  className="border-b border-slate-100"
                                >
                                  <td className="py-2 px-2">{i + 1}</td>
                                  <td className="py-2 px-2">
                                    <div>{r.item_name}</div>
                                    {r.item_code && (
                                      <div className="text-xs text-slate-400">
                                        {r.item_code}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {(Number(r.quantity) || 0).toLocaleString(
                                      "th-TH",
                                      { maximumFractionDigits: 3 }
                                    )}
                                  </td>
                                  <td className="py-2 px-2">{r.unit}</td>
                                  <td className="py-2 px-2 text-right">
                                    {r.material_unit_price > 0
                                      ? money(r.material_unit_price)
                                      : "-"}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {materialAmount > 0
                                      ? money(materialAmount)
                                      : "-"}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {r.labor_unit_price > 0
                                      ? money(r.labor_unit_price)
                                      : "-"}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {laborAmount > 0
                                      ? money(laborAmount)
                                      : "-"}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {money(total)}
                                  </td>
                                </tr>
                              );
                            }),
                            <tr
                              key={major.key + g + "-total"}
                              className="bg-green-50 font-medium"
                            >
                              <td className="py-2 px-2" colSpan={5}>
                                TOTAL {group}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {money(gMat)}
                              </td>
                              <td />
                              <td className="py-2 px-2 text-right">
                                {money(gLab)}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {money(gMat + gLab)}
                              </td>
                            </tr>,
                          ];
                        }),
                      ];
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
