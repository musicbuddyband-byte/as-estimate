"use client";

/**
 * วางทับ: app/page.tsx (หน้าแรก รายการโปรเจกต์)
 * เปลี่ยนจาก .eq("user_id") → โปรเจกต์ที่เข้าถึงได้ตาม project_members / org
 */
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loadUserFeatures,
  canCreateProject,
  bumpProjectCreateCount,
  isFeatureAllowed,
  type FeatureMap,
} from "@/lib/features";
import {
  fetchAccessibleProjects,
  ensureProjectAccessAfterCreate,
} from "@/lib/site-org-access";
import { isOrgMoneyAdmin } from "@/lib/site-crew";
import OrgPeopleAdmin from "@/components/org/OrgPeopleAdmin";
import OrgWageAdmin from "@/components/org/OrgWageAdmin";
import OrgPayrollFinance from "@/components/org/OrgPayrollFinance";
import {
  softDeleteProject,
  restoreProject,
  listSoftDeletedProjects,
  purgeExpiredDeletedProjects,
  remainingGraceMs,
  PROJECT_DELETE_GRACE_LABEL,
  type SoftDeletedProject,
} from "@/lib/site-project-delete";

type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  expiry_date: string | null;
  role: string;
};

type Project = {
  id: string;
  name: string;
  client_name: string | null;
  location: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
  organization_id?: string | null;
  access_role?: string;
  deleted_at?: string | null;
};

function formatUpdatedAt(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);

  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const yearAd = Number(parts.find((p) => p.type === "year")?.value ?? 0);
  const yearBe = yearAd > 0 ? yearAd + 543 : "";

  return `${day}/${month}/${yearBe}`;
}

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [feat, setFeat] = useState<FeatureMap>({});
  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { features } = await loadUserFeatures(user.id);
        setFeat(features);
      } catch {}
    })();
  }, []);
  const allowCreateProject = isFeatureAllowed(feat, "project_create");
  const featOk = (key: string) => isFeatureAllowed(feat, key);
  const [expired, setExpired] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [orgRole, setOrgRole] = useState<string | null>(null);
  const [trashProjects, setTrashProjects] = useState<SoftDeletedProject[]>([]);
  const [trashTick, setTrashTick] = useState(0);
  const [form, setForm] = useState({
    name: "",
    client_name: "",
    location: "",
    description: "",
  });

  /** โหลดโปรเจกต์ที่ user เข้าถึงได้ (ไม่ใช่แค่ที่ตัวเองสร้าง) */
  const loadProjects = async () => {
    try {
      const list = await fetchAccessibleProjects();
      // ดึง client_name / location / updated_at เพิ่มถ้า helper ยังไม่ครบ
      const ids = list.map((p) => p.id);
      if (!ids.length) {
        setProjects([]);
        return;
      }
      const supabase = createClient();
      const { data, error } = await supabase
        .from("projects")
        .select(
          "id, name, client_name, location, description, created_at, updated_at, organization_id, user_id, deleted_at"
        )
        .in("id", ids)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false });

      if (error) {
        // fallback ใช้ list จาก helper
        setProjects(
          list.map((p) => ({
            id: p.id,
            name: p.name,
            client_name: null,
            location: null,
            description: null,
            created_at: "",
            updated_at: "",
            organization_id: p.organization_id,
            access_role: p.access_role,
          }))
        );
        return;
      }

      const roleMap: Record<string, string | undefined> = {};
      for (const p of list) roleMap[p.id] = p.access_role;

      setProjects(
        (data || []).map((row) => {
          const r = row as Project;
          return { ...r, access_role: roleMap[r.id] };
        })
      );
    } catch (e) {
      console.error("loadProjects", e);
      setProjects([]);
    }
  };

  useEffect(() => {
    const supabase = createClient();

    const checkUserAndLoad = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        router.push("/login");
        return;
      }

      setUser(authUser);

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profileData) {
        setProfile(profileData);

        if (profileData.expiry_date) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const expiry = new Date(profileData.expiry_date);
          expiry.setHours(0, 0, 0, 0);

          if (expiry < today) {
            setExpired(true);
            await supabase.auth.signOut();
            setTimeout(() => router.push("/login"), 2000);
            return;
          }
        }
      }

      // องค์กรหลักของ user
      const { data: memberships } = await supabase
        .from("organization_members")
        .select("organization_id, role, created_at")
        .eq("user_id", authUser.id);

      if (memberships?.length) {
        const rank = (role: string) => {
          const r = (role || "").toLowerCase();
          if (r === "owner") return 0;
          if (r === "admin" || r === "admin บริษัท") return 1;
          return 2;
        };
        const sorted = [...memberships].sort((a, b) => {
          const d = rank(String(a.role)) - rank(String(b.role));
          if (d !== 0) return d;
          return (
            new Date(String(a.created_at || 0)).getTime() -
            new Date(String(b.created_at || 0)).getTime()
          );
        });
        setOrgId((sorted[0] as { organization_id: string }).organization_id);
        setOrgRole(String((sorted[0] as { role: string }).role || ""));
      }

      await loadProjects();
      setLoading(false);
    };

    void checkUserAndLoad();
  }, [router]);

  useEffect(() => {
    if (!user?.id) return;

    const reload = () => {
      void loadProjects();
    };

    window.addEventListener("focus", reload);
    const onVis = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [user?.id]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setFormLoading(true);
    const supabase = createClient();

    try {
      const { features } = await loadUserFeatures(user.id);
      const gate = await canCreateProject(user.id, features);
      if (!gate.ok) {
        alert(gate.message);
        return;
      }

      const { data: memberships, error: memErr } = await supabase
        .from("organization_members")
        .select("organization_id, role, created_at")
        .eq("user_id", user.id);

      if (memErr) {
        alert("โหลดข้อมูลบริษัทไม่สำเร็จ: " + memErr.message);
        return;
      }
      if (!memberships?.length) {
        alert("บัญชียังไม่ถูกผูกกับบริษัท — ติดต่อแอดมินก่อนสร้างโปรเจกต์");
        return;
      }

      const rank = (role: string) => {
        const r = (role || "").toLowerCase();
        if (r === "owner") return 0;
        if (r === "admin" || r === "admin บริษัท") return 1;
        return 2;
      };

      const sorted = [...memberships].sort((a, b) => {
        const d = rank(String(a.role)) - rank(String(b.role));
        if (d !== 0) return d;
        return (
          new Date(String(a.created_at || 0)).getTime() -
          new Date(String(b.created_at || 0)).getTime()
        );
      });

      const organizationId = sorted[0]?.organization_id as string | undefined;
      if (!organizationId) {
        alert("ไม่พบรหัสบริษัทของบัญชีนี้");
        return;
      }

      const payload = {
        user_id: user.id,
        organization_id: organizationId,
        name: form.name.trim(),
        client_name: form.client_name || null,
        location: form.location || null,
        description: form.description || null,
      };

      const { data, error } = await supabase
        .from("projects")
        .insert(payload)
        .select("id, organization_id, name")
        .single();

      if (error) {
        alert("สร้างโปรเจกต์ไม่สำเร็จ: " + error.message);
        return;
      }

      if (!data?.organization_id) {
        alert(
          "สร้างแล้วแต่ organization_id ว่าง — น่าจะถูก RLS/trigger บล็อกการเขียนคอลัมน์นี้"
        );
      }

      // กระจายสิทธิ์ให้สมาชิกบริษัท (trigger + fallback ในแอป)
      if (data?.id) {
        try {
          await ensureProjectAccessAfterCreate({
            projectId: data.id,
            organizationId: data.organization_id || organizationId,
            ownerUserId: user.id,
          });
        } catch (err) {
          console.warn("ensureProjectAccessAfterCreate", err);
        }
      }

      await bumpProjectCreateCount(user.id);
      setForm({ name: "", client_name: "", location: "", description: "" });
      setShowForm(false);
      await loadProjects();
      if (data?.id) router.push(`/projects/${data.id}`);
    } finally {
      setFormLoading(false);
    }
  };

  const loadTrash = async () => {
    if (!orgId || !canSync) {
      setTrashProjects([]);
      return;
    }
    try {
      const list = await listSoftDeletedProjects(orgId);
      setTrashProjects(list);
    } catch (e) {
      console.warn("loadTrash", e);
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (!canSync) {
      alert("เฉพาะ Owner / Admin บริษัท เท่านั้นที่ลบโปรเจกต์ได้");
      return;
    }
    if (
      !confirm(
        `ย้าย「${name}」เข้าถังขยะ?\n\nกู้คืนได้ภายใน ${PROJECT_DELETE_GRACE_LABEL} หลังจากนั้นระบบจะลบข้อมูลโปรเจกต์นี้ทั้งหมดถาวร`
      )
    )
      return;
    try {
      await softDeleteProject(id);
      await loadProjects();
      await loadTrash();
      alert(
        `ย้ายเข้าถังขยะแล้ว — กู้คืนได้ ${PROJECT_DELETE_GRACE_LABEL} (ช่วงทดสอบ)`
      );
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  };

  const handleRestoreProject = async (id: string, name: string) => {
    try {
      await restoreProject(id);
      await loadProjects();
      await loadTrash();
      alert(`กู้คืน「${name}」แล้ว`);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "กู้คืนไม่สำเร็จ");
      await loadTrash();
    }
  };

  const openProject = async (id: string) => {
    const supabase = createClient();
    const now = new Date().toISOString();

    const { error } = await supabase
      .from("projects")
      .update({ updated_at: now })
      .eq("id", id);

    if (error) {
      console.error("อัปเดต updated_at ไม่สำเร็จ:", error);
    } else {
      setProjects((prev) =>
        prev
          .map((p) => (p.id === id ? { ...p, updated_at: now } : p))
          .sort(
            (a, b) =>
              new Date(b.updated_at).getTime() -
              new Date(a.updated_at).getTime()
          )
      );
    }

    router.push(`/projects/${id}`);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    const sales =
      process.env.NEXT_PUBLIC_SALES_URL || "https://scc-web-one.vercel.app";
    window.location.href = sales;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.client_name || "").toLowerCase().includes(q) ||
        (p.location || "").toLowerCase().includes(q)
    );
  }, [projects, query]);

  const canSync = isOrgMoneyAdmin(orgRole);

  useEffect(() => {
    if (!orgId || !canSync) return;
    void loadTrash();
    const id = window.setInterval(() => {
      setTrashTick((n) => n + 1);
      void (async () => {
        const r = await purgeExpiredDeletedProjects(orgId);
        if (r.purged.length) {
          await loadTrash();
          await loadProjects();
        } else {
          await loadTrash();
        }
      })();
    }, 2000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, canSync]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-pulse rounded-full border-2 border-sky-500/40 border-t-sky-400" />
          <p className="text-sm text-slate-400">กำลังตรวจสอบสิทธิ์...</p>
        </div>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-3xl border border-red-500/30 bg-slate-900 p-6 text-center shadow-2xl">
          <p className="text-lg font-semibold text-red-300">บัญชีหมดอายุแล้ว</p>
          <p className="mt-2 text-sm text-slate-400">
            กรุณาติดต่อผู้ดูแลระบบเพื่อต่ออายุ
          </p>
        </div>
      </div>
    );
  }

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "ผู้ใช้งาน";

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#070b14] text-slate-100">
      {/* ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.12),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(139,92,246,0.10),_transparent_45%),radial-gradient(ellipse_at_bottom_left,_rgba(16,185,129,0.06),_transparent_40%)]" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.04) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#070b14]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 text-[11px] font-bold tracking-wide text-white shadow-lg shadow-sky-500/25 ring-1 ring-white/20">
              SCC
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-white sm:text-[15px]">
                Smart Cost Code
              </h1>
              <p className="text-[10px] text-slate-500">
                Workspace · ถอดปริมาณ · BOQ · คุมไซต์
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 sm:flex">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-[10px] font-semibold text-white">
                {(displayName || "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="text-right leading-tight">
                <div className="text-xs font-medium text-slate-200">
                  {displayName}
                </div>
                {profile?.expiry_date && (
                  <div className="text-[10px] text-slate-500">
                    ถึง {profile.expiry_date}
                  </div>
                )}
              </div>
            </div>

            {profile?.role === "admin" && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-full border-white/10 bg-white/[0.03] text-xs text-slate-300 hover:bg-white/10 hover:text-white"
                onClick={() => router.push("/admin")}
              >
                แอดมิน
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-white/10 bg-white/[0.03] text-xs text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => {
                const sales =
                  process.env.NEXT_PUBLIC_SALES_URL ||
                  "https://scc-web-one.vercel.app";
                window.location.href = `${sales.replace(/\/$/, "")}/account`;
              }}
            >
              โปรไฟล์
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-white/10 bg-white/[0.03] text-xs text-slate-400 hover:bg-rose-500/10 hover:text-rose-200 hover:border-rose-500/30"
              onClick={() => void handleLogout()}
            >
              ออก
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 pb-16">
        {/* Hero / Workspace */}
        <section className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-gradient-to-br from-slate-900/90 via-[#0c1220] to-indigo-950/40 p-5 shadow-2xl shadow-black/40 sm:p-7">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-violet-500/12 blur-3xl" />
          <div className="pointer-events-none absolute right-1/4 top-1/2 h-32 w-32 rounded-full bg-emerald-500/10 blur-3xl" />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
                Workspace
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-[1.75rem]">
                สวัสดี, {displayName}
              </h2>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-400">
                โปรเจกต์และทีมของบริษัทในที่เดียว — เข้างาน ติดตามงาน
                ดูภาพรวมการเงินและไซต์
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-slate-300">
                  <span className="font-semibold text-white">{projects.length}</span>
                  โปรเจกต์
                </span>
                {orgRole && (
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-slate-400">
                    บทบาท: {orgRole}
                  </span>
                )}
              </div>
            </div>

            {/* Quick actions as app tiles */}
            <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-3 lg:grid-cols-5 lg:max-w-xl">
              {[
                {
                  label: "ลำดับใช้งาน",
                  hint: "Workflow เริ่มต้น",
                  href: "/guide",
                  tone: "from-cyan-500/20 to-blue-600/10 border-cyan-500/25 hover:border-cyan-400/40 text-cyan-100",
                },
                {
                  label: "ภาพรวมบริษัท",
                  hint: "ประชุมบอร์ด",
                  href: "/org-overview",
                  tone: "from-amber-500/20 to-orange-600/10 border-amber-500/25 hover:border-amber-400/40 text-amber-100",
                },
                {
                  label: "งานของฉัน",
                  hint: "To-do / ส่งงาน",
                  href: "/my-tasks",
                  tone: "from-violet-500/20 to-fuchsia-600/10 border-violet-500/25 hover:border-violet-400/40 text-violet-100",
                },
                {
                  label: "การเดินทาง",
                  hint: "รถ · GPS · ส่งของ",
                  href: "/fleet",
                  tone: "from-orange-500/20 to-rose-600/10 border-orange-500/25 hover:border-orange-400/40 text-orange-100",
                },
                {
                  label: "เข้างานวันนี้",
                  hint: "ลงเวลา · ลา",
                  href: "/attendance",
                  tone: "from-emerald-500/20 to-teal-600/10 border-emerald-500/25 hover:border-emerald-400/40 text-emerald-100",
                },
                {
                  label: showForm ? "ปิดฟอร์ม" : "สร้างโปรเจกต์",
                  hint: "เพิ่มไซต์ใหม่",
                  onClick: () => { if (!allowCreateProject) { alert('แพ็กเกจยังไม่เปิด: สร้างโปรเจกต์'); return; } setShowForm(!showForm); },
                  tone: "from-sky-500/20 to-cyan-600/10 border-sky-500/25 hover:border-sky-400/40 text-sky-100",
                },
              ].map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() =>
                    a.href
                      ? (() => {
                          const map: Record<string, string> = {
                            "/org-overview": "org_overview",
                            "/attendance": "attendance",
                            "/my-tasks": "my_tasks",
                            "/fleet": "fleet_ops",
                            "/guide": "workflow_guide",
                          };
                          const k = map[a.href as string];
                          if (k && !featOk(k)) {
                            alert("แพ็กเกจยังไม่เปิดฟีเจอร์นี้");
                            return;
                          }
                          router.push(a.href as string);
                        })()
                      : a.onClick?.()
                  }
                  className={`group rounded-2xl border bg-gradient-to-br p-3 text-left transition hover:-translate-y-0.5 hover:shadow-lg ${a.tone}`}
                >
                  <div className="text-xs font-semibold tracking-tight">
                    {a.label}
                  </div>
                  <div className="mt-0.5 text-[10px] opacity-70">{a.hint}</div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Admin panels */}
        {canSync && orgId && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                จัดการบริษัท
              </span>
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            </div>
            <OrgPeopleAdmin organizationId={orgId} />
            <OrgPayrollFinance organizationId={orgId} isAdmin={canSync} />
            <OrgWageAdmin organizationId={orgId} isAdmin={canSync} />
          </div>
        )}

        {showForm && (
          <section className="overflow-hidden rounded-[1.5rem] border border-sky-500/20 bg-gradient-to-br from-sky-500/10 via-slate-900/80 to-slate-950/90 p-5 shadow-xl shadow-sky-950/20 backdrop-blur-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-400/90">
                  New project
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  สร้างโปรเจกต์ใหม่
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  กรอกชื่อโครงการ แล้วเริ่มถอดปริมาณได้ทันที
                </p>
              </div>
            </div>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-[11px] text-slate-400">
                    ชื่อโปรเจกต์ *
                  </Label>
                  <Input
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="เช่น บ้านพักอาศัย 3 ชั้น"
                    className="h-10 rounded-xl border-white/10 bg-black/30 text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/40"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-slate-400">ชื่อลูกค้า</Label>
                  <Input
                    value={form.client_name}
                    onChange={(e) =>
                      setForm({ ...form, client_name: e.target.value })
                    }
                    placeholder="ชื่อเจ้าของโครงการ"
                    className="h-10 rounded-xl border-white/10 bg-black/30 text-slate-100 placeholder:text-slate-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-slate-400">สถานที่</Label>
                  <Input
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                    placeholder="จังหวัด / ที่อยู่"
                    className="h-10 rounded-xl border-white/10 bg-black/30 text-slate-100 placeholder:text-slate-600"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-[11px] text-slate-400">
                    รายละเอียดเพิ่มเติม
                  </Label>
                  <Input
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="หมายเหตุ (ถ้ามี)"
                    className="h-10 rounded-xl border-white/10 bg-black/30 text-slate-100 placeholder:text-slate-600"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={formLoading}
                  className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 px-5 shadow-lg shadow-sky-500/20 hover:from-sky-400 hover:to-cyan-400"
                >
                  {formLoading ? "กำลังสร้าง..." : "สร้างและเปิดโปรเจกต์"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full border-white/10 bg-transparent text-slate-300 hover:bg-white/5"
                  onClick={() => setShowForm(false)}
                >
                  ยกเลิก
                </Button>
              </div>
            </form>
          </section>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                โปรเจกต์ที่เข้าถึงได้
              </h3>
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] tabular-nums text-slate-400">
                {filtered.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              เรียงตามอัปเดตล่าสุด · คลิกการ์ดเพื่อเปิด
            </p>
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อ · ลูกค้า · สถานที่"
            className="h-10 max-w-xs rounded-full border-white/10 bg-white/[0.04] px-4 text-sm text-slate-100 placeholder:text-slate-600 focus-visible:ring-sky-500/30"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-[1.5rem] border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lg text-slate-500">
              ⌘
            </div>
            <p className="text-sm text-slate-400">
              {projects.length === 0
                ? "ยังไม่มีโปรเจกต์ที่เข้าถึงได้ — ให้แอดมินเปิดสิทธิ์ใน「จัดการสมาชิกบริษัท」"
                : "ไม่พบโปรเจกต์ที่ตรงกับคำค้น"}
            </p>
            {projects.length === 0 && (
              <Button
                className="mt-4 rounded-full bg-sky-600 hover:bg-sky-500"
                onClick={() => { if (!allowCreateProject) { alert('แพ็กเกจยังไม่เปิด: สร้างโปรเจกต์'); return; } setShowForm(true); }}
              >
                + สร้างโปรเจกต์แรก
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project, idx) => {
              const accents = [
                "from-sky-500/25 via-cyan-500/5 to-transparent group-hover:border-sky-400/35",
                "from-violet-500/25 via-fuchsia-500/5 to-transparent group-hover:border-violet-400/35",
                "from-emerald-500/25 via-teal-500/5 to-transparent group-hover:border-emerald-400/35",
                "from-amber-500/25 via-orange-500/5 to-transparent group-hover:border-amber-400/35",
              ];
              const accent = accents[idx % accents.length];
              return (
                <div
                  key={project.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void openProject(project.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void openProject(project.id);
                    }
                  }}
                  className={`group relative cursor-pointer overflow-hidden rounded-[1.35rem] border border-white/[0.08] bg-gradient-to-br ${accent} bg-slate-900/50 p-4 text-left shadow-lg shadow-black/20 backdrop-blur-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/30`}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-60" />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="line-clamp-1 text-[15px] font-semibold tracking-tight text-white">
                          {project.name}
                        </p>
                        <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                          {project.client_name || "ไม่ระบุลูกค้า"}
                          {project.location ? ` · ${project.location}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] text-slate-300 transition group-hover:bg-white/10 group-hover:text-white">
                        เปิด
                      </span>
                    </div>
                    {project.description && (
                      <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                        {project.description}
                      </p>
                    )}
                    {project.access_role && (
                      <span className="mt-2.5 inline-flex rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[10px] text-slate-500">
                        {project.access_role}
                      </span>
                    )}

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                      <p className="text-[10px] text-slate-600">
                        อัปเดต{" "}
                        {formatUpdatedAt(
                          project.updated_at || project.created_at
                        )}
                      </p>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          className="h-8 rounded-full bg-white/10 px-3 text-xs text-white hover:bg-white/20"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openProject(project.id);
                          }}
                        >
                          เปิด
                        </Button>
                        {canSync && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-full border-white/10 bg-transparent px-2.5 text-xs text-slate-500 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteProject(project.id, project.name);
                          }}
                        >
                          ลบ
                        </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}


        {canSync && trashProjects.length > 0 && (
          <div className="mt-8 rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-rose-200">
                  ถังขยะโปรเจกต์
                </p>
                <p className="text-[10px] text-slate-500">
                  กู้คืนได้ภายใน {PROJECT_DELETE_GRACE_LABEL} · หมดเวลาแล้วระบบลบถาวร
                  (ทดสอบใช้ช่วงสั้น)
                </p>
              </div>
              <span className="text-[10px] text-slate-600">{trashTick >= 0 ? "" : ""}{trashProjects.length} รายการ</span>
            </div>
            <ul className="space-y-2">
              {trashProjects.map((tp) => {
                const left = remainingGraceMs(tp.deleted_at);
                const sec = Math.ceil(left / 1000);
                return (
                  <li
                    key={tp.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm text-white">{tp.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {left > 0
                          ? `เหลือเวลากู้คืน ~${sec} วินาที`
                          : "หมดเวลากู้คืน — กำลังลบถาวร..."}
                      </p>
                    </div>
                    {left > 0 ? (
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() =>
                          void handleRestoreProject(tp.id, tp.name)
                        }
                      >
                        กู้คืน
                      </Button>
                    ) : (
                      <span className="text-[10px] text-rose-400">ลบถาวร</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <p className="pt-4 text-center text-[11px] text-slate-600">
          Smart Cost Code · ประมาณราคา · คุมไซต์ · การเงิน
        </p>
      </main>
    </div>
  );
}
