import { Suspense } from "react";
import ArchWallsClient from "../ArchFloorCeilingClient";

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <p className="text-slate-500">กำลังโหลด...</p>
    </div>
  );
}

export default function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <PageInner params={params} />
    </Suspense>
  );
}

async function PageInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  return <ArchWallsClient projectId={projectId} />;
}