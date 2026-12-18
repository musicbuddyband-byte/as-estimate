export const instant = false;

import { Suspense } from "react";
import SanitaryClient from "./sanitary-client";
function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950">
      <p className="text-slate-400">กำลังโหลดสุขาภิบาล...</p>
    </div>
  );
}

export default async function SanitaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <SanitaryClient projectId={id} />
    </Suspense>
  );
}
