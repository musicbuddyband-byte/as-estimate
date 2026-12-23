"use client";

/**
 * วางที่: app/org-master-std/page.tsx
 * ออกแบบต้นทุนบริษัท — เลียนแบบ admin/standards ครบ
 * (โครงทรัส · คำนวณราคา · ส่งออกคลังวัสดุบริษัท · ส่วนประกอบ/บทบาท)
 * ข้อมูล scope=org + organization_id เท่านั้น
 */

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listOrganizations,
  listOrganizationsForUser,
} from "../admin/actions";
import { importStandardsFromPlatform } from "./actions";

type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  unit: string;
  item_type: string;
  is_active: boolean;
  unit_price?: number | null;
  /** ความยาวมาตรฐานต่อหน่วยขาย เช่น ท่อนละ 6.00 ม. */
  standard_length?: number | null;
  unit_weight?: number | null;
};

type StandardComponent = {
  id: string;
  item_id: string;
  qty_per_unit: number;
  waste_factor: number;
  is_fixed: boolean;
  note: string | null;
  sort_order: number;
  /** บทบาทสมาชิกโครง (optional — เก็บใน note ถ้ายังไม่มีคอลัมน์) */
  master_items?: MasterItem;
};

type StandardType = "ratio" | "mix" | "conversion" | "manual" | "frame";

type MasterStandard = {
  id: string;
  code: string;
  name: string;
  category: string;
  input_unit: string;
  waste_percent: number;
  standard_type: StandardType;
  description: string | null;
  is_active: boolean;
  material_unit_price?: number | null;
  labor_unit_price?: number | null;
  exported_item_id?: string | null;
  last_calculated_at?: string | null;
  standard_components?: StandardComponent[];
};

const CATEGORIES = [
  "เตรียมการ",
  "โครงสร้าง",
  "หลังคา",
  "สถาปัตยกรรม",
  "ไฟฟ้า",
  "ประปา-สุขาภิบาล",
  "อื่นๆ",
];

const CATEGORY_CODES: Record<string, string> = {
  เตรียมการ: "PR",
  โครงสร้าง: "S",
  หลังคา: "RF",
  สถาปัตยกรรม: "A",
  ไฟฟ้า: "EL",
  "ประปา-สุขาภิบาล": "SN",
  อื่นๆ: "OW",
};

const STANDARD_TYPES: { value: StandardType; label: string; hint: string }[] = [
  {
    value: "ratio",
    label: "อัตราส่วน (ratio)",
    hint: "เช่น ปูน : ทราย : หิน",
  },
  {
    value: "mix",
    label: "ส่วนผสม (mix)",
    hint: "หลายรายการต่อ 1 หน่วย · เผื่อรายชิ้น",
  },
  {
    value: "conversion",
    label: "แปลงหน่วย (conversion)",
    hint: "แปลงหน่วยเดียว",
  },
  {
    value: "manual",
    label: "กรอกเอง (manual)",
    hint: "ไม่บังคับสูตร",
  },
  {
    value: "frame",
    label: "โครง / ทรัส (frame)",
    hint: "อะเส · จันทัน · แป · เพลท ต่อ ม. หรือต่อชุด → ส่งออกคลังบริษัท แล้วเลือกที่หน้าหลังคา",
  },
];

/** บทบาทสมาชิกโครง — ใส่ในหมายเหตุเพื่อจัดกลุ่ม */
const FRAME_ROLES = [
  { value: "", label: "— ไม่ระบุ —" },
  { value: "ase", label: "อะเส / ขอบ" },
  { value: "khue", label: "ขื่อ" },
  { value: "rafter", label: "จันทัน" },
  { value: "ridge", label: "อกไก่ / สัน" },
  { value: "purlin", label: "แป" },
  { value: "web", label: "โครงย่อย / เว็บ" },
  { value: "plate", label: "แผ่นเพลท / แผ่นยึด" },
  { value: "fastener", label: "น็อต / สลัก" },
  { value: "labor", label: "ค่าแรง" },
  { value: "other", label: "อื่น ๆ" },
];

const FRAME_ROLE_LABEL: Record<string, string> = Object.fromEntries(
  FRAME_ROLES.filter((r) => r.value).map((r) => [r.value, r.label])
);

const UNIT_PRESETS = ["ม.", "ชุด", "ตร.ม.", "ลบ.ม.", "เส้น", "จุด"];

const emptyForm = {
  code: "",
  name: "",
  category: "หลังคา",
  input_unit: "ม.",
  waste_percent: "0",
  standard_type: "frame" as StandardType,
  description: "",
};

function parseRoleFromNote(note: string | null): string {
  if (!note) return "";
  const m = note.match(/^\[role:([a-z_]+)\]\s*/i);
  return m ? m[1].toLowerCase() : "";
}

function stripRoleFromNote(note: string | null): string {
  if (!note) return "";
  return note.replace(/^\[role:[a-z_]+\]\s*/i, "").trim();
}

function buildNote(role: string, note: string): string | null {
  const body = note.trim();
  if (role) {
    return body ? `[role:${role}] ${body}` : `[role:${role}]`;
  }
  return body || null;
}

/** ข้อความอ้างอิงหน่วยขาย Master (ไม่ใช้เป็นหน่วยปริมาณในมาตรฐาน) */
function itemSellMeta(item?: MasterItem | null): string {
  if (!item) return "";
  const unit = (item.unit || "").trim() || "หน่วย";
  const price = Number(item.unit_price) || 0;
  const len = Number(item.standard_length) || 0;
  const parts: string[] = [];
  parts.push(`ขายเป็น${unit}`);
  if (len > 0) parts.push(`ยาว ${len} ม./${unit}`);
  if (price > 0) {
    parts.push(
      `${price.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท/${unit}`
    );
    if (len > 0) {
      const perM = price / len;
      parts.push(
        `≈ ${perM.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท/ม.`
      );
    }
  }
  return parts.join(" · ");
}

/** หน่วยที่แสดงคู่กับปริมาณในมาตรฐาน = หน่วยของมาตรฐาน ไม่ใช่หน่วยขาย */
function qtyUnitLabel(
  standardInputUnit: string,
  item?: MasterItem | null
): string {
  const std = (standardInputUnit || "").trim();
  if (std) return std;
  return item?.unit || "หน่วย";
}

export default function OrgMasterStdPage() {
  const router = useRouter();
  const [orgs, setOrgs] = useState<{ id: string; name: string; slug?: string | null }[]>([]);
  const [orgId, setOrgId] = useState("");
  const [standards, setStandards] = useState<MasterStandard[]>([]);
  const [items, setItems] = useState<MasterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [importing, setImporting] = useState(false);
  const [banner, setBanner] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const [selectedStandardId, setSelectedStandardId] = useState<string | null>(
    null
  );
  const [compKind, setCompKind] = useState<"material" | "labor">("material");
  const [compFilterUnit, setCompFilterUnit] = useState("");
  const [compItemId, setCompItemId] = useState("");
  const [compItemSearch, setCompItemSearch] = useState("");
  const [compQty, setCompQty] = useState("");
  const [compWaste, setCompWaste] = useState("1.00");
  const [compFixed, setCompFixed] = useState(true);
  const [compNote, setCompNote] = useState("");
  const [compRole, setCompRole] = useState("");
  const [compLoading, setCompLoading] = useState(false);
  const [filterCategory, setFilterCategory] = useState("ทั้งหมด");
  const [filterType, setFilterType] = useState("ทั้งหมด");

  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editCompQty, setEditCompQty] = useState("");
  const [editCompWaste, setEditCompWaste] = useState("1.00");
  const [editCompFixed, setEditCompFixed] = useState(true);
  const [editCompNote, setEditCompNote] = useState("");
  const [editCompRole, setEditCompRole] = useState("");
  const [editCompLoading, setEditCompLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      const isPlatformAdmin = profile?.role === "admin";

      const res = await listOrganizationsForUser({
        user_id: user.id,
        is_platform_admin: isPlatformAdmin,
      });
      let list = res.success ? res.data || [] : [];
      if (!list.length) {
        const all = await listOrganizations();
        list = all.success ? all.data || [] : [];
      }
      setOrgs(list);
      if (list.length) {
        setOrgId(list[0].id);
        setCanManage(true);
      }
      setLoading(false);
    };
    void init();
  }, [router]);

  useEffect(() => {
    if (!orgId) return;
    void (async () => {
      setLoading(true);
      await Promise.all([loadStandards(), loadItems()]);
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const loadStandards = async () => {
    if (!orgId) {
      setStandards([]);
      return;
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("master_standards")
      .select(
        `
        *,
        standard_components (
          id,
          item_id,
          qty_per_unit,
          waste_factor,
          is_fixed,
          note,
          sort_order,
          master_items ( id, code, name, short_name, unit, item_type, is_active, unit_price, standard_length, unit_weight )
        )
      `
      )
      .eq("scope", "org")
      .eq("organization_id", orgId)
      .order("category")
      .order("code");

    if (error) {
      console.warn(error.message);
      setBanner("โหลดมาตรฐานไม่สำเร็จ: " + error.message);
      setStandards([]);
    } else {
      setStandards((data as MasterStandard[]) || []);
    }
  };

  const loadItems = async () => {
    if (!orgId) {
      setItems([]);
      return;
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("master_items")
      .select(
        "id, code, name, short_name, unit, item_type, is_active, unit_price, standard_length, unit_weight"
      )
      .eq("scope", "org")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name");

    if (error) {
      console.warn(error.message);
      setItems([]);
    } else {
      setItems((data as MasterItem[]) || []);
    }
  };

  const generateCode = async () => {
    const catCode = CATEGORY_CODES[form.category] || "X";
    const prefix = `${catCode}-`;

    const supabase = createClient();
    let q = supabase
      .from("master_standards")
      .select("code")
      .eq("scope", "org")
      .eq("organization_id", orgId)
      .like("code", `${prefix}%`)
      .order("code", { ascending: false })
      .limit(50);
    const { data } = await q;

    let nextNum = 1;
    if (data && data.length > 0) {
      const nums = data
        .map((row) => {
          const part = row.code.replace(prefix, "");
          const n = parseInt(part, 10);
          return isNaN(n) ? 0 : n;
        })
        .filter((n) => n > 0);
      if (nums.length > 0) nextNum = Math.max(...nums) + 1;
    }

    const code = `${prefix}${String(nextNum).padStart(3, "0")}`;
    setForm((prev) => ({ ...prev, code }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) {
      alert("เลือกบริษัทก่อน");
      return;
    }
    setFormLoading(true);
    const supabase = createClient();

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      category: form.category,
      input_unit: form.input_unit.trim(),
      waste_percent: parseFloat(form.waste_percent) || 0,
      standard_type: form.standard_type,
      description: form.description.trim() || null,
      updated_at: new Date().toISOString(),
    };

    if (editingId) {
      const { error } = await supabase
        .from("master_standards")
        .update(payload)
        .eq("id", editingId)
        .eq("scope", "org")
        .eq("organization_id", orgId);

      if (error) alert("แก้ไขไม่สำเร็จ: " + error.message);
      else {
        await loadStandards();
        resetForm();
      }
    } else {
      const { error } = await supabase.from("master_standards").insert({
        ...payload,
        scope: "org",
        organization_id: orgId,
      });

      if (error) alert("เพิ่มไม่สำเร็จ: " + error.message);
      else {
        await loadStandards();
        resetForm();
      }
    }

    setFormLoading(false);
  };

  const startEdit = (std: MasterStandard) => {
    setEditingId(std.id);
    setForm({
      code: std.code,
      name: std.name,
      category: std.category,
      input_unit: std.input_unit,
      waste_percent: String(std.waste_percent),
      standard_type: (std.standard_type as StandardType) || "ratio",
      description: std.description || "",
    });
    setShowForm(true);
  };

  const toggleActive = async (std: MasterStandard) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("master_standards")
      .update({
        is_active: !std.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", std.id);

    if (error) alert("อัปเดตไม่สำเร็จ: " + error.message);
    else await loadStandards();
  };

  const handleDelete = async (std: MasterStandard) => {
    if (!confirm(`ลบมาตรฐาน "${std.name}" และส่วนประกอบทั้งหมด?`)) return;

    const supabase = createClient();
    const { error } = await supabase
      .from("master_standards")
      .delete()
      .eq("id", std.id);

    if (error) alert("ลบไม่สำเร็จ: " + error.message);
    else {
      if (selectedStandardId === std.id) setSelectedStandardId(null);
      await loadStandards();
    }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const addComponent = async () => {
    if (!selectedStandardId) {
      alert("เลือกมาตรฐานก่อน");
      return;
    }
    if (!compFilterUnit) {
      alert("เลือกหน่วยกรองก่อน (ต้องตรงกับหน่วยในคลัง)");
      return;
    }
    if (!compItemId || !compQty) {
      alert("เลือกรายการและใส่พารามิเตอร์ต่อหน่วย BOQ");
      return;
    }

    setCompLoading(true);
    const supabase = createClient();
    const comps = selectedStandard?.standard_components || [];
    const nextOrder =
      comps.length > 0
        ? Math.max(...comps.map((c) => c.sort_order || 0)) + 1
        : 0;

    const { error } = await supabase.from("standard_components").insert({
      standard_id: selectedStandardId,
      item_id: compItemId,
      qty_per_unit: parseFloat(compQty) || 0,
      waste_factor: parseFloat(compWaste) || 1,
      is_fixed: compFixed,
      note: buildNote(compRole, compNote),
      sort_order: nextOrder,
    });

    if (error) {
      alert("เพิ่มส่วนประกอบไม่สำเร็จ: " + error.message);
    } else {
      setCompItemId("");
      setCompQty("");
      setCompWaste("1.00");
      setCompFixed(true);
      setCompNote("");
      setCompRole("");
      setCompItemSearch("");
      // คง filter unit / kind ไว้เพื่อเพิ่มรายการถัดไปเร็วขึ้น
      await loadStandards();
    }
    setCompLoading(false);
  };

  const removeComponent = async (compId: string) => {
    if (!confirm("ลบส่วนประกอบนี้?")) return;

    const supabase = createClient();
    const { error } = await supabase
      .from("standard_components")
      .delete()
      .eq("id", compId);

    if (error) alert("ลบไม่สำเร็จ: " + error.message);
    else await loadStandards();
  };

  const startEditComponent = (comp: StandardComponent) => {
    setEditingCompId(comp.id);
    setEditCompQty(String(comp.qty_per_unit));
    setEditCompWaste(String(comp.waste_factor));
    setEditCompFixed(comp.is_fixed);
    setEditCompRole(parseRoleFromNote(comp.note));
    setEditCompNote(stripRoleFromNote(comp.note));
  };

  const cancelEditComponent = () => {
    setEditingCompId(null);
    setEditCompQty("");
    setEditCompWaste("1.00");
    setEditCompFixed(true);
    setEditCompNote("");
    setEditCompRole("");
  };

  const saveEditComponent = async () => {
    if (!editingCompId) return;

    setEditCompLoading(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("standard_components")
      .update({
        qty_per_unit: parseFloat(editCompQty) || 0,
        waste_factor: parseFloat(editCompWaste) || 1,
        is_fixed: editCompFixed,
        note: buildNote(editCompRole, editCompNote),
      })
      .eq("id", editingCompId);

    if (error) {
      alert("แก้ไขไม่สำเร็จ: " + error.message);
    } else {
      cancelEditComponent();
      await loadStandards();
    }
    setEditCompLoading(false);
  };

  /**
   * ราคาต่อหน่วยมาตรฐาน (เช่น ต่อ 1 ม.)
   * ถ้า Master ตั้งราคาเป็น "ท่อน/เส้น" และมี standard_length
   * และมาตรฐานคิดเป็นความยาว (ม.) → หารด้วยความยาวท่อน
   * ตัวอย่าง: 250 บาท/ท่อน ยาว 6 ม. → 41.67 บาท/ม.
   */
  const effectiveUnitPrice = (
    item: MasterItem,
    standardInputUnit: string
  ): { price: number; note: string } => {
    const raw = Number(item.unit_price) || 0;
    const stdLen = Number(item.standard_length) || 0;
    const itemUnit = (item.unit || "").trim().toLowerCase();
    const stdUnit = (standardInputUnit || "").trim().toLowerCase();

    const pieceUnits = [
      "ท่อน",
      "เส้น",
      "ชิ้น",
      "อัน",
      "แผ่น",
      "ม้วน",
      "ชุด",
      "กล่อง",
      "pipe",
      "bar",
      "pc",
      "pcs",
    ];
    const lengthUnits = ["ม.", "ม", "m", "meter", "metre", "เมตร"];

    const itemIsPiece = pieceUnits.some(
      (u) => itemUnit === u || itemUnit.includes(u)
    );
    const standardIsLength = lengthUnits.some(
      (u) => stdUnit === u || stdUnit.startsWith(u)
    );
    const itemIsLength = lengthUnits.some(
      (u) => itemUnit === u || itemUnit.startsWith(u)
    );

    // ราคาต่อท่อน + มาตรฐานคิดเป็นเมตร → แปลงเป็นบาท/ม.
    if (raw > 0 && stdLen > 0 && standardIsLength && (itemIsPiece || !itemIsLength)) {
      const perM = raw / stdLen;
      return {
        price: perM,
        note: `${raw} บาท/${item.unit || "หน่วย"} ÷ ${stdLen} ม. = ${perM.toFixed(2)} บาท/ม.`,
      };
    }

    return {
      price: raw,
      note: `${raw} บาท/${item.unit || "หน่วย"}`,
    };
  };

  const calculatePrice = async (standardId: string) => {
    const std = standards.find((s) => s.id === standardId);
    if (!std) return;

    const components = std.standard_components || [];
    if (components.length === 0) {
      alert("ยังไม่มีส่วนประกอบ ให้เพิ่มก่อน");
      return;
    }

    let materialTotal = 0;
    let laborTotal = 0;
    const lines: string[] = [];

    for (const comp of components) {
      const item = items.find((i) => i.id === comp.item_id);
      if (!item) continue;

      const qty = Number(comp.qty_per_unit) || 0;
      const waste = Number(comp.waste_factor) || 1;
      const { price, note } = effectiveUnitPrice(item, std.input_unit);
      const amount = qty * waste * price;

      const name =
        item.short_name || item.name || item.code || "รายการ";
      lines.push(
        `• ${name}: ${qty} × ${waste} × (${note}) = ${amount.toFixed(2)}`
      );

      if (item.item_type === "material") {
        materialTotal += amount;
      } else {
        laborTotal += amount;
      }
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("master_standards")
      .update({
        material_unit_price: Number(materialTotal.toFixed(2)),
        labor_unit_price: Number(laborTotal.toFixed(2)),
        last_calculated_at: new Date().toISOString(),
      })
      .eq("id", standardId);

    if (error) {
      alert("คำนวณไม่สำเร็จ: " + error.message);
    } else {
      await loadStandards();
      alert(
        [
          `คำนวณเสร็จ — ต่อ 1 ${std.input_unit}`,
          `ราคาวัสดุ: ${materialTotal.toFixed(2)} บาท`,
          `ราคาค่าแรง: ${laborTotal.toFixed(2)} บาท`,
          "",
          "รายละเอียด:",
          ...lines,
        ].join("\n")
      );
    }
  };

  const exportToMasterItems = async (standardId: string) => {
    const std = standards.find((s) => s.id === standardId);
    if (!std) return;

    if (std.material_unit_price == null && std.labor_unit_price == null) {
      alert("กรุณากดคำนวณราคาก่อนส่งออก");
      return;
    }

    const materialPrice = Number(std.material_unit_price) || 0;
    const laborPrice = Number(std.labor_unit_price) || 0;

    if (materialPrice <= 0 && laborPrice <= 0) {
      alert("ราคาเป็น 0 ทั้งคู่ ไม่สามารถส่งออกได้");
      return;
    }

    setExportLoading(true);
    const supabase = createClient();

    try {
      let exportedId = std.exported_item_id || null;

      if (materialPrice > 0) {
        const matPayload = {
          name: std.name,
          short_name: std.name,
          category: std.category,
          sub_category:
            std.standard_type === "frame" ? "โครงทรัส" : null,
          item_type: "material" as const,
          unit: std.input_unit,
          unit_price: materialPrice,
          unit_weight: null,
          default_waste: 1,
          standard_length: null,
          source_standard_id: std.id,
          is_active: true,
          updated_at: new Date().toISOString(),
        };

        if (exportedId) {
          const { error } = await supabase
            .from("master_items")
            .update(matPayload)
            .eq("id", exportedId);
          if (error) throw error;
        } else {
          const catCode = CATEGORY_CODES[std.category] || "X";
          const prefix = `${catCode}-STD-a1-`;

          const { data: codes } = await supabase
            .from("master_items")
            .select("code")
            .eq("scope", "org")
            .eq("organization_id", orgId)
            .like("code", `${prefix}%`)
            .order("code", { ascending: false })
            .limit(20);

          let nextNum = 1;
          if (codes && codes.length > 0) {
            const nums = codes
              .map((r) => parseInt(r.code.replace(prefix, ""), 10))
              .filter((n) => !isNaN(n));
            if (nums.length > 0) nextNum = Math.max(...nums) + 1;
          }

          const code = `${prefix}${String(nextNum).padStart(3, "0")}`;

          const { data: inserted, error } = await supabase
            .from("master_items")
            .insert({
              ...matPayload,
              code,
              scope: "org",
              organization_id: orgId,
            })
            .select("id")
            .single();

          if (error) throw error;
          exportedId = inserted.id;
        }
      }

      if (laborPrice > 0) {
        const { data: existingLabor } = await supabase
          .from("master_items")
          .select("id")
          .eq("scope", "org")
          .eq("organization_id", orgId)
          .eq("source_standard_id", std.id)
          .eq("item_type", "labor")
          .maybeSingle();

        const labPayload = {
          name: std.name + " (ค่าแรง)",
          short_name: std.name,
          category: std.category,
          sub_category:
            std.standard_type === "frame" ? "โครงทรัส" : null,
          item_type: "labor" as const,
          unit: std.input_unit,
          unit_price: laborPrice,
          unit_weight: null,
          default_waste: 1,
          standard_length: null,
          source_standard_id: std.id,
          is_active: true,
          updated_at: new Date().toISOString(),
        };

        if (existingLabor?.id) {
          const { error } = await supabase
            .from("master_items")
            .update(labPayload)
            .eq("id", existingLabor.id);
          if (error) throw error;
        } else {
          const catCode = CATEGORY_CODES[std.category] || "X";
          const prefix = `${catCode}-STD-a2-`;

          const { data: codes } = await supabase
            .from("master_items")
            .select("code")
            .eq("scope", "org")
            .eq("organization_id", orgId)
            .like("code", `${prefix}%`)
            .order("code", { ascending: false })
            .limit(20);

          let nextNum = 1;
          if (codes && codes.length > 0) {
            const nums = codes
              .map((r) => parseInt(r.code.replace(prefix, ""), 10))
              .filter((n) => !isNaN(n));
            if (nums.length > 0) nextNum = Math.max(...nums) + 1;
          }

          const code = `${prefix}${String(nextNum).padStart(3, "0")}`;

          const { error } = await supabase
            .from("master_items")
            .insert({
              ...labPayload,
              code,
              scope: "org",
              organization_id: orgId,
            });
          if (error) throw error;
        }
      }

      const { error: stdError } = await supabase
        .from("master_standards")
        .update({
          exported_item_id: exportedId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", std.id);

      if (stdError) throw stdError;

      await loadStandards();
      alert(
        exportedId && std.exported_item_id
          ? "อัปเดตราคาในคลังวัสดุบริษัทเรียบร้อย"
          : "ส่งออกไปคลังวัสดุบริษัทเรียบร้อย — ใช้ที่หน้าหลังคา/โครงสร้างได้เลย"
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "เกิดข้อผิดพลาด";
      alert("ส่งออกไม่สำเร็จ: " + msg);
    } finally {
      setExportLoading(false);
    }
  };

  const selectedStandard = standards.find((s) => s.id === selectedStandardId);

  const filteredStandards = useMemo(() => {
    return standards.filter((s) => {
      if (filterCategory !== "ทั้งหมด" && s.category !== filterCategory)
        return false;
      if (filterType !== "ทั้งหมด" && s.standard_type !== filterType)
        return false;
      return true;
    });
  }, [standards, filterCategory, filterType]);

  const typeLabel = (t: string) =>
    STANDARD_TYPES.find((x) => x.value === t)?.label || t;

  /** หน่วยที่มีในคลังบริษัท (แยกวัสดุ/แรง) */
  const unitsForKind = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      const t = (it.item_type || "").toLowerCase();
      const isLab = t === "labor";
      if (compKind === "labor" ? isLab : !isLab) {
        const u = (it.unit || "").trim();
        if (u) set.add(u);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [items, compKind]);

  const filteredCompItems = useMemo(() => {
    return items.filter((item) => {
      const t = (item.item_type || "").toLowerCase();
      const isLab = t === "labor";
      if (compKind === "labor" ? !isLab : isLab) return false;
      if (compFilterUnit && (item.unit || "").trim() !== compFilterUnit)
        return false;
      const s = compItemSearch.trim().toLowerCase();
      if (!s) return true;
      return (
        item.code.toLowerCase().includes(s) ||
        item.name.toLowerCase().includes(s) ||
        (item.short_name || "").toLowerCase().includes(s)
      );
    });
  }, [items, compKind, compFilterUnit, compItemSearch]);

  const isFrameType =
    form.standard_type === "frame" ||
    selectedStandard?.standard_type === "frame";

  /** จัดกลุ่มส่วนประกอบตาม role (จาก note) */
  const groupedComponents = useMemo(() => {
    const list = selectedStandard?.standard_components || [];
    const sorted = [...list].sort(
      (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
    );
    if (selectedStandard?.standard_type !== "frame") {
      return [{ role: "", label: "", items: sorted }];
    }
    const map = new Map<string, StandardComponent[]>();
    for (const c of sorted) {
      const role = parseRoleFromNote(c.note) || "other";
      if (!map.has(role)) map.set(role, []);
      map.get(role)!.push(c);
    }
    const order = FRAME_ROLES.map((r) => r.value).filter(Boolean);
    const groups: { role: string; label: string; items: StandardComponent[] }[] =
      [];
    for (const role of order) {
      const itemsIn = map.get(role);
      if (itemsIn?.length)
        groups.push({
          role,
          label: FRAME_ROLE_LABEL[role] || role,
          items: itemsIn,
        });
    }
    // roles ที่ไม่อยู่ในลิสต์
    for (const [role, itemsIn] of map) {
      if (!order.includes(role)) {
        groups.push({
          role,
          label: FRAME_ROLE_LABEL[role] || role,
          items: itemsIn,
        });
      }
    }
    return groups.length ? groups : [{ role: "", label: "", items: sorted }];
  }, [selectedStandard]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  if (!canManage && !loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Card className="mx-4 w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-red-600">ไม่มีสิทธิ์เข้าถึง</CardTitle>
          </CardHeader>
          <CardContent>
            <Button onClick={() => router.push("/")} className="w-full">
              กลับหน้าแรก
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-800">
              ออกแบบต้นทุนบริษัท
            </h1>
            <p className="text-xs text-slate-400">
              มาตรฐาน org · ratio / mix /{" "}
              <span className="font-medium text-orange-600">โครง·ทรัส</span> ·
              คำนวณ → ส่งออกคลังวัสดุบริษัท
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="h-9 max-w-[180px] rounded-md border border-slate-300 bg-white px-2 text-sm"
              value={orgId}
              onChange={(e) => {
                setOrgId(e.target.value);
                setSelectedStandardId(null);
              }}
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={!orgId || importing}
              onClick={async () => {
                if (!orgId) return;
                if (
                  !confirm(
                    "นำเข้าจากมาตรฐานกลาง?\nข้ามรหัสที่มีแล้ว · ส่วนประกอบผูกวัสดุคลังบริษัทตามรหัส\nแนะนำ: นำเข้าคลังวัสดุบริษัทก่อน"
                  )
                )
                  return;
                setImporting(true);
                const res = await importStandardsFromPlatform({
                  organization_id: orgId,
                });
                setBanner(
                  res.message +
                    (res.warnings?.length
                      ? "\n" + res.warnings.slice(0, 8).join("\n")
                      : "")
                );
                await Promise.all([loadStandards(), loadItems()]);
                setImporting(false);
              }}
            >
              {importing ? "..." : "นำเข้าจากกลาง"}
            </Button>
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => {
                if (showForm && !editingId) resetForm();
                else {
                  setEditingId(null);
                  setForm(emptyForm);
                  setShowForm(true);
                }
              }}
            >
              {showForm && !editingId ? "ปิดฟอร์ม" : "+ เพิ่มมาตรฐาน"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/org-master")}
            >
              คลังวัสดุบริษัท
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/")}
            >
              ← หน้าแรก
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {banner && (
          <div className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {banner}
          </div>
        )}
        {/* คำแนะนำโครงทรัส */}
        <Card className="border-orange-200 bg-orange-50/80">
          <CardContent className="space-y-1 py-4 text-sm text-orange-950">
            <p className="font-medium">โฟลว์โครง / ทรัส หลังคา</p>
            <ol className="list-decimal space-y-0.5 pl-5 text-xs text-orange-900/90">
              <li>
                สร้างมาตรฐานประเภท <b>โครง / ทรัส</b> · หมวด <b>หลังคา</b> ·
                หน่วย <b>ม.</b> (ต่อช่วง) หรือ <b>ชุด</b>
              </li>
              <li>
                เพิ่มส่วนประกอบ: อะเส · จันทัน · แป · เพลท · ค่าแรง
                (เลือกบทบาทสมาชิกเพื่อจัดกลุ่ม)
              </li>
              <li>
                กด <b>คำนวณราคา</b> แล้ว <b>ส่งออกไปคลังวัสดุบริษัท</b>
              </li>
              <li>
                ที่หน้าหลังคา เลือกวัสดุทรัสจากคลังบริษัท × ความยาว (ม.) ได้ทันที
              </li>
            </ol>
          </CardContent>
        </Card>

        {showForm && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {editingId ? "แก้ไขมาตรฐาน" : "เพิ่มมาตรฐานใหม่"}
              </CardTitle>
              <CardDescription>
                เลือกประเภท <b>โครง / ทรัส</b> เมื่อต้องการประกอบเหล็กหลังคา
                แล้วส่งราคาไปคลังวัสดุบริษัท
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>รหัส *</Label>
                    <div className="flex gap-2">
                      <Input
                        required
                        value={form.code}
                        onChange={(e) =>
                          setForm({ ...form, code: e.target.value })
                        }
                        placeholder="RF-001"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={generateCode}
                        className="whitespace-nowrap"
                      >
                        สร้างรหัส
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>ชื่อมาตรฐาน *</Label>
                    <Input
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder={
                        form.standard_type === "frame"
                          ? "ทรัสเพิงแหงน เหล็กกล่อง · ต่อ ม."
                          : "คอนกรีต ค.2 / ผนังก่ออิฐมอญ"
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>หมวดหลัก *</Label>
                    <select
                      className="h-9 w-full rounded-md border px-3 text-sm"
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>ประเภทมาตรฐาน *</Label>
                    <select
                      className="h-9 w-full rounded-md border px-3 text-sm"
                      value={form.standard_type}
                      onChange={(e) => {
                        const t = e.target.value as StandardType;
                        setForm((prev) => ({
                          ...prev,
                          standard_type: t,
                          // ค่าเริ่มต้นเมื่อเลือกโครง
                          ...(t === "frame"
                            ? {
                                category:
                                  prev.category === "โครงสร้าง"
                                    ? "หลังคา"
                                    : prev.category,
                                input_unit:
                                  prev.input_unit === "ตร.ม."
                                    ? "ม."
                                    : prev.input_unit,
                              }
                            : {}),
                        }));
                      }}
                    >
                      {STANDARD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-slate-400">
                      {
                        STANDARD_TYPES.find(
                          (t) => t.value === form.standard_type
                        )?.hint
                      }
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>หน่วยที่ผู้ใช้กรอก *</Label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        required
                        value={form.input_unit}
                        onChange={(e) =>
                          setForm({ ...form, input_unit: e.target.value })
                        }
                        placeholder="ม. / ชุด / ตร.ม."
                        className="min-w-[8rem] flex-1"
                      />
                      <div className="flex flex-wrap gap-1">
                        {UNIT_PRESETS.map((u) => (
                          <Button
                            key={u}
                            type="button"
                            size="sm"
                            variant={
                              form.input_unit === u ? "default" : "outline"
                            }
                            className="h-8 px-2 text-xs"
                            onClick={() =>
                              setForm({ ...form, input_unit: u })
                            }
                          >
                            {u}
                          </Button>
                        ))}
                      </div>
                    </div>
                    {form.standard_type === "frame" && (
                      <p className="text-xs text-orange-700">
                        แนะนำ <b>ม.</b> = ราคาต่อ 1 ม. ช่วง (เลือกที่หน้าหลังคา ×
                        ความยาว) หรือ <b>ชุด</b> = ต่อ 1 ชุดทรัส
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>เผื่อระดับมาตรฐาน (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.waste_percent}
                      onChange={(e) =>
                        setForm({ ...form, waste_percent: e.target.value })
                      }
                      placeholder="0"
                    />
                    <p className="text-xs text-slate-400">
                      ประเภท mix / frame แนะนำ 0 แล้วใส่เผื่อที่ส่วนประกอบ
                    </p>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>คำอธิบาย / การใช้งาน</Label>
                    <Input
                      value={form.description}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                      placeholder={
                        form.standard_type === "frame"
                          ? "ใช้กับเพิงแหงน · เลือกที่หน้าหลังคาเป็นวัสดุต่อ ม."
                          : "รายละเอียดเพิ่มเติม"
                      }
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={formLoading}>
                    {formLoading
                      ? "กำลังบันทึก..."
                      : editingId
                        ? "บันทึกการแก้ไข"
                        : "เพิ่มมาตรฐาน"}
                  </Button>
                  {editingId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                    >
                      ยกเลิก
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* กรอง */}
        <div className="flex flex-wrap items-center gap-3">
          <Label className="text-sm text-slate-500">หมวด:</Label>
          <select
            className="h-9 rounded-md border px-3 text-sm"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
          >
            <option value="ทั้งหมด">ทั้งหมด</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <Label className="text-sm text-slate-500">ประเภท:</Label>
          <select
            className="h-9 rounded-md border px-3 text-sm"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="ทั้งหมด">ทั้งหมด</option>
            {STANDARD_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <span className="text-sm text-slate-400">
            {filteredStandards.length} รายการ
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* รายการมาตรฐาน */}
          <div className="space-y-3">
            <h2 className="text-sm font-medium text-slate-500">มาตรฐาน</h2>
            {filteredStandards.map((std) => (
              <Card
                key={std.id}
                className={`cursor-pointer transition-shadow hover:shadow-md ${
                  selectedStandardId === std.id ? "ring-2 ring-blue-500" : ""
                } ${!std.is_active ? "opacity-50" : ""} ${
                  std.standard_type === "frame"
                    ? "border-orange-200"
                    : ""
                }`}
                onClick={() => setSelectedStandardId(std.id)}
              >
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{std.name}</p>
                        {std.standard_type === "frame" && (
                          <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
                            โครง/ทรัส
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-xs text-slate-400">
                        {std.code}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        {std.category} · {typeLabel(std.standard_type)} · กรอกเป็น{" "}
                        <b>{std.input_unit}</b>
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        ส่วนประกอบ {(std.standard_components || []).length}{" "}
                        รายการ
                        {std.waste_percent > 0
                          ? ` · เผื่อมาตรฐาน ${std.waste_percent}%`
                          : ""}
                      </p>
                      {std.material_unit_price != null && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          วัสดุ{" "}
                          {Number(std.material_unit_price).toLocaleString(
                            "th-TH",
                            { maximumFractionDigits: 2 }
                          )}{" "}
                          · ค่าแรง{" "}
                          {Number(std.labor_unit_price || 0).toLocaleString(
                            "th-TH",
                            { maximumFractionDigits: 2 }
                          )}{" "}
                          บาท / {std.input_unit}
                        </p>
                      )}
                      {std.exported_item_id && (
                        <p className="mt-0.5 text-xs text-green-600">
                          ✓ ส่งออกคลังบริษัทแล้ว — ใช้ที่หน้าหลังคาได้
                        </p>
                      )}
                    </div>
                  </div>
                  <div
                    className="mt-3 flex flex-wrap gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => startEdit(std)}
                    >
                      แก้ไข
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive(std)}
                    >
                      {std.is_active ? "ปิด" : "เปิด"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => handleDelete(std)}
                    >
                      ลบ
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {filteredStandards.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-slate-400">
                  ยังไม่มีมาตรฐาน
                </CardContent>
              </Card>
            )}
          </div>

          {/* ส่วนประกอบ */}
          <div className="space-y-3">
            <h2 className="text-sm font-medium text-slate-500">ส่วนประกอบ</h2>
            {!selectedStandard ? (
              <Card>
                <CardContent className="py-8 text-center text-slate-400">
                  เลือกมาตรฐานทางซ้าย เพื่อจัดการส่วนประกอบ
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {selectedStandard.name}
                  </CardTitle>
                  <CardDescription>
                    {typeLabel(selectedStandard.standard_type)} · ต่อ 1{" "}
                    <b>{selectedStandard.input_unit}</b>
                    {selectedStandard.standard_type === "frame" && (
                      <span className="mt-1 block text-orange-700">
                        ปริมาณด้านล่าง = ของใช้ต่อ 1{" "}
                        {selectedStandard.input_unit} (เช่น เหล็ก กก. หรือ ม.
                        ต่อ 1 ม. ช่วง)
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(selectedStandard.standard_components || []).length === 0 ? (
                    <p className="text-sm text-slate-400">ยังไม่มีส่วนประกอบ</p>
                  ) : (
                    <div className="space-y-4">
                      {groupedComponents.map((group) => (
                        <div key={group.role || "all"} className="space-y-2">
                          {group.label && (
                            <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">
                              {group.label}
                            </p>
                          )}
                          {group.items.map((comp) => (
                            <div
                              key={comp.id}
                              className="space-y-2 rounded-md border p-3 text-sm"
                            >
                              {editingCompId === comp.id ? (
                                <div className="space-y-3">
                                  <p className="font-medium">
                                    {comp.master_items?.short_name ||
                                      comp.master_items?.name ||
                                      "ไม่พบรายการ"}
                                  </p>
                                  {itemSellMeta(comp.master_items) && (
                                    <p className="text-[11px] text-slate-500">
                                      {itemSellMeta(comp.master_items)}
                                    </p>
                                  )}
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <Label className="text-xs">
                                        ปริมาณ (ต่อ 1{" "}
                                        {selectedStandard.input_unit})
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.0001"
                                        value={editCompQty}
                                        onChange={(e) =>
                                          setEditCompQty(e.target.value)
                                        }
                                      />
                                      <p className="mt-1 text-[10px] text-slate-400">
                                        กรอกเป็นหน่วยมาตรฐาน (
                                        {selectedStandard.input_unit}) ไม่ใช่
                                        ท่อน/เส้น
                                      </p>
                                    </div>
                                    <div>
                                      <Label className="text-xs">
                                        ตัวคูณเผื่อ
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={editCompWaste}
                                        onChange={(e) =>
                                          setEditCompWaste(e.target.value)
                                        }
                                      />
                                    </div>
                                  </div>
                                  {selectedStandard.standard_type ===
                                    "frame" && (
                                    <div>
                                      <Label className="text-xs">
                                        บทบาทสมาชิก
                                      </Label>
                                      <select
                                        className="h-9 w-full rounded-md border px-3 text-sm"
                                        value={editCompRole}
                                        onChange={(e) =>
                                          setEditCompRole(e.target.value)
                                        }
                                      >
                                        {FRAME_ROLES.map((r) => (
                                          <option
                                            key={r.value || "none"}
                                            value={r.value}
                                          >
                                            {r.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                  <div>
                                    <Label className="text-xs">ลักษณะค่า</Label>
                                    <select
                                      className="h-9 w-full rounded-md border px-3 text-sm"
                                      value={
                                        editCompFixed ? "fixed" : "manual"
                                      }
                                      onChange={(e) =>
                                        setEditCompFixed(
                                          e.target.value === "fixed"
                                        )
                                      }
                                    >
                                      <option value="fixed">ตายตัว</option>
                                      <option value="manual">
                                        แนะนำ (แก้ได้)
                                      </option>
                                    </select>
                                  </div>
                                  <div>
                                    <Label className="text-xs">หมายเหตุ</Label>
                                    <Input
                                      value={editCompNote}
                                      onChange={(e) =>
                                        setEditCompNote(e.target.value)
                                      }
                                    />
                                  </div>
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      onClick={saveEditComponent}
                                      disabled={editCompLoading}
                                    >
                                      {editCompLoading
                                        ? "กำลังบันทึก..."
                                        : "บันทึก"}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={cancelEditComponent}
                                    >
                                      ยกเลิก
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="font-medium">
                                        {comp.master_items?.short_name ||
                                          comp.master_items?.name ||
                                          "ไม่พบรายการ"}
                                      </p>
                                      <p className="text-xs text-slate-400">
                                        {comp.master_items?.code}
                                        {parseRoleFromNote(comp.note) && (
                                          <span className="ml-2 text-orange-600">
                                            ·{" "}
                                            {FRAME_ROLE_LABEL[
                                              parseRoleFromNote(comp.note)
                                            ] || parseRoleFromNote(comp.note)}
                                          </span>
                                        )}
                                      </p>
                                      {itemSellMeta(comp.master_items) && (
                                        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                          {itemSellMeta(comp.master_items)}
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex shrink-0 gap-1">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          startEditComponent(comp)
                                        }
                                      >
                                        แก้ไข
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="text-red-600"
                                        onClick={() =>
                                          removeComponent(comp.id)
                                        }
                                      >
                                        ลบ
                                      </Button>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                                    <span>
                                      ปริมาณ:{" "}
                                      <b>
                                        {Number(comp.qty_per_unit)}{" "}
                                        {qtyUnitLabel(
                                          selectedStandard.input_unit,
                                          comp.master_items
                                        )}
                                      </b>
                                      <span className="ml-1 text-[11px] font-normal text-slate-400">
                                        (ต่อ 1 {selectedStandard.input_unit})
                                      </span>
                                    </span>
                                    <span>
                                      เผื่อ:{" "}
                                      <b>×{Number(comp.waste_factor)}</b>
                                    </span>
                                    <span>
                                      {comp.is_fixed ? (
                                        <span className="text-green-700">
                                          ตายตัว
                                        </span>
                                      ) : (
                                        <span className="text-amber-600">
                                          แนะนำ (แก้ได้)
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                  {stripRoleFromNote(comp.note) && (
                                    <p className="text-xs text-slate-400">
                                      หมายเหตุ:{" "}
                                      {stripRoleFromNote(comp.note)}
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* สรุปราคา */}
                  <div className="space-y-2 rounded-md border bg-slate-50 p-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600">
                        ราคาวัสดุ / 1 {selectedStandard.input_unit}
                      </span>
                      <span className="font-medium">
                        {selectedStandard.material_unit_price != null
                          ? Number(
                              selectedStandard.material_unit_price
                            ).toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}{" "}
                        บาท
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600">
                        ราคาค่าแรง / 1 {selectedStandard.input_unit}
                      </span>
                      <span className="font-medium">
                        {selectedStandard.labor_unit_price != null
                          ? Number(
                              selectedStandard.labor_unit_price
                            ).toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}{" "}
                        บาท
                      </span>
                    </div>
                    {selectedStandard.last_calculated_at && (
                      <p className="text-xs text-slate-400">
                        คำนวณล่าสุด:{" "}
                        {new Date(
                          selectedStandard.last_calculated_at
                        ).toLocaleString("th-TH")}
                      </p>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2 w-full"
                      onClick={() => calculatePrice(selectedStandard.id)}
                    >
                      คำนวณราคา
                    </Button>
                    <Button
                      size="sm"
                      className="w-full bg-blue-600 hover:bg-blue-700"
                      disabled={exportLoading}
                      onClick={() =>
                        exportToMasterItems(selectedStandard.id)
                      }
                    >
                      {exportLoading
                        ? "กำลังส่งออก..."
                        : selectedStandard.exported_item_id
                          ? "อัปเดตราคาใน Master วัสดุ"
                          : "ส่งออกไปคลังวัสดุบริษัท"}
                    </Button>
                    {selectedStandard.exported_item_id && (
                      <p className="text-center text-xs text-green-600">
                        ✓ ส่งออกคลังบริษัทแล้ว — ใช้ที่หน้าหลังคา (วัสดุ ×{" "}
                        {selectedStandard.input_unit})
                      </p>
                    )}
                  </div>

                  {/* เพิ่มส่วนประกอบ */}
                  <div className="space-y-3 border-t pt-4">
                    <p className="text-sm font-medium text-slate-800">
                      เพิ่มส่วนประกอบ
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-500">
                      หน่วยที่แสดงใน BOQ ของมาตรฐานนี้ ={" "}
                      <b className="text-slate-700">
                        {selectedStandard.input_unit || "—"}
                      </b>
                      {" "}
                      (แก้ที่ฟอร์มมาตรฐานด้านบน) · พารามิเตอร์ด้านล่าง =
                      ปริมาณวัสดุ/แรง ต่อ 1 หน่วย BOQ
                    </p>

                    {/* แท็บ วัสดุ | ค่าแรง */}
                    <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          compKind === "material"
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                        onClick={() => {
                          setCompKind("material");
                          setCompFilterUnit("");
                          setCompItemId("");
                          setCompItemSearch("");
                        }}
                      >
                        วัสดุ
                      </button>
                      <button
                        type="button"
                        className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          compKind === "labor"
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                        onClick={() => {
                          setCompKind("labor");
                          setCompFilterUnit("");
                          setCompItemId("");
                          setCompItemSearch("");
                        }}
                      >
                        ค่าแรง
                      </button>
                    </div>

                    {/* 1) หน่วยกรอง */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        1) เลือกหน่วยในคลัง{" "}
                        <span className="font-normal text-slate-400">
                          (บังคับ — กรองรายการให้หน่วยตรงกัน)
                        </span>
                      </Label>
                      <select
                        className="h-9 w-full rounded-md border px-3 text-sm"
                        value={compFilterUnit}
                        onChange={(e) => {
                          setCompFilterUnit(e.target.value);
                          setCompItemId("");
                        }}
                      >
                        <option value="">— เลือกหน่วย —</option>
                        {unitsForKind.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      {unitsForKind.length === 0 && (
                        <p className="text-[11px] text-amber-600">
                          คลังบริษัทยังไม่มี
                          {compKind === "labor" ? "ค่าแรง" : "วัสดุ"} —
                          ไปนำเข้าที่คลังวัสดุบริษัทก่อน
                        </p>
                      )}
                    </div>

                    {/* 2) เลือกรายการ */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        2) เลือก
                        {compKind === "labor" ? "ค่าแรง" : "วัสดุ"}
                      </Label>
                      <input
                        type="search"
                        className="h-9 w-full rounded-md border px-3 text-sm disabled:opacity-50"
                        placeholder="ค้นหารหัส / ชื่อ..."
                        value={compItemSearch}
                        disabled={!compFilterUnit}
                        onChange={(e) => setCompItemSearch(e.target.value)}
                      />
                      <select
                        className="h-9 w-full rounded-md border px-3 text-sm disabled:opacity-50"
                        value={compItemId}
                        disabled={!compFilterUnit}
                        onChange={(e) => setCompItemId(e.target.value)}
                      >
                        <option value="">
                          {!compFilterUnit
                            ? "— เลือกหน่วยก่อน —"
                            : `-- เลือก${compKind === "labor" ? "ค่าแรง" : "วัสดุ"} --`}
                        </option>
                        {filteredCompItems.slice(0, 150).map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} · {item.short_name || item.name}
                            {item.unit ? ` (${item.unit})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedStandard.standard_type === "frame" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">บทบาทสมาชิก (โครงทรัส)</Label>
                        <select
                          className="h-9 w-full rounded-md border px-3 text-sm"
                          value={compRole}
                          onChange={(e) => setCompRole(e.target.value)}
                        >
                          {FRAME_ROLES.map((r) => (
                            <option key={r.value || "none"} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* 3) พารามิเตอร์ */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          3) พารามิเตอร์ / 1{" "}
                          {selectedStandard.input_unit || "หน่วย BOQ"}
                        </Label>
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={compQty}
                          onChange={(e) => setCompQty(e.target.value)}
                          placeholder={
                            selectedStandard.standard_type === "ratio"
                              ? "เช่น 1 (อัตราส่วน)"
                              : `เช่น 0.02 ต่อ 1 ${selectedStandard.input_unit || "หน่วย"}`
                          }
                        />
                        <p className="text-[10px] text-slate-400">
                          {selectedStandard.standard_type === "ratio"
                            ? "อัตราส่วน (ratio) เช่น ปูน:ทราย:หิน = 1:2:4"
                            : "ปริมาณที่ใช้จริงต่อ 1 หน่วยที่แสดงใน BOQ"}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">ตัวคูณเผื่อ</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={compWaste}
                          onChange={(e) => setCompWaste(e.target.value)}
                          placeholder="1.05"
                        />
                        <p className="text-[10px] text-slate-400">
                          1.00 = ไม่เผื่อ · 1.05 = เผื่อ 5%
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">ลักษณะค่า</Label>
                      <select
                        className="h-9 w-full rounded-md border px-3 text-sm"
                        value={compFixed ? "fixed" : "manual"}
                        onChange={(e) =>
                          setCompFixed(e.target.value === "fixed")
                        }
                      >
                        <option value="fixed">
                          ตายตัว (ใช้ตามมาตรฐาน)
                        </option>
                        <option value="manual">
                          แนะนำอย่างเดียว (แก้ตอนโปรเจกต์ได้)
                        </option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">หมายเหตุ</Label>
                      <Input
                        value={compNote}
                        onChange={(e) => setCompNote(e.target.value)}
                        placeholder="เช่น อิฐมอญ หนา 7 ซม. / ทรายหยาบ"
                      />
                    </div>

                    <Button
                      onClick={addComponent}
                      disabled={
                        compLoading ||
                        !compFilterUnit ||
                        !compItemId ||
                        !compQty
                      }
                      className="w-full"
                    >
                      {compLoading
                        ? "กำลังเพิ่ม..."
                        : `+ เพิ่ม${compKind === "labor" ? "ค่าแรง" : "วัสดุ"}`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
