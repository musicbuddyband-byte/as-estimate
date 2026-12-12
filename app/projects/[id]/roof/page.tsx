import { Suspense } from "react";
import RoofClient from "./roof-client";

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <p className="text-slate-500">กำลังโหลดงานหลังคา...</p>
    </div>
  );
}

export default function RoofPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <RoofPageInner params={params} />
    </Suspense>
  );
}

async function RoofPageInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  return <RoofClient projectId={projectId} />;
}