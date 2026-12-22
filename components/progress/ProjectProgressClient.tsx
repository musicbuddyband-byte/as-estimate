"use client";

/**
 * วางที่: src/components/progress/ProjectProgressClient.tsx
 * P2 หน้างาน — ติดตามงานตามหมวด BOQ
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { loadUserFeatures, canUse } from "@/lib/features";
import {
  type ProjectTask,
  type TaskStatus,
  type TaskPriority,
  WORK_CATEGORIES,
  TASK_STATUS_LABEL,
  TASK_PRIORITY_LABEL,
  fetchTasks,
  summarizeProgress,
  isTaskOverdue,
  daysUntil,
} from "@/lib/site-progress";

type Tab = "dashboard" | "tasks";

function formatPct(n: number) {
  return `${Math.round(Number(n) || 0)}%`;
}

export default function ProjectProgressClient({
  projectId,
}: {
  projectId: string;
}) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<Tab>("dashboard");

  // filters
  const [fCat, setFCat] = useState("");
  const [fStatus, setFStatus] = useState<TaskStatus | "">("");
  const [fOverdueOnly, setFOverdueOnly] = useState(false);

  // form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [workCategory, setWorkCategory] = useState<string>("โครงสร้าง");
  const [workGroup, setWorkGroup] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [percent, setPercent] = useState("0");
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [plannedStart, setPlannedStart] = useState("");
  const [plannedEnd, setPlannedEnd] = useState("");
  const [assignee, setAssignee] = useState("");
  const [note, setNote] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchTasks(projectId);
      setTasks(list);
      setMsg("");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "โหลดงานไม่สำเร็จ");
    }
    setLoading(false);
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
      const ok =
        canUse(features, "site_progress") ||
        features["site_progress"] === undefined;
      setAllowed(ok);
      if (ok) await reload();
      else setLoading(false);
    };
    void init();
  }, [reload]);

  const summary = useMemo(() => summarizeProgress(tasks), [tasks]);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (fCat && t.work_category !== fCat) return false;
      if (fStatus && t.status !== fStatus) return false;
      if (fOverdueOnly && !isTaskOverdue(t)) return false;
      return true;
    });
  }, [tasks, fCat, fStatus, fOverdueOnly]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setWorkCategory("โครงสร้าง");
    setWorkGroup("");
    setStatus("todo");
    setPercent("0");
    setPriority("normal");
    setPlannedStart("");
    setPlannedEnd("");
    setAssignee("");
    setNote("");
  };

  const startEdit = (t: ProjectTask) => {
    setEditingId(t.id);
    setTitle(t.title);
    setDescription(t.description || "");
    setWorkCategory(t.work_category);
    setWorkGroup(t.work_group || "");
    setStatus(t.status);
    setPercent(String(t.percent ?? 0));
    setPriority(t.priority);
    setPlannedStart(t.planned_start || "");
    setPlannedEnd(t.planned_end || "");
    setAssignee(t.assignee_name || "");
    setNote(t.note || "");
    setTab("tasks");
  };

  const saveTask = async () => {
    if (!title.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const pct = Math.min(100, Math.max(0, Number(percent) || 0));
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      work_category: workCategory,
      work_group: workGroup.trim() || null,
      status,
      percent: status === "done" ? 100 : pct,
      priority,
      planned_start: plannedStart || null,
      planned_end: plannedEnd || null,
      assignee_name: assignee.trim() || null,
      note: note.trim() || null,
      actual_end:
        status === "done"
          ? new Date().toISOString().slice(0, 10)
          : null,
      updated_at: new Date().toISOString(),
    };

    if (editingId) {
      const { error } = await supabase
        .from("project_tasks")
        .update(payload)
        .eq("id", editingId);
      if (error) setMsg(error.message);
      else {
        await supabase.from("project_task_updates").insert({
          project_id: projectId,
          task_id: editingId,
          note: note.trim() || "แก้ไขงาน",
          percent_after: payload.percent,
          status_after: status,
          created_by: user?.id,
        });
        resetForm();
        await reload();
      }
      return;
    }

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
    if (error) setMsg(error.message);
    else {
      if (data?.id) {
        await supabase.from("project_task_updates").insert({
          project_id: projectId,
          task_id: data.id,
          note: "สร้างงาน",
          percent_after: payload.percent,
          status_after: status,
          created_by: user?.id,
        });
      }
      resetForm();
      await reload();
    }
  };

  const quickStatus = async (t: ProjectTask, next: TaskStatus) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const pct =
      next === "done" ? 100 : next === "todo" ? 0 : Number(t.percent) || 0;
    const { error } = await supabase
      .from("project_tasks")
      .update({
        status: next,
        percent: pct,
        actual_end:
          next === "done" ? new Date().toISOString().slice(0, 10) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", t.id);
    if (error) setMsg(error.message);
    else {
      await supabase.from("project_task_updates").insert({
        project_id: projectId,
        task_id: t.id,
        note: `สถานะ → ${TASK_STATUS_LABEL[next]}`,
        percent_after: pct,
        status_after: next,
        created_by: user?.id,
      });
      await reload();
    }
  };

  const quickPercent = async (t: ProjectTask, pct: number) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const value = Math.min(100, Math.max(0, pct));
    const status: TaskStatus =
      value >= 100 ? "done" : value > 0 ? "in_progress" : "todo";
    const { error } = await supabase
      .from("project_tasks")
      .update({
        percent: value,
        status,
        actual_end:
          status === "done" ? new Date().toISOString().slice(0, 10) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", t.id);
    if (error) setMsg(error.message);
    else {
      await supabase.from("project_task_updates").insert({
        project_id: projectId,
        task_id: t.id,
        note: `ความคืบหน้า ${value}%`,
        percent_after: value,
        status_after: status,
        created_by: user?.id,
      });
      await reload();
    }
  };

  const deleteTask = async (id: string) => {
    if (!confirm("ลบงานนี้?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("project_tasks").delete().eq("id", id);
    if (error) setMsg(error.message);
    else {
      if (editingId === id) resetForm();
      await reload();
    }
  };

  if (allowed === false) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
        แพ็กเกจนี้ยังไม่รวม「หน้างาน」— กรุณาเปิดฟีเจอร์ site_progress
      </div>
    );
  }

  if (loading || allowed === null) {
    return (
      <div className="text-sm text-slate-400 p-4">กำลังโหลดหน้างาน...</div>
    );
  }

  const card =
    "rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1";
  const input =
    "w-full px-3 py-2 rounded-xl bg-[#0B0F1A] border border-white/10 text-sm focus:outline-none focus:border-sky-500/50";
  const btn =
    "px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-medium transition";
  const btnGhost =
    "px-3 py-2 rounded-xl border border-white/15 text-sm text-slate-300 hover:bg-white/5 transition";

  return (
    <div className="space-y-5 text-white">
      <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-violet-500/10 via-transparent to-sky-500/10 p-5">
        <div className="text-[11px] uppercase tracking-wider text-violet-300/80">
          หน้างาน
        </div>
        <h1 className="text-xl font-semibold mt-1">ติดตามความคืบหน้า</h1>
        <p className="text-xs text-slate-400 mt-1">
          งานตามหมวด BOQ · % เสร็จ · กำหนดส่ง · งานล่าช้า
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        {(
          [
            ["dashboard", "ภาพรวม"],
            ["tasks", "รายการงาน"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 rounded-xl text-xs border transition ${
              tab === k
                ? "border-violet-500 bg-violet-500/20 text-violet-100"
                : "border-white/10 text-slate-400 hover:border-white/20"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
          {msg}
        </p>
      )}

      {tab === "dashboard" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className={card}>
              <div className="text-[11px] text-slate-400">งานทั้งหมด</div>
              <div className="text-lg font-bold">{summary.total}</div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">กำลังทำ</div>
              <div className="text-lg font-bold text-sky-300">
                {summary.inProgress}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">เสร็จแล้ว</div>
              <div className="text-lg font-bold text-emerald-300">
                {summary.done}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">ล่าช้า</div>
              <div className="text-lg font-bold text-red-300">
                {summary.overdue}
              </div>
            </div>
            <div className={card}>
              <div className="text-[11px] text-slate-400">% เฉลี่ย</div>
              <div className="text-lg font-bold text-violet-300">
                {formatPct(summary.overallPercent)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 p-5 space-y-3">
            <div className="text-sm font-medium">ความคืบหน้าตามหมวด BOQ</div>
            {summary.byCategory.length === 0 && (
              <p className="text-sm text-slate-500">ยังไม่มีงาน — ไปแท็บรายการงานเพื่อเพิ่ม</p>
            )}
            {summary.byCategory.map((c) => (
              <div key={c.category} className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>
                    {c.category}
                    <span className="text-slate-500 ml-2">
                      {c.done}/{c.total} เสร็จ
                      {c.overdue > 0 && (
                        <span className="text-red-300"> · ล่าช้า {c.overdue}</span>
                      )}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatPct(c.avgPercent)}</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400"
                    style={{
                      width: `${Math.min(100, Math.max(0, c.avgPercent))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {summary.overdue > 0 && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
              <div className="text-sm font-medium text-red-200 mb-2">
                งานล่าช้า ({summary.overdue})
              </div>
              <ul className="space-y-1 text-sm">
                {tasks
                  .filter(isTaskOverdue)
                  .slice(0, 8)
                  .map((t) => {
                    const d = daysUntil(t.planned_end);
                    return (
                      <li
                        key={t.id}
                        className="flex justify-between gap-2 text-red-100/90"
                      >
                        <span>
                          {t.title}
                          <span className="text-red-300/70 text-xs ml-2">
                            {t.work_category}
                            {t.planned_end ? ` · กำหนด ${t.planned_end}` : ""}
                            {d !== null ? ` · เลย ${Math.abs(d)} วัน` : ""}
                          </span>
                        </span>
                        <span>{formatPct(t.percent)}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === "tasks" && (
        <div className="space-y-4">
          {/* filters */}
          <div className="rounded-2xl border border-white/10 p-3 grid sm:grid-cols-4 gap-2">
            <select
              className={input}
              value={fCat}
              onChange={(e) => setFCat(e.target.value)}
            >
              <option value="">หมวดทั้งหมด</option>
              {WORK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={fStatus}
              onChange={(e) => setFStatus(e.target.value as TaskStatus | "")}
            >
              <option value="">สถานะทั้งหมด</option>
              {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-400 px-1">
              <input
                type="checkbox"
                checked={fOverdueOnly}
                onChange={(e) => setFOverdueOnly(e.target.checked)}
              />
              เฉพาะงานล่าช้า
            </label>
            <div className="text-xs text-slate-500 self-center">
              แสดง {filtered.length} / {tasks.length} งาน
            </div>
          </div>

          {/* form */}
          <div className="rounded-2xl border border-white/10 p-4 grid sm:grid-cols-3 lg:grid-cols-4 gap-2">
            <input
              className={`${input} sm:col-span-2`}
              placeholder="ชื่องาน *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className={input}
              value={workCategory}
              onChange={(e) => setWorkCategory(e.target.value)}
            >
              {WORK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              className={input}
              placeholder="กลุ่มย่อย (เช่น ฐานราก)"
              value={workGroup}
              onChange={(e) => setWorkGroup(e.target.value)}
            />
            <select
              className={input}
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <input
              className={input}
              type="number"
              min={0}
              max={100}
              placeholder="% เสร็จ"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
            <select
              className={input}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
            >
              {(Object.keys(TASK_PRIORITY_LABEL) as TaskPriority[]).map((p) => (
                <option key={p} value={p}>
                  ลำดับ: {TASK_PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <input
              className={input}
              type="date"
              value={plannedStart}
              onChange={(e) => setPlannedStart(e.target.value)}
              title="วันเริ่มแผน"
            />
            <input
              className={input}
              type="date"
              value={plannedEnd}
              onChange={(e) => setPlannedEnd(e.target.value)}
              title="กำหนดเสร็จ"
            />
            <input
              className={input}
              placeholder="ผู้รับผิดชอบ"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            />
            <input
              className={`${input} sm:col-span-2`}
              placeholder="รายละเอียด / หมายเหตุ"
              value={description || note}
              onChange={(e) => {
                setDescription(e.target.value);
                setNote(e.target.value);
              }}
            />
            <div className="sm:col-span-3 lg:col-span-4 flex gap-2">
              <button type="button" className={btn} onClick={() => void saveTask()}>
                {editingId ? "บันทึกการแก้ไข" : "เพิ่มงาน"}
              </button>
              {editingId && (
                <button type="button" className={btnGhost} onClick={resetForm}>
                  ยกเลิก
                </button>
              )}
            </div>
          </div>

          <ul className="space-y-2">
            {filtered.map((t) => {
              const overdue = isTaskOverdue(t);
              const dLeft = daysUntil(t.planned_end);
              return (
                <li
                  key={t.id}
                  className={`rounded-2xl border p-3 text-sm ${
                    overdue
                      ? "border-red-500/40 bg-red-500/5"
                      : t.status === "done"
                        ? "border-white/5 opacity-70"
                        : "border-white/10"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="font-medium flex flex-wrap items-center gap-1.5">
                        <span>{t.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                          {t.work_category}
                        </span>
                        {t.work_group && (
                          <span className="text-[10px] text-slate-500">
                            {t.work_group}
                          </span>
                        )}
                        {t.priority === "urgent" || t.priority === "high" ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200">
                            {TASK_PRIORITY_LABEL[t.priority]}
                          </span>
                        ) : null}
                        {overdue && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/25 text-red-200">
                            ล่าช้า {dLeft !== null ? Math.abs(dLeft) : ""} วัน
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {TASK_STATUS_LABEL[t.status]} · {formatPct(t.percent)}
                        {t.planned_end ? ` · กำหนด ${t.planned_end}` : ""}
                        {t.assignee_name ? ` · ${t.assignee_name}` : ""}
                      </div>
                      <div className="h-1.5 w-40 max-w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.status === "done"
                              ? "bg-emerald-400"
                              : overdue
                                ? "bg-red-400"
                                : "bg-sky-400"
                          }`}
                          style={{ width: `${Math.min(100, t.percent)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ["todo", "รอ"],
                          ["in_progress", "ทำ"],
                          ["done", "เสร็จ"],
                          ["blocked", "ติด"],
                        ] as const
                      ).map(([s, lab]) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void quickStatus(t, s)}
                          className={`text-[10px] px-2 py-1 rounded-lg border ${
                            t.status === s
                              ? "border-violet-500 text-violet-200"
                              : "border-white/10 text-slate-400"
                          }`}
                        >
                          {lab}
                        </button>
                      ))}
                      {[25, 50, 75, 100].map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => void quickPercent(t, p)}
                          className="text-[10px] px-1.5 py-1 rounded-lg border border-white/10 text-slate-400"
                        >
                          {p}%
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => startEdit(t)}
                        className="text-[10px] px-2 py-1 rounded-lg border border-white/20 text-slate-300"
                      >
                        แก้
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteTask(t.id)}
                        className="text-[10px] px-2 py-1 rounded-lg border border-red-500/40 text-red-300"
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <p className="text-sm text-slate-500">ไม่พบงานตามตัวกรอง</p>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
