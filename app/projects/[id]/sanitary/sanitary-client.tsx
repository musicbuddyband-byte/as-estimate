"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MasterSelect from "@/components/MasterSelect";
import ArchSummaryPanel from "@/components/report/ArchSummaryPanel";
import {
  FIXTURE_PRESETS,
  GROUP_LABEL,
  PIPE_KIND_LABEL,
  ZONE_PACKAGES,
  applyRiserAuto,
  emptyFixture,
  emptyPipeMaterial,
  emptyProjectSettings,
  emptySanitaryState,
  emptyZone,
  rebuildZoneDerived,
  sanitaryProjectQtys,
  toNum,
  uid,
  zoneFromPackage,
  type FixtureKind,
  type PipeSizeInch,
  type SanitaryFixtureLine,
  type SanitaryLevelSetting,
  type SanitaryPipeKind,
  type SanitaryPipeMaterial,
  type SanitaryProjectSettings,
  type SanitaryProjectState,
  type SanitaryZone,
  type ZoneKind,
} from "./sanitary-types";

type MasterItem = {
  id: string;
  code?: string | null;
  name: string;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
};

type Props = { projectId: string; basePath?: string };

type Tab = "zones" | "risers" | "summary";

const LS_KEY = (pid: string) => `sanitary_${pid}`;

const PIPE_SIZES: PipeSizeInch[] = [
  "1/2",
  "3/4",
  "1",
  "1-1/4",
  "1-1/2",
  "2",
  "3",
  "4",
];

const FIXTURE_KIND_OPTIONS = Object.keys(FIXTURE_PRESETS) as FixtureKind[];

function SanitaryClient({ projectId, basePath }: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/sanitary`;
  const archBase = basePath
    ? basePath.replace(/\/sanitary.*/, "")
    : `/projects/${projectId}`;

  const [tab, setTab] = useState<Tab>("zones");
  const [state, setState] = useState<SanitaryProjectState>(emptySanitaryState());
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedZone, setExpandedZone] = useState<string | null>(null);
  const [addLevelName, setAddLevelName] = useState("");
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [savingReport, setSavingReport] = useState(false);

  const materials = useMemo(
    () =>
      masterItems.filter((m) => m.item_type === "material" || !m.item_type),
    [masterItems]
  );
  const labors = useMemo(
    () => masterItems.filter((m) => m.item_type === "labor"),
    [masterItems]
  );

  const masterOpts = (list: MasterItem[]) =>
    list.map((x) => ({
      id: x.id,
      name: x.name,
      code: x.code,
      unit: x.unit,
    }));

  const load = useCallback(async () => {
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
      .select("organization_id")
      .eq("id", projectId)
      .single();

    const orgId = project?.organization_id as string | null | undefined;

    let master: MasterItem[] = [];
    if (orgId) {
      const { data } = await supabase
        .from("master_items")
        .select("id, code, name, unit, unit_price, item_type")
        .eq("is_active", true)
        .eq("scope", "org")
        .eq("organization_id", orgId);
      master = (data as MasterItem[]) || [];
    }
    setMasterItems(master);

    const { data, error } = await supabase
      .from("project_sanitary")
      .select("*")
      .eq("project_id", projectId)
      .maybeSingle();

    if (!error && data?.payload) {
      const raw = data.payload as Partial<SanitaryProjectState>;
      setState({
        settings: {
          ...emptyProjectSettings(),
          ...(raw.settings || {}),
          riser_pipes: {
            ...emptyProjectSettings().riser_pipes,
            ...(raw.settings?.riser_pipes || {}),
          },
          levels: Array.isArray(raw.settings?.levels)
            ? raw.settings!.levels
            : [],
        },
        zones: Array.isArray(raw.zones)
          ? raw.zones.map((z) =>
              rebuildZoneDerived({ ...emptyZone(), ...z, id: z.id || uid() })
            )
          : [],
      });
    } else {
      try {
        const raw = localStorage.getItem(LS_KEY(projectId));
        if (raw) {
          const parsed = JSON.parse(raw) as SanitaryProjectState;
          setState({
            settings: {
              ...emptyProjectSettings(),
              ...(parsed.settings || {}),
            },
            zones: (parsed.zones || []).map((z) =>
              rebuildZoneDerived({ ...emptyZone(), ...z })
            ),
          });
        }
      } catch {
        /* keep empty */
      }
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const setSettings = (patch: Partial<SanitaryProjectSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const updateZone = (id: string, patch: Partial<SanitaryZone>) => {
    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => {
        if (z.id !== id) return z;
        const next = { ...z, ...patch };
        if (
          patch.fixtures ||
          patch.qty_sets !== undefined ||
          patch.kind !== undefined
        ) {
          return rebuildZoneDerived(next);
        }
        return next;
      }),
    }));
  };

  const addZoneFromPackage = (pkgIndex: number, level_name: string) => {
    const pkg = ZONE_PACKAGES[pkgIndex];
    if (!pkg) return;
    const level = level_name.trim() || "ไม่ระบุชั้น";
    const count =
      state.zones.filter((z) => z.kind === pkg.kind && z.level_name === level)
        .length + 1;
    const name =
      pkg.kind === "bathroom"
        ? `ห้องน้ำ ${count}`
        : pkg.kind === "kitchen"
          ? `ห้องครัว ${count}`
          : `${pkg.label} ${count}`;
    const z = zoneFromPackage(pkg, level, name);
    setState((prev) => ({ ...prev, zones: [...prev.zones, z] }));
    setExpandedZone(z.id);
    setMessage(`เพิ่ม「${name}」แล้ว — ระบบประมาณท่อและข้อต่อให้อัตโนมัติ`);
    setTimeout(() => setMessage(null), 3000);
  };

  const removeZone = (id: string) => {
    setState((prev) => ({
      ...prev,
      zones: prev.zones.filter((z) => z.id !== id),
    }));
    if (expandedZone === id) setExpandedZone(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    const payload: SanitaryProjectState = {
      settings: applyRiserAuto(state.settings, state.zones),
      zones: state.zones.map((z) => rebuildZoneDerived(z)),
    };
    try {
      const { error } = await supabase.from("project_sanitary").upsert(
        {
          project_id: projectId,
          payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "project_id" }
      );
      if (error) throw error;
      localStorage.setItem(LS_KEY(projectId), JSON.stringify(payload));
      setState(payload);
      setMessage("บันทึกสุขาภิบาลแล้ว");
    } catch (err: unknown) {
      localStorage.setItem(LS_KEY(projectId), JSON.stringify(payload));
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
  }, [state, saving]);

  // sync level list from zones
  const ensureLevelsFromZones = () => {
    const names = Array.from(
      new Set(
        state.zones.map((z) => (z.level_name || "").trim() || "ไม่ระบุชั้น")
      )
    );
    const existing = new Map(
      state.settings.levels.map((l) => [l.level_name, l])
    );
    const defaultH = state.settings.default_floor_height_m || "3.00";
    const next: SanitaryLevelSetting[] = names.map((level_name) => {
      const prev = existing.get(level_name);
      return (
        prev || {
          level_name,
          height_m: defaultH,
          supply_risers: "1",
          waste_stacks: "1",
          vent_stacks: "1",
        }
      );
    });
    // keep levels that user added manually even without zones
    for (const l of state.settings.levels) {
      if (!names.includes(l.level_name)) next.push(l);
    }
    setSettings({ levels: next });
  };

  const qtyLines = useMemo(
    () => sanitaryProjectQtys(state),
    [state]
  );

  /** แถวสรุปแบบ Report — แยกวัสดุ/ค่าแรง เป็นคนละแถว */
  const summaryRows = useMemo(() => {
    type R = {
      key: string;
      itemName: string;
      code: string;
      group: string;
      unit: string;
      qty: number;
      unitPrice: number;
      amount: number;
      kind: "material" | "labor";
      level: string;
      meta: string;
    };
    const find = (id: string) => masterItems.find((x) => x.id === id);
    const out: R[] = [];
    for (const line of qtyLines) {
      if (!(line.qty > 0)) continue;
      const group = GROUP_LABEL[line.group as keyof typeof GROUP_LABEL] || String(line.group);
      const level = line.level || "ไม่ระบุชั้น";
      const metaParts = [level];
      if ("zone_name" in line && (line as { zone_name?: string }).zone_name) {
        metaParts.push(String((line as { zone_name?: string }).zone_name));
      }
      const meta = metaParts.filter(Boolean).join(" · ");
      const mat = find(line.mat_id);
      const lab = find(line.lab_id);
      if (line.mat_id && mat) {
        const price = Number(mat.unit_price) || 0;
        out.push({
          key: `mat|${line.mat_id}|${group}|${line.unit}|${line.label}|${level}`,
          itemName: mat.name || line.label,
          code: mat.code || "",
          group,
          unit: line.unit || mat.unit || "หน่วย",
          qty: line.qty,
          unitPrice: price,
          amount: line.qty * price,
          kind: "material",
          level,
          meta: `${meta} · ${line.label}`,
        });
      } else if (line.mat_id) {
        out.push({
          key: `mat|${line.mat_id}|${group}|${line.unit}|${line.label}|${level}`,
          itemName: line.label || "วัสดุ",
          code: "",
          group,
          unit: line.unit || "หน่วย",
          qty: line.qty,
          unitPrice: 0,
          amount: 0,
          kind: "material",
          level,
          meta: `${meta} · ${line.label}`,
        });
      }
      if (line.lab_id && lab) {
        const price = Number(lab.unit_price) || 0;
        out.push({
          key: `lab|${line.lab_id}|${group}|${line.unit}|${line.label}|${level}`,
          itemName: lab.name || `ค่าแรง · ${line.label}`,
          code: lab.code || "",
          group,
          unit: line.unit || lab.unit || "หน่วย",
          qty: line.qty,
          unitPrice: price,
          amount: line.qty * price,
          kind: "labor",
          level,
          meta: `${meta} · ${line.label}`,
        });
      } else if (line.lab_id) {
        out.push({
          key: `lab|${line.lab_id}|${group}|${line.unit}|${line.label}|${level}`,
          itemName: `ค่าแรง · ${line.label}`,
          code: "",
          group,
          unit: line.unit || "หน่วย",
          qty: line.qty,
          unitPrice: 0,
          amount: 0,
          kind: "labor",
          level,
          meta: `${meta} · ${line.label}`,
        });
      }
    }
    // รวม key ซ้ำ
    const map = new Map<string, R>();
    for (const r of out) {
      const prev = map.get(r.key);
      if (prev) {
        prev.qty += r.qty;
        prev.amount = prev.qty * prev.unitPrice;
      } else map.set(r.key, { ...r });
    }
    return Array.from(map.values());
  }, [qtyLines, masterItems]);



  const kpi = useMemo(() => {
    let supply = 0;
    let waste = 0;
    let vent = 0;
    let drain = 0;
    let fixtures = 0;
    let fittings = 0;
    let matAmount = 0;
    let labAmount = 0;
    const find = (id: string) => masterItems.find((x) => x.id === id);
    for (const line of qtyLines) {
      if (line.group === "supply_pipe") supply += line.qty;
      if (line.group === "waste_pipe") waste += line.qty;
      if (line.group === "vent_pipe") vent += line.qty;
      if (line.group === "drain_pipe") drain += line.qty;
      if (line.group === "fixture") fixtures += line.qty;
      if (line.group === "fitting") fittings += line.qty;
      const mp = find(line.mat_id);
      const lp = find(line.lab_id);
      if (mp) matAmount += line.qty * (Number(mp.unit_price) || 0);
      if (lp) labAmount += line.qty * (Number(lp.unit_price) || 0);
    }
    return {
      zones: state.zones.length,
      supply,
      waste,
      vent,
      drain,
      fixtures,
      fittings,
      matAmount,
      labAmount,
      total: matAmount + labAmount,
    };
  }, [qtyLines, masterItems, state.zones.length]);

  const levelsSorted = useMemo(() => {
    const set = new Set(
      state.zones.map((z) => (z.level_name || "").trim() || "ไม่ระบุชั้น")
    );
    for (const l of state.settings.levels) set.add(l.level_name);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [state.zones, state.settings.levels]);

  const fmtMoney = (n: number) =>
    n > 0
      ? n.toLocaleString("th-TH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";


  useEffect(() => {
    if (tab !== "summary") return;
    try {
      const raw = localStorage.getItem(`arch_qty_ov_${projectId}_sanitary`);
      if (raw) setQtyOverrides(JSON.parse(raw) as Record<string, string>);
    } catch { /* ignore */ }
  }, [tab, projectId]);

  const setReportQty = (key: string, value: string) => {
    setQtyOverrides((prev) => {
      const next = { ...prev };
      if (value.trim() === "") delete next[key];
      else next[key] = value;
      try {
        localStorage.setItem(
          `arch_qty_ov_${projectId}_sanitary`,
          JSON.stringify(next)
        );
      } catch { /* ignore */ }
      return next;
    });
  };

  const clearAllReportQty = () => {
    setQtyOverrides({});
    try {
      localStorage.removeItem(`arch_qty_ov_${projectId}_sanitary`);
    } catch { /* ignore */ }
  };

  const handleSaveReportToBoq = async () => {
    setSavingReport(true);
    try {
      const supabase = createClient();
      await supabase
        .from("project_boq_entries")
        .delete()
        .eq("project_id", projectId)
        .eq("source", "sanitary");

      const lines = summaryRows
        .map((r) => {
          const ov = qtyOverrides[r.key];
          const qty =
            ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))
              ? Number(ov)
              : r.qty;
          if (!(qty > 0)) return null;
          const price = Number(r.unitPrice) || 0;
          const amount = qty * price;
          return {
            project_id: projectId,
            source: "sanitary",
            major: "sanitary",
            level_name: r.level || "-",
            group_name: "สุขาภิบาล",
            item_id: null as string | null,
            item_code: r.code || null,
            item_name: r.itemName,
            item_type: r.kind,
            unit: r.unit,
            quantity_raw: Number(qty.toFixed(4)),
            quantity_with_waste: Number(qty.toFixed(4)),
            unit_price: price,
            amount_raw: Number(amount.toFixed(2)),
            amount_with_waste: Number(amount.toFixed(2)),
            sort_order: 0,
            calculated_at: new Date().toISOString(),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x != null);

      if (lines.length > 0) {
        const { error } = await supabase
          .from("project_boq_entries")
          .insert(lines);
        if (error) throw error;
      }
      alert(
        `บันทึก BOQ แล้ว ${lines.length} รายการ (สุขาภิบาล) — เปิดหน้า BOQ รวมเพื่อดู`
      );
    } catch (e: unknown) {
      console.error(e);
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message?: string }).message)
          : e instanceof Error
            ? e.message
            : "unknown";
      alert("บันทึก BOQ ไม่สำเร็จ: " + msg);
    } finally {
      setSavingReport(false);
    }
  };


    if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        กำลังโหลดสุขาภิบาล...
      </div>
    );
  }

  const pipeDisplayName = (p: SanitaryPipeMaterial) =>
    (p.label && p.label.trim()) || p.size || "ท่อ";

  /** บล็อกท่อ + ข้อต่อของชนิดนั้น (น้ำดี/เสีย/อากาศ/ทิ้ง) */
  const renderPipeSection = (
    zoneId: string | null,
    kind: SanitaryPipeKind,
    pipes: SanitaryPipeMaterial[],
    onPipesChange: (next: SanitaryPipeMaterial[]) => void,
    fittings: ReturnType<typeof rebuildZoneDerived>["fittings"],
    onFittingsChange: (next: typeof fittings) => void
  ) => {
    const kindFits = fittings.filter((f) => f.pipe_kind === kind);
    return (
      <div className="space-y-3 rounded-xl border border-slate-800/70 bg-gradient-to-b from-slate-900/80 to-slate-950/60 p-3.5 shadow-inner shadow-black/10">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
          <p className="text-xs font-semibold text-sky-100">
            {PIPE_KIND_LABEL[kind]}
          </p>
        </div>

        {/* รายการท่อ */}
        <p className="text-[10px] font-medium text-slate-500">ท่อ</p>
        {pipes.map((p, idx) => (
          <div
            key={`${kind}-pipe-${idx}`}
            className="grid gap-2 rounded-xl border border-slate-800/60 bg-slate-950/50 p-2.5 sm:grid-cols-2 lg:grid-cols-6"
          >
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={p.enabled}
                onChange={(e) => {
                  const next = pipes.map((x, i) =>
                    i === idx ? { ...x, enabled: e.target.checked } : x
                  );
                  onPipesChange(next);
                }}
              />
              ใช้
            </label>
            <div className="space-y-0.5">
              <Label className="text-[10px] text-slate-500">
                ขนาด / ชื่อท่อ
              </Label>
              <Input
                value={p.label != null && p.label !== "" ? p.label : p.size}
                disabled={!p.enabled}
                onChange={(e) => {
                  const v = e.target.value;
                  const next = pipes.map((x, i) =>
                    i === idx ? { ...x, size: v, label: v } : x
                  );
                  onPipesChange(next);
                }}
                placeholder='เช่น 1/2" หรือ PVC ชั้น 8.5'
                className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
              />
            </div>
            <div className="space-y-0.5">
              <Label className="text-[10px] text-slate-500">ยาว (ม.)</Label>
              <Input
                type="number"
                step="0.01"
                disabled={!p.enabled || p.length_auto}
                value={p.length_m}
                onChange={(e) => {
                  const next = pipes.map((x, i) =>
                    i === idx
                      ? { ...x, length_m: e.target.value, length_auto: false }
                      : x
                  );
                  onPipesChange(next);
                }}
                className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-1 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={p.length_auto}
                disabled={!p.enabled}
                onChange={(e) => {
                  const next = pipes.map((x, i) =>
                    i === idx ? { ...x, length_auto: e.target.checked } : x
                  );
                  onPipesChange(next);
                  if (zoneId && e.target.checked) {
                    setState((prev) => ({
                      ...prev,
                      zones: prev.zones.map((z) =>
                        z.id === zoneId
                          ? rebuildZoneDerived({
                              ...z,
                              pipes: { ...z.pipes, [kind]: next },
                            })
                          : z
                      ),
                    }));
                  }
                }}
              />
              auto
            </label>
            <div className="space-y-0.5">
              <Label className="text-[10px] text-slate-500">วัสดุ</Label>
              <MasterSelect
                items={masterOpts(materials)}
                value={p.mat_id}
                onChange={(id: string) => {
                  const next = pipes.map((x, i) =>
                    i === idx ? { ...x, mat_id: id } : x
                  );
                  onPipesChange(next);
                }}
                placeholder="ท่อ"
              />
            </div>
            <div className="flex items-end gap-1">
              <div className="min-w-0 flex-1 space-y-0.5">
                <Label className="text-[10px] text-slate-500">ค่าแรง</Label>
                <MasterSelect
                  items={masterOpts(labors)}
                  value={p.lab_id}
                  onChange={(id: string) => {
                    const next = pipes.map((x, i) =>
                      i === idx ? { ...x, lab_id: id } : x
                    );
                    onPipesChange(next);
                  }}
                  placeholder="แรง"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 shrink-0 text-red-400"
                onClick={() => onPipesChange(pipes.filter((_, i) => i !== idx))}
              >
                ลบ
              </Button>
            </div>
            <div className="space-y-0.5 lg:col-span-1">
              <Label className="text-[10px] text-slate-500">เผื่อ</Label>
              <Input
                type="number"
                step="0.01"
                value={p.waste}
                disabled={!p.enabled}
                onChange={(e) => {
                  const next = pipes.map((x, i) =>
                    i === idx ? { ...x, waste: e.target.value } : x
                  );
                  onPipesChange(next);
                }}
                className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
              />
            </div>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 text-[11px] text-slate-400"
          onClick={() =>
            onPipesChange([
              ...pipes,
              emptyPipeMaterial(kind === "supply" ? "1/2" : kind === "waste" ? "3" : "2", {
                length_auto: false,
              }),
            ])
          }
        >
          + เพิ่มท่อ
        </Button>

        {/* ข้อต่อในชนิดท่อนี้ */}
        <div className="mt-2 space-y-2 border-t border-slate-800/80 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-medium text-slate-500">
              ข้อต่อ · อุปกรณ์ท่อ ({PIPE_KIND_LABEL[kind]})
            </p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-[11px] text-slate-400"
              onClick={() =>
                onFittingsChange([
                  ...fittings,
                  {
                    id: uid(),
                    enabled: true,
                    kind: "other",
                    label: "ข้อต่อใหม่",
                    pipe_kind: kind,
                    size: "",
                    mat_id: "",
                    lab_id: "",
                    qty: "1",
                    qty_auto: false,
                    waste: "1.05",
                  },
                ])
              }
            >
              + เพิ่มข้อต่อ
            </Button>
          </div>
          {kindFits.length === 0 && (
            <p className="text-[10px] text-slate-600">
              ยังไม่มีข้อต่อ — กดเพิ่ม หรือเพิ่มสุขภัณฑ์ให้ระบบประมาณให้
            </p>
          )}
          {kindFits.map((ft) => (
            <div
              key={ft.id}
              className="grid gap-2 rounded-lg border border-slate-800/60 bg-slate-900/40 p-2 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="space-y-0.5 lg:col-span-2">
                <Label className="text-[10px] text-slate-500">ชื่อ</Label>
                <Input
                  value={ft.label}
                  onChange={(e) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id
                          ? { ...x, label: e.target.value, qty_auto: false }
                          : x
                      )
                    )
                  }
                  className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[10px] text-slate-500">ขนาด</Label>
                <Input
                  value={ft.size}
                  onChange={(e) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id
                          ? { ...x, size: e.target.value, qty_auto: false }
                          : x
                      )
                    )
                  }
                  placeholder='1/2"'
                  className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[10px] text-slate-500">จำนวน</Label>
                <Input
                  type="number"
                  value={ft.qty}
                  onChange={(e) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id
                          ? {
                              ...x,
                              qty: e.target.value,
                              qty_auto: false,
                            }
                          : x
                      )
                    )
                  }
                  className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                />
              </div>
              <div className="flex items-end gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-red-400"
                  onClick={() =>
                    onFittingsChange(fittings.filter((x) => x.id !== ft.id))
                  }
                >
                  ลบ
                </Button>
              </div>
              <div className="space-y-0.5">
                <Label className="text-[10px] text-slate-500">วัสดุ</Label>
                <MasterSelect
                  items={masterOpts(materials)}
                  value={ft.mat_id}
                  onChange={(id: string) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id ? { ...x, mat_id: id } : x
                      )
                    )
                  }
                  placeholder="วัสดุ"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[10px] text-slate-500">ค่าแรง</Label>
                <MasterSelect
                  items={masterOpts(labors)}
                  value={ft.lab_id}
                  onChange={(id: string) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id ? { ...x, lab_id: id } : x
                      )
                    )
                  }
                  placeholder="ค่าแรง"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[10px] text-slate-500">เผื่อ</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={ft.waste}
                  onChange={(e) =>
                    onFittingsChange(
                      fittings.map((x) =>
                        x.id === ft.id ? { ...x, waste: e.target.value } : x
                      )
                    )
                  }
                  className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };


  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-xs text-slate-500">
              <Link href={archBase} className="transition hover:text-sky-400">
                โปรเจกต์
              </Link>
              <span className="mx-1.5 text-slate-700">/</span>
              สุขาภิบาล
            </p>
            <h1 className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-lg font-semibold text-transparent">
              งานสุขาภิบาล · ประปา
            </h1>
            <p className="text-xs text-slate-500">
              ห้อง/โซน · ท่อดิ่ง · สุขภัณฑ์ · ข้อต่อ — กรอกน้อย ระบบประมาณให้
            </p>
          </div>
          <Button
            size="sm"
            disabled={saving}
            onClick={() => void handleSave()}
            className="bg-sky-600 shadow-lg shadow-sky-900/30 hover:bg-sky-500"
          >
            {saving ? "กำลังบันทึก..." : "บันทึก"}
            <span className="ml-1 hidden text-[10px] opacity-70 sm:inline">
              Ctrl+S
            </span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {message && (
          <p className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-100 shadow-sm shadow-sky-950/20">
            {message}
          </p>
        )}

        {/* KPI */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "ห้อง / โซน",
              value: String(kpi.zones),
              hint: `${kpi.fixtures.toFixed(0)} ชุดสุขภัณฑ์`,
            },
            {
              label: "ท่อน้ำดี",
              value: `${kpi.supply.toFixed(1)} ม.`,
              hint: `น้ำเสีย ${kpi.waste.toFixed(1)} ม.`,
            },
            {
              label: "อากาศ / น้ำทิ้ง",
              value: `${kpi.vent.toFixed(1)} / ${kpi.drain.toFixed(1)} ม.`,
              hint: `ข้อต่อ ~${kpi.fittings.toFixed(0)} ชิ้น`,
            },
            {
              label: "มูลค่าโดยประมาณ",
              value: fmtMoney(kpi.total),
              hint: `วัสดุ ${fmtMoney(kpi.matAmount)} · แรง ${fmtMoney(kpi.labAmount)}`,
            },
          ].map((k) => (
            <div
              key={k.label}
              className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/70 px-4 py-3.5 shadow-lg shadow-black/20"
            >
              <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-sky-500/10 blur-2xl" />
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                {k.label}
              </p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-white">
                {k.value}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">{k.hint}</p>
            </div>
          ))}
        </div>

        {/* tabs */}
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-2xl border border-slate-800/80 bg-slate-900/80 p-1 shadow-inner">
            {(
              [
                ["zones", "ห้อง / โซน"],
                ["risers", "ท่อดิ่ง / ชั้น"],
                ["summary", "สรุป · ราคา"],
              ] as const
            ).map(([k, lab]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k);
                  if (k === "risers") ensureLevelsFromZones();
                }}
                className={`rounded-xl px-4 py-2 text-xs font-medium transition ${
                  tab === k
                    ? "bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-md shadow-sky-900/40"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                {lab}
              </button>
            ))}
          </div>
        </div>

        {/* ========== ZONES ========== */}
        {tab === "zones" && (
          <div className="space-y-4">
            {/* เพิ่มจากแพ็ก */}
            <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-950 p-5 shadow-xl shadow-black/25">
              <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-sky-500/10 blur-3xl" />
              <div className="relative">
                <p className="text-sm font-semibold tracking-tight text-white">
                  เพิ่มห้องเร็ว
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  เลือกชั้น แล้วกดแพ็ก — ระบบใส่สุขภัณฑ์ ท่อ และข้อต่อประมาณให้
                </p>
                <div className="mt-4 flex flex-wrap items-end gap-2.5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      ชั้น
                    </Label>
                    <Input
                      list="sanitary-levels"
                      value={addLevelName}
                      onChange={(e) => setAddLevelName(e.target.value)}
                      placeholder="เช่น ชั้น 1"
                      className="h-9 w-40 border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                    />
                    <datalist id="sanitary-levels">
                      {levelsSorted.map((l) => (
                        <option key={l} value={l} />
                      ))}
                    </datalist>
                  </div>
                  {ZONE_PACKAGES.filter((pkg) => pkg.kind !== "other").map(
                    (pkg) => (
                      <Button
                        key={pkg.kind}
                        type="button"
                        size="sm"
                        className="h-9 border border-sky-500/20 bg-sky-500/10 text-sky-100 shadow-sm shadow-sky-950/20 hover:bg-sky-500/20 hover:text-white"
                        onClick={() =>
                          addZoneFromPackage(
                            ZONE_PACKAGES.indexOf(pkg),
                            addLevelName || "ชั้น 1"
                          )
                        }
                      >
                        + {pkg.label}
                      </Button>
                    )
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-9 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    onClick={() => {
                      const z = emptyZone({
                        level_name: addLevelName || "ชั้น 1",
                        name: `โซน ${state.zones.length + 1}`,
                        kind: "other",
                      });
                      setState((prev) => ({
                        ...prev,
                        zones: [...prev.zones, z],
                      }));
                      setExpandedZone(z.id);
                    }}
                  >
                    + ว่างเปล่า
                  </Button>
                </div>
              </div>
            </div>

            {state.zones.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-700/70 bg-slate-900/30 px-4 py-14 text-center">
                <p className="text-sm text-slate-400">ยังไม่มีห้อง</p>
                <p className="mt-1 text-xs text-slate-600">
                  กด「+ ห้องน้ำมาตรฐาน」ด้านบนเพื่อเริ่ม
                </p>
              </div>
            )}

            {levelsSorted.map((level) => {
              const zones = state.zones.filter(
                (z) =>
                  ((z.level_name || "").trim() || "ไม่ระบุชั้น") === level
              );
              if (zones.length === 0) return null;
              return (
                <div key={level} className="space-y-3">
                  <div className="flex items-center gap-2.5 px-1 pt-1">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/15 text-[10px] font-bold text-sky-300">
                      {zones.length}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {level}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {zones.length} ห้อง / โซน
                      </p>
                    </div>
                  </div>
                  {zones.map((z) => {
                    const q = rebuildZoneDerived(z);
                    const open = expandedZone === z.id;
                    const supplyM = q.pipes.supply
                      .filter((p) => p.enabled)
                      .reduce((s, p) => s + toNum(p.length_m), 0);
                    const wasteM = q.pipes.waste
                      .filter((p) => p.enabled)
                      .reduce((s, p) => s + toNum(p.length_m), 0);
                    return (
                      <div
                        key={z.id}
                        className={`overflow-hidden rounded-2xl border shadow-lg shadow-black/15 transition ${
                          open
                            ? "border-sky-500/30 bg-slate-900/90"
                            : "border-slate-800/80 bg-slate-900/60 hover:border-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-slate-800/25"
                          onClick={() =>
                            setExpandedZone(open ? null : z.id)
                          }
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold tracking-tight text-slate-50">
                                {z.name}
                              </p>
                              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                                {
                                  ZONE_PACKAGES.find((pkg) => pkg.kind === z.kind)
                                    ?.label || z.kind
                                }
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">
                              สุขภัณฑ์ {z.fixtures.filter((f) => f.enabled).length} รายการ
                              <span className="mx-1.5 text-slate-700">·</span>
                              น้ำดี ~{supplyM.toFixed(1)} ม.
                              <span className="mx-1.5 text-slate-700">·</span>
                              น้ำเสีย ~{wasteM.toFixed(1)} ม.
                            </p>
                          </div>
                          <span
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                              open
                                ? "bg-sky-500/15 text-sky-300"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {open ? "ย่อ" : "ขยาย"}
                          </span>
                        </button>

                        {open && (
                          <div className="space-y-5 border-t border-slate-800/80 bg-slate-950/40 px-4 py-5">
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <div className="space-y-1">
                                <Label className="text-[10px] text-slate-500">
                                  ชื่อ
                                </Label>
                                <Input
                                  value={z.name}
                                  onChange={(e) =>
                                    updateZone(z.id, { name: e.target.value })
                                  }
                                  className="h-9 border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[10px] text-slate-500">
                                  ชั้น
                                </Label>
                                <Input
                                  value={z.level_name}
                                  onChange={(e) =>
                                    updateZone(z.id, {
                                      level_name: e.target.value,
                                    })
                                  }
                                  className="h-9 border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[10px] text-slate-500">
                                  จำนวนชุด
                                </Label>
                                <Input
                                  type="number"
                                  min={1}
                                  value={z.qty_sets}
                                  onChange={(e) =>
                                    updateZone(z.id, {
                                      qty_sets: e.target.value,
                                    })
                                  }
                                  className="h-9 border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                                />
                              </div>
                              <div className="flex items-end">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-red-400"
                                  onClick={() => removeZone(z.id)}
                                >
                                  ลบห้องนี้
                                </Button>
                              </div>
                            </div>

                            {/* fixtures */}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  สุขภัณฑ์
                                </p>
                                <select
                                  className="h-8 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500/40"
                                  defaultValue=""
                                  onChange={(e) => {
                                    const kind = e.target.value as FixtureKind;
                                    if (!kind) return;
                                    updateZone(z.id, {
                                      fixtures: [
                                        ...z.fixtures,
                                        emptyFixture(kind),
                                      ],
                                    });
                                    e.target.value = "";
                                  }}
                                >
                                  <option value="">+ เพิ่มสุขภัณฑ์</option>
                                  {FIXTURE_KIND_OPTIONS.map((k) => (
                                    <option key={k} value={k}>
                                      {FIXTURE_PRESETS[k].label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              {z.fixtures.map((f) => (
                                <div
                                  key={f.id}
                                  className="grid gap-2.5 rounded-xl border border-slate-800/70 bg-slate-950/60 p-3 sm:grid-cols-2 lg:grid-cols-5"
                                >
                                  <label className="flex items-center gap-2 text-xs text-slate-200">
                                    <input
                                      type="checkbox"
                                      checked={f.enabled}
                                      onChange={(e) =>
                                        updateZone(z.id, {
                                          fixtures: z.fixtures.map((x) =>
                                            x.id === f.id
                                              ? {
                                                  ...x,
                                                  enabled: e.target.checked,
                                                }
                                              : x
                                          ),
                                        })
                                      }
                                    />
                                    {f.label}
                                  </label>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      จำนวน
                                    </Label>
                                    <Input
                                      type="number"
                                      value={f.qty}
                                      onChange={(e) =>
                                        updateZone(z.id, {
                                          fixtures: z.fixtures.map((x) =>
                                            x.id === f.id
                                              ? { ...x, qty: e.target.value }
                                              : x
                                          ),
                                        })
                                      }
                                      className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      วัสดุ
                                    </Label>
                                    <MasterSelect
                                      items={masterOpts(materials)}
                                      value={f.mat_id}
                                      onChange={(id: string) =>
                                        updateZone(z.id, {
                                          fixtures: z.fixtures.map((x) =>
                                            x.id === f.id
                                              ? { ...x, mat_id: id }
                                              : x
                                          ),
                                        })
                                      }
                                      placeholder="สุขภัณฑ์"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      ค่าแรง
                                    </Label>
                                    <MasterSelect
                                      items={masterOpts(labors)}
                                      value={f.lab_id}
                                      onChange={(id: string) =>
                                        updateZone(z.id, {
                                          fixtures: z.fixtures.map((x) =>
                                            x.id === f.id
                                              ? { ...x, lab_id: id }
                                              : x
                                          ),
                                        })
                                      }
                                      placeholder="ค่าแรง"
                                    />
                                  </div>
                                  <div className="flex items-end justify-between gap-2">
                                    <div className="space-y-0.5 flex-1">
                                      <Label className="text-[10px] text-slate-500">
                                        เผื่อ
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={f.waste}
                                        onChange={(e) =>
                                          updateZone(z.id, {
                                            fixtures: z.fixtures.map((x) =>
                                              x.id === f.id
                                                ? {
                                                    ...x,
                                                    waste: e.target.value,
                                                  }
                                                : x
                                            ),
                                          })
                                        }
                                        className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="text-red-400"
                                      onClick={() =>
                                        updateZone(z.id, {
                                          fixtures: z.fixtures.filter(
                                            (x) => x.id !== f.id
                                          ),
                                        })
                                      }
                                    >
                                      ลบ
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* pipes + fittings per kind */}
                            <div className="space-y-3 border-t border-slate-800 pt-3">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  ท่อและข้อต่อในห้อง
                                </p>
                                <p className="mt-0.5 text-[10px] text-slate-600">
                                  แนวราบ · แต่ละชนิดมีข้อต่อของตัวเอง · เพิ่ม/ลบ/แก้ชื่อได้
                                </p>
                              </div>
                              {(
                                [
                                  "supply",
                                  "waste",
                                  "vent",
                                  "drain",
                                ] as SanitaryPipeKind[]
                              ).map((kind) => (
                                <Fragment key={`zone-${z.id}-${kind}`}>
                                  {renderPipeSection(
                                    z.id,
                                    kind,
                                    z.pipes[kind],
                                    (next) =>
                                      updateZone(z.id, {
                                        pipes: { ...z.pipes, [kind]: next },
                                      }),
                                    z.fittings?.length ? z.fittings : q.fittings,
                                    (next) =>
                                      updateZone(z.id, { fittings: next })
                                  )}
                                </Fragment>
                              ))}
                            </div>

                            {/* accessories — full CRUD */}
                            <div className="space-y-2 border-t border-slate-800 pt-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  อุปกรณ์ประกอบ
                                </p>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-[11px] text-slate-400"
                                  onClick={() =>
                                    updateZone(z.id, {
                                      accessories: [
                                        ...(z.accessories?.length
                                          ? z.accessories
                                          : q.accessories),
                                        {
                                          id: uid(),
                                          enabled: true,
                                          label: "อุปกรณ์ใหม่",
                                          mat_id: "",
                                          lab_id: "",
                                          qty: "1",
                                          unit: "ชิ้น",
                                          waste: "1.00",
                                          qty_auto: false,
                                        },
                                      ],
                                    })
                                  }
                                >
                                  + เพิ่มอุปกรณ์
                                </Button>
                              </div>
                              {(z.accessories?.length
                                ? z.accessories
                                : q.accessories
                              ).map((a) => (
                                <div
                                  key={a.id}
                                  className="grid gap-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2 sm:grid-cols-2 lg:grid-cols-5"
                                >
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      ชื่อ
                                    </Label>
                                    <Input
                                      value={a.label}
                                      onChange={(e) =>
                                        updateZone(z.id, {
                                          accessories: (
                                            z.accessories?.length
                                              ? z.accessories
                                              : q.accessories
                                          ).map((x) =>
                                            x.id === a.id
                                              ? {
                                                  ...x,
                                                  label: e.target.value,
                                                  qty_auto: false,
                                                }
                                              : x
                                          ),
                                        })
                                      }
                                      className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      จำนวน
                                    </Label>
                                    <Input
                                      type="number"
                                      value={a.qty}
                                      onChange={(e) =>
                                        updateZone(z.id, {
                                          accessories: (
                                            z.accessories?.length
                                              ? z.accessories
                                              : q.accessories
                                          ).map((x) =>
                                            x.id === a.id
                                              ? {
                                                  ...x,
                                                  qty: e.target.value,
                                                  qty_auto: false,
                                                }
                                              : x
                                          ),
                                        })
                                      }
                                      className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      หน่วย
                                    </Label>
                                    <Input
                                      value={a.unit}
                                      onChange={(e) =>
                                        updateZone(z.id, {
                                          accessories: (
                                            z.accessories?.length
                                              ? z.accessories
                                              : q.accessories
                                          ).map((x) =>
                                            x.id === a.id
                                              ? {
                                                  ...x,
                                                  unit: e.target.value,
                                                  qty_auto: false,
                                                }
                                              : x
                                          ),
                                        })
                                      }
                                      className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <Label className="text-[10px] text-slate-500">
                                      วัสดุ
                                    </Label>
                                    <MasterSelect
                                      items={masterOpts(materials)}
                                      value={a.mat_id}
                                      onChange={(id: string) =>
                                        updateZone(z.id, {
                                          accessories: (
                                            z.accessories?.length
                                              ? z.accessories
                                              : q.accessories
                                          ).map((x) =>
                                            x.id === a.id
                                              ? { ...x, mat_id: id }
                                              : x
                                          ),
                                        })
                                      }
                                      placeholder="วัสดุ"
                                    />
                                  </div>
                                  <div className="flex items-end gap-1">
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <Label className="text-[10px] text-slate-500">
                                        ค่าแรง
                                      </Label>
                                      <MasterSelect
                                        items={masterOpts(labors)}
                                        value={a.lab_id}
                                        onChange={(id: string) =>
                                          updateZone(z.id, {
                                            accessories: (
                                              z.accessories?.length
                                                ? z.accessories
                                                : q.accessories
                                            ).map((x) =>
                                              x.id === a.id
                                                ? { ...x, lab_id: id }
                                                : x
                                            ),
                                          })
                                        }
                                        placeholder="ค่าแรง"
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 text-red-400"
                                      onClick={() =>
                                        updateZone(z.id, {
                                          accessories: (
                                            z.accessories?.length
                                              ? z.accessories
                                              : q.accessories
                                          ).filter((x) => x.id !== a.id),
                                        })
                                      }
                                    >
                                      ลบ
                                    </Button>
                                  </div>
                                </div>
                              ))}
                              {(z.accessories?.length
                                ? z.accessories
                                : q.accessories
                              ).length === 0 && (
                                <p className="text-[10px] text-slate-600">
                                  ยังไม่มีอุปกรณ์ — กด「+ เพิ่มอุปกรณ์」หรือเพิ่มสุขภัณฑ์
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* ========== RISERS ========== */}
        {tab === "risers" && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/90 to-slate-950 p-5 shadow-xl shadow-black/20">
              <div className="pointer-events-none absolute -left-8 top-0 h-28 w-28 rounded-full bg-violet-500/10 blur-3xl" />
              <p className="relative text-sm font-semibold text-white">
                ความสูงชั้น / จำนวนสายดิ่ง
              </p>
              <p className="relative mt-1 text-[11px] leading-relaxed text-slate-500">
                ท่อดิ่ง = ความสูงชั้น × จำนวนสาย (น้ำดี / น้ำเสีย / อากาศ)
              </p>
              <div className="mt-3 max-w-xs space-y-1">
                <Label className="text-[10px] text-slate-500">
                  ความสูงชั้นเริ่มต้น (ม.)
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={state.settings.default_floor_height_m}
                  onChange={(e) =>
                    setSettings({ default_floor_height_m: e.target.value })
                  }
                  className="h-9 border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                />
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="border border-slate-700"
                  onClick={ensureLevelsFromZones}
                >
                  ดึงชั้นจากห้องที่มี
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const name = `ชั้น ${state.settings.levels.length + 1}`;
                    setSettings({
                      levels: [
                        ...state.settings.levels,
                        {
                          level_name: name,
                          height_m:
                            state.settings.default_floor_height_m || "3.00",
                          supply_risers: "1",
                          waste_stacks: "1",
                          vent_stacks: "1",
                        },
                      ],
                    });
                  }}
                >
                  + เพิ่มชั้น
                </Button>
              </div>

              <div className="relative mt-5 overflow-x-auto rounded-xl border border-slate-800/70 bg-slate-950/40">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900/80 text-left text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="px-2 py-2">ชั้น</th>
                      <th className="px-2 py-2">สูง (ม.)</th>
                      <th className="px-2 py-2">สายน้ำดี</th>
                      <th className="px-2 py-2">stack น้ำเสีย</th>
                      <th className="px-2 py-2">stack อากาศ</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {state.settings.levels.map((lv, idx) => (
                      <tr
                        key={lv.level_name + idx}
                        className="border-b border-slate-800/50"
                      >
                        <td className="px-2 py-1.5">
                          <Input
                            value={lv.level_name}
                            onChange={(e) => {
                              const levels = state.settings.levels.map(
                                (x, i) =>
                                  i === idx
                                    ? { ...x, level_name: e.target.value }
                                    : x
                              );
                              setSettings({ levels });
                            }}
                            className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                          />
                        </td>
                        {(
                          [
                            "height_m",
                            "supply_risers",
                            "waste_stacks",
                            "vent_stacks",
                          ] as const
                        ).map((field) => (
                          <td key={field} className="px-2 py-1.5">
                            <Input
                              type="number"
                              step="0.01"
                              value={lv[field]}
                              onChange={(e) => {
                                const levels = state.settings.levels.map(
                                  (x, i) =>
                                    i === idx
                                      ? { ...x, [field]: e.target.value }
                                      : x
                                );
                                setSettings({ levels });
                              }}
                              className="h-8 border-slate-700/80 bg-slate-950/80 text-xs text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
                            />
                          </td>
                        ))}
                        <td className="px-2 py-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-red-400"
                            onClick={() =>
                              setSettings({
                                levels: state.settings.levels.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                          >
                            ลบ
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {state.settings.levels.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-2 py-6 text-center text-slate-600"
                        >
                          กด「ดึงชั้นจากห้องที่มี」หรือเพิ่มชั้นเอง
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900/90 to-slate-950 p-5 shadow-xl shadow-black/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">ท่อดิ่งรวม</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    คำนวณจากตารางชั้นด้านบน · แก้ความยาวเองได้ถ้าปิด auto
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={state.settings.riser_auto}
                    onChange={(e) =>
                      setSettings({ riser_auto: e.target.checked })
                    }
                  />
                  คำนวณความยาวอัตโนมัติ
                </label>
              </div>
              {(() => {
                const s = applyRiserAuto(state.settings, state.zones);
                return (
                  <>
                    {(
                      [
                        ["supply", s.riser_pipes.supply],
                        ["waste", s.riser_pipes.waste],
                        ["vent", s.riser_pipes.vent],
                      ] as const
                    ).map(([kind, pipes]) => (
                      <Fragment key={`riser-${kind}`}>
                        {renderPipeSection(
                          null,
                          kind,
                          pipes,
                          (next) =>
                            setSettings({
                              riser_pipes: {
                                ...state.settings.riser_pipes,
                                [kind]: next,
                              },
                              riser_auto: false,
                            }),
                          [],
                          () => {}
                        )}
                      </Fragment>
                    ))}
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* ========== SUMMARY ========== */}
        {tab === "summary" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 px-4 py-3 text-xs text-sky-100/90">
              รายการที่มีวัสดุหรือค่าแรงใน Master — กด「บันทึกไปยัง BOQ」เพื่อส่งเข้า
              <span className="font-medium text-white"> หมวดสุขาภิบาล</span> ใน BOQ รวม
              (บันทึกหน้านี้ก่อนทุกครั้ง)
            </div>
          <ArchSummaryPanel
            title="สรุป — สุขาภิบาล"
            description="แก้จำนวนได้ · บันทึกไปยัง BOQ · สไตล์ Report ฐานราก"
            rows={summaryRows.map((r) => ({
              key: r.key,
              item_name: r.itemName,
              item_code: r.code,
              group: r.group,
              unit: r.unit,
              quantity: r.qty,
              unit_price: r.unitPrice,
              amount: r.amount,
              item_type: r.kind,
              meta: r.meta,
            }))}
            emptyText="ยังไม่มีปริมาณ — เพิ่มห้อง/โซนและเลือก Master ก่อน"
            onReload={() => void load()}
            qtyOverrides={qtyOverrides}
            onQtyChange={(row: { key: string }, value: string) =>
              setReportQty(row.key, value)
            }
            onClearOverrides={clearAllReportQty}
            onSaveToBoq={handleSaveReportToBoq}
            saving={savingReport}
          />
          </div>
        )}
      </main>
    </div>
  );
}

export default SanitaryClient;
export { SanitaryClient };
