"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/org/OrgPayrollFinance.tsx
 * หน้าการเงินนักบัญชี — งวดเดือน/ไตรมาส · ขอจ่าย/อนุมัติ/จ่ายแล้ว · ดันเข้าโครงการ
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  fetchOrgTimeEntries,
  pushWagesToFinance,
  markWageFinancePaid,
  todayYmd,
} from "@/lib/site-crew";
import { uploadSitePhoto } from "@/lib/site-storage";

type Batch = {
  id: string;
  title: string;
  period_type: string;
  date_from: string;
  date_to: string;
  status: string;
  total_amount: number;
  slip_url?: string | null;
  note?: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  draft: "ร่าง",
  requested: "ขอจ่าย",
  approved: "อนุมัติจ่าย",
  paid: "จ่ายแล้ว",
};

function OrgPayrollFinanceInner({
  organizationId,
  isAdmin,
}: {
  organizationId: string;
  isAdmin: boolean;
}) {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(todayYmd());
  const [periodType, setPeriodType] = useState<"month" | "quarter" | "custom">(
    "month"
  );
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof fetchOrgTimeEntries>>
  >([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [payModeByEntry, setPayModeByEntry] = useState<
    Record<string, "full" | "half" | "hourly">
  >({});
  const [hoursByEntry, setHoursByEntry] = useState<Record<string, string>>({});
  const [printProjectIds, setPrintProjectIds] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const [data, { data: b }] = await Promise.all([
        fetchOrgTimeEntries({ organizationId, fromDate, toDate }),
        supabase
          .from("payroll_batches")
          .select("*")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      // ซ่อมสถานะ: รายการในงวด paid แต่ยังไม่มี finance_entry_id → ถือว่าส่งแล้ว
      let rowsOut = data;
      const unpaidIds = data
        .filter((r) => !r.finance_entry_id)
        .map((r) => r.id);
      if (unpaidIds.length) {
        const { data: lines } = await supabase
          .from("payroll_batch_lines")
          .select("time_entry_id, batch_id, project_id")
          .in("time_entry_id", unpaidIds);
        if (lines?.length) {
          const batchIds = Array.from(
            new Set(lines.map((l) => (l as { batch_id: string }).batch_id))
          );
          const { data: paidBatches } = await supabase
            .from("payroll_batches")
            .select("id")
            .in("id", batchIds)
            .eq("status", "paid");
          const paidSet = new Set(
            (paidBatches || []).map((x) => (x as { id: string }).id)
          );
          const toMark = lines.filter((l) =>
            paidSet.has((l as { batch_id: string }).batch_id)
          );
          // ผูกกับรายจ่ายค่าแรงล่าสุดของโปรเจกต์ (เพื่อโชว์รายละเอียดได้)
          for (const l of toMark) {
            const row = l as {
              time_entry_id: string;
              project_id: string;
            };
            const { data: lastCash } = await supabase
              .from("project_cash_entries")
              .select("id")
              .eq("project_id", row.project_id)
              .eq("category", "ค่าแรง")
              .order("entry_date", { ascending: false })
              .limit(1)
              .maybeSingle();
            const cid = (lastCash as { id?: string } | null)?.id;
            if (cid) {
              await supabase
                .from("crew_time_entries")
                .update({ finance_entry_id: cid })
                .eq("id", row.time_entry_id)
                .is("finance_entry_id", null);
            }
          }
          if (toMark.length) {
            rowsOut = await fetchOrgTimeEntries({
              organizationId,
              fromDate,
              toDate,
            });
          }
        }
      }

      setRows(rowsOut);
      setBatches((b || []) as Batch[]);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [organizationId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const byProject = useMemo(() => {
    const map = new Map<string, { name: string; rows: typeof rows }>();
    for (const r of rows) {
      if (r.status === "leave") continue;
      let g = map.get(r.project_id);
      if (!g) {
        g = { name: r.project_name, rows: [] };
        map.set(r.project_id, g);
      }
      g.rows.push(r);
    }
    return map;
  }, [rows]);

  const amountFor = (r: (typeof rows)[0]) => {
    const mode = payModeByEntry[r.id] || "full";
    const rate = r.amount; // amount เดิม = ค่าแรงเต็มวันจาก wage_rate
    if (mode === "half") return Math.round(rate * 0.5);
    if (mode === "hourly") {
      const h = Number(hoursByEntry[r.id] || 0);
      const hourly = rate / 8;
      return Math.round(hourly * h);
    }
    return rate;
  };

  const createBatch = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // หลักการสถานะรายการเข้างาน:
    // - finance_entry_id มีแล้ว → ส่งบัญชีแล้ว (ปิด)
    // - อยู่ในงวด status=paid → ถือว่าปิดแล้ว (แม้ผูกบัญชีคลาด ให้นับเป็นส่งแล้ว)
    // - อยู่ในงวด requested/approved → ติดงวด (กำลังดำเนินการ ห้ามสร้างซ้ำ)
    // - draft/cancelled → ไม่บล็อก
    const candidateIds = rows
      .filter((r) => r.status !== "leave" && !r.finance_entry_id)
      .map((r) => r.id);

    const inProgressBatch = new Set<string>(); // requested | approved
    const paidClosed = new Set<string>(); // batch paid แล้ว

    if (candidateIds.length) {
      const { data: existingLines } = await supabase
        .from("payroll_batch_lines")
        .select("time_entry_id, batch_id")
        .in("time_entry_id", candidateIds);
      const batchIds = Array.from(
        new Set(
          (existingLines || []).map(
            (l) => (l as { batch_id: string }).batch_id
          )
        )
      );
      const statusByBatch: Record<string, string> = {};
      if (batchIds.length) {
        const { data: bstat } = await supabase
          .from("payroll_batches")
          .select("id, status")
          .in("id", batchIds);
        for (const b of bstat || []) {
          const row = b as { id: string; status: string };
          statusByBatch[row.id] = row.status;
        }
      }
      for (const l of existingLines || []) {
        const row = l as { time_entry_id: string; batch_id: string };
        if (!row.time_entry_id) continue;
        const st = statusByBatch[row.batch_id] || "";
        if (st === "paid") paidClosed.add(row.time_entry_id);
        else if (st === "requested" || st === "approved" || st === "draft") {
          inProgressBatch.add(row.time_entry_id);
        }
      }
    }

    const eligible = rows.filter(
      (r) =>
        r.status !== "leave" &&
        !r.finance_entry_id &&
        !paidClosed.has(r.id) &&
        !inProgressBatch.has(r.id)
    );
    const skippedSent = rows.filter(
      (r) =>
        r.status !== "leave" &&
        (!!r.finance_entry_id || paidClosed.has(r.id))
    ).length;
    const skippedBatch = rows.filter(
      (r) =>
        r.status !== "leave" &&
        !r.finance_entry_id &&
        !paidClosed.has(r.id) &&
        inProgressBatch.has(r.id)
    ).length;

    if (!eligible.length) {
      setMsg(
        `ไม่มีรายการใหม่ให้สร้างงวด` +
          (skippedSent ? ` · ปิดบัญชี/ส่งแล้ว ${skippedSent} รายการ` : "") +
          (skippedBatch
            ? ` · ติดงวด (รออนุมัติ/จ่าย) ${skippedBatch} รายการ`
            : "")
      );
      return;
    }

    let total = 0;
    for (const r of eligible) total += amountFor(r);

    const title =
      periodType === "quarter"
        ? `ค่าแรงไตรมาส ${fromDate} → ${toDate}`
        : periodType === "month"
          ? `ค่าแรงเดือน ${fromDate.slice(0, 7)}`
          : `ค่าแรง ${fromDate} → ${toDate}`;

    const { data: batch, error } = await supabase
      .from("payroll_batches")
      .insert({
        organization_id: organizationId,
        title,
        period_type: periodType,
        date_from: fromDate,
        date_to: toDate,
        status: "requested",
        total_amount: total,
        requested_by: user?.id || null,
        requested_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error) {
      setMsg(error.message);
      return;
    }

    const lines = eligible.map((r) => ({
      batch_id: batch.id,
      project_id: r.project_id,
      time_entry_id: r.id,
      member_name: r.member_name,
      work_date: r.work_date,
      pay_mode: payModeByEntry[r.id] || "full",
      hours: Number(hoursByEntry[r.id] || 0),
      amount: amountFor(r),
    }));
    if (lines.length) {
      const { error: lineErr } = await supabase
        .from("payroll_batch_lines")
        .insert(lines);
      if (lineErr) {
        setMsg(lineErr.message);
        return;
      }
    }
    setMsg(
      `สร้างงวด「${title}」ขอจ่าย · ฿${total.toLocaleString("th-TH")} · ${eligible.length} รายการ` +
        (skippedSent ? ` · ข้ามส่งแล้ว ${skippedSent}` : "") +
        (skippedBatch ? ` · ข้ามติดงวด ${skippedBatch}` : "")
    );
    await load();
  };

  const setBatchStatus = async (
    batch: Batch,
    status: "approved" | "paid",
    slipFile?: File | null
  ) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const patch: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (status === "approved") {
      patch.approved_by = user?.id || null;
      patch.approved_at = new Date().toISOString();
    }
    if (status === "paid") {
      patch.paid_by = user?.id || null;
      patch.paid_at = new Date().toISOString();
      if (slipFile) {
        try {
          const up = await uploadSitePhoto({
            projectId: organizationId,
            file: slipFile,
            folder: "payroll-slips",
          });
          patch.slip_url = up.url;
        } catch (e: unknown) {
          setMsg(e instanceof Error ? e.message : "อัปโหลดสลิปไม่สำเร็จ");
          return;
        }
      }
    }
    const { error } = await supabase
      .from("payroll_batches")
      .update(patch)
      .eq("id", batch.id);
    if (error) {
      setMsg(error.message);
      return;
    }

    // จ่ายแล้ว → ส่งเข้าบัญชีโครงการ + บังคับปิด finance_entry_id ทุกรายการในงวด
    if (status === "paid") {
      const { data: lines } = await supabase
        .from("payroll_batch_lines")
        .select("id, project_id, time_entry_id, amount")
        .eq("batch_id", batch.id);

      const byProjectId = new Map<string, string[]>();
      const allTimeIds: string[] = [];
      for (const l of lines || []) {
        const row = l as {
          project_id: string;
          time_entry_id?: string | null;
        };
        if (!byProjectId.has(row.project_id)) byProjectId.set(row.project_id, []);
        if (row.time_entry_id) {
          byProjectId.get(row.project_id)!.push(row.time_entry_id);
          allTimeIds.push(row.time_entry_id);
        }
      }

      const cashIds: string[] = [];
      for (const [pid] of byProjectId) {
        try {
          const result = await pushWagesToFinance({
            projectId: pid,
            fromDate: batch.date_from,
            toDate: batch.date_to,
            asAdmin: true,
            title: `${batch.title} · จ่ายแล้ว`,
          });
          if (result.entryId) cashIds.push(result.entryId);
        } catch {
          /* อาจส่งไปแล้วบางส่วน */
        }
      }

      // ปิดรายการที่ push ข้าม (เช่น หารหลายไซต์ / ส่งไปแล้วบางส่วน)
      // ใช้ cash entry ล่าสุดของงวด ถ้าไม่มี ให้สร้างตัวอ้างอิงสถานะบน time entry
      const markerId = cashIds[0] || null;
      if (allTimeIds.length) {
        if (markerId) {
          await supabase
            .from("crew_time_entries")
            .update({ finance_entry_id: markerId })
            .in("id", allTimeIds)
            .is("finance_entry_id", null);
        } else {
          // ไม่มีรายจ่ายใหม่ (ส่งครบก่อนหน้า) — ยังต้องกันสร้างงวดซ้ำ:
          // ผูก batch id ลง note ชั่วคราวไม่ได้ → อัปเดตด้วย select รายจ่ายค่าแรงล่าสุดต่อโปรเจกต์
          for (const [pid, tids] of byProjectId) {
            const { data: lastCash } = await supabase
              .from("project_cash_entries")
              .select("id")
              .eq("project_id", pid)
              .eq("category", "ค่าแรง")
              .order("entry_date", { ascending: false })
              .limit(1)
              .maybeSingle();
            const cid = (lastCash as { id?: string } | null)?.id;
            if (cid && tids.length) {
              await supabase
                .from("crew_time_entries")
                .update({ finance_entry_id: cid })
                .in("id", tids)
                .is("finance_entry_id", null);
            }
          }
        }
      }

      setMsg(
        "จ่ายแล้ว · สถานะรายการเป็นส่งบัญชีแล้ว · ยอดเข้าบัญชีรายจ่ายโครงการ"
      );
    } else {
      setMsg(`อัปเดตเป็น ${STATUS_LABEL[status]}`);
    }
    await load();
  };

  /** เปลี่ยนรูปสลิป (ไม่เปลี่ยนสถานะงวด) */
  const replaceSlip = async (batch: Batch, file: File) => {
    const supabase = createClient();
    try {
      const up = await uploadSitePhoto({
        projectId: organizationId,
        file,
        folder: "payroll-slips",
      });
      const { error } = await supabase
        .from("payroll_batches")
        .update({
          slip_url: up.url,
          updated_at: new Date().toISOString(),
        })
        .eq("id", batch.id);
      if (error) throw error;
      setMsg(`อัปเดตสลิปงวด「${batch.title}」แล้ว`);
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เปลี่ยนสลิปไม่สำเร็จ");
    }
  };

  /**
   * ลบประวัติงวด
   * - ถ้าเป็นจ่ายแล้ว: ปลด finance_entry_id ของรายการในงวด เพื่อสร้างงวดใหม่ได้
   * - ไม่ลบรายจ่ายในบัญชีโครงการอัตโนมัติ (ให้ลบมือที่หน้าเงินโครงการถ้าต้องการ)
   */
  const deleteBatch = async (batch: Batch) => {
    const warn =
      batch.status === "paid"
        ? `ลบงวด「${batch.title}」ที่จ่ายแล้ว?\nจะปลดล็อกค่าแรงในงวดนี้ให้สร้างใหม่ได้\nรายจ่ายในบัญชีโครงการจะไม่ถูกลบอัตโนมัติ`
        : `ลบงวด「${batch.title}」สถานะ ${STATUS_LABEL[batch.status] || batch.status}?`;
    if (!confirm(warn)) return;

    const supabase = createClient();
    try {
      if (batch.status === "paid") {
        const { data: lines } = await supabase
          .from("payroll_batch_lines")
          .select("time_entry_id")
          .eq("batch_id", batch.id);
        const tids = (lines || [])
          .map((l) => (l as { time_entry_id?: string }).time_entry_id)
          .filter(Boolean) as string[];
        if (tids.length) {
          await supabase
            .from("crew_time_entries")
            .update({ finance_entry_id: null })
            .in("id", tids);
        }
      }

      // ลบ lines ก่อน (เผื่อไม่มี cascade)
      await supabase
        .from("payroll_batch_lines")
        .delete()
        .eq("batch_id", batch.id);
      const { error } = await supabase
        .from("payroll_batches")
        .delete()
        .eq("id", batch.id);
      if (error) throw error;
      setMsg(`ลบงวด「${batch.title}」แล้ว`);
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบงวดไม่สำเร็จ");
    }
  };

  const printPayrollPdf = () => {
    const selected = Object.entries(printProjectIds)
      .filter(([, v]) => v)
      .map(([k]) => k);
    const useAll = selected.length === 0;
    const groups = Array.from(byProject.entries()).filter(
      ([pid]) => useAll || selected.includes(pid)
    );
    if (!groups.length) {
      setMsg("ไม่มีรายการให้พิมพ์ — โหลดช่วงวันที่หรือติ๊กโปรเจกต์");
      return;
    }
    const esc = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    let body = "";
    let grand = 0;
    for (const [pid, g] of groups) {
      let sub = 0;
      const rows = g.rows
        .map((r) => {
          const amt = amountFor(r);
          sub += amt;
          const photos = [
            r.check_in_photo_url
              ? `<a href="${esc(r.check_in_photo_url)}">เข้า</a>`
              : "",
            r.check_out_photo_url
              ? `<a href="${esc(r.check_out_photo_url)}">ออก</a>`
              : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<tr>
            <td>${esc(r.work_date)}</td>
            <td>${esc(r.member_name)}</td>
            <td>${esc(r.check_in || "—")}–${esc(r.check_out || "—")}</td>
            <td>${esc(payModeByEntry[r.id] || "full")}</td>
            <td class="r">${amt.toLocaleString("th-TH")}</td>
            <td>${photos}</td>
          </tr>`;
        })
        .join("");
      grand += sub;
      body += `<h2>${esc(g.name)}</h2>
        <table><thead><tr>
          <th>วันที่</th><th>ชื่อ</th><th>เข้า-ออก</th><th>โหมด</th><th>ยอด</th><th>รูป</th>
        </tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="4">รวมโปรเจกต์</td><td class="r"><b>${sub.toLocaleString("th-TH")}</b></td><td></td></tr></tfoot>
        </table>`;
    }
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>รายงานค่าแรง</title>
      <style>
        body{font-family:sans-serif;padding:16px;color:#111}
        h1{font-size:18px} h2{font-size:14px;margin-top:20px}
        table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}
        th,td{border:1px solid #ccc;padding:4px 6px;text-align:left}
        .r{text-align:right}
        @media print{button{display:none}}
      </style></head><body>
      <h1>รายงานค่าแรง · ${esc(fromDate)} → ${esc(toDate)}</h1>
      <p>พิมพ์เมื่อ ${new Date().toLocaleString("th-TH")} · รวมทั้งสิ้น ฿${grand.toLocaleString("th-TH")}</p>
      ${body}
      <p style="margin-top:24px;font-size:11px;color:#666">เลือกพิมพ์จากแผงการเงินนักบัญชี</p>
      </body></html>`;
    const w = window.open("", "_blank");
    if (!w) {
      setMsg("เบราว์เซอร์บล็อกหน้าต่างพิมพ์");
      return;
    }
    w.document.write(html);
    w.document.close();
    setTimeout(() => {
      try {
        w.focus();
        w.print();
      } catch {
        /* ignore */
      }
    }, 300);
  };

  if (!isAdmin) return null;

  const input =
    "rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100";

  return (
    <div className="relative overflow-hidden rounded-[1.5rem] border border-violet-500/25 bg-gradient-to-br from-violet-500/10 via-slate-900/90 to-indigo-950/40 p-5 shadow-xl shadow-violet-950/20 backdrop-blur-sm space-y-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="relative space-y-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-300/90">
          Payroll finance
        </p>
        <h3 className="mt-0.5 text-sm font-semibold text-white">
          การเงิน · ค่าแรง (นักบัญชี)
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          งวดเดือน/ไตรมาส · ขอจ่าย → อนุมัติ → จ่ายแล้ว (+สลิป) · จ่ายแล้ว = ส่งบัญชีโครงการแล้ว (ไม่สร้างงวดซ้ำ)
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="text-[10px] text-slate-500">งวด</label>
          <select
            className={input}
            value={periodType}
            onChange={(e) =>
              setPeriodType(e.target.value as "month" | "quarter" | "custom")
            }
          >
            <option value="month">รายเดือน</option>
            <option value="quarter">ไตรมาส</option>
            <option value="custom">กำหนดเอง</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] text-slate-500">จาก</label>
          <input
            type="date"
            className={input}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div>
          <label className="text-[10px] text-slate-500">ถึง</label>
          <input
            type="date"
            className={input}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs text-white"
          onClick={() => void load()}
        >
          โหลดรายการ
        </button>
        <button
          type="button"
          className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs text-white"
          onClick={() => void createBatch()}
        >
          สร้างงวด + ขอจ่าย
        </button>
        <button
          type="button"
          className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-200"
          onClick={() => printPayrollPdf()}
        >
          พิมพ์ / PDF
        </button>
      </div>
      {byProject.size > 0 && (
        <div className="rounded-xl border border-slate-800 p-2 text-[11px] text-slate-400 space-y-1">
          <div className="text-slate-300">เลือกโปรเจกต์ที่พิมพ์ (ไม่ติ๊ก = ทุกโปรเจกต์)</div>
          <div className="flex flex-wrap gap-2">
            {Array.from(byProject.entries()).map(([pid, g]) => (
              <label key={pid} className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!printProjectIds[pid]}
                  onChange={(e) =>
                    setPrintProjectIds((s) => ({
                      ...s,
                      [pid]: e.target.checked,
                    }))
                  }
                />
                {g.name}
              </label>
            ))}
          </div>
        </div>
      )}

      {msg && (
        <div className="text-[11px] text-amber-100 border border-amber-500/20 bg-amber-500/10 rounded-lg px-2 py-1">
          {msg}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">กำลังโหลด...</p>
      ) : (
        <div className="space-y-3">
          {Array.from(byProject.entries()).map(([pid, g]) => (
            <div key={pid} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="text-sm text-white font-medium mb-2">{g.name}</div>
              <ul className="space-y-1 max-h-48 overflow-y-auto">
                {g.rows.map((r) => (
                  <li
                    key={r.id}
                    className={`grid grid-cols-12 gap-1 items-center text-[11px] ${
                      r.finance_entry_id
                        ? "text-slate-500 opacity-60"
                        : "text-slate-300"
                    }`}
                  >
                    <span className="col-span-2">{r.work_date}</span>
                    <span className="col-span-2 truncate">{r.member_name}</span>
                    <span className="col-span-2">
                      {r.check_in || "—"}–{r.check_out || "—"}
                    </span>
                    <select
                      className="col-span-2 rounded border border-slate-700 bg-slate-950 text-[10px] py-0.5"
                      value={payModeByEntry[r.id] || "full"}
                      onChange={(e) =>
                        setPayModeByEntry((s) => ({
                          ...s,
                          [r.id]: e.target.value as "full" | "half" | "hourly",
                        }))
                      }
                    >
                      <option value="full">เต็มวัน</option>
                      <option value="half">ครึ่งวัน</option>
                      <option value="hourly">รายชม.</option>
                    </select>
                    {(payModeByEntry[r.id] || "full") === "hourly" ? (
                      <input
                        className="col-span-1 rounded border border-slate-700 bg-slate-950 px-1 text-[10px]"
                        placeholder="ชม."
                        value={hoursByEntry[r.id] || ""}
                        onChange={(e) =>
                          setHoursByEntry((s) => ({
                            ...s,
                            [r.id]: e.target.value,
                          }))
                        }
                      />
                    ) : (
                      <span className="col-span-1" />
                    )}
                    <span className="col-span-2 text-right">
                      ฿{amountFor(r).toLocaleString("th-TH")}
                    </span>
                    <span className="col-span-1 text-[10px] text-slate-500 flex gap-1 justify-end">
                      {r.check_in_photo_url && (
                        <a href={r.check_in_photo_url} target="_blank" rel="noreferrer" title="รูปเข้า">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={r.check_in_photo_url} alt="in" className="h-8 w-8 rounded object-cover border border-white/10" />
                        </a>
                      )}
                      {r.check_out_photo_url && (
                        <a href={r.check_out_photo_url} target="_blank" rel="noreferrer" title="รูปออก">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={r.check_out_photo_url} alt="out" className="h-8 w-8 rounded object-cover border border-white/10" />
                        </a>
                      )}
                      {r.finance_entry_id ? "ส่งบัญชีแล้ว" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-slate-800 pt-3 space-y-2">
        <div className="text-xs font-medium text-slate-200">ประวัติงวดจ่าย</div>
        {batches.length === 0 ? (
          <p className="text-[11px] text-slate-500">ยังไม่มีงวด</p>
        ) : (
          <ul className="space-y-2">
            {batches.map((b) => (
              <li
                key={b.id}
                className="rounded-xl border border-white/10 bg-black/20 p-2.5 text-xs text-slate-300"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="text-white font-medium">{b.title}</span>
                    <span className="text-slate-500 ml-2">
                      {b.date_from} → {b.date_to}
                    </span>
                    <div className="text-[10px] text-slate-500">
                      {STATUS_LABEL[b.status] || b.status} · ฿
                      {Number(b.total_amount).toLocaleString("th-TH")}
                      {b.slip_url && (
                        <>
                          {" · "}
                          <a
                            href={b.slip_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-300 underline"
                          >
                            สลิป
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 items-center">
                    {b.status === "requested" && (
                      <button
                        type="button"
                        className="rounded bg-sky-700 px-2 py-1 text-[10px] text-white"
                        onClick={() => void setBatchStatus(b, "approved")}
                      >
                        อนุมัติจ่าย
                      </button>
                    )}
                    {(b.status === "approved" || b.status === "requested") && (
                      <label className="rounded bg-emerald-700 px-2 py-1 text-[10px] text-white cursor-pointer">
                        จ่ายแล้ว + สลิป
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = "";
                            void setBatchStatus(b, "paid", f);
                          }}
                        />
                      </label>
                    )}
                    <label className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 cursor-pointer hover:bg-slate-800">
                      {b.slip_url ? "เปลี่ยนสลิป" : "แนบสลิป"}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) void replaceSlip(b, f);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="rounded border border-red-500/40 px-2 py-1 text-[10px] text-red-300 hover:bg-red-500/10"
                      onClick={() => void deleteBatch(b)}
                    >
                      ลบงวด
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
    </div>
  );
}

export default function OrgPayrollFinance(props: any) {
  return (
    <FeatureGate featureKey="org_payroll" title="ไม่มีสิทธิ์จัดการส่วนนี้">
      <OrgPayrollFinanceInner {...props} />
    </FeatureGate>
  );
}
