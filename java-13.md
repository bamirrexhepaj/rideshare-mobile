# RideShare — Java 13

## Çfarë ndërtova

**Pika e nisjes**

- Faqet dhe skenari fiktiv: `/` (lista), `/udhetimi/2` (detajet) dhe `/java-08-test` (detajet fiktive "Ferizaj → Kolegji AAB", udhëtarja fiktive Arta, me fushën e vendtakimit). Në këtë kompjuter nuk ishte konfiguruar `DATABASE_URL`, prandaj `/` dhe `/udhetimi/2` shfaqën gjendjen "Nuk u lidhëm me databazën. Provo përsëri." me butonin "Provo përsëri". Faqja `/java-08-test` u ngarkua plotësisht me të dhëna fiktive.
- Pajisja / emulimi: Google Chrome 159.0.8154.108 headless në Windows 11. Viewport mobile 320px, 375px dhe 390px (deviceScaleFactor 2, `mobile: true`) përmes Chrome DevTools Protocol. Lighthouse 13.9.1 me konfigurimin standard mobile (412×823, DPR 1.75).
- Mënyra e nisjes: build production (`npm run build` + `next start -p 3100`). Lighthouse përdori throttling të simuluar (RTT 150 ms, 1.6 Mbps, CPU 4×) dhe cache të pastër në çdo matje. `NEXTAUTH_SECRET` u dha vetëm si variabël mjedisi lokale për matjen. Nuk u shkrua në asnjë skedar.
- Problemi që pashë: lidhjet tekstuale "Lista për lexim pa internet", "← Kthehu te lista", "← Kthehu te detajet" dhe "Hyr / Paneli im" kishin lartësi prekjeje vetëm **21px**. Kjo është nën 24px (WCAG 2.5.8) dhe nën 44px, që butonat `.action` të projektit e respektojnë tashmë. Në telefon këto lidhje preken me vështirësi. Parashikimi: me një rregull CSS lidhjet arrijnë 44px, pa ndryshuar pamjen ose JavaScript-in.
- Kontrolle të tjera para ndryshimit: nuk kishte overflow horizontal (`scrollWidth == clientWidth` në 320, 375 dhe 390). Fusha e vendtakimit ka font 16px, kështu që iOS nuk e zmadhon faqen. Fokusi `:focus-visible` (outline 3px #89ddff) ishte tashmë i dukshëm.

**Ndryshimi**

- `aplikacioni/src/app/globals.css`: u shtua rregulli `a:not(.action) { display: inline-flex; align-items: center; min-height: 44px; }`. Të gjitha lidhjet tekstuale të aplikacionit janë elemente më vete, jo brenda paragrafëve, prandaj teksti dhe ngjyra mbeten njësoj. Ndryshon vetëm zona e prekjes. Nuk u ndryshua asnjë komponent, API, autentikimi ose Neon.

## Provat që bëra

### Prova 1: Butonat dhe fushat përdoren në telefon pa zmadhim.

- Hapat: me skriptin CDP i hapa `/`, `/udhetimi/2` dhe `/java-08-test` në 320, 375 dhe 390px. Mata `scrollWidth`/`clientWidth`, madhësinë e çdo `a`, `button` dhe `input` dhe fontin e tyre. Pastaj provova formën: Enter me fushë bosh, shkrimi i "Biblioteka (fiktive)" dhe konfirmimi. Provova edhe lidhjen "← Kthehu te lista".
- Pritshmëria: asnjë overflow, kontrollet ≥ 44px të larta, fushat ≥ 16px, funksionaliteti i Javës 8–12 i pandryshuar.
- Vëzhgimi real: para ndryshimit lidhjet ishin 183×21 dhe 119×21. Pas ndryshimit janë 183×44 dhe 119×44 në të tri gjerësitë. Butonat janë 44px, fusha 48px dhe font 16px. Overflow: `false` në të nëntë kombinimet (p.sh. 320/320). Forma shfaq "Shkruaj një vendtakim para konfirmimit." dhe pastaj "Vendtakimi i konfirmuar — Biblioteka (fiktive)". Lidhja kthen te `/`. Testet ekzistuese kaluan: 34/34.
- Rezultati: **PASS** në emulim mobile. Lista me udhëtime reale nga Neon dhe prova në telefon fizik: **NOT VERIFIED** (nuk kishte `DATABASE_URL` dhe nuk u bë provë me telefon fizik).

### Prova 2: Fokusi i tastierës është i dukshëm.

- Hapat: në `/java-08-test` (375px) dërgova ngjarje reale tastiere përmes CDP (`Input.dispatchKeyEvent`): 6× Tab, 2× Shift+Tab, Enter mbi "Konfirmo në telefon" me fushë bosh, Space mbi të njëjtin buton pasi shkrova tekst, dhe Enter mbi lidhjen "← Kthehu te lista".
- Pritshmëria: rendi logjik i fokusit, outline i dukshëm në çdo element, butoni aktivizohet me Enter dhe Space, lidhja me Enter.
- Vëzhgimi real: rendi ishte "Lista për lexim pa internet" → "Përdor vendndodhjen time" → fusha → "Konfirmo në telefon" → "← Kthehu te lista". Çdo element kishte `:focus-visible` me `solid 3px rgb(137, 221, 255)`, para dhe pas ndryshimit. Shift+Tab u kthye "← Kthehu te lista" → "Konfirmo në telefon". Enter shfaqi gabimin e validimit, Space konfirmoi vendtakimin dhe Enter mbi lidhjen hapi `/`.
- Rezultati: **PASS** (headless Chrome me ngjarje tastiere CDP). Provë manuale me tastierë fizike: **NOT VERIFIED**.

### Prova 3: Raporti krahason matjen para dhe pas ndryshimit.

- Hapat: tri matje Lighthouse mobile për çdo faqe para ndryshimit (commit `4c4c609`) dhe tri pas ndryshimit, me të njëjtat URL, konfigurim dhe build production. Lartësinë e lidhjes e mata me CDP në 320, 375 dhe 390px.
- Pritshmëria: lartësia e lidhjeve nga 21px në 44px. Accessibility dhe CLS të pandryshuara.

| Versioni | Commit | Metrika / njësia | Matja 1 | Matja 2 | Matja 3 | Mediana |
| --- | --- | --- | --- | --- | --- | --- |
| Para | 4c4c609 | Lartësia e "← Kthehu te lista" (px) · 320 / 375 / 390 | 21 | 21 | 21 | 21 |
| Pas | Java 13 | Lartësia e "← Kthehu te lista" (px) · 320 / 375 / 390 | 44 | 44 | 44 | 44 |
| Para | 4c4c609 | `/java-08-test` Performance | 95 | 96 | 96 | 96 |
| Pas | Java 13 | `/java-08-test` Performance | 99 | 95 | 97 | 97 |
| Para | 4c4c609 | `/java-08-test` Accessibility | 100 | 100 | 100 | 100 |
| Pas | Java 13 | `/java-08-test` Accessibility | 100 | 100 | 100 | 100 |
| Para | 4c4c609 | `/java-08-test` LCP (ms) | 774 | 775 | 772 | 774 |
| Pas | Java 13 | `/java-08-test` LCP (ms) | 773 | 770 | 771 | 771 |
| Para | 4c4c609 | `/java-08-test` TBT (ms) | 271 | 223 | 240 | 240 |
| Pas | Java 13 | `/java-08-test` TBT (ms) | 122 | 266 | 184 | 184 |
| Para | 4c4c609 | `/java-08-test` CLS | 0 | 0 | 0 | 0 |
| Pas | Java 13 | `/java-08-test` CLS | 0 | 0 | 0 | 0 |
| Para | 4c4c609 | `/` Performance | 95 | 99 | 97 | 97 |
| Pas | Java 13 | `/` Performance | 94 | 89 | 90 | 90 |
| Para | 4c4c609 | `/` Accessibility | 100 | 100 | 100 | 100 |
| Pas | Java 13 | `/` Accessibility | 100 | 100 | 100 | 100 |
| Para | 4c4c609 | `/` LCP (ms) | 788 | 767 | 768 | 768 |
| Pas | Java 13 | `/` LCP (ms) | 768 | 770 | 771 | 770 |
| Para | 4c4c609 | `/` TBT (ms) | 255 | 124 | 186 | 186 |
| Pas | Java 13 | `/` TBT (ms) | 274 | 440 | 430 | 430 |
| Para | 4c4c609 | `/` CLS | 0 | 0 | 0 | 0 |
| Pas | Java 13 | `/` CLS | 0 | 0 | 0 | 0 |

- Vëzhgimi real: lartësia e lidhjeve u përmirësua nga 21px në 44px. Accessibility mbeti 100 dhe CLS 0. Auditimi `target-size` i Lighthouse kalonte edhe para ndryshimit, sepse hapësira përreth plotëson rrethin 24px. Kjo metrikë nuk e kapte problemin, prandaj metrika kryesore është lartësia e matur me CDP. Në `/`, Performance ra nga 97 në 90 dhe TBT u rrit nga 186 në 430 ms. JavaScript-i i ngarkuar ishte identik (141 505 B para dhe pas; CSS +21 B). `benchmarkIndex` i Lighthouse për CPU-në ra nga ~1240 (para) në ~1015 (pas) gjatë atyre matjeve, pra ndryshimi i TBT vjen nga ngarkesa e kompjuterit, jo nga ndryshimi CSS. Në `/java-08-test`, TBT ra nga 240 në 184 ms për të njëjtën arsye variacioni.
- Rezultati: **PASS** për problemin e synuar (21px → 44px). Për Performance/TBT rezultati është i përzier dhe është raportuar ashtu siç u mat.

## Ku gjendet puna

- Ndryshimi: `aplikacioni/src/app/globals.css` (rregulli `a:not(.action)`).
- Raporti: `java-13.md`.
- Evidenca reale: `evidence/java-13/cdp-para.json` dhe `evidence/java-13/cdp-pas.json` (viewport, madhësitë e kontrolleve, sekuenca e fokusit) dhe `evidence/java-13/lighthouse-para-pas.json` (URL, koha, konfigurimi dhe metrikat e 12 matjeve Lighthouse).
- Kontrollet finale: `npm test` (34/34 PASS), `npx tsc --noEmit` (0 gabime), `npm run lint` (0 gabime), `npm run build` (sukses).

## Çfarë mbetet për përmirësim

- Lista dhe detajet me udhëtime reale nga Neon nuk u matën, sepse në këtë kompjuter nuk ishte konfiguruar `DATABASE_URL`. Duhet të përsëritet matja me databazën aktive.
- Prova në telefon fizik dhe me tastierë fizike nuk u kryen në këtë sesion. Nuk u bë as demonstrim me kolegun.
- Matjet Lighthouse u bënë në localhost me CPU të ndryshueshme. Për Performance/TBT nevojiten më shumë matje në kushte më të qëndrueshme ose në production të deploy-uar.
- Lidhja "Lista për lexim pa internet" në `Pwa.tsx` ka ende stile inline. Mund të kalojë te CSS-i i përbashkët.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Në këtë javë punova me Claude Code (Anthropic, modeli Claude Opus 5.5) dhe jo me Codex. Ai inspektoi repository-n, shkroi skriptin CDP për viewport-et dhe tastierën (skript i përkohshëm jashtë repository-t), ekzekutoi Lighthouse para dhe pas ndryshimit, propozoi dhe aplikoi rregullin CSS, ekzekutoi testet, lint-in dhe build-in dhe e hartoi këtë raport. Të gjitha vlerat në tabelë janë nga matjet reale të ruajtura në `evidence/java-13/`. Kam përgjegjësinë ta rishikoj dhe ta shpjegoj ndryshimin.
