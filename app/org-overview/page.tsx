/**
 * วางที่: app/org-overview/page.tsx
 */
export const instant = false;

import { Suspense } from "react";
import OrgOverviewClient from "@/components/org/OrgOverviewClient";

export default function OrgOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-400">กำลังโหลดภาพรวมบริษัท...</div>
      }
    >
      <OrgOverviewClient />
    </Suspense>
  );
}
