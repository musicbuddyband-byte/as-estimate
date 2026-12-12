import { Suspense } from "react";
import { StairClient } from "./StairClient";

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <p className="text-slate-500">กำลังโหลด...</p>
    </div>
  );
}

export default function StairPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <StairPageInner params={params} />
    </Suspense>
  );
}

async function StairPageInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  return <StairClient projectId={projectId} />;
}