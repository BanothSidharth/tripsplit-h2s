import type { NextRequest } from "next/server";
import { readJson, route, sessionKeyFor, sessionKeyOf } from "@/lib/api";
import { memberFor, patchTrip, snapshotByCode, withLedger, type TripPatch } from "@/lib/service";
import { getRepo } from "@/lib/store";

type Context = { params: Promise<{ code: string }> };

export async function GET(req: NextRequest, context: Context) {
  const { code } = await context.params;
  const key = sessionKeyOf(req);
  return route(async () => {
    const repo = getRepo();
    const snapshot = await snapshotByCode(repo, code);
    const me = key ? await memberFor(repo, code, key) : null;
    return withLedger(snapshot, me);
  });
}

export async function PATCH(req: NextRequest, context: Context) {
  const { code } = await context.params;
  const { key, isNew } = sessionKeyFor(req);
  return route(async () => {
    const body = await readJson<TripPatch>(req);
    const trip = await patchTrip(getRepo(), code, key, body);
    return { trip };
  }, isNew ? key : key);
}
