export type WorkSchedule = {
  workStart: string;
  lunchStart: string;
  lunchEnd: string;
  workEnd: string;
};

export const DEFAULT_SCHEDULE: WorkSchedule = {
  workStart: "08:30",
  lunchStart: "12:00",
  lunchEnd: "13:30",
  workEnd: "17:30",
};

export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** YYYY-MM-DD theo múi giờ làm việc của nhóm (mặc định Asia/Ho_Chi_Minh, UTC+7). */
export function formatDateInAppTz(date: Date, timeZone: string = APP_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Mốc 00:00 của ngày YYYY-MM-DD theo múi giờ làm việc của nhóm (dạng Date UTC). */
export function startOfDateInAppTz(dateStr: string, timeZone: string = APP_TIMEZONE): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const localAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  const offset = localAsUtc - guess;
  return new Date(guess - offset);
}

/** HH:mm theo múi giờ làm việc của nhóm (mặc định Asia/Ho_Chi_Minh, UTC+7). */
export function formatTimeInAppTz(date: Date, timeZone: string = APP_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return `${pad2(h)}:${pad2(m)}`;
}

/** YYYY-MM-DD theo giờ máy chủ (múi giờ của nhóm). */
export function formatDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Đọc YYYY-MM-DD thành Date lúc 00:00 giờ địa phương. */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

/** 0 = Chủ nhật, 1 = Thứ Hai, ... */
export function weekdayOf(dateStr: string): number {
  return parseDate(dateStr).getDay();
}

export function isWorkingDay(dateStr: string, holidays: Set<string>): boolean {
  const weekday = weekdayOf(dateStr);
  return weekday !== 0 && weekday !== 6 && !holidays.has(dateStr);
}

export function previousWorkingDay(dateStr: string, holidays: Set<string>): string {
  let cursor = addDays(dateStr, -1);
  for (let i = 0; i < 120; i++) {
    if (isWorkingDay(cursor, holidays)) return cursor;
    cursor = addDays(cursor, -1);
  }
  return cursor;
}

export function nextWorkingDay(dateStr: string, holidays: Set<string>): string {
  let cursor = addDays(dateStr, 1);
  for (let i = 0; i < 120; i++) {
    if (isWorkingDay(cursor, holidays)) return cursor;
    cursor = addDays(cursor, 1);
  }
  return cursor;
}

/** Ngày làm việc hiện tại (theo múi giờ nhóm): nếu hôm nay là cuối tuần/ngày lễ thì lùi về ngày làm việc trước. */
export function currentWorkDate(now: Date, holidays: Set<string>): string {
  const today = formatDateInAppTz(now);
  return isWorkingDay(today, holidays) ? today : previousWorkingDay(today, holidays);
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToLabel(totalMinutes: number): string {
  const minutes = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${pad2(m)}`;
}

function atMinutes(dateStr: string, minutes: number): Date {
  const d = parseDate(dateStr);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

function intervalsForDay(dateStr: string, schedule: WorkSchedule): Array<[Date, Date]> {
  return [
    [atMinutes(dateStr, toMinutes(schedule.workStart)), atMinutes(dateStr, toMinutes(schedule.lunchStart))],
    [atMinutes(dateStr, toMinutes(schedule.lunchEnd)), atMinutes(dateStr, toMinutes(schedule.workEnd))],
  ];
}

/** Số phút làm việc thực tế trong khoảng [start, end], bỏ cuối tuần, ngày lễ, giờ nghỉ trưa. */
export function workingMinutesBetween(
  start: Date,
  end: Date,
  holidays: Set<string>,
  schedule: WorkSchedule = DEFAULT_SCHEDULE,
): number {
  if (end.getTime() <= start.getTime()) return 0;
  let total = 0;
  let cursor = parseDate(formatDate(start));
  const lastDay = formatDate(end);
  for (let guard = 0; guard < 2000; guard++) {
    const ds = formatDate(cursor);
    if (ds > lastDay) break;
    if (isWorkingDay(ds, holidays)) {
      for (const [s, e] of intervalsForDay(ds, schedule)) {
        const lo = s.getTime() > start.getTime() ? s : start;
        const hi = e.getTime() < end.getTime() ? e : end;
        if (hi.getTime() > lo.getTime()) total += (hi.getTime() - lo.getTime()) / 60000;
      }
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }
  return Math.floor(total);
}

/** Lùi `minutes` phút làm việc kể từ mốc `end` (dùng cho seed và tính SLA). */
export function subtractWorkingMinutes(
  end: Date,
  minutes: number,
  holidays: Set<string>,
  schedule: WorkSchedule = DEFAULT_SCHEDULE,
): Date {
  if (minutes <= 0) return new Date(end);
  let remaining = minutes;
  let cursor = new Date(end);
  for (let guard = 0; guard < 2000 && remaining > 0; guard++) {
    const ds = formatDate(cursor);
    if (isWorkingDay(ds, holidays)) {
      const intervals = intervalsForDay(ds, schedule);
      for (let i = intervals.length - 1; i >= 0; i--) {
        const [s, e] = intervals[i];
        const upper = cursor.getTime() < e.getTime() ? cursor : e;
        if (upper.getTime() > s.getTime()) {
          const available = (upper.getTime() - s.getTime()) / 60000;
          if (available >= remaining) {
            return new Date(upper.getTime() - remaining * 60000);
          }
          remaining -= available;
        }
      }
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1, 23, 59, 59, 999);
  }
  return cursor;
}

const WEEKDAYS_VI = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export function weekdayLabelVi(dateStr: string): string {
  return WEEKDAYS_VI[weekdayOf(dateStr)];
}

export function dateLabelVi(dateStr: string): string {
  const d = parseDate(dateStr);
  return `${weekdayLabelVi(dateStr)}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function dayNumberInSprint(sprintStart: string, dateStr: string): number {
  const start = parseDate(sprintStart).getTime();
  const current = parseDate(dateStr).getTime();
  return Math.floor((current - start) / 86400000) + 1;
}

export function scheduleOf(project: {
  workStart: string;
  lunchStart: string;
  lunchEnd: string;
  workEnd: string;
}): WorkSchedule {
  return {
    workStart: project.workStart,
    lunchStart: project.lunchStart,
    lunchEnd: project.lunchEnd,
    workEnd: project.workEnd,
  };
}
