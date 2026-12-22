"use client";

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
} from "@/lib/features";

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
  const [expired, setExpired] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState({
    name: "",
    client_name: "",
    location: "",
    description: "",
  });

  const loadProjects = async (userId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (!error) {
      setProjects(data || []);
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

      await loadProjects(authUser.id);
      setLoading(false);
    };

    void checkUserAndLoad();
  }, [router]);

  useEffect(() => {
    if (!user?.id) return;

    const reload = () => {
      void loadProjects(user.id);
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

      console.log("memberships", memberships, memErr);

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
        if (r === "admin") return 1;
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
      console.log("organizationId to insert", organizationId);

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
      console.log("insert payload", payload);

      const { data, error } = await supabase
        .from("projects")
        .insert(payload)
        .select("id, organization_id, name")
        .single();

      console.log("insert result", data, error);

      if (error) {
        alert("สร้างโปรเจกต์ไม่สำเร็จ: " + error.message);
        return;
      }

      if (!data?.organization_id) {
        alert(
          "สร้างแล้วแต่ organization_id ว่าง — น่าจะถูก RLS/trigger บล็อกการเขียนคอลัมน์นี้"
        );
      }

      await bumpProjectCreateCount(user.id);
      setForm({ name: "", client_name: "", location: "", description: "" });
      setShowForm(false);
      await loadProjects(user.id);
      if (data?.id) router.push(`/projects/${data.id}`);
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteProject = async (id: string, name: string) => {
    if (!confirm(`ต้องการลบโปรเจกต์ "${name}" จริงหรือไม่?`)) return;

    const supabase = createClient();
    const { error } = await supabase.from("projects").delete().eq("id", id);

    if (error) {
      alert("ลบไม่สำเร็จ: " + error.message);
    } else if (user) {
      await loadProjects(user.id);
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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/60 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-700 text-xs font-bold tracking-wide text-white shadow-lg shadow-sky-900/40">
              SCC
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-white sm:text-base">
                Smart Cost Code
              </h1>
              <p className="text-[10px] text-slate-500">
                ถอดปริมาณ · ประมาณราคา · BOQ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium text-slate-200">
                {displayName}
              </div>
              {profile?.expiry_date && (
                <div className="text-[11px] text-slate-500">
                  ใช้ได้ถึง {profile.expiry_date}
                </div>
              )}
            </div>

            {profile?.role === "admin" && (
              <Button
                variant="outline"
                size="sm"
                className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                onClick={() => router.push("/admin")}
              >
                แอดมิน
              </Button>
            )}
                  
            <Button
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
              onClick={() => {
                const sales =
                  process.env.NEXT_PUBLIC_SALES_URL ||
                  "https://scc-web-one.vercel.app";
                window.location.href = `${sales.replace(/\/$/, "")}/account`;
              }}
            >
              โปรไฟล์ของฉัน
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
              onClick={() => void handleLogout()}
            >
              ออกจากระบบ
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-6 shadow-2xl shadow-black/30">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl" />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400/90">
                Workspace
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                สวัสดี, {displayName}
              </h2>
              <p className="mt-1.5 max-w-lg text-sm text-slate-400">
                เลือกโปรเจกต์เพื่อถอดปริมาณ หรือสร้างงานใหม่ —
                ข้อมูลไหลเข้า BOQ อัตโนมัติ
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  {projects.length} โปรเจกต์
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1 text-[11px] text-slate-400">
                  Structure · Arch · MEP
                </span>
              </div>
            </div>
            <Button
              onClick={() => setShowForm(!showForm)}
              className="shrink-0 bg-sky-600 shadow-lg shadow-sky-900/30 hover:bg-sky-500"
            >
              {showForm ? "ปิดฟอร์ม" : "+ สร้างโปรเจกต์ใหม่"}
            </Button>
          </div>
        </section>

        {/* Create form */}
        {showForm && (
          <section className="overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-xl">
            <p className="text-sm font-semibold text-white">สร้างโปรเจกต์ใหม่</p>
            <p className="mt-0.5 text-xs text-slate-500">
              กรอกชื่อโครงการ แล้วเริ่มถอดปริมาณได้ทันที
            </p>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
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
                    className="border-slate-700 bg-slate-950 text-slate-100"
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
                    className="border-slate-700 bg-slate-950 text-slate-100"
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
                    className="border-slate-700 bg-slate-950 text-slate-100"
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
                    className="border-slate-700 bg-slate-950 text-slate-100"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={formLoading}
                  className="bg-sky-600 hover:bg-sky-500"
                >
                  {formLoading ? "กำลังสร้าง..." : "สร้างและเปิดโปรเจกต์"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-slate-700 bg-slate-950 text-slate-300"
                  onClick={() => setShowForm(false)}
                >
                  ยกเลิก
                </Button>
              </div>
            </form>
          </section>
        )}

        {/* Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">โปรเจกต์ของฉัน</h3>
            <p className="text-[11px] text-slate-500">
              เรียงตามอัปเดตล่าสุด · คลิกการ์ดเพื่อเปิด
            </p>
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อ · ลูกค้า · สถานที่"
            className="h-9 max-w-xs border-slate-700 bg-slate-900 text-sm text-slate-100 placeholder:text-slate-600"
          />
        </div>

        {/* Project grid */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-700/80 bg-slate-900/40 px-6 py-16 text-center">
            <p className="text-sm text-slate-400">
              {projects.length === 0
                ? "ยังไม่มีโปรเจกต์"
                : "ไม่พบโปรเจกต์ที่ตรงกับคำค้น"}
            </p>
            {projects.length === 0 && (
              <Button
                className="mt-4 bg-sky-600 hover:bg-sky-500"
                onClick={() => setShowForm(true)}
              >
                + สร้างโปรเจกต์แรก
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project) => (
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
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 text-left shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:border-sky-500/30 hover:bg-slate-900 hover:shadow-xl"
              >
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-sky-500/10 blur-2xl transition group-hover:bg-sky-500/20" />

                <div className="relative">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-1 text-base font-semibold text-white">
                      {project.name}
                    </p>
                    <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                      เปิด →
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                    {project.client_name || "ไม่ระบุลูกค้า"}
                    {project.location ? ` · ${project.location}` : ""}
                  </p>
                  {project.description && (
                    <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">
                      {project.description}
                    </p>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <p className="text-[10px] text-slate-600">
                      อัปเดต{" "}
                      {formatUpdatedAt(
                        project.updated_at || project.created_at
                      )}
                    </p>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        className="h-8 bg-sky-600 px-3 text-xs hover:bg-sky-500"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openProject(project.id);
                        }}
                      >
                        เปิด
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 border-slate-700 bg-slate-950 px-2.5 text-xs text-red-400 hover:bg-red-950/40 hover:text-red-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteProject(project.id, project.name);
                        }}
                      >
                        ลบ
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="pb-8 text-center text-[11px] text-slate-600">
          Smart Cost Code (SCC) · ประมาณราคามืออาชีพสำหรับงานก่อสร้าง
        </p>
      </main>
    </div>
  );
}
