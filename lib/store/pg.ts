import postgres from "postgres";
import type { Activity, Expense, ExpenseParticipant, ExpenseWithLinks, Member, Stop, Trip } from "../types";
import type { Patch, Repo } from "./repo";

/**
 * Supabase is used here as nothing more than hosted Postgres. Every query runs
 * server-side with the service-role connection string, so there is no RLS policy
 * to get subtly wrong and no auth library to configure. The browser only ever
 * talks to this app's own API routes.
 */

type Row = Record<string, unknown>;

const toSnake = (key: string) => key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
const toCamel = (key: string) => key.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());

function camelRow<T>(row: Row): T {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) out[toCamel(key)] = value;
  return out as T;
}

function snakeRow(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) if (value !== undefined) out[toSnake(key)] = value;
  return out;
}

/**
 * Postgres builds a multi-row insert from the first row's columns. When one row has a
 * field another lacks — an admin with a PIN, a joiner without one — the missing cells
 * arrive as `undefined` and postgres.js refuses the whole statement. Give every row the
 * union of the keys, filling the gaps with null.
 */
function alignedRows(rows: Row[]): Row[] {
  if (rows.length <= 1) return rows;
  const columns = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) columns.add(key);
  return rows.map((row) => {
    const out: Row = {};
    for (const column of columns) out[column] = row[column] ?? null;
    return out;
  });
}

let client: postgres.Sql | null = null;

export function db(): postgres.Sql {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
    const isLocal = /localhost|127\.0\.0\.1/.test(url);
    client = postgres(url, {
      prepare: false, // Supabase's transaction pooler rejects prepared statements
      ssl: isLocal || process.env.DATABASE_SSL === "false" ? false : "require",
      max: 5,
      idle_timeout: 20,
      // `date` would otherwise come back as a JS Date and serialise as
      // "2026-12-03T00:00:00.000Z" — which breaks <input type="date"> and every
      // day-string comparison in the ledger. Keep the calendar day as text.
      types: {
        date: { to: 1082, from: [1082], serialize: (value: string) => value, parse: (value: string) => value },
        timestamptz: {
          to: 1184,
          from: [1184],
          serialize: (value: string) => value,
          parse: (value: string) => new Date(value).toISOString(),
        },
      },
    });
  }
  return client;
}

export class PgRepo implements Repo {
  async insertTrip(trip: Trip) {
    await db()`insert into trips ${db()(snakeRow(trip as unknown as Row))}`;
  }

  async tripByCode(code: string) {
    const rows = await db()`select * from trips where code = ${code.toUpperCase()} limit 1`;
    return rows[0] ? camelRow<Trip>(rows[0]) : null;
  }

  async tripById(id: string) {
    const rows = await db()`select * from trips where id = ${id} limit 1`;
    return rows[0] ? camelRow<Trip>(rows[0]) : null;
  }

  async tripsBySession(anonKey: string) {
    if (!anonKey) return [];
    const rows = await db()`select t.* from trips t
      join trip_members m on m.trip_id = t.id
      where m.anon_key = ${anonKey} or ${anonKey} = any(coalesce(m.alt_keys, '{}'))
      order by t.created_at desc
      limit 30`;
    const seen = new Set<string>();
    const trips: Trip[] = [];
    for (const row of rows) {
      const trip = camelRow<Trip>(row);
      if (!seen.has(trip.id)) {
        seen.add(trip.id);
        trips.push(trip);
      }
    }
    return trips;
  }

  async updateTrip(id: string, patch: Patch<Trip>, expectVersion?: number) {
    const row = snakeRow(patch as unknown as Row);
    if (!Object.keys(row).length) return false;
    const rows = expectVersion === undefined
      ? await db()`update trips set ${db()(row)} where id = ${id} returning id`
      : await db()`update trips set ${db()({ ...row, version: expectVersion + 1 })} where id = ${id} and version = ${expectVersion} returning id`;
    return rows.length > 0;
  }

  async members(tripId: string) {
    const rows = await db()`select * from trip_members where trip_id = ${tripId} order by joined_day asc, name asc`;
    return rows.map((row) => camelRow<Member>(row));
  }

  async memberById(id: string) {
    const rows = await db()`select * from trip_members where id = ${id} limit 1`;
    return rows[0] ? camelRow<Member>(rows[0]) : null;
  }

  async memberByKey(tripId: string, anonKey: string) {
    const rows = await db()`select * from trip_members
      where trip_id = ${tripId}
        and (anon_key = ${anonKey} or ${anonKey} = any(coalesce(alt_keys, '{}')))
      limit 1`;
    return rows[0] ? camelRow<Member>(rows[0]) : null;
  }

  async insertMember(member: Member) {
    await db()`insert into trip_members ${db()(snakeRow(member as unknown as Row))}`;
  }

  async updateMember(id: string, patch: Patch<Member>, expectVersion?: number) {
    const row = snakeRow(patch as unknown as Row);
    if (!Object.keys(row).length) return false;
    const rows = expectVersion === undefined
      ? await db()`update trip_members set ${db()(row)} where id = ${id} returning id`
      : await db()`update trip_members set ${db()({ ...row, version: expectVersion + 1 })} where id = ${id} and version = ${expectVersion} returning id`;
    return rows.length > 0;
  }

  async stops(tripId: string) {
    const rows = await db()`select * from stops where trip_id = ${tripId} order by position asc`;
    return rows.map((row) => camelRow<Stop>(row));
  }

  async insertStop(stop: Stop) {
    await db()`insert into stops ${db()(snakeRow(stop as unknown as Row))}`;
  }

  async updateStop(id: string, patch: Patch<Stop>, expectVersion?: number) {
    const row = snakeRow(patch as unknown as Row);
    if (!Object.keys(row).length) return false;
    const rows = expectVersion === undefined
      ? await db()`update stops set ${db()(row)} where id = ${id} returning id`
      : await db()`update stops set ${db()({ ...row, version: expectVersion + 1 })} where id = ${id} and version = ${expectVersion} returning id`;
    return rows.length > 0;
  }

  async deleteStop(id: string) {
    await db()`delete from stops where id = ${id}`;
  }

  async reorderStops(tripId: string, orderedIds: string[]) {
    await db().begin(async (tx) => {
      for (const [index, id] of orderedIds.entries()) {
        await tx`update stops set position = ${index + 1}, version = version + 1 where id = ${id} and trip_id = ${tripId}`;
      }
    });
  }

  async expenses(tripId: string) {
    const rows = await db()`select * from expenses where trip_id = ${tripId} order by occurred_on asc, created_at asc`;
    const ids = rows.map((row) => row.id as string);
    const links = ids.length
      ? await db()`select * from expense_participants where expense_id in ${db()(ids)}`
      : [];
    const byExpense = new Map<string, ExpenseParticipant[]>();
    for (const link of links) {
      const camel = camelRow<ExpenseParticipant>(link);
      const list = byExpense.get(camel.expenseId) ?? [];
      list.push(camel);
      byExpense.set(camel.expenseId, list);
    }
    return rows.map((row) => {
      const expense = camelRow<Expense>(row);
      return { ...expense, participants: byExpense.get(expense.id) ?? [] } satisfies ExpenseWithLinks;
    });
  }

  async insertExpense(expense: Expense, participants: ExpenseParticipant[]) {
    await db().begin(async (tx) => {
      await tx`insert into expenses ${tx(snakeRow(expense as unknown as Row))}`;
      if (participants.length) {
        await tx`insert into expense_participants ${tx(alignedRows(participants.map((p) => snakeRow(p as unknown as Row))))}`;
      }
    });
  }

  async updateExpense(
    id: string,
    patch: Patch<Expense>,
    participants: ExpenseParticipant[] | null,
    expectVersion?: number,
  ) {
    const row = snakeRow(patch as unknown as Row);
    return db().begin(async (tx) => {
      const rows = expectVersion === undefined
        ? await tx`update expenses set ${tx(row)} where id = ${id} returning id`
        : await tx`update expenses set ${tx({ ...row, version: expectVersion + 1 })} where id = ${id} and version = ${expectVersion} returning id`;
      if (!rows.length) return false;
      if (participants) {
        await tx`delete from expense_participants where expense_id = ${id}`;
        if (participants.length) {
          await tx`insert into expense_participants ${tx(alignedRows(participants.map((p) => snakeRow(p as unknown as Row))))}`;
        }
      }
      return true;
    });
  }

  async deleteExpense(id: string) {
    await db()`delete from expense_participants where expense_id = ${id}`;
    await db()`delete from expenses where id = ${id}`;
  }

  async deleteMember(id: string) {
    await db()`delete from trip_members where id = ${id}`;
  }

  async activity(tripId: string, limit = 200) {
    const rows = await db()`select * from activity where trip_id = ${tripId} order by created_at desc limit ${limit}`;
    return rows.map((row) => camelRow<Activity>(row));
  }

  async insertActivity(activity: Activity) {
    await db()`insert into activity ${db()(snakeRow(activity as unknown as Row))}`;
  }

  async insertSnapshot(trip: Trip, members: Member[], stops: Stop[], expenses: ExpenseWithLinks[]) {
    await db().begin(async (tx) => {
      await tx`insert into trips ${tx(snakeRow(trip as unknown as Row))}`;
      if (members.length) await tx`insert into trip_members ${tx(alignedRows(members.map((m) => snakeRow(m as unknown as Row))))}`;
      if (stops.length) await tx`insert into stops ${tx(alignedRows(stops.map((s) => snakeRow(s as unknown as Row))))}`;
      for (const expense of expenses) {
        const { participants, ...rest } = expense;
        await tx`insert into expenses ${tx(snakeRow(rest as unknown as Row))}`;
        if (participants.length) {
          await tx`insert into expense_participants ${tx(alignedRows(participants.map((p) => snakeRow(p as unknown as Row))))}`;
        }
      }
    });
  }
}
