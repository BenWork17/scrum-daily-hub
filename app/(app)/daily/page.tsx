import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DailyBoard } from "@/components/DailyBoard";
import { requireUser } from "@/lib/auth";
import { getDailyBoardData } from "@/lib/domain/daily-data";
import { getWorkspaceContext } from "@/lib/domain/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily hôm nay",
};

export default async function DailyPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireUser();
  const context = await getWorkspaceContext(user.id);
  if (!context) redirect("/projects");

  const { date } = await searchParams;

  try {
    const data = await getDailyBoardData(context, date);
    return (
      <div className="screen is-active">
        <DailyBoard data={data} />
      </div>
    );
  } catch (error) {
    console.error(error);
    return (
      <div className="screen is-active">
        <div className="panel">
          <h2 style={{ fontSize: 14, fontWeight: 600 }}>Chưa mở được Daily</h2>
          <p className="form-hint" style={{ marginTop: 6 }}>
            Kiểm tra kết nối cơ sở dữ liệu hoặc chạy lại <code>npm run db:reset</code>.
          </p>
        </div>
      </div>
    );
  }
}
