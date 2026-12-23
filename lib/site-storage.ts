/**
 * อัปโหลดรูปเข้า Supabase Storage (bucket: site-photos)
 * วางที่: lib/site-storage.ts
 */
import { createClient } from "@/lib/supabase";

export const SITE_PHOTOS_BUCKET = "site-photos";

function safeName(name: string) {
  return name
    .replace(/[^\w.\-ก-๙]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
}

/**
 * อัปโหลดไฟล์รูป → ได้ public URL
 * path: {projectId}/{folder}/{timestamp}-{filename}
 */
export async function uploadSitePhoto(opts: {
  projectId: string;
  file: File;
  folder?: string; // evidence | events | missions | general
}): Promise<{ url: string; path: string }> {
  const supabase = createClient();
  const folder = opts.folder || "general";
  const ext =
    opts.file.name.split(".").pop()?.toLowerCase() ||
    (opts.file.type.split("/")[1] || "jpg");
  const stamp = Date.now();
  const path = `${opts.projectId}/${folder}/${stamp}-${safeName(
    opts.file.name || `photo.${ext}`
  )}`;

  const { error } = await supabase.storage
    .from(SITE_PHOTOS_BUCKET)
    .upload(path, opts.file, {
      cacheControl: "3600",
      upsert: false,
      contentType: opts.file.type || `image/${ext}`,
    });

  if (error) {
    // fallback ข้อความชัดถ้ายังไม่มี bucket
    throw new Error(
      error.message.includes("Bucket not found")
        ? "ยังไม่มี bucket site-photos — รัน sql/phase-site-04-crew.sql ก่อน"
        : error.message
    );
  }

  const { data } = supabase.storage
    .from(SITE_PHOTOS_BUCKET)
    .getPublicUrl(path);

  const url = data?.publicUrl;
  if (!url) throw new Error("ได้ path แล้ว แต่สร้าง public URL ไม่สำเร็จ");
  return { url, path };
}

/** ลบไฟล์จาก storage ตาม public URL (best-effort) */
export async function removeSitePhotoByUrl(publicUrl: string): Promise<void> {
  if (!publicUrl || !publicUrl.includes(SITE_PHOTOS_BUCKET)) return;
  try {
    const u = new URL(publicUrl);
    const marker = `/${SITE_PHOTOS_BUCKET}/`;
    const idx = u.pathname.indexOf(marker);
    if (idx < 0) return;
    const path = decodeURIComponent(u.pathname.slice(idx + marker.length));
    const supabase = createClient();
    await supabase.storage.from(SITE_PHOTOS_BUCKET).remove([path]);
  } catch {
    /* ignore */
  }
}
