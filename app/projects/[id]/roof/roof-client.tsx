"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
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
import RoofMaterialsCard, {
  createDefaultMaterialLines,
  type MaterialLine,
  type MasterItem,
} from "./RoofMaterialsCard";
import RoofFrameCard, {
  createDefaultFrameLines,
  type FrameLine,
} from "./RoofFrameCard";

/** รวมแถวโครงเริ่มต้นกับที่บันทึกไว้ — รองรับหลายชุดทรัส + custom */
function mergeFrameLines(saved?: FrameLine[] | null): FrameLine[] {
  const defaults = createDefaultFrameLines();
  if (!saved || !saved.length) return defaults;

  // สมาชิกรายชิ้น (key เดียวต่อชนิด) — merge กับ default
  const memberKeys = new Set(defaults.map((d) => d.key));
  const merged: FrameLine[] = defaults.map((d) => {
    const hit = saved.find((s) => s.key === d.key && !s.is_custom);
    return hit ? { ...d, ...hit, key: d.key, id: hit.id || d.id } : d;
  });

  // ชุดทรัสหลายแถว + custom เก็บตามที่บันทึก
  for (const s of saved) {
    if (s.key === "truss_pkg" || s.key === "custom" || s.is_custom) {
      merged.push(s);
    }
  }
  // เรียง: ทรัสก่อน แล้วสมาชิก แล้ว custom อื่น
  const trusses = merged.filter((l) => l.key === "truss_pkg");
  const members = merged.filter(
    (l) => l.key !== "truss_pkg" && l.key !== "custom" && !l.is_custom
  );
  const customs = merged.filter(
    (l) => l.key === "custom" || (l.is_custom && l.key !== "truss_pkg")
  );
  return [...trusses, ...members, ...customs];
}

// ===================== Types =====================

type Tab = "modules" | "summary";

/** ประเภทฟอร์มหลังคาต่อส่วน */
export type RoofFormType =
  | "hip" // ปั้นหยา (หลัก)
  | "gable" // จั่ว (หลัก)
  | "manila" // มนิลา (หลัก)
  | "gable_hip" // จั่ว + ปั้นหยา
  | "manila_hip" // มนิลา + ปั้นหยา
  | "lean_to" // เพิงแหงน (หลัก)
  | "ext_gable" // ส่วนยื่นจั่ว
  | "ext_hip" // ส่วนยื่นปั้นหยา
  | "ext_manila" // ส่วนยื่นมนิลา
  | "ext_lean_to"; // ยื่นเพิงแหงน

type SectionForm = {
  id: string;
  name: string;
  form: RoofFormType;
  width_m: string; // ความกว้าง / span / ระยะยื่น
  length_m: string; // ความยาว ตามแนวสัน
  /** มนิลา: ระยะ L1 (หัวล่างตามภาพ) */
  l1_m: string;
  /** มนิลา: ระยะ L2 (หัวบนตามภาพ) */
  l2_m: string;
  /** มนิลา+ปั้นหยา: ระยะ L ของส่วนปั้นหยาหัว */
  end_l_m: string;
  /** เปิดใช้ตะเข้ราง (valley) */
  valley_enabled: boolean;
  /** จำนวนจุดตะเข้ราง (ผู้ใช้กรอก) */
  valley_points: string;
};

type RoofModule = {
  id: string;
  name: string;
  level_name: string;
  pitch_deg: string;
  sections: SectionForm[];
  notes: string;
  materials: MaterialLine[];
  frame: FrameLine[];
  /** มิติผนังอาคารหลัก (ม.) — อะเส / ขื่อ */
  wall_width_m: string;
  wall_length_m: string;
  db_id?: string;
};

type SectionGeometry = {
  id: string;
  name: string;
  form: RoofFormType;
  plan: number;
  slope: number;
  ridge: number;
  hip: number; // ตะเข้ / จันทันเอก (ความหมายตามฟอร์ม)
  eaves: number;
  valley: number; // ตะเข้ราง
  bridge: number; // สะพานรับจันทัน (มนิลา+ปั้นหยา)
};

// ===================== Form labels & hints =====================

const FORM_OPTIONS: {
  value: RoofFormType;
  label: string;
  group: "main" | "ext";
  hint: string;
}[] = [
  {
    value: "hip",
    label: "ปั้นหยา",
    group: "main",
    hint: "กว้าง = ด้านสั้น, ยาว = ด้านยาว · สัน = ยาว−กว้าง · ตะเข้ 4 เส้น",
  },
  {
    value: "gable",
    label: "จั่ว",
    group: "main",
    hint: "กว้าง = ช่วงข้าม (span), ยาว = ตามสัน · สัน = ยาว · จันทัน = 4×ราfter · เชิงชาย = 2×ยาว + จันทันทั้งหมด",
  },
  {
    value: "manila",
    label: "มนิลา",
    group: "main",
    hint: "กรอก L1, L2 · สัน = ยาว−L1−L2 · เชิงชาย += เชิงชายมนิลา √(L²+(w/2)²+Z²) · สะพาน = (2L−w)",
  },
  {
    value: "gable_hip",
    label: "จั่ว+ปั้นหยา",
    group: "main",
    hint: "สัน = ยาว−กว้าง · ตะเข้ = 2×จันทัน + 2×ตะเข้ปั้นหยา",
  },
  {
    value: "manila_hip",
    label: "มนิลา+ปั้นหยา",
    group: "main",
    hint: "กรอก ระยะ L · สัน = ยาว−L · ตะเข้ 4 เส้น · เชิงชาย += เชิงชายมนิลา · สะพาน = 2L−กว้าง",
  },
  {
    value: "lean_to",
    label: "เพิงแหงน",
    group: "main",
    hint: "ลาดข้างเดียว · กว้าง = ช่วงลาด (span) · ยาว = ตามผนัง · ไม่มีสัน/ตะเข้ · จันทัน = กว้าง/cosθ · เชิงชาย = 2×ยาว + กว้าง",
  },
  {
    value: "ext_gable",
    label: "ยื่นจั่ว",
    group: "ext",
    hint: "สัน = กว้าง/2 + ยาว · จันทัน = 2×rafter · เชิงชาย = 2×ยาว + จันทัน",
  },
  {
    value: "ext_hip",
    label: "ยื่นปั้นหยา",
    group: "ext",
    hint: "กว้าง = ระยะยื่น, ยาว = ตามแนว · สัน = ยาว · ตะเข้ด้านนอก 2 เส้น",
  },
  {
    value: "ext_manila",
    label: "ยื่นมนิลา",
    group: "ext",
    hint: "กรอก ระยะ L · สัน = กว้าง/2 + ยาว − L · เชิงชาย += เชิงชายมนิลา",
  },
  {
    value: "ext_lean_to",
    label: "ยื่นเพิงแหงน",
    group: "ext",
    hint: "ลาดข้างเดียว · กว้าง = ระยะยื่น · ยาว = ตามแนว · ไม่มีสัน/ตะเข้ · เชิงชาย 3 ด้าน",
  },
];

function formLabel(f: RoofFormType): string {
  return FORM_OPTIONS.find((o) => o.value === f)?.label ?? f;
}

function formHint(f: RoofFormType): string {
  return FORM_OPTIONS.find((o) => o.value === f)?.hint ?? "";
}

function isExtForm(f: RoofFormType): boolean {
  return f.startsWith("ext_");
}

/** แผนผัง SVG ฟอร์มหลังคา — ไฟล์อยู่ public/guides/roof/ */
const FORM_SVG: Partial<Record<RoofFormType, string>> = {
  hip: "/guides/roof/hip.svg",
  gable: "/guides/roof/gable.svg",
  gable_hip: "/guides/roof/gable_hip.svg",
  manila: "/guides/roof/manila.svg",
  manila_hip: "/guides/roof/manila_hip.svg",
  ext_gable: "/guides/roof/ext_gable.svg",
  ext_hip: "/guides/roof/ext_hip.svg",
  ext_manila: "/guides/roof/ext_manila.svg",
};

function FormPreviewSvg({ form }: { form: RoofFormType }) {
  const [open, setOpen] = useState(false);
  const src = FORM_SVG[form];
  const label = formLabel(form);

  const thumb = src ? (
    <img
      src={src}
      alt={label}
      className="h-full w-full object-contain p-1"
    />
  ) : (
    <LeanToThumb form={form} />
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="คลิกเพื่อขยาย"
        className="group relative h-32 w-28 shrink-0 overflow-hidden rounded-md border border-slate-600 bg-slate-800 transition hover:border-sky-500 hover:ring-1 hover:ring-sky-500/40"
      >
        {thumb}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/70 py-0.5 text-center text-[10px] text-slate-300 opacity-0 transition group-hover:opacity-100">
          คลิกขยาย
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`แผนผัง ${label}`}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-lg overflow-hidden rounded-xl border border-slate-600 bg-slate-900 shadow-2xl sm:max-w-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-700 px-4 py-3">
              <p className="text-sm font-medium text-slate-100">{label}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                ปิด ✕
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-slate-800/50 p-4">
              {src ? (
                <img
                  src={src}
                  alt={label}
                  className="max-h-[70vh] w-full object-contain"
                />
              ) : (
                <div className="h-64 w-52">
                  <LeanToThumb form={form} large />
                </div>
              )}
            </div>
            <p className="border-t border-slate-700 px-4 py-2 text-center text-xs text-slate-500">
              คลิกพื้นหลังหรือปุ่มปิดเพื่อออก
            </p>
          </div>
        </div>
      )}
    </>
  );
}

function LeanToThumb({
  form,
  large = false,
}: {
  form: RoofFormType;
  large?: boolean;
}) {
  const fill = form.startsWith("ext_") ? "#f9a8d4" : "#e2e8f0";
  const stroke = "#334155";
  return (
    <svg
      viewBox="0 0 120 140"
      className={large ? "h-full w-full" : "h-full w-full"}
    >
      <polygon
        points="20,30 100,50 100,120 20,120"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.5"
      />
      <line
        x1="20"
        y1="30"
        x2="20"
        y2="120"
        stroke={stroke}
        strokeWidth="2"
      />
      <text x="60" y="134" textAnchor="middle" fontSize="8" fill="#94a3b8">
        {form === "lean_to" ? "เพิงแหงน" : "ยื่นเพิงแหงน"}
      </text>
    </svg>
  );
}

// ===================== Helpers =====================
// ===================== Helpers =====================
// ===================== Helpers =====================

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function toNum(v: string | number, fallback = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}

function createSection(
  name = "",
  form: RoofFormType = "hip"
): SectionForm {
  return {
    id: uid(),
    name,
    form,
    width_m: "",
    length_m: "",
    l1_m: "",
    l2_m: "",
    end_l_m: "",
    valley_enabled: false,
    valley_points: "0",
  };
}

function calcSlopeFactor(pitchDeg: number): number {
  const deg = Math.min(80, Math.max(0, pitchDeg || 0));
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  return cos > 1e-9 ? 1 / cos : 1;
}

/**
 * คำนวณ geometry ของ 1 ส่วน ตามฟอร์ม
 *
 * กฎมิติ:
 * - หลัก: width = ช่วงข้าม (span), length = ตามสัน
 * - ยื่นจั่ว: width = ช่วงข้ามหน้าจั่ว (span), length = ระยะยื่น / ตามสันจั่ว
 *
 * สูตรหลัก (ตรวจ 9×13 @35°):
 * - rafter = (w/2) / cos θ
 * - hipOne = (w/2) × √(2 + tan²θ)
 * - gable: จันทัน = 4×rafter → 21.97
 * - hip / manila_hip: ตะเข้ = 4×hipOne → 28.41
 * - gable_hip: 2×rafter + 2×hipOne → 25.19
 *
 * เชิงชายจั่ว = ความยาว 2 ข้าง (2×length) + จันทันเอกทั้งหมด
 * สะพานรับจันทัน:
 * - มนิลา: (2·L1 − w) + (2·L2 − w)
 * - มนิลา+ปั้นหยา: 2·L − w
 */
function calcSectionGeometry(
  sec: SectionForm,
  pitchDeg: number
): SectionGeometry {
  const form = sec.form || "hip";
  const w = Math.max(0, toNum(sec.width_m));
  const l = Math.max(0, toNum(sec.length_m));
  const factor = calcSlopeFactor(pitchDeg);
  const rad = (pitchDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const tan = Math.tan(rad);
  const safeCos = cos > 1e-9 ? cos : 1;

  const plan = w * l;
  const slope = plan * factor;

  const run = w / 2; // ครึ่งช่วงข้าม
  const rafter = run / safeCos; // จันทัน 1 เส้น
  const hipOne = run * Math.sqrt(2 + tan * tan); // ตะเข้ 1 เส้น

  /**
   * เชิงชายมนิลา 1 เส้น (3D)
   * √(X² + Y² + Z²) โดย
   *   X = ระยะ L (ตามแนวยาว)
   *   Y = กว้าง/2 (ครึ่งช่วงข้าม)
   *   Z = Y · tan θ  (ความสูงจากมุมเอียง)
   * ตัวอย่าง: L=0.5, w/2=1.5, θ=35° → ≈ 1.90 ม.
   */
  const manilaEavesOne = (L: number) => {
    const x = Math.max(0, L);
    // L ว่าง/ศูนย์ = ไม่มีเชิงชายมนิลาฝั่งนั้น
    if (x <= 0) return 0;
    // Y = กว้าง/2 − L  (ตัวอย่าง: w=4, L=0.5 → Y=1.5 → ได้ ≈1.90 ม.)
    // ถ้า L ≥ กว้าง/2 ให้ใช้ค่าน้อยสุดใกล้ 0 เพื่อไม่ให้ติดลบ
    const y = Math.max(0, run - x);
    const z = y * tan;
    return Math.sqrt(x * x + y * y + z * z);
  };

  let ridge = 0;
  let hip = 0;
  let eaves = 0;
  let valley = 0;
  let bridge = 0;

  switch (form) {
    // ---------- หลัก: ปั้นหยา ----------
    case "hip": {
      const shortSide = Math.min(w, l);
      const longSide = Math.max(w, l);
      const r = shortSide / 2;
      ridge = Math.max(0, longSide - shortSide);
      hip = 4 * (r * Math.sqrt(2 + tan * tan));
      eaves = 2 * (w + l);
      break;
    }

    // ---------- หลัก: จั่ว ----------
    case "gable": {
      // สัน = ตามแนวยาว
      ridge = l;
      // จันทันเอกทั้งหมด = 4 × จันทัน (2 หัวจั่ว × 2 ข้าง)
      hip = 4 * rafter;
      // เชิงชายจั่ว = ความยาว 2 ข้าง + จันทันเอกทั้งหมด
      eaves = 2 * l + hip;
      break;
    }

    // ---------- หลัก: มนิลา ----------
    case "manila": {
      const l1 = Math.max(0, toNum(sec.l1_m));
      const l2 = Math.max(0, toNum(sec.l2_m));
      // สันกลาง = ยาว − L1 − L2
      ridge = Math.max(0, l - l1 - l2);
      // ตะเข้ 4 เส้น (2 ฝั่ง × 2 ด้านหลังคา)
      hip = 4 * hipOne;
      // เชิงชายเดิม (เส้นรอบรูป)
      const eavesBase = 2 * (w + l);
      // เชิงชายมนิลาเพิ่ม: 2 เส้นต่อฝั่ง (ซ้าย-ขวาของหลังคา) × 2 ฝั่ง
      // ฝั่ง L1: 2 × √(L1² + (w/2)² + ((w/2)tanθ)²)
      // ฝั่ง L2: 2 × √(L2² + (w/2)² + ((w/2)tanθ)²)
      const eavesManila = 2 * manilaEavesOne(l1) + 2 * manilaEavesOne(l2);
      eaves = eavesBase + eavesManila;
      // สะพานรับจันทัน: ฝั่ง L1 + ฝั่ง L2
      const b1 = 2 * l1 - w;
      const b2 = 2 * l2 - w;
      bridge = Math.max(0, b1) + Math.max(0, b2);
      break;
    }

    // ---------- หลัก: จั่ว + ปั้นหยา ----------
    case "gable_hip": {
      const shortSide = Math.min(w, l);
      const longSide = Math.max(w, l);
      ridge = Math.max(0, longSide - shortSide);
      hip = 2 * rafter + 2 * hipOne;
      eaves = 2 * (w + l);
      break;
    }

    // ---------- หลัก: มนิลา + ปั้นหยา ----------
    case "manila_hip": {
      const endL = Math.max(0, toNum(sec.end_l_m));
      // สัน = ยาว − L
      ridge = Math.max(0, l - endL);
      hip = 4 * hipOne;
      // สะพานรับจันทัน = 2·L − กว้าง
      bridge = Math.max(0, 2 * endL - w);
      // เชิงชายเดิม + เชิงชายมนิลา (2 เส้นที่ฝั่งมนิลา)
      const eavesBase = 2 * (w + l);
      const eavesManila = 2 * manilaEavesOne(endL);
      eaves = eavesBase + eavesManila;
      break;
    }

    // ---------- ส่วนยื่น: จั่ว ----------
    case "ext_gable": {
      // สันจั่วยื่น = กว้าง/2 + ยาว
      ridge = w / 2 + l;
      // จันทันเอกของจั่วยื่น = 2 × จันทัน (หัวจั่วด้านนอก 2 ข้าง)
      hip = 2 * rafter;
      // เชิงชายจั่วยื่น = ความยาว 2 ข้าง + จันทันเอกทั้งหมด
      eaves = 2 * l + hip;
      break;
    }

    // ---------- ส่วนยื่น: ปั้นหยา ----------
    case "ext_hip": {
      ridge = l;
      hip = 2 * ((w / 2) * Math.sqrt(2 + tan * tan));
      eaves = w + 2 * l;
      break;
    }

    // ---------- ส่วนยื่น: มนิลา ----------
    case "ext_manila": {
      // สันยื่นมนิลา = กว้าง/2 + ยาว − ระยะ L
      const endL = Math.max(0, toNum(sec.end_l_m));
      ridge = Math.max(0, w / 2 + l - endL);
      hip = 2 * ((w / 2) * Math.sqrt(2 + tan * tan));
      // เชิงชายเดิม + เชิงชายมนิลา
      const eavesBase = w + 2 * l;
      const eavesManila = 2 * manilaEavesOne(endL);
      eaves = eavesBase + eavesManila;
      break;
    }

    // ---------- หลัก: เพิงแหงน ----------
    case "lean_to": {
      // ลาดข้างเดียวทั้งหลังคา
      // กว้าง = ช่วงลาด (จากผนังสูง → ชายคาต่ำ), ยาว = ตามแนวผนัง
      ridge = 0; // ไม่มีสันกลาง
      // จันทัน 1 เส้นวิ่งเต็มช่วงกว้าง (ไม่ใช่ครึ่ง)
      // เก็บใน hip field เป็นความยาวจันทันรวมประมาณ 2 ด้านข้าง (ปั้นลม)
      const leanRafter = w / safeCos;
      hip = 2 * leanRafter;
      // เชิงชาย: 2 ด้านยาว + ด้านชายคาต่ำ (ด้านสูงติดผนังไม่นับ)
      eaves = 2 * l + w;
      break;
    }

    // ---------- ยื่นเพิงแหงน ----------
    case "ext_lean_to": {
      ridge = 0;
      hip = 0;
      // เชิงชาย 3 ด้าน (ไม่นับด้านติดหลัก)
      eaves = w + 2 * l;
      break;
    }

    default: {
      const shortSide = Math.min(w, l);
      const longSide = Math.max(w, l);
      ridge = Math.max(0, longSide - shortSide);
      hip = 4 * ((shortSide / 2) * Math.sqrt(2 + tan * tan));
      eaves = 2 * (w + l);
    }
  }

  // ตะเข้ราง (valley): ตะเข้ 1 เส้น × จำนวนจุด
  if (sec.valley_enabled) {
    const pts = Math.max(0, Math.round(toNum(sec.valley_points)));
    valley = hipOne * pts;
  }

  return {
    id: sec.id,
    name: sec.name?.trim() || "ไม่มีชื่อ",
    form,
    plan,
    slope,
    ridge,
    hip,
    eaves,
    valley,
    bridge,
  };
}

/**
 * รวม geometry ทั้งโมดูล
 *
 * เชิงชายรวม:
 *   เชิงชายหลัก − Σ(ด้านกว้างของส่วนยื่นที่ทับซ้อน) + เชิงชายส่วนยื่น
 * ด้านยาวของส่วนยื่นไม่หัก เพราะไม่ได้ทับซ้อนเชิงชายหลัก
 */
function calcModuleArea(mod: RoofModule) {
  const pitch = toNum(mod.pitch_deg, 30);
  const factor = calcSlopeFactor(pitch);

  let plan = 0;
  let ridgeLen = 0;
  let hipLen = 0;
  let valleyLen = 0;
  let bridgeLen = 0;
  let mainEaves = 0;
  let extEaves = 0;
  let overlapWidth = 0; // ด้านกว้างของส่วนยื่นที่ทับเชิงชายหลัก

  const details = (mod.sections || []).map((s) => {
    const g = calcSectionGeometry(s, pitch);
    plan += g.plan;
    ridgeLen += g.ridge;
    hipLen += g.hip;
    valleyLen += g.valley;
    bridgeLen += g.bridge;

    if (isExtForm(s.form || "hip")) {
      extEaves += g.eaves;
      // หักเฉพาะด้านกว้าง (ระยะที่ชนกับเชิงชายหลัก)
      overlapWidth += Math.max(0, toNum(s.width_m));
    } else {
      mainEaves += g.eaves;
    }
    return g;
  });

  const eavesLen = Math.max(0, mainEaves - overlapWidth) + extEaves;

  return {
    pitch,
    factor,
    planArea: plan,
    slopeArea: plan * factor,
    eavesLen,
    ridgeLen,
    hipLen,
    valleyLen,
    bridgeLen,
    details,
  };
}

// ===================== Component =====================

export default function RoofClient({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<Tab>("modules");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);

  const [modules, setModules] = useState<RoofModule[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [form, setForm] = useState<RoofModule>({
    id: "",
    name: "",
    level_name: "",
    pitch_deg: "35",
    sections: [createSection("ส่วนหลัก", "hip")],
    notes: "",
    materials: createDefaultMaterialLines(),
    frame: createDefaultFrameLines(),
    wall_width_m: "",
    wall_length_m: "",
  });

  // ---------- Load ----------
  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const supabase = createClient();

        const { data: project } = await supabase
          .from("projects")
          .select("name, organization_id")
          .eq("id", projectId)
          .single();
        if (project?.name) setProjectName(project.name);

        const orgId = project?.organization_id as string | null | undefined;

        let master: MasterItem[] = [];
        if (orgId) {
          const { data } = await supabase
            .from("master_items")
            .select(
              "id, code, name, short_name, unit, item_type, category, sub_category, unit_price, default_waste, cover_per_m2, cover_per_m, cover_length_m, standard_length, unit_weight"
            )
            .eq("is_active", true)
            .eq("scope", "org")
            .eq("organization_id", orgId)
            .order("name");
          master = (data as MasterItem[]) || [];
        }
        setMasterItems(master);

        await loadModulesFromDb(supabase);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [projectId]);

  const normalizeSection = (s: Partial<SectionForm>): SectionForm => ({
    id: s.id || uid(),
    name: s.name || "",
    form: (s.form as RoofFormType) || "hip",
    width_m: s.width_m ?? "",
    length_m: s.length_m ?? "",
    l1_m: s.l1_m ?? "",
    l2_m: s.l2_m ?? "",
    end_l_m: s.end_l_m ?? "",
    valley_enabled: !!s.valley_enabled,
    valley_points: s.valley_points ?? "0",
  });

  const loadModulesFromDb = async (
    supabase?: ReturnType<typeof createClient>
  ) => {
    const sb = supabase || createClient();

    const { data: elements, error } = await sb
      .from("project_structure_elements")
      .select("id, name, sort_order")
      .eq("project_id", projectId)
      .eq("category", "roof")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      console.error("load elements", error);
      return;
    }

    if (!elements || elements.length === 0) {
      setModules([]);
      return;
    }

    const ids = elements.map((e) => e.id);
    const { data: inputs } = await sb
      .from("project_roof_inputs")
      .select("*")
      .in("element_id", ids);

    const inputMap = new Map(
      (inputs || []).map((r: Record<string, unknown>) => [
        String(r.element_id),
        r,
      ])
    );

    const loaded: RoofModule[] = elements.map((el) => {
      const inp = inputMap.get(el.id) as Record<string, unknown> | undefined;

      let sections: SectionForm[] = [createSection("ส่วนหลัก", "hip")];
      let materials = createDefaultMaterialLines();
      let frame = createDefaultFrameLines();
      let wall_width_m = "";
      let wall_length_m = "";
      let level_name = "";
      let pitch_deg = "35";
      let notes = "";

      if (inp) {
        pitch_deg = String(inp.pitch_deg ?? "35");
        level_name = String(inp.level_name ?? "");
        notes = String(inp.notes ?? "");

        try {
          const fw = inp.frame_wood as
            | {
                sections?: Partial<SectionForm>[];
                materials?: MaterialLine[];
                frame?: FrameLine[];
                wall_width_m?: string;
                wall_length_m?: string;
              }
            | string
            | null;
          if (fw && typeof fw === "object") {
            if (fw.sections?.length) {
              sections = fw.sections.map(normalizeSection);
            }
            if (fw.materials?.length) {
              // กรองปิดลอนออก (เลิกใช้)
              materials = fw.materials.filter((m) => m.key !== "lon_close");
            }
            if (fw.frame?.length) {
              frame = mergeFrameLines(fw.frame);
            }
            if (fw.wall_width_m != null) wall_width_m = String(fw.wall_width_m);
            if (fw.wall_length_m != null) wall_length_m = String(fw.wall_length_m);
          } else if (typeof fw === "string" && fw.startsWith("{")) {
            const meta = JSON.parse(fw) as {
              sections?: Partial<SectionForm>[];
              materials?: MaterialLine[];
            };
            if (meta.sections?.length) {
              sections = meta.sections.map(normalizeSection);
            }
            if (meta.materials?.length) {
              materials = meta.materials.filter((m) => m.key !== "lon_close");
            }
            if ((meta as { frame?: FrameLine[] }).frame?.length) {
              frame = mergeFrameLines((meta as { frame?: FrameLine[] }).frame!);
            }
            const mw = meta as {
              wall_width_m?: string;
              wall_length_m?: string;
            };
            if (mw.wall_width_m != null) wall_width_m = String(mw.wall_width_m);
            if (mw.wall_length_m != null) wall_length_m = String(mw.wall_length_m);
          }
        } catch {
          // ignore
        }

        if (
          sections.length === 1 &&
          !toNum(sections[0].width_m) &&
          (inp.width_m || inp.length_m)
        ) {
          sections = [
            normalizeSection({
              name: "ส่วนหลัก",
              form: "hip",
              width_m: String(inp.width_m ?? ""),
              length_m: String(inp.length_m ?? ""),
            }),
          ];
        }
      }

      return {
        id: el.id,
        db_id: el.id,
        name: el.name,
        level_name,
        pitch_deg,
        sections,
        notes,
        materials,
        frame,
        wall_width_m,
        wall_length_m,
      };
    });

    setModules(loaded);
  };

  // ---------- Derived ----------
  const currentCalc = useMemo(() => calcModuleArea(form), [form]);

  /** คำนวณ qty วัสดุหลังคา (pure) */
  const calcMaterialQty = (
    line: MaterialLine,
    geo: {
      slopeArea: number;
      eavesLen: number;
      ridgeLen: number;
      hipLen: number;
      valleyLen: number;
    }
  ): number => {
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
  };

  type BoqRow = {
    moduleId: string;
    moduleName: string;
    level: string;
    kind: "material" | "frame";
    lineId: string;
    item: string;
    code: string;
    /** จำนวนที่แสดง (หลัง override ถ้ามี) */
    qty: number;
    /** จำนวนจากสูตรระบบ */
    qtyAuto: number;
    /** มีการแก้จำนวนเองหรือไม่ */
    qtyOverridden: boolean;
    unit: string;
    matPrice: number;
    labPrice: number;
    matAmount: number;
    labAmount: number;
  };

  const reportRows = useMemo(() => {
    const rows: BoqRow[] = [];
    const findMaster = (id: string) => masterItems.find((m) => m.id === id);

    for (const mod of modules) {
      const geo = calcModuleArea(mod);
      const wallW = toNum(mod.wall_width_m);
      const wallL = toNum(mod.wall_length_m);
      const wallPerimeter = 2 * (wallW + wallL);
      const pitch = geo.pitch;
      const rad = (Math.min(80, Math.max(0, pitch)) * Math.PI) / 180;
      const cos = Math.cos(rad) > 1e-9 ? Math.cos(rad) : 1;
      const tan = Math.tan(rad);
      const w = toNum(mod.sections[0]?.width_m);
      const l =
        mod.sections.reduce((s, sec) => s + toNum(sec.length_m), 0) ||
        toNum(mod.sections[0]?.length_m);
      const rise = (w / 2) * tan;

      const pushRow = (
        kind: "material" | "frame",
        lineId: string,
        label: string,
        qtyAuto: number,
        qtyOverride: string | undefined,
        matId: string,
        labId: string,
        fallbackUnit: string
      ) => {
        if (qtyAuto <= 0 && !(qtyOverride && toNum(qtyOverride) > 0)) return;
        const mat = findMaster(matId);
        const lab = findMaster(labId);
        if (!mat && !lab) return;
        const matPrice = Number(mat?.unit_price) || 0;
        const labPrice = Number(lab?.unit_price) || 0;
        const unit = mat?.unit || lab?.unit || fallbackUnit;
        const name = mat?.name || lab?.name || label;
        const code = mat?.code || lab?.code || "";
        const hasOv =
          qtyOverride != null &&
          String(qtyOverride).trim() !== "" &&
          Number.isFinite(Number(qtyOverride));
        const qty = hasOv ? toNum(qtyOverride) : qtyAuto;
        if (qty <= 0) return;
        rows.push({
          moduleId: mod.id,
          moduleName: mod.name || "(ไม่มีชื่อ)",
          level: mod.level_name || "-",
          kind,
          lineId,
          item: label ? `${label} · ${name}` : name,
          code,
          qty,
          qtyAuto,
          qtyOverridden: hasOv,
          unit,
          matPrice,
          labPrice,
          matAmount: qty * matPrice,
          labAmount: qty * labPrice,
        });
      };

      // ---- วัสดุหลังคา ----
      for (const line of mod.materials || []) {
        if (!line.enabled) continue;
        const qty = calcMaterialQty(line, geo);
        const label = line.is_custom
          ? line.custom_name || "วัสดุอื่น"
          : line.label;
        pushRow(
          "material",
          line.id,
          label,
          qty,
          line.qty_override,
          line.mat_id,
          line.lab_id,
          "หน่วย"
        );
      }

      // ---- โครงหลังคา ----
      for (const line of mod.frame || []) {
        if (!line.enabled) continue;
        const waste = Math.max(1, toNum(line.waste, 1));
        const points = Math.max(0, toNum(line.param, 1));
        const mat = findMaster(line.mat_id);
        const stdLen =
          Number(mat?.standard_length) > 0
            ? Number(mat!.standard_length)
            : 6;
        let total_m = 0;
        let bars = 0;

        switch (line.key) {
          case "truss_pkg": {
            // ชุดจากมาตรฐาน — จำนวนชุด × เผื่อ (ราคาใน Master เป็นบาท/ชุด)
            bars = Math.max(0, toNum(line.param, 1)) * waste;
            total_m = 0;
            break;
          }
          case "ase":
            total_m =
              (line.length_auto ? wallPerimeter : toNum(line.length_m)) * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          case "khue": {
            const per = line.length_auto ? wallW : toNum(line.length_m);
            total_m = per * points * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          }
          case "sao_dang": {
            const per = line.length_auto ? rise : toNum(line.length_m);
            total_m = per * points * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          }
          case "ok_kai":
            total_m =
              (line.length_auto ? geo.ridgeLen : toNum(line.length_m)) * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          case "hip_rafter":
            total_m =
              (line.length_auto ? geo.hipLen : toNum(line.length_m)) * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          case "valley":
            total_m =
              (line.length_auto ? geo.valleyLen : toNum(line.length_m)) * waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
            break;
          case "common_rafter": {
            const spacing = Math.max(0.01, toNum(line.param, 1));
            const rate = 0.19 * (1.0 / spacing);
            bars = rate * geo.slopeArea * waste;
            total_m = bars * stdLen;
            break;
          }
          case "pae": {
            const spacing = Math.max(0.01, toNum(line.param, 0.3));
            const rate = 0.58 * (0.3 / spacing);
            bars = rate * geo.slopeArea * waste;
            total_m = bars * stdLen;
            break;
          }
          case "plate":
            bars = toNum(line.qty_direct || line.param) * waste;
            total_m = 0;
            break;
          default:
            total_m =
              toNum(line.qty_direct || line.param) *
              toNum(line.length_m) *
              waste;
            bars = stdLen > 0 ? total_m / stdLen : 0;
        }

        const qty = bars > 0 ? bars : total_m;
        if (qty <= 0) continue;
        const label =
          line.key === "truss_pkg"
            ? line.custom_name || line.label || "โครงทรัส"
            : line.is_custom
              ? line.custom_name || "โครงอื่น"
              : line.label;
        pushRow(
          "frame",
          line.id,
          label,
          qty,
          line.qty_override,
          line.mat_id,
          line.lab_id,
          line.key === "truss_pkg" ? "ชุด" : bars > 0 ? "เส้น" : "ม."
        );
      }
    }
    return rows;
  }, [modules, masterItems]);

  
  const setReportQtyOverride = (
    moduleId: string,
    kind: "material" | "frame",
    lineId: string,
    value: string
  ) => {
    setModules((prev) =>
      prev.map((m) => {
        if (m.id !== moduleId) return m;
        if (kind === "material") {
          return {
            ...m,
            materials: (m.materials || []).map((l) =>
              l.id === lineId ? { ...l, qty_override: value } : l
            ),
          };
        }
        return {
          ...m,
          frame: (m.frame || []).map((l) =>
            l.id === lineId ? { ...l, qty_override: value } : l
          ),
        };
      })
    );
    // sync form ถ้ากำลังแก้โมดูลเดียวกัน
    setForm((f) => {
      if (f.id !== moduleId) return f;
      if (kind === "material") {
        return {
          ...f,
          materials: (f.materials || []).map((l) =>
            l.id === lineId ? { ...l, qty_override: value } : l
          ),
        };
      }
      return {
        ...f,
        frame: (f.frame || []).map((l) =>
          l.id === lineId ? { ...l, qty_override: value } : l
        ),
      };
    });
  };

  const clearReportQtyOverride = (
    moduleId: string,
    kind: "material" | "frame",
    lineId: string
  ) => setReportQtyOverride(moduleId, kind, lineId, "");

  const clearAllReportQtyOverrides = () => {
    setModules((prev) =>
      prev.map((m) => ({
        ...m,
        materials: (m.materials || []).map((l) => ({
          ...l,
          qty_override: undefined,
        })),
        frame: (m.frame || []).map((l) => ({
          ...l,
          qty_override: undefined,
        })),
      }))
    );
    setForm((f) => ({
      ...f,
      materials: (f.materials || []).map((l) => ({
        ...l,
        qty_override: undefined,
      })),
      frame: (f.frame || []).map((l) => ({
        ...l,
        qty_override: undefined,
      })),
    }));
  };

  const reportTotals = useMemo(() => {
    let material = 0;
    let labor = 0;
    let frame = 0;
    for (const r of reportRows) {
      material += r.matAmount;
      labor += r.labAmount;
      if (r.kind === "frame") frame += r.matAmount;
    }
    return {
      material,
      labor,
      frame,
      grand: material + labor,
    };
  }, [reportRows]);

  const totalSummary = useMemo(() => {
    let plan = 0;
    let slope = 0;
    modules.forEach((m) => {
      const r = calcModuleArea(m);
      plan += r.planArea;
      slope += r.slopeArea;
    });
    return { plan, slope, count: modules.length };
  }, [modules]);

  // ---------- Actions ----------
  const resetForm = () => {
    setSelectedId(null);
    setForm({
      id: uid(),
      name: "",
      level_name: "",
      pitch_deg: "35",
      sections: [createSection("ส่วนหลัก", "hip")],
      notes: "",
      materials: createDefaultMaterialLines(),
      frame: createDefaultFrameLines(),
      wall_width_m: "",
      wall_length_m: "",
    });
  };

  const handleSelect = (mod: RoofModule) => {
    setSelectedId(mod.id);
    setForm({
      ...mod,
      sections: mod.sections.map(normalizeSection),
      materials: mod.materials?.length
        ? mod.materials
            .filter((m) => m.key !== "lon_close")
            .map((m) => ({ ...m }))
        : createDefaultMaterialLines(),
      frame: mod.frame?.length
        ? mod.frame.map((f) => ({ ...f }))
        : createDefaultFrameLines(),
      wall_width_m: mod.wall_width_m || "",
      wall_length_m: mod.wall_length_m || "",
    });
    setTab("modules");
  };

  const handleSaveModule = async () => {
    if (!form.name.trim()) {
      setMessage("กรุณาใส่ชื่อโมดูล");
      return;
    }
    if (form.sections.length === 0) {
      setMessage("ต้องมีอย่างน้อย 1 ส่วน");
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const supabase = createClient();
      const name = form.name.trim();
      let elementId =
        selectedId && modules.find((m) => m.id === selectedId)?.db_id
          ? selectedId
          : null;

      if (!elementId) {
        const { data: el, error } = await supabase
          .from("project_structure_elements")
          .insert({
            project_id: projectId,
            category: "roof",
            name,
            sort_order: modules.length + 1,
          })
          .select("id")
          .single();
        if (error) throw error;
        elementId = el.id;
      } else {
        const { error } = await supabase
          .from("project_structure_elements")
          .update({ name, updated_at: new Date().toISOString() })
          .eq("id", elementId);
        if (error) throw error;
      }

      const calc = calcModuleArea(form);
      const first = form.sections[0];
      const width_m = toNum(first?.width_m);
      const length_m = toNum(first?.length_m);

      const frameWood = {
        sections: form.sections,
        materials: form.materials.filter((m) => m.key !== "lon_close"),
        frame: form.frame || createDefaultFrameLines(),
        wall_width_m: form.wall_width_m || "",
        wall_length_m: form.wall_length_m || "",
        planArea: calc.planArea,
        slopeArea: calc.slopeArea,
        ridgeLen: calc.ridgeLen,
        hipLen: calc.hipLen,
        eavesLen: calc.eavesLen,
        valleyLen: calc.valleyLen,
        bridgeLen: calc.bridgeLen,
      };

      const mat = (key: string) =>
        form.materials.find((m) => m.key === key && m.enabled);

      const covering = mat("covering");
      const ridge = mat("ridge_cap");
      const hip = mat("hip_cap");
      const endCap = mat("end_cap");
      const threeWay = mat("three_way");
      const gutter = mat("gutter");
      const insulation = mat("insulation");
      const fascia = mat("fascia");
      const valley = mat("valley");

      const inputPayload = {
        element_id: elementId,
        project_id: projectId,
        name,
        level_name: form.level_name || "",
        pitch_deg: toNum(form.pitch_deg, 35),
        width_m,
        length_m,
        roof_type: form.sections[0]?.form || "hip",
        qty: 1,
        notes: form.notes || null,
        frame_wood: frameWood,
        frame_steel: {},

        use_covering: !!covering,
        covering_mat_id: covering?.mat_id || null,
        covering_lab_id: covering?.lab_id || null,
        covering_waste: covering ? toNum(covering.waste, 1.1) : 1.1,

        use_ridge_cap: !!ridge,
        ridge_cap_mat_id: ridge?.mat_id || null,
        ridge_cap_lab_id: ridge?.lab_id || null,
        ridge_cap_len_m: ridge ? toNum(ridge.length_m) : calc.ridgeLen,

        use_hip_cap: !!hip,
        hip_cap_mat_id: hip?.mat_id || null,
        hip_cap_lab_id: hip?.lab_id || null,
        hip_cap_len_m: hip ? toNum(hip.length_m) : calc.hipLen,

        use_end_cap: !!endCap,
        end_cap_mat_id: endCap?.mat_id || null,
        end_cap_lab_id: endCap?.lab_id || null,

        use_three_way_cap: !!threeWay,
        three_way_cap_mat_id: threeWay?.mat_id || null,
        three_way_cap_lab_id: threeWay?.lab_id || null,

        use_gutter: !!gutter,
        gutter_mat_id: gutter?.mat_id || null,
        gutter_lab_id: gutter?.lab_id || null,
        gutter_len_m: gutter ? toNum(gutter.length_m) : 0,

        use_insulation: !!insulation,
        insulation_mat_id: insulation?.mat_id || null,
        insulation_lab_id: insulation?.lab_id || null,

        use_fascia_board: !!fascia,
        fascia_board_mat_id: fascia?.mat_id || null,
        fascia_board_lab_id: fascia?.lab_id || null,
      };

      const { error: e2 } = await supabase
        .from("project_roof_inputs")
        .upsert(inputPayload, { onConflict: "element_id" });
      if (e2) throw e2;

      await loadModulesFromDb(supabase);
      setSelectedId(elementId);
      setForm((prev) => ({
        ...prev,
        id: elementId!,
        db_id: elementId!,
        name,
      }));
      setMessage("บันทึกเรียบร้อย");
      setTimeout(() => setMessage(null), 2500);
    } catch (err: unknown) {
      console.error("save roof module", err);
      const msg =
        err instanceof Error
          ? err.message
          : (err as { message?: string })?.message || "บันทึกไม่สำเร็จ";
      setMessage(msg);
    } finally {
      setSaving(false);
    }
  };


  /** บันทึกทุกโมดูลจาก state ปัจจุบัน (รวมจำนวนที่แก้ในหน้าสรุป) → ไปที่ BOQ */
  const handleSaveAllForBoq = async () => {
    if (modules.length === 0) {
      setMessage("ยังไม่มีโมดูลให้บันทึก");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const supabase = createClient();
      for (const mod of modules) {
        if (!mod.db_id && !mod.id) continue;
        // ถ้าเป็นโมดูลใหม่ที่ยังไม่เคยเซฟ ข้ามหรือสร้าง
        let elementId = mod.db_id || (mod.id.startsWith("tmp") ? null : mod.id);

        if (!elementId || String(elementId).startsWith("tmp")) {
          const { data: el, error } = await supabase
            .from("project_structure_elements")
            .insert({
              project_id: projectId,
              category: "roof",
              name: mod.name || "โมดูลหลังคา",
              sort_order: modules.indexOf(mod) + 1,
            })
            .select("id")
            .single();
          if (error) throw error;
          elementId = el.id;
        } else {
          await supabase
            .from("project_structure_elements")
            .update({
              name: mod.name || "โมดูลหลังคา",
              updated_at: new Date().toISOString(),
            })
            .eq("id", elementId);
        }

        const calc = calcModuleArea(mod);
        const first = mod.sections[0];
        const width_m = toNum(first?.width_m);
        const length_m = toNum(first?.length_m);

        const frameWood = {
          sections: mod.sections,
          materials: (mod.materials || []).filter((m) => m.key !== "lon_close"),
          frame: mod.frame || createDefaultFrameLines(),
          wall_width_m: mod.wall_width_m || "",
          wall_length_m: mod.wall_length_m || "",
          planArea: calc.planArea,
          slopeArea: calc.slopeArea,
          ridgeLen: calc.ridgeLen,
          hipLen: calc.hipLen,
          eavesLen: calc.eavesLen,
          valleyLen: calc.valleyLen,
          bridgeLen: calc.bridgeLen,
        };

        const mat = (key: string) =>
          (mod.materials || []).find((m) => m.key === key && m.enabled);
        const covering = mat("covering");
        const ridge = mat("ridge_cap");
        const hip = mat("hip_cap");
        const endCap = mat("end_cap");
        const threeWay = mat("three_way");
        const gutter = mat("gutter");
        const insulation = mat("insulation");
        const fascia = mat("fascia");

        const inputPayload = {
          element_id: elementId,
          project_id: projectId,
          name: mod.name || "โมดูลหลังคา",
          level_name: mod.level_name || "",
          pitch_deg: toNum(mod.pitch_deg, 35),
          width_m,
          length_m,
          roof_type: mod.sections[0]?.form || "hip",
          qty: 1,
          notes: mod.notes || null,
          frame_wood: frameWood,
          frame_steel: {},
          use_covering: !!covering,
          covering_mat_id: covering?.mat_id || null,
          covering_lab_id: covering?.lab_id || null,
          covering_waste: covering ? toNum(covering.waste, 1.1) : 1.1,
          use_ridge_cap: !!ridge,
          ridge_cap_mat_id: ridge?.mat_id || null,
          ridge_cap_lab_id: ridge?.lab_id || null,
          ridge_cap_len_m: ridge ? toNum(ridge.length_m) : calc.ridgeLen,
          use_hip_cap: !!hip,
          hip_cap_mat_id: hip?.mat_id || null,
          hip_cap_lab_id: hip?.lab_id || null,
          hip_cap_len_m: hip ? toNum(hip.length_m) : calc.hipLen,
          use_end_cap: !!endCap,
          end_cap_mat_id: endCap?.mat_id || null,
          end_cap_lab_id: endCap?.lab_id || null,
          use_three_way_cap: !!threeWay,
          three_way_cap_mat_id: threeWay?.mat_id || null,
          three_way_cap_lab_id: threeWay?.lab_id || null,
          use_gutter: !!gutter,
          gutter_mat_id: gutter?.mat_id || null,
          gutter_lab_id: gutter?.lab_id || null,
          gutter_len_m: gutter ? toNum(gutter.length_m) : 0,
          use_insulation: !!insulation,
          insulation_mat_id: insulation?.mat_id || null,
          insulation_lab_id: insulation?.lab_id || null,
          use_fascia_board: !!fascia,
          fascia_board_mat_id: fascia?.mat_id || null,
          fascia_board_lab_id: fascia?.lab_id || null,
        };

        const { error: e2 } = await supabase
          .from("project_roof_inputs")
          .upsert(inputPayload, { onConflict: "element_id" });
        if (e2) throw e2;
      }

      await loadModulesFromDb(supabase);
      setMessage("บันทึกจำนวนไปยัง BOQ เรียบร้อย");
      setTimeout(() => setMessage(null), 3000);
    } catch (err: unknown) {
      console.error("save all roof for boq", err);
      const msg =
        err instanceof Error
          ? err.message
          : (err as { message?: string })?.message || "บันทึกไม่สำเร็จ";
      setMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+S / Cmd+S = บันทึกโมดูล
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isSave =
        (e.ctrlKey || e.metaKey) &&
        (e.key === "s" || e.key === "S");
      if (!isSave) return;
      e.preventDefault();
      if (saving) return;
      if (tab !== "modules") return;
      void handleSaveModule();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // handleSaveModule ผูก state ล่าสุดผ่าน closure ของ render นี้
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saving, tab, form, selectedId, modules]);


  const handleDeleteModule = async (id: string) => {
    if (!confirm("ลบโมดูลนี้?")) return;

    try {
      const supabase = createClient();
      await supabase.from("project_roof_inputs").delete().eq("element_id", id);
      const { error } = await supabase
        .from("project_structure_elements")
        .delete()
        .eq("id", id);
      if (error) throw error;

      await loadModulesFromDb(supabase);
      if (selectedId === id) resetForm();
      setMessage("ลบโมดูลแล้ว");
      setTimeout(() => setMessage(null), 2000);
    } catch (err) {
      console.error(err);
      setMessage("ลบไม่สำเร็จ");
    }
  };

  const updateSection = (id: string, patch: Partial<SectionForm>) => {
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    }));
  };

  const addSection = (formType: RoofFormType = "ext_gable") => {
    setForm((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        createSection(`ส่วนที่ ${prev.sections.length + 1}`, formType),
      ],
    }));
  };

  const removeSection = (id: string) => {
    setForm((prev) => {
      if (prev.sections.length <= 1) return prev;
      return {
        ...prev,
        sections: prev.sections.filter((s) => s.id !== id),
      };
    });
  };

  // ---------- Render ----------
  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-slate-500">
        กำลังโหลด...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            ถอดปริมาณหลังคา
          </h1>
          <p className="text-sm text-slate-500">
            {projectName || "โปรเจกต์"} · เลือกฟอร์มต่อส่วน ·
            คำนวณสัน/ตะเข้/เชิงชายถูกต้อง
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant={tab === "modules" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("modules")}
          >
            โมดูล
          </Button>
          <Button
            variant={tab === "summary" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("summary")}
          >
            สรุปรวม
          </Button>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {/* ==================== TAB: Modules ==================== */}
      {tab === "modules" && (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          {/* Sidebar */}
          <Card className="h-fit">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">โมดูลหลังคา</CardTitle>
                <Button size="sm" variant="outline" onClick={resetForm}>
                  + ใหม่
                </Button>
              </div>
              <CardDescription>{modules.length} โมดูล</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {modules.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-400">
                  ยังไม่มีโมดูล
                </p>
              )}
              {modules.map((m) => {
                const calc = calcModuleArea(m);
                const active = selectedId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`group flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition ${
                      active
                        ? "border-blue-300 bg-blue-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => handleSelect(m)}
                    >
                      <div className="truncate font-medium text-slate-800">
                        {m.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {calc.slopeArea.toFixed(1)} ตร.ม.
                        {m.level_name ? ` · ${m.level_name}` : ""}
                      </div>
                    </button>
                    <button
                      type="button"
                      className="shrink-0 text-xs text-red-500 opacity-0 group-hover:opacity-100"
                      onClick={() => handleDeleteModule(m.id)}
                    >
                      ลบ
                    </button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Main Form */}
          <div className="space-y-5">
            {/* ข้อมูลโมดูล */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {selectedId ? "แก้ไขโมดูล" : "โมดูลใหม่"}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>ชื่อโมดูล</Label>
                  <Input
                    value={form.name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="เช่น หลังคาชั้น 2 ส่วนหลัก"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>ชั้น / โซน</Label>
                  <Input
                    value={form.level_name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, level_name: e.target.value }))
                    }
                    placeholder="ชั้น 2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>มุมเอียง (องศา)</Label>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={80}
                      value={form.pitch_deg}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, pitch_deg: e.target.value }))
                      }
                      className="w-24"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[30, 35, 40, 45].map((d) => (
                        <Button
                          key={d}
                          type="button"
                          size="sm"
                          variant={
                            toNum(form.pitch_deg) === d ? "default" : "outline"
                          }
                          onClick={() =>
                            setForm((p) => ({ ...p, pitch_deg: String(d) }))
                          }
                        >
                          {d}°
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>หมายเหตุ</Label>
                  <Input
                    value={form.notes}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="ถ้ามี"
                  />
                </div>
              </CardContent>
            </Card>

            {/* ส่วนหลังคา */}
            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base text-white">
                      ส่วนหลังคา
                    </CardTitle>
                    <CardDescription className="text-slate-400">
                      เลือกฟอร์มต่อส่วน · สูตรสัน/ตะเข้/เชิงชายแยกตามประเภท
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => addSection("ext_gable")}
                    >
                      + ยื่นจั่ว
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => addSection("ext_hip")}
                    >
                      + ยื่นปั้นหยา
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-slate-500 text-slate-200"
                      onClick={() => addSection("hip")}
                    >
                      + ส่วนหลัก
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100">
                  <span className="font-medium text-amber-300">วิธีกรอก:</span>{" "}
                  ความกว้าง/ยาว ให้รวมระยะยื่นชายคาแล้ว (ปลายชายคาถึงปลายชายคา)
                  <br />
                  <span className="text-amber-200/90">
                    ส่วนยื่น → กว้าง = ระยะที่ยื่นออก · ยาว = ตามแนวสันของส่วนยื่น
                    · เชิงชายหลักจะหักระยะยื่นให้อัตโนมัติ
                  </span>
                </div>

                {form.sections.map((sec, idx) => {
                  const g = calcSectionGeometry(
                    sec,
                    toNum(form.pitch_deg, 35)
                  );
                  const needL1L2 = sec.form === "manila";
                  const needEndL = sec.form === "manila_hip" || sec.form === "ext_manila";

                  return (
                    <div
                      key={sec.id}
                      className="space-y-3 rounded-xl border border-slate-600 bg-slate-800 p-3"
                    >
                      {/* แถว 1: ชื่อ + ฟอร์ม + ลบ */}
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <FormPreviewSvg form={sec.form || "hip"} />
                        <div className="min-w-0 flex-1 space-y-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px_auto]">
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-400">
                                ชื่อส่วน #{idx + 1}
                              </Label>
                              <Input
                                value={sec.name}
                                onChange={(e) =>
                                  updateSection(sec.id, {
                                    name: e.target.value,
                                  })
                                }
                                placeholder="ส่วนหลัก / ส่วนยื่น"
                                className="border-slate-600 bg-slate-900 text-slate-100 placeholder:text-slate-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-400">
                                ประเภทฟอร์ม
                              </Label>
                              <select
                                value={sec.form || "hip"}
                                onChange={(e) =>
                                  updateSection(sec.id, {
                                    form: e.target.value as RoofFormType,
                                  })
                                }
                                className="flex h-10 w-full rounded-md border border-slate-600 bg-slate-900 px-3 text-sm text-slate-100"
                              >
                                <optgroup label="หลังคาหลัก">
                                  {FORM_OPTIONS.filter(
                                    (o) => o.group === "main"
                                  ).map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label="ส่วนยื่น">
                                  {FORM_OPTIONS.filter(
                                    (o) => o.group === "ext"
                                  ).map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </optgroup>
                              </select>
                            </div>
                            <div className="flex items-end">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-red-400 hover:bg-red-950 hover:text-red-300"
                                onClick={() => removeSection(sec.id)}
                                disabled={form.sections.length <= 1}
                              >
                                ลบ
                              </Button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-400">
                            {formHint(sec.form || "hip")}
                          </p>
                        </div>
                      </div>

                      {/* แถว 2: กว้าง / ยาว + L fields */}
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="space-y-1">
                          <Label className="text-xs text-slate-400">
                            {sec.form === "ext_gable"
                              ? "กว้าง / ช่วงข้ามจั่ว (ม.)"
                              : isExtForm(sec.form || "hip")
                                ? "กว้าง / ระยะยื่น (ม.)"
                                : "กว้าง (ม.)"}
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={sec.width_m}
                            onChange={(e) =>
                              updateSection(sec.id, {
                                width_m: e.target.value,
                              })
                            }
                            className="border-slate-600 bg-slate-900 text-slate-100"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-slate-400">
                            {sec.form === "ext_gable"
                              ? "ยาว ตามสันจั่ว (ม.)"
                              : isExtForm(sec.form || "hip")
                                ? "ยาว ตามแนวสัน (ม.)"
                                : "ยาว (ม.)"}
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={sec.length_m}
                            onChange={(e) =>
                              updateSection(sec.id, {
                                length_m: e.target.value,
                              })
                            }
                            className="border-slate-600 bg-slate-900 text-slate-100"
                          />
                        </div>

                        {needL1L2 && (
                          <>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-400">
                                L1 (ม.) ตามภาพ
                              </Label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={sec.l1_m}
                                onChange={(e) =>
                                  updateSection(sec.id, {
                                    l1_m: e.target.value,
                                  })
                                }
                                className="border-slate-600 bg-slate-900 text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-slate-400">
                                L2 (ม.) ตามภาพ
                              </Label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={sec.l2_m}
                                onChange={(e) =>
                                  updateSection(sec.id, {
                                    l2_m: e.target.value,
                                  })
                                }
                                className="border-slate-600 bg-slate-900 text-slate-100"
                              />
                            </div>
                          </>
                        )}

                        {needEndL && (
                          <div className="space-y-1">
                            <Label className="text-xs text-slate-400">
                              ระยะ L (ม.) ตามภาพ
                            </Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              value={sec.end_l_m}
                              onChange={(e) =>
                                updateSection(sec.id, {
                                  end_l_m: e.target.value,
                                })
                              }
                              className="border-slate-600 bg-slate-900 text-slate-100"
                            />
                          </div>
                        )}
                      </div>

                      {/* ตะเข้ราง */}
                      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-600 bg-slate-900/60 px-3 py-2">
                        <label className="flex items-center gap-2 text-sm text-slate-200">
                          <input
                            type="checkbox"
                            checked={!!sec.valley_enabled}
                            onChange={(e) =>
                              updateSection(sec.id, {
                                valley_enabled: e.target.checked,
                              })
                            }
                            className="h-4 w-4"
                          />
                          ตะเข้ราง (Valley)
                        </label>
                        {sec.valley_enabled && (
                          <div className="space-y-1">
                            <Label className="text-xs text-slate-400">
                              จำนวนจุด
                            </Label>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={sec.valley_points}
                              onChange={(e) =>
                                updateSection(sec.id, {
                                  valley_points: e.target.value,
                                })
                              }
                              className="h-9 w-24 border-slate-600 bg-slate-900 text-slate-100"
                            />
                          </div>
                        )}
                        {sec.valley_enabled && (
                          <p className="text-xs text-slate-400">
                            ความยาวตะเข้ราง ≈{" "}
                            <span className="font-medium text-violet-300">
                              {g.valley.toFixed(2)} ม.
                            </span>{" "}
                            (ตะเข้ 1 เส้น × จำนวนจุด)
                          </p>
                        )}
                      </div>

                      {/* ผลลัพธ์ย่อยต่อส่วน */}
                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-900/80 px-3 py-2 text-center text-xs sm:grid-cols-5">
                        <div>
                          <p className="text-slate-500">สัน</p>
                          <p className="font-semibold text-sky-300">
                            {g.ridge.toFixed(2)} ม.
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">
                            {sec.form === "gable" ||
                            sec.form === "ext_gable" ||
                            sec.form === "lean_to"
                              ? "จันทัน"
                              : "ตะเข้"}
                          </p>
                          <p className="font-semibold text-orange-300">
                            {g.hip.toFixed(2)} ม.
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">เชิงชาย</p>
                          <p className="font-semibold text-emerald-300">
                            {g.eaves.toFixed(2)} ม.
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">ตะเข้ราง</p>
                          <p className="font-semibold text-violet-300">
                            {g.valley.toFixed(2)} ม.
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">สะพานรับจันทัน</p>
                          <p className="font-semibold text-amber-300">
                            {g.bridge > 0 ? `${g.bridge.toFixed(2)} ม.` : "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* ผลลัพธ์โมดูลปัจจุบัน */}
            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-white">
                  พื้นที่โมดูลนี้
                </CardTitle>
                <CardDescription className="text-slate-400">
                  พื้นที่มุง = Σ(กว้าง × ยาว) × (1 / cos θ) · ความยาวตามฟอร์ม
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">มุมเอียง</p>
                    <p className="text-lg font-semibold">
                      {currentCalc.pitch}°
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">ตัวคูณ</p>
                    <p className="text-lg font-semibold">
                      {currentCalc.factor.toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">พื้นที่ฉาย</p>
                    <p className="text-lg font-semibold">
                      {currentCalc.planArea.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-900/40 p-3 ring-1 ring-emerald-500/30">
                    <p className="text-xs text-emerald-300/80">พื้นที่มุง</p>
                    <p className="text-lg font-semibold text-emerald-300">
                      {currentCalc.slopeArea.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">สันรวม</p>
                    <p className="text-lg font-semibold text-sky-300">
                      {currentCalc.ridgeLen.toFixed(2)}{" "}
                      <span className="text-sm font-normal text-slate-400">
                        ม.
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">ตะเข้/จันทัน</p>
                    <p className="text-lg font-semibold text-orange-300">
                      {currentCalc.hipLen.toFixed(2)}{" "}
                      <span className="text-sm font-normal text-slate-400">
                        ม.
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">เชิงชายรวม</p>
                    <p className="text-lg font-semibold text-emerald-300">
                      {currentCalc.eavesLen.toFixed(2)}{" "}
                      <span className="text-sm font-normal text-slate-400">
                        ม.
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">ตะเข้ราง</p>
                    <p className="text-lg font-semibold text-violet-300">
                      {currentCalc.valleyLen.toFixed(2)}{" "}
                      <span className="text-sm font-normal text-slate-400">
                        ม.
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">สะพานรับจันทัน</p>
                    <p className="text-lg font-semibold text-amber-300">
                      {currentCalc.bridgeLen > 0
                        ? currentCalc.bridgeLen.toFixed(2)
                        : "—"}{" "}
                      {currentCalc.bridgeLen > 0 && (
                        <span className="text-sm font-normal text-slate-400">
                          ม.
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {currentCalc.details.length > 0 && (
                  <div className="mt-4 overflow-hidden rounded-lg border border-slate-700">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                          <th className="px-3 py-2 text-left">ส่วน</th>
                          <th className="px-3 py-2 text-left">ฟอร์ม</th>
                          <th className="px-3 py-2 text-right">ฉาย</th>
                          <th className="px-3 py-2 text-right">ลาด</th>
                          <th className="px-3 py-2 text-right">สัน</th>
                          <th className="px-3 py-2 text-right">ตะเข้</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentCalc.details.map((d) => (
                          <tr
                            key={d.id}
                            className="border-b border-slate-800 last:border-0"
                          >
                            <td className="px-3 py-2">{d.name}</td>
                            <td className="px-3 py-2 text-slate-400">
                              {formLabel(d.form)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {d.plan.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {d.slope.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-sky-300">
                              {d.ridge.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-orange-300">
                              {d.hip.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* องค์ประกอบวัสดุหลังคา */}
            <RoofMaterialsCard
              masterItems={masterItems}
              slopeArea={currentCalc.slopeArea}
              eavesLen={currentCalc.eavesLen}
              ridgeLen={currentCalc.ridgeLen}
              hipLen={currentCalc.hipLen}
              valleyLen={currentCalc.valleyLen}
              value={form.materials}
              onChange={(lines) =>
                setForm((p) => ({ ...p, materials: lines }))
              }
            />

            {/* โครงหลังคา */}
            <RoofFrameCard
              masterItems={masterItems}
              ridgeLen={currentCalc.ridgeLen}
              hipLen={currentCalc.hipLen}
              eavesLen={currentCalc.eavesLen}
              valleyLen={currentCalc.valleyLen}
              slopeArea={currentCalc.slopeArea}
              pitchDeg={currentCalc.pitch}
              width_m={toNum(form.sections[0]?.width_m)}
              length_m={
                (form.sections || []).reduce(
                  (s, sec) => s + toNum(sec.length_m),
                  0
                ) || toNum(form.sections[0]?.length_m)
              }
              wallWidth_m={form.wall_width_m || ""}
              wallLength_m={form.wall_length_m || ""}
              onWallChange={(patch) =>
                setForm((p) => ({
                  ...p,
                  wall_width_m:
                    patch.wallWidth_m !== undefined
                      ? patch.wallWidth_m
                      : p.wall_width_m,
                  wall_length_m:
                    patch.wallLength_m !== undefined
                      ? patch.wallLength_m
                      : p.wall_length_m,
                }))
              }
              value={
                form.frame?.length
                  ? form.frame
                  : createDefaultFrameLines()
              }
              onChange={(lines) =>
                setForm((p) => ({ ...p, frame: lines }))
              }
            />

            <div className="flex gap-3">
              <Button onClick={() => void handleSaveModule()} disabled={saving}>
                {saving
                  ? "กำลังบันทึก..."
                  : selectedId
                    ? "บันทึกการแก้ไข"
                    : "เพิ่มโมดูล"}
                <span className="ml-2 hidden text-[10px] opacity-70 sm:inline">
                  Ctrl+S
                </span>
              </Button>
              <Button variant="outline" onClick={resetForm} disabled={saving}>
                ล้างฟอร์ม
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB: Summary ==================== */}
      {tab === "summary" && (
        <div className="space-y-5">
          {/* KPI */}
          <Card className="border-slate-700 bg-slate-900 text-slate-50">
            <CardHeader>
              <CardTitle className="text-white">สรุปทั้งโปรเจกต์</CardTitle>
              <CardDescription className="text-slate-400">
                พื้นที่ + มูลค่าวัสดุ / โครง / ค่าแรง จากทุกโมดูล
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl bg-slate-800 p-4">
                  <p className="text-xs text-slate-400">จำนวนโมดูล</p>
                  <p className="text-2xl font-semibold">{totalSummary.count}</p>
                </div>
                <div className="rounded-xl bg-slate-800 p-4">
                  <p className="text-xs text-slate-400">พื้นที่ฉาย</p>
                  <p className="text-2xl font-semibold">
                    {totalSummary.plan.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-900/40 p-4 ring-1 ring-emerald-500/30">
                  <p className="text-xs text-emerald-300/80">พื้นที่มุง</p>
                  <p className="text-2xl font-semibold text-emerald-300">
                    {totalSummary.slope.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-800 p-4">
                  <p className="text-xs text-slate-400">วัสดุหลังคา</p>
                  <p className="text-lg font-semibold text-sky-300">
                    {reportTotals.material.toLocaleString("th-TH", {
                      maximumFractionDigits: 0,
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-800 p-4">
                  <p className="text-xs text-slate-400">โครง + เหล็ก</p>
                  <p className="text-lg font-semibold text-orange-300">
                    {reportTotals.frame.toLocaleString("th-TH", {
                      maximumFractionDigits: 0,
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-900/30 p-4 ring-1 ring-amber-500/30">
                  <p className="text-xs text-amber-300/80">รวมทั้งหมด</p>
                  <p className="text-lg font-semibold text-amber-200">
                    {(reportTotals.grand).toLocaleString("th-TH", {
                      maximumFractionDigits: 0,
                    })}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    ค่าแรง{" "}
                    {reportTotals.labor.toLocaleString("th-TH", {
                      maximumFractionDigits: 0,
                    })}{" "}
                    บาท
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ตารางพื้นที่แต่ละโมดูล */}
          <Card className="border-slate-700 bg-slate-900 text-slate-50">
            <CardHeader>
              <CardTitle className="text-base text-white">
                พื้นที่ / เรขาคณิต แต่ละโมดูล
              </CardTitle>
            </CardHeader>
            <CardContent>
              {modules.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  ยังไม่มีโมดูล
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-700">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700 bg-slate-800 text-slate-400">
                        <th className="px-3 py-2 text-left">โมดูล</th>
                        <th className="px-3 py-2 text-left">ชั้น</th>
                        <th className="px-3 py-2 text-right">มุม</th>
                        <th className="px-3 py-2 text-right">ฉาย</th>
                        <th className="px-3 py-2 text-right">มุง</th>
                        <th className="px-3 py-2 text-right">สัน</th>
                        <th className="px-3 py-2 text-right">ตะเข้</th>
                        <th className="px-3 py-2 text-right">เชิงชาย</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modules.map((m) => {
                        const c = calcModuleArea(m);
                        return (
                          <tr
                            key={m.id}
                            className="border-b border-slate-800 last:border-0"
                          >
                            <td className="px-3 py-2 font-medium">{m.name}</td>
                            <td className="px-3 py-2 text-slate-400">
                              {m.level_name || "-"}
                            </td>
                            <td className="px-3 py-2 text-right">{c.pitch}°</td>
                            <td className="px-3 py-2 text-right">
                              {c.planArea.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-emerald-400">
                              {c.slopeArea.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-sky-400">
                              {c.ridgeLen.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right text-orange-400">
                              {c.hipLen.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {c.eavesLen.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ตาราง BOQ — แยกราคาวัสดุ / ค่าแรง */}
          <Card className="border-slate-700 bg-slate-900 text-slate-50">
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base text-white">
                    รายการวัสดุ · โครง · ค่าแรง
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    แก้จำนวนได้ตรง ๆ · รีเซ็ตกลับสูตรได้ · กดบันทึกไปยัง BOQ เพื่อส่งจำนวนที่แก้
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-slate-600 text-slate-200"
                    onClick={() => {
                      if (
                        confirm(
                          "รีเฟรชจำนวนทั้งหมดกลับเป็นค่าจากสูตรระบบ?"
                        )
                      ) {
                        clearAllReportQtyOverrides();
                      }
                    }}
                  >
                    รีเฟรชจำนวนจากระบบ
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="shrink-0 bg-emerald-600 text-white hover:bg-emerald-500"
                    disabled={saving || modules.length === 0}
                    onClick={() => void handleSaveAllForBoq()}
                  >
                    {saving ? "กำลังบันทึก..." : "บันทึกไปยัง BOQ"}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {reportRows.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  ยังไม่มีรายการ — เลือกวัสดุ/โครงในแท็บโมดูลก่อน
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-700">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700 bg-slate-800 text-slate-400">
                        <th className="px-3 py-2 text-left">รายการ</th>
                        <th className="px-3 py-2 text-left">ประเภท</th>
                        <th className="px-3 py-2 text-right">จำนวน</th>
                        <th className="px-3 py-2 text-left">หน่วย</th>
                        <th className="px-3 py-2 text-right">ราคาวัสดุ</th>
                        <th className="px-3 py-2 text-right">ราคาค่าแรง</th>
                        <th className="px-3 py-2 text-right">เงินวัสดุ</th>
                        <th className="px-3 py-2 text-right">เงินค่าแรง</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        // จัดกลุ่มตาม ชั้น + โมดูล
                        const groups: {
                          key: string;
                          title: string;
                          rows: typeof reportRows;
                        }[] = [];
                        for (const r of reportRows) {
                          const key = `${r.level}||${r.moduleName}`;
                          let g = groups.find((x) => x.key === key);
                          if (!g) {
                            g = {
                              key,
                              title:
                                r.level && r.level !== "-"
                                  ? `${r.level} · ${r.moduleName}`
                                  : r.moduleName,
                              rows: [],
                            };
                            groups.push(g);
                          }
                          g.rows.push(r);
                        }
                        return groups.flatMap((g) => [
                            <tr key={`h-${g.key}`} className="bg-slate-800/90">
                              <td
                                colSpan={8}
                                className="px-3 py-2 text-sm font-semibold text-slate-200"
                              >
                                {g.title}
                              </td>
                            </tr>,
                            ...g.rows.map((r, i) => (
                              <tr
                                key={`${g.key}-${i}`}
                                className="border-b border-slate-800"
                              >
                                <td className="px-3 py-2">
                                  <div>{r.item}</div>
                                  {r.code && (
                                    <div className="text-xs text-slate-500">
                                      {r.code}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={
                                      r.kind === "material"
                                        ? "text-sky-400"
                                        : "text-orange-400"
                                    }
                                  >
                                    {r.kind === "material" ? "วัสดุ" : "โครง"}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <div className="inline-flex flex-col items-end gap-0.5">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={
                                        Number.isFinite(r.qty)
                                          ? String(
                                              Math.round(r.qty * 1000) / 1000
                                            )
                                          : ""
                                      }
                                      onChange={(e) =>
                                        setReportQtyOverride(
                                          r.moduleId,
                                          r.kind,
                                          r.lineId,
                                          e.target.value
                                        )
                                      }
                                      className={`h-8 w-24 rounded border bg-slate-900 px-2 text-right text-sm ${
                                        r.qtyOverridden
                                          ? "border-amber-500 text-amber-200"
                                          : "border-slate-600 text-slate-100"
                                      }`}
                                      title={
                                        r.qtyOverridden
                                          ? `แก้เอง · ค่าจากระบบ ${r.qtyAuto.toFixed(2)}`
                                          : "ค่าจากสูตรระบบ — แก้ได้"
                                      }
                                    />
                                    {r.qtyOverridden && (
                                      <button
                                        type="button"
                                        className="text-[10px] text-sky-400 hover:underline"
                                        onClick={() =>
                                          clearReportQtyOverride(
                                            r.moduleId,
                                            r.kind,
                                            r.lineId
                                          )
                                        }
                                      >
                                        รีเซ็ต ({r.qtyAuto.toFixed(2)})
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-slate-400">
                                  {r.unit}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {r.matPrice.toLocaleString("th-TH", {
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {r.labPrice.toLocaleString("th-TH", {
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {r.matAmount.toLocaleString("th-TH", {
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {r.labAmount.toLocaleString("th-TH", {
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                              </tr>
                            )),
                          ]);
                      })()}
                      <tr className="bg-slate-800/80 font-semibold">
                        <td className="px-3 py-3" colSpan={6}>
                          รวมทั้งสิ้น
                        </td>
                        <td className="px-3 py-3 text-right text-sky-300">
                          {reportTotals.material.toLocaleString("th-TH", {
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-3 py-3 text-right text-violet-300">
                          {reportTotals.labor.toLocaleString("th-TH", {
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                      <tr className="bg-amber-950/40 font-semibold">
                        <td className="px-3 py-3" colSpan={7}>
                          รวมวัสดุ + ค่าแรง
                        </td>
                        <td className="px-3 py-3 text-right text-amber-300">
                          {reportTotals.grand.toLocaleString("th-TH", {
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
