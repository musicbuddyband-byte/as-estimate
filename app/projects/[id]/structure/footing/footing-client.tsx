"use client";
/* =========================================================
   IMPORTS
   - React hooks
   - Supabase / Router
   - UI components
   - FootingPreview (วาดภาพ)
   - ฟังก์ชันรูปดัดเหล็ก
   ========================================================= */
import { useState, useRef, useEffect, Fragment } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { filterMaster } from "@/lib/masterFilter";
import { FootingPreview, FOOTING_PRESETS, type FootingPreset } from "@/components/FootingPreview";
import {
  FOOTING_BAR_SHAPES,
  calcBarLength,
  legacyShapeToCode,
  isBarShapeCode,
  type BarShapeCode,
} from "@/lib/bar-shapes";


/* ข้อมูลโปรเจกต์ที่โหลดมาแสดงชื่อ */
type Project = { id: string; name: string };

/* แท็บหลักของหน้า */
type TabKey = "add" | "check" | "report";

/* รายการจากตาราง master_items */
type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  unit: string;
  item_type: string;
  category: string;
  sub_category: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  standard_length?: number | null;
  default_waste?: number | null;
};

/* ชิ้นงานฐานรากในโปรเจกต์ (รายการซ้ายมือ) */
type ElementRow = {
  id: string;
  name: string;
  sort_order: number;
};

/* ชนิดโครงสร้างฐานรากระดับฟอร์ม */
type FootingType = "pad" | "pile" | "septic";

/* รหัสตำแหน่งเหล็ก
   A = เหล็กบน
   B = เหล็กล่าง
   C = ตะแกรงชั้นล่าง
   D = ตะแกรงชั้นบน
   E = เหล็กรัด
*/
type PositionCode = "A" | "B" | "C" | "D" | "E";

/* รูปดัดเหล็กแบบย่อ (รองรับค่าจากของเก่าด้วย) */
type BarShape = "U" | "U_INV" | "L" | "RECT" | "";

/* แนวจัดวางเหล็ก */
type Orientation = "width" | "length" | "";

/* 1 แถวเหล็กในฟอร์ม */
type RebarRow = {
  position_code: PositionCode;
  label: string; // ใช้ในหน้าเว็บอย่างเดียว ไม่บันทึกลง DB
  item_id: string;
  spacing_m: string;
  bar_count: string;
  length_per_bar_m: string;
  bar_shape: string;
  orientation: string;
  covering_m: string;
  hook_total_m: string;
  is_auto_count: boolean;
  is_auto_length: boolean;
};

/* 1 แถวผลคำนวณ (Check / Report) */
type ResultRow = {
  id?: string;
  item_id: string | null;
  item_code: string | null;
  item_name: string;
  item_type: string;
  unit: string;
  quantity_raw: number;
  quantity_with_waste: number;
  unit_price: number;
  amount_raw: number;
  amount_with_waste: number;
  source: string;
  sort_order: number;
};

/* ตัวเลือกชนิดฐานราก */
const FOOTING_TYPES: { value: FootingType; label: string }[] = [
  { value: "pad", label: "ฐานแผ่" },
  { value: "pile", label: "ฐานเสาเข็ม" },
  { value: "septic", label: "ฐานบ่อเกรอะ" },
];


/* รายการตำแหน่งเหล็ก ใช้สร้างแถวในฟอร์ม */
const REBAR_LABELS: Record<PositionCode, string> = {
  A: "A — เหล็กบน",
  B: "B — เหล็กล่าง",
  C: "C — ตะแกรงชั้นล่าง",
  D: "D — ตะแกรงชั้นบน",
  E: "E — เหล็กรัด",
};

const REBAR_POSITIONS: { code: PositionCode; label: string }[] = [
  { code: "A", label: REBAR_LABELS.A },
  { code: "B", label: REBAR_LABELS.B },
  { code: "C", label: REBAR_LABELS.C },
  { code: "D", label: REBAR_LABELS.D },
  { code: "E", label: REBAR_LABELS.E },
];

/* สร้างแถวเหล็กเปล่าครบ A–E */
const emptyRebar = (): RebarRow[] =>
  REBAR_POSITIONS.map((p) => ({
    position_code: p.code,
    label: p.label,
    item_id: "",
    spacing_m: "",
    bar_count: "",
    length_per_bar_m: "",
    bar_shape: "",
    orientation: "",
    covering_m: "0.05",
    hook_total_m: "0.14",
    is_auto_count: true,
    is_auto_length: true,
  }));

/* เติมแถวที่ขาด กรณีโหลดข้อมูลเก่า */
function ensureRebarRows(rows: RebarRow[]): RebarRow[] {
  const map = new Map(rows.map((r) => [r.position_code, r]));
  return REBAR_POSITIONS.map((p) => {
    const existing = map.get(p.code);
    if (existing) {
      return {
        ...existing,
        label: REBAR_LABELS[p.code],
        is_auto_count: existing.is_auto_count ?? true,
        is_auto_length: existing.is_auto_length ?? true,
      };
    }
    return {
      position_code: p.code,
      label: REBAR_LABELS[p.code],
      item_id: "",
      spacing_m: "",
      bar_count: "",
      length_per_bar_m: "",
      bar_shape: "",
      orientation: "",
      covering_m: "0.05",
      hook_total_m: "0.14",
      is_auto_count: true,
      is_auto_length: true,
    };
  });
}

function mapDbRebarToForm(rows: any[]): RebarRow[] {
  const mapped: RebarRow[] = (rows || []).map((r) => {
    const code = String(r.position_code || "") as PositionCode;
    return {
      position_code: code,
      label: REBAR_LABELS[code] || code,
      item_id: r.item_id || "",
      spacing_m: r.spacing_m != null ? String(r.spacing_m) : "",
      bar_count: r.bar_count != null ? String(r.bar_count) : "",
      length_per_bar_m: r.length_per_bar_m != null ? String(r.length_per_bar_m) : "",
      bar_shape: r.bar_shape || "",
      orientation: r.orientation || "",
      covering_m: r.covering_m != null ? String(r.covering_m) : "0.05",
      hook_total_m: r.hook_total_m != null ? String(r.hook_total_m) : "0.14",
      is_auto_count: r.is_auto_count ?? true,
      is_auto_length: r.is_auto_length ?? true,
    };
  });

  return ensureRebarRows(mapped);
}

type FormState = {
  name: string;
  footing_type: FootingType;
  width_m: string;
  length_m: string;
  height_m: string;
  quantity: string;
  use_lean: boolean;
  lean_item_id: string;
  lean_thickness_m: string;
  concrete_item_id: string;
  use_pile: boolean;
  pile_item_id: string;
  pile_per_footing: string;
  use_sand: boolean;
  sand_item_id: string;
  sand_thickness_m: string;
  use_formwork: boolean;
  formwork_item_id: string;
  use_backfill: boolean;
  backfill_item_id: string;
  covering_m: string;
  hook_m: string;
  note: string;
    // ดินขุด
  use_excavate: boolean;
  excavate_item_id: string;
  excavate_width_m: string;
  excavate_length_m: string;
  excavate_height_m: string;
  // ถมดินกลับ ใช้ use_backfill / backfill_item_id เดิม
  // ตะปู ลวด
  use_nail: boolean;
  nail_item_id: string;
  use_wire: boolean;
  wire_item_id: string;
  // ค้ำยัน เคร่า
  use_prop: boolean;
  prop_item_id: string;
  prop_per_footing: string;
  use_kera: boolean;
  kera_item_id: string;
  kera_per_footing: string;
  // ค่าแรงไม้แบบ (ถ้ามี)
  formwork_labor_item_id: string;
    concrete_labor_item_id: string;
  lean_labor_item_id: string;
  pile_labor_item_id: string;
  rebar_labor_item_id: string;
  rebar: RebarRow[];
};

/* ค่าเริ่มต้นฟอร์มว่าง */
const emptyForm = (): FormState => ({
  name: "",
  footing_type: "pad",
  width_m: "",
  length_m: "",
  height_m: "",
  quantity: "1",

  use_lean: false,
  lean_item_id: "",
  lean_thickness_m: "0.05",
  concrete_item_id: "",

  use_pile: false,
  pile_item_id: "",
  pile_per_footing: "1",

  use_sand: false,
  sand_item_id: "",
  sand_thickness_m: "0.10",

  use_formwork: true,
  formwork_item_id: "",

  use_backfill: false,
  backfill_item_id: "",

  covering_m: "0.025",
  hook_m: "0.24",
  note: "",

  use_excavate: false,
  excavate_item_id: "",
  excavate_width_m: "",
  excavate_length_m: "",
  excavate_height_m: "",

  use_nail: false,
  nail_item_id: "",
  use_wire: false,
  wire_item_id: "",

  use_prop: false,
  prop_item_id: "",
  prop_per_footing: "",
  use_kera: false,
  kera_item_id: "",
  kera_per_footing: "",

  formwork_labor_item_id: "",
  concrete_labor_item_id: "",
  lean_labor_item_id: "",
  pile_labor_item_id: "",
  rebar_labor_item_id: "",

  rebar: emptyRebar(),
});

/* Dropdown ค้นหาได้ สำหรับเลือก Master Item
   - ใช้ Portal ไม่ถูกตัดใน Card
   - เลื่อนรายการใน panel ไม่ปิด
   - เลื่อนหน้าเว็บ / ย่อหน้าจอ → อัปเดตตำแหน่ง ไม่ปิดทันที
*/
function MasterSelect({
  items,
  value,
  onChange,
  placeholder = "-- เลือก --",
  allowEmpty = true,
}: {
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selected = items.find((i) => i.id === value);
  const filtered = items.filter((i) => {
    if (!q.trim()) return true;
    return i.label.toLowerCase().includes(q.trim().toLowerCase());
  });

  function updatePosition() {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      top: r.bottom + 4,
      left: r.left,
      width: r.width,
    });
  }

  function openPanel() {
    updatePosition();
    setQ("");
    setOpen(true);
  }

  function closePanel() {
    setOpen(false);
    setQ("");
  }

  useEffect(() => {
    if (!open) return;

    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      closePanel();
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closePanel();
    }

    // เลื่อนหน้า / ย่อจอ → ขยับตำแหน่ง panel ตามปุ่ม (ไม่ปิด)
    function onReposition(e: Event) {
      // ถ้าเลื่อนอยู่ในรายการ dropdown เอง → ไม่ต้องทำอะไร
      const t = e.target as Node | null;
      if (t && panelRef.current?.contains(t)) return;
      updatePosition();
    }

    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onReposition, true);
    window.addEventListener("resize", onReposition);

    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onReposition, true);
      window.removeEventListener("resize", onReposition);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 text-left text-sm text-slate-100"
        onClick={() => {
          if (open) closePanel();
          else openPanel();
        }}
      >
        <span className={selected ? "text-slate-100 truncate" : "text-slate-400 truncate"}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="text-slate-400 text-xs shrink-0">{open ? "▲" : "▼"}</span>
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed z-[9999] rounded-md border border-slate-700 bg-slate-900 shadow-xl shadow-black/40"
            style={{
              top: pos.top,
              left: pos.left,
              width: pos.width,
            }}
          >
            <div className="p-2 border-b">
              <input
                autoFocus
                className="h-8 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm text-slate-100"
                placeholder="พิมพ์ค้นหา..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            <div className="max-h-48 overflow-y-auto">
              {allowEmpty && (
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm text-slate-500 hover:bg-slate-800"
                  onClick={() => {
                    onChange("");
                    closePanel();
                  }}
                >
                  {placeholder}
                </button>
              )}
              {filtered.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-sky-500/15 ${
                    i.id === value ? "bg-sky-500/20 text-sky-200" : ""
                  }`}
                  onClick={() => {
                    onChange(i.id);
                    closePanel();
                  }}
                >
                  {i.label}
                </button>
              ))}
              {filtered.length === 0 && (
                <p className="px-3 py-2 text-xs text-slate-500">ไม่พบรายการ</p>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default function FootingClient({ projectId }: { projectId: string }) {
  const router = useRouter();

  /* ---------- state หลัก ---------- */
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("add");

  const [items, setItems] = useState<MasterItem[]>([]);
  const [elements, setElements] = useState<ElementRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);

  /* Check */
  const [checkElementId, setCheckElementId] = useState("");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  /* Report */
  const [reportRows, setReportRows] = useState<ResultRow[]>([]);
  const [reportWaste, setReportWaste] = useState(true);
  const [reportAsBar, setReportAsBar] = useState(false);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [savingReport, setSavingReport] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);

  /* Preview */
  const [hoverRebar, setHoverRebar] = useState<string | null>(null);
  const [footingType, setFootingType] = useState<"pile" | "normal">("pile");
  const [preset, setPreset] = useState<FootingPreset>("pile-u2");
    const [cloneFromName, setCloneFromName] = useState<string | null>(null);

  const handleFootingTypeChange = (value: "pile" | "normal") => {
  setFootingType(value);
  const nextPreset = value === "pile" ? "pile-u2" : "normal-u";
  setPreset(nextPreset);
  setForm((prev) => ({
    ...prev,
    footing_type: value === "pile" ? "pile" : "pad",
  }));
};

 

   useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: projectData, error } = await supabase
        .from("projects")
        .select("id, name")
        .eq("id", projectId)
        .single();

      if (error || !projectData) {
        alert("ไม่พบโปรเจกต์");
        router.push("/");
        return;
      }

      setProject(projectData);
      await Promise.all([loadItems(), loadElements()]);
      setLoading(false);
    };

    init();
  }, [projectId, router]);

  useEffect(() => {
    if (tab === "report") {
      loadReport();
    }
  }, [tab, projectId]);

  const loadItems = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("master_items")
      .select("id, code, name, short_name, unit, item_type, category, sub_category, unit_price, unit_weight, default_waste, standard_length")
      .eq("is_active", true)
      .order("name");
    setItems(data || []);
  };

  const loadElements = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("project_structure_elements")
      .select("id, name, sort_order")
      .eq("project_id", projectId)
      .eq("category", "footing")
      .order("sort_order")
      .order("created_at");
    setElements(data || []);
  };

    const loadResults = async (elementId: string) => {
    if (!elementId) {
      setResults([]);
      return;
    }
    const supabase = createClient();
    const { data } = await supabase
.from("project_footing_results")
      .select("*")
      .eq("element_id", elementId)
      .order("sort_order");
    setResults((data as ResultRow[]) || []);
  };

  const getItem = (id: string | null | undefined) =>
    items.find((i) => i.id === id) || null;

    const filterItems = (type: "material" | "labor") =>
    items.filter((i) => i.item_type === type);

  const pushResult = (
    list: ResultRow[],
    item: MasterItem | null,
    qty: number,
    source: string,
    sort: number,
    fallbackName?: string
  ) => {
    if (qty <= 0) return;
    const wastePct = item?.default_waste != null ? Number(item.default_waste) : 0;
    // default_waste เก็บแบบ 1.05 = เผื่อ 5% หรือ 5 = 5% — รองรับทั้งสอง
    const factor =
      wastePct > 1.5 ? 1 + wastePct / 100 : wastePct > 0 ? wastePct : 1;
    const qtyWaste = qty * factor;
    const price = item?.unit_price != null ? Number(item.unit_price) : 0;

    list.push({
      item_id: item?.id || null,
      item_code: item?.code || null,
      item_name: item?.name || fallbackName || source,
      item_type: item?.item_type || "material",
      unit: item?.unit || "-",
      quantity_raw: Number(qty.toFixed(4)),
      quantity_with_waste: Number(qtyWaste.toFixed(4)),
      unit_price: price,
      amount_raw: Number((qty * price).toFixed(2)),
      amount_with_waste: Number((qtyWaste * price).toFixed(2)),
      source,
      sort_order: sort,
    });
  };

/* =========================================================
     6) handleRefresh = สูตรคำนวณทั้งหมด
     เรียกตอนกด Refresh ในแท็บ Check
     =========================================================
     สูตรหลัก:
     - คอนกรีต     = w * l * h * n
     - Lean        = w * l * leanTh * n
     - เสาเข็ม     = pile_per_footing * n
     - ทราย        = w * l * sandTh * n
     - ดินขุด      = ew * el * eh * n
     - ถมกลับ      = max(exc - conc - lean - sand, 0)
     - ไม้แบบ      = h * (w + l*2) * n   (ควรตรวจอีกครั้งว่าต้องการ 2*(w+l)*h หรือไม่)
     - ตะปู        = formArea * 0.25
     - เหล็ก       = bar_count * length_per_bar_m * n
     - เหล็ก(กก.)  = เมตรรวม * unit_weight
     - ลวด         = steelKg * 0.03
  */

    const handleRefresh = async () => {
    if (!checkElementId) {
      alert("เลือกชิ้นงานก่อน");
      return;
    }

    setRefreshing(true);
    const supabase = createClient();

    const { data: input } = await supabase
      .from("project_footing_inputs")
      .select("*")
      .eq("element_id", checkElementId)
      .maybeSingle();

    const { data: rebarRows } = await supabase
      .from("project_footing_rebar")
      .select("*")
      .eq("element_id", checkElementId)
      .order("sort_order");

    if (!input) {
      alert("ยังไม่มีข้อมูล Add ของชิ้นนี้ — บันทึกที่ Add Data ก่อน");
      setRefreshing(false);
      return;
    }

    const w = Number(input.width_m) || 0;
    const l = Number(input.length_m) || 0;
    const h = Number(input.height_m) || 0;
    const n = Number(input.quantity) || 1;

    const list: ResultRow[] = [];
    let sort = 0;

    const concVol = w * l * h * n;
    pushResult(list, getItem(input.concrete_item_id), concVol, "concrete", sort++);
    if (input.concrete_labor_item_id) {
      pushResult(
        list,
        getItem(input.concrete_labor_item_id),
        concVol,
        "concrete_labor",
        sort++
      );
    }

    let leanVol = 0;
    if (input.use_lean) {
      const leanTh = Number(input.lean_thickness_m) || 0;
      leanVol = w * l * leanTh * n;
      pushResult(list, getItem(input.lean_item_id), leanVol, "lean", sort++);
    }
          if (input.lean_labor_item_id) {
        pushResult(
          list,
          getItem(input.lean_labor_item_id),
          leanVol,
          "lean_labor",
          sort++
        );
      }

        let pileQty = 0;
    if (input.use_pile) {
      pileQty = (Number(input.pile_per_footing) || 0) * n;
      pushResult(list, getItem(input.pile_item_id), pileQty, "pile", sort++);
      if (input.pile_labor_item_id) {
        pushResult(
          list,
          getItem(input.pile_labor_item_id),
          pileQty,
          "pile_labor",
          sort++
        );
      }
    }

    let sandVol = 0;
    if (input.use_sand) {
      const sandTh = Number(input.sand_thickness_m) || 0;
      sandVol = w * l * sandTh * n;
      pushResult(list, getItem(input.sand_item_id), sandVol, "sand", sort++);
    }

    let excVol = 0;
    if (input.use_excavate) {
      const ew = Number(input.excavate_width_m) || 0;
      const el = Number(input.excavate_length_m) || 0;
      const eh = Number(input.excavate_height_m) || 0;
      excVol = ew * el * eh * n;
      pushResult(list, getItem(input.excavate_item_id), excVol, "excavate", sort++);
    }

    if (input.use_backfill) {
      const backfillVol = Math.max(excVol - (concVol + leanVol + sandVol), 0);
      pushResult(list, getItem(input.backfill_item_id), backfillVol, "backfill", sort++);
    }

    let formArea = 0;
    if (input.use_formwork) {
      formArea = h * ((w + l) * 2) * n;
      pushResult(list, getItem(input.formwork_item_id), formArea, "formwork", sort++);
      if (input.formwork_labor_item_id) {
        pushResult(
          list,
          getItem(input.formwork_labor_item_id),
          formArea,
          "formwork_labor",
          sort++
        );
      }
    }

    if (input.use_nail) {
      pushResult(list, getItem(input.nail_item_id), formArea * 0.25, "nail", sort++);
    }

    if (input.use_prop) {
      const propQty = (Number(input.prop_per_footing) || 0) * n;
      pushResult(list, getItem(input.prop_item_id), propQty, "prop", sort++);
    }

    if (input.use_kera) {
      const keraQty = (Number(input.kera_per_footing) || 0) * n;
      pushResult(list, getItem(input.kera_item_id), keraQty, "kera", sort++);
    }

    let steelKgTotal = 0;
    for (const row of rebarRows || []) {
      const count = Number(row.bar_count) || 0;
      const len = Number(row.length_per_bar_m) || 0;
      const totalM = count * len * n;
      if (totalM <= 0) continue;

      const item = getItem(row.item_id);
      let qty = totalM;
      let unit = item?.unit || "ม.";

      if (item?.unit_weight != null && Number(item.unit_weight) > 0) {
        qty = totalM * Number(item.unit_weight);
        unit = "กก.";
        steelKgTotal += qty;
      }

      const wastePct = item?.default_waste != null ? Number(item.default_waste) : 0;
      const factor =
        wastePct > 1.5 ? 1 + wastePct / 100 : wastePct > 0 ? wastePct : 1;
      const qtyWaste = qty * factor;
      const price = item?.unit_price != null ? Number(item.unit_price) : 0;

      list.push({
        item_id: item?.id || null,
        item_code: item?.code || null,
        item_name: item?.name || `เหล็ก ${row.position_code}`,
        item_type: item?.item_type || "material",
        unit,
        quantity_raw: Number(qty.toFixed(4)),
        quantity_with_waste: Number(qtyWaste.toFixed(4)),
        unit_price: price,
        amount_raw: Number((qty * price).toFixed(2)),
        amount_with_waste: Number((qtyWaste * price).toFixed(2)),
        source: `rebar_${row.position_code}`,
        sort_order: sort++,
      });
    }

    if (input.use_wire && steelKgTotal > 0) {
      pushResult(list, getItem(input.wire_item_id), steelKgTotal * 0.03, "wire", sort++);
    }
        if (input.rebar_labor_item_id && steelKgTotal > 0) {
      pushResult(
        list,
        getItem(input.rebar_labor_item_id),
        steelKgTotal,
        "rebar_labor",
        sort++
      );
    }

    await supabase
  .from("project_footing_results")
  .delete()
  .eq("element_id", checkElementId);

    if (list.length > 0) {
  const payload = list.map((r) => ({
    element_id: checkElementId,
    project_id: projectId,
    item_id: r.item_id,
    item_code: r.item_code,
    item_name: r.item_name,
    item_type: r.item_type,
    unit: r.unit,
    quantity_raw: r.quantity_raw,
    quantity_with_waste: r.quantity_with_waste,
    unit_price: r.unit_price,
    amount_raw: r.amount_raw,
    amount_with_waste: r.amount_with_waste,
    source: r.source,
    sort_order: r.sort_order,
    calculated_at: new Date().toISOString(),
  }));

     const { error } = await supabase
    .from("project_footing_results")
    .insert(payload);

  if (error) {
    alert("บันทึกผลไม่สำเร็จ: " + error.message);
    setRefreshing(false);
    return;
  }
}

        await supabase.from("project_boq_entries").delete().eq("element_id", checkElementId);

    if (list.length > 0) {
      const boqPayload = list.map((r) => ({
        element_id: checkElementId,
        project_id: projectId,
        source: "footing",
        major: "structure",
        level_name: "ชั้นฐานราก",
        group_name: "ฐานราก",
        item_id: r.item_id,
        item_code: r.item_code,
        item_name: r.item_name,
        item_type: r.item_type,
        unit: r.unit,
        quantity_raw: r.quantity_raw,
        quantity_with_waste: r.quantity_with_waste,
        unit_price: r.unit_price,
        amount_raw: r.amount_raw,
        amount_with_waste: r.amount_with_waste,
        sort_order: r.sort_order,
        calculated_at: new Date().toISOString(),
      }));

      const { error: boqError } = await supabase.from("project_boq_entries").insert(boqPayload);
      if (boqError) {
        alert("บันทึก BOQ รวมไม่สำเร็จ: " + boqError.message);
        setRefreshing(false);
        return;
      }
    }

    await loadResults(checkElementId);
    setRefreshing(false);
    alert("Refresh สำเร็จ");
  };

  
  
    const loadReport = async () => {
    setLoadingReport(true);
    const supabase = createClient();

    // ชิ้นงานฐานรากทั้งหมดในโปรเจกต์
    const { data: els } = await supabase
      .from("project_structure_elements")
      .select("id")
      .eq("project_id", projectId)
      .eq("category", "footing");

    const ids = (els || []).map((e) => e.id);
    if (ids.length === 0) {
      setReportRows([]);
      setLoadingReport(false);
      return;
    }

    const { data } = await supabase
      .from("project_footing_results")
      .select("*")
      .eq("project_id", projectId)
      .in("element_id", ids);

    // รวมรายการซ้ำ ตาม item_id หรือชื่อ+หน่วย
    const map = new Map<string, ResultRow>();

    for (const r of data || []) {
      const key = r.item_id || `${r.item_name}|${r.unit}|${r.item_type}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          item_id: r.item_id,
          item_code: r.item_code,
          item_name: r.item_name,
          item_type: r.item_type,
          unit: r.unit,
          quantity_raw: Number(r.quantity_raw) || 0,
          quantity_with_waste: Number(r.quantity_with_waste) || 0,
          unit_price: Number(r.unit_price) || 0,
          amount_raw: Number(r.amount_raw) || 0,
          amount_with_waste: Number(r.amount_with_waste) || 0,
          source: r.source || "",
          sort_order: Number(r.sort_order) || 0,
        });
      } else {
        existing.quantity_raw += Number(r.quantity_raw) || 0;
        existing.quantity_with_waste += Number(r.quantity_with_waste) || 0;
        existing.amount_raw += Number(r.amount_raw) || 0;
        existing.amount_with_waste += Number(r.amount_with_waste) || 0;
      }
    }

    const merged = Array.from(map.values()).map((r) => ({
      ...r,
      quantity_raw: Number(r.quantity_raw.toFixed(4)),
      quantity_with_waste: Number(r.quantity_with_waste.toFixed(4)),
      amount_raw: Number(r.amount_raw.toFixed(2)),
      amount_with_waste: Number(r.amount_with_waste.toFixed(2)),
    }));

    // เรียง: วัสดุก่อน แรงงานทีหลัง แล้วตามชื่อ
    merged.sort((a, b) => {
      if (a.item_type !== b.item_type) {
        return a.item_type === "material" ? -1 : 1;
      }
      return a.item_name.localeCompare(b.item_name, "th");
    });

    setReportRows(merged);
    setLoadingReport(false);
  };


  const materialItems = items.filter((i) => i.item_type === "material");

  const itemLabel = (item: MasterItem) =>
    `${item.short_name ? item.short_name + " — " : ""}${item.name} (${item.code})`;

  const loadElementDetail = async (elementId: string) => {
    const supabase = createClient();

    const { data: input } = await supabase
      .from("project_footing_inputs")
      .select("*")
      .eq("element_id", elementId)
      .maybeSingle();

    const { data: rebarRows } = await supabase
  .from("project_footing_rebar")
  .select("*")
  .eq("element_id", elementId)
  .order("sort_order");

    const el = elements.find((e) => e.id === elementId);
    const next = emptyForm();
    next.name = el?.name || "";

    if (input) {
      next.footing_type = input.footing_type || next.footing_type;
      next.width_m = String(input.width_m ?? "");
      next.length_m = String(input.length_m ?? "");
      next.height_m = String(input.height_m ?? "");
      next.quantity = String(input.quantity ?? "1");
      next.use_lean = !!input.use_lean;
      next.lean_item_id = input.lean_item_id || "";
      next.lean_labor_item_id = input.lean_labor_item_id || "";
      next.lean_thickness_m = String(input.lean_thickness_m ?? "");
      next.concrete_item_id = input.concrete_item_id || "";
      next.concrete_labor_item_id = input.concrete_labor_item_id || "";
      next.use_pile = !!input.use_pile;
      next.pile_item_id = input.pile_item_id || "";
      next.pile_labor_item_id = input.pile_labor_item_id || "";
      next.pile_per_footing = String(input.pile_per_footing ?? "");
      next.use_sand = !!input.use_sand;
      next.sand_item_id = input.sand_item_id || "";
      next.sand_thickness_m = String(input.sand_thickness_m ?? "");
      next.use_formwork = input.use_formwork !== false;
      next.formwork_item_id = input.formwork_item_id || "";
      next.use_backfill = !!input.use_backfill;
      next.backfill_item_id = input.backfill_item_id || "";
      next.covering_m = String(input.covering_m ?? "0.025");
      next.hook_m = String(input.hook_m ?? "0.24");
      next.note = input.note || "";
        next.use_excavate = !!input.use_excavate;
      next.excavate_item_id = input.excavate_item_id || "";
      next.excavate_width_m =
        input.excavate_width_m != null ? String(input.excavate_width_m) : "";
      next.excavate_length_m =
        input.excavate_length_m != null ? String(input.excavate_length_m) : "";
      next.excavate_height_m =
        input.excavate_height_m != null ? String(input.excavate_height_m) : "";
      next.use_nail = !!input.use_nail;
      next.nail_item_id = input.nail_item_id || "";
      next.use_wire = !!input.use_wire;
      next.wire_item_id = input.wire_item_id || "";
      next.use_prop = !!input.use_prop;
      next.prop_item_id = input.prop_item_id || "";
      next.prop_per_footing =
        input.prop_per_footing != null ? String(input.prop_per_footing) : "";
      next.use_kera = !!input.use_kera;
      next.kera_item_id = input.kera_item_id || "";
      next.kera_per_footing =
        input.kera_per_footing != null ? String(input.kera_per_footing) : "";
      next.formwork_labor_item_id = input.formwork_labor_item_id || ""; 
      next.rebar_labor_item_id = input.rebar_labor_item_id || "";     
    }

const savedType = String(input.footing_type || "");
if (savedType === "pile") {
  setFootingType("pile");
} else {
  // pad / septic / อื่น ๆ → โหมดฐานแผ่บน UI
  setFootingType("normal");
}

const savedPreset = input.rebar_preset as FootingPreset | null;
if (savedPreset) {
  setPreset(savedPreset);
} else {
  // ข้อมูลเก่าที่ยังไม่มี rebar_preset
  setPreset(savedType === "pile" ? "pile-u2" : "normal-u");
}
        next.rebar = emptyRebar().map((row) => {
      const found = (rebarRows || []).find((r) => r.position_code === row.position_code);
      if (!found) return row;
      return {
        ...row,
        item_id: found.item_id || "",
        spacing_m: found.spacing_m != null ? String(found.spacing_m) : "",
        bar_count: found.bar_count != null ? String(found.bar_count) : "",
        length_per_bar_m:
          found.length_per_bar_m != null ? String(found.length_per_bar_m) : "",
        bar_shape: (found.bar_shape as BarShape) || "",
        orientation: (found.orientation as Orientation) || "",
        covering_m:
          found.covering_m != null ? String(found.covering_m) : "0.05",
        hook_total_m:
          found.hook_total_m != null ? String(found.hook_total_m) : "0.14",
        is_auto_count: true,
      };
    });

      setForm(next);
    setSelectedId(elementId);
    setCloneFromName(null);
  };

    const handleClone = async (elementId: string) => {
    const el = elements.find((e) => e.id === elementId);
    const src = String(el?.name || "").trim();

    await loadElementDetail(elementId);

    // loadElementDetail ตั้ง selectedId + เคลียร์ cloneFromName แล้ว
    // ตั้งใหม่เพื่อเข้าโหมดสร้างสำเนา
    setSelectedId(null);
    setCloneFromName(src || null);
    setForm((prev) => ({
      ...prev,
      name: src ? `${src} (สำเนา)` : "",
    }));
    setTab("add");
  };

   const handleNew = () => {
    setSelectedId(null);
    setCloneFromName(null);
    setForm(emptyForm());
    setFootingType("pile");
    setPreset("pile-u2");
  };

  /* =========================================================
   handleSave
   บันทึก 2 กลุ่มหลัก:
   1) project_structure_elements  = ชื่อชิ้นงาน
   2) project_footing_inputs     = ข้อมูลขนาด/วัสดุ/ติ๊กใช้
   3) project_footing_rebar      = เหล็ก A–E ทีละแถว
   ========================================================= */
const handleSave = async () => {
  const name = form.name.trim();

  if (!name) {
    alert("กรุณาใส่ชื่อฐานราก");
    return;
  }

  if (cloneFromName && name === cloneFromName) {
    alert(
      `ชื่อ「${name}」ซ้ำกับต้นฉบับที่โคลน — เปลี่ยนชื่อก่อนบันทึก (เช่น F2)`
    );
    return;
  }

  const dup = elements.find(
    (x) =>
      x.id !== selectedId &&
      String(x.name || "").trim().toLowerCase() === name.toLowerCase()
  );
  if (dup) {
    alert(`ชื่อ「${name}」มีอยู่แล้วในโปรเจกต์ — ใช้ชื่ออื่น`);
    return;
  }

  setSaving(true);
  const supabase = createClient();

  try {
    /* -------------------------------------------
       A) บันทึก/อัปเดต ชิ้นงาน (element)
       ตาราง: project_structure_elements
       ฟิลด์สำคัญ: id, project_id, category, name, sort_order
       ------------------------------------------- */
    let elementId = selectedId;

    if (!elementId) {
      // สร้างใหม่
      const { data: created, error: elErr } = await supabase
        .from("project_structure_elements")
        .insert({
          project_id: projectId,
          category: "footing",
          name: form.name.trim(),
          sort_order: elements.length + 1,
        })
        .select("id")
        .single();

      if (elErr || !created) {
        alert("สร้างชิ้นงานไม่สำเร็จ: " + (elErr?.message || ""));
        setSaving(false);
        return;
      }
      elementId = created.id;
    } else {
      // อัปเดตชื่อ
      const { error: elErr } = await supabase
        .from("project_structure_elements")
        .update({ name: form.name.trim() })
        .eq("id", elementId);

      if (elErr) {
        alert("อัปเดตชื่อชิ้นงานไม่สำเร็จ: " + elErr.message);
        setSaving(false);
        return;
      }
    }

    /* -------------------------------------------
       B) บันทึกข้อมูลหลักของฐานราก
       ตาราง: project_footing_inputs
       เก็บ: ขนาด, ติ๊กใช้วัสดุ, item_id ต่าง ๆ, ค่าแรง
       ------------------------------------------- */
    const inputPayload = {
      element_id: elementId,
      project_id: projectId,

      // ขนาด
      width_m: Number(form.width_m) || 0,
      length_m: Number(form.length_m) || 0,
      height_m: Number(form.height_m) || 0,
      quantity: Number(form.quantity) || 1,
      footing_type: form.footing_type,
      rebar_preset: preset,

      // คอนกรีต / Lean
      concrete_item_id: form.concrete_item_id || null,
      use_lean: form.use_lean,
      lean_item_id: form.lean_item_id || null,
      lean_thickness_m: Number(form.lean_thickness_m) || 0,

      // เสาเข็ม
      use_pile: form.use_pile,
      pile_item_id: form.pile_item_id || null,
      pile_per_footing: Number(form.pile_per_footing) || 0,

      // ทราย
      use_sand: form.use_sand,
      sand_item_id: form.sand_item_id || null,
      sand_thickness_m: Number(form.sand_thickness_m) || 0,

      // ไม้แบบ
      use_formwork: form.use_formwork,
      formwork_item_id: form.formwork_item_id || null,

      // ดินขุด / ถมกลับ
      use_excavate: form.use_excavate,
      excavate_item_id: form.excavate_item_id || null,
      excavate_width_m: Number(form.excavate_width_m) || 0,
      excavate_length_m: Number(form.excavate_length_m) || 0,
      excavate_height_m: Number(form.excavate_height_m) || 0,
      use_backfill: form.use_backfill,
      backfill_item_id: form.backfill_item_id || null,

      // ตะปู / ลวด / ค้ำยัน / เคร่า
      use_nail: form.use_nail,
      nail_item_id: form.nail_item_id || null,
      use_wire: form.use_wire,
      wire_item_id: form.wire_item_id || null,
      use_prop: form.use_prop,
      prop_item_id: form.prop_item_id || null,
      prop_per_footing: Number(form.prop_per_footing) || 0,
      use_kera: form.use_kera,
      kera_item_id: form.kera_item_id || null,
      kera_per_footing: Number(form.kera_per_footing) || 0,

      // ค่าแรง
      concrete_labor_item_id: form.concrete_labor_item_id || null,
      lean_labor_item_id: form.lean_labor_item_id || null,
      pile_labor_item_id: form.pile_labor_item_id || null,
      formwork_labor_item_id: form.formwork_labor_item_id || null,
      rebar_labor_item_id: form.rebar_labor_item_id || null,

      // อื่น ๆ
      covering_m: Number(form.covering_m) || 0.05,
      hook_m: Number(form.hook_m) || 0,
      note: form.note || null,
      updated_at: new Date().toISOString(),
    };

    // upsert ตาม element_id
    const { error: inputErr } = await supabase
      .from("project_footing_inputs")
      .upsert(inputPayload, { onConflict: "element_id" });

    if (inputErr) {
      alert("บันทึกข้อมูลฐานรากไม่สำเร็จ: " + inputErr.message);
      setSaving(false);
      return;
    }

    /* -------------------------------------------
       C) บันทึกเหล็ก A–E
       ตาราง: project_footing_rebar
       1 แถวต่อ 1 position_code
       ------------------------------------------- */
    // ลบของเก่าก่อน แล้วใส่ชุดใหม่
    await supabase.from("project_footing_rebar").delete().eq("element_id", elementId);

    const rebarPayload = form.rebar
  .filter(
    (r) =>
      r.item_id ||
      Number(r.bar_count) > 0 ||
      Number(r.length_per_bar_m) > 0
  )
  .map((r, idx) => ({
    element_id: elementId,
    project_id: projectId,
    position_code: r.position_code, // A B C D E
    item_id: r.item_id || null,
    spacing_m: Number(r.spacing_m) || 0,
    bar_count: Number(r.bar_count) || 0,
    length_per_bar_m: Number(r.length_per_bar_m) || 0,
    is_auto_count: !!r.is_auto_count,
    is_auto_length: !!r.is_auto_length,
    sort_order: idx + 1,
    bar_shape: r.bar_shape || null,
    orientation: r.orientation || null,
    covering_m: Number(r.covering_m) || 0.05,
    hook_total_m: Number(r.hook_total_m) || 0,
  }));

if (rebarPayload.length > 0) {
  const { error: rebarErr } = await supabase
    .from("project_footing_rebar")
    .insert(rebarPayload);

  if (rebarErr) {
    alert("บันทึกเหล็กไม่สำเร็จ: " + rebarErr.message);
    return;
  }
}

    /* -------------------------------------------
       D) รีเฟรชรายการซ้ายมือ + เลือกชิ้นที่เพิ่งบันทึก
       ------------------------------------------- */
        await loadElements();
    setSelectedId(elementId);
    setCloneFromName(null);
    alert("บันทึกสำเร็จ");
  } catch (err: any) {
    alert("เกิดข้อผิดพลาด: " + (err?.message || String(err)));
  } finally {
    setSaving(false);
  }
};



  const handleDelete = async () => {
  if (!selectedId || !confirm("ลบฐานรากนี้?")) return;

  const supabase = createClient();

  // 1. ลบผลคำนวณ
  await supabase
    .from("project_footing_results")
    .delete()
    .eq("element_id", selectedId);

  // 2. ลบเหล็ก
  await supabase
    .from("project_footing_rebar")
    .delete()
    .eq("element_id", selectedId);

  // 3. ลบ input
  await supabase
    .from("project_footing_inputs")
    .delete()
    .eq("element_id", selectedId);

  // 4. ลบจาก BOQ (สำคัญ)
  // ถ้าตาราง project_boq_entries มีคอลัมน์ element_id
  await supabase
    .from("project_boq_entries")
    .delete()
    .eq("element_id", selectedId);

  // 5. ลบชิ้นงานหลัก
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
  alert("ลบสำเร็จ");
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
  
function calcRebarLength(
  positionCode: string,
  barShape: string,
  orientation: string,
  w: number,
  l: number,
  h: number,
  cover: number,
  hook: number,
  preset?: string
) {
  const shapeCode = isBarShapeCode(barShape)
    ? barShape
    : legacyShapeToCode(barShape);

  // E = เหล็กรัดรอบ (เดิม)
  if (positionCode === "E") {
    const clearW = Math.max(w - 2 * cover, 0);
    const clearL = Math.max(l - 2 * cover, 0);
    return 2 * clearW + 2 * clearL + hook;
  }

  // ใหม่: U3 + (A หรือ B) + รูป 61
  if (
    preset === "pile-u3" &&
    (positionCode === "A" || positionCode === "B") &&
    shapeCode === "61"
  ) {
    const clearH = Math.max(h - 2 * cover, 0);

    if (orientation === "width") {
      const clearW = Math.max(w - 2 * cover, 0);
      return 2 * clearW + 2 * clearH + hook;
    }
    if (orientation === "length") {
      const clearL = Math.max(l - 2 * cover, 0);
      return 2 * clearL + 2 * clearH + hook;
    }
    return 0;
  }

  // รูป 61 ทั่วไป (เดิม)
  if (shapeCode === "61") {
    return calcBarLength({
      code: "61",
      A: 0,
      BC: hook,
      H: h,
      cover,
      width: w,
      length: l,
    });
  }

  // A/B/C/D ทั่วไป (เดิม)
  const alongWidth = orientation === "width";
  const A = Math.max((alongWidth ? w : l) - 2 * cover, 0);

  return calcBarLength({
    code: shapeCode,
    A,
    BC: hook,
    H: h,
    cover,
    width: w,
    length: l,
  });
}
  const calcRebarCount = (
    orientation: Orientation | string,
    width: number,
    length: number,
    spacing: number
  ): number => {
    if (!orientation || spacing <= 0) return 0;
    // แนวด้านยาว → นับจากด้านสั้น (กว้าง)
    // แนวด้านกว้าง → นับจากด้านยาว
    const measure = orientation === "length" ? width : length;
    return measure / spacing + 1;
  };

 const applyRebarAuto = (row: RebarRow, base: FormState): RebarRow => {
  // ไม่ได้เปิด auto อะไรเลย → ไม่แตะ
  if (!row.is_auto_count && !row.is_auto_length) return row;

  const w = parseFloat(base.width_m) || 0;
  const l = parseFloat(base.length_m) || 0;
  const h = parseFloat(base.height_m) || 0;
  const cover = parseFloat(row.covering_m) || 0;
  const hook = parseFloat(row.hook_total_m) || 0;
  const spacing = parseFloat(row.spacing_m) || 0;

  const lengthVal = calcRebarLength(
    row.position_code,
    row.bar_shape,
    row.orientation,
    w,
    l,
    h,
    cover,
    hook,
    preset
  );

  const countVal = calcRebarCount(
    row.orientation as Orientation,
    w,
    l,
    spacing
  );

  return {
    ...row,
    length_per_bar_m:
      row.is_auto_length && lengthVal > 0
        ? String(Number(lengthVal.toFixed(4)))
        : row.length_per_bar_m,
    bar_count:
      row.is_auto_count && countVal > 0
        ? String(Number(countVal.toFixed(4)))
        : row.bar_count,
  };
};
  const updateRebarField = (
    code: PositionCode,
    field: keyof RebarRow,
    value: string | boolean
  ) => {
    setForm((prev) => {
      const nextRebar = prev.rebar.map((r) => {
        if (r.position_code !== code) return r;
        const updated = { ...r, [field]: value } as RebarRow;
        return applyRebarAuto(updated, prev);
      });
      return { ...prev, rebar: nextRebar };
    });
  };

  // เมื่อเปลี่ยนขนาดฐาน ให้คำนวณเหล็กใหม่ทุกแถวที่เปิด auto
  const updateFormDim = (field: keyof FormState, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      return {
        ...next,
        rebar: next.rebar.map((r) => applyRebarAuto(r, next)),
      };
    });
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

     const barFromKg = (row: ResultRow, qtyKg: number) => {
    const item = items.find((i) => i.id === row.item_id);
    if (!item) return null;

    const uw = item.unit_weight != null ? Number(item.unit_weight) : 0; // กก./ม.
    const stdLen =
      item.standard_length != null ? Number(item.standard_length) : 0; // ม./เส้น

    if (uw <= 0 || stdLen <= 0) return null;
    if (qtyKg <= 0) return null;

    // เส้น = กก. ÷ (กก./ม. × ม./เส้น)
    return qtyKg / (uw * stdLen);
  };

      const toOpts = (list: MasterItem[]) =>
    list.map((i) => ({ id: i.id, label: itemLabel(i) }));

  const allMat = filterItems("material");
  const allLab = filterItems("labor");

  // กรองตามกลุ่ม — ปรับ keywords ให้ตรง Master จริงได้
  const optsConcreteMat = toOpts(
    filterMaster(items, "material", ["คอนกรีต"])
  );
  const optsConcreteLab = toOpts(
    filterMaster(items, "labor", ["คอนกรีต"])
  );

  const optsLeanMat = toOpts(
    filterMaster(items, "material", ["คอนกรีต"])
  );
  const optsLeanLab = toOpts(
    filterMaster(items, "labor", ["คอนกรีต"])
  );

  const optsPileMat = toOpts(
    filterMaster(items, "material", ["เสาเข็ม"])
  );
  const optsPileLab = toOpts(
    filterMaster(items, "labor", ["เสาเข็ม"])
  );

  const optsSandMat = toOpts(
    filterMaster(items, "material", ["งานดินและปรับระดับ"])
  );

  const optsFormMat = toOpts(
    filterMaster(items, "material", ["ไม้แบบ"])
  );
  const optsFormLab = toOpts(
    filterMaster(items, "labor", ["ไม้แบบ"])
  );

  const optsNailMat = toOpts(
    filterMaster(items, "material", ["ลวด,ตะปู"])
  );
  const optsWireMat = toOpts(
    filterMaster(items, "material", ["ลวด,ตะปู"])
  );

  const optsPropMat = toOpts(
    filterMaster(items, "material", ["ไม้แบบ"])
  );
  const optsKeraMat = toOpts(
    filterMaster(items, "material", ["ไม้แบบ"])
  );

  const optsExcavateLab = toOpts(
    filterMaster(items, "labor", ["งานดินและปรับระดับ"])
  );
  const optsBackfillLab = toOpts(
    filterMaster(items, "labor", ["งานดินและปรับระดับ"])
  );

  const optsRebarMat = toOpts(
    filterMaster(items, "material", ["เหล็กเส้น"])
  );
  const optsRebarLab = toOpts(
    filterMaster(items, "labor", ["เหล็กเส้น"])
  );

  // fallback ถ้ากรองแล้วว่าง
  const withFb = (list: { id: string; label: string }[], all: MasterItem[]) =>
    list.length > 0 ? list : toOpts(all);

  const materialOptions = toOpts(allMat); // ถ้าจุดไหนยังใช้รวม
  const laborOptions = toOpts(allLab);

  const visibleReport = reportRows.filter((r) => {
    const qty = reportWaste ? r.quantity_with_waste : r.quantity_raw;
    const amt = reportWaste ? r.amount_with_waste : r.amount_raw;
    return Math.abs(qty) > 0.00005 || Math.abs(amt) > 0.005;
  });

    const checkGrouped = (() => {
    const order = [
      "concrete",
      "concrete_labor",
      "lean",
      "lean_labor",
      "pile",
      "pile_labor",
      "sand",
      "excavate",
      "backfill",
      "formwork",
      "formwork_labor",
      "nail",
      "prop",
      "kera",
      "rebar",
      "wire",
      "rebar_labor",
    ];

    const labelOf = (key: string) => {
      if (key === "rebar") return "เหล็กเส้น";
      const map: Record<string, string> = {
        concrete: "คอนกรีต",
        concrete_labor: "คอนกรีต (ค่าแรง)",
        lean: "Lean",
        lean_labor: "Lean (ค่าแรง)",
        pile: "เสาเข็ม",
        pile_labor: "เสาเข็ม (ค่าแรง)",
        sand: "ทราย",
        excavate: "ขุดดิน",
        backfill: "ถมดินกลับ",
        formwork: "ไม้แบบ",
        formwork_labor: "ไม้แบบ (ค่าแรง)",
        nail: "ตะปู",
        prop: "ค้ำยัน",
        kera: "เคร่า",
        wire: "ลวด",
        rebar_labor: "งานผูกเหล็กเส้น",
      };
      return map[key] || key;
    };

    const groups: { label: string; rows: ResultRow[] }[] = [];
    const used = new Set<string>();

    for (const key of order) {
      let rows: ResultRow[];
      if (key === "rebar") {
        // เฉพาะ rebar_A / rebar_B ... ไม่รวม rebar_labor
        rows = results.filter((r) => {
          const s = r.source || "";
          return s.startsWith("rebar_") && s !== "rebar_labor";
        });
      } else {
        rows = results.filter((r) => r.source === key);
      }

      // ข้ามแถวที่จัดกลุ่มไปแล้ว
      rows = rows.filter(
        (r) => !used.has(`${r.source}|${r.item_name}|${r.sort_order}`)
      );
      if (rows.length === 0) continue;

      rows.forEach((r) =>
        used.add(`${r.source}|${r.item_name}|${r.sort_order}`)
      );
      groups.push({ label: labelOf(key), rows });
    }

    const rest = results.filter(
      (r) => !used.has(`${r.source}|${r.item_name}|${r.sort_order}`)
    );
    if (rest.length) groups.push({ label: "อื่นๆ", rows: rest });
    return groups;
  })();

  const reportRowKey = (r: {
    level_name?: string;
    item_id?: string | null;
    item_name: string;
    unit: string;
    item_type: string;
  }) =>
    `${r.level_name || "ชั้นที่ 1"}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type}`;

  const reportQtyOf = (r: ResultRow & { level_name?: string }) => {
    const key = reportRowKey(r);
    const ov = qtyOverrides[key];
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov);
    }
    return reportWaste ? r.quantity_with_waste : r.quantity_raw;
  };

  const reportAmtOf = (r: ResultRow & { level_name?: string }) => {
    const key = reportRowKey(r);
    const ov = qtyOverrides[key];
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov) * (Number(r.unit_price) || 0);
    }
    return reportWaste ? r.amount_with_waste : r.amount_raw;
  };

  const reportIsOverridden = (r: ResultRow & { level_name?: string }) => {
    const key = reportRowKey(r);
    const ov = qtyOverrides[key];
    return ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov));
  };

  const setReportQty = (r: ResultRow & { level_name?: string }, value: string) => {
    const key = reportRowKey(r);
    setQtyOverrides((prev) => {
      const next = { ...prev };
      if (value.trim() === "") delete next[key];
      else next[key] = value;
      try {
        localStorage.setItem(`struct_qty_ov_${projectId}_footing`, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  const clearAllReportQty = () => {
    setQtyOverrides({});
    try { localStorage.removeItem(`struct_qty_ov_${projectId}_footing`); } catch { /* ignore */ }
  };

  const handleSaveReportToBoq = async () => {
    const keys = Object.keys(qtyOverrides).filter(
      (k) => qtyOverrides[k] != null && String(qtyOverrides[k]).trim() !== ""
    );
    if (keys.length === 0) {
      alert("ยังไม่ได้แก้จำนวนรายการใด");
      return;
    }
    if (!confirm(`บันทึกจำนวนที่แก้ ${keys.length} รายการกลับฐานข้อมูล?\nBOQ จะดึงค่าใหม่เมื่อเปิดหน้า BOQ`)) return;
    setSavingReport(true);
    try {
      const supabase = createClient();
      const { data: els } = await supabase
        .from("project_structure_elements")
        .select("id")
        .eq("project_id", projectId)
        .eq("category", "footing");
      const ids = (els || []).map((e) => e.id);
      if (!ids.length) {
        alert("ไม่พบชิ้นงาน");
        setSavingReport(false);
        return;
      }
      const { data: allRows } = await supabase
        .from("project_footing_results")
        .select("*")
        .in("element_id", ids);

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
        const level = r.level_name || "ชั้นที่ 1";
        const key = `${level}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(r);
      }
      let updated = 0;
      for (const key of keys) {
        const targetQty = Number(qtyOverrides[key]);
        if (!Number.isFinite(targetQty) || targetQty < 0) continue;
        const rows = groups.get(key) || [];
        const sumRaw = rows.reduce((s, r) => s + (Number(r.quantity_raw) || 0), 0);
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
                ? (Number(r.quantity_with_waste) || 0) / (Number(r.quantity_raw) || 1)
                : 1;
            newWaste = newRaw * wf;
          } else {
            newRaw = targetQty / Math.max(rows.length, 1);
            newWaste = newRaw;
          }
          const { error } = await supabase
            .from("project_footing_results")
            .update({
              quantity_raw: Number(newRaw.toFixed(4)),
              quantity_with_waste: Number(newWaste.toFixed(4)),
              amount_raw: Number((newRaw * price).toFixed(2)),
              amount_with_waste: Number((newWaste * price).toFixed(2)),
              calculated_at: new Date().toISOString(),
            })
            .eq("id", r.id);
          if (!error) updated += 1;
        }
      }
      await loadReport();
      alert(`บันทึกแล้ว ${updated} แถว — เปิด BOQ รวมเพื่อดูมูลค่าใหม่`);
    } catch (e) {
      console.error(e);
      alert("บันทึกไม่สำเร็จ");
    } finally {
      setSavingReport(false);
    }
  };

  const totalMaterial = visibleReport
    .filter((r) => r.item_type === "material")
    .reduce((s, r) => s + reportAmtOf(r), 0);

  const totalLabor = visibleReport
    .filter((r) => r.item_type === "labor")
    .reduce((s, r) => s + reportAmtOf(r), 0);
    
  const tabs:


 { key: TabKey; label: string }[] = [
    { key: "add", label: "Add Data" },
    { key: "check", label: "Check Data" },
    { key: "report", label: "Report" },
  ];

  return (
       <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      
      <div className="flex-1 min-w-0">
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-3">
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
              <h1 className="text-lg font-semibold tracking-tight text-white">ฐานราก</h1>
              <p className="text-xs text-slate-400">{project?.name}</p>
            </div>
          </div>
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            {tabs.map((t) => (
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

      <main className="max-w-7xl mx-auto px-4 py-6">
 {tab === "add" && (
  <div className="grid gap-4 lg:grid-cols-[200px_minmax(260px,320px)_1fr]">
    {/* รายการชิ้นงาน */}
    <Card className="h-fit border-slate-800 bg-slate-900/70 text-slate-100">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-100">ชิ้นงาน</CardTitle>
        <CardDescription className="text-slate-500">{elements.length} รายการ</CardDescription>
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
          <Button size="sm" className="flex-1" onClick={handleNew}>
            + เพิ่มฐานราก
          </Button>
        </div>

        {cloneFromName && (
          <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
            กำลังสร้างสำเนาจาก「{cloneFromName}」— เปลี่ยนชื่อแล้วกดบันทึก
          </p>
        )}

        <div className="max-h-[420px] space-y-1 overflow-y-auto">
          {elements.map((el) => (
            <button
              key={el.id}
              type="button"
              onClick={() => loadElementDetail(el.id)}
              className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                selectedId === el.id
                  ? "border-sky-500/50 bg-sky-500/20 text-sky-100 shadow-sm shadow-sky-900/20"
                  : "border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100"
              }`}
            >
              {el.name}
            </button>
          ))}
          {elements.length === 0 && (
            <p className="py-4 text-center text-xs text-slate-500">
              ยังไม่มีชิ้นงาน
            </p>
          )}
        </div>
      </CardContent>
    </Card>

    {/* แบบสด */}
    <Card className="h-fit lg:sticky lg:top-24">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-100">แบบฐานราก</CardTitle>
        <CardDescription className="text-slate-500">เปลี่ยนตามค่าที่กรอก</CardDescription>
      </CardHeader>
      <CardContent>
        <FootingPreview
  widthM={parseFloat(form.width_m) || 0}
  lengthM={parseFloat(form.length_m) || 0}
  heightM={parseFloat(form.height_m) || 0}
  rebar={form.rebar}
  highlight={hoverRebar}
  preset={preset}
  usePile={form.use_pile}
  showSoil={true}
  showSand={form.use_lean}   // ถ้ามี
/>
      
      </CardContent>
    </Card>

    {/* ฟอร์มจริง */}
    <div className="space-y-4">
      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            {selectedId ? "แก้ไขฐานราก" : "ฐานรากใหม่"}
          </CardTitle>
          <CardDescription className="text-slate-500">กลุ่ม 1 — ข้อมูลพื้นฐาน</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label>ชื่อฐานราก *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="F1"
            />
          </div>
          {/* ชนิดฐานราก */}
<div className="mb-3">
  <label className="block text-sm mb-1 text-slate-300">ชนิดฐานราก</label>
  <select
    value={footingType}
    onChange={(e) => handleFootingTypeChange(e.target.value as "pile" | "normal")}
    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/40 bg-slate-800 px-3 py-2 text-sm text-white"
  >
    <option value="pile">เสาเข็ม</option>
    <option value="normal">ฐานแผ่</option>
  </select>
</div>

{/* รูปแบบเหล็กเสริม */}
<div className="mb-3">
  <label className="block text-sm mb-1 text-slate-300">รูปแบบเหล็กเสริม</label>
  <select
  value={preset}
  onChange={(e) => {
    const p = e.target.value as FootingPreset;
    setPreset(p);
  }}
  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/40 bg-slate-800 px-3 py-2 text-sm text-white"
>
    {FOOTING_PRESETS
      .filter((p) =>
        footingType === "pile"
          ? p.value.startsWith("pile-")
          : p.value.startsWith("normal-")
      )
      .map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
  </select>
</div>
          <div className="space-y-1">
            <Label>จำนวน (ฐาน)</Label>
            <Input
              type="number"
              step="1"
              min="0"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>กว้าง (ม.)</Label>
            <Input
              type="number"
              step="0.01"
              value={form.width_m}
              onChange={(e) => updateFormDim("width_m", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>ยาว (ม.)</Label>
            <Input
              type="number"
              step="0.01"
              value={form.length_m}
              onChange={(e) => updateFormDim("length_m", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>สูง / หนา (ม.)</Label>
            <Input
              type="number"
              step="0.01"
              value={form.height_m}
              onChange={(e) => updateFormDim("height_m", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">กลุ่ม 2 — วัสดุ</CardTitle>
          <CardDescription className="text-slate-500">Dropdown จาก Master · ติ๊กเฉพาะที่ใช้</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label>คอนกรีตโครงสร้าง</Label>
            <MasterSelect
              items={optsConcreteMat}
              value={form.concrete_item_id}
              onChange={(id) => setForm({ ...form, concrete_item_id: id })}
              placeholder="-- เลือกคอนกรีต --"
            />
          </div>
          <div className="space-y-1">
            <Label>ค่าแรงคอนกรีตโครงสร้าง</Label>
            <MasterSelect
              items={optsConcreteLab}
              value={form.concrete_labor_item_id}
              onChange={(id) =>
                setForm({ ...form, concrete_labor_item_id: id })
              }
              placeholder="-- ไม่ระบุ --"
            />
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_lean}
                onChange={(e) =>
                  setForm({ ...form, use_lean: e.target.checked })
                }
              />
              ใช้ Lean
            </label>
            {form.use_lean && (
              <div className="grid gap-2 sm:grid-cols-2">
                <MasterSelect
                  items={optsLeanMat}
                  value={form.lean_item_id}
                  onChange={(id) => setForm({ ...form, lean_item_id: id })}
                  placeholder="-- ชนิด Lean --"
                />
                <MasterSelect
                  items={optsLeanLab}
                  value={form.lean_labor_item_id}
                  onChange={(id) =>
                    setForm({ ...form, lean_labor_item_id: id })
                  }
                  placeholder="-- ค่าแรงเท Lean (ไม่บังคับ) --"
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="ความหนา (ม.)"
                  value={form.lean_thickness_m}
                  onChange={(e) =>
                    setForm({ ...form, lean_thickness_m: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_pile}
                onChange={(e) =>
                  setForm({ ...form, use_pile: e.target.checked })
                }
              />
              ใช้เสาเข็ม
            </label>
            {form.use_pile && (
              <div className="grid gap-2 sm:grid-cols-2">
                <MasterSelect
                  items={optsPileMat}
                  value={form.pile_item_id}
                  onChange={(id) => setForm({ ...form, pile_item_id: id })}
                  placeholder="-- ชนิดเสาเข็ม --"
                />
                <MasterSelect
                  items={optsPileLab}
                  value={form.pile_labor_item_id}
                  onChange={(id) =>
                    setForm({ ...form, pile_labor_item_id: id })
                  }
                  placeholder="-- ค่าแรงตัดหัวเสาเข็ม (ไม่บังคับ) --"
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="จำนวน/ฐาน"
                  value={form.pile_per_footing}
                  onChange={(e) =>
                    setForm({ ...form, pile_per_footing: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_sand}
                onChange={(e) =>
                  setForm({ ...form, use_sand: e.target.checked })
                }
              />
              ใช้ทรายรอง
            </label>
            {form.use_sand && (
              <div className="grid gap-2 sm:grid-cols-2">
                <MasterSelect
                  items={optsSandMat}
                  value={form.sand_item_id}
                  onChange={(id) => setForm({ ...form, sand_item_id: id })}
                  placeholder="-- ชนิดทราย --"
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="ความหนา (ม.)"
                  value={form.sand_thickness_m}
                  onChange={(e) =>
                    setForm({ ...form, sand_thickness_m: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_formwork}
                onChange={(e) =>
                  setForm({ ...form, use_formwork: e.target.checked })
                }
              />
              ใช้ไม้แบบ
            </label>
            {form.use_formwork && (
              <div className="space-y-2">
                <MasterSelect
                  items={optsFormMat}
                  value={form.formwork_item_id}
                  onChange={(id) =>
                    setForm({ ...form, formwork_item_id: id })
                  }
                  placeholder="-- วัสดุไม้แบบ --"
                />
                <MasterSelect
                  items={optsFormLab}
                  value={form.formwork_labor_item_id}
                  onChange={(id) =>
                    setForm({ ...form, formwork_labor_item_id: id })
                  }
                  placeholder="-- ค่าแรงไม้แบบ (ไม่บังคับ) --"
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_nail}
                onChange={(e) =>
                  setForm({ ...form, use_nail: e.target.checked })
                }
              />
              ใช้ตะปู (0.25 กก. ต่อ 1 ตร.ม. ไม้แบบ)
            </label>
            {form.use_nail && (
              <MasterSelect
                items={optsNailMat}
                value={form.nail_item_id}
                onChange={(id) => setForm({ ...form, nail_item_id: id })}
                placeholder="-- ตะปู --"
              />
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_wire}
                onChange={(e) =>
                  setForm({ ...form, use_wire: e.target.checked })
                }
              />
              ใช้ลวดผูกเหล็ก (0.03 กก. ต่อ 1 กก. เหล็ก)
            </label>
            {form.use_wire && (
              <MasterSelect
                items={optsWireMat}
                value={form.wire_item_id}
                onChange={(id) => setForm({ ...form, wire_item_id: id })}
                placeholder="-- ลวดผูกเหล็ก --"
              />
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_prop}
                onChange={(e) =>
                  setForm({ ...form, use_prop: e.target.checked })
                }
              />
              ใช้ไม้ค้ำยัน
            </label>
            {form.use_prop && (
              <div className="grid gap-2 sm:grid-cols-2">
                <MasterSelect
                  items={optsPropMat}
                  value={form.prop_item_id}
                  onChange={(id) => setForm({ ...form, prop_item_id: id })}
                  placeholder="-- ไม้ค้ำยัน --"
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="จำนวนต่อ 1 ฐาน"
                  value={form.prop_per_footing}
                  onChange={(e) =>
                    setForm({ ...form, prop_per_footing: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_kera}
                onChange={(e) =>
                  setForm({ ...form, use_kera: e.target.checked })
                }
              />
              ใช้ไม้เคร่า
            </label>
            {form.use_kera && (
              <div className="grid gap-2 sm:grid-cols-2">
                <MasterSelect
                  items={optsKeraMat}
                  value={form.kera_item_id}
                  onChange={(id) => setForm({ ...form, kera_item_id: id })}
                  placeholder="-- ไม้เคร่า --"
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="จำนวนต่อ 1 ฐาน"
                  value={form.kera_per_footing}
                  onChange={(e) =>
                    setForm({ ...form, kera_per_footing: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_excavate}
                onChange={(e) =>
                  setForm({ ...form, use_excavate: e.target.checked })
                }
              />
              ใช้งานขุดดิน (ค่าแรง)
            </label>
            {form.use_excavate && (
              <div className="space-y-2">
                <MasterSelect
                  items={optsExcavateLab}
                  value={form.excavate_item_id}
                  onChange={(id) =>
                    setForm({ ...form, excavate_item_id: id })
                  }
                  placeholder="-- รายการค่าแรงขุดดิน --"
                />
                <p className="text-xs text-slate-400">
                  ขนาดหลุมขุด (แยกจากขนาดฐาน)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="กว้าง ม."
                    value={form.excavate_width_m}
                    onChange={(e) =>
                      setForm({ ...form, excavate_width_m: e.target.value })
                    }
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="ยาว ม."
                    value={form.excavate_length_m}
                    onChange={(e) =>
                      setForm({ ...form, excavate_length_m: e.target.value })
                    }
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="ลึก ม."
                    value={form.excavate_height_m}
                    onChange={(e) =>
                      setForm({ ...form, excavate_height_m: e.target.value })
                    }
                  />
                </div>
              </div>
            )}
          </div>

          <div className="border rounded-md p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.use_backfill}
                onChange={(e) =>
                  setForm({ ...form, use_backfill: e.target.checked })
                }
              />
              ใช้งานถมดินกลับ (ค่าแรง)
            </label>
            {form.use_backfill && (
              <>
                <MasterSelect
                  items={optsBackfillLab}
                  value={form.backfill_item_id}
                  onChange={(id) =>
                    setForm({ ...form, backfill_item_id: id })
                  }
                  placeholder="-- รายการค่าแรงถมดินกลับ --"
                />
                <p className="text-xs text-slate-400">
                  ปริมาตร = ดินขุด − (คอนกรีตฐาน + Lean + ทราย) คิดตอน Check
                </p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">กลุ่ม 3 — เหล็กเสริม</CardTitle>
          <CardDescription className="text-slate-500">
            A บน · B ล่าง · C รัด · D ตะแกรง — ค่าแรงเลือกครั้งเดียวด้านบน
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1 border rounded-md p-3 bg-slate-900/80">
            <Label>ค่าแรงงานเหล็ก (A–D รวม) — เลือกครั้งเดียว</Label>
            <MasterSelect
              items={optsRebarLab}
              value={form.rebar_labor_item_id}
              onChange={(id) =>
                setForm({ ...form, rebar_labor_item_id: id })
              }
              placeholder="-- ไม่ระบุ --"
            />
            <p className="text-xs text-slate-400">
              คิดจากน้ำหนักเหล็กรวม (กก.) ตอน Refresh
            </p>
          </div>

          {form.rebar.map((row) => {
  const isTie = row.position_code === "E";

  return (
    <div
      key={row.position_code}
      className="border rounded-md p-3 space-y-2"
      onMouseEnter={() => setHoverRebar(row.position_code)}
      onMouseLeave={() => setHoverRebar(null)}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{row.label}</p>

        {/* กรณีไม่ใช่เหล็กรัด (E) */}
        {!isTie && (
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={row.is_auto_count}
                onChange={(e) =>
                  updateRebarField(
                    row.position_code,
                    "is_auto_count",
                    e.target.checked
                  )
                }
              />
              คำนวณจำนวนอัตโนมัติ
            </label>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={row.is_auto_length}
                onChange={(e) =>
                  updateRebarField(
                    row.position_code,
                    "is_auto_length",
                    e.target.checked
                  )
                }
              />
              คำนวณความยาวอัตโนมัติ
            </label>
          </div>
        )}

        {/* กรณีเป็นเหล็กรัด (E) */}
        {isTie && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={
                !!row.item_id || parseFloat(row.length_per_bar_m) > 0
              }
              onChange={(e) => {
                if (!e.target.checked) {
                  updateRebarField(row.position_code, "item_id", "");
                  updateRebarField(row.position_code, "length_per_bar_m", "");
                  updateRebarField(row.position_code, "bar_count", "");
                  updateRebarField(row.position_code, "is_auto_count", false);
                } else {
                  updateRebarField(row.position_code, "is_auto_count", true);
                  updateRebarField(
                    row.position_code,
                    "covering_m",
                    row.covering_m || "0.05"
                  );
                }
              }}
            />
            ใช้เหล็กรัดรอบ
          </label>
        )}
      </div>

      {/* ส่วนฟอร์มรายละเอียด (แสดงเมื่อไม่ใช่ tie หรือเมื่อเปิดใช้) */}
      {(!isTie || row.is_auto_count || row.item_id) && (
        <>
          <MasterSelect
            items={optsRebarMat}
            value={row.item_id}
            onChange={(id) =>
              updateRebarField(row.position_code, "item_id", id)
            }
            placeholder="-- ชนิดเหล็ก --"
          />

          {!isTie && (
            <div className="grid grid-cols-2 gap-2">
              <select
                className="w-full border rounded-md h-9 px-3 text-sm relative z-10"
                value={
                  isBarShapeCode(String(row.bar_shape))
                    ? row.bar_shape
                    : legacyShapeToCode(row.bar_shape)
                }
                onChange={(e) =>
                  updateRebarField(
                    row.position_code,
                    "bar_shape",
                    e.target.value
                  )
                }
              >
                {FOOTING_BAR_SHAPES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.nameTh}
                  </option>
                ))}
              </select>

              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                value={row.orientation}
                onChange={(e) =>
                  updateRebarField(
                    row.position_code,
                    "orientation",
                    e.target.value
                  )
                }
              >
                <option value="">-- แนวจัดวาง --</option>
                <option value="width">ด้านกว้าง</option>
                <option value="length">ด้านยาว</option>
              </select>
            </div>
          )}

          <div
            className={`grid gap-2 ${
              isTie ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"
            }`}
          >
            {!isTie && (
              <Input
                type="number"
                step="0.01"
                placeholder="ระยะ @ ม."
                value={row.spacing_m}
                onChange={(e) =>
                  updateRebarField(
                    row.position_code,
                    "spacing_m",
                    e.target.value
                  )
                }
              />
            )}
            <Input
              type="number"
              step="0.001"
              placeholder="Cover ม."
              value={row.covering_m}
              onChange={(e) =>
                updateRebarField(
                  row.position_code,
                  "covering_m",
                  e.target.value
                )
              }
            />
            <Input
              type="number"
              step="0.01"
              placeholder="งอหัวรวม 2 ด้าน ม."
              value={row.hook_total_m}
              onChange={(e) =>
                updateRebarField(
                  row.position_code,
                  "hook_total_m",
                  e.target.value
                )
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs text-slate-400">จำนวนเส้น</Label>
              <Input
                type="number"
                step="0.01"
                value={row.bar_count}
                onChange={(e) => {
                  updateRebarField(
                    row.position_code,
                    "is_auto_count",
                    false
                  );
                  updateRebarField(
                    row.position_code,
                    "bar_count",
                    e.target.value
                  );
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-slate-400">ยาว/ท่อน (ม.)</Label>
              <Input
                type="number"
                step="0.0001"
                value={row.length_per_bar_m}
                onChange={(e) => {
                  updateRebarField(
                    row.position_code,
                    "is_auto_length",
                    false
                  );
                  updateRebarField(
                    row.position_code,
                    "length_per_bar_m",
                    e.target.value
                  );
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
})}

          <div className="space-y-1">
            <Label>หมายเหตุ</Label>
            <Input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="ถ้ามี"
            />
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
            ลบชิ้นงาน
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
                <CardDescription className="text-slate-500">
                  เลือกชิ้นงานแล้วกด Refresh เพื่อคำนวณจากข้อมูลที่บันทึกใน Add
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row gap-3 sm:items-end">
                <div className="flex-1 space-y-1">
                  <Label>ชิ้นงาน</Label>
                  <select
                    className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                    value={checkElementId}
                    onChange={async (e) => {
                      const id = e.target.value;
                      setCheckElementId(id);
                      await loadResults(id);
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
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-slate-100">ผลคำนวณ</CardTitle>
                <CardDescription className="text-slate-500">
                  ปริมาณดิบ / เผื่อเสียหาย · ราคา snapshot ตอน Refresh
                </CardDescription>
              </CardHeader>
              <CardContent>
                {results.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">
                    ยังไม่มีผล — กด Refresh หลังบันทึก Add Data
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                                    <table className="w-full text-sm min-w-[720px]">
                      <thead>
                        <tr className="border-b border-slate-800 text-left text-slate-400">
                          <th className="py-2 pr-2">รายการ</th>
                          <th className="py-2 pr-2">ที่มา</th>
                          <th className="py-2 pr-2 text-right">ปริมาณ</th>
                          <th className="py-2 pr-2">หน่วย</th>
                          <th className="py-2 pr-2 text-right">ราคาวัสดุ</th>
                          <th className="py-2 pr-2 text-right">ราคาค่าแรง</th>
                          <th className="py-2 pr-2 text-right">เงินวัสดุ</th>
                          <th className="py-2 text-right">เงินค่าแรง</th>
                        </tr>
                      </thead>
                                            <tbody>
                        {checkGrouped.map((g) => (
  <Fragment key={g.label}>
    <tr className="bg-slate-900/80">
                              <td
                                colSpan={8}
                                className="py-1.5 pl-2 text-xs font-semibold text-sky-600"
                              >
                                {g.label}
                              </td>
                            </tr>
                            {g.rows.map((r, i) => {
                              const isMat = r.item_type === "material";
                              return (
                                <tr
                                  key={`${g.label}-${i}`}
                                  className="border-b border-slate-800/60"
                                >
                                  <td className="py-2 pr-2 pl-3">
                                    {r.item_name}
                                  </td>
                                  <td className="py-2 pr-2 text-xs text-slate-500">
                                    {r.source}
                                  </td>
                                  <td className="py-2 pr-2 text-right">
                                    {r.quantity_raw.toLocaleString()}
                                  </td>
                                  <td className="py-2 pr-2">{r.unit}</td>
                                  <td className="py-2 pr-2 text-right">
                                    {(isMat ? r.unit_price : 0).toLocaleString()}
                                  </td>
                                  <td className="py-2 pr-2 text-right">
                                    {(isMat ? 0 : r.unit_price).toLocaleString()}
                                  </td>
                                  <td className="py-2 pr-2 text-right">
                                    {(isMat ? r.amount_raw : 0).toLocaleString()}
                                  </td>
                                  <td className="py-2 text-right">
                                    {(isMat ? 0 : r.amount_raw).toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })}
                            </Fragment>
))}
                      </tbody>
                      <tfoot>
                        <tr className="font-medium border-t">
                          <td colSpan={6} className="py-2 text-right">
                            รวมวัสดุ (ดิบ)
                          </td>
                          <td className="py-2 pr-2 text-right">
                            {results
                              .filter((r) => r.item_type === "material")
                              .reduce((s, r) => s + (r.amount_raw || 0), 0)
                              .toLocaleString()}
                          </td>
                          <td className="py-2 text-right">0</td>
                        </tr>
                        <tr className="font-medium">
                          <td colSpan={6} className="py-2 text-right">
                            รวมค่าแรง (ดิบ)
                          </td>
                          <td className="py-2 pr-2 text-right">0</td>
                          <td className="py-2 text-right">
                            {results
                              .filter((r) => r.item_type === "labor")
                              .reduce((s, r) => s + (r.amount_raw || 0), 0)
                              .toLocaleString()}
                          </td>
                        </tr>
                        <tr className="font-semibold">
                          <td colSpan={6} className="py-2 text-right">
                            รวมทั้งหมด (ดิบ)
                          </td>
                          <td colSpan={2} className="py-2 text-right">
                            {results
                              .reduce((s, r) => s + (r.amount_raw || 0), 0)
                              .toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

                {tab === "report" && (
          <div className="space-y-5">
            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-white">สรุป — ฐานราก</CardTitle>
                <CardDescription className="text-slate-400">
                  รวมทุกชิ้นงาน · สลับเผื่อเสียหาย / เทียบเส้น
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={reportWaste ? "outline" : "default"}
                    className={!reportWaste ? "bg-sky-600 hover:bg-sky-500" : "border-slate-600"}
                    onClick={() => setReportWaste(false)}
                  >
                    ไม่เผื่อ
                  </Button>
                  <Button
                    size="sm"
                    variant={reportWaste ? "default" : "outline"}
                    className={reportWaste ? "bg-sky-600 hover:bg-sky-500" : "border-slate-600"}
                    onClick={() => setReportWaste(true)}
                  >
                    เผื่อเสียหาย
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-600 text-slate-200"
                    onClick={loadReport}
                    disabled={loadingReport}
                  >
                    {loadingReport ? "กำลังโหลด..." : "รีโหลด"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-600 text-slate-200"
                    onClick={clearAllReportQty}
                    disabled={Object.keys(qtyOverrides).length === 0}
                  >
                    รีเซ็ตจำนวนจากระบบ
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 text-white hover:bg-emerald-500"
                    onClick={() => void handleSaveReportToBoq()}
                    disabled={savingReport || Object.keys(qtyOverrides).length === 0}
                  >
                    {savingReport ? "กำลังบันทึก..." : "บันทึกไปยัง BOQ"}
                  </Button>
                  <label className="ml-1 flex items-center gap-2 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={reportAsBar}
                      onChange={(e) => setReportAsBar(e.target.checked)}
                    />
                    แสดงเทียบเป็นเส้น
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-800 p-4">
                    <p className="text-xs text-slate-400">รายการ</p>
                    <p className="text-2xl font-semibold">{visibleReport.length}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-900/40 p-4 ring-1 ring-emerald-500/30">
                    <p className="text-xs text-emerald-300/80">ค่าวัสดุ</p>
                    <p className="text-xl font-semibold tabular-nums text-emerald-300">
                      {totalMaterial.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-900/30 p-4 ring-1 ring-amber-500/30">
                    <p className="text-xs text-amber-300/80">ค่าแรง</p>
                    <p className="text-xl font-semibold tabular-nums text-amber-200">
                      {totalLabor.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      รวม {(totalMaterial + totalLabor).toLocaleString("th-TH", { maximumFractionDigits: 0 })} บาท
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-white">รายการวัสดุ · ค่าแรง</CardTitle>
                <CardDescription className="text-slate-400">
                  ราคา snapshot ตอน Refresh
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingReport ? (
                  <p className="py-8 text-center text-sm text-slate-400">กำลังโหลด...</p>
                ) : visibleReport.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    ยังไม่มีข้อมูล — ไป Check แล้ว Refresh ทีละชิ้นงานก่อน
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-700">
                    <table className="w-full min-w-[800px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-700 bg-slate-800 text-slate-400">
                          <th className="px-3 py-2 text-left">รายการ</th>
                          <th className="px-3 py-2 text-left">ประเภท</th>
                          <th className="px-3 py-2 text-right">จำนวน</th>
                          <th className="px-3 py-2 text-left">หน่วย</th>
                          {reportAsBar && (
                            <th className="px-3 py-2 text-right">เทียบเส้น</th>
                          )}
                          <th className="px-3 py-2 text-right">ราคาวัสดุ</th>
                          <th className="px-3 py-2 text-right">ราคาค่าแรง</th>
                          <th className="px-3 py-2 text-right">เงินวัสดุ</th>
                          <th className="px-3 py-2 text-right">เงินค่าแรง</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleReport.map((r, i) => {
                          const qtyAuto = reportWaste
                            ? r.quantity_with_waste
                            : r.quantity_raw;
                          const qty = reportQtyOf(r);
                          const amt = reportAmtOf(r);
                          const overridden = reportIsOverridden(r);
                          const isMat = r.item_type === "material";
                          const bars = reportAsBar ? barFromKg(r, qty) : null;
                          return (
                            <tr key={i} className="border-b border-slate-800">
                              <td className="px-3 py-2">
                                <div>{r.item_name}</div>
                                {r.item_code && (
                                  <div className="text-xs text-slate-500">
                                    {r.item_code}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <span className={isMat ? "text-sky-400" : "text-violet-400"}>
                                  {isMat ? "วัสดุ" : "ค่าแรง"}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={
                                      overridden
                                        ? qtyOverrides[reportRowKey(r)]
                                        : String(Math.round(qty * 1000) / 1000)
                                    }
                                    onChange={(e) => setReportQty(r, e.target.value)}
                                    className={`h-8 w-24 rounded border bg-slate-900 px-2 text-right text-sm tabular-nums ${
                                      overridden
                                        ? "border-amber-500 text-amber-200"
                                        : "border-slate-600 text-slate-100"
                                    }`}
                                  />
                                  {overridden && (
                                    <button
                                      type="button"
                                      className="text-[10px] text-sky-400 hover:underline"
                                      onClick={() => setReportQty(r, "")}
                                    >
                                      รีเซ็ต ({qtyAuto.toLocaleString()})
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-slate-400">{r.unit}</td>
                              {reportAsBar && (
                                <td className="px-3 py-2 text-right text-slate-500">
                                  {bars != null ? `${bars.toFixed(2)} เส้น` : "—"}
                                </td>
                              )}
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? r.unit_price : 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? 0 : r.unit_price).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-sky-300/90">
                                {(isMat ? amt : 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-violet-300/90">
                                {(isMat ? 0 : amt).toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-slate-800/80 font-semibold">
                          <td className="px-3 py-3" colSpan={reportAsBar ? 7 : 6}>
                            รวมทั้งสิ้น
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                            {totalMaterial.toLocaleString()}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                            {totalLabor.toLocaleString()}
                          </td>
                        </tr>
                        <tr className="bg-amber-950/40 font-semibold">
                          <td className="px-3 py-3" colSpan={reportAsBar ? 7 : 6}>
                            รวมวัสดุ + ค่าแรง
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-amber-300" colSpan={2}>
                            {(totalMaterial + totalLabor).toLocaleString()}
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

      </main>
    </div>
    </div>
  );
}