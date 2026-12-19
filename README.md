# RideShare AAB

RideShare është një aplikacion web mobile-first për studentët e Kolegjit AAB që ndajnë udhëtime për në kolegj. Shoferi publikon një udhëtim me vende të lira, udhëtari dërgon kërkesë, dhe vetëm shoferi pronar mund ta pranojë. Pranimi zbret vendet në mënyrë atomike në databazë, kështu që vendet nuk bëhen kurrë negative.

Funksionalitetet kryesore (Java 1–14):

- Lista dhe detajet e udhëtimeve nga Neon PostgreSQL (`/`, `/udhetimi/[id]`).
- Hyrja me GitHub (NextAuth) dhe paneli personal me rolin shofer/udhëtar (`/panel`).
- Dërgimi i kërkesës dhe pranimi nga shoferi pronar (`/udhetimi/[id]/kerkesa`, `POST /api/udhetimet/[id]/kerkesa`).
- Njoftime personale për përgjigjet (`/api/njoftimet`).
- Lista për lexim pa internet dhe rikuperimi pas shkëputjes (Java 10).
- Validim në server, identiteti vetëm nga sesioni, pranim atomik me `prano_kerkesen` (Java 12).
- Zona prekjeje 44px dhe fokus i dukshëm për tastierë (Java 13).

## Teknologjitë

- Next.js 16 (App Router), React 19, TypeScript
- NextAuth 4 me GitHub OAuth
- Neon PostgreSQL (`@neondatabase/serverless`)
- Vitest për testet, ESLint për lint
- Vercel për publikimin

## Struktura

```
README.md          ky skedar
java-XX.md         raportet javore
aplikacioni/       aplikacioni Next.js (package.json ndodhet këtu)
  src/app/         faqet dhe API routes
  src/lib/         databaza, autentikimi, validimi, kërkesat
  schema*.sql      skema e databazës sipas javëve
  scripts/         apply-sql.mjs dhe test-java12.mjs (prova ndaj Neon)
```

## Instalimi

Kërkohet Node.js 20 ose më i ri.

```bash
cd aplikacioni
npm install
```

## Variablat e mjedisit

Kopjo shembullin dhe plotëso vlerat e tua lokale. Skedarët `.env*` janë në `.gitignore`; mos i bëj commit.

```bash
cp .env.example .env.local
```

| Variabla | Përdorimi |
| --- | --- |
| `DATABASE_URL` | Connection string i Neon PostgreSQL (`sslmode=require`) |
| `GITHUB_ID` | Client ID i aplikacionit GitHub OAuth |
| `GITHUB_SECRET` | Client secret i aplikacionit GitHub OAuth |
| `NEXTAUTH_SECRET` | Çelës i rastësishëm për nënshkrimin e sesioneve |
| `NEXTAUTH_URL` | URL-ja e aplikacionit, p.sh. `http://localhost:3000` |

Skema e databazës krijohet me skedarët SQL, me radhë:

```bash
node --env-file=.env.local scripts/apply-sql.mjs schema.sql
# pastaj schema-java05.sql, schema-java10.sql, schema-java11.sql, schema-java12.sql
```

Pa `DATABASE_URL`, faqet që lexojnë nga Neon shfaqin mesazhin "Nuk u lidhëm me databazën. Provo përsëri."; faqja `/java-08-test` punon me të dhëna fiktive.

## Nisja lokale

```bash
cd aplikacioni
npm run dev
```

Hap `http://localhost:3000`.

## Testet dhe kontrollet

```bash
cd aplikacioni
npm test          # Vitest
npx tsc --noEmit  # kontrolli i TypeScript
npm run lint      # ESLint
```

`src/app/api/udhetimet/[id]/kerkesa/java14.test.ts` mbulon tri rastet e Javës 14: kërkesa e suksesshme, mungesa e vendeve dhe veprimi pa leje. Prova ndaj Neon dhe serverit real (vetëm të dhëna fiktive `j12-`):

```bash
node --env-file=.env.local scripts/test-java12.mjs http://localhost:3000
```

## Build

```bash
cd aplikacioni
npm run build
npm start
```

## Demo në Vercel

Projekti Vercel `rideshare-mobile` është i lidhur me këtë repository (dega `main`, Root Directory `aplikacioni`) dhe publikohet automatikisht pas çdo push.

- URL Production: https://rideshare-mobile-bamir.vercel.app

## Kufizimet e njohura

- URL-ja e mësipërme ka të aktivizuar Vercel Deployment Protection, prandaj kërkon hyrje me llogarinë Vercel të pronarit derisa mbrojtja të çaktivizohet.
- Testet e Vitest përdorin databazë fiktive në memorie; atomiciteti real i `prano_kerkesen` provohet vetëm me `scripts/test-java12.mjs` ndaj Neon.
- Hyrja kërkon llogari GitHub; nuk ka regjistrim me email.
- Nuk ka ende anulim kërkese, pagesa ose hartë në kohë reale.
- Nuk është bërë provë në telefon fizik.
