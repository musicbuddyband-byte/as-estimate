import type { MetadataRoute } from "next";

/**
 * วางที่: app/manifest.ts
 * ไอคอนวางที่: public/icons/...
 *
 * เมื่อผู้ใช้ "เพิ่มไปยังหน้าจอหลัก" บนมือถือ
 * ระบบจะใช้ไอคอนจาก manifest นี้
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Smart Cost Code",
    short_name: "SCC",
    description: "ระบบมาตรฐาน · บริหารงานก่อสร้างอัจฉริยะ",
    start_url: "/",
    display: "standalone",
    background_color: "#0B0F1A",
    theme_color: "#0B0F1A",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
