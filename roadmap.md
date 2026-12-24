# Repararea linkurilor și versiunea 1.39
- [x] Linkurile de feedback, evenimente, cluburi și voluntariat folosesc domeniul oficial, inclusiv pe telefon și în previzualizare.
- [x] Versiune 1.39.0 web / 1.39 Android și iOS, cod intern 39; anunțul din magazine și versiunea minimă rămân neschimbate.
- [x] 15 teste trec; copierea unui link real și deschiderea formularului verificate în aplicație cu sesiunea administratorului; build OK, verificare independentă fără observații. Nu s-a testat pe telefon fizic și nu s-au generat pachete pentru magazine.

# CSE event details
- [x] Enable CSE room timetable navigation only, without staffroom or individual teacher/class views.
- [x] Verify room timetable access rules: seven tests pass and preview build OK.
- [ ] Verify room timetable navigation with a CSE session (available authenticated session is admin and correctly redirects away from professor pages).
- [x] Complete public participant and contact visibility on own CSE events only (public events clarified by user), preserving existing access rules.
- [x] Run four ownership tests; build OK; existing authenticated admin event shows six real public contacts.
- [ ] Verify the new view while signed in as the CSE organizer (available browser session belongs to admin; CSE session required).

# Feedback links
- [x] Add feedback copy-link button and authenticated shared-link entry.
- [x] Preserve database-enforced access and show a clear denial state.
- [x] Test authorized navigation in the browser, missing-form denial, and RLS-denied behavior in unit tests.

# CSE feedback access
- [x] Restrict CSE feedback reads in the database and management pages.
- [x] Test own-form access and denial for other creators (automated tests); administrator report verified in browser. No CSE account exists for authenticated CSE browser verification.

# Feedback exports
- [x] Route PDF and Excel through mobile-safe saving and prevent truncated worksheet-name collisions.
- [x] Verify PDF/Excel downloads with real feedback in an authenticated browser; inspect PDF and XLSX contents; 8 tests pass including native save/share calls (physical device not available).

# Duty reminders
- [x] Notify assigned duty teachers the day before at 15:00 Bucharest time, respecting the saved A/B cycle; managed schedule active, summer/winter time gate enabled.
- [x] Eleven tests pass; deployed authenticated dry run finds four real recipients for 17.11.2026, rejects unauthorized requests, and skips sends outside 15:00. Physical-device delivery has not been tested.

# Class timetable lookup
- [x] Add class selection and student name lookup with weekly/day timetable for teachers, homeroom teachers and admin; CSE remains rooms-only.
- [x] Verify secure search permissions (transactional SQL tests for admin/teacher/homeroom and denials), nine unit tests and authenticated admin desktop/mobile lookup with real student/class schedules; no page errors or mobile overflow.

# Laborator orar (generator, paralel cu aplicația)
- [x] Piesa 1: variante de lucru + configurarea sălilor și claselor; 14 teste; verificat în aplicație ca administrator de test (desktop și telefon).
- [x] Piesa 2: fila Profesori (ore, zile grupate automat, zile bifate, interval orar); 25 de teste; verificat în aplicație ca administrator de test (desktop și telefon).
- [x] Locuri de pornire: săli numerotate, Amfiteatru, laboratoare, Info, AEL = 35; Sala 12 = 28; restul = 20 (sport necompletat). Nu existau variante salvate de actualizat.
- [x] Piesa 3: fila Încadrări (preluare din orar, sugestii la an nou, pe clase / pe profesori, posturi de suplinitor cu atribuire); 39 de teste; verificat în aplicație ca administrator de test (desktop și telefon).
- [x] Piesa 4: cuplaje făcute de mână (între clase sau între grupe, comutator „pe grupe” la fiecare disciplină) și fila Reguli săli (reguli pe discipline, săli principale și de rezervă, regulile obișnuite dintr-un clic); 54 de teste; verificat în aplicație cu sesiunea administratorului (desktop și telefon), variantele de test șterse.
- [x] Piesa 6: Audit & Diagnoză — blocaje și avertizări, verificări necesare de disponibilitate/cuplate/săli, trimiteri la corectare și explicații AI anonimizate la cerere; 92 teste trec, build OK; verificat pe o copie cu 556 încadrări, filtre după reîncărcare, mobil 360, AI real și refuz fără autentificare. Copia temporară ștersă. Nu garantează fezabilitatea; efectivele grupelor și sfârșitul schimbului de dimineață rămân necunoscute.
- [x] Piesa 7: motor de generare izolat în proces separat, cuplaje atomice, restricții hard, preferințe soft, rezultate salvate cu sursa și reverificare independentă. 110 teste trec; în aplicație: generare laboratoare/TIC/teorie, salvare după reload, invalidare la schimbarea datelor, oprire pe 548 ore sintetice, mobil 360, refuz acces fără admin. Variantele temporare șterse; verificare independentă fără probleme critice/mari. Nu s-a generat încă întregul orar real; rezultatele nu validează efectivele grupelor și capacitățile provizorii.
- [x] Limita schimbului de dimineață confirmată: ora 7.
- [x] Atelier vizual: clase / profesori / săli, mutare atomică a cuplajelor, previzualizare a ferestrelor și anulare; 49 teste trec. Browser: blocare ora 8, cuplaj, anulare, vizualizări; administrator temporar: generare, mutare, salvare după reload, invalidare sursă și mobil 360. Varianta temporară și rolul eliminate. AI rămâne etapa separată.
- [x] Asistent AI în atelier: cererea în română este doar interpretată de AI (profesorii trimiși ca coduri, numele ambigue oprite înainte de trimitere); aplicația calculează cel mult 4 variante reverificate (mutări directe, schimburi cu cel mult două ore care blochează, reducerea ferestrelor), aplicate doar la alegere, cu anulare. 15 teste noi trec; verificat cu administrator temporar: AI real, aplicare, anulare, salvare după reload, cerere nepermisă, mobil 360, refuz fără autentificare și fără rol admin; ~1 s pe un orar sintetic de 32 de clase. Date temporare șterse; verificare independentă fără observații. Nu s-a testat pe orarul real complet.
- [x] Generare pe întregul orar real (varianta „Tewts”): 960 din 960 ore în ~2 secunde, reverificate; un profesor cu aceeași disciplină într-un cuplaj este o singură oră; motor rapid cu reparare prin schimburi.
- [x] Reducerea ferestrelor și distribuirea pe discipline: etapele de mai jos au înlocuit rezultatul inițial de 183/70 ferestre.
- [ ] Confirmarea efectivelor grupelor și a capacităților reale așteaptă datele proprietarului; publicarea în orarul real rămâne intenționat neconstruită.

# Smart Lab — resurse proprii CNCV
- [x] Categoria CNCV separată de disciplină; TIC adăugat în filtre, cele două resurse salvate cu pictogramele furnizate.
- [x] Patru teste automate trec; CNCV, TIC, Istorie, selecția și pictogramele verificate în aplicație pe desktop și telefon; build OK. Nu s-a salvat o rezervare reală în verificare.

# Import încadrări
- [x] Salvare atomică în varianta de lucru, cu verificarea claselor, profesorilor, orelor și cuplajelor.
- [x] Excel: alegere foaie și coloane; matrice T/L/O; fotografii: recunoaștere AI; previzualizare și corectare.
- [x] 69 teste trec; salvarea, cuplajele, duplicatele, înlocuirea și mobilul verificate cu administrator temporar; AI verificat pe imagine sintetică. Observația independentă despre foaia goală a fost corectată și testată.
- [x] Excelul real verificat în aplicație: Sheet1 → 71 încadrări / 5 opționale; Foaie1 → 70 / 4; diferența Popescu Cosmin 22 față de 14 ore și titlul 2025–2026 semnalate. Fișierul real nu a fost salvat și nu a fost trimis la AI; variantele de test șterse.

# Editare încadrări pe profesori și tragere în propunere
- [x] Editare directă pe profesori, scoatere fără ștergerea disciplinei și atribuire a disciplinelor claselor disponibile.
- [x] Mutări prin tragere pe clase, profesori și săli, cu verificarea întregului cuplaj și anulare.
- [x] 142 teste trec; în aplicație: scoatere/reatribuire pe o copie locală a încadrărilor și tragere/anulare pe toate cele trei vizualizări ale orarului real generat. Nicio propunere salvată; atingerea pe telefon fizic nu a fost verificată.

# Optimizarea calității orarului
- [x] Îmbunătățire după plasare: ferestre, distribuire după norma disciplinei și ore duble consecutive preferate; toate restricțiile hard rămân obligatorii.
- [x] 152 teste trec; generare reală în aplicație cu administrator temporar: 960/960 ore, 129 ferestre profesori și 55 clase (față de 183/70 anterior), 152 ore peste preferința zilnică, 4 zile cu a treia oră la norma de 7 și 20 perechi neconsecutive. Desktop și mobil 360 verificate, fără salvare. Optimizarea limitată nu elimină toate abaterile; capacitățile și efectivele rămân de confirmat.

# Clase fără ferestre
- [x] Regulă obligatorie la generare și la variantele asistentului; avertisment la mutarea manuală.
- [x] 156 teste trec; în aplicație cu administrator temporar: 960/960 ore, 0 ferestre la clase (65 la profesori), tragere cu avertisment și anulare, mobil 360; nimic salvat.

# Normă întreagă și optimizare suplimentară
- [x] Impune 5 zile și 2–6 ore/zi profesorilor cu 20–30 ore fără regulă proprie de zile; păstrează excepțiile explicite.
- [x] Adaugă o trecere suplimentară pentru ferestre, păstrând cuplajele și zero ferestre la clase.
- [x] Verifică regulile automat și regenerarea reală fără salvare: 960/960 ore, 0 ferestre la clase, 26–33 la profesori; 40/40 norme respectă cele 5 zile și 2–6 ore/zi. Etapa a doua și afișarea mobilă verificate; 165 teste trec, build OK. Nicio propunere salvată.

# Vedere Master și mai puține ferestre
- [x] Vedere Master cu toate clasele, mutare și schimb de ore prin tragere, evidențiere profesor, ecran complet.
- [x] Reducerea ferestrelor tuturor profesorilor după generare (buton, fără credite AI) și priorități scrise în cererea AI; 171 de teste; verificat în browser pe o copie anonimizată a variantei (32 clase, telefon inclus).
- [ ] Cererea scrisă cu priorități, probată cu AI real dintr-un cont de administrator (funcția e actualizată; nu a existat sesiune de verificare).

# Mutări manuale libere în Master
- [x] Permite încălcări temporare ale regulilor, cu avertismente; păstrează cuplajele și posibilitatea de reparare, anulare și salvare doar în laborator.
- [x] 22 teste trec; browser pe date sintetice: tragere cu profesor ocupat, reparare, anulare, avertismente în ecran complet și dialog pe mobil; salvarea rămâne disponibilă. Test de atelier încărcat cu ore suprapuse: fiecare oră poate fi selectată separat. Nu s-au salvat date reale; sesiunea utilizatorului indisponibilă.

# Generare aprofundată și analiză AI
- [x] Analiza AI a datelor înainte de generare (fără numele profesorilor, doar sfaturi); probată cu AI real pe varianta „Tewts” (~30 s).
- [x] Generare aprofundată: 8 variante, reducerea ferestrelor, păstrarea celei mai bune, oprire cu păstrare; pe varianta reală ~2 minute: 960/960 ore, 2 ferestre la profesori, 0 la clase, 40/40 norme; nimic salvat. 179 de teste.

# Master pe săli
- [x] Vedere cu toate sălile și mutări manuale între săli, cu avertismente și anulare.
- [x] Sala sub profesor în Master pe clase; 13 teste trec; browser cu sesiunea proprietarului: tragere între săli, avertisment, anulare, ecran complet și mobil. Nicio salvare; atingerea pe telefon fizic nu a fost verificată.

# Claritate UI laborator
- [x] Pași numerotați, analiză AI opțională pliabilă, generare cu explicații și reguli pliabile.
- [x] Salvare lângă rezultat, indicatori, toate vederile vizibile și unelte de ajustare separate.
- [x] Browser cu sesiunea proprietarului: pași, panouri pliabile, cinci vederi, editare/anulare și salvare disponibilă lângă rezultat; mobil 360 fără depășire; 158 teste trec, build OK. Fără cereri AI, generări sau salvări reale.

# Preferințe generale Mansardă și Bibliotecă
- [x] Preferințe automate în toate variantele: Mansardă (Dirigenție, Științe socio umane, Limba germană), Bibliotecă (grupe de limbi străine, secundar Dirigenție); regulile explicite au întâietate.
- [x] Priorități la ore simultane prin schimbarea doar a sălilor, fără schimbarea orelor; verificare de capacitate pentru alternativele claselor întregi.
- [x] Explicații în Reguli săli; 169 teste trec, build OK. Nu s-a regenerat sau salvat varianta reală; sesiunea proprietarului indisponibilă pentru verificarea vizuală.

# Orarul curent, separat de laborator
- [x] Editorul real pe clase este denumit „Orarul curent”, cu explicație că salvarea modifică direct orarul elevilor și profesorilor.
- [x] Laboratorul are acces direct către orarul curent; meniul și linkurile de întoarcere folosesc aceeași denumire.

# Master pentru orarul curent
- [x] Pagină separată cu Master pe toate clasele și toate sălile, drag and drop, schimb de ore, dialog de mutare și anulare.
- [x] Salvare atomică prin `save_current_timetable_changes`, doar pentru admin; ziua, ora și sala se schimbă fără pierderea disciplinelor sau a legăturilor profesorilor.
- [x] Editorul clasic păstrează `teacher_ids` la salvare.
- [x] 5 teste noi; 295 de teste trec. Browser pe orarul real: încărcare, tragere, anulare, Master pe săli și salvare simulată; nicio scriere reală în timpul verificării.

# Alternanța săptămânală A/B în laborator
- [x] Cuplaj de tip „Alternanță săptămânală A/B” (Muzică / Desen): dialog de cuplare, săptămânile afișate în Încadrări, marcaj A/B în atelier și Master.
- [x] Preluarea din orar marchează automat Muzică/Plastică; cuplajele existente din variantă au fost marcate.
- [x] Generarea, verificarea și analiza AI tratează perechea ca un singur interval; 4 teste noi.
- [ ] Propunerea salvată înainte de alternanță trebuie regenerată și salvată de administrator.
