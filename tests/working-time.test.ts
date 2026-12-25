import { describe, expect, it } from "vitest";
import {
  currentWorkDate,
  formatDateInAppTz,
  formatTimeInAppTz,
  parseDate,
  previousWorkingDay,
  subtractWorkingMinutes,
  workingMinutesBetween,
} from "@/lib/working-time";

function at(dateStr: string, hhmm: string): Date {
  const date = parseDate(dateStr);
  const [h, m] = hhmm.split(":").map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}

const NO_HOLIDAYS = new Set<string>();

describe("working-time", () => {
  it("bỏ giờ nghỉ trưa khi tính số phút làm việc", () => {
    expect(
      workingMinutesBetween(at("2026-01-05", "09:00"), at("2026-01-05", "15:00"), NO_HOLIDAYS),
    ).toBe(270);
  });

  it("tính đúng qua đêm và cuối tuần", () => {
    // Thứ Sáu 16:30 → Thứ Hai 09:30 = 60 phút chiều thứ Sáu + 60 phút sáng thứ Hai
    expect(
      workingMinutesBetween(at("2026-01-02", "16:30"), at("2026-01-05", "09:30"), NO_HOLIDAYS),
    ).toBe(120);
  });

  it("bỏ qua ngày lễ", () => {
    const holidays = new Set(["2027-01-01"]);
    expect(
      workingMinutesBetween(at("2026-12-31", "16:30"), at("2027-01-04", "09:30"), holidays),
    ).toBe(120);
  });

  it("previousWorkingDay nhảy qua cuối tuần và ngày lễ", () => {
    expect(previousWorkingDay("2027-01-04", new Set(["2027-01-01"]))).toBe("2026-12-31");
  });

  it("currentWorkDate lùi về ngày làm việc trước nếu hôm nay là cuối tuần", () => {
    expect(currentWorkDate(at("2026-01-03", "09:00"), NO_HOLIDAYS)).toBe("2026-01-02");
  });

  it("subtractWorkingMinutes là phép lùi đúng theo giờ làm việc", () => {
    const end = at("2026-01-06", "16:00");
    const start = subtractWorkingMinutes(end, 290, NO_HOLIDAYS);
    expect(workingMinutesBetween(start, end, NO_HOLIDAYS)).toBe(290);
  });

  it("formatTimeInAppTz và formatDateInAppTz luôn hiển thị đúng giờ Việt Nam (UTC+7)", () => {
    // 03:55 UTC = 10:55 giờ Việt Nam (cùng ngày)
    expect(formatTimeInAppTz(new Date("2026-12-25T03:55:00Z"))).toBe("10:55");
    // 17:30 UTC ngày 24/12 = 00:30 ngày 25/12 giờ Việt Nam
    expect(formatDateInAppTz(new Date("2026-12-24T17:30:00Z"))).toBe("2026-12-25");
    expect(formatTimeInAppTz(new Date("2026-12-24T17:30:00Z"))).toBe("00:30");
  });
});
