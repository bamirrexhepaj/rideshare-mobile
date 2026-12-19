# RideShare — Java 14

## Çfarë ndërtova

- Shtova testin `aplikacioni/src/app/api/udhetimet/[id]/kerkesa/java14.test.ts` për tri rastet e detyrueshme. Testi thërret route-in real `POST /api/udhetimet/[id]/kerkesa` dhe `src/lib/kerkesat.ts` real. Vetëm databaza zëvendësohet me një databazë fiktive në memorie, që u përgjigjet pyetjeve SQL të `kerkesat.ts` dhe ndjek logjikën e funksionit `prano_kerkesen` nga `schema-java12.sql`. Llogaritë janë fiktive (`j14-shofer`, `j14-udhetar1`...).
  - Kërkesa e suksesshme: udhëtari dërgon kërkesën (`pending`), shoferi pronar e pranon, vendet zbresin nga 1 në 0. Pranimi i përsëritur kthen `already_accepted` dhe nuk zbret vendet sërish.
  - Mungesa e vendeve: pranimi i kërkesës së dytë kthen 409 `no_seats`, vendet mbeten 0 dhe kërkesa mbetet `pending`. Kërkesa e re nga udhëtar tjetër refuzohet me 409.
  - Veprimi pa leje: pa sesion 401, shofer jo-pronar 403, udhëtari që dërgon `role`/`ownerId` të rremë 403. Gjendja e databazës krahasohet para dhe pas dhe është identike.
- Testet e Javës 12 (`route.test.ts`) mbetën të pandryshuara. Ato mbulojnë validimin dhe kodet e gabimit me mock, ndërsa testi i ri mbulon rrjedhën nga kërkesa te pranimi.
- Përditësova `README.md`: përshkrimi, teknologjitë, instalimi, variablat e mjedisit (vetëm emrat), nisja lokale, testet, build, linku i Vercel dhe kufizimet. `aplikacioni/.env.example` ekzistonte tashmë me vlera shembull të sigurta.
- Nuk ndryshova kodin e aplikacionit, databazën ose konfigurimin e Vercel.

## Provat që bëra

### Prova 1: Testet dhe ndërtimi përfundojnë me sukses.

- Hapat: nga `aplikacioni/` ekzekutova `npm test`, `npx tsc --noEmit`, `npm run lint` dhe `npm run build` (Node.js v24.15.0, Windows 11).
- Pritshmëria: të gjitha testet kalojnë, TypeScript dhe ESLint pa gabime, build përfundon.
- Vëzhgimi real:
  - `npm test`: **Test Files 10 passed (10), Tests 37 passed (37)**. Para Javës 14 ishin 34 teste; u shtuan 3.
  - `npx tsc --noEmit`: pa asnjë gabim.
  - `npm run lint`: pa asnjë gabim ose paralajmërim.
  - `npm run build`: "Compiled successfully", TypeScript përfundoi, 12 routes u gjeneruan (`/`, `/panel`, `/udhetimi/[id]`, `/udhetimi/[id]/kerkesa`, `/api/udhetimet/[id]/kerkesa`, `/api/njoftimet` etj.). Lokalisht `NEXTAUTH_SECRET` u dha vetëm si variabël mjedisi me vlerë provë, pa u shkruar në skedar.
- Rezultati: **PASS**. Kufizim: databaza në test është fiktive. `scripts/test-java12.mjs` ndaj Neon nuk u ekzekutua në këtë kompjuter sepse nuk ka `DATABASE_URL` lokal.

### Prova 2: Demoja publike hapet dhe rrjedha kryesore funksionon.

- Hapat: kontrollova statusin e commit-eve në GitHub, ku integrimi Vercel raporton çdo deployment, dhe hapa URL-në Production të repository-t `https://rideshare-mobile-bamir.vercel.app` me `curl`.
- Pritshmëria: deployment Production përfundon me sukses për commit-in e Javës 14 dhe faqja hapet publikisht në telefon.
- Vëzhgimi real:
  - Pas `git push origin main` (commit `22caf7c`), statusi "Vercel" në GitHub kaloi nga "Vercel is deploying your app" në **"Deployment has completed"** (state `success`). Production u ndërtua nga kodi i Javës 14. Commit-i i Javës 13 (`6b1b0c8`) ishte gjithashtu `success`.
  - `https://rideshare-mobile-bamir.vercel.app/` kthen **HTTP 302** te `vercel.com/sso-api`: projekti ka të aktivizuar Vercel Deployment Protection (Vercel Authentication). Pa hyrje në llogarinë Vercel të pronarit faqja nuk hapet, prandaj nuk mund ta testoja publikisht faqen kryesore, listën nga Neon, kërkesën, pranimin, vendet ose pamjen mobile në demo.
  - Lokalisht këto rrjedha u provuan me testet e Provës 1 dhe në javët 8–13.
- Rezultati: deployment **SUCCESS**, demoja publike **NOT VERIFIED**. Për ta hapur në telefon duhet çaktivizuar Vercel Authentication te Settings → Deployment Protection i projektit `rideshare-mobile`.

### Prova 3: README shpjegon nisjen lokale pa publikuar sekrete.

- Hapat: lexova `README.md` hap pas hapi: `npm install`, `cp .env.example .env.local`, `npm run dev`, `npm test`, `npm run build`. Kontrollova `git diff` dhe `.gitignore`.
- Pritshmëria: README përmban vetëm emrat e variablave; asnjë fjalëkalim, token ose connection string real nuk futet në Git.
- Vëzhgimi real: README liston `DATABASE_URL`, `GITHUB_ID`, `GITHUB_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` pa vlera. `.env.example` ka vetëm `postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require` dhe fusha bosh. `.gitignore` përjashton `.env*` përveç `.env.example`. Diff-i përmban vetëm `README.md`, `java-14.md` dhe testin e ri.
- Rezultati: **PASS**.

## Ku gjendet puna

- Repository: https://github.com/bamirrexhepaj/rideshare-mobile (dega `main`)
- Testi i ri: `aplikacioni/src/app/api/udhetimet/[id]/kerkesa/java14.test.ts`
- README: `README.md`
- Raporti: `java-14.md`
- Vercel: https://rideshare-mobile-bamir.vercel.app

## Çfarë mbetet për përmirësim

- Të ekzekutohet `scripts/test-java12.mjs` ndaj Neon për të provuar atomicitetin real të `prano_kerkesen`, jo vetëm në databazën fiktive.
- Të provohet demoja në telefon fizik dhe me një koleg; kjo nuk u bë.
- Anulimi i kërkesës dhe njoftimet push.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Përdora Claude Code (Anthropic) si asistent programimi. Ai inspektoi repository-n, shkroi testin `java14.test.ts`, ekzekutoi testet dhe build-in, përditësoi README dhe hartoi këtë raport. Rezultatet në raport janë kopjuar nga dalja reale e komandave. Unë e rishikova kodin dhe tekstin para dorëzimit.
