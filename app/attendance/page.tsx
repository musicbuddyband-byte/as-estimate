export const instant = false;

import { Suspense } from "react";
import AttendanceClient from "@/components/attendance/AttendanceClient";

function Loading() {
  return (
    <div className="p-6 text-sm text-slate-400">กำลังโหลดหน้าเข้างาน...</div>
  );
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ qr?: string }>;
}) {
  const sp = await searchParams;
  const token = sp?.qr || "";

  return (
    <Suspense fallback={<Loading />}>
      <AttendanceClient initialQrToken={token || undefined} />
    </Suspense>
  );
}
