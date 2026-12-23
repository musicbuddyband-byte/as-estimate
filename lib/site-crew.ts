/**
 * P4 · เข้างาน / ลา / ค่าแรง · ส่งออก · ส่งเข้าเงินโครงการ
 * วางที่: lib/site-crew.ts
 */
import { createClient } from "@/lib/supabase";

/** บทบาทใน organization_members */
export type OrgMemberRole = "owner" | "admin" | "member" | "viewer" | string;

/** ใครเห็น/แก้เงินพนักงาน + อนุมัติลา + แก้เวลา */
export function isOrgMoneyAdmin(role: string | null | undefined): boolean {
  const r = String(role || "").toLowerCase().trim();
  return r === "owner" || r === "admin" || r === "admin บริษัท";
}

export async function fetchMyOrgRole(
  organizationId: string | null | undefined
): Promise<OrgMemberRole | null> {
  if (!organizationId) return null;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !data) return null;
  return (data as { role: string }).role || null;
}

export type TimeStatus = "present" | "leave" | "half" | "overtime";

export const TIME_STATUS_LABEL: Record<TimeStatus, string> = {
  present: "เข้างาน",
  leave: "ลา",
  half: "ครึ่งวัน",
  overtime: "ล่วงเวลา",
};

export type LeaveType = "personal" | "sick" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  personal: "ลากิจ",
  sick: "ลาป่วย",
  other: "อื่น ๆ",
};

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: "รออนุมัติ",
  approved: "อนุมัติแล้ว",
  rejected: "ไม่อนุมัติ",
  cancelled: "ยกเลิก",
};

export type CrewTimeEntry = {
  id: string;
  project_id: string;
  member_id: string;
  work_date: string;
  status: TimeStatus;
  check_in?: string | null;
  check_out?: string | null;
  hours: number;
  wage_rate: number;
  amount: number;
  task_id?: string | null;
  note?: string | null;
  recorded_by_email?: string | null;
  finance_entry_id?: string | null;
  member_name?: string;
  member_role?: string;
  task_title?: string;
};

export type LeaveRequest = {
  id: string;
  project_id: string;
  member_id: string;
  date_from: string;
  date_to: string;
  leave_type: LeaveType;
  reason?: string | null;
  status: LeaveStatus;
  requested_by_email?: string | null;
  reviewed_by_email?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  member_name?: string;
};

export async function fetchTimeEntries(
  projectId: string,
  fromDate?: string,
  toDate?: string
): Promise<CrewTimeEntry[]> {
  const supabase = createClient();
  let q = supabase
    .from("crew_time_entries")
    .select("*")
    .eq("project_id", projectId)
    .order("work_date", { ascending: false })
    .limit(800);
  if (fromDate) q = q.gte("work_date", fromDate);
  if (toDate) q = q.lte("work_date", toDate);
  const { data, error } = await q;
  if (error) {
    console.warn("fetchTimeEntries", error.message);
    return [];
  }

  const memberIds = Array.from(
    new Set((data || []).map((r) => (r as { member_id: string }).member_id))
  );
  const taskIds = Array.from(
    new Set(
      (data || [])
        .map((r) => (r as { task_id?: string | null }).task_id)
        .filter(Boolean) as string[]
    )
  );

  const nameMap: Record<string, { name: string; role?: string }> = {};
  if (memberIds.length) {
    const { data: members } = await supabase
      .from("crew_members")
      .select("id, name, role")
      .in("id", memberIds);
    for (const m of members || []) {
      const row = m as { id: string; name: string; role?: string };
      nameMap[row.id] = { name: row.name, role: row.role };
    }
  }

  const taskMap: Record<string, string> = {};
  if (taskIds.length) {
    const { data: tasks } = await supabase
      .from("project_tasks")
      .select("id, title")
      .in("id", taskIds);
    for (const t of tasks || []) {
      const row = t as { id: string; title?: string };
      taskMap[row.id] = row.title || "";
    }
  }

  // To-do หลายรายการต่อวัน (crew_time_tasks)
  const multiTasks: Record<string, string[]> = {};
  const entryIds = (data || []).map((r) => (r as { id: string }).id);
  if (entryIds.length) {
    try {
      const { data: ctt } = await supabase
        .from("crew_time_tasks")
        .select("time_entry_id, task_id")
        .in("time_entry_id", entryIds);
      const extraIds = Array.from(
        new Set(
          (ctt || []).map((x) => (x as { task_id: string }).task_id).filter(Boolean)
        )
      );
      if (extraIds.length) {
        const { data: tasks2 } = await supabase
          .from("project_tasks")
          .select("id, title")
          .in("id", extraIds);
        for (const t of tasks2 || []) {
          const row = t as { id: string; title?: string };
          taskMap[row.id] = row.title || "";
        }
      }
      for (const x of ctt || []) {
        const row = x as { time_entry_id: string; task_id: string };
        if (!multiTasks[row.time_entry_id]) multiTasks[row.time_entry_id] = [];
        const title = taskMap[row.task_id] || row.task_id;
        if (!multiTasks[row.time_entry_id].includes(title)) {
          multiTasks[row.time_entry_id].push(title);
        }
      }
    } catch {
      /* ตารางยังไม่มี */
    }
  }

  return (data || []).map((r) => {
    const row = r as CrewTimeEntry;
    const info = nameMap[row.member_id];
    const multi = multiTasks[row.id];
    const single = row.task_id ? taskMap[row.task_id] : undefined;
    const task_title = multi?.length
      ? multi.join(", ")
      : single;
    return {
      ...row,
      hours: Number(row.hours) || 0,
      wage_rate: Number(row.wage_rate) || 0,
      amount: Number(row.amount) || 0,
      member_name: info?.name,
      member_role: info?.role,
      task_title,
    };
  });
}

export function calcWageAmount(opts: {
  status: TimeStatus;
  wageRate: number;
  hours?: number;
}): number {
  const rate = Number(opts.wageRate) || 0;
  if (opts.status === "leave") return 0;
  if (opts.status === "half") return Math.round(rate * 0.5);
  if (opts.status === "overtime") {
    const h = Number(opts.hours) || 0;
    const base = rate;
    const otExtra = h > 0 ? (h / 8) * rate * 0.5 : 0;
    return Math.round(base + otExtra);
  }
  return Math.round(rate);
}

export async function upsertTimeEntry(opts: {
  projectId: string;
  memberId: string;
  workDate: string;
  status: TimeStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  hours?: number;
  wageRate: number;
  taskId?: string | null;
  note?: string | null;
}): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const amount = calcWageAmount({
    status: opts.status,
    wageRate: opts.wageRate,
    hours: opts.hours,
  });
  const payload = {
    project_id: opts.projectId,
    member_id: opts.memberId,
    work_date: opts.workDate,
    status: opts.status,
    check_in: opts.checkIn || null,
    check_out: opts.checkOut || null,
    hours: Number(opts.hours) || 0,
    wage_rate: Number(opts.wageRate) || 0,
    amount,
    task_id: opts.taskId || null,
    note: opts.note || null,
    recorded_by: user?.id || null,
    recorded_by_email: user?.email || null,
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id")
    .eq("project_id", opts.projectId)
    .eq("member_id", opts.memberId)
    .eq("work_date", opts.workDate)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("crew_time_entries")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("crew_time_entries").insert(payload);
    if (error) throw error;
  }
}

export async function deleteTimeEntry(
  id: string,
  opts?: { asAdmin?: boolean }
): Promise<void> {
  if (!opts?.asAdmin) {
    throw new Error("พนักงานลบรายการเข้างานไม่ได้ — แจ้งแอดมินบริษัทเท่านั้น");
  }
  const supabase = createClient();
  const { error } = await supabase
    .from("crew_time_entries")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

/** เวลาท้องถิ่น HH:mm ณ ตอนกด */
export function nowTimeHm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function todayYmd(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * พนักงานกดเข้างาน — บันทึกเวลา ณ ตอนกด แก้เองไม่ได้
 * source: self | qr
 */
export async function selfClockIn(opts: {
  projectId: string;
  memberId: string;
  wageRate: number;
  source?: "self" | "qr";
  taskId?: string | null;
}): Promise<void> {
  const supabase = createClient();
  const date = todayYmd();
  const t = nowTimeHm();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id, check_in, status")
    .eq("project_id", opts.projectId)
    .eq("member_id", opts.memberId)
    .eq("work_date", date)
    .maybeSingle();

  if (existing?.id && (existing as { check_in?: string }).check_in) {
    throw new Error("วันนี้เข้างานแล้ว — ถ้าผิดพลาดให้แจ้งแอดมินบริษัท");
  }

  const amount = calcWageAmount({
    status: "present",
    wageRate: opts.wageRate,
  });
  const payload = {
    project_id: opts.projectId,
    member_id: opts.memberId,
    work_date: date,
    status: "present" as TimeStatus,
    check_in: t,
    check_out: null,
    hours: 0,
    wage_rate: Number(opts.wageRate) || 0,
    amount,
    task_id: opts.taskId || null,
    note: opts.source === "qr" ? "เข้างานด้วย QR" : "เข้างานด้วยตนเอง",
    recorded_by: user?.id || null,
    recorded_by_email: user?.email || null,
    updated_at: new Date().toISOString(),
  };

  if (existing?.id) {
    const { error } = await supabase
      .from("crew_time_entries")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("crew_time_entries").insert(payload);
    if (error) throw error;
  }
}

/**
 * ผูก/เปลี่ยนงาน To-do บนรายการเข้างาน — พนักงานและแอดมินใช้ได้
 * ไม่แก้เวลาเข้า–ออก
 */
export async function linkTimeEntryTask(opts: {
  projectId: string;
  memberId: string;
  workDate: string;
  taskId: string | null;
}): Promise<void> {
  const supabase = createClient();
  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id")
    .eq("project_id", opts.projectId)
    .eq("member_id", opts.memberId)
    .eq("work_date", opts.workDate)
    .maybeSingle();

  if (!existing?.id) {
    throw new Error("ยังไม่มีรายการเข้างานวันนี้ — กดเข้างานก่อน แล้วค่อยผูกงาน");
  }

  const { error } = await supabase
    .from("crew_time_entries")
    .update({
      task_id: opts.taskId || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
  if (error) throw error;
}

/** พนักงานกดออกงาน — เวลา ณ ตอนกด */
export async function selfClockOut(opts: {
  projectId: string;
  memberId: string;
}): Promise<void> {
  const supabase = createClient();
  const date = todayYmd();
  const t = nowTimeHm();

  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id, check_in, check_out")
    .eq("project_id", opts.projectId)
    .eq("member_id", opts.memberId)
    .eq("work_date", date)
    .maybeSingle();

  if (!existing?.id || !(existing as { check_in?: string }).check_in) {
    throw new Error("ยังไม่ได้กดเข้างานวันนี้");
  }
  if ((existing as { check_out?: string }).check_out) {
    throw new Error("วันนี้กดออกงานแล้ว — ถ้าผิดพลาดให้แจ้งแอดมินบริษัท");
  }

  const { error } = await supabase
    .from("crew_time_entries")
    .update({
      check_out: t,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
  if (error) throw error;
}

export async function updateMemberWage(
  memberId: string,
  dailyWage: number
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("crew_members")
    .update({
      daily_wage: Number(dailyWage) || 0,
      updated_at: new Date().toISOString(),
    })
    .eq("id", memberId);
  if (error) throw error;
}

/** สรุปค่าแรงตามช่วง */
export function summarizeWages(entries: CrewTimeEntry[]) {
  const byMember: Record<
    string,
    { name: string; days: number; amount: number; present: number; leave: number }
  > = {};
  let total = 0;
  for (const e of entries) {
    total += e.amount;
    const key = e.member_id;
    if (!byMember[key]) {
      byMember[key] = {
        name: e.member_name || e.member_id,
        days: 0,
        amount: 0,
        present: 0,
        leave: 0,
      };
    }
    if (e.status === "leave") byMember[key].leave += 1;
    else {
      byMember[key].days += e.status === "half" ? 0.5 : 1;
      byMember[key].present += 1;
    }
    byMember[key].amount += e.amount;
  }
  return {
    total,
    byMember: Object.entries(byMember).map(([id, v]) => ({ id, ...v })),
  };
}

// ---------- ลาเป็นช่วง ----------

export async function fetchLeaveRequests(
  projectId: string
): Promise<LeaveRequest[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("crew_leave_requests")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    console.warn("fetchLeaveRequests", error.message);
    return [];
  }
  const memberIds = Array.from(
    new Set((data || []).map((r) => (r as { member_id: string }).member_id))
  );
  const nameMap: Record<string, string> = {};
  if (memberIds.length) {
    const { data: members } = await supabase
      .from("crew_members")
      .select("id, name")
      .in("id", memberIds);
    for (const m of members || []) {
      const row = m as { id: string; name: string };
      nameMap[row.id] = row.name;
    }
  }
  return (data || []).map((r) => {
    const row = r as LeaveRequest;
    return { ...row, member_name: nameMap[row.member_id] };
  });
}

export async function createLeaveRequest(opts: {
  projectId: string;
  memberId: string;
  dateFrom: string;
  dateTo: string;
  leaveType: LeaveType;
  reason?: string;
}): Promise<void> {
  if (opts.dateTo < opts.dateFrom) {
    throw new Error("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase.from("crew_leave_requests").insert({
    project_id: opts.projectId,
    member_id: opts.memberId,
    date_from: opts.dateFrom,
    date_to: opts.dateTo,
    leave_type: opts.leaveType,
    reason: opts.reason || null,
    status: "pending",
    requested_by_email: user?.email || null,
  });
  if (error) throw error;
}

/** อนุมัติลา → สร้าง/อัปเดต time entry เป็น leave ในช่วงวัน (admin บริษัทเท่านั้น) */
export async function reviewLeaveRequest(opts: {
  id: string;
  status: "approved" | "rejected" | "cancelled";
  reviewNote?: string;
  /** ต้อง true จาก UI ที่ตรวจ role แล้ว */
  asAdmin?: boolean;
}): Promise<void> {
  if (!opts.asAdmin) {
    throw new Error("อนุมัติวันลาได้เฉพาะ Admin บริษัท / Owner เท่านั้น");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: leave, error: fetchErr } = await supabase
    .from("crew_leave_requests")
    .select("*")
    .eq("id", opts.id)
    .single();
  if (fetchErr || !leave) throw fetchErr || new Error("ไม่พบคำขอลา");

  const { error } = await supabase
    .from("crew_leave_requests")
    .update({
      status: opts.status,
      reviewed_by_email: user?.email || null,
      reviewed_at: new Date().toISOString(),
      review_note: opts.reviewNote || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", opts.id);
  if (error) throw error;

  if (opts.status !== "approved") return;

  const row = leave as LeaveRequest & { project_id: string; member_id: string };
  const { data: member } = await supabase
    .from("crew_members")
    .select("daily_wage")
    .eq("id", row.member_id)
    .maybeSingle();
  const wage = Number((member as { daily_wage?: number } | null)?.daily_wage) || 0;

  const dates = eachDateInclusive(row.date_from, row.date_to);
  for (const d of dates) {
    await upsertTimeEntry({
      projectId: row.project_id,
      memberId: row.member_id,
      workDate: d,
      status: "leave",
      wageRate: wage,
      note: `ลาอนุมัติ: ${LEAVE_TYPE_LABEL[row.leave_type] || row.leave_type}${
        row.reason ? ` · ${row.reason}` : ""
      }`,
    });
  }
}

function eachDateInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  const a = new Date(from + "T12:00:00");
  const b = new Date(to + "T12:00:00");
  for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

// ---------- ส่งออก CSV / HTML พิมพ์ ----------

export function buildWageCsv(
  entries: CrewTimeEntry[],
  projectName: string
): string {
  const lines = [
    ["โปรเจกต์", projectName],
    ["วันที่ส่งออก", new Date().toLocaleString("th-TH")],
    [],
    [
      "วันที่",
      "ชื่อ",
      "บทบาท",
      "สถานะ",
      "เข้า",
      "ออก",
      "ชม.",
      "อัตรา",
      "จำนวนเงิน",
      "งานที่ผูก",
      "หมายเหตุ",
      "บันทึกโดย",
    ],
  ];
  for (const e of entries) {
    lines.push([
      e.work_date,
      e.member_name || "",
      e.member_role || "",
      TIME_STATUS_LABEL[e.status] || e.status,
      e.check_in || "",
      e.check_out || "",
      String(e.hours || 0),
      String(e.wage_rate || 0),
      String(e.amount || 0),
      e.task_title || "",
      (e.note || "").replace(/\n/g, " "),
      e.recorded_by_email || "",
    ]);
  }
  const sum = summarizeWages(entries);
  lines.push([]);
  lines.push(["สรุปรายคน"]);
  lines.push(["ชื่อ", "วันทำงาน", "ลา(วัน)", "รวมเงิน"]);
  for (const m of sum.byMember) {
    lines.push([m.name, String(m.days), String(m.leave), String(m.amount)]);
  }
  lines.push(["รวมทั้งหมด", "", "", String(sum.total)]);

  return lines
    .map((row) =>
      row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");
}

export function downloadCsv(filename: string, content: string) {
  const blob = new Blob(["\uFEFF" + content], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildWagePrintHtml(opts: {
  projectName: string;
  from: string;
  to: string;
  entries: CrewTimeEntry[];
}): string {
  const sum = summarizeWages(opts.entries);
  const rows = opts.entries
    .map(
      (e) => `<tr>
      <td>${esc(e.work_date)}</td>
      <td>${esc(e.member_name || "")}</td>
      <td>${esc(TIME_STATUS_LABEL[e.status] || e.status)}</td>
      <td>${esc(e.check_in || "")}</td>
      <td>${esc(e.check_out || "")}</td>
      <td class="r">${esc(e.task_title || "")}</td>
      <td class="r">${Number(e.amount).toLocaleString("th-TH")}</td>
    </tr>`
    )
    .join("");
  const sumRows = sum.byMember
    .map(
      (m) => `<tr>
      <td colspan="5">${esc(m.name)}</td>
      <td class="r">${m.days} วัน · ลา ${m.leave}</td>
      <td class="r"><b>${m.amount.toLocaleString("th-TH")}</b></td>
    </tr>`
    )
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>สรุปค่าแรง · ${esc(opts.projectName)}</title>
<style>
  body{font-family:system-ui,sans-serif;padding:24px;color:#111}
  h1{font-size:18px;margin:0 0 4px}
  .meta{color:#555;font-size:12px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}
  th{background:#f3f4f6}
  .r{text-align:right}
  .total{font-size:14px;margin-top:12px}
  @media print{button{display:none}}
</style></head><body>
<h1>สรุปค่าแรง / เข้างาน</h1>
<div class="meta">${esc(opts.projectName)} · ${esc(opts.from)} → ${esc(opts.to)} · พิมพ์ ${new Date().toLocaleString("th-TH")}</div>
<table>
<thead><tr><th>วันที่</th><th>ชื่อ</th><th>สถานะ</th><th>เข้า</th><th>ออก</th><th>งานที่ผูก</th><th class="r">จำนวนเงิน</th></tr></thead>
<tbody>${rows || `<tr><td colspan="7">ไม่มีรายการ</td></tr>`}</tbody>
</table>
<h2 style="font-size:14px;margin-top:20px">สรุปรายคน</h2>
<table>
<thead><tr><th colspan="5">ชื่อ</th><th class="r">วัน/ลา</th><th class="r">รวม</th></tr></thead>
<tbody>${sumRows}</tbody>
</table>
<p class="total"><b>รวมทั้งสิ้น ฿${sum.total.toLocaleString("th-TH")}</b></p>
</body></html>`;
}

function esc(s: string) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- ส่งยอดเข้าเงินโครงการ ----------

/**
 * รวมค่าแรงในช่วงที่ยังไม่ส่ง → สร้างรายจ่ายใน project_cash_entries
 * กันซ้ำด้วย finance_entry_id บน time entry
 */
export async function pushWagesToFinance(opts: {
  projectId: string;
  fromDate: string;
  toDate: string;
  title?: string;
  asAdmin?: boolean;
}): Promise<{ amount: number; entryId: string; entryCount: number }> {
  if (!opts.asAdmin) {
    throw new Error("ส่งค่าแรงเข้าเงินโครงการได้เฉพาะ Admin บริษัท / Owner");
  }
  const supabase = createClient();

  // A) ลิงก์หลายไซต์ — ใช้ส่วนแบ่ง share_amount ของโปรเจกต์นี้ที่ยังไม่ส่ง
  const { data: links } = await supabase
    .from("crew_time_projects")
    .select("id, time_entry_id, share_amount, finance_entry_id")
    .eq("project_id", opts.projectId)
    .is("finance_entry_id", null);

  const linkRows = (links || []) as {
    id: string;
    time_entry_id: string;
    share_amount?: number | null;
    finance_entry_id?: string | null;
  }[];

  const entryIdsFromLinks = Array.from(
    new Set(linkRows.map((l) => l.time_entry_id))
  );

  // B) แถวที่ primary = โปรเจกต์นี้ และยังไม่มีลิงก์ / หรือยังไม่ส่งทั้งก้อน
  const { data: primary, error } = await supabase
    .from("crew_time_entries")
    .select("id, amount, finance_entry_id, status, work_date")
    .eq("project_id", opts.projectId)
    .gte("work_date", opts.fromDate)
    .lte("work_date", opts.toDate)
    .is("finance_entry_id", null);
  if (error) throw error;

  const primaryRows = ((primary || []) as {
    id: string;
    amount: number;
    status: string;
    work_date: string;
  }[]).filter((r) => r.status !== "leave");

  // โหลดจำนวนโปรเจกต์ต่อ entry เพื่อหาร
  const allEntryIds = Array.from(
    new Set([...entryIdsFromLinks, ...primaryRows.map((r) => r.id)])
  );
  const shareCount: Record<string, number> = {};
  const shareAmt: Record<string, number> = {};
  if (allEntryIds.length) {
    const { data: allLinks } = await supabase
      .from("crew_time_projects")
      .select("time_entry_id, project_id, share_amount")
      .in("time_entry_id", allEntryIds);
    const byEntry: Record<string, { n: number; shares: number[] }> = {};
    for (const L of allLinks || []) {
      const row = L as {
        time_entry_id: string;
        share_amount?: number | null;
      };
      if (!byEntry[row.time_entry_id])
        byEntry[row.time_entry_id] = { n: 0, shares: [] };
      byEntry[row.time_entry_id].n += 1;
      if (row.share_amount != null)
        byEntry[row.time_entry_id].shares.push(Number(row.share_amount));
    }
    for (const id of allEntryIds) {
      shareCount[id] = byEntry[id]?.n || 1;
    }
  }

  // คำนวณยอดของโปรเจกต์นี้
  let amount = 0;
  const linkIdsToMark: string[] = [];
  const entryIdsToMarkFull: string[] = []; // primary-only วันเดียวไซต์เดียว

  // จาก links ที่ project นี้
  const entryAmountCache: Record<string, number> = {};
  if (entryIdsFromLinks.length) {
    const { data: ents } = await supabase
      .from("crew_time_entries")
      .select("id, amount, status, work_date")
      .in("id", entryIdsFromLinks);
    for (const e of ents || []) {
      const row = e as {
        id: string;
        amount: number;
        status: string;
        work_date: string;
      };
      if (row.status === "leave") continue;
      if (row.work_date < opts.fromDate || row.work_date > opts.toDate) continue;
      entryAmountCache[row.id] = Number(row.amount) || 0;
    }
  }
  for (const L of linkRows) {
    const total = entryAmountCache[L.time_entry_id];
    if (total == null) continue;
    const n = Math.max(1, shareCount[L.time_entry_id] || 1);
    const share =
      L.share_amount != null && Number(L.share_amount) > 0
        ? Number(L.share_amount)
        : Math.round(total / n);
    amount += share;
    linkIdsToMark.push(L.id);
  }

  // primary ที่ไม่มี link ไปโปรเจกต์อื่น (หรือมีแค่ 1)
  for (const r of primaryRows) {
    const n = shareCount[r.id] || 1;
    // ถ้ามี link ไปหลายโปรเจกต์ และมี link ของโปรเจกต์นี้แล้ว ข้าม (นับจาก link แล้ว)
    if (n > 1 && linkIdsToMark.length) {
      const already = linkRows.some((l) => l.time_entry_id === r.id);
      if (already) continue;
    }
    if (n > 1) {
      amount += Math.round((Number(r.amount) || 0) / n);
      // mark via ensuring link row later — mark entry partial via link only
      // if no link rows exist, create accounting on entry with note
      entryIdsToMarkFull.push(r.id); // will only mark if n===1 below
    } else {
      amount += Number(r.amount) || 0;
      entryIdsToMarkFull.push(r.id);
    }
  }

  // ถ้า n>1 แต่ไม่มี link row ของโปรเจกต์นี้ใน linkRows — ยังบวกไปแล้วด้านบนด้วย primary; อย่า mark full
  const fullMark = entryIdsToMarkFull.filter((id) => (shareCount[id] || 1) <= 1);

  if (amount <= 0) {
    throw new Error("ไม่มีรายการค่าแรงที่ยังไม่ส่งในช่วงนี้");
  }

  const title =
    opts.title ||
    `ค่าแรงทีม ${opts.fromDate} → ${opts.toDate}`;

  const { data: entry, error: insErr } = await supabase
    .from("project_cash_entries")
    .insert({
      project_id: opts.projectId,
      entry_type: "expense",
      title,
      amount,
      entry_date: opts.toDate,
      category: "ค่าแรง",
      work_category: "ค่าดำเนินการ",
      cost_group: "labor",
      note: `ส่งจากเข้างาน · หารตามจำนวนไซต์ · ${linkIdsToMark.length + fullMark.length} รายการ`,
      is_settled: false,
    })
    .select("id")
    .single();
  if (insErr) throw insErr;

  if (linkIdsToMark.length) {
    await supabase
      .from("crew_time_projects")
      .update({ finance_entry_id: entry.id })
      .in("id", linkIdsToMark);
  }
  if (fullMark.length) {
    await supabase
      .from("crew_time_entries")
      .update({ finance_entry_id: entry.id })
      .in("id", fullMark);
  }

  return {
    amount,
    entryId: entry.id as string,
    entryCount: linkIdsToMark.length + fullMark.length,
  };
}

// ---------- เข้างานหลายโปรเจกต์ / หลาย To-do (ผลงาน) ----------

export type MyCrewSeat = {
  memberId: string;
  projectId: string;
  projectName: string;
  name: string;
  dailyWage: number;
  isActive: boolean;
};

/** รายชื่อทีมที่ผูก user_id = ตัวเอง (หลายไซต์) */
export async function fetchMyCrewSeats(): Promise<MyCrewSeat[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("crew_members")
    .select("id, project_id, name, daily_wage, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true);
  if (error) {
    console.warn("fetchMyCrewSeats", error.message);
    return [];
  }
  const rows = data || [];
  const projectIds = Array.from(
    new Set(rows.map((r) => (r as { project_id: string }).project_id))
  );
  const nameMap: Record<string, string> = {};
  if (projectIds.length) {
    const { data: projs } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", projectIds);
    for (const p of projs || []) {
      const row = p as { id: string; name: string };
      nameMap[row.id] = row.name;
    }
  }
  return rows.map((r) => {
    const row = r as {
      id: string;
      project_id: string;
      name: string;
      daily_wage?: number;
      is_active: boolean;
    };
    return {
      memberId: row.id,
      projectId: row.project_id,
      projectName: nameMap[row.project_id] || row.project_id,
      name: row.name,
      dailyWage: Number(row.daily_wage) || 0,
      isActive: row.is_active,
    };
  });
}

export async function linkCrewMemberUser(
  memberId: string,
  userId: string | null
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("crew_members")
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .eq("id", memberId);
  if (error) throw error;
}

export async function fetchTasksForProjects(
  projectIds: string[]
): Promise<{ id: string; project_id: string; title: string; status: string }[]> {
  if (!projectIds.length) return [];
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_tasks")
    .select("id, project_id, title, status")
    .in("project_id", projectIds)
    .not("status", "in", '("done","cancelled")')
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) {
    console.warn("fetchTasksForProjects", error.message);
    return [];
  }
  return (data || []) as {
    id: string;
    project_id: string;
    title: string;
    status: string;
  }[];
}

/**
 * เข้างานหลายไซต์ในวันเดียว
 * - ค่าแรงรวมวันเก็บที่ time entry (primary = โปรเจกต์แรก)
 * - รายการโปรเจกต์ → crew_time_projects (หารต้นทุน)
 * - To-do หลายอัน → crew_time_tasks (ผลงานเท่านั้น)
 */
export async function multiClockIn(opts: {
  seats: { projectId: string; memberId: string }[];
  wageRate: number;
  taskIds?: { projectId: string; taskId: string }[];
  source?: "self" | "qr" | "photo";
  checkInPhotoUrl?: string | null;
}): Promise<{ timeEntryId: string }> {
  if (!opts.seats.length) throw new Error("เลือกอย่างน้อย 1 โปรเจกต์");
  const supabase = createClient();
  const date = todayYmd();
  const t = nowTimeHm();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const primary = opts.seats[0];
  const amount = calcWageAmount({
    status: "present",
    wageRate: opts.wageRate,
  });

  // ใช้ primary seat เป็นแถวหลัก (unique project+member+date)
  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id, check_in, check_out")
    .eq("project_id", primary.projectId)
    .eq("member_id", primary.memberId)
    .eq("work_date", date)
    .maybeSingle();

  if (
    existing?.id &&
    (existing as { check_in?: string }).check_in &&
    !(existing as { check_out?: string | null }).check_out
  ) {
    throw new Error("วันนี้เข้างานแล้วและยังไม่ออกงาน — กดออกงานก่อน หรือแจ้งแอดมิน");
  }
  // ถ้าออกงานแล้วในวันเดียวกัน → เริ่มรอบใหม่ (อัปเดตแถวเดิม)
  const reopenSameDay = !!(
    existing?.id &&
    (existing as { check_in?: string }).check_in &&
    (existing as { check_out?: string | null }).check_out
  );

  const payload = {
    project_id: primary.projectId,
    member_id: primary.memberId,
    work_date: date,
    status: "present" as TimeStatus,
    check_in: t,
    check_out: null as string | null,
    hours: 0,
    wage_rate: Number(opts.wageRate) || 0,
    amount,
    task_id: opts.taskIds?.[0]?.taskId || null,
    note:
      (opts.source === "qr"
        ? "เข้างานด้วย QR"
        : opts.source === "photo"
          ? "เข้างานพร้อมรูป"
          : "เข้างานด้วยตนเอง") +
      ` · ${opts.seats.length} ไซต์`,
    recorded_by: user?.id || null,
    recorded_by_email: user?.email || null,
    check_in_photo_url: opts.checkInPhotoUrl || null,
    updated_at: new Date().toISOString(),
  };

  let timeEntryId: string;
  if (existing?.id) {
    const { error } = await supabase
      .from("crew_time_entries")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw error;
    timeEntryId = existing.id as string;
  } else {
    const { data: ins, error } = await supabase
      .from("crew_time_entries")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw error;
    timeEntryId = ins.id as string;
  }

  // โปรเจกต์ทั้งหมด (ลบของเก่าก่อนถ้ามี)
  await supabase.from("crew_time_projects").delete().eq("time_entry_id", timeEntryId);
  const nSeats = Math.max(1, opts.seats.length);
  const share = Math.round(amount / nSeats);
  const projRows = opts.seats.map((s) => ({
    time_entry_id: timeEntryId,
    project_id: s.projectId,
    member_id: s.memberId,
    share_amount: share,
  }));
  const { error: pErr } = await supabase.from("crew_time_projects").insert(projRows);
  if (pErr) throw pErr;

  await supabase.from("crew_time_tasks").delete().eq("time_entry_id", timeEntryId);
  if (opts.taskIds?.length) {
    const taskRows = opts.taskIds.map((t) => ({
      time_entry_id: timeEntryId,
      project_id: t.projectId,
      task_id: t.taskId,
    }));
    const { error: tErr } = await supabase.from("crew_time_tasks").insert(taskRows);
    if (tErr) throw tErr;
  }

  return { timeEntryId };
}

export async function multiClockOut(opts: {
  primaryProjectId: string;
  primaryMemberId: string;
  checkOutPhotoUrl?: string | null;
}): Promise<void> {
  const supabase = createClient();
  const date = todayYmd();
  const t = nowTimeHm();
  const { data: existing } = await supabase
    .from("crew_time_entries")
    .select("id, check_in, check_out")
    .eq("project_id", opts.primaryProjectId)
    .eq("member_id", opts.primaryMemberId)
    .eq("work_date", date)
    .maybeSingle();
  if (!existing?.id || !(existing as { check_in?: string }).check_in) {
    throw new Error("ยังไม่ได้กดเข้างานวันนี้");
  }
  if ((existing as { check_out?: string }).check_out) {
    throw new Error("วันนี้กดออกงานแล้ว — ถ้าผิดพลาดให้แจ้งแอดมินบริษัท");
  }
  const { error } = await supabase
    .from("crew_time_entries")
    .update({
      check_out: t,
      check_out_photo_url: opts.checkOutPhotoUrl || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
  if (error) throw error;
}

export async function setTimeEntryProjectsAndTasks(opts: {
  timeEntryId: string;
  seats: { projectId: string; memberId: string }[];
  taskIds: { projectId: string; taskId: string }[];
}): Promise<void> {
  if (!opts.seats.length) throw new Error("ต้องมีอย่างน้อย 1 โปรเจกต์");
  const supabase = createClient();
  await supabase.from("crew_time_projects").delete().eq("time_entry_id", opts.timeEntryId);
  // ดึง amount ของ entry เพื่อหารใหม่
  const { data: ent } = await supabase
    .from("crew_time_entries")
    .select("amount")
    .eq("id", opts.timeEntryId)
    .maybeSingle();
  const total = Number((ent as { amount?: number } | null)?.amount) || 0;
  const n = Math.max(1, opts.seats.length);
  const share = Math.round(total / n);
  const { error: pErr } = await supabase.from("crew_time_projects").insert(
    opts.seats.map((s) => ({
      time_entry_id: opts.timeEntryId,
      project_id: s.projectId,
      member_id: s.memberId,
      share_amount: share,
    }))
  );
  if (pErr) throw pErr;
  await supabase.from("crew_time_tasks").delete().eq("time_entry_id", opts.timeEntryId);
  if (opts.taskIds.length) {
    const { error: tErr } = await supabase.from("crew_time_tasks").insert(
      opts.taskIds.map((t) => ({
        time_entry_id: opts.timeEntryId,
        project_id: t.projectId,
        task_id: t.taskId,
      }))
    );
    if (tErr) throw tErr;
  }
}

export async function fetchEntryProjects(timeEntryId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("crew_time_projects")
    .select("project_id, member_id")
    .eq("time_entry_id", timeEntryId);
  return (data || []) as { project_id: string; member_id: string | null }[];
}

export async function fetchEntryTasks(timeEntryId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("crew_time_tasks")
    .select("project_id, task_id")
    .eq("time_entry_id", timeEntryId);
  return (data || []) as { project_id: string; task_id: string }[];
}

/** ส่วนแบ่งต้นทุนต่อโปรเจกต์ของวันนั้น */
export function costSharePerProject(
  dayAmount: number,
  projectCount: number
): number {
  const n = Math.max(1, projectCount);
  return Math.round((Number(dayAmount) || 0) / n);
}

/** QR ประจำวัน */
export async function ensureDailyQr(projectId: string, workDate?: string) {
  const supabase = createClient();
  const date = workDate || todayYmd();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: existing } = await supabase
    .from("project_attendance_qr")
    .select("*")
    .eq("project_id", projectId)
    .eq("work_date", date)
    .maybeSingle();
  if (existing) return existing as { id: string; token: string; work_date: string; project_id: string };

  const token = `${projectId.slice(0, 8)}-${date.replace(/-/g, "")}-${Math.random().toString(36).slice(2, 8)}`;
  const { data, error } = await supabase
    .from("project_attendance_qr")
    .insert({
      project_id: projectId,
      work_date: date,
      token,
      created_by: user?.id || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as { id: string; token: string; work_date: string; project_id: string };
}

export async function resolveQrToken(token: string) {
  const supabase = createClient();
  const date = todayYmd();
  const { data, error } = await supabase
    .from("project_attendance_qr")
    .select("*")
    .eq("token", token)
    .eq("work_date", date)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("QR ไม่ถูกต้องหรือหมดอายุ (ใช้ได้เฉพาะวันนี้)");
  return data as { project_id: string; work_date: string; token: string };
}


/** ประวัติเข้างานของ user ปัจจุบัน (ทุกโปรเจกต์) */
export async function fetchMyTimeEntryHistory(limit = 30): Promise<
  {
    id: string;
    work_date: string;
    check_in: string | null;
    check_out: string | null;
    amount: number;
    status: string;
    project_id: string;
    project_name: string;
    note: string | null;
  }[]
> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  // จาก recorded_by หรือ member ที่ผูก user_id
  const { data: myMembers } = await supabase
    .from("crew_members")
    .select("id")
    .eq("user_id", user.id);
  const memberIds = (myMembers || []).map((m) => (m as { id: string }).id);

  let rows: Record<string, unknown>[] = [];
  if (memberIds.length) {
    const { data } = await supabase
      .from("crew_time_entries")
      .select("*")
      .in("member_id", memberIds)
      .order("work_date", { ascending: false })
      .limit(limit);
    rows = (data || []) as Record<string, unknown>[];
  }
  if (!rows.length) {
    const { data } = await supabase
      .from("crew_time_entries")
      .select("*")
      .eq("recorded_by", user.id)
      .order("work_date", { ascending: false })
      .limit(limit);
    rows = (data || []) as Record<string, unknown>[];
  }

  const projectIds = Array.from(
    new Set(rows.map((r) => String(r.project_id || "")))
  ).filter(Boolean);
  const nameMap: Record<string, string> = {};
  if (projectIds.length) {
    const { data: projs } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", projectIds);
    for (const p of projs || []) {
      const row = p as { id: string; name: string };
      nameMap[row.id] = row.name;
    }
  }

  return rows.map((r) => ({
    id: String(r.id),
    work_date: String(r.work_date || ""),
    check_in: (r.check_in as string) || null,
    check_out: (r.check_out as string) || null,
    amount: Number(r.amount) || 0,
    status: String(r.status || ""),
    project_id: String(r.project_id || ""),
    project_name: nameMap[String(r.project_id)] || String(r.project_id || ""),
    note: (r.note as string) || null,
  }));
}

/** รายการเข้างานทั้ง org ตามช่วงวันที่ (admin) */
export async function fetchOrgTimeEntries(opts: {
  organizationId: string;
  fromDate: string;
  toDate: string;
}): Promise<
  {
    id: string;
    project_id: string;
    project_name: string;
    member_id: string;
    member_name: string;
    work_date: string;
    check_in: string | null;
    check_out: string | null;
    amount: number;
    status: string;
    finance_entry_id: string | null;
    check_in_photo_url: string | null;
    check_out_photo_url: string | null;
  }[]
> {
  const supabase = createClient();
  const { data: projs } = await supabase
    .from("projects")
    .select("id, name")
    .eq("organization_id", opts.organizationId);
  const projectIds = (projs || []).map((p) => (p as { id: string }).id);
  const nameMap: Record<string, string> = {};
  for (const p of projs || []) {
    const row = p as { id: string; name: string };
    nameMap[row.id] = row.name;
  }
  if (!projectIds.length) return [];

  const { data, error } = await supabase
    .from("crew_time_entries")
    .select("*")
    .in("project_id", projectIds)
    .gte("work_date", opts.fromDate)
    .lte("work_date", opts.toDate)
    .order("work_date", { ascending: false })
    .limit(2000);
  if (error) throw error;

  const memberIds = Array.from(
    new Set((data || []).map((r) => (r as { member_id: string }).member_id))
  );
  const memberMap: Record<string, string> = {};
  if (memberIds.length) {
    const { data: mems } = await supabase
      .from("crew_members")
      .select("id, name")
      .in("id", memberIds);
    for (const m of mems || []) {
      const row = m as { id: string; name: string };
      memberMap[row.id] = row.name;
    }
  }

  return (data || []).map((r) => {
    const row = r as {
      id: string;
      project_id: string;
      member_id: string;
      work_date: string;
      check_in?: string;
      check_out?: string;
      amount?: number;
      status?: string;
      finance_entry_id?: string | null;
      check_in_photo_url?: string | null;
      check_out_photo_url?: string | null;
    };
    return {
      id: row.id,
      project_id: row.project_id,
      project_name: nameMap[row.project_id] || row.project_id,
      member_id: row.member_id,
      member_name: memberMap[row.member_id] || row.member_id.slice(0, 8),
      work_date: row.work_date,
      check_in: row.check_in || null,
      check_out: row.check_out || null,
      amount: Number(row.amount) || 0,
      status: row.status || "",
      finance_entry_id: row.finance_entry_id || null,
      check_in_photo_url: row.check_in_photo_url || null,
      check_out_photo_url: row.check_out_photo_url || null,
    };
  });
}

/** ทำเครื่องหมายรายจ่ายค่าแรงว่าจ่ายเงินแล้ว */
export async function markWageFinancePaid(cashEntryId: string, paid = true) {
  const supabase = createClient();
  const { error } = await supabase
    .from("project_cash_entries")
    .update({ is_settled: paid })
    .eq("id", cashEntryId);
  if (error) throw error;
}

/** ดึงชื่อจาก profiles ตาม user id / email */
export async function resolveDisplayName(opts: {
  userId?: string | null;
  email?: string | null;
}): Promise<string> {
  const supabase = createClient();
  if (opts.userId) {
    const { data } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", opts.userId)
      .maybeSingle();
    if (data) {
      const row = data as { full_name?: string; email?: string };
      return row.full_name || row.email || opts.email || "";
    }
  }
  if (opts.email) {
    const { data } = await supabase
      .from("profiles")
      .select("full_name, email")
      .ilike("email", opts.email)
      .maybeSingle();
    if (data) {
      const row = data as { full_name?: string; email?: string };
      return row.full_name || row.email || opts.email;
    }
    return opts.email;
  }
  return "";
}
