"use client";

/**
 * วางที่: app/fleet/page.tsx
 * อย่าใส่ export const dynamic ถ้า nextConfig.cacheComponents
 */
import FleetClient from "@/components/fleet/FleetClient";

export default function FleetPage() {
  return <FleetClient />;
}
