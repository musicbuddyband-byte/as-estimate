import { NextResponse } from "next/server";
import { readFile, readdir } from "fs/promises";
import path from "path";

/** GET /api/templates/org-master */
export async function GET() {
  try {
    const cwd = process.cwd();
    // path ตายตัว ลดปัญหา turbopack trace ทั้งโปรเจกต์
    const templatesDir = path.join(cwd, "public", "templates");
    const publicDir = path.join(cwd, "public");

    const candidates = [
      path.join(templatesDir, "scc-org-master-template.xlsx"),
      path.join(publicDir, "scc-org-master-template.xlsx"),
    ];

    const tried: { path: string; ok: boolean; error?: string }[] = [];

    for (const filePath of candidates) {
      try {
        const buf = await readFile(/* turbopackIgnore: true */ filePath);
        if (buf.byteLength < 50) {
          tried.push({ path: filePath, ok: false, error: "file too small" });
          continue;
        }
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition":
              'attachment; filename="scc-org-master-template.xlsx"',
            "Cache-Control": "no-store",
          },
        });
      } catch (e) {
        tried.push({
          path: filePath,
          ok: false,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    let templatesList: string[] = [];
    try {
      templatesList = await readdir(/* turbopackIgnore: true */ templatesDir);
    } catch {
      templatesList = ["(ไม่มีหรืออ่าน templates ไม่ได้)"];
    }

    return NextResponse.json(
      {
        error: "template_not_found",
        tried,
        templates_folder: templatesList,
        hint: "วางไฟล์ที่ public/templates/scc-org-master-template.xlsx",
      },
      { status: 404 }
    );
  } catch (e) {
    return NextResponse.json(
      {
        error: "template_route_error",
        message: e instanceof Error ? e.message : String(e),
      },
      { status: 500 }
    );
  }
}