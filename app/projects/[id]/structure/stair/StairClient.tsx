/**
 * StairClient.with-report.tsx
 * สำเนาที่เพิ่ม UI Report แบบ footing (แก้จำนวน + บันทึก BOQ)
 * ใช้แทน StairClient.tsx เดิม + ต้องใช้ ReportByLevel.enhanced.tsx
 */
"use client";

import { useEffect, useMemo, useState } from "react";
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
import CheckResultTable from "@/components/check/CheckResultTable";
import ReportByLevel from "@/components/report/ReportByLevel";

import MasterSelect from "@/components/MasterSelect";
import { filterMaster } from "@/lib/masterFilter";
import type {
  StairFormValues,
  StairCalcResult,
  StairMaterialLine,
  StairSavedRow,
} from "@/types/stair";
import { calcStair } from "@/lib/stair/calcStair";

type MasterOpt = {
  id: string;
  name: string;
  short_name?: string | null;
  code?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  item_type?: string | null;
  category?: string | null;
  sub_category?: string | null;
  default_waste?: number | null;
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
  waste_factor?: number;
};

type Tab = "add" | "check" | "report";


const LEVELS = [
  "ชั้นที่ 1 ( Ground floor level )",
  "ชั้นที่ 2 ( Ground level, 2nd floor )",
  "ชั้นที่ 3 ( Ground level, 3rd floor )",
  "ชั้นที่ 4 ( Ground level, 4th floor )",
  "ชั้นที่ 5 ( Ground level, 5th floor )",
  "ชั้น หลังคา ( Roof level )",
];

const emptyForm = (): StairFormValues => ({
  name: "",
  floorLabel: LEVELS[0],

  landWidth: 0,
  landLength: 0,
  landThick: 0.2,
  landQty: 1,
  landConcreteMatId: "",
  landConcreteLabId: "",
  landFormMatId: "",
  landFormLabId: "",
  landPropMatId: "",
  landPropRate: 2,
  landBarWMatId: "",
  landBarWSpace: 0.15,
  landBarWCover: 0.025,
  landBarWHook: 0.24,
  landBarLMatId: "",
  landBarLSpace: 0.2,
  landBarLCover: 0.025,
  landBarLHook: 0.24,
  landBarLL2: 0,
  landRebarLabId: "",
    landBarWLenAuto: true,
  landBarWBarLen: 0,
  landBarLLenAuto: true,
  landBarLBarLen: 0,

  stepWidth: 0,
  stepGoing: 0,
  stepRiser: 0,
  stepQty: 0,
  stepConcreteMatId: "",
  stepConcreteLabId: "",
  stepFormMatId: "",
  stepFormLabId: "",
  stepBattenMatId: "",
  stepBattenRate: 0,
  stepNoseMatId: "",
  stepNosePoints: 1,
  stepNoseCover: 0.025,
  stepNoseHook: 0.24,
  stepRiserBarMatId: "",
  stepRiserBarSpace: 0.15,
  stepRiserBarHook: 0.24,
  stepL3SMatId: "",
  stepL3SSpace: 0.2,
  stepL3SLength: 0,
  stepL3SHook: 0.24,
  stepL3SStb: 0.4,
  stepL3SCover: 0.025,
  stepL3AllFlights: false,
  stepL3LMatId: "",
  stepL3LSpace: 0.15,
  stepL3LHook: 0.24,
    stepRebarLabId: "",
  stepNoseLenAuto: true,
  stepNoseBarLen: 0,
  stepRiserLenAuto: true,
  stepRiserBarLen: 0,
  stepL3SLenAuto: true,
  stepL3SBarLen: 0,
  stepL3LLenAuto: true,
  stepL3LBarLen: 0,
  

  softWidth: 0,
  softThick: 0.2,
  softQty: 1,
  softConcreteMatId: "",
  softConcreteLabId: "",
  softFormMatId: "",
  softFormLabId: "",
  softPropMatId: "",
  softPropRate: 2,
  softBarWMatId: "",
  softBarWSpace: 0.15,
  softBarWCover: 0.025,
  softBarWHook: 0.24,
  softBarLMatId: "",
  softBarLSpace: 0.2,
  softBarLCover: 0.025,
  softBarLHook: 0.24,
  softBarLStb: 0.4,
    softRebarLabId: "",
  softBarWLenAuto: true,
  softBarWBarLen: 0,
  softBarLLenAuto: true,
  softBarLBarLen: 0,
});

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-md border border-slate-700 bg-slate-950/40 p-3">
      <p className="text-sm font-medium">{title}</p>
      {children}
    </div>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: number;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        step="any"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </Field>
  );
}
function barCount(span: number, spacing: number) {
  if (spacing <= 0) return 0;
  // กัน floating point เช่น 1.2/0.2 = 5.999999...
  return Math.floor(span / spacing + 1e-9) + 1;
}
/** แปลงปริมาณเหล็กเป็นจำนวนเส้น
 *  - ถ้า unit เป็น กก./kg  → เส้น = กก. / (นน.ต่อม. × ยาวต่อเส้น)
 *  - ถ้า unit เป็น ม./m    → เส้น = ม. / ยาวต่อเส้น
 *  barLenM ถ้าไม่รู้ใช้ 10 ม. (เหล็กเส้นมาตรฐาน)
 */
function toBarQty(
  qty: number,
  unit: string,
  unitWeightKgPerM: number | null | undefined,
  barLenM: number = 10
): { qty: number; unit: string } {
  if (qty <= 0 || barLenM <= 0) return { qty, unit };

  const u = (unit || "").toLowerCase();
  const isKg = u.includes("กก") || u.includes("kg");
  const isM =
    u === "ม" ||
    u === "ม." ||
    u.includes("เมตร") ||
    u === "m" ||
    u.startsWith("m.");

  if (isKg) {
    const uw = Number(unitWeightKgPerM) || 0;
    if (uw <= 0) return { qty, unit }; // ไม่มีนน./ม. แปลงไม่ได้
    const kgPerBar = uw * barLenM;
    if (kgPerBar <= 0) return { qty, unit };
    return { qty: qty / kgPerBar, unit: "เส้น" };
  }

  if (isM) {
    return { qty: qty / barLenM, unit: "เส้น" };
  }

  return { qty, unit };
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
        <div className="text-slate-400">จำนวนเส้น</div>
        <div className="font-medium tabular-nums">
          {count.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
        </div>
      </div>
      <div>
        <div className="text-slate-400">ยาว/เส้น (ม.)</div>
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

export function StairClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [projectName, setProjectName] = useState("");
  const [tab, setTab] = useState<Tab>("add");
  const [form, setForm] = useState<StairFormValues>(emptyForm());
  const [result, setResult] = useState<StairCalcResult | null>(null);
  const [masterItems, setMasterItems] = useState<MasterOpt[]>([]);
  const [savedList, setSavedList] = useState<StairSavedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [guideOpen, setGuideOpen] = useState<string | null>(null);
// ค่า = path รูปที่เปิด เช่น "/guides/stair/01-rebar.svg" หรือ null = ปิด
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
    const [checkId, setCheckId] = useState("");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
    const [reportRows, setReportRows] = useState<
    {
      level_name: string;
      item_name: string;
      item_code?: string | null;
      unit: string;
      quantity: number;
      amount_mat: number;
      amount_lab: number;
      waste_factor?: number;
      item_id?: string | null;
      item_type?: string | null;
      unit_price?: number | null;
      quantity_raw?: number;
      quantity_with_waste?: number;
      amount_raw?: number;
      amount_with_waste?: number;
    }[]
  >([]);
  const [reportWaste, setReportWaste] = useState(true);
  const [reportAsBar, setReportAsBar] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [savingReport, setSavingReport] = useState(false);
  const [cloneFromName, setCloneFromName] = useState<string | null>(null);

  const set = <K extends keyof StairFormValues>(
    key: K,
    value: StairFormValues[K]
  ) => setForm((prev) => ({ ...prev, [key]: value }));

  const num = (key: keyof StairFormValues, v: string) => {
    const n = parseFloat(v);
    set(key, (Number.isFinite(n) ? n : 0) as never);
  };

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

  /** แปลง Master → รูปแบบ shared MasterSelect (มีอักษรวิ่ง) */
  const toItems = (list: MasterOpt[]) =>
    list.map((i) => ({
      id: i.id,
      name: i.short_name ? `${i.short_name} — ${i.name}` : i.name,
      code: i.code ?? undefined,
      unit: i.unit ?? undefined,
    }));

  /**
   * รายการแนะนำตามหมวดอยู่บน · ตามด้วยรายการอื่นทั้งหมด (รวมคลังบริษัท)
   * ไม่ใช้ withFallback แบบ "ว่างถึงค่อยโชว์ทั้งหมด" เพราะถ้ามีวัสดุระบบอยู่แล้ว
   * รายการคลังจะไม่ถูกเติม
   */
  const mergePreferred = (preferred: MasterOpt[], all: MasterOpt[]) => {
    const seen = new Set(preferred.map((x) => x.id));
    return [...preferred, ...all.filter((x) => !seen.has(x.id))];
  };

  const allMat = filterItems("material");
  const allLab = filterItems("labor");

  const optsConcreteMat = toItems(
    mergePreferred(filterMaster(masterItems, "material", ["คอนกรีต"]), allMat)
  );
  const optsConcreteLab = toItems(
    mergePreferred(filterMaster(masterItems, "labor", ["คอนกรีต"]), allLab)
  );
  const optsFormMat = toItems(
    mergePreferred(filterMaster(masterItems, "material", ["ไม้แบบ"]), allMat)
  );
  const optsFormLab = toItems(
    mergePreferred(filterMaster(masterItems, "labor", ["ไม้แบบ"]), allLab)
  );
  const optsRebarMat = toItems(
    mergePreferred(filterMaster(masterItems, "material", ["เหล็กเส้น"]), allMat)
  );
  const optsRebarLab = toItems(
    mergePreferred(filterMaster(masterItems, "labor", ["เหล็กเส้น"]), allLab)
  );

   useEffect(() => {
    let cancelled = false;
    (async () => {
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
        .select("name, organization_id")
        .eq("id", projectId)
        .single();

      if (cancelled) return;
      setProjectName(project?.name || "");
      const orgId = project?.organization_id as string | null | undefined;

      let master: MasterOpt[] = [];
      if (orgId) {
        const matRes = await supabase
          .from("master_items")
          .select(
            "id, name, short_name, code, unit, unit_price, unit_weight, item_type, category, sub_category, default_waste"
          )
          .eq("is_active", true)
          .eq("scope", "org")
          .eq("organization_id", orgId)
          .order("name");
        master = (matRes.data as MasterOpt[]) || [];
      }
      setMasterItems(master);

      const listRes = await supabase
        .from("project_stair_inputs")
        .select("id, name, floor_label, updated_at")
        .eq("project_id", projectId)
        .order("updated_at", { ascending: false });

      if (cancelled) return;
      setSavedList(listRes.data || []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, router]);

  const liveResult = useMemo(() => calcStair(form), [form]);

    const landBarPreview = useMemo(() => {
    const ก = form.landWidth;
    const ย = form.landLength;
    const จ = form.landQty || 1;

    // ----- ด้านยาว + L2 คิดก่อน -----
    // ความยาวอัตโนมัติ = ยาวชาน - 2*cover + L2 + งอ
    const lAutoLen = Math.max(
      ย - 2 * form.landBarLCover + form.landBarLL2 + form.landBarLHook,
      0
    );
    // ถ้าติ๊ก auto ใช้ค่านี้ ถ้าไม่ติ๊กใช้ค่าที่พิมพ์เอง
    const lLen = form.landBarLLenAuto ? lAutoLen : form.landBarLBarLen;
    // จำนวนเส้น = (กว้าง / ระยะ@) ปัดแบบ barCount × จำนวนชาน
    const lCount = barCount(ก, form.landBarLSpace) * จ;
    const lMeters = lCount * lLen;

    // ----- ด้านกว้าง -----
    // ความยาวอัตโนมัติ = กว้าง - 2*cover + งอ
    const wAutoLen = Math.max(
      ก - 2 * form.landBarWCover + form.landBarWHook,
      0
    );
    const wLen = form.landBarWLenAuto ? wAutoLen : form.landBarWBarLen;
    // จำนวน = (ความยาว/เส้น ของด้านยาว) / ระยะ@ × จำนวนชาน
    const wCount =
      form.landBarWSpace > 0 ? (lLen / form.landBarWSpace) * จ : 0;
    const wMeters = wCount * wLen;

    return {
      w: { count: wCount, autoLen: wAutoLen, len: wLen, meters: wMeters },
      l: { count: lCount, autoLen: lAutoLen, len: lLen, meters: lMeters },
    };
  }, [form]);

    const stepBarPreview = useMemo(() => {
    const ก = form.stepWidth;
    const ลูกตั้ง = form.stepRiser;
    const nStep = form.stepQty || 0;
    const nFlight = form.softQty || 1;
    const flights = form.stepL3AllFlights ? nFlight : 1;

    // จมูกบันได
    const noseAuto = Math.max(ก - 2 * form.stepNoseCover + form.stepNoseHook, 0);
    const noseLen = form.stepNoseLenAuto ? noseAuto : form.stepNoseBarLen;
    const noseCount = nStep * nFlight * (form.stepNosePoints || 1);

       // เหล็กลูกขั้น
    // จำนวน = (กว้างขั้น / @ + 1) × จำนวนช่วงท้อง
    // ความยาว/เส้น = ลูกนอน + (ลูกตั้ง × จำนวนขั้น) + งอ
    const riserAuto = Math.max(
      form.stepGoing + form.stepRiser * nStep + form.stepRiserBarHook,
      0
    );
    const riserLen = form.stepRiserLenAuto ? riserAuto : form.stepRiserBarLen;
    const riserCount =
      (form.stepRiserBarSpace > 0
        ? Math.floor(ก / form.stepRiserBarSpace) + 1
        : 0) * nFlight;

    // L3 ทางสั้น
    // ความยาว = STB + ความยาว L3 + งอ − cover
    // จำนวน = (กว้างขั้น / @ + 1) × เงื่อนไขช่วง
    const l3sAuto = Math.max(
      form.stepL3SStb + form.stepL3SLength + form.stepL3SHook - form.stepL3SCover,
      0
    );
    const l3sLen = form.stepL3SLenAuto ? l3sAuto : form.stepL3SBarLen;
    const l3sCount =
      (form.stepL3SSpace > 0
        ? Math.floor(ก / form.stepL3SSpace) + 1
        : 0) * flights;

    // L3 ทางยาว (ใช้ความยาว L3 สั้นมาช่วยคิดจำนวน)
    const l3lAuto = Math.max(ก - 2 * form.stepL3SCover + form.stepL3LHook, 0);
    const l3lLen = form.stepL3LLenAuto ? l3lAuto : form.stepL3LBarLen;
    const l3lCount =
      form.stepL3LSpace > 0
        ? (l3sLen / form.stepL3LSpace + 1) * flights
        : 0;

    return {
      nose: {
        count: noseCount,
        autoLen: noseAuto,
        len: noseLen,
        meters: noseCount * noseLen,
      },
      riser: {
        count: riserCount,
        autoLen: riserAuto,
        len: riserLen,
        meters: riserCount * riserLen,
      },
      l3s: {
        count: l3sCount,
        autoLen: l3sAuto,
        len: l3sLen,
        meters: l3sCount * l3sLen,
      },
      l3l: {
        count: l3lCount,
        autoLen: l3lAuto,
        len: l3lLen,
        meters: l3lCount * l3lLen,
      },
    };
  }, [form]);

  const softBarPreview = useMemo(() => {
    const ก = form.softWidth;
    const จ = form.softQty || 1;
    const ลาด =
      Math.sqrt(form.stepGoing ** 2 + form.stepRiser ** 2) * (form.stepQty || 0);
    const ยชาน = form.landLength;

    // ด้านยาว: จำนวน = (ก / @ + 1) × จ
    // ยาวเส้น = STB + ยชาน + ลาด − 2cover + งอ
    const lAuto = Math.max(
      form.softBarLStb + ยชาน + ลาด - 2 * form.softBarLCover + form.softBarLHook,
      0
    );
    const lLen = form.softBarLLenAuto ? lAuto : form.softBarLBarLen;
       const lCount =
      form.softBarLSpace > 0
        ? (Math.floor(ก / form.softBarLSpace + 1e-9) + 1) * จ
        : 0;

    // ด้านกว้าง: จำนวน = (ยาวเส้นด้านยาว / @ + 1) × จ
    // ยาวเส้น = ก − 2cover + งอ
    const wAuto = Math.max(ก - 2 * form.softBarWCover + form.softBarWHook, 0);
    const wLen = form.softBarWLenAuto ? wAuto : form.softBarWBarLen;
        const wCount =
      form.softBarWSpace > 0
        ? (Math.floor(lLen / form.softBarWSpace + 1e-9) + 1) * จ
        : 0;

    return {
      w: {
        count: wCount,
        autoLen: wAuto,
        len: wLen,
        meters: wCount * wLen,
      },
      l: {
        count: lCount,
        autoLen: lAuto,
        len: lLen,
        meters: lCount * lLen,
      },
    };
  }, [form]);

  const handleCheck = () => {
    setResult(liveResult);
    setTab("check");
    setMessage("คำนวณเรียบร้อย");
  };

  const handleAdd = () => {
  setForm(emptyForm());
  setResult(null);
  setCloneFromName(null);
  setMessage("พร้อมเพิ่มรายการใหม่");
  setTab("add");
};

  const toRow = (f: StairFormValues) => ({
    project_id: projectId,
    name: f.name || null,
    floor_label: f.floorLabel || null,
    land_width: f.landWidth,
    land_length: f.landLength,
    land_thick: f.landThick,
    land_qty: f.landQty,
    land_concrete_mat_id: f.landConcreteMatId || null,
    land_concrete_lab_id: f.landConcreteLabId || null,
    land_form_mat_id: f.landFormMatId || null,
    land_form_lab_id: f.landFormLabId || null,
    land_prop_mat_id: f.landPropMatId || null,
    land_prop_rate: f.landPropRate,
    land_bar_w_mat_id: f.landBarWMatId || null,
    land_bar_w_space: f.landBarWSpace,
    land_bar_w_cover: f.landBarWCover,
    land_bar_w_hook: f.landBarWHook,
    land_bar_l_mat_id: f.landBarLMatId || null,
    land_bar_l_space: f.landBarLSpace,
    land_bar_l_cover: f.landBarLCover,
    land_bar_l_hook: f.landBarLHook,
    land_bar_l_l2: f.landBarLL2,
    land_rebar_lab_id: f.landRebarLabId || null,
    step_width: f.stepWidth,
    step_going: f.stepGoing,
    step_riser: f.stepRiser,
    step_qty: f.stepQty,
    step_concrete_mat_id: f.stepConcreteMatId || null,
    step_concrete_lab_id: f.stepConcreteLabId || null,
    step_form_mat_id: f.stepFormMatId || null,
    step_form_lab_id: f.stepFormLabId || null,
    step_batten_mat_id: f.stepBattenMatId || null,
    step_batten_rate: f.stepBattenRate,
    step_nose_mat_id: f.stepNoseMatId || null,
    step_nose_points: f.stepNosePoints,
    step_nose_cover: f.stepNoseCover,
    step_nose_hook: f.stepNoseHook,
    step_riser_bar_mat_id: f.stepRiserBarMatId || null,
    step_riser_bar_space: f.stepRiserBarSpace,
    step_riser_bar_hook: f.stepRiserBarHook,
    step_l3s_mat_id: f.stepL3SMatId || null,
    step_l3s_space: f.stepL3SSpace,
    step_l3s_length: f.stepL3SLength,
    step_l3s_hook: f.stepL3SHook,
    step_l3s_stb: f.stepL3SStb,
    step_l3s_cover: f.stepL3SCover,
    step_l3_all_flights: f.stepL3AllFlights,
    step_l3l_mat_id: f.stepL3LMatId || null,
    step_l3l_space: f.stepL3LSpace,
    step_l3l_hook: f.stepL3LHook,
    step_rebar_lab_id: f.stepRebarLabId || null,
    soft_width: f.softWidth,
    soft_thick: f.softThick,
    soft_qty: f.softQty,
    soft_concrete_mat_id: f.softConcreteMatId || null,
    soft_concrete_lab_id: f.softConcreteLabId || null,
    soft_form_mat_id: f.softFormMatId || null,
    soft_form_lab_id: f.softFormLabId || null,
    soft_prop_mat_id: f.softPropMatId || null,
    soft_prop_rate: f.softPropRate,
    soft_bar_w_mat_id: f.softBarWMatId || null,
    soft_bar_w_space: f.softBarWSpace,
    soft_bar_w_cover: f.softBarWCover,
    soft_bar_w_hook: f.softBarWHook,
    soft_bar_l_mat_id: f.softBarLMatId || null,
    soft_bar_l_space: f.softBarLSpace,
    soft_bar_l_cover: f.softBarLCover,
    soft_bar_l_hook: f.softBarLHook,
    soft_bar_l_stb: f.softBarLStb,
    soft_rebar_lab_id: f.softRebarLabId || null,
    land_bar_w_len_auto: f.landBarWLenAuto,
land_bar_w_bar_len: f.landBarWBarLen,
land_bar_l_len_auto: f.landBarLLenAuto,
land_bar_l_bar_len: f.landBarLBarLen,
  });

   const handleSave = async () => {
    const name = form.name.trim();

    if (!name) {
      setMessage("กรุณาใส่ชื่อชิ้นงาน");
      return;
    }

    // กันชื่อซ้ำต้นฉบับที่โคลน
    if (cloneFromName && name === cloneFromName) {
      setMessage(
        `ชื่อ「${name}」ซ้ำกับต้นฉบับที่โคลน — เปลี่ยนชื่อก่อนบันทึก (เช่น F2)`
      );
      return;
    }

    // กันชื่อซ้ำรายการอื่นในโปรเจกต์ (ยกเว้นตอนแก้รายการเดิม)
    const dup = savedList.find(
      (x) =>
        x.id !== form.id &&
        String(x.name || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      setMessage(`ชื่อ「${name}」มีอยู่แล้วในโปรเจกต์ — ใช้ชื่ออื่น`);
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const r = calcStair(form);
      setResult(r);

      const row = toRow(form);
      const payload = form.id ? { id: form.id, ...row } : row;

      const { data: input, error: e1 } = await supabase
        .from("project_stair_inputs")
        .upsert(payload)
        .select("id, name, floor_label, updated_at")
        .single();
      if (e1) throw e1;

      const boqRows = linesToRows(r.lines, form);
      const { error: e2 } = await supabase.from("project_stair_results").upsert(
        {
          project_id: projectId,
          input_id: input.id,
          payload: {
            ...r,
            result_rows: boqRows.map((x) => ({
              item_name: x.item_name,
              item_type: x.item_type,
              unit: x.unit,
              quantity_raw: x.quantity_raw,
              quantity_with_waste:
                x.quantity_raw *
                (x.waste_factor && x.waste_factor > 0 ? x.waste_factor : 1),
              unit_price: x.unit_price,
              amount_raw: x.amount_raw,
              amount_with_waste:
                x.amount_raw *
                (x.waste_factor && x.waste_factor > 0 ? x.waste_factor : 1),
              item_code: x.item_code,
              item_id: x.item_id,
              level_name: form.floorLabel,
              waste_factor: x.waste_factor,
            })),
          },
        },
        { onConflict: "input_id" }
      );
      if (e2) throw e2;

      setForm((prev) => ({ ...prev, id: input.id }));
      setSavedList((prev) => {
        const rest = prev.filter((x) => x.id !== input.id);
        return [
          {
            id: input.id,
            name: input.name,
            floor_label: input.floor_label,
            updated_at: input.updated_at,
          },
          ...rest,
        ];
      });
      setCloneFromName(null);
      setMessage("บันทึกเรียบร้อย");
    } catch (err: unknown) {
      console.error(err);
      setMessage(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = async (id: string) => {
    setMessage(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("project_stair_inputs")
      .select("*")
      .eq("id", id)
      .single();
    if (error || !data) {
      setMessage(error?.message ?? "โหลดไม่สำเร็จ");
      return;
    }

    const f: StairFormValues = {
      id: data.id,
      name: data.name ?? "",
      floorLabel: data.floor_label ?? LEVELS[0],
      landWidth: data.land_width ?? 0,
      landLength: data.land_length ?? 0,
      landThick: data.land_thick ?? 0.2,
      landQty: data.land_qty ?? 1,
      landConcreteMatId: data.land_concrete_mat_id ?? "",
      landConcreteLabId: data.land_concrete_lab_id ?? "",
      landFormMatId: data.land_form_mat_id ?? "",
      landFormLabId: data.land_form_lab_id ?? "",
      landPropMatId: data.land_prop_mat_id ?? "",
      landPropRate: data.land_prop_rate ?? 2,
      landBarWMatId: data.land_bar_w_mat_id ?? "",
      landBarWSpace: data.land_bar_w_space ?? 0.15,
      landBarWCover: data.land_bar_w_cover ?? 0.025,
      landBarWHook: data.land_bar_w_hook ?? 0.24,
      landBarLMatId: data.land_bar_l_mat_id ?? "",
      landBarLSpace: data.land_bar_l_space ?? 0.2,
      landBarLCover: data.land_bar_l_cover ?? 0.025,
      landBarLHook: data.land_bar_l_hook ?? 0.24,
      landBarLL2: data.land_bar_l_l2 ?? 0,
      landRebarLabId: data.land_rebar_lab_id ?? "",
      landBarWLenAuto: data.land_bar_w_len_auto ?? true,
      landBarWBarLen: Number(data.land_bar_w_bar_len ?? 0),
      landBarLLenAuto: data.land_bar_l_len_auto ?? true,
      landBarLBarLen: Number(data.land_bar_l_bar_len ?? 0),
      stepWidth: data.step_width ?? 0,
      stepGoing: data.step_going ?? 0,
      stepRiser: data.step_riser ?? 0,
      stepQty: data.step_qty ?? 0,
      stepConcreteMatId: data.step_concrete_mat_id ?? "",
      stepConcreteLabId: data.step_concrete_lab_id ?? "",
      stepFormMatId: data.step_form_mat_id ?? "",
      stepFormLabId: data.step_form_lab_id ?? "",
      stepBattenMatId: data.step_batten_mat_id ?? "",
      stepBattenRate: data.step_batten_rate ?? 0,
      stepNoseMatId: data.step_nose_mat_id ?? "",
      stepNosePoints: (data.step_nose_points === 2 ? 2 : 1) as 1 | 2,
      stepNoseCover: data.step_nose_cover ?? 0.025,
      stepNoseHook: data.step_nose_hook ?? 0.24,
      stepRiserBarMatId: data.step_riser_bar_mat_id ?? "",
      stepRiserBarSpace: data.step_riser_bar_space ?? 0.15,
      stepRiserBarHook: data.step_riser_bar_hook ?? 0.24,
      stepL3SMatId: data.step_l3s_mat_id ?? "",
      stepL3SSpace: data.step_l3s_space ?? 0.2,
      stepL3SLength: data.step_l3s_length ?? 0,
      stepL3SHook: data.step_l3s_hook ?? 0.24,
      stepL3SStb: data.step_l3s_stb ?? 0.4,
      stepL3SCover: data.step_l3s_cover ?? 0.025,
      stepL3AllFlights: !!data.step_l3_all_flights,
      stepL3LMatId: data.step_l3l_mat_id ?? "",
      stepL3LSpace: data.step_l3l_space ?? 0.15,
      stepL3LHook: data.step_l3l_hook ?? 0.24,
      stepRebarLabId: data.step_rebar_lab_id ?? "",
            stepNoseLenAuto: data.step_nose_len_auto ?? true,
      stepNoseBarLen: Number(data.step_nose_bar_len ?? 0),
      stepRiserLenAuto: data.step_riser_len_auto ?? true,
      stepRiserBarLen: Number(data.step_riser_bar_len ?? 0),
      stepL3SLenAuto: data.step_l3s_len_auto ?? true,
      stepL3SBarLen: Number(data.step_l3s_bar_len ?? 0),
      stepL3LLenAuto: data.step_l3l_len_auto ?? true,
      stepL3LBarLen: Number(data.step_l3l_bar_len ?? 0),
      softWidth: data.soft_width ?? 0,
      softThick: data.soft_thick ?? 0.2,
      softQty: data.soft_qty ?? 1,
      softConcreteMatId: data.soft_concrete_mat_id ?? "",
      softConcreteLabId: data.soft_concrete_lab_id ?? "",
      softFormMatId: data.soft_form_mat_id ?? "",
      softFormLabId: data.soft_form_lab_id ?? "",
      softPropMatId: data.soft_prop_mat_id ?? "",
      softPropRate: data.soft_prop_rate ?? 2,
      softBarWMatId: data.soft_bar_w_mat_id ?? "",
      softBarWSpace: data.soft_bar_w_space ?? 0.15,
      softBarWCover: data.soft_bar_w_cover ?? 0.025,
      softBarWHook: data.soft_bar_w_hook ?? 0.24,
      softBarLMatId: data.soft_bar_l_mat_id ?? "",
      softBarLSpace: data.soft_bar_l_space ?? 0.2,
      softBarLCover: data.soft_bar_l_cover ?? 0.025,
      softBarLHook: data.soft_bar_l_hook ?? 0.24,
      softBarLStb: data.soft_bar_l_stb ?? 0.4,
      softRebarLabId: data.soft_rebar_lab_id ?? "",
            softBarWLenAuto: data.soft_bar_w_len_auto ?? true,
      softBarWBarLen: Number(data.soft_bar_w_bar_len ?? 0),
      softBarLLenAuto: data.soft_bar_l_len_auto ?? true,
      softBarLBarLen: Number(data.soft_bar_l_bar_len ?? 0),
     
    };

    setForm(f);
    setResult(calcStair(f));
    setCloneFromName(null);
    setTab("add");
    setMessage("โหลดรายการแล้ว");
  };

  const handleClone = async (id: string) => {
  setMessage(null);
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_stair_inputs")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    setMessage(error?.message ?? "โคลนไม่สำเร็จ");
    return;
  }

  const sourceName = String(data.name || "").trim();

  // ใช้ mapping เดียวกับ handleLoad แล้วตัด id ออก
  const f: StairFormValues = {
    // อย่าใส่ id → บันทึกจะเป็นรายการใหม่
    name: sourceName ? `${sourceName} (สำเนา)` : "",
    floorLabel: data.floor_label ?? LEVELS[0],
    landWidth: data.land_width ?? 0,
    landLength: data.land_length ?? 0,
    landThick: data.land_thick ?? 0.2,
    landQty: data.land_qty ?? 1,
    landConcreteMatId: data.land_concrete_mat_id ?? "",
    landConcreteLabId: data.land_concrete_lab_id ?? "",
    landFormMatId: data.land_form_mat_id ?? "",
    landFormLabId: data.land_form_lab_id ?? "",
    landPropMatId: data.land_prop_mat_id ?? "",
    landPropRate: data.land_prop_rate ?? 2,
    landBarWMatId: data.land_bar_w_mat_id ?? "",
    landBarWSpace: data.land_bar_w_space ?? 0.15,
    landBarWCover: data.land_bar_w_cover ?? 0.025,
    landBarWHook: data.land_bar_w_hook ?? 0.24,
    landBarLMatId: data.land_bar_l_mat_id ?? "",
    landBarLSpace: data.land_bar_l_space ?? 0.2,
    landBarLCover: data.land_bar_l_cover ?? 0.025,
    landBarLHook: data.land_bar_l_hook ?? 0.24,
    landBarLL2: data.land_bar_l_l2 ?? 0,
    landRebarLabId: data.land_rebar_lab_id ?? "",
    landBarWLenAuto: data.land_bar_w_len_auto ?? true,
    landBarWBarLen: Number(data.land_bar_w_bar_len ?? 0),
    landBarLLenAuto: data.land_bar_l_len_auto ?? true,
    landBarLBarLen: Number(data.land_bar_l_bar_len ?? 0),
    stepWidth: data.step_width ?? 0,
    stepGoing: data.step_going ?? 0,
    stepRiser: data.step_riser ?? 0,
    stepQty: data.step_qty ?? 0,
    stepConcreteMatId: data.step_concrete_mat_id ?? "",
    stepConcreteLabId: data.step_concrete_lab_id ?? "",
    stepFormMatId: data.step_form_mat_id ?? "",
    stepFormLabId: data.step_form_lab_id ?? "",
    stepBattenMatId: data.step_batten_mat_id ?? "",
    stepBattenRate: data.step_batten_rate ?? 0,
    stepNoseMatId: data.step_nose_mat_id ?? "",
    stepNosePoints: (data.step_nose_points === 2 ? 2 : 1) as 1 | 2,
    stepNoseCover: data.step_nose_cover ?? 0.025,
    stepNoseHook: data.step_nose_hook ?? 0.24,
    stepRiserBarMatId: data.step_riser_bar_mat_id ?? "",
    stepRiserBarSpace: data.step_riser_bar_space ?? 0.15,
    stepRiserBarHook: data.step_riser_bar_hook ?? 0.24,
    stepL3SMatId: data.step_l3s_mat_id ?? "",
    stepL3SSpace: data.step_l3s_space ?? 0.2,
    stepL3SLength: data.step_l3s_length ?? 0,
    stepL3SHook: data.step_l3s_hook ?? 0.24,
    stepL3SStb: data.step_l3s_stb ?? 0.4,
    stepL3SCover: data.step_l3s_cover ?? 0.025,
    stepL3AllFlights: !!data.step_l3_all_flights,
    stepL3LMatId: data.step_l3l_mat_id ?? "",
    stepL3LSpace: data.step_l3l_space ?? 0.15,
    stepL3LHook: data.step_l3l_hook ?? 0.24,
    stepRebarLabId: data.step_rebar_lab_id ?? "",
    stepNoseLenAuto: data.step_nose_len_auto ?? true,
    stepNoseBarLen: Number(data.step_nose_bar_len ?? 0),
    stepRiserLenAuto: data.step_riser_len_auto ?? true,
    stepRiserBarLen: Number(data.step_riser_bar_len ?? 0),
    stepL3SLenAuto: data.step_l3s_len_auto ?? true,
    stepL3SBarLen: Number(data.step_l3s_bar_len ?? 0),
    stepL3LLenAuto: data.step_l3l_len_auto ?? true,
    stepL3LBarLen: Number(data.step_l3l_bar_len ?? 0),
    softWidth: data.soft_width ?? 0,
    softThick: data.soft_thick ?? 0.2,
    softQty: data.soft_qty ?? 1,
    softConcreteMatId: data.soft_concrete_mat_id ?? "",
    softConcreteLabId: data.soft_concrete_lab_id ?? "",
    softFormMatId: data.soft_form_mat_id ?? "",
    softFormLabId: data.soft_form_lab_id ?? "",
    softPropMatId: data.soft_prop_mat_id ?? "",
    softPropRate: data.soft_prop_rate ?? 2,
    softBarWMatId: data.soft_bar_w_mat_id ?? "",
    softBarWSpace: data.soft_bar_w_space ?? 0.15,
    softBarWCover: data.soft_bar_w_cover ?? 0.025,
    softBarWHook: data.soft_bar_w_hook ?? 0.24,
    softBarLMatId: data.soft_bar_l_mat_id ?? "",
    softBarLSpace: data.soft_bar_l_space ?? 0.2,
    softBarLCover: data.soft_bar_l_cover ?? 0.025,
    softBarLHook: data.soft_bar_l_hook ?? 0.24,
    softBarLStb: data.soft_bar_l_stb ?? 0.4,
    softRebarLabId: data.soft_rebar_lab_id ?? "",
    softBarWLenAuto: data.soft_bar_w_len_auto ?? true,
    softBarWBarLen: Number(data.soft_bar_w_bar_len ?? 0),
    softBarLLenAuto: data.soft_bar_l_len_auto ?? true,
    softBarLBarLen: Number(data.soft_bar_l_bar_len ?? 0),
  };

   setForm(f);
  setResult(calcStair(f));
  setCloneFromName(sourceName || null);
  setTab("add");
  setMessage(null);
};

  const handleDelete = async (id: string) => {
    if (!confirm("ลบรายการนี้?")) return;
    const supabase = createClient();
    await supabase.from("project_stair_results").delete().eq("input_id", id);
    const { error } = await supabase
      .from("project_stair_inputs")
      .delete()
      .eq("id", id);
    if (error) {
      setMessage(error.message);
      return;
    }
    setSavedList((prev) => prev.filter((x) => x.id !== id));
    if (form.id === id) handleAdd();
    setMessage("ลบแล้ว");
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

      // Delete → ลบชิ้นงานที่เปิดอยู่ (ไม่ตอนกำลังพิมพ์)
      if (e.key === "Delete" && !isTyping) {
        if (tab === "add" && form.id && !saving) {
          e.preventDefault();
          void handleDelete(form.id);
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, saving, form.id]);

  const findItem = (id?: string | null) =>
    id ? masterItems.find((m) => m.id === id) : undefined;

  /** แปลง lines จาก calcStair + ราคาจาก master */
  const linesToRows = (
    lines: StairMaterialLine[],
    f: StairFormValues
  ): ResultRow[] => {
    const rows: ResultRow[] = [];

    const push = (
      line: StairMaterialLine,
      matId?: string | null,
      labId?: string | null,
      group = "บันได"
    ) => {
      if (line.qty <= 0) return;

      if (matId) {
        const m = findItem(matId);
        const price = Number(m?.unit_price || 0);
       const wasteRaw = Number(m?.default_waste ?? 0);
        const wasteMult = wasteRaw > 0 ? wasteRaw : 1;
        rows.push({
          item_name: m?.name || line.label + " (วัสดุ)",
          item_type: "material",
          unit: m?.unit || line.unit,
          quantity_raw: line.qty,
          unit_price: price,
          amount_raw: line.qty * price,
          group_name: group,
          source_key: line.key + "_mat",
          item_id: matId,
          item_code: m?.code || null,
          waste_factor: wasteMult,
        });
      } else if (!labId) {
        // รายการปริมาณอย่างเดียว (ไม่มี id)
        rows.push({
          item_name: line.label,
          item_type: "material",
          unit: line.unit,
          quantity_raw: line.qty,
          unit_price: 0,
          amount_raw: 0,
          group_name: group,
          source_key: line.key,
        });
      }

      if (labId) {
        const m = findItem(labId);
        const price = Number(m?.unit_price || 0);
        rows.push({
          item_name: m?.name || line.label + " (ค่าแรง)",
          item_type: "labor",
          unit: m?.unit || line.unit,
          quantity_raw: line.qty,
          unit_price: price,
          amount_raw: line.qty * price,
          group_name: group,
          source_key: line.key + "_lab",
          item_id: labId,
          item_code: m?.code || null,
        });
      }
    };

    for (const line of lines) {
      const k = line.key;

      // ชานพัก
      if (k === "land_concrete")
        push(line, f.landConcreteMatId, f.landConcreteLabId, "ชานพัก");
      else if (k === "land_form")
        push(line, f.landFormMatId, f.landFormLabId, "ชานพัก");
      else if (k === "land_prop")
        push(line, f.landPropMatId, null, "ชานพัก");
      else if (k.startsWith("land_bar") || k === "land_rebar_lab")
        push(
          line,
          k === "land_rebar_lab" ? null : f.landBarWMatId || f.landBarLMatId,
          k === "land_rebar_lab" ? f.landRebarLabId : null,
          "ชานพัก-เหล็ก"
        );
      // ขั้น
      else if (k === "step_concrete")
        push(line, f.stepConcreteMatId, f.stepConcreteLabId, "ขั้นบันได");
      else if (k === "step_form")
        push(line, f.stepFormMatId, f.stepFormLabId, "ขั้นบันได");
      else if (k === "step_batten")
        push(line, f.stepBattenMatId, null, "ขั้นบันได");
      else if (k.startsWith("step_") || k === "step_rebar_lab")
        push(
          line,
          k === "step_rebar_lab" ? null : f.stepNoseMatId || f.stepRiserBarMatId,
          k === "step_rebar_lab" ? f.stepRebarLabId : null,
          "ขั้น-เหล็ก"
        );
      // ท้อง
      else if (k === "soft_concrete")
        push(line, f.softConcreteMatId, f.softConcreteLabId, "ท้องบันได");
      else if (k === "soft_form")
        push(line, f.softFormMatId, f.softFormLabId, "ท้องบันได");
      else if (k === "soft_prop")
        push(line, f.softPropMatId, null, "ท้องบันได");
      else if (k.startsWith("soft_") || k === "soft_rebar_lab")
        push(
          line,
          k === "soft_rebar_lab" ? null : f.softBarWMatId || f.softBarLMatId,
          k === "soft_rebar_lab" ? f.softRebarLabId : null,
          "ท้อง-เหล็ก"
        );
      else push(line, null, null, "อื่นๆ");
    }

    return rows;
  };

  const checkGrouped = useMemo(() => {
    const map = new Map<string, ResultRow[]>();
    for (const r of results) {
      const g = r.group_name || "อื่นๆ";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(r);
    }
    return Array.from(map.entries()).map(([label, rows]) => ({
      label,
      rows: rows.map((r) => ({
        item_name: r.item_name,
        item_type: r.item_type,
        unit: r.unit,
        quantity_raw: r.quantity_raw,
        unit_price: r.unit_price,
        amount_raw: r.amount_raw,
        item_code: r.item_code ?? null,
        waste_factor: r.waste_factor,
      })),
    }));
  }, [results]);

  const loadCheckResults = async (inputId: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from("project_stair_results")
      .select("payload")
      .eq("input_id", inputId)
      .maybeSingle();

    if (data?.payload?.lines && Array.isArray(data.payload.lines)) {
      // โหลด form ของชิ้นนั้นเพื่อผูก mat/lab id
      const { data: inp } = await supabase
        .from("project_stair_inputs")
        .select("*")
        .eq("id", inputId)
        .single();
      if (inp) {
        const f = { ...emptyForm(), id: inp.id } as StairFormValues;
        // map แบบย่อ — ใช้ handleLoad logic หรือส่ง form ปัจจุบันถ้า id ตรง
        // ง่ายสุด: คำนวณใหม่จาก input
        await handleRefreshForId(inputId);
        return;
      }
    }
    setResults([]);
  };

  const handleRefreshForId = async (inputId: string) => {
    if (!inputId) return;
    setRefreshing(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("project_stair_inputs")
        .select("*")
        .eq("id", inputId)
        .single();
      if (error || !data) throw error || new Error("ไม่พบข้อมูล");

      // แปลง row → form (ใช้ชุดเดียวกับ handleLoad)
      const f: StairFormValues = {
        id: data.id,
        name: data.name ?? "",
        floorLabel: data.floor_label ?? LEVELS[0],
        landWidth: data.land_width ?? 0,
        landLength: data.land_length ?? 0,
        landThick: data.land_thick ?? 0.2,
        landQty: data.land_qty ?? 1,
        landConcreteMatId: data.land_concrete_mat_id ?? "",
        landConcreteLabId: data.land_concrete_lab_id ?? "",
        landFormMatId: data.land_form_mat_id ?? "",
        landFormLabId: data.land_form_lab_id ?? "",
        landPropMatId: data.land_prop_mat_id ?? "",
        landPropRate: data.land_prop_rate ?? 2,
        landBarWMatId: data.land_bar_w_mat_id ?? "",
        landBarWSpace: data.land_bar_w_space ?? 0.15,
        landBarWCover: data.land_bar_w_cover ?? 0.025,
        landBarWHook: data.land_bar_w_hook ?? 0.24,
        landBarLMatId: data.land_bar_l_mat_id ?? "",
        landBarLSpace: data.land_bar_l_space ?? 0.2,
        landBarLCover: data.land_bar_l_cover ?? 0.025,
        landBarLHook: data.land_bar_l_hook ?? 0.24,
        landBarLL2: data.land_bar_l_l2 ?? 0,
        landRebarLabId: data.land_rebar_lab_id ?? "",
                landBarWLenAuto: data.land_bar_w_len_auto ?? true,
        landBarWBarLen: Number(data.land_bar_w_bar_len ?? 0),
        landBarLLenAuto: data.land_bar_l_len_auto ?? true,
        landBarLBarLen: Number(data.land_bar_l_bar_len ?? 0),
        stepWidth: data.step_width ?? 0,
        stepGoing: data.step_going ?? 0,
        stepRiser: data.step_riser ?? 0,
        stepQty: data.step_qty ?? 0,
        stepConcreteMatId: data.step_concrete_mat_id ?? "",
        stepConcreteLabId: data.step_concrete_lab_id ?? "",
        stepFormMatId: data.step_form_mat_id ?? "",
        stepFormLabId: data.step_form_lab_id ?? "",
        stepBattenMatId: data.step_batten_mat_id ?? "",
        stepBattenRate: data.step_batten_rate ?? 0,
        stepNoseMatId: data.step_nose_mat_id ?? "",
        stepNosePoints: (data.step_nose_points === 2 ? 2 : 1) as 1 | 2,
        stepNoseCover: data.step_nose_cover ?? 0.025,
        stepNoseHook: data.step_nose_hook ?? 0.24,
        stepRiserBarMatId: data.step_riser_bar_mat_id ?? "",
        stepRiserBarSpace: data.step_riser_bar_space ?? 0.15,
        stepRiserBarHook: data.step_riser_bar_hook ?? 0.24,
        stepL3SMatId: data.step_l3s_mat_id ?? "",
        stepL3SSpace: data.step_l3s_space ?? 0.2,
        stepL3SLength: data.step_l3s_length ?? 0,
        stepL3SHook: data.step_l3s_hook ?? 0.24,
        stepL3SStb: data.step_l3s_stb ?? 0.4,
        stepL3SCover: data.step_l3s_cover ?? 0.025,
        stepL3AllFlights: !!data.step_l3_all_flights,
        stepL3LMatId: data.step_l3l_mat_id ?? "",
        stepL3LSpace: data.step_l3l_space ?? 0.15,
        stepL3LHook: data.step_l3l_hook ?? 0.24,
        stepRebarLabId: data.step_rebar_lab_id ?? "",
      
        stepNoseLenAuto: data.step_nose_len_auto ?? true,
        stepNoseBarLen: Number(data.step_nose_bar_len ?? 0),
        stepRiserLenAuto: data.step_riser_len_auto ?? true,
        stepRiserBarLen: Number(data.step_riser_bar_len ?? 0),
        stepL3SLenAuto: data.step_l3s_len_auto ?? true,
        stepL3SBarLen: Number(data.step_l3s_bar_len ?? 0),
        stepL3LLenAuto: data.step_l3l_len_auto ?? true,
        stepL3LBarLen: Number(data.step_l3l_bar_len ?? 0),
        softWidth: data.soft_width ?? 0,
        

        softThick: data.soft_thick ?? 0.2,
        softQty: data.soft_qty ?? 1,
        softConcreteMatId: data.soft_concrete_mat_id ?? "",
        softConcreteLabId: data.soft_concrete_lab_id ?? "",
        softFormMatId: data.soft_form_mat_id ?? "",
        softFormLabId: data.soft_form_lab_id ?? "",
        softPropMatId: data.soft_prop_mat_id ?? "",
        softPropRate: data.soft_prop_rate ?? 2,
        softBarWMatId: data.soft_bar_w_mat_id ?? "",
        softBarWSpace: data.soft_bar_w_space ?? 0.15,
        softBarWCover: data.soft_bar_w_cover ?? 0.025,
        softBarWHook: data.soft_bar_w_hook ?? 0.24,
        softBarLMatId: data.soft_bar_l_mat_id ?? "",
        softBarLSpace: data.soft_bar_l_space ?? 0.2,
        softBarLCover: data.soft_bar_l_cover ?? 0.025,
        softBarLHook: data.soft_bar_l_hook ?? 0.24,
        softBarLStb: data.soft_bar_l_stb ?? 0.4,
                softRebarLabId: data.soft_rebar_lab_id ?? "",
        softBarWLenAuto: data.soft_bar_w_len_auto ?? true,
        softBarWBarLen: Number(data.soft_bar_w_bar_len ?? 0),
        softBarLLenAuto: data.soft_bar_l_len_auto ?? true,
        softBarLBarLen: Number(data.soft_bar_l_bar_len ?? 0),
      };
        
      

      const r = calcStair(f);
      const rows = linesToRows(r.lines, f);
      setResults(rows);
      setResult(r);

      // บันทึกผลลง results (เหมือน Refresh ของพื้น)
           await supabase.from("project_stair_results").upsert(
        {
          project_id: projectId,
          input_id: inputId,
          payload: {
            ...r,
            result_rows: rows.map((x) => ({
              item_name: x.item_name,
              item_type: x.item_type,
              unit: x.unit,
              quantity_raw: x.quantity_raw,
              quantity_with_waste:
                x.quantity_raw * (x.waste_factor && x.waste_factor > 0 ? x.waste_factor : 1),
              unit_price: x.unit_price,
              amount_raw: x.amount_raw,
              amount_with_waste:
                x.amount_raw * (x.waste_factor && x.waste_factor > 0 ? x.waste_factor : 1),
              item_code: x.item_code,
              item_id: x.item_id,
              level_name: f.floorLabel,
              waste_factor: x.waste_factor,
            })),
          },
        },
        { onConflict: "input_id" }
      );
    } catch (err) {
      console.error(err);
      alert(
        "Refresh ไม่สำเร็จ: " +
          (err instanceof Error ? err.message : "เกิดข้อผิดพลาด")
      );
      setResults([]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleRefresh = () => handleRefreshForId(checkId);

   const loadReport = async (opts?: {
  waste?: boolean;
  asBar?: boolean;
}) => {
  const useWaste = opts?.waste !== undefined ? opts.waste : reportWaste;
  const useAsBar = opts?.asBar !== undefined ? opts.asBar : reportAsBar;
  setReportLoading(true);
  try {
    const supabase = createClient();
    const [{ data: inputs }, { data: results }] = await Promise.all([
      supabase
        .from("project_stair_inputs")
        .select("*")
        .eq("project_id", projectId),
      supabase
        .from("project_stair_results")
        .select("input_id, payload")
        .eq("project_id", projectId),
    ]);

    const byId = new Map((inputs || []).map((i) => [i.id, i]));
    const out: typeof reportRows = [];

    for (const res of results || []) {
      const inp = byId.get(res.input_id);
      if (!inp) continue;
      const level = String(inp.floor_label || "ไม่ระบุชั้น");

      const f: StairFormValues = {
        id: inp.id,
        name: inp.name ?? "",
        floorLabel: inp.floor_label ?? LEVELS[0],
        landWidth: inp.land_width ?? 0,
        landLength: inp.land_length ?? 0,
        landThick: inp.land_thick ?? 0.2,
        landQty: inp.land_qty ?? 1,
        landConcreteMatId: inp.land_concrete_mat_id ?? "",
        landConcreteLabId: inp.land_concrete_lab_id ?? "",
        landFormMatId: inp.land_form_mat_id ?? "",
        landFormLabId: inp.land_form_lab_id ?? "",
        landPropMatId: inp.land_prop_mat_id ?? "",
        landPropRate: inp.land_prop_rate ?? 2,
        landBarWMatId: inp.land_bar_w_mat_id ?? "",
        landBarWSpace: inp.land_bar_w_space ?? 0.15,
        landBarWCover: inp.land_bar_w_cover ?? 0.025,
        landBarWHook: inp.land_bar_w_hook ?? 0.24,
        landBarLMatId: inp.land_bar_l_mat_id ?? "",
        landBarLSpace: inp.land_bar_l_space ?? 0.2,
        landBarLCover: inp.land_bar_l_cover ?? 0.025,
        landBarLHook: inp.land_bar_l_hook ?? 0.24,
        landBarLL2: inp.land_bar_l_l2 ?? 0,
        landRebarLabId: inp.land_rebar_lab_id ?? "",
        landBarWLenAuto: inp.land_bar_w_len_auto ?? true,
        landBarWBarLen: Number(inp.land_bar_w_bar_len ?? 0),
        landBarLLenAuto: inp.land_bar_l_len_auto ?? true,
        landBarLBarLen: Number(inp.land_bar_l_bar_len ?? 0),
        stepWidth: inp.step_width ?? 0,
        stepGoing: inp.step_going ?? 0,
        stepRiser: inp.step_riser ?? 0,
        stepQty: inp.step_qty ?? 0,
        stepConcreteMatId: inp.step_concrete_mat_id ?? "",
        stepConcreteLabId: inp.step_concrete_lab_id ?? "",
        stepFormMatId: inp.step_form_mat_id ?? "",
        stepFormLabId: inp.step_form_lab_id ?? "",
        stepBattenMatId: inp.step_batten_mat_id ?? "",
        stepBattenRate: inp.step_batten_rate ?? 0,
        stepNoseMatId: inp.step_nose_mat_id ?? "",
        stepNosePoints: (inp.step_nose_points === 2 ? 2 : 1) as 1 | 2,
        stepNoseCover: inp.step_nose_cover ?? 0.025,
        stepNoseHook: inp.step_nose_hook ?? 0.24,
        stepRiserBarMatId: inp.step_riser_bar_mat_id ?? "",
        stepRiserBarSpace: inp.step_riser_bar_space ?? 0.15,
        stepRiserBarHook: inp.step_riser_bar_hook ?? 0.24,
        stepL3SMatId: inp.step_l3s_mat_id ?? "",
        stepL3SSpace: inp.step_l3s_space ?? 0.2,
        stepL3SLength: inp.step_l3s_length ?? 0,
        stepL3SHook: inp.step_l3s_hook ?? 0.24,
        stepL3SStb: inp.step_l3s_stb ?? 0.4,
        stepL3SCover: inp.step_l3s_cover ?? 0.025,
        stepL3AllFlights: !!inp.step_l3_all_flights,
        stepL3LMatId: inp.step_l3l_mat_id ?? "",
        stepL3LSpace: inp.step_l3l_space ?? 0.15,
        stepL3LHook: inp.step_l3l_hook ?? 0.24,
        stepRebarLabId: inp.step_rebar_lab_id ?? "",
        stepNoseLenAuto: inp.step_nose_len_auto ?? true,
        stepNoseBarLen: Number(inp.step_nose_bar_len ?? 0),
        stepRiserLenAuto: inp.step_riser_len_auto ?? true,
        stepRiserBarLen: Number(inp.step_riser_bar_len ?? 0),
        stepL3SLenAuto: inp.step_l3s_len_auto ?? true,
        stepL3SBarLen: Number(inp.step_l3s_bar_len ?? 0),
        stepL3LLenAuto: inp.step_l3l_len_auto ?? true,
        stepL3LBarLen: Number(inp.step_l3l_bar_len ?? 0),
        softWidth: inp.soft_width ?? 0,
        softThick: inp.soft_thick ?? 0.2,
        softQty: inp.soft_qty ?? 1,
        softConcreteMatId: inp.soft_concrete_mat_id ?? "",
        softConcreteLabId: inp.soft_concrete_lab_id ?? "",
        softFormMatId: inp.soft_form_mat_id ?? "",
        softFormLabId: inp.soft_form_lab_id ?? "",
        softPropMatId: inp.soft_prop_mat_id ?? "",
        softPropRate: inp.soft_prop_rate ?? 2,
        softBarWMatId: inp.soft_bar_w_mat_id ?? "",
        softBarWSpace: inp.soft_bar_w_space ?? 0.15,
        softBarWCover: inp.soft_bar_w_cover ?? 0.025,
        softBarWHook: inp.soft_bar_w_hook ?? 0.24,
        softBarLMatId: inp.soft_bar_l_mat_id ?? "",
        softBarLSpace: inp.soft_bar_l_space ?? 0.2,
        softBarLCover: inp.soft_bar_l_cover ?? 0.025,
        softBarLHook: inp.soft_bar_l_hook ?? 0.24,
        softBarLStb: inp.soft_bar_l_stb ?? 0.4,
        softRebarLabId: inp.soft_rebar_lab_id ?? "",
        softBarWLenAuto: inp.soft_bar_w_len_auto ?? true,
        softBarWBarLen: Number(inp.soft_bar_w_bar_len ?? 0),
        softBarLLenAuto: inp.soft_bar_l_len_auto ?? true,
        softBarLBarLen: Number(inp.soft_bar_l_bar_len ?? 0),
      };

      const r = calcStair(f);
      const rows = linesToRows(r.lines, f);

             const pair = new Map<
          string,
          {
            item_name: string;
            item_code?: string | null;
            unit: string;
            quantity: number;
            amount_mat: number;
            amount_lab: number;
            waste_factor?: number;
            unit_weight: number | null;
            item_id: string | null;
          }
        >();

        for (const row of rows) {
          const k = `${row.item_name}|${row.unit}`;
          const cur = pair.get(k) || {
            item_name: row.item_name,
            item_code: row.item_code,
            unit: row.unit,
            quantity: 0,
            amount_mat: 0,
            amount_lab: 0,
            waste_factor: row.waste_factor,
            unit_weight: null as number | null,
            item_id: null as string | null,
          };

          if (row.item_type === "material") {
            cur.quantity = row.quantity_raw;
            cur.amount_mat += row.amount_raw;
            if (row.waste_factor) cur.waste_factor = row.waste_factor;
            cur.item_id = row.item_id ?? null;
            const m = row.item_id ? findItem(row.item_id) : undefined;
            if (m?.unit_weight != null) {
              cur.unit_weight = Number(m.unit_weight);
            }
          } else {
            cur.amount_lab += row.amount_raw;
            if (!cur.quantity) cur.quantity = row.quantity_raw;
          }
          pair.set(k, cur);
        }

        for (const p of pair.values()) {
          const w =
            p.waste_factor && p.waste_factor > 0 ? p.waste_factor : 1;
          const qtyRaw = p.quantity;
          const qtyWaste = p.quantity * w;
          const amtMatRaw = p.amount_mat;
          const amtMatWaste = p.amount_mat * w;
          const amtLab = p.amount_lab;
          // แสดงตาม waste toggle (asBar แปลงตอน render ผ่าน barFromKg ถ้าต้องการ)
          const showQty = useWaste ? qtyWaste : qtyRaw;
          const showMat = useWaste ? amtMatWaste : amtMatRaw;
          let unit = p.unit;
          let qty = showQty;
          if (useAsBar) {
            const converted = toBarQty(qty, unit, p.unit_weight, 10);
            qty = converted.qty;
            unit = converted.unit;
          }
          const price =
            qtyRaw > 0 ? (amtMatRaw + amtLab) / qtyRaw : 0;
          // แยกวัสดุ / ค่าแรงเป็นแถวถ้ามีทั้งคู่
          if (amtMatRaw > 0 || qtyRaw > 0) {
            out.push({
              level_name: level,
              item_name: p.item_name,
              item_code: p.item_code,
              unit,
              quantity: qty,
              amount_mat: showMat,
              amount_lab: 0,
              waste_factor: p.waste_factor,
              item_id: p.item_id,
              item_type: "material",
              unit_price: qtyRaw > 0 ? amtMatRaw / qtyRaw : 0,
              quantity_raw: qtyRaw,
              quantity_with_waste: qtyWaste,
              amount_raw: amtMatRaw,
              amount_with_waste: amtMatWaste,
            });
          }
          if (amtLab > 0) {
            out.push({
              level_name: level,
              item_name: p.item_name + " (ค่าแรง)",
              item_code: p.item_code,
              unit: p.unit,
              quantity: useWaste ? qtyWaste : qtyRaw,
              amount_mat: 0,
              amount_lab: amtLab,
              waste_factor: p.waste_factor,
              item_id: p.item_id,
              item_type: "labor",
              unit_price: qtyRaw > 0 ? amtLab / qtyRaw : 0,
              quantity_raw: qtyRaw,
              quantity_with_waste: qtyWaste,
              amount_raw: amtLab,
              amount_with_waste: amtLab,
            });
          }
        }
      }

      // รวมซ้ำข้ามชิ้นงานตามชั้น+item
      const merged = new Map<string, (typeof out)[number]>();
      for (const r of out) {
        const k = `${r.level_name}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type || "material"}`;
        const cur = merged.get(k);
        if (!cur) {
          merged.set(k, { ...r });
        } else {
          cur.quantity += r.quantity;
          cur.amount_mat += r.amount_mat;
          cur.amount_lab += r.amount_lab;
          cur.quantity_raw = (cur.quantity_raw || 0) + (r.quantity_raw || 0);
          cur.quantity_with_waste =
            (cur.quantity_with_waste || 0) + (r.quantity_with_waste || 0);
          cur.amount_raw = (cur.amount_raw || 0) + (r.amount_raw || 0);
          cur.amount_with_waste =
            (cur.amount_with_waste || 0) + (r.amount_with_waste || 0);
        }
      }
      setReportRows(
        Array.from(merged.values()).sort((a, b) => {
          const lv = a.level_name.localeCompare(b.level_name, "th");
          if (lv !== 0) return lv;
          return a.item_name.localeCompare(b.item_name, "th");
        })
      );
    } catch (e) {
      console.error(e);
      setReportRows([]);
    } finally {
      setReportLoading(false);
    }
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
          `struct_qty_ov_${projectId}_stair`,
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
      localStorage.removeItem(`struct_qty_ov_${projectId}_stair`);
    } catch {
      /* ignore */
    }
  };

  /** บันทึกจำนวนที่แก้กลับ payload ของ project_stair_results */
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
        `บันทึกจำนวนที่แก้ ${keys.length} รายการกลับฐานข้อมูล?\nจะอัปเดต payload ของผลคำนวณบันได`
      )
    )
      return;

    setSavingReport(true);
    try {
      const supabase = createClient();
      const { data: results, error } = await supabase
        .from("project_stair_results")
        .select("id, input_id, payload")
        .eq("project_id", projectId);
      if (error) {
        alert("โหลดผลไม่สำเร็จ: " + error.message);
        setSavingReport(false);
        return;
      }

      let updated = 0;
      for (const res of results || []) {
        const payload = res.payload as Record<string, unknown> | null;
        if (!payload) continue;
        const resultRows = Array.isArray(payload.result_rows)
          ? [...(payload.result_rows as Record<string, unknown>[])]
          : null;
        if (!resultRows || resultRows.length === 0) continue;

        let changed = false;
        // รวมตาม key แล้วกระจายสัดส่วน
        const groups = new Map<string, number[]>();
        resultRows.forEach((row, idx) => {
          const level = String(row.level_name || "-");
          const key = reportRowKey({
            level_name: level,
            item_id: (row.item_id as string) || null,
            item_name: String(row.item_name || ""),
            unit: String(row.unit || ""),
            item_type: String(row.item_type || "material"),
          });
          // labor name may have " (ค่าแรง)" suffix in report — also match without
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key)!.push(idx);
        });

        for (const key of keys) {
          const targetQty = Number(qtyOverrides[key]);
          if (!Number.isFinite(targetQty) || targetQty < 0) continue;
          // ลอง key ตรง และ key ที่ตัด " (ค่าแรง)"
          let idxs = groups.get(key) || [];
          if (idxs.length === 0) {
            // fallback: match by item_name without suffix
            for (const [gk, gidxs] of groups) {
              if (gk === key) idxs = gidxs;
            }
          }
          if (idxs.length === 0) continue;
          const sumRaw = idxs.reduce(
            (s, i) => s + (Number(resultRows[i].quantity_raw) || 0),
            0
          );
          for (const i of idxs) {
            const row = resultRows[i];
            const price = Number(row.unit_price) || 0;
            let newRaw: number;
            let newWaste: number;
            if (sumRaw > 0) {
              const share = (Number(row.quantity_raw) || 0) / sumRaw;
              newRaw = targetQty * share;
              const wf =
                (Number(row.quantity_raw) || 0) > 0
                  ? (Number(row.quantity_with_waste) || 0) /
                    (Number(row.quantity_raw) || 1)
                  : 1;
              newWaste = newRaw * wf;
            } else {
              newRaw = targetQty / idxs.length;
              newWaste = newRaw;
            }
            row.quantity_raw = Number(newRaw.toFixed(4));
            row.quantity_with_waste = Number(newWaste.toFixed(4));
            row.amount_raw = Number((newRaw * price).toFixed(2));
            row.amount_with_waste = Number((newWaste * price).toFixed(2));
            changed = true;
          }
        }

        if (changed) {
          const { error: upErr } = await supabase
            .from("project_stair_results")
            .update({
              payload: { ...payload, result_rows: resultRows },
            })
            .eq("id", res.id);
          if (!upErr) updated += 1;
        }
      }

      clearAllReportQty();
      await loadReport({ waste: reportWaste, asBar: reportAsBar });
      alert(`บันทึกแล้ว ${updated} ชิ้นงาน — เปิด BOQ รวมเพื่อดูมูลค่าใหม่`);
    } catch (e) {
      console.error(e);
      alert("บันทึกไม่สำเร็จ");
    } finally {
      setSavingReport(false);
    }
  };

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

  const softLenPreview =
    Math.sqrt(form.stepGoing ** 2 + form.stepRiser ** 2) * form.stepQty;

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">


      <div className="min-w-0 flex-1">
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
                  บันได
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
                  onClick={() => {
                    setTab(t.key);
                    if (t.key === "check" && form.id) {
                      setCheckId(form.id);
                      void handleRefreshForId(form.id);
                    }
                    if (t.key === "report") void loadReport();
                  }}
                >
                  {t.label}
                </Button>
              ))}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
          {message && (
            <div className="rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
              {message}
            </div>
          )}

          {tab === "add" && (
           <div className="grid gap-4 lg:grid-cols-[220px_1fr_360px]">
                           <Card className="h-fit border-slate-800 bg-slate-900/70 text-slate-100">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-slate-100">รายการบันได</CardTitle>
                  <CardDescription>{savedList.length} รายการ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      disabled={!form.id}
                      onClick={() => {
                        if (!form.id) return;
                        void handleClone(form.id);
                      }}
                    >
                      สร้างซ้ำ
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={handleAdd}
                    >
                      + เพิ่มบันได
                    </Button>
                  </div>

                  {cloneFromName && (
                    <p className="rounded-md bg-amber-500/15 px-2 py-1.5 text-xs text-amber-200 ring-1 ring-amber-500/30">
                      กำลังสร้างสำเนาจาก「{cloneFromName}」— เปลี่ยนชื่อแล้วกดบันทึก
                    </p>
                  )}

                  <div className="max-h-[75vh] space-y-1 overflow-y-auto">
                    {savedList.length === 0 && (
                      <p className="py-4 text-center text-sm text-slate-400">
                        ยังไม่มีรายการ
                      </p>
                    )}
                    {savedList.map((row) => (
                      <div
                        key={row.id}
                        className={`flex items-center gap-1 rounded-md border px-2 py-2 text-sm ${
                          form.id === row.id
                            ? "border-sky-500/50 bg-sky-500/20 text-sky-100 shadow-sm shadow-sky-900/20"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 truncate text-left"
                          onClick={() => handleLoad(row.id)}
                        >
                          {row.name || "(ไม่มีชื่อ)"}
                          {row.floor_label ? (
                            <span className="block text-xs text-slate-400">
                              {row.floor_label}
                            </span>
                          ) : null}
                        </button>
                        <button
                          type="button"
                          className="shrink-0 text-xs text-red-400"
                          onClick={() => handleDelete(row.id)}
                        >
                          ลบ
                        </button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-4">             
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">ข้อมูลทั่วไป</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2">
                    <Field label="ชื่อชิ้นงาน">
                      <Input
                        value={form.name}
                        onChange={(e) => set("name", e.target.value)}
                        placeholder="เช่น บันไดชั้น 1"
                      />
                    </Field>
                    <Field label="ชั้น">
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                        value={form.floorLabel}
                        onChange={(e) => set("floorLabel", e.target.value)}
                      >
                        {LEVELS.map((lv) => (
                          <option key={lv} value={lv}>
                            {lv}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </CardContent>
                </Card>

                {/* ชานพัก */}
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">ชานพัก</CardTitle>
                    <CardDescription>
                      ก×ย×น×จ · ไม้แบบ ก×ย×จ · ค้ำ ก×ย×อัตรา×จ
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      <Num
                        label="กว้าง (ม.)"
                        value={form.landWidth}
                        onChange={(v) => num("landWidth", v)}
                      />
                      <Num
                        label="ยาว (ม.)"
                        value={form.landLength}
                        onChange={(v) => num("landLength", v)}
                      />
                      <Num
                        label="หนา (ม.)"
                        value={form.landThick}
                        onChange={(v) => num("landThick", v)}
                      />
                      <Num
                        label="จำนวนชาน"
                        value={form.landQty}
                        onChange={(v) => num("landQty", v)}
                      />
                    </div>

                    <Section title="คอนกรีต / ไม้แบบ / ค้ำ">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>คอนกรีต (วัสดุ)</Label>
                          <MasterSelect
                            items={optsConcreteMat}
                            value={form.landConcreteMatId}
                            onChange={(id) => set("landConcreteMatId", id)}
                            placeholder="-- คอนกรีต --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>คอนกรีต (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsConcreteLab}
                            value={form.landConcreteLabId}
                            onChange={(id) => set("landConcreteLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบท้อง (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.landFormMatId}
                            onChange={(id) => set("landFormMatId", id)}
                            placeholder="-- ไม้แบบ --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบท้อง (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsFormLab}
                            value={form.landFormLabId}
                            onChange={(id) => set("landFormLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้ค้ำยัน (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.landPropMatId}
                            onChange={(id) => set("landPropMatId", id)}
                            placeholder="-- ค้ำยัน --"
                          />
                        </div>
                        <Num
                          label="ค้ำยัน ต่อ ตร.ม."
                          value={form.landPropRate}
                          onChange={(v) => num("landPropRate", v)}
                        />
                      </div>
                    </Section>

                    <Section title="เหล็กด้านกว้าง">
                      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.landBarWMatId}
                            onChange={(id) => set("landBarWMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.landBarWSpace}
                          onChange={(v) => num("landBarWSpace", v)}
                        />
                        <Num
                          label="Cover"
                          value={form.landBarWCover}
                          onChange={(v) => num("landBarWCover", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.landBarWHook}
                          onChange={(v) => num("landBarWHook", v)}
                        />
                      </div>
                     <p className="text-xs text-slate-400">
  จำนวน = (ยาว/เส้น ด้านยาว) / @ × จ · ยาวเส้น = ก−2cover+งอ
</p>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.landBarWLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            landBarWLenAuto: auto,
                            ...(auto
                              ? {
                                  landBarWBarLen: Number(
                                    landBarPreview.w.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.landBarWLenAuto
                            ? Number(landBarPreview.w.autoLen.toFixed(4))
                            : form.landBarWBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            landBarWLenAuto: false,
                            landBarWBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.landBarWLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={landBarPreview.w.count}
                      barLen={landBarPreview.w.len}
                      meters={landBarPreview.w.meters}
                    />
                    </Section>

                    <Section title="เหล็กด้านยาว + L2">
                      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.landBarLMatId}
                            onChange={(id) => set("landBarLMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.landBarLSpace}
                          onChange={(v) => num("landBarLSpace", v)}
                        />
                        <Num
                          label="Cover"
                          value={form.landBarLCover}
                          onChange={(v) => num("landBarLCover", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.landBarLHook}
                          onChange={(v) => num("landBarLHook", v)}
                        />
                        <Num
                          label="L2 (ม.)"
                          value={form.landBarLL2}
                          onChange={(v) => num("landBarLL2", v)}
                        />
                      </div>
                      <p className="text-xs text-slate-400">
                        จำนวน = ก/@+1 × จ · ยาวเส้น = ย−2cover+L2+งอ
                      </p>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.landBarLLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            landBarLLenAuto: auto,
                            ...(auto
                              ? {
                                  landBarLBarLen: Number(
                                    landBarPreview.l.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.landBarLLenAuto
                            ? Number(landBarPreview.l.autoLen.toFixed(4))
                            : form.landBarLBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            landBarLLenAuto: false,
                            landBarLBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.landBarLLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={landBarPreview.l.count}
                      barLen={landBarPreview.l.len}
                      meters={landBarPreview.l.meters}
                    />
                    </Section>

                    <div className="space-y-1">
                      <Label>ค่าแรงผูกเหล็กชานพัก</Label>
                      <MasterSelect
                        items={optsRebarLab}
                        value={form.landRebarLabId}
                        onChange={(id) => set("landRebarLabId", id)}
                        placeholder="-- ค่าแรงเหล็ก --"
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* ขั้นบันได */}
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">ขั้นบันได</CardTitle>
                    <CardDescription>
                      ระบุจำนวนขั้น 1 ช่วง (ไม่นับชานพัก) · ใช้จำนวนช่วงท้องเป็นตัวคูณ
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      <Num
                        label="กว้าง (ม.)"
                        value={form.stepWidth}
                        onChange={(v) => num("stepWidth", v)}
                      />
                      <Num
                        label="ลูกนอน (ม.)"
                        value={form.stepGoing}
                        onChange={(v) => num("stepGoing", v)}
                      />
                      <Num
                        label="ลูกตั้ง (ม.)"
                        value={form.stepRiser}
                        onChange={(v) => num("stepRiser", v)}
                      />
                      <Num
                        label="จำนวนขั้น"
                        value={form.stepQty}
                        onChange={(v) => num("stepQty", v)}
                      />
                    </div>

                    <Section title="คอนกรีต / ไม้แบบ / คร่าว">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>คอนกรีต (วัสดุ)</Label>
                          <MasterSelect
                            items={optsConcreteMat}
                            value={form.stepConcreteMatId}
                            onChange={(id) => set("stepConcreteMatId", id)}
                            placeholder="-- คอนกรีต --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>คอนกรีต (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsConcreteLab}
                            value={form.stepConcreteLabId}
                            onChange={(id) => set("stepConcreteLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบ (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.stepFormMatId}
                            onChange={(id) => set("stepFormMatId", id)}
                            placeholder="-- ไม้แบบ --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบ (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsFormLab}
                            value={form.stepFormLabId}
                            onChange={(id) => set("stepFormLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้คร่าว (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.stepBattenMatId}
                            onChange={(id) => set("stepBattenMatId", id)}
                            placeholder="-- คร่าว --"
                          />
                        </div>
                        <Num
                          label="คร่าว ต่อ ตร.ม."
                          value={form.stepBattenRate}
                          onChange={(v) => num("stepBattenRate", v)}
                        />
                      </div>
                    </Section>

                    <Section title="เหล็กจมูกบันได">
                       <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.stepNoseMatId}
                            onChange={(id) => set("stepNoseMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Field label="จำนวนจุด">
                          <select
                            className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                            value={form.stepNosePoints}
                            onChange={(e) =>
                              set(
                                "stepNosePoints",
                                Number(e.target.value) as 1 | 2
                              )
                            }
                          >
                            <option value={1}>1 จุด</option>
                            <option value={2}>2 จุด</option>
                          </select>
                        </Field>
                        <Num
                          label="Cover"
                          value={form.stepNoseCover}
                          onChange={(v) => num("stepNoseCover", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.stepNoseHook}
                          onChange={(v) => num("stepNoseHook", v)}
                        />
                      </div>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.stepNoseLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            stepNoseLenAuto: auto,
                            ...(auto
                              ? {
                                  stepNoseBarLen: Number(
                                    stepBarPreview.nose.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.stepNoseLenAuto
                            ? Number(stepBarPreview.nose.autoLen.toFixed(4))
                            : form.stepNoseBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            stepNoseLenAuto: false,
                            stepNoseBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.stepNoseLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={stepBarPreview.nose.count}
                      barLen={stepBarPreview.nose.len}
                      meters={stepBarPreview.nose.meters}
                    />
                    </Section>

                    <Section title="เหล็กลูกขั้น">
                      <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.stepRiserBarMatId}
                            onChange={(id) => set("stepRiserBarMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.stepRiserBarSpace}
                          onChange={(v) => num("stepRiserBarSpace", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.stepRiserBarHook}
                          onChange={(v) => num("stepRiserBarHook", v)}
                        />
                      </div>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.stepRiserLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            stepRiserLenAuto: auto,
                            ...(auto
                              ? {
                                  stepRiserBarLen: Number(
                                    stepBarPreview.riser.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.stepRiserLenAuto
                            ? Number(stepBarPreview.riser.autoLen.toFixed(4))
                            : form.stepRiserBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            stepRiserLenAuto: false,
                            stepRiserBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.stepRiserLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={stepBarPreview.riser.count}
                      barLen={stepBarPreview.riser.len}
                      meters={stepBarPreview.riser.meters}
                    />
                    </Section>

                    <Section title="L3 ทางสั้น">
                      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.stepL3SMatId}
                            onChange={(id) => set("stepL3SMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.stepL3SSpace}
                          onChange={(v) => num("stepL3SSpace", v)}
                        />
                        <Num
                          label="ความยาว L3"
                          value={form.stepL3SLength}
                          onChange={(v) => num("stepL3SLength", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.stepL3SHook}
                          onChange={(v) => num("stepL3SHook", v)}
                        />
                        <Num
                          label="ความลึก STB"
                          value={form.stepL3SStb}
                          onChange={(v) => num("stepL3SStb", v)}
                        />
                        <Num
                          label="Cover"
                          value={form.stepL3SCover}
                          onChange={(v) => num("stepL3SCover", v)}
                        />
                        <Field label="เงื่อนไขช่วง">
                          <select
                            className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                            value={form.stepL3AllFlights ? "all" : "first"}
                            onChange={(e) =>
                              set(
                                "stepL3AllFlights",
                                e.target.value === "all"
                              )
                            }
                          >
                            <option value="first">เฉพาะชั้น 1</option>
                            <option value="all">ทุกช่วงบันได</option>
                          </select>
                        </Field>
                      </div>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.stepL3SLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            stepL3SLenAuto: auto,
                            ...(auto
                              ? {
                                  stepL3SBarLen: Number(
                                    stepBarPreview.l3s.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.stepL3SLenAuto
                            ? Number(stepBarPreview.l3s.autoLen.toFixed(4))
                            : form.stepL3SBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            stepL3SLenAuto: false,
                            stepL3SBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.stepL3SLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={stepBarPreview.l3s.count}
                      barLen={stepBarPreview.l3s.len}
                      meters={stepBarPreview.l3s.meters}
                    />
                    </Section>

                    <Section title="L3 ทางยาว">
                       <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.stepL3LMatId}
                            onChange={(id) => set("stepL3LMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.stepL3LSpace}
                          onChange={(v) => num("stepL3LSpace", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.stepL3LHook}
                          onChange={(v) => num("stepL3LHook", v)}
                        />
                      </div>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.stepL3LLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            stepL3LLenAuto: auto,
                            ...(auto
                              ? {
                                  stepL3LBarLen: Number(
                                    stepBarPreview.l3l.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.stepL3LLenAuto
                            ? Number(stepBarPreview.l3l.autoLen.toFixed(4))
                            : form.stepL3LBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            stepL3LLenAuto: false,
                            stepL3LBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.stepL3LLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={stepBarPreview.l3l.count}
                      barLen={stepBarPreview.l3l.len}
                      meters={stepBarPreview.l3l.meters}
                    />
                    </Section>

                    <div className="space-y-1">
                      <Label>ค่าแรงผูกเหล็กขั้น</Label>
                      <MasterSelect
                        items={optsRebarLab}
                        value={form.stepRebarLabId}
                        onChange={(id) => set("stepRebarLabId", id)}
                        placeholder="-- ค่าแรงเหล็ก --"
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* ท้องบันได */}
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base text-slate-100">ท้องบันได</CardTitle>
                    <CardDescription>
                      ยาวลาด Auto = √(ลูกนอน² + ลูกตั้ง²) × จำนวนขั้น ≈{" "}
                      {softLenPreview.toFixed(3)} ม.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      <Num
                        label="กว้าง (ม.)"
                        value={form.softWidth}
                        onChange={(v) => num("softWidth", v)}
                      />
                      <Num
                        label="หนา (ม.)"
                        value={form.softThick}
                        onChange={(v) => num("softThick", v)}
                      />
                      <Num
                        label="จำนวนช่วง"
                        value={form.softQty}
                        onChange={(v) => num("softQty", v)}
                      />
                    </div>

                    <Section title="คอนกรีต / ไม้แบบ / ค้ำ">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>คอนกรีต (วัสดุ)</Label>
                          <MasterSelect
                            items={optsConcreteMat}
                            value={form.softConcreteMatId}
                            onChange={(id) => set("softConcreteMatId", id)}
                            placeholder="-- คอนกรีต --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>คอนกรีต (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsConcreteLab}
                            value={form.softConcreteLabId}
                            onChange={(id) => set("softConcreteLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบท้อง (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.softFormMatId}
                            onChange={(id) => set("softFormMatId", id)}
                            placeholder="-- ไม้แบบ --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้แบบท้อง (ค่าแรง)</Label>
                          <MasterSelect
                            items={optsFormLab}
                            value={form.softFormLabId}
                            onChange={(id) => set("softFormLabId", id)}
                            placeholder="-- ค่าแรง --"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>ไม้ค้ำยัน (วัสดุ)</Label>
                          <MasterSelect
                            items={optsFormMat}
                            value={form.softPropMatId}
                            onChange={(id) => set("softPropMatId", id)}
                            placeholder="-- ค้ำยัน --"
                          />
                        </div>
                        <Num
                          label="ค้ำยัน ต่อ ตร.ม."
                          value={form.softPropRate}
                          onChange={(v) => num("softPropRate", v)}
                        />
                      </div>
                    </Section>

                    <Section title="เหล็กด้านกว้าง">
                       <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.softBarWMatId}
                            onChange={(id) => set("softBarWMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.softBarWSpace}
                          onChange={(v) => num("softBarWSpace", v)}
                        />
                        <Num
                          label="Cover"
                          value={form.softBarWCover}
                          onChange={(v) => num("softBarWCover", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.softBarWHook}
                          onChange={(v) => num("softBarWHook", v)}
                        />
                      </div>
                                          <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.softBarWLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            softBarWLenAuto: auto,
                            ...(auto
                              ? {
                                  softBarWBarLen: Number(
                                    softBarPreview.w.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.softBarWLenAuto
                            ? Number(softBarPreview.w.autoLen.toFixed(4))
                            : form.softBarWBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            softBarWLenAuto: false,
                            softBarWBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.softBarWLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={softBarPreview.w.count}
                      barLen={softBarPreview.w.len}
                      meters={softBarPreview.w.meters}
                    />
                    </Section>

                    <Section title="เหล็กด้านยาว">
                      <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <Label>ขนาดเหล็ก</Label>
                          <MasterSelect
                            items={optsRebarMat}
                            value={form.softBarLMatId}
                            onChange={(id) => set("softBarLMatId", id)}
                            placeholder="-- เหล็ก --"
                          />
                        </div>
                        <Num
                          label="ระยะ @"
                          value={form.softBarLSpace}
                          onChange={(v) => num("softBarLSpace", v)}
                        />
                        <Num
                          label="Cover"
                          value={form.softBarLCover}
                          onChange={(v) => num("softBarLCover", v)}
                        />
                        <Num
                          label="งอหัว 2 ข้าง"
                          value={form.softBarLHook}
                          onChange={(v) => num("softBarLHook", v)}
                        />
                        <Num
                          label="ความลึก STB"
                          value={form.softBarLStb}
                          onChange={(v) => num("softBarLStb", v)}
                        />
                      </div>
                      <p className="text-xs text-slate-400">
                        ยาวเส้น = STB + ยาวชาน + ยาวลาด − 2cover + งอ
                      </p>
                                         <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!!form.softBarLLenAuto}
                        onChange={(e) => {
                          const auto = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            softBarLLenAuto: auto,
                            ...(auto
                              ? {
                                  softBarLBarLen: Number(
                                    softBarPreview.l.autoLen.toFixed(4)
                                  ),
                                }
                              : {}),
                          }));
                        }}
                      />
                      คำนวณความยาวอัตโนมัติ
                    </label>
                    <div className="max-w-xs space-y-1">
                      <Label>ความยาว/เส้น (ม.)</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={
                          form.softBarLLenAuto
                            ? Number(softBarPreview.l.autoLen.toFixed(4))
                            : form.softBarLBarLen
                        }
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          setForm((p) => ({
                            ...p,
                            softBarLLenAuto: false,
                            softBarLBarLen: Number.isFinite(n) ? n : 0,
                          }));
                        }}
                        disabled={!!form.softBarLLenAuto}
                      />
                    </div>
                    <RebarStat
                      count={softBarPreview.l.count}
                      barLen={softBarPreview.l.len}
                      meters={softBarPreview.l.meters}
                    /> 
                    </Section>

                    <div className="space-y-1">
                      <Label>ค่าแรงผูกเหล็กท้อง</Label>
                      <MasterSelect
                        items={optsRebarLab}
                        value={form.softRebarLabId}
                        onChange={(id) => set("softRebarLabId", id)}
                        placeholder="-- ค่าแรงเหล็ก --"
                      />
                    </div>
                  </CardContent>
                </Card>

                <div className="flex flex-wrap gap-2">
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? "กำลังบันทึก..." : "บันทึก"}
                  </Button>
                  <Button variant="outline" onClick={handleCheck}>
                    ตรวจคำนวณ
                  </Button>
                  <Button variant="outline" onClick={handleAdd}>
                    ล้างฟอร์ม / ใหม่
                  </Button>
                </div>
              </div>
            {/* ===== คอลัมน์ขวา: คู่มือ SVG ===== */}
              <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
  <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
    <CardHeader className="pb-2">
      <CardTitle className="text-base text-slate-100">คู่มือ</CardTitle>
      <CardDescription>คลิกภาพเพื่อขยาย</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      {[
        {
          src: "/guides/stair/01-rebar.svg",
          alt: "รายละเอียดเหล็กเสริมบันได",
          caption: "1. เหล็กเสริม",
        },
        {
          src: "/guides/stair/02-step-soft.svg",
          alt: "ขนาดขั้นและความหนาท้องบันได",
          caption: "2. ขั้น / ท้อง",
        },
        {
          src: "/guides/stair/03-plan.svg",
          alt: "แปลนบันได",
          caption: "3. แปลน",
        },
      ].map((g) => (
        <figure key={g.src} className="space-y-1">
          <button
            type="button"
            className="block w-full overflow-hidden rounded-md border border-slate-700 bg-slate-900 transition hover:ring-2 hover:ring-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            onClick={() => setGuideOpen(g.src)}
            title="คลิกเพื่อขยาย"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={g.src}
              alt={g.alt}
              className="h-auto w-full cursor-zoom-in object-contain"
            />
          </button>
          <figcaption className="text-center text-xs text-slate-500">
            {g.caption}
          </figcaption>
        </figure>
      ))}
    </CardContent>
  </Card>
</aside>
            </div>  
          )}

                  {tab === "check" && (
            <div className="space-y-4">
              <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base text-slate-100">Check Data</CardTitle>
                  <CardDescription>
                    เลือกชิ้นงานแล้วกด Refresh
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label>ชิ้นงาน</Label>
                    <select
                      className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                      value={checkId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setCheckId(id);
                        if (id) void handleRefreshForId(id);
                        else setResults([]);
                      }}
                    >
                      <option value="">-- เลือก --</option>
                      {savedList.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name || "(ไม่มีชื่อ)"}
                          {row.floor_label ? ` · ${row.floor_label}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    onClick={handleRefresh}
                    disabled={refreshing || !checkId}
                  >
                    {refreshing ? "กำลังคำนวณ..." : "Refresh"}
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                <CardContent className="pt-4">
                  {results.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-400">
                      ยังไม่มีข้อมูล — เลือกชิ้นงานแล้วกด Refresh
                    </p>
                  ) : (
                    <CheckResultTable groups={checkGrouped} />
                  )}
                </CardContent>
              </Card>
            </div>
          )}

           {tab === "report" && (
  <ReportByLevel
    title="สรุป — บันได"
    rows={reportRows}
    waste={reportWaste}
    onWasteChange={(v) => {
      setReportWaste(v);
      void loadReport({ waste: v, asBar: reportAsBar });
    }}
    onReload={() => loadReport({ waste: reportWaste, asBar: reportAsBar })}
    reportAsBar={reportAsBar}
    onReportAsBarChange={(v) => {
      setReportAsBar(v);
      void loadReport({ waste: reportWaste, asBar: v });
    }}
    barFromKg={undefined}
    loading={reportLoading}
    qtyOverrides={qtyOverrides}
    rowKey={reportRowKey}
    onQtyChange={setReportQty}
    onClearOverrides={clearAllReportQty}
    onSaveToBoq={handleSaveReportToBoq}
    saving={savingReport}
  />
)}
        </main>
        {/* Lightbox ขยายภาพคู่มือ */}
{guideOpen && (
  <div
    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
    onClick={() => setGuideOpen(null)}
    role="dialog"
    aria-modal="true"
  >
    <button
      type="button"
      className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-slate-800 shadow hover:bg-white"
      onClick={() => setGuideOpen(null)}
    >
      ปิด ✕
    </button>
    <div
      className="max-h-[90vh] max-w-[95vw] overflow-auto rounded-lg bg-white p-2 shadow-xl"
      onClick={(e) => e.stopPropagation()}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={guideOpen}
        alt="คู่มือขยาย"
        className="h-auto max-h-[85vh] w-auto max-w-full object-contain"
      />
    </div>
  </div>
)}
      </div>
    </div>
  );
}