export const instant = false;

import { Suspense } from "react";
import SiteOpsClient from "@/components/site/SiteOpsClient";

function Loading() {
  return (
    <div className="p-6 text-sm text-slate-400">กำลังโหลดคุมไซต์...</div>
  );
}

export default async function SiteOpsPage({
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
        <SiteOpsClient projectId={projectId} />
      </Suspense>
    </div>
  );
}
