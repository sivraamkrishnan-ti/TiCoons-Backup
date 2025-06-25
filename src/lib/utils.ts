import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * UTC Date Utilities for Business Metrics
 *
 * These functions ensure consistent date calculations across all business metrics
 * by using UTC timezone for all "yesterday" calculations, eliminating server
 * timezone dependencies and edge cases.
 */

/**
 * Get yesterday's date range in UTC
 * Returns start and end of yesterday in UTC timezone
 */
export function getYesterdayRangeUTC(): { start: Date; end: Date } {
  // Get current UTC time
  const now = new Date();
  const utcNow = new Date(now.getTime() + now.getTimezoneOffset() * 60000);

  // Calculate yesterday in UTC
  const yesterday = new Date(utcNow);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  // Start of yesterday (00:00:00.000 UTC)
  const startOfYesterday = new Date(yesterday);
  startOfYesterday.setUTCHours(0, 0, 0, 0);

  // End of yesterday (23:59:59.999 UTC)
  const endOfYesterday = new Date(yesterday);
  endOfYesterday.setUTCHours(23, 59, 59, 999);

  return {
    start: startOfYesterday,
    end: endOfYesterday,
  };
}

/**
 * Format timestamp to display time in UTC with clear timezone indication
 * @param timestamp ISO timestamp string
 * @returns Formatted time string with UTC indicator
 */
export function formatTimeUTC(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

/**
 * Format date to display in UTC
 * @param timestamp ISO timestamp string
 * @returns Formatted date string
 */
export function formatDateUTC(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "numeric",
    day: "numeric",
    year: "numeric",
  });
}
