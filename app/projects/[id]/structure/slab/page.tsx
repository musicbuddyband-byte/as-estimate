export const instant = false;

import { Suspense } from "react";
import BoqClient from "./slab-client";
import SlabClient from "./slab-client";

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <p className="text-slate-500">กำลังโหลด...</p>
    </div>
  );
}

export default async function SlabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <SlabClient projectId={id} />
    </Suspense>
  );
}