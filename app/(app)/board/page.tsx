import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BoardView } from "@/components/BoardView";
import { requireUser } from "@/lib/auth";
import { getBoardData } from "@/lib/domain/board-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sprint Board",
};

export default async function BoardPage() {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");
  const data = await getBoardData(context);

  return (
    <div className="screen is-active">
      <BoardView data={data} />
    </div>
  );
}
