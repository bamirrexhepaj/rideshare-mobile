import { beforeEach, describe, expect, test, vi } from "vitest";

const { getServerSessionMock, pranoMock, krijoMock } = vi.hoisted(() => ({
  getServerSessionMock: vi.fn(),
  pranoMock: vi.fn(),
  krijoMock: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/kerkesat", () => ({ pranoKerkesen: pranoMock, krijoKerkesen: krijoMock, lexogjendjen: vi.fn() }));

import { POST } from "./route";
import { isRideId, parseRequestId } from "@/lib/validimi";

const post = (body: unknown, id = "1") => POST(
  new Request("http://localhost", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
  { params: Promise.resolve({ id }) },
);

describe("Java 12 · POST /api/udhetimet/[id]/kerkesa", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerSessionMock.mockResolvedValue({ user: { githubId: "driver-1" } });
  });

  test("401 pa sesion, pa thirrur databazën", async () => {
    getServerSessionMock.mockResolvedValue(null);
    const response = await post({ action: "accept", requestId: "5" });
    expect(response.status).toBe(401);
    expect(pranoMock).not.toHaveBeenCalled();
  });

  test.each([["abc"], ["1e2"], [" 5"], [true], [0], [-3], ["9".repeat(20)], [null], [1.5]])(
    "400 për requestId të pavlefshëm %j", async (requestId) => {
      const response = await post({ action: "accept", requestId });
      expect(response.status).toBe(400);
      expect(pranoMock).not.toHaveBeenCalled();
    });

  test("400 për ID udhëtimi, JSON ose veprim të pavlefshëm", async () => {
    expect((await post({ action: "accept", requestId: "5" }, "1;DROP")).status).toBe(400);
    expect((await post("{bad json")).status).toBe(400);
    expect((await post({ action: "hack" })).status).toBe(400);
    expect(pranoMock).not.toHaveBeenCalled();
    expect(krijoMock).not.toHaveBeenCalled();
  });

  test("identiteti vjen nga sesioni; role/ownerId/vende të klientit injorohen", async () => {
    pranoMock.mockResolvedValue({ request_id: "5", request_status: "accepted", seats_left: 1, outcome: "accepted" });
    const response = await post({ action: "accept", requestId: "5", role: "shofer", ownerId: "x", userId: "x", vende: 99 });
    expect(pranoMock).toHaveBeenCalledWith("1", 5, "driver-1");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "accepted", seats: 1, outcome: "accepted" });
  });

  test.each([["forbidden", 403], ["not_found", 404], ["no_seats", 409]])(
    "rezultati %s jep %i", async (outcome, status) => {
      pranoMock.mockResolvedValue({ request_id: "5", request_status: null, seats_left: null, outcome });
      expect((await post({ action: "accept", requestId: 5 })).status).toBe(status);
    });

  test("gabimi i databazës nuk jep sukses", async () => {
    pranoMock.mockRejectedValue(new Error("db"));
    expect((await post({ action: "accept", requestId: 5 })).status).toBe(503);
  });

  test("validatorët ndjekin formatin e skemës", () => {
    expect(isRideId("1")).toBe(true);
    expect(isRideId("j12-run-a")).toBe(true);
    expect(isRideId("../1")).toBe(false);
    expect(parseRequestId("42")).toBe(42);
    expect(parseRequestId(42)).toBe(42);
    expect(parseRequestId("042")).toBeNull();
  });
});
