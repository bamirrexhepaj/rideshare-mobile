import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { krijoKerkesen, lexogjendjen, pranoKerkesen } from "@/lib/kerkesat";
import { isRideId, parseRequestId } from "@/lib/validimi";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user.githubId) return fail("unauthorized", 401);
  const { id } = await params;
  if (!isRideId(id)) return fail("invalid", 400);
  try {
    const state = await lexogjendjen(id, session.user.githubId);
    if (!state) return fail("not_found", 404);
    return Response.json(state, { headers });
  } catch {
    return fail("unavailable", 503);
  }
}

// Identiteti vjen vetëm nga sesioni; pronari nga udhëtimi në databazë.
// Fushat role, ownerId, userId ose vende nga klienti nuk lexohen fare.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user.githubId) return fail("unauthorized", 401);
  const { id } = await params;
  if (!isRideId(id)) return fail("invalid", 400);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid", 400);
  const { action, requestId: rawRequestId } = body as { action?: unknown; requestId?: unknown };
  try {
    if (action === "accept") {
      const requestId = parseRequestId(rawRequestId);
      if (requestId === null) return fail("invalid", 400);
      const result = await pranoKerkesen(id, requestId, session.user.githubId);
      if (!result || result.outcome === "not_found") return fail("not_found", 404);
      if (result.outcome === "forbidden") return fail("forbidden", 403);
      if (result.outcome === "no_seats") return fail("no_seats", 409);
      if (result.outcome !== "accepted" && result.outcome !== "already_accepted") return fail("unavailable", 503);
      return Response.json({ status: result.request_status, seats: result.seats_left, outcome: result.outcome }, { headers });
    }
    if (action !== "request") return fail("invalid", 400);
    const result = await krijoKerkesen(id, session.user.githubId);
    if ("error" in result && result.error) {
      return fail(result.error, { not_found: 404, forbidden: 403, no_seats: 409 }[result.error]);
    }
    return Response.json(result, { headers });
  } catch {
    return fail("unavailable", 503);
  }
}
