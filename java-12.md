# RideShare — Java 12 · Validimi dhe siguria mobile

## Çfarë ndërtova
Forcova rrugën ekzistuese të pranimit nga java 10 (`POST /api/udhetimet/[id]/kerkesa` me `action: "accept"`) dhe funksionin PostgreSQL `prano_kerkesen`. Nuk krijova rrugë të dytë pranimi.

- **Validimi:** ID-ja e udhëtimit në URL duhet të ndjekë formatin TEXT të skemës (`^[A-Za-z0-9_-]{1,64}$`). ID-ja e kërkesës duhet të jetë numër i plotë pozitiv BIGSERIAL (`^[1-9]\d{0,15}$`). Më parë `Number(body.requestId)` pranonte `true`, `"1e2"` ose `" 5"`. JSON i prishur dhe `action` e panjohur tani japin 400. Më parë JSON i prishur krijonte kërkesë vendi.
- **Autentikimi:** identiteti merret vetëm nga `getServerSession` (NextAuth JWT) në server. Pa sesion → 401, para çdo leximi nga databaza.
- **Autorizimi:** pronari merret nga `udhetimet.shofer_id` në databazë dhe duhet të ketë `roli = 'shofer'`. Fushat `role`, `ownerId`, `userId` ose `vende` nga klienti nuk lexohen fare. Funksionit i kalohen vetëm ID-ja e udhëtimit, ID-ja e kërkesës dhe ID-ja e sesionit.
- **Atomiciteti:** funksioni i ri `prano_kerkesen(p_ride_id, p_request_id, p_driver_id)` bllokon rreshtin e udhëtimit `FOR UPDATE`, pastaj kërkesën `FOR UPDATE`, dhe brenda të njëjtit transaksion kontrollon: pronarin, që kërkesa i përket këtij udhëtimi, statusin `pending` dhe vendet > 0. Pastaj ul vendin (`WHERE vende > 0`), pranon kërkesën (`WHERE status = 'pending'`) dhe shton njoftimin e javës 11 (`ON CONFLICT DO NOTHING`, pa dyfishim). Numri i rreshtave kontrollohet me `GET DIAGNOSTICS ROW_COUNT`. Nëse nuk është 1, `RAISE EXCEPTION` kthen mbrapsht gjithë ndryshimin dhe API jep 503, jo sukses.
- **Përsëritja:** e njëjta ID e pranuar kthen `already_accepted` (200) pa ulur vend tjetër. Kërkesa tjetër me 0 vende → 409.
- **Ndërfaqja:** butoni çaktivizohet dhe shfaq "Po ruhet..." gjatë pranimit. Suksesi shfaqet vetëm pas përgjigjes së serverit. Mesazhet janë të qarta për 400/401/403/404/409, dhe pas 409 bëhet rilexim i menjëhershëm. Polling-u 5 sekondësh i javës 10 ripërdoret.

**Pse fshehja e butonit nuk mjafton:** kushdo me sesion mund ta thërrasë rrugën HTTP drejtpërdrejt (fetch, curl, DevTools), dhe dy klikime ose dy pajisje mund të nisin pranime paralelisht. Garancia duhet të jetë në server dhe në databazë.

## Përgatitja
Skripti `aplikacioni/scripts/test-java12.mjs` krijon vetëm të dhëna fiktive me prefiks `j12-<run>`:
- shoferi pronar `j12-<run>-shofer` (`roli = shofer`), shoferi tjetër `j12-<run>-shofer2`, udhëtarët `j12-<run>-udhetar1` dhe `j12-<run>-udhetar2`;
- udhëtimi `j12-<run>-r1` me 2 vende dhe 1 kërkesë pending (Rasti 1), `j12-<run>-r2` me 2 vende dhe 1 kërkesë pending (Rasti 2), `j12-<run>-r3a` dhe `j12-<run>-r3b` me 1 vend dhe 2 kërkesa pending nga dy udhëtarë të ndryshëm (Rasti 3, dy rende).

Sesionet e ndara janë JWT NextAuth të nënshkruar me `NEXTAUTH_SECRET` të serverit, një për çdo llogari testimi. Token-et, cookies dhe `DATABASE_URL` nuk printohen dhe nuk publikohen. Udhëtimet reale `1`, `2`, `3` nuk preken.

**Gjendja:** në këtë workspace nuk ishte i disponueshëm `.env.local` me `DATABASE_URL` dhe `NEXTAUTH_SECRET`, prandaj të dhënat fiktive **nuk u krijuan ende në Neon** dhe nuk ka ID reale për të raportuar.

## Provat që bëra
### Rasti 1 · Pranimi i vlefshëm
- **Hapat:** Udhëtimi `j12-<run>-r1` (2 vende) dhe kërkesa pending. Shoferi pronar thërret `POST {action:"accept", requestId}`, pastaj e përsërit, dhe të dy sesionet rilexojnë me GET.
- **Pritshmëria:** 200 `accepted`, vendet 2 → 1 në Neon, 1 njoftim. Përsëritja jep 200 `already_accepted`, vendet mbeten 1 dhe njoftimi nuk dyfishohet. Udhëtari lexon `accepted` dhe 1 vend.
- ID e udhëtimit dhe kërkesës, vendet para/pas: **NOT VERIFIED.** Prova në Neon nuk u ekzekutua (mungon `DATABASE_URL`).
- Veprimi, përgjigjja reale dhe gjendja e ruajtur: **NOT VERIFIED.**
- Çfarë pa udhëtari pas rileximit: **NOT VERIFIED.**
- Përsëritja me të njëjtën ID dhe numri i vendeve: **NOT VERIFIED** në databazë. Testi unit konfirmon vetëm se rruga kthen 200 kur funksioni kthen `already_accepted`.

### Rasti 2 · Serveri refuzon veprimin e palejuar
- **Si e thirre veprimin:** skripti thërret rrugën reale HTTP të serverit me sesionin e udhëtarit, pa sesion, me shofer jo-pronar, me ID të gabuar dhe me fusha të manipuluara (`role: "shofer"`, `ownerId`, `userId`, `vende: 99`).
- **Pritshmëria:** ID e gabuar → 400, pa sesion → 401, udhëtar ose shofer tjetër (edhe me fusha të manipuluara) → 403, kërkesë që nuk ekziston ose e një udhëtimi tjetër → 404. Databaza mbetet 2 vende, `pending`, 0 njoftime.
- **Vëzhgimi real (pa databazë):** ndaj serverit real `npm run dev` në `http://localhost:3000`, `POST /api/udhetimet/1/kerkesa` pa sesion me `{"action":"accept","requestId":"5"}` u kthye **HTTP 401**. Rruga ndalet para çdo thirrjeje në databazë.
- Kodi/mesazhi real për 400/403/404 dhe vendet e pandryshuara në Neon: **NOT VERIFIED** ndaj serverit real me databazë. Të verifikuara vetëm me testet unit të rrugës (`route.test.ts`): 400 për 9 forma të gabuara të `requestId`, për ID udhëtimi `1;DROP`, JSON të prishur dhe veprim të panjohur, pa thirrur funksionin e pranimit. 403/404/409 përcaktohen nga rezultati i funksionit. Funksioni thirret me `("1", 5, "driver-1")` edhe kur klienti dërgon `role/ownerId/userId/vende`.
- **Çfarë ndryshova:** validimi i ID-ve, refuzimi i JSON-it të pavlefshëm, lidhja e kërkesës me udhëtimin e URL-së dhe kontrolli i pronarit para çdo leximi të kërkesës.

### Rasti 3 · Vendi i fundit, vetëm një fitues
- **Hapat:** Udhëtimi `j12-<run>-r3a` me 1 vend dhe dy kërkesa pending nga dy udhëtarë të ndryshëm. Si shofer pronar, dy `fetch` POST nisen njëkohësisht me `Promise.all` (asnjëra nuk pritet para nisjes së tjetrës). Mbivendosja verifikohet me kohët `performance.now()` të fillimit dhe mbarimit të secilës thirrje (`start1 < end2 && start2 < end1`). Pastaj përsëritet me rend të kundërt në `j12-<run>-r3b`, dhe provohet pranimi i kërkesës së mbetur me 0 vende.
- **Pritshmëria:** një 200 dhe një 409, 1 `accepted`, 1 `pending`, 0 vende, 1 njoftim. Pranimi i ri me 0 vende → 409 pa ndryshim.
- Dy përgjigjet reale, kërkesat e pranuara dhe vendet e ruajtura: **NOT VERIFIED.** Prova e konkurrencës kërkon databazën reale dhe nuk u ekzekutua. Nuk u përdor mock për të.
- Çfarë panë të dy udhëtarët pas rileximit; prova me rend të kundërt: **NOT VERIFIED.**

## Ku gjendet puna
- `aplikacioni/schema-java12.sql`: CHECK `vende >= 0` (shtohet vetëm nëse mungon, `schema.sql` e ka që në fillim), heqja e versionit të vjetër `prano_kerkesen(BIGINT, TEXT)` dhe funksioni i ri atomik `prano_kerkesen(TEXT, BIGINT, TEXT)`. Statusi, vendet dhe njoftimi ndryshojnë në një thirrje, pra në një transaksion. **Migrimi nuk u aplikua ende në Neon.**
- `aplikacioni/src/app/api/udhetimet/[id]/kerkesa/route.ts`: leximi i sesionit, validimi dhe kodet 200/400/401/403/404/409/503.
- `aplikacioni/src/lib/validimi.ts`: `isRideId` dhe `parseRequestId`.
- `aplikacioni/src/lib/kerkesat.ts`: `pranoKerkesen(rideId, requestId, githubId)` me query të parametrizuar.
- `aplikacioni/src/components/KerkesaUdhetimi.tsx`: mesazhet e gabimeve dhe rileximi pas 409.
- `aplikacioni/src/app/api/udhetimet/[id]/kerkesa/route.test.ts`: testet unit të rrugës.
- `aplikacioni/scripts/apply-sql.mjs`: aplikon migrimin në Neon (`node --env-file=.env.local scripts/apply-sql.mjs schema-java12.sql`).
- `aplikacioni/scripts/test-java12.mjs`: tri provat reale ndaj serverit dhe Neon (`node --env-file=.env.local scripts/test-java12.mjs http://localhost:3000`).
- Nuk u shtuan varësi.

**Kontrollet lokale (të ekzekutuara):**
- `npm test`: 34/34 teste PASS në 9 skedarë.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.
- `npm run build`: PASS.
- `npm run dev -- -H 0.0.0.0 -p 3000`: HTTP 200 në `http://localhost:3000/` dhe `http://10.54.7.26:3000/` (Wi-Fi). Qasja nga telefoni fizik **NOT VERIFIED**.

## Prova me kolegun
Nuk u krye. Nuk pati koleg ose hyrje të dytë gjatë kësaj pune.

## Kufizimi dhe përmirësimi
- Migrimi `schema-java12.sql` (dhe sipas raporteve të mëparshme edhe `schema-java10.sql`/`schema-java11.sql`) nuk u aplikua në Neon, sepse workspace-i nuk kishte `DATABASE_URL`/`NEXTAUTH_SECRET`.
- Rastet 1, 2 dhe 3 ndaj Neon, mbivendosja reale e thirrjeve dhe pamjet në dy ekrane mbeten **NOT VERIFIED**. Hapi tjetër: krijo `aplikacioni/.env.local`, apliko migrimet me `scripts/apply-sql.mjs`, nis serverin dhe ekzekuto `scripts/test-java12.mjs`.
- Ndryshimi i nënshkrimit të funksionit kërkon që kodi dhe migrimi të vendosen bashkë. Kodi i ri nuk punon me Neon pa migrimin e javës 12.
- Telefoni fizik dhe Vercel nuk u provuan.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)
U përdor Claude Code (AI) për inspektimin e kodit, implementimin minimal, migrimin SQL, skriptet e provës, testet unit dhe këtë raport. Verifikimet e ekzekutuara realisht janë testet, TypeScript, lint, build, serveri lokal/LAN dhe përgjigjja 401 pa sesion. Rezultatet e Neon nuk u shpikën: aty ku prova nuk u ekzekutua, shënohet **NOT VERIFIED**.

## Pas dorëzimit të parë
Feedback-u i GitHub-it ende nuk është marrë dhe do të plotësohet pas dorëzimit manual. Nuk pretendohet rezultat 2/2 para kontrollit real të botit. Përgjigjja 2/2 kontrollon strukturën e raportit dhe package.json; nuk teston automatikisht sigurinë, databazën apo garën mes shkrimeve dhe nuk është notë.
