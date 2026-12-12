"use client";

import { Fragment } from "react";

export type CheckResultLine = {
  item_name: string;
  item_type: string;
  unit: string;
  quantity_raw: number;
  unit_price: number;
  amount_raw: number;
  group_name?: string;
  source_key?: string;
};

export type CheckGroup = {
  label: string;
  rows: CheckResultLine[];
};

type Props = {
  groups: CheckGroup[];
  emptyText?: string;
};

export default function CheckResultTable({
  groups,
  emptyText = "ยังไม่มีผล — เลือกชิ้นงานแล้วกด Refresh",
}: Props) {
  const allRows = groups.flatMap((g) => g.rows);

  if (allRows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">{emptyText}</p>
    );
  }

  const sumMat = allRows
    .filter((r) => r.item_type === "material")
    .reduce((s, r) => s + (r.amount_raw || 0), 0);
  const sumLab = allRows
    .filter((r) => r.item_type !== "material")
    .reduce((s, r) => s + (r.amount_raw || 0), 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b text-left text-slate-500">
            <th className="py-2 pr-2">รายการ</th>
            <th className="py-2 pr-2">ที่มา</th>
            <th className="py-2 pr-2 text-right">ปริมาณ</th>
            <th className="py-2 pr-2">หน่วย</th>
            <th className="py-2 pr-2 text-right">ราคาวัสดุ</th>
            <th className="py-2 pr-2 text-right">ราคาค่าแรง</th>
            <th className="py-2 pr-2 text-right">เงินวัสดุ</th>
            <th className="py-2 text-right">เงินค่าแรง</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.label}>
              <tr className="bg-slate-50">
                <td
                  colSpan={8}
                  className="py-1.5 pl-2 text-xs font-semibold text-sky-600"
                >
                  {group.label}
                </td>
              </tr>
              {group.rows.map((r, i) => {
                const isMat = r.item_type === "material";
                return (
                  <tr
                    key={`${group.label}-${i}`}
                    className="border-b border-slate-100"
                  >
                    <td className="py-2 pr-2 pl-3">{r.item_name}</td>
                    <td className="py-2 pr-2 text-slate-400">
                      {r.source_key || "-"}
                    </td>
                    <td className="py-2 pr-2 text-right">
                      {Number(r.quantity_raw).toLocaleString("th-TH", {
                        maximumFractionDigits: 3,
                      })}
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
            </Fragment>
          ))}
          <tr>
            <td colSpan={6} className="pt-3 text-right text-slate-500">
              รวมวัสดุ
            </td>
            <td className="pt-3 text-right font-medium">
              {sumMat.toLocaleString()}
            </td>
            <td className="pt-3 text-right">0</td>
          </tr>
          <tr>
            <td colSpan={6} className="text-right text-slate-500">
              รวมค่าแรง
            </td>
            <td className="text-right">0</td>
            <td className="text-right font-medium">
              {sumLab.toLocaleString()}
            </td>
          </tr>
          <tr className="bg-green-50 font-medium">
            <td colSpan={6} className="py-2 text-right">
              รวมทั้งหมด
            </td>
            <td colSpan={2} className="py-2 text-right">
              {(sumMat + sumLab).toLocaleString()}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}