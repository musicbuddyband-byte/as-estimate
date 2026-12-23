"use client";

/**
 * วางที่: components/boq/BoqPriceLockBar.tsx
 * ใช้บนหน้า BOQ รวม หรือแถบบนโครงสร้าง
 *
 * <BoqPriceLockBar projectId={projectId} onDone={() => reload()} />
 */
import { useCallback, useEffect, useState } from "react";
import {
  listBoqPriceVersions,
  saveBoqPrices,
  updateBoqPricesFromMaster,
  rollbackBoqPrices,
  deleteBoqPriceVersion,
  type BoqPriceVersion,
} from "@/lib/boq-price-lock";
import { Button } from "@/components/ui/button";

export default function BoqPriceLockBar({
  projectId,
  onDone,
}: {
  projectId: string;
  onDone?: () => void;
}) {
  const [versions, setVersions] = useState<BoqPriceVersion[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [versionName, setVersionName] = useState("");

  const load = useCallback(async () => {
    if (!projectId) return;
    try {
      const list = await listBoqPriceVersions(projectId, 20);
      setVersions(list);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดประวัติราคาไม่สำเร็จ");
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = versions.find((v) => v.is_current);
  const previous = versions.find((v) => !v.is_current);

  const run = async (
    key: string,
    fn: () => Promise<{ success: boolean; message: string }>
  ) => {
    if (!projectId) return;
    setBusy(key);
    setMsg("");
    try {
      const res = await fn();
      setMsg(res.message);
      await load();
      onDone?.();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(null);
    }
  };

  const handleSave = () => {
    const name = versionName.trim();
    if (!name) {
      setMsg("กรุณาตั้งชื่อเวอร์ชันก่อนบันทึก BOQ (ล็อคราคา)");
      return;
    }
    if (
      !confirm(
        `บันทึก BOQ ล็อคราคาเป็นเวอร์ชัน:\n「${name}」\n\nราคาปัจจุบันใน BOQ จะถูก snapshot เก็บไว้`
      )
    ) {
      return;
    }
    void run("save", async () => {
      const res = await saveBoqPrices(
        projectId,
        `ผู้ใช้กดบันทึก BOQ / ล็อคราคา · ${name}`,
        name
      );
      if (res.success) setVersionName("");
      return res;
    });
  };

  const handleDelete = (v: BoqPriceVersion) => {
    const title = v.label || v.id.slice(0, 8);
    const warn = v.is_current
      ? `「${title}」เป็นเวอร์ชันปัจจุบัน\nลบแล้วระบบจะเลื่อนไปเวอร์ชันล่าสุดที่เหลือ (ถ้ามี)\n\nยืนยันลบ?`
      : `ลบเวอร์ชัน「${title}」?\n\nจะลบ snapshot ราคาของเวอร์ชันนี้ออกถาวร`;
    if (!confirm(warn)) return;
    void run(`del-${v.id}`, () => deleteBoqPriceVersion(projectId, v.id));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            ราคา BOQ · ล็อค / อัปเดต / ย้อนกลับ
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            ตั้งชื่อเวอร์ชันก่อนบันทึก · อัปเดต = ดึงจากคลัง (สำรองก่อน) · ย้อนกลับ /
            ลบเวอร์ชันได้จากประวัติ
          </p>
        </div>
        {current && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] text-emerald-900">
            ปัจจุบัน: {current.label}
            <span className="text-emerald-700/80">
              {" "}
              · {new Date(current.created_at).toLocaleString("th-TH")}
            </span>
            <span className="block tabular-nums">
              {current.entry_count} รายการ · ฿
              {Number(current.total_amount).toLocaleString("th-TH", {
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
        )}
      </div>

      {/* ชื่อเวอร์ชันก่อนล็อค */}
      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
        <label className="mb-1 block text-[11px] font-medium text-sky-900">
          ชื่อเวอร์ชัน (บังคับก่อนบันทึก BOQ ล็อคราคา)
        </label>
        <input
          type="text"
          value={versionName}
          onChange={(e) => setVersionName(e.target.value)}
          placeholder='เช่น "หลังถอดโครงสร้างครบ" / "ก่อนปรับราคาเหล็ก"'
          className="w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none ring-sky-300 placeholder:text-slate-400 focus:ring-2"
          maxLength={120}
          disabled={!!busy}
        />
        <p className="mt-1 text-[10px] text-sky-800/70">
          ชื่อนี้จะโชว์ในประวัติราคา และใช้ตอนย้อนกลับ / เปรียบเทียบ
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="bg-sky-600 hover:bg-sky-500"
          disabled={!!busy || !versionName.trim()}
          onClick={handleSave}
        >
          {busy === "save" ? "กำลังบันทึก..." : "บันทึก BOQ (ล็อคราคา)"}
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="border-amber-300 text-amber-900 hover:bg-amber-50"
          disabled={!!busy}
          onClick={() => {
            if (
              !confirm(
                "อัปเดตราคาจากคลังวัสดุบริษัท?\n\nระบบจะสำรองราคาปัจจุบันไว้ก่อน แล้วดึงราคาใหม่จากคลัง\nสามารถกด「ย้อนราคาก่อนหน้า」ได้ถ้าผิดพลาด"
              )
            )
              return;
            void run("update", () =>
              updateBoqPricesFromMaster(projectId, "อัปเดตจากคลังบริษัท")
            );
          }}
        >
          {busy === "update" ? "กำลังอัปเดต..." : "อัปเดตราคาจากคลัง"}
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="border-slate-300"
          disabled={!!busy || !previous}
          onClick={() => {
            if (
              !confirm(
                previous
                  ? `ย้อนกลับไป「${previous.label}」\n${new Date(previous.created_at).toLocaleString("th-TH")} ?`
                  : "ย้อนกลับ?"
              )
            )
              return;
            void run("rollback", () => rollbackBoqPrices(projectId));
          }}
        >
          {busy === "rollback"
            ? "กำลังย้อน..."
            : previous
              ? "ย้อนราคาก่อนหน้า"
              : "ยังไม่มีเวอร์ชันย้อน"}
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-700 whitespace-pre-wrap">
          {msg}
        </div>
      )}

      {versions.length > 0 && (
        <div className="border-t border-slate-100 pt-2">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            ประวัติราคา
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-[11px]">
            {versions.map((v) => (
              <li
                key={v.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${
                  v.is_current ? "bg-emerald-50 text-emerald-900" : "text-slate-600"
                }`}
              >
                <span className="min-w-0 flex-1">
                  {v.is_current && (
                    <span className="mr-1 rounded bg-emerald-600 px-1 text-[9px] text-white">
                      ปัจจุบัน
                    </span>
                  )}
                  <span className="font-medium">{v.label}</span>{" "}
                  <span className="text-slate-400">
                    · {new Date(v.created_at).toLocaleString("th-TH")}
                  </span>
                  <span className="ml-2 tabular-nums text-slate-500">
                    ฿
                    {Number(v.total_amount).toLocaleString("th-TH", {
                      maximumFractionDigits: 0,
                    })}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {!v.is_current && (
                    <button
                      type="button"
                      className="text-[10px] text-sky-600 hover:underline disabled:opacity-40"
                      disabled={!!busy}
                      onClick={() => {
                        if (!confirm(`ย้อนไปเวอร์ชันนี้?\n${v.label}`)) return;
                        void run("rollback", () =>
                          rollbackBoqPrices(projectId, v.id)
                        );
                      }}
                    >
                      ใช้เวอร์ชันนี้
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                    disabled={!!busy}
                    onClick={() => handleDelete(v)}
                  >
                    {busy === `del-${v.id}` ? "ลบ..." : "ลบ"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
