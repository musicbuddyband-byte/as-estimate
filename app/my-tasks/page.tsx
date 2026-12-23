/**
 * วางที่: app/my-tasks/page.tsx
 */
export const instant = false;

import { Suspense } from "react";
import MyTasksClient from "@/components/my-tasks/MyTasksClient";

function Loading() {
  return (
    <div className="p-6 text-sm text-slate-400">กำลังโหลดงานของฉัน...</div>
  );
}

export default function MyTasksPage() {
  return (
    <Suspense fallback={<Loading />}>
      <MyTasksClient />
    </Suspense>
  );
}
