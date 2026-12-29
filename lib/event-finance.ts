/**
 * วางที่: lib/event-finance.ts
 * หลังบันทึก project_site_events เรียก postEventToFinance(...)
 */
import { createClient } from "@/lib/supabase";

export async function postEventToFinance(opts: {
  projectId: string;
  eventId: string;
  title: string;
  amount: number;
  payer: "company" | "owner";
  eventDate?: string;
}) {
  if (!opts.amount || opts.amount <= 0) return null;
  const supabase = createClient();
  const entry_type = opts.payer === "owner" ? "plan_receive" : "plan_pay";
  const title =
    opts.payer === "owner"
      ? `รอเรียกเก็บ · ${opts.title}`.slice(0, 200)
      : `รอชำระ · ${opts.title}`.slice(0, 200);
  const day = opts.eventDate || new Date().toISOString().slice(0, 10);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("project_cash_entries")
    .insert({
      project_id: opts.projectId,
      entry_type,
      title,
      amount: opts.amount,
      entry_date: day,
      due_date: day,
      category: "ค่าดำเนินการ",
      cost_group: "other",
      note: `site_event:${opts.eventId} · ${opts.payer}`,
      is_settled: false,
      created_by: user?.id || null,
    })
    .select("id")
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (data?.id) {
    await supabase
      .from("project_site_events")
      .update({
        finance_entry_id: data.id,
        finance_status:
          opts.payer === "owner" ? "รอเรียกเก็บ" : "รอชำระเงิน",
      })
      .eq("id", opts.eventId);
  }
  return data?.id || null;
}
