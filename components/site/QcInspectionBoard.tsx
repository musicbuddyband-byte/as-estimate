"use client";

/**
 * QC ตรวจบ้านระหว่างก่อสร้าง / ก่อนส่งมอบ
 * components/site/QcInspectionBoard.tsx
 *
 * รูปแยกประเภท:
 * - defect: จุดที่ต้องแก้ (ตอนสั่งแก้)
 * - fix_example: ตัวอย่างวิธีแก้ (ตอนสั่งแก้)
 * - passed: ภาพหลังผ่าน
 * - other: อื่นๆ
 */
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export type QcStatus =
  | "pending"
  | "inspecting"
  | "rework"
  | "recheck"
  | "passed"
  | "failed";

export type QcPhotoKind = "defect" | "fix_example" | "passed" | "other";

export type QcPhoto = {
  url: string;
  kind: QcPhotoKind;
  caption?: string;
  uploaded_at?: string;
};

export type QcItem = {
  id: string;
  zone: string;
  category: string;
  title: string;
  standard?: string;
  status: QcStatus;
  severity?: "low" | "medium" | "high";
  /** @deprecated ใช้ photos_meta */
  photos?: string[];
  photos_meta?: QcPhoto[];
  inspector_name?: string | null;
  inspected_at?: string | null;
  assignee_name?: string | null;
  rework_note?: string | null;
  approver_name?: string | null;
  approved_at?: string | null;
};

const STATUS_LABEL: Record<QcStatus, string> = {
  pending: "รอตรวจ",
  inspecting: "กำลังตรวจ",
  rework: "สั่งแก้",
  recheck: "รอตรวจซ้ำ",
  passed: "ผ่าน",
  failed: "ไม่ผ่าน",
};

const STATUS_STYLE: Record<QcStatus, string> = {
  pending: "bg-slate-500/20 text-slate-200 border-slate-400/30",
  inspecting: "bg-sky-500/20 text-sky-100 border-sky-400/30",
  rework: "bg-amber-500/20 text-amber-100 border-amber-400/40",
  recheck: "bg-violet-500/20 text-violet-100 border-violet-400/30",
  passed: "bg-emerald-500/20 text-emerald-100 border-emerald-400/30",
  failed: "bg-rose-500/20 text-rose-100 border-rose-400/40",
};

const PHOTO_KIND_LABEL: Record<QcPhotoKind, string> = {
  defect: "จุดที่ต้องแก้",
  fix_example: "ตัวอย่างวิธีแก้",
  passed: "ภาพผ่านแล้ว",
  other: "อื่นๆ",
};

export const DEFAULT_QC_CHECKLIST: Omit<QcItem, "id" | "status">[] = [
  { zone: "ฐานราก", category: "โครงสร้าง", title: "ตำแหน่งเสาเข็ม / ตอม่อตรงแบบ", standard: "คลาดเคลื่อน ≤ 1 ซม." },
  { zone: "ฐานราก", category: "โครงสร้าง", title: "เหล็กเสริมครบตามแบบ", standard: "ขนาด / ระยะ / จำนวน" },
  { zone: "โครงสร้าง", category: "โครงสร้าง", title: "เสา–คาน แนวตั้ง–ระดับ", standard: "ลูกดิ่ง / ระดับน้ำ" },
  { zone: "โครงสร้าง", category: "โครงสร้าง", title: "พื้นคอนกรีต ระดับและรอยร้าว", standard: "ไม่แอ่น / ไม่ร้าววิกฤต" },
  { zone: "หลังคา", category: "สถาปัตย์", title: "โครงหลังคา / เชิงชาย", standard: "ยึดแน่น ไม่แอ่น" },
  { zone: "หลังคา", category: "สถาปัตย์", title: "วัสดุมุงไม่รั่วซึม", standard: "ทดสอบน้ำ (ถ้าทำได้)" },
  { zone: "ผนัง", category: "สถาปัตย์", title: "ฉาบเรียบ / รอยต่อ", standard: "ไม่เป็นคลื่นชัด" },
  { zone: "พื้น", category: "สถาปัตย์", title: "กระเบื้อง / แนว / เสียงตัน", standard: "แนวตรง เคาะไม่โพรง" },
  { zone: "ห้องน้ำ", category: "สุขาภิบาล", title: "กันซึม + ทดสอบน้ำขัง", standard: "24 ชม. ไม่รั่ว" },
  { zone: "ห้องน้ำ", category: "สุขาภิบาล", title: "ความชันท่อระบาย", standard: "น้ำไหลหมด ไม่ขัง" },
  { zone: "ไฟฟ้า", category: "ไฟฟ้า", title: "จุดไฟ–ปลั๊กตามแบบ", standard: "ครบทุกจุด" },
  { zone: "ไฟฟ้า", category: "ไฟฟ้า", title: "ดิน / เบรกเกอร์ / ทดสอบไฟ", standard: "ปลอดภัยตามมาตรฐาน" },
  { zone: "ประตู-หน้าต่าง", category: "สถาปัตย์", title: "เปิดปิด ซีลยาง ระดับ", standard: "ไม่ฝืด ไม่รั่ว" },
  { zone: "ภายนอก", category: "สถาปัตย์", title: "สีภายนอก / รอยต่อ", standard: "ปิดรอยต่อครบ" },
  { zone: "ส่งมอบ", category: "ทั่วไป", title: "เก็บงาน + ทำความสะอาด", standard: "พร้อมตรวจรับลูกค้า" },
];

function normalizePhotos(it: QcItem): QcPhoto[] {
  if (it.photos_meta && it.photos_meta.length) return it.photos_meta;
  return (it.photos || []).map((url) => ({
    url,
    kind: "other" as QcPhotoKind,
  }));
}

type Props = {
  projectName?: string;
  items: QcItem[];
  onStatusChange?: (id: string, status: QcStatus, extra?: Partial<QcItem>) => void;
  onAddCustom?: (draft: {
    zone: string;
    category: string;
    title: string;
    standard: string;
  }) => void | Promise<void>;
  onUploadPhoto?: (
    id: string,
    file: File,
    kind: QcPhotoKind
  ) => void | Promise<void>;
  onPrint?: () => void;
  busy?: boolean;
};

export default function QcInspectionBoard({
  projectName,
  items,
  onStatusChange,
  onAddCustom,
  onUploadPhoto,
  onPrint,
  busy,
}: Props) {
  const [zone, setZone] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({
    zone: "",
    category: "สถาปัตย์",
    title: "",
    standard: "",
  });
  const [uploadFor, setUploadFor] = useState<{
    id: string;
    kind: QcPhotoKind;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const zones = useMemo(
    () => [...new Set(items.map((i) => i.zone).filter(Boolean))].sort(),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (zone && i.zone !== zone) return false;
      if (onlyOpen && (i.status === "passed" || i.status === "failed"))
        return false;
      return true;
    });
  }, [items, zone, onlyOpen]);

  const summary = useMemo(() => {
    const total = items.length || 1;
    const passed = items.filter((i) => i.status === "passed").length;
    const rework = items.filter(
      (i) => i.status === "rework" || i.status === "recheck"
    ).length;
    const pending = items.filter(
      (i) => i.status === "pending" || i.status === "inspecting"
    ).length;
    return {
      passed,
      rework,
      pending,
      pct: Math.round((passed / total) * 100),
    };
  }, [items]);

  const printPdf = () => {
    if (onPrint) return onPrint();
    const w = window.open("", "_blank");
    if (!w) return;

    const blocks = items
      .map((i) => {
        const photos = normalizePhotos(i);
        const imgs = photos
          .map(
            (p) =>
              `<div class="ph"><img src="${p.url}"/><div class="cap">${PHOTO_KIND_LABEL[p.kind]}${p.caption ? " — " + p.caption : ""}</div></div>`
          )
          .join("");
        return `<section class="item">
          <h3>${i.zone} · ${i.title}</h3>
          <div class="meta">${i.category} · <b>${STATUS_LABEL[i.status]}</b>
          ${i.standard ? ` · เกณฑ์: ${i.standard}` : ""}</div>
          <div class="people">ผู้ตรวจ: ${i.inspector_name || "—"} · ผู้แก้: ${i.assignee_name || "—"} · อนุมัติ: ${i.approver_name || "—"}</div>
          ${i.rework_note ? `<div class="note">สั่งแก้: ${i.rework_note}</div>` : ""}
          <div class="gallery">${imgs || "<span class='muted'>ไม่มีรูป</span>"}</div>
        </section>`;
      })
      .join("");

    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>รายงาน QC</title>
<style>
body{font-family:Sarabun,system-ui,sans-serif;padding:24px;font-size:12px;color:#111;background:#fff}
h1{font-size:18px;margin:0 0 4px}
.meta-top{color:#64748b;margin-bottom:16px}
.item{border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:14px;page-break-inside:avoid}
.item h3{margin:0 0 4px;font-size:14px}
.meta,.people{color:#475569;font-size:11px;margin:2px 0}
.note{background:#fffbeb;border:1px solid #fcd34d;padding:6px 8px;border-radius:8px;margin:8px 0;font-size:11px}
.gallery{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.ph{width:140px}
.ph img{width:140px;height:100px;object-fit:cover;border-radius:8px;border:1px solid #e2e8f0}
.cap{font-size:10px;color:#64748b;margin-top:2px}
.muted{color:#94a3b8;font-size:11px}
@media print{.item{break-inside:avoid}}
</style></head><body>
<h1>รายงานตรวจ QC — ${projectName || ""}</h1>
<div class="meta-top">พิมพ์ ${new Date().toLocaleString("th-TH")} · ผ่าน ${summary.passed}/${items.length} (${summary.pct}%)</div>
${blocks}
<p style="margin-top:28px">ผู้ตรวจ ____________　ผู้รับมอบ ____________　วันที่ ________</p>
<script>window.onload=()=>window.print()</script>
</body></html>`);
    w.document.close();
  };

  const openUpload = (id: string, kind: QcPhotoKind) => {
    setUploadFor({ id, kind });
    setTimeout(() => fileRef.current?.click(), 50);
  };

  const downloadPhoto = async (url: string, name: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name || "qc-photo.jpg";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      window.open(url, "_blank");
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f || !uploadFor || !onUploadPhoto) return;
          void onUploadPhoto(uploadFor.id, f, uploadFor.kind);
          setUploadFor(null);
        }}
      />

      {/* Hero */}
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950/40 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-emerald-300/80">
              Quality Control
            </p>
            <h2 className="text-lg font-semibold text-white">
              ตรวจบ้านระหว่างก่อสร้าง
            </h2>
            <p className="mt-1 text-xs text-slate-400 max-w-lg">
              แนบรูปไม่บังคับ · สั่งแก้แนะนำติดรูปจุดเสีย + ตัวอย่างแก้ ·
              ผ่านแล้วแนะนำติดรูปหลังเก็บงาน · ดาวน์โหลดรูปและพิมพ์รายงานพร้อมภาพได้
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onAddCustom && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl border-white/20 text-slate-200"
                onClick={() => setShowAdd((v) => !v)}
              >
                + เพิ่มมาตรฐานเอง
              </Button>
            )}
            <Button
              size="sm"
              className="rounded-xl bg-white text-slate-900"
              onClick={printPdf}
            >
              พิมพ์รายงาน QC
            </Button>
          </div>
        </div>

        {showAdd && onAddCustom && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4 grid sm:grid-cols-2 gap-2">
            <input
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"
              placeholder="โซน * เช่น ชั้น 1"
              value={draft.zone}
              onChange={(e) => setDraft((d) => ({ ...d, zone: e.target.value }))}
            />
            <input
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"
              placeholder="หมวด เช่น สถาปัตย์"
              value={draft.category}
              onChange={(e) =>
                setDraft((d) => ({ ...d, category: e.target.value }))
              }
            />
            <input
              className="sm:col-span-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"
              placeholder="ชื่อรายการตรวจ *"
              value={draft.title}
              onChange={(e) =>
                setDraft((d) => ({ ...d, title: e.target.value }))
              }
            />
            <input
              className="sm:col-span-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"
              placeholder="เกณฑ์ / มาตรฐาน (ไม่บังคับ)"
              value={draft.standard}
              onChange={(e) =>
                setDraft((d) => ({ ...d, standard: e.target.value }))
              }
            />
            <div className="sm:col-span-2 flex gap-2">
              <Button
                size="sm"
                disabled={busy || !draft.zone.trim() || !draft.title.trim()}
                onClick={() => {
                  void Promise.resolve(
                    onAddCustom({
                      zone: draft.zone.trim(),
                      category: draft.category.trim() || "ทั่วไป",
                      title: draft.title.trim(),
                      standard: draft.standard.trim(),
                    })
                  ).then(() => {
                    setDraft({
                      zone: "",
                      category: "สถาปัตย์",
                      title: "",
                      standard: "",
                    });
                    setShowAdd(false);
                  });
                }}
              >
                บันทึกรายการ
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowAdd(false)}
              >
                ยกเลิก
              </Button>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ["ผ่านแล้ว", summary.passed, "text-emerald-300"],
            ["ต้องแก้ / ตรวจซ้ำ", summary.rework, "text-amber-300"],
            ["รอตรวจ", summary.pending, "text-sky-300"],
            ["% ผ่าน", `${summary.pct}%`, "text-white"],
          ].map(([l, v, c]) => (
            <div
              key={String(l)}
              className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2.5"
            >
              <div className="text-[10px] text-slate-500">{l}</div>
              <div className={`text-xl font-bold tabular-nums ${c}`}>{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-400"
            style={{ width: `${summary.pct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <select
          className="rounded-xl border border-white/10 bg-slate-900 px-3 py-1.5 text-xs"
          value={zone}
          onChange={(e) => setZone(e.target.value)}
        >
          <option value="">ทุกโซน</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
          />
          เฉพาะที่ยังไม่ปิด
        </label>
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {filtered.map((it) => {
          const photos = normalizePhotos(it);
          return (
            <li
              key={it.id}
              className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {it.zone}
                    </span>
                    <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-200">
                      {it.category}
                    </span>
                  </div>
                  <div className="font-medium text-sm text-white">{it.title}</div>
                  {it.standard && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      เกณฑ์: {it.standard}
                    </div>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[it.status]}`}
                >
                  {STATUS_LABEL[it.status]}
                </span>
              </div>

              {/* Photos by kind */}
              {photos.length > 0 && (
                <div className="space-y-2">
                  {(["defect", "fix_example", "passed", "other"] as QcPhotoKind[]).map(
                    (kind) => {
                      const group = photos.filter((p) => p.kind === kind);
                      if (!group.length) return null;
                      return (
                        <div key={kind}>
                          <p className="text-[10px] text-slate-500 mb-1">
                            {PHOTO_KIND_LABEL[kind]}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {group.map((p, idx) => (
                              <div key={p.url + idx} className="relative group">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={p.url}
                                  alt={PHOTO_KIND_LABEL[kind]}
                                  className="h-16 w-16 rounded-lg object-cover border border-white/10"
                                />
                                <button
                                  type="button"
                                  title="ดาวน์โหลด"
                                  className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] text-white py-0.5 opacity-0 group-hover:opacity-100 rounded-b-lg"
                                  onClick={() =>
                                    void downloadPhoto(
                                      p.url,
                                      `qc-${kind}-${idx + 1}.jpg`
                                    )
                                  }
                                >
                                  โหลด
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              )}

              <div className="text-[10px] text-slate-500 space-y-0.5">
                {it.inspector_name && <div>ผู้ตรวจ: {it.inspector_name}</div>}
                {it.assignee_name && <div>ผู้รับแก้: {it.assignee_name}</div>}
                {it.rework_note && (
                  <div className="text-amber-200/90">สั่งแก้: {it.rework_note}</div>
                )}
                {it.approver_name && <div>อนุมัติโดย: {it.approver_name}</div>}
              </div>

              {/* Attach by context */}
              {onUploadPhoto && (
                <div className="flex flex-wrap gap-1.5">
                  {(it.status === "rework" ||
                    it.status === "inspecting" ||
                    it.status === "recheck") && (
                    <>
                      <button
                        type="button"
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100"
                        onClick={() => openUpload(it.id, "defect")}
                      >
                        + รูปจุดที่ต้องแก้
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-100"
                        onClick={() => openUpload(it.id, "fix_example")}
                      >
                        + รูปตัวอย่างวิธีแก้
                      </button>
                    </>
                  )}
                  {(it.status === "passed" ||
                    it.status === "recheck" ||
                    it.status === "inspecting") && (
                    <button
                      type="button"
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-100"
                      onClick={() => openUpload(it.id, "passed")}
                    >
                      + รูปผ่านแล้ว
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400"
                    onClick={() => openUpload(it.id, "other")}
                  >
                    + รูปอื่นๆ
                  </button>
                </div>
              )}

              {onStatusChange && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/5">
                  {(
                    [
                      ["inspecting", "เริ่มตรวจ"],
                      ["rework", "สั่งแก้"],
                      ["recheck", "รอตรวจซ้ำ"],
                      ["passed", "ผ่าน"],
                      ["failed", "ไม่ผ่าน"],
                    ] as [QcStatus, string][]
                  ).map(([st, label]) => (
                    <button
                      key={st}
                      type="button"
                      className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/5"
                      onClick={() => onStatusChange(it.id, st)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!filtered.length && (
        <p className="text-center text-sm text-slate-500 py-8">
          ไม่มีรายการ — กดโหลดชุดมาตรฐาน หรือเพิ่มมาตรฐานเอง
        </p>
      )}
    </div>
  );
}
