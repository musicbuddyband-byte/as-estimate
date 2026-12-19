"use client";

import { useMemo, useState } from "react";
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
import type { MasterItem } from "./RoofMaterialsCard";

// ===================== Types =====================

export type FrameLine = {
  id: string;
  key:
    | "truss_pkg" // โครงทรัสจากมาตรฐาน (ชุด/ม.)
    | "ase" // อะเส
    | "khue" // ขื่อ
    | "sao_dang" // เสาดั้ง
    | "ok_kai" // อกไก่
    | "hip_rafter" // ตะเข้ / จันทันเอก
    | "common_rafter" // จันทันรอง
    | "pae" // แป
    | "plate" // แผ่นเพลท
    | "valley" // ตะเข้ราง
    | "custom";
  label: string;
  enabled: boolean;

  mat_id: string;
  lab_id: string;

  /** โหมดคำนวณ */
  unit_mode: "piece" | "m" | "set";

  /** ระยะห่าง / จำนวนต่อช่วง (ม. หรือ ชิ้น) */
  param: string;
  /** ค่าเผื่อ */
  waste: string;

  /** ความยาวต่อเส้น (ม.) — ใช้เมื่อ length_auto = false */
  length_m: string;
  /** ใช้ความยาวจาก geometry อัตโนมัติ */
  length_auto: boolean;

  /** จำนวนเส้น / ชิ้น ตรง ๆ (เมื่อไม่ auto) */
  qty_direct: string;

  is_custom?: boolean;
  custom_name?: string;

  /** จำนวนที่ผู้ใช้แก้เองในหน้าสรุป — ว่าง = ใช้ค่าจากสูตร */
  qty_override?: string;
};

type Props = {
  masterItems: MasterItem[];
  /** ความยาวสัน (ม.) */
  ridgeLen: number;
  /** ความยาวตะเข้/จันทันเอก (ม.) */
  hipLen: number;
  /** ความยาวเชิงชาย (ม.) */
  eavesLen: number;
  /** ความยาวตะเข้รางรวม (ม.) */
  valleyLen: number;
  /** พื้นที่ลาด (ตร.ม.) */
  slopeArea: number;
  /** มุมเอียง (องศา) */
  pitchDeg: number;
  /** กว้างรวมโดยประมาณ — ใช้จากส่วนแรก */
  width_m: number;
  /** ยาวรวมโดยประมาณ */
  length_m: number;
  /** มิติผนังอาคารหลัก (ม.) — ใช้กับอะเส/ขื่อ */
  wallWidth_m: string;
  wallLength_m: string;
  onWallChange: (patch: { wallWidth_m?: string; wallLength_m?: string }) => void;
  value: FrameLine[];
  onChange: (lines: FrameLine[]) => void;
};

// ===================== Defaults =====================

export function createDefaultFrameLines(): FrameLine[] {
  return [
    {
      id: "ase",
      key: "ase",
      label: "อะเส",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "",
      waste: "1.05",
      length_m: "",
      length_auto: true, // เส้นรอบรูปมิติผนัง = 2*(Ww+Wl)
      qty_direct: "",
    },
    {
      id: "khue",
      key: "khue",
      label: "ขื่อ",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "1", // จำนวนจุด
      waste: "1.05",
      length_m: "",
      length_auto: true, // ความยาวต่อจุด ≈ ด้านกว้าง
      qty_direct: "",
    },
    {
      id: "sao_dang",
      key: "sao_dang",
      label: "เสาดั้ง",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "1", // จำนวนจุด
      waste: "1.05",
      length_m: "",
      length_auto: true, // ความสูงต่อจุด ≈ (w/2)*tanθ
      qty_direct: "",
    },
    {
      id: "ok_kai",
      key: "ok_kai",
      label: "อกไก่",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "",
      waste: "1.05",
      length_m: "",
      length_auto: true, // = ความยาวสัน
      qty_direct: "",
    },
    {
      id: "hip_rafter",
      key: "hip_rafter",
      label: "ตะเข้ / จันทันเอก",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "",
      waste: "1.05",
      length_m: "",
      length_auto: true, // = hipLen
      qty_direct: "",
    },
    {
      id: "valley",
      key: "valley",
      label: "ตะเข้ราง",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "",
      waste: "1.05",
      length_m: "",
      length_auto: true, // = valleyLen รวมจากส่วนหลังคา
      qty_direct: "",
    },
    {
      id: "common_rafter",
      key: "common_rafter",
      label: "จันทันรอง",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      // ระยะห่าง @ ม. — อ้างอิง: @1.00 ม. ใช้ 0.19 ท่อน/ตร.ม. (หารเหล็ก 6 ม. แล้ว)
      param: "1.00",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "pae",
      key: "pae",
      label: "แป",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      // ระยะห่าง @ ม. — อ้างอิง: @0.30 ม. ใช้ 0.58 ท่อน/ตร.ม. (หารเหล็ก 6 ม. แล้ว)
      param: "0.30",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "plate",
      key: "plate",
      label: "แผ่นเพลท",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "0", // จำนวนชิ้น (กรอกตรง)
      waste: "1.05",
      length_m: "",
      length_auto: false,
      qty_direct: "0",
    },
  ];
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function toNum(v: string | number, fb = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fb;
}

// ===================== Component =====================

export default function RoofFrameCard({
  masterItems,
  ridgeLen,
  hipLen,
  eavesLen,
  valleyLen,
  slopeArea,
  pitchDeg,
  width_m,
  length_m,
  wallWidth_m,
  wallLength_m,
  onWallChange,
  value,
  onChange,
}: Props) {
  const lines = value?.length ? value : [];
  /**
   * วัสดุ: material หรือไม่ระบุประเภท · ค่าแรง: labor เท่านั้น
   * แบบเดียวกับ footing-client
   */
  const filterItems = (type: "material" | "labor") =>
    masterItems.filter((i) => {
      const t = (i.item_type || "").trim().toLowerCase();
      if (type === "labor") return t === "labor";
      return t !== "labor";
    });

  const toItems = (list: MasterItem[]) =>
    list.map((i) => ({
      id: i.id,
      name: i.short_name ? `${i.short_name} — ${i.name}` : i.name,
      code: i.code ?? undefined,
      unit: i.unit ?? undefined,
    }));

  const mergePreferred = (preferred: MasterItem[], all: MasterItem[]) => {
    const seen = new Set(preferred.map((x) => x.id));
    return [...preferred, ...all.filter((x) => !seen.has(x.id))];
  };

  const allMat = useMemo(() => filterItems("material"), [masterItems]);
  const allLab = useMemo(() => filterItems("labor"), [masterItems]);

  /** วัสดุโครงทั่วไป: เหล็ก / ไม้ ขึ้นก่อน แล้วตามด้วยทั้งหมด */
  const materials = useMemo(
    () =>
      mergePreferred(
        filterMaster(masterItems, "material", ["เหล็ก", "ไม้", "โครง"]),
        allMat
      ),
    [masterItems, allMat]
  );

  /** ชุดทรัส: ทรัส/truss ขึ้นก่อน แล้วตามด้วยวัสดุทั้งหมด */
  const trussPackages = useMemo(
    () =>
      mergePreferred(
        filterMaster(masterItems, "material", ["ทรัส", "truss", "โครง"]),
        allMat
      ),
    [masterItems, allMat]
  );

  /** ค่าแรงโครง */
  const labors = useMemo(
    () =>
      mergePreferred(
        filterMaster(masterItems, "labor", ["เหล็ก", "ไม้", "โครง", "ทรัส"]),
        allLab
      ),
    [masterItems, allLab]
  );

  const matSelectItems = (list: MasterItem[]) => toItems(list);
  const labSelectItems = toItems(labors);

  const rad = (Math.min(80, Math.max(0, pitchDeg)) * Math.PI) / 180;
  const cos = Math.cos(rad) > 1e-9 ? Math.cos(rad) : 1;
  const tan = Math.tan(rad);

  const w = Math.max(0, width_m);
  const l = Math.max(0, length_m);
  const wallW = Math.max(0, toNum(wallWidth_m));
  const wallL = Math.max(0, toNum(wallLength_m));
  /** เส้นรอบรูปมิติผนังอาคารหลัก */
  const wallPerimeter = 2 * (wallW + wallL);

  // ความยาวจันทัน 1 เส้น (จากชายคาถึงสัน)
  const rafterLen = w > 0 ? w / 2 / cos : 0;
  // ความสูงหลังคา (จากอะเสถึงสัน)
  const rise = (w / 2) * tan;

  const updateLine = (id: string, patch: Partial<FrameLine>) => {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const addCustom = () => {
    const line: FrameLine = {
      id: uid(),
      key: "custom",
      label: "ชิ้นส่วนอื่น",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "1",
      waste: "1.00",
      length_m: "",
      length_auto: false,
      qty_direct: "1",
      is_custom: true,
      custom_name: "",
    };
    onChange([...lines, line]);
  };

  const addTrussPkg = () => {
    const n =
      lines.filter((l) => l.key === "truss_pkg").length + 1;
    const line: FrameLine = {
      id: uid(),
      key: "truss_pkg",
      label: "โครงทรัส (จากมาตรฐาน)",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "set",
      param: "1",
      waste: "1.00",
      length_m: "",
      length_auto: false,
      qty_direct: "",
      is_custom: true, // ให้ลบได้
      custom_name: `ทรัส ${n}`,
    };
    // แทรกก่อนสมาชิกรายชิ้น (ase...) ถ้ามี
    const firstMemberIdx = lines.findIndex(
      (l) => l.key !== "truss_pkg" && l.key !== "custom"
    );
    if (firstMemberIdx < 0) {
      onChange([...lines, line]);
    } else {
      const next = [...lines];
      next.splice(firstMemberIdx, 0, line);
      onChange(next);
    }
  };

  const removeLine = (id: string) => {
    onChange(lines.filter((line) => line.id !== id));
  };

  const trussLines = lines.filter((l) => l.key === "truss_pkg");
  const memberLines = lines.filter((l) => l.key !== "truss_pkg");

  type DisplayUnit = "m" | "bar" | "kg";
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>("bar");

  const getMaster = (matId: string) =>
    masterItems.find((x) => x.id === matId);

  /** ความยาวมาตรฐาน 1 เส้น (ม.) */
  const getStdLen = (matId: string, fallback = 6): number => {
    const v = Number(getMaster(matId)?.standard_length);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };

  /** น้ำหนัก กก./ม. จาก Master */
  const getKgPerM = (matId: string): number => {
    const v = Number(getMaster(matId)?.unit_weight);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };

  /**
   * คำนวณเป็นความยาวรวม (ม.) ก่อน แล้วแปลงเป็น เส้น / กก.
   * - total_m : ความยาวรวมหลังคูณค่าเผื่อ
   * - bars    : จำนวนเส้น = total_m / standard_length
   * - kg      : น้ำหนัก = total_m × unit_weight
   */
  const calcLine = (
    line: FrameLine
  ): {
    total_m: number;
    bars: number;
    kg: number;
    lengthPer: number;
    stdLen: number;
    kgPerM: number;
  } => {
    const waste = Math.max(1, toNum(line.waste, 1));
    const points = Math.max(0, toNum(line.param, 1));
    const stdLen = getStdLen(line.mat_id, 6);
    const kgPerM = getKgPerM(line.mat_id);

    let lengthPer = 0;
    let raw_m = 0; // ความยาวก่อนค่าเผื่อ
    let barsDirect = 0; // กรณีจันทัน/แป ที่ได้อัตราเป็นท่อนอยู่แล้ว
    let useBarsDirect = false;

    switch (line.key) {
      case "truss_pkg": {
        // ชุดจาก Master มาตรฐาน — คิดเป็นจำนวนชุดเท่านั้น (มาตรฐานกำหนดราคา/ชุดมาแล้ว)
        const sets = Math.max(0, toNum(line.param, 1));
        lengthPer = sets;
        raw_m = sets;
        barsDirect = sets;
        useBarsDirect = true;
        break;
      }
      case "ase": {
        // Auto = เส้นรอบรูปมิติผนังอาคารหลักเท่านั้น
        raw_m = line.length_auto ? wallPerimeter : toNum(line.length_m);
        lengthPer = raw_m;
        break;
      }
      case "khue": {
        // ความยาวต่อจุด Auto = ความกว้างมิติผนัง (จากช่องอะเส)
        lengthPer = line.length_auto ? wallW : toNum(line.length_m);
        raw_m = lengthPer * points;
        break;
      }
      case "valley": {
        // รวมความยาวตะเข้รางจากทุกส่วนหลังคา
        raw_m = line.length_auto ? valleyLen : toNum(line.length_m);
        lengthPer = raw_m;
        break;
      }
      case "sao_dang": {
        lengthPer = line.length_auto ? rise : toNum(line.length_m);
        raw_m = lengthPer * points;
        break;
      }
      case "ok_kai": {
        raw_m = line.length_auto ? ridgeLen : toNum(line.length_m);
        lengthPer = raw_m;
        break;
      }
      case "hip_rafter": {
        raw_m = line.length_auto ? hipLen : toNum(line.length_m);
        lengthPer = raw_m;
        break;
      }
      case "common_rafter": {
        // อ้างอิง @1.00 ม. → 0.19 ท่อน/ตร.ม. (÷6 ม. แล้ว)
        const spacing = Math.max(0.01, toNum(line.param, 1.0));
        const rate = 0.19 * (1.0 / spacing); // ท่อน/ตร.ม.
        lengthPer = line.length_auto ? rafterLen : toNum(line.length_m);
        barsDirect = rate * slopeArea; // ท่อน ก่อนค่าเผื่อ
        useBarsDirect = true;
        raw_m = barsDirect * stdLen; // แปลงกลับเป็นเมตร
        break;
      }
      case "pae": {
        // อ้างอิง @0.30 ม. → 0.58 ท่อน/ตร.ม. (÷6 ม. แล้ว)
        const spacing = Math.max(0.01, toNum(line.param, 0.3));
        const rate = 0.58 * (0.3 / spacing);
        lengthPer = line.length_auto ? l : toNum(line.length_m);
        barsDirect = rate * slopeArea;
        useBarsDirect = true;
        raw_m = barsDirect * stdLen;
        break;
      }
      case "plate": {
        // แผ่นเพลท นับชิ้น ไม่ใช่เหล็กยาว
        const n = toNum(line.qty_direct || line.param);
        return {
          total_m: 0,
          bars: n * waste,
          kg: 0,
          lengthPer: 0,
          stdLen,
          kgPerM,
        };
      }
      default: {
        lengthPer = toNum(line.length_m);
        raw_m = toNum(line.qty_direct || line.param, 1) * lengthPer;
      }
    }

    const total_m = raw_m * waste;
    const bars = useBarsDirect
      ? barsDirect * waste
      : stdLen > 0
        ? total_m / stdLen
        : 0;
    const kg = kgPerM > 0 ? total_m * kgPerM : 0;

    return { total_m, bars, kg, lengthPer, stdLen, kgPerM };
  };

  const formatQty = (
    r: {
      total_m: number;
      bars: number;
      kg: number;
    },
    lineKey?: FrameLine["key"]
  ): string => {
    // แผ่นเพลท / ทรัส = นับชิ้นหรือชุด ไม่แปลงเป็น กก. หรือ ม.
    if (lineKey === "plate") {
      return `${r.bars.toFixed(2)} แผ่น`;
    }
    if (lineKey === "truss_pkg") {
      return `${r.bars.toFixed(2)} ชุด`;
    }
    if (displayUnit === "m") return `${r.total_m.toFixed(2)} ม.`;
    if (displayUnit === "kg") {
      return r.kg > 0 ? `${r.kg.toFixed(2)} กก.` : "— กก.";
    }
    return `${r.bars.toFixed(2)} เส้น`;
  };

  // สรุปรวมทั้งการ์ด
  const totals = lines.reduce(
    (acc, line) => {
      if (!line.enabled || line.key === "plate") return acc;
      const r = calcLine(line);
      acc.m += r.total_m;
      acc.bars += r.bars;
      acc.kg += r.kg;
      return acc;
    },
    { m: 0, bars: 0, kg: 0 }
  );

  return (
    <Card className="border-slate-700 bg-slate-900 text-slate-50">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base text-white">โครงหลังคา</CardTitle>
            <CardDescription className="text-slate-400">
              ทรัสจากมาตรฐาน (ชุด/ม.) หรือถอดรายชิ้น · อะเส · จันทัน · แป
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-slate-600 p-0.5 text-xs">
              {(
                [
                  ["bar", "เส้น"],
                  ["m", "เมตร"],
                  ["kg", "กก."],
                ] as const
              ).map(([u, label]) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setDisplayUnit(u)}
                  className={`rounded px-2.5 py-1 transition ${
                    displayUnit === u
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              className="bg-orange-600 text-white hover:bg-orange-500"
              onClick={addTrussPkg}
            >
              + เพิ่มชุดทรัส
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={addCustom}
            >
              + เพิ่มชิ้นส่วน
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* มิติผนังอาคารหลัก — ใช้กับอะเส / ขื่อ */}
        <div className="rounded-lg border border-slate-600 bg-slate-800/80 p-3 space-y-2">
          <p className="text-xs font-medium text-slate-300">
            มิติผนังอาคารหลัก
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs text-slate-400">กว้างผนัง (ม.)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={wallWidth_m}
                onChange={(e) => onWallChange({ wallWidth_m: e.target.value })}
                className="border-slate-600 bg-slate-900 text-slate-100"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-400">ยาวผนัง (ม.)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={wallLength_m}
                onChange={(e) => onWallChange({ wallLength_m: e.target.value })}
                className="border-slate-600 bg-slate-900 text-slate-100"
              />
            </div>
            <div className="flex flex-col justify-end">
              <p className="text-xs text-slate-500">เส้นรอบรูป</p>
              <p className="font-medium text-sky-300">
                {wallPerimeter.toFixed(2)} ม.
              </p>
            </div>
            <div className="flex flex-col justify-end">
              <p className="text-xs text-slate-500">ตะเข้รางรวม</p>
              <p className="font-medium text-violet-300">
                {valleyLen.toFixed(2)} ม.
              </p>
            </div>
          </div>
          <p className="text-[11px] leading-snug text-slate-500">
            ใช้เฉพาะอาคารหลัก · อะเส = เส้นรอบรูปมิติผนัง · ขื่อ (auto) =
            ความกว้างผนัง · ไม่รวมส่วนยื่น
          </p>
        </div>

        <div className="rounded-lg border border-orange-700/40 bg-orange-950/30 px-3 py-2 text-[11px] leading-snug text-orange-100/90">
          <p className="font-medium text-orange-200">โครงทรัสจาก Master มาตรฐาน</p>
          <p className="mt-0.5">
            กด <b>+ เพิ่มชุดทรัส</b> ได้หลายชุด (ทรัส 1, ทรัส 2, …) · แต่ละชุดเลือกมาตรฐานคนละตัว
            · กรอก <b>จำนวนชุด</b> · ออกแบบที่หน้ามาตรฐาน (frame · หน่วยชุด) → ส่งออก Master ก่อน
          </p>
          <p className="mt-0.5 text-orange-200/70">
            ชุดครบแล้วปิดสมาชิกรายชิ้นที่ซ้ำได้ · ตอนนี้มี {trussLines.length} ชุดทรัสในโมดูลนี้
          </p>
        </div>

        {/* สรุป geometry ที่ใช้คำนวณ */}
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-600 bg-slate-800/80 px-3 py-2 text-xs sm:grid-cols-4">
          <div>
            <p className="text-slate-500">จันทัน 1 เส้น</p>
            <p className="font-medium text-sky-300">
              {rafterLen.toFixed(2)} ม.
            </p>
          </div>
          <div>
            <p className="text-slate-500">ความสูง (rise)</p>
            <p className="font-medium text-amber-300">{rise.toFixed(2)} ม.</p>
          </div>
          <div>
            <p className="text-slate-500">สัน / อกไก่</p>
            <p className="font-medium text-sky-300">
              {ridgeLen.toFixed(2)} ม.
            </p>
          </div>
          <div>
            <p className="text-slate-500">ตะเข้ / จันทันเอก</p>
            <p className="font-medium text-orange-300">
              {hipLen.toFixed(2)} ม.
            </p>
          </div>
        </div>

        {/* ---- ชุดทรัส ---- */}
        {trussLines.length > 0 && (
          <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-orange-400/90">
            ชุดทรัส ({trussLines.length})
          </p>
        )}
        {trussLines.length === 0 && (
          <div className="rounded-lg border border-dashed border-orange-800/50 px-3 py-4 text-center text-xs text-slate-500">
            ยังไม่มีชุดทรัส — กด <b className="text-orange-300">+ เพิ่มชุดทรัส</b>{" "}
            หากใช้โครงจากมาตรฐาน
          </div>
        )}

        {[...trussLines, ...memberLines].map((line, idx) => {
          const showMemberHeader =
            line.key !== "truss_pkg" &&
            (idx === trussLines.length ||
              (idx > 0 &&
                [...trussLines, ...memberLines][idx - 1]?.key ===
                  "truss_pkg"));
          const result = line.enabled
            ? calcLine(line)
            : {
                total_m: 0,
                bars: 0,
                kg: 0,
                lengthPer: 0,
                stdLen: 0,
                kgPerM: 0,
              };
          const { lengthPer, total_m, bars, kg, stdLen, kgPerM } = result;

          const isTrussPkg = line.key === "truss_pkg";
          const showPoints = line.key === "khue" || line.key === "sao_dang";
          const showSpacing =
            line.key === "common_rafter" || line.key === "pae";
          const showLengthManual =
            !isTrussPkg &&
            (!line.length_auto ||
              line.key === "custom" ||
              line.key === "plate");
          const matList = isTrussPkg ? trussPackages : materials;
          const qtyLabel: string = isTrussPkg
            ? `${bars.toFixed(2)} ชุด`
            : formatQty(result, line.key);

          return (
            <div key={line.id} className="space-y-2">
              {showMemberHeader && (
                <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  สมาชิกรายชิ้น
                </p>
              )}
            <div
              className={`rounded-xl border p-3 transition ${
                isTrussPkg
                  ? line.enabled
                    ? "border-orange-600/60 bg-orange-950/20"
                    : "border-orange-900/40 bg-slate-800/50 opacity-60"
                  : line.enabled
                    ? "border-slate-600 bg-slate-800"
                    : "border-slate-700 bg-slate-800/50 opacity-60"
              }`}
            >
              {/* Header */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={line.enabled}
                    onChange={(e) =>
                      updateLine(line.id, { enabled: e.target.checked })
                    }
                    className="h-4 w-4"
                  />
                  {isTrussPkg || line.is_custom ? (
                    <Input
                      value={
                        isTrussPkg
                          ? line.custom_name || line.label
                          : line.custom_name || ""
                      }
                      onChange={(e) =>
                        updateLine(line.id, {
                          custom_name: e.target.value,
                          ...(isTrussPkg
                            ? { label: e.target.value || "โครงทรัส" }
                            : {}),
                        })
                      }
                      placeholder={
                        isTrussPkg ? "ชื่อชุดทรัส เช่น ทรัสหลัก" : "ชื่อชิ้นส่วน"
                      }
                      className="h-8 w-48 border-slate-600 bg-slate-900 text-slate-100"
                    />
                  ) : (
                    <span>{line.label}</span>
                  )}
                </label>

                <div className="flex items-center gap-2">
                  {line.enabled && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                      ≈ {qtyLabel}
                    </span>
                  )}
                  {(isTrussPkg || line.is_custom) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-red-400 hover:text-red-300"
                      onClick={() => removeLine(line.id)}
                    >
                      ลบ
                    </Button>
                  )}
                </div>
              </div>

              {line.enabled && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">
                  {/* วัสดุ */}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-400">วัสดุ</Label>
                    <MasterSelect
                      items={matSelectItems(matList)}
                      value={line.mat_id}
                      onChange={(id: string) =>
                        updateLine(line.id, { mat_id: id })
                      }
                      placeholder={
                        isTrussPkg
                          ? "— เลือกชุดทรัสจากมาตรฐาน —"
                          : "— เลือกวัสดุ —"
                      }
                    />
                  </div>

                  {/* แรงงาน */}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-400">แรงงาน</Label>
                    <MasterSelect
                      items={labSelectItems}
                      value={line.lab_id}
                      onChange={(id: string) =>
                        updateLine(line.id, { lab_id: id })
                      }
                      placeholder="— เลือกค่าแรง —"
                    />
                  </div>

                  {/* ชุดทรัส — จำนวนชุดเท่านั้น (มาตรฐานกำหนดราคา/ชุดมาแล้ว) */}
                  {isTrussPkg && (
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs text-slate-400">
                        จำนวนชุด
                      </Label>
                      <Input
                        type="number"
                        step="1"
                        min="0"
                        value={line.param}
                        onChange={(e) =>
                          updateLine(line.id, {
                            param: e.target.value,
                            unit_mode: "set",
                          })
                        }
                        className="border-slate-600 bg-slate-900 text-slate-100"
                      />
                      <p className="text-[11px] leading-snug text-slate-500">
                        ใช้หน่วย <b>ชุด</b> ตามที่กำหนดใน Master มาตรฐาน
                        (ราคาต่อชุด) · ไม่คิดเป็นเมตรที่หน้านี้
                      </p>
                    </div>
                  )}

                  {/* จำนวนจุด (ขื่อ / เสาดั้ง) */}
                  {showPoints && (
                    <div className="space-y-1">
                      <Label className="text-xs text-slate-400">
                        จำนวนจุด
                      </Label>
                      <Input
                        type="number"
                        step="1"
                        min="0"
                        value={line.param}
                        onChange={(e) =>
                          updateLine(line.id, { param: e.target.value })
                        }
                        className="border-slate-600 bg-slate-900 text-slate-100"
                      />
                    </div>
                  )}

                  {/* ระยะห่าง (จันทันรอง / แป) — สเกลต่อ ตร.ม. */}
                  {showSpacing && (
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs text-slate-400">
                        ระยะห่าง @ (ม.)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={line.param}
                        onChange={(e) =>
                          updateLine(line.id, { param: e.target.value })
                        }
                        className="border-slate-600 bg-slate-900 text-slate-100"
                      />
                      <p className="text-[11px] leading-snug text-slate-500">
                        {line.key === "pae"
                          ? "อ้างอิง: @0.30 ม. ใช้ 0.58 ท่อน/ตร.ม. (÷ เหล็ก 6 ม. แล้ว) · เปลี่ยนระยะระบบสเกลให้อัตโนมัติ"
                          : "อ้างอิง: @1.00 ม. ใช้ 0.19 ท่อน/ตร.ม. (÷ เหล็ก 6 ม. แล้ว) · เปลี่ยนระยะระบบสเกลให้อัตโนมัติ"}
                      </p>
                    </div>
                  )}

                  {/* จำนวนตรง (เพลท / custom) */}
                  {(line.key === "plate" || line.key === "custom") && (
                    <div className="space-y-1">
                      <Label className="text-xs text-slate-400">จำนวน</Label>
                      <Input
                        type="number"
                        step="1"
                        min="0"
                        value={line.qty_direct}
                        onChange={(e) =>
                          updateLine(line.id, { qty_direct: e.target.value })
                        }
                        className="border-slate-600 bg-slate-900 text-slate-100"
                      />
                    </div>
                  )}

                  {/* ความยาว auto / manual — ไม่ใช้กับชุดทรัส */}
                  {line.key !== "plate" && !isTrussPkg && (
                    <div className="space-y-1">
                      <Label className="text-xs text-slate-400">
                        {line.key === "sao_dang"
                          ? "ความสูงต่อจุด"
                          : line.key === "khue"
                            ? "ความยาวต่อจุด"
                            : line.key === "ase"
                              ? "ความยาว (เส้นรอบรูปผนัง)"
                              : line.key === "valley"
                                ? "ความยาวตะเข้ราง"
                                : "ความยาว"}
                      </Label>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1 text-xs text-slate-400">
                          <input
                            type="checkbox"
                            checked={line.length_auto}
                            onChange={(e) =>
                              updateLine(line.id, {
                                length_auto: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5"
                          />
                          auto
                        </label>
                        {!line.length_auto && (
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.length_m}
                            onChange={(e) =>
                              updateLine(line.id, {
                                length_m: e.target.value,
                              })
                            }
                            placeholder="ม."
                            className="h-9 border-slate-600 bg-slate-900 text-slate-100"
                          />
                        )}
                        {line.length_auto && lengthPer > 0 && (
                          <span className="text-xs text-slate-400">
                            {lengthPer.toFixed(2)} ม.
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ค่าเผื่อ */}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-400">ค่าเผื่อ</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      value={line.waste}
                      onChange={(e) =>
                        updateLine(line.id, { waste: e.target.value })
                      }
                      className="border-slate-600 bg-slate-900 text-slate-100"
                    />
                  </div>

                  {/* แสดงมาตรฐานจาก Master */}
                  {line.key !== "plate" && !isTrussPkg && (
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs text-slate-400">
                        จาก Master / สรุป
                      </Label>
                      <p className="text-xs leading-relaxed text-slate-400">
                        ยาวมาตรฐาน{" "}
                        <span className="text-slate-200">
                          {stdLen.toFixed(2)} ม./เส้น
                        </span>
                        {kgPerM > 0 ? (
                          <>
                            {" "}
                            · น้ำหนัก{" "}
                            <span className="text-slate-200">
                              {kgPerM.toFixed(3)} กก./ม.
                            </span>
                          </>
                        ) : (
                          <span className="text-amber-400/80">
                            {" "}
                            · ยังไม่มี unit_weight
                          </span>
                        )}
                        <br />
                        รวม{" "}
                        <span className="text-slate-200">
                          {total_m.toFixed(2)} ม.
                        </span>
                        {" · "}
                        <span className="text-slate-200">
                          {bars.toFixed(2)} เส้น
                        </span>
                        {kg > 0 && (
                          <>
                            {" · "}
                            <span className="text-slate-200">
                              {kg.toFixed(2)} กก.
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>
          );
        })}

        {/* สรุปรวม */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <p className="mb-1 text-xs text-emerald-300/80">สรุปโครงหลังคา</p>
          <p className="text-lg font-semibold text-emerald-200">
            {displayUnit === "m" && `${totals.m.toFixed(2)} ม.`}
            {displayUnit === "bar" && `${totals.bars.toFixed(2)} เส้น`}
            {displayUnit === "kg" &&
              (totals.kg > 0
                ? `${totals.kg.toFixed(2)} กก.`
                : "— กก. (เลือกวัสดุที่มี unit_weight)")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {totals.m.toFixed(2)} ม. · {totals.bars.toFixed(2)} เส้น
            {totals.kg > 0 ? ` · ${totals.kg.toFixed(2)} กก.` : ""}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
