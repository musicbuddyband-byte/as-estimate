"use client";

/**
 * วางที่: components/fleet/FleetClient.tsx
 * - ผู้ดูแล: เลือกจากสมาชิกบริษัท (มี email)
 * - รายการอะไหล่/ตรวจ: master dropdown ใช้ซ้ำทั้ง org
 * - จุดเริ่ม = GPS ปัจจุบัน · กรองเฉพาะโปรเจกต์ปลายทาง
 * - แก้ไข / ลบ รถ · ทริป · ใบตรวจ
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  listVehicles,
  upsertVehicle,
  listTrips,
  setTripStatus,
  listTasksForTrip,
  listInspections,
  createInspection,
  listOrgMembers,
  listChecklistItems,
  addChecklistItem,
  deleteChecklistItem,
  deleteVehicle,
  deleteTrip,
  updateTrip,
  deleteInspection,
  createTripFromGps,
  refuelVehicle,
  listFuelLedger,
  getVehicleFuelBalance,
  allocateFuelToProject,
  reverseFuelLedgerEntry,
  setTripOnBreak,
  rerouteTrip,
  addDeliveryLeg,
  cancelTripLeg,
  continueTripLeg,
  sortOpenTripsForQueue,
  moveTripQueueDown,
  moveTripQueueUp,
  tripIsOnBreak,
  tripRerouteSummary,
  type FuelLedgerRow,
  PURPOSE_LABEL,
  TRIP_STATUS_LABEL,
  allowedTripStatuses,
  type OrgVehicle,
  type VehicleTrip,
  type TripPurpose,
  type TripStatus,
  type FuelType,
  type OrgMemberOpt,
  type ChecklistItem,
} from "@/lib/site-fleet";
import { Button } from "@/components/ui/button";

type ProjectOpt = { id: string; name: string };

const FUEL_OPTS: { value: FuelType; label: string }[] = [
  { value: "gasoline", label: "เบนซิน" },
  { value: "diesel", label: "ดีเซล" },
  { value: "gas", label: "แก๊ส" },
  { value: "ev", label: "ไฟฟ้า" },
  { value: "hybrid", label: "ไฮบริด" },
  { value: "other", label: "อื่น ๆ" },
];

const emptyVForm = {
  id: "" as string,
  plate_number: "",
  brand: "",
  model: "",
  color: "",
  fuel_type: "diesel" as FuelType,
  fuel_rate_km_per_liter: "12",
  fuel_price_per_liter: "35",
  caretaker_user_id: "",
  caretaker_name: "",
  next_service_at: "",
  notes: "",
};

export default function FleetClient({
  organizationId: orgIdProp,
}: {
  organizationId?: string;
}) {
  const [orgId, setOrgId] = useState(orgIdProp || "");
  const [tab, setTab] = useState<"vehicles" | "inspect" | "trips" | "fuel">("trips");
  const [vehicles, setVehicles] = useState<OrgVehicle[]>([]);
  const [trips, setTrips] = useState<VehicleTrip[]>([]);
  const [projects, setProjects] = useState<ProjectOpt[]>([]);
  const [members, setMembers] = useState<OrgMemberOpt[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const [vForm, setVForm] = useState(emptyVForm);
  const [newPartName, setNewPartName] = useState("");

  const [inspVehicleId, setInspVehicleId] = useState("");
  const [inspList, setInspList] = useState<any[]>([]);
  const [expandedVehicleId, setExpandedVehicleId] = useState("");
  const [expandedInsp, setExpandedInsp] = useState<any[]>([]);
  const [expandedInspLoading, setExpandedInspLoading] = useState(false);
  const [fuelVehicleId, setFuelVehicleId] = useState("");
  const [fuelBal, setFuelBal] = useState(0);
  const [fuelLedger, setFuelLedger] = useState<FuelLedgerRow[]>([]);
  const [legPanel, setLegPanel] = useState<{
    tripId: string;
    vehicleId: string;
  } | null>(null);
  const [legForm, setLegForm] = useState({
    to_project_id: "",
    purpose: "deliver" as TripPurpose,
    linked_task_id: "",
  });
  const [legTasks, setLegTasks] = useState<
    { id: string; title: string; order_status?: string }[]
  >([]);
  const [tripViewFilter, setTripViewFilter] = useState<"all" | "mine">("all");
  const [tripVehicleFilter, setTripVehicleFilter] = useState<string>("");
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [fuelForm, setFuelForm] = useState({
    amount: "",
    liters: "",
    odometer: "",
    project_id: "",
    note: "",
  });
  const [allocForm, setAllocForm] = useState({ amount: "", project_id: "", note: "" });
  const [inspForm, setInspForm] = useState({
    inspect_type: "self" as "self" | "service_center",
    inspector_name: "",
    overall_status: "ok" as "ok" | "issue" | "repair_scheduled",
    findings: "",
    parts_needed: "" as string,
    selectedParts: [] as string[],
    service_place: "",
    service_scheduled_at: "",
  });

  const [tForm, setTForm] = useState({
    id: "",
    vehicle_id: "",
    to_project_id: "",
    purpose: "deliver" as TripPurpose,
    linked_task_id: "",
    note: "",
  });
  const [taskOpts, setTaskOpts] = useState<
    { id: string; title: string; task_type?: string; order_status?: string }[]
  >([]);

  const loadOrg = useCallback(async () => {
    if (orgIdProp) {
      setOrgId(orgIdProp);
      return orgIdProp;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return "";
    const { data } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id);
    const id = data?.[0]?.organization_id || "";
    setOrgId(id);
    return id;
  }, [orgIdProp]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const oid = orgId || (await loadOrg());
      if (!oid) {
        setMsg("ไม่พบบริษัทของบัญชีนี้");
        setLoading(false);
        return;
      }
      const supabase = createClient();
      const [v, t, p, m, c] = await Promise.all([
        listVehicles(oid),
        listTrips(oid),
        supabase
          .from("projects")
          .select("id, name")
          .eq("organization_id", oid)
          .order("name"),
        listOrgMembers(oid),
        listChecklistItems(oid),
      ]);
      setVehicles(v);
      setTrips(t);
      setProjects((p.data as ProjectOpt[]) || []);
      setMembers(m);
      setChecklist(c);
      if (!tForm.vehicle_id && v[0]) {
        setTForm((f) => ({ ...f, vehicle_id: v[0].id }));
      }
      if (!inspVehicleId && v[0]) setInspVehicleId(v[0].id);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [orgId, loadOrg, tForm.vehicle_id, inspVehicleId]);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const pid = tForm.to_project_id;
    if (!pid) {
      setTaskOpts([]);
      return;
    }
    listTasksForTrip({ projectId: pid, purpose: tForm.purpose })
      .then(setTaskOpts)
      .catch(() => setTaskOpts([]));
  }, [tForm.to_project_id, tForm.purpose]);

  useEffect(() => {
    const pid = legForm.to_project_id;
    if (!pid || !legPanel) {
      setLegTasks([]);
      return;
    }
    listTasksForTrip({ projectId: pid, purpose: legForm.purpose })
      .then((rows) => setLegTasks(rows as any))
      .catch(() => setLegTasks([]));
  }, [legForm.to_project_id, legForm.purpose, legPanel]);


  const loadFuelPanel = async (vid: string) => {
    if (!vid) {
      setFuelLedger([]);
      setFuelBal(0);
      return;
    }
    try {
      const [led, bal] = await Promise.all([
        listFuelLedger(vid),
        getVehicleFuelBalance(vid),
      ]);
      setFuelLedger(led);
      setFuelBal(bal);
    } catch {
      setFuelLedger([]);
      setFuelBal(0);
    }
  };

  useEffect(() => {
    if (tab === "fuel" && fuelVehicleId) void loadFuelPanel(fuelVehicleId);
  }, [tab, fuelVehicleId]);

  useEffect(() => {
    if (!inspVehicleId) {
      setInspList([]);
      return;
    }
    listInspections(inspVehicleId)
      .then(setInspList)
      .catch(() => setInspList([]));
  }, [inspVehicleId]);

  const vehicleMap = useMemo(() => {
    const m: Record<string, OrgVehicle> = {};
    vehicles.forEach((v) => {
      m[v.id] = v;
    });
    return m;
  }, [vehicles]);

  const memberLabel = (m: OrgMemberOpt) =>
    [m.full_name, m.email].filter(Boolean).join(" · ") || m.user_id.slice(0, 8);

  const saveVehicle = async () => {
    if (!orgId || !vForm.plate_number.trim()) {
      setMsg("กรอกป้ายทะเบียน");
      return;
    }
    setBusy(true);
    try {
      const mem = members.find((x) => x.user_id === vForm.caretaker_user_id);
      await upsertVehicle({
        id: vForm.id || undefined,
        organization_id: orgId,
        plate_number: vForm.plate_number.trim(),
        brand: vForm.brand || null,
        model: vForm.model || null,
        color: vForm.color || null,
        fuel_type: vForm.fuel_type,
        fuel_rate_km_per_liter: Number(vForm.fuel_rate_km_per_liter) || 10,
        fuel_price_per_liter: Number(vForm.fuel_price_per_liter) || 0,
        caretaker_user_id: vForm.caretaker_user_id || null,
        caretaker_name: mem
          ? memberLabel(mem)
          : vForm.caretaker_name || null,
        next_service_at: vForm.next_service_at || null,
        notes: vForm.notes || null,
        status: "active",
      } as any);
      setMsg(vForm.id ? "แก้ไขรถแล้ว" : "บันทึกรถแล้ว");
      setVForm(emptyVForm);
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const editVehicle = (v: OrgVehicle) => {
    setVForm({
      id: v.id,
      plate_number: v.plate_number || "",
      brand: v.brand || "",
      model: v.model || "",
      color: v.color || "",
      fuel_type: (v.fuel_type as FuelType) || "diesel",
      fuel_rate_km_per_liter: String(v.fuel_rate_km_per_liter ?? 12),
      fuel_price_per_liter: String(v.fuel_price_per_liter ?? 35),
      caretaker_user_id: v.caretaker_user_id || "",
      caretaker_name: v.caretaker_name || "",
      next_service_at: v.next_service_at || "",
      notes: v.notes || "",
    });
    setTab("vehicles");
    setMsg("กำลังแก้ไข — แก้แล้วกดบันทึก");
  };

  const removeVehicle = async (id: string, plate: string) => {
    if (!confirm(`ลบรถ「${plate}」?\nทริปที่ผูกอยู่อาจลบไม่ได้ถ้ายังมีประวัติ`)) return;
    setBusy(true);
    try {
      await deleteVehicle(id);
      setMsg("ลบรถแล้ว");
      if (vForm.id === id) setVForm(emptyVForm);
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const addPartMaster = async () => {
    if (!orgId || !newPartName.trim()) return;
    setBusy(true);
    try {
      await addChecklistItem(orgId, newPartName.trim());
      setNewPartName("");
      setChecklist(await listChecklistItems(orgId));
      setMsg("เพิ่มรายการอะไหล่ในคลังกลางแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เพิ่มไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const saveInsp = async () => {
    if (!orgId || !inspVehicleId) return;
    setBusy(true);
    try {
      const parts = [
        ...inspForm.selectedParts,
        ...(inspForm.parts_needed ? [inspForm.parts_needed] : []),
      ]
        .filter(Boolean)
        .join(", ");
      await createInspection({
        organization_id: orgId,
        vehicle_id: inspVehicleId,
        inspect_type: inspForm.inspect_type,
        inspector_name: inspForm.inspector_name,
        overall_status: inspForm.overall_status,
        findings: inspForm.findings,
        parts_needed: parts,
        service_place: inspForm.service_place,
        service_scheduled_at: inspForm.service_scheduled_at || null,
      });
      setMsg("บันทึกการตรวจสภาพแล้ว");
      setInspForm((f) => ({
        ...f,
        findings: "",
        parts_needed: "",
        selectedParts: [],
      }));
      setInspList(await listInspections(inspVehicleId));
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const saveTrip = async () => {
    if (!orgId || !tForm.vehicle_id) {
      setMsg("เลือกรถ");
      return;
    }
    if (!tForm.to_project_id) {
      setMsg("เลือกโปรเจกต์ปลายทาง");
      return;
    }
    setBusy(true);
    try {
      const task = taskOpts.find((x) => x.id === tForm.linked_task_id);
      const toP = projects.find((p) => p.id === tForm.to_project_id);

      if (tForm.id) {
        await updateTrip(tForm.id, {
          vehicle_id: tForm.vehicle_id,
          to_project_id: tForm.to_project_id || null,
          to_label: toP?.name || null,
          purpose: tForm.purpose,
          linked_task_id: tForm.linked_task_id || null,
          linked_task_title: task?.title || null,
          note: tForm.note || null,
        });
        setMsg("แก้ไขทริปแล้ว");
      } else {
        await createTripFromGps({
          organization_id: orgId,
          vehicle_id: tForm.vehicle_id,
          to_project_id: tForm.to_project_id || null,
          to_label: toP?.name,
          purpose: tForm.purpose,
          linked_task_id: tForm.linked_task_id || null,
          linked_task_title: task?.title || null,
          note: tForm.note,
        });
        setMsg("สร้างทริปแล้ว — จุดเริ่มจาก GPS ปัจจุบัน");
      }
      setTForm({
        id: "",
        vehicle_id: tForm.vehicle_id,
        to_project_id: "",
        purpose: "deliver",
        linked_task_id: "",
        note: "",
      });
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกทริปไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const editTrip = (tr: VehicleTrip) => {
    if (tr.status === "arrived") {
      setMsg("ทริปถึงแล้ว แก้ไขได้น้อย — ถ้าผิดพลาดให้ลบแล้วสร้างใหม่");
    }
    setTForm({
      id: tr.id,
      vehicle_id: tr.vehicle_id,
      to_project_id: tr.to_project_id || "",
      purpose: tr.purpose,
      linked_task_id: tr.linked_task_id || "",
      note: tr.note || "",
    });
    setTab("trips");
    setMsg("กำลังแก้ไขทริป");
  };

  const removeTrip = async (id: string) => {
    if (!confirm("ลบทริปนี้?")) return;
    setBusy(true);
    try {
      await deleteTrip(id);
      setMsg("ลบทริปแล้ว");
      if (tForm.id === id) {
        setTForm((f) => ({ ...f, id: "" }));
      }
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (tripId: string, status: TripStatus) => {
    setBusy(true);
    setMsg("");
    try {
      const res = await setTripStatus({ tripId, status, syncTask: true });
      setMsg(res.message);
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปเดตสถานะไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: "trips" as const, label: "การเดินทาง" },
    { id: "vehicles" as const, label: "ข้อมูลรถ" },
    { id: "inspect" as const, label: "ตรวจสภาพรถ" },
    { id: "fuel" as const, label: "เติมน้ำมัน" },
  ];



  /** คิวเปิดต่อคัน: ใหม่สุด = อันดับ 1 (ขาปัจจุบัน) */
  const rankedTripCards = useMemo(() => {
    let list = [...trips];
    if (tripVehicleFilter) {
      list = list.filter((tr) => tr.vehicle_id === tripVehicleFilter);
    }
    if (tripViewFilter === "mine" && myUserId) {
      const myVehicleIds = new Set(
        vehicles
          .filter((v) => v.caretaker_user_id === myUserId)
          .map((v) => v.id)
      );
      list = list.filter(
        (tr) =>
          myVehicleIds.has(tr.vehicle_id) ||
          tr.last_status_by_user_id === myUserId
      );
    }
    // group by vehicle
    const byV = new Map<string, VehicleTrip[]>();
    for (const tr of list) {
      const arr = byV.get(tr.vehicle_id) || [];
      arr.push(tr);
      byV.set(tr.vehicle_id, arr);
    }
    type Card = {
      trip: VehicleTrip;
      queueRank: number | null; // null = จบแล้ว
      openCount: number;
      isActive: boolean;
    };
    const cards: Card[] = [];
    for (const [, arr] of byV) {
      const open = sortOpenTripsForQueue(arr);
      const openIds = new Map(open.map((t, i) => [t.id, i + 1]));
      const sortedAll = [...arr].sort((a, b) => {
        const ra = openIds.get(a.id) ?? 999;
        const rb = openIds.get(b.id) ?? 999;
        if (ra !== rb) return ra - rb;
        return (
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
        );
      });
      for (const tr of sortedAll) {
        const rank = openIds.get(tr.id) ?? null;
        cards.push({
          trip: tr,
          queueRank: rank,
          openCount: open.length,
          isActive: rank === 1,
        });
      }
    }
    return cards;
  }, [trips, tripViewFilter, tripVehicleFilter, vehicles, myUserId]);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">รถ & การเดินทาง</h1>
        <p className="text-sm text-slate-500">
          จุดเริ่ม = GPS ปัจจุบัน · ปลายทาง = โปรเจกต์ · ลิงก์งานคุมไซต์ · คำนวณน้ำมันเมื่อถึง
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              tab === t.id
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={loading || busy}
          onClick={() => void reload()}
        >
          รีเฟรช
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 whitespace-pre-wrap">
          {msg}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">กำลังโหลด...</p>
      ) : (
        <>
          {tab === "vehicles" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <p className="text-sm font-semibold">
                  {vForm.id ? "แก้ไขรถ" : "เพิ่มทะเบียนรถ"}
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="ป้ายทะเบียน *"
                    value={vForm.plate_number}
                    onChange={(e) =>
                      setVForm((f) => ({ ...f, plate_number: e.target.value }))
                    }
                  />
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="ยี่ห้อ"
                    value={vForm.brand}
                    onChange={(e) =>
                      setVForm((f) => ({ ...f, brand: e.target.value }))
                    }
                  />
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="รุ่น"
                    value={vForm.model}
                    onChange={(e) =>
                      setVForm((f) => ({ ...f, model: e.target.value }))
                    }
                  />
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="สี"
                    value={vForm.color}
                    onChange={(e) =>
                      setVForm((f) => ({ ...f, color: e.target.value }))
                    }
                  />
                  <select
                    className="rounded-lg border px-3 py-2 text-sm"
                    value={vForm.fuel_type}
                    onChange={(e) =>
                      setVForm((f) => ({
                        ...f,
                        fuel_type: e.target.value as FuelType,
                      }))
                    }
                  >
                    {FUEL_OPTS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rounded-lg border px-3 py-2 text-sm"
                    value={vForm.caretaker_user_id}
                    onChange={(e) =>
                      setVForm((f) => ({
                        ...f,
                        caretaker_user_id: e.target.value,
                      }))
                    }
                  >
                    <option value="">ผู้ดูแล (สมาชิกบริษัท)</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {memberLabel(m)}
                      </option>
                    ))}
                  </select>
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="อัตรา กม./ลิตร"
                    value={vForm.fuel_rate_km_per_liter}
                    onChange={(e) =>
                      setVForm((f) => ({
                        ...f,
                        fuel_rate_km_per_liter: e.target.value,
                      }))
                    }
                  />
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="ราคาบาท/ลิตร"
                    value={vForm.fuel_price_per_liter}
                    onChange={(e) =>
                      setVForm((f) => ({
                        ...f,
                        fuel_price_per_liter: e.target.value,
                      }))
                    }
                  />
                  <input
                    type="date"
                    className="rounded-lg border px-3 py-2 text-sm"
                    value={vForm.next_service_at}
                    onChange={(e) =>
                      setVForm((f) => ({
                        ...f,
                        next_service_at: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void saveVehicle()}>
                    {vForm.id ? "บันทึกการแก้ไข" : "บันทึกรถ"}
                  </Button>
                  {vForm.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setVForm(emptyVForm)}
                    >
                      ยกเลิกแก้ไข
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {vehicles.map((v) => {
                  const open = expandedVehicleId === v.id;
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
                    >
                      <button
                        type="button"
                        className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-2 hover:bg-slate-50"
                        onClick={() => {
                          if (open) {
                            setExpandedVehicleId("");
                            setExpandedInsp([]);
                            return;
                          }
                          setExpandedVehicleId(v.id);
                          setExpandedInspLoading(true);
                          void listInspections(v.id)
                            .then((rows) => setExpandedInsp(rows))
                            .catch(() => setExpandedInsp([]))
                            .finally(() => setExpandedInspLoading(false));
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-900">
                            {v.plate_number}{" "}
                            <span className="font-normal text-slate-500 text-sm">
                              {[v.brand, v.model, v.color].filter(Boolean).join(" · ")}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            ผู้ดูแล: {v.caretaker_name || "—"}
                            {v.next_service_at
                              ? ` · นัดตรวจ ${v.next_service_at}`
                              : ""}
                            {" · "}
                            {v.fuel_rate_km_per_liter || "—"} กม./ล.
                          </p>
                        </div>
                        <span className="text-xs text-slate-400">
                          {open ? "ซ่อนประวัติ ▲" : "ดูประวัติตรวจ ▼"}
                        </span>
                        <span
                          className="text-xs text-sky-600 hover:underline px-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            editVehicle(v);
                          }}
                        >
                          แก้ไข
                        </span>
                        <span
                          className="text-xs text-rose-600 hover:underline px-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            void removeVehicle(v.id, v.plate_number);
                          }}
                        >
                          ลบ
                        </span>
                      </button>

                      {open && (
                        <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-3 space-y-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            ประวัติตรวจสภาพ / แจ้งซ่อม
                          </p>
                          {expandedInspLoading && (
                            <p className="text-xs text-slate-400">กำลังโหลด...</p>
                          )}
                          {!expandedInspLoading && !expandedInsp.length && (
                            <p className="text-xs text-slate-400">
                              ยังไม่มีประวัติ — บันทึกที่แท็บ「ตรวจสภาพรถ」
                            </p>
                          )}
                          {/* กลุ่มตามประเภท */}
                          {(["self", "service_center"] as const).map((kind) => {
                            const rows = expandedInsp.filter(
                              (x) => x.inspect_type === kind
                            );
                            if (!rows.length) return null;
                            return (
                              <div key={kind}>
                                <p className="text-xs font-medium text-slate-700 mb-1">
                                  {kind === "self"
                                    ? "ตรวจด้วยตัวเอง"
                                    : "ส่งศูนย์ / อู่"}
                                </p>
                                <ul className="space-y-1.5">
                                  {rows.map((x) => (
                                    <li
                                      key={x.id}
                                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                                    >
                                      <div className="flex justify-between gap-2">
                                        <span className="font-medium">
                                          {x.overall_status === "ok"
                                            ? "ปกติ"
                                            : x.overall_status === "issue"
                                              ? "มีปัญหา / อะไหล่"
                                              : "นัดซ่อม"}
                                        </span>
                                        <span className="text-slate-400">
                                          {new Date(
                                            x.inspected_at
                                          ).toLocaleString("th-TH")}
                                        </span>
                                      </div>
                                      {x.parts_needed && (
                                        <p className="text-amber-800 mt-0.5">
                                          อะไหล่: {x.parts_needed}
                                        </p>
                                      )}
                                      {x.findings && (
                                        <p className="text-slate-600 mt-0.5">
                                          {x.findings}
                                        </p>
                                      )}
                                      {x.service_place && (
                                        <p className="text-sky-800 mt-0.5">
                                          สถานที่: {x.service_place}
                                          {x.service_scheduled_at
                                            ? ` · นัด ${new Date(
                                                x.service_scheduled_at
                                              ).toLocaleString("th-TH")}`
                                            : ""}
                                        </p>
                                      )}
                                      {x.inspector_name && (
                                        <p className="text-slate-400 mt-0.5">
                                          ผู้ตรวจ: {x.inspector_name}
                                        </p>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })}
                          {/* อื่นๆ ที่ไม่มี type */}
                          {expandedInsp.some(
                            (x) =>
                              x.inspect_type !== "self" &&
                              x.inspect_type !== "service_center"
                          ) && (
                            <ul className="space-y-1.5">
                              {expandedInsp
                                .filter(
                                  (x) =>
                                    x.inspect_type !== "self" &&
                                    x.inspect_type !== "service_center"
                                )
                                .map((x) => (
                                  <li
                                    key={x.id}
                                    className="rounded-lg border bg-white px-3 py-2 text-xs"
                                  >
                                    {x.findings || x.parts_needed || x.id}
                                  </li>
                                ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!vehicles.length && (
                  <p className="text-center text-sm text-slate-400 py-6">
                    ยังไม่มีรถ
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === "inspect" && (
            <div className="space-y-4">
              {/* คลังอะไหล่/รายการตรวจ ใช้ซ้ำ */}
              <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4 space-y-2">
                <p className="text-sm font-semibold text-violet-950">
                  คลังรายการตรวจ / อะไหล่ (ใช้ซ้ำทั้งบริษัท)
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    className="min-w-[200px] flex-1 rounded-lg border bg-white px-3 py-2 text-sm"
                    placeholder="เพิ่มรายการ เช่น ผ้าเบรก, แบตเตอรี่"
                    value={newPartName}
                    onChange={(e) => setNewPartName(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void addPartMaster()}
                  >
                    เพิ่มในคลัง
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {checklist.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1 rounded-full bg-white border border-violet-200 px-2.5 py-0.5 text-xs"
                    >
                      {c.name}
                      <button
                        type="button"
                        className="text-rose-500 hover:text-rose-700"
                        title="ซ่อนจากคลัง"
                        onClick={() =>
                          void deleteChecklistItem(c.id).then(async () => {
                            if (orgId) setChecklist(await listChecklistItems(orgId));
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {!checklist.length && (
                    <span className="text-xs text-slate-500">
                      ยังไม่มีรายการ — เพิ่มด้านบนแล้วเลือกตอนบันทึกตรวจ
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <p className="text-sm font-semibold">บันทึกตรวจสภาพ</p>
                <select
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  value={inspVehicleId}
                  onChange={(e) => setInspVehicleId(e.target.value)}
                >
                  <option value="">เลือกรถ</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate_number}
                    </option>
                  ))}
                </select>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    className="rounded-lg border px-3 py-2 text-sm"
                    value={inspForm.inspect_type}
                    onChange={(e) =>
                      setInspForm((f) => ({
                        ...f,
                        inspect_type: e.target.value as "self" | "service_center",
                      }))
                    }
                  >
                    <option value="self">ตรวจด้วยตัวเอง</option>
                    <option value="service_center">ส่งศูนย์</option>
                  </select>
                  <select
                    className="rounded-lg border px-3 py-2 text-sm"
                    value={inspForm.overall_status}
                    onChange={(e) =>
                      setInspForm((f) => ({
                        ...f,
                        overall_status: e.target.value as any,
                      }))
                    }
                  >
                    <option value="ok">ปกติ</option>
                    <option value="issue">มีปัญหา / อะไหล่เสีย</option>
                    <option value="repair_scheduled">นัดซ่อม</option>
                  </select>
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="ผู้ตรวจ"
                    value={inspForm.inspector_name}
                    onChange={(e) =>
                      setInspForm((f) => ({
                        ...f,
                        inspector_name: e.target.value,
                      }))
                    }
                  />
                  <input
                    className="rounded-lg border px-3 py-2 text-sm"
                    placeholder="สถานที่ซ่อม / ศูนย์"
                    value={inspForm.service_place}
                    onChange={(e) =>
                      setInspForm((f) => ({
                        ...f,
                        service_place: e.target.value,
                      }))
                    }
                  />
                  <div className="sm:col-span-2">
                    <p className="mb-1 text-xs text-slate-500">
                      เลือกรายการอะไหล่จากคลัง (ติ๊กได้หลายอัน)
                    </p>
                    <div className="flex flex-wrap gap-2 rounded-lg border bg-slate-50 p-2 max-h-28 overflow-y-auto">
                      {checklist.map((c) => {
                        const on = inspForm.selectedParts.includes(c.name);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setInspForm((f) => ({
                                ...f,
                                selectedParts: on
                                  ? f.selectedParts.filter((x) => x !== c.name)
                                  : [...f.selectedParts, c.name],
                              }))
                            }
                            className={`rounded-full px-2.5 py-0.5 text-xs border ${
                              on
                                ? "bg-violet-600 text-white border-violet-600"
                                : "bg-white text-slate-600 border-slate-200"
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      className="mt-2 w-full rounded-lg border px-3 py-2 text-sm"
                      placeholder="หรือพิมพ์เพิ่ม (นอกคลัง)"
                      value={inspForm.parts_needed}
                      onChange={(e) =>
                        setInspForm((f) => ({
                          ...f,
                          parts_needed: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <textarea
                    className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
                    rows={2}
                    placeholder="ผลการตรวจ"
                    value={inspForm.findings}
                    onChange={(e) =>
                      setInspForm((f) => ({ ...f, findings: e.target.value }))
                    }
                  />
                </div>
                <Button
                  size="sm"
                  disabled={busy || !inspVehicleId}
                  onClick={() => void saveInsp()}
                >
                  บันทึกการตรวจ
                </Button>
              </div>

              <ul className="space-y-2">
                {inspList.map((x) => (
                  <li
                    key={x.id}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                  >
                    <div className="flex flex-wrap gap-2 justify-between">
                      <span className="font-medium">
                        {x.inspect_type === "self" ? "ตรวจเอง" : "ส่งศูนย์"} ·{" "}
                        {x.overall_status === "ok"
                          ? "ปกติ"
                          : x.overall_status === "issue"
                            ? "มีปัญหา"
                            : "นัดซ่อม"}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">
                          {new Date(x.inspected_at).toLocaleString("th-TH")}
                        </span>
                        <button
                          type="button"
                          className="text-xs text-rose-600 hover:underline"
                          onClick={() => {
                            if (!confirm("ลบใบตรวจนี้?")) return;
                            void deleteInspection(x.id).then(async () => {
                              setInspList(await listInspections(inspVehicleId));
                              setMsg("ลบใบตรวจแล้ว");
                            });
                          }}
                        >
                          ลบ
                        </button>
                      </span>
                    </div>
                    {x.parts_needed && (
                      <p className="text-xs text-amber-700 mt-1">
                        อะไหล่: {x.parts_needed}
                      </p>
                    )}
                    {x.findings && (
                      <p className="mt-1 text-slate-600">{x.findings}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          
          {tab === "fuel" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                <p className="text-sm font-semibold text-emerald-950">
                  ถังน้ำมันรถ (Wallet)
                </p>
                <div className="rounded-xl border border-emerald-200/80 bg-white/80 px-3 py-2 text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
                  <p>
                    <b>เติม</b> = เงินเข้า “ถังรถ” ยังไม่ใช่ต้นทุนไซต์
                    (แนะนำ: ไม่เลือกโปรเจกต์ตอนเติม)
                  </p>
                  <p>
                    <b>จัดสรร</b> = ย้ายเงินจากถังรถ → เป็น{" "}
                    <b>รายจ่ายจริงในบัญชีรายรับ–รายจ่ายของไซต์ที่เลือก</b>{" "}
                    ยอดที่กรอกจะถูกสร้างเป็นรายการ expense ที่โปรเจกต์นั้นทันที
                  </p>
                  <p>
                    ใช้เมื่อของจริงกินน้ำมันมากกว่าที่ระบบประมาณจากกม.
                    หรือต้องการส่งยอดที่ยังค้างในถัง (แต่ของจริงหมดแล้ว)
                    ไปไซต์ให้ตรง — กรอกจำนวนที่ต้องการให้บัญชีถูกต้อง แล้วเลือกไซต์
                  </p>
                  <p className="text-slate-500">
                    ทริป「ถึงแล้ว」จะพยายามจัดสรรอัตโนมัติจากสูตรกม. เท่าที่มีในถัง
                    ถ้าไม่พอหรืออยากปรับมือ มาใช้ปุ่มจัดสรรนี้
                  </p>
                </div>
                <select
                  className="w-full rounded-lg border bg-white px-3 py-2 text-sm"
                  value={fuelVehicleId}
                  onChange={(e) => {
                    setFuelVehicleId(e.target.value);
                    void loadFuelPanel(e.target.value);
                  }}
                >
                  <option value="">เลือกรถ</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate_number}
                    </option>
                  ))}
                </select>
                {fuelVehicleId && (
                  <p className="text-sm">
                    คงเหลือในถัง:{" "}
                    <span className="font-bold text-emerald-800 tabular-nums">
                      ฿{fuelBal.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
                    </span>
                  </p>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <p className="text-sm font-semibold">เติมน้ำมัน</p>
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="จำนวนเงิน (บาท) *"
                    value={fuelForm.amount}
                    onChange={(e) =>
                      setFuelForm((f) => ({ ...f, amount: e.target.value }))
                    }
                  />
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="ลิตร (ถ้ามี)"
                    value={fuelForm.liters}
                    onChange={(e) =>
                      setFuelForm((f) => ({ ...f, liters: e.target.value }))
                    }
                  />
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="เลขไมล์"
                    value={fuelForm.odometer}
                    onChange={(e) =>
                      setFuelForm((f) => ({ ...f, odometer: e.target.value }))
                    }
                  />
                  <select
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    value={fuelForm.project_id}
                    onChange={(e) =>
                      setFuelForm((f) => ({ ...f, project_id: e.target.value }))
                    }
                  >
                    <option value="">ไม่ลงโปรเจกต์ตอนเติม (แนะนำ)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        ลงรายจ่ายที่: {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="หมายเหตุ"
                    value={fuelForm.note}
                    onChange={(e) =>
                      setFuelForm((f) => ({ ...f, note: e.target.value }))
                    }
                  />
                  <Button
                    size="sm"
                    disabled={busy || !fuelVehicleId || !orgId}
                    onClick={() => {
                      void (async () => {
                        setBusy(true);
                        try {
                          await refuelVehicle({
                            organization_id: orgId,
                            vehicle_id: fuelVehicleId,
                            amount_baht: Number(fuelForm.amount) || 0,
                            liters: fuelForm.liters
                              ? Number(fuelForm.liters)
                              : undefined,
                            odometer_km: fuelForm.odometer
                              ? Number(fuelForm.odometer)
                              : undefined,
                            project_id: fuelForm.project_id || null,
                            note: fuelForm.note,
                          });
                          setMsg("บันทึกเติมน้ำมันแล้ว");
                          setFuelForm({
                            amount: "",
                            liters: "",
                            odometer: "",
                            project_id: "",
                            note: "",
                          });
                          await loadFuelPanel(fuelVehicleId);
                        } catch (e: unknown) {
                          setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
                        } finally {
                          setBusy(false);
                        }
                      })();
                    }}
                  >
                    บันทึกเติม
                  </Button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <p className="text-sm font-semibold">จัดสรรเข้าโปรเจกต์</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    กรอกยอด (บาท) + เลือกไซต์ → ระบบสร้าง{" "}
                    <b>รายจ่ายในหน้าการเงินของไซต์นั้น</b> และลดยอดถังรถ
                    เท่าจำนวนที่กรอก ใช้ปรับเมื่อประมาณการจากทริปไม่ตรงของจริง
                  </p>
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="จำนวนเงิน *"
                    value={allocForm.amount}
                    onChange={(e) =>
                      setAllocForm((f) => ({ ...f, amount: e.target.value }))
                    }
                  />
                  <select
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    value={allocForm.project_id}
                    onChange={(e) =>
                      setAllocForm((f) => ({ ...f, project_id: e.target.value }))
                    }
                  >
                    <option value="">เลือกโปรเจกต์ *</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    placeholder="หมายเหตุ"
                    value={allocForm.note}
                    onChange={(e) =>
                      setAllocForm((f) => ({ ...f, note: e.target.value }))
                    }
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !fuelVehicleId || !orgId}
                    onClick={() => {
                      void (async () => {
                        setBusy(true);
                        try {
                          await allocateFuelToProject({
                            organization_id: orgId,
                            vehicle_id: fuelVehicleId,
                            project_id: allocForm.project_id,
                            amount_baht: Number(allocForm.amount) || 0,
                            note: allocForm.note,
                          });
                          setMsg("จัดสรรเข้าโปรเจกต์แล้ว");
                          setAllocForm({ amount: "", project_id: "", note: "" });
                          await loadFuelPanel(fuelVehicleId);
                        } catch (e: unknown) {
                          setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
                        } finally {
                          setBusy(false);
                        }
                      })();
                    }}
                  >
                    จัดสรร
                  </Button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <p className="px-4 py-2 text-xs font-semibold text-slate-500 border-b">
                  ประวัติถังน้ำมัน
                </p>
                <ul className="max-h-64 overflow-y-auto divide-y text-sm">
                  {fuelLedger.map((r) => (
                    <li key={r.id} className="px-4 py-2 flex justify-between gap-2 items-start">
                      <span className="min-w-0 flex-1">
                        {r.entry_type === "refuel"
                          ? "เติม"
                          : r.entry_type === "allocate"
                            ? "จัดสรร"
                            : "ปรับ"}
                        {r.note ? ` · ${r.note}` : ""}
                        {!r.finance_entry_id && r.entry_type === "allocate" && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            (ยังไม่เข้าบัญชี — รายการก่อนแก้ระบบ)
                          </span>
                        )}
                        <span className="block text-[10px] text-slate-400">
                          {new Date(r.created_at).toLocaleString("th-TH")}
                          {r.created_by_name || r.created_by_email
                            ? ` · ${[r.created_by_name, r.created_by_email].filter(Boolean).join(" · ")}`
                            : ""}
                        </span>
                      </span>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`tabular-nums font-medium ${
                            r.entry_type === "allocate"
                              ? "text-rose-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {r.entry_type === "allocate" ? "−" : "+"}
                          {Number(r.amount_baht).toLocaleString("th-TH")}
                        </span>
                        <button
                          type="button"
                          className="text-[10px] text-slate-500 hover:text-rose-600"
                          disabled={busy}
                          onClick={() =>
                            void (async () => {
                              const msg =
                                r.entry_type === "allocate"
                                  ? "ลบการจัดสรรนี้? จะคืนยอดเข้าถังรถ และลบรายจ่ายในบัญชี (ถ้ามี)"
                                  : "ลบรายการเติมนี้? ยอดถังจะลดลงตามจำนวนที่เติม";
                              if (!confirm(msg)) return;
                              try {
                                setBusy(true);
                                await reverseFuelLedgerEntry(r.id);
                                setMsg("ลบประวัติและปรับยอดแล้ว");
                                if (fuelVehicleId) await loadFuelPanel(fuelVehicleId);
                              } catch (e: unknown) {
                                setMsg(
                                  e instanceof Error ? e.message : "ลบไม่สำเร็จ"
                                );
                              } finally {
                                setBusy(false);
                              }
                            })()
                          }
                        >
                          ลบ · คืนยอด
                        </button>
                      </div>
                    </li>
                  ))}
                  {!fuelLedger.length && (
                    <li className="px-4 py-6 text-center text-slate-400 text-xs">
                      ยังไม่มีรายการ — เลือกรถแล้วเติมน้ำมัน
                    </li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {tab === "trips" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-sm space-y-3">
                <p className="text-sm font-semibold text-sky-950">
                  {tForm.id ? "แก้ไขทริป" : "สร้างการเดินทาง"}
                </p>
                <p className="text-[11px] text-sky-800/90">
                  จุดเริ่มระบบอ่าน <strong>พิกัด GPS ปัจจุบัน</strong> อัตโนมัติ ·
                  เลือกเฉพาะ <strong>โปรเจกต์ปลายทาง</strong> · งานดึงจากคุมไซต์ของปลายทาง
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    className="rounded-lg border bg-white px-3 py-2 text-sm"
                    value={tForm.vehicle_id}
                    onChange={(e) =>
                      setTForm((f) => ({ ...f, vehicle_id: e.target.value }))
                    }
                  >
                    <option value="">เลือกรถ *</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate_number}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rounded-lg border bg-white px-3 py-2 text-sm"
                    value={tForm.purpose}
                    onChange={(e) =>
                      setTForm((f) => ({
                        ...f,
                        purpose: e.target.value as TripPurpose,
                        linked_task_id: "",
                      }))
                    }
                  >
                    {(Object.keys(PURPOSE_LABEL) as TripPurpose[]).map((k) => (
                      <option key={k} value={k}>
                        {PURPOSE_LABEL[k]}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rounded-lg border bg-white px-3 py-2 text-sm sm:col-span-2"
                    value={tForm.to_project_id}
                    onChange={(e) =>
                      setTForm((f) => ({
                        ...f,
                        to_project_id: e.target.value,
                        linked_task_id: "",
                      }))
                    }
                  >
                    <option value="">โปรเจกต์ปลายทาง *</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rounded-lg border bg-white px-3 py-2 text-sm sm:col-span-2"
                    value={tForm.linked_task_id}
                    onChange={(e) =>
                      setTForm((f) => ({ ...f, linked_task_id: e.target.value }))
                    }
                  >
                    <option value="">
                      {tForm.to_project_id
                        ? taskOpts.length
                          ? `เลือกงาน · ${PURPOSE_LABEL[tForm.purpose]} (${taskOpts.length} รายการ)`
                          : `ไม่พบงาน「${PURPOSE_LABEL[tForm.purpose]}」ที่ปลายทาง — สร้างในคุมไซต์ก่อน หรือเปลี่ยนหมวดทริป`
                        : "เลือกโปรเจกต์ปลายทางก่อน แล้วระบบจะดึงงานจากคุมไซต์"}
                    </option>
                    {taskOpts.map((tk) => (
                      <option key={tk.id} value={tk.id}>
                        {tk.title}
                        {tk.order_status ? ` · ${tk.order_status}` : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    className="rounded-lg border bg-white px-3 py-2 text-sm sm:col-span-2"
                    placeholder="หมายเหตุ"
                    value={tForm.note}
                    onChange={(e) =>
                      setTForm((f) => ({ ...f, note: e.target.value }))
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void saveTrip()}>
                    {tForm.id ? "บันทึกการแก้ไข" : "สร้างทริป (GPS เริ่มต้น)"}
                  </Button>
                  {tForm.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setTForm({
                          id: "",
                          vehicle_id: tForm.vehicle_id,
                          to_project_id: "",
                          purpose: "deliver",
                          linked_task_id: "",
                          note: "",
                        })
                      }
                    >
                      ยกเลิกแก้ไข
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 items-center mb-3">
                <div className="flex rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <button
                    type="button"
                    className={`px-3 py-1.5 ${tripViewFilter === "all" ? "bg-slate-900 text-white" : "bg-white text-slate-600"}`}
                    onClick={() => setTripViewFilter("all")}
                  >
                    รถทุกคัน
                  </button>
                  <button
                    type="button"
                    className={`px-3 py-1.5 ${tripViewFilter === "mine" ? "bg-slate-900 text-white" : "bg-white text-slate-600"}`}
                    onClick={() => setTripViewFilter("mine")}
                  >
                    รถ/ทริปของฉัน
                  </button>
                </div>
                <select
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  value={tripVehicleFilter}
                  onChange={(e) => setTripVehicleFilter(e.target.value)}
                >
                  <option value="">ทุกรถ</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate_number}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-slate-500 ml-auto">
                  {rankedTripCards.length} รายการ
                </span>
              </div>

              <div className="space-y-3">
                {rankedTripCards.map(({ trip: tr, queueRank, openCount, isActive }) => {
                  const v = vehicleMap[tr.vehicle_id];
                  const statuses = allowedTripStatuses(tr.purpose);
                  const done = tr.status === "arrived";
                  const cancelled = tr.status === "cancelled";
                  return (
                    <div
                      key={tr.id}
                      className={`rounded-2xl border p-4 shadow-sm select-none ${
                        done
                          ? "border-emerald-300 bg-emerald-50/80 border-l-4 border-l-emerald-500"
                          : cancelled
                            ? "border-slate-200 bg-slate-50 opacity-70"
                            : isActive
                              ? "border-sky-300 bg-white border-l-4 border-l-sky-500"
                              : "border-slate-200 bg-slate-50/80 border-l-4 border-l-slate-300"
                      }`}
                      onPointerDown={(e) => {
                        if (queueRank == null || openCount <= 1 || done || cancelled)
                          return;
                        // ไม่รบกวนปุ่ม
                        const tag = (e.target as HTMLElement).tagName;
                        if (["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"].includes(tag))
                          return;
                        const pointerId = e.pointerId;
                        const startY = e.clientY;
                        let moved = false;
                        const timer = window.setTimeout(() => {
                          moved = true;
                          void (async () => {
                            try {
                              setBusy(true);
                              await moveTripQueueUp(tr.vehicle_id, tr.id);
                              setMsg("กดค้าง — เลื่อนคิวขึ้นแล้ว");
                              await reload();
                            } catch (err: unknown) {
                              setMsg(
                                err instanceof Error ? err.message : "เลื่อนคิวไม่สำเร็จ"
                              );
                            } finally {
                              setBusy(false);
                            }
                          })();
                        }, 480);
                        const clear = () => {
                          window.clearTimeout(timer);
                          window.removeEventListener("pointerup", clear);
                          window.removeEventListener("pointercancel", clear);
                          window.removeEventListener("pointermove", onMove);
                        };
                        const onMove = (ev: PointerEvent) => {
                          if (Math.abs(ev.clientY - startY) > 12) clear();
                        };
                        window.addEventListener("pointerup", clear);
                        window.addEventListener("pointercancel", clear);
                        window.addEventListener("pointermove", onMove);
                      }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900 flex flex-wrap items-center gap-2">
                            <span>
                              {PURPOSE_LABEL[tr.purpose]} · {v?.plate_number || "รถ"}
                            </span>
                            {queueRank != null && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isActive
                                    ? "bg-sky-600 text-white"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                คิว {queueRank}/{openCount}
                              </span>
                            )}
                            {done && (
                              <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-semibold">
                                สำเร็จ
                              </span>
                            )}
                            {queueRank != null && openCount > 1 && (
                              <span className="inline-flex items-center gap-0.5 ml-1">
                                <button
                                  type="button"
                                  title="เลื่อนขึ้น (คิวก่อนหน้า)"
                                  disabled={busy || queueRank <= 1}
                                  className="h-6 w-6 rounded-md border border-slate-200 bg-white text-xs text-slate-700 disabled:opacity-30 hover:bg-sky-50"
                                  onClick={() =>
                                    void (async () => {
                                      try {
                                        setBusy(true);
                                        await moveTripQueueUp(tr.vehicle_id, tr.id);
                                        setMsg("เลื่อนคิวขึ้นแล้ว");
                                        await reload();
                                      } catch (e: unknown) {
                                        setMsg(
                                          e instanceof Error
                                            ? e.message
                                            : "เลื่อนคิวไม่สำเร็จ"
                                        );
                                      } finally {
                                        setBusy(false);
                                      }
                                    })()
                                  }
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  title="เลื่อนลง"
                                  disabled={busy || queueRank >= openCount}
                                  className="h-6 w-6 rounded-md border border-slate-200 bg-white text-xs text-slate-700 disabled:opacity-30 hover:bg-sky-50"
                                  onClick={() =>
                                    void (async () => {
                                      try {
                                        setBusy(true);
                                        await moveTripQueueDown(tr.vehicle_id, tr.id);
                                        setMsg("เลื่อนคิวลงแล้ว");
                                        await reload();
                                      } catch (e: unknown) {
                                        setMsg(
                                          e instanceof Error
                                            ? e.message
                                            : "เลื่อนคิวไม่สำเร็จ"
                                        );
                                      } finally {
                                        setBusy(false);
                                      }
                                    })()
                                  }
                                >
                                  ↓
                                </button>
                              </span>
                            )}
                          </p>
                          {queueRank != null && openCount > 1 && (
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              กด ↑↓ เพื่อสลับลำดับคิว · คิว 1 เท่านั้นที่ดำเนินการได้
                            </p>
                          )}
                          <p className="text-xs text-slate-500">
                            {(tr.from_label || "GPS") + " → " + (tr.to_label || "—")}
                            {tr.linked_task_title
                              ? ` · งาน: ${tr.linked_task_title}`
                              : ""}
                          </p>
                          <p className="mt-1 text-xs flex flex-wrap gap-1 items-center">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium">
                              {TRIP_STATUS_LABEL[tr.status]}
                            </span>
                            {tripIsOnBreak(tr.note) && tr.status !== "arrived" && (
                              <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 font-medium">
                                พักระหว่างทาง
                              </span>
                            )}
                            {tripRerouteSummary(tr.note) && (
                              <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 font-medium">
                                เปลี่ยนเส้นทาง{tripRerouteSummary(tr.note) ? ` · ${tripRerouteSummary(tr.note)}` : ""}
                              </span>
                            )}
                            {tr.distance_km != null && (
                              <span className="ml-2 text-slate-600">
                                {tr.distance_km} กม. · {tr.duration_minutes ?? "—"} นาที
                                {tr.fuel_cost != null &&
                                  ` · น้ำมัน ~฿${Number(tr.fuel_cost).toLocaleString("th-TH")}`}
                              </span>
                            )}
                          </p>
                          {(tr.last_status_by_name || tr.last_status_by_email) && (
                            <p className="mt-1 text-[11px] text-slate-600">
                              ผู้กดสถานะล่าสุด:{" "}
                              <span className="font-medium text-slate-800">
                                {[tr.last_status_by_name, tr.last_status_by_email]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              {tr.last_status_at && (
                                <span className="text-slate-400">
                                  {" "}
                                  · {new Date(tr.last_status_at).toLocaleString("th-TH")}
                                </span>
                              )}
                            </p>
                          )}
                          {tr.status === "arrived" && (
                            <p className="mt-1 rounded-md bg-orange-50 border border-orange-200 px-2 py-1 text-[11px] text-orange-900">
                              ของถึงไซต์แล้ว — รอ「รับของ」ที่หน้างาน (ยังไม่ถือว่าได้รับของ)
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {isActive && !done && !cancelled && (
                            <>
                          {statuses
                            .filter((s) => s !== tr.status && s !== "planned")
                            .map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant={s === "arrived" ? "default" : "outline"}
                                disabled={busy || tr.status === "arrived"}
                                className="text-xs"
                                onClick={() => void changeStatus(tr.id, s)}
                              >
                                {TRIP_STATUS_LABEL[s]}
                              </Button>
                            ))}
                            </>
                          )}
                          {!isActive && queueRank != null && queueRank > 1 && (
                            <span className="text-[11px] text-slate-500 px-2">
                              รอคิว — ดำเนินการได้เมื่อคิวก่อนหน้าถึงแล้ว
                            </span>
                          )}
                          {isActive &&
                            !done &&
                            !cancelled &&
                            tr.status === "planned" && (
                              <Button
                                size="sm"
                                className="text-xs"
                                disabled={busy}
                                onClick={() =>
                                  void (async () => {
                                    try {
                                      setBusy(true);
                                      await continueTripLeg(tr.id);
                                      setMsg("เริ่มเดินทางต่อ — บันทึกเวลา/พิกัดใหม่แล้ว");
                                      await reload();
                                    } catch (e: unknown) {
                                      setMsg(
                                        e instanceof Error ? e.message : "ไม่สำเร็จ"
                                      );
                                    } finally {
                                      setBusy(false);
                                    }
                                  })()
                                }
                              >
                                เดินทางต่อ
                              </Button>
                            )}
                          {isActive && tr.status !== "arrived" && tr.status !== "cancelled" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs"
                                disabled={busy}
                                onClick={() =>
                                  void (async () => {
                                    try {
                                      setBusy(true);
                                      const on = !tripIsOnBreak(tr.note);
                                      await setTripOnBreak(
                                        tr.id,
                                        on,
                                        on ? "พัก/แวะ" : undefined
                                      );
                                      setMsg(on ? "ตั้งพักระหว่างทางแล้ว" : "กลับเส้นทางแล้ว");
                                      await reload();
                                    } catch (e: unknown) {
                                      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
                                    } finally {
                                      setBusy(false);
                                    }
                                  })()
                                }
                              >
                                {tripIsOnBreak(tr.note) ? "กลับวิ่ง" : "พักระหว่างทาง"}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs border-amber-300 text-amber-900"
                                disabled={busy}
                                onClick={() => {
                                  setLegPanel({
                                    tripId: tr.id,
                                    vehicleId: tr.vehicle_id,
                                  });
                                  setLegForm({
                                    to_project_id: "",
                                    purpose: tr.purpose,
                                    linked_task_id: "",
                                  });
                                }}
                              >
                                เพิ่มเส้นทาง
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs border-rose-200 text-rose-700"
                                disabled={busy}
                                onClick={() =>
                                  void (async () => {
                                    if (
                                      !confirm(
                                        "ยกเลิกขา/ทริปนี้? งานที่ลิงก์จะถูกแปะว่าต้องจัดคิวใหม่"
                                      )
                                    )
                                      return;
                                    try {
                                      setBusy(true);
                                      await cancelTripLeg(tr.id);
                                      setMsg("ยกเลิกเส้นทางแล้ว");
                                      await reload();
                                    } catch (e: unknown) {
                                      setMsg(
                                        e instanceof Error ? e.message : "ยกเลิกไม่สำเร็จ"
                                      );
                                    } finally {
                                      setBusy(false);
                                    }
                                  })()
                                }
                              >
                                ยกเลิกขา
                              </Button>
                            </>
                          )}
                          <button
                            type="button"
                            className="text-xs text-sky-600 hover:underline px-1"
                            onClick={() => editTrip(tr)}
                          >
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            className="text-xs text-rose-600 hover:underline px-1"
                            onClick={() => void removeTrip(tr.id)}
                          >
                            ลบ
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!rankedTripCards.length && (
                  <p className="text-center text-sm text-slate-400 py-8">
                    {trips.length ? "ไม่พบทริปตามตัวกรอง" : "ยังไม่มีทริป"}
                  </p>
                )}

            {legPanel && (
              <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3">
                <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">เพิ่มเส้นทาง (สอดคิว)</p>
                      <p className="text-[11px] text-slate-500">
                        ขาใหม่ไปก่อน · งานเดิมถูกเลื่อนเป็นรอคิว · ค่าน้ำมันตัดที่ปลายทางที่กดถึงแล้ว
                      </p>
                    </div>
                    <button
                      type="button"
                      className="text-slate-400 text-sm"
                      onClick={() => setLegPanel(null)}
                    >
                      ปิด
                    </button>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">โปรเจกต์ปลายทาง *</label>
                    <select
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      value={legForm.to_project_id}
                      onChange={(e) =>
                        setLegForm((f) => ({
                          ...f,
                          to_project_id: e.target.value,
                          linked_task_id: "",
                        }))
                      }
                    >
                      <option value="">— เลือกโปรเจกต์ —</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">หมวดงาน</label>
                    <select
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      value={legForm.purpose}
                      onChange={(e) =>
                        setLegForm((f) => ({
                          ...f,
                          purpose: e.target.value as TripPurpose,
                          linked_task_id: "",
                        }))
                      }
                    >
                      {Object.entries(PURPOSE_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">งานที่ปลายทาง (จากคุมไซต์)</label>
                    <select
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      value={legForm.linked_task_id}
                      onChange={(e) =>
                        setLegForm((f) => ({ ...f, linked_task_id: e.target.value }))
                      }
                    >
                      <option value="">— ไม่ผูกงาน / เลือกภายหลัง —</option>
                      {legTasks.map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {tk.title}
                        </option>
                      ))}
                    </select>
                    {legForm.to_project_id && !legTasks.length && (
                      <p className="mt-1 text-[10px] text-amber-700">
                        ไม่พบงานหมวดนี้ที่ปลายทาง — สร้างในคุมไซต์ก่อน หรือไม่ผูกก็ได้
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button
                      className="flex-1"
                      disabled={busy || !legForm.to_project_id || !orgId}
                      onClick={() =>
                        void (async () => {
                          if (!legPanel || !orgId) return;
                          try {
                            setBusy(true);
                            const task = legTasks.find(
                              (x) => x.id === legForm.linked_task_id
                            );
                            const res = await addDeliveryLeg({
                              organization_id: orgId,
                              vehicle_id: legPanel.vehicleId,
                              current_trip_id: legPanel.tripId,
                              to_project_id: legForm.to_project_id,
                              purpose: legForm.purpose,
                              linked_task_id: legForm.linked_task_id || null,
                              linked_task_title: task?.title || null,
                            });
                            setMsg(res.message);
                            setLegPanel(null);
                            await reload();
                          } catch (e: unknown) {
                            setMsg(e instanceof Error ? e.message : "เพิ่มเส้นทางไม่สำเร็จ");
                          } finally {
                            setBusy(false);
                          }
                        })()
                      }
                    >
                      ยืนยันเพิ่มเส้นทาง
                    </Button>
                    <Button variant="outline" onClick={() => setLegPanel(null)}>
                      ยกเลิก
                    </Button>
                  </div>
                </div>
              </div>
            )}

              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
