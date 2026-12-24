import { unauthorized, apiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getReportData, reportToMarkdown } from "@/lib/domain/reports";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const context = await getWorkspaceContext(user.id);
    if (!context) return unauthorized();
    const data = await getReportData(context.project.id, context.sprint.id, context.today);
    const markdown = reportToMarkdown(data);
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="bao-cao-${context.sprint.name.replace(/\s+/g, "-").toLowerCase()}.md"`,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
