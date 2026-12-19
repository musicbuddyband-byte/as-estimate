"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  createUser,
  sendPasswordReset,
  setTempPassword,
  setUserOrganization,
  listOrganizations,
  createOrganization,
  updateOrganization,
  deleteOrganization,
  getOrganizationUsage,
  removeUserOrganization,
} from "./actions";

type Organization = {
  id: string;
  name: string;
  slug: string | null;
};

type OrgMembership = {
  organization_id: string;
  role: string;
  organizations: { id: string; name: string; slug: string | null } | null;
};

type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  expiry_date: string | null;
  role: string | null;
  created_at?: string | null;
  memberships?: OrgMembership[];
};

const ORG_ROLE_OPTIONS = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin บริษัท" },
  { value: "member", label: "Member" },
  { value: "viewer", label: "Viewer" },
] as const;

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("th-TH", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

function isExpired(d: string | null | undefined) {
  if (!d) return false;
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return end.getTime() < Date.now();
}

function membershipLabel(m: OrgMembership) {
  const name = m.organizations?.name || "—";
  return `${name} · ${m.role}`;
}

export default function AdminPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");

  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    expiry_date: "",
    organization_id: "",
    org_role: "member",
    platform_role: "user",
  });
  const [creating, setCreating] = useState(false);
  const [formMsg, setFormMsg] = useState("");

  const [savingId, setSavingId] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // แก้สังกัดในตาราง
  const [assignOrg, setAssignOrg] = useState<Record<string, string>>({});
  const [assignRole, setAssignRole] = useState<Record<string, string>>({});

  // จัดการบริษัท
  const [orgForm, setOrgForm] = useState({ name: "", slug: "" });
  const [orgBusy, setOrgBusy] = useState(false);
  const [orgMsg, setOrgMsg] = useState("");
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [editOrgName, setEditOrgName] = useState("");
  const [editOrgSlug, setEditOrgSlug] = useState("");

  const loadOrgs = useCallback(async () => {
    // ใช้ service role ผ่าน server action — ไม่ติด RLS ฝั่ง client
    const res = await listOrganizations();
    if (res.success && res.data) {
      const list = res.data.map((o) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
      }));
      setOrgs(list);
      setForm((f) =>
        f.organization_id || list.length === 0
          ? f
          : { ...f, organization_id: list[0].id }
      );
    } else {
      // fallback client
      const supabase = createClient();
      const { data } = await supabase
        .from("organizations")
        .select("id, name, slug")
        .order("name");
      if (data) {
        setOrgs(data as Organization[]);
        setForm((f) =>
          f.organization_id || data.length === 0
            ? f
            : { ...f, organization_id: data[0].id }
        );
      }
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = createClient();

    const { data: profiles, error: err } = await supabase
      .from("profiles")
      .select("id, email, full_name, expiry_date, role, created_at")
      .order("created_at", { ascending: false });

    if (err) {
      setError(err.message);
      setUsers([]);
      setLoading(false);
      return;
    }

    const list = (profiles as Profile[]) || [];
    const ids = list.map((u) => u.id);

    let membershipsByUser: Record<string, OrgMembership[]> = {};

    if (ids.length > 0) {
      const { data: members, error: mErr } = await supabase
        .from("organization_members")
        .select(
          "user_id, organization_id, role, organizations(id, name, slug)"
        )
        .in("user_id", ids);

      if (mErr) {
        // ไม่บล็อกรายชื่อหลัก — แค่ไม่มีคอลัมน์สังกัด
        console.warn("organization_members:", mErr.message);
      } else if (members) {
        for (const row of members as Array<{
          user_id: string;
          organization_id: string;
          role: string;
          organizations:
            | { id: string; name: string; slug: string | null }
            | { id: string; name: string; slug: string | null }[]
            | null;
        }>) {
          const orgObj = Array.isArray(row.organizations)
            ? row.organizations[0] || null
            : row.organizations;
          const entry: OrgMembership = {
            organization_id: row.organization_id,
            role: row.role,
            organizations: orgObj,
          };
          if (!membershipsByUser[row.user_id]) {
            membershipsByUser[row.user_id] = [];
          }
          membershipsByUser[row.user_id].push(entry);
        }
      }
    }

    setUsers(
      list.map((u) => ({
        ...u,
        memberships: membershipsByUser[u.id] || [],
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    loadOrgs();
    loadUsers();
  }, [loadOrgs, loadUsers]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return users;
    return users.filter((u) => {
      const orgText = (u.memberships || [])
        .map((m) => membershipLabel(m))
        .join(" ")
        .toLowerCase();
      return (
        (u.email || "").toLowerCase().includes(s) ||
        (u.full_name || "").toLowerCase().includes(s) ||
        (u.role || "").toLowerCase().includes(s) ||
        orgText.includes(s)
      );
    });
  }, [users, q]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgMsg("");
    setOrgBusy(true);
    const res = await createOrganization({
      name: orgForm.name,
      slug: orgForm.slug || undefined,
    });
    setOrgBusy(false);
    setOrgMsg(res.message);
    if (res.success) {
      setOrgForm({ name: "", slug: "" });
      await loadOrgs();
    }
  };

  const handleSaveOrg = async (id: string) => {
    setOrgBusy(true);
    const res = await updateOrganization({
      id,
      name: editOrgName,
      slug: editOrgSlug,
    });
    setOrgBusy(false);
    setOrgMsg(res.message);
    if (res.success) {
      setEditingOrgId(null);
      await loadOrgs();
      await loadUsers();
    }
  };

  const handleDeleteOrg = async (o: Organization) => {
    const usageRes = await getOrganizationUsage(o.id);
    const u = usageRes.usage;
    const usageText = u
      ? `\nสมาชิก ${u.members} · โปรเจกต์ ${u.projects} · วัสดุ ${u.items} · มาตรฐาน ${u.standards}`
      : "";

    if (u && u.projects > 0) {
      alert(
        `ลบไม่ได้: บริษัท “${o.name}” ยังมีโปรเจกต์ ${u.projects} รายการ\nย้ายหรือลบโปรเจกต์ออกก่อน`
      );
      return;
    }

    const typed = window.prompt(
      `ลบบริษัท “${o.name}” ถาวร\n${usageText}\n\nพิมพ์ชื่อบริษัทให้ตรงเพื่อยืนยัน:`
    );
    if (typed === null) return;

    let removeCatalog = false;
    if (u && (u.items > 0 || u.standards > 0)) {
      removeCatalog = window.confirm(
        `บริษัทนี้มีคลังวัสดุ ${u.items} / มาตรฐาน ${u.standards}\nกดตกลง = ลบคลังของบริษัทนี้ด้วย\nกดยกเลิก = ยกเลิกการลบบริษัท`
      );
      if (!removeCatalog) return;
    }

    setOrgBusy(true);
    const res = await deleteOrganization({
      id: o.id,
      confirmName: typed.trim(),
      removeMembers: true,
      removeCatalog,
    });
    setOrgBusy(false);
    setOrgMsg(res.message);
    if (res.success) {
      setEditingOrgId(null);
      await loadOrgs();
      await loadUsers();
    } else {
      alert(res.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg("");
    if (!form.organization_id) {
      setFormMsg("กรุณาเลือกบริษัท/องค์กร");
      return;
    }
    setCreating(true);
    const res = await createUser({
      email: form.email.trim(),
      password: form.password,
      full_name: form.full_name.trim(),
      expiry_date: form.expiry_date,
      organization_id: form.organization_id,
      org_role: form.org_role,
      platform_role: form.platform_role,
    });
    setCreating(false);
    setFormMsg(res.message);
    if (res.success) {
      setForm((f) => ({
        email: "",
        password: "",
        full_name: "",
        expiry_date: "",
        organization_id: f.organization_id,
        org_role: "member",
        platform_role: "user",
      }));
      await loadUsers();
    }
  };

  const handleSaveRow = async (u: Profile) => {
    setSavingId(u.id);
    const supabase = createClient();
    const { error: err } = await supabase
      .from("profiles")
      .update({
        full_name: u.full_name,
        expiry_date: u.expiry_date || null,
        role: u.role || "user",
      })
      .eq("id", u.id);
    setSavingId(null);
    if (err) alert(err.message);
    else await loadUsers();
  };

  const handleAssignOrg = async (u: Profile) => {
    const organization_id = assignOrg[u.id] || orgs[0]?.id;
    const org_role = assignRole[u.id] || "member";
    if (!organization_id) {
      alert("ยังไม่มีองค์กรในระบบ");
      return;
    }
    setBusyId(u.id);
    const res = await setUserOrganization({
      user_id: u.id,
      organization_id,
      org_role,
    });
    setBusyId(null);
    alert(res.message);
    if (res.success) await loadUsers();
  };

  const handleRemoveOrg = async (
    u: Profile,
    organization_id: string,
    orgName: string
  ) => {
    if (
      !confirm(
        `ถอน “${u.full_name || u.email}” ออกจากบริษัท “${orgName}”?`
      )
    ) {
      return;
    }
    setBusyId(u.id);
    const res = await removeUserOrganization({
      user_id: u.id,
      organization_id,
    });
    setBusyId(null);
    alert(res.message);
    if (res.success) await loadUsers();
  };

  const handleReset = async (email: string | null) => {
    if (!email) {
      alert("ไม่มีอีเมล");
      return;
    }
    if (!confirm(`ส่งลิงก์รีเซ็ตรหัสผ่านไปที่\n${email} ?`)) return;
    setBusyEmail(email);
    const res = await sendPasswordReset(email);
    setBusyEmail(null);
    alert(res.message);
  };

  const handleTempPassword = async (u: Profile) => {
    const pwd = window.prompt(
      `ตั้งรหัสชั่วคราวให้\n${u.email || u.full_name}\n(อย่างน้อย 8 ตัว)`
    );
    if (!pwd) return;
    if (pwd.length < 8) {
      alert("รหัสต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (
      !confirm(
        "ยืนยันตั้งรหัสนี้? ระบบจะไม่เก็บรหัสไว้ให้ดูซ้ำ — แจ้งสมาชิกทันที"
      )
    ) {
      return;
    }
    setBusyId(u.id);
    const res = await setTempPassword(u.id, pwd);
    setBusyId(null);
    if (res.success) {
      alert(`${res.message}\n\nรหัสชั่วคราว: ${pwd}`);
    } else {
      alert(res.message);
    }
  };

  const patchUser = (id: string, patch: Partial<Profile>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-sky-400/80">
              Smart Cost Code · Admin
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              จัดการสมาชิก
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              สร้างบัญชี · กำหนดสังกัดบริษัท · วันหมดอายุ · รีเซ็ตรหัสผ่าน
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              loadOrgs();
              loadUsers();
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 hover:border-slate-500"
          >
            รีเฟรชรายชื่อ
          </button>
        </div>

        {/* จัดการบริษัท */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl shadow-black/20">
          <h2 className="text-sm font-semibold text-slate-200">
            บริษัท / องค์กร
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            เปลี่ยนชื่อบริษัทเริ่มต้น · เพิ่มบริษัทใหม่ · ใช้ตอนสร้างและผูกสมาชิก
          </p>

          <ul className="mt-4 space-y-2">
            {orgs.map((o) => (
              <li
                key={o.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingOrgId === o.id ? (
                  <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      value={editOrgName}
                      onChange={(e) => setEditOrgName(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm sm:max-w-xs"
                      placeholder="ชื่อบริษัท"
                    />
                    <input
                      value={editOrgSlug}
                      onChange={(e) => setEditOrgSlug(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm sm:max-w-[160px]"
                      placeholder="slug"
                    />
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={orgBusy}
                        onClick={() => handleSaveOrg(o.id)}
                        className="rounded bg-sky-600 px-2 py-1 text-xs text-white hover:bg-sky-500 disabled:opacity-50"
                      >
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingOrgId(null)}
                        className="rounded border border-slate-600 px-2 py-1 text-xs"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="text-sm font-medium text-slate-100">
                        {o.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {o.slug || "—"} ·{" "}
                        <span className="font-mono text-[10px] text-slate-600">
                          {o.id.slice(0, 8)}…
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOrgId(o.id);
                          setEditOrgName(o.name);
                          setEditOrgSlug(o.slug || "");
                        }}
                        className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        disabled={orgBusy}
                        onClick={() => handleDeleteOrg(o)}
                        className="rounded border border-rose-800/60 px-2 py-1 text-xs text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                      >
                        ลบ
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
            {orgs.length === 0 && (
              <li className="text-sm text-amber-400">ยังไม่มีบริษัทในระบบ</li>
            )}
          </ul>

          <form
            onSubmit={handleCreateOrg}
            className="mt-4 grid gap-2 border-t border-slate-800 pt-4 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                ชื่อบริษัทใหม่ *
              </label>
              <input
                required
                value={orgForm.name}
                onChange={(e) =>
                  setOrgForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="เช่น บริษัทก่อสร้าง ABC"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                slug (ไม่บังคับ)
              </label>
              <input
                value={orgForm.slug}
                onChange={(e) =>
                  setOrgForm((f) => ({ ...f, slug: e.target.value }))
                }
                placeholder="auto จากชื่อ"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={orgBusy}
                className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {orgBusy ? "..." : "เพิ่มบริษัท"}
              </button>
            </div>
          </form>
          {orgMsg && (
            <p
              className={`mt-2 text-sm ${
                orgMsg.includes("แล้ว") || orgMsg.includes("สำเร็จ")
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {orgMsg}
            </p>
          )}
        </section>

        {/* สร้างผู้ใช้ */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl shadow-black/20">
          <h2 className="text-sm font-semibold text-slate-200">
            เพิ่มสมาชิกใหม่
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            ต้องเลือกบริษัท — ระบบจะผูก{" "}
            <span className="text-slate-400">organization_members</span>{" "}
            อัตโนมัติ · รหัสผ่านดูย้อนหลังไม่ได้
          </p>

          {orgs.length === 0 && (
            <div className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
              ยังไม่มีองค์กรในระบบ — สร้างแถวในตาราง{" "}
              <code className="text-xs">organizations</code> ก่อน
            </div>
          )}

          <form
            onSubmit={handleCreate}
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs text-slate-400">อีเมล *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                รหัสผ่านเริ่มต้น *
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={form.password}
                onChange={(e) =>
                  setForm((f) => ({ ...f, password: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                ชื่อ–สกุล
              </label>
              <input
                type="text"
                value={form.full_name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, full_name: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                วันหมดอายุ
              </label>
              <input
                type="date"
                value={form.expiry_date}
                onChange={(e) =>
                  setForm((f) => ({ ...f, expiry_date: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                บริษัท / องค์กร *
              </label>
              <select
                required
                value={form.organization_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, organization_id: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              >
                <option value="" disabled>
                  เลือกบริษัท
                </option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {o.slug ? ` (${o.slug})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                บทบาทในบริษัท *
              </label>
              <select
                value={form.org_role}
                onChange={(e) =>
                  setForm((f) => ({ ...f, org_role: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              >
                {ORG_ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                บทบาทระบบ (แพลตฟอร์ม)
              </label>
              <select
                value={form.platform_role}
                onChange={(e) =>
                  setForm((f) => ({ ...f, platform_role: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
              >
                <option value="user">user</option>
                <option value="admin">admin (ทั้งระบบ)</option>
              </select>
            </div>
            <div className="flex items-end sm:col-span-2 lg:col-span-1">
              <button
                type="submit"
                disabled={creating || orgs.length === 0}
                className="w-full rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {creating ? "กำลังสร้าง..." : "สร้างผู้ใช้"}
              </button>
            </div>
          </form>
          {formMsg && (
            <p
              className={`mt-3 text-sm ${
                formMsg.includes("สำเร็จ") ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {formMsg}
            </p>
          )}
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-200">
            ผู้ใช้ทั้งหมด{" "}
            <span className="font-normal text-slate-500">
              ({filtered.length})
            </span>
          </h2>
          <input
            type="search"
            placeholder="ค้นหาอีเมล / ชื่อ / บริษัท / role"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-sky-500 sm:max-w-xs"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-900/50 bg-rose-950/40 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-slate-500">กำลังโหลด...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-slate-500">ไม่พบผู้ใช้</div>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">ชื่อ / อีเมล</th>
                    <th className="px-4 py-3 font-medium">สังกัดบริษัท</th>
                    <th className="px-4 py-3 font-medium">หมดอายุ</th>
                    <th className="px-4 py-3 font-medium">บทบาทระบบ</th>
                    <th className="px-4 py-3 font-medium">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filtered.map((u) => {
                    const expired = isExpired(u.expiry_date);
                    const memberships = u.memberships || [];
                    return (
                      <tr key={u.id} className="bg-slate-950/40">
                        <td className="px-4 py-3 align-top">
                          <input
                            value={u.full_name || ""}
                            onChange={(e) =>
                              patchUser(u.id, { full_name: e.target.value })
                            }
                            placeholder="ชื่อ"
                            className="mb-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-sm"
                          />
                          <div className="text-xs text-slate-500">
                            {u.email || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[220px]">
                          {memberships.length > 0 ? (
                            <ul className="space-y-1">
                              {memberships.map((m) => (
                                <li
                                  key={`${m.organization_id}-${m.role}`}
                                  className="flex flex-wrap items-center gap-1"
                                >
                                  <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs text-slate-200">
                                    {membershipLabel(m)}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busyId === u.id}
                                    title="ถอนสังกัด"
                                    onClick={() =>
                                      handleRemoveOrg(
                                        u,
                                        m.organization_id,
                                        m.organizations?.name || "บริษัท"
                                      )
                                    }
                                    className="rounded border border-rose-800/50 px-1.5 py-0.5 text-[10px] text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                                  >
                                    ถอน
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-xs text-amber-400/90">
                              ยังไม่มีสังกัด
                            </span>
                          )}
                          <div className="mt-2 flex flex-wrap gap-1">
                            <select
                              value={assignOrg[u.id] || orgs[0]?.id || ""}
                              onChange={(e) =>
                                setAssignOrg((s) => ({
                                  ...s,
                                  [u.id]: e.target.value,
                                }))
                              }
                              className="max-w-[140px] rounded border border-slate-700 bg-slate-900 px-1 py-1 text-xs"
                            >
                              {orgs.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={assignRole[u.id] || "member"}
                              onChange={(e) =>
                                setAssignRole((s) => ({
                                  ...s,
                                  [u.id]: e.target.value,
                                }))
                              }
                              className="rounded border border-slate-700 bg-slate-900 px-1 py-1 text-xs"
                            >
                              {ORG_ROLE_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busyId === u.id}
                              onClick={() => handleAssignOrg(u)}
                              className="rounded border border-sky-700/60 px-2 py-0.5 text-xs text-sky-400 hover:bg-sky-500/10 disabled:opacity-50"
                            >
                              ผูก org
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <input
                            type="date"
                            value={u.expiry_date || ""}
                            onChange={(e) =>
                              patchUser(u.id, { expiry_date: e.target.value })
                            }
                            className="w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-sm"
                          />
                          <div
                            className={`mt-1 text-xs ${
                              expired ? "text-rose-400" : "text-slate-500"
                            }`}
                          >
                            {expired ? "หมดอายุแล้ว" : formatDate(u.expiry_date)}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <select
                            value={u.role || "user"}
                            onChange={(e) =>
                              patchUser(u.id, { role: e.target.value })
                            }
                            className="w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-sm"
                          >
                            <option value="user">user</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              disabled={savingId === u.id}
                              onClick={() => handleSaveRow(u)}
                              className="rounded border border-slate-600 px-2 py-1 text-xs hover:bg-slate-800 disabled:opacity-50"
                            >
                              {savingId === u.id ? "..." : "บันทึก"}
                            </button>
                            <button
                              type="button"
                              disabled={busyEmail === u.email}
                              onClick={() => handleReset(u.email)}
                              className="rounded border border-amber-700/50 px-2 py-1 text-xs text-amber-400 hover:bg-amber-500/10 disabled:opacity-50"
                            >
                              {busyEmail === u.email ? "..." : "รีเซ็ตรหัส"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === u.id}
                              onClick={() => handleTempPassword(u)}
                              className="rounded border border-violet-700/50 px-2 py-1 text-xs text-violet-300 hover:bg-violet-500/10 disabled:opacity-50"
                            >
                              รหัสชั่วคราว
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {filtered.map((u) => {
                const memberships = u.memberships || [];
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3"
                  >
                    <div>
                      <input
                        value={u.full_name || ""}
                        onChange={(e) =>
                          patchUser(u.id, { full_name: e.target.value })
                        }
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm"
                        placeholder="ชื่อ"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        {u.email || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">สังกัด</p>
                      {memberships.length === 0 ? (
                        <p className="text-xs text-amber-400">ยังไม่มีสังกัด</p>
                      ) : (
                        <ul className="space-y-1">
                          {memberships.map((m) => (
                            <li
                              key={m.organization_id}
                              className="flex flex-wrap items-center gap-1 text-xs text-slate-300"
                            >
                              <span>{membershipLabel(m)}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveOrg(
                                    u,
                                    m.organization_id,
                                    m.organizations?.name || "บริษัท"
                                  )
                                }
                                className="rounded border border-rose-800/50 px-1 text-[10px] text-rose-400"
                              >
                                ถอน
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1">
                        <select
                          value={assignOrg[u.id] || orgs[0]?.id || ""}
                          onChange={(e) =>
                            setAssignOrg((s) => ({
                              ...s,
                              [u.id]: e.target.value,
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-1 py-1 text-xs"
                        >
                          {orgs.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={assignRole[u.id] || "member"}
                          onChange={(e) =>
                            setAssignRole((s) => ({
                              ...s,
                              [u.id]: e.target.value,
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-1 py-1 text-xs"
                        >
                          {ORG_ROLE_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAssignOrg(u)}
                          className="rounded border border-sky-700/60 px-2 py-0.5 text-xs text-sky-400"
                        >
                          ผูก org
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-slate-500">หมดอายุ</label>
                        <input
                          type="date"
                          value={u.expiry_date || ""}
                          onChange={(e) =>
                            patchUser(u.id, { expiry_date: e.target.value })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-500">
                          บทบาทระบบ
                        </label>
                        <select
                          value={u.role || "user"}
                          onChange={(e) =>
                            patchUser(u.id, { role: e.target.value })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveRow(u)}
                        className="rounded border border-slate-600 px-2 py-1 text-xs"
                      >
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReset(u.email)}
                        className="rounded border border-amber-700/50 px-2 py-1 text-xs text-amber-400"
                      >
                        รีเซ็ตรหัส
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTempPassword(u)}
                        className="rounded border border-violet-700/50 px-2 py-1 text-xs text-violet-300"
                      >
                        รหัสชั่วคราว
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
