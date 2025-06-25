import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getYesterdayRangeUTC,
  formatTimeUTC,
  formatDateUTC,
} from "@/lib/utils";

describe("UTC Date Utilities", () => {
  beforeEach(() => {
    // Mock Date.now() to a fixed point in time for consistent testing
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-01-16T12:00:00Z")); // Tuesday, Jan 16, 2024 at noon UTC
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("getYesterdayRangeUTC", () => {
    it("should return yesterday's date range in UTC", () => {
      const { start, end } = getYesterdayRangeUTC();

      // Yesterday should be Jan 15, 2024
      expect(start.toISOString()).toBe("2024-01-15T00:00:00.000Z");
      expect(end.toISOString()).toBe("2024-01-15T23:59:59.999Z");
    });

    it("should handle month boundaries correctly", () => {
      // Set to first day of month
      vi.setSystemTime(new Date("2024-02-01T12:00:00Z"));

      const { start, end } = getYesterdayRangeUTC();

      // Yesterday should be last day of previous month
      expect(start.toISOString()).toBe("2024-01-31T00:00:00.000Z");
      expect(end.toISOString()).toBe("2024-01-31T23:59:59.999Z");
    });

    it("should handle year boundaries correctly", () => {
      // Set to first day of year
      vi.setSystemTime(new Date("2024-01-01T12:00:00Z"));

      const { start, end } = getYesterdayRangeUTC();

      // Yesterday should be last day of previous year
      expect(start.toISOString()).toBe("2023-12-31T00:00:00.000Z");
      expect(end.toISOString()).toBe("2023-12-31T23:59:59.999Z");
    });

    it("should be consistent regardless of server timezone", () => {
      // This test verifies that the function works the same regardless of
      // the server's local timezone by using UTC calculations
      const { start: start1, end: end1 } = getYesterdayRangeUTC();

      // Even if we were in a different timezone, the UTC calculation should be the same
      expect(start1.getUTCFullYear()).toBe(2024);
      expect(start1.getUTCMonth()).toBe(0); // January (0-indexed)
      expect(start1.getUTCDate()).toBe(15);
      expect(start1.getUTCHours()).toBe(0);
      expect(start1.getUTCMinutes()).toBe(0);
      expect(start1.getUTCSeconds()).toBe(0);
      expect(start1.getUTCMilliseconds()).toBe(0);

      expect(end1.getUTCFullYear()).toBe(2024);
      expect(end1.getUTCMonth()).toBe(0); // January (0-indexed)
      expect(end1.getUTCDate()).toBe(15);
      expect(end1.getUTCHours()).toBe(23);
      expect(end1.getUTCMinutes()).toBe(59);
      expect(end1.getUTCSeconds()).toBe(59);
      expect(end1.getUTCMilliseconds()).toBe(999);
    });
  });

  describe("formatTimeUTC", () => {
    it("should format time with UTC timezone indicator", () => {
      const timestamp = "2024-01-15T14:30:00Z";
      const formatted = formatTimeUTC(timestamp);

      // Should include UTC timezone indicator
      expect(formatted).toContain("UTC");
      expect(formatted).toMatch(/\d{1,2}:\d{2}/); // Should contain time format
    });

    it("should handle different times correctly", () => {
      const morningTime = formatTimeUTC("2024-01-15T06:30:00Z");
      const eveningTime = formatTimeUTC("2024-01-15T22:15:00Z");

      expect(morningTime).toContain("UTC");
      expect(eveningTime).toContain("UTC");
      expect(morningTime).not.toBe(eveningTime);
    });

    it("should handle midnight correctly", () => {
      const midnight = formatTimeUTC("2024-01-15T00:00:00Z");
      const almostMidnight = formatTimeUTC("2024-01-15T23:59:59Z");

      expect(midnight).toContain("UTC");
      expect(almostMidnight).toContain("UTC");
      expect(midnight).not.toBe(almostMidnight);

      // Verify specific formatted values for midnight edge cases
      expect(midnight).toBe("12:00 AM UTC");
      expect(almostMidnight).toBe("11:59 PM UTC");
    });
  });

  describe("formatDateUTC", () => {
    it("should format date in UTC", () => {
      const timestamp = "2024-01-15T14:30:00Z";
      const formatted = formatDateUTC(timestamp);

      // Should format as M/D/YYYY
      expect(formatted).toBe("1/15/2024");
    });

    it("should handle different dates correctly", () => {
      const date1 = formatDateUTC("2024-01-15T06:30:00Z");
      const date2 = formatDateUTC("2024-02-29T22:15:00Z"); // Leap year
      const date3 = formatDateUTC("2023-12-31T23:59:59Z"); // Year boundary

      expect(date1).toBe("1/15/2024");
      expect(date2).toBe("2/29/2024");
      expect(date3).toBe("12/31/2023");
    });

    it("should be consistent regardless of timezone in timestamp", () => {
      // Even though these represent the same moment in time,
      // they should format to the same UTC date
      const utcTime = formatDateUTC("2024-01-15T23:30:00Z");
      const offsetTime = formatDateUTC("2024-01-15T23:30:00+00:00");

      expect(utcTime).toBe(offsetTime);
      expect(utcTime).toBe("1/15/2024");
    });
  });
});
