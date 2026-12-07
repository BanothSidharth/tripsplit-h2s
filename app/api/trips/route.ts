import type { NextRequest } from "next/server";
import { readJson, route, sessionKeyFor } from "@/lib/api";
import { createTrip, type CreateTripInput } from "@/lib/service";
import { getRepo } from "@/lib/store";

export async function POST(req: NextRequest) {
  const { key } = sessionKeyFor(req);
  return route(async () => {
    const body = await readJson<Partial<CreateTripInput> & { adminName?: string }>(req);
    const { trip, member } = await createTrip(
      getRepo(),
      {
        name: body.name ?? "",
        origin: body.origin ?? "",
        destination: body.destination ?? "",
        startDay: body.startDay ?? "",
        endDay: body.endDay ?? "",
        currency: body.currency,
        adminName: body.adminName ?? "",
      },
      key,
    );
    return { code: trip.code, trip, member };
  }, key);
}
