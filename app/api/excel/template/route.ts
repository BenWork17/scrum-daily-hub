import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { generateExcelTemplate } from "@/lib/excel/templates";
import { isExcelKind } from "@/lib/excel/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    const projectId = searchParams.get("projectId");

    if (!isExcelKind(kind)) {
      return NextResponse.json({ error: "Loại mẫu Excel không hợp lệ." }, { status: 400 });
    }
    if (!projectId) {
      return NextResponse.json({ error: "Thiếu mã dự án." }, { status: 400 });
    }

    const { buffer, filename } = await generateExcelTemplate(kind, projectId, user.id);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
