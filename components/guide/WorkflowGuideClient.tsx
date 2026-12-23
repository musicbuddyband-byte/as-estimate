"use client";

/**
 * วางที่: components/guide/WorkflowGuideClient.tsx
 * หน้าแรก · ลำดับการใช้งานแอป (ก่อนเริ่มงานจริง)
 */
import Link from "next/link";
import { useState } from "react";

type Step = {
  title: string;
  detail: string;
  href?: string;
};

type Phase = {
  id: string;
  num: string;
  title: string;
  subtitle: string;
  color: string;
  border: string;
  tip?: string;
  steps: Step[];
};

const PHASES: Phase[] = [
  {
    id: "setup",
    num: "01",
    title: "เตรียมฐานข้อมูลก่อนเข้าไซต์",
    subtitle: "ต้องมี BOQ ก่อน — ไม่งั้นหน้างาน/การเงินจะไม่มีตัวเลขเทียบ",
    color: "from-sky-500/20 to-cyan-600/10",
    border: "border-sky-500/30",
    tip: "สำคัญ: คำนวณและบันทึก BOQ (ล็อคราคา) ก่อนเปิดคุมไซต์จริง เพื่อให้มีฐานราคา ปริมาณ และหมวดงานไปใช้ทั้งระบบ",
    steps: [
      {
        title: "สร้างโปรเจกต์",
        detail: "ตั้งชื่อไซต์ วันที่เริ่ม–สิ้นสุด ผูกบริษัท (organization)",
        href: "/",
      },
      {
        title: "คลังวัสดุบริษัท",
        detail: "กำหนดรายการวัสดุ/ค่าแรง/เครื่องมือ และราคาขององค์กร",
        href: "/org-master",
      },
      {
        title: "ออกแบบต้นทุนบริษัท",
        detail: "มาตรฐานส่วนผสม / อัตราส่วน วิเคราะห์ต้นทุนต่อหน่วยก่อนถอดแบบ",
        href: "/org-master-std",
      },
      {
        title: "เลือกงานประมาณราคา",
        detail: "เข้าหมวดโครงสร้าง หลังคา สถาปัตย์ สุขาภิบาล ไฟฟ้า ฯลฯ",
      },
      {
        title: "คำนวณครบทุกหมวด",
        detail: "ถอดปริมาณจนครบ แล้วเปิดหน้า BOQ รวม",
      },
      {
        title: "เปิด BOQ → บันทึก BOQ (ล็อคราคา)",
        detail: "ล็อคราคาเพื่อเป็นฐานเทียบใช้จริง กันราคาคลังเปลี่ยนแล้วโปรเจกต์เก่าเพี้ยน",
      },
    ],
  },
  {
    id: "site",
    num: "02",
    title: "ควบคุมหน้างาน",
    subtitle: "สั่งงาน · คน · ของ · เหตุการณ์ · รูป · รายงานวัน",
    color: "from-emerald-500/20 to-teal-600/10",
    border: "border-emerald-500/30",
    steps: [
      {
        title: "งาน — เลือกงาน / สั่งงาน",
        detail: "แผนเป็นขั้น แผนตรวจ สั่งซื้อ/จอง ติดตามสถานะ",
      },
      {
        title: "ปฏิทิน",
        detail: "ดูลำดับงาน แกนต์ / ไทม์ไลน์ / ปฏิทินเดือน",
      },
      {
        title: "คน",
        detail: "รายชื่อทีม ผูกบัญชี ลงเวลา (หรือใช้หน้าเข้างานวันนี้)",
        href: "/attendance",
      },
      {
        title: "ของ",
        detail: "สั่งซื้อ · ย้าย · ยืม · คืน · เบิกใช้ · สมุดเข้า–ออก",
      },
      {
        title: "งานเพิ่มเติม / เหตุการณ์",
        detail: "บันทึกความเคลื่อนไหว ปัญหา งานแก้ พร้อมรูปและคอมเมนต์",
      },
      {
        title: "รูป",
        detail: "โจทย์ถ่ายรูปตามจุดสำคัญ → เก็บเป็น As-built",
      },
      {
        title: "รายงานวัน",
        detail: "สรุปงาน/ของ/เหตุการณ์/รูป พิมพ์ PDF ส่งต่อวัน",
      },
    ],
  },
  {
    id: "finance",
    num: "03",
    title: "การเงินโครงการ",
    subtitle: "งวด · รับ–จ่าย · จัดสรร · เทียบงบ BOQ",
    color: "from-violet-500/20 to-fuchsia-600/10",
    border: "border-violet-500/30",
    steps: [
      {
        title: "งวดงาน",
        detail: "กำหนดงวดเพื่อติดตามงานและจังหวะเบิกเงิน",
      },
      {
        title: "รายรับ–รายจ่าย",
        detail: "ติดตาม อนุมัติจ่าย บันทึกค่าใช้จ่ายจริง (รวมจากสั่งของ/ค่าแรงเมื่อสถานะจ่ายแล้ว)",
      },
      {
        title: "จัดสรร",
        detail: "ฝาก/ถอน แยกรายได้สำรอง ยามฉุกเฉิน",
      },
      {
        title: "งบประมาณ BOQ",
        detail: "เทียบงานจริงกับคำนวณ BOQ · % คลาดเคลื่อน · กำไร/ขาดทุน",
      },
    ],
  },
  {
    id: "docs",
    num: "04",
    title: "เอกสาร & ข้อมูลโครงการ",
    subtitle: "ส่งมอบ · สเปค · เซอร์วิส · แบบ",
    color: "from-amber-500/20 to-orange-600/10",
    border: "border-amber-500/30",
    steps: [
      { title: "ตรวจบ้านก่อนส่งมอบ", detail: "เช็กลิสต์ ผ่าน/แก้ แนบรูป พิมพ์รายงาน" },
      { title: "สเปควัสดุ", detail: "รหัสสี กระเบื้อง รุ่น แหล่งซื้อ การรับประกัน" },
      { title: "เซอร์วิสหลังการขาย", detail: "นัดหมายรายเดือน แจ้งซ่อม ปฏิทินเตือน" },
      { title: "แบบก่อสร้าง", detail: "เก็บแบบเดิม / แบบแก้ไข เปิดย้อนหลัง" },
    ],
  },
  {
    id: "org",
    num: "05",
    title: "ภาพรวมบริษัท",
    subtitle: "บอร์ดบริหาร · ทุกโปรเจกต์ในองค์กร",
    color: "from-rose-500/20 to-pink-600/10",
    border: "border-rose-500/30",
    steps: [
      {
        title: "บอร์ดบริหาร",
        detail: "ผลประกอบการ ความคืบหน้า สถานะงาน กำไร–ขาดทุน",
        href: "/org-overview",
      },
      { title: "วัสดุเหลือหน้างาน", detail: "คงเหลือคิดเป็นจำนวนและเงิน" },
      { title: "เทียบ BOQ vs ใช้จริง", detail: "จากแท็กใช้จริง / สมุดออก" },
      { title: "ผลงานบุคคล", detail: "งานสำเร็จ ล่าช้า วันทำงาน ลา" },
      { title: "เหตุการณ์หน้างาน", detail: "รวมตามประเภทในช่วงที่เลือก" },
      { title: "บอร์ดเครื่องมือกลาง", detail: "ทุกไซต์ในบริษัท อยู่ที่ใคร ไซต์ไหน" },
    ],
  },
];

export default function WorkflowGuideClient() {
  const [openId, setOpenId] = useState<string>("setup");

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6 pb-16">
      <header className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-400/90">
          คู่มือเริ่มต้น · Workflow
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          ลำดับการใช้งานแอป
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
          ดูภาพรวมก่อนเริ่ม เพื่อไม่สับสนว่าควรทำอะไรก่อน–หลัง และทำไมต้องมี BOQ
          เป็นฐานก่อนเปิดหน้างานจริง
        </p>
      </header>

      {/* Why BOQ first */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-slate-900/80 to-slate-950 p-5">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl" />
        <p className="text-xs font-semibold text-amber-200 mb-1">ทำไมต้องคำนวณ BOQ ก่อน?</p>
        <p className="text-sm text-slate-200 leading-relaxed relative">
          BOQ คือฐานข้อมูลกลางของโปรเจกต์ — หมวดงาน ปริมาณ ราคา วัสดุ/ค่าแรง
          ถ้ายังไม่มี BOQ ระบบจะเทียบใช้จริงไม่ได้ สั่งของโดยไม่มีเพดาน
          งบประมาณว่าง และหน้าภาพรวมจะไม่มีตัวเลขกำไร–ขาดทุนที่อิงแผน
        </p>
        <ul className="mt-3 grid gap-1.5 text-xs text-slate-400 sm:grid-cols-2 relative">
          <li className="flex gap-2">
            <span className="text-amber-400">✓</span> คุมสั่งของไม่ให้เกินแผน
          </li>
          <li className="flex gap-2">
            <span className="text-amber-400">✓</span> เทียบต้นทุนจริง vs คำนวณ
          </li>
          <li className="flex gap-2">
            <span className="text-amber-400">✓</span> ดึงหมวดย่อยไปแผนงานหน้าไซต์
          </li>
          <li className="flex gap-2">
            <span className="text-amber-400">✓</span> งบประมาณและงวดมีจุดอ้างอิง
          </li>
        </ul>
      </div>

      {/* Flow strip */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        {PHASES.map((p, i) => (
          <span key={p.id} className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpenId(p.id)}
              className={`rounded-full border px-2.5 py-1 transition ${
                openId === p.id
                  ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-100"
                  : "border-white/10 text-slate-400 hover:border-white/20"
              }`}
            >
              {p.num} {p.title.replace(/^เตรียม/, "ฐาน").slice(0, 12)}
            </button>
            {i < PHASES.length - 1 && <span className="text-slate-600">→</span>}
          </span>
        ))}
      </div>

      <div className="space-y-4">
        {PHASES.map((phase) => {
          const open = openId === phase.id;
          return (
            <section
              key={phase.id}
              className={`rounded-2xl border bg-gradient-to-br ${phase.color} ${phase.border} overflow-hidden`}
            >
              <button
                type="button"
                onClick={() => setOpenId(open ? "" : phase.id)}
                className="w-full flex items-start gap-3 p-4 text-left"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/20 text-sm font-bold text-white">
                  {phase.num}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-white">{phase.title}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">{phase.subtitle}</p>
                </div>
                <span className="text-slate-500 text-xs mt-1">{open ? "ซ่อน" : "เปิด"}</span>
              </button>

              {open && (
                <div className="border-t border-white/10 px-4 pb-4 pt-1 space-y-3">
                  {phase.tip && (
                    <p className="text-xs text-amber-100/90 bg-black/20 rounded-xl px-3 py-2 leading-relaxed">
                      {phase.tip}
                    </p>
                  )}
                  <ol className="space-y-2">
                    {phase.steps.map((s, idx) => (
                      <li
                        key={s.title}
                        className="flex gap-3 rounded-xl border border-white/8 bg-black/25 px-3 py-2.5"
                      >
                        <span className="text-[11px] font-mono text-slate-500 mt-0.5 w-5">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-100">
                              {s.title}
                            </span>
                            {s.href && (
                              <Link
                                href={s.href}
                                className="text-[10px] text-sky-400 hover:text-sky-300"
                              >
                                ไปหน้านี้ →
                              </Link>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                            {s.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="text-xs text-slate-400 flex-1 leading-relaxed">
          พร้อมแล้ว? สร้างโปรเจกต์ → ตั้งคลัง/ต้นทุน → คำนวณ BOQ ให้ครบ แล้วค่อยเปิดคุมไซต์
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/"
            className="rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white"
          >
            ไปหน้าแรก
          </Link>
          <Link
            href="/org-overview"
            className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-200 hover:bg-white/5"
          >
            ภาพรวมบริษัท
          </Link>
        </div>
      </div>
    </div>
  );
}
