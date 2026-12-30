"use client";

import FeatureGate from "@/components/FeatureGate";

/**
 * วางที่: components/org/OrgPeopleAdmin.tsx
 * เลือกสมาชิกจากอีเมลที่ลงทะเบียน → ดึงชื่ออัตโนมัติ
 * แอดมินตั้ง: บทบาทบริษัท / ตำแหน่งงาน / ค่าแรง / สถานะ / สิทธิ์โปรเจกต์
 */
import { useCallback, useEffect, useState } from "react";
import {
  fetchOrgRegisteredMembers,
  saveMemberWorkProfile,
  grantPersonProjectAccess,
  revokePersonProjectAccess,
  fetchOrgProjectsWithPersonAccess,
  fetchOrgMemberFeatures,
  upsertOrgMemberFeature,
  applyOrgFeatureTemplate,
  ORG_FEATURE_TOGGLES,
  ORG_ROLE_LABEL,
  type OrgRegisteredMember,
  type OrgRole,
  type OrgMemberFeatureRow,
} from "@/lib/site-org-people";

const ORG_ROLES: OrgRole[] = ["owner", "admin", "member", "viewer"];

function OrgPeopleAdminInner({
  organizationId,
}: {
  organizationId: string;
}) {
  const [members, setMembers] = useState<OrgRegisteredMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [projects, setProjects] = useState<
    { id: string; name: string; hasAccess: boolean }[]
  >([]);

  const [orgRole, setOrgRole] = useState<OrgRole>("member");
  const [roleLabel, setRoleLabel] = useState("พนักงาน");
  const [dailyWage, setDailyWage] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [orgFeats, setOrgFeats] = useState<
    Record<string, OrgMemberFeatureRow>
  >({});
  const [featBusy, setFeatBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchOrgRegisteredMembers(organizationId);
      setMembers(list);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "โหลดสมาชิกไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = members.find((m) => m.userId === selectedUserId) || null;

  useEffect(() => {
    if (!selected) {
      setProjects([]);
      return;
    }
    const roleRaw = String(selected.orgRole || "member").toLowerCase();
    setOrgRole(
      (ORG_ROLES.includes(roleRaw as OrgRole) ? roleRaw : "member") as OrgRole
    );
    setRoleLabel(selected.roleLabel || "พนักงาน");
    setDailyWage(String(selected.dailyWage || 0));
    setIsActive(selected.isActive);

    if (!selected.personId) {
      setProjects([]);
      return;
    }
    void fetchOrgProjectsWithPersonAccess(organizationId, selected.personId)
      .then(setProjects)
      .catch((e: unknown) =>
        setMsg(e instanceof Error ? e.message : "โหลดโปรเจกต์ไม่สำเร็จ")
      );
  }, [selected, organizationId]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setMsg("");
    try {
      const person = await saveMemberWorkProfile({
        organizationId,
        userId: selected.userId,
        email: selected.email,
        fullName: selected.fullName,
        dailyWage: Number(dailyWage) || 0,
        roleLabel,
        isActive,
        orgRole,
      });
      setMsg(
        `บันทึก「${selected.fullName}」แล้ว · ${ORG_ROLE_LABEL[orgRole]} · ค่าแรง ${Number(dailyWage).toLocaleString("th-TH")}`
      );
      await load();
      setSelectedUserId(selected.userId);
      const list = await fetchOrgProjectsWithPersonAccess(
        organizationId,
        person.id
      );
      setProjects(list);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const ensurePersonThen = async (
    fn: (personId: string) => Promise<void>
  ) => {
    if (!selected) return;
    let personId = selected.personId;
    if (!personId) {
      const person = await saveMemberWorkProfile({
        organizationId,
        userId: selected.userId,
        email: selected.email,
        fullName: selected.fullName,
        dailyWage: Number(dailyWage) || 0,
        roleLabel,
        isActive,
        orgRole,
      });
      personId = person.id;
      await load();
    }
    await fn(personId);
    const list = await fetchOrgProjectsWithPersonAccess(
      organizationId,
      personId
    );
    setProjects(list);
  };

  const toggleProject = async (projectId: string, _hasAccessFromUi: boolean) => {
    if (!selected) return;
    try {
      // บันทึกโปรไฟล์ให้มี personId ก่อน แล้วอ่านสถานะจริงจาก DB (กัน state ค้างตอนติ๊กซ้ำ)
      let personId = selected.personId;
      if (!personId) {
        const person = await saveMemberWorkProfile({
          organizationId,
          userId: selected.userId,
          email: selected.email,
          fullName: selected.fullName,
          dailyWage: Number(dailyWage) || 0,
          roleLabel,
          isActive,
          orgRole,
        });
        personId = person.id;
        await load();
      }

      const fresh = await fetchOrgProjectsWithPersonAccess(
        organizationId,
        personId
      );
      const currentlyOn = !!fresh.find((p) => p.id === projectId)?.hasAccess;

      if (currentlyOn) {
        await revokePersonProjectAccess({ personId, projectId });
        setMsg("ปิดสิทธิ์โปรเจกต์แล้ว");
      } else {
        await grantPersonProjectAccess({ personId, projectId });
        setMsg("เปิดสิทธิ์โปรเจกต์ + ใส่ในทีมไซต์แล้ว");
      }

      const list = await fetchOrgProjectsWithPersonAccess(
        organizationId,
        personId
      );
      setProjects(list);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "อัปเดตสิทธิ์ไม่สำเร็จ");
    }
  };

  const input =
    "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30";
  const select =
    "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30";


  const toggleOrgFeature = async (key: string, field: "enabled" | "can_edit") => {
    if (!selected) return;
    const cur = orgFeats[key] || {
      feature_key: key,
      enabled: true,
      can_edit: true,
    };
    const next = {
      ...cur,
      [field]: field === "enabled" ? !cur.enabled : !cur.can_edit,
    };
    // ถ้าปิด enabled → can_edit บังคับ false ใน UI
    if (field === "enabled" && !next.enabled) next.can_edit = false;
    setOrgFeats((m) => ({ ...m, [key]: next }));
    try {
      setFeatBusy(true);
      await upsertOrgMemberFeature({
        organizationId,
        userId: selected.userId,
        featureKey: key,
        enabled: next.enabled,
        canEdit: next.can_edit,
      });
      setMsg(
        `${next.enabled ? "เปิด" : "ปิด"}「${
          ORG_FEATURE_TOGGLES.find((x) => x.key === key)?.label || key
        }」แล้ว`
      );
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "บันทึกสิทธิ์ไม่สำเร็จ");
      // rollback
      void fetchOrgMemberFeatures(organizationId, selected.userId).then(
        setOrgFeats
      );
    } finally {
      setFeatBusy(false);
    }
  };

  const applyTemplate = async (
    template: "viewer" | "foreman" | "accountant" | "full"
  ) => {
    if (!selected) return;
    try {
      setFeatBusy(true);
      await applyOrgFeatureTemplate({
        organizationId,
        userId: selected.userId,
        template,
      });
      const m = await fetchOrgMemberFeatures(organizationId, selected.userId);
      setOrgFeats(m);
      setMsg(`ใช้เทมเพลต「${template}」แล้ว`);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "ใช้เทมเพลตไม่สำเร็จ");
    } finally {
      setFeatBusy(false);
    }
  };


  return (
    <div className="relative overflow-hidden rounded-[1.5rem] border border-white/[0.08] bg-gradient-to-br from-slate-900/90 via-[#0c1220]/95 to-slate-950/90 p-5 shadow-xl shadow-black/25 backdrop-blur-sm space-y-4">
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-sky-500/10 blur-3xl" />
      <div className="relative">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sky-400/90">
          Team
        </p>
        <h3 className="mt-0.5 text-sm font-semibold text-white">
          จัดการสมาชิกบริษัท
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          เลือกจากอีเมลที่ลงทะเบียน → ชื่อดึงอัตโนมัติ · ตั้งบทบาท / ตำแหน่ง /
          ค่าแรง / โปรเจกต์ที่เข้าได้ / สิทธิ์ฟีเจอร์ในบริษัท
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
          {msg}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">กำลังโหลดสมาชิก...</p>
      ) : members.length === 0 ? (
        <p className="text-xs text-slate-500">
          ยังไม่มีสมาชิกใน organization_members — ให้สมัคร/เชิญเข้าบริษัทก่อน
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            <label className="text-[11px] text-slate-400">
              1) เลือกสมาชิก (อีเมล)
            </label>
            <select
              className={select}
              value={selectedUserId || ""}
              onChange={(e) => setSelectedUserId(e.target.value || null)}
            >
              <option value="">— เลือกอีเมล —</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.email || m.userId.slice(0, 8)} · {m.fullName}
                  {m.orgRole ? ` (${m.orgRole})` : ""}
                </option>
              ))}
            </select>

            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-white/10 bg-black/20 p-2">
              {members.map((m) => (
                <li key={m.userId}>
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(m.userId)}
                    className={`w-full rounded-xl px-2.5 py-2 text-left text-xs transition ${
                      selectedUserId === m.userId
                        ? "bg-sky-500/20 text-sky-100 ring-1 ring-sky-500/30"
                        : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-medium">
                      {m.email || "(ไม่มีอีเมล)"}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {m.fullName} ·{" "}
                      {ORG_ROLE_LABEL[m.orgRole as OrgRole] || m.orgRole}
                      {m.personId ? "" : " · ยังไม่ตั้งค่าแรง"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            {!selected ? (
              <p className="text-xs text-slate-500">
                เลือกสมาชิกจากรายการหรือดรอปดาวน์
              </p>
            ) : (
              <>
                <div>
                  <div className="text-[10px] text-slate-500">ชื่อจากระบบ</div>
                  <div className="text-sm font-medium text-white">
                    {selected.fullName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selected.email || "—"}
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[10px] text-slate-500">
                      บทบาทในบริษัท
                    </label>
                    <select
                      className={select}
                      value={orgRole}
                      onChange={(e) => setOrgRole(e.target.value as OrgRole)}
                    >
                      {ORG_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ORG_ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">
                      ตำแหน่งงาน (หน้างาน)
                    </label>
                    <input
                      className={input}
                      value={roleLabel}
                      onChange={(e) => setRoleLabel(e.target.value)}
                      placeholder="เช่น ช่างเหล็ก / โฟร์แมน"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">
                      ค่าแรง / วัน (บาท)
                    </label>
                    <input
                      className={input}
                      value={dailyWage}
                      onChange={(e) => setDailyWage(e.target.value)}
                      inputMode="decimal"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">สถานะ</label>
                    <select
                      className={select}
                      value={isActive ? "active" : "inactive"}
                      onChange={(e) =>
                        setIsActive(e.target.value === "active")
                      }
                    >
                      <option value="active">ใช้งาน</option>
                      <option value="inactive">ปิดใช้งาน</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  className="w-full rounded-lg bg-sky-600 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40"
                  onClick={() => void handleSave()}
                >
                  {saving ? "กำลังบันทึก..." : "บันทึกบทบาท / ค่าแรง / สถานะ"}
                </button>

                <div className="border-t border-slate-800 pt-2">
                  <div className="text-[11px] text-slate-400 mb-1">
                    เปิดสิทธิ์โปรเจกต์ (ติ๊กเฉพาะที่ต้องการ)
                  </div>
                  <ul className="max-h-36 space-y-1 overflow-y-auto">
                    {projects.length === 0 && selected.personId && (
                      <li className="text-[10px] text-slate-600">
                        ไม่มีโปรเจกต์ในบริษัท
                      </li>
                    )}
                    {projects.length === 0 && !selected.personId && (
                      <li className="text-[10px] text-slate-500">
                        กดบันทึกด้านบนก่อน แล้วค่อยเปิดสิทธิ์โปรเจกต์
                      </li>
                    )}
                    {projects.map((pr) => (
                      <li key={pr.id}>
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pr.hasAccess}
                            onChange={() =>
                              void toggleProject(pr.id, pr.hasAccess)
                            }
                          />
                          {pr.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="text-[11px] text-slate-400">
                    สิทธิ์ฟีเจอร์ในบริษัท (แยกจากแพ็กเกจระบบ)
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    ปิด = พนักงานใช้โมดูลนั้นไม่ได้ · 「แก้ไข」= บันทึก/ลบได้
                    (ปิดแล้วเหลือดูอย่างเดียวถ้ายังเปิดโมดูล)
                    · ไม่ทับสิทธิ์แพ็กเกจที่แอดมินแพลตฟอร์มปิดไว้
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["viewer", "Viewer ดูอย่างเดียว"],
                        ["foreman", "โฟร์แมน"],
                        ["accountant", "บัญชี"],
                        ["full", "เต็มสิทธิ์"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={featBusy}
                        className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10 disabled:opacity-40"
                        onClick={() => void applyTemplate(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-2">
                    {ORG_FEATURE_TOGGLES.map((f) => {
                      const row = orgFeats[f.key] || {
                        feature_key: f.key,
                        enabled: true,
                        can_edit: true,
                      };
                      return (
                        <li
                          key={f.key}
                          className="flex flex-wrap items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-white/5"
                        >
                          <span className="min-w-0 flex-1 text-[11px] text-slate-200">
                            <span className="text-[9px] text-slate-500 mr-1">
                              {f.group}
                            </span>
                            {f.label}
                          </span>
                          <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              disabled={featBusy}
                              onChange={() =>
                                void toggleOrgFeature(f.key, "enabled")
                              }
                            />
                            ใช้ได้
                          </label>
                          <label
                            className={`flex items-center gap-1 text-[10px] cursor-pointer ${
                              row.enabled
                                ? "text-slate-400"
                                : "text-slate-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={row.enabled && row.can_edit}
                              disabled={featBusy || !row.enabled}
                              onChange={() =>
                                void toggleOrgFeature(f.key, "can_edit")
                              }
                            />
                            แก้ไข
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


export default function OrgPeopleAdmin(props: any) {
  return (
    <FeatureGate featureKey="org_people" title="ไม่มีสิทธิ์จัดการส่วนนี้">
      <OrgPeopleAdminInner {...props} />
    </FeatureGate>
  );
}
