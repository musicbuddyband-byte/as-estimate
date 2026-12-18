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
  emptyStairArchModule,
  normalizeStairArchModule,
  stairArchLandAreaM2,
  stairArchQtys,
  stairArchSlopeLenM,
  toNum,
  type StairArchModule,
  type StairArchWorkLine,
  type StairSurfaceQtyMode,
} from "./arch-types";

type MasterItem = {
  id: string;
  code?: string | null;
  name: string;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
};

/** ชิ้นงานบันไดจากโครงสร้าง (project_stair_inputs + มิติหลัก) */
type StructStair = {
  id: string;
  name: string;
  level_name: string;
  steps: number;
  width_m: number;
  going_m: number;
  riser_m: number;
  flight_qty: number;
  land_width_m: number;
  land_length_m: number;
  land_qty: number;
  land_area_m2: number;
  slope_len_m: number;
};

type Props = { projectId: string; basePath?: string };

const LS_KEY = (pid: string) => `arch_stairs_${pid}`;

export default function ArchStairsClient({ projectId, basePath }: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [mods, setMods] = useState<StairArchModule[]>([]);
  const [structStairs, setStructStairs] = useState<StructStair[]>([]);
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

  const loadStructStairs = async (
    supabase: ReturnType<typeof createClient>
  ) => {
    const { data: inputs } = await supabase
      .from("project_stair_inputs")
      .select(
        "id, name, floor_label, step_qty, step_width, step_going, step_riser, soft_qty, land_width, land_length, land_qty"
      )
      .eq("project_id", projectId)
      .order("updated_at", { ascending: false });

    const opts: StructStair[] = [];
    for (const row of inputs || []) {
      const r = row as Record<string, unknown>;
      const steps = toNum(r.step_qty);
      const width = toNum(r.step_width);
      const going = toNum(r.step_going);
      const riser = toNum(r.step_riser);
      const flights = Math.max(1, toNum(r.soft_qty, 1));
      const lw = toNum(r.land_width);
      const ll = toNum(r.land_length);
      const lq = Math.max(1, toNum(r.land_qty, 1));
      const landArea = lw > 0 && ll > 0 ? lw * ll * lq : 0;
      const oneSlope =
        going > 0 || riser > 0
          ? Math.sqrt(going * going + riser * riser)
          : 0;
      const slope = oneSlope * Math.max(0, steps) * flights;
      opts.push({
        id: String(r.id),
        name: String(r.name || "บันได"),
        level_name: String(r.floor_label || "ไม่ระบุชั้น"),
        steps,
        width_m: width,
        going_m: going,
        riser_m: riser,
        flight_qty: flights,
        land_width_m: lw,
        land_length_m: ll,
        land_qty: lq,
        land_area_m2: landArea,
        slope_len_m: slope,
      });
    }
    setStructStairs(opts);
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

    await loadStructStairs(supabase);

    const { data, error } = await supabase
      .from("project_arch_stairs")
      .select("*")
      .eq("project_id", projectId);

    if (!error && data && data.length > 0) {
      setMods(
        data.map((r: Record<string, unknown>) => {
          const p = (r.payload || {}) as Partial<StairArchModule>;
          return normalizeStairArchModule({
            ...p,
            id: String(r.id),
            name: String(r.name || p.name || "บันได"),
            level_name: String(r.level_name || p.level_name || ""),
            area_source:
              (r.area_source as StairArchModule["area_source"]) ||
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
          const parsed = JSON.parse(raw) as Partial<StairArchModule>[];
          setMods(parsed.map((x) => normalizeStairArchModule(x)));
        } else setMods([emptyStairArchModule()]);
      } catch {
        setMods([emptyStairArchModule()]);
      }
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyStructRefs = (
    m: StairArchModule,
    ids: string[],
    list: StructStair[]
  ): StairArchModule => {
    const selected = list.filter((s) => ids.includes(s.id));
    if (selected.length === 0) {
      return {
        ...m,
        structure_ref_ids: ids,
        structure_ref_id: ids[0] || "",
      };
    }
    // รวมหลายชุด: ขั้น/ช่วง บวกกัน · กว้าง/ลูกนอน/ลูกตั้งใช้ชุดแรก
    const steps = selected.reduce((s, x) => s + x.steps, 0);
    const flights = selected.reduce((s, x) => s + x.flight_qty, 0);
    const landArea = selected.reduce((s, x) => s + x.land_area_m2, 0);
    const slope = selected.reduce((s, x) => s + x.slope_len_m, 0);
    const first = selected[0];
    const next: StairArchModule = {
      ...m,
      structure_ref_ids: ids,
      structure_ref_id: ids[0] || "",
      orig_steps: String(steps),
      orig_width_m: String(first.width_m || ""),
      orig_going_m: String(first.going_m || ""),
      orig_riser_m: String(first.riser_m || ""),
      orig_land_area_m2: landArea > 0 ? landArea.toFixed(2) : "",
      orig_slope_len_m: slope > 0 ? slope.toFixed(2) : "",
    };
    if (m.area_source === "structure" || m.area_source === "structure_edit") {
      next.steps = String(steps || "");
      next.width_m = String(first.width_m || next.width_m);
      next.going_m = String(first.going_m || next.going_m);
      next.riser_m = String(first.riser_m || next.riser_m);
      next.flight_qty = String(flights || 1);
      next.land_width_m =
        selected.length === 1
          ? String(first.land_width_m || "")
          : next.land_width_m;
      next.land_length_m =
        selected.length === 1
          ? String(first.land_length_m || "")
          : next.land_length_m;
      next.land_qty =
        selected.length === 1
          ? String(first.land_qty || 1)
          : String(
              selected.reduce((s, x) => s + x.land_qty, 0) || 1
            );
      // ถ้าหลายชุดและชานไม่รวมมิติ — เก็บ area ใน landing ผ่าน land dims ว่าง + notes
      if (selected.length > 1 && landArea > 0) {
        // ประมาณเป็นสี่เหลี่ยม 1×area เพื่อให้ stairArchLandAreaM2 ใช้ได้
        next.land_width_m = "1";
        next.land_length_m = landArea.toFixed(3);
        next.land_qty = "1";
      }
      if (!next.level_name && first.level_name) {
        next.level_name = first.level_name;
      }
      if (!next.name || next.name === "บันได 1") {
        next.name =
          selected.length === 1
            ? first.name
            : selected.map((s) => s.name).join(" + ");
      }
    }
    return next;
  };

  const update = (id: string, patch: Partial<StairArchModule>) => {
    setMods((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        let next = { ...m, ...patch };
        if (patch.structure_ref_ids) {
          next = applyStructRefs(next, patch.structure_ref_ids, structStairs);
        } else if (
          patch.area_source === "structure" ||
          patch.area_source === "structure_edit"
        ) {
          next = applyStructRefs(
            next,
            next.structure_ref_ids || [],
            structStairs
          );
        }
        return next;
      })
    );
  };

  const updateLine = (
    id: string,
    key: keyof Pick<
      StairArchModule,
      "tread" | "riser" | "landing" | "nosing" | "handrail" | "stringer_trim"
    >,
    patch: Partial<StairArchWorkLine>
  ) => {
    setMods((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        return { ...m, [key]: { ...m[key], ...patch } };
      })
    );
  };

  const toggleStruct = (modId: string, stairId: string) => {
    const m = mods.find((x) => x.id === modId);
    if (!m) return;
    const cur = m.structure_ref_ids || [];
    const nextIds = cur.includes(stairId)
      ? cur.filter((x) => x !== stairId)
      : [...cur, stairId];
    update(modId, { structure_ref_ids: nextIds });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    try {
      await supabase
        .from("project_arch_stairs")
        .delete()
        .eq("project_id", projectId);
      if (mods.length > 0) {
        const rows = mods.map((m) => {
          const q = stairArchQtys(m);
          return {
            id: m.id,
            project_id: projectId,
            name: m.name,
            level_name: m.level_name,
            area_source: m.area_source,
            structure_ref_id:
              m.structure_ref_ids?.[0] || m.structure_ref_id || null,
            area_m2: q.land_m2 || q.slope_m * toNum(m.width_m) || 0,
            payload: m,
          };
        });
        const { error } = await supabase
          .from("project_arch_stairs")
          .insert(rows);
        if (error) throw error;
      }
      localStorage.setItem(LS_KEY(projectId), JSON.stringify(mods));
      setMessage("บันทึกบันไดสถาปัตย์แล้ว");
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
      const q = stairArchQtys(mod);
      const room = mod.name || "บันได";
      const level = (mod.level_name || "").trim() || "ไม่ระบุชั้น";

      if (mod.tread?.enabled) {
        push(room, level, mod.tread.mat_id, "material", "ลูกนอน", q.tread_unit, q.tread);
        push(room, level, mod.tread.lab_id, "labor", "ลูกนอน", q.tread_unit, q.tread);
      }
      if (mod.riser?.enabled) {
        push(room, level, mod.riser.mat_id, "material", "ลูกตั้ง", q.riser_unit, q.riser);
        push(room, level, mod.riser.lab_id, "labor", "ลูกตั้ง", q.riser_unit, q.riser);
      }
      if (mod.landing?.enabled) {
        push(room, level, mod.landing.mat_id, "material", "ผิวชานพัก", "ตร.ม.", q.landing);
        push(room, level, mod.landing.lab_id, "labor", "ผิวชานพัก", "ตร.ม.", q.landing);
      }
      if (mod.nosing?.enabled) {
        push(room, level, mod.nosing.mat_id, "material", "จมูกบันได", "ม.", q.nosing);
        push(room, level, mod.nosing.lab_id, "labor", "จมูกบันได", "ม.", q.nosing);
      }
      if (mod.handrail?.enabled) {
        push(room, level, mod.handrail.mat_id, "material", "ราวบันได", "ม.", q.handrail);
        push(room, level, mod.handrail.lab_id, "labor", "ราวบันได", "ม.", q.handrail);
      }
      if (mod.stringer_trim?.enabled) {
        push(
          room,
          level,
          mod.stringer_trim.mat_id,
          "material",
          "บัวข้างบันได",
          "ม.",
          q.stringer_trim
        );
        push(
          room,
          level,
          mod.stringer_trim.lab_id,
          "labor",
          "บัวข้างบันได",
          "ม.",
          q.stringer_trim
        );
      }
    }
    return Array.from(map.values());
  }, [mods, masterItems]);

  const kpi = useMemo(() => {
    let steps = 0;
    let slope = 0;
    let land = 0;
    let handrail = 0;
    for (const m of mods) {
      const q = stairArchQtys(m);
      steps += q.steps;
      slope += q.slope_m;
      land += q.land_m2;
      handrail += q.handrail;
    }
    let matAmount = 0;
    let labAmount = 0;
    for (const r of summaryRows) {
      if (r.kind === "material") matAmount += r.amount;
      else labAmount += r.amount;
    }
    return {
      items: mods.length,
      steps,
      slope,
      land,
      handrail,
      matAmount,
      labAmount,
      totalAmount: matAmount + labAmount,
    };
  }, [mods, summaryRows]);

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

  const locked = (m: StairArchModule) => m.area_source === "structure";

  const renderWorkLine = (
    m: StairArchModule,
    key: "tread" | "riser" | "landing" | "nosing" | "handrail" | "stringer_trim",
    title: string,
    opts: {
      showQtyMode?: boolean;
      showLength?: boolean;
      autoHint?: string;
      unitHint?: string;
    } = {}
  ) => {
    const line = m[key];
    const q = stairArchQtys(m);
    const qtyMap: Record<string, number> = {
      tread: q.tread,
      riser: q.riser,
      landing: q.landing,
      nosing: q.nosing,
      handrail: q.handrail,
      stringer_trim: q.stringer_trim,
    };
    const unitMap: Record<string, string> = {
      tread: q.tread_unit,
      riser: q.riser_unit,
      landing: "ตร.ม.",
      nosing: "ม.",
      handrail: "ม.",
      stringer_trim: "ม.",
    };
    return (
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-200">
            <input
              type="checkbox"
              checked={!!line.enabled}
              onChange={(e) =>
                updateLine(m.id, key, { enabled: e.target.checked })
              }
            />
            {title}
          </label>
          {line.enabled && (
            <span className="text-[11px] tabular-nums text-emerald-300/90">
              ≈ {qtyMap[key].toLocaleString("th-TH", { maximumFractionDigits: 3 })}{" "}
              {unitMap[key]}
            </span>
          )}
        </div>
        {line.enabled && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {opts.showQtyMode && (
              <div className="space-y-1">
                <Label className="text-[10px] text-slate-500">โหมดปริมาณ</Label>
                <select
                  className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                  value={line.qty_mode || "piece"}
                  onChange={(e) =>
                    updateLine(m.id, key, {
                      qty_mode: e.target.value as StairSurfaceQtyMode,
                    })
                  }
                >
                  <option value="piece">นับชิ้น (จำนวนขั้น)</option>
                  <option value="m2">พื้นที่ ตร.ม.</option>
                </select>
              </div>
            )}
            {opts.showLength && (
              <>
                <label className="flex items-center gap-2 self-end pb-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={line.length_auto !== false}
                    onChange={(e) =>
                      updateLine(m.id, key, { length_auto: e.target.checked })
                    }
                  />
                  คำนวณความยาวอัตโนมัติ
                </label>
                {line.length_auto === false && (
                  <div className="space-y-1">
                    <Label className="text-[10px] text-slate-500">
                      ความยาว (ม.)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={line.length_m || ""}
                      onChange={(e) =>
                        updateLine(m.id, key, { length_m: e.target.value })
                      }
                      className="h-9 border-slate-700 bg-slate-950"
                    />
                  </div>
                )}
                {opts.autoHint && line.length_auto !== false && (
                  <p className="sm:col-span-2 text-[10px] text-slate-500">
                    {opts.autoHint}
                  </p>
                )}
              </>
            )}
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">วัสดุ</Label>
              <MasterSelect
                items={masterOpts(materials)}
                value={line.mat_id}
                onChange={(id: string) => updateLine(m.id, key, { mat_id: id })}
                placeholder="วัสดุ"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] text-slate-500">ค่าแรง</Label>
              <MasterSelect
                items={masterOpts(labors)}
                value={line.lab_id}
                onChange={(id: string) => updateLine(m.id, key, { lab_id: id })}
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
                  updateLine(m.id, key, { waste: e.target.value })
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
              / บันได
            </p>
            <h1 className="text-lg font-semibold text-white">
              บันได (งานสถาปัตย์)
            </h1>
            <p className="text-xs text-slate-400">
              ดึงมิติจากโครงสร้าง · ลูกนอน · ลูกตั้ง · ชานพัก · ราว · จมูก (
              {structStairs.length} ชิ้นงานโครงสร้าง)
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="border border-slate-700 bg-slate-900"
              onClick={() =>
                setMods((prev) => [...prev, emptyStairArchModule()])
              }
            >
              + เพิ่มรายการ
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

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "รายการ",
              value: String(kpi.items),
              hint: "ชิ้นงาน",
            },
            {
              label: "จำนวนขั้นรวม",
              value: kpi.steps.toLocaleString("th-TH"),
              hint: "ขั้น × ช่วง",
            },
            {
              label: "ยาวลาดรวม",
              value: kpi.slope.toFixed(2),
              hint: "ม.",
            },
            {
              label: "มูลค่าโดยประมาณ",
              value: fmtMoney(kpi.totalAmount),
              hint: `วัสดุ ${fmtMoney(kpi.matAmount)} · แรง ${fmtMoney(kpi.labAmount)}`,
            },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950 px-4 py-3"
            >
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                {k.value}
              </p>
              <p className="text-[10px] text-slate-600">{k.hint}</p>
            </div>
          ))}
        </div>

        <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1 w-fit">
          {(
            [
              ["list", "รายการ / กรอก"],
              ["summary", "สรุปปริมาณ"],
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
          <div className="space-y-4">
            {mods.map((m) => {
              const q = stairArchQtys(m);
              const isLocked = locked(m);
              return (
                <div
                  key={m.id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/50 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={m.name}
                        onChange={(e) => update(m.id, { name: e.target.value })}
                        className="h-8 max-w-[200px] border-slate-700 bg-slate-950 text-sm"
                      />
                      <Input
                        value={m.level_name}
                        onChange={(e) =>
                          update(m.id, { level_name: e.target.value })
                        }
                        placeholder="ชั้น"
                        className="h-8 max-w-[180px] border-slate-700 bg-slate-950 text-sm"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] tabular-nums text-slate-400">
                      <span>
                        ขั้น{" "}
                        <span className="text-slate-200">{q.steps}</span>
                      </span>
                      <span>
                        ลาด{" "}
                        <span className="text-slate-200">
                          {q.slope_m.toFixed(2)}
                        </span>{" "}
                        ม.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-400"
                        onClick={() =>
                          setMods((prev) => prev.filter((x) => x.id !== m.id))
                        }
                      >
                        ลบ
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-3 border-b border-slate-800 px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        แหล่งข้อมูล
                      </Label>
                      <select
                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                        value={m.area_source}
                        onChange={(e) =>
                          update(m.id, {
                            area_source: e.target
                              .value as StairArchModule["area_source"],
                          })
                        }
                      >
                        <option value="manual">กรอกเอง</option>
                        <option value="structure">จากโครงสร้าง (ล็อกมิติ)</option>
                        <option value="structure_edit">
                          จากโครงสร้าง แล้วแก้ได้
                        </option>
                      </select>
                    </div>

                    {(m.area_source === "structure" ||
                      m.area_source === "structure_edit") && (
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-[10px] text-slate-500">
                          เลือกบันไดโครงสร้าง (ติ๊กได้หลายชุด)
                        </Label>
                        {structStairs.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            ยังไม่มีบันไดโครงสร้างในโปรเจกต์ — กรอกมิติเองได้
                          </p>
                        ) : (
                          <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto rounded-md border border-slate-800 bg-slate-950/60 p-2">
                            {structStairs.map((s) => {
                              const on = (m.structure_ref_ids || []).includes(
                                s.id
                              );
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => toggleStruct(m.id, s.id)}
                                  className={`rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                                    on
                                      ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                                      : "border-slate-700 text-slate-400 hover:border-slate-500"
                                  }`}
                                >
                                  <div className="font-medium">
                                    {s.level_name} · {s.name}
                                  </div>
                                  <div className="text-slate-500">
                                    {s.steps} ขั้น · กว้าง {s.width_m || "—"} ·
                                    ลาด {s.slope_len_m.toFixed(2)} ม.
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        จำนวนขั้น / ช่วง
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          value={m.steps}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { steps: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="ขั้น"
                        />
                        <Input
                          type="number"
                          value={m.flight_qty}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { flight_qty: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="ช่วง"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        กว้างขั้น (ม.)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={m.width_m}
                        disabled={isLocked}
                        onChange={(e) =>
                          update(m.id, { width_m: e.target.value })
                        }
                        className="h-9 border-slate-700 bg-slate-950"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        ลูกนอน / ลูกตั้ง (ม.)
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          value={m.going_m}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { going_m: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="นอน"
                        />
                        <Input
                          type="number"
                          step="0.01"
                          value={m.riser_m}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { riser_m: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="ตั้ง"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-slate-500">
                        ชานพัก กว้าง × ยาว × ชุด
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          value={m.land_width_m}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { land_width_m: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="กว้าง"
                        />
                        <Input
                          type="number"
                          step="0.01"
                          value={m.land_length_m}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { land_length_m: e.target.value })
                          }
                          className="h-9 border-slate-700 bg-slate-950"
                          placeholder="ยาว"
                        />
                        <Input
                          type="number"
                          value={m.land_qty}
                          disabled={isLocked}
                          onChange={(e) =>
                            update(m.id, { land_qty: e.target.value })
                          }
                          className="h-9 w-16 border-slate-700 bg-slate-950"
                          placeholder="ชุด"
                        />
                      </div>
                      <p className="text-[10px] text-slate-600">
                        พื้นที่ชาน ≈ {stairArchLandAreaM2(m).toFixed(2)} ตร.ม. ·
                        ลาด ≈ {stairArchSlopeLenM(m).toFixed(2)} ม.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">
                      งานผิว / ประกอบ
                    </p>
                    {renderWorkLine(m, "tread", "ลูกนอน (ผิวขั้น)", {
                      showQtyMode: true,
                    })}
                    {renderWorkLine(m, "riser", "ลูกตั้ง", {
                      showQtyMode: true,
                    })}
                    {renderWorkLine(m, "landing", "ผิวชานพัก")}
                    {renderWorkLine(m, "nosing", "จมูกบันได", {
                      showLength: true,
                      autoHint: `อัตโนมัติ = จำนวนขั้น × กว้างขั้น = ${(
                        q.steps * toNum(m.width_m)
                      ).toFixed(2)} ม.`,
                    })}
                    {renderWorkLine(m, "handrail", "ราวบันได", {
                      showLength: true,
                      autoHint: `อัตโนมัติ ≈ ยาวลาด + ขอบชาน = ${q.handrail > 0 && m.handrail.length_auto !== false ? (q.handrail / Math.max(1, toNum(m.handrail.waste, 1))).toFixed(2) : stairArchSlopeLenM(m).toFixed(2)} ม. (ก่อนเผื่อ)`,
                    })}
                    {renderWorkLine(m, "stringer_trim", "บัว / ตกแต่งข้างบันได", {
                      showLength: true,
                      autoHint: `อัตโนมัติ ≈ 2 × ยาวลาด (สองข้าง) = ${(
                        stairArchSlopeLenM(m) * 2
                      ).toFixed(2)} ม.`,
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {viewTab === "summary" && (
          <div className="space-y-4">
            {summaryRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-4 py-14 text-center">
                <p className="text-sm text-slate-400">
                  ยังไม่มีรายการวัสดุ/ค่าแรง
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  เปิดงานและเลือกวัสดุในแต่ละรายการ แล้วกลับมาที่สรุป
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90">
                <div className="border-b border-slate-800 px-4 py-3">
                  <p className="text-sm font-medium text-white">
                    รายการวัสดุและค่าแรง
                  </p>
                  <p className="text-[11px] text-slate-500">
                    รวมทุกชิ้นงาน · จัดกลุ่มตามประเภท
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-left text-[11px] text-slate-500">
                        <th className="px-4 py-2.5 font-medium">กลุ่ม</th>
                        <th className="px-3 py-2.5 font-medium">รายการ</th>
                        <th className="px-3 py-2.5 font-medium">ชิ้นงาน</th>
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
                          "ลูกนอน",
                          "ลูกตั้ง",
                          "ผิวชานพัก",
                          "จมูกบันได",
                          "ราวบันได",
                          "บัวข้างบันได",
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
          </div>
        )}
      </main>
    </div>
  );
}
