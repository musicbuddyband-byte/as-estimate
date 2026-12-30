/**
 * วางที่: lib/site-fleet.ts
 * รถ · ตรวจสภาพ · ทริป GPS · ผูกงานคุมไซต์ · ส่งค่าน้ำมันเข้าการเงิน
 */
import { createClient } from "@/lib/supabase";

export type FuelType = "gasoline" | "diesel" | "gas" | "ev" | "hybrid" | "other";
export type TripPurpose = "inspect" | "deliver" | "purchase" | "work";
export type TripStatus =
  | "planned"
  | "purchased"
  | "delivering"
  | "arrived"
  | "cancelled";

export type OrgVehicle = {
  id: string;
  organization_id: string;
  code: string | null;
  brand: string | null;
  model: string | null;
  color: string | null;
  plate_number: string;
  fuel_type: FuelType;
  fuel_rate_km_per_liter: number | null;
  fuel_price_per_liter: number | null;
  caretaker_name: string | null;
  caretaker_user_id: string | null;
  status: string;
  next_service_at: string | null;
  odometer_km: number | null;
  notes: string | null;
};

export type VehicleTrip = {
  id: string;
  organization_id: string;
  vehicle_id: string;
  from_project_id: string | null;
  to_project_id: string | null;
  from_label: string | null;
  to_label: string | null;
  purpose: TripPurpose;
  linked_task_id: string | null;
  linked_task_title: string | null;
  status: TripStatus;
  start_lat: number | null;
  start_lng: number | null;
  end_lat: number | null;
  end_lng: number | null;
  last_lat: number | null;
  last_lng: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
  fuel_liters: number | null;
  fuel_cost: number | null;
  finance_entry_id: string | null;
  started_at: string | null;
  arrived_at: string | null;
  photo_urls: string[] | null;
  note: string | null;
  created_at: string;
  last_status_by_user_id?: string | null;
  last_status_by_name?: string | null;
  last_status_by_email?: string | null;
  last_status_at?: string | null;
};

export const PURPOSE_LABEL: Record<TripPurpose, string> = {
  inspect: "ตรวจงาน",
  deliver: "ส่งของ",
  purchase: "ซื้อของ",
  work: "ทำงาน",
};

export const TRIP_STATUS_LABEL: Record<TripStatus, string> = {
  planned: "วางแผน",
  purchased: "เลือกซื้อแล้ว",
  delivering: "กำลังจัดส่ง",
  arrived: "ถึงแล้ว",
  cancelled: "ยกเลิก",
};

/** หมวดงานคุมไซต์ที่ดึงมาผูกทริป (ค่าจริงจาก site-ops TaskType) */
export function taskTypesForPurpose(purpose: TripPurpose): string[] {
  switch (purpose) {
    case "inspect":
      return ["inspection"];
    case "deliver":
    case "purchase":
      return ["material_order"];
    case "work":
      return ["normal", "work_plan"];
    default:
      return [];
  }
}

/**
 * ฟิลเตอร์งานตามหมวดทริป — ตรงกับ ORDER_STATUS ใน site-ops
 * planned = รอจอง/ยืนยัน
 * confirmed = จองแล้ว · รอจัดส่ง
 * delivering = กำลังจัดส่ง
 * received = รับของแล้ว (ไม่เอามาเลือกทริปใหม่)
 */
export function taskStatusFilterForPurpose(
  purpose: TripPurpose
): ((t: {
  task_type?: string | null;
  order_status?: string | null;
  status?: string | null;
}) => boolean) {
  return (t) => {
    const type = (t.task_type || "normal").toLowerCase();
    const order = (t.order_status || "planned").toLowerCase();
    const st = (t.status || "").toLowerCase();
    if (st === "done" || st === "cancelled") return false;

    if (purpose === "deliver") {
      // ส่งของ: สั่งซื้อที่จองแล้ว/กำลังส่ง (ยังไม่รับ)
      return (
        type === "material_order" &&
        (order === "confirmed" || order === "delivering")
      );
    }
    if (purpose === "purchase") {
      // ซื้อของ: รอจอง/ยืนยัน
      return type === "material_order" && (order === "planned" || order === "");
    }
    if (purpose === "inspect") {
      return type === "inspection";
    }
    // ทำงาน
    return type === "normal" || type === "work_plan";
  };
}

/** สถานะทริปที่อนุญาตตามหมวด */
export function allowedTripStatuses(purpose: TripPurpose): TripStatus[] {
  if (purpose === "deliver") return ["planned", "delivering", "arrived", "cancelled"];
  if (purpose === "purchase") return ["planned", "purchased", "delivering", "arrived", "cancelled"];
  // ตรวจงาน + ทำงาน
  return ["planned", "arrived", "cancelled"];
}

/** ระยะทาง Haversine (กม.) */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcFuel(
  distanceKm: number,
  rateKmPerL: number,
  pricePerL: number
): { liters: number; cost: number } {
  if (!rateKmPerL || rateKmPerL <= 0) return { liters: 0, cost: 0 };
  const liters = distanceKm / rateKmPerL;
  return { liters, cost: liters * (pricePerL || 0) };
}

export async function getGpsPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("อุปกรณ์ไม่รองรับ GPS"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      (err) => reject(new Error(err.message || "อ่าน GPS ไม่สำเร็จ")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

export async function listVehicles(orgId: string): Promise<OrgVehicle[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicles")
    .select("*")
    .eq("organization_id", orgId)
    .order("plate_number");
  if (error) throw new Error(error.message);
  return (data as OrgVehicle[]) || [];
}

export async function upsertVehicle(
  row: Partial<OrgVehicle> & { organization_id: string; plate_number: string }
) {
  const supabase = createClient();
  const payload = { ...row, updated_at: new Date().toISOString() };
  if (row.id) {
    const { data, error } = await supabase
      .from("org_vehicles")
      .update(payload)
      .eq("id", row.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as OrgVehicle;
  }
  const { data, error } = await supabase
    .from("org_vehicles")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as OrgVehicle;
}

export async function listTrips(orgId: string, limit = 50): Promise<VehicleTrip[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_trips")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data as VehicleTrip[]) || [];
}

export async function createTrip(input: {
  organization_id: string;
  vehicle_id: string;
  from_project_id?: string | null;
  to_project_id?: string | null;
  from_label?: string;
  to_label?: string;
  purpose: TripPurpose;
  linked_task_id?: string | null;
  linked_task_title?: string | null;
  note?: string;
}) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("org_vehicle_trips")
    .insert({
      ...input,
      status: "planned",
      created_by: user?.id || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as VehicleTrip;
}

/**
 * เปลี่ยนสถานะทริป + GPS + คำนวณน้ำมัน + ลิงก์งาน + ส่งการเงินเมื่อถึง
 */
export async function setTripStatus(opts: {
  tripId: string;
  status: TripStatus;
  photoUrls?: string[];
  /** อัปเดต order_status งานคุมไซต์ */
  syncTask?: boolean;
}): Promise<{ trip: VehicleTrip; message: string }> {
  const supabase = createClient();
  const { data: trip, error } = await supabase
    .from("org_vehicle_trips")
    .select("*")
    .eq("id", opts.tripId)
    .single();
  if (error || !trip) throw new Error(error?.message || "ไม่พบทริป");

  const allowed = allowedTripStatuses(trip.purpose as TripPurpose);
  if (!allowed.includes(opts.status)) {
    throw new Error(`หมวด「${PURPOSE_LABEL[trip.purpose as TripPurpose]}」ใช้สถานะนี้ไม่ได้`);
  }

  let gps: { lat: number; lng: number } | null = null;
  try {
    gps = await getGpsPosition();
  } catch {
    gps = null;
  }

  // ใครกดสถานะ
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let actorName: string | null = null;
  let actorEmail: string | null = null;
  if (user) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle();
    actorName = (prof?.full_name as string) || null;
    actorEmail = (prof?.email as string) || user.email || null;
  }
  const actorLabel = [actorName, actorEmail].filter(Boolean).join(" · ") || "ไม่ระบุ";

  const patch: Record<string, unknown> = {
    status: opts.status,
    updated_at: new Date().toISOString(),
    last_status_by_user_id: user?.id || null,
    last_status_by_name: actorName,
    last_status_by_email: actorEmail,
    last_status_at: new Date().toISOString(),
  };
  if (opts.photoUrls?.length) {
    const prev = (trip.photo_urls as string[]) || [];
    patch.photo_urls = [...prev, ...opts.photoUrls];
  }
  if (gps) {
    patch.last_lat = gps.lat;
    patch.last_lng = gps.lng;
    patch.last_gps_at = new Date().toISOString();
    await supabase.from("org_vehicle_trip_points").insert({
      trip_id: trip.id,
      lat: gps.lat,
      lng: gps.lng,
    });
  }

  // เริ่มเดินทาง
  if (
    (opts.status === "delivering" || opts.status === "purchased") &&
    !trip.started_at
  ) {
    patch.started_at = new Date().toISOString();
    if (gps) {
      patch.start_lat = gps.lat;
      patch.start_lng = gps.lng;
    }
  }

  // ถึงแล้ว — คำนวณระยะ / น้ำมัน / ส่งการเงิน
  if (opts.status === "arrived") {
    patch.arrived_at = new Date().toISOString();
    if (gps) {
      patch.end_lat = gps.lat;
      patch.end_lng = gps.lng;
    }
    const slat = Number(trip.start_lat ?? patch.start_lat);
    const slng = Number(trip.start_lng ?? patch.start_lng);
    const elat = Number(gps?.lat ?? trip.end_lat);
    const elng = Number(gps?.lng ?? trip.end_lng);
    if (slat && slng && elat && elng) {
      const dist = haversineKm(slat, slng, elat, elng);
      patch.distance_km = Math.round(dist * 100) / 100;
      const startMs = new Date(String(trip.started_at || trip.created_at)).getTime();
      const endMs = Date.now();
      patch.duration_minutes = Math.max(0, Math.round((endMs - startMs) / 60000));

      const { data: vehicle } = await supabase
        .from("org_vehicles")
        .select("fuel_rate_km_per_liter, fuel_price_per_liter, plate_number")
        .eq("id", trip.vehicle_id)
        .maybeSingle();
      if (vehicle) {
        const { liters, cost } = calcFuel(
          dist,
          Number(vehicle.fuel_rate_km_per_liter) || 10,
          Number(vehicle.fuel_price_per_liter) || 0
        );
        patch.fuel_liters = Math.round(liters * 100) / 100;
        patch.fuel_cost = Math.round(cost * 100) / 100;
      }
    }
  }

  const { data: updated, error: upErr } = await supabase
    .from("org_vehicle_trips")
    .update(patch)
    .eq("id", trip.id)
    .select("*")
    .single();
  if (upErr) throw new Error(upErr.message);

  // ลิงก์สถานะงานคุมไซต์ (ถึงแล้ว ≠ รับของแล้ว)
  if (opts.syncTask !== false && trip.linked_task_id) {
    await syncLinkedTaskStatus(
      trip.linked_task_id,
      opts.status,
      trip.purpose as TripPurpose,
      actorLabel
    );
  }

  // ส่งค่าน้ำมันเข้าการเงินเมื่อถึงแล้ว
  let message = `อัปเดตสถานะเป็น「${TRIP_STATUS_LABEL[opts.status]}」 · โดย ${actorLabel}`;
  if (opts.status === "arrived") {
    message +=
      "\nของถึงไซต์แล้ว — งานคุมไซต์ยังเป็น「กำลังจัดส่ง / รอรับของ」ไม่ได้เปลี่ยนเป็นรับของแล้ว (ต้องกดรับที่หน้างาน)";
  }
  if (opts.status === "arrived" && Number(updated.fuel_cost) > 0 && !trip.finance_entry_id) {
    try {
      // ใช้ wallet ก่อน — ตัดจากถังรถเข้าโปรเจกต์ (ไม่ยิงรายจ่ายสูตรล้วนถ้าถังว่าง)
      const allocated = await autoAllocateTripFuel(updated as VehicleTrip);
      if (allocated) {
        await supabase
          .from("org_vehicle_trips")
          .update({ finance_entry_id: allocated.finance_entry_id })
          .eq("id", trip.id);
        message += ` · จัดสรรน้ำมันจากถังรถ ฿${Number(allocated.amount_baht).toLocaleString("th-TH")} เข้าโปรเจกต์ (ประมาณการจากกม.)`;
      } else {
        message +=
          " · ยังไม่ตัดบัญชีน้ำมัน (ถังรถว่างหรือไม่มีโปรเจกต์ปลายทาง) — เติมน้ำมันที่แท็บรถก่อน แล้วจัดสรรได้";
      }
    } catch (e) {
      message += " · จัดสรรน้ำมันไม่สำเร็จ: " + (e instanceof Error ? e.message : "");
    }
  }

  return { trip: updated as VehicleTrip, message };
}

/**
 * ซิงก์สถานะไปหน้างานคุมไซต์
 * สำคัญ: 「ถึงแล้ว」≠ รับของแล้ว
 *   → ตั้ง order_status = delivering (กำลังจัดส่ง/ของถึงรอรับ)
 *   → เขียน note เตือนชัดเจน ให้หน้างานกด「รับของแล้ว」เอง
 */
async function syncLinkedTaskStatus(
  taskId: string,
  tripStatus: TripStatus,
  purpose: TripPurpose,
  actorLabel?: string
) {
  const supabase = createClient();

  if (purpose !== "deliver" && purpose !== "purchase") {
    // ตรวจงาน/ทำงาน: แค่แนบบันทึกว่าถึงไซต์แล้ว ไม่บังคับปิดงาน
    if (tripStatus === "arrived") {
      const { data: task } = await supabase
        .from("project_tasks")
        .select("note")
        .eq("id", taskId)
        .maybeSingle();
      const stamp = new Date().toLocaleString("th-TH");
      const line = `🚗 ทริปถึงไซต์แล้ว (${stamp})${actorLabel ? ` · โดย ${actorLabel}` : ""} — รอดำเนินการต่อที่หน้างาน`;
      const prev = (task?.note || "").trim();
      const note = prev.includes("ทริปถึงไซต์แล้ว")
        ? prev
        : prev
          ? `${prev}\n${line}`
          : line;
      await supabase
        .from("project_tasks")
        .update({ note, updated_at: new Date().toISOString() })
        .eq("id", taskId);
    }
    return;
  }

  // material_order
  let order_status: string | null = null;
  if (tripStatus === "purchased") order_status = "confirmed";
  if (tripStatus === "delivering") order_status = "delivering";
  // ถึงแล้ว → ยังไม่ received — ใช้ delivering + ข้อความเตือนรอรับของ
  if (tripStatus === "arrived") order_status = "delivering";

  if (!order_status) return;

  const { data: task } = await supabase
    .from("project_tasks")
    .select("note, order_status")
    .eq("id", taskId)
    .maybeSingle();

  const stamp = new Date().toLocaleString("th-TH");
  let note = (task?.note || "").trim();
  if (tripStatus === "arrived") {
    const line = `🔴 ของถึงไซต์แล้ว รอรับของ (${stamp})${actorLabel ? ` · คนขับ/ผู้ส่ง: ${actorLabel}` : ""} — กด「รับของแล้ว」ที่หน้างานเมื่อตรวจนับครบ`;
    // ใส่ขึ้นต้น note ทุกครั้งที่ถึง เพื่อให้ UI ตรวจเจอแน่นอน
    if (!note.includes("ของถึงไซต์แล้ว รอรับของ")) {
      note = note ? `${line}\n${note}` : line;
    }
  } else if (tripStatus === "delivering") {
    const line = `🚚 กำลังจัดส่งจากทริป (${stamp})${actorLabel ? ` · ${actorLabel}` : ""}`;
    if (!note.includes("กำลังจัดส่งจากทริป")) {
      note = note ? `${note}\n${line}` : line;
    }
  }

  await supabase
    .from("project_tasks")
    .update({
      order_status,
      note,
      updated_at: new Date().toISOString(),
    })
    .eq("id", taskId);
}

/** สร้างรายจ่ายค่าน้ำมันที่โปรเจกต์ — ใช้ตาราง project_cash_entries (เดียวกับหน้ารายรับ-รายจ่าย) */
async function postFuelExpense(trip: VehicleTrip): Promise<string | null> {
  const projectId = trip.to_project_id || trip.from_project_id;
  if (!projectId || !trip.fuel_cost) return null;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const title =
    `ค่าน้ำมันรถ · ทริป ${PURPOSE_LABEL[trip.purpose]} · ${Number(trip.distance_km || 0)} กม. · fleet:${trip.id.slice(0, 8)}`.slice(
      0,
      200
    );
  const { data, error } = await supabase
    .from("project_cash_entries")
    .insert({
      project_id: projectId,
      entry_type: "expense",
      title,
      amount: trip.fuel_cost,
      entry_date: new Date().toISOString().slice(0, 10),
      category: "ค่าดำเนินการ",
      cost_group: "other",
      is_settled: false,
      created_by: user?.id || null,
    })
    .select("id")
    .maybeSingle();
  if (error) throw new Error("ส่งรายจ่ายน้ำมันไม่สำเร็จ: " + error.message);
  return data?.id || null;
}

export async function listTasksForTrip(opts: {
  projectId: string;
  purpose: TripPurpose;
}): Promise<
  {
    id: string;
    title: string;
    task_type?: string;
    order_status?: string;
    status?: string;
    project_id?: string;
    planned_end?: string | null;
  }[]
> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_tasks")
    .select(
      "id, title, task_type, order_status, status, planned_end, project_id"
    )
    .eq("project_id", opts.projectId)
    .order("planned_end", { ascending: true, nullsFirst: false });

  if (error) throw new Error(error.message);

  const rows = (data as any[]) || [];
  const filter = taskStatusFilterForPurpose(opts.purpose);
  const matched = rows.filter(filter);

  // ถ้าไม่มีตามเงื่อนไขเข้ม — ผ่อนให้เห็นงานประเภทเดียวกันที่ยังไม่เสร็จ (กันงง)
  if (!matched.length && rows.length) {
    const types = new Set(taskTypesForPurpose(opts.purpose));
    const soft = rows.filter((t) => {
      const st = (t.status || "").toLowerCase();
      if (st === "done" || st === "cancelled") return false;
      const type = (t.task_type || "normal").toLowerCase();
      return types.has(type);
    });
    return soft.map((t) => ({
      ...t,
      title: `${t.title || "(ไม่มีชื่อ)"} · ${t.task_type || "normal"}${
        t.order_status ? ` / ${t.order_status}` : ""
      } (ใกล้เคียง)`,
    }));
  }

  return matched.map((t) => ({
    ...t,
    title: `${t.title || "(ไม่มีชื่อ)"}${
      t.order_status ? ` · ${t.order_status}` : ""
    }`,
  }));
}

export async function listInspections(vehicleId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_inspections")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .order("inspected_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function createInspection(input: {
  organization_id: string;
  vehicle_id: string;
  inspect_type: "self" | "service_center";
  inspector_name?: string;
  overall_status: "ok" | "issue" | "repair_scheduled";
  findings?: string;
  parts_needed?: string;
  service_place?: string;
  service_scheduled_at?: string | null;
  report_note?: string;
}) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("org_vehicle_inspections")
    .insert({
      ...input,
      inspector_user_id: user?.id || null,
      inspected_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  // อัปเดตนัดตรวจรถ
  if (input.service_scheduled_at) {
    await supabase
      .from("org_vehicles")
      .update({ next_service_at: input.service_scheduled_at.slice(0, 10) })
      .eq("id", input.vehicle_id);
  }
  return data;
}


export type OrgMemberOpt = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  role?: string | null;
};

export type ChecklistItem = {
  id: string;
  organization_id: string;
  name: string;
  category: string | null;
  sort_order: number | null;
  is_active: boolean | null;
};

/** สมาชิกบริษัท (มี email) สำหรับเลือกผู้ดูแล */
export async function listOrgMembers(orgId: string): Promise<OrgMemberOpt[]> {
  const supabase = createClient();
  const { data: members, error } = await supabase
    .from("organization_members")
    .select("user_id, role")
    .eq("organization_id", orgId);
  if (error) throw new Error(error.message);
  const ids = (members || []).map((m: { user_id: string }) => m.user_id);
  if (!ids.length) return [];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, email, full_name")
    .in("id", ids);
  const pmap: Record<string, { email: string | null; full_name: string | null }> = {};
  (profiles || []).forEach((p: any) => {
    pmap[p.id] = { email: p.email, full_name: p.full_name };
  });
  return (members || []).map((m: any) => ({
    user_id: m.user_id,
    role: m.role,
    email: pmap[m.user_id]?.email || null,
    full_name: pmap[m.user_id]?.full_name || null,
  }));
}

export async function listChecklistItems(orgId: string): Promise<ChecklistItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_checklist_items")
    .select("*")
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data as ChecklistItem[]) || [];
}

export async function addChecklistItem(orgId: string, name: string, category = "อะไหล่") {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_checklist_items")
    .insert({
      organization_id: orgId,
      name: name.trim(),
      category,
      is_active: true,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ChecklistItem;
}

export async function deleteChecklistItem(id: string) {
  const supabase = createClient();
  const { error } = await supabase
    .from("org_vehicle_checklist_items")
    .update({ is_active: false })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteVehicle(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("org_vehicles").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteTrip(id: string) {
  const supabase = createClient();
  await supabase.from("org_vehicle_trip_points").delete().eq("trip_id", id);
  const { error } = await supabase.from("org_vehicle_trips").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function updateTrip(
  id: string,
  patch: Partial<{
    vehicle_id: string;
    to_project_id: string | null;
    to_label: string | null;
    purpose: TripPurpose;
    linked_task_id: string | null;
    linked_task_title: string | null;
    note: string | null;
  }>
) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_trips")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as VehicleTrip;
}

export async function deleteInspection(id: string) {
  const supabase = createClient();
  await supabase.from("org_vehicle_inspection_lines").delete().eq("inspection_id", id);
  const { error } = await supabase.from("org_vehicle_inspections").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * สร้างทริปโดยจุดเริ่ม = GPS ปัจจุบัน (ไม่บังคับไซต์ต้นทาง)
 */
export async function createTripFromGps(input: {
  organization_id: string;
  vehicle_id: string;
  to_project_id?: string | null;
  to_label?: string;
  purpose: TripPurpose;
  linked_task_id?: string | null;
  linked_task_title?: string | null;
  note?: string;
}) {
  let start_lat: number | null = null;
  let start_lng: number | null = null;
  try {
    const gps = await getGpsPosition();
    start_lat = gps.lat;
    start_lng = gps.lng;
  } catch {
    // อนุญาตสร้างโดยไม่มี GPS — จะเก็บตอนกดสถานะแรก
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("org_vehicle_trips")
    .insert({
      organization_id: input.organization_id,
      vehicle_id: input.vehicle_id,
      from_project_id: null,
      to_project_id: input.to_project_id || null,
      from_label: start_lat != null ? `GPS ${start_lat.toFixed(5)}, ${start_lng!.toFixed(5)}` : "จุดเริ่ม (GPS)",
      to_label: input.to_label || null,
      purpose: input.purpose,
      linked_task_id: input.linked_task_id || null,
      linked_task_title: input.linked_task_title || null,
      note: input.note || null,
      status: "planned",
      start_lat,
      start_lng,
      last_lat: start_lat,
      last_lng: start_lng,
      last_gps_at: start_lat != null ? new Date().toISOString() : null,
      started_at: start_lat != null ? new Date().toISOString() : null,
      created_by: user?.id || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  if (start_lat != null) {
    await supabase.from("org_vehicle_trip_points").insert({
      trip_id: data.id,
      lat: start_lat,
      lng: start_lng,
      note: "start",
    });
  }
  return data as VehicleTrip;
}

/* ========== Fuel wallet ========== */

export type FuelLedgerRow = {
  id: string;
  organization_id: string;
  vehicle_id: string;
  entry_type: "refuel" | "allocate" | "adjust";
  amount_baht: number;
  liters: number | null;
  odometer_km: number | null;
  project_id: string | null;
  trip_id: string | null;
  finance_entry_id: string | null;
  note: string | null;
  created_by_name: string | null;
  created_by_email: string | null;
  created_at: string;
};

/** ยอดคงเหลือในถังเงินน้ำมันของรถ = เติม − จัดสรร ± ปรับ */
export async function getVehicleFuelBalance(vehicleId: string): Promise<number> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_fuel_ledger")
    .select("entry_type, amount_baht")
    .eq("vehicle_id", vehicleId);
  if (error) throw new Error(error.message);
  let bal = 0;
  for (const r of data || []) {
    const a = Number(r.amount_baht) || 0;
    if (r.entry_type === "refuel") bal += a;
    else if (r.entry_type === "allocate") bal -= Math.abs(a);
    else if (r.entry_type === "adjust") bal += a; // ปรับได้ทั้งบวก/ลบ
  }
  return Math.round(bal * 100) / 100;
}

export async function listFuelLedger(vehicleId: string, limit = 40) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("org_vehicle_fuel_ledger")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data as FuelLedgerRow[]) || [];
}

async function actorProfile() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { id: null as string | null, name: null as string | null, email: null as string | null };
  const { data: prof } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();
  return {
    id: user.id,
    name: (prof?.full_name as string) || null,
    email: (prof?.email as string) || user.email || null,
  };
}

/** เติมน้ำมัน → เข้า wallet รถ + รายจ่ายองค์กร/โปรเจกต์กลาง (ยังไม่ตัดโปรเจกต์งาน) */
export async function refuelVehicle(opts: {
  organization_id: string;
  vehicle_id: string;
  amount_baht: number;
  liters?: number;
  odometer_km?: number;
  note?: string;
  /** ถ้ามี project_id = ลงรายจ่ายที่โปรเจกต์นั้นทันที (ทางเลือก) */
  project_id?: string | null;
}) {
  if (!opts.amount_baht || opts.amount_baht <= 0) {
    throw new Error("จำนวนเงินเติมต้องมากกว่า 0");
  }
  const actor = await actorProfile();
  const supabase = createClient();

  let financeId: string | null = null;
  // รายจ่ายที่โปรเจกต์ (ถ้าเลือก) — ประเภท expense ยังไม่จ่าย
  if (opts.project_id) {
    const plate = (
      await supabase
        .from("org_vehicles")
        .select("plate_number")
        .eq("id", opts.vehicle_id)
        .maybeSingle()
    ).data?.plate_number;
    const title = `เติมน้ำมันรถ ${plate || ""}`.trim();
    const { data: fin, error: finErr } = await supabase
      .from("project_cash_entries")
      .insert({
        project_id: opts.project_id,
        entry_type: "expense",
        title: title.slice(0, 200),
        amount: opts.amount_baht,
        entry_date: new Date().toISOString().slice(0, 10),
        category: "ค่าดำเนินการ",
        cost_group: "other",
        is_settled: false,
        created_by: actor.id,
      })
      .select("id")
      .maybeSingle();
    if (finErr) {
      throw new Error("บันทึกรายจ่ายเติมน้ำมันไม่สำเร็จ: " + finErr.message);
    }
    financeId = fin?.id || null;
  }

  const { data, error } = await supabase
    .from("org_vehicle_fuel_ledger")
    .insert({
      organization_id: opts.organization_id,
      vehicle_id: opts.vehicle_id,
      entry_type: "refuel",
      amount_baht: opts.amount_baht,
      liters: opts.liters ?? null,
      odometer_km: opts.odometer_km ?? null,
      project_id: opts.project_id || null,
      finance_entry_id: financeId,
      note: opts.note || null,
      created_by: actor.id,
      created_by_name: actor.name,
      created_by_email: actor.email,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as FuelLedgerRow;
}

/**
 * จัดสรรค่าน้ำมันจาก wallet เข้าโปรเจกต์ปลายทาง
 * — ไม่สร้างรายจ่ายซ้ำถ้าเป็นการย้ายจากถังที่เติมโดยไม่ลงโปรเจกต์ตอนเติม
 * — ถ้าเติมไปลงโปรเจกต์แล้ว ใช้ adjust อย่างเดียว
 */
export async function allocateFuelToProject(opts: {
  organization_id: string;
  vehicle_id: string;
  project_id: string;
  amount_baht: number;
  trip_id?: string | null;
  note?: string;
  createFinanceEntry?: boolean;
}) {
  const amount = Math.abs(opts.amount_baht);
  if (!amount) throw new Error("จำนวนจัดสรรต้องมากกว่า 0");
  const bal = await getVehicleFuelBalance(opts.vehicle_id);
  if (amount > bal + 0.01) {
    throw new Error(`ยอดในถังไม่พอ (คงเหลือ ฿${bal.toLocaleString("th-TH")})`);
  }
  const actor = await actorProfile();
  const supabase = createClient();

  let financeId: string | null = null;
  if (opts.createFinanceEntry !== false) {
    const plate = (
      await supabase
        .from("org_vehicles")
        .select("plate_number")
        .eq("id", opts.vehicle_id)
        .maybeSingle()
    ).data?.plate_number;
    const title = `ค่าน้ำมันจัดสรร · รถ ${plate || ""}`.slice(0, 200);
    const titleFull = (
      title +
      (opts.note ? ` · ${opts.note}` : "") +
      ` · vehicle:${opts.vehicle_id.slice(0, 8)}`
    ).slice(0, 200);
    const { data: fin, error: finErr } = await supabase
      .from("project_cash_entries")
      .insert({
        project_id: opts.project_id,
        entry_type: "expense",
        title: titleFull,
        amount,
        entry_date: new Date().toISOString().slice(0, 10),
        category: "ค่าดำเนินการ",
        cost_group: "other",
        is_settled: false,
        created_by: actor.id,
      })
      .select("id")
      .maybeSingle();
    if (finErr) {
      throw new Error(
        "จัดสรรแล้วแต่ส่งเข้าบัญชีรายรับ-รายจ่ายไม่สำเร็จ: " + finErr.message
      );
    }
    financeId = fin?.id || null;
  }

  const { data, error } = await supabase
    .from("org_vehicle_fuel_ledger")
    .insert({
      organization_id: opts.organization_id,
      vehicle_id: opts.vehicle_id,
      entry_type: "allocate",
      amount_baht: amount,
      project_id: opts.project_id,
      trip_id: opts.trip_id || null,
      finance_entry_id: financeId,
      note: opts.note || null,
      created_by: actor.id,
      created_by_name: actor.name,
      created_by_email: actor.email,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as FuelLedgerRow;
}

/**
 * เมื่อทริปถึงแล้ว — คำนวณประมาณการแล้วจัดสรรเข้าโปรเจกต์ (ถ้าถังมีเงิน)
 * ไม่บังคับให้ตรงลิตรจริง 100% — เป็น estimate จากกม.
 */
export async function autoAllocateTripFuel(trip: VehicleTrip) {
  const cost = Number(trip.fuel_cost) || 0;
  const projectId = trip.to_project_id || trip.from_project_id;
  if (cost <= 0 || !projectId) return null;
  const bal = await getVehicleFuelBalance(trip.vehicle_id);
  if (bal <= 0) return null;
  const use = Math.min(cost, bal);
  return allocateFuelToProject({
    organization_id: trip.organization_id,
    vehicle_id: trip.vehicle_id,
    project_id: projectId,
    amount_baht: use,
    trip_id: trip.id,
    note: `auto จากทริป · ประมาณ ฿${cost} ใช้จริงจัดสรร ฿${use}`,
    createFinanceEntry: true,
  });
}


/**
 * ลบประวัติถังน้ำมัน + คืนยอด
 * - allocate: ลบรายจ่ายใน project_cash_entries (ถ้ามี) แล้วลบแถว ledger → ยอดถังคืน
 * - refuel: ลบแถว ledger → ยอดถังลด (เงินเติมหาย) — ถ้ามี finance_entry_id ลบรายจ่ายด้วย
 */
export async function reverseFuelLedgerEntry(ledgerId: string): Promise<void> {
  const supabase = createClient();
  const { data: row, error: readErr } = await supabase
    .from("org_vehicle_fuel_ledger")
    .select("*")
    .eq("id", ledgerId)
    .single();
  if (readErr) throw new Error(readErr.message);
  const r = row as FuelLedgerRow;

  if (r.finance_entry_id) {
    const { error: delFin } = await supabase
      .from("project_cash_entries")
      .delete()
      .eq("id", r.finance_entry_id);
    // ถ้าไม่มีแถวแล้วไม่ถือเป็น error ร้าย
    if (delFin && !/0 rows|not found|No rows/i.test(delFin.message)) {
      // ลองต่อไปแม้ลบ cash ไม่สำเร็จ
      console.warn("reverse fuel cash entry:", delFin.message);
    }
  }

  // เคลียร์ finance_entry_id บนทริปถ้าผูก
  if (r.trip_id) {
    await supabase
      .from("org_vehicle_trips")
      .update({ finance_entry_id: null, updated_at: new Date().toISOString() })
      .eq("id", r.trip_id)
      .eq("finance_entry_id", r.finance_entry_id || "");
  }

  const { error } = await supabase
    .from("org_vehicle_fuel_ledger")
    .delete()
    .eq("id", ledgerId);
  if (error) throw new Error(error.message);
}
