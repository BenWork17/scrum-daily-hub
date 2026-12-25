import { prisma } from "@/lib/prisma";

export type Membership = { role: string } | null;

export const ROLE_PRODUCT_OWNER = "PRODUCT_OWNER";
export const ROLE_LEADER = "LEADER";
export const ROLE_DEVELOPER = "DEVELOPER";
export const SPRINT_ROLE_SM = "SCRUM_MASTER";
export const SPRINT_ROLE_QA = "QUALITY_OWNER";

export async function getMembership(userId: string, projectId: string): Promise<Membership> {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  return membership;
}

export async function getSprintRoles(sprintId: string, userId: string): Promise<string[]> {
  const rows = await prisma.sprintRoleAssignment.findMany({
    where: { sprintId, userId },
    select: { role: true },
  });
  return rows.map((r) => r.role);
}

export async function isProductOwner(userId: string, projectId: string): Promise<boolean> {
  const membership = await getMembership(userId, projectId);
  return membership?.role === ROLE_PRODUCT_OWNER;
}

/** Leader hoặc Product Owner được thêm/chuyển/rút ticket khỏi sprint đang chạy. */
export async function canManageSprintScope(userId: string, projectId: string): Promise<boolean> {
  const membership = await getMembership(userId, projectId);
  return membership?.role === ROLE_PRODUCT_OWNER || membership?.role === ROLE_LEADER;
}

/** SM, Leader hoặc PO được điều hành Daily / chốt ngày / chốt Retro. */
export async function canManageDaily(userId: string, projectId: string, sprintId: string): Promise<boolean> {
  const membership = await getMembership(userId, projectId);
  if (!membership) return false;
  if (membership.role === ROLE_PRODUCT_OWNER || membership.role === ROLE_LEADER) return true;
  const roles = await getSprintRoles(sprintId, userId);
  return roles.includes(SPRINT_ROLE_SM);
}

export async function canManageRetro(userId: string, projectId: string, sprintId: string): Promise<boolean> {
  return canManageDaily(userId, projectId, sprintId);
}
