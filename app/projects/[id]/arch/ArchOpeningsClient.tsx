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
  DEFAULT_OPENING_PARTS,
  type OpeningItem,
  type OpeningKind,
  type OpeningPart,
  openingAreaM2,
  openingSetQty,
  toNum,
  uid,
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

const STORAGE_KEY = (pid: string) => `arch_openings_${pid}`;

function emptyOpening(kind: OpeningKind = "door"): OpeningItem {
  const n = kind === "door" ? "D" : kind === "window" ? "W" : "O";
  return {
    id: uid(),
    kind,
    symbol: `${n}1`,
    name: "",
    zone: "โซน A",
    level_name: "",
    width_m: kind === "door" ? "0.90" : "1.20",
    height_m: kind === "door" ? "2.00" : "1.20",
    qty: "1",
    qty_auto: true,
    notes: "",
    parts: DEFAULT_OPENING_PARTS.map((p) => ({ ...p })),
  };
}

function normalizeOpening(raw: Partial<OpeningItem> & { id?: string }): OpeningItem {
  const base = emptyOpening((raw.kind as OpeningKind) || "door");
  const parts =
    Array.isArray(raw.parts) && raw.parts.length > 0
      ? DEFAULT_OPENING_PARTS.map((def) => {
          const hit = raw.parts!.find((p) => p.key === def.key);
          return hit ? { ...def, ...hit } : { ...def };
        })
      : base.parts;
  return {
    ...base,
    ...raw,
    id: raw.id || uid(),
    parts,
    qty_auto: raw.qty_auto !== false,
  };
}

export default function ArchOpeningsClient({ projectId, basePath }: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [items, setItems] = useState<OpeningItem[]>([]);
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | OpeningKind>("all");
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

    const { data, error } = await supabase
      .from("project_arch_openings")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (!error && data && data.length > 0) {
      const mapped = data.map((r: Record<string, unknown>) => {
        const payload = (r.payload || {}) as Partial<OpeningItem>;
        return normalizeOpening({
          ...payload,
          id: String(r.id),
          kind: (r.kind as OpeningKind) || payload.kind || "door",
          symbol: String(r.symbol || payload.symbol || ""),
          name: String(r.name || payload.name || ""),
          zone: String(r.zone || payload.zone || ""),
          level_name: String(r.level_name || payload.level_name || ""),
          width_m: String(r.width_m ?? payload.width_m ?? ""),
          height_m: String(r.height_m ?? payload.height_m ?? ""),
          qty: String(r.qty ?? payload.qty ?? "1"),
        });
      });
      setItems(mapped);
      if (mapped[0]) setExpandedId(mapped[0].id);
    } else {
      try {
        const raw = localStorage.getItem(STORAGE_KEY(projectId));
        if (raw) {
          const parsed = (JSON.parse(raw) as OpeningItem[]).map(normalizeOpening);
          setItems(parsed);
          if (parsed[0]) setExpandedId(parsed[0].id);
        }
      } catch {
        /* ignore */
      }
    }
    setLoading(false);
  }, [projectId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = (id: string, patch: Partial<OpeningItem>) => {
    setItems((prev) =>
      prev.map((x) => (x.id === id ? { ...x, ...patch } : x))
    );
  };

  const updatePart = (
    id: string,
    key: OpeningPart["key"],
    patch: Partial<OpeningPart>
  ) => {
    setItems((prev) =>
      prev.map((x) =>
        x.id !== id
          ? x
          : {
              ...x,
              parts: x.parts.map((p) =>
                p.key === key ? { ...p, ...patch } : p
              ),
            }
      )
    );
  };

  const add = (kind: OpeningKind) => {
    const next = emptyOpening(kind);
    const same = items.filter((i) => i.kind === kind).length + 1;
    next.symbol = `${kind === "door" ? "D" : kind === "window" ? "W" : "O"}${same}`;
    setItems((prev) => [...prev, next]);
    setExpandedId(next.id);
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const duplicate = (id: string) => {
    const src = items.find((x) => x.id === id);
    if (!src) return;
    const copy = normalizeOpening({
      ...JSON.parse(JSON.stringify(src)),
      id: uid(),
      symbol: `${src.symbol}-copy`,
    });
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.id === id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setExpandedId(copy.id);
  };

  type SummaryRow = {
    key: string;
    partLabel: string;
    itemName: string;
    code: string;
    unit: string;
    qty: number;
    unitPrice: number;
    amount: number;
    kind: "material" | "labor";
    openings: string;
  };

  const summaryRows = useMemo(() => {
    const map = new Map<string, SummaryRow>();
    const find = (id: string) => masterItems.find((m) => m.id === id);

    for (const o of items) {
      const sets = openingSetQty(o);
      if (sets <= 0) continue;
      const tag = o.symbol || o.name || o.id;

      for (const p of o.parts || []) {
        if (!p.enabled) continue;
        const per = toNum(p.qty_per, 1);
        const waste = Math.max(1, toNum(p.waste, 1));
        const qty = per * sets * waste;

        const push = (
          itemId: string,
          kind: "material" | "labor"
        ) => {
          if (!itemId || qty <= 0) return;
          const m = find(itemId);
          const unitPrice = Number(m?.unit_price) || 0;
          const key = `${kind}|${itemId}|${p.key}`;
          const existing = map.get(key);
          if (existing) {
            existing.qty += qty;
            existing.amount = existing.qty * existing.unitPrice;
            if (!existing.openings.includes(tag)) {
              existing.openings += `, ${tag}`;
            }
          } else {
            map.set(key, {
              key,
              partLabel: p.label,
              itemName: m?.name || (kind === "labor" ? "ค่าแรง" : "วัสดุ"),
              code: m?.code || "",
              unit: m?.unit || "ชิ้น",
              qty,
              unitPrice,
              amount: qty * unitPrice,
              kind,
              openings: tag,
            });
          }
        };

        push(p.mat_id, "material");
        push(p.lab_id, "labor");
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "material" ? -1 : 1;
      return a.itemName.localeCompare(b.itemName, "th");
    });
  }, [items, masterItems]);

  const summaryTotals = useMemo(() => {
    let mat = 0;
    let lab = 0;
    for (const r of summaryRows) {
      if (r.kind === "material") mat += r.amount;
      else lab += r.amount;
    }
    return { mat, lab, all: mat + lab };
  }, [summaryRows]);

    const visible = items.filter(
    (i) => filter === "all" || i.kind === filter
  );

  const totalArea = items.reduce((s, o) => s + openingAreaM2(o), 0);
  const doorCount = items.filter((i) => i.kind === "door").length;
  const winCount = items.filter((i) => i.kind === "window").length;

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const supabase = createClient();
    try {
      await supabase
        .from("project_arch_openings")
        .delete()
        .eq("project_id", projectId);

      if (items.length > 0) {
        const rows = items.map((o) => ({
          id: o.id,
          project_id: projectId,
          kind: o.kind,
          symbol: o.symbol,
          name: o.name || o.symbol,
          zone: o.zone,
          level_name: o.level_name,
          width_m: toNum(o.width_m),
          height_m: toNum(o.height_m),
          qty: openingSetQty(o),
          area_m2: openingAreaM2(o),
          payload: o,
        }));
        const { error } = await supabase
          .from("project_arch_openings")
          .insert(rows);
        if (error) throw error;
      }

      localStorage.setItem(STORAGE_KEY(projectId), JSON.stringify(items));
      setMessage("บันทึกแล้ว — หน้าผนังจะหักพื้นที่ตามชั้น+โซนนี้");
    } catch (err: unknown) {
      localStorage.setItem(STORAGE_KEY(projectId), JSON.stringify(items));
      const detail =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: string }).message)
          : err instanceof Error
            ? err.message
            : "unknown";
      console.error("save openings", err);
      setMessage(
        `บันทึก DB ไม่สำเร็จ: ${detail} — เก็บในเครื่องชั่วคราว`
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
  }, [items, saving]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        กำลังโหลด...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-[11px] text-slate-500">
              <Link href={base} className="hover:text-sky-400">
                สถาปัตยกรรม
              </Link>
              <span className="mx-1.5">/</span>
              ประตู · หน้าต่าง
            </p>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              ประตู · หน้าต่าง
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`${base}/walls`}>ไปหน้าผนัง</Link>
            </Button>
            <Button
              size="sm"
              className="bg-sky-600 hover:bg-sky-500"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
              <span className="ml-1.5 hidden text-[10px] opacity-70 sm:inline">
                ⌘S
              </span>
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

        {/* KPI */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "รายการทั้งหมด", value: items.length, tone: "text-white" },
            { label: "ประตู", value: doorCount, tone: "text-violet-300" },
            { label: "หน้าต่าง", value: winCount, tone: "text-cyan-300" },
            {
              label: "พื้นที่ช่องเปิด",
              value: `${totalArea.toFixed(2)} ตร.ม.`,
              tone: "text-emerald-300",
            },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-900/60 px-4 py-3"
            >
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className={`mt-0.5 text-xl font-semibold tabular-nums ${k.tone}`}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* View tabs */}
        <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1 w-fit">
          {(
            [
              ["list", "รายการ"],
              ["summary", "สรุปวัสดุ → BOQ"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setViewTab(key)}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                viewTab === key
                  ? "bg-sky-600 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {viewTab === "list" && (
        <>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            {(
              [
                ["all", "ทั้งหมด"],
                ["door", "ประตู"],
                ["window", "หน้าต่าง"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filter === key
                    ? "bg-slate-700 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="bg-violet-600/20 text-violet-200 hover:bg-violet-600/30"
              onClick={() => add("door")}
            >
              + ประตู
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="bg-cyan-600/20 text-cyan-200 hover:bg-cyan-600/30"
              onClick={() => add("window")}
            >
              + หน้าต่าง
            </Button>
          </div>
        </div>

        {visible.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-6 py-16 text-center">
            <p className="text-sm text-slate-400">ยังไม่มีรายการ</p>
            <p className="mt-1 text-xs text-slate-600">
              กด + ประตู หรือ + หน้าต่าง เพื่อเริ่มกรอก
            </p>
          </div>
        )}

        {/* Cards */}
        <div className="space-y-3">
          {visible.map((o) => {
            const open = expandedId === o.id;
            const area = openingAreaM2(o);
            const sets = openingSetQty(o);
            const kindColor =
              o.kind === "door"
                ? "border-violet-500/40 bg-violet-500/10 text-violet-200"
                : o.kind === "window"
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
                  : "border-slate-600 bg-slate-800 text-slate-300";

            return (
              <div
                key={o.id}
                className={`overflow-hidden rounded-2xl border transition ${
                  open
                    ? "border-slate-600 bg-slate-900 shadow-lg shadow-black/20"
                    : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                }`}
              >
                {/* Summary row */}
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => setExpandedId(open ? null : o.id)}
                >
                  <span
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold tracking-wide ${kindColor}`}
                  >
                    {o.symbol || "—"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {o.name ||
                        (o.kind === "door"
                          ? "ประตู"
                          : o.kind === "window"
                            ? "หน้าต่าง"
                            : "ช่องเปิด")}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {toNum(o.width_m).toFixed(2)} ×{" "}
                        {toNum(o.height_m).toFixed(2)} ม.
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {[o.level_name, o.zone].filter(Boolean).join(" · ") ||
                        "ยังไม่ระบุชั้น/โซน"}
                      {" · "}
                      {sets} ชุด · พื้นที่ {area.toFixed(2)} ตร.ม.
                    </p>
                  </div>
                  <span className="text-slate-500">{open ? "▾" : "▸"}</span>
                </button>

                {open && (
                  <div className="space-y-5 border-t border-slate-800 px-4 py-4">
                    {/* ข้อมูลพื้นฐาน */}
                    <section>
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <span className="h-1 w-1 rounded-full bg-sky-400" />
                        ข้อมูลพื้นฐาน
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            ประเภท
                          </Label>
                          <select
                            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-sm"
                            value={o.kind}
                            onChange={(e) =>
                              update(o.id, {
                                kind: e.target.value as OpeningKind,
                              })
                            }
                          >
                            <option value="door">ประตู</option>
                            <option value="window">หน้าต่าง</option>
                            <option value="other">ช่องเปิดอื่น</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            สัญลักษณ์
                          </Label>
                          <Input
                            value={o.symbol}
                            onChange={(e) =>
                              update(o.id, { symbol: e.target.value })
                            }
                            placeholder="D1"
                            className="border-slate-700 bg-slate-950 font-semibold tracking-wide"
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-[11px] text-slate-400">
                            ชื่อ / รายละเอียด
                          </Label>
                          <Input
                            value={o.name}
                            onChange={(e) =>
                              update(o.id, { name: e.target.value })
                            }
                            placeholder="เช่น ประตูเหล็กม้วน"
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            กว้าง (ม.)
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={o.width_m}
                            onChange={(e) =>
                              update(o.id, { width_m: e.target.value })
                            }
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            สูง (ม.)
                          </Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={o.height_m}
                            onChange={(e) =>
                              update(o.id, { height_m: e.target.value })
                            }
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            จำนวนชุด
                          </Label>
                          <Input
                            type="number"
                            min="0"
                            step="1"
                            value={o.qty}
                            onChange={(e) =>
                              update(o.id, {
                                qty: e.target.value,
                                qty_auto: false,
                              })
                            }
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            พื้นที่ช่อง (คำนวณ)
                          </Label>
                          <div className="flex h-9 items-center rounded-lg border border-slate-800 bg-slate-950/50 px-3 text-sm text-emerald-300">
                            {area.toFixed(3)} ตร.ม.
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            ชั้น
                          </Label>
                          <Input
                            value={o.level_name}
                            onChange={(e) =>
                              update(o.id, { level_name: e.target.value })
                            }
                            placeholder="ชั้น 1"
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">
                            โซน / รหัสผนัง
                          </Label>
                          <Input
                            value={o.zone}
                            onChange={(e) =>
                              update(o.id, { zone: e.target.value })
                            }
                            placeholder="โซน A"
                            className="border-slate-700 bg-slate-950"
                          />
                        </div>
                      </div>
                    </section>

                    {/* ข้อมูลวัสดุ — ชิ้นส่วน */}
                    <section>
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <span className="h-1 w-1 rounded-full bg-amber-400" />
                        ข้อมูลวัสดุ · ชิ้นส่วน
                      </h3>
                      <div className="overflow-hidden rounded-xl border border-slate-800">
                        <div className="hidden grid-cols-[7rem_1fr_1fr_5rem] gap-2 border-b border-slate-800 bg-slate-950/80 px-3 py-2 text-[10px] uppercase tracking-wide text-slate-500 sm:grid">
                          <span>ชิ้นส่วน</span>
                          <span>วัสดุ</span>
                          <span>ค่าแรง</span>
                          <span className="text-right">จำนวน/ชุด</span>
                        </div>
                        {o.parts.map((p) => (
                          <div
                            key={p.key}
                            className={`grid gap-2 border-b border-slate-800/80 px-3 py-2.5 last:border-0 sm:grid-cols-[7rem_1fr_1fr_5rem] ${
                              p.enabled
                                ? "bg-slate-900/40"
                                : "bg-slate-950/30 opacity-55"
                            }`}
                          >
                            <label className="flex items-center gap-2 text-sm text-slate-200">
                              <input
                                type="checkbox"
                                checked={p.enabled}
                                onChange={(e) =>
                                  updatePart(o.id, p.key, {
                                    enabled: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 rounded border-slate-600"
                              />
                              {p.label}
                            </label>
                            <MasterSelect
                              items={materials.map((m) => ({
                                id: m.id,
                                name: m.name,
                                code: m.code,
                                unit: m.unit,
                              }))}
                              value={p.mat_id}
                              onChange={(id) =>
                                updatePart(o.id, p.key, { mat_id: id })
                              }
                              placeholder={`วัสดุ${p.label}`}
                            />
                            <MasterSelect
                              items={labors.map((m) => ({
                                id: m.id,
                                name: m.name,
                                code: m.code,
                                unit: m.unit,
                              }))}
                              value={p.lab_id}
                              onChange={(id) =>
                                updatePart(o.id, p.key, { lab_id: id })
                              }
                              placeholder="ค่าแรง"
                            />
                            <Input
                              type="number"
                              step="1"
                              min="0"
                              value={p.qty_per}
                              onChange={(e) =>
                                updatePart(o.id, p.key, {
                                  qty_per: e.target.value,
                                })
                              }
                              className="h-9 border-slate-700 bg-slate-950 text-right"
                            />
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-slate-600">
                        จำนวนรวมต่อชิ้นส่วน = จำนวน/ชุด × จำนวนชุดประตู/หน้าต่าง
                        นี้
                      </p>
                    </section>

                    <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-slate-700"
                        onClick={() => duplicate(o.id)}
                      >
                        ทำซ้ำ
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-400 hover:text-red-300"
                        onClick={() => remove(o.id)}
                      >
                        ลบรายการ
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
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
              <div className="border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-white">
                    สรุปวัสดุ · ค่าแรง จากประตู–หน้าต่าง
                  </p>
                  <p className="text-[11px] text-slate-500">
                    รวมจากชิ้นส่วนที่เปิดใช้ × จำนวนชุด · บันทึกข้อมูลก่อนส่ง BOQ
                  </p>
                </div>
                <div className="text-right text-xs text-slate-400">
                  <div>
                    วัสดุ{" "}
                    <span className="text-emerald-300 tabular-nums">
                      {summaryTotals.mat.toLocaleString("th-TH", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div>
                    ค่าแรง{" "}
                    <span className="text-amber-300 tabular-nums">
                      {summaryTotals.lab.toLocaleString("th-TH", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="font-medium text-slate-200">
                    รวม{" "}
                    {summaryTotals.all.toLocaleString("th-TH", {
                      maximumFractionDigits: 2,
                    })}{" "}
                    บาท
                  </div>
                </div>
              </div>

              {summaryRows.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500">
                  ยังไม่มีวัสดุ — เปิดใช้ชิ้นส่วนและเลือก Master ในแท็บรายการ
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/60 text-left text-[11px] uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-2">รายการ</th>
                        <th className="px-3 py-2">ชิ้นส่วน</th>
                        <th className="px-3 py-2">ประเภท</th>
                        <th className="px-3 py-2 text-right">จำนวน</th>
                        <th className="px-3 py-2">หน่วย</th>
                        <th className="px-3 py-2 text-right">ราคา/หน่วย</th>
                        <th className="px-3 py-2 text-right">เงิน</th>
                        <th className="px-3 py-2">จาก</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryRows.map((r) => (
                        <tr
                          key={r.key}
                          className="border-b border-slate-800/80 hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-2">
                            <div className="text-slate-100">{r.itemName}</div>
                            {r.code && (
                              <div className="text-[11px] text-slate-500">
                                {r.code}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-400">
                            {r.partLabel}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={
                                r.kind === "material"
                                  ? "text-sky-400"
                                  : "text-amber-400"
                              }
                            >
                              {r.kind === "material" ? "วัสดุ" : "ค่าแรง"}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-100">
                            {r.qty.toLocaleString("th-TH", {
                              maximumFractionDigits: 3,
                            })}
                          </td>
                          <td className="px-3 py-2 text-slate-400">{r.unit}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-400">
                            {r.unitPrice > 0
                              ? r.unitPrice.toLocaleString("th-TH", {
                                  maximumFractionDigits: 2,
                                })
                              : "—"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-100">
                            {r.amount > 0
                              ? r.amount.toLocaleString("th-TH", {
                                  maximumFractionDigits: 2,
                                })
                              : "—"}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-500 max-w-[8rem] truncate" title={r.openings}>
                            {r.openings}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-600">
              บันทึกข้อมูลแล้ว → เปิดหน้า <b>สรุป BOQ</b> จะเห็นรายการใน
              หมวดงานสถาปัตยกรรม (ประตู·หน้าต่าง)
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
