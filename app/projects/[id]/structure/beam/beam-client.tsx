"use client";

import { useEffect, useRef, useState , Fragment } from "react";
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

type ElementRow = { id: string; name: string; sort_order: number };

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
  width_m: string;
  depth_m: string;
  length_m: string;
  quantity: string;
  concrete_item_id: string;
  concrete_labor_item_id: string;
  use_formwork: boolean;
  formwork_item_id: string;
  formwork_labor_item_id: string;
  formwork_skip_bottom: boolean;
  use_nail: boolean;
  nail_item_id: string;
  use_wire: boolean;
  wire_item_id: string;
  bot_item_id: string;
  bot_bar_count: string;
  bot_length_m: string;
  bot_auto: boolean;
  bot_cover_m: string;
  bot_hook_m: string;
  top_item_id: string;
  top_bar_count: string;
  top_length_m: string;
  top_auto: boolean;
  top_cover_m: string;
  top_hook_m: string;
  stirrup_item_id: string;
  stirrup_spacing_m: string;
  stirrup_count: string;
  stirrup_length_m: string;
  stirrup_layers: string;
  stirrup_auto: boolean;
  stirrup_cover_m: string;
  stirrup_hook_m: string;
  rebar_labor_item_id: string;
  note: string;
    beam_type: string;
  level_name: string;
  formwork_mode: string;
  cover_m: string;
  use_lean: boolean;
  lean_item_id: string;
  lean_thickness_m: string;
  use_sand: boolean;
  sand_item_id: string;
  sand_thickness_m: string;
  use_kerb: boolean;
  kerb_item_id: string;
  kerb_thickness_m: string;
  top_extra_item_id: string;
  top_extra_bar_count: string;
  top_extra_hook_m: string;
  top_extra_length_m: string;
  top_extra_auto: boolean;
  top_extra_span_mode: string;
  top_extra_span_m: string;
  bot_extra_item_id: string;
  bot_extra_bar_count: string;
  bot_extra_hook_m: string;
  bot_extra_length_m: string;
  bot_extra_auto: boolean;
  bot_extra_span_mode: string;
  bot_extra_span_m: string;
    kerb_labor_item_id: string;
  lean_labor_item_id: string;
  use_formwork_batten: boolean;
  formwork_batten_item_id: string;
  formwork_batten_per_set: string;
  formwork_batten_spacing_m: string;
  formwork_batten_auto: boolean;
  formwork_batten_qty: string;
  use_shore: boolean;
  shore_auto: boolean;
  shore_spacing_m: string;
  shore_batten_item_id: string;
  shore_batten_per_point: string;
  shore_prop_item_id: string;
  shore_prop_per_point: string;
  shore_joist_item_id: string;
  shore_joist_per_point: string;
};

const emptyForm = (): FormState => ({
  name: "",
  width_m: "",
  depth_m: "",
  length_m: "",
  quantity: "1",
  concrete_item_id: "",
  concrete_labor_item_id: "",
  use_formwork: true,
  formwork_item_id: "",
  formwork_labor_item_id: "",
  formwork_skip_bottom: false,
  use_nail: false,
  nail_item_id: "",
  use_wire: false,
  wire_item_id: "",
  bot_item_id: "",
  bot_bar_count: "3",
  bot_length_m: "",
  bot_auto: true,
  bot_cover_m: "0.04",
  bot_hook_m: "0",
  top_item_id: "",
  top_bar_count: "2",
  top_length_m: "",
  top_auto: true,
  top_cover_m: "0.04",
  top_hook_m: "0",
  stirrup_item_id: "",
  stirrup_spacing_m: "0.15",
  stirrup_count: "",
  stirrup_length_m: "",
  stirrup_layers: "1",
  stirrup_auto: true,
  stirrup_cover_m: "0.04",
  stirrup_hook_m: "0.1",
  rebar_labor_item_id: "",
  note: "",
    beam_type: "",
  level_name: "ชั้นที่ 1",
  formwork_mode: "no_bottom",
  cover_m: "0.025",
  use_lean: false,
  lean_item_id: "",
  lean_thickness_m: "0.1",
  use_sand: false,
  sand_item_id: "",
  sand_thickness_m: "0.1",
  use_kerb: false,
  kerb_item_id: "",
  kerb_thickness_m: "0.1",
  top_extra_item_id: "",
  top_extra_bar_count: "0",
  top_extra_hook_m: "0.24",
  top_extra_length_m: "",
  top_extra_auto: true,
  top_extra_span_mode: "none",
  top_extra_span_m: "0",
  bot_extra_item_id: "",
  bot_extra_bar_count: "0",
  bot_extra_hook_m: "0.24",
  bot_extra_length_m: "",
  bot_extra_auto: true,
  bot_extra_span_mode: "none",
  bot_extra_span_m: "0",
    kerb_labor_item_id: "",
  lean_labor_item_id: "",
  use_formwork_batten: false,
  formwork_batten_item_id: "",
  formwork_batten_per_set: "3",
  formwork_batten_spacing_m: "0.5",
  formwork_batten_auto: true,
  formwork_batten_qty: "",
  use_shore: false,
  shore_auto: true,
  shore_spacing_m: "0.40",
  shore_batten_item_id: "",
  shore_batten_per_point: "2",
  shore_prop_item_id: "",
  shore_prop_per_point: "1",
  shore_joist_item_id: "",
  shore_joist_per_point: "1",
});

function compute(form: FormState): FormState {
  const b = parseFloat(form.width_m) || 0;
  const h = parseFloat(form.depth_m) || 0;
  const L = parseFloat(form.length_m) || 0;
  const next = { ...form };

     const cover = parseFloat(next.cover_m) || 0;

  const extraLength = (mode: string, spanM: string, hookM: string) => {
    const hook = parseFloat(hookM) || 0;
    if (mode === "L_over_4") {
      return (L / 4) * 2 + hook;
    }
    if (mode === "drawing") {
      // ใช้เป็น L/3 ตามที่กำหนด
      return (L / 3) * 2 + hook;
    }
    if (mode === "manual") {
      const span = parseFloat(spanM) || 0;
      return span + hook;
    }
    // none = ยาวตลอดคาน
    return Math.max(L - 2 * cover, 0) + hook;
  };

  if (next.bot_auto) {
    const hook = parseFloat(next.bot_hook_m) || 0;
    const len = Math.max(L - 2 * cover, 0) + hook;
    if (len > 0) next.bot_length_m = String(Number(len.toFixed(4)));
  }
  if (next.top_auto) {
    const hook = parseFloat(next.top_hook_m) || 0;
    const len = Math.max(L - 2 * cover, 0) + hook;
    if (len > 0) next.top_length_m = String(Number(len.toFixed(4)));
  }
  if (next.top_extra_auto) {
    const len = extraLength(
      next.top_extra_span_mode,
      next.top_extra_span_m,
      next.top_extra_hook_m
    );
    if (len > 0) next.top_extra_length_m = String(Number(len.toFixed(4)));
  }
  if (next.bot_extra_auto) {
    const len = extraLength(
      next.bot_extra_span_mode,
      next.bot_extra_span_m,
      next.bot_extra_hook_m
    );
    if (len > 0) next.bot_extra_length_m = String(Number(len.toFixed(4)));
  }
  if (next.stirrup_auto) {
    const c = cover;
    const hook = parseFloat(next.stirrup_hook_m) || 0;
    const spacing = parseFloat(next.stirrup_spacing_m) || 0;
    const count = spacing > 0 ? Math.floor(L / spacing) + 1 : 0;
    const innerB = Math.max(b - 2 * c, 0);
    const innerH = Math.max(h - 2 * c, 0);
    const len = 2 * innerB + 2 * innerH + hook;
    if (count > 0) next.stirrup_count = String(count);
    if (len > 0) next.stirrup_length_m = String(Number(len.toFixed(4)));
  }
    // ไม้คร่าวไม้แบบ — จำนวนชิ้น (preview)
  if (next.formwork_batten_auto) {
    const spacing = parseFloat(next.formwork_batten_spacing_m) || 0;
    const perSet = parseFloat(next.formwork_batten_per_set) || 0;
    if (spacing > 0 && L > 0) {
      const sets = Math.floor(L / spacing) + 1;
      next.formwork_batten_qty = String(sets * perSet);
    }
  }
  return next;
}

// ========== วางตรงนี้ ==========
const LEVEL_ORDER = [
  "ชั้นที่ 1",
  "ชั้นที่ 2",
  "ชั้นที่ 3",
  "ชั้นที่ 4",
  "ชั้นที่ 5",
  "ชั้นหลังคา",
];

const RESULT_GROUP_LABELS: Record<string, string> = {
  lean: "งานเทลีน",
  lean_labor: "งานเทลีน",
  kerb: "งานคลองราก",
  kerb_labor: "งานคลองราก",
  concrete: "คอนกรีต",
  concrete_labor: "คอนกรีต",
  formwork: "ไม้แบบ",
  formwork_labor: "ไม้แบบ",
  formwork_batten: "ไม้คร่าว (ไม้แบบ)",
  nail: "ไม้แบบ",
  shore_batten: "ค้ำยัน",
  shore_prop: "ค้ำยัน",
  shore_joist: "ค้ำยัน",
  bot_bar: "เหล็กล่าง",
  top_bar: "เหล็กบน",
  bot_extra_bar: "เหล็กพิเศษล่าง",
  top_extra_bar: "เหล็กพิเศษบน",
  stirrup: "เหล็กปลอก",
  wire: "เหล็ก",
  rebar_labor: "เหล็ก",
};

const RESULT_GROUP_ORDER = [
  "งานเทลีน",
  "งานคลองราก",
  "คอนกรีต",
  "ไม้แบบ",
  "ไม้คร่าว (ไม้แบบ)",
  "ค้ำยัน",
  "เหล็กล่าง",
  "เหล็กบน",
  "เหล็กพิเศษล่าง",
  "เหล็กพิเศษบน",
  "เหล็กปลอก",
  "เหล็ก",
];
// ========== จบ ==========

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
                className="h-8 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm text-slate-100"
                placeholder="พิมพ์ค้นหา..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: box.maxH }}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-800"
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
                  className="w-full px-3 py-2 text-left text-sm hover:bg-sky-500/15"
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

type BeamSectionSvgProps = {
  widthCm: number;
  heightCm: number;
  botBars?: number;
  topBars?: number;
  botExtraBars?: number;
  topExtraBars?: number;
  coverCm?: number;
  className?: string;
};

export function BeamSectionSvg({
  widthCm,
  heightCm,
  botBars = 0,
  topBars = 0,
  botExtraBars = 0,
  topExtraBars = 0,
  coverCm = 2.5,
  className,
}: BeamSectionSvgProps) {
  const pad = 48;
  const maxW = 280;
  const maxH = 220;
  const scale = Math.min(maxW / Math.max(widthCm, 1), maxH / Math.max(heightCm, 1));
  const w = widthCm * scale;
  const h = heightCm * scale;
  const cover = coverCm * scale;
  const svgW = w + pad * 2;
  const svgH = h + pad * 2;
  const x0 = pad;
  const y0 = pad;

  const barR = Math.max(3.2, Math.min(6.5, scale * 0.95));
  const extraBarR = barR * 0.85;

  const placeBars = (n: number, y: number) => {
    if (n <= 0) return [];
    const inner = w - cover * 2;
    if (n === 1) return [{ cx: x0 + w / 2, cy: y }];
    const gap = inner / (n - 1);
    return Array.from({ length: n }, (_, i) => ({
      cx: x0 + cover + i * gap,
      cy: y,
    }));
  };

  const layerGap = Math.max(cover * 0.9, 10);

  const topY = y0 + cover;
  const topExtraY = y0 + cover + layerGap;
  const botExtraY = y0 + h - cover - layerGap;
  const botY = y0 + h - cover;

  const top = placeBars(topBars, topY);
  const topExtra = placeBars(topExtraBars, topExtraY);
  const botExtra = placeBars(botExtraBars, botExtraY);
  const bot = placeBars(botBars, botY);

  const dimColor = "#64748b";
  const barColor = "#1e293b";
  const extraBarColor = "#0f766e";
  const concrete = "#e2e8f0";
  const stroke = "#334155";

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH + 28}`}
      className={className}
      width="100%"
      style={{ maxWidth: 360 }}
    >
      {/* คอนกรีต */}
      <rect
        x={x0}
        y={y0}
        width={w}
        height={h}
        fill={concrete}
        stroke={stroke}
        strokeWidth={2}
        rx={2}
      />

      {/* เหล็กปลอก */}
      <rect
        x={x0 + cover * 0.55}
        y={y0 + cover * 0.55}
        width={w - cover * 1.1}
        height={h - cover * 1.1}
        fill="none"
        stroke="#475569"
        strokeWidth={1.5}
        strokeDasharray="4 2"
        rx={1}
      />

      {/* เหล็กบน */}
      {top.map((p, i) => (
        <circle key={`t-${i}`} cx={p.cx} cy={p.cy} r={barR} fill={barColor} />
      ))}

      {/* เหล็กพิเศษบน */}
      {topExtra.map((p, i) => (
        <circle
          key={`te-${i}`}
          cx={p.cx}
          cy={p.cy}
          r={extraBarR}
          fill={extraBarColor}
        />
      ))}

      {/* เหล็กพิเศษล่าง */}
      {botExtra.map((p, i) => (
        <circle
          key={`be-${i}`}
          cx={p.cx}
          cy={p.cy}
          r={extraBarR}
          fill={extraBarColor}
        />
      ))}

      {/* เหล็กล่าง */}
      {bot.map((p, i) => (
        <circle key={`b-${i}`} cx={p.cx} cy={p.cy} r={barR} fill={barColor} />
      ))}

      {/* มิติ กว้าง */}
      <line
        x1={x0}
        y1={y0 + h + 16}
        x2={x0 + w}
        y2={y0 + h + 16}
        stroke={dimColor}
        strokeWidth={1}
      />
      <line x1={x0} y1={y0 + h + 12} x2={x0} y2={y0 + h + 20} stroke={dimColor} />
      <line
        x1={x0 + w}
        y1={y0 + h + 12}
        x2={x0 + w}
        y2={y0 + h + 20}
        stroke={dimColor}
      />
      <text
        x={x0 + w / 2}
        y={y0 + h + 30}
        textAnchor="middle"
        fill={dimColor}
        fontSize={12}
        fontFamily="system-ui, sans-serif"
      >
        {widthCm} ซม.
      </text>

      {/* มิติ สูง */}
      <line
        x1={x0 - 16}
        y1={y0}
        x2={x0 - 16}
        y2={y0 + h}
        stroke={dimColor}
        strokeWidth={1}
      />
      <line x1={x0 - 20} y1={y0} x2={x0 - 12} y2={y0} stroke={dimColor} />
      <line
        x1={x0 - 20}
        y1={y0 + h}
        x2={x0 - 12}
        y2={y0 + h}
        stroke={dimColor}
      />
      <text
        x={x0 - 28}
        y={y0 + h / 2}
        textAnchor="middle"
        fill={dimColor}
        fontSize={12}
        fontFamily="system-ui, sans-serif"
        transform={`rotate(-90 ${x0 - 28} ${y0 + h / 2})`}
      >
        {heightCm} ซม.
      </text>
    </svg>
  );
}

export default function BeamClient({ projectId }: { projectId: string }) {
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
  /** key → qty ที่ผู้ใช้แก้ใน Report (ว่าง = ใช้ค่าจากระบบ) */
const [cloneFromName, setCloneFromName] = useState<string | null>(null);

  const loadElements = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("project_structure_elements")
      .select("id, name, sort_order")
      .eq("project_id", projectId)
      .eq("category", "beam")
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
  const optsLeanMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["คอนกรีต"]), allMat)
  );
  const optsLeanLab = toOpts(
    mergePreferred(filterMaster(items, "labor", ["คอนกรีต"]), allLab)
  );
  const optsKerbMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ผนัง"]), allMat)
  );
  const optsKerbLab = toOpts(
    mergePreferred(filterMaster(items, "labor", ["ผนัง"]), allLab)
  );
  const optsBattenMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ไม้แบบ"]), allMat)
  );
  const optsPropMat = toOpts(
    mergePreferred(filterMaster(items, "material", ["ไม้แบบ"]), allMat)
  );
  const optsJoistMat = toOpts(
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

  const pushResult = (
    list: ResultRow[],
    item: MasterItem | null,
    qty: number,
    source: string,
    sort: number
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
    });
  };

  const addSteel = (
    list: ResultRow[],
    itemId: string,
    count: number,
    length: number,
    n: number,
    source: string,
    sort: number
  ) => {
    const totalM = count * length * n;
    if (totalM <= 0) return { sort, kg: 0 };
    const item = getItem(itemId);
    let qty = totalM;
    let kg = 0;
    if (item?.unit_weight != null && Number(item.unit_weight) > 0) {
      qty = totalM * Number(item.unit_weight);
      kg = qty;
    }
    const wastePct = item?.default_waste != null ? Number(item.default_waste) : 0;
    const factor =
      wastePct > 1.5 ? 1 + wastePct / 100 : wastePct > 0 ? wastePct : 1;
    const price = item?.unit_price != null ? Number(item.unit_price) : 0;
    list.push({
      item_id: item?.id || null,
      item_code: item?.code || null,
      item_name: item?.name || source,
      item_type: item?.item_type || "material",
      unit: kg > 0 ? "กก." : item?.unit || "ม.",
      quantity_raw: Number(qty.toFixed(4)),
      quantity_with_waste: Number((qty * factor).toFixed(4)),
      unit_price: price,
      amount_raw: Number((qty * price).toFixed(2)),
      amount_with_waste: Number((qty * factor * price).toFixed(2)),
      source,
      sort_order: sort,
    });
    return { sort: sort + 1, kg };
  };

  const loadOne = async (elementId: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from("project_beam_inputs")
      .select("*")
      .eq("element_id", elementId)
      .maybeSingle();
    const el = elements.find((e) => e.id === elementId);
    const next = emptyForm();
    next.name = el?.name || "";
    if (data) {
      next.width_m = String(data.width_m ?? "");
      next.depth_m = String(data.depth_m ?? "");
      next.length_m = String(data.length_m ?? "");
      next.quantity = String(data.quantity ?? 1);
      next.concrete_item_id = data.concrete_item_id || "";
      next.concrete_labor_item_id = data.concrete_labor_item_id || "";
      next.use_formwork = data.use_formwork !== false;
      next.formwork_item_id = data.formwork_item_id || "";
      next.formwork_labor_item_id = data.formwork_labor_item_id || "";
      next.formwork_skip_bottom = !!data.formwork_skip_bottom;
      next.use_nail = !!data.use_nail;
      next.nail_item_id = data.nail_item_id || "";
      next.use_wire = !!data.use_wire;
      next.wire_item_id = data.wire_item_id || "";
      next.bot_item_id = data.bot_item_id || "";
      next.bot_bar_count = String(data.bot_bar_count ?? "");
      next.bot_length_m = String(data.bot_length_m ?? "");
      next.bot_auto = !!data.bot_auto;
      next.bot_cover_m = String(data.bot_cover_m ?? "0.04");
      next.bot_hook_m = String(data.bot_hook_m ?? "0");
      next.top_item_id = data.top_item_id || "";
      next.top_bar_count = String(data.top_bar_count ?? "");
      next.top_length_m = String(data.top_length_m ?? "");
      next.top_auto = !!data.top_auto;
      next.top_cover_m = String(data.top_cover_m ?? "0.04");
      next.top_hook_m = String(data.top_hook_m ?? "0");
      next.stirrup_item_id = data.stirrup_item_id || "";
      next.stirrup_spacing_m = String(data.stirrup_spacing_m ?? "0.15");
      next.stirrup_count = String(data.stirrup_count ?? "");
      next.stirrup_length_m = String(data.stirrup_length_m ?? "");
      next.stirrup_layers = String(data.stirrup_layers ?? 1);
      next.stirrup_auto = !!data.stirrup_auto;
      next.stirrup_cover_m = String(data.stirrup_cover_m ?? "0.04");
      next.stirrup_hook_m = String(data.stirrup_hook_m ?? "0.1");
      next.rebar_labor_item_id = data.rebar_labor_item_id || "";
      next.note = data.note || "";
            next.beam_type = data.beam_type || "";
      next.level_name = data.level_name || "ชั้นที่ 1";
      next.formwork_mode = data.formwork_mode || "no_bottom";
      next.cover_m = String(data.cover_m ?? "0.025");
      next.use_lean = !!data.use_lean;
      next.lean_item_id = data.lean_item_id || "";
      next.lean_thickness_m = String(data.lean_thickness_m ?? "0.1");
      next.use_sand = !!data.use_sand;
      next.sand_item_id = data.sand_item_id || "";
      next.sand_thickness_m = String(data.sand_thickness_m ?? "0.1");
      next.use_kerb = !!data.use_kerb;
      next.kerb_item_id = data.kerb_item_id || "";
      next.kerb_thickness_m = String(data.kerb_thickness_m ?? "0.1");
      next.top_extra_item_id = data.top_extra_item_id || "";
      next.top_extra_bar_count = String(data.top_extra_bar_count ?? "0");
      next.top_extra_hook_m = String(data.top_extra_hook_m ?? "0");
      next.top_extra_length_m = String(data.top_extra_length_m ?? "");
      next.top_extra_auto = data.top_extra_auto !== false;
      next.top_extra_span_mode = data.top_extra_span_mode || "none";
      next.top_extra_span_m = String(data.top_extra_span_m ?? "0");
      next.bot_extra_item_id = data.bot_extra_item_id || "";
      next.bot_extra_bar_count = String(data.bot_extra_bar_count ?? "0");
      next.bot_extra_hook_m = String(data.bot_extra_hook_m ?? "0");
      next.bot_extra_length_m = String(data.bot_extra_length_m ?? "");
      next.bot_extra_auto = data.bot_extra_auto !== false;
      next.bot_extra_span_mode = data.bot_extra_span_mode || "none";
      next.bot_extra_span_m = String(data.bot_extra_span_m ?? "0");
            next.kerb_labor_item_id = data.kerb_labor_item_id || "";
      next.lean_labor_item_id = data.lean_labor_item_id || "";
      next.use_formwork_batten = !!data.use_formwork_batten;
      next.formwork_batten_item_id = data.formwork_batten_item_id || "";
      next.formwork_batten_per_set = String(data.formwork_batten_per_set ?? "3");
      next.formwork_batten_spacing_m = String(
        data.formwork_batten_spacing_m ?? "0.5"
      );
      next.formwork_batten_auto = data.formwork_batten_auto !== false;
      next.formwork_batten_qty = String(data.formwork_batten_qty ?? "");
      next.use_shore = !!data.use_shore;
      next.shore_auto = data.shore_auto !== false;
      next.shore_spacing_m = String(data.shore_spacing_m ?? "0.40");
      next.shore_batten_item_id = data.shore_batten_item_id || "";
      next.shore_batten_per_point = String(
        data.shore_batten_per_point ?? "2"
      );
      next.shore_prop_item_id = data.shore_prop_item_id || "";
      next.shore_prop_per_point = String(data.shore_prop_per_point ?? "1");
      next.shore_joist_item_id = data.shore_joist_item_id || "";
      next.shore_joist_per_point = String(
        data.shore_joist_per_point ?? "1"
      );
    }
    setForm(next);
    setSelectedId(elementId);
  };

    const handleClone = async (elementId: string) => {
    await loadOne(elementId);

    const src = String(
      elements.find((e) => e.id === elementId)?.name || form.name || ""
    ).trim();

    // โหลดเสร็จแล้ว — ใช้ชื่อจาก element / จะถูก set ใน loadOne
    // ต้องเคลียร์ selectedId เพื่อให้ handleSave สร้างชิ้นใหม่
    setSelectedId(null);
    setCloneFromName(src || null);
    setForm((prev) => ({
      ...prev,
      name: src ? `${src} (สำเนา)` : "",
    }));
    setTab("add");
    alert(
      src
        ? `โคลนจาก「${src}」แล้ว — เปลี่ยนชื่อก่อนบันทึก (ห้ามชื่อซ้ำต้นฉบับ)`
        : "โคลนแล้ว — ตั้งชื่อใหม่ก่อนบันทึก"
    );
  };

   const handleSave = async () => {
    const name = form.name.trim();

    if (!name) {
      alert("กรุณาใส่ชื่อคาน");
      return;
    }

    // กันชื่อซ้ำต้นฉบับที่โคลน
    if (cloneFromName && name === cloneFromName) {
      alert(
        `ชื่อ「${name}」ซ้ำกับต้นฉบับที่โคลน — เปลี่ยนชื่อก่อนบันทึก (เช่น B2)`
      );
      return;
    }

    // กันชื่อซ้ำรายการอื่น (ยกเว้นชิ้นที่กำลังแก้)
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
          category: "beam",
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
      width_m: parseFloat(form.width_m) || 0,
      depth_m: parseFloat(form.depth_m) || 0,
      length_m: parseFloat(form.length_m) || 0,
      quantity: parseFloat(form.quantity) || 1,
      concrete_item_id: form.concrete_item_id || null,
      concrete_labor_item_id: form.concrete_labor_item_id || null,
      use_formwork: form.use_formwork,
      formwork_item_id:
        form.use_formwork && form.formwork_item_id ? form.formwork_item_id : null,
      formwork_labor_item_id:
        form.use_formwork && form.formwork_labor_item_id
          ? form.formwork_labor_item_id
          : null,
      formwork_skip_bottom: form.formwork_skip_bottom,
      use_nail: form.use_nail,
      nail_item_id: form.use_nail && form.nail_item_id ? form.nail_item_id : null,
      use_wire: form.use_wire,
      wire_item_id: form.use_wire && form.wire_item_id ? form.wire_item_id : null,
      bot_item_id: form.bot_item_id || null,
      bot_bar_count: parseFloat(form.bot_bar_count) || 0,
      bot_length_m: parseFloat(form.bot_length_m) || 0,
      bot_auto: form.bot_auto,
      bot_cover_m: parseFloat(form.bot_cover_m) || 0,
      bot_hook_m: parseFloat(form.bot_hook_m) || 0,
      top_item_id: form.top_item_id || null,
      top_bar_count: parseFloat(form.top_bar_count) || 0,
      top_length_m: parseFloat(form.top_length_m) || 0,
      top_auto: form.top_auto,
      top_cover_m: parseFloat(form.top_cover_m) || 0,
      top_hook_m: parseFloat(form.top_hook_m) || 0,
      stirrup_item_id: form.stirrup_item_id || null,
      stirrup_spacing_m: parseFloat(form.stirrup_spacing_m) || 0,
      stirrup_count: parseFloat(form.stirrup_count) || 0,
      stirrup_length_m: parseFloat(form.stirrup_length_m) || 0,
      stirrup_layers: parseFloat(form.stirrup_layers) || 1,
      stirrup_auto: form.stirrup_auto,
      stirrup_cover_m: parseFloat(form.stirrup_cover_m) || 0,
      stirrup_hook_m: parseFloat(form.stirrup_hook_m) || 0,
      rebar_labor_item_id: form.rebar_labor_item_id || null,
      note: form.note.trim() || null,
      updated_at: new Date().toISOString(),
      beam_type: form.beam_type || null,
      level_name: form.level_name || "ชั้นที่ 1",
      formwork_mode: form.formwork_mode || "no_bottom",
      cover_m: parseFloat(form.cover_m) || 0.025,
      use_lean: form.use_lean,
      lean_item_id: form.use_lean && form.lean_item_id ? form.lean_item_id : null,
      lean_thickness_m: parseFloat(form.lean_thickness_m) || 0,
      use_sand: form.use_sand,
      sand_item_id: form.use_sand && form.sand_item_id ? form.sand_item_id : null,
      sand_thickness_m: parseFloat(form.sand_thickness_m) || 0,
      use_kerb: form.use_kerb,
      kerb_item_id: form.use_kerb && form.kerb_item_id ? form.kerb_item_id : null,
      kerb_thickness_m: parseFloat(form.kerb_thickness_m) || 0,
      top_extra_item_id: form.top_extra_item_id || null,
      top_extra_bar_count: parseFloat(form.top_extra_bar_count) || 0,
      top_extra_hook_m: parseFloat(form.top_extra_hook_m) || 0,
      top_extra_length_m: parseFloat(form.top_extra_length_m) || 0,
      top_extra_auto: form.top_extra_auto,
      top_extra_span_mode: form.top_extra_span_mode || "none",
      top_extra_span_m: parseFloat(form.top_extra_span_m) || 0,
      bot_extra_item_id: form.bot_extra_item_id || null,
      bot_extra_bar_count: parseFloat(form.bot_extra_bar_count) || 0,
      bot_extra_hook_m: parseFloat(form.bot_extra_hook_m) || 0,
      bot_extra_length_m: parseFloat(form.bot_extra_length_m) || 0,
      bot_extra_auto: form.bot_extra_auto,
      bot_extra_span_mode: form.bot_extra_span_mode || "none",
      bot_extra_span_m: parseFloat(form.bot_extra_span_m) || 0,
      kerb_labor_item_id:
        form.use_kerb && form.kerb_labor_item_id
          ? form.kerb_labor_item_id
          : null,
      lean_labor_item_id:
        form.use_lean && form.lean_labor_item_id
          ? form.lean_labor_item_id
          : null,
      use_formwork_batten: form.use_formwork_batten,
      formwork_batten_item_id:
        form.use_formwork_batten && form.formwork_batten_item_id
          ? form.formwork_batten_item_id
          : null,
      formwork_batten_per_set: parseFloat(form.formwork_batten_per_set) || 0,
      formwork_batten_spacing_m:
        parseFloat(form.formwork_batten_spacing_m) || 0,
      formwork_batten_auto: form.formwork_batten_auto,
      formwork_batten_qty: parseFloat(form.formwork_batten_qty) || 0,
      use_shore: form.use_shore,
      shore_auto: form.shore_auto,
      shore_spacing_m: parseFloat(form.shore_spacing_m) || 0,
      shore_batten_item_id:
        form.use_shore && form.shore_batten_item_id
          ? form.shore_batten_item_id
          : null,
      shore_batten_per_point:
        parseFloat(form.shore_batten_per_point) || 0,
      shore_prop_item_id:
        form.use_shore && form.shore_prop_item_id
          ? form.shore_prop_item_id
          : null,
      shore_prop_per_point: parseFloat(form.shore_prop_per_point) || 0,
      shore_joist_item_id:
        form.use_shore && form.shore_joist_item_id
          ? form.shore_joist_item_id
          : null,
      shore_joist_per_point: parseFloat(form.shore_joist_per_point) || 0,
    };

    const { error } = await supabase
      .from("project_beam_inputs")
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
    if (!selectedId || !confirm("ลบคานนี้?")) return;
    const supabase = createClient();
    await supabase.from("project_boq_entries").delete().eq("element_id", selectedId);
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
      .from("project_beam_results")
      .select("*")
      .eq("element_id", elementId)
      .order("sort_order");
    setResults((data as ResultRow[]) || []);
  };

  const handleRefresh = async () => {
    if (!checkElementId) return;
    setRefreshing(true);
    const supabase = createClient();
    const { data: input } = await supabase
      .from("project_beam_inputs")
      .select("*")
      .eq("element_id", checkElementId)
      .maybeSingle();
    if (!input) {
      alert("ยังไม่มีข้อมูล Add — บันทึกก่อน");
      setRefreshing(false);
      return;
    }

    const b = Number(input.width_m) || 0;
    const h = Number(input.depth_m) || 0;
    const L = Number(input.length_m) || 0;
    const n = Number(input.quantity) || 1;
    const list: ResultRow[] = [];
    let sort = 0;

    const conc = b * h * L * n;
    pushResult(list, getItem(input.concrete_item_id), conc, "concrete", sort++);
    pushResult(
      list,
      getItem(input.concrete_labor_item_id),
      conc,
      "concrete_labor",
      sort++
    );

         let formArea = 0;
    if (input.use_formwork) {
      const mode = input.formwork_mode || "no_bottom";
      if (mode === "no_bottom" || input.formwork_skip_bottom) {
        formArea = 2 * h * L * n;
      } else {
        formArea = (b + 2 * h) * L * n;
      }
      pushResult(
        list,
        getItem(input.formwork_item_id),
        formArea,
        "formwork",
        sort++
      );
      pushResult(
        list,
        getItem(input.formwork_labor_item_id),
        formArea,
        "formwork_labor",
        sort++
      );
    }
    if (input.use_nail) {
      pushResult(
        list,
        getItem(input.nail_item_id),
        formArea * 0.25,
        "nail",
        sort++
      );
    }
        // ----- คลองราก (ตร.ม.) = สูง × L × N -----
    if (input.use_kerb) {
      const kerbArea =
        (Number(input.kerb_thickness_m) || 0) * L * n;
      if (kerbArea > 0) {
        pushResult(
          list,
          getItem(input.kerb_item_id),
          kerbArea,
          "kerb",
          sort++
        );
        pushResult(
          list,
          getItem(input.kerb_labor_item_id),
          kerbArea,
          "kerb_labor",
          sort++
        );
      }
    }

    // ----- เทลีน (ลบ.ม.) = b × L × หนา × N -----
    if (input.use_lean) {
      const leanVol =
        b * L * (Number(input.lean_thickness_m) || 0) * n;
      if (leanVol > 0) {
        pushResult(
          list,
          getItem(input.lean_item_id),
          leanVol,
          "lean",
          sort++
        );
        pushResult(
          list,
          getItem(input.lean_labor_item_id),
          leanVol,
          "lean_labor",
          sort++
        );
      }
    }
        // ----- ไม้คร่าวโครงไม้แบบ -----
    if (input.use_formwork_batten) {
      const spacing = Number(input.formwork_batten_spacing_m) || 0;
      const perSet = Number(input.formwork_batten_per_set) || 0;
      let qty = Number(input.formwork_batten_qty) || 0;
      if (input.formwork_batten_auto !== false && spacing > 0) {
        const sets = Math.floor(L / spacing) + 1;
        qty = sets * perSet;
      }
      const total = qty * n;
      if (total > 0) {
        pushResult(
          list,
          getItem(input.formwork_batten_item_id),
          total,
          "formwork_batten",
          sort++
        );
      }
    }

    // ----- ค้ำยัน -----
    if (input.use_shore) {
      let spacing = Number(input.shore_spacing_m) || 0;
      let battenPP = Number(input.shore_batten_per_point) || 0;
      let propPP = Number(input.shore_prop_per_point) || 0;
      let joistPP = Number(input.shore_joist_per_point) || 0;
      if (input.shore_auto) {
        spacing = spacing || 0.4;
        battenPP = battenPP || 2;
        propPP = propPP || 1;
        joistPP = joistPP || 1;
      }
      const points = spacing > 0 ? Math.floor(L / spacing) + 1 : 0;
      if (points > 0) {
        pushResult(
          list,
          getItem(input.shore_batten_item_id),
          points * battenPP * n,
          "shore_batten",
          sort++
        );
        pushResult(
          list,
          getItem(input.shore_prop_item_id),
          points * propPP * n,
          "shore_prop",
          sort++
        );
        pushResult(
          list,
          getItem(input.shore_joist_item_id),
          points * joistPP * n,
          "shore_joist",
          sort++
        );
      }
    }
        const bot = addSteel(
      list,
      input.bot_item_id,
      Number(input.bot_bar_count) || 0,
      Number(input.bot_length_m) || 0,
      n,
      "bot_bar",
      sort
    );
    sort = bot.sort;

    const top = addSteel(
      list,
      input.top_item_id,
      Number(input.top_bar_count) || 0,
      Number(input.top_length_m) || 0,
      n,
      "top_bar",
      sort
    );
    sort = top.sort;

    const topEx = addSteel(
      list,
      input.top_extra_item_id,
      Number(input.top_extra_bar_count) || 0,
      Number(input.top_extra_length_m) || 0,
      n,
      "top_extra_bar",
      sort
    );
    sort = topEx.sort;

    const botEx = addSteel(
      list,
      input.bot_extra_item_id,
      Number(input.bot_extra_bar_count) || 0,
      Number(input.bot_extra_length_m) || 0,
      n,
      "bot_extra_bar",
      sort
    );
    sort = botEx.sort;

    const layers = Number(input.stirrup_layers) || 1;
    const sti = addSteel(
      list,
      input.stirrup_item_id,
      (Number(input.stirrup_count) || 0) * layers,
      Number(input.stirrup_length_m) || 0,
      n,
      "stirrup",
      sort
    );
    sort = sti.sort;

    const steelKg = bot.kg + top.kg + sti.kg + topEx.kg + botEx.kg;

    if (input.use_wire && steelKg > 0) {
      pushResult(
        list,
        getItem(input.wire_item_id),
        steelKg * 0.03,
        "wire",
        sort++
      );
    }
    if (input.rebar_labor_item_id && steelKg > 0) {
      pushResult(
        list,
        getItem(input.rebar_labor_item_id),
        steelKg,
        "rebar_labor",
        sort++
      );
    }

    await supabase
      .from("project_beam_results")
      .delete()
      .eq("element_id", checkElementId);

    if (list.length > 0) {
      const { error } = await supabase.from("project_beam_results").insert(
        list.map((r) => ({
  ...r,
  element_id: checkElementId,
  project_id: projectId,
  level_name: input.level_name || "ชั้นที่ 1",
  calculated_at: new Date().toISOString(),
}))
      );
      if (error) {
        alert("บันทึกผลไม่สำเร็จ: " + error.message);
        setRefreshing(false);
        return;
      }
    }

    await supabase
      .from("project_boq_entries")
      .delete()
      .eq("element_id", checkElementId);

    if (list.length > 0) {
      const { error: boqError } = await supabase
        .from("project_boq_entries")
        .insert(
          list.map((r) => ({
            element_id: checkElementId,
            project_id: projectId,
            source: "beam",
            major: "structure",
            level_name: input.level_name || "ชั้นที่ 1",
            group_name: "คาน",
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
          }))
        );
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
  const { data: els } = await supabase
    .from("project_structure_elements")
    .select("id")
    .eq("project_id", projectId)
    .eq("category", "beam");
  const ids = (els || []).map((e) => e.id);
  if (ids.length === 0) {
    setReportRows([]);
    setLoadingReport(false);
    return;
  }
  const { data } = await supabase
    .from("project_beam_results")
    .select("*")
    .in("element_id", ids);

  const map = new Map<string, ResultRow & { level_name: string }>();
  for (const r of data || []) {
    const level = r.level_name || "ชั้นที่ 1";
    // รวมรายการซ้ำในชั้นเดียวกัน (ไม่แยก source)
    const key = `${level}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type}`;
    const found = map.get(key);
    if (!found) {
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
        source: "",
        sort_order: Number(r.sort_order) || 0,
        level_name: level,
      });
    } else {
      found.quantity_raw += Number(r.quantity_raw) || 0;
      found.quantity_with_waste += Number(r.quantity_with_waste) || 0;
      found.amount_raw += Number(r.amount_raw) || 0;
      found.amount_with_waste += Number(r.amount_with_waste) || 0;
    }
  }
  setReportRows(Array.from(map.values()));
  try {
    const raw = localStorage.getItem(`struct_qty_ov_${projectId}_beam`);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === "object") setQtyOverrides(parsed);
    }
  } catch {
    /* ignore */
  }
  setLoadingReport(false);
};

    useEffect(() => {
    if (tab === "report") loadReport();
  }, [tab]);

  const checkGrouped = (() => {
  const map = new Map<string, ResultRow[]>();
  for (const r of results) {
    const label = RESULT_GROUP_LABELS[r.source] || "อื่น ๆ";
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(r);
  }
  const labels = [
    ...RESULT_GROUP_ORDER.filter((g) => map.has(g)),
    ...[...map.keys()].filter((g) => !RESULT_GROUP_ORDER.includes(g)),
  ];
  return labels.map((label) => ({
    label,
    rows: map.get(label) || [],
  }));
})();

  // ========== วางตรงนี้ ==========
 const reportByLevel = (() => {
  const byLevel = new Map<string, ResultRow[]>();
  for (const r of reportRows) {
    const lv =
      (r as { level_name?: string }).level_name || "ชั้นที่ 1";
    if (!byLevel.has(lv)) byLevel.set(lv, []);
    byLevel.get(lv)!.push(r);
  }
  const levels = [
    ...LEVEL_ORDER.filter((l) => byLevel.has(l)),
    ...[...byLevel.keys()].filter((l) => !LEVEL_ORDER.includes(l)),
  ];
  return levels.map((level) => ({
    level,
    rows: byLevel.get(level) || [],
  }));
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
        localStorage.setItem(
          `struct_qty_ov_${projectId}_beam`,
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
      localStorage.removeItem(`struct_qty_ov_${projectId}_beam`);
    } catch {
      /* ignore */
    }
  };

  /** บันทึกจำนวนที่แก้กลับตารางผล → BOQ อ่านค่าใหม่ได้ */
  const handleSaveReportToBoq = async () => {
    const keys = Object.keys(qtyOverrides).filter(
      (k) => qtyOverrides[k] != null && String(qtyOverrides[k]).trim() !== ""
    );
    if (keys.length === 0) {
      alert("ยังไม่ได้แก้จำนวนรายการใด — แก้ในช่องจำนวนก่อน หรือกดรีเซ็ต");
      return;
    }
    if (
      !confirm(
        `บันทึกจำนวนที่แก้ ${keys.length} รายการ กลับลงฐานข้อมูลผลคาน?\nBOQ จะดึงค่าใหม่เมื่อเปิดหน้า BOQ`
      )
    ) {
      return;
    }
    setSavingReport(true);
    try {
      const supabase = createClient();
      const { data: els } = await supabase
        .from("project_structure_elements")
        .select("id")
        .eq("project_id", projectId)
        .eq("category", "beam");
      const ids = (els || []).map((e) => e.id);
      if (ids.length === 0) {
        alert("ไม่พบชิ้นงานคาน");
        setSavingReport(false);
        return;
      }
      const { data: allRows } = await supabase
        .from("project_beam_results")
        .select("*")
        .in("element_id", ids);

      // group DB rows by same key as report
      type DbRow = Record<string, unknown> & {
        id?: string;
        element_id?: string;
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
        if (rows.length === 0) continue;

        const sumRaw = rows.reduce(
          (s, r) => s + (Number(r.quantity_raw) || 0),
          0
        );
        const sumWaste = rows.reduce(
          (s, r) => s + (Number(r.quantity_with_waste) || 0),
          0
        );
        // กระจายตามสัดส่วน quantity_raw (ถ้าเป็น 0 เฉลี่ยเท่ากัน)
        for (const r of rows) {
          if (!r.id) continue;
          const price = Number(r.unit_price) || 0;
          let newRaw: number;
          let newWaste: number;
          if (sumRaw > 0) {
            const share = (Number(r.quantity_raw) || 0) / sumRaw;
            newRaw = targetQty * share;
            const wasteFactor =
              (Number(r.quantity_raw) || 0) > 0
                ? (Number(r.quantity_with_waste) || 0) /
                  (Number(r.quantity_raw) || 1)
                : 1;
            newWaste = newRaw * wasteFactor;
          } else if (sumWaste > 0) {
            const share = (Number(r.quantity_with_waste) || 0) / sumWaste;
            newWaste = targetQty * share;
            newRaw = newWaste;
          } else {
            newRaw = targetQty / rows.length;
            newWaste = newRaw;
          }
          const { error } = await supabase
            .from("project_beam_results")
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
      alert(`บันทึกแล้ว ${updated} แถวผล — เปิด BOQ รวมเพื่อดูมูลค่าใหม่`);
    } catch (e) {
      console.error(e);
      alert("บันทึกไม่สำเร็จ");
    } finally {
      setSavingReport(false);
    }
  };


 
  const patch = (part: Partial<FormState>, recompute = false) => {
    setForm((prev) =>
      recompute ? compute({ ...prev, ...part }) : { ...prev, ...part }
    );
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
    
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
          <div className="mx-auto max-w-5xl space-y-3 px-4 py-3">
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
                <h1 className="text-lg font-semibold tracking-tight text-white">คาน</h1>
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
                  onClick={() => setTab(key)}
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

        <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 pl-4">
          {tab === "add" && (
  <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
    {/* ===== ซ้าย: รายการชิ้นงาน ===== */}
    <Card className="h-fit border-slate-800 bg-slate-900/70 text-slate-100">
      <CardHeader>
        <CardTitle className="text-base text-slate-100">ชิ้นงาน</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
                <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            disabled={!selectedId && elements.length === 0}
            onClick={() => {
              const id = selectedId || elements[0]?.id;
              if (!id) {
                alert("เลือกรายการคานทางซ้ายก่อน แล้วกดสร้างซ้ำ");
                return;
              }
              void handleClone(id);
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
            + เพิ่มคาน
          </Button>
        </div>
        {elements.map((el) => (
          <button
            key={el.id}
            type="button"
            onClick={() => loadOne(el.id)}
            className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
              selectedId === el.id
                ? "border-sky-500/50 bg-sky-500/20 text-sky-100 shadow-sm shadow-sky-900/20"
                : "border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-600 hover:bg-slate-900 hover:text-slate-100"
            }`}
          >
            {el.name}
          </button>
        ))}
      </CardContent>
    </Card>

    {/* ===== ขวา: ฟอร์ม ===== */}
    <div className="space-y-4">
      {/* แถวแรก: ขนาด + หน้าตัดคาน อยู่ข้างกัน */}
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        {/* การ์ดขนาด */}
        <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
          <CardHeader>
            <CardTitle className="text-base text-slate-100">ขนาด</CardTitle>
            <CardDescription className="text-slate-500">
              คอนกรีต = กว้าง × ลึก × ยาว × จำนวน
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>ชื่อ *</Label>
              <Input
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="B1"
              />
            </div>

            <div className="space-y-1">
              <Label>ชนิดคาน</Label>
              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                value={form.beam_type}
                onChange={(e) => patch({ beam_type: e.target.value })}
              >
                <option value="">-- เลือก --</option>
                <option value="คานคอดิน GB">คานคอดิน GB</option>
                <option value="คาน B">คาน B</option>
                <option value="คานพื้น">คานพื้น</option>
                <option value="คานหลังคา">คานหลังคา</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label>ตำแหน่ง / ชั้น</Label>
              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                value={form.level_name}
                onChange={(e) => patch({ level_name: e.target.value })}
              >
                <option value="ชั้นที่ 1">ชั้นที่ 1 (Ground floor)</option>
                <option value="ชั้นที่ 2">ชั้นที่ 2</option>
                <option value="ชั้นที่ 3">ชั้นที่ 3</option>
                <option value="ชั้นที่ 4">ชั้นที่ 4</option>
                <option value="ชั้นที่ 5">ชั้นที่ 5</option>
                <option value="ชั้นหลังคา">ชั้นหลังคา</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label>เงื่อนไขไม้แบบ</Label>
              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                value={form.formwork_mode}
                onChange={(e) => patch({ formwork_mode: e.target.value })}
              >
                <option value="no_bottom">ไม่มีท้อง</option>
                <option value="with_bottom">มีไม้แบบท้อง</option>
                <option value="foundation">คลองราก</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label>กว้างหน้าตัด (ม.)</Label>
              <Input
                value={form.width_m}
                onChange={(e) => patch({ width_m: e.target.value }, true)}
              />
            </div>

            <div className="space-y-1">
              <Label>ลึก / สูงหน้าตัด (ม.)</Label>
              <Input
                value={form.depth_m}
                onChange={(e) => patch({ depth_m: e.target.value }, true)}
              />
            </div>

            <div className="space-y-1">
              <Label>ความยาวคาน (ม.)</Label>
              <Input
                value={form.length_m}
                onChange={(e) => patch({ length_m: e.target.value }, true)}
              />
            </div>

            <div className="space-y-1">
              <Label>จำนวน (ตัว)</Label>
              <Input
                value={form.quantity}
                onChange={(e) => patch({ quantity: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* การ์ดหน้าตัดคาน (SVG) */}
        <Card className="h-fit lg:sticky lg:top-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">หน้าตัดคาน</CardTitle>
            <CardDescription className="text-xs">
              อัปเดตตาม b · h · เหล็ก
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center pt-0">
            <BeamSectionSvg
  widthCm={(Number(form.width_m) || 0.20) * 100}   // แปลง ม. → ซม.
  heightCm={(Number(form.depth_m) || 0.40) * 100}  // แปลง ม. → ซม.
  botBars={Number(form.bot_bar_count) || 0}
  topBars={Number(form.top_bar_count) || 0}
  botExtraBars={Number(form.bot_extra_bar_count) || 0}
  topExtraBars={Number(form.top_extra_bar_count) || 0}
  coverCm={(Number(form.cover_m) || 0.025) * 100}  // แปลง ม. → ซม.
  className="w-full"
/>
          </CardContent>
        </Card>
      </div>

      {/* ===== วัสดุและค่าแรง ===== */}
      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">วัสดุและค่าแรง</CardTitle>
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
              onChange={(e) => patch({ use_formwork: e.target.checked })}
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
                onChange={(id) => patch({ formwork_labor_item_id: id })}
                placeholder="-- ค่าแรงไม้แบบ --"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.formwork_skip_bottom}
                  onChange={(e) =>
                    patch({ formwork_skip_bottom: e.target.checked })
                  }
                />
                เทพร้อมพื้น / ไม่นับท้องคาน
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.use_formwork_batten}
                  onChange={(e) =>
                    patch({ use_formwork_batten: e.target.checked }, true)
                  }
                />
                ไม้คร่าว (โครงไม้แบบ)
              </label>
              {form.use_formwork_batten && (
                <div className="space-y-2 rounded-md border p-3">
                  <MasterSelect
                    items={optsFormMat}
                    value={form.formwork_batten_item_id}
                    onChange={(id) => patch({ formwork_batten_item_id: id })}
                    placeholder="-- ชนิดไม้คร่าว --"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder="จำนวนไม้ต่อชุด"
                      value={form.formwork_batten_per_set}
                      onChange={(e) =>
                        patch({ formwork_batten_per_set: e.target.value }, true)
                      }
                    />
                    <Input
                      placeholder="ระยะติดตั้ง @ (ม.)"
                      value={form.formwork_batten_spacing_m}
                      onChange={(e) =>
                        patch(
                          {
                            formwork_batten_spacing_m: e.target.value,
                            formwork_batten_auto: true,
                          },
                          true
                        )
                      }
                    />
                    <Input
                      placeholder="จำนวนไม้คร่าวรวม"
                      value={form.formwork_batten_qty}
                      className={
                        form.formwork_batten_auto
                          ? "input-auto-focus"
                          : undefined
                      }
                      onChange={(e) =>
                        patch({
                          formwork_batten_qty: e.target.value,
                          formwork_batten_auto: false,
                        })
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-400">
                    จำนวนชุด = L/@+1 · จำนวนไม้ = ชุด × ไม้ต่อชุด
                  </p>
                </div>
              )}
            </>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.use_nail}
              onChange={(e) => patch({ use_nail: e.target.checked })}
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
        </CardContent>
      </Card>

      {/* ===== ค้ำยัน ===== */}
      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">ค้ำยัน</CardTitle>
          <CardDescription className="text-slate-500">
            จำนวนจุด = L/@+1 · ปริมาณ = จุด × ของต่อจุด × จำนวนคาน
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.use_shore}
              onChange={(e) => patch({ use_shore: e.target.checked })}
            />
            ใช้ค้ำยัน
          </label>
          {form.use_shore && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.shore_auto}
                  onChange={(e) => {
                    const on = e.target.checked;
                    patch(
                      on
                        ? {
                            shore_auto: true,
                            shore_spacing_m: "0.40",
                            shore_batten_per_point: "2",
                            shore_prop_per_point: "1",
                            shore_joist_per_point: "1",
                          }
                        : { shore_auto: false }
                    );
                  }}
                />
                คำนวณอัตโนมัติ (@0.40 · คร่าว2 · เสา1 · ตง1)
              </label>
              <Input
                placeholder="ระยะจัดวาง @ (ม.)"
                value={form.shore_spacing_m}
                className={form.shore_auto ? "input-auto-focus" : undefined}
                onChange={(e) =>
                  patch({
                    shore_spacing_m: e.target.value,
                    shore_auto: false,
                  })
                }
              />
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">ไม้คร่าว</p>
                <MasterSelect
                  items={optsFormMat}
                  value={form.shore_batten_item_id}
                  onChange={(id) => patch({ shore_batten_item_id: id })}
                  placeholder="-- ไม้คร่าวค้ำยัน --"
                />
                <Input
                  placeholder="จำนวนต่อจุด"
                  value={form.shore_batten_per_point}
                  className={form.shore_auto ? "input-auto-focus" : undefined}
                  onChange={(e) =>
                    patch({
                      shore_batten_per_point: e.target.value,
                      shore_auto: false,
                    })
                  }
                />
              </div>
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">เสาค้ำยัน</p>
                <MasterSelect
                  items={optsFormMat}
                  value={form.shore_prop_item_id}
                  onChange={(id) => patch({ shore_prop_item_id: id })}
                  placeholder="-- เสาค้ำยัน --"
                />
                <Input
                  placeholder="จำนวนต่อจุด"
                  value={form.shore_prop_per_point}
                  className={form.shore_auto ? "input-auto-focus" : undefined}
                  onChange={(e) =>
                    patch({
                      shore_prop_per_point: e.target.value,
                      shore_auto: false,
                    })
                  }
                />
              </div>
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">ตงรองท้องคาน</p>
                <MasterSelect
                  items={optsFormMat}
                  value={form.shore_joist_item_id}
                  onChange={(id) => patch({ shore_joist_item_id: id })}
                  placeholder="-- ตงรองท้อง --"
                />
                <Input
                  placeholder="จำนวนต่อจุด"
                  value={form.shore_joist_per_point}
                  className={form.shore_auto ? "input-auto-focus" : undefined}
                  onChange={(e) =>
                    patch({
                      shore_joist_per_point: e.target.value,
                      shore_auto: false,
                    })
                  }
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* ===== คลองราก / เทลีน ===== */}
      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">คลองราก / เทลีน</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.use_kerb}
              onChange={(e) => patch({ use_kerb: e.target.checked })}
            />
            งานคลองราก
          </label>
          {form.use_kerb && (
            <div className="space-y-2 rounded-md border p-3">
              <MasterSelect
                items={optsKerbMat}
                value={form.kerb_item_id}
                onChange={(id) => patch({ kerb_item_id: id })}
                placeholder="-- วัสดุคลองราก --"
              />
              <MasterSelect
                items={optsKerbLab}
                value={form.kerb_labor_item_id}
                onChange={(id) => patch({ kerb_labor_item_id: id })}
                placeholder="-- ค่าแรงคลองราก --"
              />
              <Input
                placeholder="ความสูง (ม.)"
                value={form.kerb_thickness_m}
                onChange={(e) => patch({ kerb_thickness_m: e.target.value })}
              />
              <p className="text-xs text-slate-400">
                พื้นที่ = ความสูง × ความยาวคาน × จำนวน (ตร.ม.)
              </p>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.use_lean}
              onChange={(e) => patch({ use_lean: e.target.checked })}
            />
            งานเทลีน
          </label>
          {form.use_lean && (
            <div className="space-y-2 rounded-md border p-3">
              <MasterSelect
                items={optsConcreteMat}
                value={form.lean_item_id}
                onChange={(id) => patch({ lean_item_id: id })}
                placeholder="-- วัสดุลีน --"
              />
              <MasterSelect
                items={optsConcreteLab}
                value={form.lean_labor_item_id}
                onChange={(id) => patch({ lean_labor_item_id: id })}
                placeholder="-- ค่าแรงลีน --"
              />
              <Input
                placeholder="ความหนา (ม.)"
                value={form.lean_thickness_m}
                onChange={(e) => patch({ lean_thickness_m: e.target.value })}
              />
              <p className="text-xs text-slate-400">
                ปริมาตร = กว้าง × ยาว × หนา × จำนวน (ลบ.ม.)
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===== เหล็ก ===== */}
      <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">เหล็ก</CardTitle>
          <CardDescription className="text-slate-500">
            ล่าง/บน: ยาว = ความยาว − 2×cover + งอหัว · ปลอก:
            จำนวน = floor(L/@)+1 · ยาว = 2(b−2c)+2(h−2c)+งอ
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <MasterSelect
            items={optsRebarLab}
            value={form.rebar_labor_item_id}
            onChange={(id) => patch({ rebar_labor_item_id: id })}
            placeholder="-- ค่าแรงเหล็ก --"
          />
          <div className="space-y-1">
            <Label>Covering (ม.)</Label>
            <Input
              value={form.cover_m}
              onChange={(e) => patch({ cover_m: e.target.value }, true)}
            />
          </div>

          {/* เหล็กล่าง */}
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">เหล็กล่าง</p>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={form.bot_auto}
                  onChange={(e) =>
                    patch({ bot_auto: e.target.checked }, e.target.checked)
                  }
                />
                คำนวณอัตโนมัติ
              </label>
            </div>
            <MasterSelect
              items={optsRebarMat}
              value={form.bot_item_id}
              onChange={(id) => patch({ bot_item_id: id })}
              placeholder="-- ชนิดเหล็กล่าง --"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                name="bot_bar_count"
                autoComplete="off"
                placeholder="จำนวนเส้น/ตัว"
                value={form.bot_bar_count}
                onChange={(e) => patch({ bot_bar_count: e.target.value })}
              />
              <Input
                name="bot_length_m"
                autoComplete="off"
                placeholder="ยาว/เส้น (ม.)"
                value={form.bot_length_m}
                className={form.bot_auto ? "input-auto-focus" : undefined}
                onChange={(e) =>
                  patch({
                    bot_length_m: e.target.value,
                    bot_auto: false,
                  })
                }
              />
              <Input
                placeholder="cover ม."
                value={form.bot_cover_m}
                onChange={(e) =>
                  patch({ bot_cover_m: e.target.value }, true)
                }
              />
              <Input
                placeholder="งอหัวรวม ม."
                value={form.bot_hook_m}
                onChange={(e) =>
                  patch({ bot_hook_m: e.target.value }, true)
                }
              />
            </div>
          </div>

          {/* เหล็กบน */}
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">เหล็กบน</p>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={form.top_auto}
                  onChange={(e) =>
                    patch({ top_auto: e.target.checked }, e.target.checked)
                  }
                />
                คำนวณอัตโนมัติ
              </label>
            </div>
            <MasterSelect
              items={optsRebarMat}
              value={form.top_item_id}
              onChange={(id) => patch({ top_item_id: id })}
              placeholder="-- ชนิดเหล็กบน --"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                name="top_bar_count"
                autoComplete="off"
                placeholder="จำนวนเส้น/ตัว"
                value={form.top_bar_count}
                onChange={(e) => patch({ top_bar_count: e.target.value })}
              />
              <Input
                name="top_length_m"
                autoComplete="off"
                placeholder="ยาว/เส้น (ม.)"
                value={form.top_length_m}
                className={form.top_auto ? "input-auto-focus" : undefined}
                onChange={(e) =>
                  patch({
                    top_length_m: e.target.value,
                    top_auto: false,
                  })
                }
              />
              <Input
                placeholder="cover ม."
                value={form.top_cover_m}
                onChange={(e) =>
                  patch({ top_cover_m: e.target.value }, true)
                }
              />
              <Input
                placeholder="งอหัวรวม ม."
                value={form.top_hook_m}
                onChange={(e) =>
                  patch({ top_hook_m: e.target.value }, true)
                }
              />
            </div>
          </div>

          {/* เหล็กพิเศษล่าง */}
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">เหล็กพิเศษล่าง (สพต.)</p>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={form.bot_extra_auto}
                  onChange={(e) =>
                    patch(
                      { bot_extra_auto: e.target.checked },
                      e.target.checked
                    )
                  }
                />
                คำนวณอัตโนมัติ
              </label>
            </div>
            <MasterSelect
              items={optsRebarMat}
              value={form.bot_extra_item_id}
              onChange={(id) => patch({ bot_extra_item_id: id })}
              placeholder="-- ชนิดเหล็กพิเศษล่าง --"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                name="bot_extra_bar_count"
                autoComplete="off"
                placeholder="จำนวนท่อน"
                value={form.bot_extra_bar_count}
                onChange={(e) =>
                  patch({ bot_extra_bar_count: e.target.value })
                }
              />
              <Input
                placeholder="งอหัวรวม (ม.)"
                value={form.bot_extra_hook_m}
                onChange={(e) =>
                  patch({ bot_extra_hook_m: e.target.value }, true)
                }
              />
              <Input
                name="bottom_extra_length_m"
                autoComplete="off"
                placeholder="ยาว/เส้น (ม.)"
                value={form.bot_extra_length_m}
                className={
                  form.bot_extra_auto ? "input-auto-focus" : undefined
                }
                onChange={(e) =>
                  patch({
                    bot_extra_length_m: e.target.value,
                    bot_extra_auto: false,
                  })
                }
              />
              <select
                className="h-9 rounded-md border px-2 text-sm"
                value={form.bot_extra_span_mode}
                onChange={(e) =>
                  patch({ bot_extra_span_mode: e.target.value })
                }
              >
                <option value="none">ยาวตลอดคาน</option>
                <option value="drawing">L / 3</option>
                <option value="L_over_4">L / 4</option>
                <option value="manual">L / กำหนดเอง</option>
              </select>
              {form.bot_extra_span_mode === "manual" && (
                <Input
                  placeholder="ระยะเสริม L กำหนดเอง (ม.)"
                  value={form.bot_extra_span_m}
                  onChange={(e) =>
                    patch({ bot_extra_span_m: e.target.value })
                  }
                />
              )}
            </div>
          </div>

          {/* เหล็กพิเศษบน */}
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">เหล็กพิเศษบน (สพต.)</p>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={form.top_extra_auto}
                  onChange={(e) =>
                    patch(
                      { top_extra_auto: e.target.checked },
                      e.target.checked
                    )
                  }
                />
                คำนวณอัตโนมัติ
              </label>
            </div>
            <MasterSelect
              items={optsRebarMat}
              value={form.top_extra_item_id}
              onChange={(id) => patch({ top_extra_item_id: id })}
              placeholder="-- ชนิดเหล็กพิเศษบน --"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                name="top_extra_bar_count"
                autoComplete="off"
                placeholder="จำนวนท่อน"
                value={form.top_extra_bar_count}
                onChange={(e) =>
                  patch({ top_extra_bar_count: e.target.value })
                }
              />
              <Input
                placeholder="งอหัวรวม (ม.)"
                value={form.top_extra_hook_m}
                onChange={(e) =>
                  patch({ top_extra_hook_m: e.target.value }, true)
                }
              />
              <Input
                name="top_extra_length_m"
                autoComplete="off"
                placeholder="ยาว/เส้น (ม.)"
                value={form.top_extra_length_m}
                className={
                  form.top_extra_auto ? "input-auto-focus" : undefined
                }
                onChange={(e) =>
                  patch({
                    top_extra_length_m: e.target.value,
                    top_extra_auto: false,
                  })
                }
              />
              <select
                className="h-9 rounded-md border px-2 text-sm"
                value={form.top_extra_span_mode}
                onChange={(e) =>
                  patch({ top_extra_span_mode: e.target.value })
                }
              >
                <option value="none">ยาวตลอดคาน</option>
                <option value="drawing">L / 3</option>
                <option value="L_over_4">L / 4</option>
                <option value="manual">L / กำหนดเอง</option>
              </select>
              {form.top_extra_span_mode === "manual" && (
                <Input
                  placeholder="ระยะเสริม L กำหนดเอง (ม.)"
                  value={form.top_extra_span_m}
                  onChange={(e) =>
                    patch({ top_extra_span_m: e.target.value })
                  }
                />
              )}
            </div>
          </div>

          {/* เหล็กปลอก */}
          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">เหล็กปลอก</p>
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={form.stirrup_auto}
                  onChange={(e) =>
                    patch(
                      { stirrup_auto: e.target.checked },
                      e.target.checked
                    )
                  }
                />
                คำนวณอัตโนมัติ
              </label>
            </div>
            <MasterSelect
              items={optsRebarMat}
              value={form.stirrup_item_id}
              onChange={(id) => patch({ stirrup_item_id: id })}
              placeholder="-- ชนิดเหล็กปลอก --"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="ระยะ @ ม."
                value={form.stirrup_spacing_m}
                onChange={(e) =>
                  patch(
                    {
                      stirrup_spacing_m: e.target.value,
                      stirrup_auto: true,
                    },
                    true
                  )
                }
              />
              <Input
                name="stirrup_count"
                autoComplete="off"
                placeholder="จำนวนปลอก/ตัว"
                value={form.stirrup_count}
                className={
                  form.stirrup_auto ? "input-auto-focus" : undefined
                }
                onChange={(e) =>
                  patch({
                    stirrup_count: e.target.value,
                    stirrup_auto: false,
                  })
                }
              />
              <Input
                name="stirrup_layers"
                autoComplete="off"
                placeholder="จำนวนชั้น"
                value={form.stirrup_layers}
                onChange={(e) =>
                  patch({ stirrup_layers: e.target.value })
                }
              />
              <Input
                name="stirrup_length_m"
                autoComplete="off"
                placeholder="ยาว/ปลอก (ม.)"
                value={form.stirrup_length_m}
                className={
                  form.stirrup_auto ? "input-auto-focus" : undefined
                }
                onChange={(e) =>
                  patch({
                    stirrup_length_m: e.target.value,
                    stirrup_auto: false,
                  })
                }
              />
              <Input
                placeholder="cover ม."
                value={form.stirrup_cover_m}
                onChange={(e) =>
                  patch({ stirrup_cover_m: e.target.value }, true)
                }
              />
              <Input
                placeholder="งอหัวรวม ม."
                value={form.stirrup_hook_m}
                onChange={(e) =>
                  patch({ stirrup_hook_m: e.target.value }, true)
                }
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.use_wire}
              onChange={(e) => patch({ use_wire: e.target.checked })}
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

      {/* ปุ่มบันทึก / ลบ */}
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
            
          {tab === "check" && (
            <div className="space-y-4">
              <Card className="border-slate-800 bg-slate-900/70 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base text-slate-100">Check Data</CardTitle>
                  <CardDescription className="text-slate-500">
                    เลือกชิ้นงานแล้วกด Refresh
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label>ชิ้นงาน</Label>
                    <select
                      className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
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

  {/* รวมท้าย — คำนวณจาก results ทั้งก้อน */}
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
          <td colSpan={6} className="pt-3 text-right text-slate-400">
            รวมวัสดุ (ดิบ)
          </td>
          <td className="pt-3 text-right">
            {sumMat.toLocaleString()}
          </td>
          <td className="pt-3 text-right">0</td>
        </tr>
        <tr>
          <td colSpan={6} className="text-right text-slate-400">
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
          <td colSpan={2} className="pb-2 text-right font-medium">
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

         {tab === "report" && (
          <div className="space-y-5">
            {/* KPI */}
            <Card className="border-slate-700 bg-slate-900 text-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-white">สรุป — คาน</CardTitle>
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
                    .reduce((s, r) => s + reportAmtOf(r), 0);
                  const sumLab = all
                    .filter((r) => r.item_type !== "material")
                    .reduce((s, r) => s + reportAmtOf(r), 0);
                  const levels = reportByLevel.length;
                  const items = all.filter(
                    (r) =>
                      (reportWaste ? r.quantity_with_waste : r.quantity_raw) !==
                        0 ||
                      (reportWaste ? r.amount_with_waste : r.amount_raw) !== 0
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
                  แก้จำนวนในช่องได้ · ขอบสีส้ม = แก้เอง · กดบันทึกไปยัง BOQ เพื่อเขียนกลับผลคำนวณ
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
                          .reduce((s, r) => s + reportAmtOf(r), 0);
                        const sumLab = lv.rows
                          .filter((r) => r.item_type !== "material")
                          .reduce((s, r) => s + reportAmtOf(r), 0);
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
                              if (qty === 0 && amt === 0 && qtyAuto === 0)
                                return null;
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
                                            : String(
                                                Math.round(qty * 1000) / 1000
                                              )
                                        }
                                        onChange={(e) =>
                                          setReportQty(r, e.target.value)
                                        }
                                        className={`h-8 w-24 rounded border bg-slate-900 px-2 text-right text-sm tabular-nums ${
                                          overridden
                                            ? "border-amber-500 text-amber-200"
                                            : "border-slate-600 text-slate-100"
                                        }`}
                                        title={
                                          overridden
                                            ? `แก้เอง · ค่าจากระบบ ${qtyAuto.toLocaleString()}`
                                            : "ค่าจากระบบ — แก้ได้"
                                        }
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
                            .reduce((s, r) => s + reportAmtOf(r), 0);
                          const sumLab = all
                            .filter((r) => r.item_type !== "material")
                            .reduce((s, r) => s + reportAmtOf(r), 0);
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
