@AGENTS.md

# Dart – zasady dla Claude

Tu jest tylko to, czego nie widać w kodzie. Strukturę i stack opisuje README.

- Odpowiadaj, pisz commity i opisy PR po polsku, bo zespół (i Bartosz) pracuje po polsku. Teksty w aplikacji też są po polsku.
- Praca jest skończona, gdy `bash scripts/check.sh` przechodzi (lint, testy, build) razem z testami serwera, bo to samo sprawdza CI. Skrypt sam uruchamia Postgresa tylko tam, gdzie jest `pg_ctlcluster` (Ubuntu, sesja chmurowa); gdzie indziej, np. na macOS, potrzebuje `TEST_DATABASE_URL` do lokalnej bazy testowej. Bez bazy testy serwera są pomijane (`describe.skipIf`), a skrypt i tak może przejść, więc zielony wynik niczego o nich nie dowodzi.
- Zmianę widoczną dla gracza sprawdź w działającej aplikacji według `.claude/skills/verify/SKILL.md`, bo testy nie łapią układu na małym ekranie.
- Wpis w „Co nowego” (`src/lib/whatsNew.ts`, nowy na górze, większe id) dodawaj tylko przy zmianach funkcjonalnych, nie przy technicznych i optymalizacjach, bo okno wyskakuje każdemu graczowi po aktualizacji. Kolejne wydanie tego samego dnia: id `RRRR-MM-DD-N` i ta sama `date`.
- Zmiany schematu bazy tylko dodające (`create table if not exists`, `add column if not exists`) w `SCHEMA`, bo nie ma migracji ani kopii zapasowych, a produkcyjna baza trzyma całą historię ligi. Tabele zakładają się same przy pierwszym zapytaniu po wdrożeniu.
- Nie kasuj wyników graczy: usunięcie gracza z grami to dezaktywacja (`members.active = false`), bo ranking i statystyki liczą się z historii.
- UI ma być maksymalnie prosty i czytelny na telefonie (gra się z telefonem w ręku przy tarczy) – nie dokładaj pasków, ostrzeżeń ani przycisków, jeśli nie są konieczne.
