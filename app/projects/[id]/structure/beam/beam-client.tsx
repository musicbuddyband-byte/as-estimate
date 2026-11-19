"use client";

import { useEffect, useRef, useState } from "react";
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
import AppSidebar from "@/components/AppSidebar";

type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  unit: string;
  item_type: string;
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
});

function compute(form: FormState): FormState {
  const b = parseFloat(form.width_m) || 0;
  const h = parseFloat(form.depth_m) || 0;
  const L = parseFloat(form.length_m) || 0;
  const next = { ...form };

  if (next.bot_auto) {
    const c = parseFloat(next.bot_cover_m) || 0;
    const hook = parseFloat(next.bot_hook_m) || 0;
    const len = Math.max(L - 2 * c, 0) + hook;
    if (len > 0) next.bot_length_m = String(Number(len.toFixed(4)));
  }
  if (next.top_auto) {
    const c = parseFloat(next.top_cover_m) || 0;
    const hook = parseFloat(next.top_hook_m) || 0;
    const len = Math.max(L - 2 * c, 0) + hook;
    if (len > 0) next.top_length_m = String(Number(len.toFixed(4)));
  }
  if (next.stirrup_auto) {
    const c = parseFloat(next.stirrup_cover_m) || 0;
    const hook = parseFloat(next.stirrup_hook_m) || 0;
    const spacing = parseFloat(next.stirrup_spacing_m) || 0;
    const count = spacing > 0 ? Math.floor(L / spacing) + 1 : 0;
    const innerB = Math.max(b - 2 * c, 0);
    const innerH = Math.max(h - 2 * c, 0);
    const len = 2 * innerB + 2 * innerH + hook;
    if (count > 0) next.stirrup_count = String(count);
    if (len > 0) next.stirrup_length_m = String(Number(len.toFixed(4)));
  }
  return next;
}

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
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-white px-3 text-left text-sm"
        onClick={() => {
          setOpen((o) => !o);
          setQ("");
        }}
      >
        <span className={selected ? "truncate text-slate-800" : "truncate text-slate-400"}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
      </button>
      {open &&
        createPortal(
          <div
            data-master-menu
            className="fixed z-[80] rounded-md border bg-white shadow-lg"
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
                className="w-full px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"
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
                  className="w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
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
        .select("name")
        .eq("id", projectId)
        .single();
      setProjectName(project?.name || "");
      const { data: master } = await supabase
        .from("master_items")
        .select(
          "id, code, name, short_name, unit, item_type, unit_price, unit_weight, default_waste, standard_length"
        )
        .eq("is_active", true)
        .order("name");
      setItems(master || []);
      await loadElements();
      setLoading(false);
    };
    init();
  }, [projectId]);

  const materialOptions = items
    .filter((i) => i.item_type === "material")
    .map((i) => ({
      id: i.id,
      label: `${i.short_name ? i.short_name + " — " : ""}${i.name} (${i.code})`,
    }));
  const laborOptions = items
    .filter((i) => i.item_type === "labor")
    .map((i) => ({
      id: i.id,
      label: `${i.short_name ? i.short_name + " — " : ""}${i.name} (${i.code})`,
    }));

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
    }
    setForm(next);
    setSelectedId(elementId);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      alert("กรุณาใส่ชื่อคาน");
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
          name: form.name.trim(),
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
        .update({ name: form.name.trim(), updated_at: new Date().toISOString() })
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
      formArea = input.formwork_skip_bottom
        ? 2 * h * L * n
        : (b + 2 * h) * L * n;
      pushResult(list, getItem(input.formwork_item_id), formArea, "formwork", sort++);
      pushResult(
        list,
        getItem(input.formwork_labor_item_id),
        formArea,
        "formwork_labor",
        sort++
      );
    }
    if (input.use_nail) {
      pushResult(list, getItem(input.nail_item_id), formArea * 0.25, "nail", sort++);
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
    const steelKg = bot.kg + top.kg + sti.kg;

    if (input.use_wire && steelKg > 0) {
      pushResult(list, getItem(input.wire_item_id), steelKg * 0.03, "wire", sort++);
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
      const { error: boqError } = await supabase.from("project_boq_entries").insert(
        list.map((r) => ({
          element_id: checkElementId,
          project_id: projectId,
          source: "beam",
          major: "structure",
          level_name: "ชั้นที่ 1",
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
    const map = new Map<string, ResultRow>();
    for (const r of data || []) {
      const key = r.item_id || `${r.item_name}|${r.unit}|${r.item_type}`;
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
          sort_order: 0,
        });
      } else {
        found.quantity_raw += Number(r.quantity_raw) || 0;
        found.quantity_with_waste += Number(r.quantity_with_waste) || 0;
        found.amount_raw += Number(r.amount_raw) || 0;
        found.amount_with_waste += Number(r.amount_with_waste) || 0;
      }
    }
    setReportRows(Array.from(map.values()));
    setLoadingReport(false);
  };

  useEffect(() => {
    if (tab === "report") loadReport();
  }, [tab]);

  const patch = (part: Partial<FormState>, recompute = false) => {
    setForm((prev) =>
      recompute ? compute({ ...prev, ...part }) : { ...prev, ...part }
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AppSidebar projectId={projectId} projectName={projectName} />
      <div className="flex-1 min-w-0">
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
                <h1 className="text-lg font-semibold text-slate-800">คาน</h1>
                <p className="text-xs text-slate-400">{projectName}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {(["add", "check", "report"] as const).map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant={tab === key ? "default" : "outline"}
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

        <main className="mx-auto max-w-5xl px-4 py-6">
          {tab === "add" && (
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="text-base">ชิ้นงาน</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setSelectedId(null);
                      setForm(emptyForm());
                    }}
                  >
                    + เพิ่มคาน
                  </Button>
                  {elements.map((el) => (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => loadOne(el.id)}
                      className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                        selectedId === el.id
                          ? "border-blue-300 bg-blue-50"
                          : "bg-white"
                      }`}
                    >
                      {el.name}
                    </button>
                  ))}
                </CardContent>
              </Card>

              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">ขนาด</CardTitle>
                    <CardDescription>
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
                      <Label>กว้างหน้าตัด (ม.)</Label>
                      <Input
                        value={form.width_m}
                        onChange={(e) =>
                          patch({ width_m: e.target.value }, true)
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>ลึก / สูงหน้าตัด (ม.)</Label>
                      <Input
                        value={form.depth_m}
                        onChange={(e) =>
                          patch({ depth_m: e.target.value }, true)
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>ความยาวคาน (ม.)</Label>
                      <Input
                        value={form.length_m}
                        onChange={(e) =>
                          patch({ length_m: e.target.value }, true)
                        }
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

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">วัสดุและค่าแรง</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <MasterSelect
                      items={materialOptions}
                      value={form.concrete_item_id}
                      onChange={(id) => patch({ concrete_item_id: id })}
                      placeholder="-- คอนกรีต --"
                    />
                    <MasterSelect
                      items={laborOptions}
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
                          items={materialOptions}
                          value={form.formwork_item_id}
                          onChange={(id) => patch({ formwork_item_id: id })}
                          placeholder="-- ไม้แบบ --"
                        />
                        <MasterSelect
                          items={laborOptions}
                          value={form.formwork_labor_item_id}
                          onChange={(id) =>
                            patch({ formwork_labor_item_id: id })
                          }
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
                        items={materialOptions}
                        value={form.nail_item_id}
                        onChange={(id) => patch({ nail_item_id: id })}
                        placeholder="-- ตะปู --"
                      />
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">เหล็ก</CardTitle>
                    <CardDescription>
                      ล่าง/บน: ยาว = ความยาว − 2×cover + งอหัว · ปลอก:
                      จำนวน = floor(L/@)+1 · ยาว = 2(b−2c)+2(h−2c)+งอ
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <MasterSelect
                      items={laborOptions}
                      value={form.rebar_labor_item_id}
                      onChange={(id) => patch({ rebar_labor_item_id: id })}
                      placeholder="-- ค่าแรงเหล็ก --"
                    />

                    <div className="space-y-2 rounded-md border p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">เหล็กล่าง</p>
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          <input
                            type="checkbox"
                            checked={form.bot_auto}
                            onChange={(e) =>
                              patch(
                                { bot_auto: e.target.checked },
                                e.target.checked
                              )
                            }
                          />
                          คำนวณอัตโนมัติ
                        </label>
                      </div>
                      <MasterSelect
                        items={materialOptions}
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
                          onChange={(e) =>
                            patch({ bot_bar_count: e.target.value })
                          }
                        />
                        <Input
                          name="bot_length_m"
                          autoComplete="off"
                          placeholder="ยาว/เส้น (ม.)"
                          value={form.bot_length_m}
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

                    <div className="space-y-2 rounded-md border p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">เหล็กบน</p>
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          <input
                            type="checkbox"
                            checked={form.top_auto}
                            onChange={(e) =>
                              patch(
                                { top_auto: e.target.checked },
                                e.target.checked
                              )
                            }
                          />
                          คำนวณอัตโนมัติ
                        </label>
                      </div>
                      <MasterSelect
                        items={materialOptions}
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
                          onChange={(e) =>
                            patch({ top_bar_count: e.target.value })
                          }
                        />
                        <Input
                          name="top_length_m"
                          autoComplete="off"
                          placeholder="ยาว/เส้น (ม.)"
                          value={form.top_length_m}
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
                        items={materialOptions}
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
                          placeholder="งอ/ทาบ ม."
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
                        items={materialOptions}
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
              <Card>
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
              <Card>
                <CardContent className="pt-4">
                  {results.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-400">
                      ยังไม่มีผล
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-sm">
                        <thead>
                          <tr className="border-b text-left text-slate-500">
                            <th className="py-2 pr-2">รายการ</th>
                            <th className="py-2 pr-2 text-right">ปริมาณ</th>
                            <th className="py-2 pr-2">หน่วย</th>
                            <th className="py-2 pr-2 text-right">ราคาวัสดุ</th>
                            <th className="py-2 pr-2 text-right">ราคาค่าแรง</th>
                            <th className="py-2 pr-2 text-right">เงินวัสดุ</th>
                            <th className="py-2 text-right">เงินค่าแรง</th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.map((r, i) => {
                            const isMat = r.item_type === "material";
                            return (
                              <tr key={i} className="border-b border-slate-100">
                                <td className="py-2 pr-2">{r.item_name}</td>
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
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {tab === "report" && (
            <Card>
              <CardContent className="space-y-3 pt-4">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={reportWaste ? "outline" : "default"}
                    onClick={() => setReportWaste(false)}
                  >
                    ไม่เผื่อ
                  </Button>
                  <Button
                    size="sm"
                    variant={reportWaste ? "default" : "outline"}
                    onClick={() => setReportWaste(true)}
                  >
                    เผื่อเสียหาย
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={loadReport}
                    disabled={loadingReport}
                  >
                    {loadingReport ? "กำลังโหลด..." : "รีโหลด"}
                  </Button>
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {reportRows.map((r, i) => {
                      const qty = reportWaste
                        ? r.quantity_with_waste
                        : r.quantity_raw;
                      const amt = reportWaste
                        ? r.amount_with_waste
                        : r.amount_raw;
                      return (
                        <tr key={i} className="border-b">
                          <td className="py-2">{r.item_name}</td>
                          <td className="py-2 text-right">
                            {qty.toLocaleString()}
                          </td>
                          <td className="py-2 pl-2">{r.unit}</td>
                          <td className="py-2 text-right">
                            {amt.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}