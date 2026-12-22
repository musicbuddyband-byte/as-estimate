export const instant = false;

import { Suspense } from "react";
import ProjectFinanceClient from "@/components/progress/ProjectProgressClient";

function Loading() {
  return (
    <div className="p-6 text-sm text-slate-400">กำลังโหลดข้อมูลหน้างาน...</div>
  );
}

export default async function ProjectFinancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;

  if (!projectId) {
    return (
      <div className="p-6 text-sm text-slate-400">ไม่พบรหัสโปรเจกต์</div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <Suspense fallback={<Loading />}>
        <ProjectFinanceClient projectId={projectId} />
      </Suspense>
    </div>
  );
}
