import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MemoryRepo } from "../lib/store/memory";
import * as service from "../lib/service";
import { ApiError } from "../lib/errors";
import { buildLedger } from "../lib/ledger";
import { addDays } from "../lib/dates";

const ADMIN = "session-admin";
const RIYA = "session-riya";
const NEHA = "session-neha";

async function freshTrip() {
  const repo = new MemoryRepo();
  const { trip } = await service.createTrip(
    repo,
    {
      name: "Rajasthan Trip",
      origin: "Delhi",
      destination: "Udaipur",
      startDay: "2026-11-14",
      endDay: "2026-11-19",
      adminName: "Aman",
    },
    ADMIN,
  );
  const riya = await service.joinTrip(repo, trip.code, "Riya", RIYA);
  return { repo, trip, code: trip.code, riya: riya.member };
}

describe("concurrent edits (Section 5, row 7)", () => {
  it("rejects a stale write with a 409 instead of silently overwriting", async () => {
    const { repo, code } = await freshTrip();
    const expense = await service.addExpense(repo, code, ADMIN, {
      title: "Dinner",
      category: "food",
      amount: "2400",
      occurredOn: "2026-11-15",
      paidByMemberId: (await service.getSnapshot(repo, code))!.trip.adminMemberId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
    });

    // Two browsers both start from version 1.
    await service.patchExpense(repo, code, ADMIN, expense.id, {
      title: "Dinner (Aman)",
      category: "food",
      amount: "2400",
      occurredOn: "2026-11-15",
      paidByMemberId: expense.paidByMemberId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
      version: 1,
    });

    await assert.rejects(
      () =>
        service.patchExpense(repo, code, RIYA, expense.id, {
          title: "Dinner (Riya)",
          category: "food",
          amount: "2400",
          occurredOn: "2026-11-15",
          paidByMemberId: expense.paidByMemberId,
          splitMode: "equal",
          audience: "auto",
          participantIds: [],
          version: 1,
        }),
      (error: unknown) => error instanceof ApiError && error.status === 409,
    );

    const snapshot = (await service.getSnapshot(repo, code))!;
    assert.equal(snapshot.expenses.length, 1);
    assert.equal(snapshot.expenses[0].title, "Dinner (Aman)");
  });
});

describe("route editing (Section 5, rows 8 and 9)", () => {
  it("inserts a stop in the middle without disturbing the rest of the route", async () => {
    const { repo, code } = await freshTrip();
    const pushkar = await service.addStop(repo, code, ADMIN, { name: "Pushkar" });
    const snapshot = (await service.getSnapshot(repo, code))!;
    assert.deepEqual(snapshot.stops.map((stop) => stop.name), ["Delhi", "Pushkar", "Udaipur"]);
    const jaipur = snapshot.stops[0];

    const ajmer = await service.addStop(repo, code, ADMIN, {
      name: "Ajmer",
      afterStopId: jaipur.id,
      modeToNext: "bus",
    });

    const after = (await service.getSnapshot(repo, code))!;
    assert.deepEqual(
      after.stops.map((stop) => stop.name),
      ["Delhi", "Ajmer", "Pushkar", "Udaipur"],
    );
    assert.equal(after.stops[0].modeToNext, "train");
    assert.equal(after.stops.find((stop) => stop.id === ajmer.id)!.position, 2);
    assert.equal(after.stops.find((stop) => stop.id === pushkar.id)!.position, 3);
    assert.equal(after.stops.find((stop) => stop.id === jaipur.id)!.position, 1);
  });

  it("saves a changed travel mode and nothing about money moves", async () => {
    const { repo, code } = await freshTrip();
    const snapshot = (await service.getSnapshot(repo, code))!;
    const delhi = snapshot.stops[0];
    assert.equal(delhi.modeToNext, "train");

    await service.patchStop(repo, code, RIYA, delhi.id, { modeToNext: "flight", version: delhi.version });
    const after = (await service.getSnapshot(repo, code))!;
    assert.equal(after.stops[0].modeToNext, "flight");
    assert.equal(after.stops[0].name, "Delhi");
    assert.equal(after.expenses.length, 0);
  });
});

describe("home page trip list", () => {
  it("lists only the trips this session actually belongs to", async () => {
    const { repo, code } = await freshTrip();
    const mine = await repo.tripsBySession(ADMIN);
    const riyas = await repo.tripsBySession(RIYA);
    const strangers = await repo.tripsBySession("session-nobody");

    assert.equal(mine.length, 1);
    assert.equal(mine[0].code, code);
    assert.equal(riyas.length, 1);
    assert.equal(riyas[0].code, code);
    assert.equal(strangers.length, 0);
  });
});

describe("membership windows", () => {
  it("does not charge a member for days after they left", async () => {
    const { repo, code } = await freshTrip();
    const before = (await service.getSnapshot(repo, code))!;
    const adminId = before.trip.adminMemberId;
    const riyaId = before.members.find((member) => member.name === "Riya")!.id;
    const day = service.today();

    await service.addExpense(repo, code, ADMIN, {
      title: "Hotel",
      category: "stay",
      amount: "3000",
      occurredOn: day,
      paidByMemberId: adminId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
    });

    const riya = (await service.getSnapshot(repo, code))!.members.find((member) => member.id === riyaId)!;
    await service.patchMember(repo, code, ADMIN, riyaId, { leftDay: day, version: riya.version });

    await service.addExpense(repo, code, ADMIN, {
      title: "Dinner",
      category: "food",
      amount: "1000",
      occurredOn: addDays(day, 1),
      paidByMemberId: adminId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
    });

    const snapshot = (await service.getSnapshot(repo, code))!;
    const ledger = buildLedger(snapshot);
    const riyaRow = ledger.people.find((person) => person.memberId === riyaId)!;
    assert.equal(riyaRow.consumedPaise, 150_000); // only the hotel, not the later dinner
    assert.equal(riyaRow.netPaise, -150_000);
    assert.equal(ledger.people.reduce((sum, person) => sum + person.netPaise, 0), 0);
  });

  it("only the admin can close a trip, and a closed trip refuses new expenses", async () => {
    const { repo, code } = await freshTrip();
    const snapshot = (await service.getSnapshot(repo, code))!;

    await assert.rejects(
      () => service.patchTrip(repo, code, RIYA, { status: "closed" }),
      (error: unknown) => error instanceof ApiError && error.status === 403,
    );

    await service.patchTrip(repo, code, ADMIN, { status: "closed", version: snapshot.trip.version });

    await assert.rejects(
      () =>
        service.addExpense(repo, code, ADMIN, {
          title: "Late bill",
          category: "food",
          amount: "500",
          occurredOn: "2026-11-16",
          paidByMemberId: snapshot.trip.adminMemberId,
          splitMode: "equal",
          audience: "auto",
          participantIds: [],
        }),
      (error: unknown) => error instanceof ApiError && error.status === 409,
    );

    await service.patchTrip(repo, code, ADMIN, { status: "open", version: snapshot.trip.version + 1 });
    const reopened = await service.addExpense(repo, code, ADMIN, {
      title: "Late bill",
      category: "food",
      amount: "500",
      occurredOn: "2026-11-16",
      paidByMemberId: snapshot.trip.adminMemberId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
    });
    assert.ok(reopened.id);
  });

  it("a joiner today is charged only from today, and never before", async () => {
    const { repo, code } = await freshTrip();
    const snapshot = (await service.getSnapshot(repo, code))!;
    const neha = await service.joinTrip(repo, code, "Neha", NEHA);
    assert.equal(neha.member.joinedDay, service.today());

    await service.addExpense(repo, code, ADMIN, {
      title: "Yesterday's dinner",
      category: "food",
      amount: "900",
      occurredOn: "2026-11-15",
      paidByMemberId: snapshot.trip.adminMemberId,
      splitMode: "equal",
      audience: "auto",
      participantIds: [],
    });

    const ledger = buildLedger((await service.getSnapshot(repo, code))!);
    const nehaRow = ledger.people.find((person) => person.memberId === neha.member.id)!;
    assert.equal(nehaRow.consumedPaise, 0);
  });
});
