# Wskazówki do przeglądu

Najgorsze, co może się tu stać, to utrata albo przekłamanie wyników ligi (gry, ranking, statystyki) albo gracz, który widzi lub zmienia cudzą ligę czy trening. To zawsze jest Ważne.

- Twierdzenie o działaniu kodu wymaga pliku i linii jako dowodu.
- Jeśli błąd jest częścią wzorca, napisz to, żeby poprawić wszystkie miejsca.
- Gdy zmienia się `SCHEMA` w `src/lib/server/db.ts`: tylko zmiany dodające (bez `drop`, bez zmiany typu kolumny), bo produkcja nie ma migracji ani kopii.
- Gdy zmienia się API w `src/app/api/`: każda akcja sprawdza urządzenie i ligę (`requireMe`); 1 na 1 (`api/duels`) działa poza ligą i sprawdza profil gracza (`requireProfile`/token) oraz to, czy należy do tej gry. Dołączanie, zakładanie ligi i odzyskiwanie z założenia działają na nowym telefonie; akcje organizatora sprawdzają rolę po stronie serwera, nie tylko w UI.
- Gdy zmienia się logika gry (`src/lib/game/`): przekroczenie = seria się nie liczy, gra ligowa trwa do ustalenia wszystkich miejsc (wyjątek: „Zakończ grę”, `endedEarly`), 1 na 1 kończy się, gdy pierwszy gracz zejdzie do 0, a osiągnięcia i rekordy liczą się wstecz z historii, więc zmiana reguły zmienia stare wyniki.
- Zmiana funkcjonalna bez wpisu w `src/lib/whatsNew.ts` (albo wpis przy zmianie czysto technicznej) to Drobiazg.
- Pomijaj `package-lock.json`, pliki generowane i to, co sprawdza CI (lint, typy, testy, build).
- Styl i nazewnictwo to Drobiazg. Zgłoś najwyżej pięć takich.
