import type { TabProps } from "../types";

/** The day a new expense should default to: today, clamped into the trip's window. */
export function defaultDate(data: TabProps["data"]): string {
  const today = data.serverToday;
  if (today < data.trip.startDay) return data.trip.startDay;
  if (today > data.trip.endDay) return data.trip.endDay;
  return today;
}
