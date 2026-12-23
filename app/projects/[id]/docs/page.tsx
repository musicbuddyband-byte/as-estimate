export const instant = false;

import { Suspense } from "react";
import ProjectDocsClient from "@/components/docs/ProjectDocsClient";

function Loading() {
  return (
    <div className="p-6 text-sm text-slate-400">กำลังโหลดเอกสารโครงการ...</div>
  );
}

export default async function ProjectDocsPage({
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
    <Suspense fallback={<Loading />}>
      <ProjectDocsClient projectId={projectId} />
    </Suspense>
  );
}
