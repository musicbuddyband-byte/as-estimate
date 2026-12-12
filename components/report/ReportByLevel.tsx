"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type ReportLine = {
  level_name: string;
  item_name: string;
  unit: string;
  quantity: number;
  amount_mat: number;
  amount_lab: number;
  /** ใช้แปลง กก. → เส้น (optional) */
  item_id?: string | null;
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
};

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
}: Props) {
  const showBar = !!reportAsBar && !!barFromKg;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>
              สรุปตามชั้นจากผล Refresh ทั้งหมดในโปรเจกต์
              {waste ? " · เผื่อเสียหาย" : " · ไม่เผื่อเสียหาย"}
              {showBar ? " · เทียบเส้น" : ""}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <Button
              size="sm"
              variant={waste ? "default" : "outline"}
              onClick={() => onWasteChange(true)}
            >
              เผื่อเสียหาย
            </Button>
            <Button
              size="sm"
              variant={!waste ? "default" : "outline"}
              onClick={() => onWasteChange(false)}
            >
              ไม่เผื่อ
            </Button>
            <Button size="sm" variant="outline" onClick={onReload}>
              รีโหลด
            </Button>
            {onReportAsBarChange && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={reportAsBar}
                  onChange={(e) => onReportAsBarChange(e.target.checked)}
                />
                แสดงเทียบเป็นเส้น
              </label>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">
            {emptyText}
          </p>
        ) : (
          <div className="overflow-x-auto space-y-4">
            {Array.from(
              rows.reduce((m, r) => {
                if (!m.has(r.level_name)) m.set(r.level_name, []);
                m.get(r.level_name)!.push(r);
                return m;
              }, new Map<string, ReportLine[]>())
            ).map(([level, levelRows]) => {
              const sumMat = levelRows.reduce((s, r) => s + r.amount_mat, 0);
              const sumLab = levelRows.reduce((s, r) => s + r.amount_lab, 0);
              const colSpanLabel = showBar ? 4 : 3;

              return (
                <div key={level} className="border rounded-md overflow-hidden">
                  <div className="bg-slate-100 px-3 py-2 text-sm font-semibold text-sky-700">
                    {level}
                  </div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-slate-500">
                        <th className="text-left px-3 py-2">รายการ</th>
                        <th className="text-left px-3 py-2">หน่วย</th>
                        <th className="text-right px-3 py-2">จำนวน</th>
                        {showBar && (
                          <th className="text-right px-3 py-2">เทียบเส้น</th>
                        )}
                        <th className="text-right px-3 py-2">เงินวัสดุ</th>
                        <th className="text-right px-3 py-2">เงินค่าแรง</th>
                        <th className="text-right px-3 py-2">รวม</th>
                      </tr>
                    </thead>
                    <tbody>
                      {levelRows.map((r, i) => {
                        const bars =
                          showBar && barFromKg
                            ? barFromKg(
                                { item_id: r.item_id ?? null },
                                r.quantity
                              )
                            : null;

                        return (
                          <tr key={i} className="border-b">
                            <td className="px-3 py-2">{r.item_name}</td>
                            <td className="px-3 py-2">{r.unit}</td>
                            <td className="px-3 py-2 text-right">
                              {r.quantity.toLocaleString("th-TH", {
                                maximumFractionDigits: 3,
                              })}
                            </td>
                            {showBar && (
                              <td className="px-3 py-2 text-right text-slate-500">
                                {bars != null
                                  ? `${bars.toFixed(2)} เส้น`
                                  : "—"}
                              </td>
                            )}
                            <td className="px-3 py-2 text-right">
                              {r.amount_mat.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {r.amount_lab.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {(r.amount_mat + r.amount_lab).toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-green-50 font-medium">
                        <td className="px-3 py-2" colSpan={colSpanLabel}>
                          รวม {level}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {sumMat.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {sumLab.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {(sumMat + sumLab).toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}