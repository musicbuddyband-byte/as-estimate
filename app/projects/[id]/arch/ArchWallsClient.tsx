"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MasterSelect from "@/components/MasterSelect";
import {
  DEFAULT_LINTEL_SIDE_OPTS,
  DEFAULT_OPENING_PARTS,
  DEFAULT_PERIMETER_OPTS,
  DEFAULT_WINDOW_PERIMETER_OPTS,
  WALL_FINISH_GROUP_OPTIONS,
  WALL_QTY_BASE_OPTIONS,
  emptyWallPanel,
  openingAreaM2,
  openingLintelLengthM,
  openingLintelsTotalLengthM,
  resolveLintelOpeningIds,
  selectedDoorsWidthM,
  openingSetQty,
  selectedOpeningsArea,
  toNum,
  uid,
  wallFinishQty,
  wallLintelQty,
  wallGrossArea,
  wallNetArea,
  type LintelOpeningScope,
  type LintelSideOpts,
  type OpeningItem,
  type OpeningKind,
  type PerimeterOpts,
  type PerimeterScope,
  type WallFinishGroup,
  type WallFinishLine,
  type WallLintelKind,
  type WallLintelLine,
  type WallPanel,
  type WallQtyBase,
  type WallSide,
} from "./arch-types";

type MasterItem = {
  id: string;
  code?: string | null;
  name: string;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
};

type Props = { projectId: string; basePath?: string };

const OPEN_KEY = (pid: string) => `arch_openings_${pid}`;
const WALL_KEY = (pid: string) => `arch_walls_${pid}`;

function normalizeOpening(r: Record<string, unknown>): OpeningItem {
  const payload = (r.payload || {}) as Partial<OpeningItem>;
  return {
    id: String(r.id),
    kind: (r.kind as OpeningKind) || payload.kind || "door",
    symbol: String(r.symbol || payload.symbol || ""),
    name: String(r.name || payload.name || ""),
    zone: String(r.zone || payload.zone || ""),
    level_name: String(r.level_name || payload.level_name || ""),
    width_m: String(r.width_m ?? payload.width_m ?? ""),
    height_m: String(r.height_m ?? payload.height_m ?? ""),
    qty: String(r.qty ?? payload.qty ?? "1"),
    qty_auto: payload.qty_auto !== false,
    notes: String(payload.notes || ""),
    parts:
      Array.isArray(payload.parts) && payload.parts.length > 0
        ? payload.parts
        : DEFAULT_OPENING_PARTS.map((p) => ({ ...p })),
  };
}

function normalizePanel(raw: Partial<WallPanel> & { id?: string }): WallPanel {
  const base = emptyWallPanel();
  return {
    ...base,
    ...raw,
    id: raw.id || uid(),
    opening_ids: Array.isArray(raw.opening_ids) ? raw.opening_ids : [],
    triangle_height_m: raw.triangle_height_m ?? base.triangle_height_m,
    lintels: Array.isArray(raw.lintels) ? raw.lintels : [],
    finishes:
      Array.isArray(raw.finishes) && raw.finishes.length > 0
        ? raw.finishes
        : base.finishes,
  };
}

export default function ArchWallsClient({ projectId, basePath }: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [panels, setPanels] = useState<WallPanel[]>([]);
  const [openings, setOpenings] = useState<OpeningItem[]>([]);
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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

    const { data: openData, error: openErr } = await supabase
      .from("project_arch_openings")
      .select("*")
      .eq("project_id", projectId);
    if (!openErr && openData && openData.length > 0) {
      setOpenings(
        openData.map((r: Record<string, unknown>) => normalizeOpening(r))
      );
    } else {
      try {
        const raw = localStorage.getItem(OPEN_KEY(projectId));
        if (raw) {
          setOpenings(
            (JSON.parse(raw) as OpeningItem[]).map((o) =>
              normalizeOpening({ ...o, payload: o })
            )
          );
        }
      } catch {
        /* ignore */
      }
    }

    const { data: wallData, error: wallErr } = await supabase
      .from("project_arch_walls")
      .select("*")
      .eq("project_id", projectId);

    if (!wallErr && wallData && wallData.length > 0) {
      const mapped = wallData.map((r: Record<string, unknown>) => {
        const payload = (r.payload || {}) as Partial<WallPanel>;
        return normalizePanel({
          ...payload,
          id: String(r.id),
          name: String(r.name || payload.name || "ผนัง"),
          symbol: String(payload.symbol || "W"),
          level_name: String(r.level_name || payload.level_name || ""),
          zone: String(r.zone || payload.zone || ""),
        });
      });
      setPanels(mapped);
      if (mapped[0]) setExpandedId(mapped[0].id);
    } else {
      try {
        const raw = localStorage.getItem(WALL_KEY(projectId));
        if (raw) {
          const mapped = (JSON.parse(raw) as WallPanel[]).map(normalizePanel);
          setPanels(mapped);
          if (mapped[0]) setExpandedId(mapped[0].id);
        } else {
          const p = emptyWallPanel();
          setPanels([p]);
          setExpandedId(p.id);
        }
      } catch {
        const p = emptyWallPanel();
        setPanels([p]);
        setExpandedId(p.id);
      }
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const updatePanel = (id: string, patch: Partial<WallPanel>) => {
    setPanels((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  };

  const toggleOpening = (panelId: string, openingId: string) => {
    setPanels((prev) =>
      prev.map((p) => {
        if (p.id !== panelId) return p;
        const has = p.opening_ids.includes(openingId);
        return {
          ...p,
          opening_ids: has
            ? p.opening_ids.filter((x) => x !== openingId)
            : [...p.opening_ids, openingId],
        };
      })
    );
  };

  const updateFinish = (
    panelId: string,
    finishId: string,
    patch: Partial<WallFinishLine>
  ) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id !== panelId
          ? p
          : {
              ...p,
              finishes: p.finishes.map((f) =>
                f.id === finishId ? { ...f, ...patch } : f
              ),
            }
      )
    );
  };

  const addFinish = (panelId: string, group: WallFinishGroup) => {
    const labels: Record<WallFinishGroup, string> = {
      masonry: "งานก่อ",
      plaster: "ฉาบ",
      pointing: "จับเซี้ยม",
      paint: "สี / น้ำยา",
      finish: "ตกแต่งผนัง",
      other: "อื่น ๆ",
    };
    const line: WallFinishLine = {
      id: uid(),
      enabled: true,
      group,
      side: group === "plaster" || group === "paint" || group === "finish" ? "int" : "any",
      label: labels[group],
      qty_base:
        group === "pointing"
          ? "opening_perimeter"
          : group === "masonry"
            ? "masonry_net"
            : "custom_m2",
      beam_extra_m: "0.30",
      custom_qty: "",
      multiplier: "1",
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
      perimeter_opts:
        group === "pointing"
          ? { ...DEFAULT_PERIMETER_OPTS }
          : undefined,
      perimeter_scope: group === "pointing" ? "panel" : undefined,
      perimeter_opening_ids: group === "pointing" ? [] : undefined,
    };
    setPanels((prev) =>
      prev.map((p) =>
        p.id === panelId ? { ...p, finishes: [...p.finishes, line] } : p
      )
    );
  };

  const removeFinish = (panelId: string, finishId: string) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id !== panelId
          ? p
          : { ...p, finishes: p.finishes.filter((f) => f.id !== finishId) }
      )
    );
  };


  const updateLintel = (
    panelId: string,
    lintelId: string,
    patch: Partial<WallLintelLine>
  ) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id !== panelId
          ? p
          : {
              ...p,
              lintels: (p.lintels || []).map((l) =>
                l.id === lintelId ? { ...l, ...patch } : l
              ),
            }
      )
    );
  };

  const addLintel = (panelId: string, kind: WallLintelKind) => {
    const labels: Record<WallLintelKind, string> = {
      opening_lintel: "ทับหลังเหนือช่องเปิด",
      horizontal: "เอ็นนอน",
      vertical: "เอ็นตั้ง",
      grid: "โครงตาข่าย (นอน+ตั้ง)",
    };
    const panel = panels.find((x) => x.id === panelId);
    let length_m = "1.00";
    let height_m = panel?.height_m || "2.80";
    let opening_id = "";
    let count = "1";
    const side_opts: LintelSideOpts | undefined =
      kind === "opening_lintel" ? { ...DEFAULT_LINTEL_SIDE_OPTS } : undefined;

    if (kind === "opening_lintel" && panel) {
      const firstId = panel.opening_ids[0];
      if (firstId) {
        const o = openings.find((x) => x.id === firstId);
        if (o) {
          opening_id = o.id;
          length_m = openingLintelLengthM(o, side_opts).toFixed(2);
        }
      }
    }
    if (kind === "horizontal" && panel?.area_mode === "from_dims") {
      length_m = panel.length_m || "4";
    }
    if (kind === "vertical") {
      count = "2";
    }

    const line: WallLintelLine = {
      id: uid(),
      enabled: true,
      kind,
      label: kind === "grid" ? "ตาข่ายกันร้าว" : labels[kind],
      opening_id,
      length_m,
      height_m,
      count,
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
      mesh_unit: kind === "grid" ? "m2" : undefined,
      mesh_m2_per_roll: kind === "grid" ? "50" : undefined,
      side_opts,
    };
    setPanels((prev) =>
      prev.map((p) =>
        p.id === panelId
          ? { ...p, lintels: [...(p.lintels || []), line] }
          : p
      )
    );
  };

  /** สร้างทับหลังจากทุกช่องเปิดที่แผงเลือกไว้ */
  const addLintelsFromOpenings = (panelId: string) => {
    const panel = panels.find((x) => x.id === panelId);
    if (!panel || panel.opening_ids.length === 0) return;
    const existingOpen = new Set(
      (panel.lintels || [])
        .filter((l) => l.kind === "opening_lintel" && l.opening_id)
        .map((l) => l.opening_id)
    );
    const side_opts: LintelSideOpts = { ...DEFAULT_LINTEL_SIDE_OPTS };
    const already = new Set(
      (panel.lintels || [])
        .filter((l) => l.kind === "opening_lintel")
        .flatMap((l) => {
          if (l.opening_ids && l.opening_ids.length) return l.opening_ids;
          return l.opening_id ? [l.opening_id] : [];
        })
    );
    const ids = panel.opening_ids.filter((oid) => !already.has(oid));
    if (ids.length === 0) return;
    const total = openingLintelsTotalLengthM(openings, ids, side_opts);
    const line: WallLintelLine = {
      id: uid(),
      enabled: true,
      kind: "opening_lintel",
      label: "ทับหลังจากช่องที่เลือก",
      opening_id: ids[0] || "",
      opening_ids: ids,
      opening_scope: "selected",
      length_m: total.toFixed(2),
      height_m: "0.10",
      count: "1",
      mat_id: "",
      lab_id: "",
      waste: "1.05",
      notes: "",
      side_opts: { ...side_opts },
    };
    setPanels((prev) =>
      prev.map((p) =>
        p.id === panelId
          ? { ...p, lintels: [...(p.lintels || []), line] }
          : p
      )
    );
  };

  const removeLintel = (panelId: string, lintelId: string) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id !== panelId
          ? p
          : {
              ...p,
              lintels: (p.lintels || []).filter((l) => l.id !== lintelId),
            }
      )
    );
  };

  /** ปริมาณเอ็น/ทับหลัง — ตาข่ายคืนค่าเป็น ตร.ม. ก่อนแปลงม้วน */
  const lintelQty = (l: WallLintelLine, panel: WallPanel) =>
    wallLintelQty(l, panel, openings);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    try {
      await supabase
        .from("project_arch_walls")
        .delete()
        .eq("project_id", projectId);
      if (panels.length > 0) {
        const rows = panels.map((p) => ({
          id: p.id,
          project_id: projectId,
          name: p.name,
          level_name: p.level_name,
          zone: p.zone,
          gross_area_m2: wallGrossArea(p),
          net_area_m2: wallNetArea(p, openings),
          payload: p,
        }));
        const { error } = await supabase
          .from("project_arch_walls")
          .insert(rows);
        if (error) throw error;
      }
      localStorage.setItem(WALL_KEY(projectId), JSON.stringify(panels));
      setMessage("บันทึกผนังแล้ว");
    } catch (err: unknown) {
      localStorage.setItem(WALL_KEY(projectId), JSON.stringify(panels));
      const detail =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : "unknown";
      setMessage(`บันทึก DB ไม่สำเร็จ: ${detail} — เก็บในเครื่องชั่วคราว`);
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
  }, [panels, openings, saving]);

  const summaryRows = useMemo(() => {
    type R = {
      key: string;
      panel: string;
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
    const find = (id: string) => masterItems.find((m) => m.id === id);

    for (const p of panels) {
      for (const f of p.finishes) {
        if (!f.enabled) continue;
        const { qty, unit } = wallFinishQty(f, p, openings);
        if (qty <= 0) continue;
        const push = (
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
            if (!prev.panel.includes(p.symbol)) prev.panel += `, ${p.symbol}`;
          } else {
            map.set(key, {
              key,
              panel: p.symbol || p.name,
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
        push(f.mat_id, "material", f.label, WALL_FINISH_GROUP_OPTIONS.find((g) => g.value === f.group)?.label || f.group, unit, qty);
        push(f.lab_id, "labor", f.label, WALL_FINISH_GROUP_OPTIONS.find((g) => g.value === f.group)?.label || f.group, unit, qty);
      }
      for (const l of p.lintels || []) {
        if (!l.enabled) continue;
        const { qty, unit } = lintelQty(l, p);
        if (qty <= 0) continue;
        const pushL = (itemId: string, kind: "material" | "labor") => {
          if (!itemId) return;
          const m = find(itemId);
          const unitPrice = Number(m?.unit_price) || 0;
          const key = `${kind}|${itemId}|lintel|${unit}`;
          const prev = map.get(key);
          if (prev) {
            prev.qty += qty;
            prev.amount = prev.qty * prev.unitPrice;
            if (!prev.panel.includes(p.symbol)) prev.panel += `, ${p.symbol}`;
          } else {
            map.set(key, {
              key,
              panel: p.symbol || p.name,
              label: l.label,
              group: l.kind === "grid" ? "ตาข่ายกันร้าว" : "เอ็น / ทับหลัง",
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
        pushL(l.mat_id, "material");
        pushL(l.lab_id, "labor");
      }
    }
    return Array.from(map.values());
  }, [panels, openings, masterItems]);

  const kpi = useMemo(() => {
    let gross = 0;
    let net = 0;
    for (const p of panels) {
      gross += wallGrossArea(p);
      net += wallNetArea(p, openings);
    }
    let matAmount = 0;
    let labAmount = 0;
    for (const r of summaryRows) {
      if (r.kind === "material") matAmount += r.amount;
      else labAmount += r.amount;
    }
    return {
      gross,
      net,
      panels: panels.length,
      openings: openings.length,
      matAmount,
      labAmount,
      totalAmount: matAmount + labAmount,
      matRows: summaryRows.filter((r) => r.kind === "material").length,
      labRows: summaryRows.filter((r) => r.kind === "labor").length,
    };
  }, [panels, openings, summaryRows]);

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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-[11px] text-slate-500">
              <Link href={base} className="hover:text-sky-400">
                สถาปัตยกรรม
              </Link>
              <span className="mx-1.5">/</span>
              ผนัง
            </p>
            <h1 className="text-lg font-semibold text-white">งานผนัง</h1>
            <p className="text-xs text-slate-400">
              เลือกช่องเปิดทีละรายการ · ฉาบ/ก่อ/สี คนละพื้นที่ได้
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`${base}/openings`}>ประตู–หน้าต่าง</Link>
            </Button>
            <Button
              size="sm"
              className="bg-sky-600 hover:bg-sky-500"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {message && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-200">
            {message}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "แผงผนัง",
              value: String(kpi.panels),
              hint: "รายการ",
              accent: "from-orange-500/20 to-orange-500/5 border-orange-500/30",
              valueClass: "text-orange-200",
              dot: "bg-orange-400",
            },
            {
              label: "ช่องเปิด",
              value: String(kpi.openings),
              hint: "ในระบบ",
              accent: "from-sky-500/20 to-sky-500/5 border-sky-500/30",
              valueClass: "text-sky-200",
              dot: "bg-sky-400",
            },
            {
              label: "พื้นที่หยาบ",
              value: kpi.gross.toFixed(2),
              hint: "ตร.ม.",
              accent: "from-violet-500/20 to-violet-500/5 border-violet-500/30",
              valueClass: "text-violet-200",
              dot: "bg-violet-400",
            },
            {
              label: "ก่อสุทธิ",
              value: kpi.net.toFixed(2),
              hint: "ตร.ม. · หักช่องเปิด",
              accent: "from-emerald-500/20 to-emerald-500/5 border-emerald-500/30",
              valueClass: "text-emerald-300",
              dot: "bg-emerald-400",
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

        {/* สรุปเงินรวม — แสดงทั้งสองแท็บ */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3.5 backdrop-blur">
            <p className="text-[11px] font-medium text-slate-500">ค่าวัสดุ</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-sky-300">
              {fmtMoney(kpi.matAmount)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-600">
              {kpi.matRows} รายการ
            </p>
          </div>
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-4 py-3.5 backdrop-blur">
            <p className="text-[11px] font-medium text-slate-500">ค่าแรง</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-amber-300">
              {fmtMoney(kpi.labAmount)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-600">
              {kpi.labRows} รายการ
            </p>
          </div>
          <div className="rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-500/15 to-slate-900 px-4 py-3.5">
            <p className="text-[11px] font-medium text-sky-400/90">รวมทั้งสิ้น</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {fmtMoney(kpi.totalAmount)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              วัสดุ + ค่าแรง
            </p>
          </div>
        </div>

        <div className="flex w-fit rounded-xl border border-slate-800 bg-slate-900 p-1">
          {(
            [
              ["list", "รายการแผง"],
              ["summary", "สรุปวัสดุ"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setViewTab(key)}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                viewTab === key
                  ? "bg-sky-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {viewTab === "list" && (
          <>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  const p = emptyWallPanel();
                  p.symbol = `W${panels.length + 1}`;
                  setPanels((prev) => [...prev, p]);
                  setExpandedId(p.id);
                }}
              >
                + เพิ่มแผงผนัง
              </Button>
            </div>

            <div className="space-y-3">
              {panels.map((p) => {
                const open = expandedId === p.id;
                const gross = wallGrossArea(p);
                const openArea = selectedOpeningsArea(
                  openings,
                  p.opening_ids || []
                );
                const net = wallNetArea(p, openings);
                return (
                  <div
                    key={p.id}
                    className={`overflow-hidden rounded-2xl border transition ${
                      open
                        ? "border-slate-600 bg-slate-900"
                        : "border-slate-800 bg-slate-900/70"
                    }`}
                  >
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                      onClick={() => setExpandedId(open ? null : p.id)}
                    >
                      <span className="rounded-lg border border-orange-500/40 bg-orange-500/10 px-2.5 py-1 text-xs font-bold text-orange-200">
                        {p.symbol || "W"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          หยาบ {gross.toFixed(2)} − ช่อง {openArea.toFixed(2)} =
                          <span className="text-emerald-400">
                            {" "}
                            สุทธิ {net.toFixed(2)} ตร.ม.
                          </span>
                          {" · "}
                          ผิว {p.finishes.filter((f) => f.enabled).length} · เอ็น{" "}
                          {(p.lintels || []).filter((l) => l.enabled).length}
                        </p>
                      </div>
                      <span className="text-slate-500">{open ? "▾" : "▸"}</span>
                    </button>

                    {open && (
                      <div className="space-y-5 border-t border-slate-800 px-4 py-4">
                        {/* พื้นฐาน */}
                        <section>
                          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            ข้อมูลพื้นฐาน
                          </h3>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1">
                              <Label className="text-[11px] text-slate-400">
                                สัญลักษณ์
                              </Label>
                              <Input
                                value={p.symbol}
                                onChange={(e) =>
                                  updatePanel(p.id, { symbol: e.target.value })
                                }
                                className="border-slate-700 bg-slate-950 font-semibold"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <Label className="text-[11px] text-slate-400">
                                ชื่อ
                              </Label>
                              <Input
                                value={p.name}
                                onChange={(e) =>
                                  updatePanel(p.id, { name: e.target.value })
                                }
                                className="border-slate-700 bg-slate-950"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <Label className="text-[11px] text-slate-400">
                                รูปทรง / โหมดพื้นที่ก่อ
                              </Label>
                              <select
                                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-sm"
                                value={p.area_mode}
                                onChange={(e) =>
                                  updatePanel(p.id, {
                                    area_mode: e.target
                                      .value as WallPanel["area_mode"],
                                  })
                                }
                              >
                                <option value="from_dims">
                                  สี่เหลี่ยม (กว้าง × สูง)
                                </option>
                                <option value="triangle_gable">
                                  จั่ว — สามเหลี่ยมด้านเท่า (ฐาน × สูง ÷ 2)
                                </option>
                                <option value="triangle_lean">
                                  เพิงแหงน — สามเหลี่ยมมุมฉาก (ฐาน × สูง ÷ 2)
                                </option>
                                <option value="rect_plus_gable">
                                  สี่เหลี่ยม + จั่วด้านบน
                                </option>
                                <option value="rect_plus_lean">
                                  สี่เหลี่ยม + เพิงด้านบน
                                </option>
                                <option value="manual">กรอก ตร.ม. ตรง</option>
                              </select>
                            </div>
                            {p.area_mode === "manual" ? (
                              <div className="space-y-1">
                                <Label className="text-[11px] text-slate-400">
                                  พื้นที่ (ตร.ม.)
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={p.area_m2}
                                  onChange={(e) =>
                                    updatePanel(p.id, {
                                      area_m2: e.target.value,
                                    })
                                  }
                                  className="border-slate-700 bg-slate-950"
                                />
                              </div>
                            ) : (
                              <>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-slate-400">
                                    {p.area_mode === "from_dims"
                                      ? "กว้าง / ยาว (ม.)"
                                      : "ฐาน / ความกว้าง (ม.)"}
                                  </Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={p.length_m}
                                    onChange={(e) =>
                                      updatePanel(p.id, {
                                        length_m: e.target.value,
                                      })
                                    }
                                    className="border-slate-700 bg-slate-950"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-slate-400">
                                    {p.area_mode.startsWith("rect_plus")
                                      ? "สูงส่วนตรง (ม.)"
                                      : p.area_mode.startsWith("triangle")
                                        ? "สูงสามเหลี่ยม (ม.)"
                                        : "สูง (ม.)"}
                                  </Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={p.height_m}
                                    onChange={(e) =>
                                      updatePanel(p.id, {
                                        height_m: e.target.value,
                                      })
                                    }
                                    className="border-slate-700 bg-slate-950"
                                  />
                                </div>
                                {p.area_mode.startsWith("rect_plus") && (
                                  <div className="space-y-1">
                                    <Label className="text-[11px] text-slate-400">
                                      สูงสามเหลี่ยมด้านบน (ม.)
                                    </Label>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={p.triangle_height_m || ""}
                                      onChange={(e) =>
                                        updatePanel(p.id, {
                                          triangle_height_m: e.target.value,
                                        })
                                      }
                                      className="border-slate-700 bg-slate-950"
                                    />
                                  </div>
                                )}
                                <div className="space-y-1 sm:col-span-2">
                                  <p className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-500">
                                    {p.area_mode === "triangle_gable" &&
                                      "จั่ว: พื้นที่ = ฐาน × สูง ÷ 2 (สามเหลี่ยมด้านเท่า)"}
                                    {p.area_mode === "triangle_lean" &&
                                      "เพิงแหงน: พื้นที่ = ฐาน × สูง ÷ 2 (สามเหลี่ยมมุมฉาก)"}
                                    {p.area_mode === "rect_plus_gable" &&
                                      "รวม = (กว้าง × สูงตรง) + (กว้าง × สูงจั่ว ÷ 2)"}
                                    {p.area_mode === "rect_plus_lean" &&
                                      "รวม = (กว้าง × สูงตรง) + (กว้าง × สูงเพิง ÷ 2)"}
                                    {p.area_mode === "from_dims" &&
                                      "สี่เหลี่ยม: กว้าง × สูง"}
                                    {" · หยาบ "}
                                    <span className="text-slate-300">
                                      {gross.toFixed(2)} ตร.ม.
                                    </span>
                                  </p>
                                </div>
                              </>
                            )}
                            <div className="space-y-1">
                              <Label className="text-[11px] text-slate-400">
                                ชั้น
                              </Label>
                              <Input
                                value={p.level_name}
                                onChange={(e) =>
                                  updatePanel(p.id, {
                                    level_name: e.target.value,
                                  })
                                }
                                className="border-slate-700 bg-slate-950"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px] text-slate-400">
                                หักเพิ่ม (ตร.ม.)
                              </Label>
                              <Input
                                type="number"
                                step="0.01"
                                value={p.deduct_extra_m2}
                                onChange={(e) =>
                                  updatePanel(p.id, {
                                    deduct_extra_m2: e.target.value,
                                  })
                                }
                                className="border-slate-700 bg-slate-950"
                              />
                            </div>
                          </div>
                        </section>

                        {/* ช่องเปิด */}
                        <section>
                          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            ช่องเปิดที่หักจากก่ออิฐ
                          </h3>
                          {openings.length === 0 ? (
                            <p className="text-xs text-amber-400/90">
                              ยังไม่มีประตู/หน้าต่าง — ไปกรอกที่หน้าประตู–หน้าต่างก่อน
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {openings.map((o) => {
                                const selected = p.opening_ids.includes(o.id);
                                const area = openingAreaM2(o);
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => toggleOpening(p.id, o.id)}
                                    className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                                      selected
                                        ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                                        : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                                    }`}
                                  >
                                    <span className="font-bold">
                                      {o.symbol || "—"}
                                    </span>
                                    <span className="mx-1.5 text-slate-600">
                                      ·
                                    </span>
                                    {o.kind === "door"
                                      ? "ประตู"
                                      : o.kind === "window"
                                        ? "หน้าต่าง"
                                        : "ช่อง"}
                                    <div className="mt-0.5 text-[10px] opacity-80">
                                      {toNum(o.width_m).toFixed(2)}×
                                      {toNum(o.height_m).toFixed(2)} ·{" "}
                                      {openingSetQty(o)} ชุด · {area.toFixed(2)}{" "}
                                      ตร.ม.
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <p className="mt-2 text-[11px] text-slate-600">
                            หักช่องเปิด {openArea.toFixed(2)} ตร.ม. → ก่อสุทธิ{" "}
                            <span className="text-emerald-400">
                              {net.toFixed(2)} ตร.ม.
                            </span>
                          </p>
                        </section>

                        {/* เอ็น / ทับหลัง */}
                        <section>
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                              เอ็น · ทับหลัง
                            </h3>
                            <div className="flex flex-wrap gap-1">
                              <button
                                type="button"
                                onClick={() => addLintelsFromOpenings(p.id)}
                                className="rounded-md border border-sky-700/50 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/20"
                              >
                                + จากช่องเปิดที่เลือก
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const ids = openings
                                    .filter(
                                      (o) =>
                                        (p.opening_ids || []).includes(o.id) &&
                                        o.kind === "door"
                                    )
                                    .map((o) => o.id);
                                  const side_opts = {
                                    ...DEFAULT_LINTEL_SIDE_OPTS,
                                  };
                                  const total = openingLintelsTotalLengthM(
                                    openings,
                                    ids,
                                    side_opts
                                  );
                                  const line: WallLintelLine = {
                                    id: uid(),
                                    enabled: true,
                                    kind: "opening_lintel",
                                    label: "ทับหลังประตู",
                                    opening_id: ids[0] || "",
                                    opening_ids: ids,
                                    opening_scope: "doors",
                                    length_m: total.toFixed(2),
                                    height_m: "0.10",
                                    count: "1",
                                    mat_id: "",
                                    lab_id: "",
                                    waste: "1.05",
                                    notes: "",
                                    side_opts,
                                  };
                                  setPanels((prev) =>
                                    prev.map((x) =>
                                      x.id === p.id
                                        ? {
                                            ...x,
                                            lintels: [
                                              ...(x.lintels || []),
                                              line,
                                            ],
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="rounded-md border border-orange-700/40 bg-orange-500/10 px-2 py-0.5 text-[10px] text-orange-300 hover:bg-orange-500/20"
                              >
                                + ทับหลังประตู
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const ids = openings
                                    .filter(
                                      (o) =>
                                        (p.opening_ids || []).includes(o.id) &&
                                        (o.kind === "window" ||
                                          o.kind === "other")
                                    )
                                    .map((o) => o.id);
                                  const side_opts = {
                                    ...DEFAULT_LINTEL_SIDE_OPTS,
                                  };
                                  const total = openingLintelsTotalLengthM(
                                    openings,
                                    ids,
                                    side_opts
                                  );
                                  const line: WallLintelLine = {
                                    id: uid(),
                                    enabled: true,
                                    kind: "opening_lintel",
                                    label: "ทับหลังหน้าต่าง",
                                    opening_id: ids[0] || "",
                                    opening_ids: ids,
                                    opening_scope: "windows",
                                    length_m: total.toFixed(2),
                                    height_m: "0.10",
                                    count: "1",
                                    mat_id: "",
                                    lab_id: "",
                                    waste: "1.05",
                                    notes: "",
                                    side_opts,
                                  };
                                  setPanels((prev) =>
                                    prev.map((x) =>
                                      x.id === p.id
                                        ? {
                                            ...x,
                                            lintels: [
                                              ...(x.lintels || []),
                                              line,
                                            ],
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="rounded-md border border-amber-700/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300 hover:bg-amber-500/20"
                              >
                                + ทับหลังหน้าต่าง
                              </button>
                              {(
                                [
                                  ["horizontal", "เอ็นนอน"],
                                  ["vertical", "เอ็นตั้ง"],
                                  ["grid", "ตาข่ายกันร้าว"],
                                ] as const
                              ).map(([k, lab]) => (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() => addLintel(p.id, k)}
                                  className="rounded-md border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                                >
                                  + {lab}
                                </button>
                              ))}
                            </div>
                          </div>

                          {(p.lintels || []).length === 0 ? (
                            <p className="text-[11px] text-slate-600">
                              ยังไม่มีรายการ — กด “จากช่องเปิดที่เลือก” เพื่อสร้างทับหลัง D/W
                              อัตโนมัติ หรือเพิ่มเอ็นนอน/ตั้งเอง
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {(p.lintels || []).map((l) => {
                                const qm = lintelQty(l, p);
                                return (
                                  <div
                                    key={l.id}
                                    className={`rounded-xl border p-3 ${
                                      l.enabled
                                        ? "border-slate-700 bg-slate-800/40"
                                        : "border-slate-800 opacity-50"
                                    }`}
                                  >
                                    <div className="mb-2 flex flex-wrap items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={l.enabled}
                                        onChange={(e) =>
                                          updateLintel(p.id, l.id, {
                                            enabled: e.target.checked,
                                          })
                                        }
                                      />
                                      <Input
                                        value={l.label}
                                        onChange={(e) =>
                                          updateLintel(p.id, l.id, {
                                            label: e.target.value,
                                          })
                                        }
                                        className="h-8 max-w-[14rem] border-slate-700 bg-slate-950 text-sm"
                                      />
                                      <select
                                        className="h-8 rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                                        value={l.kind}
                                        onChange={(e) =>
                                          updateLintel(p.id, l.id, {
                                            kind: e.target
                                              .value as WallLintelKind,
                                          })
                                        }
                                      >
                                        <option value="opening_lintel">
                                          ทับหลังช่องเปิด
                                        </option>
                                        <option value="horizontal">
                                          เอ็นนอน
                                        </option>
                                        <option value="vertical">
                                          เอ็นตั้ง
                                        </option>
                                        <option value="grid">ตาข่ายกันร้าว</option>
                                      </select>
                                      <span className="ml-auto text-xs tabular-nums text-amber-300">
                                        ≈ {qm.qty.toFixed(2)} {qm.unit}
                                        {l.kind === "grid" &&
                                          qm.m2 != null &&
                                          l.mesh_unit === "roll" && (
                                            <span className="text-slate-500">
                                              {" "}
                                              ({qm.m2.toFixed(2)} ตร.ม.)
                                            </span>
                                          )}
                                        {l.kind === "grid" &&
                                          qm.rolls != null &&
                                          l.mesh_unit === "m2" && (
                                            <span className="text-slate-500">
                                              {" "}
                                              (≈ {qm.rolls.toFixed(2)} ม้วน)
                                            </span>
                                          )}
                                      </span>
                                      <button
                                        type="button"
                                        className="text-[11px] text-red-400"
                                        onClick={() =>
                                          removeLintel(p.id, l.id)
                                        }
                                      >
                                        ลบ
                                      </button>
                                    </div>
                                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                      {l.kind === "opening_lintel" && (
                                        <>
                                          <div className="sm:col-span-2 lg:col-span-4 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <Label className="text-[10px] text-slate-500">
                                                ขอบเขตช่องเปิด (ทับหลัง)
                                              </Label>
                                              {(
                                                [
                                                  ["panel", "ทุกช่องบนแผง"],
                                                  ["doors", "เฉพาะประตู"],
                                                  ["windows", "เฉพาะหน้าต่าง"],
                                                  ["selected", "เลือกเอง"],
                                                ] as const
                                              ).map(([val, lab]) => {
                                                const cur =
                                                  (l.opening_scope as
                                                    | LintelOpeningScope
                                                    | undefined) || "selected";
                                                return (
                                                  <button
                                                    key={val}
                                                    type="button"
                                                    onClick={() => {
                                                      const scope =
                                                        val as LintelOpeningScope;
                                                      let ids =
                                                        l.opening_ids || [];
                                                      if (scope === "doors") {
                                                        ids = openings
                                                          .filter(
                                                            (o) =>
                                                              (
                                                                p.opening_ids ||
                                                                []
                                                              ).includes(o.id) &&
                                                              o.kind === "door"
                                                          )
                                                          .map((o) => o.id);
                                                      } else if (
                                                        scope === "windows"
                                                      ) {
                                                        ids = openings
                                                          .filter(
                                                            (o) =>
                                                              (
                                                                p.opening_ids ||
                                                                []
                                                              ).includes(o.id) &&
                                                              (o.kind ===
                                                                "window" ||
                                                                o.kind ===
                                                                  "other")
                                                          )
                                                          .map((o) => o.id);
                                                      } else if (
                                                        scope === "panel"
                                                      ) {
                                                        ids = [
                                                          ...(p.opening_ids ||
                                                            []),
                                                        ];
                                                      }
                                                      const total =
                                                        openingLintelsTotalLengthM(
                                                          openings,
                                                          ids,
                                                          l.side_opts ||
                                                            DEFAULT_LINTEL_SIDE_OPTS
                                                        );
                                                      updateLintel(p.id, l.id, {
                                                        opening_scope: scope,
                                                        opening_ids: ids,
                                                        opening_id:
                                                          ids[0] || "",
                                                        length_m:
                                                          total.toFixed(2),
                                                        label:
                                                          scope === "doors"
                                                            ? "ทับหลังประตู"
                                                            : scope ===
                                                                "windows"
                                                              ? "ทับหลังหน้าต่าง"
                                                              : scope ===
                                                                  "panel"
                                                                ? "ทับหลังทุกช่อง"
                                                                : l.label,
                                                      });
                                                    }}
                                                    className={`rounded-md border px-2 py-0.5 text-[10px] transition ${
                                                      (l.opening_scope ||
                                                        "selected") === val
                                                        ? "border-orange-500/50 bg-orange-500/15 text-orange-200"
                                                        : "border-slate-700 text-slate-400 hover:border-slate-600"
                                                    }`}
                                                  >
                                                    {lab}
                                                  </button>
                                                );
                                              })}
                                            </div>

                                            <div>
                                              <Label className="mb-1 block text-[10px] text-slate-500">
                                                เลือกประตู/หน้าต่างจากที่หักก่อบนแผง
                                              </Label>
                                              {(p.opening_ids || []).length ===
                                              0 ? (
                                                <p className="text-[10px] text-amber-500/90">
                                                  ยังไม่ได้เลือกช่องเปิดที่หักก่อ —
                                                  ไปติ๊กที่ส่วน
                                                  &quot;ช่องเปิดที่หักจากก่ออิฐ&quot;
                                                  ก่อน
                                                </p>
                                              ) : (
                                                <div className="flex flex-wrap gap-1.5">
                                                  {openings
                                                    .filter((o) =>
                                                      (
                                                        p.opening_ids || []
                                                      ).includes(o.id)
                                                    )
                                                    .map((o) => {
                                                      const ids =
                                                        resolveLintelOpeningIds(
                                                          p.opening_ids || [],
                                                          openings,
                                                          l
                                                        );
                                                      const on = ids.includes(
                                                        o.id
                                                      );
                                                      return (
                                                        <button
                                                          key={o.id}
                                                          type="button"
                                                          onClick={() => {
                                                            const prev =
                                                              resolveLintelOpeningIds(
                                                                p.opening_ids ||
                                                                  [],
                                                                openings,
                                                                l
                                                              );
                                                            const next = on
                                                              ? prev.filter(
                                                                  (x) =>
                                                                    x !== o.id
                                                                )
                                                              : [
                                                                  ...prev,
                                                                  o.id,
                                                                ];
                                                            const total =
                                                              openingLintelsTotalLengthM(
                                                                openings,
                                                                next,
                                                                l.side_opts ||
                                                                  DEFAULT_LINTEL_SIDE_OPTS
                                                              );
                                                            updateLintel(
                                                              p.id,
                                                              l.id,
                                                              {
                                                                opening_scope:
                                                                  "selected",
                                                                opening_ids:
                                                                  next,
                                                                opening_id:
                                                                  next[0] ||
                                                                  "",
                                                                length_m:
                                                                  total.toFixed(
                                                                    2
                                                                  ),
                                                              }
                                                            );
                                                          }}
                                                          className={`rounded-lg border px-2 py-1 text-left text-[10px] transition ${
                                                            on
                                                              ? "border-orange-500/50 bg-orange-500/15 text-orange-100"
                                                              : "border-slate-700 text-slate-500 hover:border-slate-600"
                                                          }`}
                                                        >
                                                          <span className="font-semibold">
                                                            {o.symbol || "—"}
                                                          </span>
                                                          {" · "}
                                                          {o.kind === "door"
                                                            ? "ประตู"
                                                            : o.kind ===
                                                                "window"
                                                              ? "หน้าต่าง"
                                                              : "ช่อง"}
                                                          <span className="block text-[9px] opacity-70">
                                                            {toNum(
                                                              o.width_m
                                                            ).toFixed(2)}
                                                            ×
                                                            {toNum(
                                                              o.height_m
                                                            ).toFixed(2)}{" "}
                                                            ·{" "}
                                                            {openingSetQty(o)}{" "}
                                                            ชุด
                                                          </span>
                                                        </button>
                                                      );
                                                    })}
                                                </div>
                                              )}
                                              <p className="mt-1.5 text-[10px] tabular-nums text-slate-500">
                                                รวมความยาวทับหลัง ≈{" "}
                                                <span className="text-amber-300">
                                                  {openingLintelsTotalLengthM(
                                                    openings,
                                                    resolveLintelOpeningIds(
                                                      p.opening_ids || [],
                                                      openings,
                                                      l
                                                    ),
                                                    l.side_opts ||
                                                      DEFAULT_LINTEL_SIDE_OPTS
                                                  ).toFixed(2)}{" "}
                                                  ม.
                                                </span>
                                                {" · "}
                                                {
                                                  resolveLintelOpeningIds(
                                                    p.opening_ids || [],
                                                    openings,
                                                    l
                                                  ).length
                                                }{" "}
                                                ช่อง
                                              </p>
                                            </div>
                                          </div>

                                          <div className="sm:col-span-2 lg:col-span-4">
                                            <Label className="mb-1.5 block text-[10px] text-slate-500">
                                              องค์ประกอบความยาวทับหลัง (ต่อ 1 ช่อง)
                                            </Label>
                                            <div className="flex flex-wrap gap-3 rounded-lg border border-slate-700/80 bg-slate-950/60 px-3 py-2">
                                              {(
                                                [
                                                  ["width_top", "กว้างบน"],
                                                  ["width_bottom", "กว้างล่าง"],
                                                  ["height_left", "สูงซ้าย"],
                                                  ["height_right", "สูงขวา"],
                                                ] as const
                                              ).map(([key, lab]) => {
                                                const opts =
                                                  l.side_opts ||
                                                  DEFAULT_LINTEL_SIDE_OPTS;
                                                return (
                                                  <label
                                                    key={key}
                                                    className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300"
                                                  >
                                                    <input
                                                      type="checkbox"
                                                      checked={!!opts[key]}
                                                      onChange={(e) => {
                                                        const next: LintelSideOpts =
                                                          {
                                                            ...opts,
                                                            [key]:
                                                              e.target.checked,
                                                          };
                                                        const ids =
                                                          resolveLintelOpeningIds(
                                                            p.opening_ids || [],
                                                            openings,
                                                            l
                                                          );
                                                        const total =
                                                          openingLintelsTotalLengthM(
                                                            openings,
                                                            ids,
                                                            next
                                                          );
                                                        updateLintel(
                                                          p.id,
                                                          l.id,
                                                          {
                                                            side_opts: next,
                                                            length_m:
                                                              total.toFixed(2),
                                                          }
                                                        );
                                                      }}
                                                    />
                                                    {lab}
                                                  </label>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        </>
                                      )}
                                      {l.kind !== "vertical" && l.kind !== "grid" && (
                                        <div className="space-y-1">
                                          <Label className="text-[10px] text-slate-500">
                                            ความยาว (ม.)
                                            {l.kind === "opening_lintel" && (
                                              <span className="ml-1 text-slate-600">
                                                — อ้างอิงจากช่องที่เลือก
                                              </span>
                                            )}
                                          </Label>
                                          <Input
                                            type="number"
                                            step="0.01"
                                            value={l.length_m}
                                            onChange={(e) =>
                                              updateLintel(p.id, l.id, {
                                                length_m: e.target.value,
                                              })
                                            }
                                            className="h-9 border-slate-700 bg-slate-950"
                                          />
                                        </div>
                                      )}
                                      {l.kind === "horizontal" && (
                                        <div className="sm:col-span-2 lg:col-span-4">
                                          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-700/80 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-300">
                                            <input
                                              type="checkbox"
                                              className="mt-0.5"
                                              checked={!!l.deduct_door_widths}
                                              onChange={(e) =>
                                                updateLintel(p.id, l.id, {
                                                  deduct_door_widths:
                                                    e.target.checked,
                                                })
                                              }
                                            />
                                            <span>
                                              <span className="font-medium text-slate-200">
                                                หักความกว้างประตูบนแผงนี้
                                              </span>
                                              <span className="mt-0.5 block text-[10px] text-slate-500">
                                                (ยาว × จำนวนเส้น) − Σ(กว้างประตู ×
                                                ชุด) แล้วคูณเผื่อ
                                                {l.deduct_door_widths && (
                                                  <>
                                                    {" · หัก "}
                                                    <span className="tabular-nums text-amber-400/90">
                                                      {selectedDoorsWidthM(
                                                        openings,
                                                        p.opening_ids || []
                                                      ).toFixed(2)}{" "}
                                                      ม.
                                                    </span>
                                                    {" จากประตูที่เลือกหักก่อ"}
                                                  </>
                                                )}
                                              </span>
                                            </span>
                                          </label>
                                        </div>
                                      )}
                                      {l.kind === "vertical" && (
                                        <div className="space-y-1">
                                          <Label className="text-[10px] text-slate-500">
                                            ความสูง (ม.)
                                          </Label>
                                          <Input
                                            type="number"
                                            step="0.01"
                                            value={l.height_m}
                                            onChange={(e) =>
                                              updateLintel(p.id, l.id, {
                                                height_m: e.target.value,
                                              })
                                            }
                                            className="h-9 border-slate-700 bg-slate-950"
                                          />
                                        </div>
                                      )}
                                      <div className="space-y-1">
                                        <Label className="text-[10px] text-slate-500">
                                          จำนวนเส้น/ชุด
                                        </Label>
                                        <Input
                                          type="number"
                                          step="1"
                                          min="0"
                                          value={l.count}
                                          onChange={(e) =>
                                            updateLintel(p.id, l.id, {
                                              count: e.target.value,
                                            })
                                          }
                                          className="h-9 border-slate-700 bg-slate-950"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <Label className="text-[10px] text-slate-500">
                                          เผื่อ
                                        </Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={l.waste}
                                          onChange={(e) =>
                                            updateLintel(p.id, l.id, {
                                              waste: e.target.value,
                                            })
                                          }
                                          className="h-9 border-slate-700 bg-slate-950"
                                        />
                                      </div>
                                      {l.kind === "grid" && (
                                        <>
                                          <div className="space-y-1">
                                            <Label className="text-[10px] text-slate-500">
                                              หน่วยตาข่าย
                                            </Label>
                                            <select
                                              className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                                              value={l.mesh_unit || "m2"}
                                              onChange={(e) =>
                                                updateLintel(p.id, l.id, {
                                                  mesh_unit: e.target.value as
                                                    | "m2"
                                                    | "roll",
                                                })
                                              }
                                            >
                                              <option value="m2">ตร.ม.</option>
                                              <option value="roll">ม้วน</option>
                                            </select>
                                          </div>
                                          <div className="space-y-1">
                                            <Label className="text-[10px] text-slate-500">
                                              1 ม้วน = กี่ ตร.ม.
                                            </Label>
                                            <Input
                                              type="number"
                                              step="0.01"
                                              value={l.mesh_m2_per_roll || ""}
                                              onChange={(e) =>
                                                updateLintel(p.id, l.id, {
                                                  mesh_m2_per_roll:
                                                    e.target.value,
                                                })
                                              }
                                              className="h-9 border-slate-700 bg-slate-950"
                                            />
                                          </div>
                                          <p className="sm:col-span-2 text-[10px] text-slate-500">
                                            พื้นที่ตาข่าย = ก่อสุทธิของแผง × เผื่อ
                                            {qm.m2 != null && (
                                              <>
                                                {" "}
                                                → {qm.m2.toFixed(2)} ตร.ม.
                                                {qm.rolls != null &&
                                                  ` · ${qm.rolls.toFixed(2)} ม้วน`}
                                              </>
                                            )}
                                          </p>
                                        </>
                                      )}
                                      <div className="space-y-1 sm:col-span-2">
                                        <Label className="text-[10px] text-slate-500">
                                          วัสดุ
                                        </Label>
                                        <MasterSelect
                                          items={materials.map((m) => ({
                                            id: m.id,
                                            name: m.name,
                                            code: m.code,
                                            unit: m.unit,
                                          }))}
                                          value={l.mat_id}
                                          onChange={(id) =>
                                            updateLintel(p.id, l.id, {
                                              mat_id: id,
                                            })
                                          }
                                          placeholder="วัสดุเอ็น/ทับหลัง"
                                        />
                                      </div>
                                      <div className="space-y-1 sm:col-span-2">
                                        <Label className="text-[10px] text-slate-500">
                                          ค่าแรง
                                        </Label>
                                        <MasterSelect
                                          items={labors.map((m) => ({
                                            id: m.id,
                                            name: m.name,
                                            code: m.code,
                                            unit: m.unit,
                                          }))}
                                          value={l.lab_id}
                                          onChange={(id) =>
                                            updateLintel(p.id, l.id, {
                                              lab_id: id,
                                            })
                                          }
                                          placeholder="ค่าแรง"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>

                        {/* ผิวงาน */}
                        <section>
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                              งานก่อ · ฉาบ · เซี้ยม · สี · ตกแต่ง
                            </h3>
                            <div className="flex flex-wrap gap-1">
                              {WALL_FINISH_GROUP_OPTIONS.map((g) => (
                                <button
                                  key={g.value}
                                  type="button"
                                  onClick={() => addFinish(p.id, g.value)}
                                  className="rounded-md border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                                >
                                  + {g.label}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  const line: WallFinishLine = {
                                    id: uid(),
                                    enabled: true,
                                    group: "pointing",
                                    side: "any",
                                    label: "จับเซี้ยมประตู",
                                    qty_base: "opening_perimeter",
                                    beam_extra_m: "0.30",
                                    custom_qty: "",
                                    multiplier: "1",
                                    mat_id: "",
                                    lab_id: "",
                                    waste: "1.05",
                                    notes: "",
                                    perimeter_opts: {
                                      ...DEFAULT_PERIMETER_OPTS,
                                    },
                                    perimeter_scope: "doors",
                                    perimeter_opening_ids: [],
                                  };
                                  setPanels((prev) =>
                                    prev.map((x) =>
                                      x.id === p.id
                                        ? {
                                            ...x,
                                            finishes: [...x.finishes, line],
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="rounded-md border border-sky-700/40 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-sky-500/20"
                              >
                                + เซี้ยมประตู
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const line: WallFinishLine = {
                                    id: uid(),
                                    enabled: true,
                                    group: "pointing",
                                    side: "any",
                                    label: "จับเซี้ยมหน้าต่าง",
                                    qty_base: "opening_perimeter",
                                    beam_extra_m: "0.30",
                                    custom_qty: "",
                                    multiplier: "1",
                                    mat_id: "",
                                    lab_id: "",
                                    waste: "1.05",
                                    notes: "",
                                    perimeter_opts: {
                                      ...DEFAULT_WINDOW_PERIMETER_OPTS,
                                    },
                                    perimeter_scope: "windows",
                                    perimeter_opening_ids: [],
                                  };
                                  setPanels((prev) =>
                                    prev.map((x) =>
                                      x.id === p.id
                                        ? {
                                            ...x,
                                            finishes: [...x.finishes, line],
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="rounded-md border border-violet-700/40 bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-300 hover:bg-violet-500/20"
                              >
                                + เซี้ยมหน้าต่าง
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {p.finishes.map((f) => {
                              const { qty, unit } = wallFinishQty(
                                f,
                                p,
                                openings
                              );
                              return (
                                <div
                                  key={f.id}
                                  className={`rounded-xl border p-3 ${
                                    f.enabled
                                      ? "border-slate-700 bg-slate-800/50"
                                      : "border-slate-800 opacity-50"
                                  }`}
                                >
                                  <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={f.enabled}
                                      onChange={(e) =>
                                        updateFinish(p.id, f.id, {
                                          enabled: e.target.checked,
                                        })
                                      }
                                    />
                                    <Input
                                      value={f.label}
                                      onChange={(e) =>
                                        updateFinish(p.id, f.id, {
                                          label: e.target.value,
                                        })
                                      }
                                      className="h-8 max-w-[12rem] border-slate-700 bg-slate-950 text-sm"
                                    />
                                    <select
                                      className="h-8 rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                                      value={f.side}
                                      onChange={(e) =>
                                        updateFinish(p.id, f.id, {
                                          side: e.target.value as WallSide,
                                        })
                                      }
                                    >
                                      <option value="any">—</option>
                                      <option value="int">ภายใน</option>
                                      <option value="ext">ภายนอก</option>
                                    </select>
                                    <span className="ml-auto text-xs tabular-nums text-emerald-300">
                                      ≈ {qty.toFixed(2)} {unit}
                                    </span>
                                    <button
                                      type="button"
                                      className="text-[11px] text-red-400"
                                      onClick={() => removeFinish(p.id, f.id)}
                                    >
                                      ลบ
                                    </button>
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="space-y-1">
                                      <Label className="text-[10px] text-slate-500">
                                        ฐานปริมาณ
                                      </Label>
                                      <select
                                        className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs"
                                        value={f.qty_base}
                                        onChange={(e) => {
                                          const next =
                                            e.target.value as WallQtyBase;
                                          updateFinish(p.id, f.id, {
                                            qty_base: next,
                                            perimeter_opts:
                                              next === "opening_perimeter"
                                                ? f.perimeter_opts || {
                                                    ...DEFAULT_PERIMETER_OPTS,
                                                  }
                                                : f.perimeter_opts,
                                          });
                                        }}
                                      >
                                        {WALL_QTY_BASE_OPTIONS.map((o) => (
                                          <option key={o.value} value={o.value}>
                                            {o.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    {f.qty_base === "gross_plus_beam" && (
                                      <div className="space-y-1">
                                        <Label className="text-[10px] text-slate-500">
                                          สูงคานเพิ่ม (ม.)
                                        </Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={f.beam_extra_m}
                                          onChange={(e) =>
                                            updateFinish(p.id, f.id, {
                                              beam_extra_m: e.target.value,
                                            })
                                          }
                                          className="h-9 border-slate-700 bg-slate-950"
                                        />
                                      </div>
                                    )}
                                    {(f.qty_base === "custom_m2" ||
                                      f.qty_base === "custom_m") && (
                                      <div className="space-y-1">
                                        <Label className="text-[10px] text-slate-500">
                                          {f.qty_base === "custom_m"
                                            ? "ความยาว (ม.)"
                                            : "พื้นที่ (ตร.ม.)"}
                                        </Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={f.custom_qty}
                                          onChange={(e) =>
                                            updateFinish(p.id, f.id, {
                                              custom_qty: e.target.value,
                                            })
                                          }
                                          className="h-9 border-slate-700 bg-slate-950"
                                        />
                                      </div>
                                    )}
                                    {f.qty_base !== "opening_perimeter" &&
                                      f.qty_base !== "custom_m" && (
                                        <div className="sm:col-span-2 lg:col-span-4 space-y-1.5">
                                          <Label className="text-[10px] text-slate-500">
                                            ช่วงกว้าง / สูง เอง (ว่าง = ใช้ฐานปริมาณด้านบน)
                                          </Label>
                                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            <div className="space-y-1">
                                              <Label className="text-[10px] text-slate-600">
                                                กว้าง (ม.)
                                              </Label>
                                              <Input
                                                type="number"
                                                step="0.01"
                                                placeholder="เช่น 3.00"
                                                value={f.region_width_m ?? ""}
                                                onChange={(e) =>
                                                  updateFinish(p.id, f.id, {
                                                    region_width_m:
                                                      e.target.value,
                                                  })
                                                }
                                                className="h-9 border-slate-700 bg-slate-950"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label className="text-[10px] text-slate-600">
                                                สูง (ม.)
                                              </Label>
                                              <Input
                                                type="number"
                                                step="0.01"
                                                placeholder="เช่น 2.00"
                                                value={f.region_height_m ?? ""}
                                                onChange={(e) =>
                                                  updateFinish(p.id, f.id, {
                                                    region_height_m:
                                                      e.target.value,
                                                  })
                                                }
                                                className="h-9 border-slate-700 bg-slate-950"
                                              />
                                            </div>
                                            <div className="col-span-2 flex items-end">
                                              <p className="pb-2 text-[10px] leading-snug text-slate-500">
                                                {(() => {
                                                  const hasW =
                                                    String(
                                                      f.region_width_m ?? ""
                                                    ).trim() !== "";
                                                  const hasH =
                                                    String(
                                                      f.region_height_m ?? ""
                                                    ).trim() !== "";
                                                  if (!hasW && !hasH) {
                                                    return "ไม่ระบุช่วง → ใช้ฐานปริมาณที่เลือก";
                                                  }
                                                  if (hasW && hasH) {
                                                    return "คิดจาก กว้าง×สูง ที่กรอก (ไม่ดึงหยาบแผง)";
                                                  }
                                                  if (hasW) {
                                                    return "คิดจาก กว้างที่กรอก × สูงหยาบแผง";
                                                  }
                                                  return "คิดจาก กว้างหยาบแผง × สูงที่กรอก";
                                                })()}
                                                {unit === "ตร.ม." &&
                                                  qty > 0 &&
                                                  (String(
                                                    f.region_width_m ?? ""
                                                  ).trim() !== "" ||
                                                    String(
                                                      f.region_height_m ?? ""
                                                    ).trim() !== "") && (
                                                    <span className="ml-1 tabular-nums text-emerald-400/90">
                                                      → {qty.toFixed(2)} ตร.ม.
                                                      (รวมเผื่อ×ตัวคูณ)
                                                    </span>
                                                  )}
                                              </p>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    {f.qty_base === "opening_perimeter" && (
                                      <div className="sm:col-span-2 lg:col-span-4 space-y-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Label className="text-[10px] text-slate-500">
                                            ขอบเขตช่องเปิด
                                          </Label>
                                          {(
                                            [
                                              ["panel", "ทุกช่องบนแผง"],
                                              ["doors", "เฉพาะประตู"],
                                              ["windows", "เฉพาะหน้าต่าง"],
                                              ["selected", "เลือกเอง"],
                                            ] as const
                                          ).map(([val, lab]) => {
                                            const cur =
                                              f.perimeter_scope || "panel";
                                            return (
                                              <button
                                                key={val}
                                                type="button"
                                                onClick={() => {
                                                  const patch: Partial<
                                                    typeof f
                                                  > = {
                                                    perimeter_scope:
                                                      val as PerimeterScope,
                                                  };
                                                  if (val === "doors") {
                                                    patch.perimeter_opts = {
                                                      ...DEFAULT_PERIMETER_OPTS,
                                                    };
                                                    patch.label =
                                                      f.label.includes("หน้าต่าง")
                                                        ? "จับเซี้ยมประตู"
                                                        : f.label ||
                                                          "จับเซี้ยมประตู";
                                                  } else if (val === "windows") {
                                                    patch.perimeter_opts = {
                                                      ...DEFAULT_WINDOW_PERIMETER_OPTS,
                                                    };
                                                    patch.label =
                                                      f.label.includes("ประตู")
                                                        ? "จับเซี้ยมหน้าต่าง"
                                                        : f.label ||
                                                          "จับเซี้ยมหน้าต่าง";
                                                  }
                                                  updateFinish(p.id, f.id, patch);
                                                }}
                                                className={`rounded-md border px-2 py-0.5 text-[10px] transition ${
                                                  cur === val
                                                    ? "border-sky-500/50 bg-sky-500/15 text-sky-200"
                                                    : "border-slate-700 text-slate-400 hover:border-slate-600"
                                                }`}
                                              >
                                                {lab}
                                              </button>
                                            );
                                          })}
                                        </div>

                                        {(f.perimeter_scope || "panel") ===
                                          "selected" && (
                                          <div>
                                            <Label className="mb-1 block text-[10px] text-slate-500">
                                              เลือกช่องเปิดจากที่หักก่อบนแผงนี้
                                            </Label>
                                            {(p.opening_ids || []).length ===
                                            0 ? (
                                              <p className="text-[10px] text-amber-500/90">
                                                ยังไม่มีช่องเปิดบนแผง —
                                                ไปติ๊กที่ส่วนหักก่อก่อน
                                              </p>
                                            ) : (
                                              <div className="flex flex-wrap gap-1.5">
                                                {openings
                                                  .filter((o) =>
                                                    (
                                                      p.opening_ids || []
                                                    ).includes(o.id)
                                                  )
                                                  .map((o) => {
                                                    const ids =
                                                      f.perimeter_opening_ids ||
                                                      [];
                                                    const on = ids.includes(
                                                      o.id
                                                    );
                                                    return (
                                                      <button
                                                        key={o.id}
                                                        type="button"
                                                        onClick={() => {
                                                          const next = on
                                                            ? ids.filter(
                                                                (x) =>
                                                                  x !== o.id
                                                              )
                                                            : [...ids, o.id];
                                                          updateFinish(
                                                            p.id,
                                                            f.id,
                                                            {
                                                              perimeter_opening_ids:
                                                                next,
                                                            }
                                                          );
                                                        }}
                                                        className={`rounded-lg border px-2 py-1 text-[10px] transition ${
                                                          on
                                                            ? "border-sky-500/50 bg-sky-500/15 text-sky-100"
                                                            : "border-slate-700 text-slate-500 hover:border-slate-600"
                                                        }`}
                                                      >
                                                        {o.symbol || "—"} ·{" "}
                                                        {o.kind === "door"
                                                          ? "ประตู"
                                                          : o.kind === "window"
                                                            ? "หน้าต่าง"
                                                            : "ช่อง"}
                                                      </button>
                                                    );
                                                  })}
                                              </div>
                                            )}
                                          </div>
                                        )}

                                        <div>
                                          <div className="mb-1 flex flex-wrap items-center gap-2">
                                            <Label className="text-[10px] text-slate-500">
                                              ด้านเซี้ยม · จำนวนหน้า
                                            </Label>
                                            <button
                                              type="button"
                                              className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-400 hover:bg-slate-800"
                                              onClick={() =>
                                                updateFinish(p.id, f.id, {
                                                  perimeter_opts: {
                                                    ...DEFAULT_PERIMETER_OPTS,
                                                  },
                                                })
                                              }
                                            >
                                              พรีเซ็ตประตู
                                            </button>
                                            <button
                                              type="button"
                                              className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-400 hover:bg-slate-800"
                                              onClick={() =>
                                                updateFinish(p.id, f.id, {
                                                  perimeter_opts: {
                                                    ...DEFAULT_WINDOW_PERIMETER_OPTS,
                                                  },
                                                })
                                              }
                                            >
                                              พรีเซ็ตหน้าต่าง
                                            </button>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-700/80 bg-slate-950/60 px-3 py-2">
                                            {(
                                              [
                                                ["top", "ด้านบน"],
                                                ["bottom", "ด้านล่าง"],
                                                ["left", "ด้านซ้าย"],
                                                ["right", "ด้านขวา"],
                                              ] as const
                                            ).map(([key, lab]) => {
                                              const opts =
                                                f.perimeter_opts ||
                                                DEFAULT_PERIMETER_OPTS;
                                              return (
                                                <label
                                                  key={key}
                                                  className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300"
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={opts[key]}
                                                    onChange={(e) => {
                                                      const next: PerimeterOpts =
                                                        {
                                                          ...opts,
                                                          [key]:
                                                            e.target.checked,
                                                        };
                                                      updateFinish(p.id, f.id, {
                                                        perimeter_opts: next,
                                                      });
                                                    }}
                                                  />
                                                  {lab}
                                                </label>
                                              );
                                            })}
                                            <span className="mx-1 hidden h-4 w-px bg-slate-700 sm:inline-block" />
                                            {([1, 2] as const).map((n) => {
                                              const opts =
                                                f.perimeter_opts ||
                                                DEFAULT_PERIMETER_OPTS;
                                              return (
                                                <label
                                                  key={n}
                                                  className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300"
                                                >
                                                  <input
                                                    type="radio"
                                                    name={`faces-${f.id}`}
                                                    checked={opts.faces === n}
                                                    onChange={() => {
                                                      updateFinish(p.id, f.id, {
                                                        perimeter_opts: {
                                                          ...opts,
                                                          faces: n,
                                                        },
                                                      });
                                                    }}
                                                  />
                                                  {n} ด้าน
                                                </label>
                                              );
                                            })}
                                          </div>
                                          <p className="mt-1 text-[10px] text-slate-600">
                                            ประตูทั่วไป: บน+ซ้าย+ขวา · หน้าต่าง:
                                            รอบรูป · หรือติ๊กเองได้ทุกแบบ
                                          </p>
                                        </div>
                                      </div>
                                    )}
                                    <div className="space-y-1">
                                      <Label className="text-[10px] text-slate-500">
                                        ตัวคูณ
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.1"
                                        value={f.multiplier}
                                        onChange={(e) =>
                                          updateFinish(p.id, f.id, {
                                            multiplier: e.target.value,
                                          })
                                        }
                                        className="h-9 border-slate-700 bg-slate-950"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <Label className="text-[10px] text-slate-500">
                                        เผื่อ
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={f.waste}
                                        onChange={(e) =>
                                          updateFinish(p.id, f.id, {
                                            waste: e.target.value,
                                          })
                                        }
                                        className="h-9 border-slate-700 bg-slate-950"
                                      />
                                    </div>
                                    <div className="space-y-1 sm:col-span-2">
                                      <Label className="text-[10px] text-slate-500">
                                        วัสดุ
                                      </Label>
                                      <MasterSelect
                                        items={materials.map((m) => ({
                                          id: m.id,
                                          name: m.name,
                                          code: m.code,
                                          unit: m.unit,
                                        }))}
                                        value={f.mat_id}
                                        onChange={(id) =>
                                          updateFinish(p.id, f.id, {
                                            mat_id: id,
                                          })
                                        }
                                        placeholder="วัสดุ"
                                      />
                                    </div>
                                    <div className="space-y-1 sm:col-span-2">
                                      <Label className="text-[10px] text-slate-500">
                                        ค่าแรง
                                      </Label>
                                      <MasterSelect
                                        items={labors.map((m) => ({
                                          id: m.id,
                                          name: m.name,
                                          code: m.code,
                                          unit: m.unit,
                                        }))}
                                        value={f.lab_id}
                                        onChange={(id) =>
                                          updateFinish(p.id, f.id, {
                                            lab_id: id,
                                          })
                                        }
                                        placeholder="ค่าแรง"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>

                        <div className="flex justify-end border-t border-slate-800 pt-3">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-red-400"
                            onClick={() =>
                              setPanels((prev) =>
                                prev.filter((x) => x.id !== p.id)
                              )
                            }
                          >
                            ลบแผงนี้
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {viewTab === "summary" && (
          <div className="space-y-4">
            {/* แถบสรุปเงินใหญ่ */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-slate-900 to-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-sky-400">ค่าวัสดุ</p>
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300">
                    {kpi.matRows} รายการ
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-sky-200">
                  {fmtMoney(kpi.matAmount)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-slate-900 to-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-amber-400">ค่าแรง</p>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">
                    {kpi.labRows} รายการ
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-amber-200">
                  {fmtMoney(kpi.labAmount)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 via-slate-900 to-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-300">รวมทั้งสิ้น</p>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-400">
                    BOQ
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-white">
                  {fmtMoney(kpi.totalAmount)}
                </p>
              </div>
            </div>

            {summaryRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-4 py-14 text-center">
                <p className="text-sm text-slate-400">
                  ยังไม่มีรายการ — เลือก Master วัสดุ/ค่าแรงในรายการผิวงาน
                </p>
              </div>
            ) : (
              <>
                {(
                  [
                    {
                      kind: "material" as const,
                      title: "ค่าวัสดุ",
                      badge: "วัสดุ",
                      badgeClass:
                        "border-sky-500/40 bg-sky-500/10 text-sky-300",
                      total: kpi.matAmount,
                      totalClass: "text-sky-300",
                    },
                    {
                      kind: "labor" as const,
                      title: "ค่าแรง",
                      badge: "แรง",
                      badgeClass:
                        "border-amber-500/40 bg-amber-500/10 text-amber-300",
                      total: kpi.labAmount,
                      totalClass: "text-amber-300",
                    },
                  ] as const
                ).map((sec) => {
                  const rows = summaryRows.filter((r) => r.kind === sec.kind);
                  if (rows.length === 0) return null;
                  return (
                    <div
                      key={sec.kind}
                      className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg shadow-black/20"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/40 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${sec.badgeClass}`}
                          >
                            {sec.badge}
                          </span>
                          <p className="text-sm font-medium text-white">
                            {sec.title}
                          </p>
                          <span className="text-[11px] text-slate-500">
                            {rows.length} รายการ
                          </span>
                        </div>
                        <p
                          className={`text-sm font-semibold tabular-nums ${sec.totalClass}`}
                        >
                          {fmtMoney(sec.total)}
                        </p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-800/60 text-left text-[11px] text-slate-500">
                              <th className="px-4 py-2.5 font-medium">รายการ</th>
                              <th className="px-3 py-2.5 font-medium">กลุ่ม</th>
                              <th className="px-3 py-2.5 text-right font-medium">
                                จำนวน
                              </th>
                              <th className="px-3 py-2.5 font-medium">หน่วย</th>
                              <th className="px-3 py-2.5 text-right font-medium">
                                ราคา/หน่วย
                              </th>
                              <th className="px-3 py-2.5 text-right font-medium">
                                เป็นเงิน
                              </th>
                              <th className="px-3 py-2.5 font-medium">แผง</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r) => (
                              <tr
                                key={r.key}
                                className="border-b border-slate-800/50 transition hover:bg-slate-800/30"
                              >
                                <td className="px-4 py-2.5">
                                  <div className="font-medium text-slate-100">
                                    {r.itemName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {r.label}
                                    {r.code ? ` · ${r.code}` : ""}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-slate-400">
                                  {r.group}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">
                                  {r.qty.toFixed(2)}
                                </td>
                                <td className="px-3 py-2.5 text-slate-400">
                                  {r.unit}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                                  {r.unitPrice > 0
                                    ? fmtMoney(r.unitPrice)
                                    : "—"}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-100">
                                  {r.amount > 0 ? fmtMoney(r.amount) : "—"}
                                </td>
                                <td className="px-3 py-2.5 text-[11px] text-slate-500">
                                  {r.panel}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-950/50">
                              <td
                                colSpan={5}
                                className="px-4 py-3 text-right text-xs font-medium text-slate-400"
                              >
                                รวม{sec.title}
                              </td>
                              <td
                                className={`px-3 py-3 text-right text-sm font-bold tabular-nums ${sec.totalClass}`}
                              >
                                {fmtMoney(sec.total)}
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  );
                })}

                {/* แถวรวมท้าย */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-5 py-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      รวมจากทุกแผง · พร้อมส่ง BOQ
                    </p>
                    <p className="mt-0.5 text-sm text-slate-400">
                      วัสดุ {fmtMoney(kpi.matAmount)}
                      <span className="mx-2 text-slate-600">+</span>
                      ค่าแรง {fmtMoney(kpi.labAmount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      ยอดรวม
                    </p>
                    <p className="text-2xl font-bold tabular-nums text-white">
                      {fmtMoney(kpi.totalAmount)}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
