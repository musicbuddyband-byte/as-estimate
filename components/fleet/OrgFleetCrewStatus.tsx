"use client";

/**
 * บอร์ดสถานะปัจจุบัน — รถคันละ 1 การ์ด · คนละ 1 การ์ด (ไม่ใช่ประวัติ)
 * วาง: components/fleet/OrgFleetCrewStatus.tsx
 * <OrgFleetCrewStatus organizationId={orgId} />
 */
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  listVehicles,
  listTrips,
  PURPOSE_LABEL,
  tripIsOnBreak,
  sortOpenTripsForQueue,
  tripRerouteSummary,
  type OrgVehicle,
  type VehicleTrip,
} from "@/lib/site-fleet";

type LiveVehicleStatus =
  | "driving"
  | "arrived"
  | "parked"
  | "repair"
  | "idle";

type VehicleCard = {
  vehicle: OrgVehicle;
  live: LiveVehicleStatus;
  label: string;
  where: string;
  driver: string;
  purpose?: string;
  at?: string | null;
  trip?: VehicleTrip | null;
  queueLegs: { rank: number; label: string; status: string }[];
};

type CrewCard = {
  key: string;
  name: string;
  live: "working" | "leave" | "off";
  label: string;
  where: string;
  since?: string | null;
};

const LIVE_VEHICLE_STYLE: Record<
  LiveVehicleStatus,
  { badge: string; card: string; dot: string }
> = {
  driving: {
    badge: "bg-sky-500/20 text-sky-100 border-sky-400/40",
    card: "border-sky-500/30 bg-sky-500/5",
    dot: "bg-sky-400 animate-pulse",
  },
  arrived: {
    badge: "bg-amber-500/20 text-amber-100 border-amber-400/40",
    card: "border-amber-500/30 bg-amber-500/5",
    dot: "bg-amber-400",
  },
  parked: {
    badge: "bg-slate-500/20 text-slate-200 border-white/15",
    card: "border-white/10 bg-black/20",
    dot: "bg-slate-400",
  },
  repair: {
    badge: "bg-rose-500/20 text-rose-100 border-rose-400/40",
    card: "border-rose-500/30 bg-rose-500/5",
    dot: "bg-rose-400",
  },
  idle: {
    badge: "bg-slate-500/15 text-slate-400 border-white/10",
    card: "border-white/5 bg-black/10",
    dot: "bg-slate-600",
  },
};

const LIVE_VEHICLE_LABEL: Record<LiveVehicleStatus, string> = {
  driving: "กำลังเดินทาง",
  arrived: "ถึงที่หมาย",
  parked: "จอด",
  repair: "เข้าซ่อม",
  idle: "ไม่มีข้อมูล",
};

function plateOf(v: OrgVehicle) {
  return v.plate_number || v.id.slice(0, 6);
}

function destLabel(tr: VehicleTrip, names: Record<string, string> = {}) {
  if (tr.to_project_id && names[tr.to_project_id]) return names[tr.to_project_id];
  if (tr.from_project_id && names[tr.from_project_id]) return names[tr.from_project_id];
  return tr.to_label || tr.from_label || "—";
}

function driverLabel(tr: VehicleTrip) {
  return (
    [tr.last_status_by_name, tr.last_status_by_email].filter(Boolean).join(" · ") ||
    "—"
  );
}

/** ทริปล่าสุดต่อคัน (1 คัน = 1 ทริป) */
function latestTripByVehicle(trips: VehicleTrip[]) {
  const map = new Map<string, VehicleTrip>();
  const rank = (t: VehicleTrip) => {
    // กำลังวิ่งก่อน แล้วค่อยถึงแล้ว
    const active =
      t.status === "delivering" ||
      t.status === "purchased" ||
      t.status === "planned"
        ? 2
        : t.status === "arrived"
          ? 1
          : 0;
    const ts = new Date(
      t.last_status_at || t.arrived_at || t.started_at || t.created_at || 0
    ).getTime();
    return active * 1e15 + ts;
  };
  const sorted = [...trips].sort((a, b) => rank(b) - rank(a));
  for (const tr of sorted) {
    if (!tr.vehicle_id || map.has(tr.vehicle_id)) continue;
    if (tr.status === "cancelled") continue;
    map.set(tr.vehicle_id, tr);
  }
  return map;
}

function deriveVehicleLive(
  tr: VehicleTrip | undefined,
  inRepair: boolean,
  names: Record<string, string> = {}
): { live: LiveVehicleStatus; label: string; where: string } {
  // ทริปที่กำลังวิ่งมีความสำคัญกว่าใบแจ้งซ่อมเก่า
  const tripActive =
    tr &&
    tr.status !== "arrived" &&
    tr.status !== "cancelled";

  if (inRepair && !tripActive) {
    return {
      live: "repair",
      label: "เข้าซ่อม",
      where: tr ? destLabel(tr, names) : "ศูนย์ / อู่",
    };
  }
  if (!tr) {
    if (inRepair) {
      return { live: "repair", label: "เข้าซ่อม", where: "ศูนย์ / อู่" };
    }
    return { live: "idle", label: "ไม่มีทริป", where: "ยังไม่ระบุตำแหน่ง" };
  }
  if (
    tr.status === "delivering" ||
    tr.status === "purchased" ||
    tr.status === "planned"
  ) {
    if (tripIsOnBreak(tr.note)) {
      return {
        live: "parked",
        label: "พักระหว่างทาง",
        where: `แวะพัก · ปลายทาง ${destLabel(tr, names)}`,
      };
    }
    const going =
      tr.status === "planned" ? "เตรียมออก" : "กำลังเดินทาง";
    const rer = tripRerouteSummary(tr.note);
    return {
      live: "driving",
      label: rer ? `กำลังเดินทาง · เปลี่ยนเส้นทาง` : going,
      where: `→ ${destLabel(tr, names)}`,
    };
  }
  if (tr.status === "arrived") {
    // ถึงแล้ววันนี้ = ถึงที่หมาย, เก่ากว่า = จอดที่นั่น
    const day = (tr.arrived_at || tr.last_status_at || "").slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (day === today) {
      return {
        live: "arrived",
        label: "ถึงที่หมาย",
        where: destLabel(tr, names),
      };
    }
    return {
      live: "parked",
      label: "จอด",
      where: `ล่าสุดที่ ${destLabel(tr, names)}`,
    };
  }
  return {
    live: "parked",
    label: "จอด",
    where: destLabel(tr, names),
  };
}

export default function OrgFleetCrewStatus({
  organizationId,
}: {
  organizationId: string;
}) {
  const [vehicles, setVehicles] = useState<OrgVehicle[]>([]);
  const [trips, setTrips] = useState<VehicleTrip[]>([]);
  const [repairVehicleIds, setRepairVehicleIds] = useState<Set<string>>(new Set());
  const [projectNameById, setProjectNameById] = useState<Record<string, string>>({});
  const [crew, setCrew] = useState<CrewCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!organizationId) return;
    (async () => {
      setLoading(true);
      setMsg("");
      try {
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const [vs, ts] = await Promise.all([
          listVehicles(organizationId),
          listTrips(organizationId, 120),
        ]);
        setVehicles(vs);
        setTrips(ts.filter((x) => x.status !== "cancelled"));

        // ตรวจสภาพที่ยังเปิดอยู่ → เข้าซ่อม
        const { data: insRows } = await supabase
          .from("org_vehicle_inspections")
          .select("vehicle_id, overall_status")
          .eq("organization_id", organizationId)
          .eq("overall_status", "repair_scheduled")
          .limit(80);
        setRepairVehicleIds(
          new Set(
            ((insRows as { vehicle_id: string }[]) || []).map((r) => r.vehicle_id)
          )
        );

        // —— พนักงาน: คนละ 1 สถานะวันนี้ ——
        const [{ data: att }, { data: leave }] = await Promise.all([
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

        // โปรเจกต์ใน org
        const { data: projects } = await supabase
          .from("projects")
          .select("id, name")
          .eq("organization_id", organizationId);
        const pmap = new Map(
          ((projects as { id: string; name: string }[]) || []).map((p) => [
            p.id,
            p.name,
          ])
        );
        setProjectNameById(Object.fromEntries(pmap));

        // สมาชิก org ทั้งหมด (เพื่อโชว์คนที่ยังไม่เข้างาน = ยังไม่อยู่ไซต์)
        const { data: members } = await supabase
          .from("organization_members")
          .select("user_id")
          .eq("organization_id", organizationId);
        const memberIds = [
          ...new Set(
            ((members as { user_id: string }[]) || []).map((m) => m.user_id)
          ),
        ];

        let profiles: { id: string; full_name: string | null; email: string | null }[] =
          [];
        if (memberIds.length) {
          const { data } = await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", memberIds);
          profiles = (data as any[]) || [];
        }
        const profileMap = new Map(profiles.map((p) => [p.id, p]));

        // attendance ล่าสุดต่อ user
        const attLatest = new Map<string, any>();
        for (const a of att || []) {
          if (!a.user_id || attLatest.has(a.user_id)) continue;
          attLatest.set(a.user_id, a);
        }
        const onLeave = new Set(
          (leave || []).map((l: any) => l.user_id).filter(Boolean)
        );
        const leaveType = new Map(
          (leave || []).map((l: any) => [l.user_id, l.leave_type])
        );

        const cards: CrewCard[] = memberIds.map((uid) => {
          const prof = profileMap.get(uid);
          const name =
            prof?.full_name || prof?.email || uid.slice(0, 8);
          if (onLeave.has(uid)) {
            return {
              key: uid,
              name,
              live: "leave" as const,
              label: `ลา${leaveType.get(uid) ? ` (${leaveType.get(uid)})` : ""}`,
              where: "—",
              since: null,
            };
          }
          const a = attLatest.get(uid);
          if (a && !a.clock_out) {
            return {
              key: uid,
              name,
              live: "working" as const,
              label: "เข้างานอยู่",
              where: pmap.get(a.project_id) || "ไซต์",
              since: a.clock_in,
            };
          }
          if (a && a.clock_out) {
            return {
              key: uid,
              name,
              live: "off" as const,
              label: "เลิกงานแล้ว",
              where: pmap.get(a.project_id) || "—",
              since: a.clock_out,
            };
          }
          return {
            key: uid,
            name,
            live: "off" as const,
            label: "ยังไม่เข้างาน",
            where: "—",
            since: null,
          };
        });

        // เรียง: เข้างาน → ลา → อื่น
        cards.sort((a, b) => {
          const order = { working: 0, leave: 1, off: 2 };
          return order[a.live] - order[b.live] || a.name.localeCompare(b.name, "th");
        });
        setCrew(cards);
      } catch (e: unknown) {
        setMsg(e instanceof Error ? e.message : "โหลดสถานะไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    })();
  }, [organizationId]);

  const vehicleCards: VehicleCard[] = useMemo(() => {
    const latest = latestTripByVehicle(trips);
    return vehicles.map((v) => {
      const tr = latest.get(v.id);
      const inRepair = repairVehicleIds.has(v.id);
      const d = deriveVehicleLive(tr, inRepair, projectNameById);
      const openLegs = sortOpenTripsForQueue(
        trips.filter((t) => t.vehicle_id === v.id)
      );
      const queueLegs = openLegs.map((t, i) => ({
        rank: i + 1,
        label: destLabel(t, projectNameById),
        status: t.status,
      }));
      return {
        vehicle: v,
        live: d.live,
        label: d.label,
        where: d.where,
        driver: tr ? driverLabel(tr) : "—",
        purpose: tr ? PURPOSE_LABEL[tr.purpose] || tr.purpose : undefined,
        at: tr
          ? tr.arrived_at || tr.last_status_at || tr.started_at || tr.created_at
          : null,
        trip: tr || null,
        queueLegs,
      };
    }).sort((a, b) => {
      const order: Record<LiveVehicleStatus, number> = {
        driving: 0,
        arrived: 1,
        repair: 2,
        parked: 3,
        idle: 4,
      };
      return order[a.live] - order[b.live] || plateOf(a.vehicle).localeCompare(plateOf(b.vehicle), "th");
    });
  }, [vehicles, trips, repairVehicleIds, projectNameById]);

  const counts = useMemo(() => {
    const c = { driving: 0, arrived: 0, parked: 0, repair: 0, idle: 0 };
    vehicleCards.forEach((v) => {
      c[v.live] += 1;
    });
    return c;
  }, [vehicleCards]);

  return (
    <div className="space-y-6">
      {msg && (
        <p className="text-xs text-rose-300 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2">
          {msg}
        </p>
      )}

      {/* —— รถ: ปัจจุบันต่อคัน —— */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/80 to-slate-950 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-sky-300/80">
              Fleet · Live board
            </p>
            <h3 className="text-sm font-semibold text-white">สถานะรถตอนนี้</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              หนึ่งคัน · หนึ่งสถานะล่าสุด — ไม่ใช่ประวัติย้อนหลัง
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            {(
              [
                ["driving", "เดินทาง", counts.driving],
                ["arrived", "ถึงแล้ว", counts.arrived],
                ["parked", "จอด", counts.parked + counts.idle],
                ["repair", "ซ่อม", counts.repair],
              ] as const
            ).map(([k, lab, n]) => (
              <span
                key={k}
                className={`rounded-full border px-2 py-0.5 tabular-nums ${LIVE_VEHICLE_STYLE[k].badge}`}
              >
                {lab} {n}
              </span>
            ))}
          </div>
        </div>

        {loading && (
          <p className="text-xs text-slate-500 py-6 text-center">กำลังโหลด…</p>
        )}

        {!loading && (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {vehicleCards.map((c) => {
              const st = LIVE_VEHICLE_STYLE[c.live];
              return (
                <li
                  key={c.vehicle.id}
                  className={`rounded-2xl border p-3 ${st.card}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${st.dot}`} />
                        <span className="font-semibold text-white tracking-wide">
                          {plateOf(c.vehicle)}
                        </span>
                      </div>
                      {(c.vehicle.brand || c.vehicle.model) && (
                        <div className="text-[10px] text-slate-500 mt-0.5 pl-4">
                          {[c.vehicle.brand, c.vehicle.model].filter(Boolean).join(" ")}
                        </div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}
                    >
                      {LIVE_VEHICLE_LABEL[c.live]}
                    </span>
                  </div>

                  <div className="mt-2 pl-4 space-y-0.5 text-xs text-slate-300">
                    <div>
                      <span className="text-slate-500">ที่อยู่ · </span>
                      {c.where}
                    </div>
                    {c.purpose && (
                      <div>
                        <span className="text-slate-500">งาน · </span>
                        {c.purpose}
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">ผู้ขับ/ผู้กด · </span>
                      {c.driver}
                    </div>
                    {c.queueLegs.length > 0 && (
                      <div className="mt-1.5 rounded-lg border border-white/10 bg-black/20 px-2 py-1.5 space-y-0.5">
                        <div className="text-[10px] text-slate-500">
                          คิวงาน {c.queueLegs.length} ขา
                        </div>
                        {c.queueLegs.map((leg) => (
                          <div key={leg.rank} className="flex gap-2 text-[11px]">
                            <span
                              className={
                                leg.rank === 1
                                  ? "text-sky-300 font-semibold"
                                  : "text-slate-500"
                              }
                            >
                              #{leg.rank}
                            </span>
                            <span className="truncate">{leg.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {c.at && (
                      <div className="text-[10px] text-slate-500">
                        อัปเดต{" "}
                        {new Date(c.at).toLocaleString("th-TH", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!loading && !vehicleCards.length && (
          <p className="text-center text-xs text-slate-500 py-8">
            ยังไม่มีรถในบริษัท — เพิ่มที่หน้าฟลีต
          </p>
        )}
      </section>

      {/* —— คน: ปัจจุบันต่อคน —— */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/80 to-emerald-950/20 p-4 md:p-5">
        <div className="mb-3">
          <p className="text-[10px] uppercase tracking-wider text-emerald-300/80">
            Crew · Today
          </p>
          <h3 className="text-sm font-semibold text-white">สถานะพนักงานวันนี้</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            คนละหนึ่งสถานะ — เข้างาน / ลา / ยังไม่เข้าหรือเลิกงานแล้ว
          </p>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {crew.map((c) => {
            const style =
              c.live === "working"
                ? "border-emerald-500/30 bg-emerald-500/5"
                : c.live === "leave"
                  ? "border-amber-500/30 bg-amber-500/5"
                  : "border-white/10 bg-black/20";
            const badge =
              c.live === "working"
                ? "bg-emerald-500/20 text-emerald-100 border-emerald-400/40"
                : c.live === "leave"
                  ? "bg-amber-500/20 text-amber-100 border-amber-400/40"
                  : "bg-slate-500/20 text-slate-300 border-white/10";
            return (
              <li key={c.key} className={`rounded-2xl border p-3 ${style}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-sm text-white truncate">
                    {c.name}
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${badge}`}
                  >
                    {c.label}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {c.where !== "—" ? c.where : "—"}
                  {c.since
                    ? ` · ${new Date(c.since).toLocaleTimeString("th-TH", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                </div>
              </li>
            );
          })}
        </ul>
        {!crew.length && !loading && (
          <p className="text-center text-xs text-slate-500 py-6">
            ยังไม่มีสมาชิกในบริษัท
          </p>
        )}
      </section>
    </div>
  );
}
