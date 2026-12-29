"use client";

/**
 * วางใน OrgOverviewClient — สถานะรถ + สถานะพนักงานวันนี้
 * import OrgFleetCrewStatus from "@/components/fleet/OrgFleetCrewStatus";
 * <OrgFleetCrewStatus organizationId={orgId} />
 */
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { listTrips, TRIP_STATUS_LABEL, PURPOSE_LABEL, type VehicleTrip } from "@/lib/site-fleet";

type CrewRow = {
  user_id?: string;
  full_name?: string | null;
  email?: string | null;
  project_name?: string | null;
  status?: string | null;
  clock_in?: string | null;
  leave_type?: string | null;
};

export default function OrgFleetCrewStatus({
  organizationId,
}: {
  organizationId: string;
}) {
  const [trips, setTrips] = useState<VehicleTrip[]>([]);
  const [crew, setCrew] = useState<CrewRow[]>([]);
  const [vehicles, setVehicles] = useState<{ id: string; plate_number: string }[]>(
    []
  );
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!organizationId) return;
    (async () => {
      try {
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const [t, v, att, leave] = await Promise.all([
          listTrips(organizationId, 30),
          supabase
            .from("org_vehicles")
            .select("id, plate_number")
            .eq("organization_id", organizationId),
          supabase
            .from("crew_time_entries")
            .select("user_id, project_id, clock_in, clock_out, status")
            .gte("clock_in", today)
            .order("clock_in", { ascending: false }),
          supabase
            .from("crew_leave_requests")
            .select("user_id, leave_type, status, start_date, end_date")
            .lte("start_date", today)
            .gte("end_date", today)
            .eq("status", "approved"),
        ]);
        setTrips(t.filter((x) => x.status !== "cancelled"));
        setVehicles((v.data as any[]) || []);

        // ประกอบรายชื่อ
        const userIds = new Set<string>();
        (att.data || []).forEach((a: any) => a.user_id && userIds.add(a.user_id));
        (leave.data || []).forEach((a: any) => a.user_id && userIds.add(a.user_id));
        const ids = [...userIds];
        let profiles: any[] = [];
        if (ids.length) {
          const { data } = await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", ids);
          profiles = data || [];
        }
        const pmap: Record<string, any> = {};
        profiles.forEach((p) => {
          pmap[p.id] = p;
        });

        // โปรเจกต์ชื่อ
        const pids = [
          ...new Set(
            (att.data || []).map((a: any) => a.project_id).filter(Boolean)
          ),
        ];
        let projMap: Record<string, string> = {};
        if (pids.length) {
          const { data } = await supabase
            .from("projects")
            .select("id, name")
            .in("id", pids);
          (data || []).forEach((p: any) => {
            projMap[p.id] = p.name;
          });
        }

        const rows: CrewRow[] = [];
        const seen = new Set<string>();
        for (const a of att.data || []) {
          if (!a.user_id || seen.has(a.user_id)) continue;
          if (a.clock_out) continue; // ยังอยู่ในงาน = ยังไม่ออก
          seen.add(a.user_id);
          rows.push({
            user_id: a.user_id,
            full_name: pmap[a.user_id]?.full_name,
            email: pmap[a.user_id]?.email,
            project_name: projMap[a.project_id] || a.project_id,
            status: "เข้างาน",
            clock_in: a.clock_in,
          });
        }
        for (const L of leave.data || []) {
          if (!L.user_id || seen.has(L.user_id)) continue;
          seen.add(L.user_id);
          rows.push({
            user_id: L.user_id,
            full_name: pmap[L.user_id]?.full_name,
            email: pmap[L.user_id]?.email,
            status: "ลา",
            leave_type: L.leave_type,
          });
        }
        setCrew(rows);
      } catch (e: unknown) {
        setMsg(e instanceof Error ? e.message : "โหลดสถานะไม่สำเร็จ");
      }
    })();
  }, [organizationId]);

  const plate = (id: string) =>
    vehicles.find((v) => v.id === id)?.plate_number || id.slice(0, 6);

  const activeTrips = trips.filter((t) =>
    ["planned", "purchased", "delivering"].includes(t.status)
  );
  const recentArrived = trips.filter((t) => t.status === "arrived").slice(0, 8);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {msg && (
        <p className="lg:col-span-2 text-xs text-rose-600">{msg}</p>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">สถานะรถวันนี้</h3>
        <p className="text-[11px] text-slate-500 mb-3">
          จากทริปการเดินทาง — ใครขับ · อยู่สถานะไหน · ปลายทาง
        </p>
        {!activeTrips.length && !recentArrived.length && (
          <p className="text-xs text-slate-400">ไม่มีทริปในช่วงนี้</p>
        )}
        <ul className="space-y-2 text-sm">
          {activeTrips.map((tr) => (
            <li key={tr.id} className="rounded-lg border border-sky-100 bg-sky-50/50 px-3 py-2">
              <div className="font-medium">
                {plate(tr.vehicle_id)} · {PURPOSE_LABEL[tr.purpose]}
              </div>
              <div className="text-xs text-slate-600">
                {TRIP_STATUS_LABEL[tr.status]} → {tr.to_label || "—"}
              </div>
              {(tr.last_status_by_name || tr.last_status_by_email) && (
                <div className="text-[11px] text-slate-500">
                  ผู้กด/คนขับ:{" "}
                  {[tr.last_status_by_name, tr.last_status_by_email]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
            </li>
          ))}
          {recentArrived.map((tr) => (
            <li key={tr.id} className="rounded-lg border border-slate-100 px-3 py-2">
              <div className="text-xs text-slate-500">ถึงแล้วล่าสุด</div>
              <div className="font-medium text-sm">
                {plate(tr.vehicle_id)} → {tr.to_label || "—"}
              </div>
              <div className="text-[11px] text-slate-500">
                {[tr.last_status_by_name, tr.last_status_by_email]
                  .filter(Boolean)
                  .join(" · ") || "—"}
                {tr.arrived_at
                  ? ` · ${new Date(tr.arrived_at).toLocaleString("th-TH")}`
                  : ""}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">สถานะพนักงานวันนี้</h3>
        <p className="text-[11px] text-slate-500 mb-3">
          จากเข้างานวันนี้ / ใบลาที่อนุมัติ
        </p>
        {!crew.length && (
          <p className="text-xs text-slate-400">ยังไม่มีข้อมูลเข้างานวันนี้</p>
        )}
        <ul className="space-y-2 text-sm">
          {crew.map((c) => (
            <li
              key={c.user_id}
              className={`rounded-lg border px-3 py-2 ${
                c.status === "ลา"
                  ? "border-amber-100 bg-amber-50/50"
                  : "border-emerald-100 bg-emerald-50/40"
              }`}
            >
              <div className="font-medium">
                {c.full_name || c.email || c.user_id?.slice(0, 8)}
              </div>
              <div className="text-xs text-slate-600">
                {c.status === "ลา"
                  ? `ลา${c.leave_type ? ` (${c.leave_type})` : ""}`
                  : `เข้างาน · ${c.project_name || "—"}`}
                {c.clock_in
                  ? ` · ตั้งแต่ ${new Date(c.clock_in).toLocaleTimeString("th-TH", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
