export type Day = string; // YYYY-MM-DD, interpreted as a calendar day, never a timestamp

export type Mode = "car" | "bus" | "train" | "flight" | "bike" | "walk";

export const MODES: { id: Mode; label: string; icon: string }[] = [
  { id: "car", label: "Car / cab", icon: "🚕" },
  { id: "bus", label: "Bus", icon: "🚌" },
  { id: "train", label: "Train", icon: "🚆" },
  { id: "flight", label: "Flight", icon: "✈️" },
  { id: "bike", label: "Bike", icon: "🏍️" },
  { id: "walk", label: "Walk", icon: "🚶" },
];

export type Category = "stay" | "food" | "transport" | "activities" | "shopping" | "other";

export const CATEGORIES: { id: Category; label: string; icon: string }[] = [
  { id: "stay", label: "Stay", icon: "🏨" },
  { id: "food", label: "Food", icon: "🍽️" },
  { id: "transport", label: "Transport", icon: "🚗" },
  { id: "activities", label: "Activities", icon: "🎟️" },
  { id: "shopping", label: "Shopping", icon: "🛍️" },
  { id: "other", label: "Other", icon: "📦" },
];

export type SplitMode = "equal" | "exact";
export type Audience = "auto" | "explicit";
export type Role = "admin" | "member";

export interface Trip {
  id: string;
  code: string;
  name: string;
  origin: string;
  destination: string;
  startDay: Day;
  endDay: Day;
  currency: string;
  status: "open" | "closed";
  adminMemberId: string;
  version: number;
  createdAt: string;
}

export interface Member {
  id: string;
  tripId: string;
  name: string;
  anonKey: string;
  joinedDay: Day;
  /** last day this member is charged; null = still on the trip */
  leftDay: Day | null;
  role: Role;
  version: number;
}

export interface Stop {
  id: string;
  tripId: string;
  name: string;
  position: number;
  /** travel mode from this stop to the next one; null on the final stop */
  modeToNext: Mode | null;
  arriveOn: Day | null;
  departOn: Day | null;
  note: string | null;
  version: number;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  category: Category;
  totalPaise: number;
  occurredOn: Day;
  paidByMemberId: string;
  splitMode: SplitMode;
  audience: Audience;
  isFixed: boolean;
  note: string | null;
  version: number;
  createdAt: string;
}

/** A participant row is the only stored opinion about who shares an expense. */
export interface ExpenseParticipant {
  id: string;
  expenseId: string;
  memberId: string;
  /** exact-mode amount; null for equal splits and for exclusions */
  paise: number | null;
  role: "include" | "exclude";
}

export interface ExpenseWithLinks extends Expense {
  participants: ExpenseParticipant[];
}

export interface Snapshot {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  expenses: ExpenseWithLinks[];
}

export interface PersonLedger {
  memberId: string;
  name: string;
  role: Role;
  joinedDay: Day;
  leftDay: Day | null;
  paidPaise: number;
  consumedPaise: number;
  netPaise: number;
}

export interface Transfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  paise: number;
}

export interface ExpenseLedgerRow {
  id: string;
  title: string;
  category: Category;
  occurredOn: Day;
  totalPaise: number;
  paidByName: string;
  paidByMemberId: string;
  isFixed: boolean;
  splitMode: SplitMode;
  participants: { memberId: string; name: string; paise: number }[];
}

export interface Ledger {
  totalPaise: number;
  people: PersonLedger[];
  settlement: Transfer[];
  expenses: ExpenseLedgerRow[];
  categoryTotals: { category: Category; paise: number }[];
  dayTotals: { day: Day; paise: number }[];
}

export interface ViewerSnapshot extends Snapshot {
  ledger: Ledger;
  me: Member | null;
  serverToday: Day;
  activeToday: string[];
}
