"use client";

type Props = {
  type?: string;
  className?: string;
};

function resolve(type?: string): { src: string; title: string } {
  const t = (type || "").trim().toLowerCase();

  switch (t) {
    case "slab_one_way":
      return {
        src: "/slab-diagrams/01-bottom.svg",
        title: "เหล็กล่าง",
      };

    case "slab_two_way":
    case "slab": // ค่าเก่า
      return {
        src: "/slab-diagrams/02-top-bottom.svg",
        title: "เหล็กบนและเหล็กล่าง",
      };

    case "extra_koma":
      return {
        src: "/slab-diagrams/03-extra-koma.svg",
        title: "เหล็กเสริมพิเศษและเหล็กคอม้า",
      };

    case "extra_bottom":
      return {
        src: "/slab-diagrams/04-extra-bottom.svg",
        title: "เหล็กเสริมพิเศษและเหล็กล่าง",
      };

    case "gs":
      return {
        src: "/slab-diagrams/05-on-grade.svg",
        title: "พื้นบนดิน",
      };

    case "ps":
      return {
        src: "/slab-diagrams/06-precast.svg",
        title: "พื้นคอนกรีตอัดแรงสำเร็จรูป",
      };

    default:
      return {
        src: "/slab-diagrams/02-top-bottom.svg",
        title: "เหล็กบนและเหล็กล่าง",
      };
  }
}

export default function SlabDiagram({ type, className = "" }: Props) {
  const { src, title } = resolve(type);

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      <p className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-center text-xs font-semibold text-slate-600">
        {title}
      </p>
      <div className="flex justify-center p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={title}
          className="h-auto w-full max-w-xl object-contain"
        />
      </div>
      <p className="pb-2 text-center text-[10px] text-slate-400">
        แผนภาพประกอบการกรอกข้อมูล · ไม่ใช่แบบก่อสร้าง
      </p>
    </div>
  );
}