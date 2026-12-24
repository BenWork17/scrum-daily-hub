import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const PROJECT_COOKIE = "scrum_project";
export const PROJECT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export type UserProject = { id: string; name: string };

/** Các dự án người dùng đang là thành viên. */
export async function getUserProjects(userId: string): Promise<UserProject[]> {
  const rows = await prisma.projectMember.findMany({
    where: { userId },
    include: { project: { select: { id: true, name: true } } },
  });
  return rows
    .map((row) => ({ id: row.projectId, name: row.project.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

/** Dự án đang chọn (cookie), nếu không hợp lệ thì lấy dự án đầu tiên của người dùng. */
export async function getSelectedProjectId(userId: string): Promise<string | null> {
  const projects = await getUserProjects(userId);
  if (projects.length === 0) return null;
  const store = await cookies();
  const selected = store.get(PROJECT_COOKIE)?.value;
  return projects.find((project) => project.id === selected)?.id ?? projects[0].id;
}
