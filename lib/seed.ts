import { addDays, today } from "./dates";
import type { ExpenseWithLinks, Member, Snapshot, Stop, Trip } from "./types";

/**
 * The PDF's worked example, seeded so an evaluator can mutate a real trip in one click:
 * Delhi → Jaipur → Ajmer (inserted mid-route) → Pushkar → Udaipur, with Neha joining Day 4.
 * Every amount is integer paise and every split is reproducible by `lib/ledger.ts`.
 */
export function buildDemo(code = "RAJASTHAN", anchor = today()): Snapshot {
  const tripId = "demo-trip";
  const start = addDays(anchor, -4);
  const day2 = addDays(anchor, -3);
  const nehaJoin = addDays(anchor, -1);
  const end = addDays(anchor, 2);
  const trip: Trip = {
    id: tripId,
    code,
    name: "Rajasthan Trip",
    origin: "Delhi",
    destination: "Udaipur",
    startDay: start,
    endDay: end,
    currency: "INR",
    status: "open",
    adminMemberId: "m_aman",
    version: 1,
    createdAt: `${start}T09:00:00.000Z`,
  };

  const members: Member[] = [
    { id: "m_aman", tripId, name: "Aman", anonKey: "", joinedDay: start, joinedAt: `${start}T10:00:00.000Z`, leftDay: null, upiId: null, role: "admin", version: 1 },
    { id: "m_riya", tripId, name: "Riya", anonKey: "", joinedDay: start, joinedAt: `${start}T10:00:00.000Z`, leftDay: null, upiId: null, role: "member", version: 1 },
    { id: "m_karan", tripId, name: "Karan", anonKey: "", joinedDay: start, joinedAt: `${start}T10:00:00.000Z`, leftDay: null, upiId: null, role: "member", version: 1 },
    { id: "m_neha", tripId, name: "Neha", anonKey: "", joinedDay: nehaJoin, joinedAt: `${nehaJoin}T09:15:00.000Z`, leftDay: null, upiId: null, role: "member", version: 1 },
  ];

  const stops: Stop[] = [
    { id: "s_delhi", tripId, name: "Delhi", position: 1, modeToNext: "train", arriveOn: null, departOn: `${start}T06:00`, note: "Board the 6am train from New Delhi station.", version: 1 },
    { id: "s_jaipur", tripId, name: "Jaipur", position: 2, modeToNext: "car", arriveOn: `${start}T12:30`, departOn: `${addDays(start, 2)}T08:00`, note: "Hotel check-in, dinner at Handi.", version: 1 },
    { id: "s_ajmer", tripId, name: "Ajmer", position: 3, modeToNext: "bus", arriveOn: `${addDays(start, 2)}T10:30`, departOn: `${addDays(start, 2)}T15:00`, note: "Added on Day 3 — a quick stop at the dargah.", version: 1 },
    { id: "s_pushkar", tripId, name: "Pushkar", position: 4, modeToNext: "bus", arriveOn: `${addDays(start, 2)}T17:00`, departOn: `${anchor}T09:00`, note: "Camel ride at sunset.", version: 1 },
    { id: "s_udaipur", tripId, name: "Udaipur", position: 5, modeToNext: null, arriveOn: `${anchor}T14:00`, departOn: null, note: "Last dinner by the lake.", version: 1 },
  ];

  const expenses: ExpenseWithLinks[] = [
    {
      id: "e_tickets", tripId, title: "Delhi → Jaipur train tickets", category: "transport",
      totalPaise: 450_000, occurredOn: start, paidByMemberId: "m_aman",
      splitMode: "exact", audience: "explicit", isFixed: true, note: null, version: 1,
      createdAt: `${start}T06:05:00.000Z`,
      participants: [
        { id: "p1", expenseId: "e_tickets", memberId: "m_aman", paise: 200_000, weight: 1, role: "include" },
        { id: "p2", expenseId: "e_tickets", memberId: "m_riya", paise: 140_000, weight: 1, role: "include" },
        { id: "p3", expenseId: "e_tickets", memberId: "m_karan", paise: 110_000, weight: 1, role: "include" },
      ],
    },
    {
      id: "e_hotel", tripId, title: "Jaipur hotel booking", category: "stay",
      totalPaise: 7_900_000, occurredOn: start, paidByMemberId: "m_aman",
      splitMode: "equal", audience: "auto", isFixed: true, note: "Booked up front, three people.", version: 1,
      createdAt: `${start}T13:00:00.000Z`,
      participants: [],
    },
    {
      id: "e_dinner", tripId, title: "Dinner in Jaipur", category: "food",
      totalPaise: 7_240_000, occurredOn: day2, paidByMemberId: "m_riya",
      splitMode: "equal", audience: "auto", isFixed: false, note: "Neha had not joined yet.", version: 1,
      createdAt: `${day2}T22:10:00.000Z`,
      participants: [],
    },
    {
      id: "e_scooter", tripId, title: "Scooter rental", category: "transport",
      totalPaise: 7_120_000, occurredOn: nehaJoin, paidByMemberId: "m_karan",
      splitMode: "equal", audience: "auto", isFixed: false, note: "Split across all four, Neha included.", version: 1,
      createdAt: `${nehaJoin}T09:30:00.000Z`,
      participants: [],
    },
    {
      id: "e_camel", tripId, title: "Pushkar camel ride", category: "activities",
      totalPaise: 210_000, occurredOn: anchor, paidByMemberId: "m_neha",
      splitMode: "equal", audience: "auto", isFixed: false, note: null, version: 1,
      createdAt: `${anchor}T17:00:00.000Z`,
      participants: [],
    },
    {
      id: "e_lake", tripId, title: "Udaipur lake dinner", category: "food",
      totalPaise: 320_000, occurredOn: anchor, paidByMemberId: "m_aman",
      splitMode: "equal", audience: "auto", isFixed: false, note: null, version: 1,
      createdAt: `${anchor}T21:00:00.000Z`,
      participants: [],
    },
  ];

  return { trip, members, stops, expenses };
}
