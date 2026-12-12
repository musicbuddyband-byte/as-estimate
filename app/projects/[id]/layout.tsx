import { Suspense } from "react";
import AppSidebar from "@/components/AppSidebar";

function SidebarFallback() {
  return (
    <div className="hidden w-64 shrink-0 border-r bg-white lg:block">
      <div className="p-4 text-sm text-slate-400">กำลังโหลดเมนู...</div>
    </div>
  );
}

export default function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Suspense fallback={<SidebarFallback />}>
        <ProjectSidebar params={params} />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

async function ProjectSidebar({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AppSidebar projectId={id} projectName="" />;
}