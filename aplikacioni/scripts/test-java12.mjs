// Java 12 · prova reale ndaj serverit Next.js dhe Neon PostgreSQL.
// Përdorimi (serveri duhet të jetë aktiv me të njëjtat env):
//   node --env-file=.env.local scripts/test-java12.mjs [http://localhost:3000]
// Krijon vetëm të dhëna fiktive me prefiks "j12-"; nuk prek udhëtime reale.
// Sesionet janë JWT NextAuth të nënshkruar me NEXTAUTH_SECRET të serverit për
// llogari testimi fiktive; asnjë token nuk printohet.
import { neon } from "@neondatabase/serverless";
import { encode } from "next-auth/jwt";

const BASE = process.argv[2] ?? "http://localhost:3000";
const { DATABASE_URL, NEXTAUTH_SECRET } = process.env;
if (!DATABASE_URL || !NEXTAUTH_SECRET) throw new Error("DATABASE_URL ose NEXTAUTH_SECRET mungon");
const sql = neon(DATABASE_URL);
const run = `j12-${Date.now().toString(36)}`;
const user = { owner: `${run}-shofer`, other: `${run}-shofer2`, p1: `${run}-udhetar1`, p2: `${run}-udhetar2` };
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`); };

const cookies = {};
for (const [key, githubId] of Object.entries(user)) {
  const token = await encode({ token: { sub: githubId, name: githubId, githubId }, secret: NEXTAUTH_SECRET, maxAge: 3600 });
  cookies[key] = `next-auth.session-token=${token}`;
}

async function call(rideId, body, who, method = "POST") {
  const started = performance.now();
  const response = await fetch(`${BASE}/api/udhetimet/${encodeURIComponent(rideId)}/kerkesa`, {
    method,
    headers: { "Content-Type": "application/json", ...(who ? { Cookie: cookies[who] } : {}) },
    body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
  const json = await response.json().catch(() => null);
  return { status: response.status, json, started, ended: performance.now() };
}

async function ride(suffix, seats, passengers) {
  const id = `${run}-${suffix}`;
  await sql`INSERT INTO udhetimet (id, nisja, destinacioni, ora, vendtakimi, vende, shofer_id)
    VALUES (${id}, 'Test J12', 'AAB', '08:00', 'Test', ${seats}, ${user.owner})`;
  const requests = [];
  for (const p of passengers) {
    const rows = await sql`INSERT INTO kerkesa_udhetimi (ride_id, passenger_id) VALUES (${id}, ${user[p]}) RETURNING id::text`;
    requests.push(rows[0].id);
  }
  return { id, requests };
}

async function state(rideId) {
  const [r] = await sql`SELECT vende FROM udhetimet WHERE id = ${rideId}`;
  const reqs = await sql`SELECT id::text, status FROM kerkesa_udhetimi WHERE ride_id = ${rideId} ORDER BY id`;
  const [n] = await sql`SELECT count(*)::int AS n FROM njoftimet n JOIN kerkesa_udhetimi k ON k.id = n.request_id WHERE k.ride_id = ${rideId}`;
  return { vende: r.vende, requests: reqs.map((x) => `${x.id}:${x.status}`).join(","), njoftime: n.n };
}

await sql`INSERT INTO profilet (github_id, emri, roli) VALUES
  (${user.owner}, 'J12 shofer pronar', 'shofer'), (${user.other}, 'J12 shofer tjetër', 'shofer'),
  (${user.p1}, 'J12 udhëtar 1', 'udhetar'), (${user.p2}, 'J12 udhëtar 2', 'udhetar')`;
console.log(`Run: ${run} · server: ${BASE}`);

// ---------------- RASTI 1
console.log("\n=== RASTI 1 · Pranimi i vlefshëm");
const r1 = await ride("r1", 2, ["p1"]);
console.log(`Udhëtimi ${r1.id}, kërkesa ${r1.requests[0]}, para: ${JSON.stringify(await state(r1.id))}`);
await call(r1.id, null, "owner", "GET"); // ngroh rrugën në dev
const a1 = await call(r1.id, { action: "accept", requestId: r1.requests[0] }, "owner");
let s1 = await state(r1.id);
console.log(`Pranimi: HTTP ${a1.status} ${JSON.stringify(a1.json)} · Neon: ${JSON.stringify(s1)}`);
check("R1 pranimi 200 dhe accepted", a1.status === 200 && a1.json?.status === "accepted");
check("R1 vendet 2 → 1 në Neon", s1.vende === 1 && s1.requests.endsWith(":accepted") && s1.njoftime === 1);
const a1b = await call(r1.id, { action: "accept", requestId: r1.requests[0] }, "owner");
s1 = await state(r1.id);
console.log(`Përsëritja: HTTP ${a1b.status} ${JSON.stringify(a1b.json)} · Neon: ${JSON.stringify(s1)}`);
check("R1 përsëritja nuk konsumon vend tjetër (mbetet 1, 1 njoftim)", a1b.status === 200 && s1.vende === 1 && s1.njoftime === 1);
const g1p = await call(r1.id, null, "p1", "GET");
const g1d = await call(r1.id, null, "owner", "GET");
console.log(`Rilexim udhëtari: ${JSON.stringify(g1p.json)} · shoferi: vende=${g1d.json?.ride?.vende}`);
check("R1 të dy pamjet lexojnë accepted dhe 1 vend", g1p.json?.requests?.[0]?.status === "accepted" && g1p.json?.ride?.vende === 1 && g1d.json?.ride?.vende === 1);

// ---------------- RASTI 2
console.log("\n=== RASTI 2 · Veprimi i palejuar");
const r2 = await ride("r2", 2, ["p1"]);
const before2 = await state(r2.id);
console.log(`Udhëtimi ${r2.id}, kërkesa ${r2.requests[0]}, para: ${JSON.stringify(before2)}`);
const tries = [
  ["ID me format të gabuar (shofer pronar)", r2.id, { action: "accept", requestId: "abc" }, "owner", 400],
  ["ID e udhëtimit e pavlefshme", "1;DROP TABLE", { action: "accept", requestId: r2.requests[0] }, "owner", 400],
  ["Pa sesion", r2.id, { action: "accept", requestId: r2.requests[0] }, null, 401],
  ["Sesioni i udhëtarit", r2.id, { action: "accept", requestId: r2.requests[0] }, "p1", 403],
  ["Shofer që nuk është pronar", r2.id, { action: "accept", requestId: r2.requests[0] }, "other", 403],
  ["Udhëtar me role/ownerId/userId/vende të manipuluara", r2.id, { action: "accept", requestId: r2.requests[0], role: "shofer", ownerId: user.owner, userId: user.owner, vende: 99 }, "p1", 403],
  ["Shofer tjetër me ownerId të pronarit", r2.id, { action: "accept", requestId: r2.requests[0], ownerId: user.owner, shofer_id: user.owner }, "other", 403],
  ["Kërkesë që nuk ekziston (pronari)", r2.id, { action: "accept", requestId: "999999999999" }, "owner", 404],
  ["Kërkesë e udhëtimit tjetër (r1) nën r2", r2.id, { action: "accept", requestId: r1.requests[0] }, "owner", 404],
];
for (const [name, rideId, body, who, expected] of tries) {
  const res = await call(rideId, body, who);
  check(`R2 ${name} → ${expected}`, res.status === expected, `HTTP ${res.status} ${JSON.stringify(res.json)}`);
}
const after2 = await state(r2.id);
console.log(`Neon pas: ${JSON.stringify(after2)}`);
check("R2 databaza e pandryshuar (2 vende, pending, 0 njoftime)", JSON.stringify(before2) === JSON.stringify(after2) && after2.vende === 2);
check("R2 r1 i pandryshuar", (await state(r1.id)).vende === 1);

// ---------------- RASTI 3
async function race(label, suffix, order) {
  console.log(`\n=== RASTI 3 · Vendi i fundit (${label})`);
  const r = await ride(suffix, 1, ["p1", "p2"]);
  console.log(`Udhëtimi ${r.id}, kërkesat ${r.requests.join(" & ")}, para: ${JSON.stringify(await state(r.id))}`);
  await call(r.id, null, "owner", "GET");
  const ids = order.map((i) => r.requests[i]);
  const responses = await Promise.all(ids.map((id) => call(r.id, { action: "accept", requestId: id }, "owner")));
  const [x, y] = responses;
  const overlap = x.started < y.ended && y.started < x.ended;
  responses.forEach((res, i) => console.log(`  kërkesa ${ids[i]}: HTTP ${res.status} ${JSON.stringify(res.json)} · ${res.started.toFixed(1)}→${res.ended.toFixed(1)} ms`));
  const st = await state(r.id);
  console.log(`  Neon: ${JSON.stringify(st)}`);
  check(`R3 ${label}: thirrjet u mbivendosën`, overlap);
  check(`R3 ${label}: një 200 dhe një 409`, responses.map((z) => z.status).sort().join() === "200,409");
  const accepted = (st.requests.match(/:accepted/g) ?? []).length;
  const pending = (st.requests.match(/:pending/g) ?? []).length;
  check(`R3 ${label}: 1 accepted, 1 pending, 0 vende, 1 njoftim`, accepted === 1 && pending === 1 && st.vende === 0 && st.njoftime === 1);
  const loser = ids[responses.findIndex((z) => z.status === 409)];
  const again = await call(r.id, { action: "accept", requestId: loser }, "owner");
  const st2 = await state(r.id);
  check(`R3 ${label}: pranim i ri me 0 vende refuzohet (409, pa ndryshim)`, again.status === 409 && JSON.stringify(st2) === JSON.stringify(st), `HTTP ${again.status}`);
  const v1 = await call(r.id, null, "p1", "GET"); const v2 = await call(r.id, null, "p2", "GET");
  console.log(`  udhëtari 1 lexon: ${v1.json?.requests?.[0]?.status}, vende ${v1.json?.ride?.vende} · udhëtari 2 lexon: ${v2.json?.requests?.[0]?.status}, vende ${v2.json?.ride?.vende}`);
}
await race("rendi A→B", "r3a", [0, 1]);
await race("rendi B→A", "r3b", [1, 0]);

if (process.env.J12_CLEANUP === "1") {
  await sql`DELETE FROM udhetimet WHERE id LIKE ${run + "-%"}`;
  await sql`DELETE FROM profilet WHERE github_id LIKE ${run + "-%"}`;
  console.log("\nTë dhënat fiktive u fshinë.");
}
const passed = results.filter((r) => r.ok).length;
console.log(`\nRezultati: ${passed}/${results.length} PASS · run ${run}`);
process.exit(passed === results.length ? 0 : 1);
