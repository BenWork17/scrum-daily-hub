import { NextResponse } from "next/server";
import { apiError, getApiUser, unauthorized } from "@/lib/api";
import { importExcelWorkbook } from "@/lib/excel/importer";
import { isExcelKind, MAX_UPLOAD_BYTES } from "@/lib/excel/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getApiUser();
    if (!user) return unauthorized();

    const formData = await request.formData();
    const kind = String(formData.get("kind") ?? "");
    const projectId = String(formData.get("projectId") ?? "");
    const modeRaw = String(formData.get("mode") ?? "preview");
    const file = formData.get("file");

    if (!isExcelKind(kind)) {
      return NextResponse.json({ error: "Loại mẫu Excel không hợp lệ." }, { status: 400 });
    }
    if (!projectId) {
      return NextResponse.json({ error: "Thiếu mã dự án." }, { status: 400 });
    }
    if (modeRaw !== "preview" && modeRaw !== "commit") {
      return NextResponse.json({ error: "Chế độ nhập không hợp lệ." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Vui lòng chọn file Excel (.xlsx)." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json({ error: "Chỉ hỗ trợ định dạng .xlsx." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File rỗng hoặc vượt quá giới hạn 2 MB." },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await importExcelWorkbook({
      kind,
      projectId,
      actorId: user.id,
      buffer: Buffer.from(arrayBuffer),
      mode: modeRaw,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
