"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MasterSelect from "@/components/MasterSelect";
import {
  ROOM_TYPE_PRESETS,
  emptyCeilingFrame,
  emptyPerimeterTrim,
  floorCeilingAreaM2,
  floorCeilingPerimeterM,
  floorCeilingQtys,
  toNum,
  uid,
  type FloorCeilingModule,
  type PerimeterTrimLine,
  type CeilingFrameLine,
} from "./arch-types";

type MasterItem = {
  id: string;
  code?: string | null;
  name: string;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
};

type SlabPiece = {
  id: string;
  name: string;
  level_name: string;
  width_m: number;
  length_m: number;
  qty: number;
  area_m2: number;
};

type Props = { projectId: string; basePath?: string };

const LS_KEY = (pid: string) => `arch_floor_ceiling_${pid}`;

function emptyMod(): FloorCeilingModule {
  return {
    id: uid(),
    name: "ห้องนอน 1",
    room_type: "ห้องนอน",
    level_name: "",
    kind: "both",
    area_source: "manual",
    structure_ref_ids: [],
    structure_ref_id: "",
    width_m: "",
    length_m: "",
    qty_sets: "1",
    area_m2: "",
    orig_width_m: "",
    orig_length_m: "",
    orig_area_m2: "",
    mat_floor_id: "",
    lab_floor_id: "",
    mat_ceiling_id: "",
    lab_ceiling_id: "",
    waste_floor: "1.05",
    waste_ceiling: "1.05",
    skirting: emptyPerimeterTrim(),
    cornice: emptyPerimeterTrim(),
    ceiling_frame: emptyCeilingFrame(),
    notes: "",
  };
}

function normalizeMod(
  raw: Partial<FloorCeilingModule> & { id?: string }
): FloorCeilingModule {
  const base = emptyMod();
  const ids =
    Array.isArray(raw.structure_ref_ids) && raw.structure_ref_ids.length
      ? raw.structure_ref_ids.map(String)
      : raw.structure_ref_id
        ? [String(raw.structure_ref_id)]
        : [];
  return {
    ...base,
    ...raw,
    id: String(raw.id || base.id),
    structure_ref_ids: ids,
    structure_ref_id: ids[0] || "",
    skirting: { ...emptyPerimeterTrim(), ...(raw.skirting || {}) },
    cornice: { ...emptyPerimeterTrim(), ...(raw.cornice || {}) },
    ceiling_frame: { ...emptyCeilingFrame(), ...(raw.ceiling_frame || {}) },
    room_type: raw.room_type || base.room_type,
    width_m: String(raw.width_m ?? ""),
    length_m: String(raw.length_m ?? ""),
    qty_sets: String(raw.qty_sets ?? "1"),
    orig_width_m: String(raw.orig_width_m ?? ""),
    orig_length_m: String(raw.orig_length_m ?? ""),
    orig_area_m2: String(raw.orig_area_m2 ?? ""),
    name: String(raw.name ?? base.name),
    level_name: String(raw.level_name ?? ""),
  };
}

export default function ArchFloorCeilingClient({
  projectId,
  basePath,
}: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [mods, setMods] = useState<FloorCeilingModule[]>([]);
  const [slabs, setSlabs] = useState<SlabPiece[]>([]);
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [viewTab, setViewTab] = useState<"list" | "summary">("list");

  const materials = useMemo(
    () =>
      masterItems.filter((m) => m.item_type === "material" || !m.item_type),
    [masterItems]
  );
  const labors = useMemo(
    () => masterItems.filter((m) => m.item_type === "labor"),
    [masterItems]
  );

  const loadSlabs = async (supabase: ReturnType<typeof createClient>) => {
    const [{ data: elements }, { data: inputs }] = await Promise.all([
      supabase
        .from("project_structure_elements")
        .select("id, name, category, sort_order")
        .eq("project_id", projectId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("project_slab_inputs")
        .select("*")
        .eq("project_id", projectId),
    ]);

    const elMap = new Map(
      (elements || []).map(
        (e: { id: string; name: string; category?: string | null }) => [e.id, e]
      )
    );
    const opts: SlabPiece[] = [];

    for (const row of inputs || []) {
      const r = row as Record<string, unknown>;
      const elId = String(r.element_id || "");
      const el = elMap.get(elId) as
        | { id: string; name: string; category?: string | null }
        | undefined;
      const w = toNum(r.short_span_m);
      const l = toNum(r.long_span_m);
      const q = Math.max(1, toNum(r.qty, 1));
      const area = w * l * q;
      if (area <= 0 && w <= 0 && l <= 0) continue;
      const name = String(
        el?.name || r.symbol || r.mark_name || r.name || "พื้นโครงสร้าง"
      );
      opts.push({
        id: elId || String(r.id || `${name}-${opts.length}`),
        name,
        level_name: String(r.level_name || ""),
        width_m: w,
        length_m: l,
        qty: q,
        area_m2: area > 0 ? area : toNum(r.area_m2),
      });
    }

    for (const e of elements || []) {
      const el = e as { id: string; name: string; category?: string | null };
      const cat = (el.category || "").toLowerCase();
      if (cat && cat !== "slab" && cat !== "floor" && !cat.includes("พื้น")) {
        continue;
      }
      if (opts.some((o) => o.id === el.id)) continue;
      opts.push({
        id: el.id,
        name: el.name || "พื้น",
        level_name: "",
        width_m: 0,
        length_m: 0,
        qty: 1,
        area_m2: 0,
      });
    }

    setSlabs(opts);
  };

  const load = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    const { data: master } = await supabase
      .from("master_items")
      .select("id, code, name, unit, unit_price, item_type")
      .eq("is_active", true);
    setMasterItems((master as MasterItem[]) || []);

    await loadSlabs(supabase);

    const { data, error } = await supabase
      .from("project_arch_floor_ceiling")
      .select("*")
      .eq("project_id", projectId);

    if (!error && data && data.length > 0) {
      setMods(
        data.map((r: Record<string, unknown>) => {
          const p = (r.payload || {}) as Partial<FloorCeilingModule>;
          return normalizeMod({
            ...p,
            id: String(r.id),
            name: String(r.name || p.name || "ห้อง"),
            level_name: String(r.level_name || p.level_name || ""),
            area_m2: String(r.area_m2 ?? p.area_m2 ?? ""),
            kind: (r.kind as FloorCeilingModule["kind"]) || p.kind || "both",
            area_source:
              (r.area_source as FloorCeilingModule["area_source"]) ||
              p.area_source ||
              "manual",
            structure_ref_id: String(
              r.structure_ref_id || p.structure_ref_id || ""
            ),
          });
        })
      );
    } else {
      try {
        const raw = localStorage.getItem(LS_KEY(projectId));
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FloorCeilingModule>[];
          setMods(parsed.map((x) => normalizeMod(x)));
        } else setMods([emptyMod()]);
      } catch {
        setMods([emptyMod()]);
      }
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyStructureRefs = (
    m: FloorCeilingModule,
    ids: string[],
    slabsList: SlabPiece[]
  ): FloorCeilingModule => {
    const selected = slabsList.filter((s) => ids.includes(s.id));
    if (selected.length === 0) {
      return {
        ...m,
        structure_ref_ids: ids,
        structure_ref_id: ids[0] || "",
      };
    }
    const area = selected.reduce((s, x) => s + x.area_m2, 0);
    const w0 = selected[0].width_m;
    const l0 = selected[0].length_m;
    const next: FloorCeilingModule = {
      ...m,
      structure_ref_ids: ids,
      structure_ref_id: ids[0] || "",
      orig_area_m2: area.toFixed(2),
      orig_width_m: selected.length === 1 ? String(w0) : "",
      orig_length_m: selected.length === 1 ? String(l0) : "",
    };
    if (m.area_source === "structure" || m.area_source === "structure_edit") {
      next.area_m2 = area.toFixed(2);
      if (selected.length === 1) {
        next.width_m = String(w0);
        next.length_m = String(l0);
        next.qty_sets = String(selected[0].qty || 1);
      } else {
        next.qty_sets = "1";
      }
      if (!next.level_name && selected[0].level_name) {
        next.level_name = selected[0].level_name;
      }
    }
    return next;
  };

  const update = (id: string, patch: Partial<FloorCeilingModule>) => {
    setMods((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        let next = { ...m, ...patch };

        if (patch.structure_ref_ids) {
          next = applyStructureRefs(next, patch.structure_ref_ids, slabs);
        } else if (
          patch.area_source === "structure" ||
          patch.area_source === "structure_edit"
        ) {
          next = applyStructureRefs(
            next,
            next.structure_ref_ids || [],
            slabs
          );
        }

        if (
          patch.width_m !== undefined ||
          patch.length_m !== undefined ||
          patch.qty_sets !== undefined
        ) {
          const a = floorCeilingAreaM2(next);
          if (a > 0) next.area_m2 = a.toFixed(2);
        }

        return next;
      })
    );
  };

  const toggleSlab = (modId: string, slabId: string) => {
    const m = mods.find((x) => x.id === modId);
    if (!m) return;
    const cur = m.structure_ref_ids || [];
    const nextIds = cur.includes(slabId)
      ? cur.filter((x) => x !== slabId)
      : [...cur, slabId];
    update(modId, { structure_ref_ids: nextIds });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    try {
      await supabase
        .from("project_arch_floor_ceiling")
        .delete()
        .eq("project_id", projectId);
      if (mods.length > 0) {
        const rows = mods.map((m) => {
          const area = floorCeilingAreaM2(m);
          return {
            id: m.id,
            project_id: projectId,
            name: m.name,
            level_name: m.level_name,
            kind: m.kind,
            area_source: m.area_source,
            structure_ref_id:
              m.structure_ref_ids?.[0] || m.structure_ref_id || null,
            area_m2: area,
            payload: { ...m, area_m2: String(area || m.area_m2) },
          };
        });
        const { error } = await supabase
          .from("project_arch_floor_ceiling")
          .insert(rows);
        if (error) throw error;
      }
      localStorage.setItem(LS_KEY(projectId), JSON.stringify(mods));
      setMessage("บันทึกพื้น & ฝ้าแล้ว");
    } catch (err: unknown) {
      localStorage.setItem(LS_KEY(projectId), JSON.stringify(mods));
      setMessage(
        err instanceof Error
          ? err.message
          : "บันทึก DB ไม่สำเร็จ — เก็บในเครื่องชั่วคราว"
      );
    } finally {
      setSaving(false);
      setTimeout(() => setMessage(null), 4000);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        if (!saving) void handleSave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mods, saving]);

  const summaryRows = useMemo(() => {
    type R = {
      key: string;
      room: string;
      level: string;
      label: string;
      group: string;
      itemName: string;
      code: string;
      unit: string;
      qty: number;
      unitPrice: number;
      amount: number;
      kind: "material" | "labor";
    };
    const map = new Map<string, R>();
    const find = (id: string) => masterItems.find((x) => x.id === id);

    const push = (
      room: string,
      level: string,
      itemId: string,
      kind: "material" | "labor",
      label: string,
      group: string,
      unit: string,
      qty: number
    ) => {
      if (!itemId || qty <= 0) return;
      const m = find(itemId);
      const unitPrice = Number(m?.unit_price) || 0;
      const key = `${kind}|${itemId}|${group}|${unit}`;
      const prev = map.get(key);
      if (prev) {
        prev.qty += qty;
        prev.amount = prev.qty * prev.unitPrice;
        if (!prev.room.includes(room)) prev.room += `, ${room}`;
      } else {
        map.set(key, {
          key,
          room,
          level,
          label,
          group,
          itemName: m?.name || (kind === "labor" ? "ค่าแรง" : "วัสดุ"),
          code: m?.code || "",
          unit,
          qty,
          unitPrice,
          amount: qty * unitPrice,
          kind,
        });
      }
    };

    for (const mod of mods) {
      const q = floorCeilingQtys(mod);
      const room = mod.name || "ห้อง";
      const level = (mod.level_name || "").trim() || "ไม่ระบุชั้น";

      if (mod.kind === "floor" || mod.kind === "both") {
        push(room, level, mod.mat_floor_id, "material", "พื้น", "พื้น", "ตร.ม.", q.floor);
        push(room, level, mod.lab_floor_id, "labor", "พื้น", "พื้น", "ตร.ม.", q.floor);
      }
      if (mod.kind === "ceiling" || mod.kind === "both") {
        push(room, level, mod.mat_ceiling_id, "material", "ฝ้า", "ฝ้า", "ตร.ม.", q.ceiling);
        push(room, level, mod.lab_ceiling_id, "labor", "ฝ้า", "ฝ้า", "ตร.ม.", q.ceiling);
      }
      if (mod.skirting?.enabled) {
        push(room, level, mod.skirting.mat_id, "material", "บัวพื้น", "บัวพื้น", "ม.", q.skirting);
        push(room, level, mod.skirting.lab_id, "labor", "บัวพื้น", "บัวพื้น", "ม.", q.skirting);
      }
      if (mod.cornice?.enabled) {
        push(room, level, mod.cornice.mat_id, "material", "บัวฝ้า", "บัวฝ้า", "ม.", q.cornice);
        push(room, level, mod.cornice.lab_id, "labor", "บัวฝ้า", "บัวฝ้า", "ม.", q.cornice);
      }
      if (mod.ceiling_frame?.enabled) {
        const u = mod.ceiling_frame.mode === "rate" ? "ท่อน" : "ตร.ม.";
        push(room, level, mod.ceiling_frame.mat_id, "material", "โครงฝ้า", "โครงฝ้า", u, q.frame);
        push(room, level, mod.ceiling_frame.lab_id, "labor", "โครงฝ้า", "โครงฝ้า", u, q.frame);
      }
    }
    return Array.from(map.values());
  }, [mods, masterItems]);

  const kpi = useMemo(() => {
    let area = 0;
    let floor = 0;
    let ceiling = 0;
    let skirting = 0;
    let cornice = 0;
    let frame = 0;
    for (const m of mods) {
      const q = floorCeilingQtys(m);
      area += q.area;
      floor += q.floor;
      ceiling += q.ceiling;
      skirting += q.skirting;
      cornice += q.cornice;
      frame += q.frame;
    }
    let matAmount = 0;
    let labAmount = 0;
    for (const r of summaryRows) {
      if (r.kind === "material") matAmount += r.amount;
      else labAmount += r.amount;
    }
    return {
      rooms: mods.length,
      area,
      floor,
      ceiling,
      skirting,
      cornice,
      frame,
      matAmount,
      labAmount,
      totalAmount: matAmount + labAmount,
      matRows: summaryRows.filter((r) => r.kind === "material").length,
      labRows: summaryRows.filter((r) => r.kind === "labor").length,
    };
  }, [mods, summaryRows]);

  const summaryByLevel = useMemo(() => {
    const map = new Map<
      string,
      {
        mods: FloorCeilingModule[];
        area: number;
        floor: number;
        ceiling: number;
        skirting: number;
        cornice: number;
        frame: number;
      }
    >();
    for (const m of mods) {
      const lv = (m.level_name || "").trim() || "ไม่ระบุชั้น";
      const q = floorCeilingQtys(m);
      const cur = map.get(lv) || {
        mods: [],
        area: 0,
        floor: 0,
        ceiling: 0,
        skirting: 0,
        cornice: 0,
        frame: 0,
      };
      cur.mods.push(m);
      cur.area += q.area;
      cur.floor += q.floor;
      cur.ceiling += q.ceiling;
      cur.skirting += q.skirting;
      cur.cornice += q.cornice;
      cur.frame += q.frame;
      map.set(lv, cur);
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], "th")
    );
  }, [mods]);

  const fmtMoney = (n: number) =>
    n > 0
      ? n.toLocaleString("th-TH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        กำลังโหลด...
      </div>
    );
  }

  const masterOpts = (list: MasterItem[]) =>
    list.map((x) => ({
      id: x.id,
      name: x.name,
      code: x.code,
      unit: x.unit,
    }));

  const renderTrim = (
    m: FloorCeilingModule,
    key: "skirting" | "cornice",
    title: string
  ) => {
    const line = m[key];
    const perim = floorCeilingPerimeterM(m);
    return (
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <input
            type="checkbox"
            checked={!!line.enabled}
            onChange={(e) =>
              update(m.id, {
                [key]: { ...line, enabled: e.target.checked },
              } as Partial<FloorCeilingModule>)
            }
          />
          {title}
        </label>
        {line.enabled && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">โหมดความยาว</Label>
              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                value={line.mode}
                onChange={(e) =>
                  update(m.id, {
                    [key]: {
                      ...line,
                      mode: e.target.value as PerimeterTrimLine["mode"],
                    },
                  } as Partial<FloorCeilingModule>)
                }
              >
                <option value="perimeter">
                  รอบรูป ({perim.toFixed(2)} ม.)
                </option>
                <option value="manual">กรอกเมตรเอง</option>
              </select>
            </div>
            {line.mode === "manual" && (
              <div className="space-y-1">
                <Label className="text-[10px] text-slate-500">
                  ความยาว (ม.)
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={line.length_m}
                  onChange={(e) =>
                    update(m.id, {
                      [key]: { ...line, length_m: e.target.value },
                    } as Partial<FloorCeilingModule>)
                  }
                  className="h-9 border-slate-700 bg-slate-950"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">วัสดุ</Label>
              <MasterSelect
                items={masterOpts(materials)}
                value={line.mat_id}
                onChange={(id: string) =>
                  update(m.id, {
                    [key]: { ...line, mat_id: id },
                  } as Partial<FloorCeilingModule>)
                }
                placeholder="วัสดุ"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">ค่าแรง</Label>
              <MasterSelect
                items={masterOpts(labors)}
                value={line.lab_id}
                onChange={(id: string) =>
                  update(m.id, {
                    [key]: { ...line, lab_id: id },
                  } as Partial<FloorCeilingModule>)
                }
                placeholder="ค่าแรง"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">เผื่อ</Label>
              <Input
                type="number"
                step="0.01"
                value={line.waste}
                onChange={(e) =>
                  update(m.id, {
                    [key]: { ...line, waste: e.target.value },
                  } as Partial<FloorCeilingModule>)
                }
                className="h-9 border-slate-700 bg-slate-950"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-xs text-slate-500">
              <Link href={base} className="hover:text-sky-400">
                สถาปัตยกรรม
              </Link>{" "}
              / พื้น & ฝ้า
            </p>
            <h1 className="text-lg font-semibold text-white">
              พื้น & ฝ้าเพดาน
            </h1>
            <p className="text-xs text-slate-400">
              แยกห้อง · ชั้น · ดึงโครงสร้างหลายชิ้น · บัว · โครงฝ้า
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="border border-slate-700 bg-slate-900"
              onClick={() => setMods((prev) => [...prev, emptyMod()])}
            >
              + เพิ่มห้อง
            </Button>
            <Button
              size="sm"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
              <span className="ml-1 hidden text-[10px] opacity-70 sm:inline">
                Ctrl+S
              </span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        {message && (
          <p className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
            {message}
          </p>
        )}

        {/* KPI */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "ห้อง / โซน",
              value: String(kpi.rooms),
              hint: "รายการ",
              accent:
                "from-orange-500/20 to-orange-500/5 border-orange-500/30",
              valueClass: "text-orange-200",
              dot: "bg-orange-400",
            },
            {
              label: "พื้นที่รวม",
              value: kpi.area.toFixed(2),
              hint: "ตร.ม.",
              accent: "from-sky-500/20 to-sky-500/5 border-sky-500/30",
              valueClass: "text-sky-200",
              dot: "bg-sky-400",
            },
            {
              label: "พื้น (รวมเผื่อ)",
              value: kpi.floor.toFixed(2),
              hint: "ตร.ม.",
              accent:
                "from-emerald-500/20 to-emerald-500/5 border-emerald-500/30",
              valueClass: "text-emerald-300",
              dot: "bg-emerald-400",
            },
            {
              label: "ฝ้า (รวมเผื่อ)",
              value: kpi.ceiling.toFixed(2),
              hint: "ตร.ม.",
              accent:
                "from-violet-500/20 to-violet-500/5 border-violet-500/30",
              valueClass: "text-violet-200",
              dot: "bg-violet-400",
            },
          ].map((k) => (
            <div
              key={k.label}
              className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br px-4 py-3.5 ${k.accent}`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${k.dot}`} />
                <p className="text-[11px] font-medium tracking-wide text-slate-400">
                  {k.label}
                </p>
              </div>
              <p
                className={`mt-1.5 text-xl font-semibold tabular-nums tracking-tight ${k.valueClass}`}
              >
                {k.value}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">{k.hint}</p>
            </div>
          ))}
        </div>

        {(kpi.skirting > 0 || kpi.cornice > 0 || kpi.frame > 0) && (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3">
              <p className="text-[11px] text-slate-500">บัวพื้น</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-amber-300">
                {kpi.skirting.toFixed(2)} ม.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3">
              <p className="text-[11px] text-slate-500">บัวฝ้า</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-violet-300">
                {kpi.cornice.toFixed(2)} ม.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3">
              <p className="text-[11px] text-slate-500">โครงฝ้า</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-orange-300">
                {kpi.frame.toFixed(2)}
              </p>
            </div>
          </div>
        )}

        <div className="flex w-fit rounded-xl border border-slate-800 bg-slate-900 p-1">
          {(
            [
              ["list", "รายการห้อง"],
              ["summary", "สรุป"],
            ] as const
          ).map(([k, lab]) => (
            <button
              key={k}
              type="button"
              onClick={() => setViewTab(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                viewTab === k
                  ? "bg-sky-600 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {lab}
            </button>
          ))}
        </div>

        {viewTab === "list" && (
          <div className="space-y-3">
            {slabs.length === 0 && (
              <p className="text-xs text-amber-400/90">
                ยังไม่พบชิ้นงานพื้นจากโครงสร้าง — ใช้โหมดกรอกกว้าง×ยาวได้ตามปกติ
              </p>
            )}

            {mods.map((m) => {
              const q = floorCeilingQtys(m);
              const lockedDims = m.area_source === "structure";
              const roomPreset = (
                ROOM_TYPE_PRESETS as readonly string[]
              ).includes(m.room_type)
                ? m.room_type
                : "อื่น ๆ";

              return (
                <div
                  key={m.id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 px-4 py-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Input
                          value={m.name}
                          onChange={(e) =>
                            update(m.id, { name: e.target.value })
                          }
                          className="h-8 max-w-[200px] border-slate-700 bg-slate-950 text-sm"
                          placeholder="ชื่อห้อง"
                        />
                        <select
                          className="h-8 rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                          value={roomPreset}
                          onChange={(e) => {
                            const v = e.target.value;
                            update(m.id, { room_type: v });
                          }}
                        >
                          {ROOM_TYPE_PRESETS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        พื้นที่{" "}
                        <span className="tabular-nums text-slate-300">
                          {q.area.toFixed(2)} ตร.ม.
                        </span>
                        {q.floor > 0 && (
                          <span className="ml-2 text-emerald-400">
                            พื้น ≈ {q.floor.toFixed(2)}
                          </span>
                        )}
                        {q.ceiling > 0 && (
                          <span className="ml-2 text-sky-400">
                            ฝ้า ≈ {q.ceiling.toFixed(2)}
                          </span>
                        )}
                        {q.skirting > 0 && (
                          <span className="ml-2 text-amber-400/90">
                            บัวพื้น ≈ {q.skirting.toFixed(2)} ม.
                          </span>
                        )}
                        {q.cornice > 0 && (
                          <span className="ml-2 text-violet-300">
                            บัวฝ้า ≈ {q.cornice.toFixed(2)} ม.
                          </span>
                        )}
                        {q.frame > 0 && (
                          <span className="ml-2 text-orange-300">
                            โครงฝ้า ≈ {q.frame.toFixed(2)}
                          </span>
                        )}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-400 hover:text-red-300"
                      onClick={() =>
                        setMods((prev) => prev.filter((x) => x.id !== m.id))
                      }
                    >
                      ลบ
                    </Button>
                  </div>

                  <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">ชั้น</Label>
                      <Input
                        value={m.level_name}
                        onChange={(e) =>
                          update(m.id, { level_name: e.target.value })
                        }
                        className="h-9 border-slate-700 bg-slate-950"
                        placeholder="เช่น ชั้นที่ 1"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        ประเภท
                      </Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                        value={m.kind}
                        onChange={(e) =>
                          update(m.id, {
                            kind: e.target.value as FloorCeilingModule["kind"],
                          })
                        }
                      >
                        <option value="both">พื้น + ฝ้า</option>
                        <option value="floor">เฉพาะพื้น</option>
                        <option value="ceiling">เฉพาะฝ้า</option>
                      </select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[10px] text-slate-500">
                        แหล่งพื้นที่
                      </Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                        value={m.area_source}
                        onChange={(e) =>
                          update(m.id, {
                            area_source: e.target
                              .value as FloorCeilingModule["area_source"],
                          })
                        }
                      >
                        <option value="manual">กรอกกว้าง × ยาวเอง</option>
                        <option value="structure">จากโครงสร้าง (ล็อก)</option>
                        <option value="structure_edit">
                          จากโครงสร้าง แล้วแก้ได้
                        </option>
                      </select>
                    </div>

                    {(m.area_source === "structure" ||
                      m.area_source === "structure_edit") && (
                      <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                        <Label className="text-[10px] text-slate-500">
                          เลือกชิ้นงานโครงสร้าง (หลายรายการได้ · แสดงชื่อ)
                        </Label>
                        {slabs.length === 0 ? (
                          <p className="text-[10px] text-amber-500/90">
                            ไม่มีชิ้นงาน — สร้างพื้นในหมวดโครงสร้างก่อน
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {slabs.map((s) => {
                              const on = (m.structure_ref_ids || []).includes(
                                s.id
                              );
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => toggleSlab(m.id, s.id)}
                                  className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                                    on
                                      ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                                      : "border-slate-700 text-slate-400 hover:border-slate-600"
                                  }`}
                                >
                                  <span className="font-medium">{s.name}</span>
                                  {s.level_name && (
                                    <span className="ml-1 text-slate-500">
                                      · {s.level_name}
                                    </span>
                                  )}
                                  {s.area_m2 > 0 && (
                                    <span className="mt-0.5 block text-[10px] tabular-nums opacity-70">
                                      {s.width_m > 0 && s.length_m > 0
                                        ? `${s.width_m}×${s.length_m} · `
                                        : ""}
                                      {s.area_m2.toFixed(2)} ตร.ม.
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {(toNum(m.orig_area_m2) > 0 ||
                          toNum(m.orig_width_m) > 0) && (
                          <p className="text-[10px] text-slate-500">
                            ค่าเดิมจากโครงสร้าง:{" "}
                            {toNum(m.orig_width_m) > 0 &&
                              toNum(m.orig_length_m) > 0 && (
                                <span className="tabular-nums text-slate-400">
                                  {m.orig_width_m}×{m.orig_length_m} ม. ·{" "}
                                </span>
                              )}
                            <span className="tabular-nums text-slate-400">
                              {toNum(m.orig_area_m2).toFixed(2)} ตร.ม.
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        กว้าง (ม.)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={m.width_m}
                        disabled={lockedDims}
                        onChange={(e) =>
                          update(m.id, { width_m: e.target.value })
                        }
                        className="h-9 border-slate-700 bg-slate-950 disabled:opacity-50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        ยาว (ม.)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={m.length_m}
                        disabled={lockedDims}
                        onChange={(e) =>
                          update(m.id, { length_m: e.target.value })
                        }
                        className="h-9 border-slate-700 bg-slate-950 disabled:opacity-50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        จำนวนชุด
                      </Label>
                      <Input
                        type="number"
                        step="1"
                        min={1}
                        value={m.qty_sets}
                        disabled={lockedDims}
                        onChange={(e) =>
                          update(m.id, { qty_sets: e.target.value })
                        }
                        className="h-9 border-slate-700 bg-slate-950 disabled:opacity-50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        พื้นที่ (ตร.ม.)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={m.area_m2}
                        disabled={lockedDims}
                        onChange={(e) =>
                          update(m.id, {
                            area_m2: e.target.value,
                            width_m: "",
                            length_m: "",
                          })
                        }
                        className="h-9 border-slate-700 bg-slate-950 disabled:opacity-50"
                      />
                      {toNum(m.width_m) > 0 && toNum(m.length_m) > 0 && (
                        <p className="text-[10px] text-slate-600">
                          จากมิติ = {floorCeilingAreaM2(m).toFixed(2)} ตร.ม.
                        </p>
                      )}
                    </div>

                    {(m.kind === "floor" || m.kind === "both") && (
                      <>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            วัสดุปูพื้น
                          </Label>
                          <MasterSelect
                            items={masterOpts(materials)}
                            value={m.mat_floor_id}
                            onChange={(id: string) =>
                              update(m.id, { mat_floor_id: id })
                            }
                            placeholder="วัสดุปูพื้น"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            ค่าแรงพื้น
                          </Label>
                          <MasterSelect
                            items={masterOpts(labors)}
                            value={m.lab_floor_id}
                            onChange={(id: string) =>
                              update(m.id, { lab_floor_id: id })
                            }
                            placeholder="ค่าแรงพื้น"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            เผื่อพื้น
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={m.waste_floor}
                            onChange={(e) =>
                              update(m.id, { waste_floor: e.target.value })
                            }
                            className="h-9 border-slate-700 bg-slate-950"
                          />
                        </div>
                      </>
                    )}

                    {(m.kind === "ceiling" || m.kind === "both") && (
                      <>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            วัสดุฝ้า
                          </Label>
                          <MasterSelect
                            items={masterOpts(materials)}
                            value={m.mat_ceiling_id}
                            onChange={(id: string) =>
                              update(m.id, { mat_ceiling_id: id })
                            }
                            placeholder="วัสดุฝ้า"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            ค่าแรงฝ้า
                          </Label>
                          <MasterSelect
                            items={masterOpts(labors)}
                            value={m.lab_ceiling_id}
                            onChange={(id: string) =>
                              update(m.id, { lab_ceiling_id: id })
                            }
                            placeholder="ค่าแรงฝ้า"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-slate-500">
                            เผื่อฝ้า
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={m.waste_ceiling}
                            onChange={(e) =>
                              update(m.id, { waste_ceiling: e.target.value })
                            }
                            className="h-9 border-slate-700 bg-slate-950"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-slate-800 px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">
                      งานประกอบ
                    </p>
                    {renderTrim(m, "skirting", "บัวพื้น")}
                    {renderTrim(m, "cornice", "บัวฝ้าเพดาน")}

                    {(m.kind === "ceiling" || m.kind === "both") && (
                      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-200">
                          <input
                            type="checkbox"
                            checked={!!m.ceiling_frame.enabled}
                            onChange={(e) =>
                              update(m.id, {
                                ceiling_frame: {
                                  ...m.ceiling_frame,
                                  enabled: e.target.checked,
                                },
                              })
                            }
                          />
                          โครงฝ้าเพดาน
                        </label>
                        {m.ceiling_frame.enabled && (
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1">
                              <Label className="text-[10px] text-slate-500">
                                โหมด
                              </Label>
                              <select
                                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                                value={m.ceiling_frame.mode}
                                onChange={(e) =>
                                  update(m.id, {
                                    ceiling_frame: {
                                      ...m.ceiling_frame,
                                      mode: e.target
                                        .value as CeilingFrameLine["mode"],
                                    },
                                  })
                                }
                              >
                                <option value="rate">อัตราท่อน ต่อ ตร.ม.</option>
                                <option value="area">ใช้พื้นที่ฝ้า</option>
                              </select>
                            </div>
                            {m.ceiling_frame.mode === "rate" && (
                              <div className="space-y-1">
                                <Label className="text-[10px] text-slate-500">
                                  ท่อน / ตร.ม.
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={m.ceiling_frame.rate_per_m2}
                                  onChange={(e) =>
                                    update(m.id, {
                                      ceiling_frame: {
                                        ...m.ceiling_frame,
                                        rate_per_m2: e.target.value,
                                      },
                                    })
                                  }
                                  className="h-9 border-slate-700 bg-slate-950"
                                />
                              </div>
                            )}
                            <div className="space-y-1">
                              <Label className="text-[10px] text-slate-500">
                                วัสดุ
                              </Label>
                              <MasterSelect
                                items={masterOpts(materials)}
                                value={m.ceiling_frame.mat_id}
                                onChange={(id: string) =>
                                  update(m.id, {
                                    ceiling_frame: {
                                      ...m.ceiling_frame,
                                      mat_id: id,
                                    },
                                  })
                                }
                                placeholder="วัสดุโครง"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] text-slate-500">
                                ค่าแรง
                              </Label>
                              <MasterSelect
                                items={masterOpts(labors)}
                                value={m.ceiling_frame.lab_id}
                                onChange={(id: string) =>
                                  update(m.id, {
                                    ceiling_frame: {
                                      ...m.ceiling_frame,
                                      lab_id: id,
                                    },
                                  })
                                }
                                placeholder="ค่าแรงโครง"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] text-slate-500">
                                เผื่อ
                              </Label>
                              <Input
                                type="number"
                                step="0.01"
                                value={m.ceiling_frame.waste}
                                onChange={(e) =>
                                  update(m.id, {
                                    ceiling_frame: {
                                      ...m.ceiling_frame,
                                      waste: e.target.value,
                                    },
                                  })
                                }
                                className="h-9 border-slate-700 bg-slate-950"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {viewTab === "summary" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900 p-4">
                <p className="text-xs font-medium text-emerald-400">ค่าวัสดุ</p>
                <p className="mt-2 text-xl font-bold tabular-nums tracking-tight text-emerald-200">
                  {fmtMoney(kpi.matAmount)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {kpi.matRows} รายการ
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-slate-900 to-slate-900 p-4">
                <p className="text-xs font-medium text-amber-400">ค่าแรง</p>
                <p className="mt-2 text-xl font-bold tabular-nums tracking-tight text-amber-200">
                  {fmtMoney(kpi.labAmount)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {kpi.labRows} รายการ
                </p>
              </div>
              <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-slate-900 to-slate-900 p-4">
                <p className="text-xs font-medium text-sky-400">รวมวัสดุ+แรง</p>
                <p className="mt-2 text-xl font-bold tabular-nums tracking-tight text-sky-100">
                  {fmtMoney(kpi.totalAmount)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">บาท</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 via-slate-900 to-slate-900 p-4">
                <p className="text-xs font-medium text-slate-300">พื้นที่ฐาน</p>
                <p className="mt-2 text-xl font-bold tabular-nums tracking-tight text-white">
                  {kpi.area.toFixed(2)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {kpi.rooms} ห้อง · พื้น {kpi.floor.toFixed(1)} · ฝ้า{" "}
                  {kpi.ceiling.toFixed(1)}
                </p>
              </div>
            </div>

            {summaryRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-4 py-14 text-center">
                <p className="text-sm text-slate-400">
                  ยังไม่มีรายการวัสดุ/ค่าแรง
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  เลือกวัสดุหรือค่าแรงในแต่ละห้อง และให้มีพื้นที่ &gt; 0 แล้วกลับมาที่สรุป
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg shadow-black/20">
                <div className="border-b border-slate-800 px-4 py-3">
                  <p className="text-sm font-medium text-white">
                    รายการวัสดุและค่าแรง
                  </p>
                  <p className="text-[11px] text-slate-500">
                    รวมทุกห้อง · จัดกลุ่มตามประเภทงาน
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-left text-[11px] text-slate-500">
                        <th className="px-4 py-2.5 font-medium">กลุ่ม</th>
                        <th className="px-3 py-2.5 font-medium">รายการ</th>
                        <th className="px-3 py-2.5 font-medium">ห้อง</th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          จำนวน
                        </th>
                        <th className="px-3 py-2.5 font-medium">หน่วย</th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          ราคา/หน่วย
                        </th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          รวม
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          "พื้น",
                          "ฝ้า",
                          "บัวพื้น",
                          "บัวฝ้า",
                          "โครงฝ้า",
                        ] as const
                      ).map((grp) => {
                        const rows = summaryRows.filter((r) => r.group === grp);
                        if (rows.length === 0) return null;
                        const gMat = rows
                          .filter((r) => r.kind === "material")
                          .reduce((s, r) => s + r.amount, 0);
                        const gLab = rows
                          .filter((r) => r.kind === "labor")
                          .reduce((s, r) => s + r.amount, 0);
                        return (
                          <Fragment key={grp}>
                            <tr className="border-b border-slate-800 bg-slate-800/40">
                              <td
                                colSpan={7}
                                className="px-4 py-2 text-xs font-semibold text-sky-100"
                              >
                                {grp}
                              </td>
                            </tr>
                            {rows.map((r) => (
                              <tr
                                key={r.key}
                                className="border-b border-slate-800/50 hover:bg-slate-800/25"
                              >
                                <td className="px-4 py-2 text-[11px] text-slate-500">
                                  {r.kind === "material" ? "วัสดุ" : "แรง"}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="text-slate-100">
                                    {r.itemName}
                                  </div>
                                  {r.code && (
                                    <div className="text-[11px] text-slate-500">
                                      {r.code}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-xs text-slate-400">
                                  {r.room}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-slate-200">
                                  {r.qty.toLocaleString("th-TH", {
                                    maximumFractionDigits: 3,
                                  })}
                                </td>
                                <td className="px-3 py-2 text-slate-400">
                                  {r.unit}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-slate-400">
                                  {fmtMoney(r.unitPrice)}
                                </td>
                                <td className="px-3 py-2 text-right font-medium tabular-nums text-white">
                                  {fmtMoney(r.amount)}
                                </td>
                              </tr>
                            ))}
                            <tr className="border-b border-slate-700 bg-slate-950/40">
                              <td
                                colSpan={6}
                                className="px-4 py-2 text-right text-[11px] text-slate-500"
                              >
                                รวม {grp} (วัสดุ {fmtMoney(gMat)} · แรง{" "}
                                {fmtMoney(gLab)})
                              </td>
                              <td className="px-3 py-2 text-right text-sm font-semibold tabular-nums text-emerald-200">
                                {fmtMoney(gMat + gLab)}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-emerald-600/15">
                        <td
                          colSpan={6}
                          className="px-4 py-3 text-right text-xs font-semibold text-emerald-100"
                        >
                          รวมทั้งหมด
                        </td>
                        <td className="px-3 py-3 text-right text-base font-bold tabular-nums text-white">
                          {fmtMoney(kpi.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {summaryByLevel.map(([level, data]) => (
              <div
                key={level}
                className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/40 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                    <p className="text-sm font-medium text-white">
                      ชั้น: {level}
                    </p>
                    <span className="text-[11px] text-slate-500">
                      {data.mods.length} ห้อง
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] tabular-nums text-slate-400">
                    <span>
                      พื้นที่{" "}
                      <span className="text-slate-200">
                        {data.area.toFixed(2)}
                      </span>
                    </span>
                    <span className="text-emerald-400">
                      พื้น {data.floor.toFixed(2)}
                    </span>
                    <span className="text-violet-300">
                      ฝ้า {data.ceiling.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800/60 text-left text-[11px] text-slate-500">
                        <th className="px-4 py-2.5 font-medium">ห้อง</th>
                        <th className="px-3 py-2.5 font-medium">ประเภท</th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          กว้าง×ยาว
                        </th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          ชุด
                        </th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          พื้นที่
                        </th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          พื้น
                        </th>
                        <th className="px-3 py-2.5 text-right font-medium">
                          ฝ้า
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.mods.map((m) => {
                        const q = floorCeilingQtys(m);
                        const kindLabel =
                          m.kind === "both"
                            ? "พื้น+ฝ้า"
                            : m.kind === "floor"
                              ? "พื้น"
                              : "ฝ้า";
                        return (
                          <tr
                            key={m.id}
                            className="border-b border-slate-800/50 hover:bg-slate-800/30"
                          >
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-slate-100">
                                {m.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {m.room_type}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-400">
                              {kindLabel}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                              {toNum(m.width_m) > 0 && toNum(m.length_m) > 0
                                ? `${toNum(m.width_m).toFixed(2)}×${toNum(m.length_m).toFixed(2)}`
                                : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                              {toNum(m.qty_sets, 1)}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-100">
                              {q.area.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-emerald-300/90">
                              {q.floor > 0 ? q.floor.toFixed(2) : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-violet-300/90">
                              {q.ceiling > 0 ? q.ceiling.toFixed(2) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
