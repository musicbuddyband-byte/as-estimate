export const instant = false;

import { Suspense } from "react";
import ElectricalClient from "./electrical-client";

function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950">
      <p className="text-slate-400">กำลังโหลดงานไฟฟ้า...</p>
    </div>
  );
}

export default async function ElectricalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <ElectricalClient projectId={id} />
    </Suspense>
  );
}
