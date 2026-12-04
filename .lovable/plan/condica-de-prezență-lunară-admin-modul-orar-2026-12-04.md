# Condica de prezență lunară (admin, modul Orar)

## Ce primește adminul
Un buton nou „Condică de prezență” în pagina Orar a adminului deschide o pagină unde:
1. Alege luna și anul.
2. Vede calendarul lunii cu zilele lucrătoare (luni–vineri) bifate; debifează zilele libere și vacanțele.
3. Alege ordinea rândurilor: „Pe discipline” (implicit, ca în model) sau „Alfabetic după profesor”.
4. Bifează opțional „Completează profesorii de serviciu”; implicit rămân rânduri goale.
5. Apasă „Generează PDF”.

## Cum arată PDF-ul (după model)
- Fiecare zi bifată începe pe o pagină nouă, cu antetul: ziua săptămânii (LUNI, MARȚI…), Ziua / Luna / Anul.
- Tabel: ORA | CLASA | DISCIPLINA | NUMELE ȘI PRENUMELE | SEMNĂTURA (goală), continuat pe mai multe pagini cu antetul tabelului repetat.
- Rândurile sunt grupate pe ore (1, 2, 3…), iar în fiecare oră ordonate după opțiunea aleasă.
- Câte un rând pentru fiecare profesor dintr-o oră; dacă doi profesori au aceeași oră cu clase diferite (ex. grupe 11B/11A), clasele apar unite.
- La finalul zilei: două rânduri „Profesor de serviciu,” (goale sau completate cu numele din programul de serviciu A/B al acelei zile) și „Director,”.

## Detalii tehnice
- Pagina nouă `src/pages/admin/AttendanceBookPage.tsx`, rută `/admin/schedules/condica`, accesibilă doar rolului admin; link din `SchedulesPage.tsx`.
- Date: `class_schedules` (anul școlar curent) + `schedule_entries` (day_of_week, period, subject, teacher_ids, teacher_name), încărcate paginat cu `.range()`; numele profesorilor din `profiles` ca „Nume Prenume”, sortare în limba română.
- Profesorii de serviciu: aceeași calculare A/B din `src/lib/duty-schedule.ts` + `duty_schedule`, doar când bifa este activă.
- Logica de construire a rândurilor (grupare pe oră, unirea claselor, cele două sortări, filtrarea zilelor) într-un fișier separat `src/lib/attendance-book.ts`, cu teste pentru ordonare și zile excluse.
- PDF cu jspdf + autotable, font cu diacritice ca în celelalte exporturi, salvat prin helperul de descărcare compatibil cu mobilul.
- Fără modificări în baza de date; zilele libere nu se salvează, se aleg la fiecare generare.
