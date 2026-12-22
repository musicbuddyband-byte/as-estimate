"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  importOrgItems,
  importFromPlatform,
  listOrgItems,
  updateOrgItem,
  deleteOrgItem,
  deleteOrgItems,
  setOrgItemActive,
  type OrgItemInput,
} from "./actions";
import {
  listOrganizations,
  listOrganizationsForUser,
} from "../admin/actions";
import { loadUserFeatures, canUse } from "@/lib/features";

type Organization = { id: string; name: string; slug: string | null };

type MasterItem = {
  id: string;
  code: string;
  name: string;
  short_name?: string | null;
  category: string;
  sub_category: string | null;
  item_type: string;
  unit: string;
  unit_price: number;
  unit_weight?: number | null;
  default_waste?: number | null;
  standard_length?: number | null;
  is_active: boolean;
};

const CATEGORIES = [
  "โครงสร้าง",
  "หลังคา",
  "สถาปัตยกรรม",
  "ไฟฟ้า",
  "ประปา-สุขาภิบาล",
  "อื่นๆ",
];

const SUB_CATEGORIES = [
"เตรียมการ",
  "เสาเข็ม",
  "งานดินและปรับระดับ",
  "คอนกรีต",
  "ไม้แบบ",
  "ลวด,ตะปู",
  "เหล็กเส้น",
  "แผ่นพื้นสำเร็จรูป",
  "เหล็กรูปพรรณ",
  "หลังคา",
  "ฝ้าเพดาน",
  "ประปา",
  "ผนัง",
  "พื้น",
  "บันได",
  "ประตู-หน้าต่าง",
  "สี",
  "กระเบื้อง",
  "ตกแต่งสถาปัตย์",
  "สุขภัณฑ์และอุปกรณ์",
  "ไฟฟ้า",
  "อื่นๆ",
  "เครื่องจักร",
  "Pipe Fitting",
];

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

function rowsToItems(rows: string[][]): OrgItemInput[] {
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
  const items: OrgItemInput[] = [];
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

const emptyForm = {
  code: "",
  name: "",
  short_name: "",
  category: "โครงสร้าง",
  sub_category: "",
  is_material: true,
  is_labor: false,
  unit: "",
  unit_price_mat: 0,
  unit_price_lab: 0,
  unit_weight: "" as string | number,
  standard_length: "" as string | number,
  default_waste: 1,
};

export default function OrgMasterPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [orgId, setOrgId] = useState("");
  const [items, setItems] = useState<MasterItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterSub, setFilterSub] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [form, setForm] = useState({ ...emptyForm });
  const [showForm, setShowForm] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [userId, setUserId] = useState<string | undefined>();
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      setUserId(uid);
      let admin = false;
      if (uid) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", uid)
          .maybeSingle();
        admin = prof?.role === "admin";
        setIsPlatformAdmin(admin);
        const res = await listOrganizationsForUser({
          user_id: uid,
          is_platform_admin: admin,
        });
        if (res.success && res.data?.length) {
          setOrgs(res.data);
          setOrgId(res.data[0].id);
          return;
        }
      }
      const all = await listOrganizations();
      if (all.success && all.data?.length) {
        setOrgs(all.data);
        setOrgId(all.data[0].id);
      }
    })();
  }, []);

  const loadItems = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setMsg("");
    const res = await listOrgItems(orgId);
    if (!res.success) setMsg(res.message);
    setItems((res.data as MasterItem[]) || []);
    setSelectedIds([]);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(CATEGORIES);
    items.forEach((i) => i.category && set.add(i.category));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [items]);

  const subOptions = useMemo(() => {
    const set = new Set<string>(SUB_CATEGORIES);
    items.forEach((i) => i.sub_category && set.add(i.sub_category));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (filterCat !== "all")
      list = list.filter((i) => i.category === filterCat);
    if (filterSub !== "all")
      list = list.filter((i) => i.sub_category === filterSub);
    if (filterType === "material")
      list = list.filter((i) => i.item_type === "material");
    if (filterType === "labor")
      list = list.filter((i) => i.item_type === "labor");
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter(
      (it) =>
        it.code.toLowerCase().includes(s) ||
        it.name.toLowerCase().includes(s) ||
        (it.short_name || "").toLowerCase().includes(s) ||
        (it.category || "").toLowerCase().includes(s)
    );
  }, [items, q, filterCat, filterSub, filterType]);

  const genCode = () => {
    const prefix = form.is_labor && !form.is_material ? "L" : "M";
    const cat = (form.category || "X").slice(0, 1).toUpperCase();
    const n = String(items.length + 1).padStart(3, "0");
    setForm((f) => ({ ...f, code: `${prefix}-${cat}-${n}` }));
  };

  const resetForm = () => {
    setForm({ ...emptyForm });
    setEditingId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    if (!form.is_material && !form.is_labor) {
      alert("เลือกประเภท วัสดุ หรือ ค่าแรง อย่างน้อยหนึ่งอย่าง");
      return;
    }
    setSaving(true);
    setMsg("");

    // บันทึกแยกตามประเภท (เหมือนแนว admin ที่แยกราคาวัสดุ/แรง)
    const jobs: OrgItemInput[] = [];
    if (form.is_material) {
      jobs.push({
        code: form.code.trim(),
        name: form.name.trim(),
        short_name: form.short_name.trim() || null,
        category: form.category || "ทั่วไป",
        sub_category: form.sub_category || null,
        item_type: "material",
        unit: form.unit.trim() || "หน่วย",
        unit_price: Number(form.unit_price_mat) || 0,
        unit_weight:
          form.unit_weight === "" ? null : Number(form.unit_weight) || null,
        default_waste: Number(form.default_waste) || 1,
        standard_length:
          form.standard_length === ""
            ? null
            : Number(form.standard_length) || null,
        is_active: true,
      });
    }
    if (form.is_labor) {
      // ถ้าติ๊กทั้งวัสดุ+แรง และกรอกรหัสเดียว — รหัสแรงเติม -L
      const labCode =
        form.is_material && form.code.trim()
          ? `${form.code.trim()}-L`
          : form.code.trim();
      jobs.push({
        code: labCode,
        name: form.name.trim(),
        short_name: form.short_name.trim() || null,
        category: form.category || "ทั่วไป",
        sub_category: form.sub_category || null,
        item_type: "labor",
        unit: form.unit.trim() || "หน่วย",
        unit_price: Number(form.unit_price_lab) || 0,
        unit_weight: null,
        default_waste: Number(form.default_waste) || 1,
        standard_length: null,
        is_active: true,
      });
    }

    if (editingId) {
      const primary = jobs[0];
      const res = await updateOrgItem(editingId, primary);
      setMsg(res.message);
      if (res.success) {
        resetForm();
        await loadItems();
      }
    } else {
      const res = await importOrgItems({
        organization_id: orgId,
        created_by: userId,
        items: jobs,
        updateExisting: true,
      });
      setMsg(res.message);
      if (res.inserted || res.updated) {
        resetForm();
        await loadItems();
      }
    }
    setSaving(false);
  };

  const startEdit = (it: MasterItem) => {
    setEditingId(it.id);
    setShowForm(true);
    setForm({
      code: it.code,
      name: it.name,
      short_name: it.short_name || "",
      category: it.category || "โครงสร้าง",
      sub_category: it.sub_category || "",
      is_material: it.item_type === "material",
      is_labor: it.item_type === "labor",
      unit: it.unit || "",
      unit_price_mat: it.item_type === "material" ? Number(it.unit_price) || 0 : 0,
      unit_price_lab: it.item_type === "labor" ? Number(it.unit_price) || 0 : 0,
      unit_weight: it.unit_weight ?? "",
      standard_length: it.standard_length ?? "",
      default_waste: Number(it.default_waste) || 1,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  async function assertFeature(key: string, label: string) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      alert("กรุณาเข้าสู่ระบบใหม่");
      return false;
    }
    const { features } = await loadUserFeatures(user.id);
    if (!canUse(features, key)) {
      alert(`แพ็กเกจนี้ยังไม่รวม「${label}」— กรุณาอัปเกรด`);
      return false;
    }
    return true;
  }

  const handleFile = async (file: File) => {
    if (!(await assertFeature("material_csv_import", "นำเข้า CSV"))) return;
    if (!orgId) return alert("เลือกบริษัทก่อน");
    if (/\.xlsx?$/i.test(file.name)) {
      alert("บันทึกจาก Excel เป็น CSV UTF-8 ก่อน แล้วค่อยนำเข้า");
      return;
    }
    setImporting(true);
    setMsg("");
    try {
      const text = await file.text();
      const parsed = rowsToItems(parseCsv(text));
      if (!parsed.length) {
        setMsg("อ่านรายการไม่ได้ — ตรวจหัวตาราง code, name");
        setImporting(false);
        return;
      }
      if (
        !confirm(
          `พบ ${parsed.length} รายการ นำเข้าบริษัทนี้${
            updateExisting ? " (อัปเดต code ซ้ำ)" : ""
          }?`
        )
      ) {
        setImporting(false);
        return;
      }
      const res = await importOrgItems({
        organization_id: orgId,
        created_by: userId,
        items: parsed,
        updateExisting,
      });
      setMsg(
        res.message +
          (res.errors?.length ? "\n" + res.errors.slice(0, 8).join("\n") : "")
      );
      await loadItems();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "อ่านไฟล์ไม่สำเร็จ");
    }
    setImporting(false);
  };

  const handleFromPlatform = async () => {
    if (!(await assertFeature("material_from_central", "นำเข้าจากคลังกลาง")))
      return;
    if (!orgId) return;
    if (!confirm("นำเข้าจากคลังกลางเฉพาะรหัสที่บริษัทยังไม่มี?")) return;
    setImporting(true);
    const res = await importFromPlatform({
      organization_id: orgId,
      created_by: userId,
    });
    setImporting(false);
    setMsg(res.message);
    await loadItems();
  };

  const downloadTemplateXlsx = async () => {
    if (!(await assertFeature("material_excel_template", "แม่แบบ Excel")))
      return;
    for (const url of [
      "/templates/scc-org-master-template.xlsx",
      "/api/templates/org-master",
      "/scc-org-master-template.xlsx",
    ]) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const blob = await res.blob();
        if (blob.size < 100) continue;
        const obj = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = obj;
        a.download = "scc-org-master-template.xlsx";
        a.click();
        URL.revokeObjectURL(obj);
        return;
      } catch {
        /* next */
      }
    }
    alert(
      "ยังไม่พบไฟล์ Excel\nตรวจชื่อไฟล์ public/templates/scc-org-master-template.xlsx (ห้ามมีช่องว่าง)"
    );
  };

  const downloadTemplateCsv = async () => {
    if (!(await assertFeature("material_csv_template", "แม่แบบ CSV"))) return;
    const csv =
      "code,name,category,sub_category,item_type,unit,unit_price,default_waste,short_name,unit_weight\n" +
      "S-D-a1-002,คอนกรีตผสมเสร็จ 240 KSC,โครงสร้าง,คอนกรีต,material,ลบ.ม.,2400,1.05,,\n" +
      "S-C-a2-001,ขุดดิน,โครงสร้าง,งานดินและปรับระดับ,labor,ลบ.ม.,250,1,,\n";
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scc-org-master-template.csv";
    a.click();
  };


  const allFilteredIds = filtered.map((i) => i.id);
  const allSelected =
    allFilteredIds.length > 0 &&
    allFilteredIds.every((id) => selectedIds.includes(id));
  const someSelected = selectedIds.length > 0;

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllFiltered = () => {
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !allFilteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (
      !confirm(
        `ลบ ${selectedIds.length} รายการที่เลือกออกจากคลังบริษัทนี้?
การกระทำนี้ย้อนกลับไม่ได้`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    const res = await deleteOrgItems(selectedIds);
    setBulkBusy(false);
    alert(res.message);
    if (res.success) {
      setSelectedIds([]);
      await loadItems();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-sky-400/80">
              Smart Cost Code · คลังบริษัท
            </p>
            <h1 className="mt-1 text-2xl font-semibold">
              Master รายการวัสดุ/ค่าแรง
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              คลังของบริษัท (แยกจาก Master กลางระบบ)
              {isPlatformAdmin ? " · แอดมินเห็นทุกบริษัท" : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300"
            >
              {showForm ? "ปิดฟอร์ม" : "เพิ่มรายการ"}
            </button>
            <button
              type="button"
              onClick={() => loadItems()}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm"
            >
              ← รีเฟรช
            </button>
          </div>
        </div>

        {/* Import strip */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadTemplateXlsx}
              className="rounded-lg border border-sky-600/40 px-3 py-1.5 text-xs text-sky-300"
            >
              ดาวน์โหลดแม่แบบ Excel
            </button>
            <button
              type="button"
              onClick={downloadTemplateCsv}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs"
            >
              แม่แบบ CSV
            </button>
            <label className="cursor-pointer rounded-lg bg-sky-600 px-3 py-1.5 text-xs text-white">
              {importing ? "..." : "นำเข้า CSV"}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                disabled={importing}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              disabled={importing}
              onClick={handleFromPlatform}
              className="rounded-lg border border-emerald-700/40 px-3 py-1.5 text-xs text-emerald-400"
            >
              นำเข้าจากคลังกลาง
            </button>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              อัปเดต code ซ้ำ
            </label>
          </div>
          {msg && (
            <pre className="whitespace-pre-wrap text-xs text-slate-400">
              {msg}
            </pre>
          )}
        </section>

        {/* Form — layout แบบ admin */}
        {showForm && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-base font-semibold">
              {editingId ? "แก้ไขรายการ" : "เพิ่มรายการใหม่"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              รหัสต้องไม่ซ้ำ เช่น MAT-001 หรือ LAB-001 · ว่างได้ระบบช่วยสร้าง
            </p>

            <form
              onSubmit={handleSave}
              className="mt-4 grid gap-x-4 gap-y-3 sm:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  รหัส *
                </label>
                <div className="flex gap-2">
                  <input
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, code: e.target.value }))
                    }
                    disabled={!!editingId}
                    placeholder="S-M-a1-001"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm disabled:opacity-60"
                  />
                  {!editingId && (
                    <button
                      type="button"
                      onClick={genCode}
                      className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs hover:bg-slate-700"
                    >
                      สร้างรหัส
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  เลือกหมวด + หมวดย่อย + ประเภท แล้วกดสร้างรหัส
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ชื่อรายการ *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="เหล็กเส้นกลม EAF SR24 RB6 2.22กก. / เส้น"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">ชื่อย่อ</label>
                <input
                  value={form.short_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, short_name: e.target.value }))
                  }
                  placeholder="RB6"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-600">
                  ใช้ในหน้าคำนวณโครงสร้าง
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">หมวด *</label>
                <select
                  required
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  หมวดย่อย
                </label>
                <select
                  value={form.sub_category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, sub_category: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">-- เลือก --</option>
                  {subOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ประเภท *
                </label>
                <div className="flex gap-5 pt-2 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.is_material}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          is_material: e.target.checked,
                        }))
                      }
                    />
                    วัสดุ
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.is_labor}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, is_labor: e.target.checked }))
                      }
                    />
                    ค่าแรง
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ราคาวัสดุต่อหน่วย *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.unit_price_mat}
                  disabled={!form.is_material}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      unit_price_mat: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm disabled:opacity-40"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ราคาค่าแรงต่อหน่วย
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.unit_price_lab}
                  disabled={!form.is_labor}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      unit_price_lab: Number(e.target.value) || 0,
                    }))
                  }
                  placeholder="ติ๊กค่าแรงก่อน"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm disabled:opacity-40"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">หน่วย *</label>
                <input
                  required
                  value={form.unit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, unit: e.target.value }))
                  }
                  placeholder="ก้อน / ตร.ม. / ลบ.ม."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  น้ำหนักต่อหน่วย (กก. / ม.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.unit_weight}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, unit_weight: e.target.value }))
                  }
                  placeholder="2.22"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-600">
                  ใช้แปลง เส้น ↔ กก. เช่น เหล็ก
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ยาวมาตรฐาน 1 เส้น (ม.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.standard_length}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, standard_length: e.target.value }))
                  }
                  placeholder="เช่น 10 หรือ 12"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-600">
                  ใช้แปลง กก. → เส้น ร่วมกับน้ำหนัก กก./ม.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  ตัวคูณเผื่อเริ่มต้น
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.default_waste}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      default_waste: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-600">
                  เช่น 1.05 = เผื่อ 5% (แก้ในโปรเจกต์ได้ภายหลัง)
                </p>
              </div>

              <div className="flex items-end gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving || !orgId}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {saving
                    ? "กำลังบันทึก..."
                    : editingId
                      ? "บันทึกการแก้ไข"
                      : "เพิ่มรายการ"}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-lg border border-slate-600 px-4 py-2 text-sm"
                  >
                    ยกเลิก
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        {/* Filters — แบบ admin */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-400">
            พบ{" "}
            <span className="font-medium text-slate-200">
              {filtered.length}
            </span>{" "}
            รายการ
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              placeholder="ค้นหาชื่อหรือรหัส..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm sm:w-52"
            />
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="all">ทุกหมวด</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filterSub}
              onChange={(e) => setFilterSub(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="all">ทุกหมวดย่อย</option>
              {subOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="all">ทุกประเภท</option>
              <option value="material">วัสดุ</option>
              <option value="labor">ค่าแรง</option>
            </select>
          </div>
        </div>

        {/* Table — แบบ admin */}

        {/* bulk actions */}
        {someSelected && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-900/40 bg-rose-950/30 px-4 py-2.5">
            <span className="text-sm text-rose-100">
              เลือกแล้ว <strong>{selectedIds.length}</strong> รายการ
            </span>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {bulkBusy ? "กำลังลบ..." : "ลบที่เลือก"}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-300"
            >
              ยกเลิกการเลือก
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-slate-500">กำลังโหลด...</div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-900/90 text-xs text-slate-400">
                <tr>
                  <th className="px-2 py-2.5 w-10">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAllFiltered}
                      title="เลือกทั้งหมดในหน้ากรองนี้"
                      className="rounded border-slate-600"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">รหัส</th>
                  <th className="px-3 py-2.5 font-medium">ชื่อ</th>
                  <th className="px-3 py-2.5 font-medium">หมวด</th>
                  <th className="px-3 py-2.5 font-medium">ประเภท</th>
                  <th className="px-3 py-2.5 font-medium">หน่วย</th>
                  <th className="px-3 py-2.5 font-medium text-right">
                    ราคาวัสดุ
                  </th>
                  <th className="px-3 py-2.5 font-medium text-right">
                    ราคาค่าแรง
                  </th>
                  <th className="px-3 py-2.5 font-medium">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((it) => (
                  <tr
                    key={it.id}
                    className={`bg-slate-950/30 hover:bg-slate-900/40 ${
                      !it.is_active ? "opacity-45" : ""
                    } ${selectedIds.includes(it.id) ? "bg-sky-950/30" : ""}`}
                  >
                    <td className="px-2 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(it.id)}
                        onChange={() => toggleOne(it.id)}
                        className="rounded border-slate-600"
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-sky-300/90">
                      {it.code}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-slate-100">{it.name}</div>
                      {it.short_name ? (
                        <div className="text-[11px] text-slate-500">
                          {it.short_name}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">
                      {it.category}
                      {it.sub_category ? ` / ${it.sub_category}` : ""}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${
                          it.item_type === "labor"
                            ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/20"
                            : "bg-slate-700/60 text-slate-200 ring-1 ring-slate-600/50"
                        }`}
                      >
                        {it.item_type === "labor" ? "ค่าแรง" : "วัสดุ"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">{it.unit}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">
                      {it.item_type === "material"
                        ? Number(it.unit_price).toLocaleString("th-TH", {
                            minimumFractionDigits: 2,
                          })
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">
                      {it.item_type === "labor"
                        ? Number(it.unit_price).toLocaleString("th-TH", {
                            minimumFractionDigits: 2,
                          })
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(it)}
                          className="rounded border border-slate-600 px-2 py-0.5 text-[11px] hover:bg-slate-800"
                        >
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await setOrgItemActive(it.id, !it.is_active);
                            await loadItems();
                          }}
                          className="rounded border border-slate-600 px-2 py-0.5 text-[11px] hover:bg-slate-800"
                        >
                          {it.is_active ? "ปิด" : "เปิด"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`ลบ “${it.name}”?`)) return;
                            const r = await deleteOrgItem(it.id);
                            if (!r.success) alert(r.message);
                            await loadItems();
                          }}
                          className="rounded border border-rose-800/40 px-2 py-0.5 text-[11px] text-rose-400 hover:bg-rose-500/10"
                        >
                          ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-3 py-12 text-center text-slate-500"
                    >
                      ไม่พบรายการ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
