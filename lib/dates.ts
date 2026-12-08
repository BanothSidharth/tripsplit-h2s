import type { Day } from "./types";

/** The trip's "today" is a calendar day in the group's timezone, never a timestamp. */
export function today(): Day {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TZ || "Asia/Kolkata" }).format(new Date());
}

export function addDays(day: Day, delta: number): Day {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

