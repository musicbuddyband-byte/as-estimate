"use client";

/**
 * แผงสรุปวัสดุ·ค่าแรง สไตล์เดียวกับ Report ฐานราก (footing)
 * ใช้ร่วมใน Openings / Walls / FloorCeiling / Stairs
 */

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type ArchSummaryLine = {
  key: string;
  item_name: string;
  item_code?: string | null;
  /** กลุ่มงาน เช่น พื้น / ฝ้า / ลูกนอน */
  group?: string;
  unit: string;
  quantity: number;
  unit_price: number;
  amount: number;
  item_type: "material" | "labor";
  /** ข้อความเสริม: ห้อง, แผง, สัญลักษณ์ช่องเปิด */
  meta?: string;
};

type Props = {
  title?: string;
  description?: string;
  rows: ArchSummaryLine[];
  emptyText?: string;
  /** แสดงปุ่มรีโหลด */
  onReload?: () => void;
  /** ถ้ามี — แสดงช่องแก้จำนวน */
  qtyOverrides?: Record<string, string>;
  onQtyChange?: (row: ArchSummaryLine, value: string) => void;
  onClearOverrides?: () => void;
  onSaveToBoq?: () => void | Promise<void>;
  saving?: boolean;
  loading?: boolean;
};

function fmtQty(n: number) {
  return n.toLocaleString("th-TH", { maximumFractionDigits: 3 });
}
function fmtMoney(n: number) {
  if (!n || n <= 0) return "—";
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export default function ArchSummaryPanel({
  title = "สรุปวัสดุ · ค่าแรง",
  description = "ราคา snapshot จาก Master · จัดกลุ่มตามประเภทงาน",
  rows,
  emptyText = "ยังไม่มีรายการ — เลือกวัสดุ/ค่าแรงในแท็บรายการก่อน",
  onReload,
  qtyOverrides,
  onQtyChange,
  onClearOverrides,
  onSaveToBoq,
  saving = false,
  loading = false,
}: Props) {
  const editable = typeof onQtyChange === "function";
  const overrideCount = qtyOverrides
    ? Object.keys(qtyOverrides).filter(
        (k) => qtyOverrides[k] != null && String(qtyOverrides[k]).trim() !== ""
      ).length
    : 0;

  const qtyOf = (r: ArchSummaryLine) => {
    const ov = qtyOverrides?.[r.key];
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov);
    }
    return r.quantity;
  };

  const amtOf = (r: ArchSummaryLine) => {
    const ov = qtyOverrides?.[r.key];
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov) * (Number(r.unit_price) || 0);
    }
    return r.amount;
  };

  const isOverridden = (r: ArchSummaryLine) => {
    const ov = qtyOverrides?.[r.key];
    return ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov));
  };

  const visible = rows.filter(
    (r) => Math.abs(qtyOf(r)) > 1e-6 || Math.abs(amtOf(r)) > 0.005
  );

  const totalMaterial = visible
    .filter((r) => r.item_type === "material")
    .reduce((s, r) => s + amtOf(r), 0);
  const totalLabor = visible
    .filter((r) => r.item_type === "labor")
    .reduce((s, r) => s + amtOf(r), 0);

  // จัดกลุ่มตาม group
  const groups = Array.from(
    visible.reduce((m, r) => {
      const g = r.group || "อื่นๆ";
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(r);
      return m;
    }, new Map<string, ArchSummaryLine[]>())
  );

  return (
    <div className="space-y-5">
      <Card className="border-slate-700 bg-slate-900 text-slate-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">{title}</CardTitle>
          <CardDescription className="text-slate-400">
            {description}
            {editable ? " · แก้จำนวนแล้วบันทึกไปยัง BOQ ได้" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {onReload && (
              <Button
                size="sm"
                variant="outline"
                className="border-slate-600 text-slate-200"
                onClick={onReload}
                disabled={loading}
              >
                {loading ? "กำลังโหลด..." : "รีโหลด"}
              </Button>
            )}
            {editable && onClearOverrides && (
              <Button
                size="sm"
                variant="outline"
                className="border-slate-600 text-slate-200"
                onClick={onClearOverrides}
                disabled={overrideCount === 0}
              >
                รีเซ็ตจำนวนจากระบบ
              </Button>
            )}
            {onSaveToBoq && (
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-500"
                onClick={() => void onSaveToBoq()}
                disabled={saving || visible.length === 0}
              >
                {saving
                  ? "กำลังบันทึก..."
                  : overrideCount > 0
                    ? `บันทึกไปยัง BOQ (${overrideCount} แก้)`
                    : "บันทึกไปยัง BOQ"}
              </Button>
            )}
          </div>

          {/* KPI ไล่สี — สไตล์เดียวกับหน้าไฟฟ้า/สุขาภิบาล/ผนัง */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-slate-900 to-slate-900/80 px-4 py-4">
              <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-emerald-500/15 blur-2xl" />
              <p className="text-[11px] font-medium text-emerald-400/80">
                ค่าวัสดุ
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-100">
                {fmtMoney(totalMaterial)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">บาท</p>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-slate-900 to-slate-900/80 px-4 py-4">
              <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-amber-500/15 blur-2xl" />
              <p className="text-[11px] font-medium text-amber-400/80">
                ค่าแรง
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-100">
                {fmtMoney(totalLabor)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">บาท</p>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/15 via-slate-900 to-slate-900/80 px-4 py-4">
              <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-sky-500/15 blur-2xl" />
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-sky-300/90">
                  รวมวัสดุ + แรง
                </p>
                <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300">
                  {visible.length} รายการ
                </span>
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                {fmtMoney(totalMaterial + totalLabor)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                ยังไม่รวม Factor / VAT ของ BOQ
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-700 bg-slate-900 text-slate-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-white">
            รายการวัสดุ · ค่าแรง
          </CardTitle>
          <CardDescription className="text-slate-400">
            {editable
              ? "แก้จำนวนในช่องแล้วกดบันทึกไปยัง BOQ"
              : "ราคาจาก Master ตอนเลือก"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-400">
              กำลังโหลด...
            </p>
          ) : visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{emptyText}</p>
          ) : (
            <div className="space-y-4">
              {groups.map(([group, groupRows]) => {
                const sumMat = groupRows
                  .filter((r) => r.item_type === "material")
                  .reduce((s, r) => s + amtOf(r), 0);
                const sumLab = groupRows
                  .filter((r) => r.item_type === "labor")
                  .reduce((s, r) => s + amtOf(r), 0);

                return (
                  <div
                    key={group}
                    className="overflow-x-auto rounded-lg border border-slate-700"
                  >
                    <div className="bg-slate-800 px-3 py-2 text-sm font-semibold text-sky-300">
                      {group}
                    </div>
                    <table className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-700 bg-slate-800/80 text-slate-400">
                          <th className="px-3 py-2 text-left">รายการ</th>
                          <th className="px-3 py-2 text-left">ประเภท</th>
                          <th className="px-3 py-2 text-right">จำนวน</th>
                          <th className="px-3 py-2 text-left">หน่วย</th>
                          <th className="px-3 py-2 text-right">ราคาวัสดุ</th>
                          <th className="px-3 py-2 text-right">ราคาค่าแรง</th>
                          <th className="px-3 py-2 text-right">เงินวัสดุ</th>
                          <th className="px-3 py-2 text-right">เงินค่าแรง</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupRows.map((r) => {
                          const qty = qtyOf(r);
                          const amt = amtOf(r);
                          const overridden = isOverridden(r);
                          const isMat = r.item_type === "material";
                          const price = Number(r.unit_price) || 0;

                          return (
                            <tr
                              key={r.key}
                              className="border-b border-slate-800"
                            >
                              <td className="px-3 py-2">
                                <div>{r.item_name}</div>
                                {r.item_code && (
                                  <div className="text-xs text-slate-500">
                                    {r.item_code}
                                  </div>
                                )}
                                {r.meta && (
                                  <div className="text-[11px] text-slate-500">
                                    {r.meta}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={
                                    isMat ? "text-sky-400" : "text-violet-400"
                                  }
                                >
                                  {isMat ? "วัสดุ" : "ค่าแรง"}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                {editable ? (
                                  <div className="inline-flex flex-col items-end gap-0.5">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={
                                        overridden
                                          ? qtyOverrides![r.key]
                                          : String(
                                              Math.round(qty * 1000) / 1000
                                            )
                                      }
                                      onChange={(e) =>
                                        onQtyChange?.(r, e.target.value)
                                      }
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
                                        onClick={() => onQtyChange?.(r, "")}
                                      >
                                        รีเซ็ต ({fmtQty(r.quantity)})
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="tabular-nums">
                                    {fmtQty(qty)}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-slate-400">
                                {r.unit}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? price : 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? 0 : price).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-sky-300/90">
                                {fmtMoney(isMat ? amt : 0)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-violet-300/90">
                                {fmtMoney(isMat ? 0 : amt)}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-slate-800/80 font-semibold">
                          <td className="px-3 py-3" colSpan={6}>
                            รวม {group}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                            {fmtMoney(sumMat)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                            {fmtMoney(sumLab)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })}

              <div className="overflow-x-auto rounded-lg border border-slate-700">
                <table className="w-full min-w-[720px] text-sm">
                  <tbody>
                    <tr className="bg-slate-800/80 font-semibold">
                      <td className="px-3 py-3" colSpan={6}>
                        รวมทั้งสิ้น
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                        {fmtMoney(totalMaterial)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                        {fmtMoney(totalLabor)}
                      </td>
                    </tr>
                    <tr className="bg-amber-950/40 font-semibold">
                      <td className="px-3 py-3" colSpan={6}>
                        รวมวัสดุ + ค่าแรง
                      </td>
                      <td
                        className="px-3 py-3 text-right tabular-nums text-amber-300"
                        colSpan={2}
                      >
                        {fmtMoney(totalMaterial + totalLabor)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
