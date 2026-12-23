"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/attendance/AttendanceClient.tsx
 * หน้าเข้างานของพนักงาน — เห็นแค่ตัวเอง · หลายไซต์ · หลาย To-do
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  fetchMyCrewSeats,
  fetchTasksForProjects,
  multiClockIn,
  multiClockOut,
  setTimeEntryProjectsAndTasks,
  fetchEntryProjects,
  fetchEntryTasks,
  costSharePerProject,
  ensureDailyQr,
  resolveQrToken,
  todayYmd,
  fetchMyTimeEntryHistory,
  createLeaveRequest,
  type MyCrewSeat,
  type LeaveType,
} from "@/lib/site-crew";
import { uploadSitePhoto } from "@/lib/site-storage";
import { createAttendanceTodo } from "@/lib/site-progress";

type TaskOpt = { id: string; project_id: string; title: string; status: string };

function AttendanceClientInner({
  initialQrToken,
}: {
  initialQrToken?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [seats, setSeats] = useState<MyCrewSeat[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selectedTaskKeys, setSelectedTaskKeys] = useState<string[]>([]); // projectId:taskId
  const [tasks, setTasks] = useState<TaskOpt[]>([]);
  const [todayEntry, setTodayEntry] = useState<{
    id: string;
    check_in: string | null;
    check_out: string | null;
    amount: number;
    primaryProjectId: string;
    primaryMemberId: string;
  } | null>(null);
  const [qrInfo, setQrInfo] = useState<{ projectId: string; token: string } | null>(null);
  const [email, setEmail] = useState("");
  const [checkInFile, setCheckInFile] = useState<File | null>(null);
  const [checkInPreview, setCheckInPreview] = useState<string | null>(null);
  const [checkOutFile, setCheckOutFile] = useState<File | null>(null);
  const [checkOutPreview, setCheckOutPreview] = useState<string | null>(null);
  const [history, setHistory] = useState<
    {
      id: string;
      work_date: string;
      check_in: string | null;
      check_out: string | null;
      amount: number;
      project_name: string;
      status: string;
    }[]
  >([]);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoProjectId, setNewTodoProjectId] = useState("");
  const [creatingTodo, setCreatingTodo] = useState(false);
  const [leaveProjectId, setLeaveProjectId] = useState("");
  const [leaveType, setLeaveType] = useState<"sick" | "personal" | "other">("sick");
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [myLeaves, setMyLeaves] = useState<
    {
      id: string;
      leave_type: string;
      date_from: string;
      date_to: string;
      status: string;
      reason?: string | null;
    }[]
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg("");
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setMsg("กรุณาเข้าสู่ระบบ");
        setSeats([]);
        return;
      }
      setEmail(user.email || "");
      const my = await fetchMyCrewSeats();
      setSeats(my);
      try {
        const hist = await fetchMyTimeEntryHistory(20);
        setHistory(hist);
      } catch {
        setHistory([]);
      }

      // คำขอลาของสมาชิกที่ผูกกับ user
      try {
        const memberIds = my.map((s) => s.memberId);
        if (memberIds.length) {
          const { data: leaves } = await supabase
            .from("crew_leave_requests")
            .select("id, leave_type, date_from, date_to, status, reason, member_id")
            .in("member_id", memberIds)
            .order("created_at", { ascending: false })
            .limit(15);
          setMyLeaves((leaves as typeof myLeaves) || []);
        } else {
          setMyLeaves([]);
        }
      } catch {
        setMyLeaves([]);
      }

      // default leave dates
      const ymd = todayYmd();
      setLeaveFrom((prev) => prev || ymd);
      setLeaveTo((prev) => prev || ymd);
      setLeaveProjectId((prev) => prev || my[0]?.projectId || "");

      // หา entry วันนี้จาก seat ใดก็ได้
      let found: typeof todayEntry = null;
      for (const s of my) {
        const { data } = await supabase
          .from("crew_time_entries")
          .select("id, check_in, check_out, amount, project_id, member_id")
          .eq("project_id", s.projectId)
          .eq("member_id", s.memberId)
          .eq("work_date", todayYmd())
          .maybeSingle();
        if (data?.id) {
          found = {
            id: data.id as string,
            check_in: (data as { check_in?: string }).check_in || null,
            check_out: (data as { check_out?: string }).check_out || null,
            amount: Number((data as { amount?: number }).amount) || 0,
            primaryProjectId: (data as { project_id: string }).project_id,
            primaryMemberId: (data as { member_id: string }).member_id,
          };
          break;
        }
      }
      setTodayEntry(found);

      if (found) {
        const [projs, tlist] = await Promise.all([
          fetchEntryProjects(found.id),
          fetchEntryTasks(found.id),
        ]);
        if (projs.length) {
          setSelectedProjectIds(projs.map((p) => p.project_id));
        }
        if (tlist.length) {
          setSelectedTaskKeys(tlist.map((t) => `${t.project_id}:${t.task_id}`));
        }
      }
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!initialQrToken) return;
    void resolveQrToken(initialQrToken)
      .then((q) => {
        setQrInfo({ projectId: q.project_id, token: initialQrToken });
        setSelectedProjectIds((prev) =>
          prev.includes(q.project_id) ? prev : [...prev, q.project_id]
        );
        setMsg("สแกน QR สำเร็จ — เลือก To-do (ถ้ามี) แล้วกดเข้างาน");
      })
      .catch((e: unknown) =>
        setMsg(e instanceof Error ? e.message : "QR ไม่ถูกต้อง")
      );
  }, [initialQrToken]);

  useEffect(() => {
    if (!selectedProjectIds.length) {
      setTasks([]);
      return;
    }
    void fetchTasksForProjects(selectedProjectIds).then(setTasks);
  }, [selectedProjectIds]);

  const wageRate = useMemo(() => {
    const selected = seats.filter((s) => selectedProjectIds.includes(s.projectId));
    if (!selected.length) return 0;
    return Math.max(...selected.map((s) => s.dailyWage));
  }, [seats, selectedProjectIds]);

  const sharePreview = costSharePerProject(
    wageRate,
    Math.max(1, selectedProjectIds.length)
  );

  const toggleProject = (pid: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
    );
  };

  const toggleTask = (projectId: string, taskId: string) => {
    const key = `${projectId}:${taskId}`;
    setSelectedTaskKeys((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const handleClockIn = async () => {
    const chosen = seats.filter((s) => selectedProjectIds.includes(s.projectId));
    if (!chosen.length) {
      setMsg("เลือกอย่างน้อย 1 ไซต์งาน");
      return;
    }
    const taskIds = selectedTaskKeys.map((k) => {
      const [projectId, taskId] = k.split(":");
      return { projectId, taskId };
    });
    try {
      let photoUrl: string | null = null;
      if (checkInFile) {
        const up = await uploadSitePhoto({
          projectId: chosen[0].projectId,
          file: checkInFile,
          folder: "attendance",
        });
        photoUrl = up.url;
      }
      await multiClockIn({
        seats: chosen.map((s) => ({
          projectId: s.projectId,
          memberId: s.memberId,
        })),
        wageRate,
        taskIds,
        source: photoUrl ? "photo" : qrInfo ? "qr" : "self",
        checkInPhotoUrl: photoUrl,
      });
      setMsg(
        `เข้างานแล้ว · ${chosen.length} ไซต์ · ต้นทุนประมาณไซต์ละ ${sharePreview.toLocaleString("th-TH")} บาท (ผลงาน To-do ไม่กระทบการหาร)`
      );
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เข้างานไม่สำเร็จ");
    }
  };

  const handleClockOut = async () => {
    if (!todayEntry) return;
    try {
      let photoUrl: string | null = null;
      if (checkOutFile) {
        const up = await uploadSitePhoto({
          projectId: todayEntry.primaryProjectId,
          file: checkOutFile,
          folder: "attendance",
        });
        photoUrl = up.url;
      }
      await multiClockOut({
        primaryProjectId: todayEntry.primaryProjectId,
        primaryMemberId: todayEntry.primaryMemberId,
        checkOutPhotoUrl: photoUrl,
      });
      setMsg("ออกงานแล้ว");
      setCheckOutFile(null);
      if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
      setCheckOutPreview(null);
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ออกงานไม่สำเร็จ");
    }
  };

  const handleSaveLinks = async () => {
    if (!todayEntry) {
      setMsg("กดเข้างานก่อน แล้วค่อยปรับไซต์/To-do");
      return;
    }
    const chosen = seats.filter((s) => selectedProjectIds.includes(s.projectId));
    if (!chosen.length) {
      setMsg("เลือกอย่างน้อย 1 ไซต์");
      return;
    }
    try {
      await setTimeEntryProjectsAndTasks({
        timeEntryId: todayEntry.id,
        seats: chosen.map((s) => ({
          projectId: s.projectId,
          memberId: s.memberId,
        })),
        taskIds: selectedTaskKeys.map((k) => {
          const [projectId, taskId] = k.split(":");
          return { projectId, taskId };
        }),
      });
      setMsg("บันทึกไซต์และ To-do แล้ว (ต้นทุนหารตามจำนวนไซต์ · To-do = ผลงาน)");
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  };

  const handleLeave = async () => {
    const seat = seats.find((s) => s.projectId === leaveProjectId);
    if (!seat) {
      setMsg("เลือกไซต์สำหรับคำขอลา");
      return;
    }
    if (!leaveFrom || !leaveTo) {
      setMsg("ระบุช่วงวันที่ลา");
      return;
    }
    setLeaveSubmitting(true);
    try {
      await createLeaveRequest({
        projectId: seat.projectId,
        memberId: seat.memberId,
        dateFrom: leaveFrom,
        dateTo: leaveTo,
        leaveType: leaveType as LeaveType,
        reason: leaveReason || undefined,
      });
      setMsg("ส่งคำขอลาแล้ว — รอ Admin บริษัทอนุมัติ");
      setLeaveReason("");
      await load();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ส่งคำขอลาไม่สำเร็จ");
    } finally {
      setLeaveSubmitting(false);
    }
  };

  const input =
    "w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-slate-100";
  const btn =
    "rounded-lg bg-sky-600 hover:bg-sky-500 px-3 py-2 text-sm font-medium text-white disabled:opacity-40";
  const btnGhost =
    "rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-40";

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-400">กำลังโหลดหน้าเข้างาน...</div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-100">บันทึกเข้างาน</h1>
        <p className="text-xs text-slate-500 mt-1">
          เฉพาะบัญชีคุณ{email ? ` · ${email}` : ""} · เวลาล็อกตอนกด · แก้เวลาไม่ได้
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          {msg}
        </div>
      )}

      {seats.length === 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-100">
          ยังไม่มีการผูกบัญชีกับรายชื่อทีมในโปรเจกต์
          <div className="text-xs text-rose-200/80 mt-1">
            ให้ Admin ไปที่คุมไซต์ → คน → ผูก User กับชื่อคุณในแต่ละไซต์ที่ทำงาน
          </div>
        </div>
      )}

      {todayEntry?.check_in && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm">
          <div className="text-emerald-200 font-medium">
            {todayEntry.check_out ? "วันนี้ปิดกะแล้ว — กดเข้างานรอบใหม่ได้" : "วันนี้เข้างานแล้ว"}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            เข้า {todayEntry.check_in}
            {todayEntry.check_out ? ` · ออก ${todayEntry.check_out}` : " · ยังไม่ออกงาน"}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3">
        <div className="text-sm font-medium text-slate-200">1) เลือกไซต์งานวันนี้</div>
        <p className="text-[11px] text-slate-500">
          ต้นทุนค่าแรงหารเท่า ๆ กันตามจำนวนไซต์ที่เลือก — ไม่เกี่ยวกับจำนวน To-do
        </p>
        <ul className="space-y-2">
          {seats.map((s) => {
            const on = selectedProjectIds.includes(s.projectId);
            return (
              <li key={s.memberId}>
                <label
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2 cursor-pointer ${
                    on ? "border-sky-500/40 bg-sky-500/10" : "border-white/10"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleProject(s.projectId)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-slate-100 truncate">{s.projectName}</div>
                    <div className="text-[10px] text-slate-500">{s.name}</div>
                  </div>
                </label>
              </li>
            );
          })}
        </ul>
        {selectedProjectIds.length > 0 && (
          <div className="text-[11px] text-slate-400">
            เลือก {selectedProjectIds.length} ไซต์ · ถ้าค่าแรงวันละ{" "}
            {wageRate.toLocaleString("th-TH")} → ประมาณไซต์ละ{" "}
            <span className="text-emerald-300">{sharePreview.toLocaleString("th-TH")}</span> บาท
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3">
        <div className="text-sm font-medium text-slate-200">2) ผูก To-do (หลายรายการได้)</div>
        <p className="text-[11px] text-slate-500">
          เก็บเป็นผลงาน / โบนัสสิ้นปี — <strong className="text-slate-300">ไม่ใช้หารค่าแรง</strong>
        </p>
        {tasks.length === 0 ? (
          <div className="text-xs text-slate-500">เลือกไซต์ก่อน หรือยังไม่มีงานเปิดในไซต์ที่เลือก</div>
        ) : (
          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {tasks.map((t) => {
              const key = `${t.project_id}:${t.id}`;
              const on = selectedTaskKeys.includes(key);
              const seat = seats.find((s) => s.projectId === t.project_id);
              return (
                <li key={key}>
                  <label
                    className={`flex items-start gap-2 rounded-lg border px-2 py-1.5 cursor-pointer text-xs ${
                      on ? "border-violet-500/40 bg-violet-500/10" : "border-white/10"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={on}
                      onChange={() => toggleTask(t.project_id, t.id)}
                    />
                    <span>
                      <span className="text-slate-200">{t.title}</span>
                      <span className="block text-[10px] text-slate-500">
                        {seat?.projectName || t.project_id}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-dashed border-violet-500/30 bg-violet-500/5 p-4 space-y-2">
        <div className="text-sm font-medium text-slate-200">สร้าง To-do ใหม่ (งานทั่วไป)</div>
        <p className="text-[11px] text-slate-500">
          ถ้าหัวหน้ายังไม่ได้เปิดงาน — สร้างเองได้ งานจะขึ้นที่ตารางงานโปรเจกต์และผูกกะวันนี้ได้
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          <select
            className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
            value={newTodoProjectId || selectedProjectIds[0] || ""}
            onChange={(e) => setNewTodoProjectId(e.target.value)}
          >
            <option value="">— เลือกไซต์ —</option>
            {seats
              .filter((s) =>
                selectedProjectIds.length
                  ? selectedProjectIds.includes(s.projectId)
                  : true
              )
              .map((s) => (
                <option key={s.projectId} value={s.projectId}>
                  {s.projectName}
                </option>
              ))}
          </select>
          <input
            className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-sm text-slate-100"
            placeholder="ชื่องาน เช่น เทพื้นชั้น 1"
            value={newTodoTitle}
            onChange={(e) => setNewTodoTitle(e.target.value)}
          />
        </div>
        <button
          type="button"
          disabled={creatingTodo}
          className="rounded-lg bg-violet-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          onClick={() => {
            void (async () => {
              const pid = newTodoProjectId || selectedProjectIds[0];
              if (!pid) {
                setMsg("เลือกไซต์ก่อนสร้าง To-do");
                return;
              }
              if (!newTodoTitle.trim()) {
                setMsg("ใส่ชื่องาน");
                return;
              }
              setCreatingTodo(true);
              setMsg("");
              try {
                const seat = seats.find((s) => s.projectId === pid);
                const created = await createAttendanceTodo({
                  projectId: pid,
                  title: newTodoTitle.trim(),
                  memberId: seat?.memberId,
                  memberName: seat?.name,
                });
                setSelectedProjectIds((prev) =>
                  prev.includes(pid) ? prev : [...prev, pid]
                );
                setSelectedTaskKeys((prev) => {
                  const key = `${pid}:${created.id}`;
                  return prev.includes(key) ? prev : [...prev, key];
                });
                setNewTodoTitle("");
                const list = await fetchTasksForProjects(
                  selectedProjectIds.includes(pid)
                    ? selectedProjectIds
                    : [...selectedProjectIds, pid]
                );
                setTasks(list);
                setMsg(`สร้าง To-do 「${created.title}」แล้ว — ขึ้นที่ตารางงานโปรเจกต์`);
              } catch (e: unknown) {
                setMsg(e instanceof Error ? e.message : "สร้าง To-do ไม่สำเร็จ");
              } finally {
                setCreatingTodo(false);
              }
            })();
          }}
        >
          {creatingTodo ? "กำลังสร้าง..." : "+ เพิ่ม To-do"}
        </button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
        <div className="text-sm font-medium text-slate-200">3) ถ่ายภาพยืนยัน (ไม่บังคับ)</div>
        <p className="text-[11px] text-slate-500">
          รูปเข้างาน / รูปออกงาน — Admin ดูได้ที่แผงค่าแรง · ไม่บังคับ
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] text-slate-500 mb-1">รูปเข้างาน</div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="text-xs text-slate-300"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCheckInFile(f);
                if (checkInPreview) URL.revokeObjectURL(checkInPreview);
                setCheckInPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
            {checkInPreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={checkInPreview}
                alt="เข้างาน"
                className="mt-2 max-h-32 rounded-lg border border-white/10 object-cover"
              />
            )}
          </div>
          <div>
            <div className="text-[10px] text-slate-500 mb-1">รูปออกงาน</div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="text-xs text-slate-300"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCheckOutFile(f);
                if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
                setCheckOutPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
            {checkOutPreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={checkOutPreview}
                alt="ออกงาน"
                className="mt-2 max-h-32 rounded-lg border border-white/10 object-cover"
              />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(!todayEntry?.check_in || !!todayEntry?.check_out) && (
          <button type="button" className={btn} onClick={() => void handleClockIn()}>
            {todayEntry?.check_out
              ? "เข้างานรอบใหม่"
              : qrInfo
                ? "เข้างาน (จาก QR)"
                : "เข้างาน"}
          </button>
        )}
        {todayEntry?.check_in && !todayEntry.check_out && (
          <button type="button" className={btn} onClick={() => void handleClockOut()}>
            ออกงาน
          </button>
        )}
        {todayEntry?.check_in && (
          <button type="button" className={btnGhost} onClick={() => void handleSaveLinks()}>
            บันทึกไซต์ / To-do
          </button>
        )}
        <button type="button" className={btnGhost} onClick={() => void load()}>
          รีเฟรช
        </button>
      </div>

      
      {/* ลาป่วย / ลากิจ */}
      <div className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 space-y-3">
        <div>
          <div className="text-sm font-medium text-violet-100">ลาป่วย / ลากิจ</div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            ส่งคำขอลา — Admin บริษัทอนุมัติแล้วระบบจะบันทึกสถานะลาในวันที่เลือก (ไม่คิดค่าแรง)
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className="text-[11px] text-slate-400">ไซต์ (ผูกสมาชิก)</label>
            <select
              className={input}
              value={leaveProjectId}
              onChange={(e) => setLeaveProjectId(e.target.value)}
            >
              <option value="">— เลือกไซต์ —</option>
              {seats.map((s) => (
                <option key={s.memberId} value={s.projectId}>
                  {s.projectName || s.projectId.slice(0, 8)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">ประเภท</label>
            <select
              className={input}
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as "sick" | "personal" | "other")}
            >
              <option value="sick">ลาป่วย</option>
              <option value="personal">ลากิจ</option>
              <option value="other">อื่น ๆ</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">จากวันที่</label>
            <input
              type="date"
              className={input}
              value={leaveFrom}
              onChange={(e) => setLeaveFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400">ถึงวันที่</label>
            <input
              type="date"
              className={input}
              value={leaveTo}
              onChange={(e) => setLeaveTo(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="text-[11px] text-slate-400">เหตุผล (ถ้ามี)</label>
            <input
              className={input}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="เช่น ป่วย / ธุระส่วนตัว"
            />
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
          disabled={leaveSubmitting || !leaveProjectId}
          onClick={() => void handleLeave()}
        >
          {leaveSubmitting ? "กำลังส่ง..." : "ส่งคำขอลา"}
        </button>
        {myLeaves.length > 0 && (
          <ul className="space-y-1.5 border-t border-white/10 pt-2">
            <li className="text-[11px] text-slate-500">คำขอล่าสุดของฉัน</li>
            {myLeaves.map((L) => (
              <li
                key={L.id}
                className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-white/8 bg-black/20 px-2.5 py-1.5 text-[11px]"
              >
                <span className="text-slate-300">
                  {L.leave_type === "sick"
                    ? "ลาป่วย"
                    : L.leave_type === "personal"
                      ? "ลากิจ"
                      : "อื่น ๆ"}{" "}
                  · {L.date_from}
                  {L.date_to !== L.date_from ? ` → ${L.date_to}` : ""}
                </span>
                <span
                  className={
                    L.status === "approved"
                      ? "text-emerald-400"
                      : L.status === "rejected"
                        ? "text-rose-400"
                        : L.status === "cancelled"
                          ? "text-slate-500"
                          : "text-amber-300"
                  }
                >
                  {L.status === "pending"
                    ? "รออนุมัติ"
                    : L.status === "approved"
                      ? "อนุมัติแล้ว"
                      : L.status === "rejected"
                        ? "ไม่อนุมัติ"
                        : L.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

<div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
        <div className="text-sm font-medium text-slate-200">ประวัติเข้างานของฉัน</div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">ยังไม่มีรายการ — กดเข้างานแล้วรีเฟรช</p>
        ) : (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto">
            {history.map((h) => (
              <li
                key={h.id}
                className="rounded-lg border border-white/10 px-2 py-1.5 text-xs text-slate-300"
              >
                <span className="text-slate-100">{h.work_date}</span>
                {" · "}
                {h.project_name}
                <span className="block text-[10px] text-slate-500">
                  เข้า {h.check_in || "—"}
                  {h.check_out ? ` · ออก ${h.check_out}` : " · ยังไม่ออก"}
                  {h.amount ? ` · ฿${h.amount.toLocaleString("th-TH")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-[10px] text-slate-600 leading-relaxed">
        ระบบกดเองและ QR ใช้หน้านี้ชุดเดียวกัน · QR ต้องเป็นของวันนี้ ·
        ถ้าผิดพลาดเรื่องเวลา แจ้ง Admin บริษัทเท่านั้น
      </p>
    </div>
  );
}

/** ปุ่มสร้าง QR วันนี้ — ใช้ในแท็บคนของ Admin */
export function AdminQrButton({ projectId }: { projectId: string }) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="space-y-1">
      <button
        type="button"
        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
        onClick={() => {
          void ensureDailyQr(projectId)
            .then((q) => {
              const u = `${typeof window !== "undefined" ? window.location.origin : ""}/attendance?qr=${encodeURIComponent(q.token)}`;
              setUrl(u);
              setErr("");
            })
            .catch((e: unknown) =>
              setErr(e instanceof Error ? e.message : "สร้าง QR ไม่สำเร็จ")
            );
        }}
      >
        สร้าง QR เข้างานวันนี้
      </button>
      {url && (
        <div className="text-[10px] text-slate-400 break-all">
          ลิงก์สแกน: {url}
          <button
            type="button"
            className="ml-2 text-sky-300 underline"
            onClick={() => void navigator.clipboard.writeText(url)}
          >
            คัดลอก
          </button>
        </div>
      )}
      {err && <div className="text-[10px] text-rose-300">{err}</div>}
    </div>
  );
}

export default function AttendanceClient(props: any) {
  return (
    <FeatureGate featureKey="attendance" title="ไม่มีสิทธิ์เข้าหน้านี้">
      <AttendanceClientInner {...props} />
    </FeatureGate>
  );
}
