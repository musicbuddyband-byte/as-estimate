"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  importPlatformItems,
  type PlatformItemInput,
} from "@/app/admin/actions"
type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  category: string;
  sub_category: string | null;
  item_type: "material" | "labor";
  unit: string;
  unit_price: number;
  unit_weight: number | null;
  default_waste: number | null;
  standard_length?: number | null;
  is_active: boolean;
  source_standard_id?: string | null;
  source_standard_name?: string | null; // ใช้แสดงชื่อมาตรฐาน
};

const CATEGORIES = [
  "โครงสร้าง",
  "หลังคา",
  "สถาปัตยกรรม",
  "ไฟฟ้า",
  "ประปา-สุขาภิบาล",
  "อื่นๆ",
];

const CATEGORY_CODES: Record<string, string> = {
  "เตรียมการ": "PR",
  "โครงสร้าง": "S",
  "หลังคา": "RF",
  "สถาปัตยกรรม": "A",
  "ไฟฟ้า": "EL",
  "ประปา-สุขาภิบาล": "SN",
  "อื่นๆ": "OW",
};

const SUB_CATEGORY_CODES: Record<string, string> = {
  "เตรียมการ": "T",
  "เสาเข็ม": "B",
  "งานดินและปรับระดับ": "C",
  "คอนกรีต": "D",
  "ไม้แบบ": "E",
  "ลวด,ตะปู": "F",
  "เหล็กเส้น": "G",
  "แผ่นพื้นสำเร็จรูป": "H",
  "เหล็กรูปพรรณ": "I",
  "หลังคา": "J",
  "ฝ้าเพดาน": "K",
  "ประปา": "L",
  "ผนัง": "M",
  "พื้น": "N",
  "บันได": "O",
  "ประตู-หน้าต่าง": "P",
  "สี": "Q",
  "กระเบื้อง": "Q1",
  "ตกแต่งสถาปัตย์": "Q2",
  "สุขภัณฑ์และอุปกรณ์": "R",
  "ไฟฟ้า": "S",
  "อื่นๆ": "T",
  "เครื่องจักร": "U",
  "Pipe Fitting": "V",
};

const SUB_CATEGORIES = Object.keys(SUB_CATEGORY_CODES);

const emptyForm = {
  code: "",
  name: "",
  short_name: "",
  category: "โครงสร้าง",
  sub_category: "",
  is_material: true,
  is_labor: false,
  material_price: "",
  labor_price: "",
  unit: "",
  unit_weight: "",
  default_waste: "1.00",
  standard_length: "",
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function rowsToItems(rows: string[][]): PlatformItemInput[] {
  if (!rows.length) return [];
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const j = rows[i].map((c) => c.toLowerCase()).join("|");
    if (j.includes("code") || j.includes("name") || j.includes("รหัส")) {
      headerIdx = i;
      break;
    }
  }
  const header = rows[headerIdx].map((h) => h.toLowerCase().trim());
  const idx = (names: string[]) =>
    header.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const iCode = idx(["code", "รหัส"]);
  const iCodeAuto = idx(["code_auto", "รหัสแนะนำ"]);
  const iName = idx(["name", "ชื่อ"]);
  const iCat = idx(["category", "หมวด"]);
  const iSub = idx(["sub_category", "หมวดย่อย"]);
  const iType = idx(["item_type", "type", "ชนิด", "ประเภท"]);
  const iUnit = idx(["unit", "หน่วย"]);
  const iPrice = idx(["unit_price", "price", "ราคา"]);
  const iWaste = idx(["default_waste", "waste", "เผื่อ"]);
  const iShort = idx(["short_name", "ชื่อย่อ"]);
  const iWeight = idx(["unit_weight", "น้ำหนัก"]);
  if (iName < 0 && iCode < 0) return [];
  const items: PlatformItemInput[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const cols = rows[r];
    let code = iCode >= 0 ? cols[iCode] || "" : "";
    if (!code && iCodeAuto >= 0) code = cols[iCodeAuto] || "";
    const name = iName >= 0 ? cols[iName] || "" : "";
    if (!name || name.includes("ชื่อรายการ")) continue;
    let item_type = (iType >= 0 ? cols[iType] : "material") || "material";
    item_type = item_type.toLowerCase();
    if (item_type.includes("labor") || item_type.includes("แรง"))
      item_type = "labor";
    else item_type = "material";
    items.push({
      code: code && !code.includes("รหัส") ? code : "",
      name,
      category: (iCat >= 0 ? cols[iCat] : "") || "ทั่วไป",
      sub_category: iSub >= 0 ? cols[iSub] || null : null,
      item_type,
      unit: (iUnit >= 0 ? cols[iUnit] : "") || "หน่วย",
      unit_price:
        iPrice >= 0 ? Number(String(cols[iPrice]).replace(/,/g, "")) || 0 : 0,
      default_waste: iWaste >= 0 ? Number(cols[iWaste]) || 1 : 1,
      short_name: iShort >= 0 ? cols[iShort] || null : null,
      unit_weight: iWeight >= 0 ? Number(cols[iWeight]) || null : null,
      is_active: true,
    });
  }
  return items;
}

export default function MasterItemsPage() {
  const router = useRouter();
  const [items, setItems] = useState<MasterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filterCategory, setFilterCategory] = useState("ทั้งหมด");
  const [filterSubCategory, setFilterSubCategory] = useState("ทั้งหมด");
  const [filterType, setFilterType] = useState("ทั้งหมด");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [search, setSearch] = useState("");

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
        .single();

      if (!profile || profile.role !== "admin") {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      setIsAdmin(true);
      await loadItems();
      setLoading(false);
    };

    init();
  }, [router]);

  const loadItems = async () => {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("master_items")
    .select("*")
    .eq("scope", "platform")
    .order("category")
    .order("name");

  if (error) {
    console.error(error);
    return;
  }

  const rows = data || [];

  // ดึงชื่อมาตรฐานที่ผูกไว้
  const standardIds = [
    ...new Set(
      rows
        .map((r) => r.source_standard_id)
        .filter((id): id is string => !!id)
    ),
  ];

  let nameMap: Record<string, string> = {};

  if (standardIds.length > 0) {
    const { data: standards } = await supabase
      .from("master_standards")
      .select("id, name")
      .in("id", standardIds);

    if (standards) {
      nameMap = Object.fromEntries(standards.map((s) => [s.id, s.name]));
    }
  }

  setItems(
    rows.map((r) => ({
      ...r,
      source_standard_name: r.source_standard_id
        ? nameMap[r.source_standard_id] || null
        : null,
    }))
  );
  setSelectedIds([]);
};

  const handleImportCsv = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv")) {
      alert("บันทึกจาก Excel เป็น CSV UTF-8 ก่อน แล้วค่อยนำเข้า");
      return;
    }
    const text = await file.text();
    const parsed = rowsToItems(parseCsv(text));
    if (!parsed.length) {
      alert("ไม่พบรายการในไฟล์");
      return;
    }
    if (
      !confirm(
        `พบ ${parsed.length} รายการ นำเข้าคลังกลาง?\n(รหัสหรือชื่อซ้ำจะข้าม)`
      )
    ) {
      return;
    }
    const res = await importPlatformItems({
      items: parsed,
      updateExisting: false,
    });
    alert(res.message);
    if (res.errors?.length) console.warn(res.errors);
    await loadItems(); // ชื่อฟังก์ชันโหลดรายการเดิมของคุณ
  };

  const generateCode = async () => {
    const type = form.is_material ? "material" : "labor";
    const catCode = CATEGORY_CODES[form.category] || "X";
    const subCode = form.sub_category
      ? SUB_CATEGORY_CODES[form.sub_category] || "T"
      : "T";
    const typeCode = type === "labor" ? "a2" : "a1";
    const prefix = `${catCode}-${subCode}-${typeCode}-`;

    const supabase = createClient();
    const { data } = await supabase
      .from("master_items")
      .select("code")
      .like("code", `${prefix}%`)
      .order("code", { ascending: false })
      .limit(50);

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

  const generateCodeForType = async (type: "material" | "labor") => {
    const catCode = CATEGORY_CODES[form.category] || "X";
    const subCode = form.sub_category
      ? SUB_CATEGORY_CODES[form.sub_category] || "T"
      : "T";
    const typeCode = type === "labor" ? "a2" : "a1";
    const prefix = `${catCode}-${subCode}-${typeCode}-`;

    const supabase = createClient();
    const { data } = await supabase
      .from("master_items")
      .select("code")
      .like("code", `${prefix}%`)
      .order("code", { ascending: false })
      .limit(50);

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

    return `${prefix}${String(nextNum).padStart(3, "0")}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.is_material && !form.is_labor) {
      alert("กรุณาเลือกประเภทอย่างน้อย 1 อย่าง (วัสดุ หรือ ค่าแรง)");
      return;
    }

    setFormLoading(true);
    const supabase = createClient();

    const basePayload = {
      name: form.name.trim(),
      short_name: form.short_name.trim() || null,
      category: form.category,
      sub_category: form.sub_category.trim() || null,
      unit: form.unit.trim(),
      unit_weight: form.unit_weight ? parseFloat(form.unit_weight) : null,
      default_waste: form.default_waste ? parseFloat(form.default_waste) : 1,
      standard_length:
        form.standard_length === "" ? null : parseFloat(form.standard_length),
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingId) {
        const itemType = form.is_material ? "material" : "labor";
        const price = form.is_material
          ? parseFloat(form.material_price) || 0
          : parseFloat(form.labor_price) || 0;

        const { error } = await supabase
          .from("master_items")
          .update({
            ...basePayload,
            code: form.code.trim(),
            item_type: itemType,
            unit_price: price,
          })
          .eq("id", editingId);

        if (error) throw error;
      } else {
        const inserts: any[] = [];

        if (form.is_material) {
          inserts.push({
            ...basePayload,
            code: form.code.trim() || (await generateCodeForType("material")),
            item_type: "material",
            unit_price: parseFloat(form.material_price) || 0,
          });
        }

        if (form.is_labor) {
          let labCode = form.code.trim();
          if (form.is_material && labCode) {
            labCode = labCode.replace("-a1-", "-a2-");
            if (labCode === form.code.trim()) {
              labCode = form.code.trim() + "-L";
            }
          } else {
            labCode = labCode || (await generateCodeForType("labor"));
          }

          inserts.push({
            ...basePayload,
            code: labCode,
            item_type: "labor",
            unit_price: parseFloat(form.labor_price) || 0,
          });
        }

        const { error } = await supabase.from("master_items").insert(inserts);
        if (error) throw error;
      }

      await loadItems();
      resetForm();
    } catch (err: any) {
      alert("บันทึกไม่สำเร็จ: " + (err?.message || "เกิดข้อผิดพลาด"));
    } finally {
      setFormLoading(false);
    }
  };

  const startEdit = (item: MasterItem) => {
    setEditingId(item.id);
    setForm({
      code: item.code,
      name: item.name,
      short_name: item.short_name || "",
      category: item.category,
      sub_category: item.sub_category || "",
      is_material: item.item_type === "material",
      is_labor: item.item_type === "labor",
      material_price:
        item.item_type === "material" ? String(item.unit_price) : "",
      labor_price: item.item_type === "labor" ? String(item.unit_price) : "",
      unit: item.unit,
      unit_weight: item.unit_weight != null ? String(item.unit_weight) : "",
      default_waste:
        item.default_waste != null ? String(item.default_waste) : "1.00",
      standard_length:
        item.standard_length != null ? String(item.standard_length) : "",
    });
    setShowForm(true);
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const toggleActive = async (item: MasterItem) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("master_items")
      .update({
        is_active: !item.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (error) {
      alert("อัปเดตไม่สำเร็จ: " + error.message);
    } else {
      await loadItems();
    }
  };

  const handleDelete = async (item: MasterItem) => {
    if (
      !confirm(
        `ต้องการลบ "${item.name}" จริงหรือไม่?\n\nถ้ารายการนี้ถูกใช้ในมาตรฐานการคำนวณ จะลบไม่ได้`
      )
    ) {
      return;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("master_items")
      .delete()
      .eq("id", item.id);

    if (error) {
      alert(
        "ลบไม่สำเร็จ: " +
          error.message +
          "\n\nอาจถูกใช้งานอยู่ในมาตรฐานการคำนวณ"
      );
    } else {
      await loadItems();
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const ids = filtered.map((i) => i.id);
    const allOn = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allOn) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (
      !confirm(
        `ต้องการลบ ${selectedIds.length} รายการที่เลือกจากคลังกลางจริงหรือไม่?\n\nถ้ารายการถูกใช้ในมาตรฐานการคำนวณ อาจลบไม่ได้`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("master_items")
      .delete()
      .eq("scope", "platform")
      .in("id", selectedIds);
    setBulkBusy(false);
    if (error) {
      alert(
        "ลบบางรายการไม่สำเร็จ: " +
          error.message +
          "\n\nอาจถูกใช้งานอยู่ในมาตรฐานการคำนวณ"
      );
    } else {
      setSelectedIds([]);
      await loadItems();
    }
  };

  const updateFromStandard = async (item: MasterItem) => {
  if (!item.source_standard_id) {
    alert("รายการนี้ไม่ได้มาจากมาตรฐาน");
    return;
  }

  if (!confirm(`อัปเดตราคาของ "${item.name}" จากมาตรฐานต้นทาง?`)) return;

  const supabase = createClient();

  const { data: std, error: stdError } = await supabase
    .from("master_standards")
    .select("material_unit_price, labor_unit_price, name, input_unit")
    .eq("id", item.source_standard_id)
    .single();

  if (stdError || !std) {
    alert("โหลดมาตรฐานไม่สำเร็จ: " + (stdError?.message || "ไม่พบข้อมูล"));
    return;
  }

  const newPrice =
    item.item_type === "material"
      ? Number(std.material_unit_price) || 0
      : Number(std.labor_unit_price) || 0;

  const { error } = await supabase
    .from("master_items")
    .update({
      unit_price: newPrice,
      unit: std.input_unit || item.unit,
      updated_at: new Date().toISOString(),
    })
    .eq("id", item.id);

  if (error) {
    alert("อัปเดตไม่สำเร็จ: " + error.message);
  } else {
    await loadItems();
    alert(
      `อัปเดตแล้ว\nราคาใหม่: ${newPrice.toLocaleString("th-TH", {
        minimumFractionDigits: 2,
      })} บาท`
    );
  }
};

  const filtered = items.filter((item) => {
    if (filterCategory !== "ทั้งหมด" && item.category !== filterCategory)
      return false;
    if (
      filterSubCategory !== "ทั้งหมด" &&
      item.sub_category !== filterSubCategory
    )
      return false;
    if (filterType !== "ทั้งหมด" && item.item_type !== filterType) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.short_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Card className="max-w-md w-full mx-4">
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
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex justify-between items-center">
          <div>
            <h1 className="text-lg font-semibold text-slate-800">
              Master รายการวัสดุ/ค่าแรง
            </h1>
            <p className="text-xs text-slate-400">จัดการรายการกลางทั้งระบบ</p>
          </div>
          <div className="flex gap-2">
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
              {showForm && !editingId ? "ปิดฟอร์ม" : "+ เพิ่มรายการ"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/admin")}
            >
              ← กลับ
            </Button>

            <label className="cursor-pointer">
  <span className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-slate-50">
    นำเข้า CSV
  </span>
  <input
    type="file"
    accept=".csv,text/csv"
    className="hidden"
    onChange={(e) => {
      const f = e.target.files?.[0];
      if (f) void handleImportCsv(f);
      e.target.value = "";
    }}
  />
</label>
          </div>
        </div>
        
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {showForm && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {editingId ? "แก้ไขรายการ" : "เพิ่มรายการใหม่"}
              </CardTitle>
              <CardDescription>
                รหัสต้องไม่ซ้ำ เช่น MAT-001 หรือ LAB-001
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
                        placeholder="S-M-a1-001"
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
                    <p className="text-xs text-slate-400">
                      เลือกหมวด + หมวดย่อย + ประเภท แล้วกดสร้างรหัส
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>ชื่อรายการ *</Label>
                    <Input
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="เหล็กเส้นกลม EAF SR24 RB6 2.22กก. / เส้น"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>ชื่อย่อ</Label>
                    <Input
                      value={form.short_name}
                      onChange={(e) =>
                        setForm({ ...form, short_name: e.target.value })
                      }
                      placeholder="RB6"
                    />
                    <p className="text-xs text-slate-400">
                      ใช้ในหน้าคำนวณโครงสร้าง
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>หมวด *</Label>
                    <select
                      className="w-full border rounded-md h-9 px-3 text-sm"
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
                    <Label>หมวดย่อย</Label>
                    <select
                      className="w-full border rounded-md h-9 px-3 text-sm"
                      value={form.sub_category}
                      onChange={(e) =>
                        setForm({ ...form, sub_category: e.target.value })
                      }
                    >
                      <option value="">-- เลือก --</option>
                      {SUB_CATEGORIES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label>ประเภท *</Label>
                    <div className="flex gap-6">
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={form.is_material}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              is_material: e.target.checked,
                              material_price: e.target.checked
                                ? form.material_price
                                : "",
                            })
                          }
                          className="w-4 h-4"
                        />
                        <span>วัสดุ</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={form.is_labor}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              is_labor: e.target.checked,
                              labor_price: e.target.checked
                                ? form.labor_price
                                : "",
                            })
                          }
                          className="w-4 h-4"
                        />
                        <span>ค่าแรง</span>
                      </label>
                    </div>
                    {!form.is_material && !form.is_labor && (
                      <p className="text-xs text-red-500">
                        กรุณาเลือกอย่างน้อย 1 ประเภท
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>
                      ราคาวัสดุต่อหน่วย {form.is_material && "*"}
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={!form.is_material}
                      required={form.is_material}
                      value={form.material_price}
                      onChange={(e) =>
                        setForm({ ...form, material_price: e.target.value })
                      }
                      placeholder={
                        form.is_material ? "0.00" : "ติ๊กวัสดุก่อน"
                      }
                      className={
                        !form.is_material
                          ? "opacity-50 bg-slate-100 cursor-not-allowed"
                          : ""
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>
                      ราคาค่าแรงต่อหน่วย {form.is_labor && "*"}
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={!form.is_labor}
                      required={form.is_labor}
                      value={form.labor_price}
                      onChange={(e) =>
                        setForm({ ...form, labor_price: e.target.value })
                      }
                      placeholder={
                        form.is_labor ? "0.00" : "ติ๊กค่าแรงก่อน"
                      }
                      className={
                        !form.is_labor
                          ? "opacity-50 bg-slate-100 cursor-not-allowed"
                          : ""
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>หน่วย *</Label>
                    <Input
                      required
                      value={form.unit}
                      onChange={(e) =>
                        setForm({ ...form, unit: e.target.value })
                      }
                      placeholder="ก้อน / ตร.ม. / ลบ.ม."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>น้ำหนักต่อหน่วย (กก. / ม.)</Label>
                    <Input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={form.unit_weight}
                      onChange={(e) =>
                        setForm({ ...form, unit_weight: e.target.value })
                      }
                      placeholder="2.22"
                    />
                    <p className="text-xs text-slate-400">
                      ใช้แปลง เส้น ↔ กก. เช่น เหล็ก
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>ยาวมาตรฐาน 1 เส้น (ม.)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="เช่น 10 หรือ 12"
                      value={form.standard_length}
                      onChange={(e) =>
                        setForm({ ...form, standard_length: e.target.value })
                      }
                    />
                    <p className="text-xs text-slate-400">
                      ใช้แปลง กก. → เส้น ร่วมกับน้ำหนัก กก./ม.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>ตัวคูณเผื่อเริ่มต้น</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.default_waste}
                      onChange={(e) =>
                        setForm({ ...form, default_waste: e.target.value })
                      }
                      placeholder="1.05"
                    />
                    <p className="text-xs text-slate-400">
                      เช่น 1.05 = เผื่อ 5% (แก้ในโปรเจกต์ได้ภายหลัง)
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button type="submit" disabled={formLoading}>
                    {formLoading
                      ? "กำลังบันทึก..."
                      : editingId
                      ? "บันทึกการแก้ไข"
                      : "เพิ่มรายการ"}
                  </Button>
                  {editingId && (
                    <Button type="button" variant="outline" onClick={resetForm}>
                      ยกเลิก
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* ตัวกรอง */}
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <Input
            placeholder="ค้นหาชื่อหรือรหัส..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
          <select
            className="border rounded-md h-9 px-3 text-sm"
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value);
              setFilterSubCategory("ทั้งหมด");
            }}
          >
            <option value="ทั้งหมด">ทุกหมวด</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            className="border rounded-md h-9 px-3 text-sm"
            value={filterSubCategory}
            onChange={(e) => setFilterSubCategory(e.target.value)}
          >
            <option value="ทั้งหมด">ทุกหมวดย่อย</option>
            {SUB_CATEGORIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            className="border rounded-md h-9 px-3 text-sm"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="ทั้งหมด">ทุกประเภท</option>
            <option value="material">วัสดุ</option>
            <option value="labor">ค่าแรง</option>
          </select>
        </div>

        <p className="text-sm text-slate-500">พบ {filtered.length} รายการ</p>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5">
            <span className="text-sm text-red-800">
              เลือกแล้ว <strong>{selectedIds.length}</strong> รายการ
            </span>
            <Button
              size="sm"
              variant="outline"
              className="border-red-300 text-red-700 hover:bg-red-100"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
            >
              {bulkBusy ? "กำลังลบ..." : "ลบที่เลือก"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds([])}
            >
              ยกเลิกการเลือก
            </Button>
          </div>
        )}

        {/* มือถือ */}
        <div className="space-y-3 md:hidden">
          {filtered.map((item) => (
            <Card key={item.id} className={!item.is_active ? "opacity-50" : ""}>
              <CardContent className="pt-4 space-y-2">
                <div className="flex justify-between items-start">
                  <div className="flex gap-2 items-start">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelect(item.id)}
                    />
                    <div>
                   <p className="font-medium">{item.name}</p>
<p className="text-xs text-slate-400">{item.code}</p>
{item.source_standard_id && (
  <p className="text-xs text-blue-600 mt-0.5">
    จากมาตรฐาน
    {item.source_standard_name ? `: ${item.source_standard_name}` : ""}
  </p>
)}
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      item.item_type === "material"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-orange-100 text-orange-700"
                    }`}
                  >
                    {item.item_type === "material" ? "วัสดุ" : "ค่าแรง"}
                  </span>
                </div>
                <div className="text-sm text-slate-600">
                  {item.category}
                  {item.sub_category ? ` / ${item.sub_category}` : ""} ·{" "}
                  {item.unit}
                </div>
                <div className="font-medium">
                  {Number(item.unit_price).toLocaleString("th-TH", {
                    minimumFractionDigits: 2,
                  })}{" "}
                  บาท
                </div>
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(item)}
                  >
                    แก้ไข
                  </Button>
                  {item.source_standard_id && (
  <Button
    size="sm"
    variant="outline"
    className="text-blue-600 hover:bg-blue-50"
    onClick={() => updateFromStandard(item)}
  >
    อัปเดตจากมาตรฐาน
  </Button>
)}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleActive(item)}
                  >
                    {item.is_active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => handleDelete(item)}
                  >
                    ลบ
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ตาราง Desktop */}
        <div className="hidden md:block">
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="px-3 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filtered.length > 0 &&
                          filtered.every((i) => selectedIds.includes(i.id))
                        }
                        onChange={toggleSelectAllFiltered}
                        title="เลือกทั้งหมดที่กรองอยู่"
                      />
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      รหัส
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      ชื่อ
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      หมวด
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      ประเภท
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      หน่วย
                    </th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600">
                      ราคาวัสดุ
                    </th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600">
                      ราคาค่าแรง
                    </th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr
                      key={item.id}
                      className={`border-b hover:bg-slate-50 ${
                        !item.is_active ? "opacity-50" : ""
                      } ${selectedIds.includes(item.id) ? "bg-sky-50" : ""}`}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {item.code}
                      </td>
                      <td className="px-4 py-3">
  <div>{item.name}</div>
  {item.source_standard_id && (
    <div className="text-xs text-blue-600 mt-0.5">
      จากมาตรฐาน
      {item.source_standard_name ? `: ${item.source_standard_name}` : ""}
    </div>
  )}
</td>
                      <td className="px-4 py-3">
                        {item.category}
                        {item.sub_category ? (
                          <span className="text-slate-400">
                            {" "}
                            / {item.sub_category}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full ${
                            item.item_type === "material"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {item.item_type === "material" ? "วัสดุ" : "ค่าแรง"}
                        </span>
                      </td>
                      <td className="px-4 py-3">{item.unit}</td>
                      <td className="px-4 py-3 text-right">
                        {item.item_type === "material"
                          ? Number(item.unit_price).toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.item_type === "labor"
                          ? Number(item.unit_price).toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
  <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
    แก้ไข
  </Button>
  {item.source_standard_id && (
    <Button
      size="sm"
      variant="outline"
      className="text-blue-600 hover:bg-blue-50"
      onClick={() => updateFromStandard(item)}
    >
      อัปเดตจากมาตรฐาน
    </Button>
  )}
  <Button size="sm" variant="outline" onClick={() => toggleActive(item)}>
    {item.is_active ? "ปิด" : "เปิด"}
  </Button>
  <Button
    size="sm"
    variant="outline"
    className="text-red-600 hover:bg-red-50"
    onClick={() => handleDelete(item)}
  >
    ลบ
  </Button>
</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {filtered.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-slate-400">
              ยังไม่มีรายการ
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}