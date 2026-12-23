"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/my-tasks/MyTasksClient.tsx
 * งานของพนักงาน — งานทั่วไป + แผนเป็นขั้น + แผนตรวจ
 * ใช้ project_tasks / project_task_items เดียวกับหน้าคุมไซต์
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchMyAssignedTasks,
  submitMyTask,
  updateMyTaskFields,
  fetchTaskAttachments,
  fetchItemsForTasks,
  toggleMyTaskItem,
  type ProjectTask,
  type TaskItemRow,
  TASK_STATUS_LABEL,
} from "@/lib/site-progress";
import { uploadSitePhoto } from "@/lib/site-storage";
import { fetchAccessibleProjects } from "@/lib/site-org-access";

type Att = { id: string; file_url: string; created_at?: string };

const TYPE_LABEL: Record<string, string> = {
  normal: "งานทั่วไป",
  work_plan: "แผนทำงานเป็นขั้น",
  inspection: "แผนตรวจงาน",
  material_order: "สั่งซื้อ/จอง",
  transfer: "ย้าย/ยืม/คืน",
};

function MyTasksClientInner() {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [tasks, setTasks] = useState<(ProjectTask & { project_name?: string })[]>(
    []
  );
  const [itemsByTask, setItemsByTask] = useState<Record<string, TaskItemRow[]>>(
    {}
  );
  const [atts, setAtts] = useState<Record<string, Att[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [pctDraft, setPctDraft] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<"open" | "all" | "done">("open");

  const load = useCallback(async () => {
    setLoading(true);
    setMsg("");
    try {
      const [list, projs] = await Promise.all([
        fetchMyAssignedTasks(),
        fetchAccessibleProjects().catch(() => []),
      ]);
      const nameMap: Record<string, string> = {};
      for (const p of projs as { id: string; name: string }[]) {
        nameMap[p.id] = p.name;
      }
      setTasks(
        list.map((t) => ({
          ...t,
          project_name: nameMap[t.project_id] || t.project_id.slice(0, 8),
        }))
      );
      setNoteDraft(Object.fromEntries(list.map((t) => [t.id, t.note || ""])));
      setPctDraft(
        Object.fromEntries(list.map((t) => [t.id, Number(t.percent) || 0]))
      );

      const ids = list.map((t) => t.id);
      const items = await fetchItemsForTasks(ids);
      const by: Record<string, TaskItemRow[]> = {};
      for (const it of items) {
        if (!by[it.task_id]) by[it.task_id] = [];
        by[it.task_id].push(it);
      }
      setItemsByTask(by);

      const map: Record<string, Att[]> = {};
      await Promise.all(
        list.map(async (t) => {
          try {
            map[t.id] = await fetchTaskAttachments(t.id);
          } catch {
            map[t.id] = [];
          }
        })
      );
      setAtts(map);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดงานไม่สำเร็จ");
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    if (filter === "all") return tasks;
    if (filter === "done")
      return tasks.filter((t) => t.status === "done" || Number(t.percent) >= 100);
    return tasks.filter(
      (t) => t.status !== "done" && t.status !== "cancelled"
    );
  }, [tasks, filter]);

  const handleSubmit = async (t: ProjectTask, file?: File | null) => {
    setBusyId(t.id);
    setMsg("");
    try {
      let photoUrl: string | undefined;
      if (file) {
        const up = await uploadSitePhoto({
          projectId: t.project_id,
          file,
          folder: "task-submit",
        });
        photoUrl = up.url;
      }
      await submitMyTask({
        taskId: t.id,
        projectId: t.project_id,
        photoUrl,
        note: noteDraft[t.id] || null,
      });
      setMsg("ส่งงานแล้ว — หัวหน้าเห็นที่หน้าคุมไซต์");
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ส่งงานไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveFields = async (t: ProjectTask) => {
    setBusyId(t.id);
    setMsg("");
    try {
      const isStep =
        t.task_type === "work_plan" || t.task_type === "inspection";
      await updateMyTaskFields({
        taskId: t.id,
        percent: isStep ? undefined : pctDraft[t.id],
        note: noteDraft[t.id] || null,
      });
      setMsg("บันทึกแล้ว");
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStep = async (t: ProjectTask, it: TaskItemRow) => {
    setBusyId(t.id + ":" + it.id);
    setMsg("");
    try {
      await toggleMyTaskItem({
        itemId: it.id,
        taskId: t.id,
        projectId: t.project_id,
        nextDone: !it.is_done,
      });
      setMsg(
        !it.is_done
          ? `ติ๊ก「${it.title}」แล้ว — % อัปเดตตามขั้น`
          : `ยกเลิกติ๊ก「${it.title}」`
      );
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปเดตขั้นไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleStepPhoto = async (t: ProjectTask, it: TaskItemRow, file: File) => {
    setBusyId(t.id + ":" + it.id);
    setMsg("");
    try {
      const up = await uploadSitePhoto({
        projectId: t.project_id,
        file,
        folder: "task-steps",
      });
      await toggleMyTaskItem({
        itemId: it.id,
        taskId: t.id,
        projectId: t.project_id,
        nextDone: true,
        photoUrl: up.url,
      });
      setMsg(`แนบรูปและติ๊ก「${it.title}」แล้ว`);
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "แนบรูปขั้นไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-400">กำลังโหลดงานของฉัน...</div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-slate-100">งานของฉัน</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            งานทั่วไป · แผนเป็นขั้น · แผนตรวจ — ดำเนินการที่นี่ หัวหน้าเห็นที่คุมไซต์ทันที
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href="/attendance"
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
          >
            เข้างาน
          </a>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
          >
            รีเฟรช
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ["open", "ยังไม่เสร็จ"],
            ["done", "เสร็จแล้ว"],
            ["all", "ทั้งหมด"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`rounded-full border px-3 py-1 ${
              filter === k
                ? "border-violet-500/50 bg-violet-500/15 text-violet-100"
                : "border-white/10 text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2 text-xs text-amber-200">
          {msg}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-500">
          ไม่มีงานในตัวกรองนี้
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((t) => {
            const busy = busyId?.startsWith(t.id) ?? false;
            const statusLabel =
              TASK_STATUS_LABEL[t.status as keyof typeof TASK_STATUS_LABEL] ||
              t.status;
            const photos = atts[t.id] || [];
            const steps = itemsByTask[t.id] || [];
            const isStepType =
              t.task_type === "work_plan" || t.task_type === "inspection";
            const typeLabel =
              TYPE_LABEL[t.task_type || "normal"] || t.task_type || "งานทั่วไป";
            const doneSteps = steps.filter((s) => s.is_done).length;

            return (
              <li
                key={t.id}
                className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-100">{t.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {t.project_name}
                      {t.work_category ? ` · ${t.work_category}` : ""}
                      {t.work_group ? ` / ${t.work_group}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-violet-100">
                      {typeLabel}
                    </span>
                    <span className="rounded-full border border-white/10 px-2 py-0.5 text-slate-300">
                      {statusLabel}
                    </span>
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
                      {Number(t.percent) || 0}%
                      {isStepType && steps.length > 0
                        ? ` · ${doneSteps}/${steps.length} ขั้น`
                        : ""}
                    </span>
                  </div>
                </div>

                {t.submitted_at && (
                  <div className="text-[11px] text-sky-300/90">
                    ส่งงานแล้ว{" "}
                    {new Date(t.submitted_at).toLocaleString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })}
                    {t.submitted_by_name ? ` · ${t.submitted_by_name}` : ""}
                  </div>
                )}

                {/* แผนเป็นขั้น / แผนตรวจ */}
                {isStepType && (
                  <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3 space-y-2">
                    <div className="text-[11px] font-medium text-slate-300">
                      {t.task_type === "inspection"
                        ? "รายการตรวจ — ติ๊กทีละข้อ (บันทึกชื่อ+เวลา)"
                        : "ขั้นตอนงาน — ติ๊กทีละขั้น (บันทึกชื่อ+เวลา)"}
                    </div>
                    {steps.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        ยังไม่มีรายการขั้น — ให้หัวหน้าเพิ่มที่หน้าคุมไซต์
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {steps.map((it, idx) => (
                          <li
                            key={it.id}
                            className="flex flex-wrap items-start gap-2 rounded-lg border border-white/5 px-2 py-1.5 text-xs"
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={!!it.is_done}
                              disabled={busy}
                              onChange={() => void handleToggleStep(t, it)}
                            />
                            <div className="min-w-0 flex-1">
                              <span
                                className={
                                  it.is_done
                                    ? "text-slate-500 line-through"
                                    : "text-slate-200"
                                }
                              >
                                {idx + 1}. {it.title}
                              </span>
                              {it.is_done && (
                                <div className="text-[10px] text-emerald-400/90 mt-0.5">
                                  ✓ {it.done_by_name || it.done_by_email || "—"}
                                  {it.done_at
                                    ? ` · ${new Date(it.done_at).toLocaleString(
                                        "th-TH",
                                        { timeZone: "Asia/Bangkok" }
                                      )}`
                                    : ""}
                                </div>
                              )}
                              {it.photo_url && (
                                <a
                                  href={it.photo_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 inline-block"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={it.photo_url}
                                    alt=""
                                    className="h-12 w-12 rounded border border-white/10 object-cover"
                                  />
                                </a>
                              )}
                            </div>
                            <label className="cursor-pointer rounded border border-white/10 px-2 py-0.5 text-[10px] text-slate-400 hover:bg-white/5">
                              แนบรูป
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={busy}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = "";
                                  if (f) void handleStepPhoto(t, it, f);
                                }}
                              />
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-[10px] text-slate-500">
                      % งานคำนวณจากจำนวนขั้นที่ติ๊ก — หัวหน้าเห็นที่หน้าคุมไซต์เหมือนกัน
                    </p>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-2">
                  {!isStepType && (
                    <label className="block text-[11px] text-slate-400">
                      ความคืบหน้า %
                      <input
                        type="number"
                        min={0}
                        max={100}
                        className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                        value={pctDraft[t.id] ?? 0}
                        onChange={(e) =>
                          setPctDraft((d) => ({
                            ...d,
                            [t.id]: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </label>
                  )}
                  <label
                    className={`block text-[11px] text-slate-400 ${
                      isStepType ? "sm:col-span-2" : ""
                    }`}
                  >
                    หมายเหตุ
                    <textarea
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
                      value={noteDraft[t.id] || ""}
                      onChange={(e) =>
                        setNoteDraft((d) => ({ ...d, [t.id]: e.target.value }))
                      }
                    />
                  </label>
                </div>

                {photos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {photos.map((p) => (
                      <a
                        key={p.id}
                        href={p.file_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.file_url}
                          alt=""
                          className="h-16 w-16 rounded-lg border border-white/10 object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50"
                    onClick={() => void handleSaveFields(t)}
                  >
                    บันทึก{isStepType ? "หมายเหตุ" : " % / หมายเหตุ"}
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500">
                    {busy ? "กำลังส่ง..." : "ส่งงาน + รูป (ถ้ามี)"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = "";
                        void handleSubmit(t, f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-lg border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/10 disabled:opacity-50"
                    onClick={() => void handleSubmit(t, null)}
                  >
                    ส่งงาน (ยืนยันเสร็จ)
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function MyTasksClient(props: any) {
  return (
    <FeatureGate featureKey="my_tasks" title="ไม่มีสิทธิ์เข้าหน้านี้">
      <MyTasksClientInner {...props} />
    </FeatureGate>
  );
}
