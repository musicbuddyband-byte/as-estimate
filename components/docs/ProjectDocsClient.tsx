"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/docs/ProjectDocsClient.tsx
 * เอกสาร & ข้อมูลโครงการสำคัญ
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loadDocsSummary,
  listChecklists,
  createChecklist,
  listHandoverItems,
  addHandoverItem,
  updateHandoverItem,
  updateChecklist,
  deleteHandoverItem,
  deleteChecklist,
  listMaterialSpecs,
  upsertMaterialSpec,
  deleteMaterialSpec,
  listServicePlans,
  createServicePlan,
  listServiceVisits,
  upsertServiceVisit,
  listServiceTickets,
  upsertServiceTicket,
  listDrawings,
  upsertDrawing,
  deleteDrawing,
  listHandoverPhotos,
  addHandoverPhoto,
  deleteHandoverPhoto,
  listSpecFiles,
  addSpecFile,
  listDrawingFiles,
  addDrawingFile,
  type DocsSummary,
  type HandoverChecklist,
  type HandoverItem,
  type MaterialSpec,
  type ServicePlan,
  type ServiceVisit,
  type ServiceTicket,
  type ProjectDrawing,
  type DocFileRow,
} from "@/lib/project-docs";
import { uploadSitePhoto } from "@/lib/site-storage";

type Tab = "handover" | "specs" | "service" | "drawings";

const TABS: { key: Tab; label: string }[] = [
  { key: "handover", label: "ตรวจรับก่อนส่งมอบ" },
  { key: "specs", label: "สเปควัสดุ" },
  { key: "service", label: "เซอร์วิสหลังส่งมอบ" },
  { key: "drawings", label: "แบบก่อสร้าง" },
];

const SPEC_CATEGORIES = [
  "สี",
  "กระเบื้อง",
  "สุขภัณฑ์",
  "เฟอร์นิเจอร์",
  "ประตู-หน้าต่าง",
  "ไฟฟ้า",
  "อื่นๆ",
];

const STATUS_LABEL: Record<string, string> = {
  pending: "รอตรวจ",
  pass: "ผ่าน",
  fail: "ไม่ผ่าน",
  na: "N/A",
  fixed: "แก้แล้ว",
  draft: "ร่าง",
  in_progress: "กำลังตรวจ",
  passed: "ผ่านทั้งชุด",
  failed: "ไม่ผ่านทั้งชุด",
  closed: "ปิด",
  scheduled: "นัดแล้ว",
  done: "เสร็จ",
  cancelled: "ยกเลิก",
  open: "เปิด",
  waiting_parts: "รออะไหล่",
  resolved: "แก้แล้ว",
};

function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "emerald" | "rose" | "amber" | "sky";
}) {
  const map = {
    slate: "bg-slate-800 text-slate-300 border-slate-700",
    emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    rose: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    amber: "bg-amber-500/15 text-amber-200 border-amber-500/30",
    sky: "bg-sky-500/15 text-sky-200 border-sky-500/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${map[tone]}`}
    >
      {children}
    </span>
  );
}

function statusTone(s: string): "slate" | "emerald" | "rose" | "amber" | "sky" {
  if (["pass", "passed", "done", "resolved", "closed", "fixed"].includes(s))
    return "emerald";
  if (["fail", "failed", "urgent"].includes(s)) return "rose";
  if (["pending", "open", "in_progress", "scheduled", "waiting_parts"].includes(s))
    return "amber";
  return "slate";
}

function ProjectDocsClientInner({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<Tab>("handover");
  const [projectName, setProjectName] = useState("");
  const [inspectorLabel, setInspectorLabel] = useState("");
  const [summary, setSummary] = useState<DocsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // handover
  const [checklists, setChecklists] = useState<HandoverChecklist[]>([]);
  const [activeClId, setActiveClId] = useState<string>("");
  const [items, setItems] = useState<HandoverItem[]>([]);
  const [newItemName, setNewItemName] = useState("");
  const [newItemCat, setNewItemCat] = useState("ทั่วไป");

  // specs
  const [specs, setSpecs] = useState<MaterialSpec[]>([]);
  const [specForm, setSpecForm] = useState({
    category: "สี",
    name: "",
    brand: "",
    model_code: "",
    color_code: "",
    size_spec: "",
    lot_no: "",
    supplier_name: "",
    supplier_contact: "",
    location_used: "",
    warranty_months: "",
    warranty_note: "",
    return_policy: "",
    notes: "",
  });
  const [editSpecId, setEditSpecId] = useState<string | null>(null);
  const [itemPhotos, setItemPhotos] = useState<Record<string, DocFileRow[]>>({});
  const [expandItem, setExpandItem] = useState<string | null>(null);
  const [specFiles, setSpecFiles] = useState<Record<string, DocFileRow[]>>({});
  const [drawingFiles, setDrawingFiles] = useState<Record<string, DocFileRow[]>>({});
  const [uploading, setUploading] = useState<string | null>(null);

  // service
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [visits, setVisits] = useState<ServiceVisit[]>([]);
  const [tickets, setTickets] = useState<ServiceTicket[]>([]);
  const [visitForm, setVisitForm] = useState({
    title: "เซอร์วิสตามแผน",
    scheduled_at: "",
    technician_name: "",
  });
  const [ticketForm, setTicketForm] = useState({
    subject: "",
    category: "ทั่วไป",
    priority: "normal",
    reporter_name: "",
    reporter_contact: "",
    description: "",
  });

  // drawings
  const [drawings, setDrawings] = useState<ProjectDrawing[]>([]);
  const [drawForm, setDrawForm] = useState({
    title: "",
    drawing_type: "construction",
    discipline: "",
    revision: "A",
    revision_date: "",
    description: "",
  });

  const refreshSummary = useCallback(async () => {
    try {
      setSummary(await loadDocsSummary(projectId));
    } catch {
      /* ignore */
    }
  }, [projectId]);

  const loadBase = useCallback(async () => {
    setLoading(true);
    setMsg("");
    try {
      const supabase = createClient();
      const { data: p } = await supabase
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .maybeSingle();
      setProjectName(p?.name || "");

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("full_name, email")
          .eq("id", user.id)
          .maybeSingle();
        const label =
          (prof as { full_name?: string; email?: string } | null)?.full_name ||
          (prof as { email?: string } | null)?.email ||
          user.email ||
          user.id.slice(0, 8);
        setInspectorLabel(label);
      }

      await refreshSummary();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [projectId, refreshSummary]);

  const loadHandover = useCallback(async () => {
    const list = await listChecklists(projectId);
    setChecklists(list);
    const id = activeClId || list[0]?.id || "";
    if (id) {
      setActiveClId(id);
      setItems(await listHandoverItems(id));
    } else {
      setItems([]);
    }
  }, [projectId, activeClId]);

  const loadSpecs = useCallback(async () => {
    const list = await listMaterialSpecs(projectId);
    setSpecs(list);
    // โหลดไฟล์/รูปทุกสเปคพร้อมกัน
    const map: Record<string, Awaited<ReturnType<typeof listSpecFiles>>> = {};
    await Promise.all(
      list.map(async (sp) => {
        try {
          map[sp.id] = await listSpecFiles(sp.id);
        } catch {
          map[sp.id] = [];
        }
      })
    );
    setSpecFiles(map);
  }, [projectId]);

  const loadService = useCallback(async () => {
    const [p, v, t] = await Promise.all([
      listServicePlans(projectId),
      listServiceVisits(projectId),
      listServiceTickets(projectId),
    ]);
    setPlans(p);
    setVisits(v);
    setTickets(t);
  }, [projectId]);

  const loadDrawings = useCallback(async () => {
    setDrawings(await listDrawings(projectId));
  }, [projectId]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (tab === "handover") void loadHandover().catch((e) => setMsg(String(e.message || e)));
    if (tab === "specs") void loadSpecs().catch((e) => setMsg(String(e.message || e)));
    if (tab === "service") void loadService().catch((e) => setMsg(String(e.message || e)));
    if (tab === "drawings") void loadDrawings().catch((e) => setMsg(String(e.message || e)));
  }, [tab, loadHandover, loadSpecs, loadService, loadDrawings]);

  const itemStats = useMemo(() => {
    const pass = items.filter((i) => i.status === "pass" || i.status === "fixed").length;
    const fail = items.filter((i) => i.status === "fail").length;
    const pending = items.filter((i) => i.status === "pending").length;
    return { pass, fail, pending, total: items.length };
  }, [items]);

  // ──── actions ────

  const onCreateChecklist = async () => {
    try {
      const cl = await createChecklist(projectId);
      setActiveClId(cl.id);
      await loadHandover();
      await refreshSummary();
      setMsg("สร้างชุดตรวจรับแล้ว (มีรายการเริ่มต้น)");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
    }
  };

  const onSetItemStatus = async (id: string, status: string) => {
    try {
      const now = new Date().toISOString();
      const by = inspectorLabel || "ผู้ใช้";
      await updateHandoverItem(id, { status, checked_by: by });
      setItems((prev) =>
        prev.map((x) =>
          x.id === id ? { ...x, status, checked_by: by, checked_at: now } : x
        )
      );
      await refreshSummary();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปเดตไม่สำเร็จ");
    }
  };

  const onAddItem = async () => {
    if (!activeClId || !newItemName.trim()) return;
    try {
      await addHandoverItem(projectId, activeClId, {
        category: newItemCat,
        item_name: newItemName.trim(),
      });
      setNewItemName("");
      setItems(await listHandoverItems(activeClId));
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เพิ่มรายการไม่สำเร็จ");
    }
  };

  const onCloseChecklist = async (status: "passed" | "failed" | "closed") => {
    if (!activeClId) return;
    try {
      await updateChecklist(activeClId, {
        status,
        completed_at: new Date().toISOString().slice(0, 10),
      });
      await loadHandover();
      setMsg("อัปเดตสถานะชุดตรวจแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
    }
  };

  const onDeleteItem = async (id: string, name: string) => {
    if (!confirm(`ลบรายการ「${name}」?\nรูปที่แนบจะถูกลบด้วย`)) return;
    try {
      await deleteHandoverItem(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      setItemPhotos((prev) => {
        const n = { ...prev };
        delete n[id];
        return n;
      });
      await refreshSummary();
      setMsg("ลบรายการแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบรายการไม่สำเร็จ");
    }
  };

  const onDeleteChecklist = async () => {
    if (!activeClId) return;
    const cl = checklists.find((c) => c.id === activeClId);
    if (
      !confirm(
        `ลบทั้งชุดตรวจ「${cl?.title || ""}」รอบ ${cl?.round_no ?? ""}?\nรายการและรูปทั้งหมดในชุดนี้จะถูกลบ`
      )
    )
      return;
    try {
      await deleteChecklist(activeClId);
      setActiveClId("");
      setItems([]);
      setItemPhotos({});
      await loadHandover();
      await refreshSummary();
      setMsg("ลบชุดตรวจแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ลบชุดไม่สำเร็จ");
    }
  };

  const onSaveSpec = async () => {
    if (!specForm.name.trim()) {
      setMsg("ใส่ชื่อรายการสเปค");
      return;
    }
    try {
      await upsertMaterialSpec(
        projectId,
        {
          ...specForm,
          name: specForm.name.trim(),
          warranty_months: specForm.warranty_months
            ? Number(specForm.warranty_months)
            : null,
        },
        editSpecId || undefined
      );
      setEditSpecId(null);
      setSpecForm({
        category: "สี",
        name: "",
        brand: "",
        model_code: "",
        color_code: "",
        size_spec: "",
        lot_no: "",
        supplier_name: "",
        supplier_contact: "",
        location_used: "",
        warranty_months: "",
        warranty_note: "",
        return_policy: "",
        notes: "",
      });
      await loadSpecs();
      await refreshSummary();
      setMsg("บันทึกสเปคแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  };

  const onEditSpec = (s: MaterialSpec) => {
    setEditSpecId(s.id);
    setSpecForm({
      category: s.category || "อื่นๆ",
      name: s.name,
      brand: s.brand || "",
      model_code: s.model_code || "",
      color_code: s.color_code || "",
      size_spec: s.size_spec || "",
      lot_no: s.lot_no || "",
      supplier_name: s.supplier_name || "",
      supplier_contact: s.supplier_contact || "",
      location_used: s.location_used || "",
      warranty_months: s.warranty_months != null ? String(s.warranty_months) : "",
      warranty_note: s.warranty_note || "",
      return_policy: s.return_policy || "",
      notes: s.notes || "",
    });
  };

  const onAddVisit = async () => {
    if (!visitForm.scheduled_at) {
      setMsg("เลือกวันนัดเซอร์วิส");
      return;
    }
    try {
      await upsertServiceVisit(projectId, {
        title: visitForm.title || "เซอร์วิส",
        scheduled_at: visitForm.scheduled_at,
        technician_name: visitForm.technician_name || null,
        status: "scheduled",
      });
      setVisitForm({ title: "เซอร์วิสตามแผน", scheduled_at: "", technician_name: "" });
      await loadService();
      await refreshSummary();
      setMsg("เพิ่มนัดเซอร์วิสแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
    }
  };

  const onAddTicket = async () => {
    if (!ticketForm.subject.trim()) return;
    try {
      await upsertServiceTicket(projectId, {
        subject: ticketForm.subject.trim(),
        category: ticketForm.category,
        priority: ticketForm.priority,
        reporter_name: ticketForm.reporter_name || null,
        reporter_contact: ticketForm.reporter_contact || null,
        description: ticketForm.description || null,
        status: "open",
      });
      setTicketForm({
        subject: "",
        category: "ทั่วไป",
        priority: "normal",
        reporter_name: "",
        reporter_contact: "",
        description: "",
      });
      await loadService();
      await refreshSummary();
      setMsg("เปิดใบแจ้งซ่อมแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
    }
  };

  const onAddDrawing = async () => {
    if (!drawForm.title.trim()) return;
    try {
      await upsertDrawing(projectId, {
        title: drawForm.title.trim(),
        drawing_type: drawForm.drawing_type,
        discipline: drawForm.discipline || null,
        revision: drawForm.revision || "A",
        revision_date: drawForm.revision_date || null,
        description: drawForm.description || null,
      });
      setDrawForm({
        title: "",
        drawing_type: "construction",
        discipline: "",
        revision: "A",
        revision_date: "",
        description: "",
      });
      await loadDrawings();
      await refreshSummary();
      setMsg("บันทึกแบบแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
    }
  };

  const onCreatePlan = async () => {
    try {
      await createServicePlan(projectId, {
        title: "แผนเซอร์วิสหลังส่งมอบ",
        interval_months: 3,
        start_date: new Date().toISOString().slice(0, 10),
        scope_note: "ตรวจระบบน้ำ ไฟฟ้า หลังคา รอยร้าว",
      });
      await loadService();
      setMsg("สร้างแผนเซอร์วิสแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ");
    }
  };

  const printHandover = async () => {
    if (!items.length) return;
    setMsg("กำลังโหลดรูปสำหรับพิมพ์...");
    try {
      const next: Record<string, typeof itemPhotos[string]> = { ...itemPhotos };
      await Promise.all(
        items.map(async (it) => {
          if (!next[it.id]) {
            next[it.id] = await listHandoverPhotos(it.id);
          }
        })
      );
      setItemPhotos(next);
      setMsg("");
      // รอ DOM อัปเดตรูปก่อนพิมพ์
      setTimeout(() => window.print(), 400);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดรูปไม่สำเร็จ");
    }
  };

  const loadItemPhotos = async (itemId: string) => {
    try {
      const list = await listHandoverPhotos(itemId);
      setItemPhotos((prev) => ({ ...prev, [itemId]: list }));
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดรูปไม่สำเร็จ");
    }
  };

  const onUploadItemPhoto = async (itemId: string, file: File) => {
    setUploading(itemId);
    try {
      const { url, path } = await uploadSitePhoto({
        projectId,
        file,
        folder: "handover",
      });
      await addHandoverPhoto({
        projectId,
        itemId,
        storage_path: path,
        public_url: url,
      });
      await loadItemPhotos(itemId);
      setMsg("อัปโหลดรูปตรวจรับแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setUploading(null);
    }
  };

  const onUploadSpecFile = async (specId: string, file: File) => {
    setUploading(specId);
    try {
      const { url, path } = await uploadSitePhoto({
        projectId,
        file,
        folder: "specs",
      });
      const isImg = file.type.startsWith("image/");
      await addSpecFile({
        projectId,
        specId,
        storage_path: path,
        public_url: url,
        file_name: file.name,
        file_type: isImg ? "image" : file.type.includes("pdf") ? "pdf" : "other",
      });
      const list = await listSpecFiles(specId);
      setSpecFiles((prev) => ({ ...prev, [specId]: list }));
      setMsg("อัปโหลดไฟล์สเปคแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setUploading(null);
    }
  };

  const onUploadDrawingFile = async (drawingId: string, file: File) => {
    setUploading(drawingId);
    try {
      const { url, path } = await uploadSitePhoto({
        projectId,
        file,
        folder: "drawings",
      });
      await addDrawingFile({
        projectId,
        drawingId,
        storage_path: path,
        public_url: url,
        file_name: file.name,
        file_size: file.size,
      });
      const list = await listDrawingFiles(drawingId);
      setDrawingFiles((prev) => ({ ...prev, [drawingId]: list }));
      setMsg("อัปโหลดไฟล์แบบแล้ว");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setUploading(null);
    }
  };

  const printSpecs = async () => {
    if (!specs.length) {
      setMsg("ยังไม่มีสเปควัสดุ");
      return;
    }
    // แน่ใจว่ารูปโหลดครบ
    await loadSpecs();
    setTimeout(() => window.print(), 350);
  };

  const printService = () => {
    window.print();
  };



  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        กำลังโหลดเอกสารโครงการ...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 pl-16 lg:pl-4">
          <div>
            <h1 className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-lg font-semibold tracking-tight text-transparent">
              เอกสาร & ข้อมูลโครงการ
            </h1>
            <p className="text-xs text-slate-500">{projectName || "โปรเจกต์"}</p>
          </div>
          {tab === "handover" && (
            <Button
              size="sm"
              className="bg-sky-600 hover:bg-sky-500"
              onClick={() => void printHandover()}
              disabled={!items.length}
            >
              พิมพ์ / PDF ตรวจรับ
            </Button>
          )}
          {tab === "specs" && (
            <Button
              size="sm"
              className="bg-sky-600 hover:bg-sky-500"
              onClick={() => void printSpecs()}
              disabled={!specs.length}
            >
              พิมพ์ / PDF สเปควัสดุ
            </Button>
          )}
          {tab === "service" && (
            <Button
              size="sm"
              className="bg-sky-600 hover:bg-sky-500"
              onClick={printService}
            >
              พิมพ์ / PDF เซอร์วิส
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {/* KPI */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 print:hidden">
          {[
            {
              label: "รายการไม่ผ่าน",
              value: summary?.openFails ?? 0,
              tone: "text-rose-300",
            },
            {
              label: "แจ้งซ่อมเปิดอยู่",
              value: summary?.openTickets ?? 0,
              tone: "text-amber-300",
            },
            {
              label: "นัดเซอร์วิสถัดไป",
              value: summary?.nextVisit
                ? new Date(summary.nextVisit).toLocaleDateString("th-TH")
                : "—",
              tone: "text-sky-200",
            },
            {
              label: "สเปควัสดุ",
              value: summary?.specsCount ?? 0,
              tone: "text-emerald-300",
            },
            {
              label: "แบบในระบบ",
              value: summary?.drawingsCount ?? 0,
              tone: "text-violet-300",
            },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3"
            >
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${k.tone}`}>
                {k.value}
              </p>
            </div>
          ))}
        </section>

        {msg && (
          <div className="rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-[12px] text-slate-300 print:hidden">
            {msg}
          </div>
        )}

        {/* tabs */}
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1 print:hidden">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                tab === t.key
                  ? "bg-sky-600 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ──── HANDOVER ──── */}
        {tab === "handover" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {inspectorLabel && (
                <span className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-400">
                  ผู้ตรวจ: <span className="text-slate-200">{inspectorLabel}</span>
                </span>
              )}
              <Button size="sm" onClick={() => void onCreateChecklist()}>
                + สร้างชุดตรวจรับ
              </Button>
              <select
                className="h-9 rounded-md border border-slate-700 bg-slate-950 px-2 text-sm"
                value={activeClId}
                onChange={async (e) => {
                  setActiveClId(e.target.value);
                  if (e.target.value)
                    setItems(await listHandoverItems(e.target.value));
                }}
              >
                <option value="">— เลือกชุดตรวจ —</option>
                {checklists.map((c) => (
                  <option key={c.id} value={c.id}>
                    รอบ {c.round_no} · {c.title} ({STATUS_LABEL[c.status] || c.status})
                  </option>
                ))}
              </select>
              {activeClId && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-emerald-600/50 text-emerald-200"
                    onClick={() => void onCloseChecklist("passed")}
                  >
                    ปิดชุด · ผ่าน
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-rose-600/50 text-rose-200"
                    onClick={() => void onCloseChecklist("failed")}
                  >
                    ปิดชุด · ไม่ผ่าน
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-rose-800 text-rose-300 hover:bg-rose-950/50"
                    onClick={() => void onDeleteChecklist()}
                  >
                    ลบชุดตรวจ
                  </Button>
                </>
              )}
            </div>

            {activeClId && (
              <div className="print:block">
                <div className="mb-3 hidden print:block">
                  <h2 className="text-lg font-bold text-black">
                    รายงานตรวจรับก่อนส่งมอบ
                  </h2>
                  <p className="text-sm text-black">{projectName}</p>
                  <p className="text-xs text-black">
                    ผู้ตรวจในระบบ: {inspectorLabel || "—"} · พิมพ์เมื่อ{" "}
                    {new Date().toLocaleString("th-TH")}
                  </p>
                </div>
                <div className="mb-3 flex flex-wrap gap-3 text-[12px] text-slate-400 print:text-black">
                  <span>ผ่าน {itemStats.pass}</span>
                  <span>ไม่ผ่าน {itemStats.fail}</span>
                  <span>รอตรวจ {itemStats.pending}</span>
                  <span>ทั้งหมด {itemStats.total}</span>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-800 print:border-black">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900/80 text-left text-[11px] text-slate-400 print:bg-slate-100 print:text-black">
                        <th className="px-3 py-2">หมวด</th>
                        <th className="px-3 py-2">รายการ</th>
                        <th className="px-3 py-2">สถานะ</th>
                        <th className="px-3 py-2 print:hidden">ตั้งค่า</th>
                        <th className="px-3 py-2">หมายเหตุ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((it) => (
                        <tr
                          key={it.id}
                          className="border-b border-slate-800/60 print:border-slate-300"
                        >
                          <td className="px-3 py-2 text-xs text-slate-400 print:text-black">
                            {it.category}
                          </td>
                          <td className="px-3 py-2 text-slate-100 print:text-black">
                            {it.item_name}
                            {it.location_note && (
                              <span className="block text-[11px] text-slate-500">
                                {it.location_note}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <Badge tone={statusTone(it.status)}>
                              {STATUS_LABEL[it.status] || it.status}
                            </Badge>
                            {(it.checked_by || it.checked_at) && (
                              <p className="mt-1 text-[10px] leading-snug text-slate-500 print:text-black">
                                {it.checked_by || "—"}
                                {it.checked_at
                                  ? ` · ${new Date(it.checked_at).toLocaleString("th-TH")}`
                                  : ""}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2 print:hidden">
                            <div className="flex flex-wrap gap-1">
                              {(["pass", "fail", "fixed", "na"] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                                  onClick={() => void onSetItemStatus(it.id, st)}
                                >
                                  {STATUS_LABEL[st]}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="rounded border border-rose-800/60 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-950/40"
                                onClick={() => void onDeleteItem(it.id, it.item_name)}
                              >
                                ลบ
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className="h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs print:border-0 print:bg-transparent"
                              defaultValue={it.remark || ""}
                              placeholder="หมายเหตุ / จุดแก้"
                              onBlur={(e) => {
                                const v = e.target.value;
                                if (v !== (it.remark || ""))
                                  void updateHandoverItem(it.id, { remark: v });
                              }}
                            />
                            <div className="mt-1 print:hidden">
                              <button
                                type="button"
                                className="text-[10px] text-sky-400 hover:underline"
                                onClick={() => {
                                  const next = expandItem === it.id ? null : it.id;
                                  setExpandItem(next);
                                  if (next) void loadItemPhotos(it.id);
                                }}
                              >
                                {expandItem === it.id ? "ซ่อนรูป" : "รูปถ่าย"}
                              </button>
                            </div>
                            {expandItem === it.id && (
                              <div className="mt-2 space-y-2 print:hidden">
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
                                  {uploading === it.id ? "กำลังอัปโหลด..." : "+ แนบรูป"}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={uploading === it.id}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) void onUploadItemPhoto(it.id, f);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                                <div className="flex flex-wrap gap-2">
                                  {(itemPhotos[it.id] || []).map((ph) => (
                                    <div key={ph.id} className="relative">
                                      {ph.public_url && (
                                        <a href={ph.public_url} target="_blank" rel="noreferrer">
                                          <img
                                            src={ph.public_url}
                                            alt=""
                                            className="h-16 w-16 rounded object-cover border border-slate-700"
                                          />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1 text-[9px] text-white"
                                        onClick={async () => {
                                          await deleteHandoverPhoto(ph.id);
                                          await loadItemPhotos(it.id);
                                        }}
                                      >
                                        ×
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {/* แสดงรูปตอนพิมพ์เสมอ */}
                            {(itemPhotos[it.id] || []).length > 0 && (
                              <div className="mt-2 hidden print:flex print:flex-wrap print:gap-2">
                                {(itemPhotos[it.id] || []).map((ph) =>
                                  ph.public_url ? (
                                    <img
                                      key={ph.id}
                                      src={ph.public_url}
                                      alt=""
                                      className="h-24 w-24 object-cover border border-black"
                                    />
                                  ) : null
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                  <Input
                    className="h-9 max-w-[140px] border-slate-700 bg-slate-950"
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value)}
                    placeholder="หมวด"
                  />
                  <Input
                    className="h-9 min-w-[200px] flex-1 border-slate-700 bg-slate-950"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="รายการตรวจเพิ่ม"
                  />
                  <Button size="sm" variant="outline" onClick={() => void onAddItem()}>
                    + เพิ่มรายการ
                  </Button>
                </div>
              </div>
            )}

            {!activeClId && (
              <p className="text-sm text-slate-500 print:hidden">
                ยังไม่มีชุดตรวจรับ — กดสร้างเพื่อเริ่มเช็กลิสต์ก่อนส่งมอบ
              </p>
            )}
          </div>
        )}

        {/* ──── SPECS ──── */}
        {tab === "specs" && (
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <div className="mb-2 hidden print:block print:col-span-full">
              <h2 className="text-lg font-bold text-black">สเปควัสดุโครงการ</h2>
              <p className="text-sm text-black">{projectName}</p>
              <p className="text-xs text-black">
                พิมพ์เมื่อ {new Date().toLocaleString("th-TH")} · {specs.length} รายการ
              </p>
            </div>
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 print:hidden">
              <p className="text-sm font-semibold">
                {editSpecId ? "แก้ไขสเปค" : "เพิ่มสเปควัสดุ"}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs text-slate-400">หมวด</Label>
                  <select
                    className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm"
                    value={specForm.category}
                    onChange={(e) =>
                      setSpecForm((f) => ({ ...f, category: e.target.value }))
                    }
                  >
                    {SPEC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-400">ชื่อรายการ *</Label>
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    value={specForm.name}
                    onChange={(e) =>
                      setSpecForm((f) => ({ ...f, name: e.target.value }))
                    }
                  />
                </div>
                {(
                  [
                    ["brand", "ยี่ห้อ"],
                    ["model_code", "รุ่น / รหัส"],
                    ["color_code", "รหัสสี"],
                    ["size_spec", "ขนาด"],
                    ["lot_no", "ล็อตผลิต"],
                    ["supplier_name", "ร้าน / ผู้ขาย"],
                    ["supplier_contact", "เบอร์ติดต่อ"],
                    ["location_used", "ใช้ที่ตำแหน่ง"],
                    ["warranty_months", "รับประกัน (เดือน)"],
                  ] as const
                ).map(([k, lab]) => (
                  <div key={k} className="space-y-1">
                    <Label className="text-xs text-slate-400">{lab}</Label>
                    <Input
                      className="h-9 border-slate-700 bg-slate-950"
                      value={specForm[k]}
                      onChange={(e) =>
                        setSpecForm((f) => ({ ...f, [k]: e.target.value }))
                      }
                    />
                  </div>
                ))}
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs text-slate-400">เงื่อนไขคืนสินค้า</Label>
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    value={specForm.return_policy}
                    onChange={(e) =>
                      setSpecForm((f) => ({ ...f, return_policy: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs text-slate-400">หมายเหตุ / รับประกัน</Label>
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    value={specForm.notes || specForm.warranty_note}
                    onChange={(e) =>
                      setSpecForm((f) => ({
                        ...f,
                        notes: e.target.value,
                        warranty_note: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void onSaveSpec()}>
                  {editSpecId ? "บันทึกการแก้ไข" : "เพิ่มสเปค"}
                </Button>
                {editSpecId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditSpecId(null);
                      setSpecForm((f) => ({ ...f, name: "" }));
                    }}
                  >
                    ยกเลิก
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {specs.length === 0 && (
                <p className="text-sm text-slate-500">ยังไม่มีสเปค — เพิ่มรหัสสี/กระเบื้องไว้ค้นหาย้อนหลัง</p>
              )}
              {specs.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 print:break-inside-avoid print:border-black print:bg-white print:text-black"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="sky">{s.category}</Badge>
                        <span className="font-medium text-slate-100">{s.name}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {[s.brand, s.model_code, s.color_code && `สี ${s.color_code}`, s.lot_no && `ล็อต ${s.lot_no}`]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {[s.supplier_name, s.location_used, s.warranty_months != null && `รับประกัน ${s.warranty_months} ด.`]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onEditSpec(s)}>
                        แก้
                      </Button>
                      <label className="inline-flex h-7 cursor-pointer items-center rounded-md border border-slate-700 px-2 text-[11px] text-slate-300 hover:bg-slate-800">
                        {uploading === s.id ? "..." : "ไฟล์"}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          disabled={uploading === s.id}
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              await onUploadSpecFile(s.id, f);
                            }
                            e.target.value = "";
                          }}
                          onClick={() => {
                            if (!specFiles[s.id]) void listSpecFiles(s.id).then((list) =>
                              setSpecFiles((prev) => ({ ...prev, [s.id]: list }))
                            );
                          }}
                        />
                      </label>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-800 text-[11px] text-rose-300"
                        onClick={async () => {
                          if (!confirm("ลบสเปคนี้?")) return;
                          await deleteMaterialSpec(s.id);
                          await loadSpecs();
                          await refreshSummary();
                        }}
                      >
                        ลบ
                      </Button>
                    </div>
                  </div>
                  {(specFiles[s.id] || []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {specFiles[s.id].map((f) => {
                        if (!f.public_url) return null;
                        const isImg =
                          !f.file_name ||
                          /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.file_name) ||
                          (f as { file_type?: string }).file_type === "image" ||
                          f.public_url.match(/\.(jpe?g|png|gif|webp)/i);
                        if (isImg) {
                          return (
                            <a
                              key={f.id}
                              href={f.public_url}
                              target="_blank"
                              rel="noreferrer"
                              className="block"
                            >
                              <img
                                src={f.public_url}
                                alt={f.file_name || s.name}
                                className="h-20 w-20 rounded-lg border border-slate-700 object-cover print:h-28 print:w-28 print:border-black"
                              />
                            </a>
                          );
                        }
                        return (
                          <a
                            key={f.id}
                            href={f.public_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] text-sky-400 hover:underline print:text-black"
                          >
                            {f.file_name || "ไฟล์"}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ──── SERVICE ──── */}
        {tab === "service" && (
          <div className="space-y-5">
            <div className="hidden print:block">
              <h2 className="text-lg font-bold text-black">เซอร์วิสหลังส่งมอบ</h2>
              <p className="text-sm text-black">{projectName}</p>
              <p className="text-xs text-black">
                พิมพ์เมื่อ {new Date().toLocaleString("th-TH")}
              </p>
            </div>
            {/* แจ้งเตือนใกล้ถึงวัน */}
            {(() => {
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const soon = visits
                .filter((v) => v.status === "scheduled")
                .map((v) => {
                  const d = new Date(v.scheduled_at);
                  d.setHours(0, 0, 0, 0);
                  const diff = Math.round(
                    (d.getTime() - today.getTime()) / 86400000
                  );
                  return { v, diff };
                })
                .filter((x) => x.diff >= 0 && x.diff <= 14)
                .sort((a, b) => a.diff - b.diff);
              if (!soon.length) return null;
              return (
                <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <p className="text-sm font-semibold text-amber-100">
                    แจ้งเตือนนัดเซอร์วิส (14 วันข้างหน้า)
                  </p>
                  <ul className="space-y-1.5">
                    {soon.map(({ v, diff }) => (
                      <li
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-amber-50/90"
                      >
                        <span>
                          <b>{v.title}</b>
                          {v.technician_name ? ` · ${v.technician_name}` : ""}
                        </span>
                        <span className="tabular-nums">
                          {new Date(v.scheduled_at).toLocaleDateString("th-TH")}
                          {" · "}
                          {diff === 0
                            ? "วันนี้"
                            : diff === 1
                              ? "พรุ่งนี้"
                              : `อีก ${diff} วัน`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

            {/* ปฏิทินรายเดือน */}
            {(() => {
              const y = calMonth.getFullYear();
              const m = calMonth.getMonth();
              const firstDow = new Date(y, m, 1).getDay();
              const daysInMonth = new Date(y, m + 1, 0).getDate();
              const cells: (number | null)[] = [
                ...Array(firstDow).fill(null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              while (cells.length % 7 !== 0) cells.push(null);
              const byDay = new Map<number, typeof visits>();
              for (const v of visits) {
                const d = new Date(v.scheduled_at);
                if (d.getFullYear() === y && d.getMonth() === m) {
                  const day = d.getDate();
                  if (!byDay.has(day)) byDay.set(day, []);
                  byDay.get(day)!.push(v);
                }
              }
              const today = new Date();
              const isToday = (day: number) =>
                today.getFullYear() === y &&
                today.getMonth() === m &&
                today.getDate() === day;
              const monthLabel = calMonth.toLocaleDateString("th-TH", {
                month: "long",
                year: "numeric",
              });
              return (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-100">
                      ปฏิทินเซอร์วิส · {monthLabel}
                    </p>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() =>
                          setCalMonth(
                            new Date(y, m - 1, 1)
                          )
                        }
                      >
                        ‹ เดือนก่อน
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => {
                          const n = new Date();
                          setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1));
                        }}
                      >
                        เดือนนี้
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() =>
                          setCalMonth(new Date(y, m + 1, 1))
                        }
                      >
                        เดือนหน้า ›
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-500">
                    {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((d) => (
                      <div key={d} className="py-1 font-medium">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((day, idx) => {
                      const list = day ? byDay.get(day) || [] : [];
                      const hasOverdue =
                        day &&
                        list.some((v) => {
                          if (v.status !== "scheduled") return false;
                          const d = new Date(v.scheduled_at);
                          d.setHours(0, 0, 0, 0);
                          const t = new Date();
                          t.setHours(0, 0, 0, 0);
                          return d < t;
                        });
                      return (
                        <div
                          key={idx}
                          className={`min-h-[72px] rounded-lg border p-1 ${
                            day
                              ? isToday(day)
                                ? "border-sky-500/50 bg-sky-500/10"
                                : "border-slate-800 bg-slate-950/40"
                              : "border-transparent"
                          }`}
                        >
                          {day && (
                            <>
                              <div
                                className={`text-[11px] font-medium tabular-nums ${
                                  isToday(day) ? "text-sky-300" : "text-slate-400"
                                }`}
                              >
                                {day}
                              </div>
                              <div className="mt-0.5 space-y-0.5">
                                {list.slice(0, 3).map((v) => (
                                  <div
                                    key={v.id}
                                    className={`truncate rounded px-1 py-0.5 text-[9px] ${
                                      v.status === "done"
                                        ? "bg-emerald-500/20 text-emerald-200"
                                        : hasOverdue && v.status === "scheduled"
                                          ? "bg-rose-500/20 text-rose-200"
                                          : "bg-amber-500/20 text-amber-100"
                                    }`}
                                    title={v.title}
                                  >
                                    {v.title}
                                  </div>
                                ))}
                                {list.length > 3 && (
                                  <div className="text-[9px] text-slate-500">
                                    +{list.length - 3}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500">
                    สีเหลือง = นัดแล้ว · แดง = เลยวัน · เขียว = เสร็จแล้ว · คลิกวันในฟอร์มด้านล่างเพื่อเพิ่มนัด
                  </p>
                </div>
              );
            })()}

            <div className="flex flex-wrap gap-2 print:hidden">
              <Button size="sm" variant="outline" onClick={() => void onCreatePlan()}>
                + แผนเซอร์วิส (ทุก 3 เดือน)
              </Button>
              {plans.length > 0 && (
                <span className="text-[11px] text-slate-500 self-center">
                  มีแผน {plans.length} รายการ
                </span>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2 print:hidden">
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-sm font-semibold">นัดหมายเซอร์วิส</p>
                <div className="grid gap-2">
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    placeholder="หัวข้อ"
                    value={visitForm.title}
                    onChange={(e) =>
                      setVisitForm((f) => ({ ...f, title: e.target.value }))
                    }
                  />
                  <Input
                    type="date"
                    className="h-9 border-slate-700 bg-slate-950"
                    value={visitForm.scheduled_at}
                    onChange={(e) =>
                      setVisitForm((f) => ({ ...f, scheduled_at: e.target.value }))
                    }
                  />
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    placeholder="ช่าง / ผู้เข้าตรวจ"
                    value={visitForm.technician_name}
                    onChange={(e) =>
                      setVisitForm((f) => ({
                        ...f,
                        technician_name: e.target.value,
                      }))
                    }
                  />
                  <Button size="sm" onClick={() => void onAddVisit()}>
                    เพิ่มนัด
                  </Button>
                </div>
                <ul className="space-y-2">
                  {visits.map((v) => (
                    <li
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 px-3 py-2 text-[12px]"
                    >
                      <div>
                        <p className="font-medium text-slate-200">{v.title}</p>
                        <p className="text-slate-500">
                          นัด {new Date(v.scheduled_at).toLocaleDateString("th-TH")}
                          {v.technician_name ? ` · ${v.technician_name}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={statusTone(v.status)}>
                          {STATUS_LABEL[v.status] || v.status}
                        </Badge>
                        {v.status === "scheduled" && (
                          <button
                            type="button"
                            className="text-[10px] text-emerald-400 hover:underline"
                            onClick={async () => {
                              await upsertServiceVisit(
                                projectId,
                                {
                                  title: v.title,
                                  scheduled_at: v.scheduled_at,
                                  status: "done",
                                  visited_at: new Date().toISOString().slice(0, 10),
                                  technician_name: v.technician_name,
                                },
                                v.id
                              );
                              await loadService();
                              await refreshSummary();
                            }}
                          >
                            ทำแล้ว
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-sm font-semibold">แจ้งซ่อม / ปัญหา</p>
                <div className="grid gap-2">
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    placeholder="หัวข้อปัญหา *"
                    value={ticketForm.subject}
                    onChange={(e) =>
                      setTicketForm((f) => ({ ...f, subject: e.target.value }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      className="h-9 border-slate-700 bg-slate-950"
                      placeholder="ผู้แจ้ง"
                      value={ticketForm.reporter_name}
                      onChange={(e) =>
                        setTicketForm((f) => ({
                          ...f,
                          reporter_name: e.target.value,
                        }))
                      }
                    />
                    <Input
                      className="h-9 border-slate-700 bg-slate-950"
                      placeholder="เบอร์ติดต่อ"
                      value={ticketForm.reporter_contact}
                      onChange={(e) =>
                        setTicketForm((f) => ({
                          ...f,
                          reporter_contact: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <select
                    className="h-9 rounded-md border border-slate-700 bg-slate-950 px-2 text-sm"
                    value={ticketForm.priority}
                    onChange={(e) =>
                      setTicketForm((f) => ({ ...f, priority: e.target.value }))
                    }
                  >
                    <option value="low">ความสำคัญต่ำ</option>
                    <option value="normal">ปกติ</option>
                    <option value="high">สูง</option>
                    <option value="urgent">เร่งด่วน</option>
                  </select>
                  <Input
                    className="h-9 border-slate-700 bg-slate-950"
                    placeholder="รายละเอียด"
                    value={ticketForm.description}
                    onChange={(e) =>
                      setTicketForm((f) => ({
                        ...f,
                        description: e.target.value,
                      }))
                    }
                  />
                  <Button size="sm" onClick={() => void onAddTicket()}>
                    เปิดใบแจ้งซ่อม
                  </Button>
                </div>
                <ul className="space-y-2">
                  {tickets.map((t) => (
                    <li
                      key={t.id}
                      className="rounded-lg border border-slate-800 px-3 py-2 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-200">{t.subject}</span>
                        <Badge tone={statusTone(t.status)}>
                          {STATUS_LABEL[t.status] || t.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-slate-500">
                        {new Date(t.reported_at).toLocaleDateString("th-TH")}
                        {t.reporter_name ? ` · ${t.reporter_name}` : ""}
                        {t.priority === "urgent" || t.priority === "high"
                          ? ` · ${t.priority}`
                          : ""}
                      </p>
                      {t.status !== "closed" && t.status !== "resolved" && (
                        <button
                          type="button"
                          className="mt-1 text-[10px] text-emerald-400 hover:underline"
                          onClick={async () => {
                            await upsertServiceTicket(
                              projectId,
                              {
                                subject: t.subject,
                                status: "resolved",
                                resolved_at: new Date().toISOString().slice(0, 10),
                                category: t.category,
                                priority: t.priority,
                              },
                              t.id
                            );
                            await loadService();
                            await refreshSummary();
                          }}
                        >
                          ทำเครื่องหมายแก้แล้ว
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* ตารางพิมพ์เซอร์วิส */}
            <div className="hidden print:block space-y-4 text-black">
              <div>
                <h3 className="mb-2 text-sm font-bold">นัดหมายเซอร์วิส</h3>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      <th className="border border-black px-2 py-1 text-left">วันที่นัด</th>
                      <th className="border border-black px-2 py-1 text-left">หัวข้อ</th>
                      <th className="border border-black px-2 py-1 text-left">ช่าง</th>
                      <th className="border border-black px-2 py-1 text-left">สถานะ</th>
                      <th className="border border-black px-2 py-1 text-left">วันเข้าจริง</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visits.length === 0 ? (
                      <tr>
                        <td className="border border-black px-2 py-1" colSpan={5}>
                          ไม่มีนัด
                        </td>
                      </tr>
                    ) : (
                      visits.map((v) => (
                        <tr key={v.id}>
                          <td className="border border-black px-2 py-1">
                            {new Date(v.scheduled_at).toLocaleDateString("th-TH")}
                          </td>
                          <td className="border border-black px-2 py-1">{v.title}</td>
                          <td className="border border-black px-2 py-1">
                            {v.technician_name || "—"}
                          </td>
                          <td className="border border-black px-2 py-1">
                            {STATUS_LABEL[v.status] || v.status}
                          </td>
                          <td className="border border-black px-2 py-1">
                            {v.visited_at
                              ? new Date(v.visited_at).toLocaleDateString("th-TH")
                              : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-bold">แจ้งซ่อม / ปัญหา</h3>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      <th className="border border-black px-2 py-1 text-left">วันที่</th>
                      <th className="border border-black px-2 py-1 text-left">หัวข้อ</th>
                      <th className="border border-black px-2 py-1 text-left">ผู้แจ้ง</th>
                      <th className="border border-black px-2 py-1 text-left">ความสำคัญ</th>
                      <th className="border border-black px-2 py-1 text-left">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.length === 0 ? (
                      <tr>
                        <td className="border border-black px-2 py-1" colSpan={5}>
                          ไม่มีใบแจ้งซ่อม
                        </td>
                      </tr>
                    ) : (
                      tickets.map((t) => (
                        <tr key={t.id}>
                          <td className="border border-black px-2 py-1">
                            {new Date(t.reported_at).toLocaleDateString("th-TH")}
                          </td>
                          <td className="border border-black px-2 py-1">
                            {t.subject}
                            {t.description ? (
                              <span className="block text-[10px]">{t.description}</span>
                            ) : null}
                          </td>
                          <td className="border border-black px-2 py-1">
                            {t.reporter_name || "—"}
                          </td>
                          <td className="border border-black px-2 py-1">{t.priority}</td>
                          <td className="border border-black px-2 py-1">
                            {STATUS_LABEL[t.status] || t.status}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ──── DRAWINGS ──── */}
        {tab === "drawings" && (
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-sm font-semibold">เพิ่มแบบ</p>
              <Input
                className="h-9 border-slate-700 bg-slate-950"
                placeholder="ชื่อแบบ *"
                value={drawForm.title}
                onChange={(e) =>
                  setDrawForm((f) => ({ ...f, title: e.target.value }))
                }
              />
              <select
                className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm"
                value={drawForm.drawing_type}
                onChange={(e) =>
                  setDrawForm((f) => ({ ...f, drawing_type: e.target.value }))
                }
              >
                <option value="construction">แบบก่อสร้าง</option>
                <option value="revision">แบบแก้ไข</option>
                <option value="as_built">As-built</option>
                <option value="shop">Shop drawing</option>
                <option value="other">อื่นๆ</option>
              </select>
              <Input
                className="h-9 border-slate-700 bg-slate-950"
                placeholder="สาขา (โครงสร้าง / สถาปัตย์ / MEP)"
                value={drawForm.discipline}
                onChange={(e) =>
                  setDrawForm((f) => ({ ...f, discipline: e.target.value }))
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  className="h-9 border-slate-700 bg-slate-950"
                  placeholder="Rev"
                  value={drawForm.revision}
                  onChange={(e) =>
                    setDrawForm((f) => ({ ...f, revision: e.target.value }))
                  }
                />
                <Input
                  type="date"
                  className="h-9 border-slate-700 bg-slate-950"
                  value={drawForm.revision_date}
                  onChange={(e) =>
                    setDrawForm((f) => ({
                      ...f,
                      revision_date: e.target.value,
                    }))
                  }
                />
              </div>
              <Input
                className="h-9 border-slate-700 bg-slate-950"
                placeholder="คำอธิบายการแก้ไข"
                value={drawForm.description}
                onChange={(e) =>
                  setDrawForm((f) => ({ ...f, description: e.target.value }))
                }
              />
              <Button size="sm" onClick={() => void onAddDrawing()}>
                บันทึกแบบ
              </Button>
              <p className="text-[11px] text-slate-500">
                แนบไฟล์ได้หลังบันทึกแบบ (รูป / PDF)
              </p>
            </div>

            <div className="space-y-2">
              {drawings.length === 0 && (
                <p className="text-sm text-slate-500">ยังไม่มีแบบในระบบ</p>
              )}
              {drawings.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="sky">
                        {d.drawing_type === "revision"
                          ? "แบบแก้ไข"
                          : d.drawing_type === "as_built"
                            ? "As-built"
                            : d.drawing_type === "shop"
                              ? "Shop"
                              : "ก่อสร้าง"}
                      </Badge>
                      {d.is_current && <Badge tone="emerald">ปัจจุบัน</Badge>}
                      <span className="font-medium">{d.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Rev {d.revision}
                      {d.revision_date
                        ? ` · ${new Date(d.revision_date).toLocaleDateString("th-TH")}`
                        : ""}
                      {d.discipline ? ` · ${d.discipline}` : ""}
                    </p>
                    {d.description && (
                      <p className="text-[11px] text-slate-400">{d.description}</p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <label className="inline-flex h-7 cursor-pointer items-center rounded-md border border-slate-700 px-2 text-[11px] text-slate-300 hover:bg-slate-800">
                      {uploading === d.id ? "..." : "แนบไฟล์"}
                      <input
                        type="file"
                        accept="image/*,.pdf,.dwg,.dxf"
                        className="hidden"
                        disabled={uploading === d.id}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) await onUploadDrawingFile(d.id, f);
                          e.target.value = "";
                        }}
                        onClick={() => {
                          if (!drawingFiles[d.id])
                            void listDrawingFiles(d.id).then((list) =>
                              setDrawingFiles((prev) => ({ ...prev, [d.id]: list }))
                            );
                        }}
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 border-rose-800 text-[11px] text-rose-300"
                      onClick={async () => {
                        if (!confirm("ลบแบบนี้?")) return;
                        await deleteDrawing(d.id);
                        await loadDrawings();
                        await refreshSummary();
                      }}
                    >
                      ลบ
                    </Button>
                  </div>
                  {(drawingFiles[d.id] || []).length > 0 && (
                    <div className="mt-2 w-full flex flex-wrap gap-2">
                      {drawingFiles[d.id].map((f) =>
                        f.public_url ? (
                          <a
                            key={f.id}
                            href={f.public_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] text-sky-400 hover:underline"
                          >
                            {f.file_name || "ไฟล์แบบ"}
                          </a>
                        ) : null
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function ProjectDocsClient(props: any) {
  return (
    <FeatureGate featureKey="project_docs" title="ไม่มีสิทธิ์เข้าหน้านี้">
      <ProjectDocsClientInner {...props} />
    </FeatureGate>
  );
}
