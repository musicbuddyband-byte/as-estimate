"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** แถวรายงานที่รองรับทั้งโหมดอ่านอย่างเดียว และโหมดแก้จำนวน */
export type ReportLine = {
  level_name: string;
  item_name: string;
  unit: string;
  /** จำนวนที่แสดง (หลังรวม / ตาม waste แล้ว) — ใช้เมื่อไม่มี raw/waste แยก */
  quantity: number;
  amount_mat: number;
  amount_lab: number;
  item_id?: string | null;
  item_code?: string | null;
  item_type?: string | null;
  unit_price?: number | null;
  /** ถ้ามีจะใช้สลับ เผื่อ/ไม่เผื่อ ได้ถูกต้อง */
  quantity_raw?: number;
  quantity_with_waste?: number;
  amount_raw?: number;
  amount_with_waste?: number;
};

type Props = {
  title?: string;
  rows: ReportLine[];
  waste: boolean;
  onWasteChange: (v: boolean) => void;
  onReload: () => void;
  emptyText?: string;
  reportAsBar?: boolean;
  onReportAsBarChange?: (v: boolean) => void;
  barFromKg?: (
    row: { item_id: string | null },
    qtyKg: number
  ) => number | null;
  loading?: boolean;
  /** คีย์แถว → จำนวนที่ผู้ใช้แก้ (string เพื่อรองรับ input) */
  qtyOverrides?: Record<string, string>;
  /** สร้างคีย์ unique ของแถว (ต้องตรงกับตอน save) */
  rowKey?: (r: ReportLine) => string;
  onQtyChange?: (r: ReportLine, value: string) => void;
  onClearOverrides?: () => void;
  onSaveToBoq?: () => void | Promise<void>;
  saving?: boolean;
};

const defaultRowKey = (r: ReportLine) =>
  `${r.level_name || "-"}|${r.item_id || ""}|${r.item_name}|${r.unit}|${r.item_type || ""}`;

export default function ReportByLevel({
  title = "Report",
  rows,
  waste,
  onWasteChange,
  onReload,
  emptyText = "ยังไม่มีข้อมูล — ไป Check แล้วกด Refresh ก่อน",
  reportAsBar = false,
  onReportAsBarChange,
  barFromKg,
  loading = false,
  qtyOverrides,
  rowKey = defaultRowKey,
  onQtyChange,
  onClearOverrides,
  onSaveToBoq,
  saving = false,
}: Props) {
  const showBar = !!reportAsBar && !!barFromKg;
  const editable = typeof onQtyChange === "function";
  const overrideCount = qtyOverrides
    ? Object.keys(qtyOverrides).filter(
        (k) => qtyOverrides[k] != null && String(qtyOverrides[k]).trim() !== ""
      ).length
    : 0;

  const qtyOf = (r: ReportLine) => {
    const key = rowKey(r);
    const ov = qtyOverrides?.[key];
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov);
    }
    if (r.quantity_raw != null || r.quantity_with_waste != null) {
      return waste
        ? Number(r.quantity_with_waste ?? r.quantity_raw) || 0
        : Number(r.quantity_raw ?? r.quantity) || 0;
    }
    return Number(r.quantity) || 0;
  };

  const amtOf = (r: ReportLine) => {
    const key = rowKey(r);
    const ov = qtyOverrides?.[key];
    const price = Number(r.unit_price) || 0;
    if (ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov))) {
      return Number(ov) * price;
    }
    if (r.amount_raw != null || r.amount_with_waste != null) {
      return waste
        ? Number(r.amount_with_waste ?? r.amount_raw) || 0
        : Number(r.amount_raw) || 0;
    }
    // fallback: แยก mat/lab ตาม item_type
    const isMat = (r.item_type || "material") === "material";
    return isMat ? Number(r.amount_mat) || 0 : Number(r.amount_lab) || 0;
  };

  const isOverridden = (r: ReportLine) => {
    const key = rowKey(r);
    const ov = qtyOverrides?.[key];
    return ov != null && String(ov).trim() !== "" && Number.isFinite(Number(ov));
  };

  const visible = rows.filter((r) => {
    const q = qtyOf(r);
    const a = amtOf(r);
    return Math.abs(q) > 0.00005 || Math.abs(a) > 0.005;
  });

  const totalMaterial = visible.reduce((s, r) => {
    const isMat = (r.item_type || "material") === "material";
    // ถ้าไม่มี item_type ใช้ amount_mat
    if (r.item_type == null && (r.amount_mat || r.amount_lab)) {
      return s + (Number(r.amount_mat) || 0);
    }
    return s + (isMat ? amtOf(r) : 0);
  }, 0);

  const totalLabor = visible.reduce((s, r) => {
    const isLab = r.item_type === "labor";
    if (r.item_type == null && (r.amount_mat || r.amount_lab)) {
      return s + (Number(r.amount_lab) || 0);
    }
    return s + (isLab ? amtOf(r) : 0);
  }, 0);

  // จัดกลุ่มตามชั้น
  const byLevel = Array.from(
    visible.reduce((m, r) => {
      const lv = r.level_name || "-";
      if (!m.has(lv)) m.set(lv, []);
      m.get(lv)!.push(r);
      return m;
    }, new Map<string, ReportLine[]>())
  );

  return (
    <div className="space-y-5">
      <Card className="border-slate-700 bg-slate-900 text-slate-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">{title}</CardTitle>
          <CardDescription className="text-slate-400">
            รวมทุกชิ้นงาน · สลับเผื่อเสียหาย / เทียบเส้น
            {editable ? " · แก้จำนวนแล้วบันทึกไปยัง BOQ ได้" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={waste ? "outline" : "default"}
              className={!waste ? "bg-sky-600 hover:bg-sky-500" : "border-slate-600"}
              onClick={() => onWasteChange(false)}
            >
              ไม่เผื่อ
            </Button>
            <Button
              size="sm"
              variant={waste ? "default" : "outline"}
              className={waste ? "bg-sky-600 hover:bg-sky-500" : "border-slate-600"}
              onClick={() => onWasteChange(true)}
            >
              เผื่อเสียหาย
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-slate-600 text-slate-200"
              onClick={onReload}
              disabled={loading}
            >
              {loading ? "กำลังโหลด..." : "รีโหลด"}
            </Button>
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
            {editable && onSaveToBoq && (
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-500"
                onClick={() => void onSaveToBoq()}
                disabled={saving || overrideCount === 0}
              >
                {saving ? "กำลังบันทึก..." : "บันทึกไปยัง BOQ"}
              </Button>
            )}
            {onReportAsBarChange && (
              <label className="ml-1 flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={reportAsBar}
                  onChange={(e) => onReportAsBarChange(e.target.checked)}
                />
                แสดงเทียบเป็นเส้น
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-800 p-4">
              <p className="text-xs text-slate-400">รายการ</p>
              <p className="text-2xl font-semibold">{visible.length}</p>
            </div>
            <div className="rounded-xl bg-emerald-900/40 p-4 ring-1 ring-emerald-500/30">
              <p className="text-xs text-emerald-300/80">ค่าวัสดุ</p>
              <p className="text-xl font-semibold tabular-nums text-emerald-300">
                {totalMaterial.toLocaleString("th-TH", {
                  maximumFractionDigits: 0,
                })}
              </p>
            </div>
            <div className="rounded-xl bg-amber-900/30 p-4 ring-1 ring-amber-500/30">
              <p className="text-xs text-amber-300/80">ค่าแรง</p>
              <p className="text-xl font-semibold tabular-nums text-amber-200">
                {totalLabor.toLocaleString("th-TH", {
                  maximumFractionDigits: 0,
                })}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">
                รวม{" "}
                {(totalMaterial + totalLabor).toLocaleString("th-TH", {
                  maximumFractionDigits: 0,
                })}{" "}
                บาท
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
            ราคา snapshot ตอน Refresh
            {editable ? " · แก้จำนวนในช่องแล้วกดบันทึกไปยัง BOQ" : ""}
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
              {byLevel.map(([level, levelRows]) => {
                const sumMat = levelRows.reduce((s, r) => {
                  const isMat = (r.item_type || "material") === "material";
                  if (r.item_type == null && (r.amount_mat || r.amount_lab)) {
                    return s + (Number(r.amount_mat) || 0);
                  }
                  return s + (isMat ? amtOf(r) : 0);
                }, 0);
                const sumLab = levelRows.reduce((s, r) => {
                  const isLab = r.item_type === "labor";
                  if (r.item_type == null && (r.amount_mat || r.amount_lab)) {
                    return s + (Number(r.amount_lab) || 0);
                  }
                  return s + (isLab ? amtOf(r) : 0);
                }, 0);

                const colSpan = showBar ? 7 : 6;

                return (
                  <div
                    key={level}
                    className="overflow-x-auto rounded-lg border border-slate-700"
                  >
                    <div className="bg-slate-800 px-3 py-2 text-sm font-semibold text-sky-300">
                      {level}
                    </div>
                    <table className="w-full min-w-[800px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-700 bg-slate-800/80 text-slate-400">
                          <th className="px-3 py-2 text-left">รายการ</th>
                          <th className="px-3 py-2 text-left">ประเภท</th>
                          <th className="px-3 py-2 text-right">จำนวน</th>
                          <th className="px-3 py-2 text-left">หน่วย</th>
                          {showBar && (
                            <th className="px-3 py-2 text-right">เทียบเส้น</th>
                          )}
                          <th className="px-3 py-2 text-right">ราคาวัสดุ</th>
                          <th className="px-3 py-2 text-right">ราคาค่าแรง</th>
                          <th className="px-3 py-2 text-right">เงินวัสดุ</th>
                          <th className="px-3 py-2 text-right">เงินค่าแรง</th>
                        </tr>
                      </thead>
                      <tbody>
                        {levelRows.map((r, i) => {
                          const qtyAuto =
                            r.quantity_raw != null || r.quantity_with_waste != null
                              ? waste
                                ? Number(r.quantity_with_waste ?? r.quantity_raw) || 0
                                : Number(r.quantity_raw ?? r.quantity) || 0
                              : Number(r.quantity) || 0;
                          const qty = qtyOf(r);
                          const amt = amtOf(r);
                          const overridden = isOverridden(r);
                          const isMat =
                            r.item_type == null
                              ? (Number(r.amount_mat) || 0) > 0 ||
                                (Number(r.amount_lab) || 0) === 0
                              : r.item_type === "material";
                          const price = Number(r.unit_price) || 0;
                          const bars =
                            showBar && barFromKg
                              ? barFromKg({ item_id: r.item_id ?? null }, qty)
                              : null;

                          return (
                            <tr key={i} className="border-b border-slate-800">
                              <td className="px-3 py-2">
                                <div>{r.item_name}</div>
                                {r.item_code && (
                                  <div className="text-xs text-slate-500">
                                    {r.item_code}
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
                                          ? qtyOverrides![rowKey(r)]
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
                                        รีเซ็ต (
                                        {qtyAuto.toLocaleString("th-TH", {
                                          maximumFractionDigits: 3,
                                        })}
                                        )
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="tabular-nums">
                                    {qty.toLocaleString("th-TH", {
                                      maximumFractionDigits: 3,
                                    })}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-slate-400">
                                {r.unit}
                              </td>
                              {showBar && (
                                <td className="px-3 py-2 text-right text-slate-500">
                                  {bars != null
                                    ? `${bars.toFixed(2)} เส้น`
                                    : "—"}
                                </td>
                              )}
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? price : 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {(isMat ? 0 : price).toLocaleString()}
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
                        <tr className="bg-slate-800/80 font-semibold">
                          <td className="px-3 py-3" colSpan={colSpan}>
                            รวม {level}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                            {sumMat.toLocaleString()}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                            {sumLab.toLocaleString()}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })}

              <div className="overflow-x-auto rounded-lg border border-slate-700">
                <table className="w-full min-w-[800px] text-sm">
                  <tbody>
                    <tr className="bg-slate-800/80 font-semibold">
                      <td className="px-3 py-3" colSpan={showBar ? 7 : 6}>
                        รวมทั้งสิ้น
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-sky-300">
                        {totalMaterial.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-violet-300">
                        {totalLabor.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="bg-amber-950/40 font-semibold">
                      <td className="px-3 py-3" colSpan={showBar ? 7 : 6}>
                        รวมวัสดุ + ค่าแรง
                      </td>
                      <td
                        className="px-3 py-3 text-right tabular-nums text-amber-300"
                        colSpan={2}
                      >
                        {(totalMaterial + totalLabor).toLocaleString()}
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
