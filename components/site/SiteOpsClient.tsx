"use client";

/**
 * วางที่: components/site/SiteOpsClient.tsx (หรือ src/components/site/...)
 * คุมไซต์ — ภาพรวม · งาน+ปฏิทิน · คน+บทบาท · เหตุการณ์ · รูป
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { postEventToFinance } from "@/lib/event-finance";
import SiteProjectSummary from "@/components/site/SiteProjectSummary";
import QcInspectionBoard, { type QcItem, type QcStatus } from "@/components/site/QcInspectionBoard";
import {
  fetchQcItems,
  loadStandardQcChecklist,
  updateQcItemStatus,
  addCustomQcItem,
  appendQcPhoto,
} from "@/lib/site-qc";
import type { QcPhotoKind } from "@/components/site/QcInspectionBoard";
import { createClient } from "@/lib/supabase";
import { uploadSitePhoto, removeSitePhotoByUrl } from "@/lib/site-storage";
import {
  fetchTimeEntries,
  upsertTimeEntry,
  deleteTimeEntry,
  updateMemberWage,
  summarizeWages,
  TIME_STATUS_LABEL,
  LEAVE_TYPE_LABEL,
  LEAVE_STATUS_LABEL,
  fetchLeaveRequests,
  createLeaveRequest,
  reviewLeaveRequest,
  buildWageCsv,
  downloadCsv,
  buildWagePrintHtml,
  pushWagesToFinance,
  fetchMyOrgRole,
  isOrgMoneyAdmin,
  selfClockIn,
  selfClockOut,
  linkTimeEntryTask,
  linkCrewMemberUser,
  ensureDailyQr,
  type CrewTimeEntry,
  type TimeStatus,
  type LeaveRequest,
  type LeaveType,
} from "@/lib/site-crew";
import { loadUserFeatures, canUse, assertFeature, isFeatureAllowed, type FeatureMap } from "@/lib/features";
import {
  canUseSiteOps,
  FEATURE_SITE_OPS,
  fetchSiteProjectMeta,
  updateSiteProjectDates,
  fetchCrewMembers,
  fetchCrewRoles,
  ensureDefaultRoles,
  fetchTaskItems,
  fetchSiteEvents,
  fetchSitePhotos,
  progressByBoqStructure,
  subgroupsForMajor,
  percentFromItems,
  tasksInWindow,
  TASK_TYPE_LABEL,
  ORDER_STATUS_LABEL,
  TRANSFER_STATUS_BY_KIND,
  TRANSFER_KIND_LABEL,
  ASSET_KIND_LABEL,
  EVENT_TYPE_LABEL,
  fetchBoqMaterialOptions,
  fetchSiteStock,
  fetchTaskEvidence,
  applyStockReceive,
  applyStockTransfer,
  applyStockIssue,
  applyStockAdjust,
  fetchOrgMasterItems,
  fetchProjectOrgId,
  fetchSiblingProjects,
  buildStockLedger,
  fetchStockMovements,
  fetchProjectStock,
  isCrossProjectFinal,
  stockAlreadyApplied,
  reverseStockForTask,
  reverseMovementById,
  transferStatusAllowed,
  type MasterPickItem,
  type StockLedgerRow,
  type OrderLine,
  type OrderLineStatus,
  type RejectDisposition,
  type SiteProjectMeta,
  type CrewMember,
  type CrewRoleRow,
  type TaskItem,
  type SiteEvent,
  type SitePhoto,
  type TaskType,
  type OrderStatus,
  type TransferKind,
  type AssetKind,
  type SiteStock,
  type TaskEvidence,
  type BoqMaterialOption,
} from "@/lib/site-ops";
import {
  type ProjectTask,
  type TaskStatus,
  type TaskPriority,
  WORK_CATEGORIES,
  TASK_STATUS_LABEL,
  TASK_PRIORITY_LABEL,
  fetchTasks,
  isTaskOverdue,
  daysUntil,
} from "@/lib/site-progress";

type Tab = "overview" | "tasks" | "calendar" | "people" | "stock" | "events" | "photos" | "report";

function pct(n: number) {
  return `${Math.round(Number(n) || 0)}%`;
}

const DEFAULT_ITEM_LINES = "ขั้น 1\nขั้น 2\nขั้น 3";

export default function SiteOpsClient({ projectId }: { projectId: string }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [taskAttachments, setTaskAttachments] = useState<
    { id: string; task_id: string; file_url: string; file_name?: string | null }[]
  >([]);

  const [meta, setMeta] = useState<SiteProjectMeta | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [timeEntries, setTimeEntries] = useState<CrewTimeEntry[]>([]);
  const [leaveReqs, setLeaveReqs] = useState<LeaveRequest[]>([]);
  const [timeDate, setTimeDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [timeFrom, setTimeFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [timeTo, setTimeTo] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveMemberId, setLeaveMemberId] = useState("");
  const [leaveFrom, setLeaveFrom] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveTo, setLeaveTo] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveType, setLeaveType] = useState<LeaveType>("personal");
  const [leaveReason, setLeaveReason] = useState("");
  const [timeTaskId, setTimeTaskId] = useState("");
  const [orgRole, setOrgRole] = useState<string | null>(null);
  const moneyAdmin = isOrgMoneyAdmin(orgRole);
  const [roles, setRoles] = useState<CrewRoleRow[]>([]);
  const [items, setItems] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<SiteEvent[]>([]);
  const [photos, setPhotos] = useState<SitePhoto[]>([]);
  const [stock, setStock] = useState<SiteStock[]>([]);
  const [evidence, setEvidence] = useState<TaskEvidence[]>([]);
  const [boqMats, setBoqMats] = useState<BoqMaterialOption[]>([]);
  const [projectsList, setProjectsList] = useState<{ id: string; name: string }[]>([]);

  const [transferKind, setTransferKind] = useState<TransferKind>("move");
  const [assetKind, setAssetKind] = useState<AssetKind>("material");
  const [boqItemName, setBoqItemName] = useState("");
  const [boqQtyPlanned, setBoqQtyPlanned] = useState("");
  const [qtyActual, setQtyActual] = useState("");
  const [targetProjectId, setTargetProjectId] = useState("");
  const [stockFilter, setStockFilter] = useState<AssetKind | "">("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [masterItems, setMasterItems] = useState<MasterPickItem[]>([]);
  const [cmd, setCmd] = useState<"order" | "move" | "borrow" | "return" | "issue">("order");
  const [cmdAsset, setCmdAsset] = useState<AssetKind>("material");
  const [cmdMajor, setCmdMajor] = useState("โครงสร้าง");
  const [cmdGroup, setCmdGroup] = useState("");
  const [cmdMasterId, setCmdMasterId] = useState("");
  const [cmdItemName, setCmdItemName] = useState("");
  const [cmdUnit, setCmdUnit] = useState("");
  const [cmdPrice, setCmdPrice] = useState("");
  const [cmdQty, setCmdQty] = useState("");
  const [cmdOrderBy, setCmdOrderBy] = useState("");
  const [cmdDateOrder, setCmdDateOrder] = useState(() => new Date().toISOString().slice(0, 10));
  const [cmdDateShip, setCmdDateShip] = useState("");
  const [cmdTargetProject, setCmdTargetProject] = useState("");
  const [cmdSourceProject, setCmdSourceProject] = useState("");
  const [cmdNote, setCmdNote] = useState("");
  const [cmdBoqTag, setCmdBoqTag] = useState("");
  const [cmdBoqTags, setCmdBoqTags] = useState<
    { tag: string; qty: number; amount: number; unit: string; group: string }[]
  >([]);
  const [taskBoqTag, setTaskBoqTag] = useState("");
  const [cmdMasterQ, setCmdMasterQ] = useState("");
  const [cmdIssueDate, setCmdIssueDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  /** หลายรายการใน 1 คำสั่ง (สั่งซื้อ / ย้าย) */
  const [cmdLines, setCmdLines] = useState<OrderLine[]>([]);
  const [movements, setMovements] = useState<StockLedgerRow[]>([]);
  const [remoteStock, setRemoteStock] = useState<SiteStock[]>([]);
  /** modal ปฏิเสธรายการ */
  const [rejectUi, setRejectUi] = useState<{
    taskId: string;
    lineIndex: number;
    name: string;
    maxQty: number;
    unit?: string;
  } | null>(null);
  const [rejectQty, setRejectQty] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [rejectDisp, setRejectDisp] =
    useState<RejectDisposition>("return_supplier");

  const [siteStart, setSiteStart] = useState("");
  const [targetEnd, setTargetEnd] = useState("");
  const [projectName, setProjectName] = useState("");
  /** id → ชื่อโปรเจกต์ (กันโชว์ UUID ในเส้นทาง) */
  const [projectNameById, setProjectNameById] = useState<Record<string, string>>({});
  /** เลือกรายการที่แสดงในรายงานวัน / PDF */
  const [reportFields, setReportFields] = useState({
    category: true,
    schedule: true,
    people: true,
    material: true,
    orderStatus: true,
    route: true,
    checklist: true,
    submitter: true,
    evidence: true,
    movements: true,
    note: true,
    stockBooks: true,
    events: true,
    photos: true,
  });
  /** กรองประเภทงานในรายงานวัน */
  const [reportTypeFilter, setReportTypeFilter] = useState({
    normal: true,
    work_plan: true,
    inspection: true,
    material_order: true,
    transfer: true,
  });
  /** แสดง/ซ่อนหมวดใหญ่ในรายงาน */
  const [reportSections, setReportSections] = useState({
    tasks: true,
    stock: true,
    events: true,
    photos: true,
  });
  const [calDays, setCalDays] = useState<7 | 30>(7);
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));


  const resolveProjectName = useCallback(
    (id?: string | null, fallbackName?: string | null) => {
      if (fallbackName && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(fallbackName))) {
        return fallbackName;
      }
      if (!id) return fallbackName || "—";
      if (projectNameById[id]) return projectNameById[id];
      const fromList = projectsList.find((p) => p.id === id)?.name;
      if (fromList) return fromList;
      if (id === projectId && projectName) return projectName;
      return "โปรเจกต์อื่น";
    },
    [projectNameById, projectsList, projectId, projectName]
  );

  const matchReportTaskType = useCallback(
    (tk: { task_type?: string | null }) => {
      const t = (tk.task_type || "normal") as keyof typeof reportTypeFilter;
      if (t in reportTypeFilter) return reportTypeFilter[t];
      return true;
    },
    [reportTypeFilter]
  );

  // task form
  const [fCat, setFCat] = useState("");
  const [fGroup, setFGroup] = useState("");
  const [fStatus, setFStatus] = useState<TaskStatus | "">("");
  const [fMyTasksOnly, setFMyTasksOnly] = useState(false);
  const [fTaskType, setFTaskType] = useState<string>("");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskDensity, setTaskDensity] = useState<"compact" | "full">("compact");
  const [collapsedTaskGroups, setCollapsedTaskGroups] = useState<Record<string, boolean>>({
    done: true,
  });
  const [meEmail, setMeEmail] = useState("");
  const [fOverdueOnly, setFOverdueOnly] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [milestones, setMilestones] = useState<{ id: string; name: string; sequence: number; amount: number; status: string }[]>([]);
  const [workCategory, setWorkCategory] = useState("โครงสร้าง");
  const [workGroup, setWorkGroup] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [percent, setPercent] = useState("0");
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [plannedStart, setPlannedStart] = useState("");
  const [plannedEnd, setPlannedEnd] = useState("");
  const [orderMemberId, setOrderMemberId] = useState("");
  const [assigneeMemberId, setAssigneeMemberId] = useState("");
  const [note, setNote] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("normal");
  const [orderStatus, setOrderStatus] = useState<OrderStatus>("planned");
  const [scheduledTime, setScheduledTime] = useState("");
  const [quantityNote, setQuantityNote] = useState("");
  const [itemLines, setItemLines] = useState(DEFAULT_ITEM_LINES);
  const [expandTaskId, setExpandTaskId] = useState<string | null>(null);

  // people
  const [cName, setCName] = useState("");
  const [cRole, setCRole] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [newRoleName, setNewRoleName] = useState("");

  // events / photos
  const [evTitle, setEvTitle] = useState("");
  const [evFinancePayer, setEvFinancePayer] = useState<"" | "company" | "owner">("");
  const [evFinanceAmount, setEvFinanceAmount] = useState("");
  const [evType, setEvType] = useState("extra_work");
  const [evAmount, setEvAmount] = useState("");
  const [evDetail, setEvDetail] = useState("");
  const [evPhoto, setEvPhoto] = useState("");
  const [evDate, setEvDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [evRecorder, setEvRecorder] = useState("");
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventComments, setEventComments] = useState<
    Record<string, { id: string; body: string; author_email: string | null; author_name: string | null; created_at: string }[]>
  >({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [qcItems, setQcItems] = useState<QcItem[]>([]);
  const [qcLoading, setQcLoading] = useState(false);
  const [missions, setMissions] = useState<
    { id: string; title: string; description: string | null; sort_order: number }[]
  >([]);
  const [missionShots, setMissionShots] = useState<
    {
      id: string;
      mission_id: string;
      photo_url: string;
      caption: string | null;
      taken_at: string;
      uploaded_by_email: string | null;
    }[]
  >([]);
  const [newMissionTitle, setNewMissionTitle] = useState("");
  const [compareMajor, setCompareMajor] = useState("โครงสร้าง");
  const [compareGroup, setCompareGroup] = useState("");
  const [compareTags, setCompareTags] = useState<
    { tag: string; qty: number; amount: number; unit: string; group: string }[]
  >([]);
  const [compareMode, setCompareMode] = useState<{
    price: boolean;
    qty: boolean;
  }>({ price: true, qty: true });
  const [actualQty, setActualQty] = useState("");
  const [actualUnitPrice, setActualUnitPrice] = useState("");
  const [actualAmount, setActualAmount] = useState("");
  const [calView, setCalView] = useState<"timeline" | "month" | "gantt">("gantt");
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [selectedTag, setSelectedTag] = useState("");
  const [boqActuals, setBoqActuals] = useState<
    {
      id: string;
      boq_tag: string;
      actual_qty: number;
      actual_amount: number;
      unit_price?: number;
      note?: string;
      work_category?: string;
      work_group?: string;
    }[]
  >([]);
  const [expandCostTag, setExpandCostTag] = useState<string | null>(null);
  /** สั่งเข้า (สมุดเข้า) ต่อ tag — ไม่ใช่ใช้จริง */
  const [receivedByTag, setReceivedByTag] = useState<
    Record<string, { qty: number; amount: number }>
  >({});
  const [toolBoard, setToolBoard] = useState<
    {
      toolName: string;
      unit: string | null;
      locations: { projectId: string; projectName: string; qty: number }[];
      totalQty: number;
    }[]
  >([]);
  const [toolBoardQ, setToolBoardQ] = useState("");
  const [phUrl, setPhUrl] = useState("");
  const [phCaption, setPhCaption] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const roleRows = await ensureDefaultRoles(projectId);
      const supabase = createClient();
      const [m, tlist, c, it, ev, ph, st, evd, mov] = await Promise.all([
        fetchSiteProjectMeta(projectId),
        fetchTasks(projectId),
        fetchCrewMembers(projectId),
        fetchTaskItems(projectId),
        fetchSiteEvents(projectId),
        fetchSitePhotos(projectId),
        fetchSiteStock(projectId),
        fetchTaskEvidence(projectId),
        fetchStockMovements(projectId),
      ]);
      setRoles(roleRows);
      setMeta(m);
      setProjectName(m.name || "");
      setSiteStart(m.site_start_date || "");
      setTargetEnd(m.target_end_date || "");
      setTasks(tlist);
      setCrew(c);
      setItems(it);
      setEvents(ev);
      setPhotos(ph);
      setStock(st);
      setEvidence(evd);
      setMovements(mov);
      try {
        const taskIds = (tlist || []).map((x: { id: string }) => x.id);
        if (taskIds.length) {
          const { data: att } = await supabase
            .from("project_task_attachments")
            .select("id, task_id, file_url, file_name")
            .in("task_id", taskIds);
          setTaskAttachments(
            (att || []) as {
              id: string;
              task_id: string;
              file_url: string;
              file_name?: string | null;
            }[]
          );
        } else {
          setTaskAttachments([]);
        }
      } catch {
        setTaskAttachments([]);
      }
      const oid = await fetchProjectOrgId(projectId);
      setOrgId(oid);
      if (oid) {
        const role = await fetchMyOrgRole(oid);
        setOrgRole(role);
        const [masters, siblings] = await Promise.all([
          fetchOrgMasterItems(oid),
          fetchSiblingProjects(projectId, oid),
        ]);
        setMasterItems(masters);
        setProjectsList(siblings);
        const nameMap: Record<string, string> = {
          [projectId]: m.name || "",
        };
        for (const s of siblings) nameMap[s.id] = s.name;
        // ดึงชื่อโปรเจกต์ที่อ้างในงานแต่ไม่อยู่ใน siblings
        const needIds = new Set<string>();
        for (const tk of tlist as { source_project_id?: string; target_project_id?: string }[]) {
          if (tk.source_project_id && !nameMap[tk.source_project_id])
            needIds.add(tk.source_project_id);
          if (tk.target_project_id && !nameMap[tk.target_project_id])
            needIds.add(tk.target_project_id);
        }
        if (needIds.size > 0) {
          const supabase2 = createClient();
          const { data: extra } = await supabase2
            .from("projects")
            .select("id, name")
            .in("id", Array.from(needIds));
          for (const row of extra || []) {
            const r = row as { id: string; name?: string };
            nameMap[r.id] = r.name || "โปรเจกต์อื่น";
          }
        }
        setProjectNameById(nameMap);
      } else {
        setMasterItems([]);
        setProjectsList([]);
        setProjectNameById({ [projectId]: m.name || "" });
      }
      if (!cRole && roleRows[0]) setCRole(roleRows[0].name);
      setMsg("");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "โหลดไม่สำเร็จ");
    }
    setLoading(false);
  }, [projectId, cRole]);

  const loadTimeEntries = useCallback(async () => {
    try {
      const [times, leaves] = await Promise.all([
        fetchTimeEntries(projectId, timeFrom, timeTo),
        fetchLeaveRequests(projectId),
      ]);
      setTimeEntries(times);
      setLeaveReqs(leaves);
    } catch {
      setTimeEntries([]);
      setLeaveReqs([]);
    }
  }, [projectId, timeFrom, timeTo]);


  
  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("project_payment_milestones")
        .select("id, name, sequence, amount, status")
        .eq("project_id", projectId)
        .order("sequence");
      setMilestones((data as any) || []);
    })();
  }, [projectId]);

useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setAllowed(false);
        setLoading(false);
        return;
      }
      const { features } = await loadUserFeatures(user.id);
      const ok = canUseSiteOps(features, canUse);
      setAllowed(ok);
      if (ok) await reload();
      else setLoading(false);
    };
    void init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (taskType !== "material_order") return;
    void (async () => {
      const list = await fetchBoqMaterialOptions(
        projectId,
        workCategory,
        workGroup || undefined
      );
      setBoqMats(list);
    })();
  }, [projectId, taskType, workCategory, workGroup]);

  const boqProgress = useMemo(() => progressByBoqStructure(tasks), [tasks]);
  const calendar = useMemo(
    () => tasksInWindow(tasks, calDays),
    [tasks, calDays]
  );

  const itemsByTask = useMemo(() => {
    const m = new Map<string, TaskItem[]>();
    for (const it of items) {
      const arr = m.get(it.task_id) || [];
      arr.push(it);
      m.set(it.task_id, arr);
    }
    return m;
  }, [items]);

  const filtered = useMemo(() => {
    let list = tasks.filter((t) => {
      if (fCat && t.work_category !== fCat) return false;
      if (fGroup && (t.work_group || "") !== fGroup) return false;
      if (fStatus && t.status !== fStatus) return false;
      if (fOverdueOnly) {
        const end = t.planned_end;
        if (!end || t.status === "done" || t.status === "cancelled") return false;
        if (new Date(end) >= new Date(new Date().toISOString().slice(0, 10))) return false;
      }
      if (fTaskType) {
        const tt = (t.task_type || "normal") as string;
        if (fTaskType === "material_order" && tt !== "material_order") return false;
        else if (fTaskType === "transfer" && tt !== "transfer") return false;
        else if (fTaskType === "inspection" && tt !== "inspection") return false;
        else if (fTaskType === "work_plan" && tt !== "work_plan") return false;
        else if (fTaskType === "normal" && tt !== "normal" && tt) return false;
      }
      if (fMyTasksOnly && meEmail) {
        const blob = [
          (t as any).assignee_email,
          (t as any).last_actor_email,
          (t as any).submitted_by_email,
          t.assignee_name,
          (t as any).ordered_by_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!blob.includes(meEmail.toLowerCase()) && !blob.includes(meEmail.split("@")[0].toLowerCase())) {
          return false;
        }
      }
      if (taskSearch.trim()) {
        const q = taskSearch.trim().toLowerCase();
        const hay = [
          t.title,
          t.work_category,
          t.work_group,
          t.task_type,
          t.order_status,
          t.assignee_name,
          t.note,
          t.quantity_note,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // ใกล้หมดเวลาก่อน
    list = [...list].sort((a, b) => {
      const da = a.planned_end || "9999";
      const db = b.planned_end || "9999";
      return String(da).localeCompare(String(db));
    });
    return list;
  }, [tasks, fCat, fGroup, fStatus, fOverdueOnly, fMyTasksOnly, fTaskType, meEmail, taskSearch]);

  const taskGroups = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().slice(0, 10);
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekStr = weekEnd.toISOString().slice(0, 10);

    type G = { key: string; label: string; tone: string; items: typeof filtered };
    const buckets: Record<string, G> = {
      overdue: { key: "overdue", label: "เลยกำหนด", tone: "text-rose-300 border-rose-500/30", items: [] },
      today: { key: "today", label: "กำหนดวันนี้", tone: "text-amber-200 border-amber-500/30", items: [] },
      week: { key: "week", label: "ภายใน 7 วัน", tone: "text-sky-200 border-sky-500/30", items: [] },
      later: { key: "later", label: "ถัดไป", tone: "text-slate-300 border-white/10", items: [] },
      nodate: { key: "nodate", label: "ไม่มีวันกำหนด", tone: "text-slate-400 border-white/10", items: [] },
      done: { key: "done", label: "เสร็จแล้ว", tone: "text-emerald-300/80 border-emerald-500/20", items: [] },
    };

    for (const task of filtered) {
      if (task.status === "done" || task.status === "cancelled") {
        buckets.done.items.push(task);
        continue;
      }
      const end = task.planned_end;
      if (!end) {
        buckets.nodate.items.push(task);
        continue;
      }
      if (end < todayStr) buckets.overdue.items.push(task);
      else if (end === todayStr) buckets.today.items.push(task);
      else if (end <= weekStr) buckets.week.items.push(task);
      else buckets.later.items.push(task);
    }

    return Object.values(buckets).filter((g) => g.items.length > 0);
  }, [filtered]);


  const subgroupOptions = useMemo(() => {
    const preset = subgroupsForMajor(workCategory);
    const fromTasks = tasks
      .filter((t) => t.work_category === workCategory)
      .map((t) => (t.work_group || "").trim())
      .filter(Boolean);
    return Array.from(new Set([...preset, ...fromTasks]));
  }, [workCategory, tasks]);

  const filterGroupOptions = useMemo(() => {
    if (!fCat) {
      return Array.from(
        new Set(tasks.map((t) => (t.work_group || "").trim()).filter(Boolean))
      );
    }
    return Array.from(
      new Set([
        ...subgroupsForMajor(fCat),
        ...tasks
          .filter((t) => t.work_category === fCat)
          .map((t) => (t.work_group || "").trim())
          .filter(Boolean),
      ])
    );
  }, [fCat, tasks]);

  const crewActive = useMemo(() => crew.filter((c) => c.is_active), [crew]);
  const rolesActive = useMemo(() => roles.filter((r) => r.is_active), [roles]);
  const nameOf = (id: string) => crew.find((c) => c.id === id)?.name || "";

  // ----- helpers -----
  const saveDates = async () => {
    try {
      await updateSiteProjectDates(projectId, {
        site_start_date: siteStart || null,
        target_end_date: targetEnd || null,
      });
      setMsg("บันทึกวันโปรเจกต์แล้ว");
      await reload();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกวันไม่สำเร็จ");
    }
  };

  const resetTaskForm = () => {
    setEditingId(null);
    setTitle("");
    setMilestoneId("");
    setWorkCategory("โครงสร้าง");
    setWorkGroup("");
    setStatus("todo");
    setPercent("0");
    setPriority("normal");
    setPlannedStart("");
    setPlannedEnd("");
    setOrderMemberId("");
    setAssigneeMemberId("");
    setNote("");
    setTaskType("normal");
    setOrderStatus("planned");
    setScheduledTime("");
    setQuantityNote("");
    setItemLines(DEFAULT_ITEM_LINES);
    setTransferKind("move");
    setAssetKind("material");
    setBoqItemName("");
    setBoqQtyPlanned("");
    setQtyActual("");
    setTargetProjectId("");
  };

  const startEdit = (t: ProjectTask) => {
    setEditingId(t.id);
    setTitle(t.title);
    setMilestoneId((t as { milestone_id?: string }).milestone_id || "");
    setWorkCategory(t.work_category);
    setWorkGroup(t.work_group || "");
    setStatus(t.status);
    setPercent(String(t.percent ?? 0));
    setPriority(t.priority);
    setPlannedStart(t.planned_start || "");
    setPlannedEnd(t.planned_end || "");
    setOrderMemberId(t.ordered_by_member_id || "");
    setAssigneeMemberId(t.assignee_member_id || "");
    setNote(t.note || "");
    setTaskType((t.task_type as TaskType) || "normal");
    setOrderStatus((t.order_status as OrderStatus) || "planned");
    setScheduledTime(t.scheduled_time || "");
    setQuantityNote(t.quantity_note || "");
    const lines = (itemsByTask.get(t.id) || [])
      .map((i) => i.title)
      .join("\n");
    setItemLines(lines || DEFAULT_ITEM_LINES);
    setTab("tasks");
  };

  const saveTask = async () => {
    if (!title.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const p = Math.min(100, Math.max(0, Number(percent) || 0));
    const payload = {
      title: title.trim(),
      work_category: workCategory,
      work_group: workGroup.trim() || null,
      status,
      percent: status === "done" ? 100 : p,
      priority,
      planned_start: plannedStart || null,
      planned_end: plannedEnd || null,
      ordered_by_member_id: orderMemberId || null,
      ordered_by_name: nameOf(orderMemberId) || null,
      assignee_member_id: assigneeMemberId || null,
      assignee_name: nameOf(assigneeMemberId) || null,
      note: note.trim() || null,
      task_type: taskType,
      order_status:
        taskType === "material_order" || taskType === "transfer"
          ? orderStatus || "planned"
          : null,
      scheduled_time: scheduledTime.trim() || null,
      quantity_note: quantityNote.trim() || null,
      milestone_id: milestoneId || null,
      transfer_kind: taskType === "transfer" ? transferKind : null,
      asset_kind:
        taskType === "transfer" || taskType === "material_order"
          ? assetKind
          : null,
      boq_item_name: boqItemName.trim() || title.trim() || null,
      boq_qty_planned: boqQtyPlanned ? Number(boqQtyPlanned) : null,
      qty_actual: qtyActual ? Number(qtyActual) : null,
      boq_tag:
        taskType === "material_order"
          ? taskBoqTag.trim() || boqItemName.trim() || null
          : null,
      target_project_id:
        taskType === "transfer" && targetProjectId ? targetProjectId : null,
      target_project_name:
        taskType === "transfer" && targetProjectId
          ? projectsList.find((x) => x.id === targetProjectId)?.name || null
          : null,
      actual_end:
        status === "done" ? new Date().toISOString().slice(0, 10) : null,
      updated_at: new Date().toISOString(),
    };

    let taskId = editingId;
    if (editingId) {
      const { error } = await supabase
        .from("project_tasks")
        .update(payload)
        .eq("id", editingId);
      if (error) {
        setMsg(error.message);
        return;
      }
    } else {
      const sort =
        tasks.reduce((max, t) => Math.max(max, t.sort_order || 0), 0) + 1;
      const { data, error } = await supabase
        .from("project_tasks")
        .insert({
          project_id: projectId,
          ...payload,
          sort_order: sort,
          created_by: user?.id,
        })
        .select("id")
        .single();
      if (error) {
        setMsg(error.message);
        return;
      }
      taskId = data.id;
    }

    // sync checklist lines for work_plan / inspection
    if (
      taskId &&
      (taskType === "work_plan" || taskType === "inspection")
    ) {
      const lines = itemLines
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const existing = itemsByTask.get(taskId) || [];
      // simple approach: delete all + reinsert (keeps MVP simple)
      await supabase.from("project_task_items").delete().eq("task_id", taskId);
      if (lines.length) {
        await supabase.from("project_task_items").insert(
          lines.map((line, i) => {
            const prev = existing.find((x) => x.title === line);
            return {
              project_id: projectId,
              task_id: taskId,
              title: line,
              sort_order: i,
              is_done: prev?.is_done || false,
              photo_url: prev?.photo_url || null,
              note: prev?.note || null,
            };
          })
        );
      }
    }

    resetTaskForm();
    await reload();
  };

  const setOrderStatusQuick = async (t: ProjectTask, next: OrderStatus) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const actorEmail = user?.email || null;

    const ext = t as ProjectTask & {
      asset_kind?: AssetKind;
      target_project_id?: string | null;
      source_project_id?: string | null;
      transfer_kind?: TransferKind;
      unit?: string;
      order_lines?: OrderLine[];
      work_category?: string;
      work_group?: string;
      ordered_by_name?: string;
      last_actor_email?: string;
      linked_task_id?: string | null;
      boq_item_name?: string;
      qty_actual?: number;
    };

    // —— กฎยืม/ย้าย/คืน ——
    if (t.task_type === "transfer") {
      const kind = (ext.transfer_kind || "move") as TransferKind;
      const gate = transferStatusAllowed({
        kind,
        current: t.order_status,
        next,
        viewingProjectId: projectId,
        sourceProjectId: ext.source_project_id,
        targetProjectId: ext.target_project_id,
      });
      if (!gate.ok) {
        setMsg(gate.reason || "เปลี่ยนสถานะไม่ได้");
        return;
      }
    }

    // งานสั่งซื้อ/ย้ายที่จบแล้ว — ห้ามกดสถานะซ้ำ
    if (t.order_status === "received") {
      setMsg("งานนี้สำเร็จแล้ว ห้ามเปลี่ยนสถานะ — ถ้าผิดพลาดให้ลบเพื่อคืนยอด");
      return;
    }

    const patch: Record<string, unknown> = {
      order_status: next,
      updated_at: new Date().toISOString(),
      last_actor_email: actorEmail,
    };
    if (next === "received") {
      patch.status = "done";
      patch.percent = 100;
      patch.actual_end = new Date().toISOString().slice(0, 10);
      // เคลียร์ป้ายรอรับของจากทริป — ปุ่มกระพริบต้องหายหลังกดรับของแล้ว
      const rawNote = String((t as { note?: string | null }).note || "");
      const stamp = new Date().toLocaleString("th-TH");
      const doneLine = `✅ รับของแล้ว (${stamp})${actorEmail ? ` · ${actorEmail}` : ""}`;
      if (rawNote) {
        const cleaned = rawNote
          .split("\n")
          .map((line) => line.trim())
          .filter(
            (line) =>
              line &&
              !line.includes("ของถึงไซต์แล้ว รอรับของ") &&
              !line.includes("กำลังจัดส่งจากทริป") &&
              !line.includes("ทริปถึงไซต์แล้ว")
          )
          .join("\n");
        patch.note = cleaned ? `${cleaned}\n${doneLine}` : doneLine;
      } else {
        patch.note = doneLine;
      }
    } else if (next === "confirmed" || next === "delivering") {
      patch.status = "in_progress";
      patch.percent = next === "confirmed" ? 40 : 70;
    }

    const { error } = await supabase
      .from("project_tasks")
      .update(patch)
      .eq("id", t.id);
    if (error) {
      setMsg(error.message);
      return;
    }

    // ซิงก์งานคู่ทุกขั้น (ไม่ใช่แค่ received)
    if (ext.linked_task_id) {
      const linkPatch: Record<string, unknown> = {
        order_status: next,
        status: patch.status || undefined,
        percent: patch.percent || undefined,
        actual_end: patch.actual_end || undefined,
        last_actor_email: actorEmail,
        updated_at: new Date().toISOString(),
      };
      if (patch.note !== undefined) linkPatch.note = patch.note;
      await supabase
        .from("project_tasks")
        .update(linkPatch)
        .eq("id", ext.linked_task_id);
    }

    // ตัดสต็อกครั้งเดียวเมื่อ received
    if (next === "received") {
      try {
        if (await stockAlreadyApplied(t.id)) {
          setMsg("สถานะอัปเดตแล้ว (สต็อกเคยตัดไปแล้ว — ไม่ตัดซ้ำ)");
          await reload();
          return;
        }
        const itemName = ext.boq_item_name || t.title;
        const qty =
          Number(ext.qty_actual) ||
          Number(String(t.quantity_note || "").replace(/[^0-9.]/g, "")) ||
          0;
        const lines: OrderLine[] =
          Array.isArray(ext.order_lines) && ext.order_lines.length > 0
            ? ext.order_lines
            : [{ name: itemName, qty: qty || 1, unit: ext.unit || undefined }];
        const actorName = ext.ordered_by_name || null;

        if (t.task_type === "material_order") {
          for (const ln of lines) {
            const total = Number(ln.qty) || 0;
            const rej = Math.min(
              total,
              Math.max(0, Number(ln.reject_qty) || 0)
            );
            // partial: รับส่วนที่เหลือ; accepted ทั้งก้อน; rejected ทั้งก้อน = 0 เข้าสต็อก
            let acceptQty = 0;
            if (ln.line_status === "rejected" && rej > 0) {
              acceptQty = Math.max(0, total - rej);
            } else if (ln.line_status === "rejected") {
              acceptQty = 0;
            } else if (
              !ln.line_status ||
              ln.line_status === "accepted" ||
              ln.line_status === "pending"
            ) {
              // pending ตอนกดรับรวม = รับทั้งหมด (backward)
              acceptQty =
                ln.line_status === "pending" || !ln.line_status
                  ? total
                  : total - rej;
            }
            if (acceptQty > 0) {
              // หาราคา: รายการนี้ → รายการอื่นในคำสั่งชื่อเดียวกัน → รายการแรกที่มีราคา
              const priceFromLines =
                Number(ln.unitPrice) ||
                Number(
                  lines.find(
                    (x) =>
                      x.name === ln.name && Number(x.unitPrice) > 0
                  )?.unitPrice
                ) ||
                Number(
                  lines.find((x) => Number(x.unitPrice) > 0)?.unitPrice
                ) ||
                0;
              await applyStockReceive({
                projectId,
                assetKind: (ext.asset_kind as AssetKind) || "material",
                itemName: ln.name,
                qty: acceptQty,
                unit: ln.unit,
                taskId: t.id,
                actorName,
                actorEmail,
                workCategory: ext.work_category,
                workGroup: ext.work_group,
                boqTag:
                  (ext as { boq_tag?: string }).boq_tag ||
                  ln.name ||
                  itemName,
                unitPrice: priceFromLines || null,
              });
            }
            if (ln.line_status === "rejected" || rej > 0) {
              const rejQty = rej > 0 ? rej : total;
              await supabase.from("project_tasks").insert({
                project_id: projectId,
                title: `วัสดุปฏิเสธ · ${ln.name}`,
                work_category: ext.work_category || t.work_category,
                work_group: ext.work_group || t.work_group,
                status: "todo",
                percent: 0,
                priority: "normal",
                task_type: "normal",
                quantity_note: `${rejQty}${ln.unit ? ` ${ln.unit}` : ""}`,
                note: [
                  `จำนวนปฏิเสธ ${rejQty}${ln.unit ? ` ${ln.unit}` : ""}`,
                  acceptQty > 0 ? `รับเข้า ${acceptQty}` : "",
                  ln.reject_reason ? `สาเหตุ: ${ln.reject_reason}` : "",
                  ln.reject_disposition
                    ? `จัดการ: ${
                        ln.reject_disposition === "office"
                          ? "เก็บเข้าออฟฟิศ"
                          : ln.reject_disposition === "destroy"
                            ? "ทำลายทิ้ง"
                            : "ส่งคืน"
                      }`
                    : "",
                  `อ้างอิงงาน ${t.id.slice(0, 8)}`,
                ]
                  .filter(Boolean)
                  .join(" · "),
                ordered_by_name: actorName,
                last_actor_email: actorEmail,
                planned_start: new Date().toISOString().slice(0, 10),
                created_by: user?.id,
              });
            }
          }
        }
        if (t.task_type === "transfer") {
          const kind = ext.transfer_kind || "move";
          const toId = ext.target_project_id || projectId;
          const fromId = ext.source_project_id || projectId;
          const cmdLabel =
            kind === "borrow" ? "ยืม" : kind === "return" ? "คืน" : "เคลื่อนย้าย";
          for (const ln of lines) {
            if (ln.line_status === "rejected" && !(Number(ln.reject_qty) > 0)) {
              continue;
            }
            const total = Number(ln.qty) || 1;
            const rej = Math.min(total, Math.max(0, Number(ln.reject_qty) || 0));
            const moveQty =
              ln.line_status === "rejected" && rej > 0 ? total - rej : total;
            if (moveQty <= 0) continue;
            await applyStockTransfer({
              fromProjectId: fromId,
              toProjectId: toId,
              assetKind: (ext.asset_kind as AssetKind) || "material",
              itemName: ln.name,
              qty: moveQty,
              unit: ln.unit,
              taskId: t.id,
              command: cmdLabel,
              actorName,
              actorEmail,
              boqTag:
                (ext as { boq_tag?: string }).boq_tag ||
                ln.name ||
                null,
              unitPrice: ln.unitPrice || null,
              workCategory: ext.work_category,
              workGroup: ext.work_group,
            });
          }
        }
      } catch (e: unknown) {
        setMsg(
          e instanceof Error
            ? `อัปเดตสถานะแล้ว แต่ตัดสต็อกไม่สำเร็จ: ${e.message}`
            : "ตัดสต็อกไม่สำเร็จ"
        );
      }
    }
    await reload();
  };

  /** รับ/ปฏิเสธทีละรายการในคำสั่งสั่งซื้อ */
  const setOrderLineStatus = async (
    t: ProjectTask,
    lineIndex: number,
    lineStatus: OrderLineStatus,
    extra?: {
      reason?: string;
      disposition?: RejectDisposition;
      rejectQty?: number;
    }
  ) => {
    const ext = t as ProjectTask & { order_lines?: OrderLine[] };
    const lines = Array.isArray(ext.order_lines) ? [...ext.order_lines] : [];
    if (!lines[lineIndex]) return;
    if (t.order_status === "received") {
      setMsg("งานจบแล้ว แก้รายการย่อยไม่ได้");
      return;
    }
    const maxQ = Number(lines[lineIndex].qty) || 0;
    const rq = Math.min(
      maxQ,
      Math.max(0, Number(extra?.rejectQty) || (lineStatus === "rejected" ? maxQ : 0))
    );
    lines[lineIndex] = {
      ...lines[lineIndex],
      line_status: lineStatus,
      reject_qty: lineStatus === "rejected" ? rq : 0,
      reject_reason: extra?.reason,
      reject_disposition: extra?.disposition,
    };
    const supabase = createClient();
    const { error } = await supabase
      .from("project_tasks")
      .update({
        order_lines: lines,
        updated_at: new Date().toISOString(),
      })
      .eq("id", t.id);
    if (error) setMsg(error.message);
    else {
      const allDone = lines.every(
        (l) => l.line_status === "accepted" || l.line_status === "rejected"
      );
      setMsg(
        allDone
          ? "ตรวจทุกรายการแล้ว — กด「รับของแล้ว」เพื่อเข้าสต็อกส่วนที่รับ"
          : "บันทึกผลตรวจรายการแล้ว"
      );
      setRejectUi(null);
      await reload();
    }
  };

  const deleteLedgerRow = async (row: StockLedgerRow) => {
    if (
      !confirm(
        `ลบรายการสมุด「${row.command} · ${row.itemName} × ${row.qty}」และคืนยอดสต็อก?` +
          (row.direction === "out" && String(row.command || "").includes("เบิก")
            ? "\n(จะลบค่าใช้จริงในเปรียบเทียบ BOQ ที่ผูก tag นี้ด้วย)"
            : "")
      )
    ) {
      return;
    }
    try {
      await reverseMovementById(row.id);
      setMsg("ลบสมุดแล้ว — คืนยอดสต็อก + ลบใช้จริงใน tag (ถ้าเป็นเบิกใช้)");
      await reload();
      // รีเฟรชตารางเปรียบเทียบทันที
      try {
        await loadCompareTags();
      } catch {
        /* ยังไม่โหลด tag ก็ข้าม */
      }
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบสมุดไม่สำเร็จ");
    }
  };

  const addEvidenceFromFile = async (taskId: string, statusLabel: string, file: File) => {
    try {
      const { url } = await uploadSitePhoto({
        projectId,
        file,
        folder: "evidence",
      });
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.from("project_task_evidence").insert({
        project_id: projectId,
        task_id: taskId,
        status_label: statusLabel,
        photo_url: url,
        caption: file.name,
        created_by: user?.id,
      });
      if (error) setMsg(error.message);
      else {
        setMsg("อัปโหลดหลักฐานขึ้น Storage แล้ว");
        await reload();
      }
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดหลักฐานไม่สำเร็จ");
    }
  };

  const toggleItem = async (it: TaskItem, photoUrl?: string) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const nextDone = !it.is_done;
    let doneName: string | null = null;
    if (nextDone && user) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", user.id)
        .maybeSingle();
      doneName =
        (prof as { full_name?: string } | null)?.full_name ||
        user.email ||
        null;
    }
    const { error } = await supabase
      .from("project_task_items")
      .update({
        is_done: nextDone,
        done_at: nextDone ? new Date().toISOString() : null,
        done_by: nextDone ? user?.id || null : null,
        done_by_email: nextDone ? user?.email || null : null,
        done_by_name: doneName,
        photo_url: photoUrl !== undefined ? photoUrl : it.photo_url,
        updated_at: new Date().toISOString(),
      })
      .eq("id", it.id);
    if (error) {
      setMsg(error.message);
      return;
    }
    // อัปเดต % งานแม่จากรายการย่อย
    const siblings = (itemsByTask.get(it.task_id) || []).map((x) =>
      x.id === it.id ? { ...x, is_done: nextDone } : x
    );
    const p = percentFromItems(siblings);
    const st: TaskStatus =
      p >= 100 ? "done" : p > 0 ? "in_progress" : "todo";
    await supabase
      .from("project_tasks")
      .update({
        percent: p,
        status: st,
        actual_end: st === "done" ? new Date().toISOString().slice(0, 10) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", it.task_id);
    await reload();
  };

  const attachItemPhoto = async (it: TaskItem) => {
    const url = prompt("วาง URL รูป (อัปโหลดที่ Storage แล้ววางลิงก์)", it.photo_url || "");
    if (url === null) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("project_task_items")
      .update({ photo_url: url || null, updated_at: new Date().toISOString() })
      .eq("id", it.id);
    if (error) setMsg(error.message);
    else await reload();
  };

  const deleteTask = async (id: string) => {
    const t = tasks.find((x) => x.id === id) as
      | (ProjectTask & {
          target_project_id?: string | null;
          source_project_id?: string | null;
          linked_task_id?: string | null;
          last_actor_email?: string;
          order_status?: string;
          delete_votes?: string[];
        })
      | undefined;

    const supabase = createClient();

    // งานข้ามโปรเจกต์ที่สำเร็จ — ต้องโหวตสองฝั่ง
    if (t && isCrossProjectFinal(t)) {
      const votes = Array.isArray(t.delete_votes) ? [...t.delete_votes] : [];
      if (!votes.includes(projectId)) votes.push(projectId);
      const need = [t.source_project_id, t.target_project_id].filter(
        Boolean
      ) as string[];
      const enough =
        need.length >= 2
          ? need.every((p) => votes.includes(p))
          : votes.length >= 2;

      await supabase
        .from("project_tasks")
        .update({ delete_votes: votes, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (t.linked_task_id) {
        await supabase
          .from("project_tasks")
          .update({ delete_votes: votes, updated_at: new Date().toISOString() })
          .eq("id", t.linked_task_id);
      }

      if (!enough) {
        setMsg(
          `บันทึกยืนยันลบจากโปรเจกต์นี้แล้ว (${votes.length}/2) — รออีกฝั่งกดลบอีกครั้งจึงจะลบจริงและคืนยอด`
        );
        await reload();
        return;
      }
    } else if (!confirm("ลบงานนี้? ถ้าเคยตัดสต็อกแล้ว ระบบจะคืนยอดให้")) {
      return;
    }

    try {
      await reverseStockForTask(id);
      if (t?.linked_task_id) await reverseStockForTask(t.linked_task_id);
    } catch (e: unknown) {
      setMsg(
        e instanceof Error ? `คืนสต็อกไม่สำเร็จ: ${e.message}` : "คืนสต็อกไม่สำเร็จ"
      );
    }
    await supabase.from("project_task_items").delete().eq("task_id", id);
    const linkedId = t?.linked_task_id;
    const { error } = await supabase.from("project_tasks").delete().eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (linkedId) {
        await supabase.from("project_task_items").delete().eq("task_id", linkedId);
        await supabase.from("project_tasks").delete().eq("id", linkedId);
      }
      if (editingId === id) resetTaskForm();
      setMsg("ลบแล้ว — คืนยอดสต็อกตามประวัติ (ถ้ามี)");
      await reload();
    }
  };

  // ----- roles / crew -----
  const addRole = async () => {
    if (!newRoleName.trim()) return;
    const supabase = createClient();
    const { error } = await supabase.from("crew_roles").insert({
      project_id: projectId,
      name: newRoleName.trim(),
      sort_order: roles.length,
    });
    if (error) setMsg(error.message);
    else {
      setNewRoleName("");
      await reload();
    }
  };

  const renameRole = async (r: CrewRoleRow) => {
    const name = prompt("ชื่อบทบาท", r.name);
    if (!name?.trim()) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("crew_roles")
      .update({ name: name.trim() })
      .eq("id", r.id);
    if (error) setMsg(error.message);
    else await reload();
  };

  const removeRole = async (r: CrewRoleRow) => {
    if (!confirm(`ลบบทบาท「${r.name}」?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("crew_roles").delete().eq("id", r.id);
    if (error) setMsg(error.message);
    else await reload();
  };

  const saveCrew = async () => {
    if (!cName.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from("crew_members").insert({
      project_id: projectId,
      name: cName.trim(),
      role: cRole || "ช่าง/คนงาน",
      phone: cPhone.trim() || null,
      daily_wage: 0,
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      setCName("");
      setCPhone("");
      await reload();
    }
  };

  const toggleCrew = async (m: CrewMember) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("crew_members")
      .update({ is_active: !m.is_active })
      .eq("id", m.id);
    if (error) setMsg(error.message);
    else await reload();
  };

  // ----- events / photos -----
  const saveEvent = async () => {
    if (!evTitle.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const financeAmt = Number(evFinanceAmount) || Number(evAmount) || 0;
    const payload = {
      project_id: projectId,
      event_type: evType,
      title: evTitle.trim(),
      detail: evDetail.trim() || null,
      amount: Number(evAmount) || 0,
      finance_payer: evFinancePayer || null,
      finance_amount: financeAmt || null,
      finance_status: evFinancePayer
        ? evFinancePayer === "owner"
          ? "รอเรียกเก็บ"
          : "รอชำระเงิน"
        : null,
      event_date: evDate || new Date().toISOString().slice(0, 10),
      photo_url: evPhoto.trim() || null,
      recorded_by_name: evRecorder.trim() || null,
      recorded_by_email: user?.email || null,
      created_by: user?.id,
      updated_at: new Date().toISOString(),
    };

    let savedId: string | null = editingEventId;
    let error: { message: string } | null = null;

    if (editingEventId) {
      const res = await supabase
        .from("project_site_events")
        .update(payload)
        .eq("id", editingEventId);
      error = res.error;
    } else {
      const res = await supabase
        .from("project_site_events")
        .insert(payload)
        .select("id")
        .maybeSingle();
      error = res.error;
      savedId = (res.data as { id?: string } | null)?.id || null;
    }

    if (error) {
      setMsg(error.message);
      return;
    }

    if (
      savedId &&
      (evFinancePayer === "company" || evFinancePayer === "owner") &&
      financeAmt > 0
    ) {
      try {
        await postEventToFinance({
          projectId,
          eventId: savedId,
          title: evTitle.trim(),
          amount: financeAmt,
          payer: evFinancePayer,
          eventDate: payload.event_date,
        });
        setMsg(
          (editingEventId ? "แก้ไขเหตุการณ์แล้ว" : "บันทึกเหตุการณ์แล้ว") +
            (evFinancePayer === "owner"
              ? " · สร้างวางแผนรับ (รอเรียกเก็บ) แล้ว"
              : " · สร้างวางแผนจ่าย (รอชำระ) แล้ว")
        );
      } catch (fe: unknown) {
        setMsg(
          (editingEventId ? "แก้ไขเหตุการณ์แล้ว" : "บันทึกเหตุการณ์แล้ว") +
            " แต่ส่งการเงินไม่สำเร็จ: " +
            (fe instanceof Error ? fe.message : "")
        );
      }
    } else {
      setMsg(editingEventId ? "แก้ไขเหตุการณ์แล้ว" : "บันทึกเหตุการณ์แล้ว");
    }

    setEvTitle("");
    setEvDetail("");
    setEvAmount("");
    setEvPhoto("");
    setEvRecorder("");
    setEvFinancePayer("");
    setEvFinanceAmount("");
    setEditingEventId(null);
    await reload();
  };

  const deleteEvent = async (id: string) => {
    if (!confirm("ลบเหตุการณ์นี้และคอมเมนต์ทั้งหมด?")) return;
    const supabase = createClient();
    await supabase
      .from("project_site_event_comments")
      .delete()
      .eq("event_id", id);
    const { error } = await supabase
      .from("project_site_events")
      .delete()
      .eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (editingEventId === id) setEditingEventId(null);
      await reload();
    }
  };

  const loadComments = async (eventId: string) => {
    const { fetchEventComments } = await import("@/lib/site-ops");
    const rows = await fetchEventComments(eventId);
    setEventComments((prev) => ({ ...prev, [eventId]: rows }));
  };

  const postComment = async (eventId: string) => {
    const body = (commentDraft[eventId] || "").trim();
    if (!body) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from("project_site_event_comments").insert({
      project_id: projectId,
      event_id: eventId,
      body,
      author_email: user?.email || null,
      author_name: user?.email?.split("@")[0] || null,
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      setCommentDraft((p) => ({ ...p, [eventId]: "" }));
      await loadComments(eventId);
    }
  };

  const loadQcItems = async () => {
    try {
      setQcLoading(true);
      const rows = await fetchQcItems(projectId);
      setQcItems(rows);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลด QC ไม่สำเร็จ");
    } finally {
      setQcLoading(false);
    }
  };

  const handleLoadStandardQc = async () => {
    try {
      setQcLoading(true);
      const n = await loadStandardQcChecklist(projectId);
      setMsg(n ? `โหลดชุดมาตรฐาน ${n} รายการ` : "มีรายการครบตามชุดมาตรฐานแล้ว");
      await loadQcItems();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดชุดมาตรฐานไม่สำเร็จ");
    } finally {
      setQcLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "photos") void loadQcItems();
  }, [tab, projectId]);

  const handleAddCustomQc = async (draft: {
    zone: string;
    category: string;
    title: string;
    standard: string;
  }) => {
    try {
      await addCustomQcItem({ projectId, ...draft });
      setMsg("เพิ่มรายการ QC แล้ว");
      await loadQcItems();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เพิ่ม QC ไม่สำเร็จ");
    }
  };

  const handleQcUpload = async (id: string, file: File, kind: QcPhotoKind) => {
    try {
      setMsg("กำลังอัปโหลดรูป QC...");
      const { url } = await uploadSitePhoto({
        projectId,
        file,
        folder: "qc",
      });
      await appendQcPhoto(id, { url, kind });
      await loadQcItems();
      setMsg("แนบรูป QC แล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดรูป QC ไม่สำเร็จ");
    }
  };

  const handleQcStatus = async (id: string, status: QcStatus) => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const actor =
        user?.email?.split("@")[0] || user?.email || "ผู้ใช้";
      let extra: Parameters<typeof updateQcItemStatus>[2] = { actorName: actor };
      if (status === "rework") {
        const note = prompt("รายละเอียดที่ต้องแก้ (สั่งแก้)") || "";
        const who = prompt("ผู้รับผิดชอบแก้", "") || "";
        extra = { ...extra, rework_note: note, assignee_name: who };
      }
      await updateQcItemStatus(id, status, extra);
      await loadQcItems();
      setMsg(`อัปเดต QC เป็น「${status}」แล้ว`);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปเดต QC ไม่สำเร็จ");
    }
  };

  const savePhoto = async () => {
    if (!phUrl.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from("project_site_photos").insert({
      project_id: projectId,
      photo_url: phUrl.trim(),
      caption: phCaption.trim() || null,
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      setPhUrl("");
      setPhCaption("");
      await reload();
    }
  };

  const loadMissions = async () => {
    const { fetchPhotoMissions } = await import("@/lib/site-ops");
    const { missions: m, shots } = await fetchPhotoMissions(projectId);
    setMissions(m);
    setMissionShots(shots);
  };

  const addMission = async () => {
    if (!newMissionTitle.trim()) return;
    const supabase = createClient();
    const { error } = await supabase.from("project_photo_missions").insert({
      project_id: projectId,
      title: newMissionTitle.trim(),
      sort_order: missions.length,
    });
    if (error) setMsg(error.message);
    else {
      setNewMissionTitle("");
      await loadMissions();
    }
  };

  const addMissionShot = async (missionId: string, file: File) => {
    try {
      const { url } = await uploadSitePhoto({
        projectId,
        file,
        folder: "missions",
      });
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.from("project_photo_mission_shots").insert({
        mission_id: missionId,
        photo_url: url,
        uploaded_by_email: user?.email || null,
      });
      if (error) setMsg(error.message);
      else {
        setMsg("อัปโหลดรูปภารกิจขึ้น Storage แล้ว");
        await loadMissions();
      }
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดรูปภารกิจไม่สำเร็จ");
    }
  };

  const loadCompareTags = async () => {
    const { fetchBoqTags, fetchBoqActuals, sumReceivedByTag } = await import(
      "@/lib/site-ops"
    );
    const tags = await fetchBoqTags(
      projectId,
      compareMajor,
      compareGroup || undefined
    );
    setCompareTags(tags);
    const acts = await fetchBoqActuals(projectId);
    // ใช้จริง = เฉพาะที่ note มี auto · out หรือ manual (หลังแก้ระบบ รับเข้าไม่สะสมแล้ว)
    // กรองทิ้งแถว auto · in เก่าที่ไม่ใช่การใช้จริง
    setBoqActuals(
      acts
        .map((a) => ({
          id: String((a as { id: string }).id),
          boq_tag: String((a as { boq_tag?: string }).boq_tag || ""),
          actual_qty: Number((a as { actual_qty?: number }).actual_qty) || 0,
          actual_amount:
            Number((a as { actual_amount?: number }).actual_amount) || 0,
          unit_price: Number((a as { unit_price?: number }).unit_price) || 0,
          note: String((a as { note?: string }).note || ""),
          work_category: (a as { work_category?: string }).work_category,
          work_group: (a as { work_group?: string }).work_group,
        }))
        .filter((a) => {
          const n = a.note || "";
          // ตัดรายการเก่าที่มาจากรับเข้า (auto · in)
          if (n.includes("auto · in")) return false;
          return true;
        })
    );
    const recv = await sumReceivedByTag(projectId);
    const obj: Record<string, { qty: number; amount: number }> = {};
    recv.forEach((v, k) => {
      obj[k] = v;
    });
    setReceivedByTag(obj);
  };

  const deleteBoqActual = async (id: string) => {
    if (!confirm("ลบรายการใช้จริงนี้?")) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("project_boq_actuals")
      .delete()
      .eq("id", id);
    if (error) setMsg(error.message);
    else {
      setMsg("ลบรายการใช้จริงแล้ว");
      await loadCompareTags();
    }
  };

  /**
   * พิมพ์ / PDF แบบเดียวกับรายงานวัน — ใช้ iframe ซ่อน (ไม่เปิดแท็บใหม่ ไม่เด้ง)
   * ใน dialog เลือก Save as PDF ได้
   */
  const printDoc = async (title: string, bodyHtml: string, featureKey: string = "site_ops") => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      alert("กรุณาเข้าสู่ระบบ");
      return;
    }
    const { features } = await loadUserFeatures(user.id);
    if (!assertFeature(features, featureKey, title)) return;

    const when = new Date().toLocaleString("th-TH", {
      timeZone: "Asia/Bangkok",
    });
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
<title>${title}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Sarabun", "Segoe UI", system-ui, sans-serif; color: #111; padding: 20px 24px; font-size: 12px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .meta { color: #555; font-size: 11px; margin-bottom: 14px; }
  h2 { font-size: 13px; margin: 18px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #ccc; padding: 5px 8px; vertical-align: top; }
  th { background: #f4f4f5; font-weight: 600; font-size: 11px; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .in { color: #047857; }
  .out { color: #b91c1c; }
  .muted { color: #666; }
  @media print { body { padding: 8px; } }
</style></head><body>
<h1>${title}</h1>
<div class="meta">${projectName || "โปรเจกต์"} · พิมพ์ ${when}</div>
${bodyHtml}
</body></html>`;

    const old = document.getElementById("site-ops-print-frame");
    if (old) old.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "site-ops-print-frame";
    iframe.setAttribute("title", "print");
    iframe.style.cssText =
      "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(iframe);

    const idoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!idoc) {
      setMsg("ไม่สามารถเปิดหน้าพิมพ์ได้");
      iframe.remove();
      return;
    }
    idoc.open();
    idoc.write(html);
    idoc.close();

    const win = iframe.contentWindow;
    if (!win) {
      setMsg("ไม่สามารถเปิดหน้าพิมพ์ได้");
      iframe.remove();
      return;
    }

    const doPrint = () => {
      try {
        win.focus();
        win.print();
      } catch {
        setMsg("พิมพ์ไม่สำเร็จ");
      }
      setTimeout(() => {
        try {
          iframe.remove();
        } catch {
          /* ignore */
        }
      }, 2000);
    };

    if (idoc.readyState === "complete") {
      setTimeout(doPrint, 150);
    } else {
      iframe.onload = () => setTimeout(doPrint, 150);
      setTimeout(doPrint, 400);
    }
  };

  const printBoqCompare = async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { features } = await loadUserFeatures(user.id);
    if (!assertFeature(features, "boq_export_pdf", "พิมพ์ เปรียบเทียบต้นทุน / BOQ")) return;

    if (compareTags.length === 0) {
      setMsg("โหลด tag BOQ ก่อนพิมพ์");
      return;
    }
    const rows = compareTags
      .map((t) => {
        const key = t.tag.trim().replace(/\s+/g, " ").toLowerCase();
        const lines = boqActuals.filter(
          (a) =>
            a.boq_tag.trim().replace(/\s+/g, " ").toLowerCase() === key
        );
        let usedQty = 0;
        let usedAmt = 0;
        for (const a of lines) {
          const q = Number(a.actual_qty) || 0;
          const up = Number(a.unit_price) || 0;
          const am = Number(a.actual_amount) || 0;
          usedQty += q;
          usedAmt += up > 0 && q > 0 ? q * up : am;
        }
        const recv = receivedByTag[key] || { qty: 0, amount: 0 };
        const remain = recv.qty - usedQty;
        const saveAmt = t.amount - usedAmt;
        return `<tr>
          <td>${t.group ? t.group + " · " : ""}${t.tag}</td>
          <td class="r">${t.qty}${t.unit ? " " + t.unit : ""}</td>
          <td class="r">${recv.qty}</td>
          <td class="r">${usedQty}</td>
          <td class="r">${remain}</td>
          <td class="r">${t.amount.toLocaleString("th-TH")}</td>
          <td class="r">${usedAmt.toLocaleString("th-TH")}</td>
          <td class="r">${saveAmt.toLocaleString("th-TH")}</td>
        </tr>`;
      })
      .join("");
    printDoc(
      "เปรียบเทียบต้นทุน / BOQ",
      `<p class="muted">ใช้จริง = เบิกใช้ · สั่งเข้า = รับของจากสั่งซื้อ · เหลือ = สั่งเข้า − เบิก</p>
      <table><thead><tr>
        <th>Tag / รายการ</th><th class="r">BOQ</th><th class="r">สั่งเข้า</th>
        <th class="r">ใช้จริง(เบิก)</th><th class="r">เหลือ</th>
        <th class="r">BOQ ราคา</th><th class="r">ต้นทุนใช้จริง</th><th class="r">ส่วนต่างราคา</th>
      </tr></thead><tbody>${rows}</tbody></table>`
    );
  };

  const printToolBoard = () => {
    if (toolBoard.length === 0) {
      setMsg("โหลดบอร์ดเครื่องมือก่อนพิมพ์");
      return;
    }
    const q = toolBoardQ.trim().toLowerCase();
    const list = toolBoard.filter(
      (t) => !q || t.toolName.toLowerCase().includes(q)
    );
    const rows = list
      .map(
        (t) => `<tr>
        <td>${t.toolName}</td>
        <td class="r">${t.totalQty}${t.unit ? " " + t.unit : ""}</td>
        <td>${t.locations.map((l) => `${l.projectName} (${l.qty})`).join(" · ") || "—"}</td>
      </tr>`
      )
      .join("");
    printDoc(
      "บอร์ดเครื่องมือกลาง (ทุกไซต์ในบริษัท)",
      `<table><thead><tr><th>เครื่องมือ</th><th class="r">รวม</th><th>อยู่ที่ไซต์</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="3">ไม่มีข้อมูล</td></tr>'}</tbody></table>`
    );
  };

  const printStockBooks = () => {
    const ledger = buildStockLedger(
      projectId,
      tasks as Parameters<typeof buildStockLedger>[1],
      movements
    );
    const inbound = ledger.filter((r) => r.direction === "in");
    const outbound = ledger.filter((r) => r.direction === "out");
    const stockRows = stock
      .filter((s) => !stockFilter || s.asset_kind === stockFilter)
      .map(
        (s) => `<tr>
        <td>${s.item_name}</td>
        <td>${ASSET_KIND_LABEL[s.asset_kind]}</td>
        <td>${s.unit || "—"}</td>
        <td class="r">${Number(s.qty_on_hand).toLocaleString("th-TH", { maximumFractionDigits: 3 })}</td>
      </tr>`
      )
      .join("");
    const inRows = inbound
      .map(
        (r) => `<tr>
        <td>${r.date}</td>
        <td class="in">${r.command}</td>
        <td>${r.itemName}</td>
        <td>${r.route || r.fromSite || "—"}</td>
        <td class="r in">+${r.qty}${r.unit ? " " + r.unit : ""}</td>
        <td class="muted">${r.status}${r.note ? " · " + r.note : ""}</td>
      </tr>`
      )
      .join("");
    const outRows = outbound
      .map(
        (r) => `<tr>
        <td>${r.date}</td>
        <td class="out">${r.command}</td>
        <td>${r.itemName}</td>
        <td>${r.route || r.toSite || "—"}</td>
        <td class="r out">−${r.qty}${r.unit ? " " + r.unit : ""}</td>
        <td class="muted">${r.status}${r.note ? " · " + r.note : ""}</td>
      </tr>`
      )
      .join("");
    printDoc(
      "สมุดคลัง — เข้า / ออก / คงเหลือ",
      `<h2>คงเหลือ</h2>
      <table><thead><tr><th>รายการ</th><th>ประเภท</th><th>หน่วย</th><th class="r">คงเหลือ</th></tr></thead>
      <tbody>${stockRows || '<tr><td colspan="4">ว่าง</td></tr>'}</tbody></table>
      <h2>สมุดเข้า (เพิ่มคลัง)</h2>
      <table><thead><tr><th>วันที่</th><th>รายการ</th><th>ชื่อ</th><th>เส้นทาง</th><th class="r">จำนวน</th><th>หมายเหตุ</th></tr></thead>
      <tbody>${inRows || '<tr><td colspan="6">ไม่มี</td></tr>'}</tbody></table>
      <h2>สมุดออก (ลดคลัง)</h2>
      <table><thead><tr><th>วันที่</th><th>รายการ</th><th>ชื่อ</th><th>เส้นทาง</th><th class="r">จำนวน</th><th>หมายเหตุ</th></tr></thead>
      <tbody>${outRows || '<tr><td colspan="6">ไม่มี</td></tr>'}</tbody></table>`
    );
  };

  const printCalendar = () => {
    const viewLabel =
      calView === "gantt"
        ? "แกนต์ / แท่งเวลา"
        : calView === "month"
          ? "ปฏิทินเดือน"
          : "ไทม์ไลน์รายวัน";
    let body = "";
    if (calView === "gantt" || calView === "timeline") {
      const rows = tasks
        .filter((t) => t.planned_start || t.planned_end)
        .map((t) => {
          const s = t.planned_start || "—";
          const e = t.planned_end || s;
          return `<tr>
            <td>${t.title}</td>
            <td>${t.work_category || ""}${t.work_group ? " · " + t.work_group : ""}</td>
            <td>${s}</td>
            <td>${e}</td>
            <td class="r">${pct(t.percent)}</td>
            <td>${t.status}</td>
          </tr>`;
        })
        .join("");
      body = `<p class="muted">มุมมอง: ${viewLabel}</p>
        <table><thead><tr>
          <th>ชื่องาน</th><th>หมวด</th><th>เริ่ม</th><th>สิ้นสุด</th><th class="r">%</th><th>สถานะ</th>
        </tr></thead><tbody>${rows || '<tr><td colspan="6">ไม่มีงานที่มีวันที่</td></tr>'}</tbody></table>`;
    } else {
      const [y, m] = calMonth.split("-").map(Number);
      const daysInMonth = new Date(y, m, 0).getDate();
      const pad = (n: number) => String(n).padStart(2, "0");
      const dayBlocks: string[] = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const ds = `${y}-${pad(m)}-${pad(day)}`;
        const dayTasks = tasks.filter(
          (t) =>
            t.planned_start === ds ||
            t.planned_end === ds ||
            (t.planned_start &&
              t.planned_end &&
              t.planned_start <= ds &&
              t.planned_end >= ds)
        );
        if (dayTasks.length === 0) continue;
        dayBlocks.push(
          `<tr><td>${ds}</td><td>${dayTasks.map((t) => t.title + " (" + pct(t.percent) + ")").join("<br/>")}</td></tr>`
        );
      }
      body = `<p class="muted">มุมมอง: ปฏิทินเดือน ${calMonth}</p>
        <table><thead><tr><th>วันที่</th><th>งาน</th></tr></thead>
        <tbody>${dayBlocks.join("") || '<tr><td colspan="2">ไม่มีงานในเดือนนี้</td></tr>'}</tbody></table>`;
    }
    printDoc(`ปฏิทินงาน · ${viewLabel}`, body);
  };

  const saveBoqActual = async () => {
    if (!selectedTag.trim()) {
      setMsg("เลือก tag จาก BOQ ก่อน");
      return;
    }
    const qty = Number(actualQty) || 0;
    const unitP = Number(actualUnitPrice) || 0;
    // ต้นทุนจริงต่อครั้ง = จำนวน × ราคา/หน่วย (บังคับสูตร — ไม่ใช้ราคารวมมือถ้ามีราคา/หน่วย)
    const amount =
      unitP > 0 ? qty * unitP : Number(actualAmount) || 0;
    if (qty <= 0 && amount <= 0) {
      setMsg("กรอกจำนวน หรือ ราคาให้ครบ");
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from("project_boq_actuals").insert({
      project_id: projectId,
      work_category: compareMajor,
      work_group: compareGroup || null,
      boq_tag: selectedTag,
      actual_qty: qty,
      actual_amount: amount,
      unit_price: unitP > 0 ? unitP : qty > 0 ? amount / qty : 0,
      unit: unitP > 0 ? `× ${unitP}` : null,
      note:
        unitP > 0
          ? `manual · ${qty} × ${unitP} = ${amount}`
          : "manual · amount only",
      created_by: user?.id,
    });
    if (error) setMsg(error.message);
    else {
      setActualQty("");
      setActualUnitPrice("");
      setActualAmount("");
      setMsg(
        unitP > 0
          ? `บันทึกแล้ว: ${qty} × ${unitP.toLocaleString("th-TH")} = ${amount.toLocaleString("th-TH")} บาท`
          : "บันทึกค่าใช้จริงแล้ว"
      );
      await loadCompareTags();
    }
  };

  if (allowed === false) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
        ยังไม่มีสิทธิ์คุมไซต์ — เปิด {FEATURE_SITE_OPS}
      </div>
    );
  }
  if (loading || allowed === null) {
    return <div className="text-sm text-slate-400 p-4">กำลังโหลดคุมไซต์...</div>;
  }

  const card =
    "rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1";
  const input =
    "w-full px-3 py-2 rounded-xl bg-[#0B0F1A] border border-white/10 text-sm focus:outline-none focus:border-violet-500/50";
  const btn =
    "px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-medium transition";
  const btnGhost =
    "px-3 py-2 rounded-xl border border-white/15 text-sm text-slate-300 hover:bg-white/5 transition";
  const label = "text-[10px] text-slate-500 mb-0.5 block";
  const overdueCount = tasks.filter(isTaskOverdue).length;
  const daysToEnd = daysUntil(meta?.target_end_date || null);

  return (
    <div className="space-y-5 text-white">
      <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-violet-500/15 via-transparent to-sky-500/10 p-5">
        <div className="text-[11px] uppercase tracking-wider text-violet-300/80">
          คุมไซต์
        </div>
        <h1 className="text-xl md:text-2xl font-semibold mt-1">
          {meta?.name || "โปรเจกต์"}
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          งาน · คน · ปฏิทิน · งานงอก · รูป — จุดรวมคนหน้างาน
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        {(
          [
            ["overview", "ภาพรวม"],
            ["tasks", "งาน"],
            ["calendar", "ปฏิทิน"],
            ["people", "คน"],
            ["stock", "ของ"],
            ["events", "งานเพิ่มเติม/เหตุการณ์"],
            ["photos", "QC / รูป"],
            ["report", "รายงานวัน"],
          ] as const
        ).map(([k, lab]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-xl text-xs border transition ${
              tab === k
                ? "border-violet-500 bg-violet-500/20 text-violet-100"
                : "border-white/10 text-slate-400 hover:border-white/20"
            }`}
          >
            {lab}
          </button>
        ))}
      </div>

      {msg && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
          {msg}
        </p>
      )}

      {tab === "overview" && (
        <div className="space-y-4">
          <SiteProjectSummary
            projectId={projectId}
            projectName={projectName}
            tasks={tasks}
            events={events}
          />
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-3 gap-3">
            <div>
              <label className={label}>วันเริ่มงานไซต์</label>
              <input className={input} type="date" value={siteStart} onChange={(e) => setSiteStart(e.target.value)} />
            </div>
            <div>
              <label className={label}>วันจบโปรเจกต์ (ตามแผน)</label>
              <input className={input} type="date" value={targetEnd} onChange={(e) => setTargetEnd(e.target.value)} />
            </div>
            <div className="flex flex-col justify-end gap-1">
              <button type="button" className={btn} onClick={() => void saveDates()}>
                บันทึกวันโปรเจกต์
              </button>
              {daysToEnd !== null && (
                <p className="text-[11px] text-slate-400">
                  {daysToEnd < 0
                    ? `เลยแผนจบมา ${Math.abs(daysToEnd)} วัน`
                    : `เหลือ ${daysToEnd} วันถึงวันจบแผน`}
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={card}>
              <div className="text-[11px] text-slate-400">คืบหน้าโดยรวม</div>
              <div className="text-lg font-bold text-violet-300">{pct(boqProgress.overallPercent)}</div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">งาน</div>
              <div className="text-lg font-bold">{tasks.length}</div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">ล่าช้า</div>
              <div className="text-lg font-bold text-red-300">{overdueCount}</div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">คนใช้งาน</div>
              <div className="text-lg font-bold text-sky-300">{crewActive.length}</div>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 p-5 space-y-4">
            <div className="text-sm font-medium">ความคืบหน้าตาม BOQ</div>
            {boqProgress.majors.map((m) => (
              <div key={m.major} className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">{m.major} <span className="text-slate-500">{m.taskCount} งาน</span></span>
                  <span className="text-violet-300">{pct(m.avgPercent)}</span>
                </div>
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400" style={{ width: `${Math.min(100, m.avgPercent)}%` }} />
                </div>
                <ul className="pl-2 space-y-1">
                  {m.fromSubgroups.map((g) => (
                    <li key={g.subgroup} className="flex justify-between text-[11px] text-slate-400">
                      <span>{g.subgroup} · {g.done}/{g.taskCount}</span>
                      <span>{pct(g.avgPercent)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {boqProgress.majors.length === 0 && (
              <p className="text-sm text-slate-500">ยังไม่มีงาน</p>
            )}
          </div>
        </div>
      )}

      {tab === "calendar" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={calView === "gantt" ? btn : btnGhost}
                onClick={() => setCalView("gantt")}
              >
                แกนต์ / แท่งเวลา
              </button>
              <button
                type="button"
                className={calView === "month" ? btn : btnGhost}
                onClick={() => setCalView("month")}
              >
                ปฏิทินเดือน
              </button>
              <button
                type="button"
                className={calView === "timeline" ? btn : btnGhost}
                onClick={() => setCalView("timeline")}
              >
                ไทม์ไลน์รายวัน
              </button>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              {calView === "timeline" && (
                <>
                  <button
                    type="button"
                    className={calDays === 7 ? btn : btnGhost}
                    onClick={() => setCalDays(7)}
                  >
                    7 วัน
                  </button>
                  <button
                    type="button"
                    className={calDays === 30 ? btn : btnGhost}
                    onClick={() => setCalDays(30)}
                  >
                    30 วัน
                  </button>
                </>
              )}
              {calView === "month" && (
                <input
                  type="month"
                  className={input}
                  value={calMonth}
                  onChange={(e) => setCalMonth(e.target.value)}
                />
              )}
              <button
                type="button"
                className={btnGhost}
                onClick={() => printCalendar()}
              >
                พิมพ์ / PDF
              </button>
            </div>
          </div>

          {calView === "gantt" &&
            (() => {
              const span = Math.max(calDays, 14);
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const start0 = new Date(today);
              start0.setDate(start0.getDate() - 2);
              const days: string[] = [];
              for (let i = 0; i < span; i++) {
                const d = new Date(start0);
                d.setDate(start0.getDate() + i);
                days.push(
                  d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" })
                );
              }
              const rangeStart = days[0];
              const rangeEnd = days[days.length - 1];
              const ganttTasks = tasks.filter((t) => {
                const s = t.planned_start || t.planned_end;
                const e = t.planned_end || t.planned_start;
                if (!s && !e) return false;
                return (s || "") <= rangeEnd && (e || s || "") >= rangeStart;
              });
              return (
                <div className="rounded-2xl border border-white/10 overflow-x-auto bg-white/[0.02]">
                  <div
                    className="min-w-[720px] grid"
                    style={{
                      gridTemplateColumns: `180px repeat(${days.length}, minmax(36px, 1fr))`,
                    }}
                  >
                    <div className="sticky left-0 z-10 bg-[#0B0F1A] p-2 text-[10px] text-slate-500 border-b border-white/10">
                      งาน
                    </div>
                    {days.map((d) => (
                      <div
                        key={d}
                        className="p-1 text-center text-[9px] text-slate-500 border-b border-l border-white/5"
                      >
                        {d.slice(5)}
                      </div>
                    ))}
                    {ganttTasks.map((t) => {
                      const s = t.planned_start || t.planned_end || rangeStart;
                      const e = t.planned_end || t.planned_start || s;
                      const i0 = Math.max(
                        0,
                        days.findIndex((d) => d >= s)
                      );
                      const i1 = Math.min(
                        days.length - 1,
                        days.findIndex((d) => d >= e) === -1
                          ? days.length - 1
                          : days.findIndex((d) => d >= e)
                      );
                      const len = Math.max(1, i1 - i0 + 1);
                      const overdue = isTaskOverdue(t);
                      return (
                        <Fragment key={t.id}>
                          <div className="sticky left-0 z-10 bg-[#0B0F1A] p-2 text-[11px] border-b border-white/5 truncate">
                            <div className="font-medium truncate">{t.title}</div>
                            <div className="text-[9px] text-slate-500">
                              {s}
                              {e && e !== s ? ` → ${e}` : ""} · {pct(t.percent)}
                            </div>
                          </div>
                          <div
                            className="relative border-b border-white/5"
                            style={{ gridColumn: `2 / span ${days.length}` }}
                          >
                            <div
                              className={`absolute top-2 h-5 rounded-md text-[9px] flex items-center px-1 truncate ${
                                overdue
                                  ? "bg-red-500/70 text-white"
                                  : t.status === "done"
                                    ? "bg-emerald-500/60 text-white"
                                    : "bg-gradient-to-r from-violet-500 to-sky-500 text-white"
                              }`}
                              style={{
                                left: `${(i0 / days.length) * 100}%`,
                                width: `${(len / days.length) * 100}%`,
                                minWidth: 24,
                              }}
                              title={`${t.title} ${s}→${e}`}
                            >
                              {len} วัน
                            </div>
                          </div>
                        </Fragment>
                      );
                    })}
                    {ganttTasks.length === 0 && (
                      <div className="col-span-full p-6 text-center text-slate-500 text-sm">
                        ยังไม่มีงานที่มีวันเริ่ม/สิ้นสุดในช่วงนี้ — กำหนดวันที่หน้างาน
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

          {calView === "month" &&
            (() => {
              const [y, m] = calMonth.split("-").map(Number);
              const first = new Date(y, m - 1, 1);
              const startPad = (first.getDay() + 6) % 7; // Mon=0
              const daysInMonth = new Date(y, m, 0).getDate();
              const cells: (number | null)[] = [
                ...Array(startPad).fill(null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              while (cells.length % 7 !== 0) cells.push(null);
              const pad = (n: number) => String(n).padStart(2, "0");
              return (
                <div className="rounded-2xl border border-white/10 p-3 bg-white/[0.02]">
                  <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[10px] text-slate-500">
                    {["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"].map((d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((day, idx) => {
                      if (!day)
                        return (
                          <div
                            key={`e-${idx}`}
                            className="min-h-[5.5rem] rounded-lg bg-white/[0.01]"
                          />
                        );
                      const ds = `${y}-${pad(m)}-${pad(day)}`;
                      const dayTasks = tasks.filter(
                        (t) =>
                          t.planned_start === ds ||
                          t.planned_end === ds ||
                          (t.planned_start &&
                            t.planned_end &&
                            t.planned_start <= ds &&
                            t.planned_end >= ds)
                      );
                      return (
                        <div
                          key={ds}
                          className="min-h-[5.5rem] rounded-lg border border-white/10 p-1.5 bg-[#0B0F1A]/60"
                        >
                          <div className="text-[11px] font-semibold text-slate-300 mb-1">
                            {day}
                          </div>
                          <ul className="space-y-0.5">
                            {dayTasks.slice(0, 4).map((t) => (
                              <li
                                key={t.id}
                                className={`text-[9px] truncate rounded px-1 py-0.5 ${
                                  isTaskOverdue(t)
                                    ? "bg-red-500/20 text-red-100"
                                    : "bg-violet-500/20 text-violet-100"
                                }`}
                                title={t.title}
                              >
                                {t.title}
                              </li>
                            ))}
                            {dayTasks.length > 4 && (
                              <li className="text-[9px] text-slate-500">
                                +{dayTasks.length - 4}
                              </li>
                            )}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

          {calView === "timeline" && (
            <div className="relative pl-4 border-l border-violet-500/30 space-y-0 max-h-[70vh] overflow-y-auto">
              {calendar.map(({ date, items: dayItems }) => {
                const maxBar = Math.max(
                  ...calendar.map((d) => d.items.length),
                  1
                );
                return (
                  <div key={date} className="relative pb-4">
                    <span className="absolute -left-[21px] top-1 h-3 w-3 rounded-full border-2 border-violet-400 bg-[#0B0F1A]" />
                    <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-violet-500/5 to-transparent p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="text-xs font-semibold text-violet-200">
                          {date}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {dayItems.length} งาน
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/5 mb-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400"
                          style={{
                            width: `${(dayItems.length / maxBar) * 100}%`,
                          }}
                        />
                      </div>
                      {dayItems.length === 0 ? (
                        <div className="text-[11px] text-slate-600">ว่าง</div>
                      ) : (
                        <ul className="space-y-1.5">
                          {dayItems.map((tk) => (
                            <li
                              key={tk.id}
                              className={`text-xs rounded-xl px-2.5 py-1.5 border ${
                                isTaskOverdue(tk)
                                  ? "border-red-500/30 bg-red-500/10 text-red-100"
                                  : "border-white/5 bg-white/[0.03] text-slate-300"
                              }`}
                            >
                              <div className="font-medium">{tk.title}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {tk.work_category}
                                {tk.work_group ? ` · ${tk.work_group}` : ""}
                                {tk.scheduled_time
                                  ? ` · ${tk.scheduled_time}`
                                  : ""}
                                {" · "}
                                {pct(tk.percent)}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "tasks" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 p-3 grid sm:grid-cols-5 gap-2">
            <div>
              <label className={label}>หมวดใหญ่</label>
              <select className={input} value={fCat} onChange={(e) => { setFCat(e.target.value); setFGroup(""); }}>
                <option value="">ทั้งหมด</option>
                {WORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>หมวดย่อย</label>
              <select className={input} value={fGroup} onChange={(e) => setFGroup(e.target.value)}>
                <option value="">ทั้งหมด</option>
                {filterGroupOptions.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>สถานะ</label>
              <select className={input} value={fStatus} onChange={(e) => setFStatus(e.target.value as TaskStatus | "")}>
                <option value="">ทั้งหมด</option>
                {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>
                ))}
              </select>
            </div>
            <label className="flex items-end gap-2 text-xs text-slate-400 pb-2">
              <input type="checkbox" checked={fOverdueOnly} onChange={(e) => setFOverdueOnly(e.target.checked)} />
              เฉพาะล่าช้า
            </label>
            <div className="text-xs text-slate-500 self-end pb-2">{filtered.length}/{tasks.length}</div>
          </div>

          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={label}>ชื่องาน *</label>
              <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น สั่งปูนเทพื้นชั้น 2 · 20 คิว" />

              <label className="block text-xs text-slate-400">
                งวดรับเงิน (จากเงินโครงการ)
                <select
                  className={input}
                  value={milestoneId}
                  onChange={(e) => setMilestoneId(e.target.value)}
                >
                  <option value="">— ไม่ระบุงวด —</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.sequence}. {m.name}
                      {m.amount ? ` · ฿${Number(m.amount).toLocaleString("th-TH")}` : ""}
                      {m.status ? ` (${m.status})` : ""}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500">
                  งานในงวดเดียวกันเฉลี่ย % → ครบ 100% ถือว่าเบิกได้ที่ภาพรวมบริษัท
                </span>
              </label>
            </div>
            <div>
              <label className={label}>ประเภทงาน</label>
              <select className={input} value={taskType} onChange={(e) => setTaskType(e.target.value as TaskType)}>
                {(Object.keys(TASK_TYPE_LABEL) as TaskType[])
                  .filter((k) => k !== "transfer" && k !== "material_order")
                  .map((k) => (
                  <option key={k} value={k}>{TASK_TYPE_LABEL[k]}</option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                สั่งซื้อ/จอง ทำที่แท็บ「ของ」เท่านั้น (ต้องระบุราคา/หน่วย)
              </p>
            </div>
            <div>
              <label className={label}>หมวดใหญ่ (BOQ)</label>
              <select className={input} value={workCategory} onChange={(e) => { setWorkCategory(e.target.value); setWorkGroup(""); }}>
                {WORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>หมวดย่อย</label>
              <select className={input} value={workGroup} onChange={(e) => setWorkGroup(e.target.value)}>
                <option value="">—</option>
                {subgroupOptions.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            {taskType === "material_order" && (
              <>
                <div>
                  <label className={label}>วัสดุจาก BOQ (หมวดย่อยที่เลือก)</label>
                  <select
                    className={input}
                    value={boqItemName}
                    onChange={(e) => {
                      const name = e.target.value;
                      setBoqItemName(name);
                      const found = boqMats.find((m) => m.name === name);
                      if (found) {
                        setBoqQtyPlanned(String(found.qty));
                        if (!title.trim()) setTitle(`สั่ง ${found.name}`);
                      }
                    }}
                  >
                    <option value="">— เลือกรายการ BOQ —</option>
                    {boqMats.map((m) => (
                      <option key={m.name + m.unit} value={m.name}>
                        {m.name} ({m.unit || "หน่วย"})
                      </option>
                    ))}
                  </select>
                  {boqQtyPlanned && (
                    <p className="text-[10px] text-slate-500 mt-1">
                      ปริมาณใน BOQ (อ้างอิง):{" "}
                      <span className="text-slate-400">{boqQtyPlanned}</span>
                      {" "}— กรอกจำนวนสั่งจริงด้านล่าง
                    </p>
                  )}
                  {boqMats.length === 0 && (
                    <p className="text-[10px] text-amber-200/90 mt-1">
                      ไม่พบวัสดุจาก BOQ ในหมวดนี้ — เลือกหมวดย่อยหรือพิมพ์ชื่อเองในชื่องาน
                    </p>
                  )}
                </div>
                <div>
                  <label className={label}>จำนวนสั่งจริง *</label>
                  <input
                    className={input}
                    type="number"
                    value={qtyActual}
                    onChange={(e) => setQtyActual(e.target.value)}
                    placeholder="กรอกจำนวนที่สั่งจริง"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>Tag BOQ (เทียบต้นทุน)</label>
                  <select
                    className={input}
                    value={taskBoqTag}
                    onChange={(e) => setTaskBoqTag(e.target.value)}
                  >
                    <option value="">— ใช้ชื่อวัสดุเป็น tag —</option>
                    {boqMats.map((m) => (
                      <option key={"tag-" + m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    เมื่อรับของเข้าสมุด จะสะสมปริมาณ×ราคาเข้า tag นี้โดยอัตโนมัติ
                  </p>
                </div>
                <div>
                  <label className={label}>สถานะสั่งซื้อ/จอง</label>
                  <select className={input} value={orderStatus} onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}>
                    {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>หมายเหตุจำนวน</label>
                  <input className={input} value={quantityNote} onChange={(e) => setQuantityNote(e.target.value)} placeholder="เช่น 20 คิว / หมายเหตุรถ" />
                </div>
              </>
            )}
            {false && taskType === "transfer" && (
              <>
                <div>
                  <label className={label}>ประเภท</label>
                  <select className={input} value={transferKind} onChange={(e) => setTransferKind(e.target.value as TransferKind)}>
                    {(Object.keys(TRANSFER_KIND_LABEL) as TransferKind[]).map((k) => (
                      <option key={k} value={k}>{TRANSFER_KIND_LABEL[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>วัสดุ / เครื่องมือ</label>
                  <select className={input} value={assetKind} onChange={(e) => setAssetKind(e.target.value as AssetKind)}>
                    {(Object.keys(ASSET_KIND_LABEL) as AssetKind[]).map((k) => (
                      <option key={k} value={k}>{ASSET_KIND_LABEL[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>รายการในสต็อกหน้างาน</label>
                  <select
                    className={input}
                    value={boqItemName}
                    onChange={(e) => {
                      setBoqItemName(e.target.value);
                      const s = stock.find((x) => x.item_name === e.target.value && x.asset_kind === assetKind);
                      if (s) setBoqQtyPlanned(String(s.qty_on_hand));
                      if (!title.trim()) setTitle(`${TRANSFER_KIND_LABEL[transferKind]} ${e.target.value}`);
                    }}
                  >
                    <option value="">— เลือกจากคงเหลือ —</option>
                    {stock
                      .filter((s) => s.asset_kind === assetKind)
                      .map((s) => (
                        <option key={s.id} value={s.item_name}>
                          {s.item_name} (เหลือ {s.qty_on_hand}{s.unit ? ` ${s.unit}` : ""})
                        </option>
                      ))}
                  </select>
                  {boqQtyPlanned && (
                    <p className="text-[10px] text-slate-500 mt-1">คงเหลือ: {boqQtyPlanned}</p>
                  )}
                </div>
                <div>
                  <label className={label}>จำนวน</label>
                  <input className={input} type="number" value={qtyActual} onChange={(e) => setQtyActual(e.target.value)} />
                </div>
                <div>
                  <label className={label}>ไปยังโปรเจกต์</label>
                  <select className={input} value={targetProjectId} onChange={(e) => setTargetProjectId(e.target.value)}>
                    <option value="">— เลือกโปรเจกต์ปลายทาง —</option>
                    {projectsList.map((pr) => (
                      <option key={pr.id} value={pr.id}>{pr.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>สถานะ</label>
                  <select className={input} value={orderStatus} onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}>
                    {TRANSFER_STATUS_BY_KIND[transferKind].map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
            <div>
              <label className={label}>วันเริ่มงาน</label>
              <input className={input} type="date" value={plannedStart} onChange={(e) => setPlannedStart(e.target.value)} />
            </div>
            <div>
              <label className={label}>วันกำหนดเสร็จ / วันจัดส่ง</label>
              <input className={input} type="date" value={plannedEnd} onChange={(e) => setPlannedEnd(e.target.value)} />
            </div>
            <div>
              <label className={label}>เวลา (เช่น 09:00)</label>
              <input className={input} value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} placeholder="09:00" />
            </div>
            <div>
              <label className={label}>% (งานทั่วไป)</label>
              <input className={input} type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} disabled={taskType === "work_plan" || taskType === "inspection"} />
            </div>
            <div>
              <label className={label}>คนสั่งงาน</label>
              <select className={input} value={orderMemberId} onChange={(e) => setOrderMemberId(e.target.value)}>
                <option value="">—</option>
                {crewActive.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>ผู้รับผิดชอบ</label>
              <select className={input} value={assigneeMemberId} onChange={(e) => setAssigneeMemberId(e.target.value)}>
                <option value="">—</option>
                {crewActive.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.role})</option>
                ))}
              </select>
            </div>
            {(taskType === "work_plan" || taskType === "inspection") && (
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={label}>
                  รายการขั้น / จุดตรวจ (บรรทัดละ 1 ข้อ) — ติ๊กครบ = 100%
                </label>
                <textarea
                  className={`${input} min-h-[100px]`}
                  value={itemLines}
                  onChange={(e) => setItemLines(e.target.value)}
                  placeholder={"ขั้น 1 ผูกเหล็ก\nขั้น 2 ตั้งแบบ\nขั้น 3 เทปูน"}
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className={label}>หมายเหตุ</label>
              <input className={input} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-2">
              <button type="button" className={btn} onClick={() => void saveTask()}>
                {editingId ? "บันทึกการแก้ไข" : "เพิ่มงาน"}
              </button>
              {editingId && (
                <button type="button" className={btnGhost} onClick={resetTaskForm}>ยกเลิก</button>
              )}
            </div>
          </div>

          <div className="sticky top-0 z-10 -mx-1 mb-3 space-y-2 rounded-2xl border border-white/10 bg-slate-950/95 p-3 backdrop-blur">
            <div className="flex flex-wrap gap-2 items-center">
              <input
                className="min-w-[180px] flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-slate-500"
                placeholder="ค้นหางาน ชื่อ / หมวด / ผู้รับ..."
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
              />
              <div className="flex rounded-xl border border-white/10 overflow-hidden text-xs">
                <button
                  type="button"
                  className={`px-3 py-2 ${taskDensity === "compact" ? "bg-white text-slate-900" : "text-slate-400 hover:bg-white/5"}`}
                  onClick={() => setTaskDensity("compact")}
                >
                  กะทัดรัด
                </button>
                <button
                  type="button"
                  className={`px-3 py-2 ${taskDensity === "full" ? "bg-white text-slate-900" : "text-slate-400 hover:bg-white/5"}`}
                  onClick={() => setTaskDensity("full")}
                >
                  เต็ม
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 items-center text-xs">
              <label className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 cursor-pointer">
                <input type="checkbox" checked={fMyTasksOnly} onChange={(e) => setFMyTasksOnly(e.target.checked)} />
                งานของฉัน
              </label>
              <select
                className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1"
                value={fTaskType}
                onChange={(e) => setFTaskType(e.target.value)}
              >
                <option value="">ทุกประเภทงาน</option>
                <option value="normal">งานทั่วไป</option>
                <option value="work_plan">แผนทำงานเป็นขั้น</option>
                <option value="inspection">แผนตรวจงาน</option>
                <option value="material_order">สั่งซื้อ/สั่งจอง</option>
                <option value="transfer">ยืม/คืน/เคลื่อนย้าย</option>
              </select>
              <span className="text-slate-500 ml-auto">
                {filtered.length} งาน
                {taskSearch.trim() ? " · กรองจากค้นหา" : ""}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {taskGroups.map((group) => {
              const collapsed = !!collapsedTaskGroups[group.key];
              return (
                <div key={group.key} className="space-y-2">
                  <button
                    type="button"
                    className={`flex w-full items-center justify-between rounded-xl border bg-black/30 px-3 py-2 text-left text-xs font-medium ${group.tone}`}
                    onClick={() =>
                      setCollapsedTaskGroups((prev) => ({
                        ...prev,
                        [group.key]: !prev[group.key],
                      }))
                    }
                  >
                    <span>
                      {collapsed ? "▶" : "▼"} {group.label}
                      <span className="ml-2 tabular-nums opacity-80">
                        ({group.items.length})
                      </span>
                    </span>
                    <span className="text-[10px] opacity-60">
                      {collapsed ? "ขยาย" : "พับกลุ่ม"}
                    </span>
                  </button>
                  {!collapsed && (
          <ul className="space-y-2">
            {group.items.map((t) => {
              const overdue = isTaskOverdue(t);
              const list = itemsByTask.get(t.id) || [];
              const open = expandTaskId === t.id;
              const showDetail = taskDensity === "full" || open;
              const awaitRecv =
                t.order_status !== "received" &&
                ((t.note || "").includes("ของถึงไซต์แล้ว รอรับของ") ||
                  ((t.note || "").includes("รอรับของ") &&
                    !(t.note || "").includes("รับของแล้ว")));
              const dueSoon =
                !overdue &&
                t.planned_end &&
                t.status !== "done" &&
                (() => {
                  const d = new Date(t.planned_end + "T00:00:00");
                  const now = new Date();
                  now.setHours(0, 0, 0, 0);
                  const diff = (d.getTime() - now.getTime()) / 86400000;
                  return diff >= 0 && diff <= 2;
                })();
              return (
                <li
                  key={t.id}
                  className={`rounded-2xl border text-sm overflow-hidden ${
                    overdue
                      ? "border-red-500/50 bg-red-500/5 border-l-4 border-l-red-500"
                      : awaitRecv
                        ? "border-orange-500/40 bg-orange-500/5 border-l-4 border-l-orange-500"
                        : dueSoon
                          ? "border-amber-500/40 bg-amber-500/5 border-l-4 border-l-amber-400"
                          : "border-white/10"
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left hover:bg-white/[0.03]"
                    onClick={() =>
                      setExpandTaskId(open ? null : t.id)
                    }
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-medium flex flex-wrap gap-1.5 items-center">
                        <span className="text-slate-200">{t.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10">{t.work_category}</span>
                        {t.work_group && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200">{t.work_group}</span>
                        )}
                        {(t as { milestone_id?: string }).milestone_id && (
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200">
                            งวด: {milestones.find((m) => m.id === (t as { milestone_id?: string }).milestone_id)?.name || "ระบุแล้ว"}
                          </span>
                        )}
                        {t.task_type && t.task_type !== "normal" && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200">
                            {TASK_TYPE_LABEL[t.task_type as TaskType] || t.task_type}
                          </span>
                        )}
                        {t.order_status && (
                          <span
                            className={
                              t.order_status !== "received" &&
                              (t.note || "").includes("ของถึงไซต์แล้ว รอรับของ")
                                ? "ml-1 rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-semibold text-white animate-pulse"
                                : t.order_status === "received"
                                  ? "ml-1 rounded bg-emerald-600/80 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                  : "ml-1 rounded bg-slate-700/80 px-1.5 py-0.5 text-[10px] text-slate-200"
                            }
                          >
                            {t.order_status === "received"
                              ? "รับของแล้ว"
                              : t.order_status !== "received" &&
                                  (t.note || "").includes("ของถึงไซต์แล้ว รอรับของ")
                                ? "🟠 ของถึงแล้ว · รอรับของ"
                                : ORDER_STATUS_LABEL[t.order_status] || t.order_status}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {pct(t.percent)}
                        {(t as { submitted_by_name?: string }).submitted_by_name
                          ? ` · ส่งโดย ${(t as { submitted_by_name?: string }).submitted_by_name}`
                          : (t as { submitted_by_email?: string }).submitted_by_email
                            ? ` · ส่งโดย ${(t as { submitted_by_email?: string }).submitted_by_email}`
                            : ""}
                        {(t as { submitted_at?: string }).submitted_at
                          ? ` · ${new Date(String((t as { submitted_at?: string }).submitted_at)).toLocaleString("th-TH")}`
                          : ""}
                        {t.quantity_note ? ` · ${t.quantity_note}` : ""}
                        {t.planned_start ? ` · เริ่ม ${t.planned_start}` : ""}
                        {t.planned_end ? ` · กำหนด ${t.planned_end}` : ""}
                        {t.scheduled_time ? ` ${t.scheduled_time}` : ""}
                        {t.assignee_name ? ` · รับ ${t.assignee_name}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs tabular-nums text-slate-400">
                        {t.percent ?? 0}%
                      </span>
                      <span className="text-slate-500 text-xs">
                        {showDetail ? "▾" : "▸"}
                      </span>
                    </div>
                  </button>
                  {showDetail && (
                  <div className="space-y-2 border-t border-white/5 px-3 pb-3 pt-2">
                    {taskAttachments.filter((a) => a.task_id === t.id).length > 0 && (
                      <div className="flex flex-wrap gap-2 px-1 pb-1">
                        {taskAttachments
                          .filter((a) => a.task_id === t.id)
                          .map((a) => (
                            <a
                              key={a.id}
                              href={a.file_url}
                              target="_blank"
                              rel="noreferrer"
                              download
                              className="block"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={a.file_url}
                                alt={a.file_name || "รูปส่งงาน"}
                                className="h-16 w-16 rounded-lg object-cover border border-white/15"
                              />
                            </a>
                          ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {(t.task_type === "normal" ||
                        t.task_type === "work_plan" ||
                        t.task_type === "inspection") &&
                        t.status !== "done" && (
                          <label className="text-[10px] px-2 py-1 rounded-lg border border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/10 cursor-pointer inline-flex items-center gap-1">
                            ส่งงาน + รูป
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                void (async () => {
                                  const note =
                                    prompt("หมายเหตุส่งงาน (ถ้ามี)", "") ?? "";
                                  const supabase = createClient();
                                  const {
                                    data: { user },
                                  } = await supabase.auth.getUser();
                                  let displayName = user?.email || "";
                                  if (user?.id) {
                                    const { data: prof } = await supabase
                                      .from("profiles")
                                      .select("full_name, email")
                                      .eq("id", user.id)
                                      .maybeSingle();
                                    displayName =
                                      (prof as { full_name?: string } | null)
                                        ?.full_name ||
                                      user.email ||
                                      "";
                                  }
                                  let photoUrl: string | null = null;
                                  if (file) {
                                    try {
                                      const up = await uploadSitePhoto({
                                        projectId,
                                        file,
                                        folder: "task-submit",
                                      });
                                      photoUrl = up.url;
                                    } catch (err: unknown) {
                                      setMsg(
                                        err instanceof Error
                                          ? err.message
                                          : "อัปโหลดรูปไม่สำเร็จ"
                                      );
                                      return;
                                    }
                                  }
                                  const { error } = await supabase
                                    .from("project_tasks")
                                    .update({
                                      status: "done",
                                      percent: 100,
                                      submitted_at: new Date().toISOString(),
                                      submitted_by: user?.id || null,
                                      submitted_by_email: user?.email || null,
                                      submitted_by_name: displayName || null,
                                      submit_note: note || null,
                                      actual_end: new Date()
                                        .toISOString()
                                        .slice(0, 10),
                                      updated_at: new Date().toISOString(),
                                    })
                                    .eq("id", t.id);
                                  if (error) {
                                    setMsg(error.message);
                                    return;
                                  }
                                  if (photoUrl) {
                                    await supabase
                                      .from("project_task_attachments")
                                      .insert({
                                        task_id: t.id,
                                        file_url: photoUrl,
                                        file_name: file?.name || "submit",
                                        uploaded_by: user?.id || null,
                                        uploaded_by_email: user?.email || null,
                                      });
                                  }
                                  setMsg(`ส่งงาน「${t.title}」แล้ว โดย ${displayName}`);
                                  await reload();
                                })();
                              }}
                            />
                          </label>
                        )}
                      {t.task_type === "material_order" &&
                        (["planned", "confirmed", "delivering", "received"] as OrderStatus[]).map((s) => {
                          const awaitRecv =
                            t.order_status !== "received" &&
                            ((t.note || "").includes("ของถึงไซต์แล้ว รอรับของ") ||
                              ((t.note || "").includes("รอรับของ") &&
                                !(t.note || "").includes("รับของแล้ว")));
                          const isDeliveringHighlight =
                            s === "delivering" &&
                            (t.order_status === "delivering" || awaitRecv);
                          const isActive = t.order_status === s;
                          return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => void setOrderStatusQuick(t, s)}
                            className={`text-[10px] px-2 py-1 rounded-lg border ${
                              s === "received" && awaitRecv && t.order_status !== "received"
                                ? "border-orange-400/50 text-orange-200/80 border-dashed"
                                : isDeliveringHighlight
                                  ? "border-orange-500 bg-orange-600/30 text-orange-100 font-semibold ring-1 ring-orange-400/40"
                                  : isActive
                                    ? "border-amber-500 text-amber-100"
                                    : "border-white/10 text-slate-400"
                            }`}
                            title={
                              s === "delivering" && awaitRecv
                                ? "ของถึงไซต์แล้ว — รอกดรับของเมื่อตรวจนับครบ"
                                : s === "received" && awaitRecv
                                  ? "กดเมื่อตรวจรับของจริงเท่านั้น"
                                  : undefined
                            }
                          >
                            {s === "delivering" && awaitRecv && t.order_status !== "received"
                              ? "🟠 ของถึงแล้ว · รอรับของ"
                              : ORDER_STATUS_LABEL[s]}
                          </button>
                          );
                        })}
                      {t.task_type === "transfer" &&
                        TRANSFER_STATUS_BY_KIND[
                          ((t as ProjectTask & { transfer_kind?: TransferKind }).transfer_kind as TransferKind) || "move"
                        ].map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => void setOrderStatusQuick(t, s.key as OrderStatus)}
                            className={`text-[10px] px-2 py-1 rounded-lg border ${
                              t.order_status === s.key ? "border-amber-500 text-amber-100" : "border-white/10 text-slate-400"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      {(t.task_type === "material_order" || t.task_type === "transfer") && (
                        <label className="text-[10px] px-2 py-1 rounded-lg border border-sky-500/40 text-sky-200 cursor-pointer">
                          แนบรูป
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f)
                                void addEvidenceFromFile(
                                  t.id,
                                  t.order_status || "update",
                                  f
                                );
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                      {(t.task_type === "work_plan" || t.task_type === "inspection" || list.length > 0) && (
                        <button
                          type="button"
                          className="text-[10px] px-2 py-1 rounded-lg border border-white/20 text-slate-300"
                          onClick={() => setExpandTaskId(open ? null : t.id)}
                        >
                          {open ? "ซ่อนขั้น" : `รายการ (${list.filter((i) => i.is_done).length}/${list.length})`}
                        </button>
                      )}
                      {t.title.startsWith("วัสดุปฏิเสธ") && t.status !== "done" && (
                        <button
                          type="button"
                          className="text-[10px] px-2 py-1 rounded-lg border border-emerald-500/40 text-emerald-200"
                          onClick={() =>
                            void (async () => {
                              const supabase = createClient();
                              const { error } = await supabase
                                .from("project_tasks")
                                .update({
                                  status: "done",
                                  percent: 100,
                                  actual_end: new Date()
                                    .toISOString()
                                    .slice(0, 10),
                                  note:
                                    (t.note || "") +
                                    " · ดำเนินการสำเร็จแล้ว",
                                  updated_at: new Date().toISOString(),
                                })
                                .eq("id", t.id);
                              if (error) setMsg(error.message);
                              else {
                                setMsg("ปิดงานปฏิเสธแล้ว (100%)");
                                await reload();
                              }
                            })()
                          }
                        >
                          ดำเนินการสำเร็จ
                        </button>
                      )}
                      <button type="button" onClick={() => startEdit(t)} className="text-[10px] px-2 py-1 rounded-lg border border-white/20 text-slate-300">
                        แก้
                      </button>
                      <button type="button" onClick={() => void deleteTask(t.id)} className="text-[10px] px-2 py-1 rounded-lg border border-red-500/40 text-red-300">
                        ลบ
                      </button>
                    </div>
                  {/* รูปหลักฐานที่แนบกับงาน */}
                  {evidence.filter((ev) => ev.task_id === t.id).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 border-t border-white/5 pt-2">
                      {evidence
                        .filter((ev) => ev.task_id === t.id)
                        .map((ev) => (
                          <div
                            key={ev.id}
                            className="relative rounded-lg border border-white/10 overflow-hidden"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ev.photo_url}
                              alt={ev.caption || ev.status_label || "หลักฐาน"}
                              className="h-20 w-28 object-cover"
                            />
                            <div className="flex justify-between gap-1 px-1 py-0.5 text-[9px] text-slate-500">
                              <span>{ev.status_label || "รูป"}</span>
                              <a
                                href={ev.photo_url}
                                download={`task-${t.id.slice(0, 6)}-${ev.id.slice(0, 6)}.jpg`}
                                className="text-sky-300 hover:underline"
                              >
                                โหลด
                              </a>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                  {/* ตรวจรับทีละรายการ — สั่งซื้อหลายรายการ */}
                  {t.task_type === "material_order" &&
                    Array.isArray(
                      (t as ProjectTask & { order_lines?: OrderLine[] }).order_lines
                    ) &&
                    ((t as ProjectTask & { order_lines?: OrderLine[] }).order_lines || [])
                      .length > 0 && (
                      <ul className="mt-2 space-y-1.5 border-t border-white/5 pt-2 text-xs">
                        <li className="text-[10px] text-slate-500">
                          ตรวจรับทีละรายการ — รับเข้าสต็อกเฉพาะที่「รับ」 · ปฏิเสธจะสร้างการ์ดงานประวัติ
                        </li>
                        {(
                          (t as ProjectTask & { order_lines?: OrderLine[] })
                            .order_lines || []
                        ).map((ln, idx) => (
                          <li
                            key={idx}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 px-2 py-1.5"
                          >
                            <span className="flex-1 min-w-[8rem]">
                              {ln.name} × {ln.qty}
                              {ln.unit ? ` ${ln.unit}` : ""}
                              {ln.line_status === "accepted" && (
                                <span className="ml-1 text-emerald-300">· รับ</span>
                              )}
                              {ln.line_status === "rejected" && (
                                <span className="ml-1 text-red-300">
                                  · ปฏิเสธ
                                  {ln.reject_disposition
                                    ? ` (${
                                        ln.reject_disposition === "office"
                                          ? "เก็บออฟฟิศ"
                                          : ln.reject_disposition === "destroy"
                                            ? "ทำลาย"
                                            : "ส่งคืน"
                                      })`
                                    : ""}
                                </span>
                              )}
                            </span>
                            {t.order_status !== "received" && (
                              <>
                                <button
                                  type="button"
                                  className="text-[10px] px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-200"
                                  onClick={() =>
                                    void setOrderLineStatus(t, idx, "accepted")
                                  }
                                >
                                  รับทั้งหมด
                                </button>
                                <button
                                  type="button"
                                  className="text-[10px] px-2 py-0.5 rounded border border-red-500/40 text-red-200"
                                  onClick={() => {
                                    setRejectQty(String(ln.qty));
                                    setRejectReason("");
                                    setRejectDisp("return_supplier");
                                    setRejectUi({
                                      taskId: t.id,
                                      lineIndex: idx,
                                      name: ln.name,
                                      maxQty: Number(ln.qty) || 0,
                                      unit: ln.unit,
                                    });
                                  }}
                                >
                                  ปฏิเสธ / บางส่วน
                                </button>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  {open && (
                    <ul className="mt-2 space-y-1 border-t border-white/5 pt-2">
                      {list.map((it) => (
                        <li key={it.id} className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="flex items-center gap-2 flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={it.is_done}
                              onChange={() => void toggleItem(it)}
                            />
                            <span className={it.is_done ? "line-through text-slate-500" : ""}>
                              {it.title}
                              {it.is_done && (
                                <span className="block text-[10px] text-emerald-400/90 no-underline font-normal">
                                  ✓ {(it as { done_by_name?: string }).done_by_name ||
                                    (it as { done_by_email?: string }).done_by_email ||
                                    "—"}
                                  {(it as { done_at?: string }).done_at
                                    ? ` · ${new Date(String((it as { done_at?: string }).done_at)).toLocaleString("th-TH")}`
                                    : ""}
                                </span>
                              )}
                            </span>
                          </label>
                          <button type="button" className="text-[10px] text-sky-300" onClick={() => void attachItemPhoto(it)}>
                            {it.photo_url ? "มีรูป" : "แนบรูป"}
                          </button>
                          {it.photo_url && (
                            <a href={it.photo_url} target="_blank" rel="noreferrer" className="text-[10px] text-slate-400 underline">
                              เปิด
                            </a>
                          )}
                        </li>
                      ))}
                      {list.length === 0 && (
                        <li className="text-[11px] text-slate-500">ยังไม่มีรายการย่อย — กดแก้ แล้วใส่บรรทัดขั้น</li>
                      )}
                    </ul>
                  )}
                  </div>
                  )}
                </li>
              );
            })}
          </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "people" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 p-4 space-y-3">
            <div className="text-sm font-medium">บทบาท (เพิ่ม/แก้/ลบได้)</div>
            <div className="flex flex-wrap gap-2">
              <input className={`${input} max-w-xs`} placeholder="ชื่อบทบาทใหม่" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} />
              <button type="button" className={btn} onClick={() => void addRole()}>เพิ่มบทบาท</button>
            </div>
            <ul className="space-y-1">
              {rolesActive.map((r) => (
                <li key={r.id} className="flex justify-between text-sm border border-white/5 rounded-xl px-3 py-2">
                  <span>{r.name}</span>
                  <span className="flex gap-2 text-[10px]">
                    <button type="button" className="text-slate-300" onClick={() => void renameRole(r)}>แก้ชื่อ</button>
                    <button type="button" className="text-red-300" onClick={() => void removeRole(r)}>ลบ</button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-4 gap-2">
            <div className="sm:col-span-2">
              <label className={label}>ชื่อ *</label>
              <input className={input} value={cName} onChange={(e) => setCName(e.target.value)} />
            </div>
            <div>
              <label className={label}>บทบาท</label>
              <select className={input} value={cRole} onChange={(e) => setCRole(e.target.value)}>
                {rolesActive.map((r) => (
                  <option key={r.id} value={r.name}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>เบอร์</label>
              <input className={input} value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
            </div>
            <div className="sm:col-span-4">
              <button type="button" className={btn} onClick={() => void saveCrew()}>เพิ่มคน</button>
            </div>
          </div>
          <ul className="space-y-2">
            {crew.map((m) => (
              <li key={m.id} className={`rounded-2xl border border-white/10 p-3 flex justify-between text-sm ${m.is_active ? "" : "opacity-50"}`}>
                <div>
                  <div className="font-medium">{m.name}</div>
                  <div className="text-xs text-slate-500">{m.role}{m.phone ? ` · ${m.phone}` : ""}</div>
                </div>
                <div className="flex items-center gap-2">
                  {moneyAdmin ? (
                    <>
                      <input
                        className={`${input} w-24 text-right`}
                        type="number"
                        min={0}
                        title="ค่าแรง/วัน — เฉพาะ Admin"
                        defaultValue={Number(m.daily_wage) || 0}
                        onBlur={(e) => {
                          const v = Number(e.target.value) || 0;
                          void updateMemberWage(m.id, v).then(() => reload());
                        }}
                      />
                      <span className="text-[10px] text-slate-500">บาท/วัน</span>
                    </>
                  ) : (
                    <span className="text-[10px] text-slate-500">ค่าแรง — เฉพาะแอดมิน</span>
                  )}
                  {moneyAdmin && (
                    <button type="button" className="text-[10px] text-slate-300" onClick={() => void toggleCrew(m)}>
                      {m.is_active ? "ปิดใช้" : "เปิดใช้"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* P4 เข้างาน / ค่าแรง */}
          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-sky-100">เข้างาน / ค่าแรง (P4)</div>
                <p className="text-[11px] text-slate-500">
                  พนักงานใช้หน้า <a className="text-sky-300 underline" href="/attendance">/attendance</a>
                  {" "}· จัดการรายชื่อ/ผูกอีเมล/เปิดสิทธิ์โปรเจกต์ที่หน้าแรก (Admin) · ไม่ใช้ปุ่มผูกบัญชีแอดมินที่นี่
                </p>
                {moneyAdmin && (
                  <button
                    type="button"
                    className="mt-2 text-[11px] text-sky-300 underline"
                    onClick={() => {
                      void ensureDailyQr(projectId)
                        .then((q) => {
                          const u = `${window.location.origin}/attendance?qr=${encodeURIComponent(q.token)}`;
                          void navigator.clipboard.writeText(u).catch(() => undefined);
                          setMsg(`คัดลอกลิงก์เข้างานวันนี้แล้ว (เปิดในมือถือได้): ${u}`);
                        })
                        .catch((e: unknown) => {
                          const m = e instanceof Error ? e.message : "สร้าง QR ไม่สำเร็จ";
                          setMsg(
                            m.includes("project_attendance_qr") || m.includes("schema")
                              ? "ยังไม่มีตาราง QR — รัน sql/phase-site-04d-tasks-attendance.sql ก่อน"
                              : m
                          );
                        });
                    }}
                  >
                    สร้าง/คัดลอก QR เข้างานวันนี้
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 items-end">
                <div>
                  <label className={label}>จาก</label>
                  <input className={input} type="date" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)} />
                </div>
                <div>
                  <label className={label}>ถึง</label>
                  <input className={input} type="date" value={timeTo} onChange={(e) => setTimeTo(e.target.value)} />
                </div>
                <button type="button" className={btnGhost} onClick={() => void loadTimeEntries()}>
                  โหลดช่วง
                </button>
              </div>
            </div>

            {/* ลาเป็นช่วง */}
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-2">
              <div className="text-xs font-medium text-amber-100">คำขอลา (ช่วงวัน)</div>
              <div className="grid sm:grid-cols-6 gap-2 items-end">
                <div className="sm:col-span-2">
                  <label className={label}>คน</label>
                  <select className={input} value={leaveMemberId} onChange={(e) => setLeaveMemberId(e.target.value)}>
                    <option value="">— เลือก —</option>
                    {crewActive.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label}>จาก</label>
                  <input className={input} type="date" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} />
                </div>
                <div>
                  <label className={label}>ถึง</label>
                  <input className={input} type="date" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} />
                </div>
                <div>
                  <label className={label}>ประเภท</label>
                  <select className={input} value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)}>
                    {(Object.keys(LEAVE_TYPE_LABEL) as LeaveType[]).map((k) => (
                      <option key={k} value={k}>{LEAVE_TYPE_LABEL[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <button
                    type="button"
                    className={btn}
                    onClick={() => {
                      if (!leaveMemberId) {
                        setMsg("เลือกคนก่อน");
                        return;
                      }
                      void createLeaveRequest({
                        projectId,
                        memberId: leaveMemberId,
                        dateFrom: leaveFrom,
                        dateTo: leaveTo,
                        leaveType,
                        reason: leaveReason,
                      })
                        .then(() => {
                          setMsg("ส่งคำขอลาแล้ว");
                          setLeaveReason("");
                          return loadTimeEntries();
                        })
                        .catch((err: unknown) =>
                          setMsg(err instanceof Error ? err.message : "ส่งลาไม่สำเร็จ")
                        );
                    }}
                  >
                    ส่งคำขอ
                  </button>
                </div>
                <div className="sm:col-span-6">
                  <label className={label}>เหตุผล</label>
                  <input className={input} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="ระบุได้" />
                </div>
              </div>
              <ul className="text-[11px] space-y-1 max-h-36 overflow-y-auto">
                {leaveReqs.slice(0, 15).map((lr) => (
                  <li key={lr.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 py-1.5">
                    <div>
                      <span className="font-medium text-slate-200">{lr.member_name}</span>
                      <span className="text-slate-500"> · {lr.date_from} → {lr.date_to}</span>
                      <span className="text-slate-500"> · {LEAVE_TYPE_LABEL[lr.leave_type]}</span>
                      <span className={`ml-1 ${lr.status === "approved" ? "text-emerald-400" : lr.status === "pending" ? "text-amber-300" : "text-slate-400"}`}>
                        {LEAVE_STATUS_LABEL[lr.status]}
                      </span>
                      {lr.reason ? <div className="text-slate-500">{lr.reason}</div> : null}
                    </div>
                    {lr.status === "pending" && moneyAdmin && (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() =>
                            void reviewLeaveRequest({ id: lr.id, status: "approved", asAdmin: true })
                              .then(() => {
                                setMsg("อนุมัติลาแล้ว · บันทึกเข้างานเป็นลา");
                                return loadTimeEntries();
                              })
                              .catch((err: unknown) =>
                                setMsg(err instanceof Error ? err.message : "อนุมัติไม่สำเร็จ")
                              )
                          }
                        >
                          อนุมัติ
                        </button>
                        <button
                          type="button"
                          className="text-[10px] text-rose-300"
                          onClick={() =>
                            void reviewLeaveRequest({ id: lr.id, status: "rejected", asAdmin: true })
                              .then(() => loadTimeEntries())
                              .catch((err: unknown) =>
                                setMsg(err instanceof Error ? err.message : "ไม่อนุมัติไม่สำเร็จ")
                              )
                          }
                        >
                          ไม่อนุมัติ
                        </button>
                      </div>
                    )}
                    {lr.status === "pending" && !moneyAdmin && (
                      <span className="text-[10px] text-slate-500">รอแอดมินอนุมัติ</span>
                    )}
                  </li>
                ))}
                {leaveReqs.length === 0 && (
                  <li className="text-slate-500">ยังไม่มีคำขอลา</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-white/10 p-3 space-y-2">
              <div className="text-xs text-slate-400">
                เข้า–ออกงาน · เวลาล็อกตอนกด · แก้เวลา/ลบได้เฉพาะ Admin · ผูกงานพนักงานเลือกเองได้
              </div>
              <div className="flex flex-wrap gap-2 items-end">
                <div>
                  <label className={label}>วันที่{moneyAdmin ? "" : " (วันนี้)"}</label>
                  <input
                    className={input}
                    type="date"
                    value={timeDate}
                    disabled={!moneyAdmin}
                    onChange={(e) => setTimeDate(e.target.value)}
                  />
                </div>
                <div className="min-w-[14rem] flex-1">
                  <label className={label}>
                    ผูกงานหน้างาน (To-do){moneyAdmin ? " — ค่าเริ่มเมื่อบันทึก" : " — เลือกก่อนกดเข้างาน"}
                  </label>
                  <select className={input} value={timeTaskId} onChange={(e) => setTimeTaskId(e.target.value)}>
                    <option value="">— ไม่ผูก —</option>
                    {tasks
                      .filter((t) => t.status !== "done" && t.status !== "cancelled")
                      .slice(0, 80)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] text-slate-500 border-b border-white/10">
                      <th className="p-1.5">ชื่อ</th>
                      <th className="p-1.5">เข้า</th>
                      <th className="p-1.5">ออก</th>
                      <th className="p-1.5 min-w-[9rem]">งานที่ผูก</th>
                      {moneyAdmin && <th className="p-1.5">สถานะ</th>}
                      {moneyAdmin && <th className="p-1.5 text-right">ค่าแรง</th>}
                      <th className="p-1.5">การทำงาน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {crewActive.map((m) => {
                      const existing = timeEntries.find(
                        (t) => t.member_id === m.id && t.work_date === timeDate
                      );
                      return (
                        <tr key={m.id} className="border-b border-white/5">
                          <td className="p-1.5">{m.name}</td>
                          <td className="p-1.5 tabular-nums text-slate-300">
                            {moneyAdmin ? (
                              <input
                                className={input}
                                type="time"
                                defaultValue={existing?.check_in || ""}
                                id={`in-${m.id}`}
                              />
                            ) : (
                              existing?.check_in || "—"
                            )}
                          </td>
                          <td className="p-1.5 tabular-nums text-slate-300">
                            {moneyAdmin ? (
                              <input
                                className={input}
                                type="time"
                                defaultValue={existing?.check_out || ""}
                                id={`out-${m.id}`}
                              />
                            ) : (
                              existing?.check_out || "—"
                            )}
                          </td>
                          <td className="p-1.5">
                            <div className="flex flex-col gap-1 min-w-[10rem]">
                              <select
                                className={input}
                                id={`task-${m.id}`}
                                defaultValue={existing?.task_id || timeTaskId || ""}
                                key={`${m.id}-${existing?.task_id || ""}-${timeDate}`}
                              >
                                <option value="">— ไม่ผูก —</option>
                                {tasks
                                  .filter((t) => t.status !== "done" && t.status !== "cancelled")
                                  .slice(0, 80)
                                  .map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.title}
                                    </option>
                                  ))}
                              </select>
                              {existing?.id && (
                                <button
                                  type="button"
                                  className="text-[10px] text-sky-300 hover:underline text-left"
                                  onClick={() => {
                                    const tid =
                                      (document.getElementById(`task-${m.id}`) as HTMLSelectElement)
                                        ?.value || "";
                                    void linkTimeEntryTask({
                                      projectId,
                                      memberId: m.id,
                                      workDate: timeDate,
                                      taskId: tid || null,
                                    })
                                      .then(() => {
                                        setMsg(`ผูกงานให้ ${m.name} แล้ว`);
                                        return loadTimeEntries();
                                      })
                                      .catch((err: unknown) =>
                                        setMsg(err instanceof Error ? err.message : "ผูกงานไม่สำเร็จ")
                                      );
                                  }}
                                >
                                  บันทึกงานที่ผูก
                                </button>
                              )}
                              {!existing?.id && (
                                <span className="text-[10px] text-slate-500">กดเข้างานก่อน หรืเลือกงานแล้วเข้างาน</span>
                              )}
                            </div>
                          </td>
                          {moneyAdmin && (
                            <td className="p-1.5">
                              <select
                                className={input}
                                defaultValue={existing?.status || "present"}
                                id={`st-${m.id}`}
                              >
                                {(Object.keys(TIME_STATUS_LABEL) as TimeStatus[]).map((k) => (
                                  <option key={k} value={k}>{TIME_STATUS_LABEL[k]}</option>
                                ))}
                              </select>
                            </td>
                          )}
                          {moneyAdmin && (
                            <td className="p-1.5 text-right tabular-nums text-emerald-300">
                              {existing
                                ? existing.amount.toLocaleString("th-TH")
                                : (Number(m.daily_wage) || 0).toLocaleString("th-TH")}
                            </td>
                          )}
                          <td className="p-1.5">
                            <div className="flex flex-wrap gap-1">
                              <button
                                type="button"
                                className={btnGhost}
                                disabled={!!existing?.check_in && !moneyAdmin}
                                onClick={() => {
                                  const rowTask =
                                    (document.getElementById(`task-${m.id}`) as HTMLSelectElement)
                                      ?.value || timeTaskId || "";
                                  if (moneyAdmin) {
                                    const st = (document.getElementById(`st-${m.id}`) as HTMLSelectElement)?.value as TimeStatus;
                                    const cin = (document.getElementById(`in-${m.id}`) as HTMLInputElement)?.value;
                                    const cout = (document.getElementById(`out-${m.id}`) as HTMLInputElement)?.value;
                                    void upsertTimeEntry({
                                      projectId,
                                      memberId: m.id,
                                      workDate: timeDate,
                                      status: st || "present",
                                      checkIn: cin || undefined,
                                      checkOut: cout || undefined,
                                      wageRate: Number(m.daily_wage) || 0,
                                      hours: 8,
                                      taskId: rowTask || null,
                                    })
                                      .then(() => {
                                        setMsg(`บันทึก ${m.name} แล้ว (แอดมิน)`);
                                        return loadTimeEntries();
                                      })
                                      .catch((err: unknown) =>
                                        setMsg(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ")
                                      );
                                    return;
                                  }
                                  void selfClockIn({
                                    projectId,
                                    memberId: m.id,
                                    wageRate: Number(m.daily_wage) || 0,
                                    source: "self",
                                    taskId: rowTask || null,
                                  })
                                    .then(() => {
                                      setMsg(`เข้างาน ${m.name} แล้ว`);
                                      return loadTimeEntries();
                                    })
                                    .catch((err: unknown) =>
                                      setMsg(err instanceof Error ? err.message : "เข้างานไม่สำเร็จ")
                                    );
                                }}
                              >
                                {moneyAdmin ? "บันทึก" : "เข้างาน"}
                              </button>
                              {!moneyAdmin && (
                                <button
                                  type="button"
                                  className={btnGhost}
                                  disabled={!existing?.check_in || !!existing?.check_out}
                                  onClick={() =>
                                    void selfClockOut({ projectId, memberId: m.id })
                                      .then(() => {
                                        setMsg(`ออกงาน ${m.name} แล้ว`);
                                        return loadTimeEntries();
                                      })
                                      .catch((err: unknown) =>
                                        setMsg(err instanceof Error ? err.message : "ออกงานไม่สำเร็จ")
                                      )
                                  }
                                >
                                  ออกงาน
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {crewActive.length === 0 && (
                      <tr><td colSpan={7} className="p-2 text-slate-500">ยังไม่มีคนในทีม</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {(() => {
              const sum = summarizeWages(timeEntries);
              const unpushed = timeEntries.filter((t) => t.status !== "leave" && !t.finance_entry_id);
              const unpushedSum = unpushed.reduce((s, t) => s + (t.amount || 0), 0);
              if (!moneyAdmin) {
                return (
                  <div className="rounded-xl border border-white/10 p-3 text-xs text-slate-500">
                    สรุปค่าแรง · ส่งเงินโครงการ · แก้เวลา — เห็นและใช้ได้เฉพาะ{" "}
                    <span className="text-amber-200">Owner / Admin บริษัท</span>
                    <div className="mt-2 text-slate-400">
                      บทบาทของคุณ: {orgRole || "—"} · ถ้าผิดพลาดเรื่องเวลาเข้า–ออก แจ้งแอดมินเท่านั้น
                    </div>
                  </div>
                );
              }
              return (
                <div className="space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 text-sm items-center">
                    <span className="text-slate-400">สรุปค่าแรงช่วงที่เลือก · สิทธิ์ {orgRole || "admin"}</span>
                    <span className="font-semibold text-emerald-300 tabular-nums">
                      {sum.total.toLocaleString("th-TH")} บาท
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        const csv = buildWageCsv(timeEntries, meta?.name || projectId);
                        downloadCsv(`wages-${timeFrom}-${timeTo}.csv`, csv);
                        setMsg("ดาวน์โหลด CSV แล้ว");
                      }}
                    >
                      ส่งออก CSV
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        const html = buildWagePrintHtml({
                          projectName: meta?.name || projectId,
                          from: timeFrom,
                          to: timeTo,
                          entries: timeEntries,
                        });
                        const old = document.getElementById("site-ops-print-frame");
                        if (old) old.remove();
                        const iframe = document.createElement("iframe");
                        iframe.id = "site-ops-print-frame";
                        iframe.style.cssText =
                          "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
                        document.body.appendChild(iframe);
                        const idoc = iframe.contentDocument || iframe.contentWindow?.document;
                        if (!idoc || !iframe.contentWindow) {
                          setMsg("ไม่สามารถเปิดหน้าพิมพ์ได้");
                          iframe.remove();
                          return;
                        }
                        idoc.open();
                        idoc.write(html);
                        idoc.close();
                        const win = iframe.contentWindow;
                        setTimeout(() => {
                          try {
                            win.focus();
                            win.print();
                          } catch {
                            setMsg("พิมพ์ไม่สำเร็จ");
                          }
                        }, 250);
                      }}
                    >
                      พิมพ์ / PDF สรุปค่าแรง
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    ส่งค่าแรงเข้าบัญชีโครงการทำที่หน้าแรก →「การเงิน · ค่าแรง (นักบัญชี)」เท่านั้น
                    {unpushedSum > 0
                      ? ` · รอส่ง ฿${unpushedSum.toLocaleString("th-TH")} (${unpushed.length} รายการ)`
                      : ""}
                  </p>
                  <ul className="text-xs space-y-1 max-h-40 overflow-y-auto">
                    {sum.byMember.map((row) => (
                      <li key={row.id} className="flex justify-between border-b border-white/5 py-1">
                        <span>{row.name} · {row.days} วัน{row.leave ? ` · ลา ${row.leave}` : ""}</span>
                        <span className="tabular-nums">{row.amount.toLocaleString("th-TH")}</span>
                      </li>
                    ))}
                    {sum.byMember.length === 0 && (
                      <li className="text-slate-500">ยังไม่มีรายการในช่วงนี้</li>
                    )}
                  </ul>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="text-left text-slate-500 border-b border-white/10">
                          <th className="p-1">วันที่</th>
                          <th className="p-1">ชื่อ</th>
                          <th className="p-1">สถานะ</th>
                          <th className="p-1">งานที่ผูก</th>
                          <th className="p-1 text-right">จำนวนเงิน</th>
                          <th className="p-1">เงินโครงการ</th>
                          <th className="p-1"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {timeEntries.map((t) => (
                          <tr key={t.id} className="border-b border-white/5">
                            <td className="p-1">{t.work_date}</td>
                            <td className="p-1">{t.member_name}</td>
                            <td className="p-1">{TIME_STATUS_LABEL[t.status] || t.status}</td>
                            <td className="p-1 text-slate-400 max-w-[8rem] truncate" title={t.task_title || ""}>
                              {t.task_title || "—"}
                            </td>
                            <td className="p-1 text-right tabular-nums">{t.amount.toLocaleString("th-TH")}</td>
                            <td className="p-1 text-[10px]">
                              {t.finance_entry_id ? (
                                <span className="text-emerald-400">ส่งแล้ว</span>
                              ) : t.status === "leave" ? (
                                <span className="text-slate-500">—</span>
                              ) : (
                                <span className="text-amber-300/80">ยังไม่ส่ง</span>
                              )}
                            </td>
                            <td className="p-1">
                              <button
                                type="button"
                                className="text-red-300/80 hover:underline"
                                onClick={() =>
                                  void deleteTimeEntry(t.id, { asAdmin: true })
                                    .then(() => loadTimeEntries())
                                    .catch((err: unknown) =>
                                      setMsg(err instanceof Error ? err.message : "ลบไม่สำเร็จ")
                                    )
                                }
                              >
                                ลบ
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}


      
      {tab === "stock" && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400 leading-relaxed">
            การ์ดคำสั่งสร้างงานไปหน้างาน — <span className="text-amber-200/90">ยังไม่บวกสต็อก</span> จนกว่าจะถึงขั้นรับของสำเร็จ
            · สมุดเข้า/ออกแสดงเฉพาะรายการที่จบสถานะแล้ว
          </p>

          {/* การ์ดคำสั่งเดียว */}
          <div className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 space-y-3">
            <div className="text-sm font-medium text-violet-100">คำสั่งวัสดุ / เครื่องมือ</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div>
                <label className={label}>คำสั่ง</label>
                <select
                  className={input}
                  value={cmd}
                  onChange={(e) =>
                    setCmd(e.target.value as "order" | "move" | "borrow" | "return" | "issue")
                  }
                >
                  <option value="order">สั่งซื้อ / สั่งจอง</option>
                  <option value="move">แจ้งเคลื่อนย้าย</option>
                  <option value="borrow">แจ้งยืม</option>
                  <option value="return">แจ้งคืน</option>
                  <option value="issue">เบิกใช้ (ในไซต์)</option>
                </select>
              </div>
              <div>
                <label className={label}>ประเภท</label>
                <select
                  className={input}
                  value={cmdAsset}
                  onChange={(e) => {
                    setCmdAsset(e.target.value as AssetKind);
                    setCmdMasterId("");
                    setCmdItemName("");
                  }}
                >
                  <option value="material">วัสดุ</option>
                  <option value="tool">เครื่องมือ</option>
                </select>
              </div>
              <div>
                <label className={label}>หมวดใหญ่ (BOQ)</label>
                <select
                  className={input}
                  value={cmdMajor}
                  onChange={(e) => {
                    setCmdMajor(e.target.value);
                    setCmdGroup("");
                  }}
                >
                  {WORK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>หมวดย่อย (BOQ)</label>
                <select
                  className={input}
                  value={cmdGroup}
                  onChange={(e) => setCmdGroup(e.target.value)}
                >
                  <option value="">—</option>
                  {subgroupsForMajor(cmdMajor).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              {/* Tag BOQ — ใช้ได้ทุกคำสั่ง: สั่งซื้อ / ย้าย / ยืม / คืน / เบิกใช้ */}
              <div className="sm:col-span-2">
                <label className={label}>Tag BOQ (เทียบต้นทุน / BOQ)</label>
                <div className="flex gap-2">
                  <select
                    className={input}
                    value={cmdBoqTag}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCmdBoqTag(v);
                      const found = cmdBoqTags.find((t) => t.tag === v);
                      if (found) {
                        setMsg(
                          `BOQ: ${found.qty} ${found.unit || ""} · งบ ${found.amount.toLocaleString("th-TH")} บาท`
                        );
                      }
                    }}
                  >
                    <option value="">— โหลดแล้วเลือก หรือใช้ชื่อรายการ —</option>
                    {cmdBoqTags.map((t) => (
                      <option key={t.tag + t.group} value={t.tag}>
                        {t.group ? `${t.group} · ` : ""}
                        {t.tag} · BOQ {t.qty}
                        {t.unit ? ` ${t.unit}` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() =>
                      void (async () => {
                        const { fetchBoqTags } = await import("@/lib/site-ops");
                        const tags = await fetchBoqTags(
                          projectId,
                          cmdMajor,
                          cmdGroup || undefined
                        );
                        setCmdBoqTags(tags);
                        setMsg(`โหลด tag ${tags.length} รายการ`);
                      })()
                    }
                  >
                    โหลด tag
                  </button>
                </div>
                {cmdBoqTag &&
                  (() => {
                    const found = cmdBoqTags.find((t) => t.tag === cmdBoqTag);
                    if (!found) return null;
                    return (
                      <p className="text-[11px] text-amber-200/90 mt-1">
                        ปริมาณใน BOQ:{" "}
                        <strong>
                          {found.qty}
                          {found.unit ? ` ${found.unit}` : ""}
                        </strong>
                        {" · "}
                        งบ{" "}
                        <strong>
                          {found.amount.toLocaleString("th-TH")} บาท
                        </strong>
                        {cmd === "order"
                          ? " — ใช้เป็นเกณฑ์ก่อนสั่ง อย่าสั่งเกินโดยไม่จำเป็น"
                          : cmd === "issue"
                            ? " — เบิกใช้จะนับเป็นใช้จริงตาม tag นี้"
                            : " — ผูก tag กับรายการ (ย้าย/ยืม/คืน ไม่นับใช้จริง)"}
                      </p>
                    );
                  })()}
              </div>
              {cmd === "order" ? (
                <>
                  <div className="sm:col-span-2 space-y-2">
                    <label className={label}>
                      รายการจาก Master คลังบริษัท
                      {orgId && masterItems.length > 0 && (
                        <span className="text-emerald-300/80">
                          {" "}
                          · พบ {masterItems.length} รายการ
                        </span>
                      )}
                    </label>
                    <input
                      className={input}
                      value={cmdMasterQ}
                      onChange={(e) => setCmdMasterQ(e.target.value)}
                      placeholder="พิมพ์ค้นหารหัส / ชื่อ..."
                    />
                    <select
                      className={input}
                      value={cmdMasterId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setCmdMasterId(id);
                        const m = masterItems.find((x) => x.id === id);
                        if (m) {
                          setCmdItemName(m.name);
                          setCmdUnit(m.unit || "");
                          setCmdPrice(String(m.unit_price || 0));
                        }
                      }}
                    >
                      <option value="">— เลือก หรือพิมพ์ชื่อด้านล่าง —</option>
                      {masterItems
                        .filter((m) =>
                          cmdAsset === "tool"
                            ? m.item_type === "tool"
                            : m.item_type === "material" ||
                              m.item_type === "วัสดุ" ||
                              !m.item_type
                        )
                        .filter((m) => {
                          const q = cmdMasterQ.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            m.name.toLowerCase().includes(q) ||
                            (m.code || "").toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 300)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code ? `${m.code} · ` : ""}
                            {m.name}
                            {m.unit ? ` (${m.unit})` : ""}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label}>ชื่อรายการ (แก้ไขได้)</label>
                    <input
                      className={input}
                      value={cmdItemName}
                      onChange={(e) => setCmdItemName(e.target.value)}
                      placeholder="ชื่อวัสดุ/เครื่องมือ"
                    />
                  </div>
                  <div>
                    <label className={label}>ราคา/หน่วย (อ้างอิง)</label>
                    <input
                      className={input}
                      type="number"
                      value={cmdPrice}
                      onChange={(e) => setCmdPrice(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2 rounded-xl border border-slate-700/80 bg-slate-950/50 p-3 text-[11px] text-slate-500">
                  {cmd === "issue"
                    ? "เบิกใช้ — เลือกจากคงเหลือในไซต์เท่านั้น (ไม่ใช้ Master)"
                    : "ย้าย / ยืม / คืน — เลือกจากคงเหลือในไซต์หรือโปรเจกต์ต้นทาง (ไม่ใช้ Master)"}
                </div>
              )}
              <div>
                <label className={label}>จำนวน</label>
                <input
                  className={input}
                  type="number"
                  value={cmdQty}
                  onChange={(e) => setCmdQty(e.target.value)}
                />
              </div>
              <div>
                <label className={label}>หน่วย</label>
                <input
                  className={input}
                  value={cmdUnit}
                  readOnly={cmd !== "order"}
                  onChange={(e) => setCmdUnit(e.target.value)}
                />
              </div>
              {cmd === "issue" && (
                <div>
                  <label className={label}>วันที่เบิกใช้</label>
                  <input
                    className={input}
                    type="date"
                    value={cmdIssueDate}
                    onChange={(e) => setCmdIssueDate(e.target.value)}
                  />
                </div>
              )}
              {cmd === "order" && (
                <div className="sm:col-span-2 flex flex-wrap gap-2 items-end">
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      if (!cmdItemName.trim() || !(Number(cmdQty) > 0)) {
                        setMsg("กรอกชื่อและจำนวนก่อนเพิ่มในรายการ");
                        return;
                      }
                      setCmdLines((prev) => [
                        ...prev,
                        {
                          name: cmdItemName.trim(),
                          qty: Number(cmdQty) || 0,
                          unit: cmdUnit || undefined,
                          masterId: cmdMasterId || undefined,
                          unitPrice: Number(cmdPrice) || undefined,
                        },
                      ]);
                      setCmdItemName("");
                      setCmdQty("");
                      setCmdMasterId("");
                      setMsg(`เพิ่มในรายการแล้ว (${cmdLines.length + 1} รายการ)`);
                    }}
                  >
                    + เพิ่มรายการในคำสั่งนี้
                  </button>
                  {cmdLines.length > 0 && (
                    <ul className="w-full text-xs text-slate-300 space-y-1">
                      {cmdLines.map((ln, i) => (
                        <li
                          key={i}
                          className="flex justify-between gap-2 rounded border border-slate-800 px-2 py-1"
                        >
                          <span>
                            {ln.name} × {ln.qty}
                            {ln.unit ? ` ${ln.unit}` : ""}
                          </span>
                          <button
                            type="button"
                            className="text-red-300"
                            onClick={() =>
                              setCmdLines((p) => p.filter((_, j) => j !== i))
                            }
                          >
                            ลบ
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div>
                <label className={label}>ผู้สั่ง</label>
                <select
                  className={input}
                  value={cmdOrderBy}
                  onChange={(e) => setCmdOrderBy(e.target.value)}
                >
                  <option value="">—</option>
                  {crewActive.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>วันที่สั่ง</label>
                <input
                  className={input}
                  type="date"
                  value={cmdDateOrder}
                  onChange={(e) => setCmdDateOrder(e.target.value)}
                />
              </div>
              <div>
                <label className={label}>วันที่ส่ง / ต้องการของ</label>
                <input
                  className={input}
                  type="date"
                  value={cmdDateShip}
                  onChange={(e) => setCmdDateShip(e.target.value)}
                />
              </div>
              {/* ยืม: เลือกโปรเจกต์ต้นทาง (เจ้าของของ) ก่อน แล้วค่อยเลือกรายการจากสต็อกเขา */}
              {cmd === "borrow" && (
                <div className="sm:col-span-2">
                  <label className={label}>โปรเจกต์ต้นทาง (เจ้าของวัสดุ/เครื่องมือ)</label>
                  <select
                    className={input}
                    value={cmdSourceProject}
                    onChange={(e) => {
                      const id = e.target.value;
                      setCmdSourceProject(id);
                      setCmdItemName("");
                      void (async () => {
                        if (!id) {
                          setRemoteStock([]);
                          return;
                        }
                        try {
                          setRemoteStock(await fetchProjectStock(id));
                        } catch {
                          setRemoteStock([]);
                        }
                      })();
                    }}
                  >
                    <option value="">— เลือก —</option>
                    {projectsList.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {(cmd === "move" || cmd === "return" || cmd === "issue") && (
                <div className="sm:col-span-2">
                  <label className={label}>
                    {cmd === "issue"
                      ? "เบิกจากคงเหลือในไซต์"
                      : "เลือกรายการจากคงเหลือในไซต์นี้"}
                  </label>
                  <select
                    className={input}
                    value={cmdItemName}
                    onChange={(e) => {
                      const name = e.target.value;
                      setCmdItemName(name);
                      const s = stock.find(
                        (x) => x.item_name === name && x.asset_kind === cmdAsset
                      );
                      if (s) setCmdUnit(s.unit || "");
                    }}
                  >
                    <option value="">— เลือกจากคงเหลือ —</option>
                    {stock
                      .filter(
                        (s) =>
                          s.asset_kind === cmdAsset && Number(s.qty_on_hand) > 0
                      )
                      .map((s) => (
                        <option key={s.id} value={s.item_name}>
                          {s.item_name} (เหลือ {s.qty_on_hand}
                          {s.unit ? ` ${s.unit}` : ""})
                        </option>
                      ))}
                  </select>
                </div>
              )}
              {cmd === "borrow" && cmdSourceProject && (
                <div className="sm:col-span-2">
                  <label className={label}>เลือกรายการจากสต็อกโปรเจกต์ต้นทาง</label>
                  <select
                    className={input}
                    value={cmdItemName}
                    onChange={(e) => {
                      const name = e.target.value;
                      setCmdItemName(name);
                      const s = remoteStock.find(
                        (x) => x.item_name === name && x.asset_kind === cmdAsset
                      );
                      if (s) setCmdUnit(s.unit || "");
                    }}
                  >
                    <option value="">— เลือก —</option>
                    {remoteStock
                      .filter(
                        (s) =>
                          s.asset_kind === cmdAsset && Number(s.qty_on_hand) > 0
                      )
                      .map((s) => (
                        <option key={s.id} value={s.item_name}>
                          {s.item_name} (เหลือ {s.qty_on_hand}
                          {s.unit ? ` ${s.unit}` : ""})
                        </option>
                      ))}
                  </select>
                </div>
              )}
              {(cmd === "move" || cmd === "return") && (
                <div className="sm:col-span-2">
                  <label className={label}>โปรเจกต์ปลายทาง (บริษัทเดียวกัน)</label>
                  <select
                    className={input}
                    value={cmdTargetProject}
                    onChange={(e) => setCmdTargetProject(e.target.value)}
                  >
                    <option value="">— เลือก —</option>
                    {projectsList.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className={label}>หมายเหตุ</label>
                <input
                  className={input}
                  value={cmdNote}
                  onChange={(e) => setCmdNote(e.target.value)}
                />
              </div>
            </div>
            <button
              type="button"
              className={btn}
              onClick={() =>
                void (async () => {
                  const lines: OrderLine[] =
                    cmd === "order" && cmdLines.length > 0
                      ? cmdLines
                      : cmdItemName.trim() && Number(cmdQty) > 0
                        ? [
                            {
                              name: cmdItemName.trim(),
                              qty: Number(cmdQty) || 0,
                              unit: cmdUnit || undefined,
                              masterId: cmdMasterId || undefined,
                              unitPrice: Number(cmdPrice) || undefined,
                            },
                          ]
                        : [];
                  if (lines.length === 0) {
                    setMsg("กรอกชื่อรายการและจำนวน (หรือเพิ่มในรายการคำสั่ง)");
                    return;
                  }

                  const supabase = createClient();
                  const {
                    data: { user },
                  } = await supabase.auth.getUser();
                  const actorEmail = user?.email || null;
                  const actorName = nameOf(cmdOrderBy) || null;

                  // เบิกใช้ = ตัดสต็อกทันที + สมุดออก
                  if (cmd === "issue") {
                    try {
                      for (const ln of lines) {
                        await applyStockIssue({
                          projectId,
                          assetKind: cmdAsset,
                          itemName: ln.name,
                          qty: ln.qty,
                          unit: ln.unit || cmdUnit,
                          workCategory: cmdMajor,
                          workGroup: cmdGroup || null,
                          actorName,
                          actorEmail,
                          movementDate: cmdIssueDate || null,
                          note: cmdNote || undefined,
                          boqTag: cmdBoqTag.trim() || ln.name,
                          unitPrice: ln.unitPrice || Number(cmdPrice) || null,
                        });
                      }
                      setMsg("เบิกใช้แล้ว — ตัดจากคงเหลือ + บันทึกสมุดออก");
                      setCmdQty("");
                      setCmdLines([]);
                      await reload();
                    } catch (e: unknown) {
                      setMsg(e instanceof Error ? e.message : "เบิกไม่สำเร็จ");
                    }
                    return;
                  }

                  if (cmd === "borrow" && !cmdSourceProject) {
                    setMsg("เลือกโปรเจกต์ต้นทาง (เจ้าของของ) ก่อน");
                    return;
                  }
                  if (
                    (cmd === "move" || cmd === "return") &&
                    !cmdTargetProject
                  ) {
                    setMsg("เลือกโปรเจกต์ปลายทางก่อน");
                    return;
                  }

                  // คำสั่งอื่น = สร้างงานไปหน้างาน ยังไม่บวกสต็อก
                  const isOrder = cmd === "order";
                  const transferKind =
                    cmd === "move"
                      ? "move"
                      : cmd === "borrow"
                        ? "borrow"
                        : cmd === "return"
                          ? "return"
                          : null;
                  const titlePrefix =
                    cmd === "order"
                      ? "สั่งซื้อ"
                      : cmd === "move"
                        ? "เคลื่อนย้าย"
                        : cmd === "borrow"
                          ? "ยืม"
                          : "คืน";
                  const primary = lines[0];
                  // ยืม: ต้นทาง = เจ้าของ, ปลายทาง = โปรเจกต์นี้ (ผู้ขอยืม)
                  // เคลื่อนย้าย/คืน: จากที่นี่ไป target
                  const targetId =
                    cmd === "borrow" ? projectId : cmdTargetProject || null;
                  const sourceId =
                    cmd === "borrow"
                      ? cmdSourceProject
                      : cmd === "move" || cmd === "return"
                        ? projectId
                        : null;
                  const targetName =
                    cmd === "borrow"
                      ? meta?.name || ""
                      : projectsList.find((p) => p.id === cmdTargetProject)
                          ?.name || "";
                  const sourceName =
                    cmd === "borrow"
                      ? projectsList.find((p) => p.id === cmdSourceProject)
                          ?.name || ""
                      : meta?.name || "";

                  const payload = {
                    project_id: projectId,
                    title:
                      lines.length > 1
                        ? `${titlePrefix} · ${lines.length} รายการ`
                        : `${titlePrefix} · ${primary.name}`,
                    work_category: cmdMajor,
                    work_group: cmdGroup || null,
                    status: "todo" as const,
                    percent: 0,
                    priority: "normal" as const,
                    planned_start: cmdDateOrder || null,
                    planned_end: cmdDateShip || cmdDateOrder || null,
                    ordered_by_member_id: cmdOrderBy || null,
                    ordered_by_name: actorName,
                    last_actor_email: actorEmail,
                    order_lines: lines,
                    unit: primary.unit || cmdUnit || null,
                    note: [
                      cmdNote.trim(),
                      cmdPrice ? `ราคา/หน่วย ${cmdPrice}` : "",
                      lines.length > 1
                        ? lines.map((l) => `${l.name}×${l.qty}`).join(", ")
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || null,
                    task_type: isOrder ? "material_order" : "transfer",
                    order_status: "planned",
                    quantity_note: lines
                      .map((l) => `${l.qty}${l.unit ? ` ${l.unit}` : ""}`)
                      .join(", "),
                    transfer_kind: transferKind,
                    asset_kind: cmdAsset,
                    boq_item_name: primary.name,
                    boq_qty_planned: null,
                    qty_actual: lines.reduce((s, l) => s + l.qty, 0),
                    boq_tag: cmdBoqTag.trim() || primary.name,
                    source_project_id: !isOrder ? sourceId : null,
                    source_project_name: !isOrder
                      ? resolveProjectName(sourceId) !== "โปรเจกต์อื่น"
                        ? resolveProjectName(sourceId)
                        : projectsList.find((p) => p.id === sourceId)?.name ||
                          projectName ||
                          null
                      : null,
                    target_project_id: !isOrder ? targetId : null,
                    target_project_name: !isOrder
                      ? targetName || null
                      : null,
                    created_by: user?.id,
                    sort_order:
                      tasks.reduce((max, x) => Math.max(max, x.sort_order || 0), 0) +
                      1,
                  };
                  const { data: created, error } = await supabase
                    .from("project_tasks")
                    .insert(payload)
                    .select("id")
                    .single();
                  if (error) setMsg(error.message);
                  else {
                    // สร้างงานคู่ที่โปรเจกต์อีกฝั่ง (ยืม/ย้าย/คืน)
                    if (
                      !isOrder &&
                      created?.id &&
                      sourceId &&
                      targetId &&
                      sourceId !== targetId
                    ) {
                      const otherProjectId =
                        projectId === sourceId ? targetId : sourceId;
                      const { data: linked } = await supabase
                        .from("project_tasks")
                        .insert({
                          ...payload,
                          project_id: otherProjectId,
                          title: `${titlePrefix} · จาก ${sourceName} → ${targetName}`,
                          linked_task_id: created.id,
                          source_project_id: sourceId,
                          target_project_id: targetId,
                          target_project_name: targetName || null,
                        })
                        .select("id")
                        .single();
                      if (linked?.id) {
                        await supabase
                          .from("project_tasks")
                          .update({ linked_task_id: linked.id })
                          .eq("id", created.id);
                      }
                    }
                    setMsg(
                      "ส่งคำสั่งไปหน้างานแล้ว — ยังไม่เข้าสต็อก จนกว่าจะรับของสำเร็จ"
                    );
                    setCmdQty("");
                    setCmdNote("");
                    setCmdLines([]);
                    await reload();
                    setTab("tasks");
                  }
                })()
              }
            >
              {cmd === "issue"
                ? "บันทึกเบิกใช้"
                : "ส่งคำสั่งไปหน้างาน"}
            </button>
          </div>

          {/* คงเหลือ + พิมพ์สมุด */}
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" className={!stockFilter ? btn : btnGhost} onClick={() => setStockFilter("")}>
                คงเหลือทั้งหมด
              </button>
              <button type="button" className={stockFilter === "material" ? btn : btnGhost} onClick={() => setStockFilter("material")}>
                วัสดุ
              </button>
              <button type="button" className={stockFilter === "tool" ? btn : btnGhost} onClick={() => setStockFilter("tool")}>
                เครื่องมือ
              </button>
            </div>
            <button
              type="button"
              className={btnGhost}
              onClick={() => printStockBooks()}
            >
              พิมพ์ / PDF สมุดคลัง
            </button>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-slate-400 border-b border-white/10">
                  <th className="p-3">รายการ</th>
                  <th className="p-3">ประเภท</th>
                  <th className="p-3">หน่วย</th>
                  <th className="p-3 text-right">คงเหลือ</th>
                </tr>
              </thead>
              <tbody>
                {stock
                  .filter((s) => !stockFilter || s.asset_kind === stockFilter)
                  .map((s) => (
                    <tr key={s.id} className="border-b border-white/5">
                      <td className="p-3 font-medium">{s.item_name}</td>
                      <td className="p-3 text-slate-400">{ASSET_KIND_LABEL[s.asset_kind]}</td>
                      <td className="p-3 text-slate-500">{s.unit || "—"}</td>
                      <td className={`p-3 text-right tabular-nums ${Number(s.qty_on_hand) <= 0 ? "text-red-300" : "text-emerald-300"}`}>
                        {Number(s.qty_on_hand).toLocaleString("th-TH", { maximumFractionDigits: 3 })}
                      </td>
                    </tr>
                  ))}
                {stock.filter((s) => !stockFilter || s.asset_kind === stockFilter).length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-4 text-sm text-slate-500">
                      ยังว่าง — เมื่อหน้างานกดรับของสำเร็จ รายการจะเข้าที่นี่
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* สมุดเข้า / ออก — รูปแบบคล้ายรายรับรายจ่าย */}
          {(() => {
            const ledger = buildStockLedger(
              projectId,
              tasks as Parameters<typeof buildStockLedger>[1],
              movements
            );
            const inbound = ledger.filter((r) => r.direction === "in");
            const outbound = ledger.filter((r) => r.direction === "out");
            return (
              <div className="grid lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                  <div className="flex justify-between items-center mb-2">
                    <div className="text-sm font-medium text-emerald-100">
                      สมุดเข้า (เพิ่มคลัง)
                    </div>
                    <span className="text-[10px] text-emerald-300/80">
                      {inbound.length} รายการ
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mb-2">
                    เฉพาะสถานะสุดท้าย: รับของแล้ว / รับย้าย·ยืม·คืนสำเร็จ
                  </p>
                  <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-emerald-500/15">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[#0B0F1A]/95">
                        <tr className="text-left text-[10px] text-slate-400 border-b border-white/10">
                          <th className="p-2">วันที่</th>
                          <th className="p-2">รายการ</th>
                          <th className="p-2">เส้นทาง</th>
                          <th className="p-2 text-right">จำนวน</th>
                          <th className="p-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {inbound.map((r) => (
                          <tr key={r.id} className="border-b border-white/5">
                            <td className="p-2 text-slate-500 whitespace-nowrap">
                              {r.date}
                            </td>
                            <td className="p-2">
                              <span className="text-emerald-300/90">
                                {r.command}
                              </span>
                              <span className="text-slate-200">
                                {" "}
                                · {r.itemName}
                              </span>
                              {r.note && (
                                <div className="text-[10px] text-slate-600">
                                  {r.note}
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-[11px] text-sky-200/90 whitespace-nowrap">
                              {r.route ||
                                (r.fromSite
                                  ? `${r.fromSite} → ไซต์นี้`
                                  : "—")}
                            </td>
                            <td className="p-2 text-right tabular-nums text-emerald-300">
                              +{r.qty}
                              {r.unit ? ` ${r.unit}` : ""}
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                className="text-[10px] text-red-300/90 hover:underline"
                                onClick={() => void deleteLedgerRow(r)}
                              >
                                ลบ
                              </button>
                            </td>
                          </tr>
                        ))}
                        {inbound.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="p-3 text-slate-500"
                            >
                              ยังไม่มีรายการเข้า
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4">
                  <div className="flex justify-between items-center mb-2">
                    <div className="text-sm font-medium text-red-100">
                      สมุดออก (ลดคลัง)
                    </div>
                    <span className="text-[10px] text-red-300/80">
                      {outbound.length} รายการ
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mb-2">
                    ย้าย/ยืม/คืนออกสำเร็จ · เบิกใช้ (มีวันที่ ผู้เบิก หมวดงาน)
                  </p>
                  <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-red-500/15">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[#0B0F1A]/95">
                        <tr className="text-left text-[10px] text-slate-400 border-b border-white/10">
                          <th className="p-2">วันที่</th>
                          <th className="p-2">รายการ</th>
                          <th className="p-2">เส้นทาง</th>
                          <th className="p-2 text-right">จำนวน</th>
                          <th className="p-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {outbound.map((r) => (
                          <tr key={r.id} className="border-b border-white/5">
                            <td className="p-2 text-slate-500 whitespace-nowrap">
                              {r.date}
                            </td>
                            <td className="p-2">
                              <span className="text-red-300/90">
                                {r.command}
                              </span>
                              <span className="text-slate-200">
                                {" "}
                                · {r.itemName}
                              </span>
                              {r.note && (
                                <div className="text-[10px] text-slate-600">
                                  {r.note}
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-[11px] text-amber-200/90 whitespace-nowrap">
                              {r.route ||
                                (r.toSite
                                  ? `ไซต์นี้ → ${r.toSite}`
                                  : "—")}
                            </td>
                            <td className="p-2 text-right tabular-nums text-red-300">
                              −{r.qty}
                              {r.unit ? ` ${r.unit}` : ""}
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                className="text-[10px] text-red-300/90 hover:underline"
                                onClick={() => void deleteLedgerRow(r)}
                              >
                                ลบ
                              </button>
                            </td>
                          </tr>
                        ))}
                        {outbound.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="p-3 text-slate-500"
                            >
                              ยังไม่มีรายการออก
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* เปรียบเทียบต้นทุน / BOQ */}
          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-3">
            <div className="flex flex-wrap justify-between gap-2 items-center">
              <div className="text-sm font-medium text-sky-100">
                เปรียบเทียบต้นทุน / BOQ
              </div>
              <button
                type="button"
                className={btnGhost}
                onClick={() => printBoqCompare()}
              >
                พิมพ์ / PDF
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              <strong className="text-slate-300">ใช้จริง</strong> = เบิกใช้ (สมุดออก) เท่านั้น ·
              <strong className="text-slate-300"> สั่งเข้า</strong> = รับของเข้าสมุด ·
              <strong className="text-slate-300"> เหลือ</strong> = สั่งเข้า − เบิก ·
              สั่งซื้อทำที่แท็บของเท่านั้น (ระบุราคา/หน่วย)
            </p>
            <p className="text-[11px] text-slate-400">
              ดึง tag จากรายการ BOQ ตามหมวด · เลือกเทียบราคาและ/หรือปริมาณ (เช่น
              มิกซ์ vs ผสมเอง ใช้เทียบราคา)
            </p>
            <div className="grid sm:grid-cols-3 gap-2">
              <div>
                <label className={label}>หมวดใหญ่</label>
                <select
                  className={input}
                  value={compareMajor}
                  onChange={(e) => {
                    setCompareMajor(e.target.value);
                    setCompareGroup("");
                  }}
                >
                  {WORK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>หมวดย่อย</label>
                <select
                  className={input}
                  value={compareGroup}
                  onChange={(e) => setCompareGroup(e.target.value)}
                >
                  <option value="">— ทั้งหมด —</option>
                  {subgroupsForMajor(compareMajor).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2 flex-wrap">
                <label className="text-[11px] text-slate-400 flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={compareMode.price}
                    onChange={(e) =>
                      setCompareMode((m) => ({
                        ...m,
                        price: e.target.checked,
                      }))
                    }
                  />
                  ราคา
                </label>
                <label className="text-[11px] text-slate-400 flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={compareMode.qty}
                    onChange={(e) =>
                      setCompareMode((m) => ({ ...m, qty: e.target.checked }))
                    }
                  />
                  ปริมาณ
                </label>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => void loadCompareTags()}
                >
                  โหลด tag BOQ
                </button>
              </div>
            </div>
            <div>
              <label className={label}>เลือก tag</label>
              <select
                className={input}
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
              >
                <option value="">—</option>
                {compareTags.map((t) => (
                  <option key={t.tag + t.group} value={t.tag}>
                    {t.group ? `${t.group} · ` : ""}
                    {t.tag}
                    {compareMode.qty ? ` · BOQ ${t.qty}${t.unit || ""}` : ""}
                    {compareMode.price
                      ? ` · ${t.amount.toLocaleString("th-TH")} ฿`
                      : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid sm:grid-cols-4 gap-2">
              {compareMode.qty && (
                <div>
                  <label className={label}>ปริมาณใช้จริง</label>
                  <input
                    className={input}
                    type="number"
                    value={actualQty}
                    onChange={(e) => {
                      const q = e.target.value;
                      setActualQty(q);
                      const up = Number(actualUnitPrice) || 0;
                      if (up > 0)
                        setActualAmount(
                          String((Number(q) || 0) * up)
                        );
                    }}
                  />
                </div>
              )}
              {compareMode.price && (
                <div>
                  <label className={label}>ราคา/หน่วย</label>
                  <input
                    className={input}
                    type="number"
                    value={actualUnitPrice}
                    onChange={(e) => {
                      const up = e.target.value;
                      setActualUnitPrice(up);
                      const q = Number(actualQty) || 0;
                      if (Number(up) > 0)
                        setActualAmount(String(q * Number(up)));
                    }}
                    placeholder="เช่น 700"
                  />
                </div>
              )}
              {compareMode.price && (
                <div>
                  <label className={label}>ราคารวม (จำนวน×ราคา)</label>
                  <input
                    className={input}
                    type="number"
                    value={actualAmount}
                    onChange={(e) => setActualAmount(e.target.value)}
                    readOnly={Number(actualUnitPrice) > 0}
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {Number(actualUnitPrice) > 0
                      ? `${actualQty || 0} × ${actualUnitPrice} = ${actualAmount || 0}`
                      : "ใส่ราคา/หน่วย จะคำนวณอัตโนมัติ"}
                  </p>
                </div>
              )}
              <div className="flex items-end">
                <button
                  type="button"
                  className={btn}
                  onClick={() => void saveBoqActual()}
                >
                  บันทึกใช้จริง
                </button>
              </div>
            </div>
            {selectedTag && (
              <div className="text-xs text-slate-300 rounded-xl border border-white/10 p-3">
                {(() => {
                  const boq = compareTags.find((t) => t.tag === selectedTag);
                  const key = selectedTag.trim().replace(/\s+/g, " ").toLowerCase();
                  const acts = boqActuals.filter(
                    (a) =>
                      a.boq_tag.trim().replace(/\s+/g, " ").toLowerCase() ===
                      key
                  );
                  let sumQty = 0;
                  let sumAmt = 0;
                  for (const a of acts) {
                    const q = Number(a.actual_qty) || 0;
                    const up = Number(a.unit_price) || 0;
                    const am = Number(a.actual_amount) || 0;
                    sumQty += q;
                    sumAmt += up > 0 && q > 0 ? q * up : am;
                  }
                  if (!boq)
                    return <span>ยังไม่มีข้อมูล BOQ สำหรับ tag นี้</span>;
                  return (
                    <div className="space-y-1">
                      <div>
                        BOQ: {boq.tag}
                        {compareMode.qty &&
                          ` · ปริมาณ ${boq.qty}${boq.unit || ""}`}
                        {compareMode.price &&
                          ` · ราคา ${boq.amount.toLocaleString("th-TH")} ฿`}
                      </div>
                      <div>
                        ใช้จริงสะสม: 
                        {compareMode.qty && ` ปริมาณ ${sumQty}`}
                        {compareMode.price &&
                          ` · ราคา ${sumAmt.toLocaleString("th-TH")} ฿`}
                      </div>
                      {compareMode.qty && (
                        <div
                          className={
                            sumQty > boq.qty ? "text-red-300" : "text-emerald-300"
                          }
                        >
                          ส่วนต่างปริมาณ: {(sumQty - boq.qty).toFixed(2)}{" "}
                          {sumQty > boq.qty ? "(เกิน BOQ)" : "(ต่ำกว่า BOQ)"}
                        </div>
                      )}
                      {compareMode.price && (
                        <div
                          className={
                            sumAmt > boq.amount
                              ? "text-red-300"
                              : "text-emerald-300"
                          }
                        >
                          ส่วนต่างราคา:{" "}
                          {(sumAmt - boq.amount).toLocaleString("th-TH")} ฿{" "}
                          {sumAmt > boq.amount ? "(เกิน)" : "(ประหยัด)"}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ตารางสรุปคล้ายคงเหลือ */}
            {compareTags.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] text-slate-400 border-b border-white/10">
                      <th className="p-2">Tag / รายการ</th>
                      {compareMode.qty && (
                        <th className="p-2 text-right">BOQ</th>
                      )}
                      {compareMode.qty && (
                        <th className="p-2 text-right">สั่งเข้า</th>
                      )}
                      {compareMode.qty && (
                        <th className="p-2 text-right">ใช้จริง(เบิก)</th>
                      )}
                      {compareMode.qty && (
                        <th className="p-2 text-right">เหลือ</th>
                      )}
                      {compareMode.qty && (
                        <th className="p-2 text-right">ส่วนต่าง vs BOQ</th>
                      )}
                      {compareMode.price && (
                        <th className="p-2 text-right">BOQ ราคา</th>
                      )}
                      {compareMode.price && (
                        <th className="p-2 text-right">ต้นทุนใช้จริง</th>
                      )}
                      {compareMode.price && (
                        <th className="p-2 text-right">ส่วนต่างราคา</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {compareTags.slice(0, 40).map((t) => {
                      // รวมทุกแถว: แต่ละแถว = จำนวน × ราคา/หน่วย แล้วค่อยบวก
                      const key = String(t.tag || "")
                        .trim()
                        .replace(/\s+/g, " ")
                        .toLowerCase();
                      const lines = boqActuals.filter(
                        (a) =>
                          String(a.boq_tag || "")
                            .trim()
                            .replace(/\s+/g, " ")
                            .toLowerCase() === key
                      );
                      let sumQty = 0;
                      let sumAmt = 0;
                      for (const a of lines) {
                        const q = Number(a.actual_qty) || 0;
                        const up = Number(a.unit_price) || 0;
                        const am = Number(a.actual_amount) || 0;
                        sumQty += q;
                        if (up > 0 && q > 0) sumAmt += q * up;
                        else sumAmt += am;
                      }
                      const recvKey = key;
                      const recv = receivedByTag[recvKey] || {
                        qty: 0,
                        amount: 0,
                      };
                      const remain = recv.qty - sumQty;
                      const diffQty = sumQty - t.qty; // ใช้จริง vs BOQ
                      const saveAmt = t.amount - sumAmt;
                      const open = expandCostTag === t.tag;
                      return (
                        <Fragment key={t.tag + t.group}>
                        <tr
                          className="border-b border-white/5 hover:bg-white/[0.02] cursor-pointer"
                          onClick={() =>
                            setExpandCostTag(open ? null : t.tag)
                          }
                        >
                          <td className="p-2">
                            <span className="text-slate-500 mr-1">
                              {open ? "▾" : "▸"}
                            </span>
                            {t.group ? `${t.group} · ` : ""}
                            {t.tag}
                            {lines.length > 0 && (
                              <span className="text-[10px] text-slate-500 ml-1">
                                ({lines.length} เบิก)
                              </span>
                            )}
                          </td>
                          {compareMode.qty && (
                            <td className="p-2 text-right tabular-nums">
                              {t.qty}
                              {t.unit ? ` ${t.unit}` : ""}
                            </td>
                          )}
                          {compareMode.qty && (
                            <td className="p-2 text-right tabular-nums text-sky-200">
                              {recv.qty}
                            </td>
                          )}
                          {compareMode.qty && (
                            <td className="p-2 text-right tabular-nums text-slate-200">
                              {sumQty}
                            </td>
                          )}
                          {compareMode.qty && (
                            <td
                              className={`p-2 text-right tabular-nums ${
                                remain > 0
                                  ? "text-amber-300"
                                  : remain < 0
                                    ? "text-red-300"
                                    : "text-slate-400"
                              }`}
                            >
                              {remain}
                            </td>
                          )}
                          {compareMode.qty && (
                            <td
                              className={`p-2 text-right tabular-nums ${
                                diffQty > 0
                                  ? "text-red-300"
                                  : diffQty < 0
                                    ? "text-emerald-300"
                                    : "text-slate-400"
                              }`}
                            >
                              {diffQty > 0
                                ? `ใช้เกิน BOQ +${diffQty.toFixed(2)}`
                                : diffQty < 0
                                  ? `ต่ำกว่า BOQ ${Math.abs(diffQty).toFixed(2)}`
                                  : "0"}
                            </td>
                          )}
                          {compareMode.price && (
                            <td className="p-2 text-right tabular-nums">
                              {t.amount.toLocaleString("th-TH")}
                            </td>
                          )}
                          {compareMode.price && (
                            <td className="p-2 text-right tabular-nums text-slate-200">
                              {sumAmt.toLocaleString("th-TH")}
                            </td>
                          )}
                          {compareMode.price && (
                            <td
                              className={`p-2 text-right tabular-nums ${
                                saveAmt < 0
                                  ? "text-red-300"
                                  : saveAmt > 0
                                    ? "text-emerald-300"
                                    : "text-slate-400"
                              }`}
                            >
                              {saveAmt < 0
                                ? `ขาดทุน ${Math.abs(saveAmt).toLocaleString("th-TH")}`
                                : saveAmt > 0
                                  ? `กำไร ${saveAmt.toLocaleString("th-TH")}`
                                  : "0"}
                            </td>
                          )}
                        </tr>
                        {open && (
                          <tr className="bg-white/[0.03]">
                            <td
                              colSpan={
                                1 +
                                (compareMode.qty ? 5 : 0) +
                                (compareMode.price ? 3 : 0)
                              }
                              className="p-2"
                            >
                              <div className="text-[10px] text-slate-500 mb-1">
                                สั่งเข้า {recv.qty} · ใช้จริง(เบิก) {sumQty} · เหลือ{" "}
                                {remain}
                                {recv.qty > t.qty
                                  ? ` · สั่งเกิน BOQ ${(recv.qty - t.qty).toFixed(2)}`
                                  : ""}
                              </div>
                              {lines.length === 0 ? (
                                <div className="text-[11px] text-slate-500">
                                  ยังไม่มีรายการใช้จริง — บันทึกด้วยจำนวน ×
                                  ราคา/หน่วย
                                </div>
                              ) : (
                                <ul className="space-y-1 text-[11px]">
                                  {lines.map((a) => {
                                    const q = Number(a.actual_qty) || 0;
                                    const up = Number(a.unit_price) || 0;
                                    const am = Number(a.actual_amount) || 0;
                                    const line =
                                      up > 0 && q > 0 ? q * up : am;
                                    return (
                                      <li
                                        key={a.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1"
                                      >
                                        <span>
                                          {q} ×{" "}
                                          {(up || (q > 0 ? am / q : 0)).toLocaleString(
                                            "th-TH"
                                          )}{" "}
                                          ={" "}
                                          <strong className="text-slate-200">
                                            {line.toLocaleString("th-TH")}
                                          </strong>
                                          {a.note ? (
                                            <span className="text-slate-500">
                                              {" "}
                                              · {a.note}
                                            </span>
                                          ) : null}
                                        </span>
                                        <span className="flex gap-2">
                                          {(up <= 0 || line <= 0) && (
                                            <button
                                              type="button"
                                              className="text-amber-300 hover:underline"
                                              onClick={(ev) => {
                                                ev.stopPropagation();
                                                void (async () => {
                                                  const raw = window.prompt(
                                                    `ใส่ราคา/หน่วย สำหรับจำนวน ${q}`,
                                                    "700"
                                                  );
                                                  if (raw == null) return;
                                                  const price = Number(raw) || 0;
                                                  if (price <= 0) {
                                                    setMsg("ราคาต้องมากกว่า 0");
                                                    return;
                                                  }
                                                  const supabase =
                                                    createClient();
                                                  const { error } =
                                                    await supabase
                                                      .from(
                                                        "project_boq_actuals"
                                                      )
                                                      .update({
                                                        unit_price: price,
                                                        actual_amount:
                                                          q * price,
                                                        note: `fixed · ${q}×${price}=${q * price}`,
                                                      })
                                                      .eq("id", a.id);
                                                  if (error)
                                                    setMsg(error.message);
                                                  else {
                                                    setMsg(
                                                      `แก้ราคาแล้ว: ${q} × ${price} = ${q * price}`
                                                    );
                                                    await loadCompareTags();
                                                  }
                                                })();
                                              }}
                                            >
                                              แก้ราคา
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            className="text-red-300 hover:underline"
                                            onClick={(ev) => {
                                              ev.stopPropagation();
                                              void deleteBoqActual(a.id);
                                            }}
                                          >
                                            ลบ
                                          </button>
                                        </span>
                                      </li>
                                    );
                                  })}
                                  <li className="text-slate-400 pt-1">
                                    รวมต้นทุนจริง ={" "}
                                    <strong className="text-slate-200">
                                      {sumAmt.toLocaleString("th-TH")}
                                    </strong>
                                    {" "}บาท (บวกทุกรายการ)
                                  </li>
                                </ul>
                              )}
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                {/* กราฟแท่งเปรียบเทียบ */}
                <div className="mt-3 space-y-2 px-1">
                  {compareTags.slice(0, 12).map((t) => {
                    const key = t.tag.trim().replace(/\s+/g, " ").toLowerCase();
                    const acts = boqActuals.filter(
                      (a) =>
                        a.boq_tag.trim().replace(/\s+/g, " ").toLowerCase() ===
                        key
                    );
                    let sumAmt = 0;
                    for (const a of acts) {
                      const q = Number(a.actual_qty) || 0;
                      const up = Number(a.unit_price) || 0;
                      const am = Number(a.actual_amount) || 0;
                      sumAmt += up > 0 && q > 0 ? q * up : am;
                    }
                    const maxV = Math.max(t.amount, sumAmt, 1);
                    return (
                      <div key={"bar-" + t.tag} className="text-[10px]">
                        <div className="truncate text-slate-400 mb-0.5">
                          {t.tag}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 text-slate-500">BOQ</span>
                          <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-sky-500/70"
                              style={{
                                width: `${(t.amount / maxV) * 100}%`,
                              }}
                            />
                          </div>
                          <span className="w-16 text-right tabular-nums">
                            {t.amount.toLocaleString("th-TH")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="w-8 text-slate-500">จริง</span>
                          <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                sumAmt > t.amount
                                  ? "bg-red-500/70"
                                  : "bg-emerald-500/70"
                              }`}
                              style={{
                                width: `${(sumAmt / maxV) * 100}%`,
                              }}
                            />
                          </div>
                          <span className="w-16 text-right tabular-nums">
                            {sumAmt.toLocaleString("th-TH")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* บอร์ดเครื่องมือกลาง */}
          {orgId && (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-3">
              <div className="flex flex-wrap justify-between gap-2 items-center">
                <div className="text-sm font-medium text-amber-100">
                  บอร์ดเครื่องมือกลาง (ทุกไซต์ในบริษัท)
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() =>
                      void (async () => {
                        const { fetchOrgToolBoard } = await import(
                          "@/lib/site-ops"
                        );
                        if (!orgId) return;
                        setToolBoard(await fetchOrgToolBoard(orgId));
                      })()
                    }
                  >
                    โหลดบอร์ด
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => printToolBoard()}
                  >
                    พิมพ์ / PDF
                  </button>
                </div>
              </div>
              <input
                className={input}
                placeholder="ค้นหาชื่อเครื่องมือ..."
                value={toolBoardQ}
                onChange={(e) => setToolBoardQ(e.target.value)}
              />
              <p className="text-[11px] text-slate-400">
                รวมจากสต็อกเครื่องมือทุกโปรเจกต์ใน organization เดียวกัน —
                ยืม/คืน/ย้ายยังใช้คำสั่งแท็บของ
              </p>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] text-slate-400 border-b border-white/10">
                      <th className="p-2">เครื่องมือ</th>
                      <th className="p-2 text-right">รวม</th>
                      <th className="p-2">อยู่ที่ไซต์</th>
                    </tr>
                  </thead>
                  <tbody>
                    {toolBoard
                      .filter((t) => {
                        const q = toolBoardQ.trim().toLowerCase();
                        if (!q) return true;
                        return t.toolName.toLowerCase().includes(q);
                      })
                      .map((t) => (
                      <tr key={t.toolName} className="border-b border-white/5">
                        <td className="p-2 font-medium">{t.toolName}</td>
                        <td className="p-2 text-right tabular-nums">
                          {t.totalQty}
                          {t.unit ? ` ${t.unit}` : ""}
                        </td>
                        <td className="p-2 text-slate-400">
                          {t.locations
                            .map(
                              (l) =>
                                `${l.projectName} (${l.qty})`
                            )
                            .join(" · ") || "—"}
                        </td>
                      </tr>
                    ))}
                    {toolBoard.filter((t) => {
                      const q = toolBoardQ.trim().toLowerCase();
                      if (!q) return true;
                      return t.toolName.toLowerCase().includes(q);
                    }).length === 0 && (
                      <tr>
                        <td
                          colSpan={3}
                          className="p-3 text-slate-500"
                        >
                          กดโหลดบอร์ด — หรือยังไม่มีสต็อกประเภทเครื่องมือ
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

{tab === "events" && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            งานเพิ่มเติม / เหตุการณ์ / รายงานปัญหา — คอมเมนต์ต่อได้ · รูปติดรายงานวัน
          </p>
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-2 gap-2">
            <div>
              <label className={label}>ประเภท</label>
              <select className={input} value={evType} onChange={(e) => setEvType(e.target.value)}>
                {Object.entries(EVENT_TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>วันที่รายงาน</label>
              <input
                className={input}
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
              />
            </div>
            <div>
              <label className={label}>ผู้บันทึก</label>
              <input
                className={input}
                value={evRecorder}
                onChange={(e) => setEvRecorder(e.target.value)}
                placeholder="ชื่อผู้บันทึก"
              />
            </div>
            <div>
              <label className={label}>จำนวนเงิน (ถ้ามี)</label>
              <input className={input} type="number" value={evAmount} onChange={(e) => setEvAmount(e.target.value)} />
            </div>
            <div>
              <label className={label}>สถานะการเงิน</label>
              <select
                className={input}
                value={evFinancePayer}
                onChange={(e) =>
                  setEvFinancePayer(e.target.value as "" | "company" | "owner")
                }
              >
                <option value="">ไม่ผูกการเงิน</option>
                <option value="company">บริษัทจ่าย → วางแผนจ่าย (รอชำระ)</option>
                <option value="owner">เจ้าของโครงการจ่าย → วางแผนรับ (รอเรียกเก็บ)</option>
              </select>
            </div>
            <div>
              <label className={label}>ยอดส่งการเงิน (บาท)</label>
              <input
                className={input}
                type="number"
                value={evFinanceAmount}
                onChange={(e) => setEvFinanceAmount(e.target.value)}
                placeholder={evAmount ? `ใช้ยอด ${evAmount} ถ้าเว้นว่าง` : "ระบุยอด"}
              />
              <p className="mt-1 text-[10px] text-slate-500">
                เว้นว่าง = ใช้จำนวนเงินด้านบน · ส่งเข้าหน้าการเงินเมื่อบันทึก
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className={label}>หัวข้อ *</label>
              <input className={input} value={evTitle} onChange={(e) => setEvTitle(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>รายละเอียด (ขึ้นบรรทัดใหม่ได้)</label>
              <textarea
                className={`${input} min-h-[100px]`}
                value={evDetail}
                onChange={(e) => setEvDetail(e.target.value)}
                placeholder="รายละเอียดปัญหา / เหตุการณ์..."
              />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>แนบรูปจากเครื่อง</label>
              <input
                type="file"
                accept="image/*"
                className="text-xs text-slate-400"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  void (async () => {
                    try {
                      setMsg("กำลังอัปโหลดรูป...");
                      const { url } = await uploadSitePhoto({
                        projectId,
                        file: f,
                        folder: "events",
                      });
                      setEvPhoto(url);
                      setMsg("อัปโหลดรูปเหตุการณ์แล้ว");
                    } catch (err: unknown) {
                      setMsg(
                        err instanceof Error
                          ? err.message
                          : "อัปโหลดรูปไม่สำเร็จ"
                      );
                    }
                  })();
                }}
              />
              {evPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={evPhoto}
                  alt="preview"
                  className="mt-2 h-24 rounded-lg object-cover border border-white/10"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} onClick={() => void saveEvent()}>
                {editingEventId ? "บันทึกการแก้ไข" : "บันทึกเหตุการณ์"}
              </button>
              {editingEventId && (
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => {
                    setEditingEventId(null);
                    setEvTitle("");
                    setEvDetail("");
                    setEvPhoto("");
                    setEvAmount("");
                  }}
                >
                  ยกเลิกแก้
                </button>
              )}
            </div>
          </div>
          <ul className="space-y-3">
            {events.map((e) => (
              <li key={e.id} className="rounded-xl border border-white/10 p-3 text-sm space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-medium">{e.title}</div>
                    <div className="text-xs text-slate-500">
                      {e.event_date} · {EVENT_TYPE_LABEL[e.event_type] || e.event_type}
                      {Number(e.amount) > 0
                        ? ` · ${Number(e.amount).toLocaleString("th-TH")} บาท`
                        : ""}
                      {e.recorded_by_name || e.recorded_by_email
                        ? ` · โดย ${e.recorded_by_name || e.recorded_by_email}`
                        : ""}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="text-[10px] px-2 py-1 rounded border border-white/20 text-slate-300"
                      onClick={() => {
                        setEditingEventId(e.id);
                        setEvTitle(e.title);
                        setEvType(e.event_type);
                        setEvDetail(e.detail || "");
                        setEvAmount(String(e.amount || ""));
                        setEvDate(e.event_date);
                        setEvPhoto(e.photo_url || "");
                        setEvRecorder(e.recorded_by_name || "");
                      }}
                    >
                      แก้
                    </button>
                    <button
                      type="button"
                      className="text-[10px] px-2 py-1 rounded border border-red-500/40 text-red-300"
                      onClick={() => void deleteEvent(e.id)}
                    >
                      ลบ
                    </button>
                    <button
                      type="button"
                      className="text-[10px] px-2 py-1 rounded border border-sky-500/40 text-sky-200"
                      onClick={() => void loadComments(e.id)}
                    >
                      คอมเมนต์
                    </button>
                  </div>
                </div>
                {e.detail && (
                  <div className="text-xs text-slate-400 whitespace-pre-wrap">{e.detail}</div>
                )}
                {e.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={e.photo_url}
                    alt=""
                    className="h-28 rounded-lg object-cover border border-white/10"
                  />
                )}
                {(eventComments[e.id] || []).length > 0 && (
                  <ul className="space-y-1 border-t border-white/5 pt-2">
                    {(eventComments[e.id] || []).map((c) => {
                      const parts = (c.body || "").split("[รูป]\n");
                      const text = parts[0];
                      const img = parts[1] ? parts[1].trim() : "";
                      return (
                      <li key={c.id} className="text-[11px] text-slate-400">
                        <span className="text-slate-300">
                          {c.author_name || c.author_email || "user"}
                        </span>
                        {": "}
                        <span className="whitespace-pre-wrap">{text}</span>
                        {img && (
                          <div className="mt-1 inline-block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img}
                              alt=""
                              className="h-20 rounded object-cover border border-white/10"
                            />
                            <div>
                              <a
                                href={img}
                                download={`comment-${c.id.slice(0, 8)}.jpg`}
                                className="text-[10px] text-sky-300 hover:underline"
                              >
                                โหลดรูป
                              </a>
                            </div>
                          </div>
                        )}
                        <span className="text-slate-600">
                          {" "}
                          · {new Date(c.created_at).toLocaleString("th-TH")}
                        </span>
                      </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    className={`${input} flex-1 text-xs min-w-[8rem]`}
                    placeholder="แสดงความคิดเห็น..."
                    value={commentDraft[e.id] || ""}
                    onChange={(ev) =>
                      setCommentDraft((p) => ({
                        ...p,
                        [e.id]: ev.target.value,
                      }))
                    }
                  />
                  <label className="text-[10px] px-2 py-1 rounded border border-white/20 text-slate-300 cursor-pointer">
                    แนบรูป
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(ev) => {
                        const f = ev.target.files?.[0];
                        if (!f) return;
                        void (async () => {
                          try {
                            const { url } = await uploadSitePhoto({
                              projectId,
                              file: f,
                              folder: "comments",
                            });
                            setCommentDraft((p) => ({
                              ...p,
                              [e.id]:
                                (p[e.id] || "") +
                                (p[e.id] ? "\n" : "") +
                                `[รูป]\n${url}`,
                            }));
                          } catch (err: unknown) {
                            setMsg(
                              err instanceof Error
                                ? err.message
                                : "อัปโหลดรูปคอมเมนต์ไม่สำเร็จ"
                            );
                          }
                        })();
                        ev.target.value = ""
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => void postComment(e.id)}
                  >
                    ส่ง
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "photos" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              ตรวจบ้านระหว่างก่อสร้าง — แยกจากโจทย์ถ่ายรูปด้านล่าง
            </p>
            <button
              type="button"
              className={btn}
              disabled={qcLoading}
              onClick={() => void handleLoadStandardQc()}
            >
              {qcLoading ? "กำลังโหลด..." : "โหลดชุดมาตรฐาน QC"}
            </button>
          </div>
          <QcInspectionBoard
            projectName={projectName}
            items={qcItems}
            busy={qcLoading}
            onStatusChange={(id, st) => void handleQcStatus(id, st)}
            onAddCustom={(d) => void handleAddCustomQc(d)}
            onUploadPhoto={(id, file, kind) => void handleQcUpload(id, file, kind)}
          />
          <div className="border-t border-white/10 pt-4">
            <p className="text-sm font-medium text-white mb-2">โจทย์ถ่ายรูป / ภารกิจภาพ</p>
          </div>
          <p className="text-xs text-slate-400">
            ภาพถ่ายจุดสำคัญ — ตั้งโจทย์ (ภารกิจ) แล้วให้ทีมถ่ายเก็บตามรายการ · พิมพ์รายงานได้
          </p>
          <div className="rounded-2xl border border-white/10 p-4 flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-[12rem]">
              <label className={label}>โจทย์ใหม่ เช่น เหล็กเสริมฐานราก</label>
              <input
                className={input}
                value={newMissionTitle}
                onChange={(e) => setNewMissionTitle(e.target.value)}
              />
            </div>
            <button type="button" className={btn} onClick={() => void addMission()}>
              + เพิ่มโจทย์
            </button>
            <button type="button" className={btnGhost} onClick={() => void loadMissions()}>
              โหลดภารกิจ
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() => window.print()}
            >
              พิมพ์ / PDF
            </button>
          </div>
          <div id="photo-missions-print" className="space-y-3">
            {missions.map((m) => {
              const shots = missionShots.filter((s) => s.mission_id === m.id);
              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/10 p-4 space-y-2"
                >
                  <div className="flex flex-wrap justify-between gap-2 items-center">
                    <div>
                      <div className="font-medium text-sm">{m.title}</div>
                      <div className="text-[10px] text-slate-500">
                        {shots.length > 0
                          ? `มีรูป ${shots.length} ใบ · สำเร็จ`
                          : "ยังไม่มีรูป — รอทีมถ่าย"}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <label className="text-[10px] px-2 py-1 rounded-lg border border-sky-500/40 text-sky-200 cursor-pointer">
                        แนบรูป
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void addMissionShot(m.id, f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="text-[10px] px-2 py-1 rounded-lg border border-red-500/40 text-red-300"
                        onClick={() =>
                          void (async () => {
                            if (shots.length > 0) {
                              setMsg(
                                "ลบรูปในโจทย์นี้ให้หมดก่อน แล้วค่อยลบภารกิจ"
                              );
                              return;
                            }
                            if (!confirm(`ลบโจทย์「${m.title}」?`)) return;
                            const supabase = createClient();
                            const { error } = await supabase
                              .from("project_photo_missions")
                              .delete()
                              .eq("id", m.id);
                            if (error) setMsg(error.message);
                            else await loadMissions();
                          })()
                        }
                      >
                        ลบโจทย์
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {shots.map((s) => (
                      <div key={s.id} className="rounded-lg border border-white/10 p-1 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={s.photo_url}
                          alt={m.title}
                          className="h-28 w-full object-cover rounded-md"
                        />
                        <div className="text-[10px] text-slate-500 mt-1 flex justify-between gap-1">
                          <span>
                            {s.taken_at}
                            {s.uploaded_by_email
                              ? ` · ${s.uploaded_by_email}`
                              : ""}
                          </span>
                          <span className="flex gap-1">
                            <a
                              href={s.photo_url}
                              download={`mission-${m.title.slice(0, 20)}-${s.id.slice(0, 6)}.jpg`}
                              className="text-sky-300 hover:underline"
                            >
                              โหลด
                            </a>
                            <button
                              type="button"
                              className="text-red-300 hover:underline"
                              onClick={() =>
                                void (async () => {
                                  if (!confirm("ลบรูปนี้?")) return;
                                  const supabase = createClient();
                                  await supabase
                                    .from("project_photo_mission_shots")
                                    .delete()
                                    .eq("id", s.id);
                                  await loadMissions();
                                })()
                              }
                            >
                              ลบ
                            </button>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {missions.length === 0 && (
              <p className="text-xs text-slate-500">
                ยังไม่มีโจทย์ — กดโหลดภารกิจ หรือเพิ่มโจทย์ใหม่
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-dashed border-white/10 p-4 space-y-2">
            <div className="text-xs text-slate-400">รูปอิสระ (ไม่ผูกโจทย์)</div>
            <input
              className={input}
              value={phCaption}
              onChange={(e) => setPhCaption(e.target.value)}
              placeholder="คำบรรยาย"
            />
            <input
              type="file"
              accept="image/*"
              className="text-xs text-slate-400"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void (async () => {
                  try {
                    setMsg("กำลังอัปโหลดรูป...");
                    const { url } = await uploadSitePhoto({
                      projectId,
                      file: f,
                      folder: "general",
                    });
                    setPhUrl(url);
                    setMsg("อัปโหลดรูปแล้ว — กดบันทึก");
                  } catch (err: unknown) {
                    setMsg(
                      err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ"
                    );
                  }
                })();
              }}
            />
            <button type="button" className={btn} onClick={() => void savePhoto()}>
              บันทึกรูปอิสระ
            </button>
          </div>
        </div>
      )}


      {tab === "report" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 p-4 flex flex-wrap items-end gap-3 print:hidden">
            <div>
              <label className={label}>วันที่รายงาน</label>
              <input
                className={input}
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={btn}
              onClick={() => window.print()}
            >
              พิมพ์ / บันทึก PDF
            </button>
            <p className="text-[11px] text-slate-500 max-w-md">
              เลือก「บันทึกเป็น PDF」ในหน้าพิมพ์ของเบราว์เซอร์ · ติ๊กเลือกรายการด้านล่างก่อนพิมพ์
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 p-3 print:hidden space-y-2">
            <div className="text-xs font-medium text-slate-300">
              เลือกแสดงหมวดรายงาน
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
              {(
                [
                  ["tasks", "1. งานที่เกี่ยวข้องวันนี้ (ต้นสาย–ปลายเหตุ)"],
                  ["stock", "2. ของ — รับเข้า / ย้าย / เบิกใช้ วันนี้"],
                  ["events", "3. งานเพิ่มเติม / เหตุการณ์"],
                  ["photos", "4. รูปหน้างาน"],
                ] as [keyof typeof reportSections, string][]
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportSections[key]}
                    onChange={() =>
                      setReportSections((p) => ({ ...p, [key]: !p[key] }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportSections({
                    tasks: true,
                    stock: true,
                    events: true,
                    photos: true,
                  })
                }
              >
                หมวดทั้งหมด
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportSections({
                    tasks: false,
                    stock: false,
                    events: false,
                    photos: false,
                  })
                }
              >
                ซ่อนหมวดทั้งหมด
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 p-3 print:hidden space-y-2">
            <div className="text-xs font-medium text-slate-300">
              กรองประเภทงาน (ชิ้นใหญ่)
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
              {(
                [
                  ["normal", "งานทั่วไป"],
                  ["work_plan", "แผนทำงานเป็นขั้น"],
                  ["inspection", "แผนตรวจงาน"],
                  ["material_order", "จากคำสั่งวัสดุ/เครื่องมือ · สั่งซื้อ"],
                  ["transfer", "จากคำสั่งวัสดุ/เครื่องมือ · ย้าย/ยืม/คืน"],
                ] as [keyof typeof reportTypeFilter, string][]
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportTypeFilter[key]}
                    onChange={() =>
                      setReportTypeFilter((p) => ({ ...p, [key]: !p[key] }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportTypeFilter({
                    normal: true,
                    work_plan: true,
                    inspection: true,
                    material_order: true,
                    transfer: true,
                  })
                }
              >
                ประเภททั้งหมด
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportTypeFilter({
                    normal: true,
                    work_plan: true,
                    inspection: true,
                    material_order: false,
                    transfer: false,
                  })
                }
              >
                เฉพาะงานหน้างาน
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportTypeFilter({
                    normal: false,
                    work_plan: false,
                    inspection: false,
                    material_order: true,
                    transfer: true,
                  })
                }
              >
                เฉพาะคำสั่งวัสดุ/เครื่องมือ
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 p-3 print:hidden space-y-2">
            <div className="text-xs font-medium text-slate-300">
              เลือกรายการที่แสดงในรายงาน / PDF
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
              {(
                [
                  ["category", "หมวด/ประเภท/Tag"],
                  ["schedule", "วันแผน·จบจริง"],
                  ["people", "ผู้สั่ง·ผู้รับผิดชอบ"],
                  ["material", "วัสดุ/จำนวน"],
                  ["orderStatus", "สถานะสั่งซื้อ"],
                  ["route", "เส้นทางย้าย/ยืม"],
                  ["checklist", "ขั้นงาน"],
                  ["submitter", "ผู้ส่งงาน"],
                  ["evidence", "รูปหลักฐาน"],
                  ["movements", "เคลื่อนไหวคลัง"],
                  ["note", "หมายเหตุ"],
                  ["stockBooks", "สมุดเข้า-ออกวันนี้"],
                  ["events", "เหตุการณ์"],
                  ["photos", "รูปหน้างาน"],
                ] as [keyof typeof reportFields, string][]
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportFields[key]}
                    onChange={() =>
                      setReportFields((p) => ({ ...p, [key]: !p[key] }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportFields((p) =>
                    Object.fromEntries(
                      Object.keys(p).map((k) => [k, true])
                    ) as typeof p
                  )
                }
              >
                เลือกทั้งหมด
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  setReportFields((p) =>
                    Object.fromEntries(
                      Object.keys(p).map((k) => [k, false])
                    ) as typeof p
                  )
                }
              >
                ซ่อนทั้งหมด
              </button>
            </div>
          </div>

          <div
            id="site-daily-report"
            className="rounded-2xl border border-white/10 bg-[#0B0F1A] p-5 space-y-5 print:border-0 print:bg-white print:text-black"
          >
            <div className="border-b border-white/10 print:border-slate-300 pb-3">
              <div className="text-[11px] uppercase tracking-wider text-violet-300 print:text-slate-600">
                รายงานผลงานประจำวัน
              </div>
              <h2 className="text-lg font-semibold mt-1 print:text-black">
                {meta?.name || "โปรเจกต์"}
              </h2>
              <p className="text-sm text-slate-400 print:text-slate-700 mt-1">
                วันที่ {reportDate}
                {meta?.target_end_date
                  ? ` · วันจบแผน ${meta.target_end_date}`
                  : ""}
              </p>
            </div>

            {/* KPI */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(() => {
                const dayTasks = tasks.filter((tk) => {
                  const dates = [tk.planned_start, tk.planned_end, tk.actual_end].filter(Boolean);
                  return dates.includes(reportDate) && matchReportTaskType(tk);
                });
                const done = dayTasks.filter((tk) => tk.status === "done").length;
                const received = tasks.filter(
                  (tk) =>
                    (tk.task_type === "material_order" || tk.task_type === "transfer") &&
                    matchReportTaskType(tk) &&
                    tk.order_status === "received" &&
                    (tk.actual_end === reportDate || tk.planned_end === reportDate)
                ).length;
                const dayEvents = events.filter((e) => e.event_date === reportDate);
                return (
                  <>
                    <div className="rounded-xl border border-white/10 p-3 print:border-slate-300">
                      <div className="text-[10px] text-slate-500">งานในวันนี้</div>
                      <div className="text-lg font-bold print:text-black">{dayTasks.length}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3 print:border-slate-300">
                      <div className="text-[10px] text-slate-500">เสร็จวันนี้</div>
                      <div className="text-lg font-bold text-emerald-300 print:text-black">{done}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3 print:border-slate-300">
                      <div className="text-[10px] text-slate-500">รับของ/ย้ายสำเร็จ</div>
                      <div className="text-lg font-bold text-sky-300 print:text-black">{received}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3 print:border-slate-300">
                      <div className="text-[10px] text-slate-500">เหตุการณ์</div>
                      <div className="text-lg font-bold print:text-black">{dayEvents.length}</div>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Tasks — รายละเอียดต้นสายปลายเหตุ */}
            {reportSections.tasks && (
            <section>
              <h3 className="text-sm font-semibold text-violet-200 print:text-black mb-2">
                1. งานที่เกี่ยวข้องวันนี้ (ตรวจสอบได้ต้นสาย–ปลายเหตุ)
              </h3>
              <ul className="space-y-2.5 text-xs">
                {tasks
                  .filter((tk) => {
                    const dates = [
                      tk.planned_start,
                      tk.planned_end,
                      tk.actual_end,
                    ].filter(Boolean);
                    return dates.includes(reportDate) && matchReportTaskType(tk);
                  })
                  .map((tk) => {
                    const checklist = items.filter((i) => i.task_id === tk.id);
                    const doneN = checklist.filter((i) => i.is_done).length;
                    const evs = evidence.filter((e) => e.task_id === tk.id);
                    const movs = movements.filter(
                      (m) =>
                        m.date === reportDate &&
                        (m.note?.includes(tk.title) ||
                          m.itemName ===
                            (tk as { boq_item_name?: string }).boq_item_name ||
                          m.itemName === tk.title)
                    );
                    const ext = tk as ProjectTask & {
                      order_status?: string;
                      order_lines?: OrderLine[];
                      boq_tag?: string;
                      boq_item_name?: string;
                      qty_actual?: number;
                      quantity_note?: string;
                      transfer_kind?: string;
                      source_project_id?: string;
                      target_project_id?: string;
                      target_project_name?: string;
                      ordered_by_name?: string;
                      last_actor_email?: string;
                      note?: string;
                      unit?: string;
                    };
                    const srcName = resolveProjectName(
                      ext.source_project_id,
                      (ext as { source_project_name?: string }).source_project_name
                    );
                    const tgtName = resolveProjectName(
                      ext.target_project_id,
                      ext.target_project_name
                    );
                    const kind = ext.transfer_kind;
                    const transferRoute =
                      tk.task_type === "transfer"
                        ? kind === "borrow"
                          ? `ยืม: ${srcName} → ${tgtName}`
                          : kind === "return"
                            ? `คืน: ${srcName} → ${tgtName}`
                            : `เคลื่อนย้าย: ${srcName} → ${tgtName}`
                        : null;
                    const lines = Array.isArray(ext.order_lines)
                      ? ext.order_lines
                      : [];
                    return (
                    <li
                      key={tk.id}
                      className="rounded-xl border border-white/10 px-3 py-2.5 print:border-slate-300 print:text-black space-y-1.5"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium text-sm">{tk.title}</span>
                        <span className="text-[10px] text-slate-400">
                          {TASK_STATUS_LABEL[tk.status]} · {pct(tk.percent)}
                        </span>
                      </div>
                      <div className="text-slate-500 print:text-slate-600 space-y-0.5">
                        {reportFields.category && (
                        <div>
                          ประเภท:{" "}
                          {TASK_TYPE_LABEL[tk.task_type as TaskType] ||
                            tk.task_type ||
                            "งานทั่วไป"}
                          {" · "}
                          หมวด: {tk.work_category || "—"}
                          {tk.work_group ? ` / ${tk.work_group}` : ""}
                          {ext.boq_tag ? ` · Tag BOQ: ${ext.boq_tag}` : ""}
                        </div>
                        )}
                        {reportFields.schedule && (
                        <div>
                          แผน: {tk.planned_start || "—"} →{" "}
                          {tk.planned_end || "—"}
                          {tk.actual_end
                            ? ` · จบจริง ${tk.actual_end}`
                            : ""}
                        </div>
                        )}
                        {reportFields.submitter &&
                          ((tk as { submitted_by_name?: string }).submitted_by_name ||
                            (tk as { submitted_by_email?: string }).submitted_by_email) && (
                          <div className="text-[11px] text-slate-400">
                            ผู้ส่งงาน:{" "}
                            {(tk as { submitted_by_name?: string }).submitted_by_name ||
                              (tk as { submitted_by_email?: string }).submitted_by_email}
                            {(tk as { submitted_at?: string }).submitted_at
                              ? ` · ${new Date(String((tk as { submitted_at?: string }).submitted_at)).toLocaleString("th-TH")}`
                              : ""}
                          </div>
                        )}
                        {reportFields.people && (
                        <div>
                          ผู้สั่ง: {ext.ordered_by_name || "—"}
                          {" · "}
                          ผู้รับผิดชอบ: {tk.assignee_name || "—"}
                          {ext.last_actor_email
                            ? ` · ทำล่าสุด: ${ext.last_actor_email}`
                            : ""}
                        </div>
                        )}
                        {reportFields.material &&
                          (ext.boq_item_name ||
                          ext.qty_actual ||
                          ext.quantity_note) && (
                          <div>
                            วัสดุ/จำนวน: {ext.boq_item_name || tk.title}
                            {ext.qty_actual
                              ? ` × ${ext.qty_actual}`
                              : ""}
                            {ext.unit ? ` ${ext.unit}` : ""}
                            {ext.quantity_note
                              ? ` (${ext.quantity_note})`
                              : ""}
                          </div>
                        )}
                        {reportFields.orderStatus &&
                          tk.task_type === "material_order" && (
                          <div>
                            สถานะสั่งซื้อ:{" "}
                            {ORDER_STATUS_LABEL[
                              (ext.order_status ||
                                "planned") as OrderStatus
                            ] || ext.order_status}
                            {lines.length > 0 && (
                              <span>
                                {" · รายการย่อย: "}
                                {lines
                                  .map(
                                    (l) =>
                                      `${l.name}×${l.qty}${
                                        l.line_status
                                          ? `(${l.line_status})`
                                          : ""
                                      }`
                                  )
                                  .join(", ")}
                              </span>
                            )}
                          </div>
                        )}
                        {reportFields.route && transferRoute && (
                          <div className="text-sky-200/90 print:text-black font-medium">
                            เส้นทาง: {transferRoute}
                          </div>
                        )}
                        {reportFields.checklist && checklist.length > 0 && (
                          <div>
                            ขั้นงาน: {doneN}/{checklist.length} เสร็จ
                            <ul className="mt-0.5 pl-3 list-disc text-[10px]">
                              {checklist.map((c) => (
                                <li key={c.id}>
                                  {c.is_done ? "✓" : "○"} {c.title}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {reportFields.evidence && evs.length > 0 && (
                          <div>
                            หลักฐานรูป: {evs.length} ใบ
                            {evs.map((e) => (
                              <span key={e.id} className="ml-1">
                                [{e.status_label || "รูป"}]
                              </span>
                            ))}
                          </div>
                        )}
                        {reportFields.movements && movs.length > 0 && (
                          <div>
                            การเคลื่อนไหวคลังวันนี้:
                            <ul className="mt-0.5 pl-3 list-disc text-[10px]">
                              {movs.map((m) => (
                                <li key={m.id}>
                                  {m.command} · {m.itemName} × {m.qty}
                                  {m.route ? ` · ${m.route}` : ""}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {reportFields.note && ext.note && (
                          <div className="text-slate-400">
                            หมายเหตุ: {ext.note}
                          </div>
                        )}
                      </div>
                    </li>
                    );
                  })}
                {tasks.filter((tk) => {
                  const dates = [tk.planned_start, tk.planned_end, tk.actual_end].filter(Boolean);
                  return dates.includes(reportDate) && matchReportTaskType(tk);
                }).length === 0 && (
                  <li className="text-slate-500">ไม่มีงานที่ผูกวันนี้</li>
                )}
              </ul>
            </section>
            )}

            {/* Materials — ชื่อ + จำนวนจากสมุด */}
            {reportSections.stock && (
            <>
            <section>
              <h3 className="text-sm font-semibold text-violet-200 print:text-black mb-2">
                2. ของ — รับเข้า / ย้าย / เบิกใช้ วันนี้
              </h3>
              <ul className="space-y-1.5 text-xs">
                {movements
                  .filter((m) => m.date === reportDate)
                  .map((m) => (
                    <li
                      key={m.id}
                      className="rounded-lg border border-white/10 px-3 py-2 print:border-slate-300 print:text-black"
                    >
                      <span
                        className={
                          m.direction === "in"
                            ? "text-emerald-300 print:text-black"
                            : "text-red-300 print:text-black"
                        }
                      >
                        {m.direction === "in" ? "เข้า" : "ออก"} · {m.command}
                      </span>
                      {" · "}
                      <span className="font-medium">{m.itemName}</span>
                      <span className="text-slate-500 print:text-slate-600">
                        {" "}
                        × {m.qty}
                        {m.unit ? ` ${m.unit}` : ""}
                      </span>
                      {(m.fromSite || m.toSite || m.counterparty) && (
                        <div className="text-[11px] text-slate-500 print:text-slate-600 mt-0.5">
                          {m.direction === "in"
                            ? `จาก: ${m.fromSite || m.counterparty || "—"} → ไซต์นี้ (${meta?.name || "โปรเจกต์"})`
                            : `จาก: ไซต์นี้ (${meta?.name || "โปรเจกต์"}) → ${m.toSite || m.counterparty || "—"}`}
                        </div>
                      )}
                      {m.note && (
                        <div className="text-[10px] text-slate-600">{m.note}</div>
                      )}
                    </li>
                  ))}
                {movements.filter((m) => m.date === reportDate).length === 0 &&
                  tasks
                    .filter(
                      (tk) =>
                        (tk.task_type === "material_order" ||
                          tk.task_type === "transfer") &&
                        tk.order_status === "received" &&
                        (tk.actual_end === reportDate ||
                          tk.planned_end === reportDate)
                    )
                    .map((tk) => (
                      <li
                        key={tk.id}
                        className="rounded-lg border border-white/10 px-3 py-2 print:border-slate-300 print:text-black"
                      >
                        {tk.title}
                        <span className="text-slate-500">
                          {(() => {
                            const lines = (
                              tk as ProjectTask & { order_lines?: OrderLine[] }
                            ).order_lines;
                            if (Array.isArray(lines) && lines.length) {
                              return (
                                " · " +
                                lines
                                  .map(
                                    (l) =>
                                      `${l.name} × ${l.qty}${
                                        l.unit ? ` ${l.unit}` : ""
                                      }`
                                  )
                                  .join(", ")
                              );
                            }
                            return tk.quantity_note
                              ? ` · ${tk.quantity_note}`
                              : "";
                          })()}
                        </span>
                      </li>
                    ))}
                {movements.filter((m) => m.date === reportDate).length === 0 &&
                  tasks.filter(
                    (tk) =>
                      (tk.task_type === "material_order" ||
                        tk.task_type === "transfer") &&
                      tk.order_status === "received" &&
                      (tk.actual_end === reportDate ||
                        tk.planned_end === reportDate)
                  ).length === 0 && (
                    <li className="text-slate-500">ไม่มีรายการของวันนี้</li>
                  )}
              </ul>
            </section>

            <p className="text-[11px] text-slate-500 print:text-slate-600 -mt-2">
              คงเหลือในสต็อกตอนนี้ {stock.length} รายการ (วัสดุ{" "}
              {stock.filter((s) => s.asset_kind === "material").length} · เครื่องมือ{" "}
              {stock.filter((s) => s.asset_kind === "tool").length})
            </p>
            </>
            )}

            {/* Events */}
            {reportSections.events && (
            <section>
              <h3 className="text-sm font-semibold text-violet-200 print:text-black mb-2">
                3. งานเพิ่มเติม / เหตุการณ์
              </h3>
              <ul className="space-y-1.5 text-xs">
                {events
                  .filter((e) => e.event_date === reportDate)
                  .map((e) => (
                    <li
                      key={e.id}
                      className="rounded-lg border border-white/10 px-3 py-2 print:border-slate-300 print:text-black"
                    >
                      <span className="font-medium">{e.title}</span>
                      <span className="text-slate-500">
                        {" "}
                        · {EVENT_TYPE_LABEL[e.event_type] || e.event_type}
                        {Number(e.amount) > 0
                          ? ` · ${Number(e.amount).toLocaleString("th-TH")} บาท`
                          : ""}
                        {e.recorded_by_name || e.recorded_by_email
                          ? ` · โดย ${e.recorded_by_name || e.recorded_by_email}`
                          : ""}
                      </span>
                      {e.detail && (
                        <div className="text-slate-500 mt-0.5 whitespace-pre-wrap">
                          {e.detail}
                        </div>
                      )}
                      {e.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={e.photo_url}
                          alt=""
                          className="mt-2 h-28 rounded-md object-cover print:h-32"
                        />
                      )}
                    </li>
                  ))}
                {events.filter((e) => e.event_date === reportDate).length === 0 && (
                  <li className="text-slate-500">ไม่มีเหตุการณ์วันนี้</li>
                )}
              </ul>
            </section>
            )}

            {/* Photos */}
            {reportSections.photos && (
            <section className="print:break-inside-avoid">
              <h3 className="text-sm font-semibold text-violet-200 print:text-black mb-2">
                4. รูปหน้างาน
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {photos
                  .filter((ph) => ph.taken_at === reportDate)
                  .map((ph) => (
                    <div
                      key={ph.id}
                      className="rounded-lg border border-white/10 p-2 text-[10px] print:border-slate-300"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ph.photo_url}
                        alt={ph.caption || "site"}
                        className="w-full h-24 object-cover rounded-md bg-black/20"
                      />
                      <div className="mt-1 text-slate-400 print:text-slate-600 truncate">
                        {ph.caption || "รูป"}
                      </div>
                    </div>
                  ))}
              </div>
              {photos.filter((ph) => ph.taken_at === reportDate).length === 0 && (
                <p className="text-xs text-slate-500">ไม่มีรูปที่ลงวันที่นี้</p>
              )}
            </section>
            )}

            <div className="pt-4 border-t border-white/10 print:border-slate-300 text-[10px] text-slate-500 print:text-slate-600">
              สร้างจากระบบคุมไซต์ · {new Date().toLocaleString("th-TH")}
            </div>
          </div>

          <style
            dangerouslySetInnerHTML={{
              __html: `
@media print {
  body * { visibility: hidden; }
  #site-daily-report, #site-daily-report * { visibility: visible; }
  #site-daily-report {
    position: absolute;
    left: 0; top: 0; width: 100%;
    background: white !important;
    color: black !important;
  }
}
`,
            }}
          />
        </div>
      )}

      {/* Modal ปฏิเสธบางส่วน */}
      {rejectUi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-4 shadow-xl space-y-3">
            <div className="text-sm font-medium text-white">
              ปฏิเสธรายการ · {rejectUi.name}
            </div>
            <p className="text-[11px] text-slate-400">
              ระบุจำนวนที่ปฏิเสธ (ส่วนที่เหลือจะรับเข้าสต็อกเมื่อกดรับของแล้ว)
            </p>
            <div>
              <label className={label}>
                จำนวนปฏิเสธ (สูงสุด {rejectUi.maxQty}
                {rejectUi.unit ? ` ${rejectUi.unit}` : ""})
              </label>
              <input
                className={input}
                type="number"
                min={0}
                max={rejectUi.maxQty}
                value={rejectQty}
                onChange={(e) => setRejectQty(e.target.value)}
              />
            </div>
            <div>
              <label className={label}>สาเหตุ</label>
              <input
                className={input}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="เสียหาย / ไม่ตรงสเปก / ขาด..."
              />
            </div>
            <div>
              <label className={label}>จัดการ</label>
              <select
                className={input}
                value={rejectDisp}
                onChange={(e) =>
                  setRejectDisp(e.target.value as RejectDisposition)
                }
              >
                <option value="return_supplier">ส่งคืน</option>
                <option value="office">เก็บเข้าออฟฟิศ</option>
                <option value="destroy">ทำลายทิ้ง</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                className={btn}
                onClick={() => {
                  const task = tasks.find((x) => x.id === rejectUi.taskId);
                  if (!task) return;
                  void setOrderLineStatus(task, rejectUi.lineIndex, "rejected", {
                    reason: rejectReason,
                    disposition: rejectDisp,
                    rejectQty: Number(rejectQty) || rejectUi.maxQty,
                  });
                }}
              >
                บันทึกปฏิเสธ
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() => setRejectUi(null)}
              >
                ยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
