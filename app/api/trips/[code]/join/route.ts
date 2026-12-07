import type { NextRequest } from "next/server";
import { readJson, route, sessionKeyFor } from "@/lib/api";
import { joinTrip } from "@/lib/service";
import { getRepo } from "@/lib/store";

type Context = { params: Promise<{ code: string }> };

export async function POST(req: NextRequest, context: Context) {
  const { code } = await context.params;
  const { key } = sessionKeyFor(req);
  return route(async () => {
    const body = await readJson<{ name?: string }>(req);
    const { trip, member } = await joinTrip(getRepo(), code, body.name ?? "", key);
    return { code: trip.code, trip, member };
  }, key);
}
