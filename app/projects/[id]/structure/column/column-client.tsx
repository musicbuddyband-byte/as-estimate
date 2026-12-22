"use client";

import { useEffect, useRef, useState, Fragment } from "react";
import { createPortal } from "react-dom";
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

import { filterMaster } from "@/lib/masterFilter";

type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  unit: string;
  item_type: string;
  category?: string | null;
  sub_category?: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  default_waste?: number | null;
  standard_length?: number | null;
};

type ElementRow = {
  id: string;
  name: string;
  sort_order: number;
};

type ResultRow = {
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
  level_name?: string;
};

type FormState = {
  name: string;
  shape: "rect" | "round";
  level_name: string;
  width_m: string;
  length_m: string;
  diameter_m: string;
  height_m: string;
  quantity: string;
  concrete_item_id: string;
  concrete_labor_item_id: string;
  use_formwork: boolean;
  formwork_item_id: string;
  formwork_labor_item_id: string;
  use_nail: boolean;
  nail_item_id: string;
  main_item_id: string;
  main_bar_count: string;
  main_length_m: string;
  main_auto: boolean;
  main_cover_m: string;
  main_bend_m: string;
  main_lap_m: string;
  main_embed_m: string;
  tie_item_id: string;
  tie_spacing_m: string;
  tie_bar_count: string;
  tie_length_m: string;
  tie_auto: boolean;
  tie_cover_m: string;
  tie_hook_m: string;
  tie_layers: string;
  rebar_labor_item_id: string;
  use_wire: boolean;
  wire_item_id: string;
  note: string;
  use_kera: boolean;
  kera_item_id: string;
  kera_per_column: string;
  use_prop: boolean;
  prop_item_id: string;
  prop_per_column: string;
};

const emptyForm = (): FormState => ({
  name: "",
  shape: "rect",
  level_name: "ชั้นที่ 1",
  width_m: "0.30",
  length_m: "0.30",
  diameter_m: "0.30",
  height_m: "",
  quantity: "1",
  concrete_item_id: "",
  concrete_labor_item_id: "",
  use_formwork: true,
  formwork_item_id: "",
  formwork_labor_item_id: "",
  use_nail: false,
  nail_item_id: "",
  main_item_id: "",
  main_bar_count: "4",
  main_length_m: "",
  main_auto: true,
  main_cover_m: "0.04",
  main_bend_m: "0",
  main_lap_m: "0",
  main_embed_m: "0",
  tie_item_id: "",
  tie_spacing_m: "0.15",
  tie_bar_count: "",
  tie_length_m: "",
  tie_auto: true,
  tie_cover_m: "0.04",
  tie_hook_m: "0.14",
  tie_layers: "1",
  rebar_labor_item_id: "",
  use_wire: false,
  wire_item_id: "",
  note: "",
  use_kera: false,
  kera_item_id: "",
  kera_per_column: "4",
  use_prop: false,
  prop_item_id: "",
  prop_per_column: "4",
});

function compute(form: FormState): FormState {
  const next = { ...form };
  const h = parseFloat(next.height_m) || 0;
  const cover = parseFloat(next.main_cover_m) || 0.04;

  // เหล็กยืน
  if (next.main_auto) {
    const bend = parseFloat(next.main_bend_m) || 0;
    const lap = parseFloat(next.main_lap_m) || 0;
    const embed = parseFloat(next.main_embed_m) || 0;
    const len = h + bend + lap + embed;
    if (len > 0) next.main_length_m = String(Number(len.toFixed(4)));
  }

  // เหล็กปลอก
  if (next.tie_auto) {
    const spacing = parseFloat(next.tie_spacing_m) || 0;
    const hook = parseFloat(next.tie_hook_m) || 0;
    const layers = Math.max(1, parseFloat(next.tie_layers) || 1);
const count = spacing > 0 
  ? (Math.floor(h / spacing) + 1) * layers 
  : 0;

    let len = 0;
    if (next.shape === "round") {
      const D = parseFloat(next.diameter_m) || 0;
      const clearD = Math.max(D - 2 * cover, 0);
      len = Math.PI * clearD + hook;
    } else {
      const w = parseFloat(next.width_m) || 0;
      const l = parseFloat(next.length_m) || 0;
      const innerW = Math.max(w - 2 * cover, 0);
      const innerL = Math.max(l - 2 * cover, 0);
      len = 2 * (innerW + innerL) + hook;
    }

    if (count > 0) next.tie_bar_count = String(count);
    if (len > 0) next.tie_length_m = String(Number(len.toFixed(4)));
  }

  return next;
}

const LEVEL_ORDER = [
  "ชั้นที่ 1",
  "ชั้นที่ 2",
  "ชั้นที่ 3",
  "ชั้นที่ 4",
  "ชั้นที่ 5",
  "ชั้นหลังคา",
];

const RESULT_GROUP_LABELS: Record<string, string> = {
    concrete: "คอนกรีต",
    concrete_labor: "คอนกรีต",
    formwork: "ไม้แบบ",
    formwork_labor: "ไม้แบบ",
    nail: "ไม้แบบ",
    prop: "ค้ำยัน",
    kera: "เคร่า",
    main_bar: "เหล็กยืน",
    tie: "เหล็กปลอก",
    wire: "เหล็ก",
    rebar_labor: "เหล็ก",
  };

const RESULT_GROUP_ORDER = [
    "คอนกรีต",
    "ไม้แบบ",
    "ค้ำยัน",
    "เคร่า",
    "เหล็กยืน",
    "เหล็กปลอก",
    "เหล็ก",
  ];

function MasterSelect({
  items,
  value,
  onChange,
  placeholder = "-- เลือก --",
}: {
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const [box, setBox] = useState({ top: 0, left: 0, width: 0, maxH: 240 });

  const place = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom - 8;
    const spaceAbove = r.top - 8;
    const maxH = Math.max(160, Math.min(280, Math.max(spaceBelow, spaceAbove)));
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
    setBox({
      top: openUp ? Math.max(8, r.top - maxH - 4) : r.bottom + 4,
      left: r.left,
      width: r.width,
      maxH,
    });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if ((t as HTMLElement).closest?.("[data-master-menu]")) return;
      setOpen(false);
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("mousedown", close);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("mousedown", close);
    };
  }, [open]);

  const selected = items.find((i) => i.id === value);
  const filtered = items.filter((i) =>
    !q.trim() ? true : i.label.toLowerCase().includes(q.trim().toLowerCase())
  );

  return (
    <div>
      <button
        ref={btnRef}
        type="button"
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 text-left text-sm text-slate-100"
        onClick={() => {
          setOpen((o) => !o);
          setQ("");
        }}
      >
        <span className={selected ? "truncate text-slate-100" : "truncate text-slate-400"}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
      </button>
      {open &&
        createPortal(
          <div
            data-master-menu
            className="fixed z-[80] rounded-md border border-slate-700 bg-slate-900 shadow-xl shadow-black/40"
            style={{ top: box.top, left: box.left, width: box.width }}
          >
            <div className="border-b p-2">
              <input
                autoFocus
                className="h-8 w-full rounded-md border px-2 text-sm"
                placeholder="พิมพ์ค้นหา..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: box.maxH }}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-900/80"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                {placeholder}
              </button>
              {filtered.map((i) => (
  <button
    key={i.id}
    type="button"
    data-selected={i.id === value ? "true" : undefined}
    className="w-full px-3 py-2 text-left text-sm"
    onClick={() => {
      onChange(i.id);
      setOpen(false);
    }}
  >
    {i.label}
  </button>
))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

type ColumnSectionSvgProps = {
  shape: "rect" | "round";
  widthCm: number;
  lengthCm: number;
  diameterCm: number;
  mainBars?: number;
  coverCm?: number;
  className?: string;
};

export function ColumnSectionSvg({
  shape,
  widthCm,
  lengthCm,
  diameterCm,
  mainBars = 4,
  coverCm = 4,
  className,
}: ColumnSectionSvgProps) {
  const pad = 40;
  const maxSize = 220;
  const isRound = shape === "round";

  const size = isRound ? diameterCm : Math.max(widthCm, lengthCm);
  const scale = maxSize / Math.max(size, 1);

  const w = (isRound ? diameterCm : widthCm) * scale;
  const h = (isRound ? diameterCm : lengthCm) * scale;
  const cover = coverCm * scale;

  const svgSize = Math.max(w, h) + pad * 2;
  const cx = svgSize / 2;
  const cy = svgSize / 2;

  const barR = Math.max(3.5, Math.min(7, scale * 1.1));

  // จัดตำแหน่งเหล็กยืน
  const placeBars = () => {
    if (mainBars <= 0) return [];

    if (isRound) {
      const r = (diameterCm * scale) / 2 - cover;
      return Array.from({ length: mainBars }, (_, i) => {
        const angle = (i / mainBars) * Math.PI * 2 - Math.PI / 2;
        return {
          cx: cx + r * Math.cos(angle),
          cy: cy + r * Math.sin(angle),
        };
      });
    }

    // สี่เหลี่ยม
    const innerW = w - cover * 2;
    const innerH = h - cover * 2;
    const x0 = cx - w / 2 + cover;
    const y0 = cy - h / 2 + cover;

    if (mainBars <= 4) {
      const pts = [
        { cx: x0, cy: y0 },
        { cx: x0 + innerW, cy: y0 },
        { cx: x0, cy: y0 + innerH },
        { cx: x0 + innerW, cy: y0 + innerH },
      ];
      return pts.slice(0, mainBars);
    }

    // มากกว่า 4 เส้น → กระจายรอบๆ
    const pts: { cx: number; cy: number }[] = [];
    const perSide = Math.ceil(mainBars / 4);

    // ด้านบน
    for (let i = 0; i < perSide && pts.length < mainBars; i++) {
      pts.push({
        cx: x0 + (innerW * i) / Math.max(perSide - 1, 1),
        cy: y0,
      });
    }
    // ด้านขวา
    for (let i = 1; i < perSide && pts.length < mainBars; i++) {
      pts.push({
        cx: x0 + innerW,
        cy: y0 + (innerH * i) / Math.max(perSide - 1, 1),
      });
    }
    // ด้านล่าง
    for (let i = perSide - 2; i >= 0 && pts.length < mainBars; i--) {
      pts.push({
        cx: x0 + (innerW * i) / Math.max(perSide - 1, 1),
        cy: y0 + innerH,
      });
    }
    // ด้านซ้าย
    for (let i = perSide - 2; i >= 1 && pts.length < mainBars; i--) {
      pts.push({
        cx: x0,
        cy: y0 + (innerH * i) / Math.max(perSide - 1, 1),
      });
    }
    return pts;
  };

  const bars = placeBars();

  return (
    <svg
      viewBox={`0 0 ${svgSize} ${svgSize + 28}`}
      className={className}
      width="100%"
      style={{ maxWidth: 320 }}
    >
      {/* รูปทรงคอนกรีต */}
      {isRound ? (
        <circle
          cx={cx}
          cy={cy}
          r={w / 2}
          fill="#e2e8f0"
          stroke="#334155"
          strokeWidth={2}
        />
      ) : (
        <rect
          x={cx - w / 2}
          y={cy - h / 2}
          width={w}
          height={h}
          fill="#e2e8f0"
          stroke="#334155"
          strokeWidth={2}
          rx={2}
        />
      )}

      {/* เส้นปลอก (เส้นประ) */}
      {isRound ? (
        <circle
          cx={cx}
          cy={cy}
          r={Math.max(w / 2 - cover * 0.7, 4)}
          fill="none"
          stroke="#475569"
          strokeWidth={1.5}
          strokeDasharray="4 2"
        />
      ) : (
        <rect
          x={cx - w / 2 + cover * 0.6}
          y={cy - h / 2 + cover * 0.6}
          width={Math.max(w - cover * 1.2, 4)}
          height={Math.max(h - cover * 1.2, 4)}
          fill="none"
          stroke="#475569"
          strokeWidth={1.5}
          strokeDasharray="4 2"
          rx={1}
        />
      )}

      {/* จุดเหล็กยืน */}
      {bars.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={barR} fill="#1e293b" />
      ))}

      {/* มิติ */}
      <text
        x={cx}
        y={svgSize + 18}
        textAnchor="middle"
        fill="#64748b"
        fontSize={12}
        fontFamily="system-ui, sans-serif"
      >
        {isRound
          ? `Ø ${diameterCm.toFixed(0)} ซม.`
          : `${widthCm.toFixed(0)} × ${lengthCm.toFixed(0)} ซม.`}
      </text>
    </svg>
  );
}

export default function ColumnClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [projectName, setProjectName] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"add" | "check" | "report">("add");
  const [items, setItems] = useState<MasterItem[]>([]);
  const [elements, setElements] = useState<ElementRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [checkElementId, setCheckElementId] = useState("");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [reportRows, setReportRows] = useState<ResultRow[]>([]);
  const [reportWaste, setReportWaste] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportAsBar, setReportAsBar] = useState(false);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [savingReport, setSavingReport] = useState(false);
    const [cloneFromName, setCloneFromName] = useState<string | null>(null);

  // ... ฟังก์ชันต่างๆ จะใส่ใน Step ถัดไป
  const loadElements = async () => {
  const supabase = createClient();
  const { data } = await supabase
    .from("project_structure_elements")
    .select("id, name, sort_order")
    .eq("project_id", projectId)
    .eq("category", "column")
    .order("sort_order");
  setElements(data || []);
};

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
        .select("name, organization_id")
        .eq("id", projectId)
        .single();

      setProjectName(project?.name || "");
      const orgId = project?.organization_id as string | null | undefined;

      let master: typeof items extends (infer T)[] ? T[] : any[] = [];
      if (orgId) {
        const { data } = await supabase
          .from("master_items")
          .select(
            "id, code, name, short_name, unit, item_type, category, sub_category, unit_price, unit_weight, default_waste, standard_length"
          )
          .eq("is_active", true)
          .eq("scope", "org")
          .eq("organization_id", orgId)
          .order("name");
        master = data || [];
      }

      setItems(master);
      await loadElements();
      setLoading(false);
    };
    init();
  }, [projectId]);

  /** วัสดุ: material หรือไม่ระบุประเภท · ค่าแรง: labor เท่านั้น
   *  (คลังบริษัทบางรายการ item_type ว่าง — ต้องไม่ตัดทิ้ง)
   */
  const filterItems = (type: "material" | "labor") =>
    items.filter((i) => {
      const t = (i.item_type || "").trim().toLowerCase();
      if (type === "labor") return t === "labor";
      // material: รวมที่ไม่ใช่ labor (ว่าง / material / อื่นที่ไม่ใช่ค่าแรง)
      return t !== "labor";
    });

  /** แปลง Master → รูปแบบ local MasterSelect ({ id, label }) */
  const toOpts = (list: MasterItem[]) =>
    list.map((i) => ({
      id: i.id,
      label: `${i.short_name ? i.short_name + " — " : ""}${i.name} (${i.code})`,
    }));

  /**
   * รายการแนะนำตามหมวดอยู่บน · ตามด้วยรายการอื่นทั้งหมด (รวมคลังบริษัท)
   * ไม่ใช้ withFallback แบบ "ว่างถึงค่อยโชว์ทั้งหมด" เพราะถ้ามีวัสดุระบบอยู่แล้ว
   * รายการคลังจะไม่ถูกเติม
   */
  const mergePreferred = (preferred: MasterItem[], all: MasterItem[]) => {
    const seen = new Set(preferred.map((x) => x.id));
    return [...preferred, ...all.filter((x) => !seen.has(x.id))];
  };

  const allMat = filterItems("material");
  const allLab = filterItems("labor");

  const optsConcreteMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["คอนกรีต"]), allMat)
  );
  const optsConcreteLab = toOpts(
    mergePreferred(filterMaster(items, "labor", ["คอนกรีต"]), allLab)
  );
  const optsFormMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ไม้แบบ"]), allMat)
  );
  const optsFormLab = toOpts(
    mergePreferred(filterMaster(items, "labor", ["ไม้แบบ"]), allLab)
  );
  const optsNailMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ลวด,ตะปู"]), allMat)
  );
  const optsWireMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ลวด,ตะปู"]), allMat)
  );
  const optsRebarMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["เหล็กเส้น"]), allMat)
  );
  const optsRebarLab = toOpts(
    mergePreferred(filterMaster(items, "labor", ["เหล็กเส้น"]), allLab)
  );
  const optsKeraMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ไม้แบบ"]), allMat)
  );
  const optsPropMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ไม้แบบ"]), allMat)
  );
  const barFromKg = (row: { item_id: string | null }, qtyKg: number) => {
    const item = items.find((i) => i.id === row.item_id);
    if (!item) return null;
    const uw = item.unit_weight != null ? Number(item.unit_weight) : 0;
    const stdLen =
      item.standard_length != null ? Number(item.standard_length) : 0;
    if (uw <= 0 || stdLen <= 0 || qtyKg <= 0) return null;
    return qtyKg / (uw * stdLen);
  };
const getItem = (id: string | null | undefined) =>
  items.find((i) => i.id === id) || null;

const patch = (partial: Partial<FormState>, runCompute = false) => {
  setForm((prev) => {
    const next = { ...prev, ...partial };
    return runCompute ? compute(next) : next;
  });
};

const loadOne = async (elementId: string) => {
  const supabase = createClient();
  const { data } = await supabase
    .from("project_column_inputs")
    .select("*")
    .eq("element_id", elementId)
    .maybeSingle();

  const el = elements.find((e) => e.id === elementId);
  const next = emptyForm();
  next.name = el?.name || "";

  if (data) {
    next.shape = data.shape === "round" ? "round" : "rect";
    next.level_name = data.level_name || "ชั้นที่ 1";
    next.width_m = String(data.width_m ?? "0.30");
    next.length_m = String(data.length_m ?? "0.30");
    next.diameter_m = String(data.diameter_m ?? "0.30");
    next.height_m = String(data.height_m ?? "");
    next.quantity = String(data.quantity ?? 1);
    next.concrete_item_id = data.concrete_item_id || "";
    next.concrete_labor_item_id = data.concrete_labor_item_id || "";
    next.use_formwork = data.use_formwork !== false;
    next.formwork_item_id = data.formwork_item_id || "";
    next.formwork_labor_item_id = data.formwork_labor_item_id || "";
    next.use_nail = !!data.use_nail;
    next.nail_item_id = data.nail_item_id || "";
    next.main_item_id = data.main_item_id || "";
    next.main_bar_count = String(data.main_bar_count ?? 4);
    next.main_length_m = String(data.main_length_m ?? "");
    next.main_auto = data.main_auto !== false;
    next.main_cover_m = String(data.main_cover_m ?? "0.04");
    next.main_bend_m = String(data.main_bend_m ?? "0");
    next.main_lap_m = String(data.main_lap_m ?? "0");
    next.main_embed_m = String(data.main_embed_m ?? "0");
    next.tie_item_id = data.tie_item_id || "";
    next.tie_spacing_m = String(data.tie_spacing_m ?? "0.15");
    next.tie_bar_count = String(data.tie_bar_count ?? "");
    next.tie_length_m = String(data.tie_length_m ?? "");
    next.tie_auto = data.tie_auto !== false;
    next.tie_cover_m = String(data.tie_cover_m ?? "0.04");
    next.tie_hook_m = String(data.tie_hook_m ?? "0.14");
    next.tie_layers = String(data.tie_layers ?? 1);
    next.rebar_labor_item_id = data.rebar_labor_item_id || "";
    next.use_wire = !!data.use_wire;
    next.wire_item_id = data.wire_item_id || "";
    next.note = data.note || "";
    next.use_kera = !!data.use_kera;
    next.kera_item_id = data.kera_item_id || "";
    next.kera_per_column = String(data.kera_per_column ?? "4");
    next.use_prop = !!data.use_prop;
    next.prop_item_id = data.prop_item_id || "";
    next.prop_per_column = String(data.prop_per_column ?? "4");
  }

  setForm(compute(next));
  setSelectedId(elementId);
  setCloneFromName(null); // เลือกชิ้นจริง = ออกจากโหมดโคลน
};

const handleClone = async (elementId: string) => {
  const el = elements.find((e) => e.id === elementId);
  const src = String(el?.name || "").trim();

  await loadOne(elementId);

  // หลัง loadOne จะ set selectedId + เคลียร์ cloneFromName → ตั้งใหม่ทันที
  setSelectedId(null);
  setCloneFromName(src || null);
  setForm((prev) => ({
    ...prev,
    name: src ? `${src} (สำเนา)` : "",
  }));
  setTab("add");
};

const handleSave = async () => {
  const name = form.name.trim();

  if (!name) {
    alert("กรุณาใส่ชื่อเสา");
    return;
  }

  if (cloneFromName && name === cloneFromName) {
    alert(
      `ชื่อ「${name}」ซ้ำกับต้นฉบับที่โคลน — เปลี่ยนชื่อก่อนบันทึก (เช่น C2)`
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
  let elementId = selectedId;

  if (!elementId) {
    const { data: el, error } = await supabase
      .from("project_structure_elements")
      .insert({
        project_id: projectId,
        category: "column",
        name: name,
        sort_order: elements.length,
      })
      .select("id")
      .single();
    if (error || !el) {
      alert("สร้างชิ้นงานไม่สำเร็จ: " + (error?.message || ""));
      setSaving(false);
      return;
    }
    elementId = el.id;
  } else {
    await supabase
      .from("project_structure_elements")
      .update({ name: name, updated_at: new Date().toISOString() })
      .eq("id", elementId);
  }

  const payload = {
    element_id: elementId,
    project_id: projectId,
    shape: form.shape,
    level_name: form.level_name,
    width_m: parseFloat(form.width_m) || 0,
    length_m: parseFloat(form.length_m) || 0,
    diameter_m: parseFloat(form.diameter_m) || 0,
    height_m: parseFloat(form.height_m) || 0,
    quantity: parseFloat(form.quantity) || 1,
    concrete_item_id: form.concrete_item_id || null,
    concrete_labor_item_id: form.concrete_labor_item_id || null,
    use_formwork: form.use_formwork,
    formwork_item_id: form.use_formwork ? form.formwork_item_id || null : null,
    formwork_labor_item_id: form.use_formwork
      ? form.formwork_labor_item_id || null
      : null,
    use_nail: form.use_nail,
    nail_item_id: form.use_nail ? form.nail_item_id || null : null,
    main_item_id: form.main_item_id || null,
    main_bar_count: parseFloat(form.main_bar_count) || 0,
    main_length_m: parseFloat(form.main_length_m) || 0,
    main_auto: form.main_auto,
    main_cover_m: parseFloat(form.main_cover_m) || 0.04,
    main_bend_m: parseFloat(form.main_bend_m) || 0,
    main_lap_m: parseFloat(form.main_lap_m) || 0,
    main_embed_m: parseFloat(form.main_embed_m) || 0,
    tie_item_id: form.tie_item_id || null,
    tie_spacing_m: parseFloat(form.tie_spacing_m) || 0,
    tie_bar_count: parseFloat(form.tie_bar_count) || 0,
    tie_length_m: parseFloat(form.tie_length_m) || 0,
    tie_auto: form.tie_auto,
    tie_cover_m: parseFloat(form.tie_cover_m) || 0.04,
    tie_hook_m: parseFloat(form.tie_hook_m) || 0,
    tie_layers: parseFloat(form.tie_layers) || 1,
    rebar_labor_item_id: form.rebar_labor_item_id || null,
    use_wire: form.use_wire,
    wire_item_id: form.use_wire ? form.wire_item_id || null : null,
    note: form.note.trim() || null,
    updated_at: new Date().toISOString(),
    use_kera: form.use_kera,
    kera_item_id: form.use_kera ? form.kera_item_id || null : null,
    kera_per_column: parseFloat(form.kera_per_column) || 0,
    use_prop: form.use_prop,
    prop_item_id: form.use_prop ? form.prop_item_id || null : null,
    prop_per_column: parseFloat(form.prop_per_column) || 0,
  };

  const { error } = await supabase
    .from("project_column_inputs")
    .upsert(payload, { onConflict: "element_id" });

  setSaving(false);
  if (error) {
    alert("บันทึกไม่สำเร็จ: " + error.message);
    return;
  }
  await loadElements();
  setSelectedId(elementId);
  setCloneFromName(null);
  alert("บันทึกสำเร็จ");
};

const handleDelete = async () => {
  if (!selectedId || !confirm("ลบเสานี้?")) return;
  const supabase = createClient();
  await supabase.from("project_column_results").delete().eq("element_id", selectedId);
  await supabase.from("project_column_inputs").delete().eq("element_id", selectedId);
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
const loadResults = async (elementId: string) => {
  if (!elementId) {
    setResults([]);
    return;
  }
  const supabase = createClient();
  const { data } = await supabase
    .from("project_column_results")
    .select("*")
    .eq("element_id", elementId)
    .order("sort_order");
  setResults((data as ResultRow[]) || []);
};

const pushResult = (
  list: ResultRow[],
  item: MasterItem | null,
  qty: number,
  source: string,
  sort: number,
  levelName?: string
) => {
  if (qty <= 0) return;
  const wastePct = item?.default_waste != null ? Number(item.default_waste) : 0;
  const factor =
    wastePct > 1.5 ? 1 + wastePct / 100 : wastePct > 0 ? wastePct : 1;
  const qtyWaste = qty * factor;
  const price = item?.unit_price != null ? Number(item.unit_price) : 0;

  list.push({
    item_id: item?.id || null,
    item_code: item?.code || null,
    item_name: item?.name || source,
    item_type: item?.item_type || "material",
    unit: item?.unit || "-",
    quantity_raw: Number(qty.toFixed(4)),
    quantity_with_waste: Number(qtyWaste.toFixed(4)),
    unit_price: price,
    amount_raw: Number((qty * price).toFixed(2)),
    amount_with_waste: Number((qtyWaste * price).toFixed(2)),
    source,
    sort_order: sort,
    level_name: levelName,
  });
};

const handleRefresh = async () => {
  if (!checkElementId) return;
  setRefreshing(true);

  const supabase = createClient();
  const { data: input } = await supabase
    .from("project_column_inputs")
    .select("*")
    .eq("element_id", checkElementId)
    .maybeSingle();

  if (!input) {
    alert("ยังไม่มีข้อมูล Input ของชิ้นงานนี้");
    setRefreshing(false);
    return;
  }

  const list: ResultRow[] = [];
  let sort = 1;
  const n = Number(input.quantity) || 1;
  const levelName = input.level_name || "ชั้นที่ 1";

  // ----- คอนกรีต -----
  let volume = 0;
  if (input.shape === "round") {
    const d = Number(input.diameter_m) || 0;
    const h = Number(input.height_m) || 0;
    volume = (Math.PI * d * d) / 4 * h * n;
  } else {
    const w = Number(input.width_m) || 0;
    const l = Number(input.length_m) || 0;
    const h = Number(input.height_m) || 0;
    volume = w * l * h * n;
  }
  pushResult(list, getItem(input.concrete_item_id), volume, "concrete", sort++, levelName);
  pushResult(list, getItem(input.concrete_labor_item_id), volume, "concrete_labor", sort++, levelName);

  // ----- ไม้แบบ -----
  if (input.use_formwork) {
    let formArea = 0;
    if (input.shape === "round") {
      const d = Number(input.diameter_m) || 0;
      const h = Number(input.height_m) || 0;
      formArea = Math.PI * d * h * n; // พื้นที่ผิวด้านข้าง
    } else {
      const w = Number(input.width_m) || 0;
      const l = Number(input.length_m) || 0;
      const h = Number(input.height_m) || 0;
      formArea = 2 * (w + l) * h * n;
    }
    pushResult(list, getItem(input.formwork_item_id), formArea, "formwork", sort++, levelName);
    pushResult(list, getItem(input.formwork_labor_item_id), formArea, "formwork_labor", sort++, levelName);

    // ตะปู
    if (input.use_nail) {
      const nailQty = formArea * 0.25; // กก.
      pushResult(list, getItem(input.nail_item_id), nailQty, "nail", sort++, levelName);
    }

      if (input.use_prop) {
    const q = (Number(input.prop_per_column) || 0) * n;
    pushResult(list, getItem(input.prop_item_id), q, "prop", sort++, levelName);
  }
  if (input.use_kera) {
    const q = (Number(input.kera_per_column) || 0) * n;
    pushResult(list, getItem(input.kera_item_id), q, "kera", sort++, levelName);
  }
  }

  // ----- เหล็กยืน -----
  const mainCount = Number(input.main_bar_count) || 0;
  const mainLen = Number(input.main_length_m) || 0;
  const mainTotalM = mainCount * mainLen * n;
  const mainItem = getItem(input.main_item_id);
  let mainQty = mainTotalM;
  if (mainItem?.unit_weight && Number(mainItem.unit_weight) > 0) {
    mainQty = mainTotalM * Number(mainItem.unit_weight); // แปลงเป็น กก.
  }
  pushResult(list, mainItem, mainQty, "main_bar", sort++, levelName);

 // ----- เหล็กปลอก -----
const L = Number(input.length_m) || 0; // ความสูง/ยาว เสา (ม.)
const spacing = Number(input.tie_spacing_m) || 0;
const tieLen = Number(input.tie_length_m) || 0;
const tieLayers = Math.max(1, Number(input.tie_layers) || 1);

let tieCount = Number(input.tie_bar_count) || 0;
if (input.tie_auto && spacing > 0 && L > 0) {
  tieCount = Math.floor(L / spacing) + 1;
}

const tieTotalM = tieCount * tieLen * tieLayers * n; // n มีอยู่แล้วด้านบน
const tieItem = getItem(input.tie_item_id);
let tieQty = tieTotalM;
if (tieItem?.unit_weight && Number(tieItem.unit_weight) > 0) {
  tieQty = tieTotalM * Number(tieItem.unit_weight);
}
pushResult(list, tieItem, tieQty, "tie", sort++, levelName);

  // ----- ลวด -----
  if (input.use_wire) {
    const steelKg = (mainQty || 0) + (tieQty || 0);
    const wireQty = steelKg * 0.03;
    pushResult(list, getItem(input.wire_item_id), wireQty, "wire", sort++, levelName);
  }

  // ----- ค่าแรงเหล็ก -----
  const totalSteelKg = (mainQty || 0) + (tieQty || 0);
  pushResult(list, getItem(input.rebar_labor_item_id), totalSteelKg, "rebar_labor", sort++, levelName);

  // ลบของเก่าแล้วใส่ใหม่
  await supabase.from("project_column_results").delete().eq("element_id", checkElementId);

  if (list.length > 0) {
    const rows = list.map((r) => ({
      ...r,
      element_id: checkElementId,
      project_id: projectId,
    }));
    const { error } = await supabase.from("project_column_results").insert(rows);
    if (error) {
      alert("บันทึกผลลัพธ์ไม่สำเร็จ: " + error.message);
      setRefreshing(false);
      return;
    }
  }

  await loadResults(checkElementId);
  setRefreshing(false);
  alert("คำนวณเสร็จแล้ว");
};

const loadReport = async () => {
  setLoadingReport(true);
  const supabase = createClient();

  // ดึงผลลัพธ์ทั้งหมดของโปรเจกต์นี้
  const { data, error } = await supabase
    .from("project_column_results")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order");

  if (error) {
    alert("โหลด Report ไม่สำเร็จ: " + error.message);
    setLoadingReport(false);
    return;
  }

  setReportRows((data as ResultRow[]) || []);
  setLoadingReport(false);
};

// จัดกลุ่มตามชั้น
const reportByLevel: { level: string; rows: ResultRow[] }[] = (() => {
  const map = new Map<string, ResultRow[]>();

  for (const r of reportRows) {
    const level = r.level_name || "ไม่ระบุชั้น";
    if (!map.has(level)) map.set(level, []);
    map.get(level)!.push(r);
  }

  // เรียงตาม LEVEL_ORDER
  const ordered: { level: string; rows: ResultRow[] }[] = [];

  for (const level of LEVEL_ORDER) {
    if (map.has(level)) {
      ordered.push({ level, rows: map.get(level)! });
      map.delete(level);
    }
  }

  // ชั้นอื่นๆ ที่ไม่อยู่ในรายการ
  for (const [level, rows] of map) {
    ordered.push({ level, rows });
  }

  return ordered;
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
        localStorage.setItem(`struct_qty_ov_${projectId}_column`, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  const clearAllReportQty = () => {
    setQtyOverrides({});
    try { localStorage.removeItem(`struct_qty_ov_${projectId}_column`); } catch { /* ignore */ }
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
        .eq("category", "column");
      const ids = (els || []).map((e) => e.id);
      if (!ids.length) {
        alert("ไม่พบชิ้นงาน");
        setSavingReport(false);
        return;
      }
      const { data: allRows } = await supabase
        .from("project_column_results")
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
            .from("project_column_results")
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


const checkGrouped: { label: string; rows: ResultRow[] }[] = (() => {
  const map = new Map<string, ResultRow[]>();

  for (const r of results) {
    const label = RESULT_GROUP_LABELS[r.source] || r.source || "อื่นๆ";
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(r);
  }

  const ordered: { label: string; rows: ResultRow[] }[] = [];

  for (const label of RESULT_GROUP_ORDER) {
    if (map.has(label)) {
      ordered.push({ label, rows: map.get(label)! });
      map.delete(label);
    }
  }

  // กลุ่มที่ไม่อยู่ในลำดับที่กำหนด
  for (const [label, rows] of map) {
    ordered.push({ label, rows });
  }

  return ordered;
})();



   if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
  

      <div className="flex-1 min-w-0">
        {/* Header */}
        <header className="sticky top-0 z-10 border-b bg-white">
          <div className="mx-auto max-w-5xl space-y-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/projects/${projectId}/structure`)}
              >
                ← โครงสร้าง
              </Button>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-white">เสา</h1>
                <p className="text-xs text-slate-400">{projectName}</p>
              </div>
            </div>
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
              {(["add", "check", "report"] as const).map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant="ghost"
                  className={
                    tab === key
                      ? "bg-sky-600 text-white hover:bg-sky-500 hover:text-white"
                      : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  }
                  onClick={() => {
                    setTab(key);
                    if (key === "report") loadReport();
                  }}
                >
                  {key === "add"
                    ? "Add Data"
                    : key === "check"
                      ? "Check Data"
                      : "Report"}
                </Button>
              ))}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6">
          {/* ========== ADD ========== */}
          {tab === "add" && (
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              {/* ===== ซ้าย: รายการชิ้นงาน ===== */}
                           <Card className="h-fit border-slate-800 bg-slate-900/70 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base">ชิ้นงาน</CardTitle>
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
                      onClick={() => {
                        setSelectedId(null);
                        setCloneFromName(null);
                        setForm(emptyForm());
                      }}
                    >
                      + เพิ่มเสา
                    </Button>
                  </div>

                  {cloneFromName && (
                    <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                      กำลังสร้างสำเนาจาก「{cloneFromName}」— เปลี่ยนชื่อแล้วกดบันทึก
                    </p>
                  )}

                  {elements.map((el) => (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => loadOne(el.id)}
                      className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                        selectedId === el.id
                          ? "border-sky-500/50 bg-sky-500/20 text-sky-100 shadow-sm shadow-sky-900/20"
                          : "border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-600 hover:bg-slate-900"
                      }`}
                    >
                      {el.name}
                    </button>
                  ))}
                </CardContent>
              </Card>

              {/* ===== ขวา: ฟอร์ม ===== */}
              <div className="space-y-4">
                {/* แถวแรก: ขนาด + หน้าตัดเสา */}
                <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
                  <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                    <CardHeader>
                      <CardTitle className="text-base">ขนาด</CardTitle>
                      <CardDescription>
                        เลือกประเภทเสา แล้วกรอกขนาด
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1 sm:col-span-2">
                        <Label>ชื่อ *</Label>
                        <Input
                          value={form.name}
                          onChange={(e) => patch({ name: e.target.value })}
                          placeholder="C1"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label>ประเภทเสา</Label>
                        <select
                          className="h-9 w-full rounded-md border px-3 text-sm"
                          value={form.shape}
                          onChange={(e) =>
                            patch(
                              { shape: e.target.value as "rect" | "round" },
                              true
                            )
                          }
                        >
                          <option value="rect">เสาเหลี่ยม</option>
                          <option value="round">เสากลม</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <Label>ตำแหน่ง / ชั้น</Label>
                        <select
                          className="h-9 w-full rounded-md border px-3 text-sm"
                          value={form.level_name}
                          onChange={(e) =>
                            patch({ level_name: e.target.value })
                          }
                        >
                          <option value="ชั้นที่ 1">
                            ชั้นที่ 1 (Ground floor)
                          </option>
                          <option value="ชั้นที่ 2">ชั้นที่ 2</option>
                          <option value="ชั้นที่ 3">ชั้นที่ 3</option>
                          <option value="ชั้นที่ 4">ชั้นที่ 4</option>
                          <option value="ชั้นที่ 5">ชั้นที่ 5</option>
                          <option value="ชั้นหลังคา">ชั้นหลังคา</option>
                        </select>
                      </div>

                      {form.shape === "rect" ? (
                        <>
                          <div className="space-y-1">
                            <Label>กว้าง (ม.)</Label>
                            <Input
                              value={form.width_m}
                              onChange={(e) =>
                                patch({ width_m: e.target.value }, true)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>ยาว (ม.)</Label>
                            <Input
                              value={form.length_m}
                              onChange={(e) =>
                                patch({ length_m: e.target.value }, true)
                              }
                            />
                          </div>
                        </>
                      ) : (
                        <div className="space-y-1 sm:col-span-2">
                          <Label>เส้นผ่านศูนย์กลาง (ม.)</Label>
                          <Input
                            value={form.diameter_m}
                            onChange={(e) =>
                              patch({ diameter_m: e.target.value }, true)
                            }
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <Label>ความสูงเสา (ม.)</Label>
                        <Input
                          value={form.height_m}
                          onChange={(e) =>
                            patch({ height_m: e.target.value }, true)
                          }
                        />
                      </div>

                      <div className="space-y-1">
                        <Label>จำนวน (ต้น)</Label>
                        <Input
                          value={form.quantity}
                          onChange={(e) =>
                            patch({ quantity: e.target.value })
                          }
                        />
                      </div>
                    </CardContent>
                  </Card>

                  {/* SVG */}
                  <Card className="h-fit lg:sticky lg:top-4">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">หน้าตัดเสา</CardTitle>
                      <CardDescription className="text-xs">
                        อัปเดตตามขนาด · เหล็กยืน
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex justify-center pt-0">
                      <ColumnSectionSvg
                        shape={form.shape}
                        widthCm={(Number(form.width_m) || 0.3) * 100}
                        lengthCm={(Number(form.length_m) || 0.3) * 100}
                        diameterCm={(Number(form.diameter_m) || 0.3) * 100}
                        mainBars={Number(form.main_bar_count) || 4}
                        coverCm={(Number(form.main_cover_m) || 0.04) * 100}
                        className="w-full"
                      />
                    </CardContent>
                  </Card>
                </div>

                {/* วัสดุและค่าแรง */}
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base">วัสดุและค่าแรง</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <MasterSelect
                      items={optsConcreteMat}
                      value={form.concrete_item_id}
                      onChange={(id) => patch({ concrete_item_id: id })}
                      placeholder="-- คอนกรีต --"
                    />
                    <MasterSelect
                      items={optsConcreteLab}
                      value={form.concrete_labor_item_id}
                      onChange={(id) => patch({ concrete_labor_item_id: id })}
                      placeholder="-- ค่าแรงคอนกรีต --"
                    />

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.use_formwork}
                        onChange={(e) =>
                          patch({ use_formwork: e.target.checked })
                        }
                      />
                      ใช้ไม้แบบ
                    </label>

                    {form.use_formwork && (
                      <>
                        <MasterSelect
                          items={optsFormMat}
                          value={form.formwork_item_id}
                          onChange={(id) => patch({ formwork_item_id: id })}
                          placeholder="-- ไม้แบบ --"
                        />
                        <MasterSelect
                          items={optsFormLab}
                          value={form.formwork_labor_item_id}
                          onChange={(id) =>
                            patch({ formwork_labor_item_id: id })
                          }
                          placeholder="-- ค่าแรงไม้แบบ --"
                        />
                      </>
                    )}

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.use_nail}
                        onChange={(e) =>
                          patch({ use_nail: e.target.checked })
                        }
                      />
                      ตะปู 0.25 กก. ต่อ ตร.ม. ไม้แบบ
                    </label>
                    {form.use_nail && (
                      <MasterSelect
                        items={optsNailMat}
                        value={form.nail_item_id}
                        onChange={(id) => patch({ nail_item_id: id })}
                        placeholder="-- ตะปู --"
                      />
                    )}

                    <label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.use_prop}
    onChange={(e) => patch({ use_prop: e.target.checked })}
  />
  ใช้ไม้ค้ำยัน
</label>
{form.use_prop && (
  <div className="grid gap-2 sm:grid-cols-2">
    <MasterSelect
      items={optsPropMat}
      value={form.prop_item_id}
      onChange={(id) => patch({ prop_item_id: id })}
      placeholder="-- ไม้ค้ำยัน --"
    />
    <Input
      type="number"
      step="1"
      placeholder="จำนวน/ต้น"
      value={form.prop_per_column}
      onChange={(e) => patch({ prop_per_column: e.target.value })}
    />
  </div>
)}

<label className="flex items-center gap-2 text-sm">
  <input
    type="checkbox"
    checked={form.use_kera}
    onChange={(e) => patch({ use_kera: e.target.checked })}
  />
  ใช้ไม้เคร่า
</label>
{form.use_kera && (
  <div className="grid gap-2 sm:grid-cols-2">
    <MasterSelect
      items={optsKeraMat}
      value={form.kera_item_id}
      onChange={(id) => patch({ kera_item_id: id })}
      placeholder="-- ไม้เคร่า --"
    />
    <Input
      type="number"
      step="1"
      placeholder="จำนวน/ต้น"
      value={form.kera_per_column}
      onChange={(e) => patch({ kera_per_column: e.target.value })}
    />
  </div>
)}
                  </CardContent>
                </Card>

                {/* เหล็ก */}
                <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                  <CardHeader>
                    <CardTitle className="text-base">เหล็ก</CardTitle>
                    <CardDescription>
                      เหล็กยืน: ยาว = ความสูง + งอฉาก + ต่อทาบ + ระยะฝัง
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <MasterSelect
                      items={optsRebarLab}
                      value={form.rebar_labor_item_id}
                      onChange={(id) => patch({ rebar_labor_item_id: id })}
                      placeholder="-- ค่าแรงเหล็ก --"
                    />

                    {/* เหล็กยืน */}
                    <div className="space-y-2 rounded-md border p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">เหล็กยืน</p>
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          <input
                            type="checkbox"
                            checked={form.main_auto}
                            onChange={(e) =>
                              patch(
                                { main_auto: e.target.checked },
                                e.target.checked
                              )
                            }
                          />
                          คำนวณอัตโนมัติ
                        </label>
                      </div>
                      <MasterSelect
                        items={optsRebarMat}
                        value={form.main_item_id}
                        onChange={(id) => patch({ main_item_id: id })}
                        placeholder="-- ชนิดเหล็กยืน --"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          placeholder="จำนวนเส้น/ต้น"
                          value={form.main_bar_count}
                          onChange={(e) =>
                            patch({ main_bar_count: e.target.value })
                          }
                        />
                        <Input
                          placeholder="ยาว/เส้น (ม.)"
                          value={form.main_length_m}
                          className={
                            form.main_auto ? "input-auto-focus" : undefined
                          }
                          onChange={(e) =>
                            patch({
                              main_length_m: e.target.value,
                              main_auto: false,
                            })
                          }
                        />
                        <Input
                          placeholder="งอฉาก (ม.)"
                          value={form.main_bend_m}
                          onChange={(e) =>
                            patch({ main_bend_m: e.target.value }, true)
                          }
                        />
                        <Input
                          placeholder="เผื่อต่อทาบ (ม.)"
                          value={form.main_lap_m}
                          onChange={(e) =>
                            patch({ main_lap_m: e.target.value }, true)
                          }
                        />
                        <Input
                          placeholder="ระยะฝัง (ม.)"
                          value={form.main_embed_m}
                          onChange={(e) =>
                            patch({ main_embed_m: e.target.value }, true)
                          }
                        />
                        <Input
                          placeholder="Cover (ม.)"
                          value={form.main_cover_m}
                          onChange={(e) =>
                            patch({ main_cover_m: e.target.value }, true)
                          }
                        />
                      </div>
                    </div>

                  {/* เหล็กปลอก */}
<div className="space-y-2 rounded-md border p-3">
  <div className="flex items-center justify-between gap-2">
    <p className="text-sm font-medium">เหล็กปลอก</p>
    <label className="flex items-center gap-1.5 text-xs text-slate-500">
      <input
        type="checkbox"
        checked={form.tie_auto}
        onChange={(e) =>
          patch({ tie_auto: e.target.checked }, e.target.checked)
        }
      />
      คำนวณอัตโนมัติ
    </label>
  </div>

  <MasterSelect
    items={optsRebarMat}
    value={form.tie_item_id}
    onChange={(id) => patch({ tie_item_id: id })}
    placeholder="-- ชนิดเหล็กปลอก --"
  />

  <div className="grid grid-cols-2 gap-2">
    <Input
      placeholder="ระยะ @ (ม.)"
      value={form.tie_spacing_m}
      onChange={(e) =>
        patch(
          { tie_spacing_m: e.target.value, tie_auto: true },
          true
        )
      }
    />
    <Input
      placeholder="จำนวนปลอก/ต้น"
      value={form.tie_bar_count}
      className={form.tie_auto ? "input-auto-focus" : undefined}
      onChange={(e) =>
        patch({
          tie_bar_count: e.target.value,
          tie_auto: false,
        })
      }
    />
    <Input
  placeholder="จำนวนชั้น"
  value={form.tie_layers}
  onChange={(e) => patch({ tie_layers: e.target.value }, true)}  // ← เพิ่ม true
/>
    <Input
      placeholder="ยาว/เส้น (ม.)"
      value={form.tie_length_m}
      className={form.tie_auto ? "input-auto-focus" : undefined}
      onChange={(e) =>
        patch({
          tie_length_m: e.target.value,
          tie_auto: false,
        })
      }
    />
    <Input
      placeholder="Cover (ม.)"
      value={form.tie_cover_m}
      onChange={(e) =>
        patch({ tie_cover_m: e.target.value }, true)
      }
    />
    <Input
      placeholder="งอหัวรวม (ม.)"
      value={form.tie_hook_m}
      onChange={(e) =>
        patch({ tie_hook_m: e.target.value }, true)
      }
    />
  </div>
  
</div>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.use_wire}
                        onChange={(e) =>
                          patch({ use_wire: e.target.checked })
                        }
                      />
                      ลวดผูกเหล็ก 0.03 กก. ต่อ 1 กก. เหล็ก
                    </label>
                    {form.use_wire && (
                      <MasterSelect
                        items={optsWireMat}
                        value={form.wire_item_id}
                        onChange={(id) => patch({ wire_item_id: id })}
                        placeholder="-- ลวด --"
                      />
                    )}

                    <Input
                      placeholder="หมายเหตุ"
                      value={form.note}
                      onChange={(e) => patch({ note: e.target.value })}
                    />
                  </CardContent>
                </Card>

                {/* ปุ่ม */}
                <div className="flex gap-2">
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
                </div>
              </div>
            </div>
          )}

          {/* ========== CHECK ========== */}
          {tab === "check" && (
  <div className="space-y-4">
    <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
      <CardHeader>
        <CardTitle className="text-base">Check Data</CardTitle>
        <CardDescription>
          เลือกชิ้นงานแล้วกด Refresh
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label>ชิ้นงาน</Label>
          <select
            className="h-9 w-full rounded-md border px-3 text-sm"
            value={checkElementId}
            onChange={(e) => {
              setCheckElementId(e.target.value);
              loadResults(e.target.value);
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
        {results.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            ยังไม่มีผล
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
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
                {checkGrouped.map((group) => (
                  <Fragment key={group.label}>
                    {/* หัวกลุ่ม */}
                    <tr className="bg-slate-900/80 dark:bg-slate-800/70">
                      <td
                        colSpan={8}
                        className="py-1.5 pl-2 text-xs font-semibold text-sky-600 dark:text-sky-300"
                      >
                        {group.label}
                      </td>
                    </tr>

                    {group.rows.map((r, i) => {
                      const isMat = r.item_type === "material";
                      return (
                        <tr
                          key={`${group.label}-${i}`}
                          className="border-b border-slate-800/60 dark:border-slate-700/40"
                        >
                          <td className="py-2 pr-2 pl-3">{r.item_name}</td>
                          <td className="py-2 pr-2 text-slate-400">
                            {r.source || "-"}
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

                {/* รวมท้าย */}
                {results.length > 0 && (() => {
                  const sumMat = results
                    .filter((r) => r.item_type === "material")
                    .reduce((s, r) => s + (r.amount_raw || 0), 0);
                  const sumLab = results
                    .filter((r) => r.item_type !== "material")
                    .reduce((s, r) => s + (r.amount_raw || 0), 0);

                  return (
                    <>
                      <tr>
                        <td
                          colSpan={6}
                          className="pt-3 text-right text-slate-400"
                        >
                          รวมวัสดุ (ดิบ)
                        </td>
                        <td className="pt-3 text-right">
                          {sumMat.toLocaleString()}
                        </td>
                        <td className="pt-3 text-right">0</td>
                      </tr>
                      <tr>
                        <td
                          colSpan={6}
                          className="text-right text-slate-400"
                        >
                          รวมค่าแรง (ดิบ)
                        </td>
                        <td className="text-right">0</td>
                        <td className="text-right">
                          {sumLab.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td
                          colSpan={6}
                          className="pb-2 text-right font-medium text-slate-300"
                        >
                          รวมทั้งหมด (ดิบ)
                        </td>
                        <td
                          colSpan={2}
                          className="pb-2 text-right font-medium"
                        >
                          {(sumMat + sumLab).toLocaleString()}
                        </td>
                      </tr>
                    </>
                  );
                })()}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  </div>
)}

          {/* ========== REPORT ========== */}
         {tab === "report" && (
          <div className="space-y-5">
            {/* KPI */}
            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-white">สรุป — เสา</CardTitle>
                <CardDescription className="text-slate-400">
                  รวมทุกชิ้นงาน · แยกชั้น · สลับเผื่อเสียหาย / เทียบเส้น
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

                {(() => {
                  const all = reportByLevel.flatMap((l) => l.rows);
                  const sumMat = all
                    .filter((r) => r.item_type === "material")
                    .reduce(
                      (s, r) =>
                        s + reportAmtOf(r),
                      0
                    );
                  const sumLab = all
                    .filter((r) => r.item_type !== "material")
                    .reduce(
                      (s, r) =>
                        s + reportAmtOf(r),
                      0
                    );
                  const levels = reportByLevel.length;
                  const items = all.filter(
                    (r) =>
                      (reportWaste ? r.quantity_with_waste : r.quantity_raw) !==
                        0 ||
                      reportAmtOf(r) !== 0
                  ).length;
                  return (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-slate-800 p-4">
                        <p className="text-xs text-slate-400">ชั้น / กลุ่ม</p>
                        <p className="text-2xl font-semibold">{levels}</p>
                      </div>
                      <div className="rounded-xl bg-slate-800 p-4">
                        <p className="text-xs text-slate-400">รายการ</p>
                        <p className="text-2xl font-semibold">{items}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-900/40 p-4 ring-1 ring-emerald-500/30">
                        <p className="text-xs text-emerald-300/80">ค่าวัสดุ</p>
                        <p className="text-xl font-semibold tabular-nums text-emerald-300">
                          {sumMat.toLocaleString("th-TH", {
                            maximumFractionDigits: 0,
                          })}
                        </p>
                      </div>
                      <div className="rounded-xl bg-amber-900/30 p-4 ring-1 ring-amber-500/30">
                        <p className="text-xs text-amber-300/80">ค่าแรง</p>
                        <p className="text-xl font-semibold tabular-nums text-amber-200">
                          {sumLab.toLocaleString("th-TH", {
                            maximumFractionDigits: 0,
                          })}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-500">
                          รวม{" "}
                          {(sumMat + sumLab).toLocaleString("th-TH", {
                            maximumFractionDigits: 0,
                          })}{" "}
                          บาท
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-white">
                  รายการวัสดุ · ค่าแรง แยกชั้น
                </CardTitle>
                <CardDescription className="text-slate-400">
                  ราคา snapshot ตอน Refresh · สลับเผื่อด้านบนได้
                </CardDescription>
              </CardHeader>
              <CardContent>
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
                      {reportByLevel.length === 0 && (
                        <tr>
                          <td
                            colSpan={reportAsBar ? 9 : 8}
                            className="px-3 py-8 text-center text-slate-400"
                          >
                            ยังไม่มีข้อมูล — ไป Check แล้ว Refresh ชิ้นงานก่อน
                          </td>
                        </tr>
                      )}

                      {reportByLevel.map((lv) => {
                        const sumMat = lv.rows
                          .filter((r) => r.item_type === "material")
                          .reduce(
                            (s, r) =>
                              s +
                              reportAmtOf(r),
                            0
                          );
                        const sumLab = lv.rows
                          .filter((r) => r.item_type !== "material")
                          .reduce(
                            (s, r) =>
                              s +
                              reportAmtOf(r),
                            0
                          );
                        const spanAll = reportAsBar ? 9 : 8;

                        return (
                          <Fragment key={lv.level}>
                            <tr className="bg-slate-800/90">
                              <td
                                colSpan={spanAll}
                                className="px-3 py-2.5 text-sm font-semibold text-slate-200"
                              >
                                {lv.level}
                              </td>
                            </tr>

                            {lv.rows.map((r, i) => {
                              const isMat = r.item_type === "material";
                              const qtyAuto = reportWaste
                                ? r.quantity_with_waste
                                : r.quantity_raw;
                              const qty = reportQtyOf(r);
                              const amt = reportAmtOf(r);
                              const overridden = reportIsOverridden(r);
                              if (qty === 0 && amt === 0 && qtyAuto === 0) return null;
                              const bars = reportAsBar
                                ? barFromKg(r, qty)
                                : null;

                              return (
                                <tr
                                  key={`${lv.level}-${i}`}
                                  className="border-b border-slate-800"
                                >
                                  <td className="px-3 py-2">
                                    <div>{r.item_name}</div>
                                    {r.item_code ? (
                                      <div className="text-xs text-slate-500">
                                        {r.item_code}
                                      </div>
                                    ) : null}
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={
                                        isMat
                                          ? "text-sky-400"
                                          : "text-violet-400"
                                      }
                                    >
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
                                  <td className="px-3 py-2 text-slate-400">
                                    {r.unit}
                                  </td>
                                  {reportAsBar && (
                                    <td className="px-3 py-2 text-right text-slate-500">
                                      {bars != null
                                        ? `${bars.toFixed(2)} เส้น`
                                        : "—"}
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

                            <tr className="border-b border-slate-700 bg-slate-900/50">
                              <td
                                colSpan={reportAsBar ? 7 : 6}
                                className="px-3 py-2 text-right text-slate-400"
                              >
                                รวม · {lv.level}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-sky-300">
                                {sumMat.toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-violet-300">
                                {sumLab.toLocaleString()}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}

                      {reportByLevel.length > 0 &&
                        (() => {
                          const all = reportByLevel.flatMap((l) => l.rows);
                          const sumMat = all
                            .filter((r) => r.item_type === "material")
                            .reduce(
                              (s, r) =>
                                s +
                                (reportWaste
                                  ? r.amount_with_waste
                                  : r.amount_raw),
                              0
                            );
                          const sumLab = all
                            .filter((r) => r.item_type !== "material")
                            .reduce(
                              (s, r) =>
                                s +
                                (reportWaste
                                  ? r.amount_with_waste
                                  : r.amount_raw),
                              0
                            );
                          return (
                            <>
                              <tr className="bg-slate-800/80 font-semibold">
                                <td
                                  className="px-3 py-3"
                                  colSpan={reportAsBar ? 7 : 6}
                                >
                                  รวมทั้งสิ้น
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                                  {sumMat.toLocaleString()}
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                                  {sumLab.toLocaleString()}
                                </td>
                              </tr>
                              <tr className="bg-amber-950/40 font-semibold">
                                <td
                                  className="px-3 py-3"
                                  colSpan={reportAsBar ? 7 : 6}
                                >
                                  รวมวัสดุ + ค่าแรง
                                </td>
                                <td
                                  className="px-3 py-3 text-right tabular-nums text-amber-300"
                                  colSpan={2}
                                >
                                  {(sumMat + sumLab).toLocaleString()}
                                </td>
                              </tr>
                            </>
                          );
                        })()}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        </main>
      </div>
    </div>
  );
}

