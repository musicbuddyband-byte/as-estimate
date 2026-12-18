"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ARCH_NAV } from "./arch-types";

type Props = {
  projectId: string;
  /** base path เช่น /projects/[id]/arch */
  basePath?: string;
};

export default function ArchHubClient({
  projectId,
  basePath,
}: Props) {
  const router = useRouter();
  const base = basePath || `/projects/${projectId}/arch`;
  const [projectName, setProjectName] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }
      const { data: project } = await supabase
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .single();
      if (project?.name) setProjectName(project.name);

      // นับ element หมวด arch ตาม sub ใน metadata ถ้ามี
      const { data: els } = await supabase
        .from("project_structure_elements")
        .select("id, name, category")
        .eq("project_id", projectId)
        .eq("category", "arch");

      // ถ้ายังไม่มีตารางย่อย ใช้จำนวนรวม
      setCounts({
        all: (els || []).length,
      });
    })();
  }, [projectId, router]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-lg font-semibold text-white">
              หมวดงานสถาปัตยกรรม
            </h1>
            <p className="text-xs text-slate-400">
              {projectName || "โปรเจกต์"} · ถอดปริมาณ · ส่งเข้า BOQ
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}`}>กลับโปรเจกต์</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <Card className="border-slate-700 bg-slate-900">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-white">แนวการทำงาน</CardTitle>
            <CardDescription className="text-slate-400">
              ประตู–หน้าต่าง เป็นต้นทางช่องเปิด → ผนังหักพื้นที่อัตโนมัติ · พื้น/ฝ้า/บันได
              ดึงจากโครงสร้างได้หรือกรอกเอง · สรุปส่ง BOQ หมวด arch
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            โมดูลที่บันทึกแล้ว (elements category=arch): {counts.all ?? 0}
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARCH_NAV.map((item) => (
            <Link key={item.key} href={`${base}/${item.href}`}>
              <Card className="h-full border-slate-700 bg-slate-900 transition hover:border-sky-600/50 hover:bg-slate-800/80">
                <CardHeader>
                  <CardTitle className="text-base text-sky-300">
                    {item.title}
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    {item.desc}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>

        <Card className="border-slate-700 bg-slate-900">
          <CardHeader>
            <CardTitle className="text-sm text-slate-300">ลำดับที่แนะนำ</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-400">
              <li>กรอกประตู · หน้าต่าง (กำหนดชั้น + โซน)</li>
              <li>กรอกผนัง ใช้โซนเดียวกัน → ระบบหักช่องเปิด</li>
              <li>พื้น & ฝ้า / บันได — ดึงจากโครงสร้างหรือกรอก</li>
              <li>งานตกแต่ง</li>
              <li>ตรวจสรุปในแต่ละหน้า แล้วดูรวมที่ BOQ</li>
            </ol>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
