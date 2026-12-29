"use client";

/**
 * วางในหน้าการเงินโครงการ (แดชบอร์ด)
 * <FinanceTypePie entries={entries} />
 */
import { useMemo } from "react";

type Entry = {
  entry_type?: string;
  amount?: number | null;
  title?: string;
  category?: string | null;
  paid?: boolean | null;
  is_settled?: boolean | null;
};

const TYPE_LABEL: Record<string, string> = {
  income: "รายรับ",
  expense: "รายจ่าย",
  plan_pay: "วางแผนจ่าย",
  plan_receive: "วางแผนรับ",
  loan: "กู้ยืม",
  reserve_pay: "สำรองจ่าย",
  debt_pay: "ชำระหนี้",
};

const COLORS = [
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#f87171",
  "#a78bfa",
  "#fb923c",
  "#2dd4bf",
];

function pieSlices(items: { key: string; value: number }[]) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  let angle = -90;
  return items.map((it, idx) => {
    const deg = (it.value / total) * 360;
    const start = angle;
    angle += deg;
    return { ...it, start, deg, color: COLORS[idx % COLORS.length], pct: (it.value / total) * 100 };
  });
}

function conic(slices: ReturnType<typeof pieSlices>) {
  if (!slices.length) return "conic-gradient(#334155 0deg 360deg)";
  let a = 0;
  const parts: string[] = [];
  for (const s of slices) {
    parts.push(`${s.color} ${a}deg ${a + s.deg}deg`);
    a += s.deg;
  }
  return `conic-gradient(${parts.join(", ")})`;
}

export default function FinanceTypePie({ entries }: { entries: Entry[] }) {
  const incomeByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      if (e.entry_type !== "income") continue;
      const k = e.category || "อื่น ๆ";
      map[k] = (map[k] || 0) + (Number(e.amount) || 0);
    }
    return Object.entries(map)
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => b.value - a.value);
  }, [entries]);

  const expenseByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      if (e.entry_type !== "expense") continue;
      // นับเฉพาะที่จ่ายแล้วถ้ามี flag — ถ้าไม่มี paid ให้นับทั้งหมด
      if (e.paid === false) continue;
      const k = e.category || "อื่น ๆ";
      map[k] = (map[k] || 0) + (Number(e.amount) || 0);
    }
    // ถ้าทุกอัน paid=false จนว่าง — fallback นับทุก expense
    if (!Object.keys(map).length) {
      for (const e of entries) {
        if (e.entry_type !== "expense") continue;
        const k = e.category || "อื่น ๆ";
        map[k] = (map[k] || 0) + (Number(e.amount) || 0);
      }
    }
    return Object.entries(map)
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => b.value - a.value);
  }, [entries]);

  const byType = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      const k = e.entry_type || "other";
      map[k] = (map[k] || 0) + (Number(e.amount) || 0);
    }
    return Object.entries(map)
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => b.value - a.value);
  }, [entries]);

  const Chart = ({
    title,
    data,
  }: {
    title: string;
    data: { key: string; value: number }[];
  }) => {
    const slices = pieSlices(data.filter((d) => d.value > 0));
    return (
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
        <p className="text-sm font-semibold text-white mb-3">{title}</p>
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="h-36 w-36 rounded-full shrink-0 border border-white/10"
            style={{ background: conic(slices) }}
            title={title}
          />
          <ul className="text-xs space-y-1.5 min-w-[140px]">
            {slices.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-slate-300">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ background: s.color }}
                />
                <span className="flex-1">
                  {TYPE_LABEL[s.key] || s.key}
                </span>
                <span className="tabular-nums text-slate-400">
                  {s.pct.toFixed(0)}% · ฿
                  {s.value.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                </span>
              </li>
            ))}
            {!slices.length && (
              <li className="text-slate-500">ยังไม่มีข้อมูล</li>
            )}
          </ul>
        </div>
      </div>
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Chart title="สัดส่วนตามประเภทเอกสาร" data={byType} />
      <Chart title="รายรับตามหมวด" data={incomeByCat} />
      <Chart title="รายจ่ายตามหมวด" data={expenseByCat} />
    </div>
  );
}
