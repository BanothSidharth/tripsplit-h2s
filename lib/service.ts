import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { buildLedger, activeOn } from "./ledger";
import { today } from "./dates";
import { parsePaise } from "./money";
import { buildDemo } from "./seed";
import { conflict, badRequest, forbidden, notFound, ApiError } from "./errors";
import type { Repo } from "./store";
import type {
  Audience,
  Category,
  Day,
  Expense,
  ExpenseWithLinks,
  Member,
  Mode,
  Snapshot,
  SplitMode,
  ViewerSnapshot,
  Stop,
  Trip,
} from "./types";
import { CATEGORIES, MODES } from "./types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export { today };
export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function newCode(): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

function cleanName(raw: unknown, label = "name"): string {
  const name = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 1) throw badRequest(`Please enter a ${label}`);
  if (name.length > 40) throw badRequest(`That ${label} is too long`);
  return name;
}

function cleanText(raw: unknown, max = 400): string | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;
  return text.slice(0, max);
}

export async function getSnapshot(repo: Repo, code: string): Promise<Snapshot | null> {
  const trip = await repo.tripByCode(code);
  if (!trip) return null;
  const [members, stops, expenses] = await Promise.all([
    repo.members(trip.id),
    repo.stops(trip.id),
    repo.expenses(trip.id),
  ]);
  return { trip, members, stops, expenses };
}

export async function snapshotByCode(repo: Repo, code: string): Promise<Snapshot> {
  const snapshot = await getSnapshot(repo, code);
  if (!snapshot) throw notFound("That trip link does not exist");
  return snapshot;
}

export async function memberFor(repo: Repo, code: string, sessionKey: string): Promise<Member | null> {
  const trip = await repo.tripByCode(code);
  if (!trip) return null;
  return repo.memberByKey(trip.id, sessionKey);
}

async function requireMember(repo: Repo, code: string, sessionKey: string): Promise<{ trip: Trip; member: Member }> {
  const trip = await repo.tripByCode(code);
  if (!trip) throw notFound("That trip link does not exist");
  const member = await repo.memberByKey(trip.id, sessionKey);
  if (!member) throw new ApiError(401, "Join this trip first", { code: "not_member" });
  return { trip, member };
}

function requireAdmin(trip: Trip, member: Member) {
  if (member.id !== trip.adminMemberId && member.role !== "admin") throw forbidden();
}

/** A closed trip is a snapshot: nothing may move until an admin reopens it. */
function requireOpen(trip: Trip) {
  if (trip.status === "closed") {
    throw new ApiError(409, "This trip is closed. Reopen it to make changes.", { code: "closed" });
  }
}

export interface CreateTripInput {
  name: string;
  origin: string;
  destination: string;
  startDay: Day;
  endDay: Day;
  currency?: string;
  adminName: string;
  /** 4 digits; lets the admin come back on another device without duplicating themselves */
  adminPin?: string;
}

export async function createTrip(repo: Repo, input: CreateTripInput, sessionKey: string) {
  const name = cleanName(input.name, "trip name");
  const origin = cleanName(input.origin, "starting point");
  const destination = cleanName(input.destination, "destination");
  if (!isDay(input.startDay) || !isDay(input.endDay)) throw badRequest("Trip dates must be valid days");
  if (input.endDay < input.startDay) throw badRequest("The trip cannot end before it starts");

  const tripId = randomUUID();
  const adminId = randomUUID();

  let code = newCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (!(await repo.tripByCode(code))) break;
    code = newCode();
  }

  const trip: Trip = {
    id: tripId,
    code,
    name,
    origin,
    destination,
    startDay: input.startDay,
    endDay: input.endDay,
    currency: (input.currency || "INR").toUpperCase().slice(0, 3),
    status: "open",
    adminMemberId: adminId,
    version: 1,
    createdAt: new Date().toISOString(),
  };
  const admin: Member = {
    id: adminId,
    tripId,
    name: cleanName(input.adminName, "name"),
    anonKey: sessionKey,
    joinedDay: input.startDay,
    joinedAt: new Date().toISOString(),
    leftDay: null,
    upiId: null,
    ...pinFields(trip.id, input.adminName, input.adminPin ?? String(randomInt(1000, 10000))),
    failedPins: 0,
    lockedUntil: null,
    role: "admin",
    version: 1,
  };

  await repo.insertTrip(trip);
  await repo.insertMember(admin);
  await logActivity(repo, trip, admin, "trip", `created ${trip.name}`);

  const stops: Stop[] = [origin, destination].map((stopName, index) => ({
    id: randomUUID(),
    tripId,
    name: stopName,
    position: index + 1,
    modeToNext: index === 0 ? "train" : null,
    arriveOn: null,
    departOn: null,
    note: null,
    version: 1,
  }));
  for (const stop of stops) await repo.insertStop(stop);

  // the generated PIN is shown once, so an API client can still come back later
  return { trip, member: publicMember(admin) };
}

function requirePin(value: unknown): string {
  const pin = String(value ?? "").trim();
  if (!PIN_RE.test(pin)) throw badRequest("Your PIN has to be 4 digits");
  return pin;
}

export async function joinTrip(
  repo: Repo,
  code: string,
  rawName: string,
  sessionKey: string,
  rawPin?: string,
) {
  const trip = await repo.tripByCode(code);
  if (!trip) throw notFound("That trip link does not exist");

  const existing = await repo.memberByKey(trip.id, sessionKey);
  const hasCredentials = Boolean(rawPin && String(rawPin).trim());
  if (existing && !hasCredentials) {
    return { trip, member: publicMember(existing), rejoined: false, switched: false };
  }

  const name = cleanName(rawName, "name");
  const pin = requirePin(rawPin);
  const sameName = (await repo.members(trip.id)).find(
    (row) => row.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );

  // Signed in, and the credentials name the same person: nothing to do.
  if (existing && existing.id === sameName?.id && pinMatches(existing, trip.id, name, pin)) {
    return { trip, member: publicMember(existing), rejoined: false, switched: false };
  }

  // Signed in as someone else: these credentials mean "switch user", so let go of the old row.
  const previous = existing && existing.id !== sameName?.id ? existing : null;
  if (previous) await detachSession(repo, previous, sessionKey);

  if (sameName) {
    await assertNotLocked(sameName);
    if (sameName.pinHash && !pinMatches(sameName, trip.id, name, pin)) {
      await noteFailedPin(repo, sameName);
      throw new ApiError(409, "That name is already on this trip and the PIN does not match");
    }
    if (sameName.failedPins || sameName.lockedUntil) {
      await repo.updateMember(sameName.id, { failedPins: 0, lockedUntil: null });
    }
    // Additive: the original device keeps its session, the new one is remembered too.
    const linked = await repo.updateMember(sameName.id, {
      altKeys: [...(sameName.altKeys ?? []), sessionKey].slice(-8),
      // a member with no PIN (demo data, pre-PIN trips) claims it now
      ...(sameName.pinHash ? {} : pinFields(trip.id, name, pin)),
    });
    if (!linked) throw new ApiError(409, "Could not rejoin — try again");
    const member = (await repo.memberById(sameName.id))!;
    await logActivity(
      repo,
      trip,
      member,
      "member",
      previous ? `${previous.name} switched to ${member.name}` : `${member.name} came back`,
    );
    return { trip, member: publicMember(member), rejoined: true, switched: Boolean(previous) };
  }

  const member: Member = {
    id: randomUUID(),
    tripId: trip.id,
    name,
    anonKey: sessionKey,
    joinedDay: today(),
    joinedAt: new Date().toISOString(),
    leftDay: null,
    upiId: null,
    ...pinFields(trip.id, name, pin),
    failedPins: 0,
    lockedUntil: null,
    role: "member",
    version: 1,
  };
  await repo.insertMember(member);
  await logActivity(
    repo,
    trip,
    member,
    "member",
    previous ? `${previous.name} switched to ${member.name}` : `${member.name} joined`,
  );
  return { trip, member: publicMember(member), rejoined: true, switched: Boolean(previous) };
}

const MAX_PIN_FAILS = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

async function assertNotLocked(member: Member) {
  if (!member.lockedUntil) return;
  const until = new Date(member.lockedUntil).getTime();
  if (Number.isFinite(until) && until > Date.now()) {
    const seconds = Math.ceil((until - Date.now()) / 1000);
    throw new ApiError(429, `Too many wrong PINs. Try again in ${seconds}s`);
  }
}

/** A 4-digit PIN is 10,000 guesses; without a counter it is a formality. */
async function noteFailedPin(repo: Repo, member: Member) {
  const failed = (member.failedPins ?? 0) + 1;
  if (failed >= MAX_PIN_FAILS) {
    await repo.updateMember(member.id, {
      failedPins: 0,
      lockedUntil: new Date(Date.now() + PIN_LOCK_MS).toISOString(),
    });
    return;
  }
  await repo.updateMember(member.id, { failedPins: failed });
}

/** Removes one session's access to a member without deleting the member. */
async function detachSession(repo: Repo, member: Member, sessionKey: string) {
  if (member.anonKey === sessionKey) {
    // park the owner on an unusable key; "" would match every keyless session
    await repo.updateMember(member.id, { anonKey: `retired:${randomUUID()}` });
    return;
  }
  const rest = (member.altKeys ?? []).filter((key) => key !== sessionKey);
  if (rest.length !== (member.altKeys ?? []).length) {
    await repo.updateMember(member.id, { altKeys: rest });
  }
}

export interface TripPatch {
  version?: number;
  name?: string;
  origin?: string;
  destination?: string;
  startDay?: Day;
  endDay?: Day;
  currency?: string;
  status?: "open" | "closed";
}

export async function patchTrip(repo: Repo, code: string, sessionKey: string, patch: TripPatch) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireAdmin(trip, member);

  const next: Partial<Trip> = {};
  if (patch.version !== undefined && patch.version !== trip.version) throw conflict(trip.version);
  if (patch.name !== undefined) next.name = cleanName(patch.name, "trip name");
  if (patch.origin !== undefined) next.origin = cleanName(patch.origin, "starting point");
  if (patch.destination !== undefined) next.destination = cleanName(patch.destination, "destination");
  if (patch.startDay !== undefined) {
    if (!isDay(patch.startDay)) throw badRequest("Invalid start date");
    next.startDay = patch.startDay;
  }
  if (patch.endDay !== undefined) {
    if (!isDay(patch.endDay)) throw badRequest("Invalid end date");
    next.endDay = patch.endDay;
  }
  if ((next.startDay ?? trip.startDay) > (next.endDay ?? trip.endDay)) {
    throw badRequest("The trip cannot end before it starts");
  }
  if (patch.currency !== undefined) next.currency = patch.currency.toUpperCase().slice(0, 3);
  if (patch.status !== undefined) {
    if (patch.status !== "open" && patch.status !== "closed") throw badRequest("Unknown trip status");
    next.status = patch.status;
  }
  if (!Object.keys(next).length) return trip;

  const updated = await repo.updateTrip(trip.id, next, patch.version);
  if (!updated) {
    const fresh = await repo.tripById(trip.id);
    throw conflict(fresh?.version ?? trip.version);
  }
  const fresh = (await repo.tripById(trip.id))!;
  if (patch.status && patch.status !== trip.status) {
    await logActivity(
      repo,
      fresh,
      member,
      "settle",
      patch.status === "closed" ? `${member.name} closed the trip` : `${member.name} reopened the trip`,
    );
  } else if (Object.keys(next).length) {
    await logActivity(repo, fresh, member, "trip", `${member.name} updated the trip details`);
  }
  return fresh;
}

/** One line in the trip's history. Failures here must never break the write itself. */
async function logActivity(
  repo: Repo,
  trip: Trip,
  actor: Member | null,
  kind: "trip" | "member" | "stop" | "expense" | "settle",
  summary: string,
) {
  try {
    await repo.insertActivity({
      id: randomUUID(),
      tripId: trip.id,
      memberId: actor?.id ?? null,
      actorName: actor?.name ?? "TripSplit",
      kind,
      summary,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // history is a nicety; never let it fail an expense
  }
}

export function money(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export const PIN_RE = /^\d{4}$/;

/**
 * The hash verifies a rejoin; this sealed copy lets the owner see their own PIN again.
 * AES-GCM keeps a database dump from handing out everyone's rejoin token.
 */
const PIN_KEY = scryptSync(process.env.SESSION_SECRET ?? "tripsplit-dev-pin", "tripsplit-pin-v1", 32);

function sealPin(pin: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", PIN_KEY, iv);
  const body = Buffer.concat([cipher.update(pin, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64")).join(".");
}

export function openPin(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  try {
    const [iv, tag, body] = sealed.split(".").map((part) => Buffer.from(part, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", PIN_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function hashPin(tripId: string, name: string, pin: string): string {
  return scryptSync(pin, `${tripId}|${name.trim().toLowerCase()}`, 32).toString("hex");
}

function pinFields(tripId: string, name: string, pin: string) {
  const clean = requirePin(pin);
  return { pinHash: hashPin(tripId, name, clean), pinSealed: sealPin(clean) };
}

function pinMatches(member: Member, tripId: string, name: string, pin: string): boolean {
  if (!member.pinHash) return false;
  const candidate = Buffer.from(hashPin(tripId, name, pin), "hex");
  const stored = Buffer.from(member.pinHash, "hex");
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

/** Members as the client may see them: everything except the PIN hash. */
export function publicMember<T extends Member>(member: T): T {
  const { pinHash: _pinHash, pinSealed: _pinSealed, ...rest } = member;
  return rest as T;
}

export function publicMembers<T extends Member>(members: T[]): T[] {
  return members.map((member) => publicMember(member));
}

export interface MemberPatch {
  version?: number;
  name?: string;
  leftDay?: Day | null;
  /** Their UPI VPA. Empty string clears it. */
  upiId?: string | null;
}

const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export function cleanUpi(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (!UPI_RE.test(text)) throw badRequest("That does not look like a UPI ID (name@bank)");
  return text.toLowerCase();
}

export async function patchMember(repo: Repo, code: string, sessionKey: string, memberId: string, patch: MemberPatch) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  const target = await repo.memberById(memberId);
  if (!target || target.tripId !== trip.id) throw notFound("No such member");

  const isSelf = target.id === member.id;
  if (!isSelf) requireAdmin(trip, member);

  const next: Partial<Member> = {};
  if (patch.name !== undefined) {
    if (!isSelf) requireAdmin(trip, member);
    next.name = cleanName(patch.name, "name");
  }
  if (patch.leftDay !== undefined) {
    if (patch.leftDay !== null && !isDay(patch.leftDay)) throw badRequest("Invalid leave date");
    if (!isSelf) requireAdmin(trip, member);
    next.leftDay = patch.leftDay;
  }
  if (patch.upiId !== undefined) {
    if (!isSelf) requireAdmin(trip, member);
    next.upiId = cleanUpi(patch.upiId);
  }
  if (patch.version !== undefined && patch.version !== target.version) throw conflict(target.version);
  if (!Object.keys(next).length) return target;

  const updated = await repo.updateMember(target.id, next, patch.version);
  if (!updated) {
    const fresh = await repo.memberById(target.id);
    throw conflict(fresh?.version ?? target.version);
  }
  if (patch.leftDay !== undefined) {
    await logActivity(
      repo,
      trip,
      member,
      "member",
      patch.leftDay === null
        ? `${target.name} is back on the trip`
        : `${target.name} leaves after ${patch.leftDay}`,
    );
  } else if (patch.upiId !== undefined) {
    await logActivity(
      repo,
      trip,
      member,
      "member",
      next.upiId ? `${target.name} added a UPI ID` : `${target.name} removed their UPI ID`,
    );
  }
  return publicMember((await repo.memberById(target.id))!);
}

/** Admin removes someone who joined by mistake. Refused once they touch money. */
export async function removeMember(repo: Repo, code: string, sessionKey: string, memberId: string) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireAdmin(trip, member);
  if (memberId === trip.adminMemberId) throw badRequest("The admin cannot be removed");
  const target = await repo.memberById(memberId);
  if (!target || target.tripId !== trip.id) throw notFound("No such member");

  const expenses = await repo.expenses(trip.id);
  const tangled = expenses.some(
    (expense) =>
      expense.paidByMemberId === memberId ||
      expense.participants.some((row) => row.memberId === memberId),
  );
  if (tangled) {
    throw badRequest(
      `${target.name} is on an expense — set a last day instead, so the money stays correct`,
    );
  }

  await repo.deleteMember(memberId);
  await logActivity(repo, trip, member, "member", `removed ${target.name}`);
  return { removed: memberId };
}

export interface StopInput {
  name: string;
  modeToNext?: Mode | null;
  arriveOn?: string | null;
  departOn?: string | null;
  note?: string | null;
  afterStopId?: string | null;
}

function cleanMode(value: unknown): Mode | null {
  if (value === null || value === undefined || value === "") return null;
  if (!MODES.some((mode) => mode.id === value)) throw badRequest("Unknown travel mode");
  return value as Mode;
}

export async function addStop(repo: Repo, code: string, sessionKey: string, input: StopInput) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const stops = await repo.stops(trip.id);
  const name = cleanName(input.name, "stop name");

  const stop: Stop = {
    id: randomUUID(),
    tripId: trip.id,
    name,
    position: stops.length + 1,
    modeToNext: cleanMode(input.modeToNext ?? "car"),
    arriveOn: cleanText(input.arriveOn, 32),
    departOn: cleanText(input.departOn, 32),
    note: cleanText(input.note),
    version: 1,
  };
  await repo.insertStop(stop);

  // Adding "at the end" means before the destination: the route still has to finish somewhere.
  const fallback = Math.max(stops.length - 2, 0);
  const found = input.afterStopId ? stops.findIndex((row) => row.id === input.afterStopId) : -1;
  const afterIndex = found >= 0 ? found : fallback;
  const ordered = [...stops];
  ordered.splice(afterIndex + 1, 0, stop);
  await repo.reorderStops(trip.id, ordered.map((row) => row.id));
  await logActivity(repo, trip, member, "stop", `added ${stop.name}`);
  return (await repo.stops(trip.id)).find((row) => row.id === stop.id)!;
}

export interface StopPatch {
  version?: number;
  name?: string;
  modeToNext?: Mode | null;
  arriveOn?: string | null;
  departOn?: string | null;
  note?: string | null;
}

export async function patchStop(repo: Repo, code: string, sessionKey: string, stopId: string, patch: StopPatch) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const stop = (await repo.stops(trip.id)).find((row) => row.id === stopId);
  if (!stop) throw notFound("No such stop");
  if (patch.version !== undefined && patch.version !== stop.version) throw conflict(stop.version);

  const next: Partial<Stop> = {};
  if (patch.name !== undefined) next.name = cleanName(patch.name, "stop name");
  if (patch.modeToNext !== undefined) next.modeToNext = cleanMode(patch.modeToNext);
  if (patch.arriveOn !== undefined) next.arriveOn = cleanText(patch.arriveOn, 32);
  if (patch.departOn !== undefined) next.departOn = cleanText(patch.departOn, 32);
  if (patch.note !== undefined) next.note = cleanText(patch.note);
  if (!Object.keys(next).length) return stop;

  const updated = await repo.updateStop(stop.id, next, patch.version);
  if (!updated) {
    const fresh = (await repo.stops(trip.id)).find((row) => row.id === stopId);
    throw conflict(fresh?.version ?? stop.version);
  }
  await logActivity(repo, trip, member, "stop", `edited ${next.name ?? stop.name}`);
  return (await repo.stops(trip.id)).find((row) => row.id === stopId)!;
}

export async function deleteStop(repo: Repo, code: string, sessionKey: string, stopId: string) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const stops = await repo.stops(trip.id);
  if (stops.length <= 2) throw badRequest("A route needs at least a start and an end");
  const remaining = stops.filter((row) => row.id !== stopId);
  if (remaining.length === stops.length) throw notFound("No such stop");
  await repo.deleteStop(stopId);
  await repo.reorderStops(trip.id, remaining.map((row) => row.id));
  await logActivity(repo, trip, member, "stop", `removed a stop`);
  return remaining;
}

export async function reorderStops(repo: Repo, code: string, sessionKey: string, orderedIds: string[]) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const stops = await repo.stops(trip.id);
  const current = stops.map((row) => row.id).sort().join(",");
  const asked = [...orderedIds].sort().join(",");
  if (current !== asked) throw badRequest("That route is out of date. Refreshing…");
  await repo.reorderStops(trip.id, orderedIds);
  return repo.stops(trip.id);
}

export interface ExpenseInput {
  title: string;
  category: Category;
  amount: string | number;
  occurredOn: Day;
  paidByMemberId: string;
  splitMode?: SplitMode;
  audience?: Audience;
  participantIds?: string[];
  exactAmounts?: Record<string, string | number>;
  /** shares-mode weights per member, e.g. { m1: 2, m2: 1 } */
  shareWeights?: Record<string, string | number>;
  isFixed?: boolean;
  note?: string | null;
}

function buildExpensePayload(
  members: Member[],
  input: ExpenseInput,
): { payload: Omit<Expense, "id" | "tripId" | "version" | "createdAt">; participants: ExpenseWithLinks["participants"] } {
  const title = cleanName(input.title, "title");
  if (!CATEGORIES.some((category) => category.id === input.category)) throw badRequest("Pick a category");
  if (!isDay(input.occurredOn)) throw badRequest("Pick a valid expense date");

  const totalPaise = parsePaise(input.amount);
  if (totalPaise <= 0) throw badRequest("An expense has to be more than zero");

  const payer = members.find((member) => member.id === input.paidByMemberId);
  if (!payer) throw badRequest("Who paid? Pick a member of this trip");

  const splitMode: SplitMode =
    input.splitMode === "exact" ? "exact" : input.splitMode === "shares" ? "shares" : "equal";
  const known = new Map(members.map((member) => [member.id, member]));

  if (splitMode === "exact") {
    const rows = Object.entries(input.exactAmounts ?? {})
      .filter(([, value]) => value !== "" && value !== null && value !== undefined)
      .map(([memberId, value]) => {
        if (!known.has(memberId)) throw badRequest("Exact split includes someone outside the trip");
        const paise = parsePaise(value as string | number);
        if (paise < 0) throw badRequest("Shares cannot be negative");
        return { memberId, paise };
      })
      .filter((row) => row.paise > 0);
    const sum = rows.reduce((total, row) => total + row.paise, 0);
    if (rows.length < 1) throw badRequest("Exact split needs at least one person");
    if (sum !== totalPaise) {
      throw badRequest(`Exact shares add up to ₹${(sum / 100).toFixed(2)}, not ₹${(totalPaise / 100).toFixed(2)}`);
    }
    return {
      payload: {
        title,
        category: input.category,
        totalPaise,
        occurredOn: input.occurredOn,
        paidByMemberId: input.paidByMemberId,
        splitMode,
        audience: "explicit",
        isFixed: Boolean(input.isFixed),
        note: cleanText(input.note),
      },
      participants: rows.map((row) => ({
        id: randomUUID(),
        expenseId: "",
        memberId: row.memberId,
        paise: row.paise,
        weight: 1,
        role: "include" as const,
      })),
    };
  }

  if (splitMode === "shares") {
    const rows = Object.entries(input.shareWeights ?? {})
      .map(([memberId, value]) => {
        if (!known.has(memberId)) throw badRequest("Weighted split includes someone outside the trip");
        const weight = Math.floor(Number(value));
        if (!Number.isFinite(weight) || weight < 0) throw badRequest("Weights must be whole numbers");
        return { memberId, weight };
      })
      .filter((row) => row.weight > 0);
    if (rows.length < 1) throw badRequest("Give at least one person a share");
    return {
      payload: {
        title,
        category: input.category,
        totalPaise,
        occurredOn: input.occurredOn,
        paidByMemberId: input.paidByMemberId,
        splitMode,
        audience: "explicit",
        isFixed: Boolean(input.isFixed),
        note: cleanText(input.note),
      },
      participants: rows.map((row) => ({
        id: randomUUID(),
        expenseId: "",
        memberId: row.memberId,
        paise: null,
        weight: row.weight,
        role: "include" as const,
      })),
    };
  }

  const participants = input.participantIds ?? [];
  for (const memberId of participants) {
    if (!known.has(memberId)) throw badRequest("Split includes someone outside the trip");
  }
  const audience: Audience = input.audience === "explicit" ? "explicit" : "auto";
  if (audience === "explicit" && participants.length < 1) {
    throw badRequest("Choose at least one person for this split");
  }

  return {
    payload: {
      title,
      category: input.category,
      totalPaise,
      occurredOn: input.occurredOn,
      paidByMemberId: input.paidByMemberId,
      splitMode,
      audience,
      isFixed: Boolean(input.isFixed),
      note: cleanText(input.note),
    },
    participants: participants.map((memberId) => ({
      id: randomUUID(),
      expenseId: "",
      memberId,
      paise: null,
      weight: 1,
      role: "include" as "include" | "exclude",
    })),
  };
}

export async function addExpense(repo: Repo, code: string, sessionKey: string, input: ExpenseInput) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const members = await repo.members(trip.id);
  const { payload, participants } = buildExpensePayload(members, input);
  const expenseId = randomUUID();
  const expense = {
    ...payload,
    id: expenseId,
    tripId: trip.id,
    version: 1,
    createdAt: new Date().toISOString(),
  };
  await repo.insertExpense(expense, participants.map((row) => ({ ...row, expenseId })));
  await logActivity(repo, trip, member, "expense", `added ${expense.title} · ${money(expense.totalPaise)}`);
  return (await repo.expenses(trip.id)).find((row) => row.id === expenseId)!;
}

export async function patchExpense(
  repo: Repo,
  code: string,
  sessionKey: string,
  expenseId: string,
  input: ExpenseInput & { version?: number },
) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const existing = (await repo.expenses(trip.id)).find((row) => row.id === expenseId);
  if (!existing) throw notFound("No such expense");
  if (input.version !== undefined && input.version !== existing.version) throw conflict(existing.version);

  const members = await repo.members(trip.id);
  const { payload, participants } = buildExpensePayload(members, input);

  const updated = await repo.updateExpense(
    expenseId,
    { ...payload, splitMode: payload.splitMode },
    participants.map((row) => ({ ...row, expenseId })),
    input.version,
  );
  if (!updated) {
    const fresh = (await repo.expenses(trip.id)).find((row) => row.id === expenseId);
    throw conflict(fresh?.version ?? existing.version);
  }
  await logActivity(repo, trip, member, "expense", `edited ${payload.title} · ${money(payload.totalPaise)}`);
  return (await repo.expenses(trip.id)).find((row) => row.id === expenseId)!;
}

export async function deleteExpense(repo: Repo, code: string, sessionKey: string, expenseId: string) {
  const { trip, member } = await requireMember(repo, code, sessionKey);
  requireOpen(trip);
  const existing = (await repo.expenses(trip.id)).find((row) => row.id === expenseId);
  if (!existing) throw notFound("No such expense");
  await repo.deleteExpense(expenseId);
  await logActivity(repo, trip, member, "expense", `deleted ${existing.title}`);
}

/** Clones the PDF's worked example into the caller's own trip, with the caller as admin. */
export async function cloneDemo(repo: Repo, sessionKey: string, rawName?: string) {
  const demo = buildDemo();
  const tripId = randomUUID();
  const code = newCode();

  const map = new Map<string, string>();
  for (const member of demo.members) map.set(member.id, randomUUID());
  for (const stop of demo.stops) map.set(stop.id, randomUUID());
  for (const expense of demo.expenses) map.set(expense.id, randomUUID());

  // every demo trip uses the same PIN, so "log out and come back" is a known secret
  const demoPin = "1234";
  const members: Member[] = demo.members.map((member) => {
    const isAdmin = member.id === "m_aman";
    const name = isAdmin && rawName ? cleanName(rawName, "name") : member.name;
    return {
      ...member,
      id: map.get(member.id)!,
      tripId,
      anonKey: isAdmin ? sessionKey : "",
      name,
      upiId: "example@upi",
      ...(isAdmin ? pinFields(tripId, name, demoPin) : {}),
      version: 1,
    };
  });

  const trip: Trip = {
    ...demo.trip,
    id: tripId,
    code,
    adminMemberId: map.get("m_aman")!,
    isDemo: true,
    status: "open",
    createdAt: new Date().toISOString(),
  };

  const stops: Stop[] = demo.stops.map((stop) => ({ ...stop, id: map.get(stop.id)!, tripId, version: 1 }));
  const expenses: ExpenseWithLinks[] = demo.expenses.map((expense) => ({
    ...expense,
    id: map.get(expense.id)!,
    tripId,
    paidByMemberId: map.get(expense.paidByMemberId)!,
    version: 1,
    participants: expense.participants.map((row) => ({
      ...row,
      id: randomUUID(),
      expenseId: map.get(expense.id)!,
      memberId: map.get(row.memberId)!,
    })),
  }));

  await repo.insertSnapshot(trip, members, stops, expenses);
  await logActivity(repo, trip, members[0] ?? null, "trip", "started from the demo trip");
  const mine = members.find((member) => member.anonKey === sessionKey)!;
  return { trip, member: publicMember(mine) };
}

/**
 * What a stranger who holds the code may see: who is on the trip, and nothing about money.
 * The join screen needs the names and the count; expenses, balances and UPI ids are private.
 */
export function outsiderView(snapshot: Snapshot): ViewerSnapshot {
  const members = snapshot.members.map((member) => ({
    id: member.id,
    tripId: member.tripId,
    name: member.name,
    anonKey: "",
    joinedDay: member.joinedDay,
    joinedAt: "",
    leftDay: null,
    upiId: null,
    role: member.role,
    version: 0,
  })) as Member[];

  return {
    trip: snapshot.trip,
    members,
    stops: [],
    expenses: [],
    ledger: { totalPaise: 0, people: [], settlement: [], expenses: [], categoryTotals: [], dayTotals: [] },
    me: null,
    serverToday: today(),
    activeToday: [],
    activity: [],
  };
}

export function withLedger(snapshot: Snapshot, me: Member | null, now = today()): ViewerSnapshot {
  return {
    ...snapshot,
    // PIN hashes must never reach a browser, even a member's own
    members: publicMembers(snapshot.members),
    myPin: me ? openPin(me.pinSealed) : null,
    ledger: buildLedger(snapshot),
    me: me ? publicMember(me) : null,
    serverToday: now,
    activeToday: snapshot.members.filter((member) => activeOn(member, now)).map((member) => member.id),
  };
}

export { activeOn };
