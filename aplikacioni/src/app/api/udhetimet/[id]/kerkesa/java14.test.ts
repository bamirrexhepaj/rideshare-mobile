// Java 14 · tri rastet e detyrueshme përmes route-it real dhe src/lib/kerkesat.ts real.
// Databaza është fiktive në memorie: përgjigjet e saj ndjekin pyetjet SQL të kerkesat.ts
// dhe logjikën e funksionit prano_kerkesen nga schema-java12.sql. Llogaritë janë fiktive.
import { beforeEach, describe, expect, test, vi } from "vitest";

type Db = {
  udhetimet: { id: string; nisja: string; vende: number; shofer_id: string }[];
  profilet: { github_id: string; roli: string }[];
  kerkesa: { id: number; ride_id: string; passenger_id: string; status: "pending" | "accepted" }[];
};

const { state, getServerSessionMock } = vi.hoisted(() => ({
  state: { db: null as unknown as Db },
  getServerSessionMock: vi.fn(),
}));

function fakeSql(strings: TemplateStringsArray, ...v: unknown[]) {
  const q = strings.join("?");
  const db = state.db;
  const ride = (id: unknown) => db.udhetimet.find((r) => r.id === id);
  if (q.includes("FROM prano_kerkesen")) {
    const [rideId, requestId, driverId] = v as [string, number, string];
    const r = ride(rideId);
    const out = (outcome: string, status: string | null = null, seats: number | null = null) =>
      [{ request_id: String(requestId), request_status: status, seats_left: seats, outcome }];
    if (!r) return out("not_found");
    const roli = db.profilet.find((p) => p.github_id === r.shofer_id)?.roli;
    if (r.shofer_id !== driverId || roli !== "shofer") return out("forbidden");
    const k = db.kerkesa.find((x) => x.id === requestId && x.ride_id === rideId);
    if (!k) return out("not_found");
    if (k.status === "accepted") return out("already_accepted", k.status, r.vende);
    if (r.vende <= 0) return out("no_seats", k.status, r.vende);
    k.status = "accepted";
    r.vende -= 1;
    return out("accepted", k.status, r.vende);
  }
  if (q.includes("INSERT INTO kerkesa_udhetimi")) {
    const [rideId, passengerId] = v as [string, string];
    let k = db.kerkesa.find((x) => x.ride_id === rideId && x.passenger_id === passengerId);
    if (!k) db.kerkesa.push((k = { id: db.kerkesa.length + 1, ride_id: rideId, passenger_id: passengerId, status: "pending" }));
    return [{ id: String(k.id), ride_id: k.ride_id, status: k.status }];
  }
  if (q.includes("SELECT vende, shofer_id FROM udhetimet")) return db.udhetimet.filter((r) => r.id === v[0]);
  throw new Error(`Pyetje SQL e papritur: ${q}`);
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getSql: () => fakeSql }));
vi.mock("next-auth", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

import { POST } from "./route";

const as = (githubId: string | null) =>
  getServerSessionMock.mockResolvedValue(githubId ? { user: { githubId } } : null);
const post = (body: unknown, id = "j14-ride") =>
  POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
const snapshot = () => JSON.stringify(state.db);

describe("Java 14 · rrjedha e kërkesës dhe pranimit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.db = {
      udhetimet: [{ id: "j14-ride", nisja: "Prishtinë", vende: 1, shofer_id: "j14-shofer" }],
      profilet: [
        { github_id: "j14-shofer", roli: "shofer" },
        { github_id: "j14-shofer2", roli: "shofer" },
      ],
      kerkesa: [],
    };
  });

  test("kërkesa e suksesshme: udhëtari dërgon, shoferi pronar pranon, vendet zvogëlohen me 1", async () => {
    as("j14-udhetar1");
    const sent = await post({ action: "request" });
    expect(sent.status).toBe(200);
    const { request } = await sent.json();
    expect(request.status).toBe("pending");

    as("j14-shofer");
    const accepted = await post({ action: "accept", requestId: request.id });
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ status: "accepted", seats: 0, outcome: "accepted" });
    expect(state.db.udhetimet[0].vende).toBe(0);
    expect(state.db.kerkesa[0].status).toBe("accepted");

    // Pranimi i përsëritur nuk zbret vendet dy herë.
    const again = await post({ action: "accept", requestId: request.id });
    expect((await again.json()).outcome).toBe("already_accepted");
    expect(state.db.udhetimet[0].vende).toBe(0);
  });

  test("mungesa e vendeve: pranimi i ri refuzohet me 409 dhe vendet nuk bëhen negative", async () => {
    state.db.kerkesa.push(
      { id: 1, ride_id: "j14-ride", passenger_id: "j14-udhetar1", status: "pending" },
      { id: 2, ride_id: "j14-ride", passenger_id: "j14-udhetar2", status: "pending" },
    );
    as("j14-shofer");
    expect((await post({ action: "accept", requestId: 1 })).status).toBe(200);
    const full = await post({ action: "accept", requestId: 2 });
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ error: "no_seats" });
    expect(state.db.udhetimet[0].vende).toBe(0);
    expect(state.db.kerkesa[1].status).toBe("pending");

    // Edhe kërkesa e re nga udhëtar tjetër refuzohet kur s'ka vende.
    as("j14-udhetar3");
    expect((await post({ action: "request" })).status).toBe(409);
    expect(state.db.kerkesa).toHaveLength(2);
  });

  test("veprimi pa leje: pa sesion ose me përdorues jo-pronar refuzohet dhe databaza mbetet e pandryshuar", async () => {
    state.db.kerkesa.push({ id: 1, ride_id: "j14-ride", passenger_id: "j14-udhetar1", status: "pending" });
    const before = snapshot();

    as(null);
    expect((await post({ action: "accept", requestId: 1 })).status).toBe(401);
    expect((await post({ action: "request" })).status).toBe(401);

    as("j14-shofer2"); // shofer, por jo pronar i udhëtimit
    expect((await post({ action: "accept", requestId: 1 })).status).toBe(403);

    as("j14-udhetar1"); // udhëtari nuk mund ta pranojë vetë kërkesën
    expect((await post({ action: "accept", requestId: 1, role: "shofer", ownerId: "j14-udhetar1" })).status).toBe(403);

    expect(snapshot()).toBe(before);
  });
});
