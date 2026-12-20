import { NextResponse } from "next/server";
import { readFile, readdir } from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/templates/org-master */
export async function GET() {
  try {
    const cwd = process.cwd();

    const candidates = [
      path.join(cwd, "public", "templates", "scc-org-master-template.xlsx"),
      path.join(cwd, "public", "scc-org-master-template.xlsx"),
      path.join(cwd, "public", "templates", "scc-org-master-template.XLSX"),
    ];

    const tried: { path: string; ok: boolean; error?: string }[] = [];

    for (const filePath of candidates) {
      try {
        const buf = await readFile(filePath);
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

    let publicList: string[] = [];
    let templatesList: string[] = [];
    try {
      publicList = await readdir(path.join(cwd, "public"));
    } catch {
      publicList = ["(อ่าน public ไม่ได้)"];
    }
    try {
      templatesList = await readdir(path.join(cwd, "public", "templates"));
    } catch {
      templatesList = ["(ไม่มีหรืออ่าน templates ไม่ได้)"];
    }

    return NextResponse.json(
      {
        error: "template_not_found",
        cwd,
        tried,
        public_folder: publicList,
        templates_folder: templatesList,
        hint: "วางไฟล์ที่ public/templates/scc-org-master-template.xlsx (ชื่อตัวพิมพ์เล็ก)",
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