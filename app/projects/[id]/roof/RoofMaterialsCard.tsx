"use client";

import { useMemo } from "react";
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

// ===================== Types =====================

export type MasterItem = {
  id: string;
  code?: string | null;
  name: string;
  short_name?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null; // material | labor
  category?: string | null;
  sub_category?: string | null;
  default_waste?: number | null;
  cover_per_m2?: number | null;
  cover_per_m?: number | null;
  cover_length_m?: number | null;
  standard_length?: number | null;
  /** น้ำหนักต่อเมตร (กก./ม.) — ใช้กับเหล็ก */
  unit_weight?: number | null;
};

type UnitMode = "piece" | "m2" | "m" | "roll";

export type MaterialLine = {
  id: string;
  key: string; // covering | end_cap | hip_cap | ridge_cap | three_way | fascia | bird_stop | gutter | insulation | valley | custom
  label: string;
  enabled: boolean;

  mat_id: string;
  lab_id: string;

  // โหมดหน่วย
  unit_mode: UnitMode; // piece = แผ่น/ชิ้น, m2 = ตร.ม., m = เมตร, roll = ม้วน

  // พารามิเตอร์
  param: string; // จำนวนต่อหน่วย (แผ่น/ตร.ม. หรือ แผ่น/ม. ฯลฯ)
  waste: string; // ค่าเผื่อ เช่น 1.10

  // สำหรับรายการที่อิงความยาว
  length_m: string;
  length_auto: boolean;

  // สำหรับรายการที่กรอกจำนวนตรง ๆ
  qty_direct: string;

  // สำหรับ custom
  is_custom?: boolean;
  custom_name?: string;

  /** จำนวนที่ผู้ใช้แก้เองในหน้าสรุป — ว่าง = ใช้ค่าจากสูตร */
  qty_override?: string;
};

type Props = {
  masterItems: MasterItem[];
  slopeArea: number; // พื้นที่มุงหลังคา (ตร.ม.)
  eavesLen: number; // ความยาวเชิงชายโดยประมาณ (ม.) — ใช้กับ auto
  ridgeLen?: number;
  hipLen?: number;
  valleyLen?: number; // ตะเข้ราง
  value: MaterialLine[];
  onChange: (lines: MaterialLine[]) => void;
};

// ===================== Defaults =====================

export function createDefaultMaterialLines(): MaterialLine[] {
  return [
    {
      id: "covering",
      key: "covering",
      label: "กระเบื้องมุงหลังคา",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "10", // แผ่นต่อตร.ม. ตัวอย่าง
      waste: "1.10",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "end_cap",
      key: "end_cap",
      label: "ครอบปิดปลาย",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "0",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "hip_cap",
      key: "hip_cap",
      label: "ครอบสัน (ตะเข้ / จันทันเอก)",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "2.5", // แผ่นต่อม.
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "ridge_cap",
      key: "ridge_cap",
      label: "ครอบสันหลังคา",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "2.5",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "three_way",
      key: "three_way",
      label: "ครอบปิดสัน 3 ทาง",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "0",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "fascia",
      key: "fascia",
      label: "เชิงชาย",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "m",
      param: "3.00", // ความยาวต่อแผ่น (ม.)
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "bird_stop",
      key: "bird_stop",
      label: "กันนก",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "2",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "gutter",
      key: "gutter",
      label: "รางน้ำ",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "1",
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "valley",
      key: "valley",
      label: "ตะเข้ราง (Valley)",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "2.5", // แผ่นต่อม.
      waste: "1.05",
      length_m: "",
      length_auto: true,
      qty_direct: "",
    },
    {
      id: "insulation",
      key: "insulation",
      label: "ฉนวนกันร้อน",
      enabled: false,
      mat_id: "",
      lab_id: "",
      unit_mode: "roll",
      param: "0.1", // ม้วนต่อตร.ม. ตัวอย่าง
      waste: "1.10",
      length_m: "",
      length_auto: true,
      qty_direct: "",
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


/** กลุ่มหน่วย Master ที่เข้ากับ unit_mode ของบรรทัด */
function unitMatchesMode(masterUnit: string | null | undefined, mode: UnitMode): boolean {
  const u = (masterUnit || "").trim().toLowerCase();
  if (!u) return true; // ไม่ระบุหน่วย — ยังให้เลือกได้

  const aliases: Record<UnitMode, string[]> = {
    piece: [
      "แผ่น", "ชิ้น", "อัน", "ใบ", "ท่อน", "เส้น", "ชุด", "กล่อง",
      "pc", "pcs", "piece", "sheet", "ea", "unit",
    ],
    m2: [
      "ตร.ม.", "ตรม", "ตร.ม", "m2", "m²", "sqm", "sq.m", "ตารางเมตร",
    ],
    m: [
      "ม.", "ม", "m", "meter", "metre", "เมตร", "ml", // กันพิมพ์ผิดบางระบบ
    ],
    roll: [
      "ม้วน", "roll", "rolls",
    ],
  };

  const list = aliases[mode] || [];
  // ตรงทั้งคำ หรือมีคำสำคัญ
  if (list.some((a) => u === a || u.includes(a))) return true;

  // กัน m ไปชน m2: ถ้า mode เป็น m ห้ามมี ตร / m2 / ²
  if (mode === "m") {
    if (u.includes("ตร") || u.includes("m2") || u.includes("m²") || u.includes("sq")) {
      return false;
    }
  }
  if (mode === "m2") {
    // หน่วยเป็นแค่ ม. อย่างเดียว ไม่ใช่ ตร.ม.
    if ((u === "ม." || u === "ม" || u === "m") && !u.includes("ตร")) {
      return false;
    }
  }
  return false;
}

function filterByUnitMode(items: MasterItem[], mode: UnitMode): MasterItem[] {
  const matched = items.filter((m) => unitMatchesMode(m.unit, mode));
  // ถ้ากรองแล้วไม่เหลือเลย แสดงทั้งหมด (กัน Master ตั้งหน่วยแปลก)
  return matched.length > 0 ? matched : items;
}

export default function RoofMaterialsCard({
  masterItems,
  slopeArea,
  eavesLen,
  ridgeLen = 0,
  hipLen = 0,
  valleyLen = 0,
  value,
  onChange,
}: Props) {
  /**
   * วัสดุ: material หรือไม่ระบุประเภท · ค่าแรง: labor เท่านั้น
   * (คลังบริษัทบางรายการ item_type ว่าง — ต้องไม่ตัดทิ้ง)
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

  /** รายการแนะนำตามหมวดอยู่บน · ตามด้วยรายการอื่นทั้งหมด */
  const mergePreferred = (preferred: MasterItem[], all: MasterItem[]) => {
    const seen = new Set(preferred.map((x) => x.id));
    return [...preferred, ...all.filter((x) => !seen.has(x.id))];
  };

  const allMat = useMemo(() => filterItems("material"), [masterItems]);
  const allLab = useMemo(() => filterItems("labor"), [masterItems]);

  /** keywords แนะนำตามชนิดวัสดุหลังคา */
  const preferredKw = (key: string): string[] => {
    switch (key) {
      case "covering":
        return ["กระเบื้อง", "หลังคา", "เมทัลชีท", "metal"];
      case "end_cap":
      case "hip_cap":
      case "ridge_cap":
      case "three_way":
        return ["ครอบ", "สัน", "หลังคา"];
      case "fascia":
        return ["เชิงชาย", "ไม้", "หลังคา"];
      case "bird_stop":
        return ["กันนก", "หลังคา"];
      case "gutter":
        return ["รางน้ำ", "หลังคา"];
      case "valley":
        return ["ตะเข้", "valley", "หลังคา"];
      case "insulation":
        return ["ฉนวน", "กันร้อน"];
      default:
        return ["หลังคา"];
    }
  };

  const matOptsFor = (key: string, mode: UnitMode) => {
    const preferred = filterMaster(masterItems, "material", preferredKw(key));
    const merged = mergePreferred(preferred, allMat);
    return toItems(filterByUnitMode(merged, mode));
  };

  const labOptsFor = (key: string, mode: UnitMode) => {
    const preferred = filterMaster(masterItems, "labor", preferredKw(key));
    const merged = mergePreferred(preferred, allLab);
    return toItems(filterByUnitMode(merged, mode));
  };

  const updateLine = (id: string, patch: Partial<MaterialLine>) => {
    onChange(value.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addCustom = () => {
    const line: MaterialLine = {
      id: uid(),
      key: "custom",
      label: "วัสดุอื่น",
      enabled: true,
      mat_id: "",
      lab_id: "",
      unit_mode: "piece",
      param: "1",
      waste: "1.00",
      length_m: "",
      length_auto: false,
      qty_direct: "",
      is_custom: true,
      custom_name: "",
    };
    onChange([...value, line]);
  };

  const removeLine = (id: string) => {
    onChange(value.filter((l) => l.id !== id));
  };

  // ----- คำนวณจำนวน -----
  const calcQty = (line: MaterialLine): number => {
    const waste = Math.max(1, toNum(line.waste, 1));
    const param = toNum(line.param);

    // รายการที่กรอกจำนวนตรง (ครอบปิดปลาย, ครอบ 3 ทาง)
    if (line.key === "end_cap" || line.key === "three_way") {
      return param * waste;
    }

    // กระเบื้อง / ฉนวน → อิงพื้นที่
    if (line.key === "covering" || line.key === "insulation") {
      if (line.unit_mode === "m2" || line.unit_mode === "m") {
        // ใช้ตร.ม. ตรง ๆ
        return slopeArea * waste;
      }
      // แผ่น หรือ ม้วน
      return param * slopeArea * waste;
    }

    // รายการอิงความยาว (ครอบสัน, กันนก, รางน้ำ, เชิงชาย, ตะเข้ราง)
    let len = 0;
    if (line.length_auto) {
      if (
        line.key === "fascia" ||
        line.key === "bird_stop" ||
        line.key === "gutter"
      ) {
        // กันนก / เชิงชาย / รางน้ำ ใช้ความยาวเชิงชาย (หักส่วนยื่นแล้ว)
        len = eavesLen;
      } else if (line.key === "ridge_cap") {
        len = ridgeLen;
      } else if (line.key === "hip_cap") {
        len = hipLen;
      } else if (line.key === "valley") {
        len = valleyLen;
      } else {
        len = toNum(line.length_m);
      }
    } else {
      len = toNum(line.length_m);
    }

    if (line.unit_mode === "m") {
      return len * waste;
    }
    // แผ่น
    return param * len * waste;
  };

  const masterName = (id: string) =>
    masterItems.find((m) => m.id === id)?.name || "—";

  return (
    <Card className="border-slate-700 bg-slate-900 text-slate-50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base text-white">
              องค์ประกอบวัสดุหลังคา
            </CardTitle>
            <CardDescription className="text-slate-400">
              เลือกวัสดุจาก Master · กำหนดพารามิเตอร์และค่าเผื่อ
            </CardDescription>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={addCustom}>
            + เพิ่มวัสดุอื่น
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {value.map((line) => {
          const qty = line.enabled ? calcQty(line) : 0;
          const isLengthBased = [
            "hip_cap",
            "ridge_cap",
            "fascia",
            "bird_stop",
            "gutter",
            "valley",
          ].includes(line.key);
          const isAreaBased =
            line.key === "covering" || line.key === "insulation";
          const isDirectQty =
            line.key === "end_cap" || line.key === "three_way";

          return (
            <div
              key={line.id}
              className={`rounded-xl border p-3 transition ${
                line.enabled
                  ? "border-slate-600 bg-slate-800"
                  : "border-slate-700 bg-slate-800/50 opacity-60"
              }`}
            >
              {/* Header + Enable */}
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
                  {line.is_custom ? (
                    <Input
                      value={line.custom_name || ""}
                      onChange={(e) =>
                        updateLine(line.id, { custom_name: e.target.value })
                      }
                      placeholder="ชื่อวัสดุ (เช่น ตะปูเกลียว)"
                      className="h-8 w-48 border-slate-600 bg-slate-900 text-slate-100"
                    />
                  ) : (
                    <span>{line.label}</span>
                  )}
                </label>

                <div className="flex items-center gap-2">
                  {line.enabled && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                      ≈ {qty.toFixed(2)}
                    </span>
                  )}
                  {line.is_custom && (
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
                      items={matOptsFor(line.key, line.unit_mode)}
                      value={line.mat_id}
                      onChange={(id) => updateLine(line.id, { mat_id: id })}
                      placeholder="— เลือกวัสดุ (ตามหน่วย) —"
                    />
                    <p className="text-[10px] leading-snug text-slate-500">
                      แสดงเฉพาะรายการที่หน่วยตรงกับโหมดคำนวณ
                      (แผ่น / ตร.ม. / ม. / ม้วน)
                    </p>
                  </div>

                  {/* ค่าแรง */}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-400">ค่าแรง</Label>
                    <MasterSelect
                      items={labOptsFor(line.key, line.unit_mode)}
                      value={line.lab_id}
                      onChange={(id) => updateLine(line.id, { lab_id: id })}
                      placeholder="— เลือกค่าแรง (ตามหน่วย) —"
                    />
                  </div>

                  {/* โหมดหน่วย (สำหรับรายการที่มีให้เลือก) */}
                  {(isAreaBased || isLengthBased) && (
                    <div className="space-y-1">
                      <Label className="text-xs text-slate-400">หน่วยคำนวณ</Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-600 bg-slate-900 px-2 text-sm text-slate-100"
                        value={line.unit_mode}
                        onChange={(e) => {
                          const mode = e.target.value as UnitMode;
                          const patch: Partial<MaterialLine> = {
                            unit_mode: mode,
                          };
                          // เคลียร์วัสดุ/ค่าแรงที่หน่วยไม่ตรงกับโหมดใหม่
                          const mat = masterItems.find(
                            (x) => x.id === line.mat_id
                          );
                          const lab = masterItems.find(
                            (x) => x.id === line.lab_id
                          );
                          if (mat && !unitMatchesMode(mat.unit, mode)) {
                            patch.mat_id = "";
                          }
                          if (lab && !unitMatchesMode(lab.unit, mode)) {
                            patch.lab_id = "";
                          }
                          updateLine(line.id, patch);
                        }}
                      >
                        {isAreaBased && line.key === "covering" && (
                          <>
                            <option value="piece">แผ่น</option>
                            <option value="m2">ตร.ม.</option>
                          </>
                        )}
                        {isAreaBased && line.key === "insulation" && (
                          <>
                            <option value="roll">ม้วน</option>
                            <option value="m2">ตร.ม.</option>
                          </>
                        )}
                        {isLengthBased && (
                          <>
                            <option value="piece">แผ่น</option>
                            <option value="m">เมตร</option>
                          </>
                        )}
                      </select>
                    </div>
                  )}

                  {/* พารามิเตอร์ */}
                  {(isDirectQty ||
                    (isAreaBased &&
                      (line.unit_mode === "piece" ||
                        line.unit_mode === "roll")) ||
                    (isLengthBased && line.unit_mode === "piece") ||
                    line.is_custom) && (
                    <div className="space-y-1">
                      <Label className="text-xs text-slate-400">
                        {isDirectQty
                          ? "จำนวนแผ่น"
                          : isAreaBased && line.unit_mode === "piece"
                            ? "จำนวนแผ่น ต่อ ตร.ม."
                            : isAreaBased && line.unit_mode === "roll"
                              ? "จำนวนม้วน ต่อ ตร.ม."
                              : isLengthBased
                                ? "จำนวนแผ่น ต่อ ม."
                                : "จำนวน"}
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.param}
                        onChange={(e) =>
                          updateLine(line.id, { param: e.target.value })
                        }
                        className="border-slate-600 bg-slate-900 text-slate-100"
                      />
                    </div>
                  )}

                  {/* ความยาว (สำหรับรายการอิงความยาว) */}
                  {isLengthBased && (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-400">
                          ความยาว (ม.)
                        </Label>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={
                              line.length_auto
                                ? line.key === "fascia" ||
                                  line.key === "bird_stop" ||
                                  line.key === "gutter" ||
                                  line.key === "lon_close"
                                  ? eavesLen.toFixed(2)
                                  : line.key === "ridge_cap"
                                    ? ridgeLen.toFixed(2)
                                    : line.key === "hip_cap"
                                      ? hipLen.toFixed(2)
                                      : line.length_m
                                : line.length_m
                            }
                            disabled={line.length_auto}
                            onChange={(e) =>
                              updateLine(line.id, {
                                length_m: e.target.value,
                              })
                            }
                            className="border-slate-600 bg-slate-900 text-slate-100 disabled:opacity-60"
                          />
                        </div>
                      </div>
                      <div className="flex items-end">
                        <label className="flex items-center gap-2 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            checked={line.length_auto}
                            onChange={(e) =>
                              updateLine(line.id, {
                                length_auto: e.target.checked,
                              })
                            }
                          />
                          ใช้ความยาว Auto
                        </label>
                      </div>
                    </>
                  )}

                  {/* ค่าเผื่อ */}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-400">
                      ค่าเผื่อเสียหาย
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      value={line.waste}
                      onChange={(e) =>
                        updateLine(line.id, { waste: e.target.value })
                      }
                      className="border-slate-600 bg-slate-900 text-slate-100"
                      placeholder="1.10"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
