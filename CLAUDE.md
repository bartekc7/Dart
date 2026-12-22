@AGENTS.md

# Dart – zasady dla Claude

Tu jest tylko to, czego nie widać w kodzie. Strukturę i stack opisuje README.

- Odpowiadaj, pisz commity i opisy PR po polsku, bo zespół (i Bartosz) pracuje po polsku. Teksty w aplikacji też są po polsku.
- Praca jest skończona, gdy `bash scripts/check.sh` przechodzi (lint, testy, build) razem z testami serwera, bo to samo sprawdza CI. Testy serwera potrzebują Postgresa: na Ubuntu i w sesji chmurowej skrypt uruchamia go sam, gdzie indziej (np. macOS) podaj `TEST_DATABASE_URL`. Jeśli skrypt napisze, że testy serwera pominięto, praca nie jest jeszcze sprawdzona.
- W trakcie pracy uruchamiaj raz testy tego, co zmieniasz (`npx vitest run <plik>`), a cały `check.sh` raz na końcu. Nie powtarzaj zielonych testów bez zmian w kodzie, nie mierz wydajności i nie porównuj starej wersji z nową, chyba że Bartosz o to prosi. Przy zmianie `SCHEMA` i błędach trudnych do odtworzenia sprawdzaj tyle, ile trzeba.
- Rób to, o co proszono. Inne rzeczy warte zrobienia wypisz na końcu i ich nie ruszaj.
- Myśl samodzielnie: uwagi innych agentów (recenzja, koordynator, inne wątki) sprawdzaj w kodzie, zamiast przyjmować je w ciemno. Decyzje Bartosza obowiązują.
- Zmianę widoczną dla gracza sprawdź w działającej aplikacji według `.claude/skills/verify/SKILL.md`, bo testy nie łapią układu na małym ekranie.
- Wpis w „Co nowego” (`src/lib/whatsNew.ts`, nowy na górze, większe id) dodawaj tylko przy zmianach funkcjonalnych, nie przy technicznych i optymalizacjach, bo okno wyskakuje każdemu graczowi po aktualizacji. Kolejne wydanie tego samego dnia: id `RRRR-MM-DD-N` i ta sama `date`.
- Zmiany schematu bazy tylko dodające (`create table if not exists`, `add column if not exists`) w `SCHEMA`, bo nie ma migracji ani kopii zapasowych, a produkcyjna baza trzyma całą historię ligi. Tabele zakładają się same przy pierwszym zapytaniu po wdrożeniu.
- Nie kasuj wyników graczy: usunięcie gracza z grami to dezaktywacja (`members.active = false`), bo ranking i statystyki liczą się z historii.
- UI ma być maksymalnie prosty i czytelny na telefonie (gra się z telefonem w ręku przy tarczy) – nie dokładaj pasków, ostrzeżeń ani przycisków, jeśli nie są konieczne.
