import crypto from "node:crypto";
export { formatMentorDailySummary } from "@/lib/domain/daily-summary";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateParam(value?: string | null): value is string {
  if (!value || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getShareSecret(): string {
  return (
    process.env.SHARE_SECRET ||
    process.env.DATABASE_URL ||
    "scrum-daily-hub-local-share-secret"
  );
}

export function createDailyShareToken(projectId: string): string {
  return crypto
    .createHmac("sha256", getShareSecret())
    .update(`daily-share:${projectId}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyDailyShareToken(projectId: string, token?: string | null): boolean {
  if (!projectId || !token) return false;
  const expected = createDailyShareToken(projectId);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
